// TUMBLEWORKS — tuning, colours and level definitions in one place.
// The playfield is a fixed 1280x720 logical area; the renderer scales it to
// the window, so no rule below depends on the screen size.

export const FIELD = { width: 1280, height: 720, groundY: 612 };
export const TOPBAR = 46;
export const TOOLBAR = 66;

/** The simulation's fixed step, in seconds: 60 updates a second whatever the display's rate. */
export const STEP = 1 / 60;
/** Physics substeps per fixed step, for stable stacks and fast balls. */
export const SUBSTEPS = 2;

export const GRAVITY = 1500;
export const MAX_BODIES = 140;

export const PALETTE = {
  skyTop: '#5fb2ec',
  skyMid: '#a5d8f7',
  skyBot: '#e8f6ff',
  sun: '#ffd94d',
  cloud: '#ffffff',
  hillFar: '#8fc98f',
  hillNear: '#6db06d',
  groundTop: '#7cc24f',
  groundDirt: '#8a5a33',
  groundDirtDark: '#6f4525',
  wood: '#c98f4a',
  woodDark: '#a06a2e',
  woodLight: '#e0aa63',
  metal: '#7d8aa0',
  metalDark: '#55627a',
  metalLight: '#aab6c8',
  ballRed: '#e5534b',
  ballBlue: '#3f8efc',
  ballYellow: '#f2c94c',
  ballGreen: '#43b581',
  bomb: '#2b2f38',
  fuse: '#f2a541',
  balloonRed: '#ef476f',
  balloonBlue: '#4361ee',
  balloonYellow: '#ffd166',
  spring: '#e8e8e8',
  panel: '#20242e',
  panelEdge: '#3a4152',
  text: '#f2f4f8',
  muted: '#9aa3b2',
  accent: '#ffd94d',
  danger: '#ff5a4e',
  flag: '#ff5a4e',
  pole: '#d8dee8',
};

export const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';

/** Seeded random: mulberry32, so shot scenes and level scatter are reproducible. */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Spawnable part definitions: size, density, look and per-level limits. */
export const PARTS = {
  ball: { label: 'Ball', key: '1', shape: 'circle', r: 22, density: 1.0, restitution: 0.55, color: 'ballRed' },
  crate: { label: 'Crate', key: '2', shape: 'box', w: 52, h: 52, density: 1.0, restitution: 0.15, color: 'wood' },
  plank: { label: 'Plank', key: '3', shape: 'box', w: 120, h: 16, density: 0.8, restitution: 0.1, color: 'woodLight' },
  wheel: { label: 'Wheel', key: '4', shape: 'circle', r: 26, density: 1.4, restitution: 0.35, color: 'metal' },
  balloon: { label: 'Balloon', key: '5', shape: 'circle', r: 24, density: 0.12, restitution: 0.4, color: 'balloonRed', lift: true },
  bomb: { label: 'Bomb', key: '6', shape: 'circle', r: 20, density: 1.2, restitution: 0.2, color: 'bomb' },
  spring: { label: 'Spring', key: '7', shape: 'joint', density: 0, restitution: 0, color: 'spring' },
};

/** Tools that are not spawnable parts: grab, erase, wind, gravity, pause. */
export const TOOLS = {
  grab: { label: 'Grab', key: 'Q' },
  erase: { label: 'Erase', key: 'X' },
};


// ---- Challenges: a goal beyond free play. Each level is a small puzzle the
// player solves by building, breaking, or both. `limits` caps how many of a
// part the player may spawn in that level (null = unlimited).

export const LEVELS = [
  {
    id: 'bridge',
    name: '1 · BRIDGE THE GAP',
    short: 'Bridge',
    goal: 'Build a bridge across the gap so a ball can roll to the flag!',
    hint: 'Planks span the gap — pin them with springs. Roll a ball across.',
    limits: { ball: 3, crate: 6, plank: 8, wheel: 2, balloon: 2, bomb: 1, spring: 8 },
    par: 6,
  },
  {
    id: 'topple',
    name: '2 · TOPPLE THE TOWER',
    short: 'Topple',
    goal: 'Knock the tower down! 7+ crates must leave the platform.',
    hint: 'Balls roll, bombs boom. A wheel + plank makes a battering ram.',
    limits: { ball: 4, crate: 2, plank: 4, wheel: 3, balloon: 1, bomb: 2, spring: 4 },
    par: 5,
  },
  {
    id: 'skyflag',
    name: '3 · SKY FLAG',
    short: 'Sky Flag',
    goal: 'Get a crate or ball to rest on the high platform by the flag!',
    hint: 'Balloons lift! Tie one to a crate with a spring, or build a tower.',
    limits: { ball: 3, crate: 4, plank: 8, wheel: 2, balloon: 4, bomb: 1, spring: 8 },
    par: 6,
  },
  {
    id: 'free',
    name: 'FREE PLAY',
    short: 'Free Play',
    goal: 'No rules. Build, smash, float — the yard is yours.',
    hint: 'Try a car: two wheels + a plank + springs. Or a balloon airship!',
    limits: null,
    par: 0,
  },
];

/** Best score between visits (this browser only). */
export const BEST_KEY = 'tumbleworks.best';
export const BEST_LEVELS_KEY = 'tumbleworks.levels';
