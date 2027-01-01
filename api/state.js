import { isAdmin, readBody, readFeed, send, storeReady, writeFeed } from './_store.js';

// GET  /api/state  → latest live auction (for viewers). Cached by Vercel's CDN for 1 second,
//                    so hundreds of viewers cost about one database read per second.
// POST /api/state  → admin publishes the latest auction state.
export default async function handler(req, res) {
  if (!storeReady()) return send(res, 503, { error: 'Live database is not connected.' });
  try {
    if (req.method === 'GET') {
      const raw = await readFeed();
      const feed = raw ? JSON.parse(raw) : { state: null };
      // ?at=… is the version the viewer already has: answer in a few bytes when nothing changed.
      const known = new URL(req.url, 'http://x').searchParams.get('at');
      return send(res, 200, known && String(feed.at) === known ? { same: true, at: feed.at } : feed, {
        // Browsers never cache (always fresh); Vercel's CDN shares one copy for 1 second.
        'Cache-Control': 'no-store',
        'Vercel-CDN-Cache-Control': 'max-age=1',
      });
    }
    if (req.method === 'POST') {
      const body = await readBody(req);
      if (!isAdmin(body.user, body.password)) return send(res, 401, { error: 'Not logged in as admin.' });
      if (!body.state || typeof body.state !== 'object') return send(res, 400, { error: 'Missing state.' });
      const feed = { state: body.state, preview: body.preview || null, at: Date.now() };
      await writeFeed(JSON.stringify(feed));
      return send(res, 200, { ok: true, at: feed.at });
    }
    return send(res, 405, { error: 'Use GET or POST' });
  } catch (e) {
    return send(res, 500, { error: e.message || 'Server error' });
  }
}
