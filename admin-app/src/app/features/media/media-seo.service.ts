import { Injectable, computed, signal } from '@angular/core';
import { ApplyResult, MediaMeta, emptyMeta, metaKey } from './media-seo-model';

export const SEO_BASE = '/seo-api/v1';

export class SeoApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

/** Zentrale Bildmetadaten (Alt-Text, Titel, Bildunterschrift, Beschreibung) aus dem SEO-Dienst. */
@Injectable({ providedIn: 'root' })
export class MediaSeoService {
  /** Adresse (normalisiert) -> Metadaten. */
  readonly metas = signal<ReadonlyMap<string, MediaMeta>>(new Map());
  readonly loaded = signal(false);
  readonly loading = signal(false);
  /** Fehlermeldung, wenn der Dienst nicht antwortet. Die Mediathek bleibt nutzbar. */
  readonly unavailable = signal<string | null>(null);
  readonly available = computed(() => this.loaded() && !this.unavailable());

  private async req<T>(method: string, path: string, body?: unknown): Promise<T> {
    let res: Response;
    try {
      res = await fetch(SEO_BASE + path, {
        method,
        credentials: 'same-origin',
        headers:
          body === undefined
            ? { Accept: 'application/json' }
            : { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: body === undefined ? undefined : JSON.stringify(body),
      });
    } catch {
      throw new SeoApiError('Der SEO-Dienst ist nicht erreichbar.', 0);
    }
    const text = await res.text();
    let json: unknown = null;
    try {
      json = text ? JSON.parse(text) : null;
    } catch {
      json = null;
    }
    if (!res.ok) {
      const msg = (json as { error?: { message?: string } } | null)?.error?.message;
      throw new SeoApiError(
        msg ??
          (res.status === 404
            ? 'Der SEO-Dienst ist nicht erreichbar.'
            : `SEO-Dienst: Fehler ${res.status}.`),
        res.status,
      );
    }
    if (json === null)
      throw new SeoApiError('Der SEO-Dienst hat keine gültige Antwort geliefert.', res.status);
    return json as T;
  }

  /** Alle Einträge laden. Fehler werden nicht geworfen, sondern in `unavailable` gemerkt. */
  async getAll(): Promise<void> {
    this.loading.set(true);
    try {
      const r = await this.req<{ items?: MediaMeta[] }>('GET', '/media');
      const map = new Map<string, MediaMeta>();
      for (const m of r.items ?? [])
        map.set(metaKey(m.url), { ...emptyMeta(m.url), ...m, url: metaKey(m.url) });
      this.metas.set(map);
      this.unavailable.set(null);
    } catch (e) {
      this.unavailable.set(e instanceof Error ? e.message : String(e));
    } finally {
      this.loaded.set(true);
      this.loading.set(false);
    }
  }

  async get(url: string): Promise<MediaMeta> {
    const key = metaKey(url);
    const m = await this.req<MediaMeta>('GET', '/media/meta?url=' + encodeURIComponent(key));
    return this.store(key, m);
  }

  async save(
    meta: Pick<MediaMeta, 'url' | 'alt' | 'title' | 'caption' | 'description'>,
  ): Promise<MediaMeta> {
    const key = metaKey(meta.url);
    const m = await this.req<MediaMeta>('PUT', '/media/meta', {
      url: key,
      alt: meta.alt.trim(),
      title: meta.title.trim(),
      caption: meta.caption.trim(),
      description: meta.description.trim(),
    });
    return this.store(key, m);
  }

  async apply(url: string): Promise<ApplyResult[]> {
    const key = metaKey(url);
    const r = await this.req<{ results?: ApplyResult[] }>('POST', '/media/apply', { url: key });
    await this.refresh(key);
    return r.results ?? [];
  }

  async applyAll(): Promise<ApplyResult[]> {
    const r = await this.req<{ results?: ApplyResult[] }>('POST', '/media/apply-all', {});
    await this.getAll();
    return r.results ?? [];
  }

  private async refresh(key: string) {
    try {
      await this.get(key);
    } catch {
      /* Anzeige bleibt auf dem alten Stand */
    }
  }

  private store(key: string, m: MediaMeta): MediaMeta {
    const merged: MediaMeta = { ...emptyMeta(key), ...m, url: key };
    this.metas.update((old) => new Map(old).set(key, merged));
    return merged;
  }
}
