import { useEffect, useRef, useState } from 'react';
import { Crown, Radio, WifiOff, Trophy, Gavel, BookOpen } from 'lucide-react';
import RuleBookDialog, { RuleList } from './RuleBook.jsx';
import { RULES, currentPlayer, currentRound, pendingInRound, teamName, teamStats } from '../lib/auction.js';
import { pts, teamColor } from '../lib/theme.js';
import { useLiveFeed } from '../lib/live.js';
import { roundsOf, useAuctionData } from '../lib/data.js';
import { PlayersByRound } from './ImportScreen.jsx';
import { TEAM_COLORS } from '../lib/theme.js';
import Logo from './Logo.jsx';
import { PlayerAvatar, TeamBadge, CricketBall } from './Avatar.jsx';
import { AnimatedNumber, RoundBanner, SoldCelebration } from './Effects.jsx';

/** Read-only live page for participants. Polls the feed the auctioneer publishes. */
export default function ViewerScreen() {
  const { feed, error } = useLiveFeed();
  const state = feed?.state || null;
  const preview = feed?.preview || null;

  // Celebrate new sales and new rounds (not on the first load).
  const [sale, setSale] = useState(null);
  const [banner, setBanner] = useState(null);
  const [rulesOpen, setRulesOpen] = useState(false);
  const prev = useRef(null);
  useEffect(() => {
    if (!state || state.phase === 'import') { prev.current = null; return; }
    const before = prev.current;
    prev.current = { sold: new Set(state.players.filter((p) => p.status === 'sold').map((p) => p.id)), round: state.roundIndex };
    if (!before) return;
    const fresh = state.players.find((p) => p.status === 'sold' && !before.sold.has(p.id));
    if (fresh) {
      const team = state.teams.find((t) => t.id === fresh.soldTo);
      if (team) setSale({ key: fresh.id, player: fresh, team, price: fresh.price, color: teamColor(state, team.id) });
    }
    if (state.phase === 'auction' && state.roundIndex > before.round) setBanner(state.rounds[state.roundIndex]);
  }, [state]);

  if (!state || state.phase === 'import') {
    return (
<PreAuction error={error} />
    );
  }

  const results = state.phase === 'results';
  const player = currentPlayer(state);
  const round = currentRound(state);
  const sold = state.players.filter((p) => p.status === 'sold').length;
  const live = !results && player && player.status === 'pending';
  const pv = live && preview && preview.playerId === player.id ? preview : null;
  const pvTeam = pv?.teamId ? state.teams.find((t) => t.id === pv.teamId) : null;
  const soldColor = player?.status === 'sold' ? teamColor(state, player.soldTo) : null;
  const lot = player ? state.players.findIndex((p) => p.id === player.id) + 1 : 0;

  return (
    <div className="min-h-dvh pb-10">
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo size="sm" />
            <div className="hidden border-l border-line pl-3 leading-tight sm:block">
              <div className="font-display text-lg font-bold text-navy">Player Auction</div>
              <div className="text-sm text-muted">Season 2026</div>
            </div>
          </div>
          <div className="flex flex-1 flex-wrap items-center gap-x-6 gap-y-2">
            {results ? (
              <span className="font-display flex items-center gap-2 text-2xl font-bold text-navy"><Trophy className="text-orange" /> Final squads</span>
            ) : (
              <div className="min-w-[10rem]">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="font-display text-xl font-bold text-navy">{round}</span>
                  <span className="text-sm text-muted">{state.roundIndex + 1}/{state.rounds.length}</span>
                </div>
                <div className="mt-1 flex gap-1">
                  {state.rounds.map((r, i) => (
                    <span key={r} className={`h-1.5 flex-1 rounded-full ${i < state.roundIndex ? 'bg-navy' : i === state.roundIndex ? 'streak' : 'bg-line'}`} />
                  ))}
                </div>
              </div>
            )}
            <div className="leading-tight">
              <div className="text-xs font-semibold text-muted">Sold</div>
              <div className="font-display num text-xl font-bold text-navy">{sold}/{state.players.length}</div>
            </div>
          </div>
          <button onClick={() => setRulesOpen(true)} className="flex min-h-10 items-center gap-1.5 rounded-xl px-2 text-sm font-semibold text-navy hover:bg-paper">
            <BookOpen size={18} /> Rules
          </button>
          <span className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ${error ? 'bg-lose/10 text-lose' : 'bg-win/10 text-win'}`}>
            {error ? <WifiOff size={16} /> : <Radio size={16} className="animate-pulse" />} {error ? 'Reconnecting' : 'LIVE'}
          </span>
        </div>
        <div className="streak h-1" />
      </header>

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 pt-5 sm:px-6">
        {!results && (
          <section className="card relative overflow-hidden @container" aria-live="polite">
            <div className="h-2" style={{ background: soldColor || undefined }}>{!soldColor && <div className="streak h-full" />}</div>
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_0%_100%,rgba(76,195,222,0.10),transparent_70%),radial-gradient(50%_60%_at_100%_0%,rgba(233,72,138,0.08),transparent_70%)]" />
            {player ? (
              <div key={player.id} className="relative flex animate-reveal flex-col gap-5 p-5 sm:p-7">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  <span className="rounded-full bg-navy px-3 py-1 text-white">Lot {lot} of {state.players.length}</span>
                  <span className="rounded-full bg-paper px-3 py-1 text-navy">{player.round || round}</span>
                  {player.category && <span className="rounded-full bg-orange/15 px-3 py-1 text-[#B4560C]">{player.category}</span>}
                </div>
                <div className="flex flex-col items-center gap-6 text-center @xl:flex-row @xl:text-left">
                  <div
                    className="aspect-square w-[clamp(120px,30cqi,240px)] shrink-0 animate-pop rounded-full p-1.5 shadow-[0_18px_40px_rgba(38,58,128,0.18)]"
                    style={{ background: soldColor || 'linear-gradient(135deg,#4CC3DE,#3A86D4 35%,#E9488A 70%,#F5821F)' }}
                  >
                    <PlayerAvatar name={player.name} category={player.category} jersey={soldColor} size="100%" className="rounded-full bg-white" />
                  </div>
                  <div className="w-full">
                    <h1 className="font-display text-[clamp(2.2rem,8.5cqi,5rem)] font-extrabold leading-[1.02] text-balance break-words text-navy2">{player.name}</h1>
                    {player.followUp && <p className="mt-2 text-lg text-muted">Follow-up: <b className="text-navy">{player.followUp}</b></p>}
                  </div>
                </div>

                {player.status === 'sold' ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 text-white" style={{ background: soldColor }}>
                    <span className="flex items-center gap-3">
                      <TeamBadge name={teamName(state, player.soldTo)} color="#ffffff33" size={44} />
                      <span className="leading-tight">
                        <span className="block text-xs font-bold tracking-widest opacity-85">SOLD TO</span>
                        <span className="font-display block text-2xl font-bold">{teamName(state, player.soldTo)}</span>
                      </span>
                    </span>
                    <span className="font-display num text-4xl font-extrabold">{pts(player.price)}</span>
                  </div>
                ) : (
                  <div
                    className="flex flex-wrap items-center justify-between gap-3 rounded-2xl px-5 py-4 text-white transition-colors"
                    style={{ background: pvTeam ? teamColor(state, pvTeam.id) : '#263A80' }}
                  >
                    <span className="flex items-center gap-3 leading-tight">
                      <Gavel size={30} className="shrink-0 animate-pulse" />
                      <span>
                        <span className="block text-xs font-bold tracking-widest opacity-85">{pvTeam ? 'CURRENT BID' : 'BIDDING NOW'}</span>
                        <span className="font-display block text-2xl font-bold">{pvTeam ? pvTeam.name : `Base price ${pts(RULES.BASE_PRICE)}`}</span>
                      </span>
                    </span>
                    {pvTeam && <span className="font-display num text-4xl font-extrabold">{pts(pv.price)}</span>}
                  </div>
                )}
              </div>
            ) : (
              <div className="relative flex flex-col items-center px-6 py-12 text-center">
                <CricketBall size={64} className="animate-float" />
                <h1 className="font-display mt-4 text-5xl font-extrabold text-navy2">{round}</h1>
                <p className="mt-2 text-lg text-muted">
                  {pendingInRound(state).length ? 'Next player coming up…' : 'Round complete. Next round coming up…'}
                </p>
              </div>
            )}
          </section>
        )}

        <section>
          {!results && <h2 className="font-display mb-3 text-2xl font-bold text-navy">Teams</h2>}
          <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))]">
            {state.teams.map((t) => <TeamCard key={t.id} state={state} team={t} highlight={pvTeam?.id === t.id} />)}
          </div>
        </section>
      </main>

      {sale && <SoldCelebration key={sale.key} sale={sale} onClose={() => setSale(null)} />}
      {banner && <RoundBanner text={banner} onDone={() => setBanner(null)} />}
      {rulesOpen && <RuleBookDialog onClose={() => setRulesOpen(false)} />}
    </div>
  );
}

function TeamCard({ state, team, highlight }) {
  const st = teamStats(state, team.id);
  const color = teamColor(state, team.id);
  return (
    <div className="card relative overflow-hidden p-4 pt-5" style={highlight ? { outline: `3px solid ${color}`, outlineOffset: 2 } : undefined}>
      <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: color }} />
      <div className="flex items-center gap-3">
        <TeamBadge name={team.name} color={color} size={44} />
        <div>
          <div className="font-display text-xl font-bold leading-tight" style={{ color }}>{team.name}</div>
          <div className="flex items-start gap-1 text-sm text-muted"><Crown size={13} className="mt-0.5 shrink-0 text-orange" /> {team.mentor}</div>
        </div>
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 border-y border-line py-2.5 text-center">
        <Mini label="Purse" value={<AnimatedNumber value={st.purse} />} />
        <Mini label="Max bid" value={st.slots > 0 ? pts(st.maxBid) : '—'} accent />
        <Mini label="Bought" value={`${st.bought.length}/${RULES.PLAYERS_TO_BUY}`} />
      </div>
      <ul className="mt-2 space-y-1">
        {st.bought.map((p) => (
          <li key={p.id} className="flex items-center gap-2 text-sm">
            <PlayerAvatar name={p.name} category={p.category} jersey={color} size={26} />
            <span className="flex-1 leading-tight text-navy2">{p.name}</span>
            <span className="num font-semibold text-navy">{pts(p.price)}</span>
          </li>
        ))}
        {Array.from({ length: st.slots }).map((_, i) => (
          <li key={i} className="flex items-center gap-2 text-sm text-line">
            <span className="h-[26px] w-[26px] rounded-full border-2 border-dashed border-line" /> <span className="text-muted/60">Open slot</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Mini({ label, value, accent }) {
  return (
    <div>
      <div className="text-xs text-muted">{label}</div>
      <div className={`font-display num text-lg font-bold ${accent ? 'text-[#C2410C]' : 'text-navy2'}`}>{value}</div>
    </div>
  );
}

/** Before the auction starts: every team and every player, from the built-in Excel file. */
function PreAuction({ error }) {
  const { data } = useAuctionData();
  const teams = data ? data.teams.filter((t) => t.name.trim()) : [];
  return (
    <div className="min-h-dvh pb-10">
      <section className="relative overflow-hidden bg-white py-8">
        <div className="streak absolute inset-x-0 top-0 h-2" />
        <div className="mx-auto flex max-w-3xl flex-col items-center px-4 text-center">
          <Logo size="md" />
          <h1 className="font-display mt-5 text-4xl font-extrabold text-navy2 sm:text-6xl">Auction starts soon</h1>
          <p className="mt-3 max-w-md text-lg text-muted">Keep this page open. It updates live as soon as the auction begins.</p>
          <span className={`mt-5 flex items-center gap-2 rounded-full px-4 py-2 font-bold ${error ? 'bg-lose/10 text-lose' : 'bg-win/10 text-win'}`}>
            {error ? <WifiOff size={18} /> : <Radio size={18} className="animate-pulse" />} {error ? 'Reconnecting…' : 'Waiting for the auction'}
          </span>
        </div>
        <div className="streak absolute inset-x-0 bottom-0 h-1" />
      </section>
      {data && (
        <main className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
          <section className="card p-5 sm:p-6">
            <h2 className="font-display mb-4 text-2xl font-bold text-navy2">Teams and mentors</h2>
            <div className="grid gap-3 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))]">
              {teams.map((t, i) => (
                <div key={t.name} className="flex items-center gap-3 rounded-2xl bg-paper p-3">
                  <TeamBadge name={t.name} color={TEAM_COLORS[i % TEAM_COLORS.length]} size={42} />
                  <div className="leading-tight">
                    <div className="font-display text-lg font-bold" style={{ color: TEAM_COLORS[i % TEAM_COLORS.length] }}>{t.name}</div>
                    <div className="flex items-start gap-1 text-sm text-muted"><Crown size={13} className="mt-0.5 shrink-0 text-orange" /> {t.mentor}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
          <PlayersByRound players={data.players} rounds={roundsOf(data.players)} />
          <section className="card p-5 sm:p-6">
            <h2 className="font-display mb-4 flex items-center gap-2 text-2xl font-bold text-navy2">
              <BookOpen size={26} className="text-orange" /> Auction rules
            </h2>
            <RuleList />
          </section>
        </main>
      )}
    </div>
  );
}
