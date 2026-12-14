import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { tokenize, patchHead, patchImages, readHead, escapeAttr } from '../lib/htmlpatch.js';

const dist = join(dirname(fileURLToPath(import.meta.url)), '../../angular/dist/nexpt-angular/browser');
const real = join(dist, 'work/hr/index.html');
const html = existsSync(real)
  ? readFileSync(real, 'utf8')
  : '<!DOCTYPE html><html><head><title>T</title><meta name="description" content="d"></head><body><h1>H</h1></body></html>';

test('Tokenizer: Raw-Text-Elemente bleiben ein Block, Attribute mit > und Anführungszeichen', () => {
  const src = '<head><title>a <b> & c</title><script>if (a<b) {"</p>"}</script><meta content="x>y" name=d></head>';
  const t = tokenize(src);
  assert.deepEqual(t.filter((x) => x.type === 'start').map((x) => x.name), ['head', 'title', 'script', 'meta']);
  const meta = t.find((x) => x.name === 'meta');
  assert.equal(meta.attrs.find((a) => a.name === 'content').value, 'x>y');
  assert.equal(meta.attrs.find((a) => a.name === 'name').value, 'd');
});

test('patchHead ersetzt vorhandene Tags und lässt JSON-LD und den Rest unverändert', () => {
  const r = patchHead(html, {
    title: 'Neuer Titel & "mehr"',
    description: 'Neue Beschreibung <b>',
    canonical: 'https://nexpt.ch/work/hr/?a=1&b=2',
    ogTitle: 'OG',
    ogDescription: 'OGD',
    ogImage: 'https://nexpt.ch/x.png',
    twitterTitle: 'TW',
    twitterDescription: 'TWD',
    twitterImage: 'https://nexpt.ch/y.png',
  });
  assert.ok(r.changed >= 9);
  const h = readHead(r.html);
  assert.equal(h.title, 'Neuer Titel & "mehr"');
  assert.equal(h.description, 'Neue Beschreibung <b>');
  assert.equal(h.canonical, 'https://nexpt.ch/work/hr/?a=1&b=2');
  assert.equal(h.twitterImage, 'https://nexpt.ch/y.png');
  assert.ok(r.html.includes('content="Neue Beschreibung &lt;b&gt;"'));
  const ld = (s) => (s.match(/<script type="application\/ld\+json"[\s\S]*?<\/script>/g) || []).join('');
  assert.equal(ld(r.html), ld(html));
  assert.equal(r.html.slice(r.html.indexOf('<body')), html.slice(html.indexOf('<body')));
});

test('patchHead ist idempotent und ändert ohne Felder nichts', () => {
  const f = { title: 'X', description: 'Y', noindex: true, ogImage: 'https://nexpt.ch/n.png' };
  const a = patchHead(html, f);
  const b = patchHead(a.html, f);
  assert.equal(b.changed, 0);
  assert.equal(b.html, a.html);
  assert.equal(patchHead(html, {}).html, html);
  assert.equal(patchHead(html, { title: '', description: '  ', noindex: false }).changed, 0);
});

test('patchHead ergänzt fehlende Tags im head mit data-nexpt-seo', () => {
  const min = '<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><p>x</p></body></html>';
  const r = patchHead(min, { title: 'T', description: 'D', canonical: 'https://nexpt.ch/', noindex: true, twitterTitle: 'W' });
  const h = readHead(r.html);
  assert.equal(h.title, 'T');
  assert.equal(h.description, 'D');
  assert.equal(h.canonical, 'https://nexpt.ch/');
  assert.equal(h.noindex, true);
  assert.equal(h.twitterTitle, 'W');
  assert.match(r.html, /<meta name="robots" content="noindex,follow" data-nexpt-seo="">/);
  assert.ok(r.html.indexOf('data-nexpt-seo') < r.html.indexOf('</head>'));
  assert.ok(r.html.endsWith('<body><p>x</p></body></html>'));
});

test('noindex ersetzt index in vorhandenem robots-Tag und behält die übrigen Werte', () => {
  const src = '<html><head><meta name="robots" content="index,follow,max-snippet:-1"></head><body></body></html>';
  const r = patchHead(src, { noindex: true });
  assert.equal(readHead(r.html).robots, 'noindex,follow,max-snippet:-1');
});

test('kaputtes HTML: Fehler statt noch kaputterem Ergebnis', () => {
  assert.throws(() => patchHead('<p>kein head</p>', { title: 'x' }), /head/);
  assert.throws(() => patchHead('', { title: 'x' }), /Leeres/);
  const broken = '<html><head><title>a</title><meta name="description" content="x"></head><body><div><p>offen';
  const r = patchHead(broken, { description: 'neu' });
  assert.equal(r.html, '<html><head><title>a</title><meta name="description" content="neu"></head><body><div><p>offen');
  const unterminated = '<html><head><title>a</title><meta name="description" content="x';
  assert.throws(() => patchHead(unterminated, { title: 'b' }));
});

test('patchImages setzt alt/title über src und srcset, idempotent, nur passende Bilder', () => {
  const src =
    '<html><head></head><body><img src="/assets/a.webp"><img src="https://nexpt.ch/assets/a.webp?v=1" alt="alt"><img srcset="/content/images/size/w300/x.png 300w, /content/images/size/w600/x.png 600w" src="/other.png"><img src="/assets/b.webp" alt="b"><script>"<img src=\'/assets/a.webp\'>"</script></body></html>';
  const map = { '/assets/a.webp': { alt: 'Porträt "A"', title: 'T' }, '/content/images/x.png': { alt: 'X' } };
  const r = patchImages(src, map);
  assert.equal(r.changed, 3);
  assert.equal(r.matched, 3);
  assert.match(r.html, /<img src="\/assets\/a.webp" alt="Porträt &quot;A&quot;" title="T">/);
  assert.match(r.html, /<img src="\/assets\/b.webp" alt="b">/);
  assert.ok(r.html.includes("<script>\"<img src='/assets/a.webp'>\"</script>"));
  const again = patchImages(r.html, map);
  assert.equal(again.changed, 0);
  assert.equal(again.html, r.html);
  assert.equal(patchImages(src, {}).html, src);
});

test('Attribute werden korrekt escaped', () => {
  assert.equal(escapeAttr('a&b"c<d>'), 'a&amp;b&quot;c&lt;d&gt;');
});
