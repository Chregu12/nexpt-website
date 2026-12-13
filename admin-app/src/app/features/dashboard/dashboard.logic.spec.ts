import { describe, it, expect } from 'vitest';
import { buildHints, lightFor } from './dashboard.logic';

const base = {
  posts: [],
  mailConfigured: true,
  themeMessages: 0,
  failedChecks: [],
  slowChecks: [],
};

describe('dashboard.logic', () => {
  it('empfiehlt den ersten Beitrag', () => {
    expect(buildHints(base)[0].link).toBe('/posts/new');
  });
  it('meldet fehlenden Mailversand nur wenn bekannt', () => {
    expect(
      buildHints({ ...base, mailConfigured: false }).some((h) => h.text.includes('Mailversand')),
    ).toBe(true);
    expect(
      buildHints({ ...base, mailConfigured: null }).some((h) => h.text.includes('Mailversand')),
    ).toBe(false);
  });
  it('keine Hinweise bei gesundem Stand', () => {
    expect(buildHints({ ...base, posts: [{ status: 'published', title: 'a' }] })).toEqual([]);
  });
  it('Ampel', () => {
    expect(lightFor(200, 100)).toBe('ok');
    expect(lightFor(200, 2000)).toBe('warn');
    expect(lightFor(500, 10)).toBe('bad');
    expect(lightFor(0, 10)).toBe('bad');
  });
});
