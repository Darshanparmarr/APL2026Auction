// Pure auction logic. No React here, so it can be tested with plain Node.

export const RULES = {
  // Defaults. The admin can change all of these on the setup screen.
  PURSE: 10000,
  PLAYERS_TO_BUY: 7, // default (one per round); the admin sets rounds and players per round on the setup screen
  BIDS: { limits: [2000, 5000], steps: [100, 250, 500] },
  NAME: 'Player Auction',
  YEAR: '2026',
  BASE_PRICE: 500, // each round can have its own
};

/** Names of `count` rounds: Captain Round, Round 1, Round 2 … */
export const roundNames = (count) => ['Captain Round', ...Array.from({ length: count - 1 }, (_, i) => `Round ${i + 1}`)];

export const ROUND_ORDER = roundNames(RULES.PLAYERS_TO_BUY);

/** Default: every team buys one player in each of the seven rounds. */
export const DEFAULT_PER_TEAM = Array(RULES.PLAYERS_TO_BUY).fill(1);

export const sum = (list) => list.reduce((a, b) => a + b, 0);

/** Players each team buys in every round, e.g. [1, 2, 1]. Auctions saved by older versions have one per round. */
export const perTeamOf = (state) => state.perTeam ?? Array(state.playersToBuy ?? RULES.PLAYERS_TO_BUY).fill(1);

/** Names of the rounds as the admin wrote them (without extra rounds such as the Unsold Round). */
export const roundNamesOf = (state) => state.roundNames ?? roundNames(perTeamOf(state).length);

/** Points every team starts with. */
export const purseOf = (state) => state.purse ?? RULES.PURSE;

/** Base price of a round. */
export function basePriceOf(state, round) {
  const i = roundNamesOf(state).findIndex((r) => catKey(r) === catKey(round));
  return state.basePrices?.[i] ?? RULES.BASE_PRICE;
}

/** The settings of this auction, for the rule book. */
export const rulesOf = (state) => ({
  teamCount: state.teams.length,
  bids: bidsOf(state),
  perTeam: perTeamOf(state),
  purse: purseOf(state),
  basePrices: roundNamesOf(state).map((r) => basePriceOf(state, r)),
  names: roundNamesOf(state),
});

/** Auction name and year, e.g. { name: 'Player Auction', year: '2026', full: 'Player Auction 2026' }. */
export function titleOf({ name = RULES.NAME, year = RULES.YEAR }) {
  return { name, year, full: [name, year].filter(Boolean).join(' ') };
}

/** Players every team buys in the whole auction. */
export const playersToBuy = (state) => sum(perTeamOf(state));

export const UNSOLD_ROUND = 'Unsold Round';

/** Bid steps: steps[0] below limits[0], steps[1] below limits[1], then steps[2]. */
export const bidsOf = (state) => state.bids ?? RULES.BIDS;

const stepAt = (amount, { limits, steps }) => steps[amount < limits[0] ? 0 : amount < limits[1] ? 1 : 2];

/** Next valid bid after `amount` (null = no bid yet → base price). */
export function nextBid(amount, base = RULES.BASE_PRICE, bids = RULES.BIDS) {
  return amount == null ? base : amount + stepAt(amount, bids);
}

/** Largest valid price that is <= amount, counting the bid steps up from the base price (0 if below it). */
export function ladderFloor(amount, base = RULES.BASE_PRICE, bids = RULES.BIDS) {
  if (amount < base) return 0;
  let a = base;
  // One jump per price band, so small steps with a large wallet stay fast.
  for (const limit of [...bids.limits, Infinity]) {
    if (a >= limit) continue;
    const step = stepAt(a, bids);
    const fits = Math.floor((amount - a) / step);
    const toLimit = Math.ceil((limit - a) / step);
    if (fits < toLimit) return a + fits * step;
    a += toLimit * step;
  }
  return a;
}

/** True if `amount` is a valid step up from the base price. */
export const isValidBidAmount = (amount, base = RULES.BASE_PRICE, bids = RULES.BIDS) => amount >= base && ladderFloor(amount, base, bids) === amount;

/**
 * Money and squad of one team. A team always keeps the base price of every other player it still has
 * to buy, so maxBid depends on the round being auctioned now.
 */
export function teamStats(state, teamId) {
  // States are never changed in place, so the numbers of a state are worked out once per team.
  let cache = statsCache.get(state);
  if (!cache) statsCache.set(state, (cache = new Map()));
  if (!cache.has(teamId)) cache.set(teamId, computeStats(state, teamId));
  return cache.get(teamId);
}

const statsCache = new WeakMap();

function computeStats(state, teamId) {
  const bought = state.players.filter((p) => p.status === 'sold' && p.soldTo === teamId);
  const spent = sum(bought.map((p) => p.price));
  const purse = purseOf(state) - spent;
  const perTeam = perTeamOf(state);
  const toBuy = sum(perTeam);
  const slots = toBuy - bought.length;
  // Base price of every open slot, round by round.
  const names = roundNamesOf(state);
  const open = names.flatMap((r, i) => {
    const left = perTeam[i] - bought.filter((p) => catKey(p.round) === catKey(r)).length;
    return Array(Math.max(0, left)).fill({ round: r, base: basePriceOf(state, r) });
  });
  const now = currentPlayer(state)?.round || currentRound(state);
  const slot = open.find((o) => catKey(o.round) === catKey(now)) || open[0];
  const maxBid = slots > 0 && slot ? purse - (sum(open.map((o) => o.base)) - slot.base) : 0;
  return { bought, spent, purse, toBuy, slots, maxBid };
}

const catKey = (c) => String(c || '').trim().toLowerCase();

/** How many players one team buys in this round. */
export function roundLimit(state, round) {
  return perTeamOf(state)[roundNamesOf(state).findIndex((r) => catKey(r) === catKey(round))] ?? 1;
}

/**
 * A team may buy only its share of each auction round (by the player's round in the Excel).
 * Returns the players it already bought in that round once the share is used up, otherwise null.
 */
export function roundConflict(state, teamId, player) {
  if (!player || !catKey(player.round)) return null;
  const bought = state.players.filter(
    (p) => p.status === 'sold' && p.soldTo === teamId && p.id !== player.id && catKey(p.round) === catKey(player.round),
  );
  return bought.length >= roundLimit(state, player.round) ? bought : null;
}

/**
 * Why a team may not buy this player, or null if it may.
 * Returns { label, message } — label is the short text shown on the greyed-out team card.
 */
export function buyBlock(state, teamId, player) {
  const team = state.teams.find((t) => t.id === teamId);
  if (!team || !player) return null;
  if (teamStats(state, teamId).slots <= 0)
    return { label: 'SQUAD FULL', message: `${team.name} squad is full (${playersToBuy(state)} players bought).` };
  const r = roundConflict(state, teamId, player);
  if (r) {
    const names = r.map((p) => p.name).join(', ');
    return {
      label: `HAS ${player.round.toUpperCase()}: ${names}`,
      message: `${team.name} already bought ${r.length === 1 ? 'a player' : `${r.length} players`} in ${player.round} (${names}).`,
    };
  }
  return null;
}

export function initialState() {
  return {
    phase: 'import', // import | auction | results
    teams: [],
    players: [],
    rounds: [...ROUND_ORDER],
    perTeam: DEFAULT_PER_TEAM,
    roundNames: ROUND_ORDER,
    purse: RULES.PURSE,
    basePrices: DEFAULT_PER_TEAM.map(() => RULES.BASE_PRICE),
    bids: RULES.BIDS,
    name: RULES.NAME,
    year: RULES.YEAR,
    roundIndex: 0,
    currentPlayerId: null,
    bidding: false,
    bid: null, // { amount, teamId }
    selectedTeamId: null,
    lastAction: null,
  };
}

/** Random order within every round; each round keeps its own places in the list. */
export function shuffleRounds(players, random = Math.random) {
  const byRound = new Map();
  for (const p of players) byRound.set(p.round, [...(byRound.get(p.round) || []), p]);
  for (const list of byRound.values())
    for (let i = list.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [list[i], list[j]] = [list[j], list[i]];
    }
  return players.map((p) => byRound.get(p.round).shift());
}

/**
 * Build the auction state from the setup. Players come with the standard round names (Captain Round,
 * Round 1 …); `names` are the names the admin gave those rounds.
 */
export function createAuction({ teams, players, perTeam = DEFAULT_PER_TEAM, purse = RULES.PURSE, basePrices = perTeam.map(() => RULES.BASE_PRICE), bids = RULES.BIDS, name = RULES.NAME, year = RULES.YEAR, shuffle = false, names = roundNames(perTeam.length) }) {
  const standard = roundNames(perTeam.length);
  const nameOf = (round) => names[standard.indexOf(round)] ?? round;
  const rounds = [...names];
  // Any unusual round names from the file are added at the end so no player is lost.
  for (const p of players) if (p.round && !rounds.includes(nameOf(p.round))) rounds.push(p.round);
  return {
    ...initialState(),
    phase: 'auction',
    rounds,
    perTeam,
    roundNames: names,
    purse,
    basePrices,
    bids,
    name,
    year,
    teams: teams.map((t, i) => ({ id: `t${i}`, name: t.name, mentor: t.mentor || '' })),
    players: (shuffle ? shuffleRounds(players) : players).map((p, i) => ({
      id: `p${i}`,
      name: p.name,
      category: p.category || '',
      followUp: p.followUp || '',
      round: nameOf(p.round) || '',
      pool: nameOf(p.round) || '',
      status: 'pending',
      soldTo: null,
      price: 0,
    })),
  };
}

export const currentRound = (s) => s.rounds[s.roundIndex];
export const currentPlayer = (s) => s.players.find((p) => p.id === s.currentPlayerId) || null;
export const roundPlayers = (s) => s.players.filter((p) => p.pool === currentRound(s));
export const pendingInRound = (s) => roundPlayers(s).filter((p) => p.status === 'pending');
/** Rounds that have not been played yet, after the current one. */
export const roundsLeft = (s) => s.rounds.slice(s.roundIndex + 1);

/** True while nobody of the current round has been on stage, so another round can still go first. */
export const roundUntouched = (s) => s.phase === 'auction' && !s.currentPlayerId && roundPlayers(s).every((p) => p.status === 'pending');

/** Number of the player on stage, counted in the order the auction really went. */
export const lotOf = (s) => s.players.filter((p) => p.status !== 'pending').length + (currentPlayer(s)?.status === 'pending' ? 1 : 0);

/** The round order with `round` moved to position `index`; the others keep their order. */
function moveRound(rounds, round, index) {
  const rest = rounds.filter((r) => r !== round);
  return [...rest.slice(0, index), round, ...rest.slice(index)];
}

export const teamName = (s, id) => s.teams.find((t) => t.id === id)?.name || '';

/**
 * Apply one action. Returns { state, error }. When error is set, state is unchanged.
 */
export function applyAction(state, action) {
  const fail = (error) => ({ state, error });
  const ok = (next, lastAction) => ({ state: { ...next, lastAction: lastAction ?? next.lastAction }, error: null });
  const player = currentPlayer(state);
  const base = basePriceOf(state, player?.round);
  const bids = bidsOf(state);

  switch (action.type) {
    case 'NEXT_PLAYER': {
      if (state.phase !== 'auction') return fail('Auction is not running.');
      if (player && player.status === 'pending')
        return fail(`Finish ${player.name} first: mark SOLD or UNSOLD.`);
      const next = pendingInRound(state)[0];
      if (!next) return fail(`No players left in ${currentRound(state)}. Click NEXT ROUND.`);
      return ok(
        { ...state, currentPlayerId: next.id, bidding: false, bid: null, selectedTeamId: null },
        `Next player: ${next.name}`,
      );
    }

    case 'START_BIDDING': {
      if (!player) return fail('Click NEXT PLAYER first.');
      if (player.status !== 'pending') return fail(`${player.name} is already ${player.status.toUpperCase()}.`);
      if (state.bidding) return fail('Bidding has already started.');
      return ok({ ...state, bidding: true, bid: null, selectedTeamId: null }, `Bidding started for ${player.name}`);
    }

    case 'SELECT_TEAM': {
      if (!state.bidding) return fail('Click START BIDDING first.');
      const team = state.teams.find((t) => t.id === action.teamId);
      if (!team) return fail('Unknown team.');
      const block = buyBlock(state, team.id, player);
      if (block) return fail(block.message);
      return { state: { ...state, selectedTeamId: team.id }, error: null };
    }

    case 'BID': {
      if (!player || player.status !== 'pending') return fail('No player is up for auction.');
      if (!state.bidding) return fail('Click START BIDDING first.');
      if (!state.selectedTeamId) return fail('Select a team card first.');
      const team = state.teams.find((t) => t.id === state.selectedTeamId);
      const stats = teamStats(state, team.id);
      if (stats.slots <= 0) return fail(`${team.name} has already bought ${stats.toBuy} players.`);
      const block = buyBlock(state, team.id, player);
      if (block) return fail(block.message);
      if (state.bid && state.bid.teamId === team.id)
        return fail(`${team.name} is already the highest bidder. Select another team.`);
      const amount = nextBid(state.bid?.amount ?? null, base, bids);
      if (amount < base) return fail('Bid is below base price.');
      if (amount > stats.maxBid)
        return fail(`${team.name} cannot bid ${amount}. Maximum allowed bid is ${stats.maxBid}.`);
      return ok({ ...state, bid: { amount, teamId: team.id } }, `${team.name} bids ${amount}`);
    }

    case 'SOLD': {
      if (!player) return fail('No player selected.');
      if (player.status !== 'pending') return fail(`${player.name} is already ${player.status.toUpperCase()}.`);
      if (!state.bid) return fail('No valid bid yet. A team must bid before SOLD.');
      const { amount, teamId } = state.bid;
      const team = state.teams.find((t) => t.id === teamId);
      const stats = teamStats(state, teamId);
      if (amount < base || !isValidBidAmount(amount, base, bids)) return fail('Invalid bid amount.');
      if (stats.slots <= 0) return fail(`${team.name} squad is already full.`);
      const block = buyBlock(state, teamId, player);
      if (block) return fail(block.message);
      if (amount > stats.maxBid) return fail(`${team.name} cannot afford ${amount}.`);
      if (stats.spent + amount > purseOf(state)) return fail(`${team.name} would exceed ${purseOf(state)} points.`);
      const players = state.players.map((p) =>
        p.id === player.id ? { ...p, status: 'sold', soldTo: teamId, price: amount } : p,
      );
      return ok(
        { ...state, players, bidding: false, selectedTeamId: null },
        `${player.name} SOLD to ${team.name} for ${amount}`,
      );
    }

    case 'SELL': {
      // Quick sale: auctioneer enters the winning team and the final price directly.
      if (!player) return fail('Click NEXT PLAYER first.');
      if (player.status !== 'pending') return fail(`${player.name} is already ${player.status.toUpperCase()}.`);
      const team = state.teams.find((t) => t.id === action.teamId);
      if (!team) return fail('Select the winning team first.');
      const amount = Number(action.amount);
      if (!Number.isFinite(amount) || amount <= 0) return fail('Enter the final price.');
      if (amount < base) return fail(`Price cannot be below base price ${base}.`);
      if (!isValidBidAmount(amount, base, bids))
        return fail(`${amount} is not a valid price. Start at ${base} and use steps of ${bids.steps[0]} below ${bids.limits[0]}, ${bids.steps[1]} below ${bids.limits[1]}, then ${bids.steps[2]}.`);
      const stats = teamStats(state, team.id);
      if (stats.slots <= 0) return fail(`${team.name} squad is already full.`);
      const block = buyBlock(state, team.id, player);
      if (block) return fail(block.message);
      if (amount > stats.maxBid) return fail(`${team.name} can pay at most ${stats.maxBid}.`);
      if (stats.spent + amount > purseOf(state)) return fail(`${team.name} would exceed ${purseOf(state)} points.`);
      const players = state.players.map((p) =>
        p.id === player.id ? { ...p, status: 'sold', soldTo: team.id, price: amount } : p,
      );
      return ok(
        { ...state, players, bidding: false, bid: null, selectedTeamId: null },
        `${player.name} SOLD to ${team.name} for ${amount}`,
      );
    }

    case 'UNSOLD': {
      if (!player) return fail('No player selected.');
      if (player.status !== 'pending') return fail(`${player.name} is already ${player.status.toUpperCase()}.`);
      const players = state.players.map((p) =>
        p.id === player.id ? { ...p, status: 'unsold', soldTo: null, price: 0 } : p,
      );
      return ok({ ...state, players, bidding: false, bid: null, selectedTeamId: null }, `${player.name} UNSOLD`);
    }

    case 'NEXT_ROUND': {
      if (player && player.status === 'pending') return fail(`Finish ${player.name} first.`);
      const left = pendingInRound(state).length;
      if (left > 0) return fail(`${left} player(s) still waiting in ${currentRound(state)}.`);
      const base = { ...state, currentPlayerId: null, bidding: false, bid: null, selectedTeamId: null };
      if (state.roundIndex >= state.rounds.length - 1)
        return ok({ ...base, phase: 'results' }, 'Auction finished');
      // The auctioneer may pick any round that is left; without a choice the next one in order follows.
      const next = action.round ?? state.rounds[state.roundIndex + 1];
      if (!roundsLeft(state).includes(next)) return fail(`${next} has already been played.`);
      const roundIndex = state.roundIndex + 1;
      return ok({ ...base, rounds: moveRound(state.rounds, next, roundIndex), roundIndex }, `Moved to ${next}`);
    }

    case 'CHOOSE_ROUND': {
      // Swap the current round for another one before its first player is called.
      if (!roundUntouched(state)) return fail(`${currentRound(state)} has already started.`);
      if (!roundsLeft(state).includes(action.round)) return fail(`${action.round} has already been played.`);
      return ok({ ...state, rounds: moveRound(state.rounds, action.round, state.roundIndex) }, `Changed to ${action.round}`);
    }

    case 'REAUCTION_UNSOLD': {
      const unsold = state.players.filter((p) => p.status === 'unsold');
      if (!unsold.length) return fail('There are no unsold players.');
      const rounds = state.rounds.includes(UNSOLD_ROUND) ? state.rounds : [...state.rounds, UNSOLD_ROUND];
      const players = state.players.map((p) =>
        p.status === 'unsold' ? { ...p, status: 'pending', pool: UNSOLD_ROUND } : p,
      );
      return ok(
        { ...state, phase: 'auction', rounds, roundIndex: rounds.indexOf(UNSOLD_ROUND), players, currentPlayerId: null, bidding: false, bid: null, selectedTeamId: null },
        'Re-auction of unsold players started',
      );
    }

    default:
      return fail(`Unknown action ${action.type}`);
  }
}

/** Actions that are recorded in the UNDO history. */
export const UNDOABLE = new Set(['NEXT_PLAYER', 'START_BIDDING', 'BID', 'SOLD', 'SELL', 'UNSOLD', 'NEXT_ROUND', 'CHOOSE_ROUND', 'REAUCTION_UNSOLD']);

/** Top numbers of the auction, or null before the first sale. Ties list everyone. */
export function highlightsOf(state) {
  const sales = state.players.filter((p) => p.status === 'sold').sort((a, b) => b.price - a.price);
  if (!sales.length) return null;
  const teams = state.teams.map((t) => ({ name: t.name, ...teamStats(state, t.id) }));
  const topSpent = Math.max(...teams.map((t) => t.spent));
  const mostLeft = Math.max(...teams.map((t) => t.purse));
  return {
    sales,
    topPrice: sales[0].price,
    topPlayers: sales.filter((p) => p.price === sales[0].price),
    topSpent,
    topSpenders: teams.filter((t) => t.spent === topSpent),
    mostLeft,
    savers: teams.filter((t) => t.purse === mostLeft),
    average: Math.round(sum(sales.map((p) => p.price)) / sales.length),
  };
}
