import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeMediaUrl, updateLexicalImages, listLexicalImages, lexicalUsesImage, parseLexical } from '../lib/lexical.js';

const doc = {
  root: {
    type: 'root',
    version: 1,
    children: [
      { type: 'paragraph', children: [{ type: 'text', text: 'Hallo' }] },
      { type: 'image', version: 1, src: '__GHOST_URL__/content/images/size/w1000/2026/10/a.png', width: 10, alt: '', title: '', caption: '' },
      { type: 'gallery', version: 1, images: [{ src: 'https://nexpt.ch/content/images/2026/10/a.png', alt: '', caption: '', row: 0 }, { src: '/content/images/b.png', alt: 'b' }] },
    ],
  },
};
const str = JSON.stringify(doc);

test('Normalisierung: Host, __GHOST_URL__, Grössenvarianten, Query', () => {
  const want = '/content/images/2026/10/a.png';
  for (const u of [
    '__GHOST_URL__/content/images/2026/10/a.png',
    'https://nexpt.ch/content/images/size/w600/2026/10/a.png?x=1',
    'http://127.0.0.1:2368/content/images/size/w1000h500/2026/10/a.png',
    '/content/images/2026/10/a.png',
  ]) assert.equal(normalizeMediaUrl(u), want);
  assert.equal(normalizeMediaUrl('/assets/christian-heusser.webp'), '/assets/christian-heusser.webp');
});

test('Round-Trip bleibt unverändert, wenn nichts zu ändern ist', () => {
  const r = updateLexicalImages(str, '/content/images/andere.png', { alt: 'x' });
  assert.equal(r.lexical, str);
  assert.equal(r.changed, 0);
  const same = updateLexicalImages(str, '/content/images/b.png', { alt: 'b' });
  assert.equal(same.lexical, str);
  assert.equal(same.changed, 0);
  const empty = updateLexicalImages(str, '/content/images/2026/10/a.png', { alt: '', title: '' });
  assert.equal(empty.lexical, str);
});

test('Alt, Titel und Bildunterschrift in Image- und Gallery-Karten, Rest unverändert', () => {
  const r = updateLexicalImages(str, '/content/images/2026/10/a.png', { alt: 'Ein Bild', title: 'Titel', caption: 'A & B' });
  assert.equal(r.changed, 2);
  const out = JSON.parse(r.lexical);
  const [, image, gallery] = out.root.children;
  assert.equal(image.alt, 'Ein Bild');
  assert.equal(image.title, 'Titel');
  assert.equal(image.caption, 'A &amp; B');
  assert.equal(image.width, 10);
  assert.equal(gallery.images[0].alt, 'Ein Bild');
  assert.equal(gallery.images[0].title, undefined);
  assert.equal(gallery.images[1].alt, 'b');
  assert.deepEqual(out.root.children[0], doc.root.children[0]);
  // idempotent
  assert.equal(updateLexicalImages(r.lexical, '/content/images/2026/10/a.png', { alt: 'Ein Bild', title: 'Titel', caption: 'A & B' }).changed, 0);
});

test('Hilfsfunktionen und ungültige Eingaben', () => {
  assert.equal(listLexicalImages(doc).length, 3);
  assert.equal(lexicalUsesImage(doc, 'https://x/content/images/size/w300/b.png'), true);
  assert.equal(parseLexical('{kaputt'), null);
  assert.equal(updateLexicalImages('{kaputt', '/a.png', { alt: 'x' }).lexical, '{kaputt');
  assert.equal(updateLexicalImages(null, '/a.png', { alt: 'x' }).changed, 0);
});
