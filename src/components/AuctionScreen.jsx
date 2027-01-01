import { useEffect, useRef, useState } from 'react';
import { ChevronRight, CheckCircle2, Undo2, RotateCcw, Info, SkipForward, Flag, Crown, Minus, Plus, UserX, BookOpen, MonitorPlay, Radio, WifiOff, LogOut, ListFilter } from 'lucide-react';
import {
  basePriceOf, bidsOf, buyBlock, currentPlayer, currentRound, ladderFloor, lotOf, nextBid, pendingInRound, roundPlayers, roundUntouched, roundsLeft, rulesOf, teamName, teamStats, titleOf,
} from '../lib/auction.js';
import { splitBuyers } from '../lib/lists.js';
import { pts, teamColor } from '../lib/theme.js';
import { ConfirmDialog } from './Modal.jsx';
import { SearchField } from './Fields.jsx';
import PlayersDialog from './PlayersDialog.jsx';
import TeamsBoard from './TeamsBoard.jsx';
import TeamDialog from './TeamDialog.jsx';
import Logo from './Logo.jsx';
import RuleBookDialog from './RuleBook.jsx';
import { PlayerAvatar, TeamBadge, CricketBall } from './Avatar.jsx';
import { AnimatedNumber, RoundBanner, SoldCelebration } from './Effects.jsx';

export default function AuctionScreen({ state, dispatch, undo, canUndo, onReset, onPreview, liveStatus = 'off', onLogout }) {
  const [confirm, setConfirm] = useState(null); // 'sold' | 'unsold' | 'finish'
  const [teamInfo, setTeamInfo] = useState(null);
  // Quick-sale entry for the player on stage. Ignored once a different player is on stage.
  const [entry, setEntry] = useState({ playerId: null, teamId: null, price: '' });
  const [sale, setSale] = useState(null); // SOLD celebration
  const [flash, setFlash] = useState({ teamId: null, n: 0 }); // glow on the buying team's card
  const [banner, setBanner] = useState(null); // "Round 2" banner
  const [nextPick, setNextPick] = useState(null); // round chosen to follow the current one
  const [rulesOpen, setRulesOpen] = useState(false);
  const [playersOpen, setPlayersOpen] = useState(false);
  const [find, setFind] = useState(''); // team search in the control panel
  const [showBlocked, setShowBlocked] = useState(false);

  const player = currentPlayer(state);
  const round = currentRound(state);
  const pendingRound = pendingInRound(state);
  const roundList = roundPlayers(state);
  const sold = state.players.filter((p) => p.status === 'sold').length;
  const unsold = state.players.filter((p) => p.status === 'unsold').length;
  const isLastRound = state.roundIndex >= state.rounds.length - 1;
  const live = player && player.status === 'pending';
  const roundDone = !live && pendingRound.length === 0;
  // Before a round starts, and when one is finished, the auctioneer can choose among the rounds left.
  const left = roundsLeft(state);
  const next = left.includes(nextPick) ? nextPick : left[0];
  const canSwap = !roundDone && roundUntouched(state);
  const choices = roundDone ? left : canSwap ? [round, ...left] : [];

  const current = live && entry.playerId === player.id ? entry : { teamId: null, price: '' };
  const base = basePriceOf(state, player?.round || round);
  const bids = bidsOf(state);
  const team = state.teams.find((t) => t.id === current.teamId) || null;
  const teamSt = team ? teamStats(state, team.id) : null;
  // The price is never typed: it starts at the base price and moves only along the bid steps.
  const price = live ? (current.price !== '' ? Number(current.price) : base) : 0;

  // Highest price allowed right now: the selected team's max bid, or (no team yet) the best max bid
  // among teams that are allowed to buy this player. Every team keeps the base price of each player it still has to buy.
  const eligibleMax = live
    ? Math.max(0, ...state.teams
        .filter((t) => !buyBlock(state, t.id, player))
        .map((t) => teamStats(state, t.id).maxBid))
    : 0;
  const maxAllowed = teamSt ? teamSt.maxBid : eligibleMax;
  const topPrice = ladderFloor(maxAllowed, base, bids); // highest valid ladder price within the limit

  let priceError = '';
  if (live) {
    if (!eligibleMax) priceError = 'No team can buy this player. Mark UNSOLD.';
    else if (teamSt && price > teamSt.maxBid) priceError = `${team.name} can pay at most ${pts(teamSt.maxBid)}`;
    else if (!teamSt && price > eligibleMax) priceError = `No team can pay more than ${pts(eligibleMax)}`;
  }
  const canSell = live && team && price > 0 && !priceError;
  const canRaise = live && topPrice > 0 && nextBid(price, base, bids) <= topPrice;
  const canLower = live && price > base;

  const stepPrice = (dir) => {
    // Next / previous price on the bid steps, never above the highest allowed price.
    const next = dir > 0 ? Math.min(nextBid(price, base, bids), topPrice || nextBid(price, base, bids)) : ladderFloor(price - 1, base, bids) || base;
    setEntry({ ...current, playerId: player.id, price: String(next) });
  };

  // Keep the picked team visible when the team buttons scroll inside the panel.
  const teamList = useRef(null);
  useEffect(() => {
    const box = teamList.current;
    const button = box?.querySelector('[aria-pressed="true"]');
    if (!button || box.scrollHeight <= box.clientHeight) return;
    const { offsetTop: top, offsetHeight: height } = button;
    if (top < box.scrollTop || top + height > box.scrollTop + box.clientHeight) box.scrollTop = top - (box.clientHeight - height) / 2;
  }, [current.teamId, find]);

  // Tell the live viewer page which team / price is being set right now.
  const previewTeam = live ? current.teamId : null;
  const previewPlayer = live ? player.id : null;
  useEffect(() => {
    onPreview?.(previewPlayer ? { playerId: previewPlayer, teamId: previewTeam, price } : null);
  }, [onPreview, previewPlayer, previewTeam, price]);

  // Show the "next round" banner when the auction moves forward a round.
  const lastRound = useRef(state.roundIndex);
  useEffect(() => {
    if (state.roundIndex > lastRound.current) setBanner(state.rounds[state.roundIndex]);
    lastRound.current = state.roundIndex;
  }, [state.roundIndex, state.rounds]);

  const selectTeam = (t) => {
    // A blocked team can't be selected; the rejected SELL shows the reason (squad full / same round).
    if (buyBlock(state, t.id, player)) return dispatch({ type: 'SELL', teamId: t.id, amount: base });
    // Keep the price, but bring it down to this team's limit if it is higher.
    const limit = ladderFloor(teamStats(state, t.id).maxBid, base, bids) || base;
    setEntry({ ...current, playerId: player.id, teamId: t.id, price: String(Math.min(price, limit)) });
  };
  const onTeamCardClick = (t) => (live ? selectTeam(t) : setTeamInfo(t));

  const sell = () => {
    const done = { player, team, price, color: teamColor(state, team.id) };
    if (dispatch({ type: 'SELL', teamId: team.id, amount: price })) {
      setEntry({ playerId: null, teamId: null, price: '' });
      setSale({ ...done, key: player.id });
      setFlash((f) => ({ teamId: team.id, n: f.n + 1 }));
    }
    setConfirm(null);
  };

  const many = state.teams.length > 10; // compact team buttons, so SOLD stays on screen
  const huge = state.teams.length > 24; // the team buttons scroll inside the panel
  // With many teams, those that cannot buy this player are folded away. A search finds them anyway.
  const buyers = live && many ? splitBuyers(state, player, find) : { open: state.teams, blocked: [] };
  const teamButtons = showBlocked || find.trim() ? [...buyers.open, ...buyers.blocked] : buyers.open;
  const pickFirst = () => {
    if (!find.trim() || !teamButtons.length) return;
    selectTeam(teamButtons[0]);
    setFind('');
  };
  const lot = lotOf(state);
  const soldColor = player?.status === 'sold' ? teamColor(state, player.soldTo) : null;
  const hint = !live
    ? null
    : !team ? 'Pick the team that bought this player, or mark UNSOLD.'
      : priceError ? null
        : <>Set the price with <b>−</b> / <b>+</b>, then press <b>SOLD</b>.</>;

  const teamCard = (t) => {
    const st = teamStats(state, t.id);
    const color = teamColor(state, t.id);
    const on = live && current.teamId === t.id;
    const block = live ? buyBlock(state, t.id, player) : null;
    const tooExpensive = live && price > 0 && !block && price > st.maxBid;
    return (
      <div
        key={t.id}
        role="button"
        tabIndex={0}
        onClick={() => onTeamCardClick(t)}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onTeamCardClick(t)}
        className={`card relative cursor-pointer overflow-hidden p-4 pt-5 transition hover:-translate-y-0.5 ${block ? 'opacity-50 grayscale' : ''}`}
        style={on ? { outline: `3px solid ${color}`, outlineOffset: 2 } : undefined}
      >
        <div className="absolute inset-x-0 top-0 h-1.5" style={{ background: color }} />
        {flash.teamId === t.id && (
          <div key={flash.n} className="pointer-events-none absolute inset-0 animate-flash rounded-[1.25rem]" style={{ '--flash': color }} />
        )}
        <button
          onClick={(e) => { e.stopPropagation(); setTeamInfo(t); }}
          className="absolute right-2 top-3 grid h-9 w-9 place-items-center rounded-lg text-muted hover:bg-paper hover:text-navy"
          aria-label={`Show ${t.name} squad`}
        >
          <Info size={20} />
        </button>

        <div className="flex items-center gap-3 pr-8">
          <TeamBadge name={t.name} color={color} size={44} />
          <div>
            <div className="font-display text-xl font-bold leading-tight text-balance" style={{ color }}>{t.name}</div>
            <div className="flex items-start gap-1 text-sm text-muted">
              <Crown size={13} className="shrink-0 text-orange" /> <span className="leading-tight">{t.mentor}</span>
            </div>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap gap-1">
          {st.bought.map((p) => (
            <PlayerAvatar key={p.id} name={p.name} category={p.category} jersey={color} size={28} />
          ))}
          {Array.from({ length: st.slots }).map((_, i) => (
            <span key={i} className="h-7 w-7 rounded-full border-2 border-dashed border-line" />
          ))}
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center">
          <Mini label="Purse" value={<AnimatedNumber value={st.purse} />} />
          <Mini label="Max bid" value={st.slots > 0 ? <AnimatedNumber value={st.maxBid} /> : '—'} accent />
          <Mini label="Bought" value={`${st.bought.length}/${st.toBuy}`} />
        </div>

        {(on || block || tooExpensive) && (
          <div
            className={`mt-3 truncate rounded-lg px-2 py-1 text-center text-xs font-bold ${on ? 'text-white' : tooExpensive ? 'bg-lose text-white' : 'bg-paper text-muted'}`}
            style={on ? { background: color } : undefined}
          >
            {on ? 'SELECTED' : block ? block.label : `CANNOT PAY ${pts(price)}`}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="min-h-dvh pb-10">
      {/* ── Top bar ── */}
      <header className="sticky top-0 z-30 border-b border-line bg-white/90 backdrop-blur">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-6 gap-y-2 px-4 py-2.5 sm:px-6">
          <div className="flex items-center gap-3">
            <Logo size="sm" />
            <div className="hidden border-l border-line pl-3 leading-tight sm:block">
              <div className="font-display text-lg font-bold text-navy">{titleOf(state).name}</div>
              {titleOf(state).year && <div className="text-sm text-muted">Season {titleOf(state).year}</div>}
            </div>
          </div>

          <div className="flex flex-1 flex-wrap items-center gap-x-6 gap-y-2">
            <div className="min-w-[11rem]">
              <div className="flex items-baseline justify-between gap-3">
                <span className="font-display text-xl font-bold text-navy">{round}</span>
                <span className="text-sm text-muted">Round {state.roundIndex + 1} of {state.rounds.length}</span>
              </div>
              <div className="mt-1 flex gap-1">
                {state.rounds.map((r, i) => (
                  <span
                    key={r}
                    title={r}
                    className={`h-1.5 flex-1 rounded-full ${i < state.roundIndex ? 'bg-navy' : i === state.roundIndex ? 'streak' : 'bg-line'}`}
                  />
                ))}
              </div>
            </div>
            <Stat label="Sold" value={`${sold}/${state.players.length}`} />
            {unsold > 0 && <Stat label="Unsold" value={unsold} />}
            <Stat label="Left in round" value={pendingRound.length} />
          </div>

          <LivePill status={liveStatus} />
          <button
            onClick={() => setPlayersOpen(true)} title="All players" aria-label="Players"
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper"
          >
            <ListFilter size={18} /> <span className="hidden md:inline">Players</span>
          </button>
          <a
            href="/screen" aria-label="Big screen" target="_blank" rel="noreferrer" title="Open the big-screen page for a projector"
            className="flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper"
          >
            <MonitorPlay size={18} /> <span className="hidden 2xl:inline">Big screen</span>
          </a>
          <button
            onClick={() => setRulesOpen(true)} title="Rule book" aria-label="Rule book"
            className=" flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-navy hover:bg-paper"
          >
            <BookOpen size={18} /> <span className="hidden 2xl:inline">Rule book</span>
          </button>
          <button
            onClick={onReset} title="Reset auction" aria-label="Reset auction"
            className=" flex min-h-11 items-center gap-2 rounded-xl px-3 text-sm font-semibold text-muted hover:bg-lose/10 hover:text-lose"
          >
            <RotateCcw size={18} /> <span className="hidden 2xl:inline">Reset auction</span>
          </button>
          {onLogout && liveStatus !== 'off' && (
            <button onClick={onLogout} title="Log out" aria-label="Log out" className="flex min-h-11 items-center rounded-xl px-2 text-muted hover:bg-paper hover:text-navy">
              <LogOut size={18} />
            </button>
          )}
        </div>
        <div className="streak h-1" />
      </header>

      <main className="mx-auto max-w-[1440px] space-y-6 px-4 pt-5 sm:px-6">
        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(21rem,25rem)]">
          {/* ── Player on stage ── */}
          <section className="card relative flex flex-col overflow-hidden @container" aria-live="polite">
            <div className="h-2" style={{ background: soldColor || undefined }} >{!soldColor && <div className="streak h-full" />}</div>
            {/* soft brand backdrop so the stage never looks empty */}
            <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(60%_70%_at_0%_100%,rgba(76,195,222,0.10),transparent_70%),radial-gradient(50%_60%_at_100%_0%,rgba(233,72,138,0.08),transparent_70%)]" />
            <img src="/apl-logo.png" alt="" aria-hidden className="pointer-events-none absolute -bottom-6 -right-6 w-[38%] max-w-sm opacity-[0.07] mix-blend-multiply" />
            {player ? (
              <div key={player.id} className="relative flex flex-1 animate-reveal flex-col gap-5 p-5 sm:p-7">
                <div className="flex flex-wrap items-center gap-2 text-sm font-semibold">
                  <span className="rounded-full bg-navy px-3 py-1 text-white">Lot {lot} of {state.players.length}</span>
                  <span className="rounded-full bg-paper px-3 py-1 text-navy">{player.round || round}</span>
                  {player.category && <span className="rounded-full bg-orange/15 px-3 py-1 text-[#B4560C]">{player.category}</span>}
                </div>

                <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center @xl:flex-row @xl:justify-start @xl:text-left">
                  <div
                    className="aspect-square w-[clamp(120px,min(30cqi,32vh),260px)] shrink-0 animate-pop rounded-full p-1.5 shadow-[0_18px_40px_rgba(38,58,128,0.18)]"
                    style={{ background: soldColor || 'linear-gradient(135deg,#4CC3DE,#3A86D4 35%,#E9488A 70%,#F5821F)' }}
                  >
                    <PlayerAvatar name={player.name} category={player.category} jersey={soldColor} size="100%" className="rounded-full bg-white" />
                  </div>
                  <h2 className="w-full font-display text-[clamp(2.2rem,min(8.5cqi,10vh),5rem)] font-extrabold leading-[1.02] text-balance break-words text-navy2">
                    {player.name}
                  </h2>
                </div>

                {/* Info strip */}
                <div className="grid gap-3 @lg:grid-cols-[auto_minmax(0,1fr)_minmax(0,1.2fr)]">
                  <Tile label="Base price" value={pts(base)} />
                  <Tile label="Follow-up" value={player.followUp || '—'} />
                  {player.status === 'sold' ? (
                    <div className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-white" style={{ background: soldColor }}>
                      <span className="flex items-center gap-2">
                        <TeamBadge name={teamName(state, player.soldTo)} color="#ffffff33" size={36} />
                        <span className="leading-tight">
                          <span className="block text-xs font-bold tracking-widest opacity-85">SOLD TO</span>
                          <span className="font-display block text-xl font-bold">{teamName(state, player.soldTo)}</span>
                        </span>
                      </span>
                      <span className="font-display num text-3xl font-extrabold">{pts(player.price)}</span>
                    </div>
                  ) : live ? (
                    <div
                      className="flex items-center justify-between gap-3 rounded-2xl px-4 py-3 text-white transition-colors"
                      style={{ background: team ? teamColor(state, team.id) : '#263A80' }}
                    >
                      <span className="leading-tight">
                        <span className="block text-xs font-bold tracking-widest opacity-85">CURRENT PRICE</span>
                        <span className="font-display block text-lg font-bold">{team ? team.name : 'Pick a team'}</span>
                      </span>
                      <span className="font-display num text-4xl font-extrabold">{pts(price)}</span>
                    </div>
                  ) : (
                    <Tile label="Status" value={player.status === 'unsold' ? 'Unsold' : '—'} />
                  )}
                </div>
              </div>
            ) : (
              <div className="relative flex flex-1 animate-reveal flex-col items-center justify-center px-6 py-14 text-center">
                <CricketBall size={76} className="animate-float" />
                <h2 className="font-display mt-5 text-5xl font-extrabold text-navy2 sm:text-6xl">{round}</h2>
                <p className="mt-3 max-w-md text-lg text-muted">
                  {roundDone
                    ? isLastRound ? 'Every player has been auctioned. Finish the auction to see the final squads.' : `All ${roundList.length} players in this round are done.`
                    : `${pendingRound.length} player${pendingRound.length === 1 ? '' : 's'} waiting. Bring the next one on stage.`}
                </p>
              </div>
            )}
          </section>

          {/* ── Auctioneer controls (no inner scrolling) ── */}
          <aside className="board flex flex-col">
            <div className="flex flex-1 flex-col gap-4 p-4 sm:p-5 short:gap-2.5 short:pb-2">
            {live ? (
              <>
                <div>
                  <div className="mb-2 flex items-baseline justify-between short:mb-1">
                    <h3 className="font-display text-lg font-bold short:text-base">Bought by</h3>
                    {many && <span className="num text-sm text-white/65">{buyers.open.length} can buy</span>}
                  </div>
                  {many && <SearchField label="Find team, Enter to pick" value={find} onChange={setFind} onEnter={pickFirst} className="mb-2" />}
                  <div ref={teamList} className={`grid ${huge ? 'relative max-h-[max(13rem,34dvh)] overflow-y-auto overscroll-contain pr-1' : ''} ${many ? 'grid-cols-3 gap-1.5' : 'grid-cols-2 gap-2 short:gap-1.5'}`}>
                    {teamButtons.map((t) => {
                      const block = buyBlock(state, t.id, player);
                      const on = current.teamId === t.id;
                      const color = teamColor(state, t.id);
                      return (
                        <button
                          key={t.id}
                          onClick={() => selectTeam(t)}
                          aria-pressed={on}
                          title={block ? block.message : t.name}
                          style={many ? { borderLeft: `6px solid ${color}` } : undefined}
                          className={`flex items-center gap-2 rounded-xl border-2 text-left transition ${many ? 'min-h-11 px-1.5 py-0.5' : 'min-h-14 px-2 py-1.5 short:min-h-12 short:py-1'} ${
                            on ? 'border-white bg-white text-navy2 shadow-lg' : block ? 'border-transparent bg-white/5 opacity-40' : 'border-white/15 bg-white/10 hover:bg-white/20'
                          }`}
                        >
                          {!many && <TeamBadge name={t.name} color={color} size={30} />}
                          <span className="flex-1 leading-tight">
                            <span className={`block font-semibold ${many ? 'line-clamp-2 text-sm leading-tight break-words' : 'text-[0.95rem]'}`}>{t.name}</span>
                            <span className={`num block text-xs ${many ? 'truncate' : ''} ${on ? 'text-muted' : 'text-white/65'}`}>
                              {block ? block.label : `max ${pts(teamStats(state, t.id).maxBid)}`}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {many && !teamButtons.length && <p className="py-3 text-center text-sm text-white/75">{find.trim() ? 'No team with this name.' : 'No team can buy this player.'}</p>}
                  {buyers.blocked.length > 0 && !find.trim() && (
                    <button onClick={() => setShowBlocked(!showBlocked)} aria-expanded={showBlocked} className="mt-1.5 min-h-10 w-full rounded-lg text-sm font-semibold text-white/75 hover:bg-white/10">
                      {showBlocked ? 'Hide' : 'Show'} {buyers.blocked.length} that cannot buy
                    </button>
                  )}
                </div>

                <div className={many ? 'order-first' : undefined}>
                  <h3 className="font-display mb-2 text-lg font-bold short:mb-1 short:text-base">Final price</h3>
                  <div className="flex items-stretch gap-2">
                    <button onClick={() => stepPrice(-1)} disabled={!canLower} className="grid w-16 place-items-center rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30" aria-label="Lower price">
                      <Minus size={28} />
                    </button>
                    <output
                      id="final-price"
                      aria-label="Final price"
                      className="font-display num flex min-h-16 flex-1 items-center justify-center rounded-xl bg-white text-5xl short:min-h-13 short:text-4xl font-extrabold text-navy2"
                    >
                      {pts(price)}
                    </output>
                    <button onClick={() => stepPrice(1)} disabled={!canRaise} className="grid w-16 place-items-center rounded-xl bg-white/10 hover:bg-white/20 disabled:opacity-30" aria-label="Raise price">
                      <Plus size={28} />
                    </button>
                  </div>
                  <p className={`mt-1.5 min-h-5 text-center text-sm short:mt-1 short:text-xs ${priceError ? 'font-semibold text-[#FFB4B4]' : 'text-white/65'}`}>
                    {priceError || `Steps follow the rules · highest allowed ${pts(topPrice)}`}
                  </p>
                </div>
              </>
            ) : roundDone ? (
              <p className="text-white/75">{isLastRound ? 'All rounds are complete.' : `${round} is complete.`}</p>
            ) : (
              <p className="text-white/75">
                {player ? `${player.name} is ${player.status}. ` : ''}
                {pendingRound.length} player{pendingRound.length === 1 ? '' : 's'} left in {round}.
              </p>
            )}
            {choices.length > 1 && (
              <RoundChoice
                state={state} rounds={choices} selected={roundDone ? next : round}
                title={roundDone ? 'Which round is next?' : 'Which round now?'}
                onSelect={(r) => (roundDone ? setNextPick(r) : r !== round && dispatch({ type: 'CHOOSE_ROUND', round: r }))}
              />
            )}
            </div>

            {/* Main button + UNDO. On phones, and with many teams, this bar sticks to the bottom of the screen. */}
            <div className={`sticky bottom-0 rounded-b-[1.25rem] border-t border-white/10 bg-navy2/95 p-4 backdrop-blur sm:px-5 short:pt-3 short:pb-3 ${many ? '' : 'lg:static lg:bg-transparent'}`}>
              <div className="flex gap-2">
                {live ? (
                  <BigButton onClick={() => setConfirm('sold')} disabled={!canSell} icon={CheckCircle2}>SOLD</BigButton>
                ) : roundDone ? (
                  <BigButton
                    icon={isLastRound ? Flag : SkipForward}
                    onClick={() => (isLastRound ? setConfirm('finish') : dispatch({ type: 'NEXT_ROUND', round: next }))}
                  >
                    {isLastRound ? 'FINISH' : 'NEXT ROUND'}
                  </BigButton>
                ) : (
                  <BigButton icon={ChevronRight} onClick={() => dispatch({ type: 'NEXT_PLAYER' })}>NEXT PLAYER</BigButton>
                )}
                {live && (
                  <button
                    onClick={() => setConfirm('unsold')}
                    className="flex w-22 shrink-0 flex-col items-center justify-center rounded-2xl border-2 border-white/25 font-display text-base font-bold hover:bg-white/10"
                  >
                    <UserX size={24} /> UNSOLD
                  </button>
                )}
                <button
                  onClick={undo}
                  disabled={!canUndo}
                  aria-label="UNDO"
                  title="Undo the last action"
                  className="flex w-20 shrink-0 flex-col items-center justify-center rounded-2xl border-2 border-white/25 font-display text-base font-bold hover:bg-white/10 disabled:opacity-30"
                >
                  <Undo2 size={24} /> UNDO
                </button>
              </div>
              {live && hint && <p className="mt-2 text-center text-sm text-white/75 short:text-xs">{hint}</p>}
            </div>
          </aside>
        </div>

        <TeamsBoard
          state={state} player={live ? player : null} price={price} selectedId={live ? current.teamId : null} flash={flash}
          onOpen={onTeamCardClick} onInfo={setTeamInfo} card={teamCard}
        />
      </main>

      {confirm === 'sold' && canSell && (
        <ConfirmDialog title="Confirm sale" confirmText="YES, SOLD" onCancel={() => setConfirm(null)} onConfirm={sell}>
          Sell <b>{player.name}</b> to <b style={{ color: teamColor(state, team.id) }}>{team.name}</b> for <b>{pts(price)}</b> points?
        </ConfirmDialog>
      )}
      {confirm === 'unsold' && live && (
        <ConfirmDialog
          title="Mark unsold?"
          confirmText="YES, UNSOLD"
          onCancel={() => setConfirm(null)}
          onConfirm={() => { dispatch({ type: 'UNSOLD' }); setConfirm(null); }}
        >
          No team buys <b>{player.name}</b>. Unsold players can be auctioned again after the last round.
        </ConfirmDialog>
      )}
      {confirm === 'finish' && (
        <ConfirmDialog
          title="Finish auction?"
          confirmText="SHOW RESULTS"
          onCancel={() => setConfirm(null)}
          onConfirm={() => { dispatch({ type: 'NEXT_ROUND' }); setConfirm(null); }}
        >
          All rounds are complete. Show the final squads?
          {unsold > 0 && <> You can auction the <b>{unsold} unsold</b> player{unsold === 1 ? '' : 's'} again from there.</>}
        </ConfirmDialog>
      )}
      {teamInfo && <TeamDialog state={state} team={teamInfo} onClose={() => setTeamInfo(null)} />}
      {sale && <SoldCelebration key={sale.key} sale={sale} onClose={() => setSale(null)} />}
      {playersOpen && <PlayersDialog state={state} onClose={() => setPlayersOpen(false)} />}
      {rulesOpen && <RuleBookDialog rules={rulesOf(state)} onClose={() => setRulesOpen(false)} />}
      {banner && <RoundBanner text={banner} onDone={() => setBanner(null)} />}
    </div>
  );
}

function RoundChoice({ state, rounds, selected, title, onSelect }) {
  return (
    <div role="group" aria-label={title}>
      <h3 className="font-display mb-2 text-lg font-bold">{title}</h3>
      <div className={`grid grid-cols-2 gap-2 ${rounds.length > 10 ? 'max-h-[45dvh] overflow-y-auto overscroll-contain pr-1' : ''}`}>
        {rounds.map((r) => {
          const on = r === selected;
          const count = state.players.filter((p) => p.pool === r).length;
          return (
            <button
              key={r}
              onClick={() => onSelect(r)}
              aria-pressed={on}
              className={`min-h-14 rounded-xl border-2 px-3 py-1.5 text-left leading-tight transition ${on ? 'border-white bg-white text-navy2 shadow-lg' : 'border-white/15 bg-white/10 hover:bg-white/20'}`}
            >
              <span className="block font-semibold break-words">{r}</span>
              <span className={`num block text-xs ${on ? 'text-muted' : 'text-white/65'}`}>{count} player{count === 1 ? '' : 's'} · base {pts(basePriceOf(state, r))}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

function LivePill({ status }) {
  const look = {
    live: ['bg-win/10 text-win', 'LIVE', true],
    sending: ['bg-paper text-muted', 'Connecting…', false],
    error: ['bg-lose/10 text-lose', 'Offline – retrying', false],
    denied: ['bg-lose/10 text-lose', 'Log in again', false],
    off: ['bg-paper text-muted', 'Not broadcasting', false],
  }[status] || ['bg-paper text-muted', status, false];
  return (
    <span
      className={`ml-auto flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-bold ${look[0]}`}
      title="Live viewer page status. The auction keeps working even when this is offline."
    >
      {look[2] ? <Radio size={16} className="animate-pulse" /> : <WifiOff size={16} />}
      <span className="hidden sm:inline">{look[1]}</span>
    </span>
  );
}

function Stat({ label, value }) {
  return (
    <div className="leading-tight">
      <div className="text-xs font-semibold text-muted">{label}</div>
      <div className="font-display num text-xl font-bold text-navy">{value}</div>
    </div>
  );
}

function Tile({ label, value }) {
  return (
    <div className="rounded-2xl border border-line bg-white/80 px-4 py-3 leading-tight">
      <div className="text-xs font-bold tracking-widest text-muted uppercase">{label}</div>
      <div className="font-display mt-1 text-2xl font-bold text-navy break-words">{value}</div>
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

function BigButton({ children, icon: Icon, ...props }) {
  return (
    <button
      {...props}
      className="font-display flex min-h-16 flex-1 items-center justify-center gap-3 rounded-2xl bg-gradient-to-b from-[#FF9A3D] to-orange px-4 text-3xl font-extrabold tracking-wide text-white shadow-[0_10px_24px_rgba(245,130,31,0.35)] transition hover:brightness-105 active:scale-[0.98] disabled:bg-none disabled:bg-white/10 disabled:text-white/35 disabled:shadow-none disabled:active:scale-100"
    >
      {Icon && <Icon size={30} className="shrink-0" />}
      {children}
    </button>
  );
}
