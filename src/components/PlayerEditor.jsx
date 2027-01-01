import { useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { PlayerAvatar } from './Avatar.jsx';
import { Field, SearchField } from './Fields.jsx';
import { Modal } from './Modal.jsx';

const SHOWN = 12; // players per round before "Show all"

/** All players grouped by round. Click a player to edit or delete; add players to any round. */
export default function PlayerEditor({ players, rounds, names, needs, onChange }) {
  const [editing, setEditing] = useState(null); // { index: number | null, player }

  const [query, setQuery] = useState('');
  const [open, setOpen] = useState([]); // rounds shown in full
  const q = query.trim().toLowerCase();

  const label = (r) => names[rounds.indexOf(r)] || r;
  const save = (player) => {
    onChange(editing.index === null ? [...players, player] : players.map((p, i) => (i === editing.index ? player : p)));
    setEditing(null);
  };
  const remove = () => { onChange(players.filter((_, i) => i !== editing.index)); setEditing(null); };

  return (
    <>
    <section className="card animate-rise p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-bold text-navy2">Players by round</h2>
          <p className="mt-1 text-muted">Click a player to change the details.</p>
        </div>
        {players.length > SHOWN && <SearchField label="Find a player or category" value={query} onChange={setQuery} className="w-full sm:w-72" />}
      </div>
      <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,19rem),1fr))]">
        {rounds.map((r, ri) => {
          const list = players.map((player, index) => ({ player, index })).filter((x) => x.player.round === r);
          const need = needs[ri];
          const found = q ? list.filter(({ player: p }) => `${p.name} ${p.category} ${p.followUp}`.toLowerCase().includes(q)) : list;
          if (q && !found.length) return null;
          const full = open.includes(r);
          const visible = full ? found : found.slice(0, SHOWN);
          return (
            <div key={r} className="rounded-2xl bg-paper p-4">
              <div className="mb-2 flex items-baseline justify-between">
                <span className="font-display text-xl font-bold text-navy2">{label(r)}</span>
                <span className={`num text-sm font-semibold ${need !== undefined && list.length !== need ? 'text-lose' : 'text-muted'}`}>
                  {list.length}{need !== undefined && ` of ${need}`} players
                </span>
              </div>
              <ul>
                {visible.map(({ player, index }) => (
                  <li key={index}>
                    <button
                      onClick={() => setEditing({ index, player })}
                      aria-label={`Edit ${player.name}`}
                      className="group flex min-h-10 w-full items-center gap-2 rounded-lg px-1 text-left hover:bg-white"
                    >
                      <PlayerAvatar name={player.name} category={player.category} size={30} />
                      <span className="flex-1 leading-tight text-navy2">{player.name}</span>
                      <span className="shrink-0 text-sm text-muted">{player.category}</span>
                      <Pencil size={15} className="shrink-0 text-muted/50 group-hover:text-navy" />
                    </button>
                  </li>
                ))}
              </ul>
              {found.length > SHOWN && (
                <button
                  onClick={() => setOpen(full ? open.filter((x) => x !== r) : [...open, r])} aria-expanded={full}
                  className="mt-1 min-h-10 w-full rounded-lg text-sm font-semibold text-navy hover:bg-white"
                >
                  {full ? 'Show fewer' : `Show all ${found.length}`}
                </button>
              )}
              {need !== undefined && (
                <button
                  onClick={() => setEditing({ index: null, player: { name: '', category: '', followUp: '', round: r } })}
                  aria-label={`Add player to ${label(r)}`}
                  className="mt-2 flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-navy hover:bg-white"
                >
                  <Plus size={16} /> Add player
                </button>
              )}
            </div>
          );
        })}
      </div>
      {q && !players.some((p) => `${p.name} ${p.category} ${p.followUp}`.toLowerCase().includes(q)) && <p className="py-4 text-center text-muted">No player matches “{query.trim()}”.</p>}
    </section>
      {editing && (
        <PlayerDialog
          player={editing.player} rounds={rounds} label={label}
          taken={players.filter((_, i) => i !== editing.index).map((p) => p.name.toLowerCase())}
          onSave={save} onDelete={editing.index === null ? null : remove} onClose={() => setEditing(null)}
        />
      )}
    </>
  );
}

function PlayerDialog({ player, rounds, label, taken, onSave, onDelete, onClose }) {
  const [draft, setDraft] = useState(player);
  const set = (key) => (value) => setDraft({ ...draft, [key]: value });
  const name = draft.name.replace(/\s+/g, ' ').trim();
  const duplicate = taken.includes(name.toLowerCase());
  const submit = (e) => {
    e.preventDefault();
    if (name && !duplicate) onSave({ ...draft, name, category: draft.category.trim(), followUp: draft.followUp.trim() });
  };
  return (
    <Modal title={onDelete ? 'Edit player' : 'Add player'} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        <Field label="Player name" value={draft.name} maxLength={60} onChange={set('name')} autoFocus />
        {duplicate && <p className="font-semibold text-lose">This player is already in the list.</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" value={draft.category} onChange={set('category')} />
          <Field label="Follow-up name" value={draft.followUp} maxLength={60} onChange={set('followUp')} />
        </div>
        <label className="block text-xs font-semibold text-muted">
          Round
          <select value={draft.round} onChange={(e) => set('round')(e.target.value)} className="mt-0.5 min-h-11 w-full rounded-xl border-2 border-line bg-white px-3 text-base font-semibold text-navy2 outline-none focus:border-blue">
            {rounds.map((r) => <option key={r} value={r}>{label(r)}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-3 pt-2">
          {onDelete && (
            <button type="button" onClick={onDelete} className="flex min-h-12 items-center gap-2 rounded-xl px-4 font-semibold text-lose hover:bg-lose/10">
              <Trash2 size={18} /> Delete player
            </button>
          )}
          <button disabled={!name || duplicate} className="font-display ml-auto min-h-12 rounded-xl bg-navy px-8 text-lg font-bold text-white hover:bg-navy2 disabled:opacity-40">Save</button>
        </div>
      </form>
    </Modal>
  );
}
