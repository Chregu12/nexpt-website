import { Injectable, signal } from '@angular/core';

export interface GateStatus {
  enrolled: boolean;
  sessionExpiresAt: string | null;
  recoveryCodesLeft: number;
  lastLogin: string | null;
}

/** Zustand der Anfrage an den 2FA-Dienst. `unavailable` = Dienst fehlt (404, Netzwerk, falsche Antwort). */
export type GateState = 'loading' | 'ok' | 'unavailable' | 'signed-out';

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
        this.state.set('signed-out');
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
