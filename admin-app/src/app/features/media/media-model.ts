// Typen und reine Logik für die Mediathek (ohne Angular-Abhängigkeiten, gut testbar).
export type MediaSource = 'website' | 'ghost' | 'theme';
export type UsageKind = 'seite' | 'css' | 'meta' | 'beitrag';

export interface MediaUsage {
  kind: UsageKind;
  label: string;
  /** Beitrag/Seite: Pfad in der Admin-App (/posts/edit/<id>), Website: Seitenpfad (/work/hr/), sonst leer. */
  url: string;
  /** true, wenn das Bild in einem Beitrag ohne Alt-Text eingebunden ist. */
  noAlt?: boolean;
}

export interface MediaItem {
  url: string;
  source: MediaSource;
  name: string;
  ext: string;
  bytes: number | null;
  width: number | null;
  height: number | null;
  mtime: string | null;
  usedIn: MediaUsage[];
}

export type UsageFilter = 'all' | 'used' | 'unused';
export type SortKey = 'name' | 'date' | 'size' | 'uses';
export interface MediaFilter {
  source: MediaSource | 'all';
  usage: UsageFilter;
  q: string;
  sort: SortKey;
  desc: boolean;
}

export const SOURCE_LABEL: Record<MediaSource, string> = {
  website: 'Website',
  ghost: 'Blog (Ghost)',
  theme: 'Blog-Theme',
};
export const KIND_LABEL: Record<UsageKind, string> = {
  seite: 'Seite',
  css: 'Stylesheet',
  meta: 'Meta-Angabe',
  beitrag: 'Beitrag',
};
const VIDEO = new Set(['mp4', 'webm']);

export const isVideo = (i: Pick<MediaItem, 'ext'>) => VIDEO.has(i.ext);
export const isPickable = (i: Pick<MediaItem, 'ext'>) => !VIDEO.has(i.ext) && i.ext !== 'ico';

export function formatBytes(b: number | null | undefined): string {
  if (b == null) return 'unbekannt';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(b < 10240 ? 1 : 0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}

export function nameOf(url: string): string {
  const clean = url.split(/[?#]/)[0];
  try {
    return decodeURIComponent(clean.substring(clean.lastIndexOf('/') + 1));
  } catch {
    return clean.substring(clean.lastIndexOf('/') + 1);
  }
}
export const extOf = (url: string) =>
  (/\.([a-z0-9]+)(?:[?#]|$)/i.exec(url)?.[1] ?? '').toLowerCase();

/**
 * Bringt Bildadressen in die Form des Index: ohne Host der eigenen Seite, ohne Query,
 * ohne __GHOST_URL__ und ohne Ghost-Grössenvarianten (/content/images/size/w600/…).
 * Fremde Hosts bleiben unverändert.
 */
export function normalizeUrl(raw: string): string {
  let u = raw
    .trim()
    .replace(/^__GHOST_URL__/, '')
    .replace(/&amp;/g, '&');
  u = u.replace(/^https?:\/\/(?:www\.)?nexpt\.ch(?=\/|$)/i, '');
  if (typeof location !== 'undefined' && location.origin && u.startsWith(location.origin))
    u = u.slice(location.origin.length);
  if (u.startsWith('/')) {
    u = u
      .split(/[?#]/)[0]
      .replace(/^\/content\/images\/size\/w\d+(?:h\d+)?\/(?:format\/\w+\/)?/, '/content/images/');
    try {
      u = decodeURI(u);
    } catch {
      /* unverändert */
    }
  }
  return u;
}

export interface ImgRef {
  url: string;
  hasAlt: boolean;
}

/** Alle Bilder aus Beitrags-HTML: <img src/srcset>, <source srcset>, Video-Poster. */
export function extractImages(html: string | null | undefined): ImgRef[] {
  if (!html) return [];
  const out = new Map<string, boolean>();
  const put = (u: string, alt: boolean) => {
    const n = normalizeUrl(u);
    if (n) out.set(n, (out.get(n) ?? false) || alt);
  };
  for (const m of html.matchAll(/<img\b[^>]*>/gi)) {
    const tag = m[0];
    const alt = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    const hasAlt = !!(alt && (alt[1] ?? alt[2] ?? '').trim());
    const src = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (src) put(src[1] ?? src[2], hasAlt);
    const set = /\bsrcset\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(tag);
    if (set)
      for (const part of (set[1] ?? set[2]).split(',')) {
        const u = part.trim().split(/\s+/)[0];
        if (u) put(u, hasAlt);
      }
  }
  for (const m of html.matchAll(
    /<(?:source|video)\b[^>]*?\b(?:srcset|src|poster)\s*=\s*(?:"([^"]*)"|'([^']*)')/gi,
  ))
    put(m[1] ?? m[2], true);
  return [...out].map(([url, hasAlt]) => ({ url, hasAlt }));
}

export interface GhostDoc {
  id: string;
  title: string;
  kind: 'posts' | 'pages';
  html?: string | null;
  feature_image?: string | null;
  feature_image_alt?: string | null;
  og_image?: string | null;
  twitter_image?: string | null;
}

/** Verwendungen aus Ghost-Beiträgen und -Seiten, je normalisierter Adresse. */
export function usagesFromDocs(docs: GhostDoc[]): Map<string, MediaUsage[]> {
  const map = new Map<string, MediaUsage[]>();
  const add = (url: string | null | undefined, u: MediaUsage) => {
    if (!url) return;
    const key = normalizeUrl(url);
    const list = map.get(key) ?? [];
    if (!list.some((x) => x.label === u.label && x.url === u.url)) list.push(u);
    map.set(key, list);
  };
  for (const d of docs) {
    const link = `/${d.kind}/edit/${d.id}`;
    const what = d.kind === 'posts' ? 'Beitrag' : 'Seite';
    const base = `${what} «${d.title || 'Ohne Titel'}»`;
    add(d.feature_image, {
      kind: 'beitrag',
      label: `${base}, Titelbild`,
      url: link,
      noAlt: !(d.feature_image_alt ?? '').trim(),
    });
    add(d.og_image, { kind: 'meta', label: `${base}, Social-Bild (og:image)`, url: link });
    add(d.twitter_image, { kind: 'meta', label: `${base}, Twitter-Bild`, url: link });
    for (const r of extractImages(d.html))
      add(r.url, { kind: 'beitrag', label: `${base}, im Text`, url: link, noAlt: !r.hasAlt });
  }
  return map;
}

/** Index-Einträge mit Ghost-Verwendungen und neu gefundenen Ghost-Bildern zusammenführen. */
export function mergeItems(
  index: MediaItem[],
  ghost: Map<string, MediaUsage[]>,
  extra: MediaItem[] = [],
): MediaItem[] {
  const byUrl = new Map<string, MediaItem>();
  for (const i of [...index, ...extra]) {
    const key = i.source + '|' + i.url;
    if (!byUrl.has(key)) byUrl.set(key, { ...i, usedIn: [...(i.usedIn ?? [])] });
  }
  const pick = (url: string) => byUrl.get('ghost|' + url) ?? byUrl.get('website|' + url);
  for (const [url, uses] of ghost) {
    let item = pick(url);
    if (!item && url.startsWith('/content/') && /^\/content\/(images|media|files)\//.test(url)) {
      item = {
        url,
        source: 'ghost',
        name: nameOf(url),
        ext: extOf(url),
        bytes: null,
        width: null,
        height: null,
        mtime: null,
        usedIn: [],
      };
      byUrl.set('ghost|' + url, item);
    }
    if (item) item.usedIn.push(...uses);
  }
  return [...byUrl.values()];
}

export function applyFilter(items: MediaItem[], f: MediaFilter): MediaItem[] {
  const q = f.q.trim().toLowerCase();
  const list = items.filter(
    (i) =>
      (f.source === 'all' || i.source === f.source) &&
      (f.usage === 'all' || (f.usage === 'used') === i.usedIn.length > 0) &&
      (!q ||
        i.url.toLowerCase().includes(q) ||
        i.usedIn.some((u) => u.label.toLowerCase().includes(q))),
  );
  const dir = f.desc ? -1 : 1;
  const cmp: Record<SortKey, (a: MediaItem, b: MediaItem) => number> = {
    name: (a, b) => a.name.localeCompare(b.name, 'de', { numeric: true }),
    date: (a, b) => (a.mtime ?? '').localeCompare(b.mtime ?? ''),
    size: (a, b) => (a.bytes ?? -1) - (b.bytes ?? -1),
    uses: (a, b) => a.usedIn.length - b.usedIn.length,
  };
  return list.sort((a, b) => dir * cmp[f.sort](a, b) || a.name.localeCompare(b.name));
}

export function counterText(total: number, unused: number): string {
  return `${total} ${total === 1 ? 'Bild' : 'Bilder'}, ${unused} ungenutzt`;
}

/** Aus den Einstellungen die Bildwerte lesen (icon, logo, cover_image). */
export function usagesFromSettings(
  settings: { key: string; value: unknown }[],
): Map<string, MediaUsage[]> {
  const labels: Record<string, string> = {
    icon: 'Blog-Einstellungen, Icon',
    logo: 'Blog-Einstellungen, Logo',
    cover_image: 'Blog-Einstellungen, Titelbild',
  };
  const map = new Map<string, MediaUsage[]>();
  for (const s of settings) {
    if (labels[s.key] && typeof s.value === 'string' && s.value)
      map.set(normalizeUrl(s.value), [{ kind: 'meta', label: labels[s.key], url: '/settings' }]);
  }
  return map;
}

/** Vorhandene Alt-Texte aus Beiträgen und Seiten, je normalisierter Adresse (erster nicht leerer Wert gewinnt). */
export function altsFromDocs(docs: GhostDoc[]): Map<string, string> {
  const map = new Map<string, string>();
  const put = (url: string, alt: string) => {
    const a = alt.trim();
    if (!a) return;
    const k = normalizeUrl(url);
    if (!map.has(k)) map.set(k, a);
  };
  const unescape = (t: string) =>
    t
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&');
  for (const d of docs) {
    if (d.feature_image && d.feature_image_alt) put(d.feature_image, d.feature_image_alt);
    for (const m of (d.html ?? '').matchAll(/<img\b[^>]*>/gi)) {
      const alt = /\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[0]);
      const src = /\bsrc\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(m[0]);
      if (alt && src) put(src[1] ?? src[2], unescape(alt[1] ?? alt[2] ?? ''));
    }
  }
  return map;
}
