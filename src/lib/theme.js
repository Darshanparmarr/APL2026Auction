// Visual helpers: team colours and stable per-name variation for avatars.

// Distinct team colours that read well on white and sit with the APL brand.
export const TEAM_COLORS = ['#2563EB', '#EA580C', '#7C3AED', '#0E8AA8', '#D6336C', '#4D7C0F', '#B45309', '#475569', '#BE123C', '#047857', '#A21CAF', '#854D0E'];

export function teamColor(state, teamId) {
  const i = state.teams.findIndex((t) => t.id === teamId);
  return i < 0 ? '#64748B' : TEAM_COLORS[i % TEAM_COLORS.length];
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
