// Reine Funktionen für Ghost-Lexical-JSON (Bilder in Image- und Gallery-Karten).
import { normalizeMediaUrl } from './mediaurl.js';

export { normalizeMediaUrl };

export function parseLexical(str) {
  if (typeof str !== 'string' || !str.trim()) return null;
  try {
    const doc = JSON.parse(str);
    return doc && typeof doc === 'object' ? doc : null;
  } catch {
    return null;
  }
}

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

// Ruft fn(node) für jeden Image- und Gallery-Eintrag auf: {kind, node, src}
function walk(node, fn) {
  if (Array.isArray(node)) {
    for (const n of node) walk(n, fn);
    return;
  }
  if (!node || typeof node !== 'object') return;
  if (node.type === 'image' && typeof node.src === 'string') fn({ kind: 'image', node, src: node.src });
  if (node.type === 'gallery' && Array.isArray(node.images)) {
    for (const img of node.images) {
      if (img && typeof img.src === 'string') fn({ kind: 'gallery', node: img, src: img.src });
    }
  }
  for (const key of Object.keys(node)) {
    const v = node[key];
    if (v && typeof v === 'object') walk(v, fn);
  }
}

export function listLexicalImages(doc) {
  const out = [];
  walk(doc, ({ kind, node, src }) =>
    out.push({
      kind,
      src,
      alt: node.alt ?? '',
      title: node.title ?? '',
      caption: node.caption ?? '',
    }),
  );
  return out;
}

export function lexicalUsesImage(doc, url) {
  const want = normalizeMediaUrl(url);
  let found = false;
  walk(doc, ({ src }) => {
    if (normalizeMediaUrl(src) === want) found = true;
  });
  return found;
}

// Setzt alt/title/caption an allen passenden Bildern. Nur nichtleere Felder
// werden geschrieben; Gallery-Bilder kennen kein title. Liefert den
// Original-String unverändert zurück, wenn nichts zu ändern ist.
export function updateLexicalImages(lexicalStr, url, meta = {}) {
  const doc = parseLexical(lexicalStr);
  if (!doc) return { lexical: lexicalStr, changed: 0, matched: 0 };
  const want = normalizeMediaUrl(url);
  let changed = 0;
  let matched = 0;
  walk(doc, ({ kind, node, src }) => {
    if (normalizeMediaUrl(src) !== want) return;
    matched++;
    let touched = false;
    const set = (field, value) => {
      if (typeof value !== 'string' || !value.trim()) return;
      if (node[field] !== value) {
        node[field] = value;
        touched = true;
      }
    };
    set('alt', meta.alt);
    if (kind === 'image') set('title', meta.title);
    if (typeof meta.caption === 'string' && meta.caption.trim()) {
      const html = escapeHtml(meta.caption);
      // Eine bereits gleichwertige Bildunterschrift (auch mit Markup) bleibt stehen.
      const current = String(node.caption ?? '').replace(/<[^>]*>/g, '');
      if (current !== html) {
        node.caption = html;
        touched = true;
      }
    }
    if (touched) changed++;
  });
  if (!changed) return { lexical: lexicalStr, changed: 0, matched };
  return { lexical: JSON.stringify(doc), changed, matched };
}
