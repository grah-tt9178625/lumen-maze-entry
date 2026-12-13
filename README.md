# LUMEN MAZE — 4 Biomes, 4 Levels, Traps, Sentries, Flares, Medals & One Golden Key

**Find the golden key, grab the gems, dodge the sentries — and escape
all four biomes.**

A complete roguelike maze game in plain static files (`game/`). No
server, no build step, no dependencies, no network — open
`game/index.html` in a browser and play. Works fully offline, on
desktop and mobile.

**v3.3 final sprint:** the **EXIT PORTAL anchor** — bright gold-purple
vortex rings, a floating **EXIT PORTAL** label and a red alert ring
around the guardian statue, so the way out is the first thing seen
even in a thumbnail — plus a high-contrast explorer map (warm gold
paths on deep purple-black void, a glowing green hero dot, a blinking
gold star at the exit, a big bold Explored %) and a dramatic hero
frame: the Warden mid-dash with a golden trail, a sentry frozen solid
mid-Flare, +300/+150 popups in the air. Underneath, the v3.2 sprint
polish stands: a bigger stage for the maze (slim sidebars,
difficulty/generator/how-to in a ⚙ Settings drawer), progressive
lantern fog of war on by default — explored corridors stay dimly lit,
the key and EXIT beams shine through the dark — muted walls and
floors so every quest object pops, and the **Flare**: burn one of 3
charges to flood the fog with light and freeze every sentry for 2 s.

[![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun rank](https://make.fun/badge/best-maze-game-20261212-1200/grah-tt9178625/lumen-maze-entry/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)
[![make.fun reward](https://make.fun/badge/best-maze-game-20261212-1200/grah-tt9178625/lumen-maze-entry/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200)

This game is an entry in the [make.fun best-maze-game bounty](https://make.fun/bounty/best-maze-game-20261212-1200); the source lives at https://github.com/grah-tt9178625/lumen-maze-entry.

![Verdant Ruin climax: the Warden dashing with a golden trail toward the beaming EXIT PORTAL and its guardian in a red alert ring, a sentry frozen solid mid-Flare, chevron hint path through lantern fog, +300/+150 popups, KEY HELD, gems 9/9, hearts 2/3, map 54% explored](screenshots/01-hero.jpg)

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
one), **ride the teleporter pair**, and **escape through the EXIT
PORTAL**. Finish all four biomes for the campaign trophy. Medals
(🥇🥈🥉) grade your moves against par; best times per biome persist.

## How to play

| Input | Action |
|---|---|
| Arrow keys or `W` `A` `S` `D` | Move (input queues smoothly) |
| Swipe on the maze, or the on-screen D-pad | Move on touch devices |
| `Space` | **Flare** — light pulse reveals a wide radius and freezes sentries 2 s (×3 per run) |
| `H` | Hint — glowing BFS path to your objective (6 s) |
| `F` | Lantern fog on/off (on by default); the minimap remembers |
| `N` / `R` | New maze / restart this maze |
| `P` | Pause / resume (timer freezes) |
| `M` | Mute / unmute synthesized sound |
| ⚙ Settings | Difficulty, maze generator, how-to and legend |

## Features

- **Three procedural generators** — Depth-First (winding rivers),
  Prim's (short branches), Kruskal's (even web) — plus a braid pass
  that knocks down extra walls for loops and real route choices.
- **Four difficulties**: Sprout 15×11, Wanderer 23×17, Labyrinth
  31×23, Abyss 43×31.
- **The EXIT PORTAL anchor**: bright gold-purple vortex rings spin
  around a white-hot core under a floating **EXIT PORTAL** label,
  while the horned guardian statue stands in a pulsing red alert
  ring — the goal is unmissable in play, in fog, and in a thumbnail.
- **Progressive lantern fog** (default on): a warm radial lantern
  glow around the Warden, explored corridors staying lit dimmer,
  glimpsed cells in half-dark, the unexplored labyrinth swallowed by
  night — while the golden key's beam, the EXIT PORTAL anchor, the
  chevron hint path and glimpsed gem sparkles shine through.
- **The Flare** — 3 charges per run, counted in the HUD (✸ ×3).
  One press floods a wide radius with light, marks it on your map,
  and freezes every sentry solid (❄ + stun stars) for 2 seconds:
  slip past a patrol, or scout a dark wing before committing.
- **Four biome art directions**: dimensional walls with corner orbs
  and drop shadows — desaturated and darkened so the hero's lantern
  and golden dash trail, sentry red glow and vision cones, spike-trap
  flashes, the golden key beam, faceted gems and the EXIT PORTAL
  vortex pop at a glance — flickering torches, floor runes, ambient
  motes (rising embers, drifting snow, blinking fireflies, twinkling
  void stars), a hooded Lumen Warden, floating score popups,
  warning-striped spike traps, and linked teleporter rings.
- **Depth that changes routes**: spike traps, a teleporter pair placed
  far apart, sentries that wander then chase within 6 cells (vision
  cone + alert mark + alert chirp), hearts, key-gated exit, par-based
  medals and 3-star ratings (escape / efficient route / gem haul).
- **High-contrast explorer's map** that fills in as you go: explored
  corridors glow as warm gold/amber paths over a deep purple-black
  unexplored void, glimpsed cells smoulder dimmer, the hero is a
  glowing green dot with a pulsing ring, the exit is a blinking gold
  star, and the Explored % is big and bold.
- **Timed and counted**: live timer, moves vs par, score, hearts,
  gems, Flare charges, objective tracker, run-progress checklist,
  level records, and the daily seed (same seed, same maze).
- **Synthesized WebAudio sound** — no audio files. Zero external
  references; renders identically offline everywhere.

![Frost Vault key hunt in lantern fog: the golden key beams ahead through the dark, sentry on patrol, teleporter beam crossing the maze](screenshots/02-frost.jpg)
![Abyssal Void 43×31 in lantern fog — the chevron hint path burning across the void toward the EXIT PORTAL](screenshots/03-abyss.jpg)
![Frost Vault escaped — gold medal, 3 stars, 5/7 gems, 262/244 moves, 3,108 points](screenshots/04-victory.jpg)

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

- `index.html` — page structure: HUD (with Flare counter), slim biome
  rail, ⚙ Settings drawer (difficulty/generator/how-to/legend),
  objective bar, explorer's map, records, daily seed.
- `style.css` — the arcane neon layout, slim sidebars, settings modal,
  high-contrast map panel with a big bold Explored %.
- `maze-generators.js` — DFS/Prim/Kruskal generators, braid, BFS
  pathfinding, key/gem/trap/teleporter/sentry placement, self-test.
- `maze-render.js` — biome palettes, dimensional walls with corner
  orbs, hooded hero with golden dash trail, beaming key, the EXIT
  PORTAL anchor (gold-purple vortex rings, floating label, guardian
  statue in a red alert ring), gems, traps, teleporters, sentries
  with vision cones and Flare-frozen ❄ state, ambient motes,
  particles, floating score popups, progressive lantern fog with
  through-fog beacons, Flare pulse rings, chevron hint path, and the
  high-contrast minimap (gold paths on purple-black void, glowing
  green hero dot, blinking gold exit star).
- `maze-game.js` — movement queue, sentry AI, the Flare (light pulse,
  map reveal, 2 s freeze), hearts/scoring, the 4-level campaign,
  medals, 3-star ratings and records, HUD wiring, settings drawer,
  main loop.
- `maze-audio.js` — synthesized sound effects, Flare whoosh included.
- `demo-scenes.js` — reproducible screenshot scenes
  (`?demo=hero|frost|abyss|victory`): real BFS walks through the game
  with lantern fog on (hero scene at the mid-Flare climax, dashing
  toward the EXIT PORTAL), rendered in a browser, never composited.

Verified: 240 generated mazes (4 difficulties × 3 generators × 20)
all fully connected with symmetric walls; JS syntax clean; zero
external references.

## License

MIT — see [LICENSE](LICENSE).
