# LUMEN MAZE — 4 Biomes, 4 Levels, Traps, Sentries, Medals & One Golden Key

**Find the golden key, grab the gems, dodge the sentries — and escape
all four biomes.**

A complete roguelike maze game in plain static files (`game/`). No
server, no build step, no dependencies, no network — open
`game/index.html` in a browser and play. Works fully offline, on
desktop and mobile.

**v3.1 sprint polish:** dimensional glowing walls with corner orbs, a
beaming EXIT portal watched by a stone guardian statue, floating score
popups on every pickup, a pulsing key indicator, and a daily-seed line
in the explorer's panel.

[![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun rank](https://make.fun/badge/best-maze-game-20261212-1200/grah-tt9178625/lumen-maze-entry/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun reward](https://make.fun/badge/best-maze-game-20261212-1200/grah-tt9178625/lumen-maze-entry/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

This game is an entry in the [make.fun best-maze-game bounty](https://make.fun/bounty/best-maze-game-20261212-1200); the source lives at https://github.com/grah-tt9178625/lumen-maze-entry.

![Verdant Ruin escape run: key held, sentry closing in, chevron hint path to the beaming EXIT portal and its guardian, score popups floating, map 54% explored](screenshots/01-hero.jpg)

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
- **Four biome art directions**: dimensional glowing walls with
  corner orbs and drop shadows, flickering torches, floor runes,
  ambient motes (rising embers, drifting snow, blinking fireflies,
  twinkling void stars), a hooded Lumen Warden with lantern glow, a
  golden key under a light beam, a swirling EXIT portal with rune
  ring watched by a horned guardian statue, faceted gems, floating
  score popups, warning-striped spike traps, linked teleporter
  rings, and sentries with red vision cones.
- **Depth that changes routes**: spike traps, a teleporter pair placed
  far apart, sentries that wander then chase within 6 cells (vision
  cone + alert mark + alert chirp), hearts, key-gated exit, par-based
  medals and 3-star ratings (escape / efficient route / gem haul).
- **Explorer's map** that fills in as you go: visited cells bright,
  seen cells dim, key/portal/gem markers once discovered, explored %.
- **Timed and counted**: live timer, moves vs par, score, hearts,
  gems, objective tracker, run-progress checklist, level records, and
  the daily seed (same seed, same maze).
- **Synthesized WebAudio sound** — no audio files. Zero external
  references; renders identically offline everywhere.

![Frost Vault key hunt: the golden key beams ahead, sentry on patrol, teleporter beam crossing the maze](screenshots/02-frost.jpg)
![Abyssal Void 43×31 — the chevron hint path burning across the void](screenshots/03-abyss.jpg)
![Frost Vault escaped — gold medal, 3 stars, 5/7 gems, 3,108 points](screenshots/04-victory.jpg)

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
  controls, objective bar, explorer's map, records, daily seed.
- `style.css` — the arcane neon layout.
- `maze-generators.js` — DFS/Prim/Kruskal generators, braid, BFS
  pathfinding, key/gem/trap/teleporter/sentry placement, self-test.
- `maze-render.js` — biome palettes, dimensional walls with corner
  orbs, hooded hero, beaming key and EXIT portal, guardian statue,
  gems, traps, teleporters, sentries with vision cones, ambient
  motes, particles, floating score popups, fog, chevron hint path,
  minimap.
- `maze-game.js` — movement queue, sentry AI, hearts/scoring, the
  4-level campaign, medals, 3-star ratings and records, HUD wiring,
  main loop.
- `maze-audio.js` — synthesized sound effects.
- `demo-scenes.js` — reproducible screenshot scenes
  (`?demo=hero|frost|abyss|victory`): real BFS walks through the game,
  rendered in a browser, never composited.

Verified: 240 generated mazes (4 difficulties × 3 generators × 20)
all fully connected with symmetric walls; JS syntax clean; zero
external references.

## License

MIT — see [LICENSE](LICENSE).
