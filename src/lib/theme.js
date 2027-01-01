// Visual helpers: team colours and stable per-name variation for avatars.

// Distinct team colours that read well on white and sit with the APL brand.
export const TEAM_COLORS = ['#2563EB', '#EA580C', '#7C3AED', '#0E8AA8', '#D6336C', '#4D7C0F', '#B45309', '#475569', '#BE123C', '#047857', '#A21CAF', '#854D0E'];

/** Colour of the i-th team. Past the fixed list, colours are generated: dark enough to read on white. */
export function colorAt(i) {
  if (i < TEAM_COLORS.length) return TEAM_COLORS[i];
  const hue = (i * 137.5) % 360; // golden angle: neighbours always differ
  const light = [0.26, 0.31, 0.2][i % 3] * (i < 40 ? 1 : 0.85); // yellows past 40 would be too light
  const channel = (n) => {
    const k = (n + hue / 30) % 12;
    const v = light - 0.65 * light * Math.max(-1, Math.min(k - 3, 9 - k, 1));
    return Math.round(v * 255).toString(16).padStart(2, '0');
  };
  return `#${channel(0)}${channel(8)}${channel(4)}`;
}

export function teamColor(state, teamId) {
  const i = state.teams.findIndex((t) => t.id === teamId);
  return i < 0 ? '#64748B' : colorAt(i);
}

/** Small stable hash so the same name always gets the same avatar. */
export function hash(str) {
  let h = 2166136261;
  for (const ch of String(str)) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return h >>> 0;
}

export function initials(name, max = 2) {
  return String(name || '?')
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0].toUpperCase())
    .filter((c, i, a) => i === 0 || i === a.length - 1) // first + last name
    .slice(0, max)
    .join('');
}

export const pts = (n) => Number(n).toLocaleString('en-IN');
