import { describe, expect, it } from 'vitest';
import {
  Detail,
  EMPTY_FILTER,
  buildRow,
  csvCell,
  filterRows,
  groupHeadline,
  groupProblems,
  isStale,
  parseKey,
  runPool,
  sortRows,
  summarize,
  toCsv,
} from './pages.logic';
import { emptySeo } from '../../shared/seo/seo.types';
import type { Light, SeoPageItem } from '../../shared/seo/seo.types';

const item = (
  key: string,
  o: Partial<SeoPageItem> = {},
  seo = {},
  scores: Partial<{ seo: Light; readability: Light }> = {},
): SeoPageItem => ({
  key,
  kind: key.startsWith('site') ? 'site' : 'ghost-post',
  url: key.replace(/^[a-z]+:/, ''),
  title: key,
  status: 'published',
  appliedAt: null,
  seo: { ...emptySeo(), ...seo },
  scores: { seo: 'none', readability: 'none', analyzedAt: null, ...scores },
  ...o,
});
const detail = (status: 'good' | 'ok' | 'bad', id = 'kp'): Detail => ({
  analysis: {
    seo: { score: null, items: [{ id, status, title: 'Keyphrase im Titel', text: 'Text' }] },
    readability: { score: null, items: [] },
    stats: { words: 120, headings: { h1: 1, h2: 2, h3: 0 } },
  },
  current: {
    title: 'Ein Titel für die Seite hier im Test',
    metaDescription: 'x'.repeat(120),
    canonical: 'https://nexpt.ch/a',
    h1: 1,
    wordCount: 99,
  },
  seo: { ...emptySeo(), focusKeyphrase: 'hr' },
  http: 200,
});

const rows = () => [
  buildRow(item('site:/a', {}, { focusKeyphrase: 'a' }, { seo: 'good', readability: 'ok' })),
  buildRow(item('site:/b', {}, {}, { seo: 'bad' })),
  buildRow(item('ghost:post:1', { title: 'Zebra' }, {}, { seo: 'ok' })),
];

describe('buildRow', () => {
  it('nutzt Analyse, falls vorhanden', () => {
    const r = buildRow(item('site:/a', {}, {}, { seo: 'good' }), detail('bad'));
    expect(r.seoLight).toBe('bad');
    expect(r.words).toBe(120);
    expect(r.h1).toBe(1);
    expect(r.keyphrase).toBe('hr');
    expect(r.http).toBe(200);
    expect(r.problems).toBe(1);
    expect(r.titleLevel).toBe('good');
  });
  it('ohne Analyse gelten die Werte der Liste', () => {
    const r = buildRow(item('site:/a', {}, {}, { seo: 'ok' }));
    expect(r.seoLight).toBe('ok');
    expect(r.words).toBeNull();
    expect(r.analyzed).toBe(false);
  });
});

describe('Filter, Sortierung, Zähler', () => {
  it('filtert nach Typ, Ampel, Keyphrase, Probleme, Suche', () => {
    const r = rows();
    expect(filterRows(r, { ...EMPTY_FILTER, type: 'ghost-post' })).toHaveLength(1);
    expect(filterRows(r, { ...EMPTY_FILTER, light: 'bad' }).map((x) => x.key)).toEqual(['site:/b']);
    expect(filterRows(r, { ...EMPTY_FILTER, noKeyphrase: true })).toHaveLength(2);
    expect(filterRows(r, { ...EMPTY_FILTER, problems: true }).map((x) => x.key)).toEqual([
      'site:/b',
    ]);
    expect(filterRows(r, { ...EMPTY_FILTER, search: 'ZEBRA' })).toHaveLength(1);
  });
  it('sortiert nach Ampel (schlecht zuerst) und Titel', () => {
    expect(sortRows(rows(), 'seo', 'asc').map((x) => x.key)[0]).toBe('site:/b');
    expect(sortRows(rows(), 'title', 'desc')[0].title).toBe('Zebra');
    expect(sortRows(rows(), 'words', 'asc')).toHaveLength(3);
  });
  it('fasst zusammen', () => {
    const s = summarize(rows());
    expect(s.seo).toEqual({ good: 1, ok: 1, bad: 1, none: 0 });
    expect(s.read.ok).toBe(1);
    expect(s.noKeyphrase).toBe(2);
  });
});

describe('CSV', () => {
  it('maskiert Trennzeichen, Anführungszeichen und Formeln', () => {
    expect(csvCell('a;b')).toBe('"a;b"');
    expect(csvCell('sagt "hi"')).toBe('"sagt ""hi"""');
    expect(csvCell('=SUMME(A1)')).toBe("'=SUMME(A1)");
    expect(csvCell(null)).toBe('');
    expect(csvCell(5)).toBe('5');
  });
  it('schreibt BOM, Kopfzeile und eine Zeile je Seite', () => {
    const csv = toCsv(rows());
    expect(csv.startsWith('﻿Seite;Adresse')).toBe(true);
    expect(csv.trim().split('\r\n')).toHaveLength(4);
  });
});

describe('Sammelansicht', () => {
  it('gruppiert nach Prüfung und zählt Seiten', () => {
    const items = [
      item('site:/a', {}, { focusKeyphrase: 'a' }),
      item('site:/b', {}, { focusKeyphrase: 'b' }),
      item('site:/c'),
    ];
    const g = groupProblems(items, { 'site:/a': detail('bad'), 'site:/b': detail('ok') });
    const kp = g.find((x) => x.id === 'kp')!;
    expect(kp.pages).toHaveLength(2);
    expect(kp.level).toBe('bad');
    const none = g.find((x) => x.id === 'no-keyphrase')!;
    expect(none.pages.map((p) => p.key)).toEqual(['site:/c']);
    expect(groupHeadline(none)).toBe('1 Seite ohne Fokus-Keyphrase');
    expect(
      groupProblems(items, { 'site:/b': detail('ok') }, false).find((x) => x.id === 'kp'),
    ).toBeUndefined();
  });
  it('liest Schlüssel', () => {
    expect(parseKey('site:/work/hr/')).toEqual({ kind: 'site', value: '/work/hr/' });
    expect(parseKey('ghost:page:abc')).toEqual({ kind: 'page', value: 'abc' });
    expect(parseKey('x').kind).toBe('unknown');
  });
});

describe('runPool', () => {
  it('begrenzt die Parallelität auf 2', async () => {
    let running = 0;
    let max = 0;
    await runPool([1, 2, 3, 4, 5, 6], 2, async () => {
      max = Math.max(max, ++running);
      await new Promise((r) => setTimeout(r, 5));
      running--;
    });
    expect(max).toBe(2);
  });
  it('bricht ab', async () => {
    const seen: number[] = [];
    let stop = false;
    await runPool(
      [1, 2, 3, 4],
      1,
      async (n) => {
        seen.push(n);
        stop = true;
      },
      () => stop,
    );
    expect(seen).toEqual([1]);
  });
});

describe('isStale', () => {
  const now = Date.parse('2026-12-13T12:00:00Z');
  it('leer oder älter als 24 Stunden ist veraltet', () => {
    expect(isStale(null, now)).toBe(true);
    expect(isStale('kaputt', now)).toBe(true);
    expect(isStale('2026-12-12T11:00:00Z', now)).toBe(true);
    expect(isStale('2026-12-13T01:00:00Z', now)).toBe(false);
  });
});
