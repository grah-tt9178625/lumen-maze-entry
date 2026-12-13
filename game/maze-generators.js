/* LUMEN MAZE — maze-generators.js (v3.3 final sprint)
   Three procedural maze generators (depth-first search, Prim's, Kruskal's),
   a braid pass that knocks down extra walls for loops, BFS pathfinding,
   and the placement logic for the key, gems, traps, teleporters and sentries.
   Pure logic, no DOM: the same code is exercised by the self-test. */
'use strict';

var MAZE_ENGINE_VERSION = '3.3';

/* Wall bits per cell. */
var WALL_N = 1, WALL_E = 2, WALL_S = 4, WALL_W = 8;
var DIRS = [
  { dx: 0, dy: -1, wall: WALL_N, opp: WALL_S, name: 'up' },
  { dx: 1, dy: 0, wall: WALL_E, opp: WALL_W, name: 'right' },
  { dx: 0, dy: 1, wall: WALL_S, opp: WALL_N, name: 'down' },
  { dx: -1, dy: 0, wall: WALL_W, opp: WALL_E, name: 'left' }
];

/* Deterministic seeded RNG (mulberry32) so demo scenes are reproducible. */
function makeRng(seed) {
  var a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function shuffle(list, rng) {
  for (var i = list.length - 1; i > 0; i--) {
    var j = Math.floor(rng() * (i + 1));
    var t = list[i]; list[i] = list[j]; list[j] = t;
  }
  return list;
}
function cellIndex(x, y, w) { return y * w + x; }
function inBounds(x, y, w, h) { return x >= 0 && y >= 0 && x < w && y < h; }

/* A fresh grid with every wall standing. */
function newGrid(w, h) {
  var walls = new Uint8Array(w * h);
  for (var i = 0; i < walls.length; i++) walls[i] = 15;
  return walls;
}
function carve(walls, w, x, y, dir) {
  walls[cellIndex(x, y, w)] &= ~dir.wall;
  walls[cellIndex(x + dir.dx, y + dir.dy, w)] &= ~dir.opp;
}

/* Generator 1: iterative depth-first search — long winding rivers. */
function generateDfs(w, h, rng) {
  var walls = newGrid(w, h), seen = new Uint8Array(w * h), stack = [[0, 0]];
  seen[0] = 1;
  while (stack.length) {
    var top = stack[stack.length - 1], x = top[0], y = top[1], options = [];
    for (var d = 0; d < 4; d++) {
      var nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (inBounds(nx, ny, w, h) && !seen[cellIndex(nx, ny, w)]) options.push(DIRS[d]);
    }
    if (!options.length) { stack.pop(); continue; }
    var dir = options[Math.floor(rng() * options.length)];
    carve(walls, w, x, y, dir);
    seen[cellIndex(x + dir.dx, y + dir.dy, w)] = 1;
    stack.push([x + dir.dx, y + dir.dy]);
  }
  return walls;
}

/* Generator 2: Prim's algorithm — many short branches. */
function generatePrim(w, h, rng) {
  var walls = newGrid(w, h), seen = new Uint8Array(w * h), frontier = [];
  seen[0] = 1;
  function pushFrontier(x, y) {
    for (var d = 0; d < 4; d++) {
      var nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (inBounds(nx, ny, w, h) && !seen[cellIndex(nx, ny, w)]) frontier.push([x, y, DIRS[d]]);
    }
  }
  pushFrontier(0, 0);
  while (frontier.length) {
    var i = Math.floor(rng() * frontier.length), edge = frontier[i];
    frontier.splice(i, 1);
    var nx2 = edge[0] + edge[2].dx, ny2 = edge[1] + edge[2].dy;
    if (seen[cellIndex(nx2, ny2, w)]) continue;
    carve(walls, w, edge[0], edge[1], edge[2]);
    seen[cellIndex(nx2, ny2, w)] = 1;
    pushFrontier(nx2, ny2);
  }
  return walls;
}

/* Generator 3: Kruskal's algorithm — an even, web-like maze. */
function generateKruskal(w, h, rng) {
  var walls = newGrid(w, h), parent = [], edges = [];
  for (var i = 0; i < w * h; i++) parent.push(i);
  function find(a) { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; }
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    if (x + 1 < w) edges.push([x, y, DIRS[1]]);
    if (y + 1 < h) edges.push([x, y, DIRS[2]]);
  }
  shuffle(edges, rng);
  for (var e = 0; e < edges.length; e++) {
    var ex = edges[e][0], ey = edges[e][1], ed = edges[e][2];
    var a = find(cellIndex(ex, ey, w)), b = find(cellIndex(ex + ed.dx, ey + ed.dy, w));
    if (a !== b) { parent[a] = b; carve(walls, w, ex, ey, ed); }
  }
  return walls;
}

/* Braid pass: knock down a few extra walls so the maze has loops and
   real route choices instead of one forced path. */
function braid(walls, w, h, rng, loops) {
  var knocked = 0, guard = 0;
  while (knocked < loops && guard++ < loops * 60) {
    var x = Math.floor(rng() * w), y = Math.floor(rng() * h);
    var dir = DIRS[Math.floor(rng() * 4)];
    var nx = x + dir.dx, ny = y + dir.dy;
    if (!inBounds(nx, ny, w, h)) continue;
    if (walls[cellIndex(x, y, w)] & dir.wall) { carve(walls, w, x, y, dir); knocked++; }
  }
  return walls;
}

/* Breadth-first distances from (sx, sy); -1 = unreachable. */
function bfsDistances(walls, w, h, sx, sy) {
  var dist = new Int32Array(w * h).fill(-1), queue = [cellIndex(sx, sy, w)];
  dist[queue[0]] = 0;
  for (var head = 0; head < queue.length; head++) {
    var cur = queue[head], cx = cur % w, cy = Math.floor(cur / w);
    for (var d = 0; d < 4; d++) {
      if (walls[cur] & DIRS[d].wall) continue;
      var nx = cx + DIRS[d].dx, ny = cy + DIRS[d].dy;
      if (!inBounds(nx, ny, w, h)) continue;
      var ni = cellIndex(nx, ny, w);
      if (dist[ni] === -1) { dist[ni] = dist[cur] + 1; queue.push(ni); }
    }
  }
  return dist;
}

/* Breadth-first path as a list of cells, or null. */
function bfsPath(walls, w, h, sx, sy, tx, ty) {
  if (sx === tx && sy === ty) return [[sx, sy]];
  var prev = new Int32Array(w * h).fill(-2), queue = [cellIndex(sx, sy, w)];
  prev[queue[0]] = -1;
  for (var head = 0; head < queue.length; head++) {
    var cur = queue[head];
    if (cur === cellIndex(tx, ty, w)) break;
    var cx = cur % w, cy = Math.floor(cur / w);
    for (var d = 0; d < 4; d++) {
      if (walls[cur] & DIRS[d].wall) continue;
      var nx = cx + DIRS[d].dx, ny = cy + DIRS[d].dy;
      if (!inBounds(nx, ny, w, h)) continue;
      var ni = cellIndex(nx, ny, w);
      if (prev[ni] === -2) { prev[ni] = cur; queue.push(ni); }
    }
  }
  var target = cellIndex(tx, ty, w);
  if (prev[target] === -2) return null;
  var path = [], at = target;
  while (at !== -1) { path.push([at % w, Math.floor(at / w)]); at = prev[at]; }
  return path.reverse();
}

/* Place the quest: key far from both doors, gems spread by maximin distance,
   traps on corridor cells, teleporter pairs far apart, sentries on patrol
   starts away from the entrance. Returns the full level description. */
function buildLevel(w, h, generatorName, seed, levelIndex) {
  var rng = makeRng(seed);
  var walls = generatorName === 'prim' ? generatePrim(w, h, rng)
    : generatorName === 'kruskal' ? generateKruskal(w, h, rng)
    : generateDfs(w, h, rng);
  braid(walls, w, h, rng, Math.round(w * h * 0.035));

  var start = [0, 0], exit = [w - 1, h - 1];
  var distStart = bfsDistances(walls, w, h, start[0], start[1]);
  var distExit = bfsDistances(walls, w, h, exit[0], exit[1]);

  /* Key: maximize the shorter of (distance to start, distance to exit). */
  var key = [1, 1], bestKeyScore = -1;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var i = cellIndex(x, y, w);
    var score = Math.min(distStart[i], distExit[i]);
    if (score > bestKeyScore) { bestKeyScore = score; key = [x, y]; }
  }

  var taken = {};
  taken[cellIndex(start[0], start[1], w)] = 1;
  taken[cellIndex(exit[0], exit[1], w)] = 1;
  taken[cellIndex(key[0], key[1], w)] = 1;

  /* Gems: greedy maximin spread so they never cluster in one corner. */
  var gemCount = Math.min(12, 5 + levelIndex * 2), gems = [];
  for (var g = 0; g < gemCount; g++) {
    var best = null, bestScore = -1;
    for (var gy = 0; gy < h; gy++) for (var gx = 0; gx < w; gx++) {
      var gi = cellIndex(gx, gy, w);
      if (taken[gi]) continue;
      var nearest = Math.min(distStart[gi], distExit[gi]);
      for (var k = 0; k < gems.length; k++) {
        nearest = Math.min(nearest, Math.abs(gx - gems[k][0]) + Math.abs(gy - gems[k][1]));
      }
      var s = nearest + rng() * 2;
      if (s > bestScore) { bestScore = s; best = [gx, gy]; }
    }
    if (best) { gems.push(best); taken[cellIndex(best[0], best[1], w)] = 1; }
  }

  /* Corridor cells (exactly two open sides) host traps and teleporters. */
  function openSides(x, y) {
    var n = 0, cell = walls[cellIndex(x, y, w)];
    for (var d = 0; d < 4; d++) if (!(cell & DIRS[d].wall)) n++;
    return n;
  }
  var corridors = [];
  for (var cy = 0; cy < h; cy++) for (var cx = 0; cx < w; cx++) {
    if (!taken[cellIndex(cx, cy, w)] && openSides(cx, cy) === 2 && distStart[cellIndex(cx, cy, w)] > 4) corridors.push([cx, cy]);
  }
  shuffle(corridors, rng);

  var trapCount = 3 + levelIndex * 2, traps = [];
  for (var t = 0; t < Math.min(trapCount, corridors.length); t++) {
    traps.push(corridors[t]); taken[cellIndex(corridors[t][0], corridors[t][1], w)] = 1;
  }

  /* One teleporter pair: two corridor cells far apart in BFS distance. */
  var teleporters = [];
  var rest = corridors.filter(function (c) { return !taken[cellIndex(c[0], c[1], w)]; });
  if (rest.length > 6) {
    var a = rest[0], distA = bfsDistances(walls, w, h, a[0], a[1]), b = rest[1], far = -1;
    for (var r = 0; r < rest.length; r++) {
      var dd = distA[cellIndex(rest[r][0], rest[r][1], w)];
      if (dd > far) { far = dd; b = rest[r]; }
    }
    teleporters = [a, b];
    taken[cellIndex(a[0], a[1], w)] = 1; taken[cellIndex(b[0], b[1], w)] = 1;
  }

  /* Sentries start far from the entrance and patrol by BFS wandering.
     frozenUntil is the Flare stun timer (0 = free to move). */
  var sentryCount = levelIndex, sentries = [];
  var farCells = [];
  for (var sy = 0; sy < h; sy++) for (var sx = 0; sx < w; sx++) {
    var si = cellIndex(sx, sy, w);
    if (!taken[si] && distStart[si] > (w + h) * 0.55) farCells.push([sx, sy]);
  }
  shuffle(farCells, rng);
  for (var s2 = 0; s2 < Math.min(sentryCount, farCells.length); s2++) {
    sentries.push({ x: farCells[s2][0], y: farCells[s2][1], px: farCells[s2][0], py: farCells[s2][1], target: null, cooldown: 0, frozenUntil: 0 });
  }

  var parPath = bfsPath(walls, w, h, start[0], start[1], key[0], key[1]);
  var parPath2 = bfsPath(walls, w, h, key[0], key[1], exit[0], exit[1]);
  var par = (parPath ? parPath.length - 1 : 0) + (parPath2 ? parPath2.length - 1 : 0);

  return {
    w: w, h: h, walls: walls, start: start, exit: exit, key: key,
    gems: gems, traps: traps, teleporters: teleporters, sentries: sentries, par: par
  };
}

/* Self-test hook: every generated maze must be fully connected with
   symmetric walls. Used by the build verification, harmless in play. */
function verifyMaze(walls, w, h) {
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    for (var d = 0; d < 4; d++) {
      var nx = x + DIRS[d].dx, ny = y + DIRS[d].dy;
      if (!inBounds(nx, ny, w, h)) continue;
      var here = !!(walls[cellIndex(x, y, w)] & DIRS[d].wall);
      var there = !!(walls[cellIndex(nx, ny, w)] & DIRS[d].opp);
      if (here !== there) return false;
    }
  }
  var dist = bfsDistances(walls, w, h, 0, 0);
  for (var i = 0; i < dist.length; i++) if (dist[i] === -1) return false;
  return true;
}
