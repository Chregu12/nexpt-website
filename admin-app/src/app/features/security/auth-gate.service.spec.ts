import { describe, expect, it } from 'vitest';
import { formatWait, parseStatus } from './auth-gate.service';

describe('parseStatus', () => {
  it('liest eine gültige Antwort', () => {
    expect(
      parseStatus({
        enrolled: true,
        sessionExpiresAt: '2026-01-01T00:00:00Z',
        recoveryCodesLeft: 7,
        lastLogin: null,
      }),
    ).toEqual({
      enrolled: true,
      sessionExpiresAt: '2026-01-01T00:00:00Z',
      recoveryCodesLeft: 7,
      lastLogin: null,
    });
  });
  it('lehnt fremde Antworten ab (z. B. HTML-Fallback)', () => {
    expect(parseStatus(null)).toBeNull();
    expect(parseStatus('x')).toBeNull();
    expect(parseStatus({ foo: 1 })).toBeNull();
  });
});

describe('formatWait', () => {
  it('formatiert Sekunden in Minuten', () => {
    expect(formatWait(30)).toBe('einer Minute');
    expect(formatWait(898)).toBe('15 Minuten');
    expect(formatWait(NaN)).toBe('einigen Minuten');
  });
});

import { parseProbe, qrDataUrl } from './auth-gate.service';

describe('parseProbe', () => {
  it('liest nur vollständige Antworten', () => {
    expect(parseProbe({ enrolled: true, authenticated: false })).toEqual({ enrolled: true, authenticated: false });
    expect(parseProbe({ enrolled: true })).toBeNull();
    expect(parseProbe('<html>')).toBeNull();
  });
});

describe('qrDataUrl', () => {
  it('ergänzt den Namensraum und kodiert das SVG', () => {
    const u = qrDataUrl('<svg viewBox="0 0 1 1"></svg>');
    expect(u.startsWith('data:image/svg+xml;charset=utf-8,')).toBe(true);
    expect(decodeURIComponent(u.split(',')[1])).toContain('xmlns="http://www.w3.org/2000/svg"');
  });
});
