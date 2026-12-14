import { describe, it, expect } from 'vitest';
import { integrationNameProblem, maskKey, webhookUrlProblem } from './integrations.logic';

describe('integrations.logic', () => {
  it('erlaubt nur https', () => {
    expect(webhookUrlProblem('https://hooks.example.ch/a')).toBeNull();
    expect(webhookUrlProblem('http://example.ch')).toContain('https');
    expect(webhookUrlProblem('')).toContain('Ziel-URL');
    expect(webhookUrlProblem('kein url')).toContain('ungültig');
    expect(webhookUrlProblem('https://user:pw@example.ch')).toContain('Zugangsdaten');
  });
  it('verbirgt das Geheimnis', () => {
    expect(maskKey('abc:123456')).toMatch(/^abc:•+$/);
    expect(maskKey('abc:123456')).not.toContain('123456');
    expect(maskKey('nurgeheim')).not.toContain('nurgeheim');
  });
  it('prüft Namen', () => {
    expect(integrationNameProblem(' ')).not.toBeNull();
    expect(integrationNameProblem('Deploy')).toBeNull();
  });
});
