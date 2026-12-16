import { Play, AlertTriangle, CheckCircle2, BookOpen, Crown } from 'lucide-react';
import { roundsOf, useAuctionData } from '../lib/data.js';
import { RULES } from '../lib/auction.js';
import { PlayerAvatar, TeamBadge } from './Avatar.jsx';
import Logo from './Logo.jsx';
import { RuleList } from './RuleBook.jsx';
import { TEAM_COLORS } from '../lib/theme.js';

export default function ImportScreen({ onStart }) {
  // Players and teams come from the Excel file built into the website (see src/lib/data.js).
  const { data, error } = useAuctionData();

  const teams = data ? data.teams.filter((t) => t.name.trim()) : [];
  const names = teams.map((t) => t.name.trim().toLowerCase());
  const problems = [];
  if (data) {
    if (!data.players.length) problems.push('No players found in the Excel file.');
    if (teams.length !== RULES.TEAMS) problems.push(`Exactly ${RULES.TEAMS} teams are needed in the Excel file (found ${teams.length}).`);
    if (new Set(names).size !== names.length) problems.push('Team names in the Excel file must be different.');
    if (teams.some((t) => !t.mentor.trim())) problems.push('Every team needs a mentor name in the Excel file.');
  }
  const rounds = data ? roundsOf(data.players) : [];

  const start = () =>
    onStart({ teams: teams.map((t) => ({ name: t.name.trim(), mentor: t.mentor.trim() })), players: data.players });

  return (
    <div className="min-h-dvh">
      {/* Hero */}
      <section className="relative overflow-hidden bg-white py-8">
        <div className="streak absolute inset-x-0 top-0 h-2" />
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center">
          <div className="animate-reveal"><Logo size="md" /></div>
          <h1 className="font-display mt-6 text-4xl font-extrabold leading-[1.05] text-navy2 sm:text-6xl">Player Auction 2026</h1>
          {data && (
            <p className="mt-3 flex items-center gap-2 text-lg text-muted">
              <CheckCircle2 size={22} className="text-win" /> {data.players.length} players · {teams.length} teams · {rounds.filter((r) => data.players.some((p) => p.round === r)).length} rounds loaded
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

      {data && (
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          {data.warnings.length > 0 && (
            <ul className="space-y-1 rounded-2xl border border-orange/30 bg-orange/10 px-5 py-4 text-lg text-[#9A4A0B]">
              {data.warnings.map((w) => (
                <li key={w} className="flex gap-2"><AlertTriangle size={20} className="mt-1 shrink-0" /> {w}</li>
              ))}
            </ul>
          )}

          <section className="card animate-rise p-5 sm:p-6">
            <h2 className="font-display mb-4 text-2xl font-bold text-navy2">Teams and retained mentors</h2>
            <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))]">
              {teams.map((t, i) => (
                <div key={t.name} className="flex items-center gap-3 rounded-2xl bg-paper p-3">
                  <TeamBadge name={t.name} color={TEAM_COLORS[i % TEAM_COLORS.length]} size={42} />
                  <div className="leading-tight">
                    <div className="font-display text-lg font-bold" style={{ color: TEAM_COLORS[i % TEAM_COLORS.length] }}>{t.name}</div>
                    <div className="flex items-start gap-1 text-sm text-muted"><Crown size={13} className="mt-0.5 shrink-0 text-orange" /> {t.mentor || '—'}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          <PlayersByRound players={data.players} rounds={rounds} />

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

/** All players grouped by round (also used on the live viewer page before the auction). */
export function PlayersByRound({ players, rounds }) {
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
