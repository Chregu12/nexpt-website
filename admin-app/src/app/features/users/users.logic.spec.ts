import { describe, it, expect } from 'vitest';
import {
  isOwner,
  isValidEmail,
  normalizeWebsite,
  passwordProblems,
  passwordStrength,
} from './users.logic';

describe('users.logic', () => {
  it('prüft das Passwort', () => {
    expect(passwordProblems('alt', 'kurz', 'kurz')).toHaveLength(1);
    expect(passwordProblems('', 'langeslangesPasswort1!', 'anders').length).toBe(2);
    expect(passwordProblems('alt', 'langeslangesPasswort1!', 'langeslangesPasswort1!')).toEqual([]);
    expect(passwordProblems('gleichgleich', 'gleichgleich', 'gleichgleich')).toHaveLength(1);
  });
  it('bewertet die Stärke', () => {
    expect(passwordStrength('').score).toBe(0);
    expect(passwordStrength('abc').score).toBeLessThanOrEqual(1);
    expect(passwordStrength('Sehr-langes-Passwort-42').score).toBe(4);
  });
  it('erkennt Owner und E-Mail', () => {
    expect(isOwner({ roles: [{ id: '1', name: 'Owner' }] })).toBe(true);
    expect(isOwner({ roles: [] })).toBe(false);
    expect(isValidEmail('a@b.ch')).toBe(true);
    expect(isValidEmail('a@b')).toBe(false);
  });
  it('ergänzt https bei Webadressen', () => {
    expect(normalizeWebsite('nexpt.ch')).toBe('https://nexpt.ch');
    expect(normalizeWebsite(' http://x.ch ')).toBe('http://x.ch');
    expect(normalizeWebsite('')).toBe('');
  });
});
