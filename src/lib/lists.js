// Search, sort and filter for long team and player lists. No React here, so it can be tested with plain Node.
import { buyBlock, teamName, teamStats } from './auction.js';

const has = (text, query) => String(text || '').toLowerCase().includes(query);
const clean = (query) => query.trim().toLowerCase();
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { numeric: true });

const TEAM_SORTS = {
  name: () => byName,
  purse: (st) => (a, b) => st(b).purse - st(a).purse,
  maxBid: (st) => (a, b) => st(b).maxBid - st(a).maxBid,
  spent: (st) => (a, b) => st(b).spent - st(a).spent,
  slots: (st) => (a, b) => st(b).slots - st(a).slots,
};

/** Teams matching the search (team, mentor or a bought player), sorted. Unknown sort = the admin's order. */
export function listTeams(state, { query = '', sort = '' } = {}) {
  const q = clean(query);
  const st = (t) => teamStats(state, t.id);
  const teams = state.teams.filter((t) => !q || has(t.name, q) || has(t.mentor, q) || st(t).bought.some((p) => has(p.name, q)));
  return TEAM_SORTS[sort] ? teams.sort(TEAM_SORTS[sort](st)) : teams;
}

/** Teams for the auctioneer's buttons: who can buy `player`, and who cannot. Searches team names and mentors only. */
export function splitBuyers(state, player, query = '') {
  const q = clean(query);
  const open = [];
  const blocked = [];
  for (const t of state.teams)
    if (!q || has(t.name, q) || has(t.mentor, q)) (buyBlock(state, t.id, player) ? blocked : open).push(t);
  return { open, blocked };
}

/**
 * Players matching the search and filters. They are listed by round and then by name, so the page
 * never gives away the order in which players will be called.
 */
export function listPlayers(state, { query = '', status = '', round = '', teamId = '', sort = '' } = {}) {
  const q = clean(query);
  const roundAt = new Map(state.rounds.map((r, i) => [r, i]));
  return state.players
    .filter((p) => (!status || p.status === status) && (!round || p.round === round) && (!teamId || p.soldTo === teamId)
      && (!q || has(p.name, q) || has(p.category, q) || has(p.followUp, q) || has(teamName(state, p.soldTo), q)))
    .sort((a, b) => (sort === 'price' && b.price - a.price) || (sort !== 'name' && (roundAt.get(a.round) ?? 99) - (roundAt.get(b.round) ?? 99)) || byName(a, b));
}

/** Pasted text → teams. One team per line: "Team, Mentor", or two columns copied from Excel. */
export function parseTeamList(text) {
  return text.split(/\r?\n/).map((line) => {
    const [name = '', ...rest] = line.split(line.includes('\t') ? '\t' : ',').map((s) => s.replace(/\s+/g, ' ').trim());
    return { name: name.slice(0, 40), mentor: (rest[0] || '').slice(0, 40) };
  }).filter((t) => t.name);
}

/** "A, B, C and 12 more" */
export function shortList(items, max = 3) {
  return items.length > max + 1 ? `${items.slice(0, max).join(', ')} and ${items.length - max} more` : items.join(', ');
}
