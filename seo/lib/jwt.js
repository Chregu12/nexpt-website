import { createHmac } from 'node:crypto';

const b64url = (buf) => Buffer.from(buf).toString('base64url');

// HS256-JWT für die Ghost-Admin-API. adminKey = "id:secret" (secret hex-kodiert).
export function signGhostJwt(adminKey, { iat = Math.floor(Date.now() / 1000), ttl = 300 } = {}) {
  const [id, secret] = String(adminKey || '').split(':');
  if (!id || !secret || !/^[0-9a-fA-F]+$/.test(secret) || secret.length % 2) {
    throw new Error('GHOST_ADMIN_KEY hat nicht das Format id:secret (secret hex).');
  }
  const header = { alg: 'HS256', typ: 'JWT', kid: id };
  const payload = { iat, exp: iat + ttl, aud: '/admin/' };
  const input = `${b64url(JSON.stringify(header))}.${b64url(JSON.stringify(payload))}`;
  const sig = createHmac('sha256', Buffer.from(secret, 'hex')).update(input).digest();
  return `${input}.${b64url(sig)}`;
}
