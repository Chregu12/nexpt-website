// SEO-Prüfungen wie Yoast. Rein funktional: bekommt das Ergebnis von extractDocument und die Meta-Angaben.
import { splitSentences, stemTokens, tokens, stem, isStop, containsAll, countInSentence, fold, slugWords, countWordsLoose } from './words.js';
import { item, overall, pct, fmt, titlePixelWidth, TITLE_MAX_PX } from './util.js';

export const SEO_HEAVY = ['keyphrase-set', 'keyphrase-length', 'keyphrase-intro', 'keyphrase-density', 'keyphrase-title', 'keyphrase-meta', 'text-length', 'meta-description-length', 'title-width', 'h1', 'noindex'];
export const NEED_KP = 'Lege eine Fokus-Keyphrase fest.';

function pathOf(url) {
  if (!url) return '';
  try { return new URL(url, 'https://nexpt.ch').pathname; } catch { return String(url).split('?')[0]; }
}

function normPath(p) {
  let x = pathOf(p).toLowerCase();
  if (x.length > 1) x = x.replace(/\/+$/, '');
  return x || '/';
}

/** Zählt Treffer der Keyphrase im ganzen Text. */
export function keyphraseCount(kp, blocks) {
  let n = 0;
  for (const b of blocks) for (const s of splitSentences(b.text)) n += countInSentence(kp, s);
  return n;
}

export function analyzeSeo(c) {
  const { doc, kp, title, titleSource, metaDescription, slug, url, canonical, noindex, og, lang, type, used } = c;
  const items = [];
  const nWords = doc.wordCount;

  // Fokus-Keyphrase
  if (!kp) items.push(item('keyphrase-set', 'bad', 'Fokus-Keyphrase', 'Lege eine Fokus-Keyphrase fest, damit die Seite für einen Suchbegriff geprüft werden kann.'));
  else items.push(item('keyphrase-set', 'good', 'Fokus-Keyphrase', `Die Fokus-Keyphrase ist «${kp.raw}».`));

  const needKp = (id, t) => items.push(item(id, 'bad', t, NEED_KP));

  // Länge der Keyphrase
  if (!kp) needKp('keyphrase-length', 'Länge der Keyphrase');
  else if (kp.words.length <= 4) items.push(item('keyphrase-length', 'good', 'Länge der Keyphrase', `Die Keyphrase hat ${kp.words.length} ${kp.words.length === 1 ? 'Wort' : 'Wörter'}. Das ist kurz genug.`));
  else items.push(item('keyphrase-length', 'bad', 'Länge der Keyphrase', `Die Keyphrase hat ${kp.words.length} Wörter. Empfohlen sind höchstens 4. Kürze sie auf den wichtigsten Begriff.`));

  // Einleitung
  if (!kp) needKp('keyphrase-intro', 'Keyphrase in der Einleitung');
  else {
    const first = doc.blocks.find((b) => b.type === 'p') || doc.blocks.find((b) => b.type !== 'heading');
    if (!first) items.push(item('keyphrase-intro', 'bad', 'Keyphrase in der Einleitung', 'Es gibt keinen Text. Schreibe eine Einleitung mit der Keyphrase.'));
    else {
      const sents = splitSentences(first.text);
      if (sents.some((s) => containsAll(kp, s))) items.push(item('keyphrase-intro', 'good', 'Keyphrase in der Einleitung', 'Die Keyphrase kommt im ersten Absatz vor.'));
      else if (containsAll(kp, first.text)) items.push(item('keyphrase-intro', 'ok', 'Keyphrase in der Einleitung', 'Die Wörter der Keyphrase kommen im ersten Absatz vor, aber nicht im selben Satz. Baue die Keyphrase in einen Satz der Einleitung ein.'));
      else items.push(item('keyphrase-intro', 'bad', 'Keyphrase in der Einleitung', `Die Keyphrase «${kp.raw}» kommt im ersten Absatz nicht vor. Nenne sie gleich zu Beginn.`));
    }
  }

  // Dichte
  let count = 0;
  let density = 0;
  if (kp) {
    count = keyphraseCount(kp, doc.blocks);
    density = nWords ? (count / nWords) * 100 : 0;
  }
  if (!kp) needKp('keyphrase-density', 'Keyphrase-Dichte');
  else if (count === 0) items.push(item('keyphrase-density', 'bad', 'Keyphrase-Dichte', `Die Keyphrase kommt im Text 0 Mal vor. Bei ${nWords} Wörtern wären etwa ${Math.max(1, Math.ceil(nWords * 0.005))} bis ${Math.max(1, Math.floor(nWords * 0.03))} Nennungen passend.`));
  else if (density < 0.5) items.push(item('keyphrase-density', 'bad', 'Keyphrase-Dichte', `Die Keyphrase kommt ${count} Mal vor (${fmt(density, 2)} %). Das ist zu selten. Empfohlen sind 0,5 bis 3 %, bei ${nWords} Wörtern mindestens ${Math.ceil(nWords * 0.005)} Mal.`));
  else if (density <= 3) items.push(item('keyphrase-density', 'good', 'Keyphrase-Dichte', `Die Keyphrase kommt ${count} Mal vor (${fmt(density, 2)} %). Das passt (0,5 bis 3 %).`));
  else items.push(item('keyphrase-density', 'bad', 'Keyphrase-Dichte', `Die Keyphrase kommt ${count} Mal vor (${fmt(density, 2)} %). Das ist zu oft und wirkt überoptimiert. Empfohlen sind höchstens 3 %, bei ${nWords} Wörtern höchstens ${Math.floor(nWords * 0.03)} Mal.`));

  // Titel
  const tTokens = tokens(title);
  if (!kp) needKp('keyphrase-title', 'Keyphrase im SEO-Titel');
  else if (!title) items.push(item('keyphrase-title', 'bad', 'Keyphrase im SEO-Titel', 'Es gibt keinen SEO-Titel. Setze einen Titel, der die Keyphrase enthält.'));
  else if (!containsAll(kp, title)) items.push(item('keyphrase-title', 'bad', 'Keyphrase im SEO-Titel', `Die Keyphrase «${kp.raw}» kommt im SEO-Titel nicht vor. Nimm sie in den Titel auf, am besten an den Anfang.`));
  else {
    const stems = tTokens.map(stem);
    const firstIdx = stems.findIndex((s) => kp.content.includes(s));
    const before = tTokens.slice(0, firstIdx).every((w) => isStop(w));
    if (firstIdx <= 0 || before) items.push(item('keyphrase-title', 'good', 'Keyphrase im SEO-Titel', 'Der SEO-Titel beginnt mit der Keyphrase.'));
    else items.push(item('keyphrase-title', 'ok', 'Keyphrase im SEO-Titel', `Die Keyphrase steht im SEO-Titel erst an Position ${firstIdx + 1}. Je weiter vorne sie steht, desto besser.`));
  }

  // Meta-Beschreibung
  if (!kp) needKp('keyphrase-meta', 'Keyphrase in der Meta-Beschreibung');
  else if (!metaDescription) items.push(item('keyphrase-meta', 'bad', 'Keyphrase in der Meta-Beschreibung', 'Es gibt keine Meta-Beschreibung. Schreibe eine, die die Keyphrase enthält.'));
  else if (containsAll(kp, metaDescription)) items.push(item('keyphrase-meta', 'good', 'Keyphrase in der Meta-Beschreibung', 'Die Meta-Beschreibung enthält die Keyphrase.'));
  else items.push(item('keyphrase-meta', 'bad', 'Keyphrase in der Meta-Beschreibung', `Die Meta-Beschreibung enthält die Keyphrase «${kp.raw}» nicht. Baue sie ein.`));

  // Slug
  if (!kp) needKp('keyphrase-slug', 'Keyphrase in der Adresse');
  else {
    const sw = slugWords(slug).map(stem);
    if (!sw.length) items.push(item('keyphrase-slug', 'ok', 'Keyphrase in der Adresse', 'Die Adresse hat keinen eigenen Namen (Startseite). Das ist bei der Startseite in Ordnung.'));
    else {
      const hit = kp.content.filter((s) => sw.includes(s) || sw.some((x) => x === s));
      if (hit.length === kp.content.length) items.push(item('keyphrase-slug', 'good', 'Keyphrase in der Adresse', 'Die Adresse enthält die Keyphrase.'));
      else if (hit.length * 2 >= kp.content.length && hit.length > 0) items.push(item('keyphrase-slug', 'ok', 'Keyphrase in der Adresse', `Die Adresse enthält nur ${hit.length} von ${kp.content.length} Wörtern der Keyphrase. Ergänze die fehlenden Wörter, wenn die Adresse noch nicht veröffentlicht ist.`));
      else items.push(item('keyphrase-slug', 'bad', 'Keyphrase in der Adresse', `Die Adresse enthält die Keyphrase «${kp.raw}» nicht. Nimm sie in die Adresse auf, solange die Seite noch nicht veröffentlicht ist.`));
    }
  }

  // H1
  if (!kp) needKp('keyphrase-h1', 'Keyphrase in der H1');
  else if (!doc.h1Texts.length) items.push(item('keyphrase-h1', 'bad', 'Keyphrase in der H1', 'Es gibt keine H1. Setze eine Hauptüberschrift mit der Keyphrase.'));
  else if (doc.h1Texts.some((t) => containsAll(kp, t))) items.push(item('keyphrase-h1', 'good', 'Keyphrase in der H1', 'Die Hauptüberschrift enthält die Keyphrase.'));
  else items.push(item('keyphrase-h1', 'bad', 'Keyphrase in der H1', `Die H1 «${doc.h1Texts[0].slice(0, 60)}» enthält die Keyphrase nicht. Nimm sie auf.`));

  // H2/H3
  {
    const subs = doc.headings.filter((h) => h.level === 2 || h.level === 3);
    if (!kp) needKp('keyphrase-subheadings', 'Keyphrase in Zwischenüberschriften');
    else if (!subs.length) {
      if (nWords >= 300) items.push(item('keyphrase-subheadings', 'bad', 'Keyphrase in Zwischenüberschriften', 'Der Text hat keine H2- oder H3-Überschriften. Gliedere ihn und nutze die Keyphrase in einigen davon.'));
      else items.push(item('keyphrase-subheadings', 'ok', 'Keyphrase in Zwischenüberschriften', 'Es gibt keine H2- oder H3-Überschriften. Bei so kurzem Text ist das vertretbar, eine Überschrift mit der Keyphrase hilft trotzdem.'));
    } else {
      const m = subs.filter((h) => containsAll(kp, h.text)).length;
      const p = pct(m, subs.length);
      if (m === 0) items.push(item('keyphrase-subheadings', 'bad', 'Keyphrase in Zwischenüberschriften', (subs.length === 1 ? 'Die Zwischenüberschrift enthält die Keyphrase nicht.' : `Keine der ${subs.length} Zwischenüberschriften enthält die Keyphrase.`) + ' Empfohlen sind 30 bis 75 %.'));
      else if (p < 30) items.push(item('keyphrase-subheadings', 'ok', 'Keyphrase in Zwischenüberschriften', `${m} von ${subs.length} Zwischenüberschriften (${fmt(p, 0)} %) ${m === 1 && subs.length === 1 ? 'enthält' : 'enthalten'} die Keyphrase. Empfohlen sind 30 bis 75 %.`));
      else if (p <= 75) items.push(item('keyphrase-subheadings', 'good', 'Keyphrase in Zwischenüberschriften', `${m} von ${subs.length} Zwischenüberschriften (${fmt(p, 0)} %) ${m === 1 && subs.length === 1 ? 'enthält' : 'enthalten'} die Keyphrase. Das passt.`));
      else items.push(item('keyphrase-subheadings', 'ok', 'Keyphrase in Zwischenüberschriften', `${m} von ${subs.length} Zwischenüberschriften (${fmt(p, 0)} %) ${m === 1 && subs.length === 1 ? 'enthält' : 'enthalten'} die Keyphrase. Das ist zu viel, empfohlen sind 30 bis 75 %.`));
    }
  }

  // Bild-Alt mit Keyphrase
  if (!kp) needKp('keyphrase-alt', 'Keyphrase in Bild-Alt-Texten');
  else if (!doc.images.length) items.push(item('keyphrase-alt', 'bad', 'Keyphrase in Bild-Alt-Texten', 'Es gibt keine Bilder. Füge ein Bild ein und nenne die Keyphrase in dessen Alt-Text.'));
  else {
    const m = doc.images.filter((i) => i.alt && containsAll(kp, i.alt)).length;
    if (m > 0) items.push(item('keyphrase-alt', 'good', 'Keyphrase in Bild-Alt-Texten', `${m} von ${doc.images.length} ${doc.images.length === 1 ? 'Bild hat' : 'Bildern haben'} die Keyphrase im Alt-Text.`));
    else items.push(item('keyphrase-alt', 'bad', 'Keyphrase in Bild-Alt-Texten', `Keiner der Alt-Texte enthält die Keyphrase «${kp.raw}». Beschreibe mindestens ein Bild mit der Keyphrase.`));
  }

  // Keyphrase bereits verwendet
  if (!kp) needKp('keyphrase-unique', 'Keyphrase bereits verwendet');
  else {
    const same = (used || []).filter((u) => fold(tokens(u.keyphrase).join(' ')) === fold(kp.words.join(' ')));
    if (!same.length) items.push(item('keyphrase-unique', 'good', 'Keyphrase bereits verwendet', 'Du hast diese Keyphrase noch auf keiner anderen Seite verwendet.'));
    else items.push(item('keyphrase-unique', 'bad', 'Keyphrase bereits verwendet', `Die Keyphrase «${kp.raw}» ist schon bei ${same.length === 1 ? 'einer anderen Seite' : `${same.length} anderen Seiten`} festgelegt (${same.slice(0, 3).map((s) => s.label || s.key).join(', ')}). Seiten würden sich im Suchergebnis konkurrenzieren. Wähle eine eigene Keyphrase.`));
  }

  // Textlänge
  {
    const min = type === 'post' ? 300 : 250;
    const label = type === 'post' ? 'Beitrag' : 'Seite';
    if (nWords >= min) items.push(item('text-length', 'good', 'Textlänge', `Der Text hat ${nWords} Wörter. Für ${type === 'post' ? 'einen Beitrag' : 'eine Seite'} sind mindestens ${min} empfohlen.`));
    else if (nWords >= min * 0.6) items.push(item('text-length', 'ok', 'Textlänge', `Der Text hat ${nWords} Wörter. Für ${type === 'post' ? 'einen Beitrag' : 'eine Seite'} sind mindestens ${min} empfohlen. Schreibe noch etwa ${min - nWords} Wörter dazu.`));
    else items.push(item('text-length', 'bad', 'Textlänge', `Der Text hat nur ${nWords} Wörter. Das ist für ${type === 'post' ? 'einen Beitrag' : 'eine Seite'} zu dünn (mindestens ${min} empfohlen). Suchmaschinen stufen eine ${label} mit so wenig Text oft als wenig hilfreich ein.`));
  }

  // Meta-Beschreibung Länge
  {
    const len = [...metaDescription].length;
    if (!len) items.push(item('meta-description-length', 'bad', 'Länge der Meta-Beschreibung', 'Es gibt keine Meta-Beschreibung. Schreibe eine mit 120 bis 156 Zeichen, sonst wählt Google selbst einen Ausschnitt.'));
    else if (len < 120) items.push(item('meta-description-length', 'ok', 'Länge der Meta-Beschreibung', `Die Meta-Beschreibung hat ${len} Zeichen. Nutze den Platz besser: empfohlen sind 120 bis 156 Zeichen (${120 - len} mehr).`));
    else if (len <= 156) items.push(item('meta-description-length', 'good', 'Länge der Meta-Beschreibung', `Die Meta-Beschreibung hat ${len} Zeichen. Das passt (120 bis 156).`));
    else items.push(item('meta-description-length', 'ok', 'Länge der Meta-Beschreibung', `Die Meta-Beschreibung hat ${len} Zeichen und wird in der Suche abgeschnitten. Kürze sie um ${len - 156} Zeichen auf höchstens 156.`));
  }

  // Titel Länge/Breite
  {
    const len = [...title].length;
    const px = titlePixelWidth(title);
    const note = titleSource === 'html' ? ' (aus dem ausgelieferten HTML)' : '';
    if (!len) items.push(item('title-width', 'bad', 'Länge des SEO-Titels', 'Es gibt keinen SEO-Titel. Setze einen mit etwa 35 bis 60 Zeichen.'));
    else if (px > TITLE_MAX_PX || len > 65) items.push(item('title-width', 'ok', 'Länge des SEO-Titels', `Der SEO-Titel${note} hat ${len} Zeichen (etwa ${px} Pixel) und wird in der Suche abgeschnitten. Kürze ihn auf höchstens 60 Zeichen.`));
    else if (len < 35) items.push(item('title-width', 'ok', 'Länge des SEO-Titels', `Der SEO-Titel${note} hat nur ${len} Zeichen. Nutze mehr Platz, etwa 35 bis 60 Zeichen, mit Keyphrase und Nutzen.`));
    else items.push(item('title-width', 'good', 'Länge des SEO-Titels', `Der SEO-Titel${note} hat ${len} Zeichen (etwa ${px} Pixel) und passt in die Suchergebnisse.`));
  }

  // Links
  const internal = doc.links.filter((l) => l.internal).length;
  const external = doc.links.filter((l) => !l.internal).length;
  const externalFollow = doc.links.filter((l) => !l.internal && !l.nofollow).length;
  if (internal > 0) items.push(item('internal-links', 'good', 'Interne Links', `Der Text enthält ${internal} interne ${internal === 1 ? 'Link' : 'Links'}.`));
  else items.push(item('internal-links', 'bad', 'Interne Links', 'Der Text enthält keinen internen Link. Verlinke auf passende andere Seiten deiner Website.'));
  if (external > 0) items.push(item('external-links', 'good', 'Externe Links', `Der Text enthält ${external} externe ${external === 1 ? 'Link' : 'Links'}${externalFollow < external ? ` (davon ${external - externalFollow} mit nofollow)` : ''}.`));
  else items.push(item('external-links', 'ok', 'Externe Links', 'Der Text enthält keinen externen Link. Ein Link auf eine verlässliche Quelle stärkt den Text.'));

  // Bilder
  const imgs = doc.images;
  const noAlt = imgs.filter((i) => !i.alt && !i.decorative).length;
  if (!imgs.length) items.push(item('images', 'bad', 'Bilder', 'Der Text enthält kein Bild. Füge mindestens ein passendes Bild ein.'));
  else items.push(item('images', 'good', 'Bilder', `Der Text enthält ${imgs.length} ${imgs.length === 1 ? 'Bild' : 'Bilder'}.`));
  if (!imgs.length) items.push(item('image-alt', 'ok', 'Alt-Texte der Bilder', 'Es gibt keine Bilder, also auch keine Alt-Texte.'));
  else if (noAlt === 0) items.push(item('image-alt', 'good', 'Alt-Texte der Bilder', 'Alle Bilder haben einen Alt-Text.'));
  else items.push(item('image-alt', noAlt === imgs.length ? 'bad' : 'ok', 'Alt-Texte der Bilder', `${noAlt} von ${imgs.length} ${imgs.length === 1 ? 'Bild hat' : 'Bildern haben'} keinen Alt-Text. Beschreibe, was auf dem Bild zu sehen ist.`));

  // H1
  if (doc.h1Count === 1) items.push(item('h1', 'good', 'Hauptüberschrift (H1)', 'Die Seite hat genau eine H1.'));
  else if (doc.h1Count === 0) items.push(item('h1', 'bad', 'Hauptüberschrift (H1)', 'Die Seite hat keine H1. Setze genau eine Hauptüberschrift.'));
  else items.push(item('h1', 'ok', 'Hauptüberschrift (H1)', `Die Seite hat ${doc.h1Count} H1. Verwende genau eine und stufe die anderen als H2 ein.`));

  // Canonical
  {
    if (!canonical) items.push(item('canonical', 'ok', 'Canonical-Link', 'Die Seite hat keinen Canonical-Link. Setze ihn auf die eigene Adresse, um doppelte Inhalte zu vermeiden.'));
    else if (!url) items.push(item('canonical', 'good', 'Canonical-Link', `Der Canonical-Link ist gesetzt: ${canonical}`));
    else if (normPath(canonical) === normPath(url)) items.push(item('canonical', 'good', 'Canonical-Link', 'Der Canonical-Link zeigt auf die Seite selbst.'));
    else items.push(item('canonical', 'ok', 'Canonical-Link', `Der Canonical-Link zeigt auf eine andere Adresse (${canonical}). Das ist nur richtig, wenn die Seite ein Duplikat ist.`));
  }

  // noindex
  if (noindex) items.push(item('noindex', 'bad', 'Indexierung', 'Die Seite ist auf noindex gesetzt und taucht nicht in Suchmaschinen auf. Entferne das, wenn sie gefunden werden soll.'));
  else items.push(item('noindex', 'good', 'Indexierung', 'Die Seite darf von Suchmaschinen indexiert werden.'));

  // Open Graph
  {
    const miss = ['title', 'description', 'image'].filter((k) => !og[k]);
    if (!miss.length) items.push(item('og-tags', 'good', 'Social-Vorschau (Open Graph)', 'og:title, og:description und og:image sind gesetzt.'));
    else if (miss.length === 3) items.push(item('og-tags', 'bad', 'Social-Vorschau (Open Graph)', 'og:title, og:description und og:image fehlen. Beim Teilen erscheint keine ordentliche Vorschau.'));
    else items.push(item('og-tags', 'ok', 'Social-Vorschau (Open Graph)', `Es fehlt: ${miss.map((m) => 'og:' + m).join(', ')}. Ergänze es für eine vollständige Vorschau beim Teilen.`));
  }

  // Sprache
  {
    const l = (lang || '').toLowerCase();
    if (l === 'de-ch') items.push(item('lang', 'good', 'Sprache', 'Das lang-Attribut ist de-CH.'));
    else if (l.startsWith('de')) items.push(item('lang', 'ok', 'Sprache', `Das lang-Attribut ist «${lang}». Für Schweizer Inhalte ist de-CH passend.`));
    else if (!l) items.push(item('lang', 'bad', 'Sprache', 'Das lang-Attribut fehlt am html-Element. Setze lang="de-CH".'));
    else items.push(item('lang', 'bad', 'Sprache', `Das lang-Attribut ist «${lang}», der Text ist aber deutsch. Setze lang="de-CH".`));
  }

  const hasKp = !!kp;
  return {
    items,
    score: hasKp ? overall(items, SEO_HEAVY) : 'none',
    stats: { keyphraseCount: count, keyphraseDensity: Math.round(density * 100) / 100, images: imgs.length, imagesWithoutAlt: noAlt, internalLinks: internal, externalLinks: external },
  };
}
