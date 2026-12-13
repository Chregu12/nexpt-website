// Analyse-Engine: HTML + Meta -> Ergebnis. Keine Ein-/Ausgabe, keine Netzwerkzugriffe.
import { extractDocument } from '../html.js';
import { parseKeyphrase } from './words.js';
import { analyzeSeo } from './seo.js';
import { analyzeReadability } from './readability.js';

export { parseKeyphrase } from './words.js';

const SITE_ORIGIN = 'https://nexpt.ch';

function absUrl(u) {
  if (!u) return '';
  if (/^https?:\/\//i.test(u)) return u;
  return SITE_ORIGIN + (u.startsWith('/') ? u : '/' + u);
}

export function slugFromUrl(url) {
  if (!url) return '';
  let p = String(url);
  try { p = new URL(p, SITE_ORIGIN).pathname; } catch { p = p.split(/[?#]/)[0]; }
  return p.split('/').filter(Boolean).filter((x) => x !== 'home').join('-');
}

/**
 * @param {object} input
 *  html, title (SEO-Titel), metaDescription, slug, url, focusKeyphrase, locale, type ('post'|'page'),
 *  override (gespeicherte SEO-Felder), used ([{key, keyphrase, label}]: andere Seiten mit Keyphrase)
 */
export function analyze(input = {}) {
  const ov = input.override || {};
  const doc = extractDocument(typeof input.html === 'string' ? input.html : '');

  const kpRaw = input.focusKeyphrase !== undefined && input.focusKeyphrase !== null ? input.focusKeyphrase : ov.focusKeyphrase;
  const kp = parseKeyphrase(kpRaw);

  let title = (input.title || ov.metaTitle || '').trim();
  let titleSource = 'meta';
  if (!title) { title = doc.title; titleSource = 'html'; }
  const metaDescription = (input.metaDescription || ov.metaDescription || doc.metaDescription || '').trim();
  const canonical = (ov.canonical || doc.canonical || '').trim();
  const noindex = !!(ov.noindex || doc.noindex);
  const og = {
    ...doc.og,
    ...(ov.ogTitle ? { title: ov.ogTitle } : {}),
    ...(ov.ogDescription ? { description: ov.ogDescription } : {}),
    ...(ov.ogImage ? { image: ov.ogImage } : {}),
  };
  const twitter = {
    ...doc.twitter,
    ...(ov.twitterTitle ? { title: ov.twitterTitle } : {}),
    ...(ov.twitterDescription ? { description: ov.twitterDescription } : {}),
    ...(ov.twitterImage ? { image: ov.twitterImage } : {}),
  };
  const url = input.url || '';
  const slug = input.slug !== undefined && input.slug !== null && input.slug !== '' ? String(input.slug) : slugFromUrl(url);
  const type = input.type === 'post' ? 'post' : 'page';

  const seo = analyzeSeo({ doc, kp, title, titleSource, metaDescription, slug, url, canonical, noindex, og, lang: doc.lang, type, used: input.used || [] });
  const read = analyzeReadability(doc);

  const paragraphs = doc.blocks.filter((b) => b.type !== 'heading').length;
  const stats = {
    words: doc.wordCount,
    sentences: read.stats.sentences,
    paragraphs,
    fleschDe: read.stats.fleschDe,
    avgSentenceWords: read.stats.avgSentenceWords,
    keyphraseCount: seo.stats.keyphraseCount,
    keyphraseDensity: seo.stats.keyphraseDensity,
    images: seo.stats.images,
    imagesWithoutAlt: seo.stats.imagesWithoutAlt,
    internalLinks: seo.stats.internalLinks,
    externalLinks: seo.stats.externalLinks,
    headings: { h1: doc.headingCounts.h1, h2: doc.headingCounts.h2, h3: doc.headingCounts.h3 },
  };

  return {
    seo: { score: seo.score, items: seo.items },
    readability: { score: read.score, items: read.items },
    stats,
    snippet: { title, url: absUrl(canonical || url), description: metaDescription },
    social: {
      og: { title: og.title || title, description: og.description || metaDescription, image: og.image || '', url: og.url || absUrl(url), type: og.type || '', site_name: og['site_name'] || '' },
      twitter: { card: twitter.card || '', title: twitter.title || og.title || title, description: twitter.description || og.description || metaDescription, image: twitter.image || og.image || '' },
    },
    page: { h1: doc.h1Texts[0] || '', title: doc.title, metaDescription: doc.metaDescription, canonical: doc.canonical, lang: doc.lang },
  };
}
