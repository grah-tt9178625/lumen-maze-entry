// LUMEN MAZE — Player Mechanics & Telemetry HUD, with the live half of
// Tactical AI & Hazard Simulation: sentry patrols and chases, spike
// cycles, teleporters, scoring, campaign flow and localStorage records.
// Rendering lives in maze-render.js; maze mathematics in
// maze-generators.js; sound in maze-audio.js.
(function (global) {
  'use strict';

  const Gen = global.LumenGen;
  const Render = global.LumenRender;
  const Audio = global.LumenAudio;

  const TRAP_CYCLE_MS = 2400;
  const HERO_STEP_MS = 135;
  const FLARE_DURATION_MS = 2000;
  const HINT_DURATION_MS = 5000;
  const TELEPORT_COOLDOWN_MS = 900;

  const SENTRY_SPEED_MS = { story: 540, normal: 440, hard: 345 };
  const SENTRY_BASE_COUNT = [2, 3, 4, 5];
  const TRAP_BASE_COUNT = [3, 4, 5, 6];
  const TELEPORTER_PAIRS = [1, 1, 2, 2];

  let settings = { difficulty: 'normal', generatorKey: 'backtracker', fogOn: true };
  let records = {};
  let state = null;
  let layout = null;
  let heldDirections = [];
  let lastFrameAt = 0;
  let hudTimerMs = 0;
  let toastTimer = null;
  let bumpSoundAt = 0;
  let sealedToastAt = 0;

  const el = {};
  function cacheElements() {
    const ids = [
      'mazeCanvas', 'mapCanvas', 'hudLevel', 'hudTime', 'hudMoves', 'hudScore',
      'hudHearts', 'hudGems', 'hudFlare', 'hudKey', 'objectiveText', 'objectiveFill',
      'biomeTag', 'exploredPct', 'parText', 'dailySeedText', 'checkKey', 'checkGems',
      'checkPortal', 'checkEscaped', 'recordsBody', 'threatSentries', 'threatTraps',
      'threatTeleporters', 'toast', 'settingsDrawer', 'difficultySelect', 'generatorSelect',
      'endCard', 'endTitle', 'endSubtitle', 'endMedal', 'endStars', 'endGems', 'endMoves',
      'endScore', 'endTime', 'effBar', 'effPct', 'gemBar', 'gemPct', 'btnNextLevel',
      'btnReplay', 'btnFlare', 'btnFog', 'btnPause', 'btnSound'
    ];
    ids.forEach(function (id) { el[id] = document.getElementById(id); });
  }

  // ------------------------------------------------------------------
  // Persistence: settings and per-biome best scores survive reloads.
  // ------------------------------------------------------------------
  function loadPersistedData() {
    try {
      const savedSettings = JSON.parse(global.localStorage.getItem('lumenMazeSettingsV3') || 'null');
      if (savedSettings) settings = Object.assign(settings, savedSettings);
      records = JSON.parse(global.localStorage.getItem('lumenMazeRecordsV3') || '{}') || {};
    } catch (err) {
      records = {};
    }
  }

  function saveSettings() {
    try { global.localStorage.setItem('lumenMazeSettingsV3', JSON.stringify(settings)); } catch (err) { /* storage unavailable */ }
  }

  function saveRecords() {
    try { global.localStorage.setItem('lumenMazeRecordsV3', JSON.stringify(records)); } catch (err) { /* storage unavailable */ }
  }

  function computeDailySeed(date) {
    const stamp = date.getFullYear() * 10000 + (date.getMonth() + 1) * 100 + date.getDate();
    return (stamp % 900000) + 100000;
  }

  function formatClock(ms) {
    const totalSeconds = Math.max(0, ms) / 1000;
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds - minutes * 60;
    return minutes + ':' + (seconds < 10 ? '0' : '') + seconds.toFixed(1);
  }

  function formatScore(value) {
    return Math.round(value).toLocaleString('en-US');
  }

  // ------------------------------------------------------------------
  // Level construction: maze, key, portal, gems, hazards, sentries.
  // Par is the honest optimum: start to key, then key to portal.
  // ------------------------------------------------------------------
  function buildLevelState(levelIndex, options) {
    const size = Gen.LEVEL_SIZES[levelIndex];
    const seed = options.seed;
    const maze = Gen.generateMaze(size.cols, size.rows, options.generatorKey, seed);
    const random = Gen.createSeededRandom(seed * 31 + levelIndex * 1013 + 77);
    const start = { x: 0, y: size.rows - 1 };
    const excluded = new Set([start.x + ',' + start.y]);
    const exitSpot = Gen.findFarthestCell(maze, start.x, start.y, excluded);
    const exit = { x: exitSpot.x, y: exitSpot.y };
    excluded.add(exit.x + ',' + exit.y);
    const keySpot = Gen.findFarthestCell(maze, exit.x, exit.y, excluded);
    const key = { x: keySpot.x, y: keySpot.y, taken: false };
    const distFromStart = Gen.computeBreadthFirstDistances(maze, start.x, start.y);
    const distFromKey = Gen.computeBreadthFirstDistances(maze, key.x, key.y);
    const par = distFromStart[key.y][key.x] + distFromKey[exit.y][exit.x];

    const gemsTotal = levelIndex < 2 ? 7 : 9;
    const gemSpots = Gen.pickSpreadCells(maze, random, gemsTotal, [start, key, exit], 4);
    const gems = gemSpots.map(function (spot, index) {
      return { x: spot.x, y: spot.y, value: index % 3 === 2 ? 300 : 150, taken: false };
    });

    const trapSpots = Gen.pickSpreadCells(maze, random, TRAP_BASE_COUNT[levelIndex] * 2, [start, key, exit].concat(gemSpots), 3)
      .filter(function (spot) { return distFromStart[spot.y][spot.x] >= 5; })
      .slice(0, TRAP_BASE_COUNT[levelIndex]);
    const traps = trapSpots.map(function (spot, index) {
      return { x: spot.x, y: spot.y, offset: index * 613, phase: 'down', phaseT: 0 };
    });

    const teleporters = [];
    const padAnchors = [start, key, exit].concat(gemSpots, trapSpots);
    for (let p = 0; p < TELEPORTER_PAIRS[levelIndex]; p++) {
      const pads = Gen.pickSpreadCells(maze, random, 2, padAnchors, 9);
      if (pads.length === 2) {
        teleporters.push({ ax: pads[0].x, ay: pads[0].y, bx: pads[1].x, by: pads[1].y });
        padAnchors.push(pads[0], pads[1]);
      }
    }

    let sentryCount = SENTRY_BASE_COUNT[levelIndex];
    if (options.difficulty === 'story') sentryCount = Math.max(1, sentryCount - 1);
    if (options.difficulty === 'hard') sentryCount += 1;
    const sentryHomes = Gen.pickSpreadCells(maze, random, sentryCount * 2, padAnchors, 5)
      .filter(function (spot) { return distFromStart[spot.y][spot.x] >= 8; })
      .slice(0, sentryCount);
    const sentries = sentryHomes.map(function (home) {
      const patrolOptions = Gen.collectCellsByDistance(maze, home.x, home.y, 5, 10);
      const far = patrolOptions.length ? patrolOptions[Gen.randomInt(random, patrolOptions.length)] : home;
      return {
        x: home.x, y: home.y, px: home.x, py: home.y,
        fromX: home.x, fromY: home.y, toX: home.x, toY: home.y,
        moving: false, moveT: 0, dir: 1, alert: false, alerted: false,
        frozen: false, lostSightMs: 0, path: [], pathIndex: 0,
        waypoints: [{ x: home.x, y: home.y }, { x: far.x, y: far.y }], waypointIndex: 1
      };
    });

    const motes = [];
    for (let i = 0; i < 38; i++) {
      motes.push({
        x: random() * size.cols, y: random() * size.rows,
        radius: 1 + random() * 1.8, phase: random() * Math.PI * 2, speed: 0.6 + random() * 0.9
      });
    }

    const fresh = {
      levelIndex: levelIndex, biomeIndex: levelIndex, maze: maze, seed: seed,
      generatorKey: options.generatorKey, difficulty: options.difficulty,
      start: start, exit: exit, key: key, gems: gems, traps: traps,
      teleporters: teleporters, sentries: sentries, motes: motes,
      hero: {
        x: start.x, y: start.y, px: start.x, py: start.y,
        fromX: start.x, fromY: start.y, toX: start.x, toY: start.y,
        moving: false, moveT: 0, dir: 1, trail: []
      },
      hasKey: false, hearts: 3, moves: 0, par: par, displayPar: par,
      score: 0, gemsGot: 0, gemsTotal: gems.length, flares: 3,
      elapsedMs: 0, clockMs: 0, paused: false, finished: false, escaped: false,
      fogOn: settings.fogOn, hintUntil: 0, hintPath: null,
      flareUntil: 0, flareActive: false, flareX: start.x, flareY: start.y,
      freezeUntil: 0, invulnUntil: 0, invulnerable: false,
      teleportReadyAt: 0, guardianAlert: false,
      explored: new Set(), traveledSet: new Set(), trailPath: [{ x: start.x, y: start.y }],
      popups: [], autoPath: [], demo: false, victory: null,
      distFromStart: distFromStart, distFromKey: distFromKey,
      dailySeed: computeDailySeed(new Date())
    };
    fresh.traveledSet.add(start.x + ',' + start.y);
    markExploredAround(fresh, start.x, start.y, 3);
    updateTrapPhases(fresh);
    return fresh;
  }

  function markExploredAround(target, centerX, centerY, radius) {
    const maze = target.maze;
    const seen = new Set([centerX + ',' + centerY]);
    let frontier = [{ x: centerX, y: centerY }];
    target.explored.add(centerX + ',' + centerY);
    for (let depth = 0; depth < radius; depth++) {
      const next = [];
      frontier.forEach(function (spot) {
        Gen.openNeighbours(maze.cells, maze.cols, maze.rows, spot.x, spot.y).forEach(function (n) {
          const key = n.x + ',' + n.y;
          if (!seen.has(key)) {
            seen.add(key);
            target.explored.add(key);
            next.push(n);
          }
        });
      });
      frontier = next;
    }
  }

  function updateTrapPhases(target) {
    target.traps.forEach(function (trap) {
      const t = (target.clockMs + trap.offset) % TRAP_CYCLE_MS;
      if (t < 1200) { trap.phase = 'down'; trap.phaseT = t / 1200; }
      else if (t < 1650) { trap.phase = 'warn'; trap.phaseT = (t - 1200) / 450; }
      else { trap.phase = 'up'; trap.phaseT = (t - 1650) / 750; }
    });
  }

  // ------------------------------------------------------------------
  // Hero movement: one grid step at a time, smoothly tweened, driven
  // by held keys or by a click-to-walk path.
  // ------------------------------------------------------------------
  function tryStartHeroStep(dirIndex) {
    const hero = state.hero;
    if (hero.moving || state.finished) return;
    hero.dir = dirIndex;
    if (!Gen.canStep(state.maze.cells, state.maze.cols, state.maze.rows, hero.x, hero.y, dirIndex)) {
      if (state.clockMs - bumpSoundAt > 220) {
        bumpSoundAt = state.clockMs;
        Audio.playBumpSound();
      }
      state.autoPath = [];
      return;
    }
    const dir = Gen.DIRECTIONS[dirIndex];
    hero.fromX = hero.x;
    hero.fromY = hero.y;
    hero.toX = hero.x + dir.dx;
    hero.toY = hero.y + dir.dy;
    hero.moving = true;
    hero.moveT = 0;
  }

  function updateHeroTween(dt) {
    const hero = state.hero;
    hero.trail.push({ x: hero.px, y: hero.py });
    if (hero.trail.length > 14) hero.trail.shift();
    if (!hero.moving) {
      if (state.autoPath.length > 0) {
        const next = state.autoPath[0];
        const dx = next.x - hero.x;
        const dy = next.y - hero.y;
        const dirIndex = Gen.DIRECTIONS.findIndex(function (d) { return d.dx === dx && d.dy === dy; });
        if (dirIndex >= 0) {
          state.autoPath.shift();
          tryStartHeroStep(dirIndex);
        } else {
          state.autoPath = [];
        }
      } else if (heldDirections.length > 0) {
        tryStartHeroStep(heldDirections[heldDirections.length - 1]);
      }
      return;
    }
    hero.moveT += dt / HERO_STEP_MS;
    if (hero.moveT >= 1) {
      hero.px = hero.toX;
      hero.py = hero.toY;
      hero.x = hero.toX;
      hero.y = hero.toY;
      hero.moving = false;
      onHeroArriveCell();
    } else {
      hero.px = hero.fromX + (hero.toX - hero.fromX) * hero.moveT;
      hero.py = hero.fromY + (hero.toY - hero.fromY) * hero.moveT;
    }
  }

  function addScorePopup(x, y, text, color) {
    state.popups.push({ x: x, y: y, text: text, color: color || '#ffd970', bornMs: state.clockMs });
  }

  function onHeroArriveCell() {
    const hero = state.hero;
    state.moves++;
    state.traveledSet.add(hero.x + ',' + hero.y);
    state.trailPath.push({ x: hero.x, y: hero.y });
    markExploredAround(state, hero.x, hero.y, 3);
    Audio.playStepSound();

    state.gems.forEach(function (gem) {
      if (!gem.taken && gem.x === hero.x && gem.y === hero.y) {
        gem.taken = true;
        state.gemsGot++;
        state.score += gem.value;
        addScorePopup(gem.x, gem.y, '+' + gem.value, gem.value >= 300 ? '#ff9ae2' : '#ffd970');
        Audio.playGemSound(gem.value >= 300);
      }
    });

    if (!state.key.taken && state.key.x === hero.x && state.key.y === hero.y) {
      state.key.taken = true;
      state.hasKey = true;
      state.score += 250;
      addScorePopup(hero.x, hero.y, 'KEY +250', '#ffd970');
      Audio.playKeySound();
      showToast('Golden Key claimed — the portal is open!');
    }

    if (state.clockMs >= state.teleportReadyAt) {
      for (let i = 0; i < state.teleporters.length; i++) {
        const pair = state.teleporters[i];
        let dest = null;
        if (pair.ax === hero.x && pair.ay === hero.y) dest = { x: pair.bx, y: pair.by };
        if (pair.bx === hero.x && pair.by === hero.y) dest = { x: pair.ax, y: pair.ay };
        if (dest) {
          hero.x = dest.x; hero.y = dest.y; hero.px = dest.x; hero.py = dest.y;
          hero.fromX = dest.x; hero.fromY = dest.y; hero.toX = dest.x; hero.toY = dest.y;
          hero.trail = [];
          state.autoPath = [];
          state.traveledSet.add(dest.x + ',' + dest.y);
          state.trailPath.push({ x: dest.x, y: dest.y });
          markExploredAround(state, dest.x, dest.y, 3);
          state.teleportReadyAt = state.clockMs + TELEPORT_COOLDOWN_MS;
          addScorePopup(dest.x, dest.y, 'WARP', '#8ef3ff');
          Audio.playTeleportSound();
          break;
        }
      }
    }

    if (hero.x === state.exit.x && hero.y === state.exit.y) {
      if (state.hasKey) {
        finishLevel(true);
      } else if (state.clockMs - sealedToastAt > 1800) {
        sealedToastAt = state.clockMs;
        showToast('The portal is sealed — find the Golden Key first.');
        Audio.playBumpSound();
      }
    }
    refreshHud();
  }

  // ------------------------------------------------------------------
  // Hazards: spikes bite on their up-beat; a sentry's touch sends the
  // hero back to the entrance with one heart fewer.
  // ------------------------------------------------------------------
  function loseHeart(cause, respawn) {
    if (state.invulnerable || state.finished) return;
    state.hearts--;
    Audio.playHurtSound();
    addScorePopup(state.hero.x, state.hero.y, '-1 ♥', '#ff7b8a');
    if (state.hearts <= 0) {
      finishLevel(false);
      refreshHud();
      return;
    }
    state.invulnUntil = state.clockMs + 2000;
    if (respawn) {
      const hero = state.hero;
      hero.x = state.start.x; hero.y = state.start.y;
      hero.px = state.start.x; hero.py = state.start.y;
      hero.fromX = state.start.x; hero.fromY = state.start.y;
      hero.toX = state.start.x; hero.toY = state.start.y;
      hero.moving = false;
      hero.trail = [];
      state.autoPath = [];
      state.trailPath = [{ x: state.start.x, y: state.start.y }];
      state.sentries.forEach(function (sentry) { sentry.alert = false; sentry.alerted = false; sentry.path = []; });
      showToast(cause === 'sentry' ? 'Caught by a sentry! Back to the entrance.' : 'Ouch! Back to the entrance.');
    } else {
      showToast('Spikes! One heart lost.');
    }
    refreshHud();
  }

  function checkHazardContact() {
    if (state.finished) return;
    state.invulnerable = state.clockMs < state.invulnUntil;
    const hero = state.hero;
    state.traps.forEach(function (trap) {
      if (trap.phase === 'up' && trap.x === hero.x && trap.y === hero.y && !hero.moving) {
        Audio.playTrapSound();
        loseHeart('spikes', false);
      }
    });
    state.sentries.forEach(function (sentry) {
      if (sentry.frozen) return;
      const dx = sentry.px - hero.px;
      const dy = sentry.py - hero.py;
      if (dx * dx + dy * dy < 0.16) loseHeart('sentry', true);
    });
  }

  // ------------------------------------------------------------------
  // Sentry brain: patrol between waypoints; a hero inside the red
  // vision cone with clear line of sight triggers a chase.
  // ------------------------------------------------------------------
  function hasLineOfSight(fromX, fromY, toX, toY) {
    const steps = 16;
    let prevCellX = Math.floor(fromX);
    let prevCellY = Math.floor(fromY);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps;
      const px = fromX + (toX - fromX) * t;
      const py = fromY + (toY - fromY) * t;
      const cellX = Math.floor(px);
      const cellY = Math.floor(py);
      if (cellX === prevCellX && cellY === prevCellY) continue;
      const stepX = cellX - prevCellX;
      const stepY = cellY - prevCellY;
      if (Math.abs(stepX) + Math.abs(stepY) === 1) {
        const dirIndex = Gen.DIRECTIONS.findIndex(function (d) { return d.dx === stepX && d.dy === stepY; });
        if (!Gen.canStep(state.maze.cells, state.maze.cols, state.maze.rows, prevCellX, prevCellY, dirIndex)) return false;
      } else {
        return false;
      }
      prevCellX = cellX;
      prevCellY = cellY;
    }
    return true;
  }

  function sentryCanSeeHero(sentry) {
    const hero = state.hero;
    const dx = (hero.px + 0.5) - (sentry.px + 0.5);
    const dy = (hero.py + 0.5) - (sentry.py + 0.5);
    const distance = Math.sqrt(dx * dx + dy * dy);
    if (distance > 4.2) return false;
    if (distance < 0.6) return true;
    const facing = [ -Math.PI / 2, 0, Math.PI / 2, Math.PI ][sentry.dir];
    let diff = Math.atan2(dy, dx) - facing;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    if (Math.abs(diff) > 0.66) return false;
    return hasLineOfSight(sentry.px + 0.5, sentry.py + 0.5, hero.px + 0.5, hero.py + 0.5);
  }

  function planSentryPath(sentry, targetX, targetY) {
    const path = Gen.computeBreadthFirstPath(state.maze, sentry.x, sentry.y, targetX, targetY);
    sentry.path = path ? path.slice(1) : [];
    sentry.pathIndex = 0;
  }

  function updateSentry(sentry, dt) {
    sentry.frozen = state.clockMs < state.freezeUntil;
    if (sentry.frozen) return;
    const seesHero = sentryCanSeeHero(sentry);
    if (seesHero) {
      sentry.lostSightMs = 0;
      if (!sentry.alert) {
        sentry.alert = true;
        if (!sentry.alerted) {
          sentry.alerted = true;
          Audio.playAlertSound();
        }
      }
    } else {
      sentry.lostSightMs += dt;
      if (sentry.lostSightMs > 1600) {
        sentry.alert = false;
        sentry.alerted = false;
      }
    }
    if (!sentry.moving) {
      if (sentry.alert) {
        planSentryPath(sentry, state.hero.x, state.hero.y);
      } else if (sentry.pathIndex >= sentry.path.length) {
        const waypoint = sentry.waypoints[sentry.waypointIndex % sentry.waypoints.length];
        sentry.waypointIndex++;
        planSentryPath(sentry, waypoint.x, waypoint.y);
      }
      if (sentry.pathIndex < sentry.path.length) {
        const next = sentry.path[sentry.pathIndex++];
        const dirIndex = Gen.DIRECTIONS.findIndex(function (d) {
          return sentry.x + d.dx === next.x && sentry.y + d.dy === next.y;
        });
        if (dirIndex >= 0) {
          sentry.dir = dirIndex;
          sentry.fromX = sentry.x;
          sentry.fromY = sentry.y;
          sentry.toX = next.x;
          sentry.toY = next.y;
          sentry.moving = true;
          sentry.moveT = 0;
        }
      }
      return;
    }
    const interval = SENTRY_SPEED_MS[state.difficulty] * (sentry.alert ? 0.72 : 1);
    sentry.moveT += dt / interval;
    if (sentry.moveT >= 1) {
      sentry.x = sentry.toX;
      sentry.y = sentry.toY;
      sentry.px = sentry.toX;
      sentry.py = sentry.toY;
      sentry.moving = false;
    } else {
      sentry.px = sentry.fromX + (sentry.toX - sentry.fromX) * sentry.moveT;
      sentry.py = sentry.fromY + (sentry.toY - sentry.fromY) * sentry.moveT;
    }
  }

  // ------------------------------------------------------------------
  // Tools: flare, hint, fog, pause, sound.
  // ------------------------------------------------------------------
  function useFlare() {
    if (!state || state.finished || state.paused) return;
    if (state.flares <= 0) {
      showToast('No flares left — the dark is yours to brave.');
      return;
    }
    state.flares--;
    state.flareUntil = state.clockMs + FLARE_DURATION_MS;
    state.freezeUntil = state.clockMs + FLARE_DURATION_MS;
    state.flareX = state.hero.x;
    state.flareY = state.hero.y;
    markExploredAround(state, state.hero.x, state.hero.y, 6);
    addScorePopup(state.hero.x, state.hero.y, 'FLARE', '#ffe9a3');
    Audio.playFlareSound();
    refreshHud();
  }

  function computeHintPath() {
    const target = state.hasKey ? state.exit : state.key;
    return Gen.computeBreadthFirstPath(state.maze, state.hero.x, state.hero.y, target.x, target.y);
  }

  function showHint() {
    if (!state || state.finished) return;
    state.hintUntil = state.clockMs + HINT_DURATION_MS;
    state.hintPath = computeHintPath();
    Audio.playTone(987.77, 160, 'sine', 0.12);
  }

  function toggleFog() {
    settings.fogOn = !settings.fogOn;
    state.fogOn = settings.fogOn;
    saveSettings();
    refreshHud();
  }

  function togglePause() {
    if (!state || state.finished) return;
    state.paused = !state.paused;
    refreshHud();
  }

  function toggleSound() {
    Audio.toggleMute();
    refreshHud();
  }

  function showToast(text) {
    if (!el.toast) return;
    el.toast.textContent = text;
    el.toast.classList.add('visible');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { el.toast.classList.remove('visible'); }, 2600);
  }

  // ------------------------------------------------------------------
  // Scoring and the victory card.
  // ------------------------------------------------------------------
  function medalForStars(stars) {
    if (stars >= 3) return { emoji: '🥇', label: 'Gold Medal' };
    if (stars === 2) return { emoji: '🥈', label: 'Silver Medal' };
    if (stars === 1) return { emoji: '🥉', label: 'Bronze Medal' };
    return { emoji: '✦', label: 'No Medal' };
  }

  function finishLevel(escaped) {
    state.finished = true;
    state.escaped = escaped;
    state.autoPath = [];
    if (escaped) {
      const seconds = state.elapsedMs / 1000;
      const parTime = state.par * 0.55;
      const timeBonus = Math.max(0, Math.min(800, Math.round((parTime * 2 - seconds) * 4)));
      const moveBonus = state.moves <= state.par ? 500 : Math.max(0, 500 - (state.moves - state.par) * 6);
      state.score += timeBonus + moveBonus;
      const gemRatio = state.gemsTotal ? state.gemsGot / state.gemsTotal : 0;
      let stars = 1;
      if (gemRatio >= 0.7 && state.moves <= state.par * 1.25) stars = 3;
      else if (gemRatio >= 0.4 || state.moves <= state.par * 1.5) stars = 2;
      const medal = medalForStars(stars);
      state.victory = {
        stars: stars, medal: medal, timeBonus: timeBonus, moveBonus: moveBonus,
        efficiency: Math.min(100, Math.round(state.par / Math.max(1, state.moves) * 100)),
        gemHaul: Math.round(gemRatio * 100)
      };
      const record = records[state.levelIndex] || { best: 0, medal: '' };
      if (state.score > record.best) {
        records[state.levelIndex] = { best: state.score, medal: medal.emoji };
        saveRecords();
      }
      Audio.playPortalSound();
      setTimeout(function () { Audio.playVictorySound(); }, 350);
    } else {
      state.victory = { stars: 0, medal: medalForStars(0), timeBonus: 0, moveBonus: 0, efficiency: 0, gemHaul: 0 };
      Audio.playDefeatSound();
    }
    showEndCard();
    refreshHud();
  }

  function starText(stars) {
    let text = '';
    for (let i = 0; i < 3; i++) text += i < stars ? '★' : '☆';
    return text;
  }

  function showEndCard() {
    const victory = state.victory;
    const biome = Render.BIOMES[state.biomeIndex];
    el.endTitle.textContent = state.escaped ? 'Level Complete' : 'The Maze Prevails';
    el.endSubtitle.textContent = state.escaped
      ? biome.name + ' cleared — the lantern burns brighter.'
      : 'Your lantern guttered out in ' + biome.name + '.';
    el.endMedal.textContent = victory.medal.emoji + ' ' + victory.medal.label;
    el.endStars.textContent = starText(victory.stars);
    el.endGems.textContent = state.gemsGot + '/' + state.gemsTotal;
    el.endMoves.textContent = state.moves + '/' + state.displayPar;
    el.endScore.textContent = formatScore(state.score);
    el.endTime.textContent = formatClock(state.elapsedMs);
    el.effBar.style.width = victory.efficiency + '%';
    el.effPct.textContent = victory.efficiency + '%';
    el.gemBar.style.width = victory.gemHaul + '%';
    el.gemPct.textContent = victory.gemHaul + '%';
    if (state.escaped && state.levelIndex < 3) {
      el.btnNextLevel.textContent = 'Next Level ▸';
      el.btnNextLevel.style.display = '';
    } else if (state.escaped) {
      el.btnNextLevel.textContent = 'Campaign Complete — Play Again';
      el.btnNextLevel.style.display = '';
    } else {
      el.btnNextLevel.style.display = 'none';
    }
    el.btnReplay.textContent = state.escaped ? 'Replay Level' : 'Try Again';
    el.endCard.classList.add('visible');
  }

  function hideEndCard() {
    el.endCard.classList.remove('visible');
  }

  // ------------------------------------------------------------------
  // HUD and side panels.
  // ------------------------------------------------------------------
  function refreshHud() {
    if (!state) return;
    const biome = Render.BIOMES[state.biomeIndex];
    el.hudLevel.textContent = (state.levelIndex + 1) + '/4';
    el.hudTime.textContent = formatClock(state.elapsedMs);
    el.hudMoves.textContent = state.moves + ' / ' + state.displayPar;
    el.hudScore.textContent = formatScore(state.score);
    let heartsHtml = '';
    for (let i = 0; i < 3; i++) {
      heartsHtml += '<span class="' + (i < state.hearts ? 'heart-on' : 'heart-off') + '">♥</span>';
    }
    el.hudHearts.innerHTML = heartsHtml;
    el.hudGems.textContent = state.gemsGot + '/' + state.gemsTotal;
    el.hudFlare.textContent = '×' + state.flares;
    el.hudKey.textContent = state.hasKey ? 'HELD' : 'LOCKED';
    el.hudKey.classList.toggle('held', state.hasKey);

    el.objectiveText.textContent = state.hasKey ? 'Escape through the portal!' : 'Objective: Find the Golden Key';
    el.biomeTag.textContent = biome.name;
    const heroDistToKey = state.distFromKey[state.hero.y][state.hero.x];
    const heroDistFromStart = state.distFromStart[state.hero.y][state.hero.x];
    let progress = 0;
    if (state.hasKey) {
      const keyToExit = state.distFromKey[state.exit.y][state.exit.x];
      const heroToExit = Gen.computeBreadthFirstDistances(state.maze, state.exit.x, state.exit.y)[state.hero.y][state.hero.x];
      progress = 50 + 50 * (keyToExit > 0 ? Math.max(0, 1 - heroToExit / keyToExit) : 1);
    } else {
      const startToKey = state.distFromStart[state.key.y][state.key.x];
      progress = startToKey > 0 ? 50 * Math.max(0, Math.min(1, heroDistFromStart / startToKey)) : 0;
      void heroDistToKey;
    }
    el.objectiveFill.style.width = Math.round(progress) + '%';

    const totalCells = state.maze.cols * state.maze.rows;
    el.exploredPct.textContent = Math.round(state.explored.size / totalCells * 100) + '%';
    el.parText.textContent = 'Par ' + state.displayPar + ' steps';
    el.dailySeedText.textContent = 'Daily Seed #' + state.dailySeed;
    setChecklistItem(el.checkKey, state.hasKey, 'Golden Key found');
    setChecklistItem(el.checkGems, state.gemsGot >= state.gemsTotal, 'Gems collected ' + state.gemsGot + '/' + state.gemsTotal);
    setChecklistItem(el.checkPortal, state.hasKey, 'Portal unlocked');
    setChecklistItem(el.checkEscaped, state.escaped, 'Escaped the level');
    el.threatSentries.textContent = state.sentries.length;
    el.threatTraps.textContent = state.traps.length;
    el.threatTeleporters.textContent = state.teleporters.length;

    el.btnFlare.textContent = 'Flare ×' + state.flares + ' (Space)';
    el.btnFog.textContent = 'Fog: ' + (state.fogOn ? 'On' : 'Off') + ' (F)';
    el.btnPause.textContent = (state.paused ? 'Resume' : 'Pause') + ' (P)';
    el.btnSound.textContent = 'Sound: ' + (Audio.isMuted() ? 'Off' : 'On') + ' (M)';
    document.querySelectorAll('.biome-btn').forEach(function (button) {
      button.classList.toggle('active', Number(button.getAttribute('data-level')) === state.levelIndex);
    });
    renderRecordsTable();
  }

  function setChecklistItem(node, done, label) {
    node.innerHTML = '<span class="check-mark">' + (done ? '☑' : '☐') + '</span> ' + label;
    node.classList.toggle('done', done);
  }

  function renderRecordsTable() {
    let html = '';
    Render.BIOMES.forEach(function (biome, index) {
      const record = records[index];
      html += '<tr><td>' + biome.name + '</td><td>' + (record ? formatScore(record.best) : '—') + '</td><td>' + (record ? record.medal : '—') + '</td></tr>';
    });
    el.recordsBody.innerHTML = html;
  }

  // ------------------------------------------------------------------
  // Frame loop.
  // ------------------------------------------------------------------
  function updateWorld(dt) {
    state.clockMs += dt;
    if (!state.finished) state.elapsedMs += dt;
    state.flareActive = state.clockMs < state.flareUntil;
    state.invulnerable = state.clockMs < state.invulnUntil;
    updateHeroTween(dt);
    state.sentries.forEach(function (sentry) { updateSentry(sentry, dt); });
    updateTrapPhases(state);
    checkHazardContact();
    const distToExit = Math.abs(state.hero.x - state.exit.x) + Math.abs(state.hero.y - state.exit.y);
    state.guardianAlert = !state.hasKey && distToExit <= 3;
    if (state.clockMs < state.hintUntil) {
      state.hintPath = computeHintPath();
    } else {
      state.hintPath = null;
    }
    state.popups = state.popups.filter(function (popup) { return state.clockMs - popup.bornMs < 1600; });
    hudTimerMs += dt;
    if (hudTimerMs > 120) {
      hudTimerMs = 0;
      refreshHud();
    }
  }

  function renderFrame() {
    const ctx = el.mazeCanvas.getContext('2d');
    Render.drawMazeScene(ctx, state, layout);
    const mapCtx = el.mapCanvas.getContext('2d');
    Render.drawExplorerMap(mapCtx, state);
  }

  function frameLoop(timestamp) {
    global.requestAnimationFrame(frameLoop);
    if (!state) return;
    const dt = Math.min(50, lastFrameAt ? timestamp - lastFrameAt : 16);
    lastFrameAt = timestamp;
    if (!state.paused && !state.demo) updateWorld(dt);
    renderFrame();
  }

  // ------------------------------------------------------------------
  // Level flow and input wiring.
  // ------------------------------------------------------------------
  function startLevel(levelIndex, options) {
    const opts = options || {};
    const seed = opts.seed !== undefined ? opts.seed : (computeDailySeed(new Date()) * 1000 + levelIndex * 7919);
    state = buildLevelState(levelIndex, {
      seed: seed,
      generatorKey: opts.generatorKey || settings.generatorKey,
      difficulty: opts.difficulty || settings.difficulty
    });
    layout = Render.computeMazeLayout(el.mazeCanvas, state.maze.cols, state.maze.rows);
    heldDirections = [];
    hideEndCard();
    refreshHud();
    renderFrame();
    return state;
  }

  function startRandomMaze() {
    const seed = Math.floor(Math.random() * 900000000) + 1000;
    startLevel(state.levelIndex, { seed: seed });
    showToast('A new ' + Render.BIOMES[state.biomeIndex].name + ' maze takes shape.');
  }

  const KEY_DIRECTIONS = {
    ArrowUp: 0, KeyW: 0, ArrowRight: 1, KeyD: 1, ArrowDown: 2, KeyS: 2, ArrowLeft: 3, KeyA: 3
  };

  function onKeyDown(event) {
    Audio.ensureAudioContext();
    if (event.code in KEY_DIRECTIONS) {
      event.preventDefault();
      const dir = KEY_DIRECTIONS[event.code];
      if (!heldDirections.includes(dir)) heldDirections.push(dir);
      state.autoPath = [];
      return;
    }
    if (event.code === 'Space') { event.preventDefault(); useFlare(); }
    else if (event.code === 'KeyH') showHint();
    else if (event.code === 'KeyF') toggleFog();
    else if (event.code === 'KeyP') togglePause();
    else if (event.code === 'KeyM') toggleSound();
  }

  function onKeyUp(event) {
    if (event.code in KEY_DIRECTIONS) {
      const dir = KEY_DIRECTIONS[event.code];
      heldDirections = heldDirections.filter(function (d) { return d !== dir; });
    }
  }

  function onCanvasClick(event) {
    Audio.ensureAudioContext();
    if (!state || state.finished || state.paused) return;
    const rect = el.mazeCanvas.getBoundingClientRect();
    const scaleX = el.mazeCanvas.width / rect.width;
    const scaleY = el.mazeCanvas.height / rect.height;
    const px = (event.clientX - rect.left) * scaleX;
    const py = (event.clientY - rect.top) * scaleY;
    const cellX = Math.floor((px - layout.offsetX) / layout.cell);
    const cellY = Math.floor((py - layout.offsetY) / layout.cell);
    if (cellX < 0 || cellY < 0 || cellX >= state.maze.cols || cellY >= state.maze.rows) return;
    const path = Gen.computeBreadthFirstPath(state.maze, state.hero.x, state.hero.y, cellX, cellY);
    if (path && path.length > 1) state.autoPath = path.slice(1);
  }

  function wireInterface() {
    document.querySelectorAll('.biome-btn').forEach(function (button) {
      button.addEventListener('click', function () {
        Audio.ensureAudioContext();
        startLevel(Number(button.getAttribute('data-level')));
      });
    });
    document.getElementById('btnNew').addEventListener('click', function () { Audio.ensureAudioContext(); startRandomMaze(); });
    el.btnFlare.addEventListener('click', function () { Audio.ensureAudioContext(); useFlare(); });
    document.getElementById('btnHint').addEventListener('click', function () { Audio.ensureAudioContext(); showHint(); });
    el.btnFog.addEventListener('click', toggleFog);
    el.btnPause.addEventListener('click', togglePause);
    el.btnSound.addEventListener('click', toggleSound);
    document.getElementById('btnSettings').addEventListener('click', function () {
      el.settingsDrawer.classList.toggle('open');
    });
    el.difficultySelect.value = settings.difficulty;
    el.generatorSelect.value = settings.generatorKey;
    el.difficultySelect.addEventListener('change', function () {
      settings.difficulty = el.difficultySelect.value;
      state.difficulty = settings.difficulty;
      saveSettings();
      showToast('Difficulty set — sentries adjust at once.');
    });
    el.generatorSelect.addEventListener('change', function () {
      settings.generatorKey = el.generatorSelect.value;
      saveSettings();
      startRandomMaze();
    });
    el.btnNextLevel.addEventListener('click', function () {
      const next = state.levelIndex < 3 ? state.levelIndex + 1 : 0;
      startLevel(next);
    });
    el.btnReplay.addEventListener('click', function () {
      startLevel(state.levelIndex, { seed: state.seed });
    });
    el.mazeCanvas.addEventListener('click', onCanvasClick);
    document.addEventListener('keydown', onKeyDown);
    document.addEventListener('keyup', onKeyUp);
  }

  function bootGame() {
    cacheElements();
    loadPersistedData();
    wireInterface();
    const params = new URLSearchParams(global.location.search);
    const scene = params.get('scene');
    if (scene && global.LumenDemo) {
      global.LumenDemo.applyScene(scene);
    } else {
      startLevel(0);
    }
    global.requestAnimationFrame(frameLoop);
  }

  // Demo staging hooks used by demo-scenes.js for screenshots.
  global.LumenGame = {
    startLevel: startLevel,
    getState: function () { return state; },
    getLayout: function () { return layout; },
    refreshHud: refreshHud,
    renderFrame: renderFrame,
    computeHintPath: computeHintPath,
    markExploredAround: function (x, y, radius) { markExploredAround(state, x, y, radius); },
    addScorePopup: addScorePopup,
    setDemoClock: function (clockMs, elapsedMs) {
      state.demo = true;
      state.clockMs = clockMs;
      state.elapsedMs = elapsedMs;
      state.flareActive = state.clockMs < state.flareUntil;
      state.invulnerable = false;
    },
    relayout: function () {
      layout = Render.computeMazeLayout(el.mazeCanvas, state.maze.cols, state.maze.rows);
    },
    finishLevelForDemo: function () {
      state.finished = true;
      state.escaped = true;
      showEndCard();
      refreshHud();
      renderFrame();
    }
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', bootGame);
  } else {
    bootGame();
  }
})(typeof window !== 'undefined' ? window : globalThis);
