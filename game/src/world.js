// TUMBLEWORKS world: game state, the four levels, spawning, tools and the
// win conditions. The physics lives in physics.js; this file decides what
// exists and what counts as winning.

import { FIELD, LEVELS, PARTS, MAX_BODIES, mulberry32, TOPBAR } from './config.js';
import { makeCircle, makeBox, makeSpring, stepWorld, explode } from './physics.js';

export function createWorld() {
  return {
    screen: 'title', // title | play | complete
    paused: false,
    levelIndex: 0,
    level: LEVELS[0],
    bodies: [],
    statics: [],
    constraints: [],
    particles: [],
    score: 0,
    best: 0,
    cleared: {},
    time: 0,
    partsUsed: 0,
    spawnCounts: {},
    tool: 'grab',
    spawnAngle: 0,
    gravityFlip: false,
    wind: 0, // -1 left, 0 off, +1 right
    windTimer: 0,
    grab: null, // { body, x, y }
    springFrom: null,
    flag: { x: 1080, y: FIELD.groundY, reached: false },
    progress: '',
    toast: null,
    shake: 0,
    winInfo: null,
    rng: mulberry32(1),
    seed: 1,
    mouse: { x: 640, y: 300, down: false },
    onEvent: null, // (type, data) => void — sounds and UI hooks
  };
}

function emit(world, type, data) {
  if (world.onEvent) world.onEvent(type, data);
}

function groundBox(x, y, w, h) {
  return makeBox('ground', x, y, w, h, { static: true, friction: 0.8, restitution: 0.05, color: '#8a5a33' });
}

/** Build the static scenery and starter bodies for a level. */
export function setupLevel(world, index, seed = 1) {
  world.levelIndex = index;
  world.level = LEVELS[index];
  world.bodies = [];
  world.statics = [];
  world.constraints = [];
  world.particles = [];
  world.time = 0;
  world.partsUsed = 0;
  world.spawnCounts = {};
  world.gravityFlip = false;
  world.wind = 0;
  world.windTimer = 0;
  world.grab = null;
  world.springFrom = null;
  world.shake = 0;
  world.winInfo = null;
  world.seed = seed;
  world.rng = mulberry32(seed * 7919 + 13);
  world.screen = 'play';
  world.paused = false;
  const G = FIELD.groundY;
  const rng = world.rng;

  // Ceiling under the top bar, so flipped gravity has somewhere to land.
  world.statics.push(groundBox(640, TOPBAR - 10, 1280, 20));
  const lvl = world.level.id;

  if (lvl === 'bridge') {
    world.statics.push(groundBox(280, G + 34, 560, 68));
    world.statics.push(groundBox(1020, G + 34, 520, 68));
    // A stone pillar rises from the pit: the pier to build on.
    world.statics.push(groundBox(660, 640, 70, 160));
    // A wobbly starter pier on the pillar (pillar top is 560), to build on.
    const pier = makeBox('crate', 660, 534, 52, 52, { density: 1, color: '#c98f4a' });
    world.bodies.push(pier);
    world.flag = { x: 1120, y: G, reached: false };
  } else if (lvl === 'topple') {
    world.statics.push(groundBox(640, G + 34, 1280, 68));
    // A stone platform holding the tower, right of centre.
    world.statics.push(groundBox(880, 470, 260, 26));
    // The tower: 3-2-1 crates, slightly jittered so it is alive, not glued.
    const tower = [];
    const rows = [[3, 540], [2, 488], [1, 436]];
    for (const [count, y] of rows) {
      for (let i = 0; i < count; i++) {
        const x = 880 + (i - (count - 1) / 2) * 54 + (rng() - 0.5) * 4;
        tower.push(makeBox('crate', x, y, 52, 52, { density: 1, color: '#c98f4a' }));
      }
    }
    // One golden crate on top, worth the aim.
    const gold = makeBox('crate', 880, 384, 52, 52, { density: 1, color: '#f2c94c' });
    tower.push(gold);
    world.bodies.push(...tower);
    world.towerStart = tower.map((b) => ({ id: b.id, x: b.x, y: b.y }));
    world.flag = { x: 880, y: 470, reached: false };
  } else if (lvl === 'skyflag') {
    world.statics.push(groundBox(640, G + 34, 1280, 68));
    // High platform with the flag, and a low step to build from.
    world.statics.push(groundBox(1010, 196, 240, 24));
    world.statics.push(groundBox(300, 540, 200, 24));
    // A couple of starter crates near the step.
    world.bodies.push(makeBox('crate', 300, 500, 52, 52, { density: 1, color: '#c98f4a' }));
    world.bodies.push(makeBox('crate', 360, 500, 52, 52, { density: 1, color: '#c98f4a' }));
    world.flag = { x: 1010, y: 184, reached: false };
  } else {
    // Free play: flat ground, a few toys already scattered.
    world.statics.push(groundBox(640, G + 34, 1280, 68));
    world.bodies.push(makeCircle('ball', 300, 500, 22, { density: 1, color: '#e5534b' }));
    world.bodies.push(makeBox('crate', 420, 560, 52, 52, { density: 1, color: '#c98f4a' }));
    world.bodies.push(makeBox('plank', 520, 560, 120, 16, { density: 0.8, angle: 0.12, color: '#e0aa63' }));
    world.flag = { x: 1120, y: G, reached: false };
  }
  emit(world, 'level', { id: lvl });
}

export function bodyCount(world) {
  return world.bodies.filter((b) => !b.dead).length;
}

export function remaining(world, kind) {
  const limits = world.level.limits;
  if (!limits || limits[kind] === undefined) return Infinity;
  return limits[kind] - (world.spawnCounts[kind] ?? 0);
}


/** Spawn a part at a point, honouring the level's limits. Returns the body or null. */
export function spawnPart(world, kind, x, y, angle = 0) {
  const def = PARTS[kind];
  if (!def) return null;
  if (bodyCount(world) >= MAX_BODIES) { setToast(world, 'Yard is full! Erase something first.'); return null; }
  if (remaining(world, kind) <= 0) { setToast(world, `No more ${def.label}s in this challenge!`); return null; }
  let body;
  const color = def.color === 'balloonRed' ? pickBalloonColor(world) : def.color;
  if (def.shape === 'circle') {
    body = makeCircle(kind, x, y, def.r, {
      density: def.density, restitution: def.restitution, color, lift: !!def.lift,
      fuse: kind === 'bomb' ? 3.0 : null,
    });
  } else {
    body = makeBox(kind, x, y, def.w, def.h, {
      density: def.density, restitution: def.restitution, angle, color,
    });
  }
  body.born = world.time;
  world.bodies.push(body);
  world.spawnCounts[kind] = (world.spawnCounts[kind] ?? 0) + 1;
  world.partsUsed++;
  burst(world, x, y, 8, '#ffffff', 130);
  emit(world, 'spawn', { kind });
  return body;
}

function pickBalloonColor(world) {
  const colors = ['balloonRed', 'balloonBlue', 'balloonYellow'];
  return colors[Math.floor(world.rng() * colors.length)];
}

/** Find the topmost live body under a point (within a small radius). */
export function bodyAt(world, x, y) {
  let best = null, bestD = 48;
  for (let i = world.bodies.length - 1; i >= 0; i--) {
    const b = world.bodies[i];
    if (b.dead) continue;
    const d = Math.hypot(b.x - x, b.y - y);
    if (d < b.r + 14 && d < bestD + b.r) { best = b; bestD = d; }
  }
  return best;
}

export function eraseBody(world, body) {
  if (!body || body.dead) return;
  body.dead = true;
  world.constraints = world.constraints.filter((c) => c.a !== body && c.b !== body);
  burst(world, body.x, body.y, 14, '#c9ced6', 160);
  emit(world, 'erase', {});
}

export function removeDead(world) {
  if (world.bodies.some((b) => b.dead)) {
    world.bodies = world.bodies.filter((b) => !b.dead);
  }
}

/** The spring tool: click two bodies in turn to tie them together. */
export function springClick(world, x, y) {
  const body = bodyAt(world, x, y);
  if (!body) { world.springFrom = null; return; }
  if (!world.springFrom) {
    world.springFrom = body;
    setToast(world, 'Spring anchored — now click a second part.');
    emit(world, 'click', {});
    return;
  }
  const a = world.springFrom;
  world.springFrom = null;
  if (a === body || a.dead || body.dead) return;
  if (remaining(world, 'spring') <= 0) { setToast(world, 'No more springs in this challenge!'); return; }
  const rest = Math.hypot(body.x - a.x, body.y - a.y);
  world.constraints.push(makeSpring(a, body, rest));
  world.spawnCounts.spring = (world.spawnCounts.spring ?? 0) + 1;
  world.partsUsed++;
  emit(world, 'spring', {});
}

/** Grab tool: hold a body and drag it with a soft spring. */
export function grabStart(world, x, y) {
  const body = bodyAt(world, x, y);
  if (body && !body.static) world.grab = { body, x, y };
}

export function grabMove(world, x, y) {
  if (world.grab) { world.grab.x = x; world.grab.y = y; }
}

export function grabEnd(world) {
  if (world.grab) {
    world.grab.body.angVel *= 0.5;
    world.grab = null;
  }
}

export function toggleGravity(world) {
  world.gravityFlip = !world.gravityFlip;
  setToast(world, world.gravityFlip ? 'Gravity flipped! Everything falls UP.' : 'Gravity back to normal.');
  emit(world, 'gravity', { flipped: world.gravityFlip });
}

export function cycleWind(world) {
  world.wind = world.wind === 0 ? 1 : world.wind === 1 ? -1 : 0;
  world.windTimer = world.wind === 0 ? 0 : 4;
  setToast(world, world.wind === 0 ? 'Wind off.' : world.wind === 1 ? 'Wind blowing right!' : 'Wind blowing left!');
  emit(world, 'wind', { dir: world.wind });
}

export function setToast(world, text) {
  world.toast = { text, t: 2.6 };
}

export function burst(world, x, y, n, color, speed) {
  for (let i = 0; i < n; i++) {
    const a = world.rng() * Math.PI * 2;
    const s = speed * (0.4 + world.rng() * 0.8);
    world.particles.push({
      x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 60,
      life: 0.5 + world.rng() * 0.5, max: 1, color, size: 2 + world.rng() * 3,
    });
  }
  if (world.particles.length > 320) world.particles.splice(0, world.particles.length - 320);
}


/** Advance the world one fixed step. Returns nothing; emits sound events. */
export function updateWorld(world, dt) {
  world.time += dt;
  if (world.toast) {
    world.toast.t -= dt;
    if (world.toast.t <= 0) world.toast = null;
  }
  if (world.windTimer > 0) {
    world.windTimer -= dt;
    if (world.windTimer <= 0) { world.wind = 0; setToast(world, 'Wind died down.'); }
  }
  // Dragged body follows the pointer with a springy pull.
  if (world.grab) {
    const b = world.grab.body;
    if (b.dead) { world.grab = null; }
    else {
      const k = 26;
      b.vx += (world.grab.x - b.x) * k * dt * 4;
      b.vy += (world.grab.y - b.y) * k * dt * 4;
      b.vx *= (1 - 6 * dt);
      b.vy *= (1 - 6 * dt);
      b.angVel *= (1 - 4 * dt);
    }
  }
  const env = {
    gravityFlip: world.gravityFlip,
    wind: world.wind * 420,
    rng: world.rng,
    onImpact: (a, b, speed, x, y) => {
      if (speed > 420) {
        burst(world, x, y, Math.min(10, Math.floor(speed / 90)), '#d8cdb8', 150);
        emit(world, 'impact', { speed });
      }
    },
    onExplode: (x, y, count) => {
      world.shake = 14;
      burst(world, x, y, 46, '#ff9a3c', 420);
      burst(world, x, y, 26, '#5a5f6b', 240);
      burst(world, x, y, 18, '#ffd94d', 520);
      emit(world, 'explode', { count });
    },
  };
  stepWorld(world, dt, env);
  // Bombs: fuse runs out or a hard hit sets them off.
  for (const b of [...world.bodies]) {
    if (b.kind === 'bomb' && !b.dead && b.fuse !== null && b.fuse <= 0) {
      b.dead = true;
      explode(world, b, env);
    }
    if (b.kind === 'bomb' && !b.dead) b.flash = Math.max(0, (b.fuse ?? 0) < 0.8 ? 0.5 : 0);
  }
  removeDead(world);
  // Particles.
  for (const p of world.particles) {
    p.life -= dt;
    p.x += p.vx * dt; p.y += p.vy * dt;
    p.vy += 500 * dt; p.vx *= (1 - 1.2 * dt);
  }
  world.particles = world.particles.filter((p) => p.life > 0);
  if (world.shake > 0) world.shake = Math.max(0, world.shake - 40 * dt);
  checkWin(world);
  updateProgress(world);
}

function updateProgress(world) {
  const lvl = world.level.id;
  if (lvl === 'bridge') {
    let best = Infinity;
    for (const b of world.bodies) {
      if (b.kind === 'ball' && !b.dead) best = Math.min(best, Math.abs(b.x - world.flag.x));
    }
    world.progress = best === Infinity ? 'Roll a ball to the flag →' : `Closest ball: ${Math.round(best)}px from the flag`;
  } else if (lvl === 'topple') {
    world.progress = `Crates down: ${fallenCount(world)} / 7`;
  } else if (lvl === 'skyflag') {
    let top = FIELD.groundY;
    for (const b of world.bodies) if (!b.dead) top = Math.min(top, b.y - b.r);
    world.progress = `Highest part: ${Math.round(FIELD.groundY - top)}px up — platform is ${Math.round(FIELD.groundY - 184)}px up`;
  } else {
    world.progress = `${bodyCount(world)} parts in the yard`;
  }
}

function fallenCount(world) {
  if (!world.towerStart) return 0;
  let n = 0;
  for (const s of world.towerStart) {
    const b = world.bodies.find((x) => x.id === s.id);
    if (!b) { n++; continue; }
    if (b.y > 540 || Math.abs(b.x - s.x) > 120) n++;
  }
  return n;
}

function checkWin(world) {
  if (world.screen !== 'play' || world.winInfo) return;
  const lvl = world.level.id;
  let won = false;
  if (lvl === 'bridge') {
    for (const b of world.bodies) {
      if (!b.dead && (b.kind === 'ball' || b.kind === 'crate') && Math.hypot(b.x - world.flag.x, b.y - world.flag.y) < 52) { won = true; break; }
    }
  } else if (lvl === 'topple') {
    if (fallenCount(world) >= 7) won = true;
  } else if (lvl === 'skyflag') {
    let held = false;
    for (const b of world.bodies) {
      if (!b.dead && (b.kind === 'ball' || b.kind === 'crate') && b.x > 890 && b.x < 1130 && b.y < 200 && b.y > 120) {
        held = true;
        world.flagHold = (world.flagHold ?? 0) + 1 / 60;
        if (world.flagHold > 1) won = true;
        break;
      }
    }
    if (!held) world.flagHold = 0;
  }
  if (!won) return;
  const par = world.level.par || 1;
  const timeBonus = Math.max(0, 300 - Math.round(world.time) * 5);
  const partBonus = Math.max(0, (par - world.partsUsed) * 50);
  const gained = 1000 + timeBonus + partBonus;
  const stars = world.partsUsed <= par ? 3 : world.partsUsed <= par + 4 ? 2 : 1;
  world.score += gained;
  world.winInfo = { gained, timeBonus, partBonus, stars, time: world.time, parts: world.partsUsed };
  world.screen = 'complete';
  world.cleared[world.level.id] = Math.max(world.cleared[world.level.id] ?? 0, stars);
  emit(world, 'win', { gained, stars });
}

export function totalStars(world) {
  return Object.values(world.cleared).reduce((a, b) => a + b, 0);
}
