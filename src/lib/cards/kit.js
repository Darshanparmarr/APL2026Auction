// Drawing tools shared by all card designs (plain canvas, no libraries).
import { initials } from '../theme.js';

export const FONTS = {
  display: '"Saira Semi Condensed", "Arial Narrow", sans-serif',
  text: 'Barlow, "Segoe UI", sans-serif',
  comic: 'Bangers, Impact, sans-serif',
  print: '"Rozha One", Georgia, serif',
  hand: '"Kaushan Script", cursive',
};
export const BRAND = { cyan: '#4CC3DE', blue: '#3A86D4', pink: '#E9488A', orange: '#F5821F', navy: '#263A80', navy2: '#18265A', navy3: '#0F1A40' };

/** Loads the card fonts: canvas text does not wait for fonts by itself. */
export function loadFonts() {
  return Promise.all(['800 40px "Saira Semi Condensed"', '700 40px "Saira Semi Condensed"', '600 40px Barlow', '700 40px Barlow', '40px Bangers', '40px "Rozha One"', '40px "Kaushan Script"']
    .map((f) => document.fonts.load(f).catch(() => null)));
}

/** Same numbers for the same seed, so a card never changes between two drawings. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const mix = (a, b, t) => `#${rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('')}`;
export const alpha = (hex, a) => `rgba(${rgb(hex).join(',')},${a})`;
const lum = (hex) => { const [r, g, b] = rgb(hex).map((v) => (v / 255) ** 2.2); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
/** White or navy, whichever reads better on `hex`. */
export const inkOn = (hex) => (lum(hex) > 0.36 ? BRAND.navy3 : '#FFFFFF');

export function linear(c, x0, y0, x1, y1, ...colors) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  colors.forEach((k, i) => g.addColorStop(i / (colors.length - 1), k));
  return g;
}
export function radial(c, x, y, r, ...colors) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  colors.forEach((k, i) => g.addColorStop(i / (colors.length - 1), k));
  return g;
}

export function poly(c, points) {
  c.beginPath();
  points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y)));
  c.closePath();
}
export function rounded(c, x, y, w, h, r) {
  const k = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + k, y);
  c.arcTo(x + w, y, x + w, y + h, k); c.arcTo(x + w, y + h, x, y + h, k);
  c.arcTo(x, y + h, x, y, k); c.arcTo(x, y, x + w, y, k);
  c.closePath();
}
export function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.closePath(); }
export function star(c, x, y, outer, inner, n, turn = 0, wobble = null) {
  poly(c, Array.from({ length: n * 2 }, (_, i) => {
    const r = (i % 2 ? inner : outer) * (wobble ? 0.86 + wobble() * 0.28 : 1);
    const a = turn + (i * Math.PI) / n;
    return [x + Math.cos(a) * r, y + Math.sin(a) * r];
  }));
}
export function shadow(c, color, blur, x, y, draw) {
  c.save();
  // Shadows ignore the canvas scale, so small previews need smaller ones.
  const k = c.getTransform().a || 1;
  c.shadowColor = color; c.shadowBlur = blur * k; c.shadowOffsetX = x * k; c.shadowOffsetY = y * k;
  draw();
  c.restore();
}
export function turned(c, x, y, angle, draw) { c.save(); c.translate(x, y); c.rotate(angle); draw(); c.restore(); }

/** One line of text that always fits in `max`: it gets smaller when needed. Returns the size used. */
export function text(c, str, x, y, { size, font = FONTS.text, weight = '', max = 1000, fill = '#000', align = 'left', stroke, lw = 0, spacing = 0, base = 'alphabetic' }) {
  const set = (s) => {
    c.font = `${weight} ${s}px ${font}`;
    if ('letterSpacing' in c) c.letterSpacing = `${spacing * s}px`;
  };
  set(size);
  const w = c.measureText(str).width;
  const used = w > max ? size * (max / w) : size;
  set(used);
  c.textAlign = align; c.textBaseline = base;
  if (stroke) { c.lineJoin = 'round'; c.lineWidth = lw * (used / size); c.strokeStyle = stroke; c.strokeText(str, x, y); }
  c.fillStyle = fill; c.fillText(str, x, y);
  if ('letterSpacing' in c) c.letterSpacing = '0px';
  return used;
}

/** Splits words over lines no wider than `max`. */
export function wrap(c, str, max) {
  const lines = [];
  for (const word of str.split(/\s+/)) {
    const last = lines[lines.length - 1];
    if (last && c.measureText(`${last} ${word}`).width <= max) lines[lines.length - 1] = `${last} ${word}`;
    else lines.push(word);
  }
  return lines;
}
/** Paragraph that fits in a box. Returns the y below the last line. */
export function paragraph(c, str, x, y, { size, font = FONTS.text, weight = '', max, height = Infinity, lead = 1.2, fill, align = 'left', min = 14 }) {
  let s = size;
  let lines;
  for (; ; s *= 0.94) {
    c.font = `${weight} ${s}px ${font}`;
    lines = wrap(c, str, max);
    if (s <= min || (lines.length * s * lead <= height && lines.every((l) => c.measureText(l).width <= max))) break;
  }
  c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillStyle = fill;
  lines.forEach((l, i) => c.fillText(l, x, y + s * 0.82 + i * s * lead));
  return y + lines.length * s * lead;
}

/** A name on two lines, split where both lines are about the same length. */
export function nameLines(name) {
  const w = name.trim().split(/\s+/);
  if (w.length < 2) return w;
  let best = null;
  for (let i = 1; i < w.length; i++) {
    const pair = [w.slice(0, i).join(' '), w.slice(i).join(' ')];
    const len = Math.max(...pair.map((p) => p.length));
    if (!best || len < best.len) best = { pair, len };
  }
  return best.pair;
}

/** Text along a circle, centred at the top (or at the bottom, readable from below). */
export function arcText(c, str, x, y, r, { size, font, weight = '', fill, bottom = false, spacing = 0.06, max = Math.PI * 0.9 }) {
  c.font = `${weight} ${size}px ${font}`;
  const wide = [...str].map((ch) => c.measureText(ch).width + size * spacing);
  const total = wide.reduce((a, b) => a + b, 0) / r;
  const k = Math.min(1, max / total);
  c.font = `${weight} ${size * k}px ${font}`;
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = fill;
  let a = (-total * k) / 2;
  [...str].forEach((ch, i) => {
    const step = (wide[i] * k) / r;
    const mid = a + step / 2;
    c.save();
    c.translate(x, y);
    c.rotate(bottom ? -mid : mid);
    c.fillText(ch, 0, bottom ? r : -r);
    c.restore();
    a += step;
  });
}

/** Dots that grow along y (from → to, in radius), for printed looks. */
export function dots(c, x, y, w, h, gap, from, to, color) {
  c.fillStyle = color;
  c.beginPath();
  for (let j = 0, yy = y; yy <= y + h; yy += gap * 0.5, j++) {
    const r = from + (to - from) * ((yy - y) / h);
    if (r < 0.4) continue;
    for (let xx = x + (j % 2 ? gap / 2 : 0); xx <= x + w; xx += gap) { c.moveTo(xx + r, yy); c.arc(xx, yy, r, 0, Math.PI * 2); }
  }
  c.fill();
}

/** Limits for the photo controls. x, y: -1 … 1, where y = 1 shows the top of the picture. */
export const ADJUST = { zoom: 1.12, x: 0, y: 0.35 };
export const ZOOM = [1.05, 3.5];

const coverScale = (img, w, h, zoom) => Math.max(w / img.width, h / img.height) * zoom;

/** How far the picture can move inside a box at this zoom (pixels from the middle). */
export function slack(img, box, zoom) {
  const s = coverScale(img, box.w, box.h, zoom);
  return { x: (img.width * s - box.w) / 2, y: (img.height * s - box.h) / 2 };
}
export function cover(c, img, { x, y, w, h }, { zoom, x: dx, y: dy }) {
  const s = coverScale(img, w, h, zoom);
  const room = slack(img, { w, h }, zoom);
  c.drawImage(img, x + w / 2 - (img.width * s) / 2 + dx * room.x, y + h / 2 - (img.height * s) / 2 + dy * room.y, img.width * s, img.height * s);
}

/**
 * The player's photo inside the current path (or the cartoon cricketer without a photo).
 * `box` is the rectangle around the path. look: 'gray' = black and white.
 */
export function photo(c, m, box, { look = '', back } = {}) {
  m.box = box;
  c.save();
  c.clip();
  if (m.photo) cover(c, m.photo, box, m.adjust);
  else cricketer(c, box, m.person, back || m.color);
  if (look === 'gray') {
    c.globalCompositeOperation = 'saturation';
    c.fillStyle = '#808080'; c.fillRect(box.x, box.y, box.w, box.h);
    c.globalCompositeOperation = 'source-over';
  }
  c.restore();
}

/** Cartoon cricketer in the team colour, standing on the bottom edge of the box. */
function cricketer(c, { x, y, w, h }, person, color) {
  c.fillStyle = radial(c, x + w / 2, y + h * 0.42, Math.max(w, h) * 0.75, mix(color, '#FFFFFF', 0.86), mix(color, '#FFFFFF', 0.35));
  c.fillRect(x, y, w, h);
  c.save();
  const s = Math.min(w / 78, h / 92);
  c.translate(x + w / 2, y + h);
  c.scale(s, s);
  c.translate(-50, -102);
  const shape = (d, fill, stroke, lw = 1.5) => {
    const p = new Path2D(d);
    if (fill) { c.fillStyle = fill; c.fill(p); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(p); }
  };
  const dark = mix(color, '#000000', 0.28);
  const skin = '#C98B5B';
  // bat over the shoulder
  c.save(); c.translate(82, 62); c.rotate(0.42);
  shape('M-2 -2 L2 -2 L2 26 L-2 26 Z', '#2B2B33');
  shape('M-5.5 -44 Q0 -48 5.5 -44 L5.5 -6 Q3 -1 0 -1 Q-3 -1 -5.5 -6 Z', '#E8C48A', '#A97B43', 0.9);
  shape('M0 -44 L0 -6', null, 'rgba(120,80,35,0.35)', 0.8);
  c.restore();
  shape('M12 106 Q12 76 38 71 L62 71 Q88 76 88 106 Z', color);
  shape('M12 106 Q12 84 24 77 L29 106 Z M88 106 Q88 84 76 77 L71 106 Z', dark);
  shape('M43 60 L57 60 L58 73 L50 80 L42 73 Z', mix(skin, '#000000', 0.14));
  shape('M37 71 L50 84 L63 71', null, '#FFFFFF', 2.6);
  shape('M33 42 Q33 66 50 66 Q67 66 67 42 Z', skin);
  // helmet, peak and grille
  shape('M29 46 Q27 18 50 18 Q73 18 71 46 L66 46 L64 41 L36 41 L34 46 Z', dark);
  shape('M33 38 Q34 22 48 21', null, 'rgba(255,255,255,0.4)', 2.4);
  shape('M27 40 Q50 32 73 40 L72 45 Q50 38 28 45 Z', mix(color, '#000000', 0.5));
  shape('M41.5 47.5 L45 47.5 M55 47.5 L58.5 47.5', null, '#2A1810', 2.6);
  shape('M44 57.5 Q50 62 56 57.5', null, '#5A2E1A', 1.9);
  shape('M33 50.5 Q50 55.5 67 50.5 M34.5 56 Q50 67 65.5 56 M36 44 L37.5 60 M64 44 L62.5 60', null, 'rgba(238,243,250,0.9)', 1.4);
  text(c, initials(person.name), 50, 98, { size: 13, font: FONTS.display, weight: '800', fill: 'rgba(255,255,255,0.95)', align: 'center' });
  c.restore();
}

/** The logo with a clear background: as it is, and with white lettering for dark cards. */
export async function loadLogo() {
  const img = await loadImage('/apl-logo.png');
  const make = (light) => {
    const k = document.createElement('canvas');
    k.width = img.width; k.height = img.height;
    const c = k.getContext('2d');
    c.drawImage(img, 0, 0);
    const data = c.getImageData(0, 0, k.width, k.height);
    const d = data.data;
    for (let i = 0; i < d.length; i += 4) {
      const a = Math.min(1, (255 - Math.min(d[i], d[i + 1], d[i + 2])) / 110);
      // Take the white paper out of the soft edges.
      for (let j = 0; j < 3; j++) d[i + j] = a ? Math.max(0, 255 - (255 - d[i + j]) / a) : 255;
      d[i + 3] = a * 255;
      if (light) {
        const t = Math.max(0, 1 - Math.hypot(d[i] - 38, d[i + 1] - 58, d[i + 2] - 128) / 62);
        for (let j = 0; j < 3; j++) d[i + j] += (255 - d[i + j]) * Math.min(1, t * 2.2);
      }
    }
    c.putImageData(data, 0, 0);
    return k;
  };
  return { dark: make(false), light: make(true) };
}
export function logo(c, m, cx, y, h, tone = 'dark') {
  const img = m.logo?.[tone];
  if (img) c.drawImage(img, cx - (h * img.width) / img.height / 2, y, (h * img.width) / img.height, h);
}

export function loadImage(src) {
  return new Promise((done, fail) => {
    const img = new Image();
    img.onload = () => done(img);
    img.onerror = () => fail(new Error('This picture cannot be opened. Try another one (JPG or PNG).'));
    img.src = src;
  });
}
/** Opens a picture from the phone, made smaller so editing stays smooth. Nothing is uploaded. */
export async function openPhoto(file, max = 1800) {
  const url = URL.createObjectURL(file);
  try {
    const img = await loadImage(url);
    const k = Math.min(1, max / Math.max(img.width, img.height));
    const out = document.createElement('canvas');
    out.width = Math.max(1, Math.round(img.width * k)); out.height = Math.max(1, Math.round(img.height * k));
    out.getContext('2d').drawImage(img, 0, 0, out.width, out.height);
    return out;
  } finally { URL.revokeObjectURL(url); }
}

/** Team members in columns that always fit in the box. */
export function squad(c, m, { x, y, w, h, ink, accent, font = FONTS.text, weight = '600', size = 36, cols }) {
  const list = m.mates;
  if (!list.length) return;
  const n = cols || (list.length > 18 ? 3 : list.length > 3 ? 2 : 1);
  const rows = Math.ceil(list.length / n);
  const line = Math.min(size * 1.5, h / rows);
  const s = Math.min(size, line / 1.28);
  const colW = w / n;
  list.forEach((p, i) => {
    const px = x + Math.floor(i / rows) * colW;
    const py = y + (i % rows) * line + line / 2;
    const lead = p.role !== 'Player';
    c.fillStyle = accent;
    turned(c, px + s * 0.3, py, Math.PI / 4, () => c.fillRect(-s * 0.16, -s * 0.16, s * 0.32, s * 0.32));
    text(c, lead ? `${p.name} (${p.role})` : p.name, px + s * 0.8, py, { size: s, font, weight: lead ? '700' : weight, fill: lead ? accent : ink, max: colW - s * 1.3, base: 'middle' });
  });
}
