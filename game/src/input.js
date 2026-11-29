// TUMBLEWORKS input: mouse and keyboard, in logical 1280x720 coordinates.
// The toolbar, top bar, title cards and win panel are hit-tested first;
// anything else in the playfield goes to the active tool.

import { FIELD, PARTS, TOPBAR, TOOLBAR } from './config.js';
import { toolbarButtons, topbarButtons } from './render.js';
import {
  spawnPart, bodyAt, eraseBody, grabStart, grabMove, grabEnd,
  springClick, toggleGravity, cycleWind, setToast,
} from './world.js';

function inRect(x, y, r) {
  return x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
}

function inPlayfield(y) {
  return y >= TOPBAR + 4 && y <= FIELD.height - TOOLBAR - 4;
}

export function attachInput(canvas, api) {
  const world = api.world;

  function toLogical(ev) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (ev.clientX - rect.left) * (FIELD.width / rect.width),
      y: (ev.clientY - rect.top) * (FIELD.height / rect.height),
    };
  }

  function toolbarHit(x, y) {
    for (const b of toolbarButtons()) if (inRect(x, y, b)) return b.id;
    return null;
  }

  function topbarHit(x, y) {
    for (const b of topbarButtons()) if (inRect(x, y, b)) return b.id;
    return null;
  }

  canvas.addEventListener('pointerdown', (ev) => {
    const { x, y } = toLogical(ev);
    world.mouse.x = x; world.mouse.y = y; world.mouse.down = true;
    api.unlockAudio();
    if (world.screen === 'title') {
      for (const c of world.titleCards ?? []) {
        if (inRect(x, y, c)) { api.startLevel(c.index); return; }
      }
      return;
    }
    if (world.screen === 'complete') {
      for (const b of world.completeButtons ?? []) {
        if (inRect(x, y, b)) {
          if (b.id === 'next') api.nextLevel();
          else if (b.id === 'replay') api.replayLevel();
          else api.toMenu();
          return;
        }
      }
      return;
    }
    const tb = topbarHit(x, y);
    if (tb === 'pause') { api.togglePause(); return; }
    if (tb === 'sound') { api.toggleMute(); return; }
    if (tb === 'menu') { api.toMenu(); return; }
    const tool = toolbarHit(x, y);
    if (tool) {
      if (tool === 'wind') { cycleWind(world); api.sfx('wind'); return; }
      if (tool === 'gravity') { toggleGravity(world); api.sfx('flip'); return; }
      if (tool === 'pause') { api.togglePause(); return; }
      api.selectTool(tool);
      return;
    }
    if (world.paused || !inPlayfield(y)) return;
    // Playfield: the active tool acts.
    if (PARTS[world.tool] && PARTS[world.tool].shape !== 'joint') {
      const body = spawnPart(world, world.tool, x, y, world.spawnAngle);
      if (body) {
        api.sfx('spawn');
        // Keep hold of the fresh part so the player can drag it into place.
        world.grab = { body, x, y };
      } else api.sfx('deny');
    } else if (world.tool === 'spring') {
      springClick(world, x, y);
      api.sfx('spring');
    } else if (world.tool === 'erase') {
      const b = bodyAt(world, x, y);
      if (b) { eraseBody(world, b); api.sfx('erase'); }
    } else if (world.tool === 'grab') {
      grabStart(world, x, y);
    }
  });

  canvas.addEventListener('pointermove', (ev) => {
    const { x, y } = toLogical(ev);
    world.mouse.x = x; world.mouse.y = y;
    if (world.mouse.down) {
      if (world.tool === 'erase' && world.screen === 'play' && !world.paused && inPlayfield(y)) {
        const b = bodyAt(world, x, y);
        if (b) { eraseBody(world, b); api.sfx('erase'); }
      }
      grabMove(world, x, y);
    }
  });

  function endPointer() {
    world.mouse.down = false;
    grabEnd(world);
  }
  canvas.addEventListener('pointerup', endPointer);
  canvas.addEventListener('pointercancel', endPointer);
  canvas.addEventListener('pointerleave', endPointer);

  canvas.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    world.spawnAngle += (ev.deltaY > 0 ? 1 : -1) * Math.PI / 12;
  }, { passive: false });

  window.addEventListener('keydown', (ev) => {
    if (ev.repeat) return;
    const k = ev.key.toLowerCase();
    api.unlockAudio();
    if (world.screen === 'title') {
      const n = ['1', '2', '3', '4'].indexOf(k);
      if (n >= 0) api.startLevel(n);
      return;
    }
    if (world.screen === 'complete') {
      if (k === 'enter' || k === 'n') api.nextLevel();
      else if (k === 'r') api.replayLevel();
      else if (k === 'escape') api.toMenu();
      return;
    }
    if (k === ' ') { ev.preventDefault(); api.togglePause(); return; }
    if (k === 'escape') { api.toMenu(); return; }
    if (k === 'm') { api.toggleMute(); return; }
    if (k === 'r') { api.resetLevel(); return; }
    if (k === 'p') { api.togglePause(); return; }
    if (k === 'g') { toggleGravity(world); api.sfx('flip'); return; }
    if (k === 'w') { cycleWind(world); api.sfx('wind'); return; }
    if (k === 'q') { api.selectTool('grab'); return; }
    if (k === 'x') { api.selectTool('erase'); return; }
    for (const [id, def] of Object.entries(PARTS)) {
      if (def.key === k) { api.selectTool(id); return; }
    }
  });

  // Keep the mouse position fresh for the ghost preview.
  canvas.addEventListener('contextmenu', (ev) => ev.preventDefault());
}

export function selectToolName(world, id) {
  world.tool = id;
  if (id !== 'spring') world.springFrom = null;
  const def = PARTS[id];
  if (def) setToast(world, `${def.label} — click in the yard to place it.`);
}
