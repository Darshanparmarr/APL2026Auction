import { Crown, Image } from 'lucide-react';
import { teamStats } from '../lib/auction.js';
import { Modal } from './Modal.jsx';
import { PlayerAvatar, TeamBadge } from './Avatar.jsx';
import { downloadSquadImage } from '../lib/squadImage.js';
import { pts, teamColor } from '../lib/theme.js';

export default function TeamDialog({ state, team, onClose }) {
  const st = teamStats(state, team.id);
  const color = teamColor(state, team.id);
  return (
    <Modal title={team.name} onClose={onClose} wide>
      <div className="mb-5 flex items-center gap-3">
        <TeamBadge name={team.name} color={color} size={48} />
        <div>
          <div className="text-sm text-muted">Mentor (retained)</div>
          <div className="flex items-center gap-1.5 text-xl font-bold text-navy2"><Crown size={18} className="text-orange" /> {team.mentor}</div>
        </div>
      </div>

      <div className="mb-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Total spent" value={pts(st.spent)} />
        <Stat label="Purse left" value={pts(st.purse)} />
        <Stat label="Slots left" value={`${st.slots} / ${st.toBuy}`} />
        <Stat label="Max bid now" value={st.slots > 0 ? pts(st.maxBid) : '—'} accent />
      </div>

      <ul className="divide-y divide-line rounded-2xl border border-line">
        {st.bought.map((p, i) => (
          <li key={p.id} className="flex items-center gap-3 px-3 py-2.5">
            <span className="w-5 text-right text-sm text-muted">{i + 1}</span>
            <PlayerAvatar name={p.name} category={p.category} jersey={color} size={40} />
            <span className="flex-1 leading-tight">
              <span className="block font-semibold text-navy2">{p.name}</span>
              <span className="block text-sm text-muted">{[p.category, p.round].filter(Boolean).join(' · ')}</span>
            </span>
            <span className="font-display num text-xl font-bold text-navy">{pts(p.price)}</span>
          </li>
        ))}
        {!st.bought.length && <li className="px-3 py-6 text-center text-muted">No players bought yet</li>}
      </ul>
      <button onClick={() => downloadSquadImage(state, team)} className="mt-4 flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border-2 border-line font-semibold text-navy hover:bg-paper">
        <Image size={18} /> Download squad image
      </button>
    </Modal>
  );
}

function Stat({ label, value, accent }) {
  return (
    <div className="rounded-xl bg-paper px-3 py-2.5 text-center">
      <div className="text-xs text-muted">{label}</div>
      <div className={`font-display num text-2xl font-extrabold ${accent ? 'text-[#C2410C]' : 'text-navy2'}`}>{value}</div>
    </div>
  );
}
