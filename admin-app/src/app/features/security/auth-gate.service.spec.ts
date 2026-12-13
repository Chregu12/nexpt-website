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
