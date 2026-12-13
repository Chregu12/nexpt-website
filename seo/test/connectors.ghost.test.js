import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import ghost from '../connectors/ghost.js';

const KEY = 'abc123:00112233445566778899aabbccddeeff';

function makeServer() {
  const state = {
    requests: [],
    collideNext: 0,
    posts: [
      {
        id: 'p1', slug: 'erster', title: 'Erster', status: 'published', updated_at: '2026-01-01T00:00:00.000Z',
        feature_image: '__GHOST_URL__/content/images/size/w600/2026/10/a.png', feature_image_alt: null,
        og_image: null, twitter_image: null, meta_title: null, meta_description: null, canonical_url: null,
        og_title: null, og_description: null, twitter_title: null, twitter_description: null,
        html: '<p><img src="https://nexpt.ch/content/images/2026/10/a.png"></p>',
        lexical: JSON.stringify({ root: { children: [{ type: 'image', src: '__GHOST_URL__/content/images/2026/10/a.png', alt: '', title: '', caption: '' }] } }),
      },
      {
        id: 'p2', slug: 'alt', title: 'Alt', status: 'draft', updated_at: '2026-01-01T00:00:00.000Z',
        feature_image: null, html: '<img src="/content/images/2026/10/a.png">', lexical: null,
        meta_title: null, meta_description: null, canonical_url: null,
      },
    ],
    pages: [
      { id: 'g1', slug: 'ueber', title: 'Über', status: 'published', updated_at: '2026-01-01T00:00:00.000Z', html: '', lexical: null, meta_title: 'Alt' },
    ],
  };
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x');
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      state.requests.push({ method: req.method, path: url.pathname, host: req.headers.host, auth: req.headers.authorization, version: req.headers['accept-version'] });
      const send = (code, obj) => {
        res.writeHead(code, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(obj));
      };
      if (!/^Ghost [\w-]+\.[\w-]+\.[\w-]+$/.test(req.headers.authorization || '')) return send(401, { errors: [{ message: 'Nicht angemeldet' }] });
      const m = /^\/ghost\/api\/admin\/(posts|pages)\/(?:([^/]+)\/)?$/.exec(url.pathname);
      if (!m) return send(404, { errors: [{ message: 'nicht gefunden' }] });
      const list = m[1] === 'posts' ? state.posts : state.pages;
      const strip = (p) => {
        const o = { ...p };
        if (!url.searchParams.get('formats')) {
          delete o.html;
          delete o.lexical;
        }
        return o;
      };
      if (!m[2]) return send(200, { [m[1]]: list.map(strip), meta: { pagination: { page: 1, pages: 1, total: list.length } } });
      const item = list.find((p) => p.id === m[2]);
      if (!item) return send(404, { errors: [{ message: 'Beitrag nicht gefunden' }] });
      if (req.method === 'GET') return send(200, { [m[1]]: [strip(item)] });
      const patch = JSON.parse(body)[m[1]][0];
      if (state.collideNext > 0) {
        state.collideNext--;
        item.updated_at = new Date(Date.parse(item.updated_at) + 5000).toISOString();
      }
      if (patch.updated_at !== item.updated_at) {
        return send(409, { errors: [{ message: 'Saving failed', type: 'UpdateCollisionError' }] });
      }
      const { updated_at, ...rest } = patch;
      Object.assign(item, rest, { updated_at: new Date(Date.parse(item.updated_at) + 1000).toISOString() });
      return send(200, { [m[1]]: [item] });
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, state, url: `http://127.0.0.1:${server.address().port}` })));
}

async function setup() {
  const s = await makeServer();
  await ghost.init({ config: { ghostUrl: s.url, ghostAdminKey: KEY } });
  return s;
}

test('Ghost: ready, Header und Auflistung mit URLs und SEO-Feldern', async () => {
  const s = await setup();
  try {
    assert.equal(await ghost.ready(), true);
    const r = s.state.requests[0];
    assert.equal(r.host, 'nexpt.ch');
    assert.equal(r.version, 'v6.0');
    const items = await ghost.listPages();
    assert.deepEqual(items.map((i) => [i.key, i.kind, i.url, i.status]), [
      ['ghost:post:p1', 'ghost-post', '/blog/erster/', 'published'],
      ['ghost:post:p2', 'ghost-post', '/blog/alt/', 'draft'],
      ['ghost:page:g1', 'ghost-page', '/ueber/', 'published'],
    ]);
    assert.equal(items[2].seo.metaTitle, 'Alt');
    const page = await ghost.getPage('ghost:post:p1');
    assert.match(page.html, /<img/);
  } finally {
    s.server.close();
  }
});

test('Ghost: ohne gültigen Schlüssel ist der Connector nicht bereit', async () => {
  const s = await makeServer();
  try {
    await ghost.init({ config: { ghostUrl: s.url, ghostAdminKey: 'kaputt' } });
    assert.equal(await ghost.ready(), false);
    await ghost.init({ config: {} });
    assert.equal(await ghost.ready(), false);
  } finally {
    s.server.close();
  }
});

test('Ghost: applyPageSeo schreibt nur Änderungen, leere Strings werden null, Kollision wird einmal wiederholt', async () => {
  const s = await setup();
  try {
    const seo = { metaTitle: 'Titel', metaDescription: 'Text', canonical: '', ogTitle: 'OG', twitterImage: '' };
    s.state.collideNext = 1;
    const [t] = await ghost.applyPageSeo('ghost:post:p1', seo);
    assert.equal(t.error, undefined);
    assert.equal(t.changed, 3);
    assert.equal(s.state.posts[0].meta_title, 'Titel');
    assert.equal(s.state.posts[0].og_title, 'OG');
    assert.equal(s.state.posts[0].canonical_url ?? null, null);
    const puts = s.state.requests.filter((r) => r.method === 'PUT').length;
    const [again] = await ghost.applyPageSeo('ghost:post:p1', seo);
    assert.equal(again.changed, 0);
    assert.equal(s.state.requests.filter((r) => r.method === 'PUT').length, puts);
    const [clear] = await ghost.applyPageSeo('ghost:page:g1', { metaTitle: '' });
    assert.equal(clear.changed, 1);
    assert.equal(s.state.pages[0].meta_title, null);
    const [bad] = await ghost.applyPageSeo('ghost:post:gibtsnicht', { metaTitle: 'x' });
    assert.ok(bad.error);
    const [badKey] = await ghost.applyPageSeo('site:/home', {});
    assert.ok(badKey.error);
  } finally {
    s.server.close();
  }
});

test('Ghost: dauerhafte Kollision liefert einen Fehler statt Endlosschleife', async () => {
  const s = await setup();
  try {
    s.state.collideNext = 5;
    const [t] = await ghost.applyPageSeo('ghost:post:p1', { metaTitle: 'x' });
    assert.match(t.error, /Saving failed/);
    assert.equal(s.state.requests.filter((r) => r.method === 'PUT').length, 2);
  } finally {
    s.server.close();
  }
});

test('Ghost: findMediaUsage und applyMedia (Feature-Bild, Lexical, mobiledoc-Hinweis), idempotent', async () => {
  const s = await setup();
  try {
    const url = 'https://nexpt.ch/content/images/2026/10/a.png';
    const usage = await ghost.findMediaUsage(url);
    assert.deepEqual(usage.map((u) => u.ref), ['ghost:post:p1', 'ghost:post:p2']);
    const targets = await ghost.applyMedia({ url, alt: 'Ein Bild', title: 'Titel', caption: '' });
    assert.equal(targets.length, 2);
    assert.equal(targets[0].changed, 2);
    assert.equal(targets[1].changed, 0);
    assert.match(targets[1].note, /mobiledoc/);
    const p1 = s.state.posts[0];
    assert.equal(p1.feature_image_alt, 'Ein Bild');
    const card = JSON.parse(p1.lexical).root.children[0];
    assert.equal(card.alt, 'Ein Bild');
    assert.equal(card.title, 'Titel');
    const puts = s.state.requests.filter((r) => r.method === 'PUT').length;
    const again = await ghost.applyMedia({ url, alt: 'Ein Bild', title: 'Titel', caption: '' });
    assert.ok(again.every((t) => t.changed === 0));
    assert.equal(s.state.requests.filter((r) => r.method === 'PUT').length, puts);
    assert.deepEqual(await ghost.findMediaUsage('/content/images/nix.png'), []);
  } finally {
    s.server.close();
  }
});
