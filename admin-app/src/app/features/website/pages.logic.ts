import {
  groupItems,
  kindLabel,
  lengthLevel,
  lightFromGroup,
  lightRank,
  pathOf,
} from '../../shared/seo/seo.logic';
import type {
  AnalysisItem,
  AnalysisResult,
  Light,
  PageKind,
  SeoCurrent,
  SeoFields,
  SeoPageItem,
} from '../../shared/seo/seo.types';

/** Zusatzdaten einer Seite, die erst die Analyse liefert. */
export interface Detail {
  analysis: AnalysisResult | null;
  current: SeoCurrent | null;
  seo: SeoFields | null;
  http: number | null;
  error?: string;
}

export interface PageRow {
  key: string;
  kind: PageKind;
  type: string;
  url: string;
  path: string;
  title: string;
  seoLight: Light;
  readLight: Light;
  keyphrase: string;
  metaTitle: string;
  titleLevel: Light;
  metaDesc: string;
  descLevel: Light;
  words: number | null;
  h1: number | null;
  canonical: string;
  ogImage: string;
  http: number | null;
  status: string;
  appliedAt: string | null;
  analyzed: boolean;
  /** Der echte SEO-Stand (Titel, Beschreibung) wurde geladen. */
  loaded: boolean;
  /** Anzahl Prüfungen mit Status «bad». */
  problems: number;
}

const num = (v: unknown): number | null => {
  const n = typeof v === 'string' ? parseInt(v, 10) : v;
  return typeof n === 'number' && Number.isFinite(n) ? n : null;
};

export function buildRow(item: SeoPageItem, d?: Detail): PageRow {
  const a = d?.analysis ?? null;
  const cur = d?.current ?? null;
  const seo = d?.seo ?? item.seo;
  const metaTitle = cur?.title || seo.metaTitle || '';
  const metaDesc = cur?.metaDescription || seo.metaDescription || '';
  const seoLight: Light = a ? lightFromGroup(a.seo) : item.scores.seo;
  const readLight: Light = a ? lightFromGroup(a.readability) : item.scores.readability;
  const bad = [...(a?.seo.items ?? []), ...(a?.readability.items ?? [])].filter(
    (i) => i.status === 'bad',
  ).length;
  return {
    key: item.key,
    kind: item.kind,
    type: kindLabel(item.kind),
    url: item.url,
    path: pathOf(item.url),
    title: item.title || item.url,
    seoLight,
    readLight,
    keyphrase: seo.focusKeyphrase ?? '',
    metaTitle,
    titleLevel: metaTitle ? lengthLevel('title', metaTitle) : 'bad',
    metaDesc,
    descLevel: metaDesc ? lengthLevel('description', metaDesc) : 'bad',
    words: num(a?.stats.words) ?? num(cur?.wordCount),
    h1: num(a?.stats.headings?.h1) ?? num(cur?.h1),
    canonical: cur?.canonical || seo.canonical || '',
    ogImage: a?.social?.og?.image || seo.ogImage || '',
    http: d?.http ?? null,
    status: item.status,
    appliedAt: item.appliedAt,
    analyzed: !!a,
    loaded: !!cur,
    problems: bad,
  };
}

export interface RowFilter {
  type: 'all' | PageKind;
  light: 'all' | Light;
  noKeyphrase: boolean;
  problems: boolean;
  search: string;
}
export const EMPTY_FILTER: RowFilter = {
  type: 'all',
  light: 'all',
  noKeyphrase: false,
  problems: false,
  search: '',
};

export function filterRows(rows: PageRow[], f: RowFilter): PageRow[] {
  const q = f.search.trim().toLowerCase();
  return rows.filter((r) => {
    if (f.type !== 'all' && r.kind !== f.type) return false;
    if (f.light !== 'all' && r.seoLight !== f.light) return false;
    if (f.noKeyphrase && r.keyphrase.trim()) return false;
    if (f.problems && !(r.seoLight === 'bad' || r.readLight === 'bad' || r.problems > 0))
      return false;
    if (q && !`${r.title} ${r.url} ${r.keyphrase} ${r.metaTitle}`.toLowerCase().includes(q))
      return false;
    return true;
  });
}

export type SortKey =
  | 'title'
  | 'type'
  | 'seo'
  | 'read'
  | 'keyphrase'
  | 'metaTitle'
  | 'metaDesc'
  | 'words'
  | 'h1'
  | 'http'
  | 'applied';

export function sortRows(rows: PageRow[], key: SortKey, dir: 'asc' | 'desc'): PageRow[] {
  const val = (r: PageRow): string | number => {
    switch (key) {
      case 'title':
        return r.title.toLowerCase();
      case 'type':
        return r.type;
      case 'seo':
        return lightRank(r.seoLight);
      case 'read':
        return lightRank(r.readLight);
      case 'keyphrase':
        return r.keyphrase.toLowerCase();
      case 'metaTitle':
        return r.metaTitle.length;
      case 'metaDesc':
        return r.metaDesc.length;
      case 'words':
        return r.words ?? -1;
      case 'h1':
        return r.h1 ?? -1;
      case 'http':
        return r.http ?? -1;
      case 'applied':
        return r.appliedAt ?? '';
    }
  };
  const m = dir === 'asc' ? 1 : -1;
  return [...rows].sort((a, b) => {
    const x = val(a);
    const y = val(b);
    const c =
      typeof x === 'number' && typeof y === 'number'
        ? x - y
        : String(x).localeCompare(String(y), 'de');
    return c * m || a.title.localeCompare(b.title, 'de');
  });
}

export interface Summary {
  total: number;
  seo: Record<Light, number>;
  read: Record<Light, number>;
  noKeyphrase: number;
}
export function summarize(rows: PageRow[]): Summary {
  const z = (): Record<Light, number> => ({ good: 0, ok: 0, bad: 0, none: 0 });
  const s: Summary = { total: rows.length, seo: z(), read: z(), noKeyphrase: 0 };
  for (const r of rows) {
    s.seo[r.seoLight]++;
    s.read[r.readLight]++;
    if (!r.keyphrase.trim()) s.noKeyphrase++;
  }
  return s;
}

// ---- CSV ----
const CSV_HEAD = [
  'Seite',
  'Adresse',
  'Typ',
  'SEO',
  'Lesbarkeit',
  'Fokus-Keyphrase',
  'Titel',
  'Titel Zeichen',
  'Beschreibung',
  'Beschreibung Zeichen',
  'Wörter',
  'H1',
  'Canonical',
  'og:image',
  'Status',
  'Angewendet',
];
const LIGHT_CSV: Record<Light, string> = { good: 'gut', ok: 'ok', bad: 'schlecht', none: '' };

export function csvCell(v: string | number | null): string {
  if (v === null) return '';
  let s = String(v);
  // Schutz vor Formeln in Tabellenprogrammen.
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return /[";\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}

/** CSV mit Semikolon (Excel in der Schweiz), mit BOM für Umlaute. */
export function toCsv(rows: PageRow[]): string {
  const lines = [CSV_HEAD.map(csvCell).join(';')];
  for (const r of rows)
    lines.push(
      [
        r.title,
        r.url,
        r.type,
        LIGHT_CSV[r.seoLight],
        LIGHT_CSV[r.readLight],
        r.keyphrase,
        r.metaTitle,
        r.metaTitle.length,
        r.metaDesc,
        r.metaDesc.length,
        r.words,
        r.h1,
        r.canonical,
        r.ogImage,
        r.http ?? r.status,
        r.appliedAt ?? '',
      ]
        .map(csvCell)
        .join(';'),
    );
  return '﻿' + lines.join('\r\n') + '\r\n';
}

// ---- Sammelansicht ----
export interface ProblemPage {
  key: string;
  title: string;
  url: string;
  text: string;
}
export interface ProblemGroup {
  id: string;
  title: string;
  level: 'bad' | 'ok';
  pages: ProblemPage[];
}

export const NO_KEYPHRASE_ID = 'no-keyphrase';

/** Gruppiert alle Probleme (bad, optional auch ok) über alle Seiten nach Prüfung. */
export function groupProblems(
  items: SeoPageItem[],
  details: Record<string, Detail>,
  includeOk = true,
): ProblemGroup[] {
  const map = new Map<string, ProblemGroup>();
  const add = (
    it: SeoPageItem,
    i: Pick<AnalysisItem, 'id' | 'title' | 'text'>,
    level: 'bad' | 'ok',
  ) => {
    let g = map.get(i.id);
    if (!g) map.set(i.id, (g = { id: i.id, title: i.title, level, pages: [] }));
    if (level === 'bad') g.level = 'bad';
    g.pages.push({ key: it.key, title: it.title || it.url, url: it.url, text: i.text });
  };
  for (const it of items) {
    const d = details[it.key];
    const kp = d?.seo?.focusKeyphrase ?? it.seo.focusKeyphrase;
    if (!kp?.trim())
      add(
        it,
        {
          id: NO_KEYPHRASE_ID,
          title: 'ohne Fokus-Keyphrase',
          text: 'Es ist keine Fokus-Keyphrase gesetzt.',
        },
        'bad',
      );
    for (const grp of [d?.analysis?.seo, d?.analysis?.readability]) {
      const g = groupItems(grp?.items);
      for (const i of g.bad) add(it, i, 'bad');
      if (includeOk) for (const i of g.ok) add(it, i, 'ok');
    }
  }
  return [...map.values()].sort(
    (a, b) =>
      (a.level === b.level ? 0 : a.level === 'bad' ? -1 : 1) || b.pages.length - a.pages.length,
  );
}

export const groupHeadline = (g: ProblemGroup): string =>
  g.id === NO_KEYPHRASE_ID
    ? `${g.pages.length} ${g.pages.length === 1 ? 'Seite' : 'Seiten'} ${g.title}`
    : `${g.title} (${g.pages.length} ${g.pages.length === 1 ? 'Seite' : 'Seiten'})`;

// ---- Parallelität ----
/** Arbeitet `items` mit höchstens `limit` gleichzeitigen Aufrufen ab. */
export async function runPool<T>(
  items: T[],
  limit: number,
  fn: (item: T, index: number) => Promise<void>,
  cancelled: () => boolean = () => false,
): Promise<void> {
  let next = 0;
  const worker = async () => {
    while (!cancelled()) {
      const i = next++;
      if (i >= items.length) return;
      await fn(items[i], i);
    }
  };
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
}

// ---- Schlüssel ----
export interface ParsedKey {
  kind: 'site' | 'post' | 'page' | 'unknown';
  value: string;
}
export function parseKey(key: string): ParsedKey {
  if (key.startsWith('site:')) return { kind: 'site', value: key.slice(5) };
  const m = /^ghost:(post|page):(.+)$/.exec(key);
  return m ? { kind: m[1] as 'post' | 'page', value: m[2] } : { kind: 'unknown', value: key };
}

/** Analyse gilt als veraltet, wenn sie fehlt oder älter als 24 Stunden ist. */
export function isStale(analyzedAt: string | null | undefined, now = Date.now()): boolean {
  if (!analyzedAt) return true;
  const t = Date.parse(analyzedAt);
  return !Number.isFinite(t) || now - t > 24 * 3600 * 1000;
}
