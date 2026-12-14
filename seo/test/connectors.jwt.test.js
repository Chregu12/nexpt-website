import test from 'node:test';
import assert from 'node:assert/strict';
import { signGhostJwt } from '../lib/jwt.js';

test('JWT entspricht dem bekannten Wert (HS256, hex-Secret, kid, aud)', () => {
  const jwt = signGhostJwt('abc123:00112233445566778899aabbccddeeff', { iat: 1700000000 });
  assert.equal(
    jwt,
    'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCIsImtpZCI6ImFiYzEyMyJ9.eyJpYXQiOjE3MDAwMDAwMDAsImV4cCI6MTcwMDAwMDMwMCwiYXVkIjoiL2FkbWluLyJ9.bR9vW0PX6rKfT4C8UW5iMQx0G3bR_BPMf_1zzs8STR0',
  );
});

test('JWT lehnt kaputte Schlüssel ab', () => {
  for (const k of ['', 'nur-id', 'id:keinhex', 'id:abc', undefined]) {
    assert.throws(() => signGhostJwt(k), /GHOST_ADMIN_KEY/);
  }
});
