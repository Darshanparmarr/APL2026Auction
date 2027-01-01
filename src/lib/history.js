// Compact form of the undo history for the browser's storage. Every step keeps only what differs from the
// state after it, so a large auction with hundreds of steps stays small and quick to save.

const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);

/** [oldest … newest] states → small steps, readable only together with the current `state`. */
export function packHistory(state, history) {
  let next = state;
  const steps = [];
  for (let h = history.length - 1; h >= 0; h--) {
    const prev = history[h];
    const set = {};
    for (const key of Object.keys(prev)) if (key !== 'players' && !same(prev[key], next[key])) set[key] = prev[key];
    if (prev.players.length !== next.players.length) set.players = prev.players;
    const changed = set.players ? [] : prev.players.flatMap((p, i) => (same(p, next.players[i]) ? [] : [[i, p]]));
    steps.unshift({ set, changed });
    next = prev;
  }
  return steps;
}

/** Reverse of packHistory. Also accepts the full states that older versions saved. */
export function unpackHistory(state, steps = []) {
  let next = state;
  const history = [];
  for (let i = steps.length - 1; i >= 0; i--) {
    const step = steps[i];
    if (step.phase) next = step;
    else {
      const prev = { ...next, ...step.set };
      if (step.changed.length) {
        prev.players = [...prev.players];
        for (const [at, player] of step.changed) prev.players[at] = player;
      }
      next = prev;
    }
    history.unshift(next);
  }
  return history;
}
