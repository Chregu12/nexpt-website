import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { MediaItem, altsFromDocs, normalizeUrl } from './media-model';
import { MediaSeoService } from './media-seo.service';
import {
  MediaMeta,
  altCounterClass,
  altFromFilename,
  altSuggestion,
  changedTotal,
  countNoAlt,
  filterBySeo,
  isUnapplied,
  itemSeoStatus,
  metaKey,
  noAltText,
  seoStatus,
} from './media-seo-model';

const item = (url: string, ext = 'png'): MediaItem => ({
  url,
  source: 'ghost',
  name: url.split('/').pop() ?? '',
  ext,
  bytes: 1,
  width: 1,
  height: 1,
  mtime: null,
  usedIn: [{ kind: 'beitrag', label: 'B', url: '/posts/edit/1' }],
});
const meta = (url: string, p: Partial<MediaMeta> = {}): MediaMeta => ({
  url,
  alt: '',
  title: '',
  caption: '',
  description: '',
  updatedAt: null,
  appliedAt: null,
  ...p,
});

describe('Normalisierung für den Vertrag', () => {
  it('entfernt Host, __GHOST_URL__ und Grössenvarianten', () => {
    expect(normalizeUrl('__GHOST_URL__/content/images/size/w600/2026/10/x.png')).toBe(
      '/content/images/2026/10/x.png',
    );
    expect(normalizeUrl('https://nexpt.ch/assets/a.webp?v=3')).toBe('/assets/a.webp');
    expect(metaKey('https://www.nexpt.ch/content/images/size/w1000/x.png')).toBe(
      '/content/images/x.png',
    );
  });
});

describe('Status, Filter, Zähler', () => {
  const a = item('/content/images/a.png');
  const b = item('/content/images/b.png');
  const c = item('/content/images/c.png');
  const v = item('/content/media/v.mp4', 'mp4');
  const map = new Map<string, MediaMeta>([
    [
      a.url,
      meta(a.url, {
        alt: 'A',
        updatedAt: '2026-01-02T00:00:00Z',
        appliedAt: '2026-01-03T00:00:00Z',
      }),
    ],
    [b.url, meta(b.url, { alt: 'B', updatedAt: '2026-01-02T00:00:00Z', appliedAt: null })],
  ]);
  const all = [a, b, c, v];
  it('erkennt nicht angewendet', () => {
    expect(isUnapplied(map.get(a.url))).toBe(false);
    expect(isUnapplied(map.get(b.url))).toBe(true);
    expect(
      isUnapplied(
        meta('x', {
          alt: 'x',
          updatedAt: '2026-02-01T00:00:00Z',
          appliedAt: '2026-01-01T00:00:00Z',
        }),
      ),
    ).toBe(true);
    expect(seoStatus(undefined)).toBe('noalt');
    expect(seoStatus(map.get(b.url))).toBe('unapplied');
    expect(seoStatus(map.get(a.url))).toBe('ok');
  });
  it('filtert', () => {
    expect(filterBySeo(all, map, 'noalt')).toEqual([c]);
    expect(filterBySeo(all, map, 'alt')).toEqual([a, b]);
    expect(filterBySeo(all, map, 'unapplied')).toEqual([b]);
    expect(filterBySeo(all, map, 'all').length).toBe(4);
  });
  it('zählt', () => {
    expect(countNoAlt(all, map)).toBe(1);
    expect(noAltText(1)).toBe('1 Bild ohne Alt-Text');
    expect(noAltText(12)).toBe('12 Bilder ohne Alt-Text');
  });
  it('zählt Ergebnisse', () => {
    expect(
      changedTotal([
        {
          connector: 'ghost',
          targets: [
            { label: 'x', changed: 2 },
            { label: 'y', changed: 0, error: 'e' },
          ],
        },
      ]),
    ).toEqual({ changed: 2, errors: 1 });
  });
  it('Zählerfarbe', () => {
    expect(altCounterClass(100)).toBe('ok');
    expect(altCounterClass(130)).toBe('warn');
    expect(altCounterClass(301)).toBe('bad');
  });
});

describe('Alt-Pflicht nach Verwendung', () => {
  const use = (kind: 'seite' | 'css' | 'meta' | 'beitrag') => ({ kind, label: 'x', url: '' });
  const withUse = (url: string, kinds: ('seite' | 'css' | 'meta' | 'beitrag')[]): MediaItem => ({
    ...item(url),
    usedIn: kinds.map(use),
  });
  it('Favicon (nur meta/css) und ungenutzte Bilder sind kein Fehler', () => {
    const fav = withUse('/favicon-32.png', ['meta']);
    const bg = withUse('/assets/bg.webp', ['css']);
    const unused = withUse('/assets/u.png', []);
    const img = withUse('/assets/i.png', ['css', 'seite']);
    expect(itemSeoStatus(fav, undefined)).toBe('notneeded');
    expect(itemSeoStatus(bg, undefined)).toBe('notneeded');
    expect(itemSeoStatus(unused, undefined)).toBe('unused');
    expect(itemSeoStatus(img, undefined)).toBe('noalt');
    const all = [fav, bg, unused, img];
    expect(filterBySeo(all, new Map(), 'noalt')).toEqual([img]);
    expect(countNoAlt(all, new Map())).toBe(1);
  });
  it('vorhandener Alt-Text zählt auch bei Meta-Bildern', () => {
    const og = withUse('/og.png', ['meta']);
    const m = new Map([[og.url, meta(og.url, { alt: 'Social', updatedAt: 'a', appliedAt: 'b' })]]);
    expect(itemSeoStatus(og, m.get(og.url))).toBe('ok');
    expect(filterBySeo([og], m, 'alt')).toEqual([og]);
  });
});

describe('Vorschläge', () => {
  it('leitet Alt-Text aus dem Dateinamen ab', () => {
    expect(altFromFilename('team-foto_2026.jpg')).toBe('Team foto 2026');
    expect(altFromFilename('IMG_1234.jpg')).toBe('');
    expect(altFromFilename('1699999999.png')).toBe('');
  });
  it('bevorzugt vorhandenen Alt-Text aus Beiträgen', () => {
    const docs = [
      {
        id: '1',
        kind: 'posts' as const,
        title: 't',
        html: '<img src="__GHOST_URL__/content/images/size/w600/x.png" alt="Ein &quot;Team&quot;">',
      },
    ];
    const alts = altsFromDocs(docs);
    expect(alts.get('/content/images/x.png')).toBe('Ein "Team"');
    expect(altSuggestion(item('/content/images/x.png'), alts)).toEqual({
      text: 'Ein "Team"',
      from: 'verwendung',
    });
    expect(altSuggestion(item('/content/images/hero-bild.png'), alts)?.from).toBe('dateiname');
  });
});

describe('MediaSeoService', () => {
  let svc: MediaSeoService;
  const fetchMock = vi.fn();
  const json = (body: unknown, status = 200) =>
    Promise.resolve(new Response(JSON.stringify(body), { status }));
  beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
    svc = TestBed.inject(MediaSeoService);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('lädt alle Einträge in die Karte', async () => {
    fetchMock.mockReturnValueOnce(
      json({ items: [meta('/content/images/size/w300/a.png', { alt: 'A' })] }),
    );
    await svc.getAll();
    expect(fetchMock.mock.calls[0][0]).toBe('/seo-api/v1/media');
    expect(svc.metas().get('/content/images/a.png')?.alt).toBe('A');
    expect(svc.unavailable()).toBeNull();
    expect(svc.available()).toBe(true);
  });
  it('bleibt bei 404 tolerant', async () => {
    fetchMock.mockReturnValueOnce(Promise.resolve(new Response('Not found', { status: 404 })));
    await svc.getAll();
    expect(svc.unavailable()).toContain('nicht erreichbar');
    expect(svc.loaded()).toBe(true);
    expect(svc.available()).toBe(false);
  });
  it('bleibt bei Netzfehler tolerant', async () => {
    fetchMock.mockRejectedValueOnce(new TypeError('fail'));
    await svc.getAll();
    expect(svc.unavailable()).toBeTruthy();
  });
  it('speichert normalisiert per PUT', async () => {
    fetchMock.mockReturnValueOnce(
      json(meta('/assets/x.webp', { alt: 'X', updatedAt: '2026-01-01T00:00:00Z' })),
    );
    const r = await svc.save({
      url: 'https://nexpt.ch/assets/x.webp',
      alt: ' X ',
      title: '',
      caption: '',
      description: '',
    });
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/seo-api/v1/media/meta');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({
      url: '/assets/x.webp',
      alt: 'X',
      title: '',
      caption: '',
      description: '',
    });
    expect(r.alt).toBe('X');
    expect(svc.metas().get('/assets/x.webp')?.alt).toBe('X');
  });
  it('wendet an und liest den Stand neu', async () => {
    fetchMock
      .mockReturnValueOnce(
        json({ results: [{ connector: 'ghost', targets: [{ label: 'Beitrag', changed: 1 }] }] }),
      )
      .mockReturnValueOnce(
        json(meta('/assets/x.webp', { alt: 'X', updatedAt: 'a', appliedAt: 'b' })),
      );
    const r = await svc.apply('/assets/x.webp');
    expect(fetchMock.mock.calls[0][0]).toBe('/seo-api/v1/media/apply');
    expect(r[0].targets[0].changed).toBe(1);
    expect(svc.metas().get('/assets/x.webp')?.appliedAt).toBe('b');
  });
  it('meldet Dienstfehler mit Text', async () => {
    fetchMock.mockReturnValueOnce(
      json({ error: { code: 'bad', message: 'Alt-Text zu lang' } }, 400),
    );
    await expect(
      svc.save({ url: '/a.png', alt: 'x', title: '', caption: '', description: '' }),
    ).rejects.toThrow('Alt-Text zu lang');
  });
});
