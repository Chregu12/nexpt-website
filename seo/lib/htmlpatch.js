// Textbasierte HTML-Patch-Funktionen für die statische Website.
//
// Ein kleiner Tokenizer zerlegt das Dokument in Start-/End-Tags, Kommentare und
// Text (Raw-Text-Elemente wie script, style, title, textarea sind je ein Block).
// Änderungen sind Textersetzungen an exakt bekannten Positionen; alles andere
// bleibt Byte für Byte erhalten. Nach dem Patchen wird das Ergebnis erneut
// gelesen und geprüft. Stimmt es nicht, wird ein Fehler geworfen.
import { normalizeMediaUrl, srcsetUrls } from './mediaurl.js';

const RAW_TEXT = new Set(['script', 'style', 'textarea', 'title']);

export function decodeEntities(s) {
  return String(s).replace(/&(#x[0-9a-f]+|#\d+|amp|lt|gt|quot|apos|nbsp);/gi, (m, e) => {
    const k = e.toLowerCase();
    if (k === 'amp') return '&';
    if (k === 'lt') return '<';
    if (k === 'gt') return '>';
    if (k === 'quot') return '"';
    if (k === 'apos') return "'";
    if (k === 'nbsp') return ' ';
    const code = k[1] === 'x' ? parseInt(k.slice(2), 16) : parseInt(k.slice(1), 10);
    try {
      return String.fromCodePoint(code);
    } catch {
      return m;
    }
  });
}

export const escapeAttr = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
export const escapeText = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const isSpace = (c) => c === ' ' || c === '\n' || c === '\t' || c === '\r' || c === '\f';
const isNameStart = (c) => /[A-Za-z]/.test(c || '');

function parseStartTag(html, i) {
  // html[i] === '<', html[i+1] ist ein Buchstabe
  let p = i + 1;
  while (p < html.length && !isSpace(html[p]) && html[p] !== '>' && html[p] !== '/') p++;
  const name = html.slice(i + 1, p).toLowerCase();
  const nameEnd = p;
  const attrs = [];
  for (;;) {
    while (p < html.length && (isSpace(html[p]) || html[p] === '/')) p++;
    if (p >= html.length) return null; // nicht abgeschlossen
    if (html[p] === '>') break;
    const aStart = p;
    while (p < html.length && !isSpace(html[p]) && html[p] !== '=' && html[p] !== '>' && html[p] !== '/') p++;
    if (p === aStart) {
      p++;
      continue;
    }
    const rawName = html.slice(aStart, p);
    let q = p;
    while (q < html.length && isSpace(html[q])) q++;
    let value = '';
    let end = p;
    if (html[q] === '=') {
      q++;
      while (q < html.length && isSpace(html[q])) q++;
      const quote = html[q];
      if (quote === '"' || quote === "'") {
        const close = html.indexOf(quote, q + 1);
        if (close === -1) return null;
        value = html.slice(q + 1, close);
        end = close + 1;
      } else {
        let r = q;
        while (r < html.length && !isSpace(html[r]) && html[r] !== '>') r++;
        value = html.slice(q, r);
        end = r;
      }
      p = end;
    }
    attrs.push({ name: rawName.toLowerCase(), rawName, value: decodeEntities(value), start: aStart, end });
  }
  const selfClosing = html[p - 1] === '/' && attrs.every((a) => a.end <= p - 1);
  return { name, nameEnd, attrs, end: p + 1, selfClosing };
}

export function tokenize(html) {
  const tokens = [];
  let i = 0;
  let textStart = 0;
  const flushText = (to) => {
    if (to > textStart) tokens.push({ type: 'text', start: textStart, end: to });
  };
  while (i < html.length) {
    if (html[i] !== '<') {
      i++;
      continue;
    }
    if (html.startsWith('<!--', i)) {
      flushText(i);
      const close = html.indexOf('-->', i + 4);
      const end = close === -1 ? html.length : close + 3;
      tokens.push({ type: 'comment', start: i, end });
      i = textStart = end;
    } else if (html[i + 1] === '!' || html[i + 1] === '?') {
      flushText(i);
      const close = html.indexOf('>', i);
      const end = close === -1 ? html.length : close + 1;
      tokens.push({ type: 'decl', start: i, end });
      i = textStart = end;
    } else if (html[i + 1] === '/' && isNameStart(html[i + 2])) {
      flushText(i);
      const close = html.indexOf('>', i);
      const end = close === -1 ? html.length : close + 1;
      const name = html.slice(i + 2, end).match(/^[A-Za-z][^\s/>]*/)[0].toLowerCase();
      tokens.push({ type: 'end', name, start: i, end });
      i = textStart = end;
    } else if (isNameStart(html[i + 1])) {
      const tag = parseStartTag(html, i);
      if (!tag) {
        i++;
        continue;
      }
      flushText(i);
      const token = { type: 'start', start: i, ...tag };
      tokens.push(token);
      i = textStart = tag.end;
      if (RAW_TEXT.has(tag.name) && !tag.selfClosing) {
        const re = new RegExp(`</${tag.name}(?=[\\s/>])`, 'i');
        const m = re.exec(html.slice(i));
        const contentEnd = m ? i + m.index : html.length;
        token.contentStart = i;
        token.contentEnd = contentEnd;
        if (contentEnd > i) tokens.push({ type: 'rawtext', start: i, end: contentEnd });
        i = textStart = contentEnd;
      }
    } else {
      i++;
    }
  }
  flushText(html.length);
  return tokens;
}

const attrOf = (tag, name) => tag.attrs.find((a) => a.name === name);

function applyEdits(html, edits) {
  const sorted = [...edits].sort((a, b) => a.start - b.start || a.end - b.end);
  let out = '';
  let pos = 0;
  for (const e of sorted) {
    if (e.start < pos) throw new Error('Interner Fehler: überlappende Änderungen.');
    out += html.slice(pos, e.start) + e.text;
    pos = e.end;
  }
  return out + html.slice(pos);
}

// Edits, die ein Tag so ändern, dass die Attribute in `wanted` gesetzt sind.
function setAttrEdits(tag, wanted) {
  const edits = [];
  let insert = '';
  for (const [name, value] of wanted) {
    const existing = attrOf(tag, name);
    if (existing) {
      if (existing.value !== value) {
        edits.push({ start: existing.start, end: existing.end, text: `${existing.rawName}="${escapeAttr(value)}"` });
      }
    } else {
      insert += ` ${name}="${escapeAttr(value)}"`;
    }
  }
  if (insert) {
    const at = tag.attrs.length ? tag.attrs[tag.attrs.length - 1].end : tag.nameEnd;
    edits.push({ start: at, end: at, text: insert });
  }
  return edits;
}

function headRange(tokens) {
  const open = tokens.find((t) => t.type === 'start' && t.name === 'head');
  const close = tokens.find((t) => t.type === 'end' && t.name === 'head');
  if (!open || !close || close.start < open.end) {
    throw new Error('Das HTML hat keinen vollständigen head-Bereich.');
  }
  return { open, close };
}

function headTags(tokens) {
  const { open, close } = headRange(tokens);
  return {
    close,
    tags: tokens.filter((t) => t.type === 'start' && t.start > open.start && t.start < close.start),
    tokens: tokens.filter((t) => t.start >= open.end && t.end <= close.start),
  };
}

const META_FIELDS = {
  description: { key: 'description', names: ['name'] },
  ogTitle: { key: 'og:title', names: ['property', 'name'] },
  ogDescription: { key: 'og:description', names: ['property', 'name'] },
  ogImage: { key: 'og:image', names: ['property', 'name'] },
  twitterTitle: { key: 'twitter:title', names: ['name', 'property'] },
  twitterDescription: { key: 'twitter:description', names: ['name', 'property'] },
  twitterImage: { key: 'twitter:image', names: ['name', 'property'] },
};

function findMeta(tags, def) {
  return tags.filter(
    (t) =>
      t.name === 'meta' &&
      def.names.some((n) => (attrOf(t, n)?.value || '').trim().toLowerCase() === def.key),
  );
}

const clean = (v) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '');

// Liest den aktuellen Stand aus dem head (und die erste h1).
export function readHead(html) {
  const tokens = tokenize(html);
  const { tags } = headTags(tokens);
  const titleTag = tags.find((t) => t.name === 'title');
  const out = {
    title: titleTag ? decodeEntities(html.slice(titleTag.contentStart ?? titleTag.end, titleTag.contentEnd ?? titleTag.end)).trim() : '',
  };
  for (const [field, def] of Object.entries(META_FIELDS)) {
    const t = findMeta(tags, def)[0];
    out[field] = t ? (attrOf(t, 'content')?.value ?? '') : '';
  }
  const canon = tags.find((t) => t.name === 'link' && (attrOf(t, 'rel')?.value || '').toLowerCase().split(/\s+/).includes('canonical'));
  out.canonical = canon ? (attrOf(canon, 'href')?.value ?? '') : '';
  const robots = findMeta(tags, { key: 'robots', names: ['name'] })[0];
  out.robots = robots ? (attrOf(robots, 'content')?.value ?? '') : '';
  out.noindex = /(^|,)\s*noindex\s*(,|$)/i.test(out.robots);
  const h1 = tokens.findIndex((t) => t.type === 'start' && t.name === 'h1');
  if (h1 !== -1) {
    const close = tokens.findIndex((t, i) => i > h1 && t.type === 'end' && t.name === 'h1');
    const inner = html.slice(tokens[h1].end, close === -1 ? tokens[h1].end : tokens[close].start);
    out.h1 = decodeEntities(inner.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
  } else out.h1 = '';
  return out;
}

// fields: title, description, canonical, noindex, ogTitle, ogDescription, ogImage,
// twitterTitle, twitterDescription, twitterImage. Leere/fehlende Felder werden nicht angefasst.
export function patchHead(html, fields = {}) {
  if (typeof html !== 'string' || !html) throw new Error('Leeres HTML.');
  const tokens = tokenize(html);
  const { close, tags } = headTags(tokens);
  const edits = [];
  const changes = [];
  const expect = {};
  let appended = '';

  const want = (k) => clean(fields[k]);

  // Titel
  if (want('title')) {
    const value = want('title');
    const t = tags.find((x) => x.name === 'title');
    expect.title = value;
    if (t && t.contentEnd !== undefined) {
      const current = decodeEntities(html.slice(t.contentStart, t.contentEnd)).trim();
      if (current !== value) {
        edits.push({ start: t.contentStart, end: t.contentEnd, text: escapeText(value) });
        changes.push('title');
      }
    } else if (!t) {
      appended += `<title>${escapeText(value)}</title>`;
      changes.push('title');
    }
  }

  // Meta-Tags
  for (const [field, def] of Object.entries(META_FIELDS)) {
    const value = want(field);
    if (!value) continue;
    expect[field] = value;
    const found = findMeta(tags, def);
    if (!found.length) {
      appended += `<meta ${def.names[0]}="${def.key}" content="${escapeAttr(value)}" data-nexpt-seo="">`;
      changes.push(field);
      continue;
    }
    let did = false;
    for (const t of found) {
      const e = setAttrEdits(t, [['content', value]]);
      if (e.length) {
        edits.push(...e);
        did = true;
      }
    }
    if (did) changes.push(field);
  }

  // Canonical
  if (want('canonical')) {
    const value = want('canonical');
    expect.canonical = value;
    const found = tags.filter(
      (t) => t.name === 'link' && (attrOf(t, 'rel')?.value || '').toLowerCase().split(/\s+/).includes('canonical'),
    );
    if (!found.length) {
      appended += `<link rel="canonical" href="${escapeAttr(value)}" data-nexpt-seo="">`;
      changes.push('canonical');
    } else {
      let did = false;
      for (const t of found) {
        const e = setAttrEdits(t, [['href', value]]);
        if (e.length) {
          edits.push(...e);
          did = true;
        }
      }
      if (did) changes.push('canonical');
    }
  }

  // robots: nur noindex === true wird gesetzt
  if (fields.noindex === true) {
    expect.noindex = true;
    const found = findMeta(tags, { key: 'robots', names: ['name'] });
    if (!found.length) {
      appended += '<meta name="robots" content="noindex,follow" data-nexpt-seo="">';
      changes.push('noindex');
    } else {
      let did = false;
      for (const t of found) {
        const current = attrOf(t, 'content')?.value ?? '';
        if (/(^|,)\s*noindex\s*(,|$)/i.test(current)) continue;
        const parts = current.split(',').map((x) => x.trim()).filter(Boolean);
        const idx = parts.findIndex((x) => x.toLowerCase() === 'index');
        if (idx !== -1) parts[idx] = 'noindex';
        else parts.unshift('noindex');
        edits.push(...setAttrEdits(t, [['content', parts.join(',')]]));
        did = true;
      }
      if (did) changes.push('noindex');
    }
  }

  if (appended) edits.push({ start: close.start, end: close.start, text: appended });
  if (!edits.length) return { html, changed: 0, changes: [] };

  const out = applyEdits(html, edits);
  // Prüfung: das Ergebnis muss die gewünschten Werte liefern
  const check = readHead(out);
  for (const [k, v] of Object.entries(expect)) {
    if (check[k] !== v) throw new Error(`Prüfung nach dem Patchen fehlgeschlagen (${k}).`);
  }
  if (tokenize(out).filter((t) => t.type === 'end').length !== tokens.filter((t) => t.type === 'end').length + (appended.startsWith('<title>') ? 1 : 0)) {
    throw new Error('Prüfung nach dem Patchen fehlgeschlagen (Struktur).');
  }
  return { html: out, changed: changes.length, changes };
}

// map: { normalisierteAdresse: {alt, title} }. Setzt alt/title an passenden <img>.
export function patchImages(html, map) {
  const entries = map instanceof Map ? map : new Map(Object.entries(map || {}));
  if (!entries.size) return { html, changed: 0, matched: 0 };
  const tokens = tokenize(html);
  const edits = [];
  let changed = 0;
  let matched = 0;
  for (const t of tokens) {
    if (t.type !== 'start' || t.name !== 'img') continue;
    const urls = [attrOf(t, 'src')?.value, attrOf(t, 'data-src')?.value, ...srcsetUrls(attrOf(t, 'srcset')?.value)]
      .filter(Boolean)
      .map(normalizeMediaUrl);
    const key = urls.find((u) => entries.has(u));
    if (!key) continue;
    const meta = entries.get(key);
    matched++;
    const wanted = [];
    if (clean(meta.alt)) wanted.push(['alt', clean(meta.alt)]);
    if (clean(meta.title)) wanted.push(['title', clean(meta.title)]);
    const e = setAttrEdits(t, wanted);
    if (e.length) {
      edits.push(...e);
      changed++;
    }
  }
  if (!edits.length) return { html, changed: 0, matched };
  const out = applyEdits(html, edits);
  if (tokenize(out).filter((t) => t.type === 'start' && t.name === 'img').length !== tokens.filter((t) => t.type === 'start' && t.name === 'img').length) {
    throw new Error('Prüfung nach dem Patchen fehlgeschlagen (img).');
  }
  return { html: out, changed, matched };
}

export function listImages(html) {
  return tokenize(html)
    .filter((t) => t.type === 'start' && t.name === 'img')
    .map((t) => ({
      src: attrOf(t, 'src')?.value ?? '',
      alt: attrOf(t, 'alt')?.value ?? null,
      title: attrOf(t, 'title')?.value ?? null,
    }));
}
