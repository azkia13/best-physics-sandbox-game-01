# TUMBLEWORKS — Physics Sandbox

[![make.fun](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/azkia13/best-physics-sandbox-game-01/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/azkia13/best-physics-sandbox-game-01/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

A complete, original physics sandbox game for the
[best-physics-sandbox-game-20261129-0300](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
bounty. It runs in a desktop browser from static files, with no network
request, no library and no build step.

## Play

```sh
node serve.ts
# open http://localhost:8080
```

Build with balls, crates, planks, wheels, springs, balloons and bombs. Drag
parts into place, rotate them, tie them together — then flip gravity, call
the wind, or light a fuse and watch it all tumble.

## Challenges

1. **Bridge the Gap** — build a bridge so a ball can roll to the flag.
2. **Topple the Tower** — knock 7+ crates off the platform.
3. **Sky Flag** — get a crate or ball to rest on the high platform.
4. **Free Play** — no rules, just the yard.

Each challenge scores you (time + parts bonus, up to 3 stars). Best score
and stars persist in the browser.

## Controls

| Input | Action |
| --- | --- |
| Mouse | Place / drag parts |
| Wheel / R | Rotate the part being placed |
| 1–7 | Ball, Crate, Plank, Wheel, Balloon, Bomb, Spring |
| Q / X | Grab / Erase tool |
| G | Flip gravity |
| W | Wind (off → right → left) |
| Space / P | Pause |
| M | Mute |

## How it works

- `game/src/physics.js` — the engine, written from scratch: gravity,
  circle/box bodies, SAT collision, impulse response with rotation, rod and
  spring constraints, bombs and balloon lift. Fixed step, deterministic.
- `game/src/world.js` — game state, the four levels, spawning, tools and
  the win conditions.
- `game/src/render.js` — all art is procedural canvas drawing: sky, hills,
  ground, wooden crates, metal wheels, balloons, HUD, title and win screens.
- `game/src/input.js` — mouse and keyboard, toolbar and panel hit-testing.
- `game/src/audio.js` — every sound synthesised with WebAudio.
- `game/src/shots.js` — the four deterministic `?shot=` scenes.
- `game/src/config.js` — tuning, colours, part and level definitions.
- `game/src/main.js` — the fixed-step loop, scaling and state wiring.

Screenshots are deterministic renders of the game's own code
(`?shot=cover|collapse|build|result&seed=1`), taken in headless Chromium.

## License

MIT — see [LICENSE](LICENSE).
