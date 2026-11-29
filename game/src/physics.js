// TUMBLEWORKS physics engine, written from scratch: gravity, circle and box
// bodies, SAT collision, impulse response with rotation, distance-rod and
// spring constraints, bombs and balloon lift. Fixed step, deterministic:
// the same inputs and seed always produce the same motion.

import { GRAVITY } from './config.js';

let nextId = 1;

export function makeCircle(kind, x, y, r, opts = {}) {
  const density = opts.density ?? 1;
  const mass = density * Math.PI * r * r / 1000;
  return {
    id: nextId++, shape: 'circle', kind, x, y, vx: 0, vy: 0,
    angle: opts.angle ?? 0, angVel: 0, r, w: r * 2, h: r * 2,
    mass, invMass: opts.static ? 0 : 1 / mass,
    inertia: 0.5 * mass * r * r, invInertia: opts.static ? 0 : 2 / (mass * r * r),
    restitution: opts.restitution ?? 0.3, friction: opts.friction ?? 0.4,
    static: !!opts.static, color: opts.color ?? '#e5534b',
    lift: !!opts.lift, fuse: opts.fuse ?? null, dead: false,
    born: 0, flash: 0,
  };
}

export function makeBox(kind, x, y, w, h, opts = {}) {
  const density = opts.density ?? 1;
  const mass = density * w * h / 1000;
  return {
    id: nextId++, shape: 'box', kind, x, y, vx: 0, vy: 0,
    angle: opts.angle ?? 0, angVel: 0, r: Math.hypot(w, h) / 2, w, h,
    mass, invMass: opts.static ? 0 : 1 / mass,
    inertia: mass * (w * w + h * h) / 12,
    invInertia: opts.static ? 0 : 12 / (mass * (w * w + h * h)),
    restitution: opts.restitution ?? 0.1, friction: opts.friction ?? 0.6,
    static: !!opts.static, color: opts.color ?? '#c98f4a',
    lift: !!opts.lift, fuse: opts.fuse ?? null, dead: false,
    born: 0, flash: 0,
  };
}

/** A distance constraint between two bodies (rod) or two body points (spring). */
export function makeRod(a, b, restLength) {
  return { type: 'rod', a, b, rest: restLength, stiff: 1 };
}

export function makeSpring(a, b, restLength) {
  return { type: 'spring', a, b, rest: restLength, stiff: 0.35 };
}

/** World-space vertices of a box body, in order. */
export function boxVerts(b) {
  const c = Math.cos(b.angle), s = Math.sin(b.angle);
  const hw = b.w / 2, hh = b.h / 2;
  const pts = [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]];
  return pts.map(([px, py]) => ({ x: b.x + px * c - py * s, y: b.y + px * s + py * c }));
}

function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }

/** Closest point on a box (in its local frame) to a world point. */
function circleBoxContact(circle, box) {
  const c = Math.cos(-box.angle), s = Math.sin(-box.angle);
  const dx = circle.x - box.x, dy = circle.y - box.y;
  const lx = dx * c - dy * s, ly = dx * s + dy * c;
  const cx = clamp(lx, -box.w / 2, box.w / 2);
  const cy = clamp(ly, -box.h / 2, box.h / 2);
  const inside = lx === cx && ly === cy;
  let nx, ny, depth;
  if (inside) {
    // Circle centre inside the box: push out along the smallest axis.
    const px = box.w / 2 - Math.abs(lx), py = box.h / 2 - Math.abs(ly);
    if (px < py) { nx = lx >= 0 ? 1 : -1; ny = 0; depth = px + circle.r; }
    else { nx = 0; ny = ly >= 0 ? 1 : -1; depth = py + circle.r; }
  } else {
    const ddx = lx - cx, ddy = ly - cy;
    const d = Math.hypot(ddx, ddy) || 0.0001;
    nx = ddx / d; ny = ddy / d; depth = circle.r - d;
  }
  // Rotate the normal back to world space.
  const wc = Math.cos(box.angle), ws = Math.sin(box.angle);
  const wnx = nx * wc - ny * ws, wny = nx * ws + ny * wc;
  const px = circle.x - wnx * (depth > 0 ? circle.r - depth / 2 : circle.r);
  const py = circle.y - wny * (depth > 0 ? circle.r - depth / 2 : circle.r);
  return { nx: wnx, ny: wny, depth, px, py };
}

/** SAT test for two boxes; returns the contact or null. */
function boxBoxContact(a, b) {
  const axes = [];
  for (const body of [a, b]) {
    const c = Math.cos(body.angle), s = Math.sin(body.angle);
    axes.push({ x: c, y: s });
    axes.push({ x: -s, y: c });
  }
  const va = boxVerts(a), vb = boxVerts(b);
  let minOverlap = Infinity, bestAxis = null;
  for (const ax of axes) {
    let minA = Infinity, maxA = -Infinity, minB = Infinity, maxB = -Infinity;
    for (const p of va) { const d = p.x * ax.x + p.y * ax.y; if (d < minA) minA = d; if (d > maxA) maxA = d; }
    for (const p of vb) { const d = p.x * ax.x + p.y * ax.y; if (d < minB) minB = d; if (d > maxB) maxB = d; }
    const overlap = Math.min(maxA, maxB) - Math.max(minA, minB);
    if (overlap <= 0) return null;
    if (overlap < minOverlap) { minOverlap = overlap; bestAxis = ax; }
  }
  // Normal must point from a to b.
  let nx = bestAxis.x, ny = bestAxis.y;
  if ((b.x - a.x) * nx + (b.y - a.y) * ny < 0) { nx = -nx; ny = -ny; }
  // Contact point: average of the deepest vertices of b inside a, and vice versa.
  let px = 0, py = 0, n = 0;
  for (const p of vb) {
    const rel = { x: p.x - a.x, y: p.y - a.y };
    const c = Math.cos(-a.angle), s = Math.sin(-a.angle);
    const lx = rel.x * c - rel.y * s, ly = rel.x * s + rel.y * c;
    if (Math.abs(lx) <= a.w / 2 + 1 && Math.abs(ly) <= a.h / 2 + 1) { px += p.x; py += p.y; n++; }
  }
  for (const p of va) {
    const rel = { x: p.x - b.x, y: p.y - b.y };
    const c = Math.cos(-b.angle), s = Math.sin(-b.angle);
    const lx = rel.x * c - rel.y * s, ly = rel.x * s + rel.y * c;
    if (Math.abs(lx) <= b.w / 2 + 1 && Math.abs(ly) <= b.h / 2 + 1) { px += p.x; py += p.y; n++; }
  }
  if (n === 0) { px = (a.x + b.x) / 2; py = (a.y + b.y) / 2; }
  else { px /= n; py /= n; }
  return { nx, ny, depth: minOverlap, px, py };
}


/** Find one contact between two bodies, or null. Normal points from a to b. */
export function findContact(a, b) {
  if (a.shape === 'circle' && b.shape === 'circle') {
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy);
    const depth = a.r + b.r - d;
    if (depth <= 0) return null;
    const inv = d > 0.0001 ? 1 / d : 1;
    return { nx: dx * inv, ny: dy * inv, depth, px: (a.x + b.x) / 2, py: (a.y + b.y) / 2 };
  }
  if (a.shape === 'circle' && b.shape === 'box') {
    const c = circleBoxContact(a, b);
    if (c.depth <= 0) return null;
    return { nx: -c.nx, ny: -c.ny, depth: c.depth, px: c.px, py: c.py };
  }
  if (a.shape === 'box' && b.shape === 'circle') {
    const c = circleBoxContact(b, a);
    if (c.depth <= 0) return null;
    return { nx: c.nx, ny: c.ny, depth: c.depth, px: c.px, py: c.py };
  }
  return boxBoxContact(a, b);
}

function cross2(ax, ay, bx, by) { return ax * by - ay * bx; }

/** Impulse + friction at a contact point, with angular response. */
function solveContact(a, b, c, onImpact) {
  const rxA = c.px - a.x, ryA = c.py - a.y;
  const rxB = c.px - b.x, ryB = c.py - b.y;
  const vAx = a.vx - a.angVel * ryA, vAy = a.vy + a.angVel * rxA;
  const vBx = b.vx - b.angVel * ryB, vBy = b.vy + b.angVel * rxB;
  let rvx = vBx - vAx, rvy = vBy - vAy;
  const velAlong = rvx * c.nx + rvy * c.ny;
  if (velAlong > 0) return; // separating already
  const e = Math.min(a.restitution, b.restitution);
  const rnA = cross2(rxA, ryA, c.nx, c.ny);
  const rnB = cross2(rxB, ryB, c.nx, c.ny);
  const invMassSum = a.invMass + b.invMass + rnA * rnA * a.invInertia + rnB * rnB * b.invInertia;
  if (invMassSum === 0) return;
  // Restitution only kicks in above a small impact speed, so stacks settle.
  const restitution = velAlong < -120 ? e : 0;
  let j = -(1 + restitution) * velAlong / invMassSum;
  const impact = -velAlong;
  if (impact > 260 && onImpact) onImpact(a, b, impact, c.px, c.py);
  const jx = j * c.nx, jy = j * c.ny;
  a.vx -= jx * a.invMass; a.vy -= jy * a.invMass;
  a.angVel -= a.invInertia * cross2(rxA, ryA, jx, jy);
  b.vx += jx * b.invMass; b.vy += jy * b.invMass;
  b.angVel += b.invInertia * cross2(rxB, ryB, jx, jy);
  // Friction, Coulomb-style, capped by the normal impulse.
  const tx = -c.ny, ty = c.nx;
  const rvx2 = (b.vx - b.angVel * ryB) - (a.vx - a.angVel * ryA);
  const rvy2 = (b.vy + b.angVel * rxB) - (a.vy + a.angVel * rxA);
  const velTangent = rvx2 * tx + rvy2 * ty;
  const mu = Math.sqrt(a.friction * b.friction);
  let jt = -velTangent / invMassSum;
  jt = clamp(jt, -j * mu, j * mu);
  a.vx -= jt * tx * a.invMass; a.vy -= jt * ty * a.invMass;
  a.angVel -= a.invInertia * cross2(rxA, ryA, jt * tx, jt * ty);
  b.vx += jt * tx * b.invMass; b.vy += jt * ty * b.invMass;
  b.angVel += b.invInertia * cross2(rxB, ryB, jt * tx, jt * ty);
}

/** Push overlapping bodies apart along the contact normal (split impulse). */
function positionalCorrection(a, b, c) {
  const percent = 0.8, slop = 0.5;
  const invSum = a.invMass + b.invMass;
  if (invSum === 0) return;
  const corr = Math.max(c.depth - slop, 0) / invSum * percent;
  a.x -= c.nx * corr * a.invMass; a.y -= c.ny * corr * a.invMass;
  b.x += c.nx * corr * b.invMass; b.y += c.ny * corr * b.invMass;
}

/** One physics step for the whole world. `env` carries gravity, wind and hooks. */
export function stepWorld(world, dt, env) {
  const bodies = world.bodies;
  const g = env.gravityFlip ? -GRAVITY : GRAVITY;
  for (const b of bodies) {
    if (b.static || b.dead) continue;
    // A hard speed cap keeps one bad impulse from launching bodies to orbit.
    const sp = Math.hypot(b.vx, b.vy);
    if (sp > 2600) { b.vx *= 2600 / sp; b.vy *= 2600 / sp; }
    if (b.angVel > 20) b.angVel = 20;
    if (b.angVel < -20) b.angVel = -20;
  }
  for (const b of bodies) {
    if (b.static || b.dead) continue;
    b.vy += g * dt * (b.lift ? -0.9 : 1);
    if (env.wind !== 0) b.vx += env.wind * dt * (b.lift ? 2.2 : 0.55);
    if (b.lift) { // balloons drag and bob gently
      b.vx *= (1 - 0.6 * dt);
      b.vy *= (1 - 0.25 * dt);
      b.vy += Math.sin((world.time + b.id) * 2.2) * 26 * dt;
    }
    // Springs pull as forces before integration.
    b.vx *= (1 - 0.02 * dt);
    b.angVel *= (1 - 0.15 * dt);
  }
  for (const con of world.constraints) {
    if (con.type !== 'spring') continue;
    const a = con.a, b = con.b;
    if (a.dead || b.dead) continue;
    const dx = b.x - a.x, dy = b.y - a.y;
    const d = Math.hypot(dx, dy) || 0.0001;
    const f = (d - con.rest) * 900 * con.stiff;
    const fx = dx / d * f, fy = dy / d * f;
    a.vx += fx * a.invMass * dt; a.vy += fy * a.invMass * dt;
    b.vx -= fx * b.invMass * dt; b.vy -= fy * b.invMass * dt;
  }
  for (const b of bodies) {
    if (b.static || b.dead) continue;
    b.x += b.vx * dt; b.y += b.vy * dt;
    b.angle += b.angVel * dt;
    if (b.angle > Math.PI) b.angle -= Math.PI * 2;
    if (b.angle < -Math.PI) b.angle += Math.PI * 2;
    if (b.fuse !== null) b.fuse -= dt;
  }
  // Rod constraints: position-based iterations keep builds rigid.
  for (let iter = 0; iter < 3; iter++) {
    for (const con of world.constraints) {
      if (con.type !== 'rod') continue;
      const a = con.a, b = con.b;
      if (a.dead || b.dead) continue;
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy) || 0.0001;
      const diff = (d - con.rest) / d;
      const wSum = a.invMass + b.invMass;
      if (wSum === 0) continue;
      const wa = a.invMass / wSum, wb = b.invMass / wSum;
      a.x += dx * diff * wa; a.y += dy * diff * wa;
      b.x -= dx * diff * wb; b.y -= dy * diff * wb;
    }
  }
  // Collisions: bodies against each other and against the static world.
  const all = [...bodies, ...world.statics];
  for (let i = 0; i < all.length; i++) {
    const a = all[i];
    if (a.dead) continue;
    for (let j = i + 1; j < all.length; j++) {
      const b = all[j];
      if (b.dead || (a.static && b.static)) continue;
      // Cheap broadphase: bounding circles.
      const dx = b.x - a.x, dy = b.y - a.y;
      const rr = a.r + b.r;
      if (dx * dx + dy * dy > rr * rr) continue;
      const c = findContact(a, b);
      if (!c) continue;
      solveContact(a, b, c, env.onImpact);
      positionalCorrection(a, b, c);
    }
  }
  // World bounds: side walls and a floor far below the ground line.
  for (const b of bodies) {
    if (b.static || b.dead) continue;
    if (b.x < b.r * 0.5) { b.x = b.r * 0.5; if (b.vx < 0) b.vx = -b.vx * 0.4; }
    if (b.x > 1280 - b.r * 0.5) { b.x = 1280 - b.r * 0.5; if (b.vx > 0) b.vx = -b.vx * 0.4; }
    if (b.y > 760) { b.y = 760; b.vy = 0; b.vx *= 0.9; }
  }
}

/** Blow a bomb up: radial impulse, returns the bodies it shoved. */
export function explode(world, bomb, env) {
  const R = 190, POWER = 1400;
  const hit = [];
  for (const b of world.bodies) {
    if (b.dead || b.static || b === bomb) continue;
    const dx = b.x - bomb.x, dy = b.y - bomb.y;
    const d = Math.hypot(dx, dy);
    if (d > R + b.r) continue;
    const fall = 1 - d / (R + b.r);
    const inv = d > 1 ? 1 / d : 1;
    // Impulse as a velocity change: power * falloff * inverse mass.
    b.vx += dx * inv * POWER * fall * b.invMass;
    b.vy += (dy * inv * POWER - 300) * fall * b.invMass;
    b.angVel += ((env.rng ? env.rng() : Math.random()) - 0.5) * 6 * fall;
    hit.push(b);
  }
  if (env.onExplode) env.onExplode(bomb.x, bomb.y, hit.length);
  return hit;
}
