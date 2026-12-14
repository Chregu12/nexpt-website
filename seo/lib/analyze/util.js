export const item = (id, status, title, text) => ({ id, status, title, text });

const W = {};
const set = (chars, w) => { for (const c of chars) W[c] = w; };
set(' ', 0.278); set('il.,:;!|\'`jI', 0.25); set('ft()-[]/\\', 0.3); set('r', 0.333); set('"', 0.355);
set('abdeghnopqu0123456789', 0.556); set('cksvxyzJ', 0.5); set('w', 0.722); set('m', 0.833);
set('ABCDHKNRUVXY', 0.69); set('EFPSTZL', 0.6); set('GOQ', 0.778); set('M', 0.833); set('W', 0.944);
set('äöü', 0.556); set('ÄÖÜ', 0.72); set('&', 0.667); set('%', 0.889); set('–—', 0.556);

/** Geschätzte Pixelbreite eines SERP-Titels (Arial 20 px, Google schneidet bei etwa 580 bis 600 px ab). */
export function titlePixelWidth(str) {
  let w = 0;
  for (const ch of String(str || '')) w += (W[ch] ?? 0.58);
  return Math.round(w * 20);
}

export const TITLE_MAX_PX = 580;

export function overall(items, heavy, info = []) {
  const scored = items.filter((i) => !info.includes(i.id));
  if (scored.some((i) => i.status === 'bad' && heavy.includes(i.id))) return 'bad';
  const ok = scored.filter((i) => i.status === 'ok').length;
  const lightBad = scored.some((i) => i.status === 'bad');
  if (ok >= 2 || lightBad) return 'ok';
  return 'good';
}

export const pct = (n, d) => (d ? (n / d) * 100 : 0);
export const fmt = (n, digits = 1) => String(Math.round(n * 10 ** digits) / 10 ** digits).replace('.', ',');
