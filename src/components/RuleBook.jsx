import { Users, Wallet, UserX, Gavel, TrendingUp, ShieldAlert, ListOrdered, Trophy } from 'lucide-react';
import { sum } from '../lib/auction.js';
import { pts } from '../lib/theme.js';
import { Modal } from './Modal.jsx';

/** "exactly 1 player in every round", or the rounds listed when they differ. */
function roundShare(perTeam, names) {
  const players = (n) => `${n} player${n === 1 ? '' : 's'}`;
  if (perTeam.every((n) => n === perTeam[0])) return `exactly ${players(perTeam[0])} in every round`;
  return names.map((r, i) => `${perTeam[i]} in ${r}`).join(', ');
}

function baseText(basePrices, names) {
  if (basePrices.every((b) => b === basePrices[0])) return <>Every player starts at <b>{pts(basePrices[0])}</b> points.</>;
  return <>Players start at: <b>{names.map((r, i) => `${r} ${pts(basePrices[i])}`).join(', ')}</b>.</>;
}

const rulesList = ({ teamCount, perTeam, purse, basePrices, bids, names }, toBuy = sum(perTeam)) => [
  {
    icon: Users,
    title: 'Teams',
    text: <>{teamCount} teams. Each team gets <b>1 mentor free</b> and buys <b>{toBuy} players</b> = <b>{toBuy + 1} in the squad</b>.</>,
  },
  {
    icon: Wallet,
    title: 'Purse',
    text: <>Every team has <b>{pts(purse)} points</b>. A team can never spend more than that.</>,
  },
  {
    icon: Gavel,
    title: 'Base price',
    text: baseText(basePrices, names),
  },
  {
    icon: TrendingUp,
    title: 'Bid steps',
    text: (
      <span className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <span>Below {pts(bids.limits[0])}</span><b>+{pts(bids.steps[0])}</b>
        <span>{pts(bids.limits[0])} to below {pts(bids.limits[1])}</span><b>+{pts(bids.steps[1])}</b>
        <span>{pts(bids.limits[1])} and above</span><b>+{pts(bids.steps[2])}</b>
      </span>
    ),
  },
  {
    icon: ShieldAlert,
    title: 'Max bid',
    text: <>A team must keep the base price of every player it still has to buy. So its first player can cost at most <b>{pts(Math.max(0, purse - sum(perTeam.map((n, i) => n * basePrices[i])) + basePrices[0]))}</b>.</>,
  },
  {
    icon: ListOrdered,
    title: 'Rounds',
    text: <>{names.length} rounds: {names.join(', ')}. The auctioneer chooses which round comes next. Each team buys <b>{roundShare(perTeam, names)}</b>.</>,
  },
  {
    icon: UserX,
    title: 'Unsold players',
    text: <>A player nobody buys is marked <b>unsold</b>. After the last round, unsold players can be auctioned again for teams with open slots.</>,
  },
  {
    icon: Trophy,
    title: 'End',
    text: <>A complete squad has {toBuy + 1} members. The final squads can be downloaded as Excel.</>,
  },
];

export function RuleList({ rules, compact = false }) {
  return (
    <ol className={`grid gap-3 ${compact ? '' : 'sm:grid-cols-2'}`}>
      {rulesList(rules).map(({ icon: Icon, title, text }, i) => (
        <li key={title} className="flex gap-3 rounded-2xl bg-paper p-4">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-navy text-white">
            <Icon size={22} />
          </span>
          <div className="leading-snug text-navy2">
            <div className="font-display text-lg font-bold text-navy">
              <span className="text-orange">{i + 1}.</span> {title}
            </div>
            <div className="text-[0.98rem]">{text}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export default function RuleBookDialog({ rules, onClose }) {
  return (
    <Modal title="APL Rule Book" onClose={onClose} wide>
      <RuleList rules={rules} />
    </Modal>
  );
}
