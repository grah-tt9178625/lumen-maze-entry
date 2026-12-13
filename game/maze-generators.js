// LUMEN MAZE — Procedural World & Biome Engine (maze generation half).
// Pure maze mathematics: seeded random numbers, three maze generators,
// breadth-first pathfinding, and entity placement. No DOM, no rendering:
// maze-game.js owns the rules and maze-render.js owns the pixels, so this
// file can be exercised headlessly by the 240-maze self-test.

(function (global) {
  'use strict';

  // Wall bit flags stored per cell in a Uint8Array.
  var WALL_N = 1;
  var WALL_E = 2;
  var WALL_S = 4;
  var WALL_W = 8;

  var DIRS = [
    { dx: 0, dy: -1, wall: WALL_N, opposite: WALL_S, name: 'north' },
    { dx: 1, dy: 0, wall: WALL_E, opposite: WALL_W, name: 'east' },
    { dx: 0, dy: 1, wall: WALL_S, opposite: WALL_N, name: 'south' },
    { dx: -1, dy: 0, wall: WALL_W, opposite: WALL_E, name: 'west' }
  ];

  // Deterministic 32-bit PRNG (mulberry32). Same seed, same maze, on every
  // machine — the Daily Seed and the demo scenes both rely on that.
  function makeRng(seed) {
    var state = (seed >>> 0) || 1;
    return function next() {
      state = (state + 0x6D2B79F5) >>> 0;
      var t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rngInt(rng, bound) {
    return Math.floor(rng() * bound);
  }

  function shuffle(rng, list) {
    for (var i = list.length - 1; i > 0; i--) {
      var j = rngInt(rng, i + 1);
      var tmp = list[i];
      list[i] = list[j];
      list[j] = tmp;
    }
    return list;
  }

  function cellIndex(cols, x, y) {
    return y * cols + x;
  }

  function inBounds(cols, rows, x, y) {
    return x >= 0 && y >= 0 && x < cols && y < rows;
  }

  function blankMaze(cols, rows) {
    var walls = new Uint8Array(cols * rows);
    for (var i = 0; i < walls.length; i++) walls[i] = 15;
    return { cols: cols, rows: rows, walls: walls };
  }

  function carve(maze, x, y, dir) {
    var nx = x + dir.dx;
    var ny = y + dir.dy;
    if (!inBounds(maze.cols, maze.rows, nx, ny)) return false;
    maze.walls[cellIndex(maze.cols, x, y)] &= ~dir.wall;
    maze.walls[cellIndex(maze.cols, nx, ny)] &= ~dir.opposite;
    return true;
  }

  function hasWall(maze, x, y, dir) {
    return (maze.walls[cellIndex(maze.cols, x, y)] & dir.wall) !== 0;
  }

  function openNeighbors(maze, x, y) {
    var out = [];
    for (var i = 0; i < DIRS.length; i++) {
      var d = DIRS[i];
      var nx = x + d.dx;
      var ny = y + d.dy;
      if (inBounds(maze.cols, maze.rows, nx, ny) && !hasWall(maze, x, y, d)) {
        out.push({ x: nx, y: ny, dir: d });
      }
    }
    return out;
  }

  function degree(maze, x, y) {
    return openNeighbors(maze, x, y).length;
  }

  // Generator 1 — Recursive Backtracker: long winding corridors, few short
  // branches. The classic depth-first carve, written iteratively.
  function generateBacktracker(cols, rows, rng) {
    var maze = blankMaze(cols, rows);
    var visited = new Uint8Array(cols * rows);
    var stack = [{ x: 0, y: 0 }];
    visited[0] = 1;
    while (stack.length > 0) {
      var cur = stack[stack.length - 1];
      var options = [];
      for (var i = 0; i < DIRS.length; i++) {
        var d = DIRS[i];
        var nx = cur.x + d.dx;
        var ny = cur.y + d.dy;
        if (inBounds(cols, rows, nx, ny) && !visited[cellIndex(cols, nx, ny)]) {
          options.push(d);
        }
      }
      if (options.length === 0) {
        stack.pop();
        continue;
      }
      var pick = options[rngInt(rng, options.length)];
      carve(maze, cur.x, cur.y, pick);
      var px = cur.x + pick.dx;
      var py = cur.y + pick.dy;
      visited[cellIndex(cols, px, py)] = 1;
      stack.push({ x: px, y: py });
    }
    return maze;
  }

  // Generator 2 — Randomized Prim's: grows a frontier of candidate walls and
  // knocks through them in random order. Shorter, bushier passages.
  function generatePrims(cols, rows, rng) {
    var maze = blankMaze(cols, rows);
    var inMaze = new Uint8Array(cols * rows);
    var frontier = [];
    var sx = rngInt(rng, cols);
    var sy = rngInt(rng, rows);
    inMaze[cellIndex(cols, sx, sy)] = 1;
    function addFrontier(x, y) {
      for (var i = 0; i < DIRS.length; i++) {
        var d = DIRS[i];
        var nx = x + d.dx;
        var ny = y + d.dy;
        if (inBounds(cols, rows, nx, ny) && !inMaze[cellIndex(cols, nx, ny)]) {
          frontier.push({ x: x, y: y, dir: d });
        }
      }
    }
    addFrontier(sx, sy);
    while (frontier.length > 0) {
      var idx = rngInt(rng, frontier.length);
      var edge = frontier[idx];
      frontier.splice(idx, 1);
      var tx = edge.x + edge.dir.dx;
      var ty = edge.y + edge.dir.dy;
      if (inMaze[cellIndex(cols, tx, ty)]) continue;
      carve(maze, edge.x, edge.y, edge.dir);
      inMaze[cellIndex(cols, tx, ty)] = 1;
      addFrontier(tx, ty);
    }
    return maze;
  }

  // Generator 3 — Braid: a backtracker maze with a share of its dead ends
  // opened into loops, so a wrong turn can be recovered instead of retraced.
  function generateBraid(cols, rows, rng) {
    var maze = generateBacktracker(cols, rows, rng);
    var deadEnds = [];
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        if (degree(maze, x, y) === 1) deadEnds.push({ x: x, y: y });
      }
    }
    shuffle(rng, deadEnds);
    var openCount = Math.floor(deadEnds.length * 0.55);
    for (var i = 0; i < openCount; i++) {
      var cell = deadEnds[i];
      if (degree(maze, cell.x, cell.y) !== 1) continue;
      var closed = [];
      for (var k = 0; k < DIRS.length; k++) {
        var d = DIRS[k];
        var nx = cell.x + d.dx;
        var ny = cell.y + d.dy;
        if (inBounds(cols, rows, nx, ny) && hasWall(maze, cell.x, cell.y, d)) {
          closed.push(d);
        }
      }
      if (closed.length > 0) carve(maze, cell.x, cell.y, closed[rngInt(rng, closed.length)]);
    }
    return maze;
  }

  var GENERATORS = {
    backtracker: { id: 'backtracker', label: 'Recursive Backtracker', build: generateBacktracker },
    prims: { id: 'prims', label: "Prim's Algorithm", build: generatePrims },
    braid: { id: 'braid', label: 'Braid (Loops)', build: generateBraid }
  };

  function createMaze(cols, rows, generatorId, seed) {
    var gen = GENERATORS[generatorId] || GENERATORS.backtracker;
    var rng = makeRng(seed);
    var maze = gen.build(cols, rows, rng);
    maze.generator = gen.id;
    maze.seed = seed >>> 0;
    return maze;
  }

  // Breadth-first distances from one cell. Unreached cells stay at -1, which
  // is exactly what the self-test asserts never happens in a finished maze.
  function distancesFrom(maze, sx, sy) {
    var cols = maze.cols;
    var dist = new Int32Array(cols * maze.rows);
    for (var i = 0; i < dist.length; i++) dist[i] = -1;
    var queue = [{ x: sx, y: sy }];
    dist[cellIndex(cols, sx, sy)] = 0;
    var head = 0;
    while (head < queue.length) {
      var cur = queue[head++];
      var base = dist[cellIndex(cols, cur.x, cur.y)];
      var nbs = openNeighbors(maze, cur.x, cur.y);
      for (var k = 0; k < nbs.length; k++) {
        var n = nbs[k];
        if (dist[cellIndex(cols, n.x, n.y)] === -1) {
          dist[cellIndex(cols, n.x, n.y)] = base + 1;
          queue.push({ x: n.x, y: n.y });
        }
      }
    }
    return dist;
  }

  // Shortest open path between two cells, inclusive of both ends, or null.
  function findPath(maze, sx, sy, tx, ty) {
    var cols = maze.cols;
    var prev = new Int32Array(cols * maze.rows);
    for (var i = 0; i < prev.length; i++) prev[i] = -2;
    var queue = [{ x: sx, y: sy }];
    prev[cellIndex(cols, sx, sy)] = -1;
    var head = 0;
    while (head < queue.length) {
      var cur = queue[head++];
      if (cur.x === tx && cur.y === ty) break;
      var nbs = openNeighbors(maze, cur.x, cur.y);
      for (var k = 0; k < nbs.length; k++) {
        var n = nbs[k];
        var ni = cellIndex(cols, n.x, n.y);
        if (prev[ni] === -2) {
          prev[ni] = cellIndex(cols, cur.x, cur.y);
          queue.push({ x: n.x, y: n.y });
        }
      }
    }
    var target = cellIndex(cols, tx, ty);
    if (prev[target] === -2) return null;
    var path = [];
    var at = target;
    while (at !== -1) {
      path.push({ x: at % cols, y: Math.floor(at / cols) });
      at = prev[at];
    }
    path.reverse();
    return path;
  }

  function farthestCell(maze, sx, sy, banned) {
    var dist = distancesFrom(maze, sx, sy);
    var best = null;
    var bestDist = -1;
    for (var y = 0; y < maze.rows; y++) {
      for (var x = 0; x < maze.cols; x++) {
        var d = dist[cellIndex(maze.cols, x, y)];
        if (d > bestDist && !(banned && banned[x + ',' + y])) {
          bestDist = d;
          best = { x: x, y: y, dist: d };
        }
      }
    }
    return best;
  }

  function keyOf(x, y) {
    return x + ',' + y;
  }

  // Place the key, gems, sentries, traps and teleporters for one level.
  // Everything lands on reachable floor, never on the start or the exit, and
  // the key sits far from the start so the hunt crosses the maze.
  function placeEntities(maze, spec, seed) {
    var rng = makeRng((seed ^ 0x9E3779B9) >>> 0);
    var cols = maze.cols;
    var rows = maze.rows;
    var start = { x: 0, y: rows - 1 };
    var exit = { x: cols - 1, y: 0 };
    var used = {};
    used[keyOf(start.x, start.y)] = true;
    used[keyOf(exit.x, exit.y)] = true;

    var distFromStart = distancesFrom(maze, start.x, start.y);
    var distFromExit = distancesFrom(maze, exit.x, exit.y);

    // Key: among the farthest third of cells from the start, prefer one that
    // also keeps a real walk to the exit.
    var candidates = [];
    var maxDist = 0;
    for (var y = 0; y < rows; y++) {
      for (var x = 0; x < cols; x++) {
        var d = distFromStart[cellIndex(cols, x, y)];
        if (d > maxDist) maxDist = d;
      }
    }
    for (var cy = 0; cy < rows; cy++) {
      for (var cx = 0; cx < cols; cx++) {
        if (used[keyOf(cx, cy)]) continue;
        var ds = distFromStart[cellIndex(cols, cx, cy)];
        var de = distFromExit[cellIndex(cols, cx, cy)];
        if (ds >= maxDist * 0.62 && de >= 6) {
          candidates.push({ x: cx, y: cy, score: ds + de + rng() * 12 });
        }
      }
    }
    candidates.sort(function (a, b) { return b.score - a.score; });
    var keyCell = candidates.length > 0
      ? candidates[rngInt(rng, Math.min(6, candidates.length))]
      : farthestCell(maze, start.x, start.y, used);
    var keyPos = { x: keyCell.x, y: keyCell.y };
    used[keyOf(keyPos.x, keyPos.y)] = true;

    // Par: the honest shortest route start -> key -> exit, in steps.
    var legA = findPath(maze, start.x, start.y, keyPos.x, keyPos.y);
    var legB = findPath(maze, keyPos.x, keyPos.y, exit.x, exit.y);
    var par = (legA ? legA.length - 1 : 0) + (legB ? legB.length - 1 : 0);

    function randomFreeCell(minStartDist) {
      for (var tries = 0; tries < 400; tries++) {
        var rx = rngInt(rng, cols);
        var ry = rngInt(rng, rows);
        if (used[keyOf(rx, ry)]) continue;
        if (distFromStart[cellIndex(cols, rx, ry)] < minStartDist) continue;
        used[keyOf(rx, ry)] = true;
        return { x: rx, y: ry };
      }
      return null;
    }

    // Gems favour dead ends and far corners; every third gem is a grand gem.
    var gems = [];
    var deadEnds = [];
    for (var gy = 0; gy < rows; gy++) {
      for (var gx = 0; gx < cols; gx++) {
        if (!used[keyOf(gx, gy)] && degree(maze, gx, gy) === 1 &&
            distFromStart[cellIndex(cols, gx, gy)] >= 5) {
          deadEnds.push({ x: gx, y: gy });
        }
      }
    }
    shuffle(rng, deadEnds);
    var gemTotal = spec.gems;
    for (var gi = 0; gi < gemTotal; gi++) {
      var cell = null;
      if (deadEnds.length > 0) {
        cell = deadEnds.pop();
        used[keyOf(cell.x, cell.y)] = true;
      } else {
        cell = randomFreeCell(4);
      }
      if (!cell) break;
      gems.push({
        x: cell.x,
        y: cell.y,
        value: gi % 3 === 2 ? 300 : 150,
        taken: false,
        spin: rng() * Math.PI * 2
      });
    }

    var traps = [];
    for (var ti = 0; ti < spec.traps; ti++) {
      var tc = randomFreeCell(6);
      if (tc) traps.push({ x: tc.x, y: tc.y, phase: rng() * 2.4 });
    }

    var teleporters = [];
    for (var pi = 0; pi < spec.teleporters; pi++) {
      var a = randomFreeCell(5);
      var b = randomFreeCell(5);
      if (a && b) {
        teleporters.push({ ax: a.x, ay: a.y, bx: b.x, by: b.y, hue: pi });
      }
    }

    // Sentries spawn away from the start, each with two patrol waypoints.
    var sentries = [];
    for (var si = 0; si < spec.sentries; si++) {
      var home = randomFreeCell(9);
      if (!home) continue;
      var wp1 = randomFreeCell(4) || home;
      var wp2 = randomFreeCell(4) || home;
      sentries.push({
        x: home.x, y: home.y,
        px: home.x, py: home.y,
        home: home,
        waypoints: [wp1, wp2, home],
        wpIndex: 0,
        path: [],
        pathIndex: 0,
        facing: rng() * Math.PI * 2,
        alert: false,
        frozen: false,
        repathAt: 0,
        stepPhase: rng() * Math.PI * 2
      });
    }

    return {
      start: start,
      exit: exit,
      keyPos: keyPos,
      gems: gems,
      traps: traps,
      teleporters: teleporters,
      sentries: sentries,
      par: par
    };
  }

  // Line of sight between two cells: walk the grid line and stop at a wall.
  function hasLineOfSight(maze, x0, y0, x1, y1) {
    var steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) * 2;
    if (steps === 0) return true;
    var px = x0;
    var py = y0;
    for (var i = 1; i <= steps; i++) {
      var fx = x0 + ((x1 - x0) * i) / steps;
      var fy = y0 + ((y1 - y0) * i) / steps;
      var cx = Math.round(fx);
      var cy = Math.round(fy);
      if (cx === px && cy === py) continue;
      if (Math.abs(cx - px) + Math.abs(cy - py) !== 1) {
        // Diagonal hop: require both orthogonal neighbours to be open.
        var midA = { x: cx, y: py };
        var midB = { x: px, y: cy };
        var viaA = stepOpen(maze, px, py, midA.x, midA.y) && stepOpen(maze, midA.x, midA.y, cx, cy);
        var viaB = stepOpen(maze, px, py, midB.x, midB.y) && stepOpen(maze, midB.x, midB.y, cx, cy);
        if (!viaA && !viaB) return false;
      } else if (!stepOpen(maze, px, py, cx, cy)) {
        return false;
      }
      px = cx;
      py = cy;
    }
    return true;
  }

  function stepOpen(maze, x0, y0, x1, y1) {
    var dx = x1 - x0;
    var dy = y1 - y0;
    for (var i = 0; i < DIRS.length; i++) {
      var d = DIRS[i];
      if (d.dx === dx && d.dy === dy) {
        return inBounds(maze.cols, maze.rows, x1, y1) && !hasWall(maze, x0, y0, d);
      }
    }
    return false;
  }

  // Self-test helper: a maze passes when every cell is reachable from the
  // start and the key route exists. Used by the 240-maze verification run.
  function validateMaze(maze, placed) {
    var dist = distancesFrom(maze, placed.start.x, placed.start.y);
    for (var i = 0; i < dist.length; i++) {
      if (dist[i] < 0) return { ok: false, reason: 'unreachable cell at index ' + i };
    }
    if (!findPath(maze, placed.start.x, placed.start.y, placed.keyPos.x, placed.keyPos.y)) {
      return { ok: false, reason: 'no path to key' };
    }
    if (!findPath(maze, placed.keyPos.x, placed.keyPos.y, placed.exit.x, placed.exit.y)) {
      return { ok: false, reason: 'no path from key to exit' };
    }
    if (placed.par <= 0) return { ok: false, reason: 'par is zero' };
    return { ok: true, reason: '' };
  }

  global.MazeGen = {
    WALL_N: WALL_N,
    WALL_E: WALL_E,
    WALL_S: WALL_S,
    WALL_W: WALL_W,
    DIRS: DIRS,
    GENERATORS: GENERATORS,
    makeRng: makeRng,
    rngInt: rngInt,
    shuffle: shuffle,
    cellIndex: cellIndex,
    inBounds: inBounds,
    hasWall: hasWall,
    openNeighbors: openNeighbors,
    degree: degree,
    createMaze: createMaze,
    distancesFrom: distancesFrom,
    findPath: findPath,
    placeEntities: placeEntities,
    hasLineOfSight: hasLineOfSight,
    stepOpen: stepOpen,
    validateMaze: validateMaze
  };
})(typeof window !== 'undefined' ? window : globalThis);
