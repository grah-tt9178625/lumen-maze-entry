# LUMEN MAZE — 4 Biomes, 4 Levels, Traps, Sentries, Flares, Medals & One Golden Key

A lantern-lit maze-escape game in a single static page: descend through four biomes, hunt the beaming Golden Key in the fog, dodge patrolling sentries and cycling spike traps, and slip out through the EXIT PORTAL before your three hearts run out. Zero dependencies, no build step, fully offline.

[![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun rank](https://make.fun/badge/best-maze-game-20261212-1200/grah-tt9178625/lumen-maze-entry/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun reward](https://make.fun/badge/best-maze-game-20261212-1200/grah-tt9178625/lumen-maze-entry/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

## The descent

- **4 biomes, 4 levels** — Ember Crypt (21×15, torches & embers), Frost Vault (27×19, ice & aurora), Verdant Ruin (35×25, moss & fireflies), Abyssal Void (43×31, stars & void). Each level grows the maze, the sentry patrols, the trap fields and the teleporter network.
- **One Golden Key** — the EXIT PORTAL stays locked, guarded by its stone statue, until the key is held. The key beams light through the fog so the hunt always has a direction.
- **Lantern fog** — a warm radial glow around the hooded hero; explored corridors stay dimly lit on both the maze and the Explorer's Map, unexplored stone stays dark. Drifting motes sell the depth. `F` toggles the fog.
- **Sentries with vision cones** — red-robed patrols sweep corridors with translucent sight cones, flash `!` on contact, and chase by shortest path. A catch costs a heart and returns you to the entrance.
- **Hazards that change the route** — spike traps cycle down → warning sparks → armed; teleporter pairs fling you across the maze with beams of light. A wrong turn costs time, moves against par, or a heart.
- **Flares** — `Space` spends one of 3 charges on a light pulse that reveals a wide radius and freezes every sentry for 2 s (❄).
- **Gems, par and medals** — gems score +150 (grand gems +300) with floating popups; finishing under par earns time and route bonuses. Route efficiency decides gold 🥇, silver 🥈 or bronze 🥉 and a 1–3 star rating, kept in per-level records.
- **Timed and counted** — the HUD tracks level, time to the tenth of a second, moves against par, score, hearts, gems, flares and key state; the right column charts explored percentage, a run-progress checklist, level records and the threats in the current maze.
- **Daily Seed** — every day deals the same seeded descent to everyone; one click plays it.

## Controls

| Input | Action |
| --- | --- |
| ← ↑ ↓ → / WASD | Move (hold to keep walking) |
| Mouse click | Walk to a corridor by shortest path |
| Space | Flare — reveal + freeze sentries 2 s |
| H | Hint — chevron path to the key (or the portal) |
| F | Toggle lantern fog |
| P | Pause |
| M | Toggle sound |
| Enter | Next level on the victory card |

## How to run

Open `game/index.html` in a desktop browser, or serve the folder statically:

```sh
cd game && python3 -m http.server 8080   # then open http://localhost:8080
```

Everything loads from `game/` — scripts, styles and procedural WebAudio sound; no network request is ever made. Deterministic screenshot scenes live at `index.html?demo=hero|frost|abyss|victory`.

For the make.fun hand-in, `main.ts` (Node 22, standard library only) copies `game/` and `screenshots/` to the output directory and writes `dossier.json`:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

## Architecture

Four engine-style modules, one clear job each:

- **Procedural World & Biome Engine** — `game/maze-generators.js` (seeded RNG; Recursive Backtracker, Prim's and Braid generators; BFS pathfinding, par computation and entity placement) and `game/maze-render.js` (dimensional biome-tinted walls, lantern fog, hero/sentry/key/portal rendering, the Explorer's Map).
- **Tactical AI & Hazard Simulation** — inside `game/maze-game.js`: sentry patrol/chase state machines with line-of-sight vision cones, spike-trap cycles, teleporter routing and heart/respawn rules.
- **Player Mechanics & Telemetry HUD** — also `game/maze-game.js` with `game/index.html` / `game/style.css`: smooth grid movement, click-to-walk, flares and hints, scoring and medals, the 8-chip HUD, objective bar, checklist and records table. `game/demo-scenes.js` stages the deterministic screenshot moments.
- **Procedural Audio & Persistence** — `game/maze-audio.js` synthesizes every blip (step, gem, key, alert, portal, victory) with WebAudio oscillators; best scores and medals persist in `localStorage`.

Every generated maze is verified reachable end-to-end (start → key → exit) by a 240-maze self-test across all 3 generators × 4 level sizes × 20 seeds.
