import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import {
  Debouncer,
  breadcrumb,
  collapseKeyphrase,
  groupItems,
  lengthInfo,
  lightFromGroup,
  mergeSeed,
  normalizeSeo,
  pixelWidth,
  seoEqual,
  truncatePx,
} from './seo.logic';
import { toSeoError, UNREACHABLE_TEXT } from './seo-api';
import { emptySeo } from './seo.types';

describe('Ampel-Mapping', () => {
  it('Text-Score gilt direkt', () => {
    expect(lightFromGroup({ score: 'ok', items: [] })).toBe('ok');
  });
  it('Zahl-Score', () => {
    expect(lightFromGroup({ score: 80, items: [] })).toBe('good');
    expect(lightFromGroup({ score: 50, items: [] })).toBe('ok');
    expect(lightFromGroup({ score: 10, items: [] })).toBe('bad');
  });
  it('ohne Score entscheiden die Prüfungen', () => {
    const it = (status: 'good' | 'ok' | 'bad') => ({ id: status, status, title: '', text: '' });
    expect(lightFromGroup({ score: null, items: [it('good'), it('ok')] })).toBe('ok');
    expect(lightFromGroup({ score: null, items: [it('good'), it('bad')] })).toBe('bad');
    expect(lightFromGroup({ score: null, items: [it('good')] })).toBe('good');
    expect(lightFromGroup({ score: null, items: [] })).toBe('none');
    expect(lightFromGroup(null)).toBe('none');
  });
  it('gruppiert Prüfungen', () => {
    const g = groupItems([
      { id: 'a', status: 'bad', title: '', text: '' },
      { id: 'b', status: 'good', title: '', text: '' },
    ]);
    expect([g.bad.length, g.ok.length, g.good.length]).toEqual([1, 0, 1]);
  });
});

describe('Länge und Pixel', () => {
  it('leer ist rot', () => {
    expect(lengthInfo('title', '').level).toBe('bad');
    expect(lengthInfo('description', '  ').level).toBe('bad');
  });
  it('Titel: kurz orange, passend grün, lang rot', () => {
    expect(lengthInfo('title', 'Kurz').level).toBe('ok');
    expect(lengthInfo('title', 'Zeiterfassung und Personalplanung für KMU').level).toBe('good');
    expect(lengthInfo('title', 'x'.repeat(90)).level).toBe('bad');
  });
  it('Beschreibung: 120 Zeichen grün, 400 rot', () => {
    expect(lengthInfo('description', 'Wort '.repeat(24)).level).toBe('good');
    expect(lengthInfo('description', 'Wort '.repeat(80)).level).toBe('bad');
  });
  it('Mobil ist enger', () => {
    const t = 'Wort '.repeat(30).trim();
    expect(lengthInfo('description', t, true).maxPx).toBeLessThan(
      lengthInfo('description', t).maxPx,
    );
  });
  it('Breite wächst mit Text, schmale Zeichen sind schmaler', () => {
    expect(pixelWidth('iiii')).toBeLessThan(pixelWidth('mmmm'));
    expect(lengthInfo('title', 'abc').pct).toBeGreaterThan(0);
    expect(lengthInfo('title', 'x'.repeat(200)).pct).toBe(100);
  });
  it('kürzt mit Auslassungszeichen', () => {
    const t = truncatePx('Wort '.repeat(40), 300, 20);
    expect(t.endsWith('…')).toBe(true);
    expect(pixelWidth(t, 20)).toBeLessThanOrEqual(300);
    expect(truncatePx('kurz', 300, 20)).toBe('kurz');
  });
  it('Breadcrumb', () => {
    expect(breadcrumb('/work/hr/')).toBe('nexpt.ch › work › hr');
    expect(breadcrumb('https://nexpt.ch/blog/x/')).toBe('nexpt.ch › blog › x');
  });
});

describe('Felder', () => {
  it('normalisiert unvollständige Daten', () => {
    const s = normalizeSeo({ metaTitle: 'A', noindex: true } as never);
    expect(s.metaTitle).toBe('A');
    expect(s.canonical).toBe('');
    expect(s.noindex).toBe(true);
    expect(normalizeSeo(null)).toEqual(emptySeo());
  });
  it('Seed füllt nur leere Felder', () => {
    const s = { ...emptySeo(), metaTitle: 'Eigen' };
    const m = mergeSeed(s, { metaTitle: 'Editor', metaDescription: 'Aus Editor' });
    expect(m.metaTitle).toBe('Eigen');
    expect(m.metaDescription).toBe('Aus Editor');
    expect(seoEqual(m, s)).toBe(false);
  });
});

describe('Fehler', () => {
  it('Netzfehler und 502 sind «nicht erreichbar»', () => {
    const a = toSeoError(new HttpErrorResponse({ status: 0 }));
    expect(a.unreachable).toBe(true);
    expect(a.message).toBe(UNREACHABLE_TEXT);
    expect(toSeoError(new HttpErrorResponse({ status: 502 })).unreachable).toBe(true);
  });
  it('API-Fehler behalten ihre Meldung', () => {
    const e = toSeoError(
      new HttpErrorResponse({ status: 400, error: { error: { code: 'x', message: 'Ungültig' } } }),
    );
    expect(e.unreachable).toBe(false);
    expect(e.message).toBe('Ungültig');
  });
});

describe('Debouncer', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());
  it('führt nur den letzten Aufruf nach 800 ms aus', () => {
    const d = new Debouncer(800);
    const fn = vi.fn();
    d.schedule(() => fn(1));
    vi.advanceTimersByTime(500);
    d.schedule(() => fn(2));
    vi.advanceTimersByTime(799);
    expect(fn).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith(2);
  });
  it('cancel verhindert den Aufruf', () => {
    const d = new Debouncer(800);
    const fn = vi.fn();
    d.schedule(fn);
    expect(d.pending).toBe(true);
    d.cancel();
    vi.advanceTimersByTime(2000);
    expect(fn).not.toHaveBeenCalled();
  });
});

describe('collapseKeyphrase', () => {
  const mk = (id: string, status: 'good' | 'ok' | 'bad' = 'bad') => ({
    id,
    status,
    title: id,
    text: '',
  });
  it('fasst keyphrase-Prüfungen zusammen, wenn die Keyphrase fehlt', () => {
    const r = collapseKeyphrase([
      mk('keyphrase-set'),
      mk('keyphrase-intro'),
      mk('h1'),
      mk('keyphrase-alt'),
    ]);
    expect(r.map((x) => x.id)).toEqual(['keyphrase-missing', 'h1']);
    expect(r[0].children).toHaveLength(3);
  });
  it('lässt alles, wenn die Keyphrase gesetzt ist', () => {
    const l = [mk('keyphrase-set', 'good'), mk('keyphrase-intro')];
    expect(collapseKeyphrase(l)).toBe(l);
  });
});
