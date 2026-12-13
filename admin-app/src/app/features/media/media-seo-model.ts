// Reine Logik für die SEO-Pflege der Mediathek (ohne Angular, gut testbar).
import { MediaItem, normalizeUrl } from './media-model';

export interface MediaMeta {
  url: string;
  alt: string;
  title: string;
  caption: string;
  description: string;
  updatedAt: string | null;
  appliedAt?: string | null;
}

export type MetaMap = ReadonlyMap<string, MediaMeta>;
export type SeoFilter = 'all' | 'noalt' | 'alt' | 'unapplied';

export const SEO_LIMITS = { alt: 300, title: 120, caption: 500, description: 1000 } as const;
/** Empfehlung für den Alt-Text. */
export const ALT_RECOMMENDED = 125;

export interface ApplyTarget {
  label: string;
  url?: string;
  changed: number;
  error?: string;
}
export interface ApplyResult {
  connector: string;
  targets: ApplyTarget[];
}

export const emptyMeta = (url: string): MediaMeta => ({
  url,
  alt: '',
  title: '',
  caption: '',
  description: '',
  updatedAt: null,
  appliedAt: null,
});

/** Schlüssel für die Metadaten: Adresse wie im Vertrag (ohne Host, ohne Grössenvariante). */
export const metaKey = (url: string) => normalizeUrl(url);

export const metaOf = (map: MetaMap, url: string): MediaMeta =>
  map.get(metaKey(url)) ?? emptyMeta(metaKey(url));

export const hasAlt = (m: MediaMeta | undefined) => !!m?.alt?.trim();

/** Gespeichert, aber noch nicht (oder vor der letzten Änderung) angewendet. */
export function isUnapplied(m: MediaMeta | undefined): boolean {
  if (!m || !m.updatedAt) return false;
  if (!m.appliedAt) return true;
  return Date.parse(m.appliedAt) < Date.parse(m.updatedAt);
}

/** Alt-Text ist Pflicht, wenn das Bild als <img> (Seite) oder im Beitrag vorkommt. */
export function altRequired(i: Pick<MediaItem, 'ext' | 'usedIn'>): boolean {
  return needsAlt(i) && i.usedIn.some((u) => u.kind === 'seite' || u.kind === 'beitrag');
}

export type SeoBadge = 'ok' | 'noalt' | 'unapplied' | 'unused' | 'notneeded';

/** Status für Badge und Tabelle. Ungenutzte und nur in Meta/CSS genutzte Bilder sind kein Fehler. */
export function itemSeoStatus(
  i: Pick<MediaItem, 'ext' | 'usedIn'>,
  m: MediaMeta | undefined,
): SeoBadge {
  if (hasAlt(m)) return isUnapplied(m) ? 'unapplied' : 'ok';
  if (altRequired(i)) return 'noalt';
  return i.usedIn.length ? 'notneeded' : 'unused';
}

export function seoStatus(m: MediaMeta | undefined): 'ok' | 'noalt' | 'unapplied' {
  if (!hasAlt(m)) return 'noalt';
  return isUnapplied(m) ? 'unapplied' : 'ok';
}

/** Videos und Icons brauchen keinen Alt-Text. */
export const needsAlt = (i: Pick<MediaItem, 'ext'>) => !['mp4', 'webm', 'ico'].includes(i.ext);

export function filterBySeo(items: MediaItem[], map: MetaMap, f: SeoFilter): MediaItem[] {
  if (f === 'all') return items;
  return items.filter((i) => {
    const m = map.get(metaKey(i.url));
    if (f === 'noalt') return altRequired(i) && !hasAlt(m);
    if (f === 'alt') return hasAlt(m);
    return isUnapplied(m);
  });
}

export function countNoAlt(items: MediaItem[], map: MetaMap): number {
  return filterBySeo(items, map, 'noalt').length;
}

export function noAltText(n: number): string {
  return `${n} ${n === 1 ? 'Bild' : 'Bilder'} ohne Alt-Text`;
}

/** Vorschlag aus dem Dateinamen: «Team-Foto_2026.jpg» wird zu «Team Foto 2026». Leer bei Zufallsnamen. */
export function altFromFilename(name: string): string {
  const base = name
    .replace(/\.[a-z0-9]+$/i, '')
    .replace(/-?\d+x\d+$/i, '')
    .replace(/[-_.+]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!base || /^[\d\s]+$/.test(base) || /^[0-9a-f]{12,}$/i.test(base.replace(/\s/g, '')))
    return '';
  if (/^(img|dsc|image|bild|screenshot|scan)\s*\d*$/i.test(base)) return '';
  return base.charAt(0).toUpperCase() + base.slice(1);
}

/** Alt-Text aus gespeicherten Daten, sonst aus Beiträgen, sonst aus dem Dateinamen. */
export function altSuggestion(
  item: Pick<MediaItem, 'url' | 'name'>,
  existing: ReadonlyMap<string, string>,
): { text: string; from: 'verwendung' | 'dateiname' } | null {
  const e = existing.get(metaKey(item.url));
  if (e) return { text: e, from: 'verwendung' };
  const f = altFromFilename(item.name);
  return f ? { text: f, from: 'dateiname' } : null;
}

export function altCounterClass(len: number): 'ok' | 'warn' | 'bad' {
  if (len > SEO_LIMITS.alt) return 'bad';
  return len > ALT_RECOMMENDED ? 'warn' : 'ok';
}

export const sameMeta = (a: MediaMeta, b: MediaMeta) =>
  a.alt === b.alt &&
  a.title === b.title &&
  a.caption === b.caption &&
  a.description === b.description;

export function changedTotal(results: ApplyResult[]): { changed: number; errors: number } {
  let changed = 0;
  let errors = 0;
  for (const r of results)
    for (const t of r.targets) {
      changed += t.changed || 0;
      if (t.error) errors++;
    }
  return { changed, errors };
}
