import test from 'node:test';
import assert from 'node:assert/strict';
import { parseHtml, extractDocument, decodeEntities, countWords } from '../lib/html.js';

test('Entities', () => {
  assert.equal(decodeEntities('M&uuml;ller &amp; S&#246;hne &#x41; &nbsp;x &unbekannt;'), 'Müller & Söhne A  x &unbekannt;');
});

test('Grundstruktur: Titel, Meta, Canonical, lang, og', () => {
  const d = extractDocument(`<!doctype html><html lang="de-CH"><head><title>Titel &amp; Co</title>
    <meta name="description" content="Beschreibung hier"><meta name="robots" content="noindex, follow">
    <link rel="canonical" href="https://nexpt.ch/x/"><meta property="og:title" content="OG"><meta name="twitter:card" content="summary"></head>
    <body><h1>Eins</h1><p>Text <a href="/a">intern</a> <a href="https://example.com" rel="nofollow noopener">extern</a> <a href="mailto:a@b.ch">m</a></p></body></html>`);
  assert.equal(d.lang, 'de-CH');
  assert.equal(d.title, 'Titel & Co');
  assert.equal(d.metaDescription, 'Beschreibung hier');
  assert.equal(d.noindex, true);
  assert.equal(d.canonical, 'https://nexpt.ch/x/');
  assert.equal(d.og.title, 'OG');
  assert.equal(d.twitter.card, 'summary');
  assert.equal(d.h1Count, 1);
  assert.equal(d.links.length, 2);
  assert.equal(d.links[0].internal, true);
  assert.equal(d.links[1].internal, false);
  assert.equal(d.links[1].nofollow, true);
});

test('absolute Links auf die eigene Domain sind intern', () => {
  const d = extractDocument('<body><p><a href="https://nexpt.ch/work/">a</a><a href="https://www.nexpt.ch/">b</a><a href="//fremd.ch/">c</a></p></body>');
  assert.deepEqual(d.links.map((l) => l.internal), [true, true, false]);
});

test('Bilder mit und ohne alt, dekorativ', () => {
  const d = extractDocument('<main><img src="/a.png" alt="Ein Bild"><img src="/b.png"><img src="/c.png" alt="" role="presentation"></main>');
  assert.equal(d.images.length, 3);
  assert.equal(d.images[0].alt, 'Ein Bild');
  assert.equal(d.images[1].alt, '');
  assert.equal(d.images[2].decorative, true);
});

test('script, style, nav, footer werden ignoriert', () => {
  const d = extractDocument('<body><nav>Menü Menü</nav><script>var a="<p>x</p>"</script><style>p{}</style><p>Echter Text hier.</p><footer>Fuss</footer></body>');
  assert.equal(d.text, 'Echter Text hier.');
});

test('main wird bevorzugt', () => {
  const d = extractDocument('<body><div>Aussen</div><main><p>Innen drin</p></main></body>');
  assert.equal(d.text, 'Innen drin');
});

test('offene und kaputte Tags', () => {
  const d = extractDocument('<div><p>Eins<p>Zwei<ul><li>a<li>b</ul><b>fett <i>kursiv</div> < 5 <p class="x>kaputt');
  assert.ok(d.blocks.length >= 3);
  assert.ok(d.text.includes('Zwei'));
});

test('leere und seltsame Eingaben werfen nicht', () => {
  for (const x of ['', ' ', '<', '<<<>>>', '<!--', '<!-- x -->', '<script>', '\u0000', null, undefined, 42, '<p'.repeat(5000), '<div>'.repeat(5000)]) {
    const d = extractDocument(x);
    assert.equal(typeof d.wordCount, 'number');
  }
});

test('Überschriften und Absätze in Reihenfolge', () => {
  const d = extractDocument('<main><h1>A</h1><p>eins zwei</p><h2>B</h2><p>drei</p></main>');
  assert.deepEqual(d.blocks.map((b) => b.type), ['heading', 'p', 'heading', 'p']);
  assert.deepEqual(d.headingCounts, { h1: 1, h2: 1, h3: 0 });
});

test('versteckte Elemente zählen nicht', () => {
  const d = extractDocument('<main><p hidden>weg</p><p>da</p><div style="display:none"><p>auch weg</p></div></main>');
  assert.equal(d.text, 'da');
});

test('countWords', () => {
  assert.equal(countWords('Ein HR-Tool, 2026 – fertig!'), 4);
  assert.equal(countWords(''), 0);
});

test('parseHtml: tiefe Verschachtelung bleibt stabil', () => {
  const root = parseHtml('<div>'.repeat(20000) + 'x');
  assert.ok(root.children.length >= 1);
});
