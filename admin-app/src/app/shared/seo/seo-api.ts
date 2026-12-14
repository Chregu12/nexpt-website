import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { normalizeLight, normalizeSeo } from './seo.logic';
import type {
  AnalysisResult,
  AnalyzeRequest,
  ApplyResult,
  ConnectorInfo,
  HealthInfo,
  SeoEntry,
  SeoFields,
  SeoPageItem,
} from './seo.types';

const BASE = '/seo-api/v1';

export class SeoApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
    /** Dienst nicht erreichbar (Netz, 502 bis 504, nginx-Fehlerseite). */
    readonly unreachable = false,
    readonly code?: string,
  ) {
    super(message);
  }
}

export const UNREACHABLE_TEXT =
  'Der SEO-Dienst antwortet nicht. Die übrigen Funktionen des Admin-Centers laufen weiter. Versuche es später erneut.';

/** Übersetzt Fehler des HttpClient in verständliche Meldungen. Exportiert für Tests. */
export function toSeoError(e: unknown): SeoApiError {
  if (e instanceof SeoApiError) return e;
  if (e instanceof HttpErrorResponse) {
    const body = e.error as { error?: { code?: string; message?: string } } | string | null;
    const apiMsg = body && typeof body === 'object' ? body.error?.message : undefined;
    const code = body && typeof body === 'object' ? body.error?.code : undefined;
    const unreachable =
      e.status === 0 || (e.status >= 502 && e.status <= 504) || (e.status === 404 && !apiMsg);
    if (unreachable) return new SeoApiError(UNREACHABLE_TEXT, e.status, true);
    if (e.status === 401 || e.status === 403)
      return new SeoApiError(
        'Kein Zugriff auf den SEO-Dienst. Melde dich neu an.',
        e.status,
        false,
        code,
      );
    return new SeoApiError(
      apiMsg || `Der SEO-Dienst meldet einen Fehler (${e.status}).`,
      e.status,
      false,
      code,
    );
  }
  return new SeoApiError(e instanceof Error ? e.message : String(e), 0);
}

/** Zugriff auf den SEO-Microservice. Fehler sind SeoApiError, `reachable` zeigt den letzten Stand. */
@Injectable({ providedIn: 'root' })
export class SeoApi {
  private readonly http = inject(HttpClient);
  /** false, sobald ein Aufruf den Dienst nicht erreicht hat. Wird bei Erfolg wieder true. */
  readonly reachable = signal(true);

  private async run<T>(method: 'GET' | 'POST' | 'PUT', path: string, body?: unknown): Promise<T> {
    try {
      const res = await firstValueFrom(
        this.http.request<T>(method, BASE + path, { body, withCredentials: true }),
      );
      this.reachable.set(true);
      return res;
    } catch (e) {
      const err = toSeoError(e);
      if (err.unreachable) this.reachable.set(false);
      throw err;
    }
  }

  async health(): Promise<HealthInfo> {
    const r = await this.run<Partial<HealthInfo>>('GET', '/health');
    return { ok: !!r.ok, version: r.version, connectors: r.connectors ?? [] };
  }

  async connectors(): Promise<ConnectorInfo[]> {
    const r = await this.run<ConnectorInfo[] | { items: ConnectorInfo[] }>('GET', '/connectors');
    return Array.isArray(r) ? r : (r.items ?? []);
  }

  async getPages(): Promise<SeoPageItem[]> {
    const r = await this.run<{ items?: SeoPageItem[] }>('GET', '/pages');
    return (r.items ?? []).map((p) => ({
      ...p,
      seo: normalizeSeo(p.seo),
      scores: {
        seo: normalizeLight(p.scores?.seo),
        readability: normalizeLight(p.scores?.readability),
        analyzedAt: p.scores?.analyzedAt ?? null,
      },
      appliedAt: p.appliedAt ?? null,
    }));
  }

  async getSeo(key: string): Promise<SeoEntry> {
    const r = await this.run<Partial<SeoEntry>>('GET', '/pages/seo?key=' + encodeURIComponent(key));
    return { key, seo: normalizeSeo(r.seo), current: r.current ?? null };
  }

  async saveSeo(key: string, seo: SeoFields): Promise<SeoFields> {
    const r = await this.run<{ seo?: SeoFields }>('PUT', '/pages/seo', { key, seo });
    return normalizeSeo(r.seo ?? seo);
  }

  async apply(key: string): Promise<ApplyResult[]> {
    const r = await this.run<{ results?: ApplyResult[] }>('POST', '/pages/apply', { key });
    return r.results ?? [];
  }

  async analyze(req: AnalyzeRequest): Promise<AnalysisResult> {
    const r = await this.run<Partial<AnalysisResult>>('POST', '/analyze', { locale: 'de', ...req });
    return {
      seo: r.seo ?? { score: null, items: [] },
      readability: r.readability ?? { score: null, items: [] },
      stats: r.stats ?? { words: 0 },
      snippet: r.snippet,
      social: r.social,
    };
  }
}
