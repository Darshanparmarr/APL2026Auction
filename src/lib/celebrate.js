import { useEffect, useRef, useState } from 'react';
import { teamColor } from './theme.js';

/** Viewer pages: celebrate new sales and new rounds (not on the first load). */
export function useCelebrations(state) {
  const [sale, setSale] = useState(null);
  const [banner, setBanner] = useState(null);
  const prev = useRef(null);
  useEffect(() => {
    if (!state || state.phase === 'import') { prev.current = null; return; }
    const before = prev.current;
    prev.current = { sold: new Set(state.players.filter((p) => p.status === 'sold').map((p) => p.id)), round: state.roundIndex };
    if (!before) return;
    const fresh = state.players.find((p) => p.status === 'sold' && !before.sold.has(p.id));
    const team = fresh && state.teams.find((t) => t.id === fresh.soldTo);
    if (team) setSale({ key: fresh.id, player: fresh, team, price: fresh.price, color: teamColor(state, team.id) });
    if (state.phase === 'auction' && state.roundIndex > before.round) setBanner(state.rounds[state.roundIndex]);
  }, [state]);
  return { sale, banner, closeSale: () => setSale(null), closeBanner: () => setBanner(null) };
}
