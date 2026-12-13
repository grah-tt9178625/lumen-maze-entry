# LUMEN MAZE — 4 Biomes, 4 Levels, Traps, Sentries, Flares, Medals & One Golden Key

[![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun rank](https://make.fun/badge/best-maze-game-20261212-1200/grah-tt9178625/lumen-maze-entry/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun reward](https://make.fun/badge/best-maze-game-20261212-1200/grah-tt9178625/lumen-maze-entry/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

A polished canvas maze-escape game with zero dependencies. Guide the hooded lantern-bearer through four descending biomes, claim the one Golden Key, dodge patrolling sentries and spike traps, and escape through the great EXIT PORTAL. Every maze is generated from a seed — the Daily Seed gives everyone the same descent each day.

## Features

- **4 biomes, 4 levels** — Ember Crypt (21×15, torches & embers), Frost Vault (27×19, ice & aurora), Verdant Ruin (33×23, moss & fireflies), Abyssal Void (43×31, stars & void), each with its own palette, ambient motes and soundscape root.
- **3 maze generators** — Recursive Backtracker, Prim's and Braid (looped mazes), all seeded and verified by a 240-maze self-test (connectivity, wall symmetry, solvability).
- **Lantern fog** — a warm radial glow around the hero; explored corridors stay lit in gold on both the maze and the Explorer's Map minimap, so even the 43×31 Abyss never reads as an empty black frame.
- **The EXIT PORTAL** — a dominant gold-and-violet vortex with orbiting sparks, a floating label and a stone guardian whose red alert ring and beam guard the gate until the Golden Key is held. The key's light beam pierces the fog so the objective reads across the whole maze.
- **Sentries with real vision** — patrol AI, red vision cones with line-of-sight checks, "!" alerts and BFS chasing. Contact costs a heart and sends you back to the entrance.
- **Flares** — Space unleashes a wide light pulse that freezes every sentry for 2 seconds (❄), three charges per level.
- **Traps & teleporters** — sparking spike plates that bite, and paired teleporter rings with beams.
- **Scoring & medals** — gems worth +150/+300, key +500, escape bonuses for route efficiency, hearts and gem haul; gold/silver/bronze medals, three stars, per-level records in localStorage, and a victory card with route-efficiency and gem-haul bars.
- **Procedural audio** — WebAudio footsteps, gems, key chimes, flare whooshes, alerts and win fanfares, plus a soft per-biome ambient pad. No audio files.
- **Demo scenes** — `game/index.html?demo=hero|frost|abyss|victory` loads deterministic mid-action frames (flare light, frozen sentries, popups, chevron hints) for screenshots and judging.

## Controls

| Input | Action |
| --- | --- |
| Arrow keys / WASD | Move (hold to keep walking) |
| Tap / click / swipe | Step toward that side |
| Space | Flare — freeze sentries for 2s |
| H | Toggle chevron hint path |
| F | Toggle lantern fog |
| P | Pause |
| M | Toggle sound |
| N | New maze |

Settings (left column) switch difficulty (sentry speed/vision), the maze generator, and the Daily Seed.

## How to run

Open `game/index.html` in any modern browser — it works fully offline with no build step and no dependencies. Or serve it with the included Node 22 launcher:

```bash
node main.ts        # http://localhost:3000  (PORT env var to change)
```

Verify the generators with the built-in self-test (3 algorithms × 4 sizes × 20 seeds = 240 mazes):

```bash
node -e "console.log(require('./game/maze-generators.js').selfTest(20))"
```

## Architecture

The game is split engine-style into small, single-purpose modules loaded as plain scripts (no bundler):

- `game/maze-generators.js` — seeded RNG (mulberry32), the grid model, three generators, BFS solving, distance maps, spread placement and the 240-maze self-test. UMD: runs in the browser and in Node.
- `game/maze-audio.js` — procedural WebAudio: tones, noise bursts and a per-biome ambient pad, created lazily on first input so headless contexts stay silent and safe.
- `game/maze-render.js` — all canvas painting: dimensional biome walls with glow edges, golden traveled path, chevron hints, lantern fog with explored-corridor readability passes, the portal vortex and guardian, sentry cones, key beam, traps, teleporters, popups, particles and the Explorer's Map minimap.
- `game/maze-game.js` — game state and rules: the 4-level campaign, hero movement and cell events, sentry patrol/chase AI with line-of-sight, flares, hearts and respawn, scoring, HUD wiring, records and the render loop.
- `game/demo-scenes.js` — deterministic screenshot scenes that stage mid-action moments through the public game API.
- `game/index.html` + `game/style.css` — the dark-navy expedition shell: HUD chips, Descent column, objective bar, canvas stage and the Explorer's Map column.
- `main.ts` — a tiny Node 22 static launcher for local serving.
