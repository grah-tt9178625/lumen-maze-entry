/*
 * LUMEN MAZE — maze-game.js
 * Game state, the 4-level campaign, sentry AI, traps, teleporters,
 * flares, scoring, HUD wiring, records and the render loop.
 * Rendering lives in maze-render.js; generation in maze-generators.js.
 */
(function () {
  'use strict';

  var MG = window.MazeGen;
  var MR = window.MazeRender;
  var MA = window.MazeAudio;

  var LEVELS = [
    { biome: 'ember',   w: 21, h: 15, gems: 5, sentries: 2, traps: 3, teleporters: 1 },
    { biome: 'frost',   w: 27, h: 19, gems: 7, sentries: 3, traps: 5, teleporters: 1 },
    { biome: 'verdant', w: 33, h: 23, gems: 9, sentries: 4, traps: 7, teleporters: 2 },
    { biome: 'abyss',   w: 43, h: 31, gems: 9, sentries: 5, traps: 9, teleporters: 2 }
  ];

  var DIR_ANGLE = { N: -Math.PI / 2, E: 0, S: Math.PI / 2, W: Math.PI };
  var KEY_DIR = {
    ArrowUp: 'N', KeyW: 'N', ArrowRight: 'E', KeyD: 'E',
    ArrowDown: 'S', KeyS: 'S', ArrowLeft: 'W', KeyA: 'W'
  };

  function $(id) { return document.getElementById(id); }
  function dailySeed() {
    var d = new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return 'DAILY-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate());
  }
  function formatTime(ms) {
    var total = Math.max(0, ms) / 1000;
    var m = Math.floor(total / 60);
    var s = total - m * 60;
    return m + ':' + (s < 10 ? '0' : '') + s.toFixed(1);
  }

  /* ---------------- records (localStorage) ---------------- */
  var RECORD_KEY = 'lumen-maze-records-v4';
  function loadRecords() {
    try { return JSON.parse(localStorage.getItem(RECORD_KEY) || '{}'); } catch (e) { return {}; }
  }
  function saveRecord(levelIndex, rec) {
    var all = loadRecords();
    var prev = all[levelIndex];
    if (!prev || rec.score > prev.score) all[levelIndex] = rec;
    try { localStorage.setItem(RECORD_KEY, JSON.stringify(all)); } catch (e) { /* private mode */ }
    return all;
  }

  /* ---------------- state ---------------- */
  var state = {
    levelIndex: 0, biome: 'ember', grid: null,
    start: { x: 0, y: 0 }, exit: { x: 0, y: 0 }, keyPos: null, guardian: null,
    hero: { x: 0, y: 0, px: 0, py: 0, dirAngle: 0, trail: [], moving: null },
    sentries: [], gems: [], traps: [], teleporters: [],
    explored: new Set(), traveled: [], hintPath: null,
    hasKey: false, hearts: 3, flareCharges: 3,
    flare: { active: false, t: 0, radiusCells: 0 },
    moves: 0, par: 100, score: 0, elapsedMs: 0,
    fogOn: true, hintOn: false, paused: false, won: false, lost: false,
    popups: [], particles: [], motes: [],
    invulnUntil: 0, now: 0, demoMode: false,
    difficulty: 'normal', generator: 'backtracker', seed: dailySeed(),
    gemsTotal: 0, gemsCollected: 0, initialPathLen: 1
  };

  var heldDir = null;
  var lastFrame = 0;
  var canvas, ctx, miniCanvas, miniCtx;

  /* ---------------- level setup ---------------- */
  function startLevel(levelIndex, seed) {
    var lvl = LEVELS[levelIndex];
    state.levelIndex = levelIndex;
    state.biome = lvl.biome;
    state.seed = seed || state.seed || dailySeed();
    var grid = MG.generate(lvl.w, lvl.h, state.generator, state.seed + '-L' + (levelIndex + 1));
    state.grid = grid;
    var rng = MG.makeRng(state.seed + '-place-L' + (levelIndex + 1));

    state.start = { x: 0, y: lvl.h - 1 };
    var far = MG.farthestCell(grid, state.start.x, state.start.y);
    state.exit = { x: far.x, y: far.y };
    /* guardian stands on an open neighbor of the exit (or the exit cell edge) */
    var exitNeighbors = MG.openNeighbors(grid, state.exit.x, state.exit.y);
    state.guardian = exitNeighbors.length ? { x: exitNeighbors[0].x, y: exitNeighbors[0].y } : { x: state.exit.x, y: state.exit.y };

    var dist = MG.distanceMap(grid, state.start.x, state.start.y);
    var maxDist = far.dist;
    /* key: a far cell, but not the exit — roughly 55–75% of the way out */
    var keyCandidates = [];
    for (var y = 0; y < grid.h; y++) for (var x = 0; x < grid.w; x++) {
      var d = dist[MG.idx(grid, x, y)];
      if (d >= maxDist * 0.5 && d <= maxDist * 0.85 && !(x === state.exit.x && y === state.exit.y)) {
        keyCandidates.push({ x: x, y: y });
      }
    }
    state.keyPos = keyCandidates.length ? rng.pick(keyCandidates) : { x: state.exit.x, y: state.exit.y };

    var avoid = [state.start, state.exit, state.keyPos, state.guardian];
    var gemCells = MG.pickSpreadCells(grid, rng, lvl.gems, avoid, 4, state.start);
    state.gems = gemCells.map(function (c, i) {
      return { x: c.x, y: c.y, value: (i % 3 === 2) ? 300 : 150, taken: false };
    });
    state.gemsTotal = state.gems.length;
    state.gemsCollected = 0;

    var sentryCells = MG.pickSpreadCells(grid, rng, lvl.sentries, avoid.concat(gemCells), 8, state.start);
    state.sentries = sentryCells.map(function (c, i) { return makeSentry(c.x, c.y, i); });

    var trapCells = MG.pickSpreadCells(grid, rng, lvl.traps, avoid.concat(gemCells, sentryCells), 5, state.start);
    state.traps = trapCells.map(function (c) { return { x: c.x, y: c.y, spark: 0, cooldownUntil: 0 }; });

    state.teleporters = [];
    var tpAvoid = avoid.concat(gemCells, sentryCells, trapCells);
    for (var t = 0; t < lvl.teleporters; t++) {
      var pair = MG.pickSpreadCells(grid, rng, 2, tpAvoid, 6, state.start);
      if (pair.length === 2) {
        state.teleporters.push({ ax: pair[0].x, ay: pair[0].y, bx: pair[1].x, by: pair[1].y, lastUse: 0 });
        tpAvoid = tpAvoid.concat(pair);
      }
    }

    /* par from the true key route */
    var toKey = MG.solve(grid, state.start.x, state.start.y, state.keyPos.x, state.keyPos.y) || [];
    var toExit = MG.solve(grid, state.keyPos.x, state.keyPos.y, state.exit.x, state.exit.y) || [];
    state.par = Math.max(60, Math.round((toKey.length + toExit.length) * 1.25));
    state.initialPathLen = Math.max(1, toKey.length + toExit.length);

    state.hero = { x: state.start.x, y: state.start.y, px: state.start.x, py: state.start.y, dirAngle: 0, trail: [], moving: null };
    state.explored = new Set();
    state.traveled = [{ x: state.start.x, y: state.start.y }];
    state.hasKey = false;
    state.hearts = 3;
    state.flareCharges = 3;
    state.flare = { active: false, t: 0, radiusCells: 0 };
    state.moves = 0; state.score = 0; state.elapsedMs = 0;
    state.paused = false; state.won = false; state.lost = false;
    state.popups = []; state.particles = [];
    state.invulnUntil = 0;
    state.hintPath = null;
    initMotes(rng);
    markExplored(state.start.x, state.start.y);
    if (state.hintOn) recomputeHint();
    hideVictory();
    updateHUD();
    updateBiomeButtons();
    MA.startAmbience((MR.BIOMES[state.biome] || {}).ambienceRoot);
    toast('Level ' + (levelIndex + 1) + ' — ' + MR.BIOMES[state.biome].name + '. Find the Golden Key!');
  }

  function makeSentry(x, y, i) {
    return {
      x: x, y: y, px: x, py: y, dirAngle: (i * 1.7) % (Math.PI * 2),
      alert: false, frozen: false, frozenUntil: 0, lastSeenAt: -9999,
      patrolTarget: null, path: [], pathStep: 0, moveAt: 0, sweepPhase: i * 2.1
    };
  }

  function initMotes(rng) {
    state.motes = [];
    for (var i = 0; i < 70; i++) {
      state.motes.push({ x: rng.next() * state.grid.w, y: rng.next() * state.grid.h, phase: rng.next(), vx: 0, vy: 0 });
    }
  }

  /* ---------------- exploration / hint ---------------- */
  function markExplored(cx, cy) {
    var grid = state.grid;
    var seen = new Set([MG.idx(grid, cx, cy)]);
    var frontier = [{ x: cx, y: cy, d: 0 }];
    while (frontier.length) {
      var cur = frontier.shift();
      state.explored.add(MG.idx(grid, cur.x, cur.y));
      if (cur.d >= 2) continue;
      MG.openNeighbors(grid, cur.x, cur.y).forEach(function (n) {
        var k = MG.idx(grid, n.x, n.y);
        if (!seen.has(k)) { seen.add(k); frontier.push({ x: n.x, y: n.y, d: cur.d + 1 }); }
      });
    }
  }

  function exploredPct() {
    return Math.round((state.explored.size / (state.grid.w * state.grid.h)) * 100);
  }

  function recomputeHint() {
    var target = state.hasKey ? state.exit : state.keyPos;
    state.hintPath = MG.solve(state.grid, state.hero.x, state.hero.y, target.x, target.y);
  }

  /* ---------------- effects helpers ---------------- */
  function addPopup(x, y, text, color) {
    state.popups.push({ x: x, y: y, text: text, color: color || '#ffd75e', t: 0 });
  }
  function burst(x, y, color, n, speed) {
    for (var i = 0; i < (n || 14); i++) {
      var a = Math.random() * Math.PI * 2;
      var sp = (0.4 + Math.random()) * (speed || 1.6);
      state.particles.push({
        x: x + 0.5, y: y + 0.5, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.5,
        life: 500 + Math.random() * 500, maxLife: 900, color: color, size: 2.4
      });
    }
  }
  function toast(msg) {
    var el = $('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._timer);
    toast._timer = setTimeout(function () { el.classList.remove('show'); }, 2600);
  }

  /* ---------------- hero movement ---------------- */
  function tryStep(dirName) {
    var hero = state.hero;
    if (hero.moving || state.paused || state.won || state.lost) return;
    hero.dirAngle = DIR_ANGLE[dirName];
    if (!MG.canMove(state.grid, hero.x, hero.y, dirName)) { MA.play('bump'); return; }
    var d = MG.DIR_BY_NAME[dirName];
    hero.moving = { fx: hero.x, fy: hero.y, tx: hero.x + d.dx, ty: hero.y + d.dy, t: 0 };
    state.moves++;
    MA.play('step');
    updateHUD();
  }

  function onEnterCell(x, y) {
    var hero = state.hero;
    hero.x = x; hero.y = y; hero.px = x; hero.py = y;
    markExplored(x, y);
    var last = state.traveled[state.traveled.length - 1];
    if (!last || last.x !== x || last.y !== y) state.traveled.push({ x: x, y: y });
    if (state.hintOn) recomputeHint();

    /* gems */
    state.gems.forEach(function (gem) {
      if (!gem.taken && gem.x === x && gem.y === y) {
        gem.taken = true;
        state.gemsCollected++;
        state.score += gem.value;
        addPopup(x, y, '+' + gem.value, gem.value >= 300 ? '#ff9ad9' : '#7df0d4');
        burst(x, y, gem.value >= 300 ? '#ff6ec7' : '#4de8c2', 16, 1.8);
        MA.play('gem', gem.value >= 300);
      }
    });
    /* key */
    if (!state.hasKey && state.keyPos && state.keyPos.x === x && state.keyPos.y === y) {
      state.hasKey = true;
      state.score += 500;
      addPopup(x, y, 'KEY +500', '#ffd75e');
      burst(x, y, '#ffd75e', 24, 2.2);
      MA.play('key'); MA.play('portalOpen');
      toast('Golden Key claimed — the EXIT PORTAL is open!');
      if (state.hintOn) recomputeHint();
    }
    /* traps */
    state.traps.forEach(function (trap) {
      if (trap.x === x && trap.y === y && state.now > trap.cooldownUntil && state.now > state.invulnUntil) {
        trap.spark = 1;
        trap.cooldownUntil = state.now + 3000;
        burst(x, y, '#ffe27a', 18, 2.4);
        MA.play('trap');
        loseHeart('Spike trap!');
        var prev = state.traveled[state.traveled.length - 2] || state.start;
        hero.x = prev.x; hero.y = prev.y; hero.px = prev.x; hero.py = prev.y;
      }
    });
    /* teleporters */
    state.teleporters.forEach(function (tp) {
      if (state.now - tp.lastUse < 1200) return;
      var dest = null;
      if (tp.ax === x && tp.ay === y) dest = { x: tp.bx, y: tp.by };
      else if (tp.bx === x && tp.by === y) dest = { x: tp.ax, y: tp.ay };
      if (dest) {
        tp.lastUse = state.now;
        burst(x, y, '#5ee8ff', 18, 2);
        hero.x = dest.x; hero.y = dest.y; hero.px = dest.x; hero.py = dest.y;
        state.traveled.push({ x: dest.x, y: dest.y });
        markExplored(dest.x, dest.y);
        burst(dest.x, dest.y, '#ff6ec7', 18, 2);
        MA.play('teleport');
        if (state.hintOn) recomputeHint();
      }
    });
    /* exit */
    if (x === state.exit.x && y === state.exit.y) {
      if (state.hasKey) winLevel();
      else { addPopup(x, y, 'LOCKED', '#cfc6ea'); MA.play('bump'); }
    }
    checkSentryContact();
    updateHUD();
  }

  function loseHeart(reason) {
    state.hearts--;
    state.invulnUntil = state.now + 1800;
    MA.play('hurt');
    toast(reason + ' Hearts left: ' + Math.max(0, state.hearts));
    if (state.hearts <= 0) loseLevel();
    updateHUD();
  }

  function respawnHero() {
    var hero = state.hero;
    hero.x = state.start.x; hero.y = state.start.y;
    hero.px = state.start.x; hero.py = state.start.y;
    hero.moving = null; hero.trail = [];
    state.traveled = [{ x: state.start.x, y: state.start.y }];
    state.sentries.forEach(function (s) { s.alert = false; s.path = []; s.patrolTarget = null; });
    markExplored(state.start.x, state.start.y);
    if (state.hintOn) recomputeHint();
  }

  function checkSentryContact() {
    if (state.now < state.invulnUntil || state.won || state.lost) return;
    for (var i = 0; i < state.sentries.length; i++) {
      var s = state.sentries[i];
      if (!s.frozen && s.x === state.hero.x && s.y === state.hero.y) {
        loseHeart('Caught by a sentry!');
        if (!state.lost) respawnHero();
        return;
      }
    }
  }

  /* ---------------- sentry AI ---------------- */
  function lineOfSight(x0, y0, x1, y1) {
    var steps = 24;
    var prevX = Math.floor(x0), prevY = Math.floor(y0);
    for (var i = 1; i <= steps; i++) {
      var fx = x0 + (x1 - x0) * (i / steps);
      var fy = y0 + (y1 - y0) * (i / steps);
      var cx = Math.floor(fx), cy = Math.floor(fy);
      if (cx === prevX && cy === prevY) continue;
      var dx = cx - prevX, dy = cy - prevY;
      if (Math.abs(dx) + Math.abs(dy) !== 1) { /* diagonal hop — check both routes */
        var okA = (dx !== 0) && MG.canMove(state.grid, prevX, prevY, dx > 0 ? 'E' : 'W') && MG.canMove(state.grid, cx, prevY, dy > 0 ? 'S' : 'N');
        var okB = (dy !== 0) && MG.canMove(state.grid, prevX, prevY, dy > 0 ? 'S' : 'N') && MG.canMove(state.grid, prevX, cy, dx > 0 ? 'E' : 'W');
        if (!okA && !okB) return false;
      } else {
        var dir = dx === 1 ? 'E' : dx === -1 ? 'W' : dy === 1 ? 'S' : 'N';
        if (!MG.canMove(state.grid, prevX, prevY, dir)) return false;
      }
      prevX = cx; prevY = cy;
    }
    return true;
  }

  function sentrySeesHero(s) {
    var hx = state.hero.px + 0.5, hy = state.hero.py + 0.5;
    var sx = s.px + 0.5, sy = s.py + 0.5;
    var dx = hx - sx, dy = hy - sy;
    var dist = Math.sqrt(dx * dx + dy * dy);
    var range = state.difficulty === 'hard' ? 5.2 : 4.6;
    if (dist > range) return false;
    var ang = Math.atan2(dy, dx);
    var diff = Math.abs(((ang - s.dirAngle + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
    if (diff > 0.62 && dist > 0.9) return false;
    return lineOfSight(sx, sy, hx, hy);
  }

  function sentryStepInterval(s) {
    var base = s.alert ? 330 : 480;
    if (state.difficulty === 'easy') base *= 1.3;
    if (state.difficulty === 'hard') base *= 0.8;
    return base;
  }

  function updateSentries(dt) {
    var grid = state.grid;
    state.sentries.forEach(function (s) {
      s.frozen = state.now < s.frozenUntil;
      if (s.frozen) return;
      var sees = sentrySeesHero(s);
      if (sees) {
        if (!s.alert) { s.alert = true; MA.play('alert'); }
        s.lastSeenAt = state.now;
        s.path = MG.solve(grid, s.x, s.y, state.hero.x, state.hero.y) || [];
        s.pathStep = 1;
      } else if (s.alert && state.now - s.lastSeenAt > 1600) {
        s.alert = false; s.path = []; s.patrolTarget = null;
      }
      /* smooth pixel glide toward cell */
      s.px += (s.x - s.px) * Math.min(1, dt / 90);
      s.py += (s.y - s.py) * Math.min(1, dt / 90);
      if (state.now < s.moveAt) return;
      s.moveAt = state.now + sentryStepInterval(s);
      if (!s.alert) {
        if (!s.path || s.pathStep >= s.path.length) {
          var target = MG.pickSpreadCells(grid, MG.makeRng((Math.random() * 1e9) | 0), 1, [{ x: s.x, y: s.y }], 0, null)[0];
          s.patrolTarget = target;
          s.path = target ? (MG.solve(grid, s.x, s.y, target.x, target.y) || []) : [];
          s.pathStep = 1;
          if (!s.path.length) { s.dirAngle += Math.sin(state.now / 700 + s.sweepPhase) * 0.4; return; }
        }
      }
      if (s.path && s.pathStep < s.path.length) {
        var nxt = s.path[s.pathStep++];
        s.dirAngle = Math.atan2(nxt.y - s.y, nxt.x - s.x);
        s.x = nxt.x; s.y = nxt.y;
      } else if (!s.alert) {
        s.dirAngle += Math.sin(state.now / 600 + s.sweepPhase) * 0.35;
      }
      checkSentryContact();
    });
  }

  /* ---------------- flare ---------------- */
  function useFlare() {
    if (state.flareCharges <= 0 || state.paused || state.won || state.lost) return;
    state.flareCharges--;
    state.flare = { active: true, t: 0, radiusCells: 9 };
    state.sentries.forEach(function (s) { s.frozenUntil = state.now + 2000; s.frozen = true; });
    burst(state.hero.x, state.hero.y, '#ffe9a8', 26, 3);
    MA.play('flare'); MA.play('freeze');
    toast('Flare! Sentries frozen for 2s. Flares left: ' + state.flareCharges);
    updateHUD();
  }

  /* ---------------- win / lose ---------------- */
  function computeResult() {
    var efficiency = state.moves > 0 ? Math.min(1, state.par / state.moves) : 1;
    var gemRatio = state.gemsTotal ? state.gemsCollected / state.gemsTotal : 0;
    var stars = (efficiency >= 0.85 && gemRatio >= 0.5) ? 3 : (efficiency >= 0.55 ? 2 : 1);
    var medal = stars === 3 ? 'Gold' : stars === 2 ? 'Silver' : 'Bronze';
    return { efficiency: efficiency, gemRatio: gemRatio, stars: stars, medal: medal };
  }

  function winLevel() {
    state.won = true;
    var bonus = 1000 + Math.max(0, (state.par * 2 - state.moves)) * 2 + state.hearts * 150 + state.gemsCollected * 40;
    state.score += bonus;
    burst(state.exit.x, state.exit.y, '#ffd75e', 40, 3);
    MA.play('win');
    var res = computeResult();
    saveRecord(state.levelIndex, { score: state.score, medal: res.medal, stars: res.stars, timeMs: state.elapsedMs });
    showVictory({
      title: state.levelIndex === LEVELS.length - 1 ? 'Campaign Complete!' : 'Level Complete!',
      medal: res.medal, stars: res.stars,
      gems: state.gemsCollected, gemsTotal: state.gemsTotal,
      moves: state.moves, par: state.par, score: state.score,
      timeMs: state.elapsedMs, efficiency: res.efficiency, gemRatio: res.gemRatio,
      bonus: bonus
    });
    updateHUD();
  }

  function loseLevel() {
    state.lost = true;
    MA.play('lose');
    showVictory({
      title: 'The maze keeps its secret…', lost: true,
      medal: 'None', stars: 0,
      gems: state.gemsCollected, gemsTotal: state.gemsTotal,
      moves: state.moves, par: state.par, score: state.score,
      timeMs: state.elapsedMs,
      efficiency: state.moves ? Math.min(1, state.par / state.moves) : 0,
      gemRatio: state.gemsTotal ? state.gemsCollected / state.gemsTotal : 0,
      bonus: 0
    });
    updateHUD();
  }

  function showVictory(v) {
    var overlay = $('victory-overlay');
    if (!overlay) return;
    $('vic-title').textContent = v.title;
    var medalEl = $('vic-medal');
    medalEl.textContent = v.lost ? '✦' : (v.medal === 'Gold' ? '🥇' : v.medal === 'Silver' ? '🥈' : '🥉');
    medalEl.className = 'vic-medal medal-' + v.medal.toLowerCase();
    $('vic-medal-label').textContent = v.lost ? 'No medal — try again' : v.medal + ' Medal';
    $('vic-stars').textContent = '★★★'.slice(0, v.stars) + '☆☆☆'.slice(0, 3 - v.stars);
    $('vic-gems').textContent = v.gems + '/' + v.gemsTotal;
    $('vic-moves').textContent = v.moves + '/' + v.par;
    $('vic-score').textContent = v.score.toLocaleString('en-US');
    $('vic-time').textContent = formatTime(v.timeMs);
    $('vic-bonus').textContent = v.bonus ? '+' + v.bonus.toLocaleString('en-US') + ' escape bonus' : '';
    $('bar-route-fill').style.width = Math.round(v.efficiency * 100) + '%';
    $('bar-route-val').textContent = Math.round(v.efficiency * 100) + '%';
    $('bar-gems-fill').style.width = Math.round(v.gemRatio * 100) + '%';
    $('bar-gems-val').textContent = Math.round(v.gemRatio * 100) + '%';
    $('btn-next').textContent = v.lost ? 'Retry Level' :
      (state.levelIndex >= LEVELS.length - 1 ? 'Play Again from L1' : 'Next Level →');
    overlay.classList.add('show');
    renderRecords();
  }

  function hideVictory() {
    var overlay = $('victory-overlay');
    if (overlay) overlay.classList.remove('show');
  }

  /* ---------------- HUD ---------------- */
  function updateHUD() {
    if (!state.grid) return;
    $('chip-level').textContent = 'LEVEL ' + (state.levelIndex + 1) + '/4';
    $('chip-time').textContent = 'TIME ' + formatTime(state.elapsedMs);
    $('chip-moves').textContent = 'MOVES ' + state.moves + '/' + state.par;
    $('chip-score').textContent = 'SCORE ' + state.score.toLocaleString('en-US');
    $('chip-hearts').textContent = 'HEARTS ' + '♥'.repeat(Math.max(0, state.hearts)) + '♡'.repeat(Math.max(0, 3 - state.hearts)) + ' ×' + Math.max(0, state.hearts);
    $('chip-gems').textContent = 'GEMS ' + state.gemsCollected + '/' + state.gemsTotal;
    $('chip-flare').textContent = 'FLARE ×' + state.flareCharges;
    var keyChip = $('chip-key');
    keyChip.textContent = state.hasKey ? 'KEY HELD' : 'KEY LOCKED';
    keyChip.classList.toggle('held', state.hasKey);
    $('flare-count').textContent = '×' + state.flareCharges;

    var pal = MR.BIOMES[state.biome];
    $('biome-tag').textContent = pal.name + ' · ' + pal.tag;
    var pct = exploredPct();
    $('explored-pct').textContent = pct + '%';
    $('par-value').textContent = state.par;
    $('daily-seed').textContent = state.seed;

    /* objective bar */
    var objText, objPct;
    if (!state.hasKey) {
      objText = 'Objective: Find the Golden Key';
      objPct = Math.min(49, pct * 0.5 + (state.gemsTotal ? (state.gemsCollected / state.gemsTotal) * 12 : 0));
    } else {
      objText = 'Objective: Escape through the EXIT PORTAL';
      var remaining = MG.solve(state.grid, state.hero.x, state.hero.y, state.exit.x, state.exit.y);
      var rem = remaining ? remaining.length : state.initialPathLen;
      objPct = 50 + Math.max(0, Math.min(50, (1 - rem / state.initialPathLen) * 50));
    }
    $('objective-text').textContent = objText;
    $('objective-fill').style.width = objPct.toFixed(1) + '%';

    /* run progress checklist */
    var items = [
      { label: 'Enter the ' + pal.name, done: true },
      { label: 'Claim the Golden Key', done: state.hasKey },
      { label: 'Gather gems (' + state.gemsCollected + '/' + state.gemsTotal + ')', done: state.gemsTotal > 0 && state.gemsCollected === state.gemsTotal },
      { label: 'Escape through the EXIT PORTAL', done: state.won }
    ];
    $('run-progress').innerHTML = items.map(function (it) {
      return '<li class="' + (it.done ? 'done' : '') + '"><span class="check">' + (it.done ? '✓' : '○') + '</span>' + it.label + '</li>';
    }).join('');

    /* threats */
    var frozen = state.sentries.filter(function (s) { return s.frozen; }).length;
    var chasing = state.sentries.filter(function (s) { return s.alert && !s.frozen; }).length;
    $('threats-list').innerHTML =
      '<li><span class="threat-dot sentry"></span>Sentries ×' + state.sentries.length +
      (frozen ? ' · ' + frozen + ' frozen ❄' : '') + (chasing ? ' · ' + chasing + ' chasing!' : ' · patrolling') + '</li>' +
      '<li><span class="threat-dot trap"></span>Spike traps ×' + state.traps.length + '</li>' +
      '<li><span class="threat-dot tele"></span>Teleporter pairs ×' + state.teleporters.length + '</li>' +
      '<li><span class="threat-dot guardian"></span>Portal guardian — ' + (state.hasKey ? 'portal open' : 'portal locked') + '</li>';

    $('tip-text').textContent = state.hasKey
      ? 'The portal is open. Follow the gold path on the Explorer’s Map — press H for chevrons.'
      : 'The key beam pierces the fog. Press Space for a flare when a red cone finds you.';
    renderRecords();
  }

  function renderRecords() {
    var el = $('level-records');
    if (!el) return;
    var records = loadRecords();
    el.innerHTML = LEVELS.map(function (lvl, i) {
      var r = records[i];
      var pal = MR.BIOMES[lvl.biome];
      var medal = r ? (r.medal === 'Gold' ? '🥇' : r.medal === 'Silver' ? '🥈' : '🥉') : '—';
      var detail = r ? (r.score.toLocaleString('en-US') + ' pts · ' + '★'.repeat(r.stars) + ' · ' + formatTime(r.timeMs)) : 'Not cleared yet';
      return '<li class="' + (i === state.levelIndex ? 'current' : '') + '"><span class="rec-medal">' + medal + '</span>' +
        '<span class="rec-name">L' + (i + 1) + ' ' + pal.name + '</span><span class="rec-detail">' + detail + '</span></li>';
    }).join('');
  }

  function updateBiomeButtons() {
    document.querySelectorAll('.biome-btn').forEach(function (btn) {
      btn.classList.toggle('active', parseInt(btn.getAttribute('data-level'), 10) === state.levelIndex);
    });
    $('btn-fog').classList.toggle('active', state.fogOn);
    $('btn-hint').classList.toggle('active', state.hintOn);
    $('btn-sound').textContent = MA.isMuted() ? 'Sound Off (M)' : 'Sound (M)';
    $('pause-banner').classList.toggle('show', state.paused);
  }

  /* ---------------- update loop ---------------- */
  function update(dt) {
    if (state.paused || state.won || state.lost) return;
    state.elapsedMs += dt;
    var hero = state.hero;
    /* hero glide */
    if (hero.moving) {
      hero.moving.t += dt / 130;
      var t = Math.min(1, hero.moving.t);
      hero.px = hero.moving.fx + (hero.moving.tx - hero.moving.fx) * t;
      hero.py = hero.moving.fy + (hero.moving.ty - hero.moving.fy) * t;
      hero.trail.push({ x: hero.px, y: hero.py, alpha: 1 });
      if (t >= 1) {
        var dest = { x: hero.moving.tx, y: hero.moving.ty };
        hero.moving = null;
        onEnterCell(dest.x, dest.y);
      }
    } else if (heldDir) {
      tryStep(heldDir);
    }
    hero.trail.forEach(function (p) { p.alpha -= dt / 420; });
    hero.trail = hero.trail.filter(function (p) { return p.alpha > 0; }).slice(-22);
    /* flare timing */
    if (state.flare.active) {
      state.flare.t += dt / 1400;
      if (state.flare.t >= 1) { state.flare.active = false; state.flare.t = 0; state.flare.radiusCells = 0; }
    }
    updateSentries(dt);
    /* traps spark decay */
    state.traps.forEach(function (trap) { if (trap.spark > 0) trap.spark = Math.max(0, trap.spark - dt / 700); });
    /* popups & particles */
    state.popups.forEach(function (p) { p.t += dt / 1500; });
    state.popups = state.popups.filter(function (p) { return p.t < 1; });
    state.particles.forEach(function (p) {
      p.x += p.vx * dt / 1000; p.y += p.vy * dt / 1000; p.vy += dt / 900; p.life -= dt;
    });
    state.particles = state.particles.filter(function (p) { return p.life > 0; });
    /* motes drift */
    state.motes.forEach(function (m) {
      if (state.biome === 'ember') { m.y -= dt / 2600; m.x += Math.sin(state.now / 900 + m.phase * 9) * dt / 9000; }
      else if (state.biome === 'frost') { m.y += dt / 3200; m.x += Math.sin(state.now / 1100 + m.phase * 9) * dt / 7000; }
      else if (state.biome === 'verdant') { m.x += Math.sin(state.now / 800 + m.phase * 12) * dt / 5000; m.y += Math.cos(state.now / 950 + m.phase * 7) * dt / 6000; }
      if (m.y < 0) m.y = state.grid.h; if (m.y > state.grid.h) m.y = 0;
      if (m.x < 0) m.x = state.grid.w; if (m.x > state.grid.w) m.x = 0;
    });
    /* light HUD refresh for the clock */
    $('chip-time').textContent = 'TIME ' + formatTime(state.elapsedMs);
  }

  function frame(now) {
    var dt = Math.min(50, now - (lastFrame || now));
    lastFrame = now;
    state.now = now;
    if (!state.demoMode) update(dt);
    else { state.sentries.forEach(function (s) { s.frozen = state.now < s.frozenUntil || s.frozen; }); }
    MR.draw(ctx, state, now);
    MR.drawMinimap(miniCtx, state, now);
    requestAnimationFrame(frame);
  }

  /* ---------------- input & wiring ---------------- */
  function bindInput() {
    document.addEventListener('keydown', function (e) {
      MA.unlock();
      if (KEY_DIR[e.code]) { heldDir = KEY_DIR[e.code]; tryStep(heldDir); e.preventDefault(); return; }
      if (e.code === 'Space') { useFlare(); e.preventDefault(); }
      else if (e.code === 'KeyH') toggleHint();
      else if (e.code === 'KeyF') toggleFog();
      else if (e.code === 'KeyP') togglePause();
      else if (e.code === 'KeyM') toggleSound();
      else if (e.code === 'KeyN') newMaze();
    });
    document.addEventListener('keyup', function (e) {
      if (KEY_DIR[e.code] && heldDir === KEY_DIR[e.code]) heldDir = null;
    });
    /* click / tap: step toward the tapped side */
    canvas.addEventListener('pointerdown', function (e) {
      MA.unlock();
      var rect = canvas.getBoundingClientRect();
      var px = (e.clientX - rect.left) * (canvas.width / rect.width);
      var py = (e.clientY - rect.top) * (canvas.height / rect.height);
      var L = state._layout;
      if (!L) return;
      var cx = Math.floor((px - L.ox) / L.cs), cy = Math.floor((py - L.oy) / L.cs);
      var dx = cx - state.hero.x, dy = cy - state.hero.y;
      if (Math.abs(dx) + Math.abs(dy) === 0) return;
      var dir = Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N');
      tryStep(dir);
    });
    var touchStart = null;
    canvas.addEventListener('touchstart', function (e) {
      touchStart = { x: e.touches[0].clientX, y: e.touches[0].clientY };
    }, { passive: true });
    canvas.addEventListener('touchend', function (e) {
      if (!touchStart) return;
      var dx = e.changedTouches[0].clientX - touchStart.x;
      var dy = e.changedTouches[0].clientY - touchStart.y;
      if (Math.abs(dx) + Math.abs(dy) > 24) {
        tryStep(Math.abs(dx) >= Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'S' : 'N'));
      }
      touchStart = null;
    }, { passive: true });
  }

  function toggleHint() {
    state.hintOn = !state.hintOn;
    if (state.hintOn) recomputeHint(); else state.hintPath = null;
    MA.play('click'); updateBiomeButtons();
  }
  function toggleFog() {
    state.fogOn = !state.fogOn;
    MA.play('click'); updateBiomeButtons();
    toast(state.fogOn ? 'Lantern fog ON' : 'Lantern fog OFF');
  }
  function togglePause() {
    state.paused = !state.paused;
    MA.play('click'); updateBiomeButtons();
  }
  function toggleSound() {
    MA.unlock();
    var muted = MA.toggleMuted();
    if (!muted) MA.startAmbience((MR.BIOMES[state.biome] || {}).ambienceRoot);
    updateBiomeButtons();
  }
  function newMaze() {
    MA.play('click');
    startLevel(state.levelIndex, 'R' + Date.now().toString(36).toUpperCase());
  }

  function bindButtons() {
    document.querySelectorAll('.biome-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        MA.unlock(); MA.play('click');
        startLevel(parseInt(btn.getAttribute('data-level'), 10), state.seed);
      });
    });
    $('btn-new').addEventListener('click', newMaze);
    $('btn-flare').addEventListener('click', useFlare);
    $('btn-hint').addEventListener('click', toggleHint);
    $('btn-fog').addEventListener('click', toggleFog);
    $('btn-pause').addEventListener('click', togglePause);
    $('btn-sound').addEventListener('click', toggleSound);
    $('btn-settings').addEventListener('click', function () {
      $('settings-drawer').classList.toggle('open');
      MA.play('click');
    });
    $('sel-difficulty').addEventListener('change', function (e) {
      state.difficulty = e.target.value;
      toast('Difficulty: ' + state.difficulty);
    });
    $('sel-generator').addEventListener('change', function (e) {
      state.generator = e.target.value;
      startLevel(state.levelIndex, state.seed);
    });
    $('btn-daily').addEventListener('click', function () {
      startLevel(state.levelIndex, dailySeed());
    });
    $('btn-next').addEventListener('click', function () {
      MA.play('click');
      if (state.lost) startLevel(state.levelIndex, state.seed);
      else startLevel(state.levelIndex >= LEVELS.length - 1 ? 0 : state.levelIndex + 1, state.seed);
    });
    $('btn-replay').addEventListener('click', function () {
      MA.play('click');
      startLevel(state.levelIndex, 'R' + Date.now().toString(36).toUpperCase());
    });
  }

  /* ---------------- boot ---------------- */
  function init() {
    canvas = $('game-canvas'); ctx = canvas.getContext('2d');
    miniCanvas = $('minimap-canvas'); miniCtx = miniCanvas.getContext('2d');
    bindInput();
    bindButtons();
    var params = new URLSearchParams(location.search);
    var demo = params.get('demo');
    var startIdx = 0;
    if (params.get('level')) startIdx = Math.min(3, Math.max(0, parseInt(params.get('level'), 10) - 1 || 0));
    startLevel(startIdx, dailySeed());
    if (demo && window.DemoScenes) {
      window.DemoScenes.apply(demo, api);
      state.demoMode = true;
      /* draw one synchronous frame so headless captures never race rAF */
      state.now = performance.now();
      MR.draw(ctx, state, state.now);
      MR.drawMinimap(miniCtx, state, state.now);
      window.__demoReady = demo;
    }
    requestAnimationFrame(frame);
  }

  var api = {
    state: state,
    LEVELS: LEVELS,
    startLevel: startLevel,
    markExplored: markExplored,
    recomputeHint: recomputeHint,
    exploredPct: exploredPct,
    addPopup: addPopup,
    burst: burst,
    updateHUD: updateHUD,
    updateBiomeButtons: updateBiomeButtons,
    showVictory: showVictory,
    formatTime: formatTime,
    dailySeed: dailySeed,
    makeSentry: makeSentry,
    useFlare: useFlare,
    drawNow: function () {
      state.now = performance.now();
      MR.draw(ctx, state, state.now);
      MR.drawMinimap(miniCtx, state, state.now);
    }
  };
  window.MazeGame = api;

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
