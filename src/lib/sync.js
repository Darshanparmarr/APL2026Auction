// Decides what happens when the admin opens the page: is this browser's auction the live one?

const running = (state) => Boolean(state?.phase && state.phase !== 'import');

/**
 * 'ok'     → this browser may publish.
 * 'resume' → nothing here, but an auction is live: offer to resume it.
 * 'choose' → both exist and differ (or this one was never live): the admin must choose.
 * startedHere = the auction was started in this session, so it is meant to go live.
 */
export function compareWithLive({ local, savedAt = 0, feed, startedHere = false }) {
  const live = feed?.state;
  if (!running(local)) return running(live) ? 'resume' : 'ok';
  if (!running(live)) return startedHere ? 'ok' : 'choose';
  if (local.id !== live.id) return 'choose';
  if (JSON.stringify(local) === JSON.stringify(live)) return 'ok';
  return savedAt > (feed.at || 0) ? 'ok' : 'choose';
}

export async function fetchFeed() {
  const r = await fetch('/api/state', { cache: 'no-store' });
  if (!r.ok) throw new Error(String(r.status));
  return r.json();
}
