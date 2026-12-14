import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRegistry, ConnectorError } from '../connectors/index.js';
import { makeDummy } from './dummy-connector.js';

const quiet = () => {};
const ctx = { config: {}, log: quiet, store: {}, fetchHtml: async () => ({}) };

test('fehlende Connector-Dateien: Dienst startet, Connector nicht bereit', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conn-'));
  const reg = createRegistry(ctx, { dir, known: [{ id: 'ghost', title: 'Ghost', file: 'ghost.js' }, { id: 'website', title: 'Website', file: 'website.js' }] });
  await reg.init();
  const list = await reg.list();
  assert.equal(list.length, 2);
  assert.ok(list.every((c) => c.ready === false && c.detail === 'Datei fehlt'));
  await assert.rejects(() => reg.call('ghost', 'listPages'), ConnectorError);
});

test('Datei mit Syntaxfehler wird isoliert', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'conn-'));
  fs.writeFileSync(path.join(dir, 'bad.js'), 'export default {{{');
  fs.writeFileSync(path.join(dir, 'ok.js'), 'export default { id: "ok", title: "OK", capabilities: ["pages"], async init() {}, async ready() { return true; } };');
  const reg = createRegistry(ctx, { dir, known: [{ id: 'bad', title: 'Bad', file: 'bad.js' }, { id: 'ok', title: 'OK', file: 'ok.js' }] });
  await reg.init();
  const list = await reg.list();
  assert.match(list.find((c) => c.id === 'bad').detail, /Ladefehler/);
  assert.equal(list.find((c) => c.id === 'ok').ready, true);
});

test('init wirft: Connector bleibt nicht bereit', async () => {
  const d = makeDummy();
  d.init = async () => { throw new Error('kein Schlüssel'); };
  const reg = createRegistry(ctx, { known: [], extra: [d] });
  await reg.init();
  const [c] = await reg.list();
  assert.equal(c.ready, false);
  assert.match(c.detail, /kein Schlüssel/);
});

test('Methoden werfen: ConnectorError, Dienst läuft weiter', async () => {
  const d = makeDummy();
  const reg = createRegistry(ctx, { known: [], extra: [d] });
  await reg.init();
  d.mode = 'throw';
  await assert.rejects(() => reg.call('dummy', 'applyMedia', { url: '/a' }), /kaputt/);
  const r = await reg.safeCall('dummy', 'applyMedia', { url: '/a' });
  assert.equal(r.ok, false);
  d.mode = 'ok';
  assert.equal((await reg.safeCall('dummy', 'applyMedia', { url: '/a' })).ok, true);
});

test('hängender Connector wird per Zeitlimit abgebrochen', async () => {
  const d = makeDummy();
  const reg = createRegistry(ctx, { known: [], extra: [d], callTimeoutMs: 80 });
  await reg.init();
  d.mode = 'hang';
  const t = Date.now();
  const r = await reg.safeCall('dummy', 'applyPageSeo', 'ghost:post:x', {});
  assert.equal(r.ok, false);
  assert.match(r.error, /Zeitlimit/);
  assert.ok(Date.now() - t < 1000);
});

test('ready() wirft oder liefert Detail', async () => {
  const d = makeDummy();
  const reg = createRegistry(ctx, { known: [], extra: [d] });
  await reg.init();
  d.mode = 'notready';
  assert.deepEqual((await reg.list())[0].detail, 'Absichtlich nicht bereit');
  d.ready = async () => { throw new Error('boom'); };
  const c = (await reg.list())[0];
  assert.equal(c.ready, false);
  assert.match(c.detail, /boom/);
});

test('Zuordnung Schlüssel zu Connector und Fähigkeiten', async () => {
  const reg = createRegistry(ctx, { known: [], extra: [makeDummy({ id: 'ghost', capabilities: ['pages'] }), makeDummy({ id: 'website', capabilities: ['media'] })] });
  await reg.init();
  assert.equal(reg.idForKey('site:/home'), 'website');
  assert.equal(reg.idForKey('ghost:post:1'), 'ghost');
  assert.equal(reg.idForKey('x'), null);
  assert.deepEqual(reg.withCapability('media'), ['website']);
});

test('echte Connector-Dateien (falls vorhanden) laden ohne Absturz', async () => {
  const reg = createRegistry(ctx);
  await reg.init();
  const list = await reg.list();
  assert.deepEqual(list.map((c) => c.id).sort(), ['ghost', 'website']);
});
