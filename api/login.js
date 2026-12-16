import { isAdmin, readBody, send, storeReady } from './_store.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') return send(res, 405, { error: 'Use POST' });
  if (!process.env.ADMIN_PASSWORD) return send(res, 503, { error: 'ADMIN_PASSWORD is not set on the server.' });
  const { user, password } = await readBody(req).catch(() => ({}));
  if (!isAdmin(user, password)) return send(res, 401, { error: 'Wrong username or password.' });
  return send(res, 200, { ok: true, live: storeReady() });
}
