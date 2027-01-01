import { Star, Wallet, PiggyBank, Sigma } from 'lucide-react';
import { highlightsOf, teamName } from '../lib/auction.js';
import { shortList } from '../lib/lists.js';
import { pts, teamColor } from '../lib/theme.js';

/** Top numbers of the auction; with `list`, also every sale from highest to lowest price. */
export default function Highlights({ state, list = false }) {
  const h = highlightsOf(state);
  if (!h) return null;
  const names = (items) => shortList(items.map((x) => x.name));
  return (
    <section className="card p-5 sm:p-6">
      <h2 className="font-display mb-4 text-2xl font-bold text-navy2">Auction highlights</h2>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Tile icon={Star} label="Most expensive player" value={pts(h.topPrice)} note={shortList(h.topPlayers.map((p) => `${p.name} (${teamName(state, p.soldTo)})`))} />
        <Tile icon={Wallet} label="Biggest spender" value={pts(h.topSpent)} note={names(h.topSpenders)} />
        <Tile icon={PiggyBank} label="Most points left" value={pts(h.mostLeft)} note={names(h.savers)} />
        <Tile icon={Sigma} label="Average price" value={pts(h.average)} note={`${h.sales.length} player${h.sales.length === 1 ? '' : 's'} sold`} />
      </div>
      {list && (
        <details className="mt-4">
          <summary className="cursor-pointer font-semibold text-navy">Price list: all players, highest first</summary>
          <ol className="mt-3 gap-x-8 md:columns-2">
            {h.sales.map((p, i) => (
              <li key={p.id} className="flex break-inside-avoid items-center gap-3 border-b border-line py-2">
                <span className="num w-7 shrink-0 text-right text-sm text-muted">{i + 1}</span>
                <span className="flex-1 leading-tight">
                  <span className="block font-semibold text-navy2">{p.name}</span>
                  <span className="block text-sm font-semibold" style={{ color: teamColor(state, p.soldTo) }}>{teamName(state, p.soldTo)}</span>
                </span>
                <span className="font-display num text-lg font-bold text-navy">{pts(p.price)}</span>
              </li>
            ))}
          </ol>
        </details>
      )}
    </section>
  );
}

function Tile({ icon: Icon, label, value, note }) {
  return (
    <div className="rounded-2xl bg-paper p-4">
      <div className="flex items-center gap-2 text-sm font-semibold text-muted"><Icon size={18} className="shrink-0 text-orange" /> {label}</div>
      <div className="font-display num mt-1 text-3xl font-extrabold text-navy2">{value}</div>
      <div className="leading-snug text-navy">{note}</div>
    </div>
  );
}
