// Admin setup before the auction: name, bid steps, player order, wallet, base prices, teams, rounds, players per round and the player list.
import { DEFAULT_PER_TEAM, RULES, UNSOLD_ROUND, roundNames, sum } from './auction.js';
import { pts } from './theme.js';

const SETUP_KEY = 'apl-auction-setup';

/** [min, max]. squad = players one team buys in all rounds together. */
export const LIMITS = { teams: [2, 100], rounds: [2, 25], squad: 25, purse: [1, 1000000] };

const basePrices = (perTeam) => perTeam.map(() => RULES.BASE_PRICE);

const SETTINGS = { name: RULES.NAME, year: RULES.YEAR, bids: RULES.BIDS, shuffle: false, purse: RULES.PURSE };

/**
 * { name, year, bids, shuffle, teamCount, perTeam, purse, basePrices, teams: [{ name, mentor }], players, warnings, fileName }
 * perTeam = players each team buys in every round, so a round has teamCount × perTeam[i] players.
 * roundNames = the admin's own names. Players keep the standard names (Captain Round, Round 1 …) until the start.
 * basePrices = base price of every round.
 * players = null (setups saved by older versions) means the built-in list. `teams` may be longer than teamCount, so names
 * are not lost when the admin lowers the number and raises it again.
 *
 * Every new auction starts blank: no team names, mentors or players.
 */
export function blankSetup() {
  return { ...defaultSetup({ teams: resizeTeams([], 5), players: [], warnings: [] }), fileName: '' };
}

/** The original APL teams and players, from the Excel file built into the website. */
export function defaultSetup(data) {
  return { ...SETTINGS, teamCount: data.teams.length, perTeam: DEFAULT_PER_TEAM, roundNames: roundNames(DEFAULT_PER_TEAM.length), basePrices: basePrices(DEFAULT_PER_TEAM), teams: data.teams, players: data.players, warnings: data.warnings, fileName: 'original APL list' };
}

export function loadSetup() {
  try {
    const s = JSON.parse(localStorage.getItem(SETUP_KEY));
    if (!(s?.teams?.length >= s?.teamCount)) return null;
    // Setups saved by older versions miss the newer settings: use the defaults.
    const perTeam = s.perTeam ?? (s.roundCount ? Array(s.roundCount).fill(1) : null);
    return perTeam && { ...SETTINGS, basePrices: basePrices(perTeam), roundNames: roundNames(perTeam.length), ...s, perTeam };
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
export function checkSetup({ teams, players, perTeam, purse = RULES.PURSE, basePrices: bases = basePrices(perTeam), bids = RULES.BIDS, name = RULES.NAME, names = roundNames(perTeam.length) }) {
  const problems = teamNameProblems(teams);
  const warnings = [];
  if (teams.some((t) => !t.mentor.trim())) problems.push('Every team needs a mentor name.');
  if (!name.trim()) problems.push('The auction needs a name.');
  if (bids.steps.some((n) => !(n >= 1))) problems.push('Every bid step must be at least 1.');
  if (!(bids.limits[0] >= 1 && bids.limits[1] > bids.limits[0])) problems.push('The second bid step must end at a higher price than the first.');
  const keys = names.map((n) => n.trim().toLowerCase());
  if (keys.some((k) => !k)) problems.push('Every round needs a name.');
  if (new Set(keys.filter(Boolean)).size !== keys.filter(Boolean).length) problems.push('Round names must be different.');
  if (keys.includes(UNSOLD_ROUND.toLowerCase())) problems.push(`"${UNSOLD_ROUND}" is used for the re-auction. Choose another round name.`);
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
  const counts = rounds.map((r, i) => ({ r: names[i], has: players.filter((p) => p.round === r).length, needs: teams.length * perTeam[i] }));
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
