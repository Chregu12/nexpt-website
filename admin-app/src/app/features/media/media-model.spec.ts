import { describe, expect, it } from 'vitest';
import {
  MediaItem,
  applyFilter,
  counterText,
  extractImages,
  formatBytes,
  mergeItems,
  normalizeUrl,
  usagesFromDocs,
  usagesFromSettings,
} from './media-model';

const item = (o: Partial<MediaItem>): MediaItem => ({
  url: '/a.png',
  source: 'website',
  name: 'a.png',
  ext: 'png',
  bytes: 100,
  width: 1,
  height: 1,
  mtime: '2026-01-01T00:00:00Z',
  usedIn: [],
  ...o,
});

describe('media-model', () => {
  it('normalisiert Ghost-Adressen', () => {
    expect(normalizeUrl('https://nexpt.ch/content/images/size/w600/2026/a.png?x=1')).toBe(
      '/content/images/2026/a.png',
    );
    expect(normalizeUrl('__GHOST_URL__/content/images/2026/a.png')).toBe(
      '/content/images/2026/a.png',
    );
    expect(normalizeUrl('https://fremd.example/x.png')).toBe('https://fremd.example/x.png');
  });
  it('liest Bilder und Alt-Text aus HTML', () => {
    const r = extractImages(
      '<img src="/content/images/a.png" alt="Hallo"><img src="/content/images/b.png" srcset="/content/images/size/w300/b.png 300w, /content/images/size/w600/b.png 600w">',
    );
    expect(r).toEqual([
      { url: '/content/images/a.png', hasAlt: true },
      { url: '/content/images/b.png', hasAlt: false },
    ]);
  });
  it('ordnet Verwendungen Beiträgen zu und ergänzt unbekannte Ghost-Bilder', () => {
    const uses = usagesFromDocs([
      {
        id: '1',
        kind: 'posts',
        title: 'T',
        html: '<img src="/content/images/neu.png">',
        feature_image: '/content/images/x.png',
        feature_image_alt: 'x',
      },
    ]);
    const merged = mergeItems(
      [item({ url: '/content/images/x.png', source: 'ghost', name: 'x.png' })],
      uses,
    );
    expect(merged).toHaveLength(2);
    const x = merged.find((m) => m.name === 'x.png')!;
    expect(x.usedIn[0].url).toBe('/posts/edit/1');
    expect(x.usedIn[0].noAlt).toBe(false);
    expect(merged.find((m) => m.name === 'neu.png')!.usedIn[0].noAlt).toBe(true);
  });
  it('liest Einstellungen', () => {
    expect(
      usagesFromSettings([
        { key: 'logo', value: 'https://nexpt.ch/content/images/l.png' },
        { key: 'title', value: 'x' },
      ]).has('/content/images/l.png'),
    ).toBe(true);
  });
  it('filtert und sortiert', () => {
    const l = [
      item({
        name: 'b.png',
        url: '/b.png',
        usedIn: [{ kind: 'seite', label: 'Seite /home', url: '/home' }],
      }),
      item({ name: 'a.png', url: '/a.png' }),
    ];
    const f = {
      source: 'all' as const,
      usage: 'all' as const,
      q: '',
      sort: 'name' as const,
      desc: false,
    };
    expect(applyFilter(l, f).map((i) => i.name)).toEqual(['a.png', 'b.png']);
    expect(applyFilter(l, { ...f, usage: 'unused' }).map((i) => i.name)).toEqual(['a.png']);
    expect(applyFilter(l, { ...f, usage: 'used' }).map((i) => i.name)).toEqual(['b.png']);
    expect(applyFilter(l, { ...f, q: 'home' }).map((i) => i.name)).toEqual(['b.png']);
    expect(applyFilter(l, { ...f, sort: 'uses', desc: true })[0].name).toBe('b.png');
  });
  it('formatiert', () => {
    expect(formatBytes(512)).toBe('512 B');
    expect(formatBytes(2 * 1024 * 1024)).toBe('2.0 MB');
    expect(counterText(124, 9)).toBe('124 Bilder, 9 ungenutzt');
  });
});
