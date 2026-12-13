// Feste Liste der Website-Seiten (Schlüssel "site:<Pfad>").
export const SITE_PAGES = [
  { path: '/home', title: 'Startseite' },
  { path: '/work/hr/', title: 'HR' },
  { path: '/work/outline/', title: 'Outline' },
  { path: '/work/integration/', title: 'Integration' },
  { path: '/work/funktionen/', title: 'Funktionen' },
  { path: '/work/einsatzbereiche/', title: 'Einsatzbereiche' },
  { path: '/work/faq/', title: 'FAQ' },
  { path: '/work/wer-wir-sind/', title: 'Wer wir sind' },
  { path: '/work/kontakt/', title: 'Kontakt' },
  { path: '/work/arbeitsweise/', title: 'Arbeitsweise' },
  { path: '/work/entwicklung/', title: 'Entwicklung' },
  { path: '/blog/', title: 'Blog' },
].map((p) => ({ ...p, key: `site:${p.path}`, kind: 'site', status: 'published' }));

const BY_KEY = new Map(SITE_PAGES.map((p) => [p.key, p]));
export const siteByKey = (key) => BY_KEY.get(key) || null;

export function validKey(key) {
  if (typeof key !== 'string' || key.length > 200) return false;
  if (key.startsWith('site:')) return BY_KEY.has(key);
  return /^ghost:(post|page):[A-Za-z0-9_-]{1,64}$/.test(key);
}

export function kindOfKey(key) {
  if (key.startsWith('site:')) return 'site';
  return key.startsWith('ghost:post:') ? 'ghost-post' : 'ghost-page';
}
