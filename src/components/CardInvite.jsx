import { useEffect, useRef, useState } from 'react';
import { Camera, IdCard, Palette, Search, Send } from 'lucide-react';
import { drawCard } from '../lib/cards/designs.js';
import { ADJUST, loadFonts, loadLogo } from '../lib/cards/kit.js';

const STEPS = [
  [Search, 'Find your name', 'Players, captains and mentors are all there.'],
  [Camera, 'Add your photo', 'It stays only on your phone.'],
  [Palette, 'Pick a design', 'Ten cricket designs: stadium, red ball, jersey and more.'],
  [Send, 'Share to WhatsApp', 'Put it on your status, or save it as your profile photo.'],
];
const FAN = [
  { design: 'comic', turn: '-rotate-[11deg] -translate-x-[62%] translate-y-[5%]' },
  { design: 'leather', turn: 'rotate-[11deg] translate-x-[62%] translate-y-[5%]' },
  { design: 'strike', turn: 'z-10 scale-110' },
];

/** Invitation to make a card, with three real cards of people from the teams. */
export default function CardInvite({ people, title, onStart }) {
  const league = people[0]?.league;
  return (
    <section className="board relative overflow-hidden">
      <div className="streak h-2" />
      <div className="grid items-center gap-x-10 gap-y-8 px-5 py-8 sm:px-10 sm:py-10 lg:grid-cols-[1fr_minmax(0,27rem)]">
        <div>
          <h2 className="font-display text-4xl font-extrabold leading-none text-balance sm:text-6xl">{title}</h2>
          <p className="mt-3 max-w-xl text-lg text-pretty text-white/85 sm:text-xl">
            Now it is your turn to shine. Create your own {league ? [league.name, league.season].filter(Boolean).join(' ') : ''} card and post it on WhatsApp.
          </p>
          <button
            onClick={onStart}
            className="font-display mt-6 flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-orange px-8 text-2xl font-extrabold text-navy3 shadow-[0_12px_30px_rgba(0,0,0,0.3)] transition hover:brightness-110 sm:w-auto sm:text-3xl"
          >
            <IdCard size={30} /> Create my card
          </button>
          <ol className="mt-7 grid gap-x-6 gap-y-4 sm:grid-cols-2">
            {STEPS.map(([Icon, head, note]) => (
              <li key={head} className="flex gap-3">
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-white/12 text-[#FFB066]"><Icon size={22} /></span>
                <span className="leading-snug"><b className="block text-lg">{head}</b><span className="text-white/80">{note}</span></span>
              </li>
            ))}
          </ol>
        </div>
        <Fan people={people} />
      </div>
    </section>
  );
}

function Fan({ people }) {
  const box = useRef(null);
  const [tools, setTools] = useState(null);
  useEffect(() => {
    let on = true;
    Promise.all([loadLogo().catch(() => null), loadFonts()]).then(([logo]) => on && setTools({ logo }));
    return () => { on = false; };
  }, []);
  // One person from three different teams.
  const shown = [];
  for (const p of people) if (shown.length < 3 && p.team && !shown.some((s) => s.team === p.team)) shown.push(p);
  const key = shown.map((p) => `${p.key}${p.price}${p.mates.length}`).join();
  useEffect(() => {
    if (!tools) return;
    box.current.querySelectorAll('canvas').forEach((canvas, i) => shown[i % shown.length] && drawCard(canvas, {
      person: shown[i % shown.length], design: FAN[i].design, format: 'status', adjust: ADJUST, members: true, custom: '#263A80', logo: tools.logo,
    }, 480));
  }, [tools, key]); // eslint-disable-line
  return (
    <div ref={box} aria-hidden="true" className={`relative order-first mx-auto h-72 w-full transition-opacity duration-500 sm:h-96 lg:order-none lg:h-[29rem] ${tools ? '' : 'opacity-0'}`}>
      {FAN.map((f) => (
        <canvas key={f.design} width="480" height="853" className={`absolute inset-0 m-auto h-[84%] w-auto rounded-2xl shadow-[0_18px_40px_rgba(0,0,0,0.45)] ${f.turn}`} />
      ))}
    </div>
  );
}
