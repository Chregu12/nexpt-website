export interface SitePage {
  path: string;
  label: string;
  repo?: string;
}

export const SITE_PAGES: SitePage[] = [
  { path: '/home', label: 'Startseite', repo: 'work' },
  { path: '/work/hr/', label: 'Nexpt HR', repo: 'hr' },
  { path: '/work/outline/', label: 'Outline', repo: 'outline' },
  { path: '/work/integration/', label: 'Integration', repo: 'integration' },
  { path: '/work/funktionen/', label: 'Funktionen', repo: 'funktionen' },
  { path: '/work/einsatzbereiche/', label: 'Einsatzbereiche', repo: 'einsatzbereiche' },
  { path: '/work/faq/', label: 'FAQ', repo: 'faq' },
  { path: '/work/wer-wir-sind/', label: 'Wer wir sind', repo: 'wer-wir-sind' },
  { path: '/work/kontakt/', label: 'Kontakt', repo: 'kontakt' },
  { path: '/work/arbeitsweise/', label: 'Arbeitsweise', repo: 'arbeitsweise' },
  { path: '/work/entwicklung/', label: 'Entwicklung', repo: 'entwicklung' },
  { path: '/blog/', label: 'Blog' },
];

export const DISCOVERY_FILES = [
  '/sitemap.xml',
  '/sitemap-pages.xml',
  '/llms.txt',
  '/robots.txt',
  '/knowledge-base.json',
];
export const FAVICON_FILES = [
  '/favicon.ico',
  '/favicon.svg',
  '/favicon-16.png',
  '/favicon-32.png',
  '/apple-touch-icon.png',
  '/icon-192.png',
  '/icon-512.png',
  '/site.webmanifest',
];

export const repoPath = (p: SitePage) => (p.repo ? `angular/src/app/pages/${p.repo}.html` : null);

export interface PageInfo {
  path: string;
  label: string;
  status: number;
  ok: boolean;
  ms: number;
  title: string;
  description: string;
  canonical: string;
  ogImage: string;
  h1: number;
  words: number;
  imagesNoAlt: number;
  error?: string;
}

export function emptyInfo(p: SitePage, status = 0, ms = 0, error?: string): PageInfo {
  return {
    path: p.path,
    label: p.label,
    status,
    ok: false,
    ms,
    title: '',
    description: '',
    canonical: '',
    ogImage: '',
    h1: 0,
    words: 0,
    imagesNoAlt: 0,
    error,
  };
}

/** Liest die SEO-relevanten Angaben aus einem HTML-Text. */
export function analyseHtml(p: SitePage, html: string, status: number, ms: number): PageInfo {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const meta = (sel: string) => doc.querySelector(sel)?.getAttribute('content')?.trim() ?? '';
  doc.querySelectorAll('script,style,noscript,template').forEach((n) => n.remove());
  const parts: string[] = [];
  if (doc.body) {
    const w = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT);
    for (let n = w.nextNode(); n; n = w.nextNode()) parts.push(n.textContent ?? '');
  }
  const text = parts.join(' ').replace(/\s+/g, ' ').trim();
  return {
    path: p.path,
    label: p.label,
    status,
    ok: status >= 200 && status < 300,
    ms,
    title: doc.querySelector('title')?.textContent?.trim() ?? '',
    description: meta('meta[name="description"]'),
    canonical: doc.querySelector('link[rel="canonical"]')?.getAttribute('href')?.trim() ?? '',
    ogImage: meta('meta[property="og:image"]'),
    h1: doc.querySelectorAll('h1').length,
    words: text ? text.split(' ').length : 0,
    imagesNoAlt: Array.from(doc.querySelectorAll('img')).filter((i) => !i.hasAttribute('alt'))
      .length,
  };
}

export type Light = 'ok' | 'warn' | 'bad';

export function descLight(len: number): Light {
  return len === 0 ? 'bad' : len < 50 || len > 160 ? 'warn' : 'ok';
}
export function titleLight(len: number): Light {
  return len === 0 ? 'bad' : len > 60 ? 'warn' : 'ok';
}

/** Pfade aus einer Sitemap (urlset oder sitemapindex). */
export function parseSitemap(xml: string): string[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  if (doc.querySelector('parsererror')) return [];
  return Array.from(doc.querySelectorAll('loc'))
    .map((l) => (l.textContent ?? '').trim())
    .filter(Boolean);
}

export const normPath = (u: string) => {
  let p = u;
  try {
    p = new URL(u, 'https://nexpt.ch').pathname;
  } catch {
    /* roh lassen */
  }
  p = p.replace(/\/+$/, '');
  return p === '' ? '/' : p;
};

export interface Issue {
  path: string;
  label: string;
  level: 'bad' | 'warn';
  text: string;
}

/** Bündelt Probleme. sitemap = alle <loc>-Einträge (leer = Sitemap nicht lesbar, dann keine Sitemap-Prüfung). */
export function findIssues(pages: PageInfo[], sitemap: string[]): Issue[] {
  const out: Issue[] = [];
  const add = (p: PageInfo, level: Issue['level'], text: string) =>
    out.push({ path: p.path, label: p.label, level, text });
  const inMap = new Set(sitemap.map(normPath));
  const titles = new Map<string, PageInfo[]>();
  for (const p of pages) {
    if (!p.ok) {
      add(p, 'bad', p.error ?? `Seite nicht erreichbar (Status ${p.status || 'keine Antwort'}).`);
      continue;
    }
    if (!p.title) add(p, 'bad', 'Titel fehlt.');
    else {
      if (p.title.length > 60)
        add(p, 'warn', `Titel ist ${p.title.length} Zeichen lang (empfohlen bis 60).`);
      titles.set(p.title, [...(titles.get(p.title) ?? []), p]);
    }
    if (!p.description) add(p, 'bad', 'Meta-Beschreibung fehlt.');
    else if (p.description.length < 50)
      add(
        p,
        'warn',
        `Beschreibung ist mit ${p.description.length} Zeichen sehr kurz (empfohlen 50 bis 160).`,
      );
    else if (p.description.length > 160)
      add(p, 'warn', `Beschreibung ist ${p.description.length} Zeichen lang (empfohlen bis 160).`);
    if (p.h1 === 0) add(p, 'bad', 'Keine H1-Überschrift.');
    else if (p.h1 > 1) add(p, 'warn', `${p.h1} H1-Überschriften, empfohlen ist genau eine.`);
    if (!p.canonical) add(p, 'warn', 'Canonical-Link fehlt.');
    if (!p.ogImage) add(p, 'warn', 'og:image fehlt, Link-Vorschauen haben kein Bild.');
    if (p.imagesNoAlt > 0) add(p, 'warn', `${p.imagesNoAlt} Bild(er) ohne alt-Text.`);
    if (sitemap.length && !inMap.has(normPath(p.path)))
      add(p, 'warn', 'Seite steht nicht in der Sitemap.');
  }
  for (const [title, list] of titles) {
    if (list.length > 1)
      for (const p of list)
        add(
          p,
          'bad',
          `Titel «${title}» kommt mehrfach vor (${list.map((x) => x.path).join(', ')}).`,
        );
  }
  return out;
}
