// LUMEN MAZE — deterministic demo scenes for screenshots.
// Open game/index.html?demo=hero (or frost / abyss / victory) and the game
// stages a fixed, reproducible moment: same seed, same maze, same HUD
// numbers, game time held still. These scenes exist so the four entry
// screenshots are real renders of this code at its most complete — fog on,
// key held, a sentry frozen mid-flare, the victory card up.

(function (global) {
  'use strict';

  function routePath(s) {
    var legA = MazeGen.findPath(s.maze, s.start.x, s.start.y, s.keyPos.x, s.keyPos.y) || [];
    var legB = MazeGen.findPath(s.maze, s.keyPos.x, s.keyPos.y, s.exit.x, s.exit.y) || [];
    return legA.concat(legB.slice(1));
  }

  function placeAlongRoute(s, route, index) {
    var idx = Math.max(0, Math.min(route.length - 1, index));
    var cell = route[idx];
    var p = s.player;
    p.x = cell.x; p.y = cell.y;
    p.px = cell.x; p.py = cell.y;
    p.tx = cell.x; p.ty = cell.y;
    p.moving = false;
    p.trail = route.slice(0, idx + 1).map(function (c) { return { x: c.x, y: c.y }; });
    var next = route[Math.min(route.length - 1, idx + 1)];
    if (next && (next.x !== cell.x || next.y !== cell.y)) {
      p.facing = Math.atan2(next.y - cell.y, next.x - cell.x);
    }
    return idx;
  }

  // Reveal the nearest cells to the start until the explored share matches
  // the target, so the Explorer's Map reads the staged percentage. Scene
  // setups then add their trail and landmark reveals on top, so the base
  // targets below sit a little under the percentages the shots advertise.
  function revealToPercent(s, pct) {
    var dist = MazeGen.distancesFrom(s.maze, s.start.x, s.start.y);
    var cells = [];
    for (var y = 0; y < s.rows; y++) {
      for (var x = 0; x < s.cols; x++) {
        cells.push({ x: x, y: y, d: dist[y * s.cols + x] });
      }
    }
    cells.sort(function (a, b) { return a.d - b.d; });
    var target = Math.round((cells.length * pct) / 100);
    for (var i = 0; i < s.explored.length; i++) s.explored[i] = 0;
    for (var k = 0; k < target && k < cells.length; k++) {
      s.explored[cells[k].y * s.cols + cells[k].x] = 1;
    }
  }

  function revealCells(s, cells) {
    for (var i = 0; i < cells.length; i++) {
      s.explored[cells[i].y * s.cols + cells[i].x] = 1;
    }
  }

  function takeGems(s, count) {
    var dist = MazeGen.distancesFrom(s.maze, s.start.x, s.start.y);
    var sorted = s.gems.slice().sort(function (a, b) {
      return dist[a.y * s.cols + a.x] - dist[b.y * s.cols + b.x];
    });
    s.gemsCollected = 0;
    for (var i = 0; i < s.gems.length; i++) s.gems[i].taken = false;
    for (var k = 0; k < Math.min(count, sorted.length); k++) {
      sorted[k].taken = true;
      s.gemsCollected++;
    }
    return sorted;
  }

  function forceTrapPhase(s, trap, wanted) {
    // Solve (elapsed + phase) % cycle == mid-point of the wanted band.
    var mid = wanted === 'up' ? 2.0 : wanted === 'warn' ? 1.4 : 0.6;
    var e = s.elapsed % MazeRender.TRAP_CYCLE;
    trap.phase = (mid - e + MazeRender.TRAP_CYCLE) % MazeRender.TRAP_CYCLE;
  }

  function placeSentryOnRoute(s, sentry, route, index, facingCell) {
    var cell = route[Math.max(0, Math.min(route.length - 1, index))];
    sentry.x = cell.x; sentry.y = cell.y;
    sentry.px = cell.x; sentry.py = cell.y;
    sentry.path = [];
    sentry.pathIndex = 0;
    if (facingCell) {
      sentry.facing = Math.atan2(facingCell.y - cell.y, facingCell.x - cell.x);
    }
    return cell;
  }

  var demoPopups = [];

  function stagePopups(list) {
    demoPopups = list;
    refreshPopups();
  }

  function refreshPopups() {
    var s = LumenMaze.getState();
    if (!s || !s.demoMode) return;
    var now = performance.now() / 1000;
    s.popups = demoPopups.map(function (p) {
      return { x: p.x, y: p.y, text: p.text, color: p.color, bornAt: now - 0.25 };
    });
  }

  function finish(s) {
    s.demoMode = true;
    s.fogOn = true;
    s.paused = false;
    LumenMaze.updateHud(true);
  }

  // 01-hero: Verdant Ruin, key held, golden dash to the EXIT PORTAL, a
  // sentry frozen mid-flare, chevron path lit, map about half explored.
  function setupHero() {
    var s = LumenMaze.startLevel(2, 20261213, {});
    var route = routePath(s);
    var idx = placeAlongRoute(s, route, route.length - 9);
    s.keyHeld = true;
    s.elapsed = 96.9;
    s.moves = 187;
    s.par = 168;
    s.score = 1650;
    s.hearts = 2;
    s.flares = 2;
    takeGems(s, 9);
    revealToPercent(s, 35);
    revealCells(s, s.player.trail);
    LumenMaze.revealAround(s, s.exit.x, s.exit.y, 2);
    LumenMaze.revealAround(s, s.player.x, s.player.y, 2.6);
    s.hintPath = MazeGen.findPath(s.maze, s.player.x, s.player.y, s.exit.x, s.exit.y);
    s.hintUntil = s.elapsed + 60;
    s.flareUntil = s.elapsed + 1.6;
    s.freezeUntil = s.elapsed + 2;
    s.dashUntil = s.elapsed + 5;
    if (s.sentries.length > 0) {
      var sentry = s.sentries[0];
      placeSentryOnRoute(s, sentry, route, idx - 3, s.player);
      sentry.frozen = true;
      sentry.demoFrozen = true;
      sentry.alert = true;
      LumenMaze.revealAround(s, sentry.x, sentry.y, 1.5);
    }
    if (s.sentries.length > 1) {
      placeSentryOnRoute(s, s.sentries[1], route, Math.floor(route.length * 0.45), route[Math.floor(route.length * 0.5)]);
    }
    // Both score popups sit in the flare-lit stretch of the dash so they
    // read clearly: the grand gem just scooped, a small one a few steps back.
    var backCell = route[Math.max(0, idx - 6)];
    var pops = [
      { x: s.player.x, y: s.player.y, text: '+300', color: '#ff7ad9' },
      { x: backCell.x, y: backCell.y, text: '+150', color: '#54e0ff' }
    ];
    finish(s);
    stagePopups(pops);
    return s;
  }

  // 02-frost: Frost Vault key hunt — lantern glow in the fog, the key
  // beaming across the maze, a teleporter lit, traps armed, a sentry close.
  function setupFrost() {
    var s = LumenMaze.startLevel(1, 20261214, {});
    var legA = MazeGen.findPath(s.maze, s.start.x, s.start.y, s.keyPos.x, s.keyPos.y) || [];
    var idx = placeAlongRoute(s, legA, Math.floor(legA.length * 0.38));
    s.keyHeld = false;
    s.elapsed = 47.3;
    s.moves = 58;
    s.score = 300;
    s.hearts = 3;
    s.flares = 3;
    takeGems(s, 2);
    revealToPercent(s, 6);
    revealCells(s, s.player.trail);
    LumenMaze.revealAround(s, s.keyPos.x, s.keyPos.y, 2);
    LumenMaze.revealAround(s, s.player.x, s.player.y, 2.6);
    if (s.teleporters.length > 0) {
      LumenMaze.revealAround(s, s.teleporters[0].ax, s.teleporters[0].ay, 1.6);
      LumenMaze.revealAround(s, s.teleporters[0].bx, s.teleporters[0].by, 1.6);
    }
    if (s.traps.length > 0) {
      forceTrapPhase(s, s.traps[0], 'up');
      LumenMaze.revealAround(s, s.traps[0].x, s.traps[0].y, 1.6);
    }
    if (s.traps.length > 1) {
      forceTrapPhase(s, s.traps[1], 'warn');
      LumenMaze.revealAround(s, s.traps[1].x, s.traps[1].y, 1.6);
    }
    if (s.sentries.length > 0) {
      var sentry = s.sentries[0];
      placeSentryOnRoute(s, sentry, legA, idx + 3, s.player);
      sentry.alert = true;
      sentry.frozen = false;
      LumenMaze.revealAround(s, sentry.x, sentry.y, 1.5);
    }
    finish(s);
    stagePopups([{ x: s.player.x, y: s.player.y, text: '+150', color: '#54e0ff' }]);
    return s;
  }

  // 03-abyss: the full 43×31 Abyssal Void, hint chevrons threading the fog.
  function setupAbyss() {
    var s = LumenMaze.startLevel(3, 20261215, {});
    var legA = MazeGen.findPath(s.maze, s.start.x, s.start.y, s.keyPos.x, s.keyPos.y) || [];
    placeAlongRoute(s, legA, Math.floor(legA.length * 0.2));
    s.keyHeld = false;
    s.elapsed = 72.4;
    s.moves = 96;
    s.score = 600;
    s.hearts = 3;
    s.flares = 3;
    takeGems(s, 3);
    s.hintPath = MazeGen.findPath(s.maze, s.player.x, s.player.y, s.keyPos.x, s.keyPos.y);
    s.hintUntil = s.elapsed + 60;
    revealToPercent(s, 5);
    revealCells(s, s.player.trail);
    if (s.hintPath) revealCells(s, s.hintPath);
    LumenMaze.revealAround(s, s.player.x, s.player.y, 2.6);
    LumenMaze.revealAround(s, s.keyPos.x, s.keyPos.y, 1.6);
    if (s.sentries.length > 0) {
      placeSentryOnRoute(s, s.sentries[0], legA, Math.floor(legA.length * 0.55), legA[Math.floor(legA.length * 0.6)]);
      LumenMaze.revealAround(s, s.sentries[0].x, s.sentries[0].y, 1.5);
    }
    finish(s);
    stagePopups([]);
    return s;
  }

  // 04-victory: Level Complete — gold medal, three stars, the run tallied.
  function setupVictory() {
    var s = LumenMaze.startLevel(1, 20261216, {});
    var route = routePath(s);
    placeAlongRoute(s, route, route.length - 1);
    s.keyHeld = true;
    s.won = true;
    s.elapsed = 184.6;
    s.moves = 262;
    s.par = 244;
    s.score = 3108;
    s.hearts = 3;
    s.flares = 1;
    takeGems(s, 5);
    revealToPercent(s, 64);
    revealCells(s, s.player.trail);
    LumenMaze.revealAround(s, s.exit.x, s.exit.y, 2.6);
    s.victory = {
      medal: LumenMaze.medalFor(244 / 262),
      stars: 3,
      gems: 5,
      gemsTotal: 7,
      moves: 262,
      par: 244,
      score: 3108,
      time: 184.6,
      efficiency: 244 / 262,
      gemHaul: 5 / 7
    };
    finish(s);
    LumenMaze.showVictoryCard(s.victory);
    stagePopups([]);
    return s;
  }

  var SCENES = {
    hero: setupHero,
    frost: setupFrost,
    abyss: setupAbyss,
    victory: setupVictory
  };

  function initDemo() {
    var params = new URLSearchParams(global.location.search);
    var name = params.get('demo') || params.get('shot');
    if (!name || !SCENES[name]) return;
    SCENES[name]();
    global.setInterval(refreshPopups, 600);
    document.title = 'LUMEN MAZE — demo: ' + name;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initDemo);
  } else {
    initDemo();
  }

  global.LumenDemo = { SCENES: SCENES, initDemo: initDemo };
})(typeof window !== 'undefined' ? window : globalThis);
