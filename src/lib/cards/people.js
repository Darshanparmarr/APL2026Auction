// Everyone who can make a card: from the live auction, or from the fixed squads before it starts.
// No React or canvas here, so it can be tested with plain Node.
import { RULES, roundNamesOf, titleOf } from '../auction.js';
import { EXTRAS, SQUADS } from '../squads.js';
import { colorAt, pts } from '../theme.js';

/** League name on the cards when the admin has not given the auction its own name. */
export const LEAGUE = { name: 'Atmiya Premier League', season: 'Season 10' };

const ORDER = { Captain: 0, Mentor: 1, Player: 2 };
const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

function teamPeople({ team, color, members, league }) {
  const list = [...members].sort((a, b) => ORDER[a.role] - ORDER[b.role]);
  return list.map((p) => ({
    ...p, team, color, league,
    key: `${team}|${p.name}`.toLowerCase(),
    mates: list.filter((x) => x !== p).map(({ name, role }) => ({ name, role })),
  }));
}

export function leagueOf(state) {
  const { name, year } = titleOf(state || {});
  return !state || name === RULES.NAME ? LEAGUE : { name, season: year && (/^\d{4}$/.test(year) ? year : `Season ${year}`.replace(/^Season season/i, 'Season')) };
}

/** [{ key, name, role, team, color, price, league, mates }] in alphabetical order. price is null when it is not known. */
export function peopleOf(state) {
  if (!state || state.phase === 'import') {
    const teams = SQUADS.flatMap((s, i) => teamPeople({
      team: s.team, color: colorAt(i), league: LEAGUE,
      members: [
        { name: s.captain, role: 'Captain', price: null },
        { name: s.mentor, role: 'Mentor', price: null },
        ...s.players.map((name) => ({ name, role: 'Player', price: null })),
      ],
    }));
    const extras = EXTRAS.map((name) => ({ key: `|${name}`.toLowerCase(), name, role: 'Extra player', price: null, team: '', color: '#263A80', league: LEAGUE, mates: [] }));
    return [...teams, ...extras].sort(byName);
  }
  const league = leagueOf(state);
  const captainRound = roundNamesOf(state).find((r) => /captain/i.test(r));
  return state.teams.flatMap((t, i) => teamPeople({
    team: t.name, color: colorAt(i), league,
    members: [
      ...(t.mentor ? [{ name: t.mentor, role: 'Mentor', price: null }] : []),
      ...state.players.filter((p) => p.status === 'sold' && p.soldTo === t.id)
        .map((p) => ({ name: p.name, role: p.round === captainRound ? 'Captain' : 'Player', price: p.price })),
    ],
  })).sort(byName);
}

/** People whose name or team contains every typed word. */
export function findPeople(people, query) {
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  return people.filter((p) => words.every((w) => `${p.name} ${p.team}`.toLowerCase().includes(w)));
}

/** The words the designs need. */
export function wordsOf(person) {
  const sold = person.price != null;
  const role = person.role.toLowerCase();
  const team = person.team || person.league.name;
  const season = person.league.season;
  const plain = !sold && person.role === 'Player' && season; // "Playing as Player" says nothing
  return {
    team,
    league: [person.league.name, person.league.season].filter(Boolean).join(' · '),
    stamp: sold ? 'Sold!' : person.role === 'Player' ? 'Selected!' : person.role === 'Extra player' ? 'Ready!' : `${person.role}!`,
    label: sold ? 'Sold for' : plain ? 'Ready for' : person.role === 'Mentor' ? 'Guiding the team as' : 'Playing as',
    value: sold ? `${pts(person.price)} points` : plain ? (/^\d/.test(season) ? `Season ${season}` : season) : person.role,
    headline: sold ? `${person.name} sold to ${team}`
      : person.role === 'Captain' ? `${person.name} to lead ${team}`
      : person.role === 'Mentor' ? `${person.name} to guide ${team}`
      : `${person.name} joins ${person.team ? team : 'the league'}`,
    story: sold ? `The bidding is over. ${person.name} goes to ${team} for ${pts(person.price)} points and will play in the ${person.league.name}.`
      : person.team ? `The squads are final. ${person.name} will be with ${team} as ${role} in the ${person.league.name}.`
      : `${person.name} is ready to play as an extra player in the ${person.league.name}.`,
  };
}
