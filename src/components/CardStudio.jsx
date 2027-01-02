import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Camera, Download, ImagePlus, RefreshCw, Send, Shuffle, Trash2, X } from 'lucide-react';
import { DESIGNS, SIZES, designOf, drawCard } from '../lib/cards/designs.js';
import { ADJUST, ZOOM, loadFonts, loadLogo, openPhoto, slack } from '../lib/cards/kit.js';
import { findPeople } from '../lib/cards/people.js';
import { safeFileName } from '../lib/excel.js';
import { SearchField } from './Fields.jsx';
import { PlayerAvatar } from './Avatar.jsx';

const SAVE_KEY = 'apl-my-card';
const COLOURS = ['#0E7C66', '#263A80', '#C2185B', '#E4572E', '#6D28D9', '#FFC928', '#111827', '#F4F6FC'];
const LINES = ['Ready to play!', 'One team, one dream', 'Proud of my team'];
const clamp = (v, [min, max]) => Math.min(max, Math.max(min, v));
const SIDE = [-1, 1];

const isCardPage = () => new URLSearchParams(window.location.search).has('card');

/** The card page has its own link (/?card), and the phone's Back button closes it. */
export function useCardPage() {
  const [open, setOpen] = useState(isCardPage);
  const pushed = useRef(false);
  useEffect(() => {
    const sync = () => { pushed.current = false; setOpen(isCardPage()); };
    window.addEventListener('popstate', sync);
    return () => window.removeEventListener('popstate', sync);
  }, []);
  const show = useCallback(() => { window.history.pushState(null, '', '?card'); pushed.current = true; setOpen(true); }, []);
  const close = useCallback(() => {
    if (pushed.current) window.history.back();
    else { window.history.replaceState(null, '', window.location.pathname); setOpen(false); }
  }, []);
  return { open, show, close };
}

function savedChoices() {
  try { return JSON.parse(localStorage.getItem(SAVE_KEY)) || {}; } catch { return {}; }
}

/** Full-screen page where a player makes a card. Photos never leave the phone. */
export default function CardStudio({ people, loading, onClose }) {
  const [who, setWho] = useState(() => savedChoices().who || null);
  const person = people.find((p) => p.key === who);
  useEffect(() => {
    const before = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = before; };
  }, []);
  return (
    <div className="fixed inset-0 z-40 scroll-pt-[calc(38dvh+6rem)] scroll-pb-28 overflow-y-auto overscroll-contain bg-paper md:scroll-pt-20" role="dialog" aria-modal="true" aria-label="Create my card">
      <header className="sticky top-0 z-20 bg-white">
        <div className="mx-auto flex h-14 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
          <h1 className="font-display text-2xl font-extrabold text-navy2">{person && !loading ? 'My card' : 'Who are you?'}</h1>
          <button onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-xl text-muted hover:bg-paper hover:text-navy"><X size={26} /></button>
        </div>
        <div className="streak h-1" />
      </header>
      {loading ? <p className="py-20 text-center text-lg text-muted">Loading the teams…</p>
        : person ? <Editor key={person.key} person={person} onChange={() => setWho(null)} />
        : <Finder people={people} onPick={setWho} />}
    </div>
  );
}

function Finder({ people, onPick }) {
  const [query, setQuery] = useState('');
  const found = findPeople(people, query);
  return (
    <main className="mx-auto max-w-2xl px-4 py-5 sm:px-6">
      <SearchField label="Type your name" value={query} onChange={setQuery} className="w-full" />
      <ul className="mt-4 space-y-2">
        {found.map((p) => (
          <li key={p.key}>
            <button onClick={() => onPick(p.key)} className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-line bg-white px-3 py-2 text-left hover:border-navy">
              <PlayerAvatar name={p.name} category={p.role} jersey={p.color} size={44} />
              <span className="flex-1 leading-tight">
                <span className="block text-lg font-semibold text-navy2">{p.name}</span>
                <span className="block font-semibold" style={{ color: p.color }}>{p.team || p.role}</span>
              </span>
              {p.team && p.role !== 'Player' && <span className="rounded-full bg-paper px-3 py-1 text-sm font-semibold text-navy">{p.role}</span>}
            </button>
          </li>
        ))}
      </ul>
      {!found.length && (
        <p className="py-10 text-center text-lg text-muted">
          {people.length ? <>No one called “{query.trim()}”. Try only your first name.</> : 'No players are in a team yet. Come back after the first sale.'}
        </p>
      )}
    </main>
  );
}

function Editor({ person, onChange }) {
  const [tools, setTools] = useState(null);
  const [look, setLook] = useState(() => {
    const { who, ...saved } = savedChoices();
    const base = { design: 'strike', format: 'status', hand: false, members: true, custom: COLOURS[0], line: '', ...saved };
    return { ...base, design: base.design === 'picture' ? 'strike' : designOf(base.design).id }; // that picture is not kept
  });
  const [photo, setPhoto] = useState(null);
  const [adjust, setAdjust] = useState(ADJUST);
  const [picture, setPicture] = useState(null);
  const [note, setNote] = useState(null); // { text, bad }
  const [busy, setBusy] = useState(false);
  const canvas = useRef(null);
  const box = useRef(null);
  const photoInput = useRef(null);
  const pictureInput = useRef(null);
  const ready = useRef(null); // finished image, if the phone asks for a second tap

  const set = (change) => setLook((l) => ({ ...l, ...change }));
  useEffect(() => {
    let on = true;
    Promise.all([loadLogo().catch(() => null), loadFonts()]).then(([logo]) => on && setTools({ logo }));
    return () => { on = false; };
  }, []);
  useEffect(() => {
    try { localStorage.setItem(SAVE_KEY, JSON.stringify({ ...look, who: person.key })); } catch { /* private mode */ }
  }, [look, person.key]);

  const card = useMemo(() => ({ ...look, person, photo, adjust, picture, logo: tools?.logo }), [look, person, photo, adjust, picture, tools]);
  useEffect(() => {
    ready.current = null;
    if (!tools) return undefined;
    const t = requestAnimationFrame(() => { box.current = drawCard(canvas.current, card, 720); });
    return () => cancelAnimationFrame(t);
  }, [card, tools]);

  const pick = (setter, after) => async (e) => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    setNote(null);
    try { setter(await openPhoto(file)); after?.(); }
    catch (err) { setNote({ text: err.message, bad: true }); }
    finally { setBusy(false); }
  };

  const makeFile = async () => {
    if (ready.current) return ready.current;
    const out = document.createElement('canvas');
    drawCard(out, card);
    const blob = await new Promise((done) => out.toBlob(done, 'image/jpeg', 0.93));
    if (!blob) throw new Error('The image could not be made. Try again.');
    ready.current = new File([blob], `${safeFileName(person.name)} - ${look.format === 'profile' ? 'profile photo' : 'card'}.jpg`, { type: 'image/jpeg' });
    return ready.current;
  };
  const download = (file) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
  };
  const save = async () => {
    try {
      download(await makeFile());
      setNote({ text: look.format === 'profile' ? 'Saved. In WhatsApp open Settings, tap your photo and choose this image.' : 'Saved to your device.' });
    } catch (e) { setNote({ text: e.message, bad: true }); }
  };
  const share = async () => {
    setNote(null);
    try {
      const file = await makeFile();
      if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file] }); return; }
      download(file);
      setNote({ text: 'This browser cannot share images directly, so the card was saved. Open WhatsApp and attach it.' });
    } catch (e) {
      if (e.name === 'AbortError') return; // closed the share sheet
      if (e.name === 'NotAllowedError') setNote({ text: 'Your card is ready. Tap Share once more.' });
      else setNote({ text: 'Sharing did not work. Use the download button, then attach the image in WhatsApp.', bad: true });
    }
  };

  const shuffle = () => {
    const options = DESIGNS.filter((d) => d.id !== look.design && (d.id !== 'picture' || picture));
    const any = (list) => list[Math.floor(Math.random() * list.length)];
    set({ design: any(options).id, custom: any(COLOURS), hand: Math.random() > 0.6 });
  };
  const choose = (id) => {
    set({ design: id });
    if (id === 'picture' && !picture) pictureInput.current.click();
  };
  const drag = usePhotoDrag({ canvas, box, photo, adjust, setAdjust, width: SIZES[look.format][0] });
  const square = look.format === 'profile';

  return (
    <main className="mx-auto max-w-6xl md:grid md:grid-cols-[minmax(0,24rem)_minmax(0,1fr)] md:gap-10 md:px-6 md:pt-6">
      <input ref={photoInput} type="file" accept="image/*" hidden onChange={pick(setPhoto, () => setAdjust(ADJUST))} />
      <input ref={pictureInput} type="file" accept="image/*" hidden onChange={pick(setPicture, () => set({ design: 'picture' }))} />

      {/* On phones the card stays in view while the choices scroll below it. */}
      <div className="sticky top-[3.75rem] z-10 flex items-center gap-4 self-start border-b border-line bg-paper px-4 py-3 md:top-20 md:block md:border-0 md:px-0 md:pt-0">
        <canvas
          ref={canvas} width="720" height={square ? 720 : 1280} {...drag}
          role="img" aria-label={`Card of ${person.name}`}
          className={`block shrink-0 shadow-[0_14px_36px_rgba(24,38,90,0.28)] ${square ? 'h-auto w-[min(52vw,38dvh)] rounded-full md:w-full' : 'h-[38dvh] rounded-xl md:mx-auto md:h-[min(72dvh,42rem)]'} ${photo ? 'cursor-grab touch-none active:cursor-grabbing' : ''}`}
        />
        <div className="flex flex-1 flex-col gap-2 md:mt-3 md:flex-row md:justify-center">
          <p className="mb-1 leading-tight md:hidden">
            <b className="font-display block text-xl text-navy2">{person.name}</b>
            <span className="font-semibold" style={{ color: person.color }}>{person.team || person.role}</span>
          </p>
          <button onClick={() => photoInput.current.click()} disabled={busy} className={`flex min-h-12 items-center justify-center gap-2 rounded-xl px-3 font-bold leading-tight md:px-4 ${photo ? 'border-2 border-line bg-white text-navy' : 'bg-orange text-navy3'}`}>
            <Camera size={20} /> {busy ? 'Opening…' : photo ? 'Change photo' : 'Add my photo'}
          </button>
          <button onClick={shuffle} className="flex min-h-12 items-center justify-center gap-2 rounded-xl border-2 border-line bg-white px-3 font-bold leading-tight text-navy hover:bg-paper md:px-4">
            <Shuffle size={20} /> Surprise me
          </button>
          <button onClick={onChange} className="flex min-h-11 items-center justify-center gap-1.5 font-semibold text-navy underline underline-offset-4 md:hidden"><RefreshCw size={16} /> Not you?</button>
        </div>
      </div>

      <div className="space-y-7 px-4 pt-5 pb-8 md:px-0 md:pt-0">
        <div className="hidden flex-wrap items-center justify-between gap-x-4 gap-y-1 md:flex">
          <p className="text-lg leading-tight"><b className="text-navy2">{person.name}</b>{person.team && <span className="font-semibold" style={{ color: person.color }}> · {person.team}</span>}</p>
          <button onClick={onChange} className="flex min-h-11 items-center gap-1.5 font-semibold text-navy underline underline-offset-4"><RefreshCw size={16} /> Not you?</button>
        </div>

        {photo && (
          <Group title="Your photo" note="Drag the photo on the card, or use the sliders.">
            <div className="grid gap-x-6 gap-y-3 sm:grid-cols-3">
              <Slider label="Zoom" range={ZOOM} value={adjust.zoom} onChange={(zoom) => setAdjust((a) => ({ ...a, zoom }))} />
              <Slider label="Up / down" range={SIDE} value={-adjust.y} onChange={(y) => setAdjust((a) => ({ ...a, y: -y }))} />
              <Slider label="Left / right" range={SIDE} value={adjust.x} onChange={(x) => setAdjust((a) => ({ ...a, x }))} />
            </div>
            <button onClick={() => setPhoto(null)} className="mt-2 flex min-h-11 items-center gap-2 font-semibold text-muted hover:text-lose"><Trash2 size={18} /> Remove photo</button>
          </Group>
        )}

        <Group title="Use it for">
          <Choice options={[['status', 'Status or group'], ['profile', 'Profile photo']]} value={look.format} onChange={(format) => set({ format })} />
        </Group>

        <Group title="Design">
          <Designs card={card} tools={tools} onPick={choose} />
          {look.design === 'colour' && (
            <div className="mt-3 flex flex-wrap items-center gap-2.5">
              {COLOURS.map((k) => (
                <button key={k} onClick={() => set({ custom: k })} aria-label={`Colour ${k}`} aria-pressed={look.custom === k} className={`h-11 w-11 rounded-full border-2 border-line ${look.custom === k ? 'ring-3 ring-navy ring-offset-2' : ''}`} style={{ background: k }} />
              ))}
              <label className="flex min-h-11 items-center gap-2 font-semibold text-navy">
                <input type="color" value={look.custom} onChange={(e) => set({ custom: e.target.value })} className="h-11 w-14 cursor-pointer rounded-lg border border-line bg-white p-1" /> Any colour
              </label>
            </div>
          )}
          {look.design === 'picture' && (
            <button onClick={() => pictureInput.current.click()} className="mt-3 flex min-h-11 items-center gap-2 rounded-xl border-2 border-line bg-white px-4 font-semibold text-navy"><ImagePlus size={20} /> {picture ? 'Change background picture' : 'Choose background picture'}</button>
          )}
        </Group>

        <Group title="Lettering">
          <Choice options={[[false, 'Bold'], [true, <span key="h" style={{ fontFamily: '"Kaushan Script", cursive' }}>Handwritten</span>]]} value={look.hand} onChange={(hand) => set({ hand })} />
        </Group>

        {!square && (
          <Group title="Your words">
            <input
              value={look.line} onChange={(e) => set({ line: e.target.value })} maxLength={42} placeholder="Write a short line (optional)" aria-label="Your words"
              className="min-h-12 w-full rounded-xl border-2 border-line bg-white px-4 text-lg text-navy2 placeholder:text-muted focus:border-navy focus:outline-none"
            />
            <div className="mt-2 flex flex-wrap gap-2">
              {LINES.map((l) => (
                <button key={l} onClick={() => set({ line: look.line === l ? '' : l })} aria-pressed={look.line === l} className={`min-h-11 rounded-full border px-4 font-semibold ${look.line === l ? 'border-navy bg-navy text-white' : 'border-line bg-white text-navy'}`}>{l}</button>
              ))}
            </div>
            {person.mates.length > 0 && (
              <label className="mt-4 flex min-h-11 cursor-pointer items-center gap-3 text-lg font-semibold text-navy2">
                <input type="checkbox" checked={look.members} onChange={(e) => set({ members: e.target.checked })} className="h-6 w-6 accent-navy" /> Show my team members
              </label>
            )}
          </Group>
        )}
      </div>

      <div className="sticky bottom-0 z-10 border-t border-line bg-white px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] md:col-start-2 md:rounded-t-2xl md:border-x">
        {note && <p role="status" className={`mb-2 font-semibold leading-snug ${note.bad ? 'text-lose' : 'text-win'}`}>{note.text}</p>}
        <div className="flex gap-3">
          <button onClick={share} disabled={!tools || busy} className="font-display flex min-h-14 flex-1 items-center justify-center gap-2.5 rounded-2xl bg-[#0F7A3D] px-4 text-xl font-extrabold text-white hover:bg-[#0C6632] disabled:opacity-50 sm:text-2xl">
            <Send size={24} /> Share to WhatsApp
          </button>
          <button onClick={save} disabled={!tools || busy} aria-label="Download" title="Download" className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl border-2 border-line text-navy hover:bg-paper disabled:opacity-50"><Download size={24} /></button>
        </div>
      </div>
    </main>
  );
}

/** Small live cards: everyone sees their own name and photo in each design. */
function Designs({ card, tools, onPick }) {
  const row = useRef(null);
  useEffect(() => {
    if (!tools) return undefined;
    // Drawn one by one after a short rest, so typing and dragging stay smooth.
    const list = [...row.current.querySelectorAll('canvas')];
    let i = 0;
    let t;
    const next = () => {
      if (i >= list.length) return;
      drawCard(list[i], { ...card, design: DESIGNS[i].id }, 216);
      i += 1;
      t = setTimeout(next, 16);
    };
    t = setTimeout(next, 250);
    return () => clearTimeout(t);
  }, [tools, card.person, card.photo, card.adjust, card.picture, card.format, card.hand, card.members, card.custom, card.line]); // eslint-disable-line
  return (
    <div ref={row} className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pt-1 pb-2 md:mx-0 md:grid md:grid-cols-5 md:overflow-visible md:px-1">
      {DESIGNS.map((d) => {
        const on = card.design === d.id;
        return (
          <button key={d.id} onClick={() => onPick(d.id)} aria-pressed={on} className="w-24 shrink-0 snap-start text-center md:w-auto">
            <canvas width="216" height={card.format === 'profile' ? 216 : 384} className={`w-full bg-line ${card.format === 'profile' ? 'rounded-full' : 'rounded-lg'} ${on ? 'ring-4 ring-orange' : 'ring-1 ring-line'}`} />
            <span className={`mt-1.5 block text-sm font-semibold leading-tight ${on ? 'text-navy2' : 'text-muted'}`}>{d.name}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Drag with one finger or the mouse, pinch with two fingers, or use the mouse wheel to zoom. */
function usePhotoDrag({ canvas, box, photo, adjust, setAdjust, width }) {
  const points = useRef(new Map());
  const latest = useRef(null);
  latest.current = { photo, adjust };

  const spread = () => { const [a, b] = [...points.current.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const zoomBy = useCallback((k) => setAdjust((a) => ({ ...a, zoom: clamp(a.zoom * k, ZOOM) })), [setAdjust]);

  useEffect(() => {
    const el = canvas.current;
    const wheel = (e) => { if (latest.current.photo) { e.preventDefault(); zoomBy(Math.exp(-e.deltaY / 900)); } };
    el.addEventListener('wheel', wheel, { passive: false });
    return () => el.removeEventListener('wheel', wheel);
  }, [canvas, zoomBy]);

  if (!photo) return {};
  const end = (e) => points.current.delete(e.pointerId);
  return {
    onPointerDown: (e) => { e.currentTarget.setPointerCapture(e.pointerId); points.current.set(e.pointerId, { x: e.clientX, y: e.clientY }); },
    onPointerMove: (e) => {
      const p = points.current.get(e.pointerId);
      if (!p || !box.current) return;
      const before = points.current.size === 2 ? spread() : 0;
      const k = width / e.currentTarget.clientWidth;
      const [dx, dy] = [(e.clientX - p.x) * k, (e.clientY - p.y) * k];
      points.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (before) { zoomBy(spread() / before); return; }
      setAdjust((a) => {
        const room = slack(photo, box.current, a.zoom);
        return { ...a, x: clamp(a.x + dx / Math.max(room.x, 1), SIDE), y: clamp(a.y + dy / Math.max(room.y, 1), SIDE) };
      });
    },
    onPointerUp: end,
    onPointerCancel: end,
  };
}

function Group({ title, note, children }) {
  return (
    <section>
      <h2 className="font-display text-xl font-bold text-navy2">{title}</h2>
      {note && <p className="text-muted">{note}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Choice({ options, value, onChange }) {
  return (
    <div className="grid auto-cols-fr grid-flow-col gap-1 rounded-2xl bg-line/70 p-1">
      {options.map(([id, label]) => (
        <button key={String(id)} onClick={() => onChange(id)} aria-pressed={value === id} className={`min-h-11 rounded-xl px-3 text-lg font-semibold ${value === id ? 'bg-navy text-white' : 'text-navy hover:bg-white/60'}`}>{label}</button>
      ))}
    </div>
  );
}

function Slider({ label, range, value, onChange }) {
  return (
    <label className="block font-semibold text-navy">
      {label}
      <input type="range" min={range[0]} max={range[1]} step="0.01" value={value} onChange={(e) => onChange(Number(e.target.value))} className="block h-9 w-full accent-orange" />
    </label>
  );
}
