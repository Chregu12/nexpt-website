import test from 'node:test';
import assert from 'node:assert/strict';
import { analyze, parseKeyphrase, slugFromUrl } from '../lib/analyze/index.js';
import { fold, stem, splitSentences, syllables, containsAll, countInSentence } from '../lib/analyze/words.js';
import { isPassive } from '../lib/analyze/readability.js';
import { titlePixelWidth } from '../lib/analyze/util.js';

const st = (r, id) => [...r.seo.items, ...r.readability.items].find((i) => i.id === id);
const para = (n, w = 'Wort') => Array.from({ length: n }, (_, i) => `${w}${i % 7 ? 'e' : ''}`).join(' ') + '.';

// ein guter Beitrag (ca. 330 Wörter, kurze Sätze, Übergangswörter, Keyphrase "Personalplanung")
const GOOD_BODY = `
<h1>Personalplanung für kleine Firmen</h1>
<p>Personalplanung hilft dir, den Überblick zu behalten. Deshalb lohnt sich ein fester Ablauf. Wir zeigen dir, wie das geht.</p>
<h2>Warum Personalplanung wichtig ist</h2>
<p>Ohne Plan fehlen oft Leute am falschen Ort. Ausserdem entstehen Überstunden. Dadurch sinkt die Stimmung im Team. Eine gute Personalplanung verhindert das. Zudem sparst du Zeit bei jeder Absprache.</p>
<p>Viele Firmen planen noch mit Papier. Das funktioniert, solange das Team klein bleibt. Sobald es wächst, wird es unübersichtlich. Darum nutzen immer mehr Betriebe digitale Werkzeuge. Sie sehen sofort, wer wann frei ist.</p>
<h2>So gehst du vor</h2>
<p>Sammle zuerst alle Arbeitszeiten. Danach legst du fest, wie viele Personen pro Schicht nötig sind. Trage dann die Ferien ein. Schliesslich prüfst du, ob Lücken bleiben. Falls ja, verschiebst du einzelne Einsätze.</p>
<p>Gib dem Team früh Bescheid. Denn niemand plant gern kurzfristig um. Ausserdem hilft ein fester Termin im Monat. So wissen alle, wann der neue Plan kommt.</p>
<h2>Welche Werkzeuge helfen</h2>
<p>Eine Tabelle genügt für den Start. Später lohnt sich eine Software, die Schichten und Absenzen verbindet. Sie erinnert dich an offene Stellen. Zudem zeigt sie Konflikte sofort an. Mehr dazu findest du auf unserer <a href="/work/hr/">HR-Seite</a>. Eine gute Einführung gibt auch das <a href="https://www.seco.admin.ch">SECO</a>.</p>
<p>Für die Personalplanung zählt am Ende die Praxis. Teste ein Werkzeug zwei Wochen lang. Dann entscheidest du, ob es passt. Frage dein Team nach der Meinung. Denn die Leute arbeiten täglich damit.</p>
<img src="/a.webp" alt="Personalplanung im Team besprechen">
<p>Du siehst: Der Aufwand ist klein, der Nutzen gross. Beginne noch heute mit einem einfachen Plan. Nach einem Monat weisst du, was dir fehlt. Dann baust du aus, was sich bewährt hat. Ergänze Schritt für Schritt, was dein Betrieb braucht. Halte dabei die Regeln einfach, damit alle sie kennen. Bitte auch die Leitung um Rückmeldung zum neuen Ablauf. Ausserdem lohnt sich ein Blick auf andere Firmen. Zudem lernst du von ihren Fehlern. Deshalb tauschen sich viele Betriebe regelmässig aus. Dennoch bleibt jede Lösung etwas Eigenes.</p>
`;
const GOOD = `<!doctype html><html lang="de-CH"><head><title>Personalplanung einfach erklärt | nexpt</title>
<meta name="description" content="Personalplanung für kleine Firmen: So legst du Schichten fest, planst Ferien und behältst den Überblick. Mit Beispielen aus der Praxis.">
<link rel="canonical" href="https://nexpt.ch/blog/personalplanung/">
<meta property="og:title" content="Personalplanung"><meta property="og:description" content="x"><meta property="og:image" content="/i.png"></head>
<body><main>${GOOD_BODY}</main></body></html>`;

test('guter Beitrag: keine Prüfung bad, Gesamtscore good', () => {
  const r = analyze({ html: GOOD, url: '/blog/personalplanung/', focusKeyphrase: 'Personalplanung', type: 'post' });
  const bad = [...r.seo.items, ...r.readability.items].filter((i) => i.status === 'bad');
  assert.deepEqual(bad.map((i) => i.id), [], JSON.stringify(bad));
  assert.equal(r.seo.score, 'good');
  assert.ok(r.stats.words >= 300, 'Wörter ' + r.stats.words);
  assert.ok(r.stats.keyphraseDensity >= 0.5 && r.stats.keyphraseDensity <= 3, 'Dichte ' + r.stats.keyphraseDensity);
  assert.equal(r.stats.headings.h1, 1);
  assert.equal(r.stats.images, 1);
  assert.equal(r.stats.internalLinks, 1);
  assert.equal(r.stats.externalLinks, 1);
  assert.equal(r.readability.score, 'good');
});

test('Items haben immer die Form {id,status,title,text}', () => {
  const r = analyze({ html: GOOD, focusKeyphrase: 'x' });
  for (const i of [...r.seo.items, ...r.readability.items]) {
    assert.ok(i.id && ['good', 'ok', 'bad'].includes(i.status) && i.title && i.text, JSON.stringify(i));
  }
  assert.ok(r.snippet && r.social.og && r.social.twitter);
});

test('ohne Keyphrase: seo=none, keyphrase-Prüfungen bad mit Hinweis, Basisprüfungen laufen', () => {
  const r = analyze({ html: GOOD, url: '/x/' });
  assert.equal(r.seo.score, 'none');
  const k = st(r, 'keyphrase-density');
  assert.equal(k.status, 'bad');
  assert.match(k.text, /Lege eine Fokus-Keyphrase fest/);
  assert.equal(st(r, 'h1').status, 'good');
  assert.equal(st(r, 'meta-description-length').status, 'good');
  assert.equal(r.readability.score, 'good');
});

test('schlechter Text: dünn, ohne Alt, ohne H1, noindex', () => {
  const html = '<html><head><meta name="robots" content="noindex"></head><body><img src="/a.png"><p>Kurz.</p></body></html>';
  const r = analyze({ html, focusKeyphrase: 'Software' });
  assert.equal(r.seo.score, 'bad');
  assert.equal(st(r, 'text-length').status, 'bad');
  assert.equal(st(r, 'h1').status, 'bad');
  assert.equal(st(r, 'noindex').status, 'bad');
  assert.equal(st(r, 'image-alt').status, 'bad');
  assert.equal(st(r, 'lang').status, 'bad');
  assert.equal(st(r, 'internal-links').status, 'bad');
  assert.equal(r.stats.imagesWithoutAlt, 1);
});

test('Keyphrase-Länge: 4 gut, 5 bad', () => {
  const a = analyze({ html: GOOD, focusKeyphrase: 'eins zwei drei vier' });
  const b = analyze({ html: GOOD, focusKeyphrase: 'eins zwei drei vier fünf' });
  assert.equal(st(a, 'keyphrase-length').status, 'good');
  assert.equal(st(b, 'keyphrase-length').status, 'bad');
});

test('Textlänge: Grenzen für Beitrag und Seite', () => {
  const mk = (n) => `<main><p>${Array(n).fill('Wort').join(' ')}.</p></main>`;
  assert.equal(st(analyze({ html: mk(300), type: 'post' }), 'text-length').status, 'good');
  assert.notEqual(st(analyze({ html: mk(299), type: 'post' }), 'text-length').status, 'good');
  assert.equal(st(analyze({ html: mk(250), type: 'page' }), 'text-length').status, 'good');
  assert.equal(st(analyze({ html: mk(249), type: 'page' }), 'text-length').status, 'ok');
  assert.equal(st(analyze({ html: mk(100), type: 'page' }), 'text-length').status, 'bad');
});

test('Meta-Beschreibung: Grenzwerte 120 und 156', () => {
  const len = (n) => analyze({ html: GOOD, metaDescription: 'a'.repeat(n) });
  assert.equal(st(len(119), 'meta-description-length').status, 'ok');
  assert.equal(st(len(120), 'meta-description-length').status, 'good');
  assert.equal(st(len(156), 'meta-description-length').status, 'good');
  assert.equal(st(len(157), 'meta-description-length').status, 'ok');
  const none = analyze({ html: '<body><p>x</p></body>' });
  assert.equal(st(none, 'meta-description-length').status, 'bad');
});

test('SEO-Titel: Länge und Pixelbreite', () => {
  assert.equal(st(analyze({ html: GOOD, title: 'Kurz' }), 'title-width').status, 'ok');
  assert.equal(st(analyze({ html: GOOD, title: 'Personalplanung für kleine Firmen einfach erklärt' }), 'title-width').status, 'good');
  const long = st(analyze({ html: GOOD, title: 'Personalplanung für kleine und mittlere Firmen in der Schweiz einfach erklärt mit Beispielen' }), 'title-width');
  assert.equal(long.status, 'ok');
  assert.match(long.text, /abgeschnitten/);
  assert.ok(titlePixelWidth('WWWWWWWWWW') > titlePixelWidth('iiiiiiiiii'));
});

test('Keyphrase im Titel: Anfang gut, Mitte ok, fehlt bad', () => {
  assert.equal(st(analyze({ html: GOOD, title: 'Personalplanung einfach erklärt', focusKeyphrase: 'Personalplanung' }), 'keyphrase-title').status, 'good');
  assert.equal(st(analyze({ html: GOOD, title: 'Einfach erklärt: Personalplanung', focusKeyphrase: 'Personalplanung' }), 'keyphrase-title').status, 'ok');
  assert.equal(st(analyze({ html: GOOD, title: 'Etwas ganz anderes', focusKeyphrase: 'Personalplanung' }), 'keyphrase-title').status, 'bad');
});

test('Keyphrase im Slug und in der Meta-Beschreibung', () => {
  assert.equal(st(analyze({ html: GOOD, url: '/blog/personalplanung/', focusKeyphrase: 'Personalplanung' }), 'keyphrase-slug').status, 'good');
  assert.equal(st(analyze({ html: GOOD, slug: 'ferienplan', focusKeyphrase: 'Personalplanung' }), 'keyphrase-slug').status, 'bad');
  assert.equal(st(analyze({ html: GOOD, slug: 'personal-planung-tipps', focusKeyphrase: 'Personal Planung' }), 'keyphrase-slug').status, 'good');
  assert.equal(st(analyze({ html: GOOD, metaDescription: 'Nichts dazu.', focusKeyphrase: 'Personalplanung' }), 'keyphrase-meta').status, 'bad');
});

test('Keyphrase-Varianten: Plural, Umlaute, Gross/Klein, Wortreihenfolge', () => {
  const kp = parseKeyphrase('Lösung für Kunden');
  assert.ok(containsAll(kp, 'Wir finden Loesungen fuer unsere Kunden.'));
  assert.ok(containsAll(kp, 'KUNDEN erhalten eine Lösung'));
  assert.ok(!containsAll(kp, 'Wir finden Lösungen für Lieferanten.'));
  assert.equal(countInSentence(parseKeyphrase('Büro'), 'Das Büro und die Büros'), 2);
  assert.equal(countInSentence(parseKeyphrase('Webdesign Zürich'), 'Webdesign in Zuerich ist gut'), 1);
  assert.equal(countInSentence(parseKeyphrase('Webdesign Zürich'), 'Webdesign Zürich und Webdesign Zürich'), 2);
  assert.equal(stem('Mitarbeitern'), stem('Mitarbeiter'));
  assert.equal(fold('Straße Ärger'), 'strasse arger');
});

test('Keyphrase-Dichte: Grenzen', () => {
  const body = (n, total) => {
    const filler = Array(total - n).fill('lorem').join(' ');
    return `<html lang="de-CH"><body><main><h1>T</h1><p>${filler} ${Array(n).fill('Zielwort').join(' ')}.</p></main></body></html>`;
  };
  assert.equal(st(analyze({ html: body(0, 200), focusKeyphrase: 'Zielwort' }), 'keyphrase-density').status, 'bad');
  assert.equal(st(analyze({ html: body(1, 399), focusKeyphrase: 'Zielwort' }), 'keyphrase-density').status, 'bad'); // 0,25 %
  assert.equal(st(analyze({ html: body(2, 399), focusKeyphrase: 'Zielwort' }), 'keyphrase-density').status, 'good'); // 0,5 %
  assert.equal(st(analyze({ html: body(12, 399), focusKeyphrase: 'Zielwort' }), 'keyphrase-density').status, 'good'); // 3 %
  assert.equal(st(analyze({ html: body(13, 399), focusKeyphrase: 'Zielwort' }), 'keyphrase-density').status, 'bad'); // 3,25 %
});

test('Keyphrase in Einleitung', () => {
  const mk = (p1) => `<main><h1>T</h1><p>${p1}</p><p>Später kommt Zielwort vor.</p></main>`;
  assert.equal(st(analyze({ html: mk('Hier steht Zielwort gleich am Anfang.'), focusKeyphrase: 'Zielwort' }), 'keyphrase-intro').status, 'good');
  assert.equal(st(analyze({ html: mk('Hier steht nichts.'), focusKeyphrase: 'Zielwort' }), 'keyphrase-intro').status, 'bad');
  const kp2 = analyze({ html: mk('Das Ziel ist klar. Ein Wort dazu folgt.'), focusKeyphrase: 'Ziel Wort' });
  assert.equal(st(kp2, 'keyphrase-intro').status, 'ok');
});

test('Zwischenüberschriften: 30 bis 75 Prozent', () => {
  const h = (arr) => `<main><h1>T</h1><p>Text.</p>${arr.map((t) => `<h2>${t}</h2><p>Absatz.</p>`).join('')}</main>`;
  const f = (arr) => st(analyze({ html: h(arr), focusKeyphrase: 'Zielwort' }), 'keyphrase-subheadings').status;
  assert.equal(f(['Zielwort hier', 'Anderes', 'Mehr']), 'good'); // 33 %
  assert.equal(f(['Anderes', 'Mehr']), 'bad');
  assert.equal(f(['Zielwort', 'Zielwort', 'Zielwort', 'Zielwort']), 'ok'); // 100 %
  assert.equal(f(['Zielwort', 'a', 'b', 'c', 'd', 'e', 'f']), 'ok'); // 14 %
});

test('Bild-Alt mit Keyphrase', () => {
  const html = (alt) => `<main><h1>T</h1><p>x</p><img src="/a.png" alt="${alt}"></main>`;
  assert.equal(st(analyze({ html: html('Ein Zielwort-Bild'), focusKeyphrase: 'Zielwort' }), 'keyphrase-alt').status, 'good');
  assert.equal(st(analyze({ html: html('Irgendwas'), focusKeyphrase: 'Zielwort' }), 'keyphrase-alt').status, 'bad');
});

test('H1: genau eine', () => {
  assert.equal(st(analyze({ html: '<main><h1>a</h1><h1>b</h1></main>' }), 'h1').status, 'ok');
  assert.equal(st(analyze({ html: '<main><h2>a</h2></main>' }), 'h1').status, 'bad');
});

test('Canonical: selbstreferenzierend, fremd, fehlt', () => {
  const c = (href) => analyze({ html: `<html><head>${href ? `<link rel="canonical" href="${href}">` : ''}</head><body><main><h1>x</h1></main></body></html>`, url: '/work/hr/' });
  assert.equal(st(c('https://nexpt.ch/work/hr/'), 'canonical').status, 'good');
  assert.equal(st(c('https://nexpt.ch/work/hr'), 'canonical').status, 'good');
  assert.equal(st(c('https://nexpt.ch/anders/'), 'canonical').status, 'ok');
  assert.equal(st(c(''), 'canonical').status, 'ok');
});

test('Open Graph und Sprache', () => {
  const r = analyze({ html: '<html lang="de-DE"><head><meta property="og:title" content="a"></head><body><main><h1>x</h1></main></body></html>' });
  assert.equal(st(r, 'og-tags').status, 'ok');
  assert.match(st(r, 'og-tags').text, /og:description/);
  assert.equal(st(r, 'lang').status, 'ok');
  assert.equal(st(analyze({ html: '<html lang="en"><body></body></html>' }), 'lang').status, 'bad');
  const ov = analyze({ html: '<body><main><h1>x</h1></main></body>', override: { ogTitle: 'a', ogDescription: 'b', ogImage: '/c.png' } });
  assert.equal(st(ov, 'og-tags').status, 'good');
});

test('Override-Felder gehen vor die Seite (Titel, noindex)', () => {
  const r = analyze({ html: GOOD, override: { metaTitle: 'Eigener Titel für diese Seite hier', noindex: true } });
  assert.equal(r.snippet.title, 'Eigener Titel für diese Seite hier');
  assert.equal(st(r, 'noindex').status, 'bad');
});

test('Keyphrase auf anderer Seite bereits verwendet', () => {
  const r = analyze({ html: GOOD, focusKeyphrase: 'Personalplanung', used: [{ key: 'site:/work/hr/', keyphrase: 'personalplanung', label: 'HR' }] });
  assert.equal(st(r, 'keyphrase-unique').status, 'bad');
  assert.match(st(r, 'keyphrase-unique').text, /HR/);
  assert.equal(st(analyze({ html: GOOD, focusKeyphrase: 'Personalplanung', used: [{ key: 'a', keyphrase: 'Andere' }] }), 'keyphrase-unique').status, 'good');
});

test('Lesbarkeit: schwerer Text wird schlecht bewertet', () => {
  const s = 'Die Implementierungsmöglichkeiten hinsichtlich der Berücksichtigung unterschiedlichster Rahmenbedingungen erfordern eine umfassende Auseinandersetzung mit sämtlichen organisatorischen Voraussetzungen innerhalb der gesamten Verwaltungsstruktur eines mittelständischen Unternehmens, wobei zusätzlich gesetzliche Anforderungen beachtet werden müssen.';
  const html = `<main><h1>T</h1><p>${Array(8).fill(s).join(' ')}</p></main>`;
  const r = analyze({ html });
  assert.equal(st(r, 'flesch').status, 'bad');
  assert.equal(st(r, 'sentence-length').status, 'bad');
  assert.equal(r.readability.score, 'bad');
  assert.ok(r.stats.fleschDe < 30);
});

test('Lesbarkeit: leichter Text', () => {
  const html = `<main><h1>T</h1><p>${Array(12).fill('Wir bauen Seiten. Sie sind schnell. Das hilft dir.').join(' ')}</p></main>`;
  const r = analyze({ html });
  assert.ok(r.stats.fleschDe > 60, String(r.stats.fleschDe));
  assert.equal(st(r, 'flesch').status, 'good');
});

test('Absatzlänge über 150 Wörter wird markiert', () => {
  const long = Array(160).fill('wort').join(' ') + '.';
  const r = analyze({ html: `<main><h1>T</h1><p>${long}</p><h2>x</h2><p>kurz</p></main>` });
  assert.notEqual(st(r, 'paragraph-length').status, 'good');
  assert.match(st(r, 'paragraph-length').text, /160/);
});

test('Zwischenüberschriften-Verteilung: über 300 Wörter ohne Überschrift', () => {
  const sec = (n) => `<p>${Array(n).fill('wort').join(' ')}.</p>`;
  assert.equal(st(analyze({ html: `<main><h1>T</h1>${sec(120)}${sec(120)}${sec(120)}</main>` }), 'subheading-distribution').status, 'bad');
  assert.equal(st(analyze({ html: `<main><h1>T</h1>${sec(100)}<h2>a</h2>${sec(100)}<h2>b</h2>${sec(100)}</main>` }), 'subheading-distribution').status, 'good');
  assert.equal(st(analyze({ html: `<main><h1>T</h1>${sec(100)}<h2>a</h2>${sec(320)}</main>` }), 'subheading-distribution').status, 'ok');
});

test('gleiche Satzanfänge hintereinander', () => {
  const same = 'Wir bauen Seiten. Wir testen Seiten. Wir pflegen Seiten. Wir liefern Seiten. ' + 'Das ist anders. Jetzt wechselt es. Danach bleibt es so. '.repeat(2);
  const r = analyze({ html: `<main><p>${same}</p></main>` });
  assert.notEqual(st(r, 'consecutive-sentences').status, 'good');
  const varied = analyze({ html: `<main><p>${'Wir bauen Seiten. Sie laufen schnell. Dann testen wir. Kunden freuen sich. '.repeat(3)}</p></main>` });
  assert.equal(st(varied, 'consecutive-sentences').status, 'good');
});

test('Übergangswörter: Anteil', () => {
  const none = analyze({ html: `<main><p>${'Wir bauen Seiten. Sie laufen schnell. Kunden mögen das. Der Preis stimmt. '.repeat(3)}</p></main>` });
  assert.equal(st(none, 'transition-words').status, 'bad');
  const many = analyze({ html: `<main><p>${'Deshalb bauen wir Seiten. Ausserdem laufen sie schnell. Kunden mögen das. Zudem stimmt der Preis. '.repeat(3)}</p></main>` });
  assert.equal(st(many, 'transition-words').status, 'good');
});

test('Passiv-Heuristik', () => {
  assert.equal(isPassive('Die Seite wird von uns gebaut.'), true);
  assert.equal(isPassive('Das Konzept wurde gestern präsentiert.'), true);
  assert.equal(isPassive('Der Brief ist gestern geschickt.'), true);
  assert.equal(isPassive('Die Daten sind gespeichert worden.'), true);
  assert.equal(isPassive('Wir bauen die Seite für dich.'), false);
  assert.equal(isPassive('Die Seite ist schnell und gut.'), false);
  assert.equal(isPassive('Er ist gegangen.'), false);
  const passive = analyze({ html: `<main><p>${'Die Seite wird gebaut. Der Text wurde geschrieben. Die Bilder werden geliefert. '.repeat(4)}</p></main>` });
  assert.equal(st(passive, 'passive-voice').status, 'bad');
});

test('sehr lange Wörter nur als Hinweis, ohne Einfluss auf den Score', () => {
  const html = `<main><h1>T</h1><p>${'Deshalb bauen wir Seiten. Zudem sind sie schnell. Ausserdem hilft das dir. '.repeat(8)} Dennoch ist die Donaudampfschifffahrtsgesellschaft da.</p></main>`;
  const r = analyze({ html });
  assert.equal(st(r, 'long-words').status, 'ok');
  assert.match(st(r, 'long-words').text, /Donaudampfschifffahrtsgesellschaft/);
  assert.equal(r.readability.score, 'good');
});

test('Sätze: Abkürzungen und Zahlen', () => {
  assert.deepEqual(splitSentences('Wir zeigen z. B. HR. Das ist gut!'), ['Wir zeigen z. B. HR.', 'Das ist gut!']);
  assert.deepEqual(splitSentences('Am 5. Mai ist es so. Danach nicht mehr.'), ['Am 5. Mai ist es so.', 'Danach nicht mehr.']);
  assert.deepEqual(splitSentences('Kosten ca. 5.5 Mio. Franken. Fertig?'), ['Kosten ca. 5.5 Mio. Franken.', 'Fertig?']);
  assert.deepEqual(splitSentences(''), []);
});

test('Silben (Deutsch)', () => {
  assert.equal(syllables('Haus'), 1);
  assert.equal(syllables('Arbeit'), 2);
  assert.equal(syllables('Software'), 3);
  assert.equal(syllables('Familie'), 3);
  assert.equal(syllables('Personalplanung'), 5);
  assert.equal(syllables('2026'), 1);
});

test('leere und kaputte Eingaben', () => {
  for (const input of [{}, { html: '' }, { html: '<' }, { html: '<<<>>>' }, { html: null }, { html: 5 }, { html: '<p>' }, { html: '\u0000\u0001' }, { html: '<html><body></body></html>', focusKeyphrase: '   ' }, { html: 'nur Text ohne Tags', focusKeyphrase: 'Text' }]) {
    const r = analyze(input);
    assert.ok(Array.isArray(r.seo.items) && r.seo.items.length > 5);
    assert.ok(['good', 'ok', 'bad', 'none'].includes(r.seo.score));
    assert.ok(['good', 'ok', 'bad', 'none'].includes(r.readability.score));
    assert.equal(typeof r.stats.words, 'number');
  }
  assert.equal(analyze({}).readability.score, 'none');
});

test('sehr langer Text bleibt schnell', () => {
  const html = `<main>${'<p>Wir bauen schnelle Seiten für kleine Firmen. Das funktioniert gut. </p>'.repeat(5000)}</main>`;
  const t = Date.now();
  const r = analyze({ html, focusKeyphrase: 'schnelle Seiten' });
  assert.ok(Date.now() - t < 3000);
  assert.ok(r.stats.words >= 50000);
});

test('slugFromUrl', () => {
  assert.equal(slugFromUrl('/work/hr/'), 'work-hr');
  assert.equal(slugFromUrl('https://nexpt.ch/blog/personalplanung/?x=1'), 'blog-personalplanung');
  assert.equal(slugFromUrl('/home'), '');
});

test('Texte: keine Gedankenstriche, kein ß', () => {
  const r = analyze({ html: '<main><h1>x</h1></main>', focusKeyphrase: 'a' });
  for (const i of [...r.seo.items, ...r.readability.items]) {
    assert.ok(!/[—–]/.test(i.text + i.title), i.id);
    assert.ok(!/ß/.test(i.text + i.title), i.id);
  }
});
