import { useState } from 'react';
import { listPlayers } from '../lib/lists.js';
import { teamName } from '../lib/auction.js';
import { pts, teamColor } from '../lib/theme.js';
import { PlayerAvatar } from './Avatar.jsx';
import { SearchField, SelectField } from './Fields.jsx';
import { Modal } from './Modal.jsx';

const PAGE = 60; // rows drawn at once, so thousands of players open instantly

/** Every player of the auction, with search, filters and sorting. */
export default function PlayersDialog({ state, onClose }) {
  const [filter, setFilter] = useState({ query: '', status: '', round: '', teamId: '', sort: '' });
  const [shown, setShown] = useState(PAGE);
  const set = (key) => (value) => { setFilter((f) => ({ ...f, [key]: value })); setShown(PAGE); };
  const players = listPlayers(state, filter);
  const rounds = [...new Set(state.players.map((p) => p.round))];
  const count = (status) => state.players.filter((p) => p.status === status).length;

  return (
    <Modal title="All players" onClose={onClose} wide="xl">
      <div className="grid grid-cols-2 gap-2 lg:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]">
        <SearchField label="Find a player or team" value={filter.query} onChange={set('query')} className="col-span-2 lg:col-span-1" />
        <SelectField
          label="Status" value={filter.status} onChange={set('status')}
          options={[['', 'Any status'], ['pending', `Waiting (${count('pending')})`], ['sold', `Sold (${count('sold')})`], ['unsold', `Unsold (${count('unsold')})`]]}
        />
        <SelectField label="Round" value={filter.round} onChange={set('round')} options={[['', 'All rounds'], ...rounds.map((r) => [r, r || 'No round'])]} />
        <SelectField label="Team" value={filter.teamId} onChange={set('teamId')} options={[['', 'All teams'], ...state.teams.map((t) => [t.id, t.name])]} />
        <SelectField label="Sort players" value={filter.sort} onChange={set('sort')} options={[['', 'By round'], ['name', 'Name A–Z'], ['price', 'Highest price']]} />
      </div>
      <p className="mt-3 mb-2 text-sm text-muted" aria-live="polite">{players.length} player{players.length === 1 ? '' : 's'}</p>

      <ul className="min-h-[45dvh] divide-y divide-line border-y border-line">
        {players.slice(0, shown).map((p) => {
          const color = p.status === 'sold' ? teamColor(state, p.soldTo) : null;
          return (
            <li key={p.id} className="flex items-center gap-3 py-2">
              <PlayerAvatar name={p.name} category={p.category} jersey={color} size={36} />
              <span className="flex-1 leading-tight">
                <span className="block font-semibold break-words text-navy2">{p.name}</span>
                <span className="block text-sm text-muted">{[p.category, p.round].filter(Boolean).join(' · ')}</span>
              </span>
              {color ? (
                <span className="max-w-[45%] text-right leading-tight">
                  <span className="font-display num block text-lg font-bold text-navy">{pts(p.price)}</span>
                  <span className="block text-sm font-semibold break-words" style={{ color }}>{teamName(state, p.soldTo)}</span>
                </span>
              ) : (
                <span className={`text-sm font-semibold ${p.status === 'unsold' ? 'text-lose' : 'text-muted'}`}>
                  {p.status === 'unsold' ? 'Unsold' : p.id === state.currentPlayerId ? 'On stage' : 'Waiting'}
                </span>
              )}
            </li>
          );
        })}
        {!players.length && <li className="py-10 text-center text-muted">No players match. Change the search or filters.</li>}
      </ul>
      {players.length > shown && (
        <button onClick={() => setShown(shown + PAGE * 3)} className="mt-4 min-h-11 w-full rounded-xl border-2 border-line font-semibold text-navy hover:bg-paper">
          Show more ({players.length - shown} left)
        </button>
      )}
    </Modal>
  );
}
