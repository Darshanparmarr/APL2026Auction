// Pure auction logic. No React here, so it can be tested with plain Node.

export const RULES = {
  PURSE: 10000,
  PLAYERS_TO_BUY: 7, // default; the admin sets the real number (one player per round) on the setup screen
  BASE_PRICE: 500,
  LAST_PLAYER_PRICE: 1000, // last player of a round: only one team can buy, fixed at double base price
};

/** Names of `count` rounds: Captain Round, Round 1, Round 2 … */
export const roundNames = (count) => ['Captain Round', ...Array.from({ length: count - 1 }, (_, i) => `Round ${i + 1}`)];

export const ROUND_ORDER = roundNames(RULES.PLAYERS_TO_BUY);

/** Players every team buys in this auction (auctions saved before this was configurable use the default). */
export const playersToBuy = (state) => state.playersToBuy ?? RULES.PLAYERS_TO_BUY;

export const UNSOLD_ROUND = 'Unsold Round';

/** Next valid bid after `amount` (null = no bid yet → base price). */
export function nextBid(amount) {
  if (amount == null) return RULES.BASE_PRICE;
  if (amount < 2000) return amount + 100;
  if (amount < 5000) return amount + 250;
  return amount + 500;
}

/** True if `amount` sits on the official bid ladder. */
export function isValidBidAmount(amount) {
  let a = RULES.BASE_PRICE;
  while (a < amount) a = nextBid(a);
  return a === amount;
}

export function teamStats(state, teamId) {
  const bought = state.players.filter((p) => p.status === 'sold' && p.soldTo === teamId);
  const spent = bought.reduce((s, p) => s + p.price, 0);
  const purse = RULES.PURSE - spent;
  const toBuy = playersToBuy(state);
  const slots = toBuy - bought.length;
  const maxBid = slots > 0 ? purse - (slots - 1) * RULES.BASE_PRICE : 0;
  return { bought, spent, purse, toBuy, slots, maxBid };
}

const catKey = (c) => String(c || '').trim().toLowerCase();

/** A team may buy only ONE player per auction round (by the player's round in the Excel). */
export function roundConflict(state, teamId, player) {
  if (!player || !catKey(player.round)) return null;
  return (
    state.players.find(
      (p) => p.status === 'sold' && p.soldTo === teamId && p.id !== player.id && catKey(p.round) === catKey(player.round),
    ) || null
  );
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
  if (r) return { label: `HAS ${player.round.toUpperCase()}: ${r.name}`, message: `${team.name} already bought a player in ${player.round} (${r.name}).` };
  return null;
}

/** Teams that are still allowed to buy this player. */
export function eligibleTeams(state, player) {
  return player ? state.teams.filter((t) => !buyBlock(state, t.id, player)) : [];
}

/** Largest valid ladder price that is <= amount (0 if below base price). */
function ladderFloor(amount) {
  if (amount < RULES.BASE_PRICE) return 0;
  let a = RULES.BASE_PRICE;
  while (nextBid(a) <= amount) a = nextBid(a);
  return a;
}

/**
 * Last player of a round: when only ONE team may still buy, there is no bidding and the
 * price is fixed at double the base price (1,000). If that team cannot keep its 500-per-slot
 * reserve at 1,000, it pays the most it is allowed. Returns { teamId, price } or null.
 */
export function fixedSale(state, player) {
  if (!player || player.status !== 'pending') return null;
  const teams = eligibleTeams(state, player);
  if (teams.length !== 1) return null;
  const { maxBid } = teamStats(state, teams[0].id);
  return { teamId: teams[0].id, price: ladderFloor(Math.min(RULES.LAST_PLAYER_PRICE, maxBid)) };
}

export function initialState() {
  return {
    phase: 'import', // import | auction | results
    teams: [],
    players: [],
    rounds: [...ROUND_ORDER],
    playersToBuy: RULES.PLAYERS_TO_BUY,
    roundIndex: 0,
    currentPlayerId: null,
    bidding: false,
    bid: null, // { amount, teamId }
    selectedTeamId: null,
    lastAction: null,
  };
}

/** Build the auction state from imported data. */
export function createAuction({ teams, players, roundCount = RULES.PLAYERS_TO_BUY }) {
  const rounds = roundNames(roundCount);
  // Any unusual round names from the file are added at the end so no player is lost.
  for (const p of players) if (p.round && !rounds.includes(p.round)) rounds.push(p.round);
  return {
    ...initialState(),
    phase: 'auction',
    rounds,
    playersToBuy: roundCount,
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
      const amount = nextBid(state.bid?.amount ?? null);
      if (amount < RULES.BASE_PRICE) return fail('Bid is below base price.');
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
      if (amount < RULES.BASE_PRICE || !isValidBidAmount(amount)) return fail('Invalid bid amount.');
      if (stats.slots <= 0) return fail(`${team.name} squad is already full.`);
      const block = buyBlock(state, teamId, player);
      if (block) return fail(block.message);
      if (amount > stats.maxBid) return fail(`${team.name} cannot afford ${amount}.`);
      if (stats.spent + amount > RULES.PURSE) return fail(`${team.name} would exceed ${RULES.PURSE} points.`);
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
      if (amount < RULES.BASE_PRICE) return fail(`Price cannot be below base price ${RULES.BASE_PRICE}.`);
      const fixed = fixedSale(state, player);
      if (fixed && amount !== fixed.price)
        return fail(`Last player of the round: fixed price is ${fixed.price}.`);
      if (!isValidBidAmount(amount))
        return fail(`${amount} is not a valid price. Use steps of 100 up to 1,900, 250 up to 4,750, then 500.`);
      const stats = teamStats(state, team.id);
      if (stats.slots <= 0) return fail(`${team.name} squad is already full.`);
      const block = buyBlock(state, team.id, player);
      if (block) return fail(block.message);
      if (amount > stats.maxBid) return fail(`${team.name} can pay at most ${stats.maxBid}.`);
      if (stats.spent + amount > RULES.PURSE) return fail(`${team.name} would exceed ${RULES.PURSE} points.`);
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
