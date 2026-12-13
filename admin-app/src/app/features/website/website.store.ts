import { Injectable, computed, inject, signal } from '@angular/core';
import { SeoApi, SeoApiError } from '../../shared/seo/seo-api';
import type { SeoPageItem } from '../../shared/seo/seo.types';
import { Detail, buildRow, isStale, runPool } from './pages.logic';

/** Gemeinsamer Zustand für Übersicht, Detail und Sammelansicht. */
@Injectable({ providedIn: 'root' })
export class WebsiteStore {
  private readonly api = inject(SeoApi);
  readonly pages = signal<SeoPageItem[]>([]);
  readonly details = signal<Record<string, Detail>>({});
  readonly loading = signal(false);
  readonly loadedOnce = signal(false);
  readonly error = signal('');
  readonly progress = signal<{ done: number; total: number; label: string } | null>(null);
  /** Fortschritt der automatischen Hintergrundarbeit beim Öffnen. */
  readonly auto = signal<{ done: number; total: number; label: string } | null>(null);
  private started = false;
  private cancel = false;

  readonly rows = computed(() => {
    const d = this.details();
    return this.pages().map((p) => buildRow(p, d[p.key]));
  });

  async load(force = false) {
    if (this.loading() || (this.loadedOnce() && !force)) return;
    this.loading.set(true);
    this.error.set('');
    try {
      this.pages.set(await this.api.getPages());
      this.loadedOnce.set(true);
    } catch (e) {
      this.error.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.loading.set(false);
    }
  }

  /** Lädt Seiten, dann den echten SEO-Stand je Seite (3 parallel), dann veraltete Analysen (2 parallel). Läuft einmal. */
  async bootstrap() {
    await this.load();
    if (this.started || !this.pages().length) return;
    this.started = true;
    this.cancel = false;
    const pages = this.pages();
    let done = 0;
    this.auto.set({ done: 0, total: pages.length, label: 'Lade SEO-Stand' });
    await runPool(
      pages,
      3,
      async (p) => {
        await this.loadCurrent(p.key);
        this.auto.set({ done: ++done, total: pages.length, label: 'Lade SEO-Stand' });
      },
      () => this.cancel,
    );
    const stale = pages.filter(
      (p) => isStale(p.scores.analyzedAt) && !this.details()[p.key]?.analysis,
    );
    done = 0;
    this.auto.set(stale.length ? { done: 0, total: stale.length, label: 'Analysiere' } : null);
    await runPool(
      stale,
      2,
      async (p) => {
        await this.analyzeOne(p.key, true);
        this.auto.set({ done: ++done, total: stale.length, label: 'Analysiere' });
      },
      () => this.cancel,
    );
    this.auto.set(null);
  }

  private async loadCurrent(key: string) {
    try {
      const entry = await this.api.getSeo(key);
      this.details.update((d) => ({
        ...d,
        [key]: {
          analysis: d[key]?.analysis ?? null,
          http: d[key]?.http ?? null,
          current: entry.current,
          seo: entry.seo,
        },
      }));
    } catch (e) {
      if (e instanceof SeoApiError && e.unreachable) this.cancel = true;
    }
  }

  /** Holt SEO-Stand und Analyse einer Seite. Fehler landen im Detail, nicht im Aufrufer. */
  async analyzeOne(key: string, reuse = false) {
    const item = this.pages().find((p) => p.key === key);
    if (!item) return;
    const http = item.kind === 'site' ? this.httpStatus(item.url) : Promise.resolve(null);
    try {
      const known = this.details()[key];
      const entry =
        reuse && known?.seo
          ? { seo: known.seo, current: known.current }
          : await this.api.getSeo(key);
      const [analysis, status] = await Promise.all([
        this.api.analyze({ key, focusKeyphrase: entry.seo.focusKeyphrase }),
        http,
      ]);
      this.details.update((d) => ({
        ...d,
        [key]: { analysis, current: entry.current, seo: entry.seo, http: status },
      }));
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.details.update((d) => ({
        ...d,
        [key]: { analysis: null, current: null, seo: null, http: null, error: msg },
      }));
      if (e instanceof SeoApiError && e.unreachable) this.cancel = true;
    }
  }

  async analyzeAll() {
    if (this.progress()) return;
    const keys = this.pages().map((p) => p.key);
    this.cancel = false;
    this.progress.set({ done: 0, total: keys.length, label: 'Analysiere' });
    let done = 0;
    await runPool(
      keys,
      2,
      async (k) => {
        await this.analyzeOne(k);
        this.progress.set({ done: ++done, total: keys.length, label: 'Analysiere' });
      },
      () => this.cancel,
    );
    this.progress.set(null);
  }

  stop() {
    this.cancel = true;
  }

  private async httpStatus(url: string): Promise<number | null> {
    try {
      const path = new URL(url, location.origin).pathname;
      const r = await fetch(path, { cache: 'no-store', redirect: 'follow' });
      return r.status;
    } catch {
      return 0;
    }
  }
}
