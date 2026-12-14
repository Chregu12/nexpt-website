import { Injectable, signal } from '@angular/core';

export interface GateStatus {
  enrolled: boolean;
  sessionExpiresAt: string | null;
  recoveryCodesLeft: number;
  lastLogin: string | null;
}

/** Zustand der Anfrage an den 2FA-Dienst. `unavailable` = Dienst fehlt (404, Netzwerk, falsche Antwort). */
export type GateState = 'loading' | 'ok' | 'unavailable' | 'signed-out' | 'not-enrolled';

export interface GateProbe {
  enrolled: boolean;
  authenticated: boolean;
}

export interface EnrollStart {
  token: string;
  secret: string;
  uri: string;
  qrDataUrl: string;
  expiresAt: string;
}

export class GateError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Spricht mit dem Dienst nexpt-auth unter /auth/api/… (nicht mit der Ghost-API). */
@Injectable({ providedIn: 'root' })
export class AuthGateService {
  readonly state = signal<GateState>('loading');
  readonly status = signal<GateStatus | null>(null);

  async refresh(): Promise<void> {
    this.state.set('loading');
    try {
      const res = await fetch('/auth/api/status', {
        credentials: 'same-origin',
        headers: { Accept: 'application/json' },
      });
      if (res.status === 401) {
        this.status.set(null);
        const probe = await this.probe();
        this.state.set(probe && !probe.enrolled ? 'not-enrolled' : 'signed-out');
        return;
      }
      if (!res.ok) throw new Error(String(res.status));
      const s = parseStatus(await res.json());
      this.status.set(s);
      this.state.set(s ? 'ok' : 'unavailable');
    } catch {
      this.status.set(null);
      this.state.set('unavailable');
    }
  }

  /** Öffentlicher Kurzstatus: ist 2FA eingerichtet, und gibt es eine gültige 2FA-Sitzung? `null` = Dienst fehlt. */
  async probe(): Promise<GateProbe | null> {
    try {
      const res = await fetch('/auth/api/state', { credentials: 'same-origin', headers: { Accept: 'application/json' } });
      if (!res.ok) return null;
      const o: unknown = await res.json();
      return parseProbe(o);
    } catch {
      return null;
    }
  }

  /** Meldet mit dem 6-stelligen Code (oder einem Wiederherstellungscode) an. */
  async login(code: string): Promise<void> {
    const res = await this.post('/auth/api/login', { code });
    if (!res.ok) throw failure(res, 'Der Code ist nicht gültig.');
  }

  /** Erzeugt einen neuen Schlüssel. Verlangt eine Ghost-Sitzung (ohne 2FA) oder die 2FA-Sitzung (mit 2FA). */
  async enrollStart(): Promise<EnrollStart> {
    const res = await this.post('/auth/api/enroll/start', {});
    if (!res.ok) throw failure(res, 'Die Einrichtung konnte nicht gestartet werden.');
    const o = (await res.json()) as Record<string, unknown>;
    const { token, secret, uri, qrSvg, expiresAt } = o;
    if (![token, secret, uri, qrSvg, expiresAt].every((v) => typeof v === 'string'))
      throw new GateError('Unerwartete Antwort des Dienstes.', 500);
    return {
      token: token as string,
      secret: secret as string,
      uri: uri as string,
      qrDataUrl: qrDataUrl(qrSvg as string),
      expiresAt: expiresAt as string,
    };
  }

  /** Schliesst die Einrichtung ab und liefert die Wiederherstellungscodes (einmalig). */
  async enrollConfirm(token: string, code: string): Promise<string[]> {
    const res = await this.post('/auth/api/enroll/confirm', { token, code });
    if (res.status === 410) throw new GateError('Die Einrichtung ist abgelaufen. Starte sie neu.', 410);
    if (!res.ok) throw failure(res, 'Der Code stimmt nicht. Prüfe, ob der Schlüssel in der App eingetragen ist.');
    const codes = ((await res.json()) as { codes?: unknown }).codes;
    if (!Array.isArray(codes) || !codes.every((c) => typeof c === 'string'))
      throw new GateError('Unerwartete Antwort des Dienstes.', 500);
    return codes as string[];
  }

  private async post(url: string, body: unknown): Promise<Response> {
    try {
      return await fetch(url, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify(body),
      });
    } catch {
      throw new GateError('Der 2FA-Dienst ist nicht erreichbar.', 0);
    }
  }

  async logout(): Promise<void> {
    const res = await fetch('/auth/logout', { method: 'POST', credentials: 'same-origin' });
    if (!res.ok) throw new GateError('Abmelden hat nicht geklappt.', res.status);
  }

  /** Erzeugt neue Wiederherstellungscodes. Der Dienst verlangt den aktuellen 6-stelligen TOTP-Code. */
  async newRecoveryCodes(code: string): Promise<string[]> {
    let res: Response;
    try {
      res = await fetch('/auth/api/recovery', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ code }),
      });
    } catch {
      throw new GateError('Der 2FA-Dienst ist nicht erreichbar.', 0);
    }
    if (res.status === 429) {
      const wait = Number(res.headers.get('Retry-After'));
      throw new GateError(`Zu viele Versuche. Versuche es in ${formatWait(wait)} erneut.`, 429);
    }
    if (res.status === 401)
      throw new GateError(
        'Der Code ist nicht gültig oder wurde schon benutzt. Warte auf den nächsten Code.',
        401,
      );
    if (!res.ok) throw new GateError('Die Codes konnten nicht erzeugt werden.', res.status);
    const data: unknown = await res.json();
    const codes = (data as { codes?: unknown })?.codes;
    if (!Array.isArray(codes) || !codes.every((c) => typeof c === 'string'))
      throw new GateError('Unerwartete Antwort des Dienstes.', 500);
    return codes as string[];
  }
}

export function parseStatus(v: unknown): GateStatus | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o['enrolled'] !== 'boolean') return null;
  return {
    enrolled: o['enrolled'],
    sessionExpiresAt: typeof o['sessionExpiresAt'] === 'string' ? o['sessionExpiresAt'] : null,
    recoveryCodesLeft: typeof o['recoveryCodesLeft'] === 'number' ? o['recoveryCodesLeft'] : 0,
    lastLogin: typeof o['lastLogin'] === 'string' ? o['lastLogin'] : null,
  };
}

export function formatWait(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return 'einigen Minuten';
  const m = Math.ceil(seconds / 60);
  return m <= 1 ? 'einer Minute' : `${m} Minuten`;
}

export function parseProbe(v: unknown): GateProbe | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (typeof o['enrolled'] !== 'boolean' || typeof o['authenticated'] !== 'boolean') return null;
  return { enrolled: o['enrolled'], authenticated: o['authenticated'] };
}

/** Inline-SVG des Dienstes als Bild-URL. Als <img> geladen kann das SVG keine Skripte ausführen. */
export function qrDataUrl(svg: string): string {
  const withNs = svg.includes('xmlns=') ? svg : svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ');
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(withNs);
}

function failure(res: Response, fallback: string): GateError {
  if (res.status === 429) {
    const wait = Number(res.headers.get('Retry-After'));
    return new GateError(`Zu viele Versuche. Versuche es in ${formatWait(wait)} erneut.`, 429);
  }
  if (res.status === 401) return new GateError(fallback, 401);
  return new GateError(fallback, res.status);
}
