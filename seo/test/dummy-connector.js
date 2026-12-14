// Dummy-Connector für Tests: hält alles im Speicher, kann Fehler und Hänger simulieren.
export function makeDummy({ id = 'dummy', capabilities = ['media', 'pages'], html = '<html lang="de-CH"><head><title>Dummy Seite</title></head><body><h1>Dummy</h1><p>Text.</p></body></html>' } = {}) {
  const calls = [];
  return {
    id, title: 'Dummy', capabilities, calls, mode: 'ok',
    async init(ctx) { this.ctx = ctx; },
    async ready() { return this.mode === 'notready' ? { ready: false, detail: 'Absichtlich nicht bereit' } : true; },
    async listPages() { calls.push('listPages'); return [{ key: 'ghost:post:abc123', kind: 'ghost-post', url: '/blog/hallo/', title: 'Hallo', status: 'published' }]; },
    async getPage(key) {
      calls.push(['getPage', key]);
      if (this.mode === 'throw') throw new Error('kaputt');
      return { title: 'Dummy', status: 'published', url: '/blog/hallo/', html, seo: {} };
    },
    async applyPageSeo(key, seo) {
      calls.push(['applyPageSeo', key]);
      if (this.mode === 'throw') throw new Error('kaputt');
      if (this.mode === 'hang') return new Promise(() => {});
      return [{ label: 'Dummy', url: '/blog/hallo/', changed: 1 }];
    },
    async findMediaUsage() { return [{ label: 'Dummy', url: '/blog/hallo/', ref: 'x' }]; },
    async applyMedia(meta) {
      calls.push(['applyMedia', meta.url]);
      if (this.mode === 'throw') throw new Error('kaputt');
      return [{ label: 'Dummy', url: '/blog/hallo/', changed: 2 }];
    },
  };
}
