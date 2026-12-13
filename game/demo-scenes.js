/*
 * LUMEN MAZE — demo-scenes.js
 * Deterministic mid-action scenes for screenshots and judging frames.
 * Open game/index.html?demo=hero | frost | abyss | victory
 * Every scene is a live moment: flare light, frozen sentries, popups,
 * chevron hints and a readable explored map — never an empty frame.
 * v4 staging: actors are spread along the route so hero, dash trail,
 * sentry cones and the portal all read in a single frame.
 */
(function () {
  'use strict';

  var MG = window.MazeGen;

  function key(state, x, y) { return MG.idx(state.grid, x, y); }

  /* Grow the explored set outward from the walked route until it
   * covers targetPct of the maze, so explored corridors read as a
   * real journey rather than a filled rectangle. */
  function exploreTo(state, targetPct, routeCells, seedStr) {
    var grid = state.grid;
    var rng = MG.makeRng(seedStr);
    var target = Math.round((targetPct / 100) * grid.w * grid.h);
    state.explored = new Set();
    var frontier = [];
    routeCells.forEach(function (c) {
      state.explored.add(key(state, c.x, c.y));
      frontier.push(c);
    });
    var guard = 0;
    while (state.explored.size < target && frontier.length && guard++ < 20000) {
      var i = rng.int(frontier.length);
      var cur = frontier[i];
      var open = MG.openNeighbors(grid, cur.x, cur.y);
      var grew = false;
      open.forEach(function (n) {
        var k = key(state, n.x, n.y);
        if (!state.explored.has(k)) {
          state.explored.add(k);
          frontier.push({ x: n.x, y: n.y });
          grew = true;
        }
      });
      if (!grew) frontier.splice(i, 1);
    }
    return state.explored.size;
  }

  function placeHero(state, cell, angle) {
    state.hero.x = cell.x; state.hero.y = cell.y;
    state.hero.px = cell.x; state.hero.py = cell.y;
    state.hero.moving = null;
    if (typeof angle === 'number') state.hero.dirAngle = angle;
  }

  function angleBetween(a, b) { return Math.atan2(b.y - a.y, b.x - a.x); }

  /* Golden dash trail behind the hero along the route just walked. */
  function buildTrail(state, route, heroIndex) {
    var trail = [];
    var from = Math.max(0, heroIndex - 8);
    for (var i = from; i < heroIndex; i++) {
      var a = route[i], b = route[i + 1];
      if (!b) break;
      for (var s = 0; s < 3; s++) {
        var t = s / 3;
        trail.push({
          x: a.x + (b.x - a.x) * t,
          y: a.y + (b.y - a.y) * t,
          alpha: 0.3 + 0.7 * ((i - from + t) / Math.max(1, heroIndex - from))
        });
      }
    }
    state.hero.trail = trail;
  }

  function setSentry(s, cell, angle, opts) {
    s.x = cell.x; s.y = cell.y; s.px = cell.x; s.py = cell.y;
    s.dirAngle = angle;
    s.alert = !!(opts && opts.alert);
    s.frozen = !!(opts && opts.frozen);
    s.frozenUntil = s.frozen ? performance.now() + 3600000 : 0;
    s.path = []; s.patrolTarget = null;
  }

  function fullRoute(state) {
    var toKey = MG.solve(state.grid, state.start.x, state.start.y, state.keyPos.x, state.keyPos.y) || [];
    var toExit = MG.solve(state.grid, state.keyPos.x, state.keyPos.y, state.exit.x, state.exit.y) || [];
    return { toKey: toKey, toExit: toExit, full: toKey.concat(toExit.slice(1)) };
  }

  function finish(api) {
    api.updateHUD();
    api.updateBiomeButtons();
    api.drawNow();
  }

  /* ---------- 01 · HERO — Verdant Ruin dash to the portal ---------- */
  function heroScene(api) {
    var state = api.state;
    state.generator = 'braid';
    api.startLevel(2, 'DEMO-HERO-2026');
    var route = fullRoute(state);
    /* hero mid-dash: portal in frame, room for trail + sentries behind */
    var heroIndex = Math.max(6, route.full.length - 10);
    var heroCell = route.full[heroIndex];
    var nextCell = route.full[heroIndex + 1] || state.exit;

    state.hasKey = true;
    state.traveled = route.full.slice(0, heroIndex + 1);
    exploreTo(state, 54, state.traveled, 'demo-hero-explore');
    placeHero(state, heroCell, angleBetween(heroCell, nextCell));
    buildTrail(state, route.full, heroIndex);

    state.gems.forEach(function (g) { g.taken = true; });
    state.gemsCollected = state.gemsTotal; /* 9/9 */
    state.hearts = 2;
    state.flareCharges = 2;
    state.flare = { active: true, t: 0.4, radiusCells: 9 };
    state.elapsedMs = 96900; /* 1:36.9 */
    state.moves = 187;
    state.par = 168;
    state.score = 1650;
    state.fogOn = true;
    state.hintOn = true;
    api.recomputeHint();

    /* frozen sentry caught mid-flare behind the hero, a second hunting */
    var behind = route.full[Math.max(0, heroIndex - 4)];
    setSentry(state.sentries[0], behind, angleBetween(behind, heroCell), { alert: true, frozen: true });
    var hunter = route.full[Math.max(0, heroIndex - 9)];
    if (state.sentries[1]) setSentry(state.sentries[1], hunter, angleBetween(hunter, heroCell), { alert: true, frozen: false });
    var farSide = route.full[Math.max(0, heroIndex - 16)];
    if (state.sentries[2]) setSentry(state.sentries[2], farSide, angleBetween(farSide, heroCell), { alert: false, frozen: false });

    var popA = route.full[Math.max(0, heroIndex - 1)];
    var popB = route.full[Math.max(0, heroIndex - 5)];
    state.popups = [
      { x: popA.x, y: popA.y, text: '+300', color: '#ff9ad9', t: 0.22 },
      { x: popB.x, y: popB.y, text: '+150', color: '#7df0d4', t: 0.45 }
    ];
    state.particles = [];
    api.burst(heroCell.x, heroCell.y, '#ffe9a8', 10, 2);
    finish(api);
  }

  /* ---------- 02 · FROST — mid-chase in the Frost Vault ---------- */
  function frostScene(api) {
    var state = api.state;
    state.generator = 'prims';
    api.startLevel(1, 'DEMO-FROST-2026');
    var route = fullRoute(state);
    var heroIndex = Math.floor(route.toKey.length * 0.45);
    var heroCell = route.toKey[heroIndex];
    var nextCell = route.toKey[heroIndex + 1] || state.keyPos;

    state.hasKey = false;
    state.traveled = route.toKey.slice(0, heroIndex + 1);
    exploreTo(state, 17, state.traveled, 'demo-frost-explore');
    placeHero(state, heroCell, angleBetween(heroCell, nextCell));
    buildTrail(state, route.toKey, heroIndex);

    state.hearts = 3;
    state.flareCharges = 3;
    state.flare = { active: false, t: 0, radiusCells: 0 };
    state.elapsedMs = 48200; /* 0:48.2 */
    state.moves = heroIndex + 16;
    state.score = 450;
    state.fogOn = true;
    state.hintOn = true;
    api.recomputeHint();

    /* two gems banked, the latest still popping */
    state.gems.forEach(function (g, i) { g.taken = i < 2; });
    state.gemsCollected = 2;
    state.popups = [{ x: heroCell.x, y: heroCell.y, text: '+150', color: '#7df0d4', t: 0.3 }];

    /* sentry cone sweeping in from behind */
    var behind = route.toKey[Math.max(0, heroIndex - 3)];
    setSentry(state.sentries[0], behind, angleBetween(behind, heroCell), { alert: true, frozen: false });
    if (state.sentries[1]) {
      var farSide = route.toKey[Math.min(route.toKey.length - 1, heroIndex + 8)];
      setSentry(state.sentries[1], farSide, angleBetween(farSide, heroCell), { alert: false, frozen: false });
    }

    /* teleporter beam just ahead, spike trap sparking beside the route */
    var ahead = route.toKey[Math.min(route.toKey.length - 1, heroIndex + 2)];
    if (state.teleporters[0]) { state.teleporters[0].ax = ahead.x; state.teleporters[0].ay = ahead.y; }
    var trapCell = route.toKey[Math.min(route.toKey.length - 1, heroIndex + 1)];
    if (state.traps[0]) { state.traps[0].x = trapCell.x; state.traps[0].y = trapCell.y; state.traps[0].spark = 1; }
    state.particles = [];
    api.burst(trapCell.x, trapCell.y, '#ffe27a', 8, 2);
    finish(api);
  }

  /* ---------- 03 · ABYSS — bright mid-flare action at 43×31 ---------- */
  function abyssScene(api) {
    var state = api.state;
    state.generator = 'braid';
    api.startLevel(3, 'DEMO-ABYSS-2026');
    var route = fullRoute(state);
    var heroIndex = Math.floor(route.toKey.length * 0.5);
    var heroCell = route.toKey[heroIndex];
    var nextCell = route.toKey[heroIndex + 1] || state.keyPos;

    state.hasKey = false; /* key beam still shines across the maze */
    state.traveled = route.toKey.slice(0, heroIndex + 1);
    exploreTo(state, 35, state.traveled, 'demo-abyss-explore');
    placeHero(state, heroCell, angleBetween(heroCell, nextCell));
    buildTrail(state, route.toKey, heroIndex);

    state.hearts = 3;
    state.flareCharges = 2;
    state.flare = { active: true, t: 0.35, radiusCells: 11 }; /* wide lit radius */
    state.elapsedMs = 72400; /* 1:12.4 */
    state.moves = heroIndex + 24;
    state.score = 650;
    state.fogOn = true;
    state.hintOn = true;
    api.recomputeHint();

    /* four gems banked, one waiting just ahead, +300 still rising */
    state.gems.forEach(function (g, i) { g.taken = i < 4; });
    state.gemsCollected = 4;
    var gemAhead = route.toKey[Math.min(route.toKey.length - 1, heroIndex + 3)];
    var spare = state.gems.find(function (g) { return !g.taken; });
    if (spare) { spare.x = gemAhead.x; spare.y = gemAhead.y; spare.value = 300; }
    state.popups = [
      { x: heroCell.x, y: heroCell.y, text: '+300', color: '#ff9ad9', t: 0.26 },
      { x: route.toKey[Math.max(0, heroIndex - 5)].x, y: route.toKey[Math.max(0, heroIndex - 5)].y, text: '+150', color: '#7df0d4', t: 0.5 }
    ];

    /* two sentries in the flare light: one frozen, one hunting */
    var behind = route.toKey[Math.max(0, heroIndex - 2)];
    setSentry(state.sentries[0], behind, angleBetween(behind, heroCell), { alert: true, frozen: true });
    var ahead = route.toKey[Math.min(route.toKey.length - 1, heroIndex + 3)];
    if (state.sentries[1]) setSentry(state.sentries[1], ahead, angleBetween(ahead, heroCell), { alert: true, frozen: false });
    if (state.sentries[2]) {
      var flank = route.toKey[Math.max(0, heroIndex - 8)];
      setSentry(state.sentries[2], flank, angleBetween(flank, heroCell), { alert: false, frozen: false });
    }

    /* a trap sparking at the edge of the light */
    var trapCell = route.toKey[Math.min(route.toKey.length - 1, heroIndex + 6)];
    if (state.traps[0]) { state.traps[0].x = trapCell.x; state.traps[0].y = trapCell.y; state.traps[0].spark = 1; }
    state.particles = [];
    api.burst(heroCell.x, heroCell.y, '#ffe9a8', 12, 2.4);
    finish(api);
  }

  /* ---------- 04 · VICTORY — Level Complete card ---------- */
  function victoryScene(api) {
    var state = api.state;
    state.generator = 'prims';
    api.startLevel(1, 'DEMO-VICTORY-2026');
    var route = fullRoute(state);

    state.hasKey = true;
    state.traveled = route.full;
    exploreTo(state, 68, state.traveled, 'demo-victory-explore');
    placeHero(state, state.exit, -Math.PI / 2);
    buildTrail(state, route.full, route.full.length - 1);

    state.gems.forEach(function (g, i) { g.taken = i < 5; });
    state.gemsCollected = 5; /* 5/7 */
    state.hearts = 3;
    state.flareCharges = 1;
    state.flare = { active: false, t: 0, radiusCells: 0 };
    state.elapsedMs = 161600; /* 2:41.6 */
    state.moves = 262;
    state.par = 244;
    state.score = 3108;
    state.fogOn = true;
    state.hintOn = false;
    state.hintPath = null;
    state.won = true;
    state.popups = [{ x: state.exit.x, y: state.exit.y, text: 'ESCAPED!', color: '#ffd75e', t: 0.3 }];
    state.particles = [];
    api.burst(state.exit.x, state.exit.y, '#ffd75e', 22, 3);
    api.updateHUD();
    api.updateBiomeButtons();
    api.showVictory({
      title: 'Level Complete!',
      medal: 'Gold', stars: 3,
      gems: 5, gemsTotal: 7,
      moves: 262, par: 244, score: 3108,
      timeMs: 161600,
      efficiency: 244 / 262,
      gemRatio: 5 / 7,
      bonus: 2102
    });
    api.drawNow();
  }

  var SCENES = {
    hero: heroScene, '01': heroScene,
    frost: frostScene, '02': frostScene,
    abyss: abyssScene, '03': abyssScene,
    victory: victoryScene, '04': victoryScene
  };

  window.DemoScenes = {
    apply: function (name, api) {
      var fn = SCENES[String(name || '').toLowerCase()];
      if (fn) fn(api);
      return !!fn;
    },
    names: ['hero', 'frost', 'abyss', 'victory']
  };
})();
