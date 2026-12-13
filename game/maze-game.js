// LUMEN MAZE — Tactical AI & Hazard Simulation + Player Mechanics &
// Telemetry HUD. This file owns the rules: the 4-level campaign, movement,
// sentry patrol/chase AI, spike traps, teleporters, flares, scoring,
// medals, localStorage records, keyboard/mouse input and every HUD update.
// Rendering is delegated to MazeRender; maze math to MazeGen.

(function (global) {
  'use strict';

  var LEVELS = [
    { biome: 0, cols: 21, rows: 15, gems: 7, sentries: 2, traps: 3, teleporters: 1, generator: 'backtracker' },
    { biome: 1, cols: 27, rows: 19, gems: 7, sentries: 3, traps: 5, teleporters: 1, generator: 'prims' },
    { biome: 2, cols: 35, rows: 25, gems: 9, sentries: 4, traps: 7, teleporters: 2, generator: 'braid' },
    { biome: 3, cols: 43, rows: 31, gems: 9, sentries: 5, traps: 9, teleporters: 2, generator: 'backtracker' }
  ];

  var DIFFICULTY = {
    easy: { label: 'Easy', patrolSpeed: 1.5, chaseSpeed: 2.1, vision: 3.6 },
    normal: { label: 'Normal', patrolSpeed: 2.0, chaseSpeed: 2.8, vision: 4.0 },
    hard: { label: 'Hard', patrolSpeed: 2.5, chaseSpeed: 3.4, vision: 4.5 }
  };

  var RECORDS_KEY = 'lumenMazeRecordsV3';
  var PLAYER_SPEED = 7.2; // cells per second

  var state = null;
  var dirStack = [];
  var lastFrameAt = 0;
  var hudTick = 0;

  function $(id) { return document.getElementById(id); }

  function formatTime(seconds) {
    var m = Math.floor(seconds / 60);
    var s = seconds - m * 60;
    var sText = s < 10 ? '0' + s.toFixed(1) : s.toFixed(1);
    return m + ':' + sText;
  }

  function dailySeedNumber(date) {
    var d = date || new Date();
    var base = d.getFullYear() * 10000 + (d.getMonth() + 1) * 100 + d.getDate();
    var rng = MazeGen.makeRng(base * 2654435761 >>> 0);
    return 100000 + Math.floor(rng() * 900000);
  }

  function loadRecords() {
    try {
      var raw = global.localStorage.getItem(RECORDS_KEY);
      return raw ? JSON.parse(raw) : {};
    } catch (err) {
      return {};
    }
  }

  function saveRecord(levelIndex, entry) {
    var records = loadRecords();
    var prev = records[levelIndex];
    if (!prev || entry.score > prev.score) {
      records[levelIndex] = entry;
      try { global.localStorage.setItem(RECORDS_KEY, JSON.stringify(records)); } catch (err) { /* private mode */ }
    }
    return records;
  }

  function medalFor(efficiency) {
    if (efficiency >= 0.92) return { name: 'Gold', emoji: '🥇', stars: 3 };
    if (efficiency >= 0.7) return { name: 'Silver', emoji: '🥈', stars: 2 };
    return { name: 'Bronze', emoji: '🥉', stars: 1 };
  }

  function makeMotes(rng, count) {
    var motes = [];
    for (var i = 0; i < count; i++) {
      motes.push({
        x: rng(), y: rng(),
        vx: (rng() - 0.5) * 0.012, vy: (rng() - 0.5) * 0.01,
        r: 1 + rng() * 1.8, phase: rng() * Math.PI * 2
      });
    }
    return motes;
  }

  function revealAround(s, cx, cy, radius) {
    var r = Math.ceil(radius);
    for (var y = Math.max(0, cy - r); y <= Math.min(s.rows - 1, cy + r); y++) {
      for (var x = Math.max(0, cx - r); x <= Math.min(s.cols - 1, cx + r); x++) {
        var dx = x - cx;
        var dy = y - cy;
        if (Math.sqrt(dx * dx + dy * dy) <= radius) {
          s.explored[y * s.cols + x] = 1;
        }
      }
    }
  }

  function exploredPercent(s) {
    var count = 0;
    for (var i = 0; i < s.explored.length; i++) if (s.explored[i]) count++;
    return Math.round((count / s.explored.length) * 100);
  }

  function addPopup(s, x, y, text, color) {
    s.popups.push({ x: x, y: y, text: text, color: color || '#ffd75e', bornAt: s.nowSec });
    if (s.popups.length > 12) s.popups.shift();
  }

  function startLevel(levelIndex, seed, options) {
    var opts = options || {};
    var spec = LEVELS[levelIndex];
    var generator = opts.generator || spec.generator;
    var maze = MazeGen.createMaze(spec.cols, spec.rows, generator, seed);
    var placed = MazeGen.placeEntities(maze, spec, seed);
    var rng = MazeGen.makeRng((seed ^ 0x51AB) >>> 0);
    var explored = new Uint8Array(spec.cols * spec.rows);

    state = {
      levelIndex: levelIndex,
      biome: MazeRender.BIOMES[spec.biome],
      spec: spec,
      maze: maze,
      cols: spec.cols,
      rows: spec.rows,
      seed: seed >>> 0,
      generator: generator,
      difficulty: opts.difficulty || (state ? state.difficulty : 'normal'),
      start: placed.start,
      exit: placed.exit,
      keyPos: placed.keyPos,
      keyHeld: false,
      gems: placed.gems,
      gemsTotal: placed.gems.length,
      gemsCollected: 0,
      traps: placed.traps,
      teleporters: placed.teleporters,
      sentries: placed.sentries,
      par: placed.par,
      player: {
        x: placed.start.x, y: placed.start.y,
        px: placed.start.x, py: placed.start.y,
        tx: placed.start.x, ty: placed.start.y,
        facing: -Math.PI / 2,
        moving: false,
        trail: [{ x: placed.start.x, y: placed.start.y }],
        invulnUntil: 0
      },
      explored: explored,
      moves: 0,
      score: opts.carryScore || 0,
      hearts: 3,
      flares: 3,
      elapsed: 0,
      nowSec: performance.now() / 1000,
      paused: false,
      won: false,
      lost: false,
      fogOn: opts.fogOn !== false,
      flareUntil: -1,
      freezeUntil: -1,
      dashUntil: -1,
      dashing: false,
      hintPath: null,
      hintUntil: -1,
      popups: [],
      motes: makeMotes(rng, 42),
      autoPath: null,
      teleportCooldownUntil: -1,
      lockedMsgAt: -10,
      demoMode: false,
      victory: null,
      view: null
    };
    revealAround(state, placed.start.x, placed.start.y, 2.6);
    hideCards();
    updateHud(true);
    return state;
  }

  function hideCards() {
    var v = $('victoryCard');
    var d = $('defeatCard');
    var p = $('pauseBanner');
    if (v) v.classList.add('hidden');
    if (d) d.classList.add('hidden');
    if (p) p.classList.add('hidden');
  }

  // ---- player movement -----------------------------------------------------

  function dirFromName(name) {
    for (var i = 0; i < MazeGen.DIRS.length; i++) {
      if (MazeGen.DIRS[i].name === name) return MazeGen.DIRS[i];
    }
    return null;
  }

  function tryStartMove(s, dir) {
    var p = s.player;
    var nx = p.x + dir.dx;
    var ny = p.y + dir.dy;
    if (!MazeGen.stepOpen(s.maze, p.x, p.y, nx, ny)) {
      MazeAudio.bump();
      return false;
    }
    p.tx = nx;
    p.ty = ny;
    p.moving = true;
    p.facing = Math.atan2(dir.dy, dir.dx);
    s.moves++;
    return true;
  }

  function enterCell(s, x, y) {
    var p = s.player;
    p.trail.push({ x: x, y: y });
    if (p.trail.length > 4000) p.trail.splice(0, 1000);
    revealAround(s, x, y, 2.6);
    MazeAudio.step();

    for (var i = 0; i < s.gems.length; i++) {
      var gem = s.gems[i];
      if (!gem.taken && gem.x === x && gem.y === y) {
        gem.taken = true;
        s.gemsCollected++;
        s.score += gem.value;
        addPopup(s, x, y, '+' + gem.value, gem.value >= 300 ? '#ff7ad9' : '#54e0ff');
        MazeAudio.gem(gem.value >= 300);
      }
    }

    if (!s.keyHeld && s.keyPos.x === x && s.keyPos.y === y) {
      s.keyHeld = true;
      s.dashUntil = s.elapsed + 1.4;
      addPopup(s, x, y, 'Golden Key!', '#ffd75e');
      MazeAudio.key();
    }

    if (s.elapsed >= s.teleportCooldownUntil) {
      for (var t = 0; t < s.teleporters.length; t++) {
        var tp = s.teleporters[t];
        var dest = null;
        if (tp.ax === x && tp.ay === y) dest = { x: tp.bx, y: tp.by };
        else if (tp.bx === x && tp.by === y) dest = { x: tp.ax, y: tp.ay };
        if (dest) {
          p.x = dest.x; p.y = dest.y;
          p.px = dest.x; p.py = dest.y;
          p.tx = dest.x; p.ty = dest.y;
          p.moving = false;
          s.autoPath = null;
          s.teleportCooldownUntil = s.elapsed + 1.6;
          revealAround(s, dest.x, dest.y, 2.6);
          p.trail.push({ x: dest.x, y: dest.y });
          addPopup(s, dest.x, dest.y, 'Teleport!', '#54e0ff');
          MazeAudio.teleport();
          return;
        }
      }
    }

    if (x === s.exit.x && y === s.exit.y) {
      if (s.keyHeld) {
        winLevel(s);
      } else if (s.elapsed - s.lockedMsgAt > 1.2) {
        s.lockedMsgAt = s.elapsed;
        addPopup(s, x, y, 'Locked — find the Golden Key', '#cfc4ff');
        MazeAudio.portalLocked();
      }
    }
  }

  function updatePlayer(s, dt) {
    var p = s.player;
    if (!p.moving) {
      var dir = null;
      if (dirStack.length > 0) {
        dir = dirFromName(dirStack[dirStack.length - 1]);
        s.autoPath = null;
      } else if (s.autoPath && s.autoPath.length > 1) {
        var next = s.autoPath[1];
        for (var i = 0; i < MazeGen.DIRS.length; i++) {
          var d = MazeGen.DIRS[i];
          if (p.x + d.dx === next.x && p.y + d.dy === next.y) dir = d;
        }
        if (dir) s.autoPath.shift();
        else s.autoPath = null;
      }
      if (dir) tryStartMove(s, dir);
    }
    if (p.moving) {
      var dx = p.tx - p.px;
      var dy = p.ty - p.py;
      var dist = Math.sqrt(dx * dx + dy * dy);
      var step = PLAYER_SPEED * dt;
      if (step >= dist) {
        p.px = p.tx;
        p.py = p.ty;
        p.x = p.tx;
        p.y = p.ty;
        p.moving = false;
        enterCell(s, p.x, p.y);
      } else {
        p.px += (dx / dist) * step;
        p.py += (dy / dist) * step;
      }
    }
    s.dashing = s.elapsed < s.dashUntil;
  }

  // ---- hazards & sentries ----------------------------------------------------

  function hurt(s, cause) {
    if (s.elapsed < s.player.invulnUntil || s.won || s.lost) return;
    s.hearts--;
    MazeAudio.hurt();
    addPopup(s, s.player.x, s.player.y, cause === 'spikes' ? 'Spikes! -1 ❤' : 'Caught! -1 ❤', '#ff7a7a');
    if (s.hearts <= 0) {
      s.lost = true;
      MazeAudio.defeat();
      var card = $('defeatCard');
      if (card) card.classList.remove('hidden');
      updateHud(true);
      return;
    }
    var p = s.player;
    p.x = s.start.x; p.y = s.start.y;
    p.px = s.start.x; p.py = s.start.y;
    p.tx = s.start.x; p.ty = s.start.y;
    p.moving = false;
    p.invulnUntil = s.elapsed + 2;
    p.trail.push({ x: s.start.x, y: s.start.y });
    s.autoPath = null;
    for (var i = 0; i < s.sentries.length; i++) {
      s.sentries[i].alert = false;
      s.sentries[i].path = [];
      s.sentries[i].repathAt = 0;
    }
    updateHud(true);
  }

  function sentrySeesPlayer(s, sentry, vision) {
    var p = s.player;
    var dx = p.px - sentry.px;
    var dy = p.py - sentry.py;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist > vision) return false;
    if (dist > 0.8) {
      var ang = Math.atan2(dy, dx);
      var diff = Math.abs(((ang - sentry.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI);
      if (diff > 0.62) return false;
    }
    return MazeGen.hasLineOfSight(s.maze, Math.round(sentry.px), Math.round(sentry.py), p.x, p.y);
  }

  function moveSentryAlongPath(s, sentry, dt, speed) {
    if (!sentry.path || sentry.pathIndex >= sentry.path.length) return true;
    var target = sentry.path[sentry.pathIndex];
    var dx = target.x - sentry.px;
    var dy = target.y - sentry.py;
    var dist = Math.sqrt(dx * dx + dy * dy);
    if (dist < 0.02) {
      sentry.x = target.x;
      sentry.y = target.y;
      sentry.pathIndex++;
      return sentry.pathIndex >= sentry.path.length;
    }
    var step = speed * dt;
    var want = Math.atan2(dy, dx);
    var diff = ((want - sentry.facing + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    sentry.facing += diff * Math.min(1, dt * 10);
    if (step >= dist) {
      sentry.px = target.x;
      sentry.py = target.y;
      sentry.x = target.x;
      sentry.y = target.y;
      sentry.pathIndex++;
    } else {
      sentry.px += (dx / dist) * step;
      sentry.py += (dy / dist) * step;
    }
    return sentry.pathIndex >= sentry.path.length;
  }

  function updateSentries(s, dt) {
    var diff = DIFFICULTY[s.difficulty] || DIFFICULTY.normal;
    var frozen = s.elapsed < s.freezeUntil;
    for (var i = 0; i < s.sentries.length; i++) {
      var sentry = s.sentries[i];
      sentry.frozen = frozen || !!sentry.demoFrozen;
      if (sentry.frozen) continue;
      var sees = sentrySeesPlayer(s, sentry, diff.vision);
      if (sees && !sentry.alert) {
        sentry.alert = true;
        MazeAudio.alert();
      }
      if (sees) sentry.lastSeenAt = s.elapsed;
      if (sentry.alert && s.elapsed - (sentry.lastSeenAt || 0) > 1.4) {
        sentry.alert = false;
        sentry.path = [];
      }
      if (sentry.alert) {
        if (s.elapsed >= sentry.repathAt) {
          sentry.repathAt = s.elapsed + 0.4;
          var chase = MazeGen.findPath(s.maze, Math.round(sentry.px), Math.round(sentry.py), s.player.x, s.player.y);
          if (chase) { sentry.path = chase; sentry.pathIndex = 1; }
        }
        moveSentryAlongPath(s, sentry, dt, diff.chaseSpeed);
      } else {
        if (!sentry.path || sentry.pathIndex >= sentry.path.length) {
          sentry.wpIndex = (sentry.wpIndex + 1) % sentry.waypoints.length;
          var wp = sentry.waypoints[sentry.wpIndex];
          var patrol = MazeGen.findPath(s.maze, Math.round(sentry.px), Math.round(sentry.py), wp.x, wp.y);
          if (patrol) { sentry.path = patrol; sentry.pathIndex = 1; }
        }
        moveSentryAlongPath(s, sentry, dt, diff.patrolSpeed);
      }
      var dx = s.player.px - sentry.px;
      var dy = s.player.py - sentry.py;
      if (Math.sqrt(dx * dx + dy * dy) < 0.55) hurt(s, 'sentry');
    }
  }

  function updateTraps(s) {
    for (var i = 0; i < s.traps.length; i++) {
      var trap = s.traps[i];
      if (trap.x === s.player.x && trap.y === s.player.y &&
          MazeRender.trapPhaseAt(s.elapsed, trap.phase) === 'up') {
        hurt(s, 'spikes');
        return;
      }
    }
  }

  // ---- actions ---------------------------------------------------------------

  function useFlare(s) {
    if (!s || s.won || s.lost || s.paused) return;
    if (s.flares <= 0) {
      addPopup(s, s.player.x, s.player.y, 'No flares left', '#cfc4ff');
      return;
    }
    s.flares--;
    s.flareUntil = s.elapsed + 2.5;
    s.freezeUntil = s.elapsed + 2;
    s.dashUntil = s.elapsed + 1.2;
    revealAround(s, s.player.x, s.player.y, 9);
    MazeAudio.flare();
    MazeAudio.freeze();
    updateHud(true);
  }

  function useHint(s) {
    if (!s || s.won || s.lost) return;
    var target = s.keyHeld ? s.exit : s.keyPos;
    var path = MazeGen.findPath(s.maze, s.player.x, s.player.y, target.x, target.y);
    if (path) {
      s.hintPath = path;
      s.hintUntil = s.elapsed + 4.5;
      MazeAudio.hint();
    }
  }

  function winLevel(s) {
    s.won = true;
    var efficiency = s.moves > 0 ? Math.min(1, s.par / s.moves) : 1;
    var timeBonus = Math.max(0, Math.round((s.par * 1.6 - s.elapsed) * 4));
    var parBonus = Math.max(0, (s.par * 2 - s.moves) * 3);
    s.score += timeBonus + parBonus;
    var medal = medalFor(efficiency);
    s.victory = {
      medal: medal,
      stars: medal.stars,
      gems: s.gemsCollected,
      gemsTotal: s.gemsTotal,
      moves: s.moves,
      par: s.par,
      score: s.score,
      time: s.elapsed,
      efficiency: efficiency,
      gemHaul: s.gemsTotal > 0 ? s.gemsCollected / s.gemsTotal : 0
    };
    saveRecord(s.levelIndex, {
      score: s.score, medal: medal.name, emoji: medal.emoji,
      time: Math.round(s.elapsed * 10) / 10, moves: s.moves, par: s.par
    });
    MazeAudio.portal();
    MazeAudio.victory();
    showVictoryCard(s.victory);
    updateHud(true);
  }

  function showVictoryCard(v) {
    var card = $('victoryCard');
    if (!card) return;
    $('vicMedal').textContent = v.medal.emoji;
    $('vicMedalName').textContent = v.medal.name + ' Medal';
    $('vicStars').textContent = '★'.repeat(v.stars) + '☆'.repeat(3 - v.stars);
    $('vicGems').textContent = v.gems + '/' + v.gemsTotal;
    $('vicMoves').textContent = v.moves + '/' + v.par;
    $('vicScore').textContent = v.score.toLocaleString('en-US');
    $('vicTime').textContent = formatTime(v.time);
    $('vicEffBar').style.width = Math.round(v.efficiency * 100) + '%';
    $('vicGemBar').style.width = Math.round(v.gemHaul * 100) + '%';
    $('vicEffText').textContent = Math.round(v.efficiency * 100) + '%';
    $('vicGemText').textContent = Math.round(v.gemHaul * 100) + '%';
    var next = $('btnNextLevel');
    if (next) next.textContent = state && state.levelIndex >= LEVELS.length - 1 ? 'Campaign Complete — Play Again' : 'Next Level →';
    card.classList.remove('hidden');
  }

  // ---- HUD -------------------------------------------------------------------

  function heartsText(hearts) {
    var out = '';
    for (var i = 0; i < 3; i++) out += i < hearts ? '❤️' : '🖤';
    return out;
  }

  function updateHud(force) {
    if (!state) return;
    var s = state;
    $('hudLevel').textContent = (s.levelIndex + 1) + '/4';
    $('hudTime').textContent = formatTime(s.elapsed);
    $('hudMoves').textContent = s.moves + ' / ' + s.par;
    $('hudScore').textContent = s.score.toLocaleString('en-US');
    $('hudHearts').textContent = heartsText(s.hearts);
    $('hudGems').textContent = s.gemsCollected + '/' + s.gemsTotal;
    $('hudFlare').textContent = '×' + s.flares;
    var keyChip = $('hudKey');
    keyChip.textContent = s.keyHeld ? 'HELD' : 'LOCKED';
    keyChip.classList.toggle('held', s.keyHeld);

    $('objectiveText').textContent = s.won
      ? 'Escaped the level!'
      : s.keyHeld ? 'Escape through the portal!' : 'Objective: Find the Golden Key';
    $('biomeTag').textContent = s.biome.name;
    var pct = exploredPercent(s);
    var progress = s.won ? 100 : Math.min(98, s.keyHeld ? 55 + pct * 0.43 : 8 + pct * 0.47);
    $('objectiveBar').style.width = progress.toFixed(1) + '%';

    $('exploredPct').textContent = pct + '%';
    $('parText').textContent = 'Par ' + s.par + ' steps';
    $('dailySeed').textContent = '#' + dailySeedNumber();

    setCheck('checkKey', s.keyHeld, 'Golden Key found');
    setCheck('checkGems', s.gemsCollected >= s.gemsTotal, 'Gems collected ' + s.gemsCollected + '/' + s.gemsTotal);
    setCheck('checkPortal', s.keyHeld, 'Portal unlocked');
    setCheck('checkEscaped', s.won, 'Escaped the level');

    $('threatSentries').textContent = s.sentries.length;
    $('threatTraps').textContent = s.traps.length;
    $('threatTeleporters').textContent = s.teleporters.length;

    $('btnFlare').textContent = 'Flare ×' + s.flares + ' (Space)';
    $('btnFog').textContent = 'Fog: ' + (s.fogOn ? 'On' : 'Off') + ' (F)';
    $('btnSound').textContent = 'Sound: ' + (MazeAudio.isEnabled() ? 'On' : 'Off') + ' (M)';
    $('btnPause').textContent = s.paused ? 'Resume (P)' : 'Pause (P)';

    var buttons = document.querySelectorAll('.biome-btn');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].classList.toggle('active', Number(buttons[i].getAttribute('data-level')) === s.levelIndex);
    }
    if (force) renderRecords();
  }

  function setCheck(id, done, label) {
    var el = $(id);
    if (!el) return;
    el.classList.toggle('done', !!done);
    el.querySelector('.check-label').textContent = label;
    el.querySelector('.check-mark').textContent = done ? '✓' : '○';
  }

  function renderRecords() {
    var body = $('recordsBody');
    if (!body) return;
    var records = loadRecords();
    var html = '';
    for (var i = 0; i < LEVELS.length; i++) {
      var rec = records[i];
      var name = MazeRender.BIOMES[LEVELS[i].biome].name;
      if (rec) {
        html += '<tr><td>' + name + '</td><td>' + rec.score.toLocaleString('en-US') + '</td><td>' + rec.emoji + '</td></tr>';
      } else {
        html += '<tr><td>' + name + '</td><td>—</td><td>—</td></tr>';
      }
    }
    body.innerHTML = html;
  }

  // ---- main loop ---------------------------------------------------------------

  function tick(nowMs) {
    requestAnimationFrame(tick);
    if (!state) return;
    var now = nowMs / 1000;
    var dt = Math.min(0.05, Math.max(0, now - (lastFrameAt || now)));
    lastFrameAt = now;
    state.nowSec = now;

    if (!state.paused && !state.won && !state.lost && !state.demoMode) {
      state.elapsed += dt;
      updatePlayer(state, dt);
      updateSentries(state, dt);
      updateTraps(state);
    } else if (state.demoMode) {
      // Demo scenes hold game time still; only ambient motes drift.
      state.dashing = state.elapsed < state.dashUntil;
    }

    for (var i = 0; i < state.motes.length; i++) {
      var m = state.motes[i];
      m.x += m.vx * dt * 10;
      m.y += m.vy * dt * 10;
      if (m.x < 0) m.x += 1;
      if (m.x > 1) m.x -= 1;
      if (m.y < 0) m.y += 1;
      if (m.y > 1) m.y -= 1;
    }
    // Staged demo popups persist for the still; live popups age out.
    if (!state.demoMode) {
      state.popups = state.popups.filter(function (p) { return now - p.bornAt < 1.5; });
    }

    var gameCanvas = $('gameCanvas');
    var mapCanvas = $('mapCanvas');
    state.view = MazeRender.drawScene(gameCanvas.getContext('2d'), gameCanvas, state, now);
    MazeRender.drawMinimap(mapCanvas.getContext('2d'), mapCanvas, state, now);

    hudTick++;
    if (hudTick % 6 === 0) updateHud(false);
  }

  // ---- input -------------------------------------------------------------------

  var KEY_DIRS = {
    ArrowUp: 'north', KeyW: 'north',
    ArrowRight: 'east', KeyD: 'east',
    ArrowDown: 'south', KeyS: 'south',
    ArrowLeft: 'west', KeyA: 'west'
  };

  function onKeyDown(ev) {
    if (!state) return;
    MazeAudio.unlock();
    var dirName = KEY_DIRS[ev.code];
    if (dirName) {
      ev.preventDefault();
      if (dirStack.indexOf(dirName) === -1) dirStack.push(dirName);
      return;
    }
    if (ev.code === 'Space') { ev.preventDefault(); useFlare(state); }
    else if (ev.code === 'KeyH') useHint(state);
    else if (ev.code === 'KeyF') { state.fogOn = !state.fogOn; updateHud(true); }
    else if (ev.code === 'KeyM') { MazeAudio.toggle(); updateHud(true); }
    else if (ev.code === 'KeyP') togglePause();
    else if (ev.code === 'Enter' && state.won) nextLevel();
    else if (ev.code === 'KeyR' && state.lost) restartLevel();
  }

  function onKeyUp(ev) {
    var dirName = KEY_DIRS[ev.code];
    if (!dirName) return;
    var idx = dirStack.indexOf(dirName);
    if (idx !== -1) dirStack.splice(idx, 1);
  }

  function togglePause() {
    if (!state || state.won || state.lost) return;
    state.paused = !state.paused;
    var banner = $('pauseBanner');
    if (banner) banner.classList.toggle('hidden', !state.paused);
    updateHud(true);
  }

  function nextLevel() {
    if (!state) return;
    var next = state.levelIndex + 1;
    if (next >= LEVELS.length) {
      startLevel(0, (Date.now() % 100000000) >>> 0, { difficulty: state.difficulty });
    } else {
      startLevel(next, (state.seed + 7919 * (next + 1)) >>> 0, { difficulty: state.difficulty, carryScore: 0 });
    }
    MazeAudio.click();
  }

  function restartLevel() {
    if (!state) return;
    startLevel(state.levelIndex, state.seed, { difficulty: state.difficulty, generator: state.generator, fogOn: state.fogOn });
    MazeAudio.click();
  }

  function onCanvasClick(ev) {
    if (!state || state.paused || state.won || state.lost || !state.view) return;
    MazeAudio.unlock();
    var rect = ev.target.getBoundingClientRect();
    var scaleX = ev.target.width / rect.width;
    var scaleY = ev.target.height / rect.height;
    var mx = (ev.clientX - rect.left) * scaleX;
    var my = (ev.clientY - rect.top) * scaleY;
    var view = state.view;
    var tx = Math.floor((mx - view.ox) / view.cell);
    var ty = Math.floor((my - view.oy) / view.cell);
    if (!MazeGen.inBounds(state.cols, state.rows, tx, ty)) return;
    var path = MazeGen.findPath(state.maze, state.player.x, state.player.y, tx, ty);
    if (path && path.length > 1) state.autoPath = path;
  }

  function bindUi() {
    $('btnNew').addEventListener('click', function () {
      MazeAudio.unlock();
      startLevel(state.levelIndex, (Date.now() % 100000000) >>> 0, { difficulty: state.difficulty, generator: chosenGenerator() });
      MazeAudio.click();
    });
    $('btnFlare').addEventListener('click', function () { MazeAudio.unlock(); useFlare(state); });
    $('btnHint').addEventListener('click', function () { MazeAudio.unlock(); useHint(state); });
    $('btnFog').addEventListener('click', function () { state.fogOn = !state.fogOn; updateHud(true); });
    $('btnPause').addEventListener('click', togglePause);
    $('btnSound').addEventListener('click', function () { MazeAudio.toggle(); updateHud(true); });
    $('btnSettings').addEventListener('click', function () {
      $('settingsDrawer').classList.toggle('hidden');
      MazeAudio.click();
    });
    $('selDifficulty').addEventListener('change', function (ev) {
      state.difficulty = ev.target.value;
      MazeAudio.click();
    });
    $('selGenerator').addEventListener('change', function () {
      startLevel(state.levelIndex, state.seed, { difficulty: state.difficulty, generator: chosenGenerator() });
    });
    $('btnDaily').addEventListener('click', function () {
      MazeAudio.unlock();
      startLevel(0, dailySeedNumber(), { difficulty: state.difficulty, generator: chosenGenerator() });
      MazeAudio.click();
    });
    $('btnNextLevel').addEventListener('click', nextLevel);
    $('btnReplay').addEventListener('click', restartLevel);
    $('btnCloseVictory').addEventListener('click', function () { $('victoryCard').classList.add('hidden'); });
    $('btnRetry').addEventListener('click', restartLevel);
    $('btnDefeatMenu').addEventListener('click', function () {
      startLevel(state.levelIndex, (Date.now() % 100000000) >>> 0, { difficulty: state.difficulty });
    });
    var buttons = document.querySelectorAll('.biome-btn');
    for (var i = 0; i < buttons.length; i++) {
      buttons[i].addEventListener('click', function (ev) {
        MazeAudio.unlock();
        var level = Number(ev.currentTarget.getAttribute('data-level'));
        startLevel(level, (Date.now() % 100000000) >>> 0, { difficulty: state.difficulty, generator: chosenGenerator() });
        MazeAudio.click();
      });
    }
    $('gameCanvas').addEventListener('click', onCanvasClick);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
  }

  function chosenGenerator() {
    var sel = $('selGenerator');
    if (!sel || sel.value === 'auto') return undefined;
    return sel.value;
  }

  function init() {
    bindUi();
    var seed = (Date.now() % 100000000) >>> 0;
    startLevel(0, seed, {});
    requestAnimationFrame(tick);
  }

  global.LumenMaze = {
    LEVELS: LEVELS,
    getState: function () { return state; },
    startLevel: startLevel,
    updateHud: updateHud,
    showVictoryCard: showVictoryCard,
    medalFor: medalFor,
    formatTime: formatTime,
    dailySeedNumber: dailySeedNumber,
    revealAround: revealAround,
    exploredPercent: exploredPercent,
    addPopup: addPopup,
    useFlare: useFlare,
    useHint: useHint
  };

  document.addEventListener('DOMContentLoaded', init);
})(typeof window !== 'undefined' ? window : globalThis);
