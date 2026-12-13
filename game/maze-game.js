/* LUMEN MAZE — maze-game.js (v3.3 final sprint)
   Game state and rules: hero movement with an input queue and smooth
   interpolation, sentry patrol AI, trap/teleporter/gem/key interactions,
   the Flare tactical item (wide light pulse + 2 s sentry freeze, 3
   charges per run), floating score popups, hearts and scoring, the
   4-level biome campaign, HUD wiring, records and medals, pause, the
   settings drawer, and the main animation loop. Lantern fog of war is
   ON by default; F toggles it. */
'use strict';

var GAME_VERSION = '3.3';

var DIFFICULTIES = [
  { name: 'Sprout', w: 15, h: 11 },
  { name: 'Wanderer', w: 23, h: 17 },
  { name: 'Labyrinth', w: 31, h: 23 },
  { name: 'Abyss', w: 43, h: 31 }
];
var BIOME_ORDER = ['ember', 'frost', 'verdant', 'abyss'];
var LEVEL_DIFFICULTY = [1, 1, 2, 3];
var FLARE_CHARGES_PER_RUN = 3;
var FLARE_FREEZE_MS = 2000;
var FLARE_REVEAL_RADIUS = 7;

var game = {
  level: null, palette: biomePalette('ember'), biome: 'ember',
  levelIndex: 0, difficulty: 1, generator: 'dfs',
  hero: { x: 0, y: 0, px: 0, py: 0, dir: 1 },
  queue: [], trail: [], particles: [], popups: [],
  hasKey: false, gemsTaken: [], gemsGot: 0, trapFlash: {},
  moves: 0, score: 0, hearts: 3, startedAt: 0, elapsed: 0,
  paused: false, finished: false, fog: true,
  flareCharges: FLARE_CHARGES_PER_RUN, flareUntil: 0, flareStartedAt: 0,
  hintPath: null, hintUntil: 0, invulnerableUntil: 0,
  visited: null, seen: null, cell: 24, seed: 20261213
};

function $(id) { return document.getElementById(id); }
function fmtTime(ms) {
  var s = Math.floor(ms / 1000), m = Math.floor(s / 60);
  return m + ':' + String(s % 60).padStart(2, '0') + '.' + Math.floor(ms % 1000 / 100);
}

/* ---------- level lifecycle ---------- */

function startLevel(levelIndex, keepScore) {
  game.levelIndex = levelIndex;
  game.biome = BIOME_ORDER[levelIndex];
  game.palette = biomePalette(game.biome);
  var diff = DIFFICULTIES[game.difficulty];
  game.level = buildLevel(diff.w, diff.h, game.generator, game.seed + levelIndex * 7919, levelIndex);
  game.hero = { x: 0, y: 0, px: 0, py: 0, dir: 1 };
  game.queue = []; game.trail = []; game.particles = []; game.popups = [];
  game.hasKey = false; game.gemsGot = 0;
  game.gemsTaken = game.level.gems.map(function () { return false; });
  game.trapFlash = {};
  game.moves = 0; game.hearts = 3;
  game.flareCharges = FLARE_CHARGES_PER_RUN; game.flareUntil = 0; game.flareStartedAt = 0;
  if (!keepScore) game.score = 0;
  game.elapsed = 0; game.startedAt = performance.now();
  game.paused = false; game.finished = false;
  game.hintPath = null; game.hintUntil = 0; game.invulnerableUntil = 0;
  game.visited = new Uint8Array(game.level.w * game.level.h);
  game.seen = new Uint8Array(game.level.w * game.level.h);
  markExplored();
  $('overlay').classList.add('hidden');
  syncBiomeButtons();
  updateHud();
  toast('Level ' + (levelIndex + 1) + ' — ' + game.palette.name + '. Find the Golden Key!');
}

function restartLevel() { startLevel(game.levelIndex, true); }

/* The hero's lantern lights the cells it stands on (visited) and
   glimpses a 5×5 patch around them (seen) — the explorer's map and the
   fog both read this real exploration progress. */
function markExplored() {
  var w = game.level.w, h = game.level.h, hx = game.hero.x, hy = game.hero.y;
  game.visited[hy * w + hx] = 1;
  for (var dy = -2; dy <= 2; dy++) for (var dx = -2; dx <= 2; dx++) {
    var x = hx + dx, y = hy + dy;
    if (inBounds(x, y, w, h)) game.seen[y * w + x] = 1;
  }
}

/* ---------- the Flare: light pulse + sentry freeze ---------- */

function activateFlare() {
  var now = performance.now();
  if (game.finished || game.paused) return;
  if (game.flareCharges <= 0) { toast('✸ No Flares left this run'); MazeAudio.bump(); return; }
  if (now < game.flareUntil) return;
  game.flareCharges--;
  game.flareStartedAt = now;
  game.flareUntil = now + FLARE_FREEZE_MS;
  var w = game.level.w, h = game.level.h;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var d = Math.sqrt(Math.pow(x - game.hero.x, 2) + Math.pow(y - game.hero.y, 2));
    if (d <= FLARE_REVEAL_RADIUS) game.seen[y * w + x] = 1;
  }
  game.level.sentries.forEach(function (s) { s.frozenUntil = game.flareUntil; s.cooldown = game.flareUntil; });
  MazeAudio.flare();
  spawnParticles(game, game.hero.x, game.hero.y, '#ffe98a', 34);
  spawnParticles(game, game.hero.x, game.hero.y, '#ffffff', 16);
  spawnPopup(game, game.hero.x, game.hero.y, 'FLARE!', '#ffe98a');
  toast('✸ Flare! Sentries frozen for 2 s (' + game.flareCharges + ' left)');
  updateHud();
}

/* ---------- movement ---------- */

function canMove(x, y, dir) {
  return !(game.level.walls[y * game.level.w + x] & dir.wall);
}
function queueMove(dirName) {
  var dir = DIRS.filter(function (d) { return d.name === dirName; })[0];
  if (dir && game.queue.length < 3 && !game.finished && !game.paused) game.queue.push(dir);
}

function stepHero() {
  var targetX = Math.round(game.hero.px), targetY = Math.round(game.hero.py);
  if (Math.abs(game.hero.px - targetX) > 0.02 || Math.abs(game.hero.py - targetY) > 0.02) return;
  game.hero.px = targetX; game.hero.py = targetY;
  if (!game.queue.length) return;
  var dir = game.queue.shift();
  game.hero.dir = DIRS.indexOf(dir);
  if (!canMove(game.hero.x, game.hero.y, dir)) { MazeAudio.bump(); return; }
  game.hero.x += dir.dx; game.hero.y += dir.dy;
  game.moves++;
  MazeAudio.step();
  game.trail.push([game.hero.x, game.hero.y]);
  if (game.trail.length > 14) game.trail.shift();
  markExplored();
  onEnterCell();
}

function smoothHero(dt) {
  var speed = dt * 0.011;
  ['px', 'py'].forEach(function (axis, i) {
    var target = i === 0 ? game.hero.x : game.hero.y;
    var diff = target - game.hero[axis];
    if (Math.abs(diff) <= speed) game.hero[axis] = target;
    else game.hero[axis] += Math.sign(diff) * speed;
  });
}

/* ---------- cell interactions ---------- */

function onEnterCell() {
  var hx = game.hero.x, hy = game.hero.y, now = performance.now();
  game.level.gems.forEach(function (g, idx) {
    if (!game.gemsTaken[idx] && g[0] === hx && g[1] === hy) {
      game.gemsTaken[idx] = true; game.gemsGot++;
      game.score += 150;
      MazeAudio.gem();
      spawnParticles(game, hx, hy, '#4fe3ff', 16);
      spawnPopup(game, hx, hy, '+150', '#4fe3ff');
      toast('◆ Gem collected! +150 (' + game.gemsGot + '/' + game.level.gems.length + ')');
    }
  });
  if (!game.hasKey && game.level.key[0] === hx && game.level.key[1] === hy) {
    game.hasKey = true; game.score += 300;
    MazeAudio.key(); setTimeout(function () { MazeAudio.unlock(); }, 340);
    spawnParticles(game, hx, hy, '#ffd75e', 30);
    spawnPopup(game, hx, hy, '+300', '#ffd75e');
    toast('🗝️ Golden Key found! The EXIT PORTAL is open — escape!');
  }
  game.level.traps.forEach(function (t, idx) {
    if (t[0] === hx && t[1] === hy && now >= game.invulnerableUntil) {
      game.trapFlash[idx] = now;
      loseHeart('▲ Spike trap! −1 ♥');
      MazeAudio.trap();
    }
  });
  var tp = game.level.teleporters;
  if (tp.length === 2 && now >= game.invulnerableUntil) {
    var from = -1;
    if (tp[0][0] === hx && tp[0][1] === hy) from = 0;
    if (tp[1][0] === hx && tp[1][1] === hy) from = 1;
    if (from >= 0) {
      var dest = tp[1 - from];
      spawnParticles(game, hx, hy, '#ff5ce1', 20);
      game.hero.x = dest[0]; game.hero.y = dest[1];
      game.hero.px = dest[0]; game.hero.py = dest[1];
      game.invulnerableUntil = now + 900;
      MazeAudio.teleport();
      spawnParticles(game, dest[0], dest[1], '#4fe3ff', 20);
      markExplored();
      toast('◎ Teleported across the labyrinth!');
    }
  }
  if (game.level.exit[0] === hx && game.level.exit[1] === hy) {
    if (game.hasKey) finishLevel(true);
    else { MazeAudio.bump(); toast('🔒 The EXIT PORTAL is locked. Find the Golden Key first!'); }
  }
  updateHud();
}

function loseHeart(message) {
  game.hearts--;
  game.invulnerableUntil = performance.now() + 1200;
  MazeAudio.hurt();
  spawnParticles(game, game.hero.x, game.hero.y, '#ff6b81', 14);
  toast(message + (game.hearts > 0 ? ' (' + game.hearts + ' left)' : ''));
  if (game.hearts <= 0) finishLevel(false);
  updateHud();
}

/* ---------- sentry AI: wander toward random far targets, chase when close.
   A burning Flare freezes every sentry solid: no movement, no catch. ---------- */

function moveSentries(now) {
  game.level.sentries.forEach(function (s) {
    s.px += (s.x - s.px) * 0.08;
    s.py += (s.y - s.py) * 0.08;
    if (now < (s.frozenUntil || 0)) return;
    if (now < s.cooldown) return;
    s.cooldown = now + 420;
    var dist = bfsDistances(game.level.walls, game.level.w, game.level.h, s.x, s.y);
    var heroDist = dist[game.hero.y * game.level.w + game.hero.x];
    var path = null;
    if (heroDist >= 0 && heroDist <= 6) {
      if (!s.alerted) { MazeAudio.alert(); s.alerted = true; }
      path = bfsPath(game.level.walls, game.level.w, game.level.h, s.x, s.y, game.hero.x, game.hero.y);
    } else {
      if (heroDist > 9) s.alerted = false;
      if (!s.target || (s.target[0] === s.x && s.target[1] === s.y)) {
        s.target = [Math.floor(Math.random() * game.level.w), Math.floor(Math.random() * game.level.h)];
      }
      path = bfsPath(game.level.walls, game.level.w, game.level.h, s.x, s.y, s.target[0], s.target[1]);
    }
    if (path && path.length > 1) {
      s.fx = path[1][0] - s.x; s.fy = path[1][1] - s.y;
      s.x = path[1][0]; s.y = path[1][1];
    }
    if (s.x === game.hero.x && s.y === game.hero.y && now >= game.invulnerableUntil && !game.finished) {
      spawnParticles(game, s.x, s.y, '#ff5252', 18);
      loseHeart('⚔ A sentry caught you! −1 ♥');
    }
  });
}

/* ---------- finishing, medals, records ---------- */

function medalFor(elapsedMs, moves, par) {
  var ratio = par > 0 ? moves / par : 9;
  if (ratio <= 1.35) return '🥇';
  if (ratio <= 1.9) return '🥈';
  if (ratio <= 2.7) return '🥉';
  return '✦';
}

/* Star rating: one for escaping, one for an efficient route,
   one for a greedy gem haul. */
function starsFor(moves, par, gemsGot, gemsTotal) {
  var stars = 1;
  if (par > 0 && moves <= par * 1.6) stars++;
  if (gemsTotal > 0 && gemsGot >= Math.ceil(gemsTotal * 0.6)) stars++;
  return stars;
}

function finishLevel(won) {
  if (game.finished) return;
  game.finished = true;
  var elapsed = game.elapsed;
  var medal = won ? medalFor(elapsed, game.moves, game.level.par) : '💀';
  if (won) {
    var timeBonus = Math.max(0, 1200 - Math.floor(elapsed / 100));
    var moveBonus = Math.max(0, (game.level.par * 2 - game.moves) * 4);
    game.score += 500 + timeBonus + moveBonus + game.hearts * 100;
    MazeAudio.win();
    for (var i = 0; i < 5; i++) spawnParticles(game, game.level.exit[0], game.level.exit[1], ['#ffd75e', '#4fe3ff', '#ff5ce1', '#7dffb0', '#c07bff'][i], 22);
    saveRecord(elapsed, medal);
  } else MazeAudio.lose();
  var last = game.levelIndex === 3;
  $('overlay-medal').textContent = won ? medal : '💀';
  var stars = won ? starsFor(game.moves, game.level.par, game.gemsGot, game.level.gems.length) : 0;
  $('overlay-stars').innerHTML = won
    ? '<span class="star on">★</span>'.repeat(stars) + '<span class="star">★</span>'.repeat(3 - stars)
    : '';
  $('overlay-title').textContent = won ? (last ? '🏆 Campaign Complete!' : 'Level Complete!') : 'The Labyrinth Claims You';
  $('overlay-sub').textContent = won
    ? (last ? 'You escaped all 4 biomes. The Lumen Maze is yours.' : 'You escaped the ' + game.palette.name.toLowerCase() + '. Next biome awaits.')
    : 'Your hearts ran out in the ' + game.palette.name.toLowerCase() + '. The maze resets — try a greedier gem route or a safer one.';
  var effPct = game.level.par > 0 ? Math.min(100, Math.round(game.level.par / Math.max(1, game.moves) * 100)) : 0;
  var gemPct = game.level.gems.length > 0 ? Math.round(game.gemsGot / game.level.gems.length * 100) : 0;
  $('overlay-stats').innerHTML =
    '<div>Time<b>' + fmtTime(elapsed) + '</b></div>' +
    '<div>Moves / Par<b>' + game.moves + ' / ' + game.level.par + '</b></div>' +
    '<div>Gems<b>' + game.gemsGot + ' / ' + game.level.gems.length + '</b></div>' +
    '<div>Score<b>' + game.score.toLocaleString() + '</b></div>' +
    '<div class="wide">Route efficiency<span class="stat-bar"><span style="width:' + effPct + '%"></span></span></div>' +
    '<div class="wide">Gem haul<span class="stat-bar gems"><span style="width:' + gemPct + '%"></span></span></div>';
  $('btn-next').textContent = won && !last ? 'Next Level →' : 'Play Again ↻';
  $('overlay').classList.remove('hidden');
  updateHud();
}

function saveRecord(elapsed, medal) {
  try {
    var key = 'lumen-maze-records', rec = JSON.parse(localStorage.getItem(key) || '{}');
    var b = game.biome;
    if (!rec[b] || elapsed < rec[b].ms) rec[b] = { ms: elapsed, medal: medal };
    localStorage.setItem(key, JSON.stringify(rec));
  } catch (e) { /* storage unavailable: records are optional */ }
  renderRecords();
}
function renderRecords() {
  var rec = {};
  try { rec = JSON.parse(localStorage.getItem('lumen-maze-records') || '{}'); } catch (e) { rec = {}; }
  BIOME_ORDER.forEach(function (b) {
    $('rec-' + b).textContent = rec[b] ? fmtTime(rec[b].ms) : '—';
    $('med-' + b).textContent = rec[b] ? rec[b].medal : '·';
  });
}

/* ---------- HUD ---------- */

function exploredPercent() {
  var n = 0;
  for (var i = 0; i < game.visited.length; i++) if (game.visited[i]) n++;
  return Math.round(n / game.visited.length * 100);
}

function updateHud() {
  if (!game.level) return;
  $('hud-level').textContent = (game.levelIndex + 1) + ' / 4';
  $('hud-time').textContent = fmtTime(game.elapsed);
  $('hud-moves').textContent = game.moves + ' / ' + game.level.par;
  $('hud-score').textContent = game.score.toLocaleString();
  $('hud-hearts').textContent = '♥'.repeat(Math.max(0, game.hearts)) + '♡'.repeat(Math.max(0, 3 - game.hearts));
  $('hud-gems').textContent = '◆ ' + game.gemsGot + '/' + game.level.gems.length;
  $('hud-flare').textContent = '✸ ×' + game.flareCharges;
  $('hud-flarebox').classList.toggle('spent', game.flareCharges <= 0);
  $('btn-flare').textContent = '✸ Flare ×' + game.flareCharges + ' (Space)';
  $('hud-key').textContent = game.hasKey ? '🗝️ KEY HELD' : '🔒 LOCKED';
  $('hud-keybox').classList.toggle('unlocked', game.hasKey);
  $('biome-badge').textContent = game.palette.name;
  $('objective-text').textContent = game.finished
    ? (game.hearts > 0 ? 'Objective complete: Escaped!' : 'Objective failed: hearts exhausted')
    : game.hasKey ? 'Objective: Escape through the EXIT PORTAL!' : 'Objective: Find the Golden Key';
  $('objective-icon').textContent = game.hasKey ? '✦' : '🗝️';
  var obj = game.hasKey ? game.level.exit : game.level.key;
  var dist = bfsDistances(game.level.walls, game.level.w, game.level.h, game.hero.x, game.hero.y);
  var total = Math.max(1, dist[obj[1] * game.level.w + obj[0]] + game.moves);
  $('objective-fill').style.width = Math.min(100, Math.round(game.moves / total * 100)) + '%';
  $('map-explored').textContent = exploredPercent() + '%';
  $('map-par').textContent = game.level.par;
  $('run-progress').style.width = Math.round(((game.hasKey ? 1 : 0) + game.gemsGot / Math.max(1, game.level.gems.length) + (game.finished && game.hearts > 0 ? 1 : 0)) / 3 * 100) + '%';
  $('check-key').textContent = (game.hasKey ? '✓' : '○') + ' Golden Key found';
  $('check-key').className = game.hasKey ? 'done' : '';
  $('check-gems').innerHTML = (game.gemsGot === game.level.gems.length ? '✓' : '○') + ' Gems collected <span id="check-gems-n">' + game.gemsGot + '/' + game.level.gems.length + '</span>';
  $('check-gems').className = game.gemsGot === game.level.gems.length ? 'done' : '';
  $('check-portal').textContent = (game.hasKey ? '✓' : '○') + ' Portal unlocked';
  $('check-portal').className = game.hasKey ? 'done' : '';
  $('check-escape').textContent = (game.finished && game.hearts > 0 ? '✓' : '○') + ' Escaped the level';
  $('check-escape').className = game.finished && game.hearts > 0 ? 'done' : '';
  $('threat-sentries').textContent = game.level.sentries.length;
  $('threat-traps').textContent = game.level.traps.length;
  $('threat-tele').textContent = game.level.teleporters.length / 2;
  $('seed-line').textContent = '#' + game.seed;
  $('footer-status').textContent = game.hasKey ? 'EXIT PORTAL open — run for the light!' : 'Find the key. Mind the spikes. Escape.';
}

var toastTimer = null;
function toast(msg) {
  var el = $('toast');
  el.textContent = msg;
  el.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 2600);
}

/* ---------- controls ---------- */

function showHint() {
  var target = game.hasKey ? game.level.exit : game.level.key;
  game.hintPath = bfsPath(game.level.walls, game.level.w, game.level.h, game.hero.x, game.hero.y, target[0], target[1]);
  game.hintUntil = performance.now() + 6000;
  toast(game.hasKey ? '✦ The light shows the way to the EXIT PORTAL' : '✦ The light shows the way to the key');
}
function syncBiomeButtons() {
  document.querySelectorAll('.biome-btn').forEach(function (btn) {
    btn.classList.toggle('active', btn.dataset.biome === game.biome);
  });
}
function toggleFog() {
  game.fog = !game.fog;
  toast(game.fog ? '◐ Lantern fog ON — trust your light' : '◐ Fog of war OFF');
}
function openSettings() { $('settings-modal').classList.remove('hidden'); }
function closeSettings() { $('settings-modal').classList.add('hidden'); }

function bindControls() {
  document.addEventListener('keydown', function (ev) {
    var k = ev.key.toLowerCase();
    var map = { arrowup: 'up', w: 'up', arrowright: 'right', d: 'right', arrowdown: 'down', s: 'down', arrowleft: 'left', a: 'left' };
    if (map[k]) { queueMove(map[k]); ev.preventDefault(); }
    else if (k === 'h') showHint();
    else if (k === 'f') toggleFog();
    else if (k === ' ') { activateFlare(); ev.preventDefault(); }
    else if (k === 'n') startLevel(game.levelIndex, false);
    else if (k === 'r') restartLevel();
    else if (k === 'p') togglePause();
    else if (k === 'm') toast(MazeAudio.toggleMute() ? '♪ Sound muted' : '♪ Sound on');
    else if (k === 'escape') closeSettings();
  });
  document.querySelectorAll('#dpad button').forEach(function (btn) {
    btn.addEventListener('click', function () { queueMove(btn.dataset.dir); });
  });
  var touchStart = null;
  $('maze').addEventListener('touchstart', function (ev) { touchStart = ev.touches[0]; }, { passive: true });
  $('maze').addEventListener('touchend', function (ev) {
    if (!touchStart) return;
    var t = ev.changedTouches[0], dx = t.clientX - touchStart.clientX, dy = t.clientY - touchStart.clientY;
    if (Math.max(Math.abs(dx), Math.abs(dy)) > 24) queueMove(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'right' : 'left') : (dy > 0 ? 'down' : 'up'));
    touchStart = null;
  }, { passive: true });
  $('btn-new').addEventListener('click', function () { startLevel(game.levelIndex, false); });
  $('btn-hint').addEventListener('click', showHint);
  $('btn-flare').addEventListener('click', activateFlare);
  $('btn-fog').addEventListener('click', toggleFog);
  $('btn-pause').addEventListener('click', togglePause);
  $('btn-sound').addEventListener('click', function () { toast(MazeAudio.toggleMute() ? '♪ Sound muted' : '♪ Sound on'); });
  $('btn-settings').addEventListener('click', openSettings);
  $('btn-settings-close').addEventListener('click', closeSettings);
  $('settings-modal').addEventListener('click', function (ev) { if (ev.target === $('settings-modal')) closeSettings(); });
  $('btn-next').addEventListener('click', function () {
    if (game.levelIndex < 3 && game.hearts > 0) startLevel(game.levelIndex + 1, true);
    else startLevel(0, false);
  });
  $('btn-replay').addEventListener('click', restartLevel);
  $('difficulty').addEventListener('change', function (ev) { game.difficulty = parseInt(ev.target.value, 10); startLevel(game.levelIndex, false); });
  $('generator').addEventListener('change', function (ev) { game.generator = ev.target.value; startLevel(game.levelIndex, false); });
  document.querySelectorAll('.biome-btn').forEach(function (btn) {
    btn.addEventListener('click', function () { startLevel(BIOME_ORDER.indexOf(btn.dataset.biome), false); });
  });
}
function togglePause() {
  game.paused = !game.paused;
  if (!game.paused) game.startedAt = performance.now() - game.elapsed;
  toast(game.paused ? '⏸ Paused — timer frozen' : '▶ Resumed');
}

/* ---------- main loop ---------- */

var lastFrame = 0;
function frame(now) {
  var dt = Math.min(50, now - (lastFrame || now));
  lastFrame = now;
  if (!game.paused && !game.finished) {
    game.elapsed = now - game.startedAt;
    stepHero();
    smoothHero(dt);
    moveSentries(now);
  }
  if (!game.paused) {
    game.popups = game.popups.filter(function (p) { p.life -= dt * 0.0009; return p.life > 0; });
  }
  var ctx = $('maze').getContext('2d');
  renderGame(ctx, game, now, dt);
  renderMinimap($('minimap').getContext('2d'), game);
  if (!game.paused) $('hud-time').textContent = fmtTime(game.elapsed);
  requestAnimationFrame(frame);
}

bindControls();
renderRecords();
startLevel(0, false);
requestAnimationFrame(frame);
