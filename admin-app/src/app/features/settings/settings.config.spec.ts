import { describe, it, expect } from 'vitest';
import { TABS, changedKeys, tabProblems, visibleFields } from './settings.config';

const tab = (id: string) => TABS.find((t) => t.id === id)!;

describe('settings.config', () => {
  it('bietet nur vorhandene Felder an', () => {
    expect(visibleFields(tab('allgemein'), new Set(['title', 'locale'])).map((f) => f.key)).toEqual(
      ['title', 'locale'],
    );
  });
  it('bietet keine Zahlungsfelder an', () => {
    const keys = TABS.flatMap((t) => t.fields.map((f) => f.key));
    expect(keys.some((k) => /stripe|payment|price|plans/.test(k))).toBe(false);
  });
  it('verlangt Passwort bei privater Website', () => {
    expect(tabProblems(tab('zugriff'), { is_private: true, password: ' ' })).toHaveLength(1);
    expect(tabProblems(tab('zugriff'), { is_private: true, password: 'x' })).toEqual([]);
    expect(tabProblems(tab('zugriff'), { is_private: false, password: '' })).toEqual([]);
  });
  it('prüft E-Mail-Adressen', () => {
    expect(
      tabProblems(tab('email'), { default_email_address: 'kaputt', support_email_address: '' }),
    ).toHaveLength(1);
    expect(
      tabProblems(tab('email'), {
        default_email_address: 'a@b.ch',
        support_email_address: 'c@d.ch',
      }),
    ).toEqual([]);
  });
  it('findet geänderte Schlüssel des Reiters', () => {
    expect(
      changedKeys(tab('allgemein'), { title: 'B', locale: 'de' }, { title: 'A', locale: 'de' }),
    ).toEqual(['title']);
  });
});
