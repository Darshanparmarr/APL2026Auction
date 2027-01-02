// The card designs. Every design paints a status card (1080 × 1920) and lends its background and
// colours to the round profile picture (1080 × 1080).
// Phones cover the top ~120 px and the bottom ~130 px of a WhatsApp status: nothing important goes there.
import { hash } from '../theme.js';
import { wordsOf } from './people.js';
import {
  ADJUST, BRAND, FONTS, alpha, arcText, ball, bat, circle, crossed, cover, dots, inkOn, linear, logo, mix, nameLines, paragraph, photo, poly, radial, random,
  rounded, shadow, squad, star, stitches, stumps, text, turned, wrap,
} from './kit.js';

export const SIZES = { status: [1080, 1920], profile: [1080, 1080] };

/** Lettering for names: the design's own font, or handwriting. */
const face = (m, font = FONTS.display, weight = '800') => (m.hand ? { font: FONTS.hand, weight: '' } : { font, weight });
const caps = (m, str) => (m.hand ? str : str.toUpperCase());
const streak = (c, x0, y0, x1, y1) => linear(c, x0, y0, x1, y1, BRAND.cyan, BRAND.blue, BRAND.pink, BRAND.orange);

/** Two-line name from baseline y; returns the last baseline. */
function bigName(c, m, x, y, { max, size, fill, align = 'left', font, weight, gap = 0.95, stroke, lw }) {
  const f = face(m, font, weight);
  for (const [i, l] of nameLines(m.person.name).entries()) {
    const str = caps(m, l);
    if (i) y += size * gap;
    const used = text(c, str, x, y, { size, max, fill, align, stroke, lw, ...f });
    if (used < size) y -= (size - used) * 0.4;
  }
  return y;
}
const quoted = (line) => `“${line}”`;

/* ---------- Strike: the logo's shards burst out behind the photo ---------- */
function strikeBg(c, m, W, H, cx = W / 2, cy = H * 0.4) {
  c.fillStyle = linear(c, 0, 0, W, H, '#FFFFFF', '#EAF1FC'); c.fillRect(0, 0, W, H);
  dots(c, W * 0.55, 0, W * 0.5, H * 0.3, 30, 5, 0, alpha(BRAND.blue, 0.22));
  const r = random(7);
  const pairs = [[BRAND.cyan, BRAND.blue], [BRAND.blue, '#5B4FA8'], [BRAND.pink, BRAND.orange], ['#7FD6E6', BRAND.cyan], [BRAND.orange, BRAND.pink], [BRAND.navy, BRAND.blue]];
  const n = 15;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + r() * 0.22;
    const far = W * (0.56 + r() * 0.42);
    const wide = 0.2 + r() * 0.12;
    const [k1, k2] = pairs[i % pairs.length];
    const p = (q, d) => [cx + Math.cos(q) * d, cy + Math.sin(q) * d * 1.12];
    const tip = p(a, far);
    c.fillStyle = linear(c, cx, cy, ...tip, k2, k1);
    poly(c, [p(a - wide, W * 0.3), tip, p(a + wide * 0.35, W * 0.36)]); c.fill();
    c.fillStyle = linear(c, cx, cy, ...tip, k1, mix(k2, '#FFFFFF', 0.25));
    poly(c, [p(a + wide * 0.35, W * 0.36), tip, p(a + wide, W * 0.3)]); c.fill();
  }
}
function strike(c, m) {
  const list = m.mates.length > 0;
  const top = 380;
  const bot = list ? 1130 : 1290;
  strikeBg(c, m, 1080, 1920, 540, (top + bot) / 2);
  // White shard behind the logo keeps it readable.
  c.fillStyle = '#FFFFFF'; poly(c, [[250, 96], [830, 70], [900, 330], [540, 400], [196, 340]]); c.fill();
  logo(c, m, 540, 112, 250);
  // The ball has just hit the stumps
  c.fillStyle = linear(c, 1080, 60, 940, 300, alpha(BRAND.orange, 0), BRAND.orange); poly(c, [[1080, 20], [1080, 190], [985, 352], [890, 262]]); c.fill();
  ball(c, 944, 306, 72, 0.7);
  stumps(c, 120, 410, 220, { hit: true });
  const frame = [[150, top + 70], [560, top], [955, top + 46], [918, bot - 40], [110, bot]];
  const grow = (k) => frame.map(([x, y]) => [540 + (x - 540) * k, (top + bot) / 2 + (y - (top + bot) / 2) * k]);
  shadow(c, 'rgba(15,26,64,0.4)', 50, 0, 20, () => { c.fillStyle = streak(c, 100, top, 980, bot); poly(c, grow(1.045)); c.fill(); });
  c.fillStyle = '#FFFFFF'; poly(c, grow(1.018)); c.fill();
  poly(c, frame); photo(c, m, { x: 110, y: top, w: 845, h: bot - top });
  // Name slab
  const s = bot - 110;
  shadow(c, 'rgba(15,26,64,0.45)', 30, 0, 14, () => { c.fillStyle = linear(c, 0, s, 1080, s + 200, BRAND.navy, BRAND.navy3); poly(c, [[40, s + 36], [1050, s - 14], [1016, s + 250], [70, s + 262]]); c.fill(); });
  turned(c, 540, s + 120, -0.02, () => bigName(c, m, 0, -4, { max: 860, size: 112, fill: '#FFFFFF', align: 'center', gap: 0.9 }));
  shadow(c, 'rgba(15,26,64,0.3)', 18, 0, 8, () => { c.fillStyle = linear(c, 200, 0, 880, 0, BRAND.orange, BRAND.pink); poly(c, [[190, s + 236], [906, s + 218], [876, s + 322], [222, s + 330]]); c.fill(); });
  text(c, m.words.team, 548, s + 276, { size: 60, max: 590, fill: '#FFFFFF', align: 'center', base: 'middle', ...face(m) });
  const d = s + 352;
  c.fillStyle = 'rgba(255,255,255,0.93)'; poly(c, [[150, d - 40], [930, d - 52], [960, d + (m.line ? 186 : 130)], [120, d + (m.line ? 194 : 138)]]); c.fill();
  if (!m.line) { stumps(c, 222, d + 112, 138); bat(c, 858, d + 40, 170, -0.5); ball(c, 800, d + 94, 21); }
  text(c, m.words.label, 540, d + 34, { size: 32, weight: '600', fill: '#4A5780', align: 'center' });
  text(c, m.words.value, 540, d + 102, { size: 74, max: m.line ? 800 : 480, fill: BRAND.navy2, align: 'center', ...face(m) });
  if (m.line) text(c, quoted(m.line), 540, d + 160, { size: 38, max: 900, weight: '600', fill: '#B3245F', align: 'center' });
  // Team
  const t = list ? 1580 : 1790;
  c.fillStyle = linear(c, 0, t, 1080, 1920, BRAND.navy, BRAND.navy3); poly(c, [[0, t + 26], [1080, t - 34], [1080, 1920], [0, 1920]]); c.fill();
  c.fillStyle = streak(c, 0, 0, 1080, 0); poly(c, [[0, t + 14], [1080, t - 46], [1080, t - 32], [0, t + 28]]); c.fill();
  if (list) {
    text(c, 'My team', 80, t + 74, { size: 42, fill: '#FFFFFF', ...face(m) });
    squad(c, m, { x: 80, y: t + 92, w: 940, h: 1802 - t - 92, ink: '#FFFFFF', accent: '#FFB066', size: 34 });
  }
  text(c, m.words.league, 540, 1856, { size: 32, max: 900, weight: '600', fill: 'rgba(255,255,255,0.85)', align: 'center' });
}

/* ---------- Front page: today's newspaper ---------- */
function paperBg(c, m, W, H) {
  c.fillStyle = '#F1EADB'; c.fillRect(0, 0, W, H);
  const r = random(21);
  for (let i = 0; i < 1500; i++) { c.fillStyle = `rgba(90,70,40,${0.03 + r() * 0.07})`; c.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 3); }
  c.fillStyle = radial(c, W / 2, H / 2, H * 0.72, 'rgba(120,90,40,0)', 'rgba(120,90,40,0)', 'rgba(120,90,40,0.22)'); c.fillRect(0, 0, W, H);
}
function frontPage(c, m) {
  const ink = '#1E1B16';
  const red = '#A3201D';
  const [L, R] = [64, 1016];
  const rule = (y, h = 3) => { c.fillStyle = ink; c.fillRect(L, y, R - L, h); };
  paperBg(c, m, 1080, 1920);
  logo(c, m, 142, 120, 132); crossed(c, 944, 186, 140, { ink });
  text(c, 'The Cricket Times', 540, 226, { size: 118, max: 600, font: FONTS.print, fill: ink, align: 'center' });
  rule(272, 6); rule(284, 2);
  text(c, m.words.league, L, 324, { size: 30, weight: '600', fill: ink, max: 610 });
  text(c, 'Player special', R, 324, { size: 30, weight: '700', fill: red, align: 'right', max: 300 });
  rule(344, 2);
  const end = paragraph(c, m.words.headline, 540, 368, { size: m.hand ? 104 : 122, max: R - L, height: 350, lead: m.hand ? 1.12 : 0.98, fill: ink, align: 'center', font: m.hand ? FONTS.hand : FONTS.print });
  const py = end + 24;
  const low = m.mates.length ? 1290 : 1390;
  const box = { x: L, y: py, w: R - L, h: low - py };
  c.beginPath(); c.rect(box.x, box.y, box.w, box.h); photo(c, m, box, { look: 'gray', back: '#6B6B6B' });
  c.save(); c.beginPath(); c.rect(box.x, box.y, box.w, box.h); c.clip();
  c.globalCompositeOperation = 'multiply'; c.fillStyle = '#F3E9D2'; c.fillRect(box.x, box.y, box.w, box.h);
  dots(c, box.x, box.y, box.w, box.h, 9, 1.6, 1.9, 'rgba(40,30,20,0.2)');
  c.restore();
  c.strokeStyle = ink; c.lineWidth = 3; c.strokeRect(box.x, box.y, box.w, box.h);
  // Rubber stamp on the photo
  turned(c, 840, low - 92, -0.14, () => {
    c.fillStyle = 'rgba(241,234,219,0.94)'; rounded(c, -176, -66, 352, 132, 14); c.fill();
    c.strokeStyle = red; c.lineWidth = 8; rounded(c, -166, -56, 332, 112, 10); c.stroke();
    text(c, m.words.stamp.toUpperCase(), 0, 4, { size: 84, max: 290, weight: '800', font: FONTS.display, fill: red, align: 'center', base: 'middle' });
  });
  text(c, `${m.person.name} of ${m.words.team}`, L, low + 42, { size: 30, weight: '600', fill: '#4B4436', max: 900 });
  rule(low + 62, 2);
  const y = low + 92;
  const foot = 1786;
  const story = m.mates.length ? 400 : R - L;
  let sy = paragraph(c, m.words.story, L, y, { size: m.mates.length ? 35 : 46, max: story, height: m.line ? 220 : 380, lead: 1.24, fill: ink, weight: '500' });
  if (m.line) {
    c.fillStyle = red; c.fillRect(L, sy + 14, 90, 5);
    sy = paragraph(c, quoted(m.line), L, sy + 34, { size: m.mates.length ? 46 : 62, max: story, height: foot - sy - 50, lead: 1.06, fill: red, font: m.hand ? FONTS.hand : FONTS.print });
  }
  // Engraving in the space that is left
  const space = foot - sy - 30;
  if (space > 130) {
    const [ex, eh] = m.mates.length ? [L + 200, Math.min(space, 210)] : [540, Math.min(space, 260)];
    stumps(c, ex - eh * 0.75, foot - 6, eh * 0.8, { ink }); crossed(c, ex + eh * 0.4, foot - eh * 0.47, eh * 0.95, { ink });
  }
  if (m.mates.length) {
    c.fillStyle = ink; c.fillRect(494, y, 2, foot - y);
    text(c, 'The squad', 524, y + 34, { size: 46, fill: ink, font: m.hand ? FONTS.hand : FONTS.print });
    squad(c, m, { x: 524, y: y + 52, w: 492, h: foot - y - 52, ink, accent: red, size: 33, cols: m.mates.length > 11 ? 2 : 1 });
  }
  rule(1802, 6);
}

/* ---------- Comic: pop-art panel with a starburst ---------- */
function comicBg(c, m, W, H, cx = W / 2, cy = H * 0.42) {
  c.fillStyle = '#FFD21F'; c.fillRect(0, 0, W, H);
  c.fillStyle = '#FF9F1C';
  for (let i = 0; i < 28; i += 2) {
    const a = (i / 28) * Math.PI * 2;
    const b = ((i + 1) / 28) * Math.PI * 2;
    poly(c, [[cx, cy], [cx + Math.cos(a) * H * 1.2, cy + Math.sin(a) * H * 1.2], [cx + Math.cos(b) * H * 1.2, cy + Math.sin(b) * H * 1.2]]); c.fill();
  }
  dots(c, 0, H * 0.62, W, H * 0.38, 34, 0, 13, '#EF3E5B');
  dots(c, 0, 0, W, H * 0.2, 34, 12, 0, 'rgba(255,255,255,0.75)');
}
function comic(c, m) {
  const K = '#14121F';
  const list = m.mates.length > 0;
  const low = list ? 1190 : 1284;
  comicBg(c, m, 1080, 1920, 540, 760);
  const panel = (pts, fill, lw = 12) => {
    c.fillStyle = K; poly(c, pts.map(([x, y]) => [x + 14, y + 16])); c.fill();
    c.fillStyle = fill; poly(c, pts); c.fill();
    c.strokeStyle = K; c.lineWidth = lw; c.lineJoin = 'miter'; c.stroke();
  };
  panel([[52, 132], [792, 118], [784, 262], [60, 270]], '#FFFFFF', 10);
  logo(c, m, 160, 136, 122);
  text(c, m.words.league, 250, 198, { size: 54, max: 390, font: FONTS.comic, fill: K, base: 'middle' });
  const frame = [[70, 320], [1010, 296], [1020, low - 20], [54, low]];
  panel(frame, '#FFFFFF', 16);
  const inner = [[92, 343], [988, 320], [997, low - 43], [78, low - 24]];
  poly(c, inner); photo(c, m, { x: 78, y: 320, w: 919, h: low - 344 });
  c.strokeStyle = K; c.lineWidth = 8; poly(c, inner); c.stroke();
  if (m.line) {
    // Speech bubble: big enough for its words.
    c.font = `50px ${m.hand ? FONTS.hand : FONTS.comic}`;
    const lines = wrap(c, m.line, 340);
    const bh = Math.max(130, lines.length * 54 + 64);
    c.beginPath(); c.ellipse(300, 352 + bh / 2, 244, bh / 2 + 16, 0, 0, Math.PI * 2);
    c.moveTo(390, 352 + bh - 16); c.lineTo(478, 352 + bh + 76); c.lineTo(320, 352 + bh + 4);
    c.strokeStyle = K; c.lineWidth = 18; c.lineJoin = 'round'; c.stroke(); c.fillStyle = '#FFFFFF'; c.fill();
    lines.forEach((l, i) => text(c, l, 300, 352 + bh / 2 + (i - (lines.length - 1) / 2) * 54, { size: 50, max: 390, font: m.hand ? FONTS.hand : FONTS.comic, fill: K, align: 'center', base: 'middle' }));
  }
  // Shot leaving the panel
  c.fillStyle = '#FFFFFF'; c.strokeStyle = K; c.lineWidth = 7; c.lineJoin = 'round';
  poly(c, [[690, low - 110], [930, low - 262], [1000, low - 170]]); c.fill(); c.stroke();
  ball(c, 966, low - 226, 72, 0.9, { outline: K });
  bat(c, 112, low - 230, 400, 2.75, { outline: K, grip: '#EF3E5B' });
  // Starburst
  const r = random(5);
  turned(c, 858, 300, 0.14, () => {
    c.fillStyle = K; star(c, 10, 14, 218, 144, 13, 0.1, random(5)); c.fill();
    c.fillStyle = '#EF3E5B'; star(c, 0, 0, 218, 144, 13, 0.1, r); c.fill(); c.strokeStyle = K; c.lineWidth = 9; c.stroke();
    text(c, m.words.stamp.toUpperCase(), 0, 4, { size: 124, max: 270, font: FONTS.comic, fill: '#FFFFFF', stroke: K, lw: 20, align: 'center', base: 'middle' });
  });
  // Name
  turned(c, 540, low + 40, -0.035, () => bigName(c, m, 0, 0, { max: 980, size: 168, fill: '#FFFFFF', stroke: K, lw: 36, align: 'center', font: FONTS.comic, weight: '', gap: 0.92 }));
  const t = low + 250;
  panel([[120, t + 8], [968, t - 8], [952, t + 108], [132, t + 116]], m.color, 10);
  text(c, m.words.team, 540, t + 57, { size: 72, max: 760, fill: '#FFFFFF', align: 'center', base: 'middle', ...face(m, FONTS.comic, '') });
  const b = t + 146;
  panel([[70, b + 6], [1012, b - 4], [1006, 1800], [62, 1806]], '#FFFFFF', 10);
  text(c, `${m.words.label}: ${m.words.value}`, 540, list ? b + 66 : b + 80, { size: list ? 58 : 76, max: 860, font: FONTS.comic, fill: '#D21F45', align: 'center' });
  if (list) squad(c, m, { x: 104, y: b + 84, w: 890, h: 1786 - b - 84, ink: K, accent: '#C41B3F', weight: '700', size: 34 });
}

/* ---------- Stadium: on the giant screen under the floodlights ---------- */
function stadiumBg(c, m, W, H) {
  const g = H * 0.66;
  c.fillStyle = linear(c, 0, 0, 0, g, '#050A1E', '#0D1C4D', '#27479A'); c.fillRect(0, 0, W, H);
  const r = random(33);
  // Crowd with phone lights
  c.fillStyle = linear(c, 0, g - H * 0.17, 0, g, '#13235A', '#0A1438'); c.beginPath(); c.moveTo(0, g - H * 0.17); c.quadraticCurveTo(W / 2, g - H * 0.1, W, g - H * 0.17); c.lineTo(W, g); c.lineTo(0, g); c.fill();
  for (let i = 0; i < 620; i++) {
    const x = r() * W;
    const y = g - r() * H * 0.135;
    c.fillStyle = r() > 0.86 ? 'rgba(255,255,255,0.95)' : [alpha(BRAND.cyan, 0.4), alpha(BRAND.orange, 0.45), alpha(m.color, 0.8), 'rgba(255,255,255,0.16)'][i % 4];
    circle(c, x, y, 2 + r() * 4); c.fill();
  }
  // Pitch
  c.fillStyle = linear(c, 0, g, 0, H, '#2E8B3D', '#0B4620'); c.fillRect(0, g, W, H - g);
  for (let i = 0; i < 9; i += 2) { c.fillStyle = 'rgba(255,255,255,0.06)'; poly(c, [[W / 2 + (i - 4.5) * W * 0.1, g], [W / 2 + (i - 3.5) * W * 0.1, g], [W / 2 + (i - 3.5) * W * 0.42, H], [W / 2 + (i - 4.5) * W * 0.42, H]]); c.fill(); }
  c.fillStyle = linear(c, 0, g, 0, H, '#C9A56B', '#E0C48E'); poly(c, [[W * 0.45, g], [W * 0.55, g], [W * 0.72, H], [W * 0.28, H]]); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.85)'; c.fillRect(W * 0.22, H * 0.945, W * 0.56, 7);
  // Floodlights
  c.save(); c.globalCompositeOperation = 'lighter';
  for (const [x, dir] of [[W * 0.1, 1], [W * 0.9, -1]]) {
    for (const k of [0.25, 0.62]) { c.fillStyle = linear(c, x, H * 0.06, x + dir * W * k, g, 'rgba(190,215,255,0.34)', 'rgba(190,215,255,0)'); poly(c, [[x - 30, H * 0.06], [x + 30, H * 0.06], [x + dir * W * k + 210, H * 0.8], [x + dir * W * k - 150, H * 0.8]]); c.fill(); }
    c.fillStyle = radial(c, x, H * 0.06, W * 0.3, 'rgba(225,238,255,0.85)', 'rgba(150,190,255,0.2)', 'rgba(150,190,255,0)'); c.fillRect(x - W * 0.3, 0, W * 0.6, H * 0.3);
  }
  c.restore();
  for (const x of [W * 0.1, W * 0.9]) for (let i = 0; i < 12; i++) { c.fillStyle = '#FFFFFF'; circle(c, x - 48 + (i % 4) * 32, H * 0.045 + Math.floor(i / 4) * 30, 11); c.fill(); }
}
function stadium(c, m) {
  const list = m.mates.length > 0;
  const top = 372;
  const low = list ? 1020 : 1190;
  stadiumBg(c, m, 1080, 1920);
  logo(c, m, 540, 112, 226, 'light');
  // Screen on two legs
  c.fillStyle = '#0A1130'; c.fillRect(210, low, 44, 430); c.fillRect(826, low, 44, 430);
  shadow(c, alpha(BRAND.cyan, 0.75), 70, 0, 0, () => { c.fillStyle = '#0A1130'; rounded(c, 76, top - 24, 928, low - top + 290, 26); c.fill(); });
  c.strokeStyle = streak(c, 76, 0, 1004, 0); c.lineWidth = 6; rounded(c, 84, top - 16, 912, low - top + 274, 20); c.stroke();
  const box = { x: 104, y: top + 4, w: 872, h: low - top - 4 };
  rounded(c, box.x, box.y, box.w, box.h, 10); photo(c, m, box);
  c.save(); rounded(c, box.x, box.y, box.w, box.h, 10); c.clip();
  c.fillStyle = 'rgba(0,0,0,0.09)'; for (let y = box.y; y < low; y += 6) c.fillRect(box.x, y, box.w, 2);
  c.fillStyle = linear(c, 0, low - 190, 0, low, 'rgba(8,14,44,0)', 'rgba(8,14,44,0.9)'); c.fillRect(box.x, low - 190, box.w, 190);
  c.restore();
  c.fillStyle = m.color; rounded(c, 104, low - 78, 872, 78, 0); c.fill();
  text(c, m.words.team, 540, low - 38, { size: 56, max: 800, fill: '#FFFFFF', align: 'center', base: 'middle', ...face(m) });
  bigName(c, m, 540, low + 104, { max: 850, size: 112, fill: '#FFE27A', align: 'center', gap: 0.92 });
  // Ticker
  const t = low + 290;
  c.fillStyle = '#F5821F'; c.fillRect(0, t, 1080, 92);
  text(c, `${m.words.label} ${m.words.value}`, 540, t + 48, { size: 60, max: 980, fill: '#1B0E02', align: 'center', base: 'middle', ...face(m) });
  let y = t + 124;
  if (m.line) { c.fillStyle = 'rgba(4,20,12,0.8)'; rounded(c, 90, y - 16, 900, 70, 35); c.fill(); text(c, quoted(m.line), 540, y + 34, { size: 44, max: 840, weight: '700', fill: '#FFFFFF', align: 'center' }); y += 66; }
  if (list) {
    c.fillStyle = 'rgba(4,20,12,0.66)'; rounded(c, 50, y, 980, 1744 - y, 24); c.fill();
    squad(c, m, { x: 84, y: y + 20, w: 930, h: 1704 - y, ink: '#FFFFFF', accent: '#FFD45C', size: 36 });
  }
  if (!list && !m.line) { stumps(c, 540, 1730, 120); bat(c, 690, 1672, 190, 0.35); ball(c, 420, 1706, 26); }
  stumps(c, 110, 1880, 126); stumps(c, 970, 1880, 126);
  c.fillStyle = 'rgba(4,20,12,0.8)'; rounded(c, 210, 1754, 660, 62, 31); c.fill();
  text(c, m.words.league, 540, 1797, { size: 34, max: 600, weight: '700', fill: '#FFFFFF', align: 'center' });
}

/* ---------- Ticket: entry to the season ---------- */
function ticketBg(c, m, W, H) {
  c.fillStyle = linear(c, 0, 0, W, H, mix(m.color, '#FFFFFF', 0.12), mix(m.color, '#000000', 0.4)); c.fillRect(0, 0, W, H);
  const ink = mix(m.color, '#FFFFFF', 0.3);
  for (let j = 0, y = 50; y < H + 60; y += 118, j++)
    for (let i = 0, x = j % 2 ? 0 : 62; x < W + 60; x += 124, i++) {
      if ((i + j) % 3 === 0) bat(c, x, y, 96, 0.6, { ink });
      else if ((i + j) % 3 === 1) ball(c, x, y, 24, 0.5, { ink });
      else stumps(c, x, y + 34, 68, { ink });
    }
}
function ticket(c, m) {
  const ink = BRAND.navy2;
  const [x, y, w, h] = [74, 128, 932, 1664];
  const list = m.mates.length > 0;
  const cut = list ? 1386 : 1530;
  ticketBg(c, m, 1080, 1920);
  // Paper with punched sides
  shadow(c, 'rgba(0,0,0,0.45)', 60, 0, 24, () => {
    c.fillStyle = '#FFFDF6';
    c.beginPath();
    c.moveTo(x + 36, y); c.lineTo(x + w - 36, y); c.arc(x + w, y, 36, Math.PI, Math.PI / 2, true);
    c.lineTo(x + w, cut - 36); c.arc(x + w, cut, 36, -Math.PI / 2, Math.PI / 2, true);
    c.lineTo(x + w, y + h - 36); c.arc(x + w, y + h, 36, -Math.PI / 2, Math.PI, true);
    c.lineTo(x + 36, y + h); c.arc(x, y + h, 36, 0, -Math.PI / 2, true);
    c.lineTo(x, cut + 36); c.arc(x, cut, 36, Math.PI / 2, -Math.PI / 2, true);
    c.lineTo(x, y + 36); c.arc(x, y, 36, Math.PI / 2, 0, true);
    c.fill();
  });
  logo(c, m, 226, y + 30, 168);
  text(c, 'Match ticket', 960, y + 104, { size: 70, max: 580, fill: ink, align: 'right', ...face(m) });
  text(c, m.words.league, 960, y + 156, { size: 32, max: 580, weight: '600', fill: '#566085', align: 'right' });
  const box = { x: x + 32, y: y + 222, w: w - 64, h: cut - (m.line ? 480 : 424) - (y + 222) };
  rounded(c, box.x, box.y, box.w, box.h, 22); photo(c, m, box);
  // Stamp
  turned(c, 858, box.y + box.h - 30, -0.22, () => {
    c.fillStyle = '#FFFDF6'; circle(c, 0, 0, 122); c.fill();
    c.strokeStyle = m.color; c.lineWidth = 8; circle(c, 0, 0, 112); c.stroke(); c.lineWidth = 3; circle(c, 0, 0, 98); c.stroke();
    text(c, m.words.stamp.toUpperCase(), 0, 3, { size: 68, max: 172, weight: '800', font: FONTS.display, fill: m.color, align: 'center', base: 'middle' });
  });
  const ny = box.y + box.h + 112;
  bigName(c, m, x + 40, ny, { max: 640, size: 108, fill: ink, gap: 0.9 });
  const f = ny + 176;
  const cell = (cx, label, value, max) => {
    text(c, label, cx, f, { size: 30, weight: '600', fill: '#566085' });
    text(c, value, cx, f + 56, { size: 54, max, fill: m.color, ...face(m) });
  };
  cell(x + 40, 'Team', m.words.team, 440); cell(x + 510, m.words.label, m.words.value, 380);
  if (m.line) text(c, quoted(m.line), x + 40, f + 116, { size: 38, max: 850, weight: '600', fill: '#3C4770' });
  c.strokeStyle = '#B9BED0'; c.lineWidth = 6; c.setLineDash([4, 20]); c.lineCap = 'round';
  c.beginPath(); c.moveTo(x + 62, cut); c.lineTo(x + w - 50, cut); c.stroke(); c.setLineDash([]); c.lineCap = 'butt';
  ball(c, 540, cut, 34);
  // Stub
  const end = y + h - 40;
  if (list) {
    text(c, 'My playing team', x + 40, cut + 62, { size: 42, fill: ink, ...face(m) });
    squad(c, m, { x: x + 40, y: cut + 78, w: 740, h: end - cut - 78, ink, accent: m.color, size: 32 });
  } else {
    text(c, 'Admit one champion', x + 40, cut + 104, { size: 72, max: 720, fill: ink, ...face(m) });
    text(c, 'Valid until the last ball', x + 40, cut + 158, { size: 36, weight: '600', fill: '#566085' });
    stumps(c, 810, cut + 176, 120);
  }
  const r = random(hash(m.person.name));
  c.fillStyle = ink;
  for (let yy = cut + 50; yy < end;) { const b = 3 + Math.floor(r() * 4) * 3; c.fillRect(x + w - 128, yy, 88, Math.min(b, end - yy)); yy += b + 4 + Math.floor(r() * 3) * 3; }
}

/* ---------- Collector: a foil trading card ---------- */
function foil(c, x0, y0, x1, y1) {
  return linear(c, x0, y0, x1, y1, '#F9E7A8', '#C58B2A', '#FFF6CF', '#E9488A', '#8E7BEA', '#4CC3DE', '#F4FFE9', '#D9A441', '#FFF1B8', '#B87A1E');
}
function collectorBg(c, m, W, H) {
  c.fillStyle = radial(c, W / 2, H * 0.42, H * 0.7, mix(m.color, '#0B1030', 0.25), '#0B1030', '#04060F'); c.fillRect(0, 0, W, H);
  const r = random(12);
  for (const a of [-0.65, 0.65]) bat(c, W / 2, H * 0.5, H * 0.95, a, { ink: mix('#0B1030', '#E7BE62', 0.12) });
  for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(255,236,180,${0.15 + r() * 0.6})`; star(c, r() * W, r() * H, 4 + r() * 13, 1.6, 4); c.fill(); }
}
function collector(c, m) {
  const list = m.mates.length > 0;
  collectorBg(c, m, 1080, 1920);
  const [x, y, w, h] = [70, 128, 940, list ? 1310 : m.line ? 1530 : 1600];
  shadow(c, alpha(mix(m.color, '#FFFFFF', 0.3), 0.8), 90, 0, 0, () => { c.fillStyle = foil(c, x, y, x + w, y + h); rounded(c, x, y, w, h, 56); c.fill(); });
  const box = { x: x + 28, y: y + 28, w: w - 56, h: h - 56 };
  rounded(c, box.x, box.y, box.w, box.h, 36); photo(c, m, { ...box, h: box.h - 200 });
  c.save(); rounded(c, box.x, box.y, box.w, box.h, 36); c.clip();
  // Holographic sheen
  c.globalCompositeOperation = 'soft-light';
  for (let i = 0; i < 4; i++) { const sx = x - 200 + i * 330; c.fillStyle = linear(c, sx, 0, sx + 190, 0, 'rgba(76,195,222,0)', 'rgba(120,230,255,0.5)', 'rgba(255,140,200,0.5)', 'rgba(255,200,90,0)'); poly(c, [[sx + 260, y], [sx + 420, y], [sx + 100, y + h], [sx - 60, y + h]]); c.fill(); }
  c.globalCompositeOperation = 'source-over';
  const p = y + h - 430;
  c.fillStyle = linear(c, 0, p - 150, 0, p + 130, 'rgba(8,12,38,0)', 'rgba(8,12,38,0.97)', 'rgba(8,12,38,1)'); c.fillRect(x, p - 150, w, 600);
  c.restore();
  // Corner medal: role; top right: logo
  shadow(c, 'rgba(0,0,0,0.5)', 26, 0, 8, () => { c.fillStyle = 'rgba(8,12,38,0.9)'; poly(c, [[box.x + 24, box.y + 24], [box.x + 226, box.y + 24], [box.x + 226, box.y + 214], [box.x + 125, box.y + 268], [box.x + 24, box.y + 214]]); c.fill(); });
  c.strokeStyle = '#E7BE62'; c.lineWidth = 5; c.stroke();
  logo(c, m, box.x + 125, box.y + 44, 168, 'light');
  const q = box.x + box.w;
  shadow(c, 'rgba(0,0,0,0.5)', 26, 0, 8, () => { c.fillStyle = 'rgba(8,12,38,0.9)'; poly(c, [[q - 24, box.y + 24], [q - 226, box.y + 24], [q - 226, box.y + 214], [q - 125, box.y + 268], [q - 24, box.y + 214]]); c.fill(); });
  c.strokeStyle = '#E7BE62'; c.lineWidth = 5; c.stroke();
  crossed(c, q - 125, box.y + 130, 168);
  const end = bigName(c, m, 540, p + 92, { max: 830, size: 128, fill: linear(c, 150, 0, 930, 0, ...GOLD), align: 'center', gap: 0.9 });
  c.fillStyle = m.color; poly(c, [[190, end + 28], [890, end + 28], [860, end + 112], [220, end + 112]]); c.fill(); c.strokeStyle = '#E7BE62'; c.lineWidth = 4; c.stroke();
  text(c, m.words.team, 540, end + 71, { size: 54, max: 580, fill: '#FFFFFF', align: 'center', base: 'middle', ...face(m) });
  text(c, `${m.words.label} ${m.words.value}`, 540, end + 176, { size: 50, max: 800, fill: '#FFE7A6', align: 'center', ...face(m) });
  const under = y + h + 30;
  let yy = under;
  if (m.line) { text(c, quoted(m.line), 540, yy + 36, { size: 42, max: 900, weight: '600', fill: '#FFE7A6', align: 'center' }); yy += 58; }
  if (list) squad(c, m, { x: 90, y: yy, w: 920, h: 1742 - yy, ink: '#FFFFFF', accent: '#F2CB70', size: 34 });
  text(c, m.words.league, 540, 1796, { size: 32, max: 900, weight: '600', fill: 'rgba(255,255,255,0.85)', align: 'center' });
}

/* ---------- Royal: palace window with a gold mandala of bats and balls ---------- */
const GOLD = ['#FFF0BE', '#D9A441', '#FFE9A8', '#B97A1F'];
function mandala(c, x, y, r, color) {
  c.save(); c.translate(x, y); c.strokeStyle = color; c.fillStyle = color; c.lineWidth = 3;
  for (const [d, n, h] of [[0.5, 16, 0.15], [0.7, 22, 0.17], [0.9, 28, 0.17]]) {
    circle(c, 0, 0, r * (d - 0.1)); c.stroke();
    for (let i = 0; i < n; i++) {
      turned(c, 0, 0, (i / n) * Math.PI * 2, () => bat(c, 0, -r * d, r * h, Math.PI, { ink: color }));
      turned(c, 0, 0, ((i + 0.5) / n) * Math.PI * 2, () => ball(c, 0, -r * (d + 0.02), r * 0.021, 0.5, { ink: color }));
    }
  }
  c.setLineDash([2, 16]); c.lineWidth = 7; c.lineCap = 'round'; circle(c, 0, 0, r); c.stroke();
  c.restore();
}
function royalBg(c, m, W, H, cx = W / 2, cy = H * 0.4) {
  c.fillStyle = radial(c, cx, cy, H * 0.72, '#A3173F', '#6E0D2C', '#35041A'); c.fillRect(0, 0, W, H);
  mandala(c, cx, cy, W * 0.66, 'rgba(240,196,98,0.34)');
}
function royal(c, m) {
  const list = m.mates.length > 0;
  const low = list ? 1080 : 1230;
  royalBg(c, m, 1080, 1920, 540, 720);
  const gold = linear(c, 100, 0, 980, 0, ...GOLD);
  // Double gold border with lotus corners
  c.strokeStyle = gold; c.lineWidth = 5; c.strokeRect(34, 34, 1012, 1852); c.lineWidth = 2; c.strokeRect(48, 48, 984, 1824);
  logo(c, m, 540, 112, 220, 'light');
  // Scalloped arch
  const [cx, half, spring] = [540, 372, 700];
  const arch = (g) => {
    const a = half + g;
    c.beginPath(); c.moveTo(cx - a, low + g); c.lineTo(cx - a, spring);
    c.bezierCurveTo(cx - a, 540 - g, cx - a * 0.62, 470 - g, cx - a * 0.3, 440 - g);
    c.bezierCurveTo(cx - a * 0.14, 424 - g, cx - a * 0.05, 400 - g, cx, 360 - g * 1.3);
    c.bezierCurveTo(cx + a * 0.05, 400 - g, cx + a * 0.14, 424 - g, cx + a * 0.3, 440 - g);
    c.bezierCurveTo(cx + a * 0.62, 470 - g, cx + a, 540 - g, cx + a, spring);
    c.lineTo(cx + a, low + g); c.closePath();
  };
  shadow(c, 'rgba(0,0,0,0.55)', 50, 0, 16, () => { c.fillStyle = gold; arch(34); c.fill(); });
  c.fillStyle = '#5A0A25'; arch(24); c.fill();
  c.strokeStyle = '#F2CD78'; c.lineWidth = 9; c.lineCap = 'round'; c.setLineDash([1, 22]); arch(13); c.stroke(); c.setLineDash([]); c.lineCap = 'butt';
  arch(0); photo(c, m, { x: cx - half, y: 360, w: half * 2, h: low - 360 });
  c.strokeStyle = gold; c.lineWidth = 6; arch(0); c.stroke();
  // Name on a gold plate
  const s = low - 54;
  shadow(c, 'rgba(0,0,0,0.5)', 30, 0, 12, () => {
    c.fillStyle = gold; c.beginPath(); c.moveTo(130, s); c.lineTo(950, s); c.quadraticCurveTo(946, s + 62, 1000, s + 118); c.quadraticCurveTo(946, s + 174, 950, s + 236); c.lineTo(130, s + 236); c.quadraticCurveTo(134, s + 174, 80, s + 118); c.quadraticCurveTo(134, s + 62, 130, s); c.fill();
  });
  c.strokeStyle = 'rgba(90,10,37,0.6)'; c.lineWidth = 3; c.strokeRect(150, s + 16, 780, 204);
  const lines = nameLines(m.person.name);
  lines.forEach((l, i) => text(c, l, 540, s + 122 + (i - (lines.length - 1) / 2) * 92, { size: 98, max: 730, fill: '#4A0820', align: 'center', base: 'middle', ...face(m, FONTS.print, '') }));
  text(c, m.words.team, 540, s + 322, { size: 76, max: 860, fill: '#FFE9A8', align: 'center', ...face(m, FONTS.print, '') });
  text(c, `${m.words.label} ${m.words.value}`, 540, s + 388, { size: 46, max: 860, weight: '600', fill: '#FFFFFF', align: 'center' });
  let y = s + 418;
  if (m.line) { text(c, quoted(m.line), 540, y + 36, { size: 42, max: 880, fill: '#FFD98A', align: 'center', font: m.hand ? FONTS.hand : FONTS.print }); y += 62; }
  c.fillStyle = gold; c.fillRect(240, y + 12, 250, 3); c.fillRect(590, y + 12, 250, 3); ball(c, 540, y + 14, 25);
  if (list) squad(c, m, { x: 110, y: y + 48, w: 890, h: 1752 - y - 48, ink: '#FFF3D9', accent: '#FFCB5E', size: 36 });
  text(c, m.words.league, 540, 1806, { size: 32, max: 880, weight: '600', fill: '#FFE9A8', align: 'center' });
}

/* ---------- Red ball: everything on match-ball leather ---------- */
function leatherBg(c, m, W, H) {
  c.fillStyle = radial(c, W * 0.4, H * 0.3, H * 0.85, '#D6272E', '#A3121A', '#4E060B'); c.fillRect(0, 0, W, H);
  const r = random(17);
  for (let i = 0; i < 1700; i++) { c.fillStyle = r() > 0.5 ? 'rgba(255,190,170,0.07)' : 'rgba(40,0,0,0.13)'; circle(c, r() * W, r() * H, 1 + r() * 3); c.fill(); }
  // The seam runs down both sides
  for (const [x, dir] of [[62, 1], [W - 62, -1]]) {
    for (const d of [-34, 34]) { c.strokeStyle = 'rgba(60,0,4,0.5)'; c.lineWidth = 5; c.beginPath(); c.moveTo(x + d, 0); c.lineTo(x + d, H); c.stroke(); }
    c.strokeStyle = '#FFF0D2'; c.lineWidth = 7; c.lineCap = 'round';
    for (let y = 8; y < H; y += 32) for (const d of [-17, 17]) { c.beginPath(); c.moveTo(x + d - 11, y - 7 * dir); c.lineTo(x + d + 11, y + 7 * dir); c.stroke(); }
    c.lineCap = 'butt';
  }
}
function leather(c, m) {
  const list = m.mates.length > 0;
  const [cy, r] = list ? [716, 338] : [738, 356];
  leatherBg(c, m, 1080, 1920);
  const gold = linear(c, 170, 0, 910, 0, ...GOLD);
  logo(c, m, 540, 112, 214, 'light');
  const h = r * 2.75;
  shadow(c, 'rgba(0,0,0,0.5)', 24, 0, 12, () => { bat(c, 540, cy - 40, h, Math.PI - 0.8); bat(c, 540, cy - 40, h, Math.PI + 0.8); });
  shadow(c, 'rgba(0,0,0,0.6)', 44, 0, 16, () => { c.fillStyle = radial(c, 440, cy - 160, r * 1.5, '#F0625A', '#B3151D', '#6B0A11'); circle(c, 540, cy, r + 46); c.fill(); });
  stitches(c, 540, cy, r + 26, 24, '#FFF0D2');
  c.fillStyle = gold; circle(c, 540, cy, r + 8); c.fill();
  circle(c, 540, cy, r); photo(c, m, { x: 540 - r, y: cy - r, w: r * 2, h: r * 2 });
  // Stamped in gold, like the maker's name on a ball
  shadow(c, 'rgba(50,0,0,0.75)', 8, 0, 5, () => bigName(c, m, 540, cy + r + 150, { max: 800, size: 122, fill: gold, align: 'center', gap: 0.92 }));
  const t = cy + r + 306;
  c.fillStyle = gold; rounded(c, 210, t, 660, 90, 45); c.fill();
  text(c, m.words.team, 540, t + 47, { size: 60, max: 580, fill: '#4E060B', align: 'center', base: 'middle', ...face(m) });
  text(c, `${m.words.label} ${m.words.value}`, 540, t + 150, { size: 48, max: 780, weight: '700', fill: '#FFFFFF', align: 'center' });
  let y = t + 172;
  if (m.line) { text(c, quoted(m.line), 540, y + 38, { size: 42, max: 780, weight: '600', fill: '#FFE3AE', align: 'center' }); y += 58; }
  if (list) {
    c.fillStyle = 'rgba(50,2,6,0.55)'; rounded(c, 132, y + 8, 816, 1744 - y, 24); c.fill();
    squad(c, m, { x: 156, y: y + 20, w: 780, h: 1720 - y, ink: '#FFFFFF', accent: '#FFD071', size: 33 });
  } else stumps(c, 540, 1744, Math.max(60, Math.min(170, 1716 - y)));
  text(c, m.words.league, 540, 1806, { size: 32, max: 780, weight: '600', fill: '#FFE3AE', align: 'center' });
}

/* ---------- My jersey: the team shirt in any colour ---------- */
function posterBg(c, m, W, H) {
  const k = m.custom;
  const ink = inkOn(k);
  c.fillStyle = k; c.fillRect(0, 0, W, H);
  c.fillStyle = alpha(ink, 0.055); for (let x = 0; x < W; x += 54) c.fillRect(x, 0, 20, H);
  dots(c, 0, 0, W, H, 18, 1.5, 1.5, 'rgba(0,0,0,0.1)');
  // Side panels with piping
  for (const s of [0, 1]) {
    c.save(); if (s) { c.translate(W, 0); c.scale(-1, 1); }
    c.beginPath(); c.moveTo(0, H * 0.12); c.bezierCurveTo(W * 0.16, H * 0.36, W * 0.02, H * 0.6, W * 0.06, H); c.lineTo(0, H); c.closePath();
    c.fillStyle = mix(k, '#000000', 0.32); c.fill(); c.strokeStyle = alpha(ink, 0.75); c.lineWidth = 7; c.stroke();
    c.restore();
  }
  // Collar
  poly(c, [[W * 0.27, -20], [W * 0.5, 138], [W * 0.73, -20]]); c.fillStyle = mix(k, '#000000', 0.5); c.fill(); c.strokeStyle = ink; c.lineWidth = 26; c.stroke(); c.strokeStyle = k; c.lineWidth = 7; c.stroke();
  for (const a of [-0.65, 0.65]) bat(c, W * 0.5, H * 0.72, W * 0.95, a, { ink: mix(k, ink, 0.08) });
}
function poster(c, m) {
  const k = m.custom;
  const ink = inkOn(k);
  const list = m.mates.length > 0;
  const low = list ? 1090 : 1260;
  posterBg(c, m, 1080, 1920);
  logo(c, m, 190, 112, 200, ink === '#FFFFFF' ? 'light' : 'dark');
  text(c, m.words.stamp, 1010, 250, { size: 128, max: 620, fill: ink, align: 'right', ...face(m) });
  const box = { x: 70, y: 350, w: 860, h: low - 350 };
  const shape = () => rounded(c, box.x, box.y, box.w, box.h, 300);
  shape(); photo(c, m, box, { back: mix(k, '#777777', 0.3) });
  c.strokeStyle = ink; c.lineWidth = 12; shape(); c.stroke();
  ball(c, 890, low - 64, 74); bat(c, 1000, low - 480, 560, 0.06);
  const end = bigName(c, m, 70, low + 140, { max: 940, size: 158, fill: ink, gap: 0.86 });
  text(c, m.words.team, 70, end + 84, { size: 72, max: 940, fill: ink, ...face(m) });
  text(c, `${m.words.label} ${m.words.value}`, 70, end + 146, { size: 46, max: 940, weight: '600', fill: ink });
  text(c, m.words.league, 1010, 306, { size: 34, max: 600, weight: '700', fill: ink, align: 'right' });
  let y = end + 170;
  if (m.line) { text(c, quoted(m.line), 70, y + 38, { size: 44, max: 940, weight: '700', fill: ink }); y += 60; }
  c.fillStyle = ink; c.fillRect(70, y + 10, 940, 5);
  if (list) squad(c, m, { x: 70, y: y + 30, w: 940, h: 1790 - y - 30, ink, accent: ink, size: 38 });
}

/* ---------- My picture: the viewer's own background ---------- */
function pictureBg(c, m, W, H) {
  if (m.picture) cover(c, m.picture, { x: 0, y: 0, w: W, h: H }, { ...ADJUST, zoom: 1, y: 0 });
  else { c.fillStyle = linear(c, 0, 0, W, H, BRAND.cyan, BRAND.blue, '#6A4FB0', BRAND.pink, BRAND.orange); c.fillRect(0, 0, W, H); }
}
function picture(c, m) {
  const list = m.mates.length > 0;
  pictureBg(c, m, 1080, 1920);
  c.fillStyle = linear(c, 0, 0, 0, 1920, 'rgba(8,12,38,0.6)', 'rgba(8,12,38,0.06)', 'rgba(8,12,38,0.3)', 'rgba(8,12,38,0.92)', 'rgba(8,12,38,0.96)'); c.fillRect(0, 0, 1080, 1920);
  logo(c, m, 540, 112, 220, 'light');
  const [cy, r] = list ? [690, 318] : [790, 390];
  shadow(c, 'rgba(0,0,0,0.5)', 24, 0, 12, () => { bat(c, 540, cy - 40, r * 2.75, Math.PI - 0.8); bat(c, 540, cy - 40, r * 2.75, Math.PI + 0.8); });
  shadow(c, 'rgba(0,0,0,0.5)', 50, 0, 14, () => { c.fillStyle = streak(c, 540 - r, cy, 540 + r, cy); circle(c, 540, cy, r + 20); c.fill(); });
  c.fillStyle = '#FFFFFF'; circle(c, 540, cy, r + 8); c.fill();
  circle(c, 540, cy, r); photo(c, m, { x: 540 - r, y: cy - r, w: r * 2, h: r * 2 });
  ball(c, 540 + r * 0.76, cy + r * 0.7, 70);
  const end = bigName(c, m, 540, cy + r + 146, { max: 960, size: 138, fill: '#FFFFFF', align: 'center', gap: 0.9 });
  c.fillStyle = streak(c, 340, 0, 740, 0); c.fillRect(340, end + 34, 400, 8);
  text(c, m.words.team, 540, end + 114, { size: 70, max: 900, fill: '#FFFFFF', align: 'center', ...face(m) });
  text(c, `${m.words.label} ${m.words.value}`, 540, end + 176, { size: 46, max: 900, weight: '600', fill: '#FFD9A8', align: 'center' });
  let y = end + 200;
  if (m.line) { text(c, quoted(m.line), 540, y + 40, { size: 44, max: 940, weight: '600', fill: '#FFFFFF', align: 'center' }); y += 62; }
  if (list) squad(c, m, { x: 90, y: y + 14, w: 920, h: 1738 - y - 14, ink: '#FFFFFF', accent: '#FFC27A', size: 36 });
  text(c, m.words.league, 540, 1796, { size: 32, max: 900, weight: '600', fill: 'rgba(255,255,255,0.9)', align: 'center' });
}

/** ring = [outer ring, ribbon, ribbon text] of the profile picture; ink = lettering on the background. */
export const DESIGNS = [
  { id: 'strike', name: 'Strike', draw: strike, bg: strikeBg, ring: () => [BRAND.navy2, BRAND.pink, '#FFFFFF'] },
  { id: 'paper', name: 'Front page', draw: frontPage, bg: paperBg, font: FONTS.print, weight: '', look: 'gray', ring: () => ['#1E1B16', '#A3201D', '#FFFFFF'] },
  { id: 'comic', name: 'Comic', draw: comic, bg: comicBg, font: FONTS.comic, weight: '', ring: () => ['#14121F', '#EF3E5B', '#FFFFFF'] },
  { id: 'stadium', name: 'Stadium', draw: stadium, bg: stadiumBg, ring: () => ['#0A1130', '#F5821F', '#1B0E02'] },
  { id: 'ticket', name: 'Match ticket', draw: ticket, bg: ticketBg, ring: (m) => [mix(m.color, '#000000', 0.45), '#FFFDF6', BRAND.navy2] },
  { id: 'collector', name: 'Gold card', draw: collector, bg: collectorBg, ring: () => ['#0B1030', '#E7BE62', '#241703'] },
  { id: 'royal', name: 'Royal', draw: royal, bg: royalBg, font: FONTS.print, weight: '', ring: () => ['#4A0820', '#E4B557', '#4A0820'] },
  { id: 'leather', name: 'Red ball', draw: leather, bg: leatherBg, ring: () => ['#8E0F17', '#F0CB74', '#4E060B'] },
  { id: 'colour', name: 'My jersey', draw: poster, bg: posterBg, ring: (m) => [mix(m.custom, '#000000', 0.5), m.custom, inkOn(m.custom)] },
  { id: 'picture', name: 'My picture', draw: picture, bg: pictureBg, ring: () => [BRAND.navy3, BRAND.orange, '#1B0E02'] },
];
export const designOf = (id) => DESIGNS.find((d) => d.id === id) || DESIGNS[0];

/** WhatsApp cuts the picture to a circle, so everything stays inside one. */
function profile(c, m, d) {
  const [ring, ribbon, ink] = d.ring(m);
  d.bg(c, m, 1080, 1080, 540, 540);
  c.fillStyle = ring; circle(c, 540, 540, 508); c.fill();
  c.strokeStyle = streak(c, 40, 0, 1040, 0); c.lineWidth = 12; circle(c, 540, 540, 502); c.stroke();
  arcText(c, m.words.league, 540, 540, 457, { size: 48, font: FONTS.display, weight: '700', fill: '#FFFFFF', max: Math.PI * 0.88 });
  ball(c, 88, 624, 40); ball(c, 992, 624, 40);
  c.fillStyle = '#FFFFFF'; circle(c, 540, 540, 420); c.fill();
  circle(c, 540, 540, 410); photo(c, m, { x: 130, y: 130, w: 820, h: 820 }, { look: d.look });
  shadow(c, 'rgba(0,0,0,0.45)', 24, 0, 8, () => { c.fillStyle = ribbon; poly(c, [[112, 772], [968, 772], [936, 842], [968, 912], [112, 912], [144, 842]]); c.fill(); });
  text(c, d.font === FONTS.print ? m.person.name : caps(m, m.person.name), 540, 845, { size: 104, max: 740, fill: ink, align: 'center', base: 'middle', ...face(m, d.font, d.weight) });
  arcText(c, m.person.team || m.person.role, 540, 540, 457, { size: 56, font: m.hand ? FONTS.hand : FONTS.display, weight: m.hand ? '' : '800', fill: '#FFFFFF', bottom: true, max: 1, spacing: 0.03 });
}

/**
 * Draws a card on `canvas`, `width` pixels wide. Returns the photo's box (in card pixels), for dragging.
 * o = { person, design, format, photo, adjust, hand, line, members, custom, picture, logo }
 */
export function drawCard(canvas, o, width) {
  const [W, H] = SIZES[o.format];
  const d = designOf(o.design);
  const w = width || W;
  const h = Math.round((w * H) / W);
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  const c = canvas.getContext('2d');
  const m = { ...o, line: o.line?.trim(), color: o.person.color, words: wordsOf(o.person), mates: o.members ? o.person.mates : [], box: null };
  c.save();
  c.setTransform(w / W, 0, 0, w / W, 0, 0);
  c.clearRect(0, 0, W, H);
  if (o.format === 'profile') profile(c, m, d);
  else d.draw(c, m);
  c.restore();
  return m.box;
}
