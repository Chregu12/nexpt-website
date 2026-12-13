import { describe, it, expect } from 'vitest';
import { parseRedirects, serializeRedirects, validateRedirects } from './redirects.logic';

describe('redirects.logic', () => {
  it('liest JSON und serialisiert zurück', () => {
    const l = parseRedirects(
      '[{"from":"/a/","to":"/b/","permanent":true},{"from":"/c","to":"/d"}]',
    );
    expect(l).toEqual([
      { from: '/a/', to: '/b/', permanent: true },
      { from: '/c', to: '/d', permanent: false },
    ]);
    expect(JSON.parse(serializeRedirects(l))).toEqual(l);
  });
  it('liest YAML von Ghost', () => {
    expect(parseRedirects('# See x\n301: {}\n302: {}\n')).toEqual([]);
    const l = parseRedirects('301:\n  /old/: /new/\n302:\n  "/x": "/y"\n');
    expect(l).toEqual([
      { from: '/old/', to: '/new/', permanent: true },
      { from: '/x', to: '/y', permanent: false },
    ]);
  });
  it('findet Doppelte, leere Ziele, Schleifen', () => {
    const p = validateRedirects([
      { from: '/a/', to: '/b/', permanent: true },
      { from: '/a/', to: '', permanent: true },
      { from: '/b/', to: '/a/', permanent: true },
      { from: '/self/', to: '/self', permanent: true },
    ]);
    const t = p.map((x) => x.text).join('|');
    expect(t).toContain('Doppelt');
    expect(t).toContain('Ziel ist leer');
    expect(t).toContain('Schleife');
    expect(p.filter((x) => x.text.startsWith('Quelle und Ziel')).length).toBe(1);
  });
  it('weist auf Regex hin', () => {
    expect(
      validateRedirects([{ from: '^/blog/(.*)$', to: '/b/', permanent: true }]).some(
        (x) => x.level === 'hint',
      ),
    ).toBe(true);
    expect(validateRedirects([{ from: '/ok/', to: '/b/', permanent: true }])).toEqual([]);
  });
});
