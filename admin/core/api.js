// Zugriff auf die Admin-API von Ghost. Läuft auf derselben Domain und nutzt die Ghost-Sitzung (Cookie).
const BASE = '/ghost/api/admin';

export class ApiError extends Error {
  constructor(message, status, code) { super(message); this.status = status; this.code = code; }
}

async function request(method, path, body, isForm = false) {
  const headers = { 'Accept-Version': 'v6.0' };
  let payload;
  if (body !== undefined) {
    if (isForm) payload = body;
    else { headers['Content-Type'] = 'application/json'; payload = JSON.stringify(body); }
  }
  const res = await fetch(BASE + path, { method, headers, body: payload, credentials: 'same-origin' });
  if (res.status === 204) return null;
  const text = await res.text();
  let data = null;
  try { data = text ? JSON.parse(text) : null; } catch { data = null; }
  if (!res.ok) {
    const e = data?.errors?.[0];
    throw new ApiError(e?.context || e?.message || `Fehler ${res.status}`, res.status, e?.code);
  }
  return data ?? text;
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b),
  put: (p, b) => request('PUT', p, b),
  del: (p) => request('DELETE', p),
  upload: (file) => {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('purpose', 'image');
    return request('POST', '/images/upload/', fd, true);
  },
  login: (username, password) => request('POST', '/session/', { username, password }),
  logout: () => request('DELETE', '/session/'),
  me: async () => (await request('GET', '/users/me/?include=roles')).users[0],
};
