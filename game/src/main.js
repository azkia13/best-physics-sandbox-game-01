// TUMBLEWORKS entry point: the fixed-step loop, canvas scaling, screen
// state, audio wiring and the deterministic `?shot=` path. The game runs at
// a fixed 1280x720 logical size and scales to any window.

import { FIELD, STEP, SUBSTEPS, LEVELS, BEST_KEY, BEST_LEVELS_KEY } from './config.js';
import { createWorld, setupLevel, updateWorld, totalStars } from './world.js';
import {
  drawWorld, drawTopbar, drawToolbar, drawToast, drawTitle,
  drawComplete, drawPaused,
} from './render.js';
import { attachInput, selectToolName } from './input.js';
import { createAudio, sfx } from './audio.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');

const world = createWorld();
const audio = createAudio();
let fps = 60;
let fpsFrames = 0;
let fpsTime = 0;
let shotMode = false;

try {
  world.best = Number(localStorage.getItem(BEST_KEY) ?? 0) || 0;
  world.cleared = JSON.parse(localStorage.getItem(BEST_LEVELS_KEY) ?? '{}');
} catch { /* private mode: bests just don't persist */ }

function saveBest() {
  try {
    localStorage.setItem(BEST_KEY, String(world.best));
    localStorage.setItem(BEST_LEVELS_KEY, JSON.stringify(world.cleared));
  } catch { /* ignore */ }
}

function resize() {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  canvas.width = FIELD.width * dpr;
  canvas.height = FIELD.height * dpr;
  canvas.style.width = '100vw';
  canvas.style.height = '100vh';
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function render() {
  const shake = world.shake;
  ctx.save();
  if (shake > 0.5) {
    // Deterministic wobble from the sim clock, never Math.random: shots stay byte-identical.
    const t = world.time * 47;
    ctx.translate(Math.sin(t * 1.3) * shake * 0.5, Math.cos(t * 1.7) * shake * 0.5);
  }
  if (world.screen === 'title') {
    drawTitle(ctx, world);
  } else {
    drawWorld(ctx, world);
    drawTopbar(ctx, world, shotMode ? 60 : fps);
    drawToolbar(ctx, world);
    drawToast(ctx, world);
    if (world.screen === 'complete') drawComplete(ctx, world);
    else if (world.paused) drawPaused(ctx, world);
  }
  ctx.restore();
}

world.onEvent = (type, data) => {
  if (type === 'impact') sfx.thud(audio, data.speed);
  else if (type === 'explode') sfx.explode(audio);
  else if (type === 'win') {
    sfx.win(audio);
    if (world.score > world.best) { world.best = world.score; saveBest(); }
    statusEl.textContent = `Challenge clear! +${data.gained} points, ${data.stars} stars. Total score ${world.score}.`;
  }
};

const api = {
  world,
  unlockAudio() { if (!audio.ctx) { try { audio.ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { /* no audio */ } } },
  sfx(name) { if (sfx[name]) sfx[name](audio); },
  selectTool(id) {
    selectToolName(world, id);
    sfx.click(audio);
  },
  togglePause() {
    if (world.screen !== 'play') return;
    world.paused = !world.paused;
    sfx.click(audio);
  },
  toggleMute() {
    audio.muted = !audio.muted;
    if (audio.ctx && audio.muted) void audio.ctx.suspend();
    if (audio.ctx && !audio.muted) void audio.ctx.resume();
  },
  startLevel(i) {
    setupLevel(world, i, 1);
    world.tool = 'grab';
    sfx.click(audio);
    statusEl.textContent = `${world.level.name}: ${world.level.goal}`;
  },
  nextLevel() {
    const next = world.levelIndex < LEVELS.length - 2 ? world.levelIndex + 1 : LEVELS.length - 1;
    setupLevel(world, next, 1);
    world.tool = 'grab';
    sfx.click(audio);
  },
  replayLevel() {
    setupLevel(world, world.levelIndex, 1);
    world.tool = 'grab';
    sfx.click(audio);
  },
  resetLevel() {
    if (world.screen !== 'play') return;
    setupLevel(world, world.levelIndex, 1);
    world.tool = 'grab';
    sfx.click(audio);
  },
  toMenu() {
    setupLevel(world, 3, 1); // a living yard behind the title
    world.screen = 'title';
    world.paused = false;
    sfx.click(audio);
  },
};

attachInput(canvas, api);
window.addEventListener('resize', resize);
resize();

// A living yard behind the title screen.
setupLevel(world, 3, 1);
world.screen = 'title';


// ---- Main loop and the deterministic shot path. ----

const params = new URLSearchParams(location.search);
const shotName = params.get('shot');
const shotSeed = Number(params.get('seed') ?? 1) || 1;

if (shotName) {
  shotMode = true;
  applyShot(world, shotName, shotSeed);
  // One fixed frame, then signal the screenshot taker. No animation loop,
  // no clock, no audio: the frame is identical on every run.
  render();
  window.__shotReady = true;
} else {
  let last = performance.now();
  let acc = 0;
  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    fpsFrames++;
    fpsTime += dt;
    if (fpsTime >= 0.5) {
      fps = Math.round(fpsFrames / fpsTime);
      fpsFrames = 0;
      fpsTime = 0;
    }
    if (world.screen !== 'title' || true) {
      // The title backdrop simmers; play simmers only when unpaused.
      if (world.screen === 'play' && !world.paused) {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 5) {
          for (let s = 0; s < SUBSTEPS; s++) updateWorld(world, STEP / SUBSTEPS);
          acc -= STEP;
          n++;
        }
        if (n === 5) acc = 0;
      } else if (world.screen === 'title') {
        acc += dt;
        let n = 0;
        while (acc >= STEP && n < 2) {
          for (let s = 0; s < SUBSTEPS; s++) updateWorld(world, STEP / SUBSTEPS);
          acc -= STEP;
          n++;
        }
        if (n === 2) acc = 0;
      }
    }
    render();
  }
  requestAnimationFrame(frame);
}

// Test hooks: the playtest scripts read the live state through these.
window.__game = {
  world,
  get screen() { return world.screen; },
  get score() { return world.score; },
  get fps() { return fps; },
  startLevel: api.startLevel,
  totalStars: () => totalStars(world),
};
