// TUMBLEWORKS shot scenes: `?shot=<name>&seed=<n>` builds a fixed scene,
// runs a fixed number of physics steps, and renders one frame — so the same
// shot is byte-identical every time it is taken. No wall clock, no audio,
// no Math.random anywhere in the path.

import { FIELD, STEP } from './config.js';
import { makeCircle, makeBox, makeSpring, makeRod } from './physics.js';
import { setupLevel, spawnPart, updateWorld } from './world.js';

function runSteps(world, n) {
  for (let i = 0; i < n; i++) updateWorld(world, STEP);
}

function addBody(world, body, vx = 0, vy = 0) {
  body.vx = vx; body.vy = vy;
  world.bodies.push(body);
  return body;
}

/** A little car: a plank chassis, two wheels, springs as suspension. */
function makeCar(world, x, y) {
  const chassis = addBody(world, makeBox('plank', x, y, 130, 16, { density: 0.8, color: '#e0aa63' }));
  const w1 = addBody(world, makeCircle('wheel', x - 44, y + 30, 26, { density: 1.4, color: 'metal' }));
  const w2 = addBody(world, makeCircle('wheel', x + 44, y + 30, 26, { density: 1.4, color: 'metal' }));
  world.constraints.push(makeSpring(chassis, w1, 52));
  world.constraints.push(makeSpring(chassis, w2, 52));
  return { chassis, w1, w2 };
}

/** A crate tower that is already leaning when the sim starts. */
function makeTower(world, x, baseY, rows) {
  for (let r = 0; r < rows; r++) {
    const y = baseY - r * 53;
    const off = r * 3;
    addBody(world, makeBox('crate', x + off, y, 52, 52, { density: 1, color: r % 2 ? '#c98f4a' : '#e0aa63' }));
    if (r < rows - 1) addBody(world, makeBox('crate', x + 54 + off, y, 52, 52, { density: 1, color: '#c98f4a' }));
  }
}

export function applyShot(world, name, seed = 1) {
  world.onEvent = null;
  if (name === 'cover') {
    setupLevel(world, 3, seed); // free play
    world.tool = 'plank';
    world.mouse = { x: 700, y: 420, down: false };
    makeTower(world, 900, FIELD.groundY - 26, 4);
    const car = makeCar(world, 400, 520);
    car.w1.vx = 120; car.w2.vx = 120; car.chassis.vx = 120;
    addBody(world, makeCircle('ball', 250, 300, 22, { density: 1, color: '#e5534b' }), 260, 60);
    addBody(world, makeCircle('ball', 620, 220, 22, { density: 1, color: '#3f8efc' }), -140, 40);
    addBody(world, makeCircle('ball', 1080, 260, 22, { density: 1, color: '#f2c94c' }), -200, 90);
    const balloon = addBody(world, makeCircle('balloon', 760, 300, 24, { density: 0.12, color: 'balloonBlue', lift: true }));
    const crate = addBody(world, makeBox('crate', 760, 420, 52, 52, { density: 1, color: '#c98f4a' }));
    world.constraints.push(makeSpring(balloon, crate, 110));
    addBody(world, makeCircle('balloon', 180, 200, 24, { density: 0.12, color: 'balloonRed', lift: true }));
    addBody(world, makeBox('plank', 1080, 480, 120, 16, { density: 0.8, angle: 0.5, color: '#e0aa63' }), 0, 0);
    runSteps(world, 150);
  } else if (name === 'collapse') {
    setupLevel(world, 1, seed); // topple
    world.tool = 'bomb';
    world.mouse = { x: 640, y: 690, down: false }; // over the toolbar: no ghost in the sky
    // One rolling ball and one bomb: enough to start the collapse, not finish it.
    addBody(world, makeCircle('ball', 300, 560, 22, { density: 1, color: '#e5534b' }), 560, -40);
    const bomb = addBody(world, makeCircle('bomb', 800, 420, 20, { density: 1.2, color: 'bomb', fuse: 0.7 }));
    bomb.fuse = 0.7;
    runSteps(world, 96);
  } else if (name === 'build') {
    setupLevel(world, 0, seed); // bridge
    world.tool = 'plank';
    // Ghost preview sits where the next plank goes: the right end of the bridge.
    world.mouse = { x: 770, y: 545, down: false };
    // A flat bridge deck at pier-top height: two planks resting on three
    // supports — a crate stack on each bank and the pier in the middle —
    // rodded rigid at the joints.
    addBody(world, makeBox('crate', 520, 586, 52, 52, { density: 1, color: '#c98f4a' }));
    addBody(world, makeBox('crate', 800, 586, 52, 52, { density: 1, color: '#c98f4a' }));
    const p1 = addBody(world, makeBox('plank', 590, 551, 120, 16, { density: 0.8, angle: 0, color: '#e0aa63' }));
    const p2 = addBody(world, makeBox('plank', 730, 551, 120, 16, { density: 0.8, angle: 0, color: '#e0aa63' }));
    const pier = world.bodies.find((b) => b.kind === 'crate' && b.x === 660);
    if (pier) {
      world.constraints.push(makeRod(p1, pier, 72));
      world.constraints.push(makeRod(p2, pier, 72));
    }
    world.constraints.push(makeRod(p1, p2, 140));
    // A ball waiting on the left bank, about to roll across.
    addBody(world, makeCircle('ball', 480, 590, 22, { density: 1, color: '#3f8efc' }));
    addBody(world, makeCircle('balloon', 1020, 320, 24, { density: 0.12, color: 'balloonYellow', lift: true }));
    runSteps(world, 60);
  } else if (name === 'result') {
    setupLevel(world, 2, seed); // sky flag
    world.tool = 'grab';
    world.mouse = { x: 640, y: 300, down: false };
    // A crate resting on the high platform, a balloon tied to a second crate.
    addBody(world, makeBox('crate', 1010, 158, 52, 52, { density: 1, color: '#f2c94c' }));
    const balloon = addBody(world, makeCircle('balloon', 760, 260, 24, { density: 0.12, color: 'balloonRed', lift: true }));
    const crate = addBody(world, makeBox('crate', 760, 380, 52, 52, { density: 1, color: '#c98f4a' }));
    world.constraints.push(makeSpring(balloon, crate, 110));
    world.partsUsed = 5;
    world.spawnCounts = { crate: 2, balloon: 1, spring: 1, plank: 1 };
    runSteps(world, 96);
  } else {
    setupLevel(world, 3, seed);
    runSteps(world, 60);
  }
  world.paused = false;
  return world;
}

/** The four shots, in dossier order: the first by name is the cover. */
export const SHOTS = [
  { name: '1-cover.jpg', query: '?shot=cover&seed=1' },
  { name: '2-collapse.jpg', query: '?shot=collapse&seed=1' },
  { name: '3-build.jpg', query: '?shot=build&seed=1' },
  { name: '4-result.jpg', query: '?shot=result&seed=1' },
];
