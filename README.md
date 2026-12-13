# LUMEN MAZE

[![make.fun](https://make.fun/badge/best-maze-game-20261212-1200)](https://make.fun/c/best-maze-game-20261212-1200)

A lantern-lit maze escape for the desktop browser. Descend through four
biomes — Ember Crypt, Frost Vault, Verdant Ruin and the Abyssal Void —
find the Golden Key in the dark, outwit the sentries who patrol it, and
step through the EXIT PORTAL before your three hearts gutter out.

Entry for the make.fun bounty
[best-maze-game-20261212-1200](https://make.fun/c/best-maze-game-20261212-1200).
Zero dependencies: plain HTML, CSS and JavaScript that run offline from
`game/index.html`.

## Features

- **Four-level campaign, four biomes.** Mazes grow from 21×15 to 43×31
  cells, each biome with its own palette, wall glow and drifting motes
  (embers, aurora snow, fireflies, void stars).
- **Three maze generators.** Recursive Backtracker for long winding
  corridors, Prim's Algorithm for bushy branches, and Braid for mazes
  with loops where a wrong turn can still recover. Every maze is
  seeded, so a Daily Seed rebuilds the same descent all day.
- **Lantern fog.** The hero carries a warm lantern: nearby corridors
  glow, explored ones stay dimly lit, the rest is darkness. Toggle with
  F, or burn a flare to flood a wide radius with light.
- **Golden Key and EXIT PORTAL.** The key shines a vertical beam; the
  portal is a gold-and-purple vortex guarded by a statue whose alert
  ring flares red when you approach empty-handed. No key, no escape.
- **Sentries with real vision.** Patrolling wardens sweep red vision
  cones, flash an alert mark and chase what they see. A touch costs a
  heart and sends you back to the entrance.
- **Hazards and tools.** Spike traps cycle down, spark, then strike;
  teleporter pads warp you across the maze; gems worth +150 and +300
  tempt you off the safe route; three flares per run freeze every
  sentry for 2 seconds; the H hint paints chevrons along the true path.
- **Timed, counted, scored.** Every run tracks time, moves against an
  honest par (entrance → key → portal), score with time and route
  bonuses, and awards stars and gold, silver or bronze medals. Best
  scores and medals persist per biome in localStorage.
- **Explorer's Map.** A minimap fills with golden corridors as you
  explore, marks your position with a glowing dot and blinks a gold
  star at the exit.
- **Procedural audio.** Steps, gems, key chimes, sentry alerts, warps
  and victory fanfares are synthesized with WebAudio — no audio files.

## Controls

| Input | Action |
| --- | --- |
| Arrow keys / WASD | Move (hold to keep walking) |
| Mouse click | Walk to the clicked corridor |
| Space | Flare — reveal the dark, freeze sentries 2 s |
| H | Hint — chevron path to key or portal |
| F | Toggle lantern fog |
| P | Pause |
| M | Toggle sound |

## How to run

Serve the `game/` folder with any static file server and open it in a
desktop browser:

```sh
python3 -m http.server 8080 --directory game
# then visit http://localhost:8080/
```

Opening `game/index.html` directly from disk also works. The game makes
no network requests: every script and style it loads lives under
`game/`.

Deterministic demo scenes for screenshots are built in:
`index.html?scene=hero`, `?scene=frost`, `?scene=abyss` and
`?scene=victory` stage fixed frames of the game.

To produce the make.fun hand-in output locally (Node 22):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

This copies `game/` and `screenshots/` into `out/` and writes the
`dossier.json` the judge reads.

## Architecture

The game's own source is split into files with one clear job each:

- **Procedural World & Biome Engine** — `game/maze-generators.js`
  (seeded randomness, the three generators, breadth-first pathfinding,
  par and placement maths) and the biome palettes in
  `game/maze-render.js`.
- **Tactical AI & Hazard Simulation** — sentry patrols, vision cones
  and chases, spike cycles and teleporters in `game/maze-game.js`,
  drawn by the hazard and portal painters in `game/maze-render.js`.
- **Player Mechanics & Telemetry HUD** — hero movement, click-to-walk,
  flares, hints, scoring, campaign flow and every HUD, map and records
  update in `game/maze-game.js`, laid out by `game/index.html` and
  `game/style.css`.
- **Procedural Audio & Persistence** — WebAudio synthesis in
  `game/maze-audio.js`; settings and per-biome records in localStorage.

`game/demo-scenes.js` stages the four screenshot scenes from fixed
seeds. `main.ts` is the Node 22 hand-in program: it copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with
the kit's `buildDossier` from `vendor/makefun-game.ts`.

## Verification

The generators were self-tested under Node: 3 generators × 4 sizes ×
20 seeds (240 mazes), each fully connected with a reachable
key-to-exit route and zero failures.
