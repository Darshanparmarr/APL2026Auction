import { useRef, useState } from 'react';
import { FileSpreadsheet, Play, AlertTriangle, CheckCircle2, Upload, BookOpen } from 'lucide-react';
import { parseWorkbook } from '../lib/excel.js';
import { RULES, ROUND_ORDER } from '../lib/auction.js';
import { PlayerAvatar, TeamBadge } from './Avatar.jsx';
import Logo from './Logo.jsx';
import { RuleList } from './RuleBook.jsx';
import { TEAM_COLORS } from '../lib/theme.js';

export default function ImportScreen({ onStart }) {
  const fileRef = useRef(null);
  const [data, setData] = useState(null); // { teams, players, warnings, fileName }
  const [error, setError] = useState('');

  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setError('');
    try {
      const parsed = parseWorkbook(await file.arrayBuffer());
      if (!parsed.players.length) throw new Error('No players found. The sheet needs a "Player Name" column.');
      const teams = [...parsed.teams];
      while (teams.length < RULES.TEAMS) teams.push({ name: '', mentor: '' });
      setData({ ...parsed, teams, fileName: file.name });
    } catch (err) {
      setData(null);
      setError(err.message || 'Could not read this file.');
    }
  };

  const setTeam = (i, field, value) =>
    setData((d) => ({ ...d, teams: d.teams.map((t, j) => (j === i ? { ...t, [field]: value } : t)) }));

  const teams = data ? data.teams.filter((t) => t.name.trim()) : [];
  const names = teams.map((t) => t.name.trim().toLowerCase());
  const problems = [];
  if (data) {
    if (teams.length !== RULES.TEAMS) problems.push(`Exactly ${RULES.TEAMS} team names are needed (now ${teams.length}).`);
    if (new Set(names).size !== names.length) problems.push('Team names must be different.');
    if (teams.some((t) => !t.mentor.trim())) problems.push('Every team needs a mentor name.');
  }

  const rounds = data
    ? [...ROUND_ORDER, ...new Set(data.players.map((p) => p.round).filter((r) => r && !ROUND_ORDER.includes(r)))]
    : [];

  const start = () =>
    onStart({ teams: teams.map((t) => ({ name: t.name.trim(), mentor: t.mentor.trim() })), players: data.players });

  return (
    <div className="min-h-dvh">
      {/* Hero */}
      <section className={`relative overflow-hidden bg-white ${data ? 'py-8' : 'py-12 sm:py-16'}`}>
        <div className="streak absolute inset-x-0 top-0 h-2" />
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center">
          <div className="animate-reveal"><Logo size={data ? 'md' : 'lg'} /></div>
          <h1 className="font-display mt-6 text-4xl font-extrabold leading-[1.05] text-navy2 sm:text-6xl">Player Auction 2026</h1>
          {!data && (
            <p className="mt-4 max-w-lg text-lg text-muted">
              5 teams · 35 players · 7 rounds. Import the player list to set up the auction.
            </p>
          )}
          <input ref={fileRef} type="file" accept=".xlsx,.xls,.csv" className="hidden" onChange={onFile} />
          <button
            onClick={() => fileRef.current?.click()}
            className={`font-display mt-8 flex min-h-14 items-center gap-3 rounded-2xl font-extrabold tracking-wide transition hover:brightness-105 active:scale-[0.98] ${
              data
                ? 'border-2 border-line bg-white px-6 text-xl text-navy hover:bg-paper'
                : 'bg-gradient-to-b from-[#FF9A3D] to-orange px-10 py-5 text-3xl text-white shadow-[0_12px_30px_rgba(245,130,31,0.35)] sm:text-4xl'
            }`}
          >
            {data ? <Upload size={24} /> : <FileSpreadsheet size={38} />}
            {data ? 'Import another file' : 'IMPORT EXCEL'}
          </button>
          {error && (
            <div className="mt-6 flex items-center gap-3 rounded-xl bg-lose/10 px-5 py-3 text-left text-lg font-semibold text-lose">
              <AlertTriangle className="shrink-0" /> {error}
            </div>
          )}
        </div>
        <div className="streak absolute inset-x-0 bottom-0 h-1" />
      </section>

      {!data && (
        <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <RuleBookSection />
        </main>
      )}

      {data && (
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          <div className="flex flex-wrap items-center gap-3 text-xl text-navy2">
            <CheckCircle2 size={28} className="text-win" />
            <span><b>{data.fileName}</b> · {data.players.length} players · {data.teams.filter((t) => t.name).length} teams</span>
          </div>

          {data.warnings.length > 0 && (
            <ul className="space-y-1 rounded-2xl border border-orange/30 bg-orange/10 px-5 py-4 text-lg text-[#9A4A0B]">
              {data.warnings.map((w) => (
                <li key={w} className="flex gap-2"><AlertTriangle size={20} className="mt-1 shrink-0" /> {w}</li>
              ))}
            </ul>
          )}

          <section className="card animate-rise p-5 sm:p-6">
            <h2 className="font-display text-2xl font-bold text-navy2">Teams and retained mentors</h2>
            <p className="mb-4 text-muted">Check the names — you can correct them here.</p>
            <div className="grid gap-3">
              {data.teams.map((t, i) => (
                <div key={i} className="grid grid-cols-[2.75rem_minmax(0,1fr)] items-center gap-3 sm:grid-cols-[2.75rem_minmax(0,1fr)_minmax(0,1fr)]">
                  <TeamBadge name={t.name || String(i + 1)} color={TEAM_COLORS[i % TEAM_COLORS.length]} size={40} />
                  <input
                    id={`team-${i}`}
                    value={t.name}
                    onChange={(e) => setTeam(i, 'name', e.target.value)}
                    placeholder="Team name"
                    aria-label={`Team ${i + 1} name`}
                    className="min-h-12 rounded-xl border-2 border-line bg-paper px-4 text-lg font-semibold text-navy2 outline-none focus:border-blue"
                  />
                  <input
                    id={`mentor-${i}`}
                    value={t.mentor}
                    onChange={(e) => setTeam(i, 'mentor', e.target.value)}
                    placeholder="Mentor name"
                    aria-label={`Team ${i + 1} mentor`}
                    className="col-start-2 min-h-12 rounded-xl border-2 border-line bg-paper px-4 text-lg text-navy2 outline-none focus:border-blue sm:col-start-auto"
                  />
                </div>
              ))}
            </div>
          </section>

          <section className="card animate-rise p-5 sm:p-6">
            <h2 className="font-display mb-4 text-2xl font-bold text-navy2">Players by round</h2>
            <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,19rem),1fr))]">
              {rounds.map((r) => {
                const list = data.players.filter((p) => p.round === r);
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
                      {!list.length && <li className="text-muted">No players</li>}
                    </ul>
                  </div>
                );
              })}
            </div>
          </section>

          <RuleBookSection />

          <div className="sticky bottom-0 -mx-4 flex flex-col items-center gap-2 border-t border-line bg-white/90 px-4 py-4 backdrop-blur sm:mx-0 sm:rounded-2xl sm:border">
            {problems.map((p) => (
              <div key={p} className="text-center font-semibold text-lose">{p}</div>
            ))}
            <button
              disabled={problems.length > 0}
              onClick={start}
              className="font-display flex min-h-16 w-full max-w-md items-center justify-center gap-3 rounded-2xl bg-gradient-to-b from-[#FF9A3D] to-orange text-3xl font-extrabold tracking-wide text-white shadow-[0_12px_30px_rgba(245,130,31,0.35)] transition hover:brightness-105 disabled:opacity-40"
            >
              <Play size={30} /> START AUCTION
            </button>
          </div>
        </main>
      )}
    </div>
  );
}

function RuleBookSection() {
  return (
    <section className="card animate-rise p-5 sm:p-6">
      <h2 className="font-display mb-1 flex items-center gap-2 text-2xl font-bold text-navy2">
        <BookOpen size={26} className="text-orange" /> Rule Book
      </h2>
      <p className="mb-4 text-muted">The website follows these rules automatically.</p>
      <RuleList />
    </section>
  );
}
