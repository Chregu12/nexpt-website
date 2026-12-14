import { describe, it, expect } from 'vitest';
import {
  analyseHtml,
  descLight,
  findIssues,
  normPath,
  parseSitemap,
  titleLight,
  SITE_PAGES,
} from './website.logic';

const page = SITE_PAGES[0];
const html = `<html><head><title>Hallo</title><meta name="description" content="Kurz"><link rel="canonical" href="https://nexpt.ch/home">
<meta property="og:image" content="x.png"></head><body><h1>A</h1><h1>B</h1><p>eins zwei drei</p><script>var a=1 2 3</script><img src="a.png"><img src="b.png" alt="ok"></body></html>`;

describe('website.logic', () => {
  it('liest Seitendaten', () => {
    const i = analyseHtml(page, html, 200, 5);
    expect(i.title).toBe('Hallo');
    expect(i.h1).toBe(2);
    expect(i.words).toBe(5);
    expect(i.imagesNoAlt).toBe(1);
    expect(i.canonical).toBe('https://nexpt.ch/home');
    expect(i.ogImage).toBe('x.png');
  });
  it('Ampeln', () => {
    expect(descLight(0)).toBe('bad');
    expect(descLight(49)).toBe('warn');
    expect(descLight(100)).toBe('ok');
    expect(descLight(161)).toBe('warn');
    expect(titleLight(61)).toBe('warn');
    expect(titleLight(30)).toBe('ok');
  });
  it('Sitemap lesen und normalisieren', () => {
    expect(parseSitemap('<urlset><url><loc>https://nexpt.ch/home</loc></url></urlset>')).toEqual([
      'https://nexpt.ch/home',
    ]);
    expect(normPath('https://nexpt.ch/work/hr/')).toBe('/work/hr');
  });
  it('findet Probleme', () => {
    const a = analyseHtml(page, html, 200, 5);
    const b = analyseHtml(SITE_PAGES[1], html, 200, 5);
    const issues = findIssues([a, b], ['https://nexpt.ch/home']);
    const texts = issues.map((x) => x.text).join('|');
    expect(texts).toContain('mehrfach');
    expect(texts).toContain('nicht in der Sitemap');
    expect(texts).toContain('sehr kurz');
    expect(texts).toContain('alt-Text');
    expect(issues.some((x) => x.path === '/work/hr/' && x.text.includes('Sitemap'))).toBe(true);
    expect(issues.some((x) => x.path === '/home' && x.text.includes('Sitemap'))).toBe(false);
  });
  it('meldet nicht erreichbare Seiten', () => {
    const i = findIssues([{ ...analyseHtml(page, '', 404, 1), ok: false }], []);
    expect(i[0].level).toBe('bad');
  });
});
