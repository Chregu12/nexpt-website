// Toleranter HTML-Parser ohne Abhängigkeiten und Extraktion der für SEO relevanten Teile.
// Verträgt kaputtes HTML (offene Tags, fehlende Anführungszeichen, abgeschnittene Eingaben) und wirft nie.

const VOID = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);
const RAW = new Set(['script', 'style', 'textarea', 'title']);
const P_CLOSERS = new Set(['p', 'div', 'section', 'article', 'ul', 'ol', 'li', 'table', 'blockquote', 'pre', 'form', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'hr', 'header', 'footer', 'nav', 'aside', 'main', 'figure', 'dl', 'fieldset']);
const BLOCK = new Set(['p', 'div', 'section', 'article', 'main', 'ul', 'ol', 'li', 'table', 'thead', 'tbody', 'tr', 'td', 'th', 'blockquote', 'figure', 'figcaption', 'pre', 'form', 'fieldset', 'dl', 'dt', 'dd', 'header', 'footer', 'nav', 'aside', 'hr', 'details', 'summary', 'address', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'body', 'html']);
const SKIP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'head', 'iframe', 'object', 'select', 'button']);
const MAX_DEPTH = 400;
export const MAX_HTML = 3 * 1024 * 1024;

const NAMED = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', auml: 'ä', ouml: 'ö', uuml: 'ü', Auml: 'Ä', Ouml: 'Ö', Uuml: 'Ü', szlig: 'ß',
  hellip: '…', ndash: '–', mdash: '—', laquo: '«', raquo: '»', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”', bdquo: '„', sbquo: '‚',
  eacute: 'é', egrave: 'è', agrave: 'à', aacute: 'á', ecirc: 'ê', ccedil: 'ç', copy: '©', reg: '®', euro: '€', middot: '·', bull: '•', shy: '', times: '×', deg: '°',
};

export function decodeEntities(s) {
  if (!s || s.indexOf('&') < 0) return s || '';
  return s.replace(/&(#x[0-9a-fA-F]{1,6}|#[0-9]{1,7}|[a-zA-Z][a-zA-Z0-9]{1,8});/g, (m, g) => {
    if (g[0] === '#') {
      const cp = g[1] === 'x' || g[1] === 'X' ? parseInt(g.slice(2), 16) : parseInt(g.slice(1), 10);
      if (!Number.isFinite(cp) || cp <= 0 || cp > 0x10ffff) return '';
      try { return cp === 0xa0 ? ' ' : String.fromCodePoint(cp); } catch { return ''; }
    }
    return Object.prototype.hasOwnProperty.call(NAMED, g) ? NAMED[g] : m;
  });
}

const MAX_TAG = 8192;

/** Liest ein Start-Tag ab Position lt. Gibt null zurück, wenn es kein vollständiges Tag ist. Aufwand je Tag begrenzt. */
function scanOpenTag(s, lt) {
  const c = s.charCodeAt(lt + 1);
  if (!((c >= 65 && c <= 90) || (c >= 97 && c <= 122))) return null;
  const limit = Math.min(s.length, lt + MAX_TAG);
  let j = lt + 2;
  while (j < limit && !/[\s\/>]/.test(s[j])) j++;
  const tag = s.slice(lt + 1, j).toLowerCase();
  const attrStart = j;
  let quote = '';
  for (; j < limit; j++) {
    const ch = s[j];
    if (quote) { if (ch === quote) quote = ''; continue; }
    if (ch === '"' || ch === "'") { if (/[=\s]/.test(s[j - 1] || ' ')) quote = ch; continue; }
    if (ch === '>') return { tag, attrs: s.slice(attrStart, j), end: j + 1 };
  }
  return null;
}
const CLOSE_RE = /<\/([a-zA-Z][^\s>\/]*)[^>]*>/y;
const ATTR_RE = /([^\s"'<>\/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;

function parseAttrs(str) {
  const attrs = {};
  ATTR_RE.lastIndex = 0;
  let m;
  let guard = 0;
  while ((m = ATTR_RE.exec(str)) && guard++ < 200) {
    const name = m[1].toLowerCase();
    if (name in attrs) continue;
    attrs[name] = decodeEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

export function parseHtml(input) {
  let s = typeof input === 'string' ? input : '';
  if (s.length > MAX_HTML) s = s.slice(0, MAX_HTML);
  const root = { type: 'root', tag: '#root', attrs: {}, children: [], parent: null };
  const stack = [root];
  const top = () => stack[stack.length - 1];
  const n = s.length;
  let i = 0;

  const addText = (t) => {
    if (!t) return;
    top().children.push({ type: 'text', text: decodeEntities(t), parent: top() });
  };

  while (i < n) {
    const lt = s.indexOf('<', i);
    if (lt < 0) { addText(s.slice(i)); break; }
    if (lt > i) addText(s.slice(i, lt));
    i = lt;
    const c1 = s[lt + 1];
    if (c1 === '!' || c1 === '?') {
      if (s.startsWith('<!--', lt)) {
        const end = s.indexOf('-->', lt + 4);
        i = end < 0 ? n : end + 3;
      } else {
        const end = s.indexOf('>', lt);
        i = end < 0 ? n : end + 1;
      }
      continue;
    }
    if (c1 === '/') {
      CLOSE_RE.lastIndex = lt;
      const m = CLOSE_RE.exec(s);
      if (!m) { addText('<'); i = lt + 1; continue; }
      i = lt + m[0].length;
      const tag = m[1].toLowerCase();
      for (let k = stack.length - 1; k > 0; k--) {
        if (stack[k].tag === tag) { stack.length = k; break; }
      }
      continue;
    }
    const open = scanOpenTag(s, lt);
    if (!open) { addText('<'); i = lt + 1; continue; }
    i = open.end;
    const tag = open.tag;
    let attrStr = open.attrs;
    const selfClose = attrStr.endsWith('/');
    if (selfClose) attrStr = attrStr.slice(0, -1);

    // Implizites Schliessen
    if (P_CLOSERS.has(tag) && top().tag === 'p') stack.pop();
    if (tag === 'li') {
      for (let k = stack.length - 1; k > 0; k--) {
        if (stack[k].tag === 'li') { stack.length = k; break; }
        if (stack[k].tag === 'ul' || stack[k].tag === 'ol') break;
      }
    }
    if ((tag === 'td' || tag === 'th') && (top().tag === 'td' || top().tag === 'th')) stack.pop();
    if (tag === 'tr') {
      for (let k = stack.length - 1; k > 0; k--) {
        if (stack[k].tag === 'tr') { stack.length = k; break; }
        if (stack[k].tag === 'table') break;
      }
    }

    const el = { type: 'el', tag, attrs: parseAttrs(attrStr), children: [], parent: top() };
    top().children.push(el);

    if (RAW.has(tag) && !selfClose) {
      const re = new RegExp(`</${tag}\\s*>`, 'ig');
      re.lastIndex = i;
      const cm = re.exec(s);
      const end = cm ? cm.index : n;
      const raw = s.slice(i, end);
      if (raw && (tag === 'title' || tag === 'textarea')) el.children.push({ type: 'text', text: decodeEntities(raw), parent: el });
      i = cm ? end + cm[0].length : n;
      continue;
    }
    if (VOID.has(tag) || selfClose) continue;
    if (stack.length < MAX_DEPTH) stack.push(el);
  }
  return root;
}

export function textContent(node) {
  if (!node) return '';
  if (node.type === 'text') return node.text;
  let out = '';
  for (const c of node.children || []) {
    if (c.type === 'text') out += c.text;
    else if (c.type === 'el') {
      if (SKIP.has(c.tag) || isHidden(c)) continue;
      if (c.tag === 'br') out += ' ';
      else if (BLOCK.has(c.tag)) out += ' ' + textContent(c) + ' ';
      else out += textContent(c);
    }
  }
  return out;
}

export function cleanText(s) {
  return String(s || '').replace(/[\s ​]+/g, ' ').trim();
}

function isHidden(el) {
  if (el.attrs.hidden !== undefined) return true;
  const st = el.attrs.style;
  if (st && /display\s*:\s*none/i.test(st)) return true;
  return false;
}

export function findAll(node, pred, out = []) {
  for (const c of node.children || []) {
    if (c.type !== 'el') continue;
    if (pred(c)) out.push(c);
    findAll(c, pred, out);
  }
  return out;
}

export function findFirst(node, pred) {
  for (const c of node.children || []) {
    if (c.type !== 'el') continue;
    if (pred(c)) return c;
    const r = findFirst(c, pred);
    if (r) return r;
  }
  return null;
}

const tagIs = (...tags) => (el) => tags.includes(el.tag);

/** Zählt Wörter nach Leerraum (Bindestrich-Wörter zählen als eines). */
export function countWords(text) {
  const m = String(text || '').match(/[^\s]*[\p{L}\p{N}][^\s]*/gu);
  return m ? m.length : 0;
}

function hostOf(href) {
  try { return new URL(href, 'https://placeholder.invalid').hostname.toLowerCase(); } catch { return ''; }
}

/**
 * Extrahiert Struktur aus HTML.
 * @param {string} html
 * @param {{siteHosts?: string[]}} [opts]
 */
export function extractDocument(html, opts = {}) {
  const siteHosts = new Set((opts.siteHosts || ['nexpt.ch', 'www.nexpt.ch']).map((h) => h.toLowerCase()));
  const root = parseHtml(html);
  const htmlEl = findFirst(root, tagIs('html'));
  const headEl = findFirst(root, tagIs('head'));
  const bodyEl = findFirst(root, tagIs('body')) || root;

  const metas = findAll(root, tagIs('meta'));
  const metaBy = (key) => {
    key = key.toLowerCase();
    const m = metas.find((e) => (e.attrs.name || e.attrs.property || '').toLowerCase() === key && e.attrs.content !== undefined);
    return m ? cleanText(m.attrs.content) : '';
  };
  const titleEl = findFirst(headEl || root, tagIs('title')) || findFirst(root, tagIs('title'));
  const canonEl = findAll(root, tagIs('link')).find((e) => /(^|\s)canonical(\s|$)/i.test(e.attrs.rel || ''));

  const og = {};
  const twitter = {};
  for (const m of metas) {
    const k = (m.attrs.property || m.attrs.name || '').toLowerCase();
    if (m.attrs.content === undefined) continue;
    if (k.startsWith('og:')) og[k.slice(3)] = cleanText(m.attrs.content);
    else if (k.startsWith('twitter:')) twitter[k.slice(8)] = cleanText(m.attrs.content);
  }
  const robots = [metaBy('robots'), metaBy('googlebot')].filter(Boolean).join(',').toLowerCase();

  // Inhaltsbereich: <main>, sonst <article>, sonst Body ohne Kopf-/Fuss-/Navigationsbereiche
  const contentRoot = findFirst(bodyEl, tagIs('main')) || findFirst(bodyEl, tagIs('article')) || bodyEl;
  const usesFullBody = contentRoot === bodyEl;

  const blocks = [];
  let buf = '';
  let curType = 'other';
  const flush = () => {
    const t = cleanText(buf);
    buf = '';
    if (t && countWords(t) > 0) blocks.push({ type: curType, text: t });
  };
  const walk = (node, depth) => {
    if (depth > 200) return;
    for (const c of node.children) {
      if (c.type === 'text') { buf += c.text; continue; }
      if (c.type !== 'el') continue;
      const tag = c.tag;
      if (SKIP.has(tag) || isHidden(c)) continue;
      if (usesFullBody && (tag === 'nav' || tag === 'footer' || tag === 'aside' || (tag === 'header' && c.parent === bodyEl))) continue;
      if (tag === 'br') { buf += ' '; continue; }
      if (/^h[1-6]$/.test(tag)) {
        flush();
        const t = cleanText(textContent(c));
        if (t) blocks.push({ type: 'heading', level: Number(tag[1]), text: t });
        continue;
      }
      if (BLOCK.has(tag)) {
        flush();
        const prev = curType;
        curType = tag === 'p' ? 'p' : 'other';
        walk(c, depth + 1);
        flush();
        curType = prev;
      } else {
        walk(c, depth + 1);
      }
    }
  };
  walk(contentRoot, 0);
  flush();

  const headings = blocks.filter((b) => b.type === 'heading').map((b) => ({ level: b.level, text: b.text }));
  const headingCounts = { h1: 0, h2: 0, h3: 0 };
  const allHeads = findAll(bodyEl, (e) => /^h[1-3]$/.test(e.tag) && !isHidden(e));
  const h1Texts = [];
  for (const h of allHeads) {
    headingCounts[h.tag]++;
    if (h.tag === 'h1') h1Texts.push(cleanText(textContent(h)));
  }

  const images = findAll(contentRoot, (e) => e.tag === 'img' && !isHidden(e)).map((e) => {
    const src = e.attrs.src || e.attrs['data-src'] || '';
    const hasAltAttr = e.attrs.alt !== undefined;
    const alt = cleanText(e.attrs.alt || '');
    const decorative = (e.attrs.role || '').toLowerCase() === 'presentation' || e.attrs['aria-hidden'] === 'true';
    return { src, alt, hasAltAttr, decorative };
  });

  const links = [];
  for (const a of findAll(contentRoot, (e) => e.tag === 'a' && e.attrs.href !== undefined && !isHidden(e))) {
    const href = (a.attrs.href || '').trim();
    if (!href || href.startsWith('#') || /^(mailto:|tel:|javascript:|sms:|data:)/i.test(href)) continue;
    const abs = /^(https?:)?\/\//i.test(href);
    const internal = abs ? siteHosts.has(hostOf(href.startsWith('//') ? 'https:' + href : href)) : true;
    links.push({ href, text: cleanText(textContent(a)), internal, nofollow: /(^|\s)nofollow(\s|$)/i.test(a.attrs.rel || '') });
  }

  const text = blocks.map((b) => b.text).join('\n');
  return {
    lang: htmlEl ? (htmlEl.attrs.lang || htmlEl.attrs['xml:lang'] || '').trim() : '',
    title: titleEl ? cleanText(textContent(titleEl)) : '',
    metaDescription: metaBy('description'),
    robots,
    noindex: /(^|[\s,])(noindex|none)([\s,]|$)/.test(robots),
    canonical: canonEl ? (canonEl.attrs.href || '').trim() : '',
    og, twitter,
    h1Count: headingCounts.h1,
    h1Texts,
    headingCounts,
    headings,
    blocks,
    images,
    links,
    text,
    wordCount: countWords(text),
    hasContent: blocks.length > 0,
  };
}
