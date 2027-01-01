import { useEffect, useRef, useState } from 'react';
import { Play, AlertTriangle, CheckCircle2, BookOpen, Download, Upload, ListRestart, Plus, Trash2, Radio, ClipboardPaste } from 'lucide-react';
import { useAuctionData } from '../lib/data.js';
import { roundNames, sum, titleOf } from '../lib/auction.js';
import { parseTeamList } from '../lib/lists.js';
import { downloadTemplate, parseWorkbook } from '../lib/excel.js';
import { LIMITS, applyUpload, blankSetup, checkSetup, defaultSetup, loadSetup, resizeTeams, saveSetup, teamNameProblems } from '../lib/setup.js';
import { TeamBadge } from './Avatar.jsx';
import { Field, NumberField, Stepper } from './Fields.jsx';
import Logo from './Logo.jsx';
import { ConfirmDialog, Modal } from './Modal.jsx';
import PlayerEditor from './PlayerEditor.jsx';
import { RuleList } from './RuleBook.jsx';
import { colorAt, pts } from '../lib/theme.js';

const TEAMS_SHOWN = 12;

/** Admin setup: teams, rounds and player list. Starts blank; the original APL list can be loaded. */
export default function ImportScreen({ onStart, live, onResume }) {
  const { data, error } = useAuctionData();
  const [edited, setEdited] = useState(loadSetup); // null = blank, nothing entered yet
  const [uploadError, setUploadError] = useState('');
  const [askReplace, setAskReplace] = useState(false); // starting would replace a live auction
  const [ask, setAsk] = useState(null); // 'clear' | 'original'
  const [pasting, setPasting] = useState(false);
  const [allTeams, setAllTeams] = useState(false); // long team lists start folded
  const fileInput = useRef(null);

  useEffect(() => saveSetup(edited), [edited]);

  const setup = edited || blankSetup();
  const players = setup?.players || data?.players || [];
  const teams = setup ? setup.teams.slice(0, setup.teamCount).map((t) => ({ name: t.name.trim(), mentor: t.mentor.trim() })) : [];
  const rounds = setup ? roundNames(setup.perTeam.length) : [];
  const ready = Boolean(setup.players || data);
  // The fields may be empty while the admin is typing; an empty number counts as 0 and is reported.
  const settings = setup && {
    name: setup.name.trim(), year: setup.year.trim(), perTeam: setup.perTeam, names: setup.roundNames.map((n) => n.trim()), purse: Number(setup.purse), basePrices: setup.basePrices.map(Number),
    bids: { limits: setup.bids.limits.map(Number), steps: setup.bids.steps.map(Number) },
  };
  const { problems, warnings } = ready ? checkSetup({ teams, players, ...settings }) : { problems: [], warnings: [] };
  const squad = setup ? sum(setup.perTeam) : 0; // players each team buys
  const nameProblems = teamNameProblems(teams);
  const shownRounds = [...rounds, ...new Set(players.map((p) => p.round).filter((r) => !rounds.includes(r)))];
  const fileWarnings = (setup?.players ? setup.warnings : data?.warnings) || [];

  const rules = setup && { teamCount: teams.length, ...settings };
  const sameBase = setup?.basePrices.every((b) => b === setup.basePrices[0]);
  const change = (patch) => { setUploadError(''); setEdited({ ...setup, ...patch }); };
  const setPerTeam = (i, n) => change({ perTeam: setup.perTeam.map((x, j) => (j === i ? n : x)) });
  const setRoundCount = (n) => change(n > rounds.length
    ? { perTeam: [...setup.perTeam, 1], roundNames: [...setup.roundNames, `Round ${n - 1}`], basePrices: [...setup.basePrices, setup.basePrices.at(-1)] }
    : { perTeam: setup.perTeam.slice(0, n), roundNames: setup.roundNames.slice(0, n), basePrices: setup.basePrices.slice(0, n) });
  const editTeam = (i, patch) => change({ teams: setup.teams.map((t, j) => (j === i ? { ...t, ...patch } : t)) });

  const setBids = (key, i, n) => change({ bids: { ...setup.bids, [key]: setup.bids[key].map((x, j) => (j === i ? n : x)) } });
  const editPlayers = (next) => {
    const from = setup.players ? setup.fileName || 'typed in here' : 'original APL list';
    change({ players: next, warnings: fileWarnings, fileName: from === 'typed in here' || from.endsWith(' (edited)') ? from : `${from} (edited)` });
  };
  const loadOriginal = () => { setEdited(defaultSetup(data)); setUploadError(''); setAsk(null); };
  const start = () => onStart({ teams, players, ...settings, shuffle: setup.shuffle });

  const upload = async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // so the same file can be chosen again after fixing it
    if (!file) return;
    try {
      const parsed = parseWorkbook(await file.arrayBuffer(), settings.names);
      const result = applyUpload(setup, parsed, file.name);
      if (result.error) setUploadError(result.error);
      else change(result.setup);
    } catch {
      setUploadError(`Could not read ${file.name}. Choose an Excel file (.xlsx).`);
    }
  };

  return (
    <div className="min-h-dvh">
      {/* Hero */}
      <section className="relative overflow-hidden bg-white py-8">
        <div className="streak absolute inset-x-0 top-0 h-2" />
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center">
          <div className="animate-reveal"><Logo size="md" /></div>
          <h1 className="font-display mt-6 text-4xl font-extrabold leading-[1.05] text-navy2 sm:text-6xl">{setup ? titleOf(settings).full : 'Player Auction'}</h1>
          {ready && (
            <p className="mt-3 flex items-center gap-2 text-lg text-muted">
              <CheckCircle2 size={22} className="shrink-0 text-win" /> {players.length} players · {teams.length} teams · {rounds.length} rounds
            </p>
          )}
          {!ready && !error && <p className="mt-3 text-lg text-muted">Loading players…</p>}
          {error && (
            <div className="mt-6 flex items-center gap-3 rounded-xl bg-lose/10 px-5 py-3 text-left text-lg font-semibold text-lose">
              <AlertTriangle className="shrink-0" /> {error}
            </div>
          )}
        </div>
        <div className="streak absolute inset-x-0 bottom-0 h-1" />
      </section>

      {ready && (
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          {live && (
            <section className="board flex flex-wrap items-center gap-4 p-5 sm:p-6">
              <Radio size={32} className="shrink-0" />
              <div className="flex-1 basis-60">
                <h2 className="font-display text-2xl font-bold">{live.phase === 'results' ? 'A finished auction is on the viewer page' : 'An auction is live right now'}</h2>
                <p className="text-white/80">
                  {titleOf(live).full}: {live.players.filter((p) => p.status === 'sold').length} of {live.players.length} players sold.
                  {live.phase !== 'results' && ' Close the admin page on the other device before you continue here.'}
                </p>
              </div>
              <button onClick={onResume} className="font-display min-h-14 rounded-2xl bg-gradient-to-b from-[#FF9A3D] to-orange px-6 text-xl font-extrabold text-white hover:brightness-105">
                {live.phase === 'results' ? 'OPEN RESULTS' : 'RESUME HERE'}
              </button>
            </section>
          )}

          <section className="card animate-rise p-5 sm:p-6">
            <h2 className="font-display mb-4 text-2xl font-bold text-navy2">Auction name</h2>
            <div className="grid gap-3 sm:grid-cols-[minmax(0,3fr)_minmax(0,1fr)]">
              <Field label="Name" value={setup.name} onChange={(name) => change({ name })} />
              <Field label="Year" value={setup.year} maxLength={10} onChange={(year) => change({ year })} />
            </div>
          </section>

          <section className="card animate-rise p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-bold text-navy2">Teams and rounds</h2>
              <div className="flex flex-wrap gap-1">
                <button onClick={() => setPasting(true)} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper">
                  <ClipboardPaste size={18} /> Paste team list
                </button>
                <button disabled={!data} onClick={() => (edited ? setAsk('original') : loadOriginal())} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper disabled:opacity-40">
                  <ListRestart size={18} /> Load original APL list
                </button>
                {edited && (
                  <button onClick={() => setAsk('clear')} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-lose/10 hover:text-lose">
                    <Trash2 size={18} /> Clear everything
                  </button>
                )}
              </div>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Stepper
                typed label="Number of teams" value={setup.teamCount} limits={LIMITS.teams}
                onChange={(n) => change({ teamCount: n, teams: resizeTeams(setup.teams, n) })}
              />
              <Stepper
                label="Number of rounds" value={rounds.length} limits={[LIMITS.rounds[0], rounds.length + LIMITS.squad - squad]}
                note={`${settings.names[0]} to ${settings.names.at(-1)}`}
                onChange={setRoundCount}
              />
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {setup.teams.slice(0, allTeams ? setup.teamCount : Math.min(setup.teamCount, TEAMS_SHOWN)).map((t, i) => (
                <div key={i} className="flex items-center gap-3 rounded-2xl bg-paper p-3">
                  <TeamBadge name={t.name || `${i + 1}`} color={colorAt(i)} size={42} />
                  <div className="grid flex-1 gap-2 sm:grid-cols-2">
                    <Field label={`Team ${i + 1} name`} value={t.name} onChange={(name) => editTeam(i, { name })} />
                    <Field label="Retained mentor" value={t.mentor} onChange={(mentor) => editTeam(i, { mentor })} />
                  </div>
                </div>
              ))}
            </div>
            {setup.teamCount > TEAMS_SHOWN && (
              <button onClick={() => setAllTeams(!allTeams)} aria-expanded={allTeams} className="mt-3 min-h-11 w-full rounded-xl border-2 border-line font-semibold text-navy hover:bg-paper">
                {allTeams ? 'Show fewer teams' : `Show all ${setup.teamCount} teams`}
              </button>
            )}
          </section>

          <section className="card animate-rise p-5 sm:p-6">
            <h2 className="font-display text-2xl font-bold text-navy2">Wallet and rounds</h2>
            <p className="mt-1 text-muted">
              Every team buys the same number in a round, so players are added {teams.length} at a time.
              Each team buys <b className="text-navy">{squad} players</b> in total (at most {LIMITS.squad}).
            </p>
            <div className="mt-4 grid gap-3 rounded-2xl bg-paper p-4 sm:grid-cols-2">
              <NumberField label="Wallet of every team (points)" value={setup.purse} onChange={(purse) => change({ purse })} />
              <NumberField
                label="Base price for all rounds" value={sameBase ? setup.basePrices[0] : ''} placeholder={sameBase ? '' : 'Different in each round'}
                onChange={(b) => change({ basePrices: setup.basePrices.map(() => b) })}
              />
            </div>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              {rounds.map((r, i) => (
                <div key={r} className="rounded-2xl bg-paper pb-4">
                <Stepper
                  label={settings.names[i] || `Round ${i + 1} of ${rounds.length}`} value={setup.perTeam[i]} shown={setup.perTeam[i] * teams.length}
                  limits={[1, setup.perTeam[i] + LIMITS.squad - squad]}
                  note={`${setup.perTeam[i]} per team`}
                  onChange={(n) => setPerTeam(i, n)}
                />
                <div className="grid grid-cols-[minmax(0,3fr)_minmax(0,2fr)] gap-2 px-4">
                  <Field label="Round name" value={setup.roundNames[i]} maxLength={30} onChange={(v) => change({ roundNames: setup.roundNames.map((x, j) => (j === i ? v : x)) })} />
                  <NumberField label="Base price" value={setup.basePrices[i]} onChange={(b) => change({ basePrices: setup.basePrices.map((x, j) => (j === i ? b : x)) })} />
                </div>
                </div>
              ))}
            </div>
            <button
              disabled={squad >= LIMITS.squad}
              onClick={() => setRoundCount(rounds.length + 1)}
              className="font-display mt-4 flex min-h-12 items-center gap-2 rounded-xl border-2 border-line px-5 text-lg font-bold text-navy hover:bg-paper disabled:opacity-40"
            >
              <Plus size={22} /> Add round
            </button>
          </section>

          <section className="card animate-rise p-5 sm:p-6">
            <h2 className="font-display text-2xl font-bold text-navy2">Bid steps</h2>
            <p className="mt-1 mb-4 text-muted">How much the price goes up with every bid.</p>
            <div className="grid gap-3 md:grid-cols-3">
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-paper p-4">
                <NumberField label="Below this price" value={setup.bids.limits[0]} onChange={(n) => setBids('limits', 0, n)} />
                <NumberField label="First step" value={setup.bids.steps[0]} onChange={(n) => setBids('steps', 0, n)} />
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-2xl bg-paper p-4">
                <NumberField label="Then below" value={setup.bids.limits[1]} onChange={(n) => setBids('limits', 1, n)} />
                <NumberField label="Second step" value={setup.bids.steps[1]} onChange={(n) => setBids('steps', 1, n)} />
              </div>
              <div className="grid grid-cols-2 items-end gap-2 rounded-2xl bg-paper p-4">
                <p className="pb-2.5 font-semibold text-navy">{pts(settings.bids.limits[1])} and above</p>
                <NumberField label="Third step" value={setup.bids.steps[2]} onChange={(n) => setBids('steps', 2, n)} />
              </div>
            </div>
          </section>

          <section className="card animate-rise p-5 sm:p-6">
            <h2 className="font-display text-2xl font-bold text-navy2">Player list</h2>
            <p className="mt-1 text-muted">
              Download the template for {teams.length} teams and {rounds.length} rounds, fill in the {teams.length * squad} players, then upload it here.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                disabled={nameProblems.length > 0 || settings.names.some((n) => !n)}
                onClick={() => downloadTemplate({ teams, perTeam: setup.perTeam, names: settings.names })}
                className="font-display flex min-h-12 items-center gap-2 rounded-xl bg-navy px-5 text-lg font-bold text-white hover:bg-navy2 disabled:opacity-40"
              >
                <Download size={22} /> Download template
              </button>
              <button
                onClick={() => fileInput.current.click()}
                className="font-display flex min-h-12 items-center gap-2 rounded-xl border-2 border-line px-5 text-lg font-bold text-navy hover:bg-paper"
              >
                <Upload size={22} /> Upload filled Excel
              </button>
              <input ref={fileInput} type="file" accept=".xlsx,.xls" onChange={upload} className="hidden" aria-label="Filled Excel file" />
            </div>
            {nameProblems.length > 0 && <p className="mt-3 font-semibold text-lose">{nameProblems.join(' ')}</p>}
            {uploadError && (
              <p role="alert" className="mt-3 flex gap-2 font-semibold text-lose"><AlertTriangle size={20} className="mt-0.5 shrink-0" /> {uploadError}</p>
            )}
            <p className="mt-3 text-sm text-muted">Current list: <b className="text-navy break-words">{!setup.players ? 'original APL list' : players.length ? setup.fileName : 'empty'}</b></p>
            {fileWarnings.length > 0 && (
              <ul className="mt-3 space-y-1 rounded-2xl border border-orange/30 bg-orange/10 px-5 py-4 text-[#9A4A0B]">
                {fileWarnings.map((w) => (
                  <li key={w} className="flex gap-2"><AlertTriangle size={20} className="mt-0.5 shrink-0" /> {w}</li>
                ))}
              </ul>
            )}
          </section>

          <label className="card flex cursor-pointer items-center gap-4 p-5 sm:p-6">
            <input type="checkbox" checked={setup.shuffle} onChange={(e) => change({ shuffle: e.target.checked })} className="h-6 w-6 shrink-0 accent-[#263A80]" />
            <span>
              <span className="font-display block text-xl font-bold text-navy2">Random player order</span>
              <span className="text-muted">Players are shuffled within each round when the auction starts. Off: same order as the list below.</span>
            </span>
          </label>

          <PlayerEditor players={players} rounds={shownRounds} names={settings.names} needs={setup.perTeam.map((n) => n * teams.length)} onChange={editPlayers} />

          <RuleBookSection rules={rules} />

          <div className="sticky bottom-0 -mx-4 flex flex-col items-center gap-2 border-t border-line bg-white/90 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
            {problems.map((p) => (
              <div key={p} className="text-center font-semibold text-lose">{p}</div>
            ))}
            {warnings.map((w) => (
              <div key={w} className="text-center font-semibold text-[#9A4A0B]">{w}</div>
            ))}
            <button
              disabled={problems.length > 0}
              onClick={() => (live?.phase === 'auction' ? setAskReplace(true) : start())}
              className="font-display flex min-h-16 w-full max-w-md items-center justify-center gap-3 rounded-2xl bg-gradient-to-b from-[#FF9A3D] to-orange text-3xl font-extrabold tracking-wide text-white shadow-[0_12px_30px_rgba(245,130,31,0.35)] transition hover:brightness-105 disabled:opacity-40"
            >
              <Play size={30} /> START AUCTION
            </button>
          </div>
        </main>
      )}

      {pasting && (
        <PasteTeams
          onClose={() => setPasting(false)}
          onSave={(list) => { change({ teams: list, teamCount: list.length }); setPasting(false); }}
        />
      )}
      {askReplace && (
        <ConfirmDialog title="Replace the live auction?" confirmText="YES, REPLACE" danger onCancel={() => setAskReplace(false)} onConfirm={start}>
          {titleOf(live).full} is still running. Starting a new auction removes it from the viewer page.
        </ConfirmDialog>
      )}
      {ask && (
        <ConfirmDialog
          title={ask === 'clear' ? 'Clear everything?' : 'Load original APL list?'}
          confirmText={ask === 'clear' ? 'YES, CLEAR' : 'YES, LOAD'}
          danger
          onCancel={() => setAsk(null)}
          onConfirm={ask === 'clear' ? () => { setEdited(null); setUploadError(''); setAsk(null); } : loadOriginal}
        >
          {ask === 'clear'
            ? 'All settings, team names and players on this page are deleted.'
            : 'All settings, team names and players on this page are replaced by the original APL list.'}
        </ConfirmDialog>
      )}
    </div>
  );
}

/** Many teams at once: copied from Excel (team and mentor columns) or typed one per line. */
function PasteTeams({ onSave, onClose }) {
  const [text, setText] = useState('');
  const list = parseTeamList(text);
  const [min, max] = LIMITS.teams;
  const fits = list.length >= min && list.length <= max;
  return (
    <Modal title="Paste team list" onClose={onClose}>
      <label className="block text-navy2">
        One team per line: team name, then mentor. You can copy both columns from Excel. This replaces the teams on the page.
        <textarea
          value={text} onChange={(e) => setText(e.target.value)} rows={10} autoFocus
          placeholder={'Royal Strikers, Amit Shah\nCoastal Kings, Ravi Patel'}
          className="mt-3 w-full rounded-xl border-2 border-line bg-white p-3 text-base outline-none focus:border-blue"
        />
      </label>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <span className={list.length && !fits ? 'font-semibold text-lose' : 'text-muted'}>{list.length} teams found (allowed: {min} to {max})</span>
        <button disabled={!fits} onClick={() => onSave(list)} className="font-display min-h-12 rounded-xl bg-navy px-6 text-lg font-bold text-white hover:bg-navy2 disabled:opacity-40">Use these teams</button>
      </div>
    </Modal>
  );
}

function RuleBookSection({ rules }) {
  return (
    <section className="card animate-rise p-5 sm:p-6">
      <h2 className="font-display mb-1 flex items-center gap-2 text-2xl font-bold text-navy2">
        <BookOpen size={26} className="text-orange" /> Rule Book
      </h2>
      <p className="mb-4 text-muted">The website follows these rules automatically.</p>
      <RuleList rules={rules} />
    </section>
  );
}
