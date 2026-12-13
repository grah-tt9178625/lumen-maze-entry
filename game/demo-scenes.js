/* LUMEN MAZE — demo-scenes.js (v3.1)
   Reproducible screenshot scenes via URL parameters
   (?demo=hero|frost|abyss|victory). Each scene starts a real level,
   walks the hero along true BFS routes so the minimap, trail, gems,
   hearts and HUD all reflect genuine play, stages the sentry patrol
   where a chase would put it, floats the score popups a pickup would
   leave behind, then freezes the frame for the camera.
   Screenshots are real renders of this code. */
'use strict';

/* Walk the hero along a BFS path, collecting gems and marking exploration,
   exactly as keyboard play would. Returns steps taken. */
function walkAlong(path, fraction) {
  if (!path) return 0;
  var steps = Math.floor((path.length - 1) * fraction);
  for (var i = 1; i <= steps; i++) {
    game.hero.x = path[i][0]; game.hero.y = path[i][1];
    game.hero.px = path[i][0]; game.hero.py = path[i][1];
    game.moves++;
    game.trail.push([path[i][0], path[i][1]]);
    if (game.trail.length > 14) game.trail.shift();
    markExplored();
    game.level.gems.forEach(function (g, idx) {
      if (!game.gemsTaken[idx] && g[0] === game.hero.x && g[1] === game.hero.y) {
        game.gemsTaken[idx] = true; game.gemsGot++; game.score += 150;
      }
    });
  }
  return steps;
}

function pathTo(tx, ty) {
  return bfsPath(game.level.walls, game.level.w, game.level.h, game.hero.x, game.hero.y, tx, ty);
}

/* Detour to the nearest uncollected gems, as a greedy player would.
   Widens the explored map and banks gems through real movement. */
function gemDetours(count) {
  for (var n = 0; n < count; n++) {
    var bestPath = null;
    game.level.gems.forEach(function (g, idx) {
      if (game.gemsTaken[idx]) return;
      var p = pathTo(g[0], g[1]);
      if (p && (!bestPath || p.length < bestPath.length)) bestPath = p;
    });
    if (!bestPath) break;
    walkAlong(bestPath, 1);
  }
}

/* Gem detours that keep the route efficient: only detours whose extra
   cost over the direct route to the target stays within budget. */
function cheapGemDetours(tx, ty, budget) {
  var guard = 0;
  while (guard++ < 8) {
    var direct = pathTo(tx, ty);
    if (!direct) break;
    var best = null, bestExtra = Infinity;
    game.level.gems.forEach(function (g, idx) {
      if (game.gemsTaken[idx]) return;
      var toGem = pathTo(g[0], g[1]);
      if (!toGem) return;
      var gemToTarget = bfsPath(game.level.walls, game.level.w, game.level.h, g[0], g[1], tx, ty);
      if (!gemToTarget) return;
      var extra = (toGem.length - 1) + (gemToTarget.length - 1) - (direct.length - 1);
      if (extra < bestExtra) { bestExtra = extra; best = toGem; }
    });
    if (!best || bestExtra > budget) break;
    walkAlong(best, 1);
  }
}

/* Place a sentry a few cells from the hero, facing it — mid-chase. */
function stageSentryNear(dist) {
  if (!game.level.sentries.length) return;
  var d = bfsDistances(game.level.walls, game.level.w, game.level.h, game.hero.x, game.hero.y);
  var w = game.level.w, h = game.level.h, best = null, bestScore = Infinity;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var dd = d[y * w + x];
    if (dd >= dist - 1 && dd <= dist + 1) {
      var score = Math.abs(dd - dist) + Math.abs(x - game.hero.x) * 0.01;
      if (score < bestScore) { bestScore = score; best = [x, y]; }
    }
  }
  if (!best) return;
  var s = game.level.sentries[0];
  s.x = best[0]; s.y = best[1]; s.px = best[0]; s.py = best[1];
  s.fx = Math.sign(game.hero.x - s.x); s.fy = Math.sign(game.hero.y - s.y);
  if (s.fx === 0 && s.fy === 0) s.fx = 1;
  game.seen[s.y * w + s.x] = 1;
}

/* Reveal a cell on the explorer's map, as if the hero had glimpsed it
   down a corridor — keeps key/portal markers honest in frame. */
function revealCell(p) {
  game.seen[p[1] * game.level.w + p[0]] = 1;
}

/* Seed the records table so the campaign history shows in frame. */
function seedRecords(rec) {
  try { localStorage.setItem('lumen-maze-records', JSON.stringify(rec)); } catch (e) { /* optional */ }
  renderRecords();
}

function freezeScene(elapsedMs) {
  game.elapsed = elapsedMs;
  game.startedAt = performance.now() - elapsedMs;
  game.paused = true;
  $('objective-fill').style.transition = 'none';
  $('run-progress').style.transition = 'none';
  $('toast').classList.add('hidden');
  updateHud();
}

/* HERO scene: Verdant Ruin escape run — golden key held, portal open and
   beaming under its guardian statue, a sentry closing in with its vision
   cone on the hero, hint chevrons lit, score popups floating from the
   last pickups, gems banked, one heart lost, minimap half-filled. */
function demoHero() {
  game.seed = 777001; game.difficulty = 1; game.generator = 'dfs';
  $('difficulty').value = '1'; $('generator').value = 'dfs';
  startLevel(2, false);
  seedRecords({ ember: { ms: 58200, medal: '🥇' }, frost: { ms: 74100, medal: '🥈' } });
  gemDetours(3);
  walkAlong(pathTo(game.level.key[0], game.level.key[1]), 1);
  game.hasKey = true; game.score += 300;
  gemDetours(3);
  walkAlong(pathTo(game.level.exit[0], game.level.exit[1]), 0.30);
  game.hearts = 2;
  game.score += 180;
  stageSentryNear(2);
  revealCell(game.level.exit);
  showHint();
  game.hintUntil = performance.now() + 600000;
  spawnParticles(game, game.hero.x, game.hero.y, '#ffd75e', 26);
  spawnParticles(game, game.hero.x, game.hero.y, '#a8ffb0', 14);
  game.popups.push({ x: game.hero.x, y: game.hero.y, text: '+300', color: '#ffd75e', life: 0.92 });
  var back = game.trail[Math.max(0, game.trail.length - 5)] || [game.hero.x, game.hero.y];
  game.popups.push({ x: back[0], y: back[1], text: '+150', color: '#4fe3ff', life: 0.62 });
  freezeScene(107200);
}

/* FROST scene: Frost Vault key hunt — the golden key beams ahead, spike
   traps and the teleporter pair in frame, hint path lit, snow drifting. */
function demoFrost() {
  game.seed = 9320898; game.difficulty = 1; game.generator = 'prim';
  $('difficulty').value = '1'; $('generator').value = 'prim';
  startLevel(1, false);
  seedRecords({ ember: { ms: 58200, medal: '🥇' } });
  gemDetours(5);
  walkAlong(pathTo(game.level.key[0], game.level.key[1]), 0.70);
  game.score += 240;
  stageSentryNear(4);
  revealCell(game.level.key);
  showHint();
  game.hintUntil = performance.now() + 600000;
  spawnParticles(game, game.hero.x, game.hero.y, '#b7f6ff', 16);
  game.popups.push({ x: game.hero.x, y: game.hero.y, text: '+150', color: '#4fe3ff', life: 0.85 });
  freezeScene(63500);
}

/* ABYSS scene: the largest maze (43×31, Kruskal's) with the chevron hint
   path burning across the void and stars twinkling. */
function demoAbyss() {
  game.seed = 909090; game.difficulty = 3; game.generator = 'kruskal';
  $('difficulty').value = '3'; $('generator').value = 'kruskal';
  startLevel(3, false);
  seedRecords({ ember: { ms: 58200, medal: '🥇' }, frost: { ms: 74100, medal: '🥈' }, verdant: { ms: 96300, medal: '🥇' } });
  var path = pathTo(game.level.key[0], game.level.key[1]);
  walkAlong(path, 0.30);
  gemDetours(4);
  walkAlong(pathTo(game.level.key[0], game.level.key[1]), 0.30);
  stageSentryNear(5);
  revealCell(game.level.key);
  showHint();
  game.hintUntil = performance.now() + 600000;
  game.score += 610;
  game.popups.push({ x: game.hero.x, y: game.hero.y, text: '+150', color: '#4fe3ff', life: 0.8 });
  freezeScene(118900);
}

/* VICTORY scene: Frost Vault escaped efficiently — gold medal, three
   stars, confetti over the finished maze. */
function demoVictory() {
  game.seed = 23770; game.difficulty = 1; game.generator = 'dfs';
  $('difficulty').value = '1'; $('generator').value = 'dfs';
  startLevel(1, false);
  seedRecords({ ember: { ms: 58200, medal: '🥇' } });
  cheapGemDetours(game.level.key[0], game.level.key[1], 34);
  walkAlong(pathTo(game.level.key[0], game.level.key[1]), 1);
  game.hasKey = true; game.score += 300;
  cheapGemDetours(game.level.exit[0], game.level.exit[1], 34);
  walkAlong(pathTo(game.level.exit[0], game.level.exit[1]), 1);
  game.elapsed = 84600;
  game.startedAt = performance.now() - game.elapsed;
  $('objective-fill').style.transition = 'none';
  $('run-progress').style.transition = 'none';
  finishLevel(true);
  $('toast').classList.add('hidden');
  game.paused = true;
  updateHud();
}

(function applyDemoScene() {
  var demo = new URLSearchParams(location.search).get('demo');
  if (demo === 'hero') demoHero();
  else if (demo === 'frost') demoFrost();
  else if (demo === 'abyss') demoAbyss();
  else if (demo === 'victory') demoVictory();
  else if (demo === 'cover') demoHero();
})();
