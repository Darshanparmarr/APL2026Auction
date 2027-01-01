// Run with: npm test
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import * as XLSX from 'xlsx';
import {
  applyAction, buyBlock, fixedSale, roundConflict, createAuction, nextBid, isValidBidAmount, teamStats, currentRound, pendingInRound, RULES,
} from '../src/lib/auction.js';
import { parseWorkbook, exportResults, normalizeRound, buildTemplate } from '../src/lib/excel.js';
import { applyUpload, checkSetup, defaultSetup, resizeTeams } from '../src/lib/setup.js';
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

console.log('Last player of a round: fixed double base price');
test('last player goes to the only remaining team at 1000', () => {
  const s = session(data);
  for (let i = 0; i < 4; i++) {
    s.ok('NEXT_PLAYER');
    assert.equal(fixedSale(s.state, s.state.players[i]), null); // more than one team can still buy
    s.ok('SELL', { teamId: T(s, i), amount: 700 });
  }
  s.ok('NEXT_PLAYER');
  const last = s.state.players[4];
  assert.deepEqual(fixedSale(s.state, last), { teamId: T(s, 4), price: 1000 });
  assert.match(s.do('SELL', { teamId: T(s, 4), amount: 500 }), /fixed price is 1000/);
  assert.match(s.do('SELL', { teamId: T(s, 4), amount: 1500 }), /fixed price is 1000/);
  assert.match(s.do('SELL', { teamId: T(s, 0), amount: 1000 }), /already bought a player in Captain Round/);
  s.ok('SELL', { teamId: T(s, 4), amount: 1000 });
  assert.equal(teamStats(s.state, T(s, 4)).purse, 9000);
  s.undo();
  assert.equal(teamStats(s.state, T(s, 4)).purse, 10000);
});
test('fixed price is lowered only if the last team cannot keep its reserve', () => {
  const s = session(data);
  // Team 4 spends big in the Captain Round, others buy cheaply.
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, 4), amount: 7000 }); // purse 3000, max bid 500
  for (let i = 0; i < 3; i++) { s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, i), amount: 500 }); }
  s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, 3), amount: 1000 }); // last of round
  s.ok('NEXT_ROUND');
  for (let i = 0; i < 4; i++) { s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, i), amount: 500 }); }
  s.ok('NEXT_PLAYER');
  assert.equal(teamStats(s.state, T(s, 4)).maxBid, 500);
  assert.deepEqual(fixedSale(s.state, s.state.players[9]), { teamId: T(s, 4), price: 500 });
  s.ok('SELL', { teamId: T(s, 4), amount: 500 });
});

console.log('Admin setup: teams, rounds, template');
// Fill the blank template like the admin would in Excel, then read it back.
const fillTemplate = (teams, roundCount) => {
  const wb = buildTemplate({ teams, roundCount });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets.Players, { defval: '' });
  rows.forEach((r, i) => { r['Player Name'] = `Player ${i + 1}`; });
  wb.Sheets.Players = XLSX.utils.json_to_sheet(rows);
  return parseWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
};
const makeTeams = (n) => Array.from({ length: n }, (_, i) => ({ name: `Squad ${i + 1}`, mentor: `Boss ${i + 1}` }));

test('blank template has one row per player and no players yet', () => {
  const wb = buildTemplate({ teams: makeTeams(6), roundCount: 4 });
  const rows = XLSX.utils.sheet_to_json(wb.Sheets.Players, { defval: '' });
  assert.equal(rows.length, 24);
  assert.equal(rows[0]['Auction Round'], 'Captain Round');
  assert.equal(rows[23]['Auction Round'], 'Round 3');
  const d = parseWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
  assert.equal(d.players.length, 0);
  assert.deepEqual(d.teams, makeTeams(6));
});
for (const [n, r] of [[2, 2], [6, 4], [12, 15]]) {
  test(`${n} teams × ${r} rounds: template → upload → complete auction`, () => {
    const teams = makeTeams(n);
    const d = fillTemplate(teams, r);
    assert.deepEqual(checkSetup({ ...d, roundCount: r }), { problems: [], warnings: [] });
    const s = session({ ...d, roundCount: r });
    assert.equal(teamStats(s.state, 't0').maxBid, 10000 - (r - 1) * 500);
    for (let i = 0; i < r; i++) {
      for (let j = 0; j < n; j++) { s.ok('NEXT_PLAYER'); s.ok('SELL', { teamId: T(s, j), amount: j === n - 1 ? fixedSale(s.state, s.state.players[i * n + j]).price : 500 }); }
      s.ok('NEXT_ROUND');
    }
    assert.equal(s.state.phase, 'results');
    for (const t of s.state.teams) assert.equal(teamStats(s.state, t.id).slots, 0);
  });
}
test('setup problems are reported', () => {
  const base = { teams: data.teams, players: data.players };
  assert.deepEqual(checkSetup({ ...base, roundCount: 7 }), { problems: [], warnings: [] });
  assert.match(checkSetup({ ...base, roundCount: 6 }).problems.join(), /Round 6/);
  assert.match(checkSetup({ ...base, teams: data.teams.slice(0, 4), roundCount: 7 }).problems.join(), /more than 4 players/);
  assert.match(checkSetup({ ...base, teams: makeTeams(6), roundCount: 7 }).warnings.join(), /fewer than 6 players/);
  assert.match(checkSetup({ ...base, teams: resizeTeams(data.teams, 6), roundCount: 7 }).problems.join(), /needs a name/);
});
test('upload must match the chosen number of teams', () => {
  const setup = defaultSetup(data);
  assert.match(applyUpload(setup, fillTemplate(makeTeams(6), 7), 'x.xlsx').error, /6 teams/);
  assert.match(applyUpload(setup, { teams: [], players: [], warnings: [] }, 'x.xlsx').error, /No players/);
  const ok = applyUpload(setup, fillTemplate(makeTeams(5), 7), 'x.xlsx').setup;
  assert.equal(ok.teams[0].name, 'Squad 1');
  assert.equal(ok.players.length, 35);
});
test('players whose name starts with "Sr" are not mistaken for a header', () => {
  const ws = XLSX.utils.aoa_to_sheet([['Player Name', 'Round'], ['Sridhar Rao', 1], ['Snoj', 1], ['Total Players', 2]]);
  const wb = XLSX.utils.book_new(); XLSX.utils.book_append_sheet(wb, ws, 'Players');
  assert.deepEqual(parseWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' })).players.map((p) => p.name), ['Sridhar Rao', 'Snoj']);
});
test('auctions saved before rounds were configurable still use 7 players', () => {
  const { playersToBuy, ...old } = createAuction(data);
  assert.equal(teamStats(old, 't0').slots, 7);
});

console.log(`\n${passed} tests passed${process.exitCode ? ', SOME FAILED' : ''}`);
