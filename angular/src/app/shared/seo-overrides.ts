import { DOCUMENT, Injectable, PLATFORM_ID, inject } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';

export interface PageOverride {
  title?: string;
  description?: string;
  canonical?: string;
  noindex?: boolean;
  ogTitle?: string;
  ogDescription?: string;
  ogImage?: string;
  twitterTitle?: string;
  twitterDescription?: string;
  twitterImage?: string;
}

export interface Overrides {
  pages?: Record<string, PageOverride>;
  media?: Record<string, { alt?: string; title?: string }>;
}

const META: [keyof PageOverride, 'name' | 'property', string][] = [
  ['description', 'name', 'description'],
  ['ogTitle', 'property', 'og:title'],
  ['ogDescription', 'property', 'og:description'],
  ['ogImage', 'property', 'og:image'],
  ['twitterTitle', 'name', 'twitter:title'],
  ['twitterDescription', 'name', 'twitter:description'],
  ['twitterImage', 'name', 'twitter:image'],
];

/** Mögliche Schlüssel in overrides.json für eine Router-URL ("/work/hr", "/home/"). */
export function pageKeys(url: string): string[] {
  const path = '/' + url.split(/[?#]/)[0].replace(/^\/+|\/+$/g, '');
  return path === '/' ? ['/'] : [path + '/', path];
}

/** Bildadresse ohne Host, Query und Ghost-Grössenvarianten. */
export function normalizeMediaUrl(input: string): string {
  let u = (input || '').trim().replace(/^__GHOST_URL__/, '');
  u = u.replace(/^(?:https?:)?\/\/[^/]+/i, '').replace(/[?#].*$/, '');
  u = u.replace(/\/size\/w\d+(?:h\d+)?\//, '/').replace(/\/format\/[a-z0-9]+\//i, '/');
  return u && !u.startsWith('/') ? '/' + u : u;
}

function str(v: unknown): string {
  return typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
}

/** Überschreibt Titel und Meta-Tags im Kopf des Dokuments. Gibt die Zahl der Änderungen zurück. */
export function applyPageOverride(doc: Document, o: PageOverride): number {
  const head = doc.head;
  let n = 0;
  const title = str(o.title);
  if (title && doc.title !== title) {
    doc.title = title;
    n++;
  }
  const upsert = (selector: string, create: () => HTMLElement, attr: string, value: string) => {
    let el = head.querySelector<HTMLElement>(selector);
    if (!el) {
      el = create();
      el.setAttribute('data-nexpt-seo', '');
      head.appendChild(el);
    }
    if (el.getAttribute(attr) !== value) {
      el.setAttribute(attr, value);
      n++;
    }
  };
  for (const [field, attr, key] of META) {
    const value = str(o[field]);
    if (!value) continue;
    upsert(
      `meta[${attr}="${key}"]`,
      () => {
        const m = doc.createElement('meta');
        m.setAttribute(attr, key);
        return m;
      },
      'content',
      value,
    );
  }
  const canonical = str(o.canonical);
  if (canonical) {
    upsert(
      'link[rel="canonical"]',
      () => {
        const l = doc.createElement('link');
        l.rel = 'canonical';
        return l;
      },
      'href',
      canonical,
    );
  }
  if (o.noindex === true) {
    const robots = head.querySelector<HTMLElement>('meta[name="robots"]');
    const current = robots?.getAttribute('content') ?? '';
    if (!/(^|,)\s*noindex\s*(,|$)/i.test(current)) {
      const parts = current.split(',').map((p) => p.trim()).filter(Boolean);
      const i = parts.findIndex((p) => p.toLowerCase() === 'index');
      if (i >= 0) parts[i] = 'noindex';
      else parts.unshift('noindex');
      if (!parts.some((p) => p.toLowerCase() === 'follow' || p.toLowerCase() === 'nofollow')) {
        parts.push('follow');
      }
      upsert(
        'meta[name="robots"]',
        () => {
          const m = doc.createElement('meta');
          m.setAttribute('name', 'robots');
          return m;
        },
        'content',
        parts.join(','),
      );
    }
  }
  return n;
}

/** Setzt alt/title an <img> mit passender Adresse (src, srcset). */
export function applyMediaOverrides(root: ParentNode, media: NonNullable<Overrides['media']>): number {
  let n = 0;
  for (const img of Array.from(root.querySelectorAll('img'))) {
    const candidates = [
      img.getAttribute('src'),
      img.getAttribute('data-src'),
      ...(img.getAttribute('srcset') ?? '').split(',').map((p) => p.trim().split(/\s+/)[0]),
    ].filter((u): u is string => !!u);
    const key = candidates.map(normalizeMediaUrl).find((u) => Object.hasOwn(media, u));
    if (!key) continue;
    const alt = str(media[key].alt);
    const title = str(media[key].title);
    if (alt && img.getAttribute('alt') !== alt) {
      img.setAttribute('alt', alt);
      n++;
    }
    if (title && img.getAttribute('title') !== title) {
      img.setAttribute('title', title);
      n++;
    }
  }
  return n;
}

/**
 * Lädt im Browser einmal /seo-public/overrides.json und wendet die Werte für die aktuelle
 * Route an. Der Prerender bleibt unverändert, Fehler werden still ignoriert.
 */
@Injectable({ providedIn: 'root' })
export class SeoOverrides {
  private readonly document = inject(DOCUMENT);
  private readonly browser = isPlatformBrowser(inject(PLATFORM_ID));
  private data: Promise<Overrides | null> | null = null;
  private url = '';
  private observer?: MutationObserver;
  private scheduled = false;

  async apply(url: string): Promise<void> {
    if (!this.browser) return;
    this.url = url;
    const data = await (this.data ??= this.load());
    if (!data || url !== this.url) return;
    const key = pageKeys(url).find((k) => data.pages && Object.hasOwn(data.pages, k));
    if (key) applyPageOverride(this.document, data.pages![key]);
    if (data.media && Object.keys(data.media).length) {
      applyMediaOverrides(this.document, data.media);
      this.observe(data.media);
    }
  }

  private async load(): Promise<Overrides | null> {
    try {
      const res = await fetch('/seo-public/overrides.json', {
        signal: AbortSignal.timeout(3000),
        headers: { Accept: 'application/json' },
      });
      if (!res.ok) return null;
      const json = await res.json();
      return json && typeof json === 'object' ? (json as Overrides) : null;
    } catch {
      return null;
    }
  }

  private observe(media: NonNullable<Overrides['media']>) {
    if (this.observer || typeof MutationObserver === 'undefined') return;
    this.observer = new MutationObserver(() => {
      if (this.scheduled) return;
      this.scheduled = true;
      requestAnimationFrame(() => {
        this.scheduled = false;
        applyMediaOverrides(this.document, media);
      });
    });
    this.observer.observe(this.document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src', 'srcset'],
    });
  }
}
