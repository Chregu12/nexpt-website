import { Injectable, computed, inject, signal } from '@angular/core';
import { SeoApi, SeoApiError } from '../../shared/seo/seo-api';
import type { SeoPageItem } from '../../shared/seo/seo.types';
import { Detail, buildRow, runPool } from './pages.logic';

/** Gemeinsamer Zustand für Übersicht, Detail und Sammelansicht. */
@Injectable({ providedIn: 'root' })
export class WebsiteStore {
  private readonly api = inject(SeoApi);
  readonly pages = signal<SeoPageItem[]>([]);
  readonly details = signal<Record<string, Detail>>({});
  readonly loading = signal(false);
  readonly loadedOnce = signal(false);
  readonly error = signal('');
  readonly progress = signal<{ done: number; total: number } | null>(null);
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

  /** Holt SEO-Stand und Analyse einer Seite. Fehler landen im Detail, nicht im Aufrufer. */
  async analyzeOne(key: string) {
    const item = this.pages().find((p) => p.key === key);
    if (!item) return;
    const http = item.kind === 'site' ? this.httpStatus(item.url) : Promise.resolve(null);
    try {
      const entry = await this.api.getSeo(key);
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
    this.progress.set({ done: 0, total: keys.length });
    let done = 0;
    await runPool(
      keys,
      2,
      async (k) => {
        await this.analyzeOne(k);
        this.progress.set({ done: ++done, total: keys.length });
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
