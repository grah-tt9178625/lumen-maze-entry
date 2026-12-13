/*
 * LUMEN MAZE — maze-generators.js
 * Three seeded maze generators (Recursive Backtracker, Prim's, Braid),
 * BFS solving, placement helpers and a 240-maze self-test.
 * Works in the browser (window.MazeGen) and in Node (module.exports).
 */
(function (global) {
  'use strict';

  /* ---------------- seeded RNG (mulberry32) ---------------- */
  function hashSeed(str) {
    var h = 2166136261 >>> 0;
    var s = String(str);
    for (var i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return h >>> 0;
  }

  function mulberry32(seed) {
    var a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function makeRng(seed) {
    var numeric = (typeof seed === 'number') ? (seed >>> 0) : hashSeed(seed == null ? 'lumen' : seed);
    var next = mulberry32(numeric);
    return {
      seed: numeric,
      next: next,
      int: function (n) { return Math.floor(next() * n); },
      range: function (lo, hi) { return lo + Math.floor(next() * (hi - lo + 1)); },
      pick: function (arr) { return arr[Math.floor(next() * arr.length)]; },
      shuffle: function (arr) {
        for (var i = arr.length - 1; i > 0; i--) {
          var j = Math.floor(next() * (i + 1));
          var t = arr[i]; arr[i] = arr[j]; arr[j] = t;
        }
        return arr;
      }
    };
  }

  /* ---------------- grid model ----------------
   * cells[y*w+x] = { x, y, walls: {N,E,S,W} }  (true = wall present)
   */
  var DIRS = [
    { name: 'N', dx: 0, dy: -1, opp: 'S' },
    { name: 'E', dx: 1, dy: 0, opp: 'W' },
    { name: 'S', dx: 0, dy: 1, opp: 'N' },
    { name: 'W', dx: -1, dy: 0, opp: 'E' }
  ];
  var DIR_BY_NAME = { N: DIRS[0], E: DIRS[1], S: DIRS[2], W: DIRS[3] };

  function idx(grid, x, y) { return y * grid.w + x; }
  function inBounds(grid, x, y) { return x >= 0 && y >= 0 && x < grid.w && y < grid.h; }
  function cellAt(grid, x, y) { return grid.cells[idx(grid, x, y)]; }

  function blankGrid(w, h) {
    var cells = [];
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        cells.push({ x: x, y: y, walls: { N: true, E: true, S: true, W: true } });
      }
    }
    return { w: w, h: h, cells: cells };
  }

  function carve(grid, x, y, dirName) {
    var d = DIR_BY_NAME[dirName];
    var nx = x + d.dx, ny = y + d.dy;
    if (!inBounds(grid, nx, ny)) return false;
    cellAt(grid, x, y).walls[dirName] = false;
    cellAt(grid, nx, ny).walls[d.opp] = false;
    return true;
  }

  function neighbors(grid, x, y) {
    var out = [];
    for (var i = 0; i < DIRS.length; i++) {
      var d = DIRS[i];
      var nx = x + d.dx, ny = y + d.dy;
      if (inBounds(grid, nx, ny)) out.push({ x: nx, y: ny, dir: d.name, opp: d.opp });
    }
    return out;
  }

  /* open (wall-free) neighbors — used by BFS / AI */
  function openNeighbors(grid, x, y) {
    var c = cellAt(grid, x, y);
    var out = [];
    for (var i = 0; i < DIRS.length; i++) {
      var d = DIRS[i];
      if (c.walls[d.name]) continue;
      var nx = x + d.dx, ny = y + d.dy;
      if (inBounds(grid, nx, ny)) out.push({ x: nx, y: ny, dir: d.name });
    }
    return out;
  }

  function canMove(grid, x, y, dirName) {
    if (!inBounds(grid, x, y)) return false;
    return !cellAt(grid, x, y).walls[dirName];
  }

  /* ---------------- generator 1: Recursive Backtracker ---------------- */
  function genBacktracker(w, h, rng) {
    var grid = blankGrid(w, h);
    var visited = new Array(w * h).fill(false);
    var stack = [{ x: 0, y: 0 }];
    visited[0] = true;
    while (stack.length) {
      var cur = stack[stack.length - 1];
      var options = neighbors(grid, cur.x, cur.y).filter(function (n) {
        return !visited[idx(grid, n.x, n.y)];
      });
      if (!options.length) { stack.pop(); continue; }
      var nxt = rng.pick(options);
      carve(grid, cur.x, cur.y, nxt.dir);
      visited[idx(grid, nxt.x, nxt.y)] = true;
      stack.push({ x: nxt.x, y: nxt.y });
    }
    return grid;
  }

  /* ---------------- generator 2: Prim's ---------------- */
  function genPrims(w, h, rng) {
    var grid = blankGrid(w, h);
    var inMaze = new Array(w * h).fill(false);
    var frontier = [];
    function addFrontier(x, y) {
      neighbors(grid, x, y).forEach(function (n) {
        if (!inMaze[idx(grid, n.x, n.y)]) frontier.push({ x: n.x, y: n.y, fromX: x, fromY: y, dir: n.dir });
      });
    }
    var sx = rng.int(w), sy = rng.int(h);
    inMaze[idx(grid, sx, sy)] = true;
    addFrontier(sx, sy);
    while (frontier.length) {
      var i = rng.int(frontier.length);
      var f = frontier.splice(i, 1)[0];
      if (inMaze[idx(grid, f.x, f.y)]) continue;
      carve(grid, f.fromX, f.fromY, f.dir);
      inMaze[idx(grid, f.x, f.y)] = true;
      addFrontier(f.x, f.y);
    }
    return grid;
  }

  /* ---------------- generator 3: Braid ----------------
   * Backtracker, then knock out walls at most dead ends so the maze
   * gains loops — fewer forced backtracks, more route choice.
   */
  function genBraid(w, h, rng) {
    var grid = genBacktracker(w, h, rng);
    var deadEnds = [];
    for (var y = 0; y < h; y++) {
      for (var x = 0; x < w; x++) {
        if (openNeighbors(grid, x, y).length === 1) deadEnds.push({ x: x, y: y });
      }
    }
    rng.shuffle(deadEnds);
    deadEnds.forEach(function (c) {
      if (rng.next() < 0.18) return; /* keep a few dead ends for character */
      var walls = DIRS.filter(function (d) {
        return cellAt(grid, c.x, c.y).walls[d.name] && inBounds(grid, c.x + d.dx, c.y + d.dy);
      });
      if (walls.length) carve(grid, c.x, c.y, rng.pick(walls).name);
    });
    return grid;
  }

  var GENERATORS = {
    backtracker: { label: 'Recursive Backtracker', fn: genBacktracker },
    prims: { label: "Prim's", fn: genPrims },
    braid: { label: 'Braid', fn: genBraid }
  };

  function generate(w, h, algo, seed) {
    var rng = makeRng(seed);
    var gen = GENERATORS[algo] || GENERATORS.backtracker;
    var grid = gen.fn(w, h, rng);
    grid.algo = algo in GENERATORS ? algo : 'backtracker';
    grid.seed = rng.seed;
    return grid;
  }

  /* ---------------- BFS solve / distances ---------------- */
  function solve(grid, sx, sy, tx, ty) {
    if (!inBounds(grid, sx, sy) || !inBounds(grid, tx, ty)) return null;
    var prev = new Map();
    var seen = new Set([idx(grid, sx, sy)]);
    var queue = [{ x: sx, y: sy }];
    while (queue.length) {
      var cur = queue.shift();
      if (cur.x === tx && cur.y === ty) break;
      var open = openNeighbors(grid, cur.x, cur.y);
      for (var i = 0; i < open.length; i++) {
        var n = open[i];
        var k = idx(grid, n.x, n.y);
        if (seen.has(k)) continue;
        seen.add(k);
        prev.set(k, idx(grid, cur.x, cur.y));
        queue.push({ x: n.x, y: n.y });
      }
    }
    if (!seen.has(idx(grid, tx, ty))) return null;
    var path = [];
    var k2 = idx(grid, tx, ty);
    while (k2 !== undefined) {
      path.push({ x: k2 % grid.w, y: Math.floor(k2 / grid.w) });
      if (k2 === idx(grid, sx, sy)) break;
      k2 = prev.get(k2);
    }
    return path.reverse();
  }

  function distanceMap(grid, sx, sy) {
    var dist = new Array(grid.w * grid.h).fill(-1);
    var queue = [{ x: sx, y: sy }];
    dist[idx(grid, sx, sy)] = 0;
    while (queue.length) {
      var cur = queue.shift();
      var d = dist[idx(grid, cur.x, cur.y)];
      openNeighbors(grid, cur.x, cur.y).forEach(function (n) {
        var k = idx(grid, n.x, n.y);
        if (dist[k] === -1) { dist[k] = d + 1; queue.push({ x: n.x, y: n.y }); }
      });
    }
    return dist;
  }

  /* Farthest reachable cell from (sx,sy) — classic exit placement. */
  function farthestCell(grid, sx, sy) {
    var dist = distanceMap(grid, sx, sy);
    var best = { x: sx, y: sy, dist: 0 };
    for (var y = 0; y < grid.h; y++) {
      for (var x = 0; x < grid.w; x++) {
        var d = dist[idx(grid, x, y)];
        if (d > best.dist) best = { x: x, y: y, dist: d };
      }
    }
    return best;
  }

  /* Pick n spread-out cells at least minDist from start and each other. */
  function pickSpreadCells(grid, rng, n, avoid, minDistFromStart, start) {
    var dist = start ? distanceMap(grid, start.x, start.y) : null;
    var avoidSet = new Set((avoid || []).map(function (c) { return idx(grid, c.x, c.y); }));
    var candidates = [];
    for (var y = 0; y < grid.h; y++) {
      for (var x = 0; x < grid.w; x++) {
        var k = idx(grid, x, y);
        if (avoidSet.has(k)) continue;
        if (dist && dist[k] < (minDistFromStart || 0)) continue;
        candidates.push({ x: x, y: y });
      }
    }
    rng.shuffle(candidates);
    var chosen = [];
    for (var i = 0; i < candidates.length && chosen.length < n; i++) {
      var c = candidates[i];
      var ok = true;
      for (var j = 0; j < chosen.length; j++) {
        var m = Math.abs(chosen[j].x - c.x) + Math.abs(chosen[j].y - c.y);
        if (m < 4) { ok = false; break; }
      }
      if (ok) chosen.push(c);
    }
    /* relax spacing if the maze is tight */
    for (var i2 = 0; i2 < candidates.length && chosen.length < n; i2++) {
      var c2 = candidates[i2];
      var dup = chosen.some(function (o) { return o.x === c2.x && o.y === c2.y; });
      if (!dup) chosen.push(c2);
    }
    return chosen;
  }

  /* ---------------- self-test: 3 algos x 4 sizes x 20 seeds = 240 ---------------- */
  var TEST_SIZES = [
    { w: 21, h: 15 }, { w: 27, h: 19 }, { w: 33, h: 23 }, { w: 43, h: 31 }
  ];

  function checkGrid(grid) {
    var problems = [];
    /* wall symmetry */
    for (var y = 0; y < grid.h; y++) {
      for (var x = 0; x < grid.w; x++) {
        var c = cellAt(grid, x, y);
        DIRS.forEach(function (d) {
          var nx = x + d.dx, ny = y + d.dy;
          if (inBounds(grid, nx, ny)) {
            if (c.walls[d.name] !== cellAt(grid, nx, ny).walls[d.opp]) {
              problems.push('asymmetric wall at ' + x + ',' + y + ' ' + d.name);
            }
          } else if (!c.walls[d.name]) {
            problems.push('open border at ' + x + ',' + y + ' ' + d.name);
          }
        });
      }
    }
    /* full connectivity from (0,0) */
    var dist = distanceMap(grid, 0, 0);
    var unreachable = dist.filter(function (d) { return d === -1; }).length;
    if (unreachable) problems.push(unreachable + ' unreachable cells');
    /* a solution exists to the farthest cell */
    var far = farthestCell(grid, 0, 0);
    if (!solve(grid, 0, 0, far.x, far.y)) problems.push('no solution path');
    return problems;
  }

  function selfTest(seedsPerCombo) {
    var per = seedsPerCombo || 20;
    var failures = [];
    var total = 0;
    Object.keys(GENERATORS).forEach(function (algo) {
      TEST_SIZES.forEach(function (size) {
        for (var s = 0; s < per; s++) {
          total++;
          var grid = generate(size.w, size.h, algo, 'selftest-' + algo + '-' + size.w + 'x' + size.h + '-' + s);
          var problems = checkGrid(grid);
          if (problems.length) {
            failures.push({ algo: algo, size: size.w + 'x' + size.h, seed: s, problems: problems.slice(0, 3) });
          }
        }
      });
    });
    return { total: total, failures: failures, passed: total - failures.length };
  }

  var api = {
    DIRS: DIRS,
    DIR_BY_NAME: DIR_BY_NAME,
    GENERATORS: GENERATORS,
    TEST_SIZES: TEST_SIZES,
    hashSeed: hashSeed,
    makeRng: makeRng,
    generate: generate,
    solve: solve,
    distanceMap: distanceMap,
    farthestCell: farthestCell,
    pickSpreadCells: pickSpreadCells,
    openNeighbors: openNeighbors,
    canMove: canMove,
    inBounds: inBounds,
    cellAt: cellAt,
    idx: idx,
    selfTest: selfTest,
    checkGrid: checkGrid
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  global.MazeGen = api;
})(typeof window !== 'undefined' ? window : globalThis);
