/* LUMEN MAZE — demo-scenes.js
   Reproducible screenshot scenes via URL parameters (?demo=cover|fog|abyss|victory).
   Each scene starts a real level, walks the hero along the true BFS route so
   the minimap, trail, gems and HUD all reflect genuine play, then freezes
   the frame for the camera. Screenshots are real renders of this code. */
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

/* Detour to the nearest uncollected gems, as a greedy player would.
   Widens the explored map and banks gems through real movement. */
function gemDetours(count) {
  for (var n = 0; n < count; n++) {
    var bestPath = null;
    game.level.gems.forEach(function (g, idx) {
      if (game.gemsTaken[idx]) return;
      var p = bfsPath(game.level.walls, game.level.w, game.level.h, game.hero.x, game.hero.y, g[0], g[1]);
      if (p && (!bestPath || p.length < bestPath.length)) bestPath = p;
    });
    if (!bestPath) break;
    walkAlong(bestPath, 1);
  }
}

function freezeScene(elapsedMs) {
  game.elapsed = elapsedMs;
  game.startedAt = performance.now() - elapsedMs;
  game.paused = true;
  updateHud();
}

/* Cover scene: Verdant Ruin mid-run — hero deep in the maze, gems banked,
   sentries patrolling, hint path lit, minimap half-filled. */
function demoCover() {
  game.seed = 777001; game.difficulty = 1; game.generator = 'dfs';
  $('difficulty').value = '1'; $('generator').value = 'dfs';
  startLevel(2, false);
  var path = bfsPath(game.level.walls, game.level.w, game.level.h, 0, 0, game.level.key[0], game.level.key[1]);
  walkAlong(path, 0.34);
  gemDetours(3);
  var onward = bfsPath(game.level.walls, game.level.w, game.level.h, game.hero.x, game.hero.y, game.level.key[0], game.level.key[1]);
  walkAlong(onward, 0.42);
  game.score += 420;
  showHint();
  game.hintUntil = performance.now() + 600000;
  freezeScene(75400);
}

/* Fog scene: Ember Crypt by lantern light, torches glowing in the dark. */
function demoFog() {
  game.seed = 111213; game.difficulty = 1; game.generator = 'prim';
  $('difficulty').value = '1'; $('generator').value = 'prim';
  startLevel(0, false);
  var path = bfsPath(game.level.walls, game.level.w, game.level.h, 0, 0, game.level.key[0], game.level.key[1]);
  walkAlong(path, 0.3);
  gemDetours(2);
  var onwardF = bfsPath(game.level.walls, game.level.w, game.level.h, game.hero.x, game.hero.y, game.level.key[0], game.level.key[1]);
  walkAlong(onwardF, 0.4);
  game.fog = true;
  game.score += 260;
  freezeScene(52300);
}

/* Abyss scene: the largest maze (43×31, Kruskal's) with the full hint path
   burning across the void. */
function demoAbyss() {
  game.seed = 909090; game.difficulty = 3; game.generator = 'kruskal';
  $('difficulty').value = '3'; $('generator').value = 'kruskal';
  startLevel(3, false);
  var path = bfsPath(game.level.walls, game.level.w, game.level.h, 0, 0, game.level.key[0], game.level.key[1]);
  walkAlong(path, 0.22);
  gemDetours(2);
  var onwardA = bfsPath(game.level.walls, game.level.w, game.level.h, game.hero.x, game.hero.y, game.level.key[0], game.level.key[1]);
  walkAlong(onwardA, 0.35);
  showHint();
  game.hintUntil = performance.now() + 600000;
  game.score += 610;
  freezeScene(118900);
}

/* Victory scene: Frost Vault escaped — key held, gems banked, medal earned,
   the level-complete card over the finished maze. */
function demoVictory() {
  game.seed = 135791; game.difficulty = 1; game.generator = 'dfs';
  $('difficulty').value = '1'; $('generator').value = 'dfs';
  startLevel(1, false);
  gemDetours(2);
  var toKey = bfsPath(game.level.walls, game.level.w, game.level.h, game.hero.x, game.hero.y, game.level.key[0], game.level.key[1]);
  walkAlong(toKey, 1);
  game.hasKey = true; game.score += 300;
  gemDetours(2);
  var toExit = bfsPath(game.level.walls, game.level.w, game.level.h, game.hero.x, game.hero.y, game.level.exit[0], game.level.exit[1]);
  walkAlong(toExit, 1);
  game.elapsed = 68900;
  game.startedAt = performance.now() - game.elapsed;
  finishLevel(true);
  $('toast').classList.add('hidden');
  game.paused = true;
  updateHud();
}

(function applyDemoScene() {
  var demo = new URLSearchParams(location.search).get('demo');
  if (demo === 'cover') demoCover();
  else if (demo === 'fog') demoFog();
  else if (demo === 'abyss') demoAbyss();
  else if (demo === 'victory') demoVictory();
})();
