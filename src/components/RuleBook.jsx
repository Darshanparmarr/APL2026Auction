import { Users, Wallet, UserCheck, Gavel, TrendingUp, ShieldAlert, ListOrdered, Trophy } from 'lucide-react';
import { RULES } from '../lib/auction.js';
import { pts } from '../lib/theme.js';
import { Modal } from './Modal.jsx';

const rulesList = (teamCount, roundCount) => [
  {
    icon: Users,
    title: 'Teams',
    text: <>{teamCount} teams. Each team gets <b>1 mentor free</b> and buys <b>{roundCount} players</b> = <b>{roundCount + 1} in the squad</b>.</>,
  },
  {
    icon: Wallet,
    title: 'Purse',
    text: <>Every team has <b>{pts(RULES.PURSE)} points</b>. A team can never spend more than that.</>,
  },
  {
    icon: Gavel,
    title: 'Base price',
    text: <>Every player starts at <b>{pts(RULES.BASE_PRICE)}</b> points.</>,
  },
  {
    icon: TrendingUp,
    title: 'Bid steps',
    text: (
      <span className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
        <span>{pts(RULES.BASE_PRICE)} – 1,900</span><b>+100</b>
        <span>2,000 – 4,750</span><b>+250</b>
        <span>5,000 and above</span><b>+500</b>
      </span>
    ),
  },
  {
    icon: ShieldAlert,
    title: 'Max bid',
    text: <>A team must keep {pts(RULES.BASE_PRICE)} for every player it still has to buy. So the first player can cost at most <b>{pts(RULES.PURSE - (roundCount - 1) * RULES.BASE_PRICE)}</b>.</>,
  },
  {
    icon: ListOrdered,
    title: 'Rounds',
    text: <>Captain Round, then Round 1{roundCount > 2 && ` to ${roundCount - 1}`}. Each team buys <b>exactly 1 player in every round</b>. No player goes unsold.</>,
  },
  {
    icon: UserCheck,
    title: 'Last player of a round',
    text: <>Only one team is left, so there is no bidding: that team gets him for <b>{pts(RULES.LAST_PLAYER_PRICE)}</b> (double the base price).</>,
  },
  {
    icon: Trophy,
    title: 'End',
    text: <>After all rounds every team has {roundCount + 1} players. The final squads can be downloaded as Excel.</>,
  },
];

export function RuleList({ teamCount, roundCount, compact = false }) {
  return (
    <ol className={`grid gap-3 ${compact ? '' : 'sm:grid-cols-2'}`}>
      {rulesList(teamCount, roundCount).map(({ icon: Icon, title, text }, i) => (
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

export default function RuleBookDialog({ teamCount, roundCount, onClose }) {
  return (
    <Modal title="APL Rule Book" onClose={onClose} wide>
      <RuleList teamCount={teamCount} roundCount={roundCount} />
    </Modal>
  );
}
