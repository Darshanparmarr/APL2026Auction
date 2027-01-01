import { useEffect, useRef, useState } from 'react';
import { Play, AlertTriangle, CheckCircle2, BookOpen, Download, Upload, Minus, Plus, RotateCcw } from 'lucide-react';
import { useAuctionData } from '../lib/data.js';
import { roundNames, sum } from '../lib/auction.js';
import { downloadTemplate, parseWorkbook } from '../lib/excel.js';
import { LIMITS, applyUpload, checkSetup, defaultSetup, loadSetup, resizeTeams, saveSetup, teamNameProblems } from '../lib/setup.js';
import { PlayerAvatar, TeamBadge } from './Avatar.jsx';
import Logo from './Logo.jsx';
import { ConfirmDialog } from './Modal.jsx';
import { RuleList } from './RuleBook.jsx';
import { TEAM_COLORS } from '../lib/theme.js';

/** Admin setup: teams, rounds and player list. Starts from the Excel file built into the website. */
export default function ImportScreen({ onStart }) {
  const { data, error } = useAuctionData();
  const [edited, setEdited] = useState(loadSetup); // null until the admin changes something
  const [uploadError, setUploadError] = useState('');
  const [askRestore, setAskRestore] = useState(false);
  const fileInput = useRef(null);

  useEffect(() => saveSetup(edited), [edited]);

  const setup = edited || (data && defaultSetup(data));
  const players = setup?.players || data?.players || [];
  const teams = setup ? setup.teams.slice(0, setup.teamCount).map((t) => ({ name: t.name.trim(), mentor: t.mentor.trim() })) : [];
  const rounds = setup ? roundNames(setup.perTeam.length) : [];
  const ready = setup && data;
  const { problems, warnings } = ready ? checkSetup({ teams, players, perTeam: setup.perTeam, purse: Number(setup.purse), basePrices: setup.basePrices.map(Number) }) : { problems: [], warnings: [] };
  const squad = setup ? sum(setup.perTeam) : 0; // players each team buys
  const nameProblems = teamNameProblems(teams);
  const shownRounds = [...rounds, ...new Set(players.map((p) => p.round).filter((r) => !rounds.includes(r)))];
  const fileWarnings = (setup?.players ? setup.warnings : data?.warnings) || [];

  const rules = setup && { teamCount: teams.length, perTeam: setup.perTeam, purse: Number(setup.purse), basePrices: setup.basePrices.map(Number) };
  const sameBase = setup?.basePrices.every((b) => b === setup.basePrices[0]);
  const change = (patch) => { setUploadError(''); setEdited({ ...setup, ...patch }); };
  const setPerTeam = (i, n) => change({ perTeam: setup.perTeam.map((x, j) => (j === i ? n : x)) });
  const setRoundCount = (n) => change(n > rounds.length
    ? { perTeam: [...setup.perTeam, 1], basePrices: [...setup.basePrices, setup.basePrices.at(-1)] }
    : { perTeam: setup.perTeam.slice(0, n), basePrices: setup.basePrices.slice(0, n) });
  const editTeam = (i, patch) => change({ teams: setup.teams.map((t, j) => (j === i ? { ...t, ...patch } : t)) });

  const upload = async (e) => {
    const file = e.target.files[0];
    e.target.value = ''; // so the same file can be chosen again after fixing it
    if (!file) return;
    try {
      const parsed = parseWorkbook(await file.arrayBuffer());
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
          <h1 className="font-display mt-6 text-4xl font-extrabold leading-[1.05] text-navy2 sm:text-6xl">Player Auction 2026</h1>
          {ready && (
            <p className="mt-3 flex items-center gap-2 text-lg text-muted">
              <CheckCircle2 size={22} className="shrink-0 text-win" /> {players.length} players · {teams.length} teams · {rounds.length} rounds
            </p>
          )}
          {!data && !error && <p className="mt-3 text-lg text-muted">Loading players…</p>}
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
          <section className="card animate-rise p-5 sm:p-6">
            <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
              <h2 className="font-display text-2xl font-bold text-navy2">Teams and rounds</h2>
              {edited && (
                <button onClick={() => setAskRestore(true)} className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-paper hover:text-navy">
                  <RotateCcw size={18} /> Restore original list
                </button>
              )}
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <Stepper
                label="Number of teams" value={setup.teamCount} limits={LIMITS.teams}
                onChange={(n) => change({ teamCount: n, teams: resizeTeams(setup.teams, n) })}
              />
              <Stepper
                label="Number of rounds" value={rounds.length} limits={[LIMITS.rounds[0], rounds.length + LIMITS.squad - squad]}
                note={`${rounds[0]} + Round 1${rounds.length > 2 ? ` to ${rounds.length - 1}` : ''}`}
                onChange={setRoundCount}
              />
            </div>

            <div className="mt-5 grid gap-3 md:grid-cols-2">
              {setup.teams.slice(0, setup.teamCount).map((t, i) => (
                <div key={i} className="flex items-center gap-3 rounded-2xl bg-paper p-3">
                  <TeamBadge name={t.name || `${i + 1}`} color={TEAM_COLORS[i % TEAM_COLORS.length]} size={42} />
                  <div className="grid flex-1 gap-2 sm:grid-cols-2">
                    <Field label={`Team ${i + 1} name`} value={t.name} onChange={(name) => editTeam(i, { name })} />
                    <Field label="Retained mentor" value={t.mentor} onChange={(mentor) => editTeam(i, { mentor })} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="card animate-rise p-5 sm:p-6">
            <h2 className="font-display text-2xl font-bold text-navy2">Wallet, base price and players</h2>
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
                  label={r} value={setup.perTeam[i]} shown={setup.perTeam[i] * teams.length}
                  limits={[1, setup.perTeam[i] + LIMITS.squad - squad]}
                  note={`${setup.perTeam[i]} per team`}
                  onChange={(n) => setPerTeam(i, n)}
                />
                <div className="px-4">
                  <NumberField label={`${r} base price`} value={setup.basePrices[i]} onChange={(b) => change({ basePrices: setup.basePrices.map((x, j) => (j === i ? b : x)) })} />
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
            <h2 className="font-display text-2xl font-bold text-navy2">Player list</h2>
            <p className="mt-1 text-muted">
              Download the template for {teams.length} teams and {rounds.length} rounds, fill in the {teams.length * squad} players, then upload it here.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <button
                disabled={nameProblems.length > 0}
                onClick={() => downloadTemplate({ teams, perTeam: setup.perTeam })}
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
            <p className="mt-3 text-sm text-muted">Current list: <b className="text-navy break-words">{setup.players ? setup.fileName : 'original APL list'}</b></p>
            {fileWarnings.length > 0 && (
              <ul className="mt-3 space-y-1 rounded-2xl border border-orange/30 bg-orange/10 px-5 py-4 text-[#9A4A0B]">
                {fileWarnings.map((w) => (
                  <li key={w} className="flex gap-2"><AlertTriangle size={20} className="mt-0.5 shrink-0" /> {w}</li>
                ))}
              </ul>
            )}
          </section>

          <PlayersByRound players={players} rounds={shownRounds} />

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
              onClick={() => onStart({ teams, players, perTeam: rules.perTeam, purse: rules.purse, basePrices: rules.basePrices })}
              className="font-display flex min-h-16 w-full max-w-md items-center justify-center gap-3 rounded-2xl bg-gradient-to-b from-[#FF9A3D] to-orange text-3xl font-extrabold tracking-wide text-white shadow-[0_12px_30px_rgba(245,130,31,0.35)] transition hover:brightness-105 disabled:opacity-40"
            >
              <Play size={30} /> START AUCTION
            </button>
          </div>
        </main>
      )}

      {askRestore && (
        <ConfirmDialog
          title="Restore original list?"
          confirmText="YES, RESTORE"
          danger
          onCancel={() => setAskRestore(false)}
          onConfirm={() => { setEdited(null); setUploadError(''); setAskRestore(false); }}
        >
          Your team names, rounds, prices and uploaded players are replaced by the original APL list.
        </ConfirmDialog>
      )}
    </div>
  );
}

function Stepper({ label, value, shown = value, limits: [min, max], note, onChange }) {
  const button = 'grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-navy text-white hover:bg-navy2 disabled:opacity-30';
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-3 rounded-2xl bg-paper p-4">
      <div className="leading-tight">
        <div className="font-display text-lg font-bold text-navy">{label}</div>
        <div className="text-sm text-muted">{note || `${min} to ${max}`}</div>
      </div>
      <div className="flex items-center gap-2">
        <button className={button} disabled={value <= min} onClick={() => onChange(value - 1)} aria-label={`Fewer: ${label}`}><Minus size={22} /></button>
        <output className="font-display num w-12 text-center text-3xl font-extrabold text-navy2">{shown}</output>
        <button className={button} disabled={value >= max} onClick={() => onChange(value + 1)} aria-label={`More: ${label}`}><Plus size={22} /></button>
      </div>
    </div>
  );
}

/** Whole number, digits only. Empty while the admin is typing. */
function NumberField({ value, onChange, ...props }) {
  return (
    <Field
      {...props} inputMode="numeric" value={String(value)} maxLength={7}
      onChange={(text) => { const digits = text.replace(/\D/g, ''); onChange(digits && Number(digits)); }}
    />
  );
}

function Field({ label, onChange, ...input }) {
  return (
    <label className="block text-xs font-semibold text-muted">
      {label}
      <input
        maxLength={40}
        {...input}
        onChange={(e) => onChange(e.target.value)}
        className="mt-0.5 min-h-11 w-full rounded-xl border-2 border-line bg-white px-3 text-base font-semibold text-navy2 outline-none focus:border-blue"
      />
    </label>
  );
}

/** All players grouped by round. */
function PlayersByRound({ players, rounds }) {
  return (
    <section className="card animate-rise p-5 sm:p-6">
      <h2 className="font-display mb-4 text-2xl font-bold text-navy2">Players by round</h2>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,19rem),1fr))]">
        {rounds.map((r) => {
          const list = players.filter((p) => p.round === r);
          if (!list.length) return null;
          return (
            <div key={r} className="rounded-2xl bg-paper p-4">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="font-display text-xl font-bold text-navy2">{r}</span>
                <span className="text-sm font-semibold text-muted">{list.length} players</span>
              </div>
              <ul className="space-y-1.5">
                {list.map((p) => (
                  <li key={p.name} className="flex items-center gap-2">
                    <PlayerAvatar name={p.name} category={p.category} size={30} />
                    <span className="flex-1 leading-tight text-navy2">{p.name}</span>
                    <span className="shrink-0 text-sm text-muted">{p.category}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </section>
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
