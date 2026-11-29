// TUMBLEWORKS renderer: every pixel is procedural — sky, hills, ground,
// wooden crates, metal wheels, balloons and the whole HUD are drawn with the
// canvas API. Nothing is loaded from a file, so the game has no network.

import { FIELD, PALETTE, PARTS, LEVELS, TOPBAR, TOOLBAR, FONT } from './config.js';
import { boxVerts } from './physics.js';

const W = FIELD.width, H = FIELD.height, G = FIELD.groundY;

// Fixed scenery, seeded once so every run paints the same hills and clouds.
import { mulberry32 } from './config.js';
const sceneryRng = mulberry32(99);
const CLOUDS = Array.from({ length: 6 }, () => ({
  x: sceneryRng() * W, y: 60 + sceneryRng() * 130, s: 0.7 + sceneryRng() * 0.9, v: 6 + sceneryRng() * 8,
}));
const HILLS_FAR = Array.from({ length: 9 }, (_, i) => ({ x: i * 170 - 40, r: 120 + sceneryRng() * 90 }));
const HILLS_NEAR = Array.from({ length: 8 }, (_, i) => ({ x: i * 190 + 30, r: 90 + sceneryRng() * 70 }));
const SPECKLES = Array.from({ length: 90 }, () => ({
  x: sceneryRng() * W, y: G + 14 + sceneryRng() * 60, r: 1 + sceneryRng() * 2.5,
}));

function color(key) { return PALETTE[key] ?? key; }

export function drawBackground(ctx, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, PALETTE.skyTop);
  sky.addColorStop(0.55, PALETTE.skyMid);
  sky.addColorStop(1, PALETTE.skyBot);
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);
  // Sun with a soft halo.
  ctx.save();
  ctx.fillStyle = PALETTE.sun;
  ctx.beginPath(); ctx.arc(1080, 96, 44, 0, Math.PI * 2); ctx.fill();
  ctx.globalAlpha = 0.25;
  ctx.beginPath(); ctx.arc(1080, 96, 66, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // Drifting clouds (time-based, frozen in shot mode).
  ctx.fillStyle = PALETTE.cloud;
  for (const c of CLOUDS) {
    const cx = ((c.x + time * c.v) % (W + 240)) - 120;
    ctx.globalAlpha = 0.9;
    ctx.beginPath();
    ctx.ellipse(cx, c.y, 52 * c.s, 20 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx + 34 * c.s, c.y + 6, 36 * c.s, 15 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(cx - 36 * c.s, c.y + 7, 32 * c.s, 14 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  // Rolling hills.
  ctx.fillStyle = PALETTE.hillFar;
  for (const h of HILLS_FAR) { ctx.beginPath(); ctx.arc(h.x, G + 40, h.r, Math.PI, 0); ctx.fill(); }
  ctx.fillStyle = PALETTE.hillNear;
  for (const h of HILLS_NEAR) { ctx.beginPath(); ctx.arc(h.x, G + 60, h.r, Math.PI, 0); ctx.fill(); }
}

export function drawGround(ctx, world) {
  // Dirt below the ground line, grass on top.
  ctx.fillStyle = PALETTE.groundDirt;
  ctx.fillRect(0, G, W, H - G);
  ctx.fillStyle = PALETTE.groundDirtDark;
  for (const s of SPECKLES) { ctx.beginPath(); ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2); ctx.fill(); }
  ctx.fillStyle = PALETTE.groundTop;
  ctx.fillRect(0, G - 4, W, 12);
  ctx.fillStyle = '#69a843';
  ctx.fillRect(0, G + 6, W, 3);
  // The gap in the bridge level: carve a pit with rocky walls.
  if (world.level.id === 'bridge') {
    ctx.fillStyle = '#3d2b1a';
    ctx.fillRect(560, G, 200, H - G);
    ctx.fillStyle = '#241a10';
    ctx.beginPath();
    ctx.moveTo(560, G); ctx.lineTo(600, H); ctx.lineTo(560, H); ctx.closePath(); ctx.fill();
    ctx.beginPath();
    ctx.moveTo(760, G); ctx.lineTo(720, H); ctx.lineTo(760, H); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5b7fa6';
    ctx.fillRect(566, G + 46, 188, H - G - 46);
    ctx.fillStyle = 'rgba(255,255,255,0.25)';
    ctx.fillRect(566, G + 46, 188, 4);
  }
}

function drawFlag(ctx, world) {
  const f = world.flag;
  const top = f.y - 118;
  ctx.strokeStyle = PALETTE.pole;
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(f.x, f.y); ctx.lineTo(f.x, top); ctx.stroke();
  ctx.fillStyle = PALETTE.flag;
  const wave = Math.sin(world.time * 5) * 5;
  ctx.beginPath();
  ctx.moveTo(f.x, top);
  ctx.lineTo(f.x + 52, top + 10 + wave);
  ctx.lineTo(f.x, top + 26);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = PALETTE.accent;
  ctx.beginPath(); ctx.arc(f.x, top, 5, 0, Math.PI * 2); ctx.fill();
  // A glowing ring marks the goal zone while the level is live.
  if (world.screen === 'play' && !world.winInfo) {
    ctx.save();
    ctx.globalAlpha = 0.35 + 0.15 * Math.sin(world.time * 4);
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(f.x, f.y, 46, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}


function drawBall(ctx, b) {
  const c = color(b.color);
  const grad = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.15, b.x, b.y, b.r);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.25, c);
  grad.addColorStop(1, shade(c, -38));
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();
  // A seam so spin is visible.
  ctx.save();
  ctx.translate(b.x, b.y); ctx.rotate(b.angle);
  ctx.strokeStyle = 'rgba(255,255,255,0.55)';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.arc(0, 0, b.r * 0.62, 0.4, Math.PI - 0.4); ctx.stroke();
  ctx.restore();
}

function drawWheel(ctx, b) {
  ctx.save();
  ctx.translate(b.x, b.y); ctx.rotate(b.angle);
  ctx.fillStyle = '#2b2f38';
  ctx.beginPath(); ctx.arc(0, 0, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = color('metalLight');
  ctx.beginPath(); ctx.arc(0, 0, b.r * 0.62, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = color('metalDark');
  ctx.lineWidth = 4;
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(Math.cos(a) * b.r * 0.6, Math.sin(a) * b.r * 0.6); ctx.stroke();
  }
  ctx.fillStyle = '#2b2f38';
  ctx.beginPath(); ctx.arc(0, 0, 6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawCrate(ctx, b) {
  const verts = boxVerts(b);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(verts[0].x, verts[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(verts[i].x, verts[i].y);
  ctx.closePath();
  ctx.fillStyle = color(b.color);
  ctx.fill();
  ctx.strokeStyle = shade(color(b.color), -40);
  ctx.lineWidth = 2.5;
  ctx.stroke();
  ctx.clip();
  // Planks and a cross brace.
  ctx.strokeStyle = 'rgba(0,0,0,0.18)';
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(verts[0].x, verts[0].y); ctx.lineTo(verts[2].x, verts[2].y); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(verts[1].x, verts[1].y); ctx.lineTo(verts[3].x, verts[3].y); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.beginPath(); ctx.moveTo(verts[0].x, verts[0].y); ctx.lineTo(verts[1].x, verts[1].y); ctx.stroke();
  ctx.restore();
}

function drawPlank(ctx, b) {
  const verts = boxVerts(b);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(verts[0].x, verts[0].y);
  for (let i = 1; i < 4; i++) ctx.lineTo(verts[i].x, verts[i].y);
  ctx.closePath();
  const grad = ctx.createLinearGradient(verts[0].x, verts[0].y, verts[2].x, verts[2].y);
  grad.addColorStop(0, color('woodLight'));
  grad.addColorStop(1, color('wood'));
  ctx.fillStyle = grad;
  ctx.fill();
  ctx.strokeStyle = shade(color('wood'), -45);
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.clip();
  ctx.strokeStyle = 'rgba(120,70,20,0.5)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(verts[0].x, verts[0].y + 4); ctx.lineTo(verts[1].x, verts[1].y + 4); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(verts[3].x, verts[3].y - 4); ctx.lineTo(verts[2].x, verts[2].y - 4); ctx.stroke();
  // Bolt dots at the ends.
  ctx.fillStyle = '#5a3a1a';
  const mid = { x: (verts[0].x + verts[1].x) / 2, y: (verts[0].y + verts[1].y) / 2 };
  const mid2 = { x: (verts[2].x + verts[3].x) / 2, y: (verts[2].y + verts[3].y) / 2 };
  ctx.beginPath(); ctx.arc(mid.x, mid.y, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(mid2.x, mid2.y, 2.5, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}

function drawBomb(ctx, b) {
  ctx.fillStyle = '#20242e';
  ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath(); ctx.arc(b.x - 6, b.y - 7, b.r * 0.45, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#8a6a3a';
  ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(b.x, b.y - b.r); ctx.quadraticCurveTo(b.x + 8, b.y - b.r - 10, b.x + 14, b.y - b.r - 8); ctx.stroke();
  // Sparking fuse: blinks faster as the fuse runs out.
  const blink = b.fuse !== null && b.fuse < 0.9 ? (Math.floor(b.fuse * 14) % 2 === 0) : true;
  if (blink) {
    ctx.fillStyle = '#ffd94d';
    ctx.beginPath(); ctx.arc(b.x + 14, b.y - b.r - 8, 4, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9a3c';
    ctx.beginPath(); ctx.arc(b.x + 14, b.y - b.r - 8, 2, 0, Math.PI * 2); ctx.fill();
  }
  if (b.fuse !== null && b.fuse < 1.2) {
    ctx.fillStyle = '#ff5a4e';
    ctx.font = 'bold 13px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(Math.ceil(b.fuse), b.x, b.y + 5);
  }
}

function drawBalloon(ctx, b) {
  const c = color(b.color);
  // String down to the knot.
  ctx.strokeStyle = 'rgba(60,50,40,0.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(b.x, b.y + b.r * 0.8); ctx.quadraticCurveTo(b.x + 6, b.y + b.r + 16, b.x, b.y + b.r + 26); ctx.stroke();
  const grad = ctx.createRadialGradient(b.x - b.r * 0.35, b.y - b.r * 0.4, b.r * 0.15, b.x, b.y, b.r * 1.05);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.3, c);
  grad.addColorStop(1, shade(c, -35));
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.ellipse(b.x, b.y, b.r * 0.92, b.r * 1.08, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.2)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = shade(c, -45);
  ctx.beginPath();
  ctx.moveTo(b.x - 6, b.y + b.r * 0.95); ctx.lineTo(b.x + 6, b.y + b.r * 0.95); ctx.lineTo(b.x, b.y + b.r * 1.18);
  ctx.closePath(); ctx.fill();
}

function drawBody(ctx, b) {
  if (b.kind === 'ball') drawBall(ctx, b);
  else if (b.kind === 'wheel') drawWheel(ctx, b);
  else if (b.kind === 'crate') drawCrate(ctx, b);
  else if (b.kind === 'plank') drawPlank(ctx, b);
  else if (b.kind === 'bomb') drawBomb(ctx, b);
  else if (b.kind === 'balloon') drawBalloon(ctx, b);
  else drawBall(ctx, b);
  if (b.flash > 0) {
    ctx.save();
    ctx.globalAlpha = b.flash;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(b.x, b.y, b.r, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

/** Darken or lighten a #rrggbb colour by an amount. */
export function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = Math.max(0, Math.min(255, (n >> 16) + amt));
  const g = Math.max(0, Math.min(255, ((n >> 8) & 255) + amt));
  const b = Math.max(0, Math.min(255, (n & 255) + amt));
  return `rgb(${r},${g},${b})`;
}

export function drawStatics(ctx, world) {
  for (const s of world.statics) {
    if (s.y < TOPBAR) continue; // the ceiling stays hidden behind the top bar
    const verts = boxVerts(s);
    ctx.save();
    ctx.beginPath();
    ctx.moveTo(verts[0].x, verts[0].y);
    for (let i = 1; i < 4; i++) ctx.lineTo(verts[i].x, verts[i].y);
    ctx.closePath();
    if (s.kind === 'ground') {
      ctx.fillStyle = '#7a7f8c';
      ctx.fill();
      ctx.fillStyle = '#9aa1af';
      ctx.fillRect(s.x - s.w / 2, s.y - s.h / 2, s.w, 7);
      ctx.strokeStyle = '#565d6b';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else {
      ctx.fillStyle = color(s.color);
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawConstraints(ctx, world) {
  for (const c of world.constraints) {
    if (c.a.dead || c.b.dead) continue;
    ctx.save();
    if (c.type === 'spring') {
      ctx.strokeStyle = '#f5f5f5';
      ctx.lineWidth = 3;
      const dx = c.b.x - c.a.x, dy = c.b.y - c.a.y;
      const d = Math.hypot(dx, dy) || 1;
      const nx = -dy / d, ny = dx / d;
      const coils = 7;
      ctx.beginPath();
      ctx.moveTo(c.a.x, c.a.y);
      for (let i = 1; i < coils; i++) {
        const t = i / coils;
        const off = (i % 2 === 0 ? -9 : 9);
        ctx.lineTo(c.a.x + dx * t + nx * off, c.a.y + dy * t + ny * off);
      }
      ctx.lineTo(c.b.x, c.b.y);
      ctx.stroke();
    } else {
      ctx.strokeStyle = '#3a2c18';
      ctx.lineWidth = 5;
      ctx.beginPath(); ctx.moveTo(c.a.x, c.a.y); ctx.lineTo(c.b.x, c.b.y); ctx.stroke();
    }
    ctx.restore();
  }
  // Spring-tool anchor marker.
  if (world.springFrom) {
    ctx.save();
    ctx.globalAlpha = 0.7 + 0.3 * Math.sin(world.time * 6);
    ctx.strokeStyle = PALETTE.accent;
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.arc(world.springFrom.x, world.springFrom.y, world.springFrom.r + 8, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
}

export function drawParticles(ctx, world) {
  for (const p of world.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.max);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
}

/** Ghost preview of the part about to be placed, following the mouse. */
export function drawGhost(ctx, world) {
  const def = PARTS[world.tool];
  if (!def || !def.shape || def.shape === 'joint') return;
  const m = world.mouse;
  if (m.y < TOPBAR + 10 || m.y > H - TOOLBAR - 10) return;
  ctx.save();
  ctx.globalAlpha = 0.55;
  const fake = { x: m.x, y: m.y, angle: world.spawnAngle, r: def.r ?? 26, w: def.w ?? 40, h: def.h ?? 40, kind: world.tool, color: def.color, flash: 0 };
  drawBody(ctx, fake);
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = PALETTE.accent;
  ctx.setLineDash([5, 5]);
  ctx.lineWidth = 2;
  ctx.beginPath(); ctx.arc(m.x, m.y, (def.r ?? 40) + 6, 0, Math.PI * 2); ctx.stroke();
  ctx.restore();
}

export function drawWorld(ctx, world) {
  drawBackground(ctx, world.time);
  drawGround(ctx, world);
  drawStatics(ctx, world);
  drawFlag(ctx, world);
  drawConstraints(ctx, world);
  for (const b of world.bodies) if (!b.dead) drawBody(ctx, b);
  drawParticles(ctx, world);
  drawGhost(ctx, world);
}

// ---- HUD layout: shared by the renderer and the input hit-tests. ----

export function toolbarButtons() {
  const items = [
    ...Object.keys(PARTS).map((k) => ({ id: k, label: PARTS[k].label, key: PARTS[k].key })),
    { id: 'grab', label: 'Grab', key: 'Q' },
    { id: 'erase', label: 'Erase', key: 'X' },
    { id: 'wind', label: 'Wind', key: 'W' },
    { id: 'gravity', label: 'Flip', key: 'G' },
    { id: 'pause', label: 'Pause', key: 'P' },
  ];
  const bw = 90, bh = 54, gap = 10;
  const total = items.length * bw + (items.length - 1) * gap;
  const x0 = (W - total) / 2;
  const y0 = H - TOOLBAR + 6;
  return items.map((it, i) => ({ ...it, x: x0 + i * (bw + gap), y: y0, w: bw, h: bh }));
}

export function topbarButtons() {
  return [
    { id: 'sound', label: '♪', x: W - 148, y: 7, w: 34, h: 32 },
    { id: 'pause', label: 'II', x: W - 106, y: 7, w: 34, h: 32 },
    { id: 'menu', label: '☰', x: W - 64, y: 7, w: 34, h: 32 },
  ];
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function drawTopbar(ctx, world, fps) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, 0, W, TOPBAR);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, TOPBAR - 2, W, 2);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = '900 22px ' + FONT;
  ctx.fillText('TUMBLEWORKS', 16, TOPBAR / 2 + 1);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '600 15px ' + FONT;
  ctx.fillText(world.level.name, 218, TOPBAR / 2 + 1);
  // Score, parts, FPS.
  ctx.textAlign = 'right';
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '600 14px ' + FONT;
  ctx.fillText(`SCORE ${world.score}`, W - 168, TOPBAR / 2 - 8);
  ctx.fillText(`PARTS ${bodyCountLabel(world)}  ·  ${fps} FPS`, W - 168, TOPBAR / 2 + 10);
  for (const b of topbarButtons()) {
    ctx.fillStyle = '#2c3242';
    roundRect(ctx, b.x, b.y, b.w, b.h, 7);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.fillStyle = PALETTE.text;
    ctx.font = '700 15px ' + FONT;
    ctx.textAlign = 'center';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }
  // Goal banner just under the top bar.
  ctx.textAlign = 'center';
  ctx.font = '600 15px ' + FONT;
  ctx.fillStyle = 'rgba(10,14,22,0.55)';
  const gw = ctx.measureText(world.level.goal).width + 28;
  roundRect(ctx, (W - gw) / 2, TOPBAR + 8, gw, 28, 14);
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.fillText(world.level.goal, W / 2, TOPBAR + 23);
  // Progress line under the goal.
  if (world.progress) {
    ctx.fillStyle = 'rgba(10,14,22,0.55)';
    const pw = ctx.measureText(world.progress).width + 24;
    roundRect(ctx, (W - pw) / 2, TOPBAR + 42, pw, 24, 12);
    ctx.fill();
    ctx.fillStyle = PALETTE.accent;
    ctx.font = '600 13px ' + FONT;
    ctx.fillText(world.progress, W / 2, TOPBAR + 55);
  }
  // Hint line under the progress.
  ctx.fillStyle = 'rgba(10,14,22,0.45)';
  const hw = ctx.measureText(world.level.hint).width + 24;
  roundRect(ctx, (W - hw) / 2, TOPBAR + 72, hw, 22, 11);
  ctx.fill();
  ctx.fillStyle = '#dfe6ef';
  ctx.font = '500 12px ' + FONT;
  ctx.fillText(world.level.hint, W / 2, TOPBAR + 84);
}

function bodyCountLabel(world) {
  return world.bodies.filter((b) => !b.dead).length;
}

function toolIcon(ctx, id, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = PALETTE.text;
  ctx.fillStyle = PALETTE.text;
  ctx.lineWidth = 2.5;
  if (id === 'ball' || id === 'wheel') {
    ctx.beginPath(); ctx.arc(0, 0, id === 'ball' ? 11 : 12, 0, Math.PI * 2); ctx.fill();
    if (id === 'wheel') {
      ctx.strokeStyle = PALETTE.panel; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(10, 0); ctx.moveTo(0, 0); ctx.lineTo(-5, 8); ctx.moveTo(0, 0); ctx.lineTo(-5, -8); ctx.stroke();
    }
  } else if (id === 'crate') {
    ctx.strokeRect(-10, -10, 20, 20);
    ctx.beginPath(); ctx.moveTo(-10, -10); ctx.lineTo(10, 10); ctx.moveTo(10, -10); ctx.lineTo(-10, 10); ctx.stroke();
  } else if (id === 'plank') {
    ctx.save(); ctx.rotate(-0.4);
    ctx.fillRect(-13, -4, 26, 8);
    ctx.restore();
  } else if (id === 'balloon') {
    ctx.beginPath(); ctx.ellipse(0, -3, 9, 11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, 14); ctx.stroke();
  } else if (id === 'bomb') {
    ctx.beginPath(); ctx.arc(0, 2, 9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(0, -7); ctx.quadraticCurveTo(6, -14, 10, -10); ctx.stroke();
  } else if (id === 'spring') {
    ctx.beginPath(); ctx.moveTo(-13, 0);
    for (let i = 1; i < 7; i++) ctx.lineTo(-13 + i * 4.3, (i % 2 ? -7 : 7));
    ctx.lineTo(13, 0); ctx.stroke();
  } else if (id === 'grab') {
    ctx.beginPath(); ctx.arc(0, 0, 9, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, -13); ctx.lineTo(0, -6); ctx.moveTo(0, 6); ctx.lineTo(0, 13); ctx.moveTo(-13, 0); ctx.lineTo(-6, 0); ctx.moveTo(6, 0); ctx.lineTo(13, 0); ctx.stroke();
  } else if (id === 'erase') {
    ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(8, 8); ctx.moveTo(8, -8); ctx.lineTo(-8, 8); ctx.stroke();
  } else if (id === 'wind') {
    for (let i = 0; i < 3; i++) {
      ctx.beginPath(); ctx.moveTo(-12, -8 + i * 8); ctx.quadraticCurveTo(0, -12 + i * 8, 12, -8 + i * 8); ctx.stroke();
    }
  } else if (id === 'gravity') {
    ctx.beginPath(); ctx.moveTo(0, -11); ctx.lineTo(8, 2); ctx.lineTo(2, 2); ctx.lineTo(2, 11); ctx.lineTo(-2, 11); ctx.lineTo(-2, 2); ctx.lineTo(-8, 2); ctx.closePath(); ctx.fill();
  } else if (id === 'pause') {
    ctx.fillRect(-7, -10, 5, 20); ctx.fillRect(2, -10, 5, 20);
  }
  ctx.restore();
}

export function drawToolbar(ctx, world) {
  ctx.fillStyle = PALETTE.panel;
  ctx.fillRect(0, H - TOOLBAR, W, TOOLBAR);
  ctx.fillStyle = PALETTE.panelEdge;
  ctx.fillRect(0, H - TOOLBAR, W, 2);
  for (const b of toolbarButtons()) {
    const active = world.tool === b.id;
    const isAction = b.id === 'wind' ? world.wind !== 0 : b.id === 'gravity' ? world.gravityFlip : b.id === 'pause' ? world.paused : false;
    ctx.fillStyle = active ? '#3d4a68' : isAction ? '#4a3a1e' : '#2c3242';
    roundRect(ctx, b.x, b.y, b.w, b.h, 8);
    ctx.fill();
    ctx.strokeStyle = active ? PALETTE.accent : PALETTE.panelEdge;
    ctx.lineWidth = active ? 2.5 : 1.5;
    ctx.stroke();
    toolIcon(ctx, b.id, b.x + b.w / 2, b.y + 20);
    ctx.fillStyle = active ? PALETTE.accent : PALETTE.text;
    ctx.font = '700 12px ' + FONT;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(b.label, b.x + b.w / 2, b.y + 40);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 10px ' + FONT;
    ctx.fillText(`[${b.key}]`, b.x + b.w - 14, b.y + 11);
    // Remaining count for limited parts.
    if (PARTS[b.id]) {
      const left = world.level.limits?.[b.id];
      if (left !== undefined) {
        const n = left - (world.spawnCounts[b.id] ?? 0);
        ctx.fillStyle = n > 0 ? PALETTE.text : PALETTE.danger;
        ctx.font = '700 12px ' + FONT;
        ctx.textAlign = 'left';
        ctx.fillText(`×${Math.max(0, n)}`, b.x + 7, b.y + 11);
      }
    }
  }
}

export function drawToast(ctx, world) {
  if (!world.toast) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, world.toast.t);
  ctx.font = '700 16px ' + FONT;
  const w = ctx.measureText(world.toast.text).width + 32;
  ctx.fillStyle = 'rgba(16,20,28,0.88)';
  roundRect(ctx, (W - w) / 2, H - TOOLBAR - 46, w, 34, 17);
  ctx.fill();
  ctx.fillStyle = PALETTE.accent;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(world.toast.text, W / 2, H - TOOLBAR - 28);
  ctx.restore();
}

export function drawTitle(ctx, world) {
  drawWorld(ctx, world);
  ctx.fillStyle = 'rgba(12,16,26,0.62)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = '900 84px ' + FONT;
  ctx.fillText('TUMBLEWORKS', W / 2, 128);
  ctx.fillStyle = '#ffffff';
  ctx.font = '600 24px ' + FONT;
  ctx.fillText('A physics sandbox — build it, break it, float it.', W / 2, 182);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '500 15px ' + FONT;
  ctx.fillText('Balls, crates, planks, wheels, springs, balloons and bombs — all obeying gravity (until you flip it).', W / 2, 214);
  // Level cards.
  const cards = LEVELS.map((lvl, i) => {
    const x = 150 + i * 250, y = 268, w = 230, h = 150;
    const stars = world.cleared[lvl.id] ?? 0;
    return { ...lvl, x, y, w, h, stars, index: i };
  });
  for (const c of cards) {
    ctx.fillStyle = '#20242e';
    roundRect(ctx, c.x, c.y, c.w, c.h, 12);
    ctx.fill();
    ctx.strokeStyle = PALETTE.panelEdge;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = PALETTE.accent;
    ctx.font = '800 20px ' + FONT;
    ctx.fillText(c.short.toUpperCase(), c.x + c.w / 2, c.y + 34);
    ctx.fillStyle = PALETTE.text;
    ctx.font = '500 13px ' + FONT;
    const words = c.goal.split(' ');
    let line = '', ly = c.y + 66;
    for (const word of words) {
      if (ctx.measureText(line + word).width > c.w - 24) { ctx.fillText(line.trim(), c.x + c.w / 2, ly); ly += 17; line = ''; }
      line += word + ' ';
    }
    ctx.fillText(line.trim(), c.x + c.w / 2, ly);
    ctx.fillStyle = c.stars > 0 ? PALETTE.accent : PALETTE.muted;
    ctx.font = '700 18px ' + FONT;
    ctx.fillText(c.stars > 0 ? '★'.repeat(c.stars) + '☆'.repeat(3 - c.stars) : '☆☆☆', c.x + c.w / 2, c.y + 122);
    ctx.fillStyle = PALETTE.muted;
    ctx.font = '600 12px ' + FONT;
    ctx.fillText(`Press ${c.index + 1}`, c.x + c.w / 2, c.y + 140 - 14 + 14);
  }
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 18px ' + FONT;
  ctx.fillText('Click a challenge — or press 1–4 — to start building', W / 2, 470);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '500 14px ' + FONT;
  ctx.fillText('Mouse: place & drag parts · Wheel / R: rotate · G: flip gravity · W: wind · Space: pause · M: mute', W / 2, 506);
  if (world.best > 0) {
    ctx.fillStyle = PALETTE.accent;
    ctx.font = '700 15px ' + FONT;
    ctx.fillText(`Best score: ${world.best}`, W / 2, 540);
  }
  world.titleCards = cards;
}

export function drawComplete(ctx, world) {
  drawWorld(ctx, world);
  ctx.fillStyle = 'rgba(12,16,26,0.55)';
  ctx.fillRect(0, 0, W, H);
  const info = world.winInfo;
  const px = 390, py = 128, pw = 500, ph = 424;
  ctx.fillStyle = '#20242e';
  roundRect(ctx, px, py, pw, ph, 16);
  ctx.fill();
  ctx.strokeStyle = PALETTE.accent;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = PALETTE.accent;
  ctx.font = '900 40px ' + FONT;
  ctx.fillText('CHALLENGE CLEAR!', W / 2, py + 52);
  ctx.fillStyle = PALETTE.accent;
  ctx.font = '700 44px ' + FONT;
  ctx.fillText('★'.repeat(info.stars) + '☆'.repeat(3 - info.stars), W / 2, py + 112);
  ctx.fillStyle = PALETTE.text;
  ctx.font = '600 19px ' + FONT;
  ctx.textAlign = 'left';
  const rows = [
    ['Challenge', '+1000'],
    ['Time bonus', `+${info.timeBonus}`],
    ['Parts bonus', `+${info.partBonus}`],
    ['Time', `${info.time.toFixed(1)}s`],
    ['Parts used', `${info.parts}`],
  ];
  let ry = py + 168;
  for (const [label, val] of rows) {
    ctx.fillText(label, px + 56, ry);
    ctx.textAlign = 'right';
    ctx.fillText(val, px + pw - 56, ry);
    ctx.textAlign = 'left';
    ry += 32;
  }
  ctx.fillStyle = PALETTE.accent;
  ctx.font = '800 24px ' + FONT;
  ctx.textAlign = 'center';
  ctx.fillText(`+${info.gained} points  ·  Total ${world.score}`, W / 2, py + 330);
  // Buttons.
  const btns = [
    { id: 'next', label: world.levelIndex < LEVELS.length - 2 ? 'NEXT CHALLENGE →' : 'FREE PLAY →', x: W / 2 - 220, y: py + ph - 58, w: 210, h: 44 },
    { id: 'replay', label: 'REPLAY', x: W / 2 + 10, y: py + ph - 58, w: 100, h: 44 },
    { id: 'menu', label: 'MENU', x: W / 2 + 120, y: py + ph - 58, w: 100, h: 44 },
  ];
  for (const b of btns) {
    ctx.fillStyle = b.id === 'next' ? PALETTE.accent : '#2c3242';
    roundRect(ctx, b.x, b.y, b.w, b.h, 9);
    ctx.fill();
    ctx.fillStyle = b.id === 'next' ? '#20242e' : PALETTE.text;
    ctx.font = '800 15px ' + FONT;
    ctx.fillText(b.label, b.x + b.w / 2, b.y + b.h / 2 + 1);
  }
  world.completeButtons = btns;
}

export function drawPaused(ctx, world) {
  ctx.fillStyle = 'rgba(12,16,26,0.5)';
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 56px ' + FONT;
  ctx.fillText('PAUSED', W / 2, H / 2 - 20);
  ctx.fillStyle = PALETTE.muted;
  ctx.font = '600 18px ' + FONT;
  ctx.fillText('Space to resume · R to reset the level · Esc for menu', W / 2, H / 2 + 30);
}
