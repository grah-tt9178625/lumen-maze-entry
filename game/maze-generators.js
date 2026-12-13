// LUMEN MAZE — Procedural World & Biome Engine (generators half).
// Pure maze mathematics: seeded randomness, three maze generators,
// breadth-first pathfinding and placement helpers. No DOM, no rendering:
// the same file runs in the browser and under Node for the self-test.
(function (global) {
  'use strict';

  // ------------------------------------------------------------------
  // Seeded randomness (mulberry32): one integer seed rebuilds a maze.
  // ------------------------------------------------------------------
  function createSeededRandom(seed) {
    let state = (seed >>> 0) || 0x9e3779b9;
    return function nextRandom() {
      state = (state + 0x6d2b79f5) >>> 0;
      let t = state;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function randomInt(random, bound) {
    return Math.floor(random() * bound);
  }

  function shuffled(random, list) {
    const copy = list.slice();
    for (let i = copy.length - 1; i > 0; i--) {
      const j = randomInt(random, i + 1);
      const tmp = copy[i];
      copy[i] = copy[j];
      copy[j] = tmp;
    }
    return copy;
  }

  // ------------------------------------------------------------------
  // Grid model. A cell knows its four walls; carving removes the wall
  // on both sides so movement checks stay symmetric.
  // Directions: 0 north, 1 east, 2 south, 3 west.
  // ------------------------------------------------------------------
  const DIRECTIONS = [
    { dx: 0, dy: -1, wall: 'n', opposite: 's' },
    { dx: 1, dy: 0, wall: 'e', opposite: 'w' },
    { dx: 0, dy: 1, wall: 's', opposite: 'n' },
    { dx: -1, dy: 0, wall: 'w', opposite: 'e' }
  ];

  function createCellGrid(cols, rows) {
    const cells = [];
    for (let y = 0; y < rows; y++) {
      const row = [];
      for (let x = 0; x < cols; x++) {
        row.push({ x: x, y: y, walls: { n: true, e: true, s: true, w: true }, seen: false });
      }
      cells.push(row);
    }
    return cells;
  }

  function insideGrid(cols, rows, x, y) {
    return x >= 0 && y >= 0 && x < cols && y < rows;
  }

  function carvePassage(cells, cols, rows, x, y, dirIndex) {
    const dir = DIRECTIONS[dirIndex];
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    if (!insideGrid(cols, rows, nx, ny)) return false;
    cells[y][x].walls[dir.wall] = false;
    cells[ny][nx].walls[dir.opposite] = false;
    return true;
  }

  function openNeighbours(cells, cols, rows, x, y) {
    const result = [];
    for (let d = 0; d < 4; d++) {
      const dir = DIRECTIONS[d];
      const nx = x + dir.dx;
      const ny = y + dir.dy;
      if (insideGrid(cols, rows, nx, ny) && !cells[y][x].walls[dir.wall]) {
        result.push({ x: nx, y: ny, dir: d });
      }
    }
    return result;
  }

  function canStep(cells, cols, rows, x, y, dirIndex) {
    const dir = DIRECTIONS[dirIndex];
    const nx = x + dir.dx;
    const ny = y + dir.dy;
    return insideGrid(cols, rows, nx, ny) && !cells[y][x].walls[dir.wall];
  }

  function countOpenWalls(cell) {
    let open = 0;
    if (!cell.walls.n) open++;
    if (!cell.walls.e) open++;
    if (!cell.walls.s) open++;
    if (!cell.walls.w) open++;
    return open;
  }

  // ------------------------------------------------------------------
  // Generator 1: recursive backtracker (iterative). Long winding
  // corridors and deep dead ends — the classic labyrinth feel.
  // ------------------------------------------------------------------
  function generateRecursiveBacktrackerMaze(cols, rows, random) {
    const cells = createCellGrid(cols, rows);
    const stack = [{ x: 0, y: 0 }];
    cells[0][0].seen = true;
    while (stack.length > 0) {
      const current = stack[stack.length - 1];
      const options = [];
      for (let d = 0; d < 4; d++) {
        const nx = current.x + DIRECTIONS[d].dx;
        const ny = current.y + DIRECTIONS[d].dy;
        if (insideGrid(cols, rows, nx, ny) && !cells[ny][nx].seen) options.push(d);
      }
      if (options.length === 0) {
        stack.pop();
        continue;
      }
      const dir = options[randomInt(random, options.length)];
      carvePassage(cells, cols, rows, current.x, current.y, dir);
      const nx = current.x + DIRECTIONS[dir].dx;
      const ny = current.y + DIRECTIONS[dir].dy;
      cells[ny][nx].seen = true;
      stack.push({ x: nx, y: ny });
    }
    return cells;
  }

  // ------------------------------------------------------------------
  // Generator 2: randomized Prim's algorithm. Grows a frontier of
  // walls, producing many short branches and a bushier, fairer maze.
  // ------------------------------------------------------------------
  function generatePrimMaze(cols, rows, random) {
    const cells = createCellGrid(cols, rows);
    const frontier = [];
    function addFrontier(x, y) {
      for (let d = 0; d < 4; d++) {
        const nx = x + DIRECTIONS[d].dx;
        const ny = y + DIRECTIONS[d].dy;
        if (insideGrid(cols, rows, nx, ny) && !cells[ny][nx].seen) {
          frontier.push({ x: x, y: y, dir: d });
        }
      }
    }
    cells[0][0].seen = true;
    addFrontier(0, 0);
    while (frontier.length > 0) {
      const pick = randomInt(random, frontier.length);
      const edge = frontier[pick];
      frontier.splice(pick, 1);
      const nx = edge.x + DIRECTIONS[edge.dir].dx;
      const ny = edge.y + DIRECTIONS[edge.dir].dy;
      if (cells[ny][nx].seen) continue;
      carvePassage(cells, cols, rows, edge.x, edge.y, edge.dir);
      cells[ny][nx].seen = true;
      addFrontier(nx, ny);
    }
    return cells;
  }

  // ------------------------------------------------------------------
  // Generator 3: braid. A backtracker maze whose dead ends are then
  // knocked through, weaving loops so a wrong turn can still recover.
  // ------------------------------------------------------------------
  function braidMazeLoops(cells, cols, rows, random, loopRatio) {
    const deadEnds = [];
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        if (countOpenWalls(cells[y][x]) === 1) deadEnds.push({ x: x, y: y });
      }
    }
    const order = shuffled(random, deadEnds);
    const target = Math.floor(order.length * loopRatio);
    let carved = 0;
    for (let i = 0; i < order.length && carved < target; i++) {
      const spot = order[i];
      if (countOpenWalls(cells[spot.y][spot.x]) !== 1) continue;
      const closed = [];
      for (let d = 0; d < 4; d++) {
        const nx = spot.x + DIRECTIONS[d].dx;
        const ny = spot.y + DIRECTIONS[d].dy;
        if (insideGrid(cols, rows, nx, ny) && cells[spot.y][spot.x].walls[DIRECTIONS[d].wall]) closed.push(d);
      }
      if (closed.length === 0) continue;
      carvePassage(cells, cols, rows, spot.x, spot.y, closed[randomInt(random, closed.length)]);
      carved++;
    }
    return cells;
  }

  function generateBraidMaze(cols, rows, random) {
    const cells = generateRecursiveBacktrackerMaze(cols, rows, random);
    return braidMazeLoops(cells, cols, rows, random, 0.55);
  }

  const GENERATORS = {
    backtracker: { name: 'Recursive Backtracker', build: generateRecursiveBacktrackerMaze },
    prims: { name: "Prim's Algorithm", build: generatePrimMaze },
    braid: { name: 'Braid (loops)', build: generateBraidMaze }
  };

  function generateMaze(cols, rows, generatorKey, seed) {
    const random = createSeededRandom(seed);
    const generator = GENERATORS[generatorKey] || GENERATORS.backtracker;
    const cells = generator.build(cols, rows, random);
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) cells[y][x].seen = false;
    }
    return { cols: cols, rows: rows, cells: cells, generatorKey: generatorKey, seed: seed };
  }

  // ------------------------------------------------------------------
  // Breadth-first search: distances, shortest paths, farthest cells.
  // Par, hint chevrons, sentry patrols and placement all read these.
  // ------------------------------------------------------------------
  function computeBreadthFirstDistances(maze, startX, startY) {
    const dist = [];
    for (let y = 0; y < maze.rows; y++) dist.push(new Array(maze.cols).fill(-1));
    const queue = [{ x: startX, y: startY }];
    dist[startY][startX] = 0;
    let head = 0;
    while (head < queue.length) {
      const current = queue[head++];
      const neighbours = openNeighbours(maze.cells, maze.cols, maze.rows, current.x, current.y);
      for (let i = 0; i < neighbours.length; i++) {
        const n = neighbours[i];
        if (dist[n.y][n.x] === -1) {
          dist[n.y][n.x] = dist[current.y][current.x] + 1;
          queue.push(n);
        }
      }
    }
    return dist;
  }

  function computeBreadthFirstPath(maze, fromX, fromY, toX, toY) {
    if (fromX === toX && fromY === toY) return [{ x: fromX, y: fromY }];
    const parent = new Map();
    const visited = new Set();
    const startKey = fromX + ',' + fromY;
    visited.add(startKey);
    const queue = [{ x: fromX, y: fromY }];
    let head = 0;
    let found = false;
    while (head < queue.length && !found) {
      const current = queue[head++];
      const neighbours = openNeighbours(maze.cells, maze.cols, maze.rows, current.x, current.y);
      for (let i = 0; i < neighbours.length; i++) {
        const n = neighbours[i];
        const key = n.x + ',' + n.y;
        if (visited.has(key)) continue;
        visited.add(key);
        parent.set(key, current.x + ',' + current.y);
        if (n.x === toX && n.y === toY) { found = true; break; }
        queue.push(n);
      }
    }
    if (!found) return null;
    const path = [];
    let cursor = toX + ',' + toY;
    while (cursor) {
      const parts = cursor.split(',');
      path.push({ x: Number(parts[0]), y: Number(parts[1]) });
      if (cursor === startKey) break;
      cursor = parent.get(cursor);
    }
    path.reverse();
    return path;
  }

  function findFarthestCell(maze, fromX, fromY, excluded) {
    const dist = computeBreadthFirstDistances(maze, fromX, fromY);
    let best = { x: fromX, y: fromY, dist: 0 };
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (excluded && excluded.has(x + ',' + y)) continue;
        if (dist[y][x] > best.dist) best = { x: x, y: y, dist: dist[y][x] };
      }
    }
    return best;
  }

  function collectCellsByDistance(maze, fromX, fromY, minDist, maxDist) {
    const dist = computeBreadthFirstDistances(maze, fromX, fromY);
    const found = [];
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (dist[y][x] >= minDist && dist[y][x] <= maxDist) found.push({ x: x, y: y, dist: dist[y][x] });
      }
    }
    return found;
  }

  function pickSpreadCells(maze, random, count, anchors, minGap) {
    const chosen = [];
    const taken = new Set();
    anchors.forEach(function (a) { taken.add(a.x + ',' + a.y); });
    const candidates = [];
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (!taken.has(x + ',' + y)) candidates.push({ x: x, y: y });
      }
    }
    const order = shuffled(random, candidates);
    for (let i = 0; i < order.length && chosen.length < count; i++) {
      const spot = order[i];
      let clear = true;
      for (let j = 0; j < chosen.length; j++) {
        const gap = Math.abs(chosen[j].x - spot.x) + Math.abs(chosen[j].y - spot.y);
        if (gap < minGap) { clear = false; break; }
      }
      if (clear) chosen.push(spot);
    }
    return chosen;
  }

  function verifyMazeConnectivity(maze) {
    const dist = computeBreadthFirstDistances(maze, 0, 0);
    let reached = 0;
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        if (dist[y][x] >= 0) reached++;
      }
    }
    return { reached: reached, total: maze.cols * maze.rows, connected: reached === maze.cols * maze.rows };
  }

  // Campaign geometry: four descents, each wider and deeper.
  const LEVEL_SIZES = [
    { cols: 21, rows: 15 },
    { cols: 27, rows: 19 },
    { cols: 35, rows: 25 },
    { cols: 43, rows: 31 }
  ];

  const api = {
    DIRECTIONS: DIRECTIONS,
    GENERATORS: GENERATORS,
    LEVEL_SIZES: LEVEL_SIZES,
    createSeededRandom: createSeededRandom,
    randomInt: randomInt,
    shuffled: shuffled,
    generateMaze: generateMaze,
    generateRecursiveBacktrackerMaze: generateRecursiveBacktrackerMaze,
    generatePrimMaze: generatePrimMaze,
    generateBraidMaze: generateBraidMaze,
    braidMazeLoops: braidMazeLoops,
    openNeighbours: openNeighbours,
    canStep: canStep,
    countOpenWalls: countOpenWalls,
    computeBreadthFirstDistances: computeBreadthFirstDistances,
    computeBreadthFirstPath: computeBreadthFirstPath,
    findFarthestCell: findFarthestCell,
    collectCellsByDistance: collectCellsByDistance,
    pickSpreadCells: pickSpreadCells,
    verifyMazeConnectivity: verifyMazeConnectivity
  };

  global.LumenGen = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
