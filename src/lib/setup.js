// Admin setup before the auction: number of teams and rounds, team names and the player list.
import { RULES, roundNames } from './auction.js';

const SETUP_KEY = 'apl-auction-setup';

/** [min, max]. 15 rounds still leaves every team 3,000 to spend on its first player. */
export const LIMITS = { teams: [2, 12], rounds: [2, 15] };

/**
 * { teamCount, roundCount, teams: [{ name, mentor }], players, warnings, fileName }
 * players = null means the built-in list. `teams` may be longer than teamCount, so names
 * are not lost when the admin lowers the number and raises it again.
 */
export function defaultSetup(data) {
  return { teamCount: data.teams.length, roundCount: RULES.PLAYERS_TO_BUY, teams: data.teams, players: null, warnings: [], fileName: '' };
}

export function loadSetup() {
  try {
    const s = JSON.parse(localStorage.getItem(SETUP_KEY));
    return s?.teams?.length >= s?.teamCount && s.roundCount ? s : null;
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
export function checkSetup({ teams, players, roundCount }) {
  const problems = teamNameProblems(teams);
  const warnings = [];
  if (teams.some((t) => !t.mentor.trim())) problems.push('Every team needs a mentor name.');
  if (!players.length) return { problems: [...problems, 'The player list is empty.'], warnings };

  const rounds = roundNames(roundCount);
  const other = [...new Set(players.map((p) => p.round).filter((r) => !rounds.includes(r)))];
  if (other.length) problems.push(`The player list has rounds that are not in this auction: ${other.join(', ')}.`);
  // Each team buys one player per round, so extra players could never be sold.
  const count = (r) => players.filter((p) => p.round === r).length;
  const over = rounds.filter((r) => count(r) > teams.length);
  const under = rounds.filter((r) => count(r) < teams.length);
  if (over.length) problems.push(`There are more than ${teams.length} players in: ${over.join(', ')}.`);
  if (under.length) warnings.push(`There are fewer than ${teams.length} players in: ${under.join(', ')}. Some squads will be incomplete.`);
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
