import { describe, it, expect } from 'vitest';
import { isValidNavUrl, moveItem, navErrors, parseNav, serializeNav } from './design.logic';

describe('design.logic', () => {
  it('liest und schreibt Navigation', () => {
    expect(parseNav('[{"label":"Blog","url":"/blog/"}]')).toEqual([
      { label: 'Blog', url: '/blog/' },
    ]);
    expect(parseNav('kaputt')).toEqual([]);
    expect(parseNav(null)).toEqual([]);
    expect(
      serializeNav([
        { label: ' A ', url: '/a/' },
        { label: '', url: '' },
      ]),
    ).toBe('[{"label":"A","url":"/a/"}]');
  });
  it('prüft Adressen', () => {
    for (const ok of ['/blog/', '/', 'https://nexpt.ch', '#top', 'mailto:a@b.ch'])
      expect(isValidNavUrl(ok)).toBe(true);
    for (const bad of ['blog/', '', '//evil.ch', 'javascript:alert(1)', 'nexpt.ch', '/a b'])
      expect(isValidNavUrl(bad)).toBe(false);
  });
  it('meldet Fehler pro Zeile', () => {
    const e = navErrors([
      { label: 'Blog', url: 'blog' },
      { label: '', url: '' },
      { label: '', url: '/x/' },
      { label: 'ok', url: '/ok/' },
    ]);
    expect(e[0]).toContain('mit /');
    expect(e[1]).toBeNull();
    expect(e[2]).toContain('Namen');
    expect(e[3]).toBeNull();
  });
  it('verschiebt Einträge', () => {
    expect(moveItem([1, 2, 3], 2, 1)).toEqual([1, 3, 2]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
  });
});
