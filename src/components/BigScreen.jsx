import { useEffect, useState } from 'react';
import { Radio, WifiOff } from 'lucide-react';
import { basePriceOf, currentPlayer, currentRound, teamName, teamStats, titleOf } from '../lib/auction.js';
import { useCelebrations } from '../lib/celebrate.js';
import { useLiveFeed } from '../lib/live.js';
import { pts, teamColor } from '../lib/theme.js';
import { CricketBall, PlayerAvatar, TeamBadge } from './Avatar.jsx';
import { AnimatedNumber, RoundBanner, SoldCelebration } from './Effects.jsx';
import Highlights from './Highlights.jsx';
import Logo from './Logo.jsx';

/** /screen → projector page: player, current bid and team purses in large text. */
export default function BigScreen() {
  const { feed, error } = useLiveFeed();
  const state = feed?.state?.phase && feed.state.phase !== 'import' ? feed.state : null;
  const { sale, banner, closeSale, closeBanner } = useCelebrations(state);

  if (!state) {
    return (
      <div className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 text-center">
        <Logo size="lg" />
        <p className="font-display text-4xl font-bold text-navy">{error ? 'Connecting…' : 'The auction will start soon'}</p>
      </div>
    );
  }

  const results = state.phase === 'results';
  const sold = state.players.filter((p) => p.status === 'sold').length;
  return (
    <div className="flex min-h-dvh flex-col lg:h-dvh">
      <header className="flex flex-wrap items-center gap-x-8 gap-y-2 bg-white px-6 py-2">
        <Logo size="sm" />
        <span className="font-display text-3xl font-bold text-navy2">{titleOf(state).full}</span>
        <span className="font-display ml-auto text-3xl font-bold text-navy">{results ? 'Final result' : currentRound(state)}</span>
        <span className="num text-xl font-semibold text-muted">{sold}/{state.players.length} sold</span>
        <span className={error ? 'text-lose' : 'text-win'} title={error ? 'Reconnecting' : 'Live'}>{error ? <WifiOff size={28} /> : <Radio size={28} />}</span>
      </header>
      <div className="streak h-1.5 shrink-0" />

      <main className="flex min-h-0 flex-1 flex-col gap-4 p-4 lg:p-6">
        {results ? <div className="flex flex-1 flex-col justify-center"><Highlights state={state} /></div> : <Stage state={state} preview={feed.preview} />}
        <TeamTiles state={state} activeId={results ? null : feed.preview?.teamId} />
      </main>

      {sale && <SoldCelebration key={sale.key} sale={sale} onClose={closeSale} />}
      {banner && <RoundBanner text={banner} onDone={closeBanner} />}
    </div>
  );
}

function Stage({ state, preview }) {
  const player = currentPlayer(state);
  if (!player) {
    return (
      <section className="card flex flex-1 flex-col items-center justify-center p-8 text-center">
        <CricketBall size={90} className="animate-float" />
        <h1 className="font-display mt-6 text-[clamp(3rem,8vw,8rem)] leading-none font-extrabold text-navy2">{currentRound(state)}</h1>
        <p className="mt-4 text-3xl text-muted">Next player coming up…</p>
      </section>
    );
  }
  const soldTo = player.status === 'sold' ? player.soldTo : null;
  const bid = player.status === 'pending' && preview?.playerId === player.id && preview.teamId ? preview : null;
  const teamId = soldTo || bid?.teamId;
  const unsold = player.status === 'unsold';
  const label = soldTo ? 'SOLD TO' : unsold ? 'NO BUYER' : bid ? 'CURRENT BID' : 'BASE PRICE';
  const amount = soldTo ? player.price : bid ? bid.price : basePriceOf(state, player.round);
  return (
    <section key={player.id} className="card grid min-h-0 flex-1 animate-reveal items-stretch overflow-hidden lg:grid-cols-[minmax(0,3fr)_minmax(0,2fr)]">
      <div className="flex flex-col items-center justify-center gap-6 p-6 text-center lg:flex-row lg:text-left">
        <div className="aspect-square w-[clamp(140px,min(20vw,38vh),420px)] shrink-0">
          <PlayerAvatar name={player.name} category={player.category} jersey={teamId ? teamColor(state, teamId) : null} size="100%" />
        </div>
        <div className="w-full">
          <h1 className="font-display text-[clamp(2.5rem,min(5.2vw,11vh),7rem)] leading-[1.02] font-extrabold text-balance break-words text-navy2">{player.name}</h1>
          <p className="mt-3 text-[clamp(1.25rem,2vw,2.25rem)] font-semibold text-muted">{[player.category, player.round].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <div
        className="flex flex-col items-center justify-center gap-2 p-6 text-center text-white transition-colors"
        style={{ background: unsold ? '#5F6B8C' : teamId ? teamColor(state, teamId) : '#263A80' }}
      >
        <div className="text-2xl font-bold tracking-widest opacity-85">{label}</div>
        <div className="font-display num text-[clamp(4rem,min(9vw,20vh),11rem)] leading-none font-extrabold">{unsold ? 'UNSOLD' : pts(amount)}</div>
        {teamId && <div className="font-display text-[clamp(1.75rem,3vw,3.5rem)] leading-tight font-bold text-balance">{teamName(state, teamId)}</div>}
      </div>
    </section>
  );
}

const PAGE = 40; // tiles that stay readable on a projector

/** Every team's purse. More than 40 teams take turns; the page with the bidding team is shown at once. */
function TeamTiles({ state, activeId }) {
  const pages = Math.ceil(state.teams.length / PAGE);
  const size = Math.ceil(state.teams.length / pages); // pages of equal height
  const [turn, setTurn] = useState(0);
  const activeAt = state.teams.findIndex((t) => t.id === activeId);
  useEffect(() => {
    if (pages < 2) return;
    if (activeAt >= 0) { setTurn(Math.floor(activeAt / size)); return; }
    const timer = setInterval(() => setTurn((x) => x + 1), 8000);
    return () => clearInterval(timer);
  }, [pages, size, activeAt]);

  const page = turn % pages;
  const teams = state.teams.slice(page * size, (page + 1) * size);
  const n = size;
  return (
    <div className="shrink-0">
      {pages > 1 && (
        <p className="num mb-1.5 text-right text-lg font-semibold text-muted">
          Teams {page * size + 1}–{page * size + teams.length} of {state.teams.length}
        </p>
      )}
      <div
        className={`grid grid-cols-2 ${n > 12 ? 'gap-2' : 'gap-3'} lg:[grid-template-columns:repeat(var(--cols),minmax(0,1fr))]`}
        style={{ '--cols': n > 30 ? 10 : n > 12 ? Math.ceil(n / 3) : n > 6 ? Math.ceil(n / 2) : n }}
      >
        {teams.map((t) => <TeamTile key={t.id} state={state} team={t} compact={n > 6} tiny={n > 12} active={activeId === t.id} />)}
      </div>
    </div>
  );
}

function TeamTile({ state, team, compact, tiny, active }) {
  const st = teamStats(state, team.id);
  const color = teamColor(state, team.id);
  return (
    <div className="card overflow-hidden" style={active ? { outline: `5px solid ${color}` } : undefined}>
      <div className="h-2" style={{ background: color }} />
      <div className={tiny ? 'px-2 py-1' : compact ? 'px-3 py-2' : 'p-4'}>
        <div className="flex items-center gap-2">
          {!tiny && <TeamBadge name={team.name} color={color} size={compact ? 30 : 40} />}
          <div className={`font-display flex-1 truncate font-bold ${tiny ? 'text-base leading-tight' : 'text-xl'}`} style={{ color }}>{team.name}</div>
        </div>
        <div className="mt-1 flex items-end justify-between gap-2">
          <div className={`font-display num leading-none font-extrabold text-navy2 ${tiny ? 'text-2xl' : compact ? 'text-3xl' : 'text-4xl'}`}><AnimatedNumber value={st.purse} /></div>
          <div className="num text-lg font-semibold text-muted">{st.bought.length}/{st.toBuy}</div>
        </div>
      </div>
    </div>
  );
}
