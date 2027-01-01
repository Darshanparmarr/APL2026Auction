// Draws one team's squad as a PNG, ready to share on WhatsApp.
import { teamStats, titleOf } from './auction.js';
import { safeFileName } from './excel.js';
import { pts, teamColor } from './theme.js';

const W = 1080;
const ROW = 84;
const DISPLAY = '"Saira Semi Condensed", sans-serif';
const TEXT = 'Barlow, sans-serif';

export function drawSquad(state, team) {
  const st = teamStats(state, team.id);
  const color = teamColor(state, team.id);
  const top = 300;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = top + (st.bought.length + 1) * ROW + 170;
  const c = canvas.getContext('2d');
  c.textBaseline = 'middle';
  const text = (value, x, y, font, fill, align = 'left', max = W) => {
    c.font = font; c.fillStyle = fill; c.textAlign = align; c.fillText(value, x, y, max);
  };

  c.fillStyle = '#FFFFFF'; c.fillRect(0, 0, W, canvas.height);
  c.fillStyle = color; c.fillRect(0, 0, W, 240);
  text(titleOf(state).full, 60, 70, `600 34px ${TEXT}`, 'rgba(255,255,255,0.85)', 'left', W - 120);
  text(team.name, 60, 150, `800 84px ${DISPLAY}`, '#FFFFFF', 'left', W - 120);

  const row = (i, label, name, right) => {
    const y = top + i * ROW;
    if (i % 2 === 0) { c.fillStyle = '#F4F6FC'; c.fillRect(40, y - ROW / 2, W - 80, ROW); }
    text(label, 110, y, `700 32px ${DISPLAY}`, color, 'right');
    text(name, 140, y, `600 38px ${TEXT}`, '#18265A', 'left', 660);
    text(right, W - 70, y, `700 38px ${DISPLAY}`, '#263A80', 'right', 190);
  };
  row(0, 'M', team.mentor, 'Mentor');
  st.bought.forEach((p, i) => row(i + 1, String(i + 1), p.name, pts(p.price)));

  const y = canvas.height - 80;
  text(`Spent ${pts(st.spent)}`, 60, y, `800 46px ${DISPLAY}`, '#18265A');
  text(`Purse left ${pts(st.purse)}`, W - 60, y, `800 46px ${DISPLAY}`, '#18265A', 'right');
  return canvas;
}

export async function downloadSquadImage(state, team) {
  await document.fonts.ready;
  const blob = await new Promise((done) => drawSquad(state, team).toBlob(done, 'image/png'));
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${safeFileName(team.name)} - squad.png`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}
