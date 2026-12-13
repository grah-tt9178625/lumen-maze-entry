# LUMEN MAZE — 4 Biomes, 3 Generators, One Golden Key

**Find the golden key, grab the gems, dodge the sentries — and escape
all four biomes.**

A complete roguelike maze game in plain static files (`game/`). No
server, no build step, no dependencies, no network — open
`game/index.html` in a browser and play. Works fully offline, on
desktop and mobile.

[![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun rank](https://make.fun/badge/best-maze-game-20261212-1200/grah-tt9178625/lumen-maze-entry/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun reward](https://make.fun/badge/best-maze-game-20261212-1200/grah-tt9178625/lumen-maze-entry/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

This game is an entry in the [make.fun best-maze-game bounty](https://make.fun/bounty/best-maze-game-20261212-1200); the source lives at https://github.com/grah-tt9178625/lumen-maze-entry.

![Verdant Ruin mid-run: hint path lit, sentries patrolling, map filling in](screenshots/01-cover.jpg)

## The campaign

Four levels, four biomes, rising stakes:

| Level | Biome | What's new |
|---|---|---|
| 1 | 🔥 Ember Crypt | Spike traps, torches, teleporter pair |
| 2 | ❄ Frost Vault | + 1 sentry patrol that chases when close |
| 3 | 🌿 Verdant Ruin | + 2 sentries, 7 traps, 9 gems |
| 4 | ✦ Abyssal Void | + 3 sentries, 9 traps, the 43×31 Abyss maze |

Every level: **find the golden key** (placed far from both doors),
**collect gems** (+150 pts, spread by maximin distance so greedy routes
cost time), **dodge traps and sentries** (3 hearts; each hit costs
one), **ride the teleporter pair**, and **escape through the locked
portal**. Finish all four biomes for the campaign trophy. Medals
(🥇🥈🥉) grade your moves against par; best times per biome persist.

## How to play

| Input | Action |
|---|---|
| Arrow keys or `W` `A` `S` `D` | Move (input queues smoothly) |
| Swipe on the maze, or the on-screen D-pad | Move on touch devices |
| `H` | Hint — glowing BFS path to your objective (6 s) |
| `F` | Fog of war — lantern light only; the minimap remembers |
| `N` / `R` | New maze / restart this maze |
| `P` or `Space` | Pause / resume (timer freezes) |
| `M` | Mute / unmute synthesized sound |

## Features

- **Three procedural generators** — Depth-First (winding rivers),
  Prim's (short branches), Kruskal's (even web) — plus a braid pass
  that knocks down extra walls for loops and real route choices.
- **Four difficulties**: Sprout 15×11, Wanderer 23×17, Labyrinth
  31×23, Abyss 43×31.
- **Four biome art directions**: glowing walls with hot cores,
  flickering torches, floor runes, particle bursts, a hero with a
  light trail, swirling portal, sparkling gems, scanning sentries.
- **Depth that changes routes**: spike traps, a teleporter pair placed
  far apart, sentries that wander then chase within 6 cells, hearts,
  key-gated exit, par-based medals.
- **Explorer's map** that fills in as you go: visited cells bright,
  seen cells dim, key/portal/gem markers once discovered, explored %.
- **Timed and counted**: live timer, moves vs par, score, hearts,
  gems, objective tracker, run-progress checklist, level records.
- **Synthesized WebAudio sound** — no audio files. Zero external
  references; renders identically offline everywhere.

![Ember Crypt by lantern light — fog of war](screenshots/02-fog.jpg)
![Abyssal Void 43×31 — the full hint path burning across the void](screenshots/03-abyss.jpg)
![Frost Vault escaped — gold medal, 4/7 gems, 2,587 points](screenshots/04-victory.jpg)

## Run it

```bash
# just open the game
open game/index.html        # macOS
xdg-open game/index.html    # Linux

# or build the submission output (game/ + screenshots/ + dossier.json)
node main.ts
```

`main.ts` copies `game/` and `screenshots/` into the output directory
(`MAKEFUN_OUTPUT_DIR`, default `/output`) and writes `dossier.json`
using the vendored `vendor/makefun-game.ts` library.

## Tech

Source split by job, all under `game/`:

- `index.html` — page structure: HUD, biome/difficulty/generator
  controls, objective bar, explorer's map, records.
- `style.css` — the arcane neon layout.
- `maze-generators.js` — DFS/Prim/Kruskal generators, braid, BFS
  pathfinding, key/gem/trap/teleporter/sentry placement, self-test.
- `maze-render.js` — biome palettes, glowing walls and torches, hero,
  portal, gems, traps, teleporters, sentries, particles, fog, minimap.
- `maze-game.js` — movement queue, sentry AI, hearts/scoring, the
  4-level campaign, medals and records, HUD wiring, main loop.
- `maze-audio.js` — synthesized sound effects.
- `demo-scenes.js` — reproducible screenshot scenes
  (`?demo=cover|fog|abyss|victory`): real BFS walks through the game,
  rendered in a browser, never composited.

Verified: 240 generated mazes (4 difficulties × 3 generators × 20)
all fully connected with symmetric walls; JS syntax clean; zero
external references.

## License

MIT — see [LICENSE](LICENSE).
