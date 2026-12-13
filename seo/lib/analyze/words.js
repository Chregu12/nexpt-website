// Wort- und Satzwerkzeuge für Deutsch: Faltung (Umlaute), einfaches Stemming, Sätze, Silben.

export function fold(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/ß/g, 'ss')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/ae/g, 'a').replace(/oe/g, 'o').replace(/ue/g, 'u');
}

/** Sehr einfache Reduktion deutscher Endungen; beide Seiten (Keyphrase und Text) werden gleich behandelt. */
export function stem(word) {
  const w = fold(word);
  if (w.length <= 4) return w;
  for (const suf of ['ern', 'en', 'er', 'es', 'em', 'e', 's', 'n']) {
    if (w.endsWith(suf) && w.length - suf.length >= 3) return w.slice(0, -suf.length);
  }
  return w;
}

const WORD_RE = /[\p{L}\p{N}]+/gu;

/** Wörter für Abgleiche (Bindestriche trennen). */
export function tokens(text) {
  return String(text || '').match(WORD_RE) || [];
}

export function stemTokens(text) {
  return tokens(text).map(stem);
}

const STOP = new Set(['der', 'die', 'das', 'den', 'dem', 'des', 'ein', 'eine', 'einen', 'einem', 'einer', 'eines', 'und', 'oder', 'in', 'im', 'am', 'an', 'auf', 'aus', 'bei', 'mit', 'nach', 'von', 'vor', 'zu', 'zum', 'zur', 'fur', 'uber', 'unter', 'als', 'wie', 'ist', 'sind', 'auch', 'nicht', 'ohne', 'um', 'fuer', 'ueber', 'bis', 'durch', 'gegen']);

export function isStop(word) {
  return STOP.has(fold(word));
}

/** Zerlegt eine Keyphrase. */
export function parseKeyphrase(raw) {
  const text = String(raw || '').trim();
  const words = tokens(text);
  if (!words.length) return null;
  const stems = words.map(stem);
  let content = words.map((w, i) => (isStop(w) ? null : stems[i])).filter(Boolean);
  if (!content.length) content = stems.slice();
  return { raw: text, words, stems, content: [...new Set(content)], folded: words.map(fold).join(' ') };
}

/** Alle Inhaltswörter der Keyphrase kommen im Text vor. */
export function containsAll(kp, text) {
  const set = new Set(stemTokens(text));
  return kp.content.every((s) => set.has(s));
}

/** Anzahl Treffer in einem Satz: exakte Phrase zählt je Vorkommen, sonst 1, wenn alle Wörter vorkommen. */
export function countInSentence(kp, sentence) {
  const st = stemTokens(sentence);
  if (!st.length) return 0;
  if (kp.content.length === 1 && kp.stems.length === 1) return st.filter((x) => x === kp.stems[0]).length;
  if (kp.content.length === 1) return st.filter((x) => x === kp.content[0]).length;
  let exact = 0;
  const L = kp.stems.length;
  for (let i = 0; i + L <= st.length; i++) {
    let ok = true;
    for (let j = 0; j < L; j++) if (st[i + j] !== kp.stems[j]) { ok = false; break; }
    if (ok) { exact++; i += L - 1; }
  }
  if (exact) return exact;
  const set = new Set(st);
  return kp.content.every((s) => set.has(s)) ? 1 : 0;
}

const ABBR = new Set(['z.b', 'd.h', 'u.a', 'usw', 'ca', 'nr', 'bzw', 'dr', 'inkl', 'vgl', 'ggf', 'evtl', 'etc', 'tel', 'str', 'sog', 'max', 'min', 'mind', 'z.t', 'u.u', 'o.ä', 'bsp', 'abs', 'art', 'mio', 'mrd', 'prof', 'ev', 'zzgl', 'exkl', 'resp', 'p.a', 'i.d.r', 'v.a', 's.o', 'u.v.m', 'm.e', 'ff']);

/** Teilt einen Textblock in Sätze. */
export function splitSentences(text) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) return [];
  const out = [];
  const re = /[.!?…]+["»”’')\]]*\s+/g;
  let last = 0;
  let m;
  while ((m = re.exec(t))) {
    const end = m.index + m[0].length;
    const before = t.slice(last, m.index + 1);
    const next = t[end] || '';
    const punct = m[0][0];
    if (punct === '.' && m[0].replace(/\s+$/, '').length === 1) {
      const prevWord = (before.match(/([\p{L}\p{N}.]+)\.$/u) || [])[1] || '';
      const pw = prevWord.toLowerCase();
      if (/^\d+$/.test(pw)) continue; // Ordnungszahl: «am 5. Mai»
      if (ABBR.has(pw)) continue;
      if (/^\p{L}$/u.test(pw.split('.').pop())) continue; // «z. B.», Initialen
      if (next && !/[\p{Lu}\p{N}"„«'(\[]/u.test(next)) continue; // Kleinschreibung danach: kein Satzende
    }
    const s = t.slice(last, end).trim();
    if (s) out.push(s);
    last = end;
  }
  const rest = t.slice(last).trim();
  if (rest) out.push(rest);
  return out.filter((s) => countWordsLoose(s) > 0);
}

export function countWordsLoose(s) {
  const m = String(s).match(/[^\s]*[\p{L}\p{N}][^\s]*/gu);
  return m ? m.length : 0;
}

/** Silben im Deutschen (Näherung über Vokalgruppen). */
export function syllables(word) {
  const w = String(word || '').toLowerCase().replace(/ß/g, 'ss');
  const letters = w.replace(/[^\p{L}]/gu, '');
  if (!letters) return /\d/.test(w) ? 1 : 0;
  const groups = letters.match(/[aeiouyäöüéèà]+/g);
  if (!groups) return 1;
  let n = 0;
  const DIPH = ['ei', 'ai', 'au', 'eu', 'äu', 'ie', 'ey', 'ay', 'oi', 'ui', 'ee', 'aa', 'oo', 'ey', 'oy'];
  for (const g of groups) {
    let i = 0;
    while (i < g.length) {
      const two = g.slice(i, i + 2);
      if (two.length === 2 && DIPH.includes(two)) { n++; i += 2; } else { n++; i += 1; }
    }
  }
  return Math.max(1, n);
}

export function slugWords(slug) {
  return String(slug || '').toLowerCase().split(/[^a-z0-9äöüß]+/).filter(Boolean);
}
