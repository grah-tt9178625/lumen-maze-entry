// LUMEN MAZE — Procedural World & Biome Engine (rendering half).
// All canvas drawing lives here: dimensional biome walls, lantern fog,
// the hooded hero, sentries with vision cones, the beaming Golden Key,
// the EXIT PORTAL vortex and its guardian, plus the Explorer's Map.
// maze-game.js mutates state; this file only reads it.

(function (global) {
  'use strict';

  var BIOMES = [
    {
      id: 'ember', name: 'Ember Crypt', sub: 'Level 1 · torches & embers',
      wall: '#4a2417', wallDark: '#241009', glow: '#ff9a3c',
      floorA: '#1d110a', floorB: '#26160d', accent: '#ffb347', mote: '#ffb36b'
    },
    {
      id: 'frost', name: 'Frost Vault', sub: 'Level 2 · ice & aurora',
      wall: '#1b3d5c', wallDark: '#0a1c2e', glow: '#7fd4ff',
      floorA: '#0a1826', floorB: '#0e2133', accent: '#a8e6ff', mote: '#cfeeff'
    },
    {
      id: 'verdant', name: 'Verdant Ruin', sub: 'Level 3 · moss & fireflies',
      wall: '#21452a', wallDark: '#0c2012', glow: '#8be06a',
      floorA: '#0d1f12', floorB: '#122a18', accent: '#b6f09a', mote: '#d8ffb0'
    },
    {
      id: 'abyss', name: 'Abyssal Void', sub: 'Level 4 · stars & void',
      wall: '#2b1e57', wallDark: '#120a2e', glow: '#b18cff',
      floorA: '#0c0820', floorB: '#120c2c', accent: '#d3b8ff', mote: '#e6d9ff'
    }
  ];

  var TRAP_CYCLE = 2.4;

  function trapPhaseAt(elapsed, phase) {
    var t = ((elapsed + phase) % TRAP_CYCLE + TRAP_CYCLE) % TRAP_CYCLE;
    if (t < 1.2) return 'down';
    if (t < 1.6) return 'warn';
    return 'up';
  }

  function computeView(canvas, cols, rows) {
    var pad = 14;
    var availW = canvas.width - pad * 2;
    var availH = canvas.height - pad * 2;
    var cell = Math.min(availW / cols, availH / rows);
    var w = cell * cols;
    var h = cell * rows;
    return {
      cell: cell,
      ox: (canvas.width - w) / 2,
      oy: (canvas.height - h) / 2,
      w: w,
      h: h,
      cols: cols,
      rows: rows
    };
  }

  function cx(view, x) { return view.ox + (x + 0.5) * view.cell; }
  function cy(view, y) { return view.oy + (y + 0.5) * view.cell; }

  function hash2(x, y) {
    var n = (x * 374761393 + y * 668265263) >>> 0;
    n = (n ^ (n >> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >> 16)) >>> 0) / 4294967296;
  }

  function distCells(ax, ay, bx, by) {
    var dx = ax - bx;
    var dy = ay - by;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function cellExplored(state, x, y) {
    if (!state.explored) return true;
    return state.explored[y * state.cols + x] === 1;
  }

  function entityVisible(state, x, y) {
    if (!state.fogOn) return true;
    if (cellExplored(state, x, y)) return true;
    return distCells(state.player.px, state.player.py, x, y) <= 3.8;
  }

  // ---- floor & walls -------------------------------------------------------

  function drawFloor(ctx, view, state) {
    var biome = state.biome;
    var cell = view.cell;
    for (var y = 0; y < view.rows; y++) {
      for (var x = 0; x < view.cols; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? biome.floorA : biome.floorB;
        ctx.fillRect(view.ox + x * cell, view.oy + y * cell, cell + 0.5, cell + 0.5);
        var h = hash2(x, y);
        if (h > 0.72) {
          ctx.fillStyle = 'rgba(255,255,255,0.05)';
          ctx.beginPath();
          ctx.arc(cx(view, x) + (h - 0.5) * cell * 0.4, cy(view, y) + (hash2(y, x) - 0.5) * cell * 0.4, Math.max(1, cell * 0.045), 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }
  }

  function wallSegment(ctx, view, x0, y0, x1, y1, biome) {
    var cell = view.cell;
    ctx.lineCap = 'round';
    // Drop shadow gives the wall its height.
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = cell * 0.3;
    ctx.beginPath();
    ctx.moveTo(x0 + cell * 0.06, y0 + cell * 0.1);
    ctx.lineTo(x1 + cell * 0.06, y1 + cell * 0.1);
    ctx.stroke();
    // Stone body.
    ctx.strokeStyle = biome.wall;
    ctx.lineWidth = cell * 0.24;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    // Biome-tinted glowing top edge.
    ctx.strokeStyle = biome.glow;
    ctx.globalAlpha = 0.75;
    ctx.lineWidth = Math.max(1, cell * 0.07);
    ctx.beginPath();
    ctx.moveTo(x0, y0 - cell * 0.05);
    ctx.lineTo(x1, y1 - cell * 0.05);
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  function drawWalls(ctx, view, state) {
    var maze = state.maze;
    var biome = state.biome;
    var cell = view.cell;
    var x, y;
    for (y = 0; y < view.rows; y++) {
      for (x = 0; x < view.cols; x++) {
        var w = maze.walls[y * view.cols + x];
        var left = view.ox + x * cell;
        var top = view.oy + y * cell;
        if (w & MazeGen.WALL_N) wallSegment(ctx, view, left, top, left + cell, top, biome);
        if (w & MazeGen.WALL_W) wallSegment(ctx, view, left, top, left, top + cell, biome);
        if (y === view.rows - 1 && (w & MazeGen.WALL_S)) wallSegment(ctx, view, left, top + cell, left + cell, top + cell, biome);
        if (x === view.cols - 1 && (w & MazeGen.WALL_E)) wallSegment(ctx, view, left + cell, top, left + cell, top + cell, biome);
      }
    }
    // Corner posts where walls meet.
    ctx.fillStyle = biome.wallDark;
    for (y = 0; y <= view.rows; y++) {
      for (x = 0; x <= view.cols; x++) {
        ctx.beginPath();
        ctx.arc(view.ox + x * cell, view.oy + y * cell, Math.max(1.2, cell * 0.07), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  // ---- paths ---------------------------------------------------------------

  function drawTraveledPath(ctx, view, state) {
    var trail = state.player.trail;
    if (!trail || trail.length < 2) return;
    ctx.strokeStyle = 'rgba(255,190,60,0.5)';
    ctx.lineWidth = Math.max(2, view.cell * 0.3);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx(view, trail[0].x), cy(view, trail[0].y));
    for (var i = 1; i < trail.length; i++) {
      ctx.lineTo(cx(view, trail[i].x), cy(view, trail[i].y));
    }
    ctx.lineTo(cx(view, state.player.px), cy(view, state.player.py));
    ctx.stroke();
  }

  function drawHintPath(ctx, view, state, now) {
    if (!state.hintPath || state.hintPath.length < 2) return;
    if (state.elapsed > state.hintUntil && !state.demoMode) return;
    var cell = view.cell;
    // Soft golden underlay so the route reads even through dim fog.
    ctx.strokeStyle = 'rgba(255,215,90,0.2)';
    ctx.lineWidth = Math.max(3, cell * 0.5);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(cx(view, state.hintPath[0].x), cy(view, state.hintPath[0].y));
    for (var j = 1; j < state.hintPath.length; j++) {
      ctx.lineTo(cx(view, state.hintPath[j].x), cy(view, state.hintPath[j].y));
    }
    ctx.stroke();
    var pulse = 0.8 + 0.2 * Math.sin(now * 5);
    ctx.fillStyle = 'rgba(255,222,110,' + pulse.toFixed(3) + ')';
    ctx.strokeStyle = 'rgba(90,55,0,0.65)';
    ctx.lineWidth = 1;
    for (var i = 1; i < state.hintPath.length; i++) {
      var a = state.hintPath[i - 1];
      var b = state.hintPath[i];
      var mx = (cx(view, a.x) + cx(view, b.x)) / 2;
      var my = (cy(view, a.y) + cy(view, b.y)) / 2;
      var ang = Math.atan2(cy(view, b.y) - cy(view, a.y), cx(view, b.x) - cx(view, a.x));
      var s = Math.max(5, cell * 0.42);
      ctx.save();
      ctx.translate(mx, my);
      ctx.rotate(ang);
      ctx.beginPath();
      ctx.moveTo(s * 0.65, 0);
      ctx.lineTo(-s * 0.45, -s * 0.6);
      ctx.lineTo(-s * 0.08, 0);
      ctx.lineTo(-s * 0.45, s * 0.6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  // ---- entities ------------------------------------------------------------

  function drawGem(ctx, view, gem, now) {
    var x = cx(view, gem.x);
    var y = cy(view, gem.y) + Math.sin(now * 2.4 + gem.spin) * view.cell * 0.06;
    var s = view.cell * (gem.value >= 300 ? 0.34 : 0.27);
    var color = gem.value >= 300 ? '#ff7ad9' : '#54e0ff';
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 12;
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(x, y - s);
    ctx.lineTo(x + s * 0.7, y);
    ctx.lineTo(x, y + s);
    ctx.lineTo(x - s * 0.7, y);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(x, y - s * 0.55);
    ctx.lineTo(x + s * 0.34, y);
    ctx.lineTo(x, y + s * 0.55);
    ctx.lineTo(x - s * 0.34, y);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawTrap(ctx, view, trap, state, now) {
    var x = cx(view, trap.x);
    var y = cy(view, trap.y);
    var cell = view.cell;
    var phase = trapPhaseAt(state.elapsed, trap.phase);
    ctx.fillStyle = 'rgba(120,130,150,0.25)';
    ctx.fillRect(x - cell * 0.36, y - cell * 0.36, cell * 0.72, cell * 0.72);
    ctx.strokeStyle = 'rgba(180,190,210,0.5)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x - cell * 0.36, y - cell * 0.36, cell * 0.72, cell * 0.72);
    var heights = { down: 0.06, warn: 0.2, up: 0.52 };
    var h = cell * heights[phase];
    ctx.fillStyle = phase === 'up' ? '#e8eef7' : '#9aa7ba';
    for (var i = -1; i <= 1; i++) {
      for (var j = -1; j <= 1; j++) {
        var sx = x + i * cell * 0.2;
        var sy = y + j * cell * 0.2 + cell * 0.16;
        ctx.beginPath();
        ctx.moveTo(sx - cell * 0.07, sy);
        ctx.lineTo(sx, sy - h);
        ctx.lineTo(sx + cell * 0.07, sy);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (phase !== 'down') {
      ctx.strokeStyle = 'rgba(255,210,90,0.9)';
      ctx.lineWidth = 1.4;
      for (var s = 0; s < 3; s++) {
        var a = hash2(trap.x * 7 + s, Math.floor(now * 9) + trap.y) * Math.PI * 2;
        var r = cell * (0.2 + hash2(s, trap.x + Math.floor(now * 9)) * 0.22);
        ctx.beginPath();
        ctx.moveTo(x, y - h * 0.6);
        ctx.lineTo(x + Math.cos(a) * r, y - h * 0.6 + Math.sin(a) * r * 0.6);
        ctx.stroke();
      }
    }
  }

  function drawTeleporter(ctx, view, tp, state, now) {
    var colors = ['#54e0ff', '#c792ff'];
    var ends = [{ x: tp.ax, y: tp.ay }, { x: tp.bx, y: tp.by }];
    for (var i = 0; i < ends.length; i++) {
      var e = ends[i];
      if (!entityVisible(state, e.x, e.y)) continue;
      var x = cx(view, e.x);
      var y = cy(view, e.y);
      var cell = view.cell;
      var color = colors[tp.hue % colors.length];
      // Beam column.
      var grad = ctx.createLinearGradient(x, y - cell * 1.9, x, y);
      grad.addColorStop(0, 'rgba(255,255,255,0)');
      grad.addColorStop(1, color);
      ctx.globalAlpha = 0.42 + 0.12 * Math.sin(now * 3 + i * 2);
      ctx.fillStyle = grad;
      ctx.fillRect(x - cell * 0.2, y - cell * 1.9, cell * 0.4, cell * 1.9);
      ctx.globalAlpha = 1;
      // Pad rings.
      ctx.strokeStyle = color;
      ctx.lineWidth = Math.max(1.6, cell * 0.07);
      ctx.beginPath();
      ctx.ellipse(x, y + cell * 0.14, cell * 0.36, cell * 0.17, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 0.65;
      ctx.beginPath();
      ctx.ellipse(x, y + cell * 0.14, cell * 0.21, cell * 0.1, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      // Rising motes in the beam.
      ctx.fillStyle = color;
      for (var m = 0; m < 3; m++) {
        var t = ((now * 0.7 + m / 3 + i * 0.4) % 1);
        ctx.beginPath();
        ctx.arc(x + Math.sin(now * 4 + m * 2.1) * cell * 0.09, y - t * cell * 1.7, Math.max(1.2, cell * 0.05), 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  function drawKey(ctx, view, state, now) {
    if (state.keyHeld) return;
    var kp = state.keyPos;
    if (!entityVisible(state, kp.x, kp.y)) return;
    var x = cx(view, kp.x);
    var y = cy(view, kp.y) + Math.sin(now * 2) * view.cell * 0.07;
    var cell = view.cell;
    // Light beam.
    var grad = ctx.createLinearGradient(x, y - cell * 2.8, x, y);
    grad.addColorStop(0, 'rgba(255,220,110,0)');
    grad.addColorStop(1, 'rgba(255,220,110,0.62)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x - cell * 0.12, y - cell * 2.8);
    ctx.lineTo(x + cell * 0.12, y - cell * 2.8);
    ctx.lineTo(x + cell * 0.34, y + cell * 0.2);
    ctx.lineTo(x - cell * 0.34, y + cell * 0.2);
    ctx.closePath();
    ctx.fill();
    // Halo.
    ctx.fillStyle = 'rgba(255,215,90,0.26)';
    ctx.beginPath();
    ctx.arc(x, y, cell * 0.46, 0, Math.PI * 2);
    ctx.fill();
    // The key itself: ring, shaft, two teeth.
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(-0.5 + Math.sin(now * 1.6) * 0.08);
    ctx.strokeStyle = '#ffd75e';
    ctx.fillStyle = '#ffd75e';
    ctx.lineWidth = Math.max(2, cell * 0.1);
    ctx.shadowColor = '#ffbe3c';
    ctx.shadowBlur = 12;
    ctx.beginPath();
    ctx.arc(-cell * 0.17, 0, cell * 0.16, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-cell * 0.02, 0);
    ctx.lineTo(cell * 0.32, 0);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cell * 0.19, 0);
    ctx.lineTo(cell * 0.19, cell * 0.15);
    ctx.moveTo(cell * 0.32, 0);
    ctx.lineTo(cell * 0.32, cell * 0.19);
    ctx.stroke();
    ctx.restore();
    // Sparkles.
    ctx.fillStyle = 'rgba(255,240,180,0.95)';
    for (var i = 0; i < 4; i++) {
      var a = now * 2.2 + i * (Math.PI / 2);
      var r = cell * 0.36;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * r, y + Math.sin(a) * r * 0.7, Math.max(1.2, cell * 0.04), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawGuardian(ctx, view, state, now) {
    var ex = state.exit;
    var gx = cx(view, ex.x) - view.cell * 0.34;
    var gy = cy(view, ex.y) + view.cell * 0.3;
    var cell = view.cell;
    var near = distCells(state.player.px, state.player.py, ex.x, ex.y) <= 5;
    // Alert ring.
    if (near && !state.keyHeld) {
      ctx.strokeStyle = 'rgba(255,70,70,' + (0.55 + 0.4 * Math.sin(now * 6)).toFixed(3) + ')';
      ctx.lineWidth = Math.max(1.6, cell * 0.06);
      ctx.beginPath();
      ctx.arc(gx, gy - cell * 0.2, cell * (0.42 + 0.05 * Math.sin(now * 6)), 0, Math.PI * 2);
      ctx.stroke();
    }
    // Stone statue: plinth, robed body, hooded head, glowing eyes.
    ctx.fillStyle = '#5a6274';
    ctx.fillRect(gx - cell * 0.16, gy + cell * 0.18, cell * 0.32, cell * 0.1);
    ctx.fillStyle = '#79839c';
    ctx.beginPath();
    ctx.moveTo(gx - cell * 0.15, gy + cell * 0.2);
    ctx.lineTo(gx - cell * 0.08, gy - cell * 0.22);
    ctx.lineTo(gx + cell * 0.08, gy - cell * 0.22);
    ctx.lineTo(gx + cell * 0.15, gy + cell * 0.2);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#8d97b0';
    ctx.beginPath();
    ctx.arc(gx, gy - cell * 0.3, cell * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = state.keyHeld ? '#ffd75e' : '#ff5a5a';
    ctx.beginPath();
    ctx.arc(gx - cell * 0.04, gy - cell * 0.3, Math.max(1, cell * 0.02), 0, Math.PI * 2);
    ctx.arc(gx + cell * 0.04, gy - cell * 0.3, Math.max(1, cell * 0.02), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawPortal(ctx, view, state, now) {
    var ex = state.exit;
    if (!entityVisible(state, ex.x, ex.y) && !state.keyHeld) return;
    var x = cx(view, ex.x);
    var y = cy(view, ex.y);
    var cell = view.cell;
    // Beacon beam once the key is held.
    if (state.keyHeld) {
      var grad = ctx.createLinearGradient(x, y - cell * 3, x, y);
      grad.addColorStop(0, 'rgba(255,215,90,0)');
      grad.addColorStop(1, 'rgba(255,215,90,0.45)');
      ctx.fillStyle = grad;
      ctx.fillRect(x - cell * 0.22, y - cell * 3, cell * 0.44, cell * 3);
    }
    // Vortex rings, gold and purple, counter-rotating.
    var rings = [
      { r: 0.44, color: '#ffd75e', speed: 1.4, width: 0.08 },
      { r: 0.33, color: '#b18cff', speed: -2.0, width: 0.07 },
      { r: 0.23, color: '#ffe9a8', speed: 2.8, width: 0.06 }
    ];
    for (var i = 0; i < rings.length; i++) {
      var ring = rings[i];
      ctx.strokeStyle = ring.color;
      ctx.lineWidth = Math.max(1.6, cell * ring.width);
      ctx.globalAlpha = state.keyHeld ? 0.95 : 0.6;
      var start = now * ring.speed + i * 1.3;
      ctx.beginPath();
      ctx.arc(x, y, cell * ring.r, start, start + Math.PI * 1.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(x, y, cell * ring.r, start + Math.PI, start + Math.PI * 1.7);
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = state.keyHeld ? 'rgba(255,240,190,0.95)' : 'rgba(190,170,255,0.65)';
    ctx.beginPath();
    ctx.arc(x, y, cell * 0.11, 0, Math.PI * 2);
    ctx.fill();
    drawGuardian(ctx, view, state, now);
    // Floating label, clamped inside the maze frame: the exit sits in the
    // top-right corner cell, where an unclamped label would clip away.
    var fontPx = Math.max(11, Math.round(cell * 0.4));
    var labelY = y - cell * 0.9 + Math.sin(now * 2) * cell * 0.05;
    labelY = Math.max(labelY, view.oy + fontPx + 8);
    ctx.font = 'bold ' + fontPx + 'px system-ui, sans-serif';
    ctx.textAlign = 'center';
    var text = 'EXIT PORTAL';
    var w = ctx.measureText(text).width + 16;
    ctx.fillStyle = 'rgba(10,8,28,0.85)';
    ctx.strokeStyle = state.keyHeld ? '#ffd75e' : '#8d7bff';
    ctx.lineWidth = 1.3;
    var rx = Math.max(view.ox + 2, Math.min(x - w / 2, view.ox + view.w - w - 2));
    var ry = labelY - fontPx * 0.9;
    var rh = Math.max(16, cell * 0.56);
    ctx.beginPath();
    ctx.roundRect(rx, ry, w, rh, 6);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = state.keyHeld ? '#ffe9a8' : '#cfc4ff';
    ctx.fillText(text, rx + w / 2, labelY);
    ctx.textAlign = 'left';
  }

  // A crisp vector snowflake (❄) over a frozen sentry: six spoked arms with
  // branch ticks, readable at screenshot scale where an emoji glyph blurs.
  function drawSnowflake(ctx, x, y, r) {
    ctx.strokeStyle = '#eaf8ff';
    ctx.lineWidth = Math.max(1.6, r * 0.22);
    ctx.lineCap = 'round';
    ctx.beginPath();
    for (var i = 0; i < 6; i++) {
      var a = (i * Math.PI) / 3 - Math.PI / 2;
      var ex = x + Math.cos(a) * r;
      var ey = y + Math.sin(a) * r;
      ctx.moveTo(x, y);
      ctx.lineTo(ex, ey);
      var bx = x + Math.cos(a) * r * 0.62;
      var by = y + Math.sin(a) * r * 0.62;
      var t1 = a + 0.7;
      var t2 = a - 0.7;
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(t1) * r * 0.34, by + Math.sin(t1) * r * 0.34);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + Math.cos(t2) * r * 0.34, by + Math.sin(t2) * r * 0.34);
    }
    ctx.stroke();
    ctx.fillStyle = '#eaf8ff';
    ctx.beginPath();
    ctx.arc(x, y, Math.max(1.2, r * 0.16), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSentry(ctx, view, sentry, state, now) {
    if (!entityVisible(state, Math.round(sentry.px), Math.round(sentry.py))) return;
    var x = cx(view, sentry.px);
    var y = cy(view, sentry.py);
    var cell = view.cell;
    // Vision cone.
    var range = cell * 4;
    var half = 0.62;
    ctx.fillStyle = sentry.alert ? 'rgba(255,60,60,0.2)' : 'rgba(255,80,80,0.11)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.arc(x, y, range, sentry.facing - half, sentry.facing + half);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,90,90,0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(sentry.facing - half) * range, y + Math.sin(sentry.facing - half) * range);
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(sentry.facing + half) * range, y + Math.sin(sentry.facing + half) * range);
    ctx.stroke();
    // Robed body.
    var bob = Math.sin(now * 6 + sentry.stepPhase) * cell * 0.03;
    ctx.fillStyle = '#7a1f2b';
    ctx.beginPath();
    ctx.moveTo(x - cell * 0.2, y + cell * 0.26 + bob);
    ctx.lineTo(x - cell * 0.1, y - cell * 0.14 + bob);
    ctx.lineTo(x + cell * 0.1, y - cell * 0.14 + bob);
    ctx.lineTo(x + cell * 0.2, y + cell * 0.26 + bob);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#a52a3a';
    ctx.beginPath();
    ctx.arc(x, y - cell * 0.2 + bob, cell * 0.13, 0, Math.PI * 2);
    ctx.fill();
    // Eyes track the facing direction.
    ctx.fillStyle = '#ffd75e';
    var ex = Math.cos(sentry.facing) * cell * 0.05;
    var ey = Math.sin(sentry.facing) * cell * 0.03;
    ctx.beginPath();
    ctx.arc(x + ex - cell * 0.045, y - cell * 0.2 + bob + ey, Math.max(1, cell * 0.022), 0, Math.PI * 2);
    ctx.arc(x + ex + cell * 0.045, y - cell * 0.2 + bob + ey, Math.max(1, cell * 0.022), 0, Math.PI * 2);
    ctx.fill();
    if (sentry.alert && !sentry.frozen) {
      ctx.font = 'bold ' + Math.max(14, Math.round(cell * 0.55)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = '#ffd75e';
      ctx.fillText('!', x, y - cell * 0.52 + Math.sin(now * 8) * 2);
      ctx.textAlign = 'left';
    }
    if (sentry.frozen) {
      ctx.fillStyle = 'rgba(170,225,255,0.32)';
      ctx.beginPath();
      ctx.arc(x, y, cell * 0.36, 0, Math.PI * 2);
      ctx.fill();
      drawSnowflake(ctx, x, y - cell * 0.52, Math.max(7, cell * 0.26));
    }
  }

  function drawHero(ctx, view, state, now) {
    var p = state.player;
    var x = cx(view, p.px);
    var y = cy(view, p.py);
    var cell = view.cell;
    // Golden dash trail.
    if (state.dashing && p.trail.length > 1) {
      for (var i = Math.max(0, p.trail.length - 8); i < p.trail.length; i++) {
        var t = p.trail[i];
        ctx.fillStyle = 'rgba(255,200,70,' + (0.12 + 0.05 * (i % 4)).toFixed(2) + ')';
        ctx.beginPath();
        ctx.arc(cx(view, t.x), cy(view, t.y), cell * 0.26, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    var invuln = state.elapsed < p.invulnUntil;
    if (invuln && Math.floor(now * 10) % 2 === 0) ctx.globalAlpha = 0.45;
    var bob = p.moving ? Math.abs(Math.sin(now * 11)) * cell * 0.05 : Math.sin(now * 2) * cell * 0.02;
    // Cloak.
    ctx.fillStyle = '#1f7a6d';
    ctx.beginPath();
    ctx.moveTo(x - cell * 0.22, y + cell * 0.28 - bob);
    ctx.lineTo(x - cell * 0.1, y - cell * 0.12 - bob);
    ctx.lineTo(x + cell * 0.1, y - cell * 0.12 - bob);
    ctx.lineTo(x + cell * 0.22, y + cell * 0.28 - bob);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#ffd75e';
    ctx.lineWidth = Math.max(1, cell * 0.04);
    ctx.beginPath();
    ctx.moveTo(x - cell * 0.18, y + cell * 0.2 - bob);
    ctx.lineTo(x + cell * 0.18, y + cell * 0.2 - bob);
    ctx.stroke();
    // Hood and face.
    ctx.fillStyle = '#2aa58f';
    ctx.beginPath();
    ctx.arc(x, y - cell * 0.2 - bob, cell * 0.15, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0d2b26';
    ctx.beginPath();
    ctx.arc(x, y - cell * 0.19 - bob, cell * 0.09, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#ffe9a8';
    ctx.beginPath();
    ctx.arc(x - cell * 0.035, y - cell * 0.19 - bob, Math.max(1, cell * 0.02), 0, Math.PI * 2);
    ctx.arc(x + cell * 0.035, y - cell * 0.19 - bob, Math.max(1, cell * 0.02), 0, Math.PI * 2);
    ctx.fill();
    // Lantern in hand.
    var lx = x + Math.cos(p.facing) * cell * 0.24;
    var ly = y + Math.sin(p.facing) * cell * 0.12 + cell * 0.05;
    ctx.fillStyle = '#ffdf8a';
    ctx.shadowColor = '#ffbe3c';
    ctx.shadowBlur = 14;
    ctx.beginPath();
    ctx.arc(lx, ly, Math.max(2, cell * 0.07), 0, Math.PI * 2);
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    if (state.keyHeld) {
      ctx.font = Math.max(11, Math.round(cell * 0.38)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('🗝', x + cell * 0.32, y - cell * 0.36 - bob);
      ctx.textAlign = 'left';
    }
  }

  function drawPopups(ctx, view, state, now) {
    for (var i = 0; i < state.popups.length; i++) {
      var pop = state.popups[i];
      // Demo scenes stage their popups at a fixed mid-rise age so a still
      // screenshot always catches them, whatever the frame clock does.
      var age = state.demoMode ? 0.35 : now - pop.bornAt;
      if (age < 0 || age > 1.4) continue;
      var x = cx(view, pop.x);
      var y = cy(view, pop.y) - age * view.cell * 0.9;
      ctx.globalAlpha = Math.max(0, 1 - age / 1.4);
      ctx.font = 'bold ' + Math.max(15, Math.round(view.cell * 0.62)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.strokeStyle = 'rgba(8,6,20,0.9)';
      ctx.lineWidth = 4;
      ctx.strokeText(pop.text, x, y);
      ctx.fillStyle = pop.color || '#ffd75e';
      ctx.fillText(pop.text, x, y);
      ctx.globalAlpha = 1;
      ctx.textAlign = 'left';
    }
  }

  function drawMotes(ctx, view, state, now) {
    ctx.fillStyle = state.biome.mote;
    for (var i = 0; i < state.motes.length; i++) {
      var m = state.motes[i];
      var x = view.ox + m.x * view.w;
      var y = view.oy + m.y * view.h;
      ctx.globalAlpha = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(now * 1.7 + m.phase));
      ctx.beginPath();
      ctx.arc(x, y, m.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  // ---- fog -----------------------------------------------------------------

  function drawFog(ctx, view, state, now) {
    if (!state.fogOn) return;
    var cell = view.cell;
    var px = state.player.px;
    var py = state.player.py;
    var flareActive = state.elapsed < state.flareUntil;
    var lanternR = flareActive ? 9 : 3.3;
    for (var y = 0; y < view.rows; y++) {
      for (var x = 0; x < view.cols; x++) {
        var d = distCells(px, py, x, y);
        var explored = cellExplored(state, x, y);
        var alpha;
        if (d <= lanternR * 0.55) alpha = 0.04;
        else if (d <= lanternR) alpha = 0.04 + ((d - lanternR * 0.55) / (lanternR * 0.45)) * (explored ? 0.5 : 0.88);
        else alpha = explored ? 0.55 : 0.94;
        if (alpha <= 0.02) continue;
        ctx.fillStyle = 'rgba(3,4,12,' + alpha.toFixed(3) + ')';
        ctx.fillRect(view.ox + x * cell - 0.5, view.oy + y * cell - 0.5, cell + 1, cell + 1);
      }
    }
    // Warm lantern glow.
    var hx = cx(view, px);
    var hy = cy(view, py);
    var glowR = cell * (flareActive ? 9 : 3.6);
    var grad = ctx.createRadialGradient(hx, hy, cell * 0.2, hx, hy, glowR);
    grad.addColorStop(0, 'rgba(255,190,90,0.28)');
    grad.addColorStop(0.55, 'rgba(255,170,70,0.1)');
    grad.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(hx, hy, glowR, 0, Math.PI * 2);
    ctx.fill();
    // Flare pulse ring.
    if (flareActive) {
      var t = 1 - (state.flareUntil - state.elapsed) / 2.5;
      ctx.strokeStyle = 'rgba(255,225,150,' + (0.7 * (1 - t)).toFixed(3) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(hx, hy, cell * (1 + t * 8), 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // ---- scene ---------------------------------------------------------------

  function drawScene(ctx, canvas, state, now) {
    var view = computeView(canvas, state.cols, state.rows);
    ctx.fillStyle = '#070b1a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    // Frame glow.
    ctx.strokeStyle = state.biome.glow;
    ctx.globalAlpha = 0.35;
    ctx.lineWidth = 2;
    ctx.strokeRect(view.ox - 6, view.oy - 6, view.w + 12, view.h + 12);
    ctx.globalAlpha = 1;

    drawFloor(ctx, view, state);
    drawTraveledPath(ctx, view, state);

    var i;
    for (i = 0; i < state.traps.length; i++) {
      if (entityVisible(state, state.traps[i].x, state.traps[i].y)) drawTrap(ctx, view, state.traps[i], state, now);
    }
    for (i = 0; i < state.teleporters.length; i++) drawTeleporter(ctx, view, state.teleporters[i], state, now);
    for (i = 0; i < state.gems.length; i++) {
      var gem = state.gems[i];
      if (!gem.taken && entityVisible(state, gem.x, gem.y)) drawGem(ctx, view, gem, now);
    }
    drawKey(ctx, view, state, now);
    drawPortal(ctx, view, state, now);
    drawWalls(ctx, view, state);
    drawHintPath(ctx, view, state, now);
    for (i = 0; i < state.sentries.length; i++) drawSentry(ctx, view, state.sentries[i], state, now);
    drawHero(ctx, view, state, now);
    drawMotes(ctx, view, state, now);
    drawFog(ctx, view, state, now);
    // Popups and hero lantern read through the fog edge.
    drawPopups(ctx, view, state, now);
    return view;
  }

  // ---- minimap -------------------------------------------------------------

  function drawStar(ctx, x, y, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var ang = -Math.PI / 2 + i * (Math.PI / 5);
      var rad = i % 2 === 0 ? r : r * 0.45;
      var px = x + Math.cos(ang) * rad;
      var py = y + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawMinimap(ctx, canvas, state, now) {
    var view = computeView(canvas, state.cols, state.rows);
    var cell = view.cell;
    ctx.fillStyle = '#0d0618';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    var x, y;
    for (y = 0; y < view.rows; y++) {
      for (x = 0; x < view.cols; x++) {
        if (!cellExplored(state, x, y)) continue;
        ctx.fillStyle = (x + y) % 2 === 0 ? '#c98a2d' : '#b57d28';
        ctx.fillRect(view.ox + x * cell, view.oy + y * cell, cell + 0.5, cell + 0.5);
      }
    }
    // Explored walls.
    ctx.strokeStyle = '#241243';
    ctx.lineWidth = Math.max(1, cell * 0.22);
    ctx.lineCap = 'round';
    for (y = 0; y < view.rows; y++) {
      for (x = 0; x < view.cols; x++) {
        if (!cellExplored(state, x, y)) continue;
        var w = state.maze.walls[y * view.cols + x];
        var left = view.ox + x * cell;
        var top = view.oy + y * cell;
        ctx.beginPath();
        if (w & MazeGen.WALL_N) { ctx.moveTo(left, top); ctx.lineTo(left + cell, top); }
        if (w & MazeGen.WALL_W) { ctx.moveTo(left, top); ctx.lineTo(left, top + cell); }
        if (y === view.rows - 1 && (w & MazeGen.WALL_S)) { ctx.moveTo(left, top + cell); ctx.lineTo(left + cell, top + cell); }
        if (x === view.cols - 1 && (w & MazeGen.WALL_E)) { ctx.moveTo(left + cell, top); ctx.lineTo(left + cell, top + cell); }
        ctx.stroke();
      }
    }
    // Traveled route in bright gold.
    var trail = state.player.trail;
    if (trail && trail.length > 1) {
      ctx.strokeStyle = '#ffe9a8';
      ctx.lineWidth = Math.max(1.2, cell * 0.3);
      ctx.beginPath();
      ctx.moveTo(cx(view, trail[0].x), cy(view, trail[0].y));
      for (var i = 1; i < trail.length; i++) ctx.lineTo(cx(view, trail[i].x), cy(view, trail[i].y));
      ctx.stroke();
    }
    // Key marker once seen.
    if (!state.keyHeld && cellExplored(state, state.keyPos.x, state.keyPos.y)) {
      ctx.fillStyle = '#ffd75e';
      ctx.beginPath();
      ctx.arc(cx(view, state.keyPos.x), cy(view, state.keyPos.y), Math.max(2, cell * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
    // Exit: blinking gold star.
    var blink = 0.55 + 0.45 * Math.sin(now * 4.5);
    ctx.globalAlpha = Math.max(0.35, blink);
    drawStar(ctx, cx(view, state.exit.x), cy(view, state.exit.y), Math.max(4, cell * 0.55), '#ffd75e');
    ctx.globalAlpha = 1;
    // Player: glowing green dot.
    var px = cx(view, state.player.px);
    var py = cy(view, state.player.py);
    ctx.fillStyle = 'rgba(61,255,122,0.3)';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(4, cell * 0.6), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3dff7a';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2.2, cell * 0.3), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#eafff1';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(1, cell * 0.12), 0, Math.PI * 2);
    ctx.fill();
    return view;
  }

  global.MazeRender = {
    BIOMES: BIOMES,
    TRAP_CYCLE: TRAP_CYCLE,
    trapPhaseAt: trapPhaseAt,
    computeView: computeView,
    drawScene: drawScene,
    drawMinimap: drawMinimap
  };
})(typeof window !== 'undefined' ? window : globalThis);
