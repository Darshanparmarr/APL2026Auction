// Admin setup before the auction: wallet, base prices, teams, rounds, players per round and the player list.
import { DEFAULT_PER_TEAM, RULES, roundNames, sum } from './auction.js';
import { pts } from './theme.js';

const SETUP_KEY = 'apl-auction-setup';

/** [min, max]. squad = players one team buys in all rounds together. */
export const LIMITS = { teams: [2, 12], rounds: [2, 15], squad: 15, purse: [1, 1000000] };

const basePrices = (perTeam) => perTeam.map(() => RULES.BASE_PRICE);

/**
 * { teamCount, perTeam, purse, basePrices, teams: [{ name, mentor }], players, warnings, fileName }
 * perTeam = players each team buys in every round, so a round has teamCount × perTeam[i] players.
 * basePrices = base price of every round.
 * players = null means the built-in list. `teams` may be longer than teamCount, so names
 * are not lost when the admin lowers the number and raises it again.
 */
export function defaultSetup(data) {
  return { teamCount: data.teams.length, perTeam: DEFAULT_PER_TEAM, purse: RULES.PURSE, basePrices: basePrices(DEFAULT_PER_TEAM), teams: data.teams, players: null, warnings: [], fileName: '' };
}

export function loadSetup() {
  try {
    const s = JSON.parse(localStorage.getItem(SETUP_KEY));
    if (!(s?.teams?.length >= s?.teamCount)) return null;
    // Setups saved by older versions have no players per round, wallet or base prices: use the defaults.
    const perTeam = s.perTeam ?? (s.roundCount ? Array(s.roundCount).fill(1) : null);
    return perTeam && { purse: RULES.PURSE, basePrices: basePrices(perTeam), ...s, perTeam };
  } catch { return null; }
}

export function saveSetup(setup) {
  if (setup) localStorage.setItem(SETUP_KEY, JSON.stringify(setup));
  else localStorage.removeItem(SETUP_KEY);
}

/** Adds empty teams until there are at least `count`. */
export function resizeTeams(teams, count) {
  return [...teams, ...Array.from({ length: Math.max(0, count - teams.length) }, () => ({ name: '', mentor: '' }))];
}

export function teamNameProblems(teams) {
  const problems = [];
  const names = teams.map((t) => t.name.trim().toLowerCase());
  if (names.some((n) => !n)) problems.push('Every team needs a name.');
  const filled = names.filter(Boolean);
  if (new Set(filled).size !== filled.length) problems.push('Team names must be different.');
  return problems;
}

/** problems stop the auction from starting; warnings do not. */
export function checkSetup({ teams, players, perTeam, purse = RULES.PURSE, basePrices: bases = basePrices(perTeam) }) {
  const problems = teamNameProblems(teams);
  const warnings = [];
  if (teams.some((t) => !t.mentor.trim())) problems.push('Every team needs a mentor name.');
  const [min, max] = LIMITS.purse;
  const needed = sum(perTeam.map((n, i) => n * bases[i]));
  if (!(purse >= min && purse <= max)) problems.push(`The wallet must be between ${pts(min)} and ${pts(max)} points.`);
  else if (bases.some((b) => !(b >= 1))) problems.push('Every round needs a base price.');
  else if (purse < needed) problems.push(`The wallet is too small: a team needs at least ${pts(needed)} points to buy its whole squad at base price.`);
  if (!players.length) return { problems: [...problems, 'The player list is empty.'], warnings };

  const rounds = roundNames(perTeam.length);
  const other = [...new Set(players.map((p) => p.round).filter((r) => !rounds.includes(r)))];
  if (other.length) problems.push(`The player list has rounds that are not in this auction: ${other.join(', ')}.`);
  // Each team buys a fixed number per round, so extra players could never be sold.
  const counts = rounds.map((r, i) => ({ r, has: players.filter((p) => p.round === r).length, needs: teams.length * perTeam[i] }));
  const list = (items) => items.map(({ r, has, needs }) => `${r} (${has} of ${needs})`).join(', ');
  const over = counts.filter((c) => c.has > c.needs);
  const under = counts.filter((c) => c.has < c.needs);
  if (over.length) problems.push(`Too many players in the list for: ${list(over)}.`);
  if (under.length) warnings.push(`Not enough players in the list for: ${list(under)}. Some squads will be incomplete.`);
  return { problems, warnings };
}

/** Put an uploaded list into the setup. Returns { setup } or { error }. */
export function applyUpload(setup, parsed, fileName) {
  if (!parsed.players.length) return { error: `No players found in ${fileName}. Fill in the Player Name column and upload it again.` };
  const named = parsed.teams.filter((t) => t.name);
  if (named.length && named.length !== setup.teamCount)
    return { error: `${fileName} has ${named.length} teams, but the number of teams here is ${setup.teamCount}. Make them the same and upload it again.` };
  const mentorOf = (name) => setup.teams.find((t) => t.name.trim().toLowerCase() === name.toLowerCase())?.mentor || '';
  const teams = named.length ? named.map((t) => ({ name: t.name, mentor: t.mentor || mentorOf(t.name) })) : setup.teams;
  return { setup: { ...setup, teams, players: parsed.players, warnings: parsed.warnings, fileName } };
}
