import type {
  AnalysisGroup,
  AnalysisItem,
  ItemStatus,
  Light,
  SeoFields,
  SeoPageItem,
} from './seo.types';

/** Ampel aus einem Score (Text oder Zahl 0 bis 100). Fehlt der Score, entscheiden die Prüfungen. */
export function lightFromGroup(g: AnalysisGroup | null | undefined): Light {
  if (!g) return 'none';
  const s = g.score;
  if (s === 'good' || s === 'ok' || s === 'bad') return s;
  if (typeof s === 'number' && Number.isFinite(s)) return s >= 70 ? 'good' : s >= 40 ? 'ok' : 'bad';
  return lightFromItems(g.items ?? []);
}

export function lightFromItems(items: { status: ItemStatus }[]): Light {
  if (!items.length) return 'none';
  if (items.some((i) => i.status === 'bad')) return 'bad';
  if (items.some((i) => i.status === 'ok')) return 'ok';
  return 'good';
}

export const LIGHT_LABEL: Record<Light, string> = {
  good: 'gut',
  ok: 'verbesserungswürdig',
  bad: 'Probleme',
  none: 'nicht analysiert',
};

export function normalizeLight(v: unknown): Light {
  return v === 'good' || v === 'ok' || v === 'bad' ? v : 'none';
}

/** Rangfolge zum Sortieren: schlecht zuerst. */
export const lightRank = (l: Light): number => ({ bad: 0, ok: 1, good: 2, none: 3 })[l];

export interface ItemGroups {
  bad: AnalysisItem[];
  ok: AnalysisItem[];
  good: AnalysisItem[];
}
export function groupItems(items: AnalysisItem[] | undefined): ItemGroups {
  const g: ItemGroups = { bad: [], ok: [], good: [] };
  for (const i of items ?? []) (g[i.status] ?? g.ok).push(i);
  return g;
}

// ---- Längen und Pixelbreite ----

/** Grobe Zeichenbreiten (Arial, 20 px, wie bei Google-Titeln). */
const NARROW = new Set("iljtf.,:;!|'` ()[]{}/\\-".split(''));
const WIDE = new Set('mwMW@%'.split(''));
export function pixelWidth(text: string, fontPx = 20): number {
  let w = 0;
  for (const ch of text) {
    if (NARROW.has(ch)) w += 0.28;
    else if (WIDE.has(ch)) w += 0.85;
    else if (ch >= 'A' && ch <= 'Z') w += 0.68;
    else if (ch >= '0' && ch <= '9') w += 0.56;
    else w += 0.52;
  }
  return Math.round(w * fontPx);
}

export type FieldKind = 'title' | 'description';
export interface LengthInfo {
  len: number;
  px: number;
  maxPx: number;
  /** Anteil 0 bis 100 für den Balken. */
  pct: number;
  level: 'good' | 'ok' | 'bad';
  hint: string;
}

const LIMITS = {
  title: { minLen: 30, maxLen: 60, maxPx: 580, hardPx: 640 },
  description: { minLen: 70, maxLen: 160, maxPx: 920, hardPx: 1000 },
} as const;

export function lengthInfo(kind: FieldKind, text: string, mobile = false): LengthInfo {
  const L = LIMITS[kind];
  const len = text.trim().length;
  const px = pixelWidth(text.trim(), kind === 'title' ? 20 : 11);
  // Beschreibungen werden wie bei Yoast mit verkleinerter Schrift gemessen. Mobil ist es enger.
  const maxPx = kind === 'description' && mobile ? 680 : L.maxPx;
  const hardPx = kind === 'description' && mobile ? 740 : L.hardPx;
  const pct = Math.min(100, Math.round((px / maxPx) * 100));
  let level: LengthInfo['level'];
  let hint: string;
  if (len === 0) {
    level = 'bad';
    hint = kind === 'title' ? 'Der SEO-Titel fehlt.' : 'Die Meta-Beschreibung fehlt.';
  } else if (px > hardPx) {
    level = 'bad';
    hint = 'Zu lang, Google kürzt den Text ab.';
  } else if (px > maxPx || len < L.minLen) {
    level = 'ok';
    hint =
      len < L.minLen ? 'Etwas kurz, nutze mehr Platz.' : 'Fast zu lang, wird eventuell gekürzt.';
  } else {
    level = 'good';
    hint = 'Die Länge passt.';
  }
  return { len, px, maxPx, pct: Math.max(len ? 4 : 0, pct), level, hint };
}

/** Ampel für Tabellen: nur nach Zeichenzahl. */
export function lengthLevel(kind: FieldKind, text: string): 'good' | 'ok' | 'bad' {
  return lengthInfo(kind, text).level;
}

// ---- Entprellen ----

export class Debouncer {
  private t: ReturnType<typeof setTimeout> | null = null;
  constructor(readonly ms = 800) {}
  schedule(fn: () => void) {
    this.cancel();
    this.t = setTimeout(() => {
      this.t = null;
      fn();
    }, this.ms);
  }
  cancel() {
    if (this.t !== null) clearTimeout(this.t);
    this.t = null;
  }
  get pending() {
    return this.t !== null;
  }
}

// ---- Sonstiges ----

export const SEO_KEYS = [
  'focusKeyphrase',
  'metaTitle',
  'metaDescription',
  'canonical',
  'noindex',
  'ogTitle',
  'ogDescription',
  'ogImage',
  'twitterTitle',
  'twitterDescription',
  'twitterImage',
] as const satisfies readonly (keyof SeoFields)[];

/** Füllt leere Felder aus `seed` (z. B. Werte aus dem Editor). Gesetzte Werte bleiben. */
export function mergeSeed(seo: SeoFields, seed: Partial<SeoFields> | null | undefined): SeoFields {
  if (!seed) return seo;
  const out = { ...seo };
  for (const k of SEO_KEYS) {
    if (k === 'noindex') {
      if (!out.noindex && seed.noindex) out.noindex = true;
    } else if (!out[k] && typeof seed[k] === 'string') out[k] = seed[k] as string;
  }
  return out;
}

/** Füllt fehlende Felder, damit unvollständige Serverantworten das Formular nicht brechen. */
export function normalizeSeo(raw: Partial<SeoFields> | null | undefined): SeoFields {
  const out: SeoFields = {
    focusKeyphrase: '',
    metaTitle: '',
    metaDescription: '',
    canonical: '',
    noindex: false,
    ogTitle: '',
    ogDescription: '',
    ogImage: '',
    twitterTitle: '',
    twitterDescription: '',
    twitterImage: '',
  };
  if (!raw) return out;
  for (const k of SEO_KEYS) {
    if (k === 'noindex') out.noindex = !!raw.noindex;
    else out[k] = typeof raw[k] === 'string' ? (raw[k] as string) : '';
  }
  return out;
}

export function seoEqual(a: SeoFields, b: SeoFields): boolean {
  return SEO_KEYS.every((k) => a[k] === b[k]);
}

export const pathOf = (url: string): string => {
  try {
    return new URL(url, 'https://nexpt.ch').pathname;
  } catch {
    return url;
  }
};

export const kindLabel = (k: SeoPageItem['kind']): string =>
  k === 'site' ? 'Website' : k === 'ghost-post' ? 'Beitrag' : 'Seite';

/** Hinweis zur Lesbarkeit des Flesch-Werts (deutsch). */
export function fleschLabel(v: number | undefined): string {
  if (v === undefined || !Number.isFinite(v)) return '';
  if (v >= 70) return 'leicht';
  if (v >= 50) return 'mittel';
  if (v >= 30) return 'schwer';
  return 'sehr schwer';
}

/** Kürzt Text auf eine Pixelbreite und hängt «…» an, wie es Google anzeigt. */
export function truncatePx(text: string, maxPx: number, fontPx: number): string {
  if (pixelWidth(text, fontPx) <= maxPx) return text;
  let out = '';
  for (const ch of text) {
    if (pixelWidth(out + ch + '…', fontPx) > maxPx) break;
    out += ch;
  }
  return out.trimEnd() + '…';
}

/** «nexpt.ch › work › hr» aus einer Adresse oder einem Pfad. */
export function breadcrumb(url: string): string {
  let host = 'nexpt.ch';
  let path = url;
  try {
    const u = new URL(url, 'https://nexpt.ch');
    host = u.host;
    path = u.pathname;
  } catch {
    /* roh lassen */
  }
  const parts = path.split('/').filter(Boolean);
  return [host, ...parts].join(' › ');
}

export function hostOf(url: string): string {
  try {
    return new URL(url, 'https://nexpt.ch').host;
  } catch {
    return 'nexpt.ch';
  }
}

/**
 * Fehlt die Fokus-Keyphrase, melden alle keyphrase-abhängigen Prüfungen dasselbe.
 * Sie werden zu einem Eintrag mit `children` zusammengefasst.
 */
export function collapseKeyphrase(items: AnalysisItem[]): AnalysisItem[] {
  const set = items.find((i) => i.id === 'keyphrase-set');
  if (!set || set.status !== 'bad') return items;
  const kids = items.filter((i) => i.id.startsWith('keyphrase-'));
  const merged: AnalysisItem = {
    id: 'keyphrase-missing',
    status: 'bad',
    title: 'Fokus-Keyphrase fehlt',
    text: `${kids.length} Prüfungen warten darauf. Lege oben eine Keyphrase fest.`,
    children: kids,
  };
  const out: AnalysisItem[] = [];
  let placed = false;
  for (const i of items) {
    if (i.id.startsWith('keyphrase-')) {
      if (!placed) out.push(merged);
      placed = true;
    } else out.push(i);
  }
  return out;
}
