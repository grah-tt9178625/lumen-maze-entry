// LUMEN MAZE — deterministic demo scenes for screenshots.
// Each scene rebuilds a level from a fixed seed, stages the hero,
// hazards, fog and HUD numbers, then freezes the clock so a headless
// browser captures the exact same frame every time.
// Open game/index.html?scene=hero (or frost, abyss, victory).
(function (global) {
  'use strict';

  const Gen = global.LumenGen;
  const Game = global.LumenGame;

  function cellKey(x, y) { return x + ',' + y; }

  function routeThrough(state, waypoints) {
    let route = [];
    for (let i = 0; i < waypoints.length - 1; i++) {
      const leg = Gen.computeBreadthFirstPath(
        state.maze, waypoints[i].x, waypoints[i].y, waypoints[i + 1].x, waypoints[i + 1].y);
      if (!leg) continue;
      route = route.concat(i === 0 ? leg : leg.slice(1));
    }
    return route;
  }

  function directionBetween(from, to) {
    const index = Gen.DIRECTIONS.findIndex(function (d) {
      return from.x + d.dx === to.x && from.y + d.dy === to.y;
    });
    return index >= 0 ? index : 1;
  }

  function placeHeroAlongRoute(state, route, heroIndex) {
    const hero = state.hero;
    const spot = route[heroIndex];
    hero.x = spot.x; hero.y = spot.y;
    hero.px = spot.x; hero.py = spot.y;
    hero.fromX = spot.x; hero.fromY = spot.y;
    hero.toX = spot.x; hero.toY = spot.y;
    hero.moving = false;
    hero.dir = heroIndex > 0 ? directionBetween(route[heroIndex - 1], spot) : 1;
    state.trailPath = route.slice(0, heroIndex + 1);
    state.traveledSet = new Set(state.trailPath.map(function (c) { return cellKey(c.x, c.y); }));
    hero.trail = state.trailPath.slice(-9).map(function (c) { return { x: c.x, y: c.y }; });
    state.autoPath = [];
  }

  // Fill the explorer map to a target fraction: the walked route first,
  // then a breadth-first bloom from the entrance.
  function fillExploredTo(state, fraction, extraSpots) {
    const total = state.maze.cols * state.maze.rows;
    const target = Math.round(fraction * total);
    state.explored = new Set(state.trailPath.map(function (c) { return cellKey(c.x, c.y); }));
    (extraSpots || []).forEach(function (spot) {
      Game.markExploredAround(spot.x, spot.y, spot.radius || 2);
    });
    const ordered = [];
    for (let y = 0; y < state.maze.rows; y++) {
      for (let x = 0; x < state.maze.cols; x++) {
        ordered.push({ x: x, y: y, dist: state.distFromStart[y][x] });
      }
    }
    ordered.sort(function (a, b) { return a.dist - b.dist || a.y - b.y || a.x - b.x; });
    for (let i = 0; i < ordered.length && state.explored.size < target; i++) {
      state.explored.add(cellKey(ordered[i].x, ordered[i].y));
    }
  }

  function occupiedCells(state) {
    const taken = new Set();
    taken.add(cellKey(state.hero.x, state.hero.y));
    taken.add(cellKey(state.key.x, state.key.y));
    taken.add(cellKey(state.exit.x, state.exit.y));
    state.gems.forEach(function (gem) { taken.add(cellKey(gem.x, gem.y)); });
    state.traps.forEach(function (trap) { taken.add(cellKey(trap.x, trap.y)); });
    state.teleporters.forEach(function (pair) {
      taken.add(cellKey(pair.ax, pair.ay));
      taken.add(cellKey(pair.bx, pair.by));
    });
    state.sentries.forEach(function (sentry) { taken.add(cellKey(sentry.x, sentry.y)); });
    return taken;
  }

  // Nearest staging cell to the hero: breadth-first distance in range,
  // ties broken by straight-line closeness so staged hazards sit in
  // the lantern light instead of around a far corner.
  function findCellNearHero(state, minDist, maxDist, taken) {
    const options = Gen.collectCellsByDistance(state.maze, state.hero.x, state.hero.y, minDist, maxDist)
      .filter(function (spot) { return !taken.has(cellKey(spot.x, spot.y)); });
    options.sort(function (a, b) {
      const manA = Math.abs(a.x - state.hero.x) + Math.abs(a.y - state.hero.y);
      const manB = Math.abs(b.x - state.hero.x) + Math.abs(b.y - state.hero.y);
      return manA - manB || a.dist - b.dist;
    });
    return options.length ? options[0] : null;
  }

  function stageSentryNearHero(state, sentry, distance, frozen, alert) {
    const taken = occupiedCells(state);
    taken.delete(cellKey(sentry.x, sentry.y));
    const spot = findCellNearHero(state, distance, distance + 1, taken);
    if (!spot) return;
    sentry.x = spot.x; sentry.y = spot.y;
    sentry.px = spot.x; sentry.py = spot.y;
    sentry.fromX = spot.x; sentry.fromY = spot.y;
    sentry.toX = spot.x; sentry.toY = spot.y;
    sentry.moving = false;
    sentry.frozen = frozen;
    sentry.alert = alert;
    const dx = state.hero.x - spot.x;
    const dy = state.hero.y - spot.y;
    sentry.dir = Math.abs(dx) >= Math.abs(dy) ? (dx >= 0 ? 1 : 3) : (dy >= 0 ? 2 : 0);
  }

  function takeGems(state, count) {
    state.gems.forEach(function (gem, index) { gem.taken = index < count; });
    state.gemsGot = Math.min(count, state.gems.length);
  }

  function queuePopup(state, x, y, text, color, ageMs) {
    state.popups.push({ x: x, y: y, text: text, color: color, bornMs: 0, ageMs: ageMs });
  }

  function freezeScene(state, clockMs, elapsedMs) {
    Game.setDemoClock(clockMs, elapsedMs);
    state.popups.forEach(function (popup) { popup.bornMs = clockMs - popup.ageMs; });
    Game.refreshHud();
    Game.renderFrame();
  }

  // 01-hero: Verdant Ruin endgame — key held, flare freezing a sentry,
  // golden trail and chevrons guiding the hero to the EXIT PORTAL.
  function stageHeroScene() {
    Game.startLevel(2, { seed: 2026121303, generatorKey: 'braid', difficulty: 'normal' });
    const state = Game.getState();
    const route = routeThrough(state, [state.start, state.key, state.exit]);
    const heroIndex = Math.max(4, route.length - 9);
    placeHeroAlongRoute(state, route, heroIndex);
    state.key.taken = true;
    state.hasKey = true;
    takeGems(state, state.gemsTotal);
    state.moves = 187;
    state.displayPar = 168;
    state.score = 1650;
    state.hearts = 2;
    state.flares = 2;
    state.fogOn = true;
    state.flareX = state.hero.x;
    state.flareY = state.hero.y;
    state.flareUntil = 43500;
    state.freezeUntil = 43500;
    state.flareActive = true;
    state.sentries.forEach(function (sentry) { sentry.frozen = true; });
    if (state.sentries.length) stageSentryNearHero(state, state.sentries[0], 2, true, false);
    state.hintPath = Game.computeHintPath();
    state.hintUntil = 999999;
    queuePopup(state, state.hero.x, state.hero.y, '+300', '#ff9ae2', 320);
    const behind = route[Math.max(0, heroIndex - 2)];
    queuePopup(state, behind.x, behind.y, '+150', '#ffd970', 680);
    fillExploredTo(state, 0.54, [
      { x: state.hero.x, y: state.hero.y, radius: 3 },
      { x: state.exit.x, y: state.exit.y, radius: 2 }
    ]);
    freezeScene(state, 42000, 96900);
  }

  // 02-frost: Frost Vault key hunt — beaming key ahead, teleporter
  // beam, raised spikes and a sentry's red eye close behind.
  function stageFrostScene() {
    Game.startLevel(1, { seed: 2026121302, generatorKey: 'prims', difficulty: 'normal' });
    const state = Game.getState();
    const route = routeThrough(state, [state.start, state.key]);
    const heroIndex = Math.max(4, route.length - 4);
    placeHeroAlongRoute(state, route, heroIndex);
    state.hasKey = false;
    state.key.taken = false;
    takeGems(state, 2);
    state.moves = 54;
    state.score = 300;
    state.hearts = 3;
    state.flares = 3;
    state.fogOn = true;
    state.hintPath = null;
    if (state.sentries.length) stageSentryNearHero(state, state.sentries[0], 2, false, true);
    const taken = occupiedCells(state);
    if (state.teleporters.length) {
      const padSpot = findCellNearHero(state, 3, 3, taken);
      if (padSpot) {
        state.teleporters[0].ax = padSpot.x;
        state.teleporters[0].ay = padSpot.y;
        taken.add(cellKey(padSpot.x, padSpot.y));
      }
    }
    if (state.traps.length) {
      const trapSpot = findCellNearHero(state, 2, 3, taken);
      if (trapSpot) {
        state.traps[0].x = trapSpot.x;
        state.traps[0].y = trapSpot.y;
        state.traps[0].phase = 'up';
        state.traps[0].phaseT = 0.6;
        taken.add(cellKey(trapSpot.x, trapSpot.y));
      }
    }
    if (state.traps.length > 1) {
      const warnSpot = findCellNearHero(state, 3, 4, taken);
      if (warnSpot) {
        state.traps[1].x = warnSpot.x;
        state.traps[1].y = warnSpot.y;
        state.traps[1].phase = 'warn';
        state.traps[1].phaseT = 0.5;
      }
    }
    queuePopup(state, state.hero.x, state.hero.y, '+150', '#ffd970', 350);
    fillExploredTo(state, 0.17, [
      { x: state.hero.x, y: state.hero.y, radius: 3 },
      { x: state.key.x, y: state.key.y, radius: 1 }
    ]);
    freezeScene(state, 26000, 42500);
  }

  // 03-abyss: the full 43x31 Abyssal Void, hint chevrons winding
  // through lantern fog toward the key.
  function stageAbyssScene() {
    Game.startLevel(3, { seed: 2026121304, generatorKey: 'backtracker', difficulty: 'normal' });
    const state = Game.getState();
    const route = routeThrough(state, [state.start, state.key]);
    const heroIndex = Math.max(6, Math.floor(route.length * 0.45));
    placeHeroAlongRoute(state, route, heroIndex);
    state.hasKey = false;
    state.key.taken = false;
    takeGems(state, 4);
    state.moves = 214;
    state.score = 750;
    state.hearts = 3;
    state.flares = 2;
    state.fogOn = true;
    state.hintPath = Game.computeHintPath();
    state.hintUntil = 999999;
    if (state.sentries.length) stageSentryNearHero(state, state.sentries[0], 4, false, false);
    queuePopup(state, state.hero.x, state.hero.y, '+150', '#ffd970', 520);
    fillExploredTo(state, 0.28, [
      { x: state.hero.x, y: state.hero.y, radius: 3 }
    ]);
    freezeScene(state, 61000, 168300);
  }

  // 04-victory: the Level Complete card — gold medal, three stars,
  // route-efficiency and gem-haul bars over the cleared maze.
  function stageVictoryScene() {
    Game.startLevel(1, { seed: 2026121305, generatorKey: 'prims', difficulty: 'normal' });
    const state = Game.getState();
    const route = routeThrough(state, [state.start, state.key, state.exit]);
    placeHeroAlongRoute(state, route, route.length - 1);
    state.key.taken = true;
    state.hasKey = true;
    takeGems(state, 5);
    state.moves = 262;
    state.par = 244;
    state.displayPar = 244;
    state.score = 3108;
    state.hearts = 3;
    state.flares = 1;
    state.fogOn = true;
    state.hintPath = null;
    state.victory = {
      stars: 3,
      medal: { emoji: '🥇', label: 'Gold Medal' },
      timeBonus: 412,
      moveBonus: 392,
      efficiency: 93,
      gemHaul: 71
    };
    fillExploredTo(state, 0.68, [
      { x: state.exit.x, y: state.exit.y, radius: 3 },
      { x: state.key.x, y: state.key.y, radius: 2 }
    ]);
    Game.setDemoClock(88000, 192400);
    const card = document.getElementById('endCard');
    if (card) card.classList.add('instant');
    Game.finishLevelForDemo();
  }

  const SCENES = {
    hero: stageHeroScene,
    frost: stageFrostScene,
    abyss: stageAbyssScene,
    victory: stageVictoryScene
  };

  function applyScene(name) {
    const stage = SCENES[name] || stageHeroScene;
    stage();
  }

  global.LumenDemo = {
    applyScene: applyScene,
    sceneNames: Object.keys(SCENES)
  };
})(typeof window !== 'undefined' ? window : globalThis);
