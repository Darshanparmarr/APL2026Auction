// Run with: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as XLSX from 'xlsx';
import {
  lotOf, roundUntouched, roundsLeft,
  applyAction, basePriceOf, highlightsOf, ladderFloor, shuffleRounds, titleOf, buyBlock, roundConflict, createAuction, nextBid, isValidBidAmount, teamStats, currentRound, pendingInRound, RULES,
} from '../src/lib/auction.js';
import { parseWorkbook, exportResults, normalizeRound, buildTemplate } from '../src/lib/excel.js';
import { applyUpload, blankSetup, checkSetup, defaultSetup, resizeTeams } from '../src/lib/setup.js';
import { colorAt } from '../src/lib/theme.js';
import { packHistory, unpackHistory } from '../src/lib/history.js';
import { listPlayers, listTeams, parseTeamList, shortList, splitBuyers } from '../src/lib/lists.js';
import { compareWithLive } from '../src/lib/sync.js';
import { findPeople, peopleOf, wordsOf } from '../src/lib/cards/people.js';
import { buildSampleWorkbook } from '../scripts/make-sample.js';

let passed = 0;
const test = (name, fn) => {
  try { fn(); passed++; console.log('  ✓', name); }
  catch (e) { console.error('  ✗', name, '\n   ', e.message); process.exitCode = 1; }
};

// Small helper that behaves like the app: keeps an undo history.
function session(data) {
  let state = createAuction(data);
  const history = [];
  return {
    get state() { return state; },
    do(type, extra = {}) {
      const r = applyAction(state, { type, ...extra });
      if (r.error) return r.error;
      if (type !== 'SELECT_TEAM') history.push(state);
      state = r.state;
      return null;
    },
    ok(type, extra) { const e = this.do(type, extra); assert.equal(e, null, `${type} failed: ${e}`); },
    undo() { state = history.pop(); },
  };
}

const sampleBuf = buildSampleWorkbook();
const data = parseWorkbook(sampleBuf);
const T = (s, i) => s.state.teams[i].id;

console.log('Bid ladder');
test('increments follow the rules', () => {
  assert.equal(nextBid(null), 500);
  assert.equal(nextBid(500), 600);
  assert.equal(nextBid(1800), 1900);
  assert.equal(nextBid(1900), 2000);
  assert.equal(nextBid(2000), 2250);
  assert.equal(nextBid(4500), 4750);
  assert.equal(nextBid(4750), 5000);
  assert.equal(nextBid(5000), 5500);
});
test('ladder validation', () => {
  assert.ok(isValidBidAmount(500) && isValidBidAmount(1900) && isValidBidAmount(2250) && isValidBidAmount(5500));
  assert.ok(!isValidBidAmount(550) && !isValidBidAmount(2100) && !isValidBidAmount(400) && !isValidBidAmount(5250));
});

console.log('Excel import');
test('sample file parsed', () => {
  assert.equal(data.players.length, 35);
  assert.equal(data.teams.length, 5);
  assert.equal(data.teams[0].name, 'Team Alpha');
  assert.equal(data.teams[0].mentor, 'Mentor 1');
  assert.equal(data.players[0].round, 'Captain Round');
  assert.equal(data.players[34].round, 'Round 6');
  assert.equal(data.players[1].followUp, 'Follow 2');
  assert.deepEqual(data.warnings, []);
});
test('the built-in list loads fast although its sheet claims a million rows', () => {
  const t = Date.now();
  const d = parseWorkbook(fs.readFileSync(new URL('../sample/Sample APL Data 2026.xlsx', import.meta.url)));
  assert.equal(d.players.length, 35);
  assert.equal(d.teams.length, 5);
  assert.ok(Date.now() - t < 1500, `took ${Date.now() - t} ms`);
});
test('round names normalised', () => {
  assert.equal(normalizeRound('captain'), 'Captain Round');
  assert.equal(normalizeRound('R1'), 'Round 1');
  assert.equal(normalizeRound('ROUND - 3'), 'Round 3');
  assert.equal(normalizeRound(6), 'Round 6');
});
test('single-sheet layout with mentors marked in category', () => {
  const rows = [['APL 2026 Player List'], [], ['Name', 'Category', 'Round', 'Team', 'Follow-up']];
  ['A', 'B', 'C', 'D', 'E'].forEach((t, i) => rows.push([`Boss ${i}`, 'Mentor', '', `Team ${t}`, '']));
  rows.push(['ROUND 1']);
  rows.push(['Ravi', 'Batsman', '', '', 'Ravi Jr']);
  rows.push(['Ravi', 'Batsman', '', '', '']); // duplicate
  rows.push(['Mohan', 'Bowler', 'captain', '', '']);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(rows), 'Data');
  const d = parseWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  assert.equal(d.teams.length, 5);
  assert.equal(d.teams[2].mentor, 'Boss 2');
  assert.equal(d.players.length, 2);
  assert.equal(d.players[0].round, 'Round 1');
  assert.equal(d.players[0].followUp, 'Ravi Jr');
  assert.equal(d.players[1].round, 'Captain Round');
  assert.ok(d.warnings.some((w) => w.includes('Duplicate')));
});

console.log('Bidding workflow');
test('full sale updates purse, slots and max bid', () => {
  const s = session(data);
  assert.equal(currentRound(s.state), 'Captain Round');
  s.ok('NEXT_PLAYER');
  assert.equal(s.state.currentPlayerId, 'p0');
  assert.match(s.do('BID'), /START BIDDING/);
  s.ok('START_BIDDING');
  assert.match(s.do('BID'), /Select a team/);
  s.ok('SELECT_TEAM', { teamId: T(s, 0) });
  s.ok('BID');
  assert.deepEqual(s.state.bid, { amount: 500, teamId: T(s, 0) });
  assert.match(s.do('BID'), /already the highest bidder/);
  s.ok('SELECT_TEAM', { teamId: T(s, 1) });
  s.ok('BID');
  assert.equal(s.state.bid.amount, 600);
  s.ok('SOLD');
  const st = teamStats(s.state, T(s, 1));
  assert.equal(st.spent, 600);
  assert.equal(st.purse, 9400);
  assert.equal(st.slots, 6);
  assert.equal(st.maxBid, 9400 - 5 * 500);
  assert.equal(s.state.players[0].status, 'sold');
  assert.match(s.do('SOLD'), /already SOLD/);
  assert.match(s.do('UNSOLD'), /already SOLD/);
});
test('SOLD without bid is refused', () => {
  const s = session(data);
  s.ok('NEXT_PLAYER');
  assert.match(s.do('SOLD'), /No valid bid/);
  s.ok('START_BIDDING');
  assert.match(s.do('SOLD'), /No valid bid/);
});
test('cannot skip a player on stage or move round early', () => {
  const s = session(data);
  s.ok('NEXT_PLAYER');
  assert.match(s.do('NEXT_PLAYER'), /Finish/);
  assert.match(s.do('NEXT_ROUND'), /Finish/);
  s.ok('UNSOLD');
  assert.match(s.do('NEXT_ROUND'), /still waiting/);
  assert.equal(teamStats(s.state, T(s, 0)).purse, RULES.PURSE);
});
test('max bid / reserve enforced', () => {
  // Team 0 has bought 0; max bid at start = 10000 - 6*500 = 7000.
  const s = session(data);
  s.ok('NEXT_PLAYER'); s.ok('START_BIDDING');
  assert.equal(teamStats(s.state, T(s, 0)).maxBid, 7000);
  // bid war between team 0 and 1 up to 7000
  let turn = 0;
  while (true) {
    s.ok('SELECT_TEAM', { teamId: T(s, turn) });
    const e = s.do('BID');
    if (e) { assert.match(e, /Maximum allowed bid is 7000/); break; }
    turn = 1 - turn;
  }
  assert.equal(s.state.bid.amount, 7000);
  s.ok('SOLD');
  const st = teamStats(s.state, s.state.bid.teamId);
  assert.equal(st.purse, 3000);
  assert.equal(st.maxBid, 3000 - 5 * 500); // 500: must still afford 6 more at base
});

console.log('Full auction + undo');
test('sell all 35 players, all squads complete, no overspend', () => {
  const s = session(data);
  for (let r = 0; r < 7; r++) {
    for (let i = 0; i < 5; i++) {
      s.ok('NEXT_PLAYER'); s.ok('START_BIDDING');
      // team i opens, team (i+1)%5 raises a few times
      // The next team opens the bidding; team 0 already owns this category when i === 4.
      if (i < 4) { s.ok('SELECT_TEAM', { teamId: T(s, i + 1) }); s.ok('BID'); }
      else assert.match(s.do('SELECT_TEAM', { teamId: T(s, 0) }), r === 6 ? /full/ : /already bought a player in/);
      s.ok('SELECT_TEAM', { teamId: T(s, i) }); s.ok('BID');
      s.ok('SOLD');
    }
    s.ok('NEXT_ROUND');
  }
  assert.equal(s.state.phase, 'results');
  for (const [idx, t] of s.state.teams.entries()) {
    const st = teamStats(s.state, t.id);
    assert.equal(st.spent, idx < 4 ? 7 * 600 : 7 * 500);
    assert.equal(st.bought.length, 7);
    assert.equal(st.slots, 0);
    assert.ok(st.spent <= RULES.PURSE);
  }
  // Team full → cannot bid. Re-auction not possible (no unsold).
  assert.match(s.do('REAUCTION_UNSOLD'), /no unsold/);

  // Export
  const file = path.join(os.tmpdir(), `apl-test-${Date.now()}.xlsx`);
  const wb = exportResults(s.state, file);
  assert.ok(fs.existsSync(file));
  assert.deepEqual(wb.SheetNames.slice(0, 4), ['Team Squads', 'Purse Summary', 'Unsold Players', 'All Players']);
  assert.equal(wb.SheetNames.length, 9);
  const summary = XLSX.utils.sheet_to_json(wb.Sheets['Purse Summary']);
  assert.equal(summary[0]['Total Spent'], 4200);
  assert.equal(summary[0]['Remaining Purse'], 5800);
  assert.equal(summary[0].Status, 'Complete');
  fs.unlinkSync(file);

  // Undo the finish, then undo the last sale: purse and squad restored.
  s.undo();
  assert.equal(s.state.phase, 'auction');
  const before = teamStats(s.state, T(s, 4)).purse;
  s.undo(); // undo SOLD
  assert.equal(teamStats(s.state, T(s, 4)).purse, before + 500);
  assert.equal(teamStats(s.state, T(s, 4)).bought.length, 6);
  assert.equal(s.state.players[34].status, 'pending');
  assert.equal(s.state.bid.amount, 500);
  s.undo(); // undo the bid
  assert.equal(s.state.bid, null);
  s.undo(); s.undo(); // undo START_BIDDING and NEXT_PLAYER
  assert.equal(s.state.currentPlayerId, 'p33');
});
test('full squad cannot be selected', () => {
  const s = session(data);
  // Team 0 buys the first player of every round (7 players, 7 different categories).
  for (let r = 0; r < 7; r++) {
    s.ok('NEXT_PLAYER'); s.ok('START_BIDDING');
    s.ok('SELECT_TEAM', { teamId: T(s, 0) }); s.ok('BID'); s.ok('SOLD');
    if (r < 6) {
      for (let i = 1; i < 5; i++) { s.ok('NEXT_PLAYER'); s.ok('UNSOLD'); }
      s.ok('NEXT_ROUND');
    }
  }
  assert.equal(teamStats(s.state, T(s, 0)).purse, 6500);
  s.ok('NEXT_PLAYER'); s.ok('START_BIDDING');
  assert.match(s.do('SELECT_TEAM', { teamId: T(s, 0) }), /full/);
});
test('unsold players can be re-auctioned at the end', () => {
  const s = session(data);
  for (let r = 0; r < 7; r++) {
    for (let i = 0; i < 5; i++) {
      s.ok('NEXT_PLAYER');
      if (r === 6 && i === 4) { s.ok('UNSOLD'); continue; }
      s.ok('START_BIDDING'); s.ok('SELECT_TEAM', { teamId: T(s, i) }); s.ok('BID'); s.ok('SOLD');
    }
    s.ok('NEXT_ROUND');
  }
  assert.equal(s.state.phase, 'results');
  s.ok('REAUCTION_UNSOLD');
  assert.equal(currentRound(s.state), 'Unsold Round');
  s.ok('NEXT_PLAYER'); s.ok('START_BIDDING'); s.ok('SELECT_TEAM', { teamId: T(s, 4) }); s.ok('BID'); s.ok('SOLD');
  s.ok('NEXT_ROUND');
  assert.equal(s.state.phase, 'results');
  assert.equal(teamStats(s.state, T(s, 4)).slots, 0);
  assert.equal(s.state.players[34].round, 'Round 6');
});

console.log('Quick sale (team + final price)');
test('SELL validates price and updates purse', () => {
  const s = session(data);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 500 }), /NEXT PLAYER/);
  s.ok('NEXT_PLAYER');
  assert.match(s.do('SELL', { teamId: null, amount: 500 }), /Select the winning team/);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: '' }), /Enter the final price/);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 400 }), /below base price/);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 550 }), /not a valid price/);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 2100 }), /not a valid price/);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 7500 }), /at most 7000/);
  s.ok('SELL', { teamId: T(s, 0), amount: 7000 });
  let st = teamStats(s.state, T(s, 0));
  assert.equal(st.purse, 3000);
  assert.equal(st.maxBid, 500);
  assert.equal(s.state.players[0].status, 'sold');
  assert.match(s.do('SELL', { teamId: T(s, 1), amount: 500 }), /already SOLD/);
  // category rule applies to quick sale
  s.ok('NEXT_PLAYER');
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 500 }), /already bought a player in Captain Round/);
  s.ok('SELL', { teamId: T(s, 1), amount: 2250 });
  assert.equal(teamStats(s.state, T(s, 1)).purse, 7750);
  // undo reverses the sale
  s.undo();
  assert.equal(teamStats(s.state, T(s, 1)).purse, 10000);
  assert.equal(s.state.players[1].status, 'pending');
});
test('full auction with quick sales only', () => {
  const s = session(data);
  for (let r = 0; r < 7; r++) {
    for (let i = 0; i < 5; i++) { s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, (i + r) % 5), amount: 1000 }); }
    s.ok('NEXT_ROUND');
  }
  assert.equal(s.state.phase, 'results');
  for (const t of s.state.teams) assert.equal(teamStats(s.state, t.id).purse, 3000);
});

console.log('One player per round');
test('team cannot buy two players from the same round', () => {
  // Round 1 has players of different categories, so only the round rule can block here.
  const teams = ['A', 'B', 'C', 'D', 'E'].map((n) => ({ name: 'Team ' + n, mentor: 'M' + n }));
  const players = [
    { name: 'P1', category: 'Batsman', round: 'Round 1' },
    { name: 'P2', category: 'Bowler', round: 'Round 1' },
    { name: 'P3', category: 'Keeper', round: 'Round 2' },
  ];
  const s = session({ teams, players });
  s.ok('NEXT_ROUND'); // empty Captain Round
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: 't0', amount: 500 });
  s.ok('NEXT_PLAYER');
  assert.match(s.do('SELL', { teamId: 't0', amount: 500 }), /already bought a player in Round 1 \(P1\)/);
  assert.equal(buyBlock(s.state, 't0', s.state.players[1]).label, 'HAS ROUND 1: P1');
  s.ok('SELL', { teamId: 't1', amount: 500 });
  s.ok('NEXT_ROUND');
  s.ok('NEXT_PLAYER');
  assert.equal(roundConflict(s.state, 't0', s.state.players[2]), null);
  s.ok('SELL', { teamId: 't0', amount: 500 }); // new round: allowed again
});

test('same category in several rounds never blocks teams (real-data layout)', () => {
  // Like the real APL file: "Bhagat" in Round 1 AND Round 2, "AllRounder" in three rounds.
  const cats = ['Bowler', 'Bhagat', 'Bhagat', 'Bowler', 'AllRounder', 'Batsman', 'AllRounder'];
  const rounds = ['Captain Round', 'Round 1', 'Round 2', 'Round 3', 'Round 4', 'Round 5', 'Round 6'];
  const players = [];
  rounds.forEach((round, r) => { for (let i = 0; i < 5; i++) players.push({ name: `P${r}-${i}`, category: cats[r], round }); });
  const teams = ['A', 'B', 'C', 'D', 'E'].map((n) => ({ name: 'Team ' + n, mentor: 'M' + n }));
  const s = session({ teams, players });
  for (let r = 0; r < 7; r++) {
    for (let i = 0; i < 5; i++) {
      s.ok('NEXT_PLAYER');
      const p = s.state.players.find((x) => x.id === s.state.currentPlayerId);
      // At the start of every round all 5 teams must be able to buy.
      if (i === 0) assert.equal(s.state.teams.filter((t) => !buyBlock(s.state, t.id, p)).length, 5, `${p.round} blocked`);
      s.ok('SELL', { teamId: T(s, (i + r) % 5), amount: i === 4 ? 1000 : 500 });
    }
    s.ok('NEXT_ROUND');
  }
  assert.equal(s.state.phase, 'results');
  for (const t of s.state.teams) assert.equal(teamStats(s.state, t.id).bought.length, 7);
});

console.log('Unsold, wallet and base prices');
test('the last team in a round pays any valid price, from base price up', () => {
  const s = session(data);
  for (let i = 0; i < 4; i++) { s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, i), amount: 700 }); }
  s.ok('NEXT_PLAYER');
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 500 }), /already bought/);
  s.ok('SELL', { teamId: T(s, 4), amount: 500 });
});
test('unsold player keeps every purse, can be undone and is re-auctioned at his own base price', () => {
  const s = session({ teams: data.teams.slice(0, 2), players: ['Captain Round', 'Captain Round', 'Round 1', 'Round 1'].map((round, i) => ({ name: `P${i}`, round })), perTeam: [1, 1], purse: 3000, basePrices: [1000, 200] });
  s.ok('NEXT_PLAYER'); s.ok('UNSOLD');
  assert.equal(s.state.players[0].status, 'unsold');
  s.undo(); assert.equal(s.state.players[0].status, 'pending');
  s.ok('UNSOLD');
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: 't0', amount: 1000 }); s.ok('NEXT_ROUND');
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: 't0', amount: 200 });
  s.ok('NEXT_PLAYER');
  assert.equal(teamStats(s.state, 't1').maxBid, 2000); // keeps 1000 for its open Captain Round slot
  assert.match(s.do('SELL', { teamId: 't1', amount: 2250 }), /at most 2000/);
  s.ok('SELL', { teamId: 't1', amount: 200 }); s.ok('NEXT_ROUND');
  assert.equal(s.state.phase, 'results');
  s.ok('REAUCTION_UNSOLD'); s.ok('NEXT_PLAYER');
  assert.match(s.do('SELL', { teamId: 't1', amount: 500 }), /below base price 1000/);
  s.ok('SELL', { teamId: 't1', amount: 1000 }); s.ok('NEXT_ROUND');
  assert.equal(teamStats(s.state, 't1').slots, 0);
  assert.equal(teamStats(s.state, 't1').purse, 1800);
});
test('wallet and base price per round are used for bids', () => {
  const s = session({ ...data, purse: 20000, basePrices: [2000, 1000, 500, 500, 500, 500, 500] });
  s.ok('NEXT_PLAYER');
  assert.equal(teamStats(s.state, 't0').maxBid, 20000 - 1000 - 5 * 500);
  assert.match(s.do('SELL', { teamId: 't0', amount: 1900 }), /below base price 2000/);
  s.ok('SELL', { teamId: 't0', amount: 2250 });
  assert.equal(teamStats(s.state, 't0').purse, 17750);
  assert.equal(basePriceOf(s.state, 'Round 1'), 1000);
  assert.ok(isValidBidAmount(1050, 950) && !isValidBidAmount(1000, 950));
});
test('setup rejects a wallet that cannot cover the squad, or an empty price', () => {
  const check = (x) => checkSetup({ teams: data.teams, players: data.players, perTeam: Array(7).fill(1), ...x }).problems.join();
  assert.equal(check({}), '');
  assert.match(check({ purse: 3400 }), /at least 3,500/);
  assert.match(check({ purse: 0 }), /wallet must be/);
  assert.match(check({ basePrices: [500, 0, 500, 500, 500, 500, 500] }), /needs a base price/);
});

console.log('Admin setup: teams, rounds, template');
// Fill the blank template like the admin would in Excel, then read it back.
const ones = (n) => Array(n).fill(1);
const fillTemplate = (teams, perTeam) => {
  const wb = buildTemplate({ teams, perTeam });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets.Players, { defval: '' });
  rows.forEach((r, i) => { r['Player Name'] = `Player ${i + 1}`; });
  wb.Sheets.Players = XLSX.utils.json_to_sheet(rows);
  return parseWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
};
const makeTeams = (n) => Array.from({ length: n }, (_, i) => ({ name: `Squad ${i + 1}`, mentor: `Boss ${i + 1}` }));

test('blank template has one row per player and no players yet', () => {
  const wb = buildTemplate({ teams: makeTeams(6), perTeam: ones(4) });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets.Players, { defval: '' });
  assert.equal(rows.length, 24);
  assert.equal(rows[0]['Auction Round'], 'Captain Round');
  assert.equal(rows[23]['Auction Round'], 'Round 3');
  const d = parseWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  assert.equal(d.players.length, 0);
  assert.deepEqual(d.teams, makeTeams(6));
});
for (const [n, perTeam] of [[2, ones(2)], [6, ones(4)], [12, ones(15)], [30, ones(7)], [40, [1, 2]], [5, [1, 2, 3]], [4, [2, 1, 1, 5]]]) {
  test(`${n} teams × rounds of ${perTeam}: template → upload → complete auction`, () => {
    const teams = makeTeams(n);
    const d = fillTemplate(teams, perTeam);
    assert.deepEqual(checkSetup({ ...d, perTeam }), { problems: [], warnings: [] });
    const s = session({ ...d, perTeam });
    assert.equal(teamStats(s.state, 't0').maxBid, 10000 - (perTeam.reduce((x, y) => x + y) - 1) * 500);
    for (const k of perTeam) {
      for (let j = 0; j < n * k; j++) {
        s.ok('NEXT_PLAYER');
        s.ok('SELL', { teamId: T(s, j % n), amount: 500 });
      }
      s.ok('NEXT_ROUND');
    }
    assert.equal(s.state.phase, 'results');
    for (const t of s.state.teams) assert.equal(teamStats(s.state, t.id).slots, 0);
  });
}
test('setup problems are reported', () => {
  const base = { teams: data.teams, players: data.players };
  assert.deepEqual(checkSetup({ ...base, perTeam: ones(7) }), { problems: [], warnings: [] });
  assert.match(checkSetup({ ...base, perTeam: ones(6) }).problems.join(), /Round 6/);
  assert.match(checkSetup({ ...base, teams: data.teams.slice(0, 4), perTeam: ones(7) }).problems.join(), /Too many players.*Round 1 \(5 of 4\)/);
  assert.match(checkSetup({ ...base, teams: makeTeams(6), perTeam: ones(7) }).warnings.join(), /Not enough players.*Round 1 \(5 of 6\)/);
  assert.match(checkSetup({ ...base, teams: resizeTeams(data.teams, 6), perTeam: ones(7) }).problems.join(), /needs a name/);
});
test('a new setup is blank and cannot start until it is filled', () => {
  const b = blankSetup();
  assert.equal(b.teams.length, b.teamCount);
  assert.ok(b.teams.every((t) => !t.name && !t.mentor));
  assert.deepEqual(b.players, []);
  assert.match(checkSetup(b).problems.join(), /needs a name.*mentor.*player list is empty/);
});
test('100 teams get 100 different colours, all readable with white text', () => {
  const colors = Array.from({ length: 100 }, (_, i) => colorAt(i));
  assert.equal(new Set(colors).size, 100);
  const lum = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)).reduce((t, v, i) => t + v * [0.2126, 0.7152, 0.0722][i], 0);
  for (const c of colors.slice(12)) assert.ok(1.05 / (lum(c) + 0.05) >= 4.5, `${c} is too light`);
});
test('upload must match the chosen number of teams', () => {
  const setup = defaultSetup(data);
  assert.match(applyUpload(setup, fillTemplate(makeTeams(6), ones(7)), 'x.xlsx').error, /6 teams/);
  assert.match(applyUpload(setup, { teams: [], players: [], warnings: [] }, 'x.xlsx').error, /No players/);
  const ok = applyUpload(setup, fillTemplate(makeTeams(5), ones(7)), 'x.xlsx').setup;
  assert.equal(ok.teams[0].name, 'Squad 1');
  assert.equal(ok.players.length, 35);
});
test('players whose name starts with "Sr" are not mistaken for a header', () => {
  const ws = XLSX.utils.aoa_to_sheet([['Player Name', 'Round'], ['Sridhar Rao', 1], ['Snoj', 1], ['Total Players', 2]]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Players');
  assert.deepEqual(parseWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })).players.map((p) => p.name), ['Sridhar Rao', 'Snoj']);
});
test('auctions saved before rounds were configurable still use 7 players', () => {
  const { perTeam, purse, basePrices, roundNames, ...old } = createAuction(data);
  assert.equal(teamStats(old, 't0').slots, 7);
  assert.equal(teamStats(old, 't0').maxBid, 7000);
  assert.equal(teamStats({ ...old, playersToBuy: 4 }, 't0').slots, 4);
});
test('a team can buy exactly its share of a round', () => {
  const s = session({ ...fillTemplate(makeTeams(3), [1, 2]), perTeam: [1, 2] });
  for (let i = 0; i < 3; i++) { s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, i), amount: i === 2 ? 1000 : 500 }); }
  s.ok('NEXT_ROUND');
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: 't0', amount: 500 });
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: 't0', amount: 500 });
  s.ok('NEXT_PLAYER');
  assert.match(s.do('SELL', { teamId: 't0', amount: 500 }), /full/);
  const t = session({ ...fillTemplate(makeTeams(3), [2, 1]), perTeam: [2, 1] });
  t.ok('NEXT_PLAYER'); t.ok('SELL', { teamId: 't0', amount: 500 });
  t.ok('NEXT_PLAYER'); t.ok('SELL', { teamId: 't0', amount: 500 });
  t.ok('NEXT_PLAYER');
  assert.match(t.do('SELL', { teamId: 't0', amount: 500 }), /already bought 2 players in Captain Round \(Player 1, Player 2\)/);
});

console.log('Bid steps, order, highlights, resume');
test('ladderFloor agrees with walking the steps one by one', () => {
  for (const bids of [RULES.BIDS, { limits: [1000, 3000], steps: [70, 300, 1100] }, { limits: [100, 200], steps: [5, 7, 9] }])
    for (const base of [50, 500, 950, 1999, 6000])
      for (let x = 0; x < 9000; x += 37) {
        let a = base;
        while (nextBid(a, base, bids) <= x) a = nextBid(a, base, bids);
        assert.equal(ladderFloor(x, base, bids), x < base ? 0 : a, `${x} from ${base}`);
      }
});
test('custom bid steps are enforced', () => {
  const s = session({ ...data, bids: { limits: [1000, 3000], steps: [50, 200, 1000] } });
  s.ok('NEXT_PLAYER');
  assert.match(s.do('SELL', { teamId: 't0', amount: 1100 }), /steps of 50 below 1000, 200 below 3000, then 1000/);
  s.ok('SELL', { teamId: 't0', amount: 1200 });
  const check = (bids) => checkSetup({ teams: data.teams, players: data.players, perTeam: ones(7), bids }).problems.join();
  assert.match(check({ limits: [2000, 5000], steps: [0, 250, 500] }), /at least 1/);
  assert.match(check({ limits: [5000, 2000], steps: [100, 250, 500] }), /higher price/);
});
test('random order only moves players within their round', () => {
  const mixed = shuffleRounds(data.players);
  assert.deepEqual(mixed.map((p) => p.round), data.players.map((p) => p.round));
  assert.deepEqual(mixed.map((p) => p.name).sort(), data.players.map((p) => p.name).sort());
  assert.deepEqual(shuffleRounds(data.players, () => 0).slice(0, 5).map((p) => p.name), [1, 2, 3, 4, 0].map((i) => data.players[i].name));
});
test('highlights list ties, and are empty before the first sale', () => {
  const s = session(data);
  assert.equal(highlightsOf(s.state), null);
  for (const [i, amount] of [900, 900, 500].entries()) { s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, i), amount }); }
  const h = highlightsOf(s.state);
  assert.equal(h.topPrice, 900);
  assert.equal(h.topPlayers.length, 2);
  assert.equal(h.average, 767);
  assert.deepEqual(h.savers.map((t) => t.name), ['Team Delta', 'Team Echo']);
});
test('auction name and year', () => {
  assert.equal(titleOf({}).full, 'Player Auction 2026');
  assert.equal(titleOf(createAuction({ ...data, name: 'Jatan Cup', year: '' })).full, 'Jatan Cup');
});
test('opening the admin page never overwrites a different live auction', () => {
  const a = { ...createAuction(data), id: 'a' };
  const a2 = { ...a, roundIndex: 1 };
  const b = { ...a, id: 'b' };
  const empty = { phase: 'import' };
  const at = (state) => ({ state, at: 100 });
  assert.equal(compareWithLive({ local: empty, feed: at(a) }), 'resume');
  assert.equal(compareWithLive({ local: empty, feed: { state: null } }), 'ok');
  assert.equal(compareWithLive({ local: a, savedAt: 1, feed: at(a) }), 'ok');
  assert.equal(compareWithLive({ local: a2, savedAt: 200, feed: at(a) }), 'ok'); // made while offline
  assert.equal(compareWithLive({ local: a, savedAt: 50, feed: at(a2) }), 'choose'); // other device went on
  assert.equal(compareWithLive({ local: b, savedAt: 200, feed: at(a) }), 'choose');
  assert.equal(compareWithLive({ local: b, savedAt: 200, feed: at(a), startedHere: true }), 'choose');
  assert.equal(compareWithLive({ local: b, savedAt: 200, feed: at(empty) }), 'choose'); // practice auction
  assert.equal(compareWithLive({ local: b, savedAt: 200, feed: at(empty), startedHere: true }), 'ok');
});

test('renamed rounds work in the template, upload, rules and auction', () => {
  const names = ['Gold 2', 'Round 2', 'Final Picks'];
  const perTeam = [1, 2, 1];
  const wb = buildTemplate({ teams: makeTeams(2), perTeam, names });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets.Players, { defval: '' });
  assert.deepEqual(rows.map((r) => r['Auction Round']), ['Gold 2', 'Gold 2', 'Round 2', 'Round 2', 'Round 2', 'Round 2', 'Final Picks', 'Final Picks']);
  rows.forEach((r, i) => { r['Player Name'] = `N${i}`; });
  wb.Sheets.Players = XLSX.utils.json_to_sheet(rows);
  const d = parseWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }), names);
  // Standard names inside the setup: "Round 2" is the admin's name for the second round.
  assert.deepEqual([...new Set(d.players.map((p) => p.round))], ['Captain Round', 'Round 1', 'Round 2']);
  assert.deepEqual(checkSetup({ ...d, perTeam, names }), { problems: [], warnings: [] });
  const s = session({ ...d, perTeam, names, basePrices: [1000, 500, 200] });
  assert.deepEqual(s.state.rounds, names);
  assert.equal(basePriceOf(s.state, 'Final Picks'), 200);
  for (const k of perTeam) {
    for (let j = 0; j < 2 * k; j++) { s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, j % 2), amount: 1000 }); }
    s.ok('NEXT_ROUND');
  }
  assert.equal(s.state.phase, 'results');
  assert.equal(teamStats(s.state, 't0').slots, 0);
  assert.match(checkSetup({ ...d, perTeam, names: ['A', 'a ', ''] }).problems.join(), /needs a name.*must be different/);
  assert.match(checkSetup({ ...d, perTeam, names: ['A', 'B', 'unsold round'] }).problems.join(), /re-auction/);
});

test('the auctioneer chooses the round order', () => {
  const s = session({ ...data, basePrices: [1000, 500, 500, 500, 500, 500, 300] });
  const playRound = (price) => { for (let i = 0; i < 5; i++) { s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, i), amount: price }); } };
  s.ok('CHOOSE_ROUND', { round: 'Round 6' }); // first round
  assert.equal(currentRound(s.state), 'Round 6');
  s.undo(); assert.equal(currentRound(s.state), 'Captain Round');
  s.ok('CHOOSE_ROUND', { round: 'Round 6' });
  s.ok('NEXT_PLAYER');
  assert.equal(s.state.players.find((p) => p.id === s.state.currentPlayerId).round, 'Round 6');
  assert.equal(lotOf(s.state), 1);
  assert.equal(roundUntouched(s.state), false);
  assert.match(s.do('CHOOSE_ROUND', { round: 'Round 1' }), /already started/);
  assert.equal(teamStats(s.state, 't0').maxBid, 10000 - 1000 - 5 * 500);
  s.ok('SELL', { teamId: 't0', amount: 300 });
  for (let i = 1; i < 5; i++) { s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, i), amount: 300 }); }
  assert.match(s.do('NEXT_ROUND', { round: 'Round 6' }), /already been played/);
  s.ok('NEXT_ROUND', { round: 'Round 3' });
  assert.deepEqual(roundsLeft(s.state), ['Captain Round', 'Round 1', 'Round 2', 'Round 4', 'Round 5']);
  playRound(500);
  assert.equal(lotOf(s.state), 10);
  s.ok('NEXT_ROUND'); // no choice: next in order
  assert.equal(currentRound(s.state), 'Captain Round');
  playRound(1000);
  for (let r = 0; r < 4; r++) { s.ok('NEXT_ROUND'); playRound(500); }
  assert.deepEqual(roundsLeft(s.state), []);
  s.ok('NEXT_ROUND');
  assert.equal(s.state.phase, 'results');
  for (const t of s.state.teams) assert.equal(teamStats(s.state, t.id).slots, 0);
});

// A big auction: 100 teams, 25 rounds, 2500 players.
const bigData = () => ({
  teams: Array.from({ length: 100 }, (_, i) => ({ name: `Team ${i + 1}`, mentor: `Mentor ${i + 1}` })),
  perTeam: Array(25).fill(1), purse: 50000,
  players: Array.from({ length: 2500 }, (_, i) => ({ name: `Player ${i + 1}`, category: i % 2 ? 'Batsman' : 'Bowler', round: i < 100 ? 'Captain Round' : `Round ${Math.floor(i / 100)}` })),
});

test('the largest auction is accepted and its undo history stays small and exact', () => {
  const data = bigData();
  assert.deepEqual(checkSetup({ ...data, basePrices: Array(25).fill(500) }).problems, []);
  let state = createAuction(data);
  const history = [];
  const act = (a) => { const r = applyAction(state, a); assert.equal(r.error, null); history.push(state); state = r.state; };
  for (let i = 0; i < 250; i++) {
    if (i % 100 === 0 && i) act({ type: 'NEXT_ROUND', round: state.rounds.at(-1) });
    act({ type: 'NEXT_PLAYER' });
    act(i % 7 ? { type: 'SELL', teamId: `t${i % 100}`, amount: 500 } : { type: 'UNSOLD' });
  }
  const saved = JSON.stringify({ state, history: packHistory(state, history) });
  assert.ok(saved.length < 1_000_000, `${saved.length} characters`);
  const back = JSON.parse(saved);
  assert.deepEqual(unpackHistory(back.state, back.history), history);
  assert.deepEqual(unpackHistory(back.state, back.history.slice(-10)), history.slice(-10));
  assert.deepEqual(unpackHistory(state, history), history); // full states saved by older versions
  // Loaded from an older version, nothing is shared between the states: still small.
  assert.ok(JSON.stringify(packHistory(state, JSON.parse(JSON.stringify(history.slice(-5))))).length < 5000);
});

test('team and player lists: search, sort, filters', () => {
  let state = createAuction(bigData());
  state = applyAction(state, { type: 'NEXT_PLAYER' }).state;
  state = applyAction(state, { type: 'SELL', teamId: 't4', amount: 900 }).state;
  state = applyAction(state, { type: 'NEXT_PLAYER' }).state;
  const player = state.players[1];
  assert.equal(listTeams(state, { query: 'player 1' })[0].name, 'Team 5'); // found by its player
  assert.equal(listTeams(state, { sort: 'spent' })[0].name, 'Team 5');
  assert.equal(listTeams(state, { sort: 'purse' }).at(-1).name, 'Team 5');
  assert.equal(state.teams[0].name, 'Team 1'); // sorting leaves the auction alone
  const { open, blocked } = splitBuyers(state, player);
  assert.deepEqual([open.length, blocked.map((t) => t.name)], [99, ['Team 5']]);
  assert.deepEqual(splitBuyers(state, player, 'team 77').open.map((t) => t.name), ['Team 77']);
  assert.equal(listPlayers(state, {}).length, 2500);
  assert.deepEqual(listPlayers(state, { status: 'sold' }).map((p) => p.name), ['Player 1']);
  assert.equal(listPlayers(state, { teamId: 't4', query: 'team 5' }).length, 1);
  assert.equal(listPlayers(state, { round: 'Round 3' }).length, 100);
  assert.equal(listPlayers(state, { sort: 'price' })[0].price, 900);
});

test('pasted team lists', () => {
  assert.deepEqual(parseTeamList('Kings\tAmit  Shah\r\n\r\n Lions , Ravi \nTigers'), [
    { name: 'Kings', mentor: 'Amit Shah' }, { name: 'Lions', mentor: 'Ravi' }, { name: 'Tigers', mentor: '' },
  ]);
  assert.equal(shortList(['a', 'b', 'c', 'd']), 'a, b, c, d');
  assert.equal(shortList(['a', 'b', 'c', 'd', 'e']), 'a, b, c and 2 more');
});

test('player cards: fixed squads before the auction', () => {
  const people = peopleOf(null);
  assert.equal(people.length, 50); // 6 teams of 8, and 2 extra players
  assert.equal(new Set(people.map((p) => p.key)).size, 50);
  const [veer] = findPeople(people, 'veer sukrut');
  assert.equal(veer.role, 'Captain');
  assert.equal(veer.price, null);
  assert.equal(veer.mates.length, 7);
  assert.ok(!veer.mates.some((m) => m.name === veer.name));
  assert.deepEqual(findPeople(people, 'aman makwana')[0].mates, []);
  assert.ok(people.every((p) => !/null|undefined/.test(Object.values(wordsOf(p)).join())));
});

test('player cards: teams and prices of the auction', () => {
  const teams = [{ name: 'Kings', mentor: 'Amit' }, { name: 'Lions', mentor: 'Ravi' }];
  const players = ['Captain Round', 'Round 1'].flatMap((round) => [1, 2].map((n) => ({ name: `${round} ${n}`, category: '', followUp: '', round })));
  const fresh = createAuction({ teams, players, perTeam: [1, 1], name: 'My League', year: '11' });
  const sell = (p, soldTo, price) => ({ ...p, status: 'sold', soldTo, price });
  const [a, b, c, d] = fresh.players;
  const state = { ...fresh, phase: 'results', players: [sell(a, fresh.teams[0].id, 1200), sell(b, fresh.teams[1].id, 500), sell(c, fresh.teams[0].id, 700), { ...d, status: 'unsold' }] };
  const people = peopleOf(state);
  assert.equal(people.length, 5); // 2 mentors + 3 sold; unsold players have no team
  const captain = people.find((p) => p.name === a.name);
  assert.equal(captain.role, 'Captain');
  assert.deepEqual(captain.mates.map((m) => m.role), ['Mentor', 'Player']);
  assert.equal(wordsOf(captain).value, '1,200 points');
  assert.equal(wordsOf(captain).league, 'My League · Season 11');
});

console.log(`\n${passed} tests passed${process.exitCode ? ', SOME FAILED' : ''}`);
