import { useState } from 'react';
import { Info, LayoutGrid, Rows3 } from 'lucide-react';
import { buyBlock, teamStats } from '../lib/auction.js';
import { listTeams } from '../lib/lists.js';
import { pts, teamColor } from '../lib/theme.js';
import { SearchField, SelectField } from './Fields.jsx';

/**
 * All teams with search, sorting and two layouts: cards, or a table that stays readable with 100 teams.
 * `card` draws one card. With `player` on stage, the table marks who cannot buy them at `price`.
 */
export default function TeamsBoard({ state, card, onOpen, onInfo, title = 'Teams', results = false, player = null, price = 0, selectedId = null, flash }) {
  const [query, setQuery] = useState('');
  const [sort, setSort] = useState('');
  const [picked, setPicked] = useState(null); // layout chosen by the user
  const table = (picked || (state.teams.length > 12 ? 'table' : 'cards')) === 'table';
  const teams = listTeams(state, { query, sort });

  const view = (key, label, Icon) => (
    <button
      onClick={() => setPicked(key)} aria-pressed={table === (key === 'table')} title={label} aria-label={label}
      className={`grid h-9 w-10 place-items-center rounded-lg ${table === (key === 'table') ? 'bg-navy text-white' : 'text-muted hover:text-navy'}`}
    >
      <Icon size={18} />
    </button>
  );

  return (
    <section>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 className="font-display mr-auto text-2xl font-bold text-navy">
          {title} <span className="num text-lg text-muted">{query.trim() ? `${teams.length} of ${state.teams.length}` : state.teams.length}</span>
        </h2>
        {state.teams.length > 6 && <SearchField label="Find a team or player" value={query} onChange={setQuery} className="w-full sm:w-64" />}
        <SelectField
          label="Sort teams" value={sort} onChange={setSort}
          options={[['', 'Team order'], ['name', 'Name A–Z'], ['purse', 'Most purse left'], results ? ['spent', 'Most spent'] : ['maxBid', 'Highest max bid'], ['slots', 'Most open slots']]}
        />
        <div role="group" aria-label="Layout" className="flex rounded-xl border border-line bg-white p-0.5">
          {view('cards', 'Show as cards', LayoutGrid)}
          {view('table', 'Show as table', Rows3)}
        </div>
      </div>

      {!teams.length ? (
        <p className="card p-8 text-center text-muted">No team or player matches “{query.trim()}”.</p>
      ) : table ? (
        <div className="card overflow-hidden">
          <table className="w-full table-fixed text-left">
            <thead className="border-b border-line bg-paper text-xs font-semibold text-muted sm:text-sm">
              <tr>
                <th className="py-2 pl-4 font-semibold">Team</th>
                <th className="hidden w-[22%] px-2 font-semibold md:table-cell">Mentor</th>
                <th className="w-14 px-1 text-right font-semibold sm:w-32 sm:px-2">Bought</th>
                <th className="w-17 px-1 text-right font-semibold sm:w-28 sm:px-2">Purse</th>
                <th className={`w-17 px-1 pr-3 text-right font-semibold sm:w-28 ${onInfo ? 'sm:pr-2' : 'sm:pr-4'}`}>{results ? 'Spent' : 'Max bid'}</th>
                {onInfo && <th className="w-11"><span className="sr-only">Squad</span></th>}
              </tr>
            </thead>
            <tbody>
              {teams.map((t) => {
                const st = teamStats(state, t.id);
                const color = teamColor(state, t.id);
                const on = selectedId === t.id;
                const block = player ? buyBlock(state, t.id, player) : null;
                const poor = player && !block && price > st.maxBid;
                const sold = flash?.teamId === t.id;
                return (
                  <tr
                    key={sold ? `${t.id}-${flash.n}` : t.id}
                    onClick={() => onOpen(t)}
                    className={`cursor-pointer border-b border-line last:border-0 hover:bg-paper ${sold ? 'animate-flash' : ''}`}
                    style={{ '--flash': color, background: on ? `${color}1F` : undefined }}
                  >
                    <td className="py-1.5 pl-4">
                      <div className={`flex items-center gap-2.5 ${block ? 'opacity-55' : ''}`}>
                        <span className="h-8 w-1.5 shrink-0 rounded-full" style={{ background: color }} />
                        <span className="leading-tight">
                          <button
                            onClick={(e) => { e.stopPropagation(); onOpen(t); }} aria-pressed={player ? on : undefined}
                            className="block max-w-full text-left font-semibold break-words text-navy2"
                          >
                            {t.name}
                          </button>
                          <span className="block truncate text-xs text-muted md:hidden">{t.mentor}</span>
                          {(on || block || poor) && (
                            <span className={`block truncate text-xs font-bold ${on ? '' : poor ? 'text-lose' : 'text-muted'}`} style={on ? { color } : undefined}>
                              {on ? 'SELECTED' : block ? block.label : `CANNOT PAY ${pts(price)}`}
                            </span>
                          )}
                        </span>
                      </div>
                    </td>
                    <td className="hidden truncate px-2 text-sm text-muted md:table-cell">{t.mentor}</td>
                    <td className="px-1 sm:px-2">
                      <div className="flex items-center justify-end gap-2">
                        <span className="hidden h-1.5 w-12 overflow-hidden rounded-full bg-line sm:block">
                          <span className="block h-full rounded-full" style={{ background: color, width: `${(st.bought.length / st.toBuy) * 100}%` }} />
                        </span>
                        <span className="num text-sm font-semibold text-navy">{st.bought.length}/{st.toBuy}</span>
                      </div>
                    </td>
                    <td className="font-display num px-1 text-right font-bold text-navy2 sm:px-2 sm:text-lg">{pts(st.purse)}</td>
                    <td className={`font-display num px-1 pr-3 text-right font-bold sm:text-lg ${onInfo ? 'sm:pr-2' : 'sm:pr-4'} ${results ? 'text-navy2' : 'text-[#C2410C]'}`}>
                      {results ? pts(st.spent) : st.slots > 0 ? pts(st.maxBid) : '—'}
                    </td>
                    {onInfo && (
                      <td>
                        <button
                          onClick={(e) => { e.stopPropagation(); onInfo(t); }} aria-label={`Show ${t.name} squad`}
                          className="grid h-10 w-10 place-items-center rounded-lg text-muted hover:bg-line hover:text-navy"
                        >
                          <Info size={18} />
                        </button>
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="grid gap-4 [grid-template-columns:repeat(auto-fill,minmax(min(100%,16rem),1fr))]">{teams.map(card)}</div>
      )}
    </section>
  );
}
