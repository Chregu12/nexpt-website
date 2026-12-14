import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { start } from '../server.js';
import { createApp } from '../lib/app.js';
import { makeDummy } from './dummy-connector.js';

const quiet = () => {};

async function boot(extra = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'seo-srv-'));
  const config = { host: '127.0.0.1', port: 0, dataDir: dir, publicDir: path.join(dir, 'public'), siteDir: '', siteHost: 'nexpt.ch', siteHttpBase: 'http://127.0.0.1:9', ghostUrl: '', ghostAdminKey: 'geheim:geheim', version: '9.9.9' };
  const ctl = await start(config, quiet, { known: [], extra });
  const base = `http://127.0.0.1:${ctl.server.address().port}`;
  const api = async (method, p, body, headers = {}) => {
    const r = await fetch(base + p, { method, headers: body !== undefined ? { 'content-type': 'application/json', ...headers } : headers, body: body !== undefined ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined });
    const text = await r.text();
    let json = null; try { json = JSON.parse(text); } catch { /* */ }
    return { status: r.status, json, headers: r.headers, text };
  };
  return { ...ctl, api, dir, close: () => new Promise((r) => ctl.server.close(r)) };
}

test('health, connectors, Sicherheits-Header, Fehlerformat', async () => {
  const d = makeDummy();
  const s = await boot([d]);
  try {
    const h = await s.api('GET', '/v1/health');
    assert.equal(h.status, 200);
    assert.equal(h.json.ok, true);
    assert.equal(h.json.version, '9.9.9');
    assert.equal(h.json.connectors[0].id, 'dummy');
    assert.equal(h.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(h.headers.get('cache-control'), 'no-store');
    assert.ok(!h.text.includes('geheim'));
    assert.equal((await s.api('GET', '/seo-api/v1/health')).status, 200, 'Präfix wird toleriert');
    const c = await s.api('GET', '/v1/connectors');
    assert.deepEqual(c.json[0].capabilities, ['media', 'pages']);
    const nf = await s.api('GET', '/v1/gibtsnicht');
    assert.equal(nf.status, 404);
    assert.equal(nf.json.error.code, 'not_found');
    const ma = await s.api('DELETE', '/v1/media');
    assert.equal(ma.status, 405);
    assert.ok(ma.headers.get('allow'));
  } finally { await s.close(); }
});

test('Medien: speichern, lesen, anwenden über Connector', async () => {
  const d = makeDummy();
  const s = await boot([d]);
  try {
    const put = await s.api('PUT', '/v1/media/meta', { url: '/content/images/size/w600/2026/10/x.png', alt: 'Ein <i>Bild</i>', title: 'T', caption: 'C', description: 'D' });
    assert.equal(put.status, 200);
    assert.equal(put.json.url, '/content/images/2026/10/x.png');
    assert.equal(put.json.alt, 'Ein Bild');
    const get = await s.api('GET', '/v1/media/meta?url=' + encodeURIComponent('__GHOST_URL__/content/images/2026/10/x.png'));
    assert.equal(get.json.alt, 'Ein Bild');
    const none = await s.api('GET', '/v1/media/meta?url=/assets/leer.webp');
    assert.deepEqual(none.json, { url: '/assets/leer.webp', alt: '', title: '', caption: '', description: '', updatedAt: null, appliedAt: null });
    assert.equal((await s.api('GET', '/v1/media')).json.items.length, 1);
    assert.equal((await s.api('PUT', '/v1/media/meta', { url: '/a.png', alt: 'x'.repeat(301) })).status, 400);
    assert.equal((await s.api('PUT', '/v1/media/meta', { alt: 'x' })).status, 400);
    const ap = await s.api('POST', '/v1/media/apply', { url: '/content/images/2026/10/x.png' });
    assert.equal(ap.status, 200);
    assert.equal(ap.json.results[0].connector, 'dummy');
    assert.equal(ap.json.results[0].targets[0].changed, 2);
    assert.ok((await s.api('GET', '/v1/media/meta?url=/content/images/2026/10/x.png')).json.appliedAt);
    assert.equal((await s.api('POST', '/v1/media/apply', { url: '/nicht/gespeichert.png' })).status, 404);
    const all = await s.api('POST', '/v1/media/apply-all', {});
    assert.equal(all.json.results[0].targets.length, 1);
    // Connector-Fehler: Ergebnis mit error, appliedAt wird zurückgesetzt durch neue Änderung
    d.mode = 'throw';
    await s.api('PUT', '/v1/media/meta', { url: '/content/images/2026/10/x.png', alt: 'Neu' });
    const bad = await s.api('POST', '/v1/media/apply', { url: '/content/images/2026/10/x.png' });
    assert.equal(bad.status, 200);
    assert.match(bad.json.results[0].targets[0].error, /kaputt/);
    assert.equal((await s.api('GET', '/v1/media/meta?url=/content/images/2026/10/x.png')).json.appliedAt, null);
  } finally { await s.close(); }
});

test('Seiten: Liste, SEO speichern, anwenden, Overrides öffentlich', async () => {
  const d = makeDummy({ id: 'ghost' });
  const s = await boot([d]);
  try {
    const pages = await s.api('GET', '/v1/pages');
    assert.equal(pages.status, 200);
    assert.equal(pages.json.items.filter((p) => p.kind === 'site').length, 12);
    assert.ok(pages.json.items.some((p) => p.key === 'ghost:post:abc123'));
    const it = pages.json.items[0];
    assert.deepEqual(Object.keys(it).sort(), ['appliedAt', 'key', 'kind', 'scores', 'seo', 'status', 'title', 'url']);
    assert.equal(it.scores.seo, 'none');
    const put = await s.api('PUT', '/v1/pages/seo', { key: 'site:/work/hr/', seo: { focusKeyphrase: 'HR Software', metaTitle: 'HR Software | nexpt', metaDescription: 'Beschreibung', canonical: 'https://nexpt.ch/work/hr/', noindex: false } });
    assert.equal(put.status, 200);
    assert.equal(put.json.seo.metaTitle, 'HR Software | nexpt');
    assert.equal((await s.api('PUT', '/v1/pages/seo', { key: 'site:/nope/', seo: {} })).status, 400);
    assert.equal((await s.api('PUT', '/v1/pages/seo', { key: 'site:/home', seo: { canonical: 'javascript:alert(1)' } })).status, 400);
    assert.equal((await s.api('PUT', '/v1/pages/seo', { key: 'site:/home', seo: { noindex: 'ja' } })).status, 400);
    assert.equal((await s.api('PUT', '/v1/pages/seo', { key: 'site:/home', seo: { metaTitle: 'x'.repeat(201) } })).status, 400);
    const get = await s.api('GET', '/v1/pages/seo?key=ghost:post:abc123');
    assert.equal(get.status, 200);
    assert.equal(get.json.current.title, 'Dummy Seite');
    assert.equal(get.json.current.h1, 'Dummy');
    const ov = await s.api('GET', '/overrides.json');
    assert.equal(ov.status, 200);
    assert.equal(ov.headers.get('cache-control'), 'public, max-age=60');
    assert.equal(ov.json.pages['/work/hr/'].title, 'HR Software | nexpt');
    const file = JSON.parse(fs.readFileSync(path.join(s.dir, 'public', 'overrides.json'), 'utf8'));
    assert.equal(file.pages['/work/hr/'].description, 'Beschreibung');
    const ap = await s.api('POST', '/v1/pages/apply', { key: 'ghost:post:abc123' });
    assert.equal(ap.json.results[0].connector, 'ghost');
    const w = await s.api('POST', '/v1/pages/apply', { key: 'site:/work/hr/' });
    assert.equal(w.status, 200);
    assert.match(w.json.results[0].targets[0].error, /Nicht bereit/, 'website-Connector fehlt: Hinweis statt Absturz');
  } finally { await s.close(); }
});

test('Analyse: html, key, Keyphrase-Abgleich, Scores im Speicher', async () => {
  const d = makeDummy({ id: 'ghost' });
  const s = await boot([d]);
  try {
    const html = '<html lang="de-CH"><head><title>Test</title></head><body><main><h1>Personalplanung</h1><p>Personalplanung ist wichtig. Ausserdem hilft sie.</p></main></body></html>';
    const r = await s.api('POST', '/v1/analyze', { html, focusKeyphrase: 'Personalplanung', title: 'Personalplanung einfach', slug: 'personalplanung', metaDescription: 'Eine kurze Beschreibung zur Personalplanung.' });
    assert.equal(r.status, 200);
    assert.ok(r.json.seo.items.length > 10);
    assert.ok(r.json.readability);
    assert.equal(r.json.stats.headings.h1, 1);
    assert.equal(r.json.snippet.title, 'Personalplanung einfach');
    assert.ok(r.json.social.og);
    await s.api('PUT', '/v1/pages/seo', { key: 'site:/work/hr/', seo: { focusKeyphrase: 'Personalplanung' } });
    const r2 = await s.api('POST', '/v1/analyze', { html, key: 'ghost:post:abc123', focusKeyphrase: 'Personalplanung' });
    assert.equal(r2.json.seo.items.find((i) => i.id === 'keyphrase-unique').status, 'bad');
    const list = await s.api('GET', '/v1/pages');
    const p = list.json.items.find((x) => x.key === 'ghost:post:abc123');
    assert.ok(p.scores.analyzedAt);
    assert.ok(['good', 'ok', 'bad'].includes(p.scores.seo));
    const r3 = await s.api('POST', '/v1/analyze', { key: 'ghost:post:abc123' });
    assert.equal(r3.status, 200, 'nur key: Seite kommt vom Connector');
    assert.equal(r3.json.stats.headings.h1, 1);
    assert.equal((await s.api('POST', '/v1/analyze', {})).status, 400);
    assert.equal((await s.api('POST', '/v1/analyze', { html: 5 })).status, 400);
    assert.equal((await s.api('POST', '/v1/analyze', { html: '', locale: 'en' })).status, 400);
    assert.equal((await s.api('POST', '/v1/analyze', { url: 'https://fremd.example/' })).status, 502);
    assert.equal((await s.api('POST', '/v1/analyze', { html: '' })).status, 200);
    d.mode = 'throw';
    assert.equal((await s.api('POST', '/v1/analyze', { key: 'ghost:post:abc123' })).status, 502);
  } finally { await s.close(); }
});

test('Validierung: JSON, Content-Type, Grösse', async () => {
  const s = await boot();
  try {
    assert.equal((await s.api('POST', '/v1/analyze', '{kaputt')).status, 400);
    assert.equal((await s.api('POST', '/v1/analyze', '[1]')).status, 400);
    const noct = await fetch(`http://127.0.0.1:${s.server.address().port}/v1/analyze`, { method: 'POST', body: '{"html":""}' });
    assert.equal(noct.status, 415);
    const big = await s.api('POST', '/v1/analyze', JSON.stringify({ html: 'a'.repeat(300 * 1024) }));
    assert.equal(big.status, 413);
    assert.equal(big.json.error.code, 'too_large');
    const ok = await s.api('POST', '/v1/analyze', JSON.stringify({ html: 'a'.repeat(200 * 1024) }));
    assert.equal(ok.status, 200);
  } finally { await s.close(); }
});

test('Zugriff nur von localhost', async () => {
  const handled = [];
  const store = { onChange() {}, listPageRecords: () => [], listMedia: () => [] };
  const app = createApp({ config: { publicDir: fs.mkdtempSync(path.join(os.tmpdir(), 'x-')) }, store, registry: {}, fetchHtml: null, log: (l, m, e) => handled.push([l, m, e]) });
  for (const [addr, code] of [['10.1.2.3', 403], ['192.168.1.5', 403], ['::ffff:10.0.0.1', 403]]) {
    let status = 0, body = '';
    const res = { writeHead(c) { status = c; }, end(b) { body = b; } };
    await app.handle({ socket: { remoteAddress: addr }, url: '/v1/health', method: 'GET', headers: {} }, res);
    assert.equal(status, code, addr);
    assert.match(String(body), /forbidden/);
  }
  assert.ok(handled.every(([, , e]) => !JSON.stringify(e).includes('secret')));
});

test('Server lauscht nur auf Loopback', async () => {
  const s = await boot();
  try {
    assert.equal(s.server.address().address, '127.0.0.1');
    const alive = await new Promise((resolve) => http.get({ host: '127.0.0.1', port: s.server.address().port, path: '/v1/health' }, (r) => { r.resume(); resolve(r.statusCode); }));
    assert.equal(alive, 200);
  } finally { await s.close(); }
});
