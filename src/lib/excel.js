import * as XLSX from 'xlsx';
import { roundNames, sum, teamStats, titleOf } from './auction.js';

const clean = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
/** Without the characters Windows does not allow in file names. */
export const safeFileName = (v) => clean(v).replace(/[\\/:*?"<>|]/g, '').trim() || 'Auction';
const key = (v) => clean(v).toLowerCase().replace(/[^a-z0-9]/g, '');

/** Turn "captain", "R1", "Round-2", 3 ... into the standard round names. */
export function normalizeRound(v) {
  const k = key(v);
  if (!k) return '';
  if (k.includes('captain') || k === 'c' || k === 'cr' || k === 'round0' || k === '0') return 'Captain Round';
  const m = k.match(/(\d+)/);
  if (m) return `Round ${Number(m[1])}`;
  return clean(v);
}

const isRoundLabel = (v) => /^(captain(\s*round)?|round\s*[-:]?\s*\d+|r\s*\d+)$/i.test(clean(v));
const isMentorWord = (v) => /mentor|retain/i.test(clean(v));

/**
 * Shrink the sheet's range to the cells that exist. Excel often saves a range of a million empty rows
 * (when a whole column was formatted), which would freeze the page for seconds.
 */
function trimRange(ws) {
  const cells = Object.keys(ws).filter((k) => k[0] !== '!').map(XLSX.utils.decode_cell);
  if (!cells.length) return ws;
  const end = cells.reduce((m, c) => ({ r: Math.max(m.r, c.r), c: Math.max(m.c, c.c) }), { r: 0, c: 0 });
  return { ...ws, '!ref': XLSX.utils.encode_range({ s: { r: 0, c: 0 }, e: end }) };
}

/** Work out which column holds what, from a header row. */
function mapColumns(row) {
  const cols = {};
  row.forEach((cell, i) => {
    const k = key(cell);
    if (!k) return;
    if (k.includes('follow')) cols.followUp ??= i;
    else if (k.includes('mentor') || k.includes('retain')) cols.mentor ??= i;
    else if (k.includes('team') || k.includes('franchise')) cols.team ??= i;
    else if (k.includes('round')) cols.round ??= i;
    else if (k.includes('categ') || k === 'role' || k === 'type' || k === 'grade' || k === 'skill') cols.category ??= i;
    else if (k.includes('player') || k === 'name' || k === 'playername' || k === 'fullname') cols.name ??= i;
  });
  return cols;
}

function findHeader(rows) {
  let best = { index: -1, cols: {}, score: 0 };
  rows.slice(0, 15).forEach((row, index) => {
    const cols = mapColumns(row);
    const score = Object.keys(cols).length;
    if (score > best.score) best = { index, cols, score };
  });
  return best;
}

/**
 * Read the workbook and return { teams:[{name,mentor}], players:[{name,category,followUp,round}], warnings:[] }.
 * `names` are the admin's own round names; players always come back with the standard names
 * (Captain Round, Round 1 …), so a round can be renamed without touching the players.
 * Works with a players sheet plus (optionally) a separate teams/mentors sheet.
 */
export function parseWorkbook(arrayBuffer, names = []) {
  const standard = roundNames(names.length || 1);
  const ownName = (v) => names.findIndex((n) => clean(n) && clean(n).toLowerCase() === clean(v).toLowerCase());
  const toRound = (v) => standard[ownName(v)] ?? normalizeRound(v);
  const isLabel = (v) => ownName(v) >= 0 || isRoundLabel(v);
  const wb = XLSX.read(arrayBuffer, { type: 'array' });
  const teams = new Map(); // name -> {name, mentor}
  const players = [];
  const looseMentors = []; // mentors without a team
  const warnings = [];

  const addTeam = (name, mentor) => {
    name = clean(name);
    if (!name) return;
    const t = teams.get(name.toLowerCase()) || { name, mentor: '' };
    if (mentor && !t.mentor) t.mentor = clean(mentor);
    teams.set(name.toLowerCase(), t);
  };

  for (const sheetName of wb.SheetNames) {
    const rows = XLSX.utils
      .sheet_to_json(trimRange(wb.Sheets[sheetName]), { header: 1, defval: '', blankrows: false })
      .map((r) => r.map(clean));
    if (!rows.length) continue;
    const { index, cols } = findHeader(rows);
    if (index < 0) continue;
    const body = rows.slice(index + 1);
    const sheetRound = isLabel(sheetName) ? toRound(sheetName) : '';
    const sheetIsTeams = /team|mentor|franchise/i.test(sheetName);

    // A sheet listing teams (Team + Mentor, no player names, or explicitly a teams sheet).
    if (cols.team !== undefined && (cols.name === undefined || (sheetIsTeams && cols.mentor !== undefined))) {
      for (const r of body) addTeam(r[cols.team], cols.mentor !== undefined ? r[cols.mentor] : cols.name !== undefined ? r[cols.name] : '');
      continue;
    }
    // A mentors-only sheet (Mentor column, no team column): remember names for pairing.
    if (cols.name === undefined && cols.mentor !== undefined) {
      for (const r of body) if (r[cols.mentor]) looseMentors.push(r[cols.mentor]);
      continue;
    }
    if (cols.name === undefined) continue;

    let sectionRound = '';
    for (const r of body) {
      const filled = r.filter(Boolean);
      // Section header rows like "ROUND 1" inside the sheet.
      if (filled.length === 1 && isLabel(filled[0])) {
        sectionRound = toRound(filled[0]);
        continue;
      }
      const name = r[cols.name];
      if (!name || /^(total\b.*|sr\.?\s*no\.?|s\.?\s*no\.?)$/i.test(name)) continue;
      const category = cols.category !== undefined ? r[cols.category] : '';
      const roundRaw = cols.round !== undefined ? r[cols.round] : '';
      const team = cols.team !== undefined ? r[cols.team] : '';
      const mentorCell = cols.mentor !== undefined ? r[cols.mentor] : '';

      // Retained mentors: marked by category/round, or a mentor column with a yes/team value.
      const mentorFlag = isMentorWord(category) || isMentorWord(roundRaw) || /^(yes|y|true|retained|mentor)$/i.test(mentorCell);
      if (mentorFlag) {
        if (team) addTeam(team, name);
        else looseMentors.push(name);
        continue;
      }
      // A players sheet that also carries a "Team" + "Mentor" pair on the same row.
      if (team && mentorCell && cols.mentor !== undefined) addTeam(team, mentorCell);

      players.push({
        name,
        category,
        followUp: cols.followUp !== undefined ? r[cols.followUp] : '',
        round: toRound(roundRaw) || sectionRound || sheetRound,
      });
    }
  }

  // Pair mentors without a team to teams without a mentor, in order.
  const teamList = [...teams.values()];
  const needMentor = teamList.filter((t) => !t.mentor);
  needMentor.forEach((t, i) => { if (looseMentors[i]) t.mentor = looseMentors[i]; });
  // Mentors listed but no teams at all: create placeholders so the auctioneer can type names.
  if (!teamList.length) looseMentors.forEach((m, i) => teamList.push({ name: '', mentor: m }));

  // Remove duplicate player names (same player listed twice).
  const seen = new Set();
  const unique = [];
  for (const p of players) {
    const k = p.name.toLowerCase();
    if (seen.has(k)) { warnings.push(`Duplicate player "${p.name}" ignored.`); continue; }
    seen.add(k);
    unique.push(p);
  }

  const noRound = unique.filter((p) => !p.round);
  if (noRound.length) warnings.push(`${noRound.length} player(s) have no round in the Excel file.`);
  noRound.forEach((p) => { p.round = 'Other Players'; });

  return { teams: teamList, players: unique, warnings };
}

/**
 * Blank player list for the admin's setup: one row per player needed in every round, with the round
 * already filled in, plus the teams. parseWorkbook reads it back once the names are typed in.
 */
export function buildTemplate({ teams, perTeam, names = roundNames(perTeam.length) }) {
  const rows = names.flatMap((round, i) => Array(teams.length * perTeam[i]).fill(round)).map((round, i) => (
    { 'Sr No': i + 1, 'Player Name': '', Category: '', 'Follow Up Name': '', 'Auction Round': round }
  ));
  const wb = XLSX.utils.book_new();
  const players = sheet(rows);
  players['!cols'] = [6, 32, 18, 28, 16].map((wch) => ({ wch }));
  XLSX.utils.book_append_sheet(wb, players, 'Players');
  const teamSheet = sheet(teams.map((t) => ({ 'Team Name': t.name, 'Retained Mentor': t.mentor })));
  teamSheet['!cols'] = [{ wch: 32 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(wb, teamSheet, 'Teams');
  return wb;
}

export function downloadTemplate(setup) {
  XLSX.writeFile(buildTemplate(setup), `APL Player List - ${setup.teams.length} teams, ${setup.perTeam.length} rounds, ${setup.teams.length * sum(setup.perTeam)} players.xlsx`);
}

/** Build and download the final results workbook. */
export function exportResults(state, fileName = `${safeFileName(titleOf(state).full)} - Final Results.xlsx`) {
  const wb = XLSX.utils.book_new();
  const roundOf = (p) => p.round + (p.pool !== p.round ? ' (re-auction)' : '');

  // 1. All squads in one sheet.
  const squads = [];
  for (const t of state.teams) {
    const st = teamStats(state, t.id);
    squads.push({ Team: t.name, Role: 'Mentor (retained)', Player: t.mentor, Category: 'Mentor', Round: '-', 'Sold Price': 0 });
    st.bought.forEach((p) =>
      squads.push({ Team: t.name, Role: 'Purchased', Player: p.name, Category: p.category, Round: roundOf(p), 'Sold Price': p.price }),
    );
    squads.push({});
  }
  XLSX.utils.book_append_sheet(wb, sheet(squads), 'Team Squads');

  // 2. Purse summary.
  const summary = state.teams.map((t) => {
    const st = teamStats(state, t.id);
    return {
      Team: t.name,
      Mentor: t.mentor,
      'Players Purchased': st.bought.length,
      'Squad Size (incl. mentor)': st.bought.length + 1,
      'Total Spent': st.spent,
      'Remaining Purse': st.purse,
      Status: st.slots === 0 ? 'Complete' : `Incomplete (${st.slots} slot(s) empty)`,
    };
  });
  XLSX.utils.book_append_sheet(wb, sheet(summary), 'Purse Summary');

  // 3. Unsold / not auctioned.
  const unsold = state.players
    .filter((p) => p.status !== 'sold')
    .map((p) => ({ Player: p.name, Category: p.category, Round: p.round, Status: p.status === 'unsold' ? 'Unsold' : 'Not auctioned' }));
  XLSX.utils.book_append_sheet(wb, sheet(unsold.length ? unsold : [{ Player: 'No unsold players' }]), 'Unsold Players');

  // 4. Complete player list.
  const all = state.players.map((p) => ({
    Player: p.name, Category: p.category, 'Follow-up': p.followUp, Round: roundOf(p),
    Status: p.status.toUpperCase(), Team: p.soldTo ? state.teams.find((t) => t.id === p.soldTo)?.name : '',
    'Sold Price': p.status === 'sold' ? p.price : '',
  }));
  XLSX.utils.book_append_sheet(wb, sheet(all), 'All Players');

  // 5. One sheet per team.
  const used = new Set(['Team Squads', 'Purse Summary', 'Unsold Players', 'All Players']);
  state.teams.forEach((t, i) => {
    const st = teamStats(state, t.id);
    const rows = [
      { '#': 'M', Player: t.mentor, Category: 'Mentor (retained)', Round: '-', 'Sold Price': 0 },
      ...st.bought.map((p, j) => ({ '#': j + 1, Player: p.name, Category: p.category, Round: roundOf(p), 'Sold Price': p.price })),
      {},
      { Player: 'Total Spent', 'Sold Price': st.spent },
      { Player: 'Remaining Purse', 'Sold Price': st.purse },
    ];
    let name = (t.name || `Team ${i + 1}`).replace(/[\\/?*[\]:]/g, '').slice(0, 31) || `Team ${i + 1}`;
    while (used.has(name)) name = `${name.slice(0, 28)} ${i + 1}`;
    used.add(name);
    XLSX.utils.book_append_sheet(wb, sheet(rows), name);
  });

  XLSX.writeFile(wb, fileName);
  return wb;
}

function sheet(rows) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const headers = Object.keys(rows.find((r) => Object.keys(r).length) || {});
  ws['!cols'] = headers.map((h) => ({ wch: Math.max(h.length, ...rows.map((r) => String(r[h] ?? '').length)) + 2 }));
  return ws;
}
