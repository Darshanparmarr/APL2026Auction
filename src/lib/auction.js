// Pure auction logic. No React here, so it can be tested with plain Node.

export const RULES = {
  // Defaults. The admin can change all of these on the setup screen.
  PURSE: 10000,
  PLAYERS_TO_BUY: 7, // default (one per round); the admin sets rounds and players per round on the setup screen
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

/** Points every team starts with. */
export const purseOf = (state) => state.purse ?? RULES.PURSE;

/** Base price of a round. */
export function basePriceOf(state, round) {
  const i = roundNames(perTeamOf(state).length).findIndex((r) => catKey(r) === catKey(round));
  return state.basePrices?.[i] ?? RULES.BASE_PRICE;
}

/** The settings of this auction, for the rule book. */
export const rulesOf = (state) => ({
  teamCount: state.teams.length,
  perTeam: perTeamOf(state),
  purse: purseOf(state),
  basePrices: roundNames(perTeamOf(state).length).map((r) => basePriceOf(state, r)),
});

/** Players every team buys in the whole auction. */
export const playersToBuy = (state) => sum(perTeamOf(state));

export const UNSOLD_ROUND = 'Unsold Round';

/** Next valid bid after `amount` (null = no bid yet → base price). */
export function nextBid(amount, base = RULES.BASE_PRICE) {
  if (amount == null) return base;
  if (amount < 2000) return amount + 100;
  if (amount < 5000) return amount + 250;
  return amount + 500;
}

/** Largest valid price that is <= amount, counting the bid steps up from the base price (0 if below it). */
export function ladderFloor(amount, base = RULES.BASE_PRICE) {
  if (amount < base) return 0;
  let a = base;
  while (nextBid(a) <= amount) a = nextBid(a);
  return a;
}

/** True if `amount` is a valid step up from the base price. */
export const isValidBidAmount = (amount, base = RULES.BASE_PRICE) => amount >= base && ladderFloor(amount, base) === amount;

/**
 * Money and squad of one team. A team always keeps the base price of every other player it still has
 * to buy, so maxBid depends on the round being auctioned now.
 */
export function teamStats(state, teamId) {
  const bought = state.players.filter((p) => p.status === 'sold' && p.soldTo === teamId);
  const spent = sum(bought.map((p) => p.price));
  const purse = purseOf(state) - spent;
  const perTeam = perTeamOf(state);
  const toBuy = sum(perTeam);
  const slots = toBuy - bought.length;
  // Base price of every open slot, round by round.
  const names = roundNames(perTeam.length);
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
  const perTeam = perTeamOf(state);
  return perTeam[roundNames(perTeam.length).findIndex((r) => catKey(r) === catKey(round))] ?? 1;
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
    purse: RULES.PURSE,
    basePrices: DEFAULT_PER_TEAM.map(() => RULES.BASE_PRICE),
    roundIndex: 0,
    currentPlayerId: null,
    bidding: false,
    bid: null, // { amount, teamId }
    selectedTeamId: null,
    lastAction: null,
  };
}

/** Build the auction state from imported data. */
export function createAuction({ teams, players, perTeam = DEFAULT_PER_TEAM, purse = RULES.PURSE, basePrices = perTeam.map(() => RULES.BASE_PRICE) }) {
  const rounds = roundNames(perTeam.length);
  // Any unusual round names from the file are added at the end so no player is lost.
  for (const p of players) if (p.round && !rounds.includes(p.round)) rounds.push(p.round);
  return {
    ...initialState(),
    phase: 'auction',
    rounds,
    perTeam,
    purse,
    basePrices,
    teams: teams.map((t, i) => ({ id: `t${i}`, name: t.name, mentor: t.mentor || '' })),
    players: players.map((p, i) => ({
      id: `p${i}`,
      name: p.name,
      category: p.category || '',
      followUp: p.followUp || '',
      round: p.round || '',
      pool: p.round || '',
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
export const teamName = (s, id) => s.teams.find((t) => t.id === id)?.name || '';

/**
 * Apply one action. Returns { state, error }. When error is set, state is unchanged.
 */
export function applyAction(state, action) {
  const fail = (error) => ({ state, error });
  const ok = (next, lastAction) => ({ state: { ...next, lastAction: lastAction ?? next.lastAction }, error: null });
  const player = currentPlayer(state);
  const base = basePriceOf(state, player?.round);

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
      const amount = nextBid(state.bid?.amount ?? null, base);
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
      if (amount < base || !isValidBidAmount(amount, base)) return fail('Invalid bid amount.');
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
      if (!isValidBidAmount(amount, base))
        return fail(`${amount} is not a valid price. Start at ${base} and use steps of 100 below 2,000, 250 below 5,000, then 500.`);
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
      return ok({ ...base, roundIndex: state.roundIndex + 1 }, `Moved to ${state.rounds[state.roundIndex + 1]}`);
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
export const UNDOABLE = new Set(['NEXT_PLAYER', 'START_BIDDING', 'BID', 'SOLD', 'SELL', 'UNSOLD', 'NEXT_ROUND', 'REAUCTION_UNSOLD']);
