// Lesbarkeit wie Yoast, auf Deutsch angepasst (Flesch-Reading-Ease nach Amstad).
import { splitSentences, syllables, tokens, fold, countWordsLoose } from './words.js';
import { item, overall, pct, fmt } from './util.js';

export const READ_HEAVY = ['flesch', 'sentence-length', 'subheading-distribution'];
export const READ_INFO = ['long-words'];

const TRANSITION_SINGLE = new Set([
  'aber', 'ausserdem', 'also', 'daher', 'deshalb', 'deswegen', 'darum', 'dennoch', 'trotzdem', 'jedoch', 'zudem', 'ferner', 'weiterhin', 'zunachst', 'anschliessend', 'danach', 'schliesslich', 'letztlich', 'zuletzt', 'erstens', 'zweitens', 'drittens', 'einerseits', 'andererseits', 'folglich', 'somit', 'demnach', 'dadurch', 'damit', 'weil', 'denn', 'obwohl', 'obgleich', 'wahrend', 'falls', 'sobald', 'nachdem', 'bevor', 'sodass', 'sondern', 'sowie', 'sowohl', 'weder', 'entweder', 'allerdings', 'ebenfalls', 'ebenso', 'gleichwohl', 'indes', 'insbesondere', 'namlich', 'sonst', 'seither', 'inzwischen', 'zuvor', 'dazu', 'hingegen', 'vielmehr', 'zumal', 'jedenfalls', 'schliesslich', 'beispielsweise', 'konkret', 'kurz', 'zusammengefasst', 'ubrigens', 'nun', 'dann', 'doch', 'immerhin', 'ausserdem', 'entsprechend', 'infolgedessen', 'stattdessen', 'indessen', 'wenngleich', 'sofern', 'solange', 'seitdem', 'ehe', 'wodurch', 'wobei', 'womit', 'weshalb', 'warum',
].map(fold));
const TRANSITION_MULTI = ['zum beispiel', 'im gegensatz', 'auf der anderen seite', 'mit anderen worten', 'zum schluss', 'im allgemeinen', 'vor allem', 'im ubrigen', 'aus diesem grund', 'auf jeden fall', 'im ergebnis', 'zum einen', 'zum anderen', 'ab und zu', 'im ubrigen', 'das heisst', 'in erster linie', 'im fall', 'unter anderem', 'nicht nur', 'so dass', 'je nachdem', 'aus diesem grunde', 'im folgenden', 'als erstes', 'zu guter letzt', 'auf diese weise', 'in diesem fall', 'im vergleich', 'im gegenzug', 'ausser dem'];

const PASSIVE_AUX_STRONG = new Set(['wird', 'werden', 'wurde', 'wurden', 'worden', 'wirst', 'wurdest', 'wurdet', 'werde', 'wuerde', 'wuerden', 'wurde']);
const PASSIVE_AUX_STATE = new Set(['ist', 'sind', 'war', 'waren']);
// Wörter, die wie ein Partizip aussehen, aber keines sind
const NOT_PARTICIPLE = new Set(['gerade', 'gesamt', 'gesund', 'gehalt', 'gebiet', 'gefahr', 'gesicht', 'gewinn', 'gewalt', 'gebaude', 'gemeinde', 'gesellschaft', 'geschichte', 'geschaft', 'gesprach', 'gestalt', 'gebuhr', 'geschenk', 'geschwindigkeit', 'gesetz', 'gewicht', 'gewerbe', 'gefuhl', 'gedanke', 'gelegenheit', 'geheimnis', 'gebrauch', 'gerat', 'gericht', 'gebirge', 'gegenuber', 'gegenwart', 'geboten', 'gewesen']);
const PREFIX_SEP = '(auf|an|aus|ab|ein|mit|vor|zu|nach|um|bei|fest|weg|her|hin|dar|zuruck|ueber|unter)';

export function isParticiple(w, strong) {
  const f = fold(w);
  if (f.length < 6 || NOT_PARTICIPLE.has(f)) return false;
  if (/^ge[a-z]{3,}t$/.test(f)) return true;
  if (/^[a-z]{3,}iert$/.test(f)) return true;
  if (new RegExp(`^${PREFIX_SEP}ge[a-z]{2,}t$`).test(f)) return true;
  if (strong) {
    if (/^ge[a-z]{3,}en$/.test(f)) return true;
    if (/^(be|er|ver|zer|ent|emp|miss)[a-z]{3,}t$/.test(f)) return true;
    if (new RegExp(`^${PREFIX_SEP}ge[a-z]{2,}en$`).test(f)) return true;
  }
  return false;
}

export function isPassive(sentence) {
  const toks = tokens(sentence);
  const fl = toks.map(fold);
  for (let i = 0; i < fl.length; i++) {
    const strong = PASSIVE_AUX_STRONG.has(fl[i]);
    const state = !strong && PASSIVE_AUX_STATE.has(fl[i]);
    if (!strong && !state) continue;
    const span = strong ? 6 : 2;
    for (let j = Math.max(0, i - span); j <= Math.min(fl.length - 1, i + span); j++) {
      if (j === i) continue;
      if (isParticiple(toks[j], strong)) return true;
    }
  }
  return false;
}

export function analyzeReadability(doc) {
  const items = [];
  const textBlocks = doc.blocks.filter((b) => b.type !== 'heading');
  const sentences = [];
  for (const b of textBlocks) for (const s of splitSentences(b.text)) sentences.push(s);
  const wordTexts = sentences.map((s) => (s.match(/[^\s]*[\p{L}\p{N}][^\s]*/gu) || []));
  const words = wordTexts.flat();
  const nWords = words.length;
  const nSent = sentences.length;

  const stats = { words: doc.wordCount, sentences: nSent, paragraphs: textBlocks.length, fleschDe: null, avgSentenceWords: 0 };
  if (nWords < 30 || nSent === 0) {
    items.push(item('readability-short', 'ok', 'Zu wenig Text für die Lesbarkeitsanalyse', `Die Seite hat nur ${nWords} Wörter in Sätzen. Ab etwa 30 Wörtern kann die Lesbarkeit beurteilt werden.`));
    return { items, score: 'none', stats };
  }

  // Flesch (Amstad)
  let syl = 0;
  for (const w of words) syl += syllables(w);
  const asl = nWords / nSent;
  const asw = syl / nWords;
  const flesch = Math.max(0, Math.min(100, 180 - asl - 58.5 * asw));
  stats.fleschDe = Math.round(flesch * 10) / 10;
  stats.avgSentenceWords = Math.round(asl * 10) / 10;
  const fl = stats.fleschDe;
  if (fl >= 60) items.push(item('flesch', 'good', 'Lesbarkeitswert', `Der Flesch-Wert (Amstad) liegt bei ${fmt(fl)} und der Text gilt als gut lesbar (ab 60).`));
  else if (fl >= 50) items.push(item('flesch', 'ok', 'Lesbarkeitswert', `Der Flesch-Wert (Amstad) liegt bei ${fmt(fl)}. Der Text ist eher anspruchsvoll. Kürzere Sätze und kürzere Wörter bringen ihn über 60.`));
  else items.push(item('flesch', 'bad', 'Lesbarkeitswert', `Der Flesch-Wert (Amstad) liegt bei ${fmt(fl)} und der Text ist schwer lesbar (unter 50). Schreibe kürzere Sätze, die im Schnitt höchstens 15 Wörter haben (jetzt ${fmt(asl)}), und vermeide lange Wörter.`));

  // Satzlänge
  const longSent = wordTexts.filter((w) => w.length > 20).length;
  const longPct = pct(longSent, nSent);
  if (longPct <= 25) items.push(item('sentence-length', 'good', 'Satzlänge', `${longSent} von ${nSent} Sätzen (${fmt(longPct)} %) sind länger als 20 Wörter. Das liegt im Rahmen (höchstens 25 %).`));
  else if (longPct <= 30) items.push(item('sentence-length', 'ok', 'Satzlänge', `${longSent} von ${nSent} Sätzen (${fmt(longPct)} %) sind länger als 20 Wörter. Empfohlen sind höchstens 25 %. Kürze ein paar davon.`));
  else items.push(item('sentence-length', 'bad', 'Satzlänge', `${longSent} von ${nSent} Sätzen (${fmt(longPct)} %) sind länger als 20 Wörter. Empfohlen sind höchstens 25 %. Teile lange Sätze auf.`));

  // Absatzlänge
  const paraLens = textBlocks.map((b) => countWordsLoose(b.text));
  const longParas = paraLens.filter((n) => n > 150);
  const maxPara = Math.max(0, ...paraLens);
  if (!longParas.length) items.push(item('paragraph-length', 'good', 'Absatzlänge', `Kein Absatz hat mehr als 150 Wörter. Der längste hat ${maxPara}.`));
  else items.push(item('paragraph-length', maxPara > 200 ? 'bad' : 'ok', 'Absatzlänge', `${longParas.length} ${longParas.length === 1 ? 'Absatz hat' : 'Absätze haben'} mehr als 150 Wörter (der längste ${maxPara}). Teile ${longParas.length === 1 ? 'ihn' : 'sie'} in kürzere Absätze.`));

  // Verteilung der Zwischenüberschriften
  {
    const totalWords = doc.blocks.filter((b) => b.type !== 'heading').reduce((a, b) => a + countWordsLoose(b.text), 0);
    const hasHeads = doc.blocks.some((b) => b.type === 'heading' && b.level >= 2);
    let cur = 0, maxSection = 0, count300 = 0;
    const closeSec = () => { maxSection = Math.max(maxSection, cur); if (cur > 300) count300++; cur = 0; };
    for (const b of doc.blocks) {
      if (b.type === 'heading') closeSec(); else cur += countWordsLoose(b.text);
    }
    closeSec();
    if (totalWords <= 300 && !hasHeads) items.push(item('subheading-distribution', 'good', 'Verteilung der Zwischenüberschriften', 'Der Text ist kurz genug, um ohne Zwischenüberschriften auszukommen.'));
    else if (!hasHeads) items.push(item('subheading-distribution', 'bad', 'Verteilung der Zwischenüberschriften', `Der Text hat ${totalWords} Wörter, aber keine Zwischenüberschrift. Gliedere ihn mit H2- oder H3-Überschriften, spätestens alle 300 Wörter.`));
    else if (count300 === 0) items.push(item('subheading-distribution', 'good', 'Verteilung der Zwischenüberschriften', 'Kein Textabschnitt ist länger als 300 Wörter ohne Überschrift.'));
    else items.push(item('subheading-distribution', maxSection > 350 ? 'bad' : 'ok', 'Verteilung der Zwischenüberschriften', `${count300} ${count300 === 1 ? 'Abschnitt ist' : 'Abschnitte sind'} länger als 300 Wörter ohne Überschrift (der längste hat ${maxSection}). Füge dort eine Zwischenüberschrift ein.`));
  }

  // gleiche Satzanfänge
  {
    let groups = 0, run = 1, maxRun = 1;
    const firsts = sentences.map((s) => fold(tokens(s)[0] || ''));
    for (let i = 1; i <= firsts.length; i++) {
      if (i < firsts.length && firsts[i] && firsts[i] === firsts[i - 1]) run++;
      else { if (run >= 3) { groups++; maxRun = Math.max(maxRun, run); } run = 1; }
    }
    if (groups === 0) items.push(item('consecutive-sentences', 'good', 'Satzanfänge', 'Keine drei aufeinanderfolgenden Sätze beginnen mit dem gleichen Wort.'));
    else items.push(item('consecutive-sentences', groups === 1 ? 'ok' : 'bad', 'Satzanfänge', `An ${groups} ${groups === 1 ? 'Stelle beginnen' : 'Stellen beginnen'} mindestens drei Sätze hintereinander mit dem gleichen Wort (bis zu ${maxRun}). Wechsle den Einstieg ab.`));
  }

  // Übergangswörter
  {
    let withT = 0;
    for (const s of sentences) {
      const f = tokens(s).map(fold);
      const joined = ' ' + f.join(' ') + ' ';
      if (f.some((t) => TRANSITION_SINGLE.has(t)) || TRANSITION_MULTI.some((p) => joined.includes(' ' + p + ' '))) withT++;
    }
    const p = pct(withT, nSent);
    if (nSent < 3) items.push(item('transition-words', 'good', 'Übergangswörter', 'Der Text ist zu kurz, um Übergangswörter zu beurteilen.'));
    else if (p >= 30) items.push(item('transition-words', 'good', 'Übergangswörter', `${fmt(p)} % der Sätze (${withT} von ${nSent}) enthalten Übergangswörter. Das ist gut (ab 30 %).`));
    else if (p >= 20) items.push(item('transition-words', 'ok', 'Übergangswörter', `Nur ${fmt(p)} % der Sätze (${withT} von ${nSent}) enthalten Übergangswörter. Empfohlen sind mindestens 30 %. Nutze mehr Wörter wie «ausserdem», «deshalb» oder «jedoch».`));
    else items.push(item('transition-words', 'bad', 'Übergangswörter', `Nur ${fmt(p)} % der Sätze (${withT} von ${nSent}) enthalten Übergangswörter. Empfohlen sind mindestens 30 %. Verbinde Sätze mit Wörtern wie «ausserdem», «deshalb» oder «jedoch».`));
  }

  // Passiv
  {
    const passive = sentences.filter(isPassive).length;
    const p = pct(passive, nSent);
    if (p <= 10) items.push(item('passive-voice', 'good', 'Passiv', `${fmt(p)} % der Sätze (${passive} von ${nSent}) stehen im Passiv. Das ist gut (höchstens 10 %).`));
    else if (p <= 15) items.push(item('passive-voice', 'ok', 'Passiv', `${fmt(p)} % der Sätze (${passive} von ${nSent}) stehen im Passiv. Empfohlen sind höchstens 10 %. Formuliere ein paar davon aktiv.`));
    else items.push(item('passive-voice', 'bad', 'Passiv', `${fmt(p)} % der Sätze (${passive} von ${nSent}) stehen im Passiv. Empfohlen sind höchstens 10 %. Schreibe aktiv: wer macht was?`));
  }

  // Wortwahl (nur Hinweis)
  {
    const long = [...new Set(words.map((w) => w.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '')).filter((w) => /^\p{L}+$/u.test(w) && w.length >= 22))];
    if (!long.length) items.push(item('long-words', 'good', 'Wortwahl', 'Es kommen keine sehr langen Wörter vor.'));
    else items.push(item('long-words', 'ok', 'Wortwahl', `Sehr lange Wörter können schwer zu lesen sein: ${long.slice(0, 5).join(', ')}. Prüfe, ob es kürzere Formulierungen gibt. Das ist nur ein Hinweis und zählt nicht in die Bewertung.`));
  }

  return { items, score: overall(items, READ_HEAVY, READ_INFO), stats };
}
