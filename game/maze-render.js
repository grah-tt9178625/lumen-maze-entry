/* LUMEN MAZE — maze-render.js (v3.1 sprint polish)
   Canvas rendering: four biome art directions with dimensional glowing
   walls and corner orbs, torch-lit junctions, a hooded Lumen Warden hero
   with lantern glow and sparkle trail, a vector golden key under a light
   beam, a swirling EXIT portal with rune ring guarded by a stone
   guardian statue, faceted gems, warning-striped spike traps, linked
   teleporter rings, sentries with vision cones, ambient biome motes,
   particles, floating score popups, fog-of-war lantern light, an
   animated chevron hint path, and the explorer minimap. */
'use strict';

/* The four biome palettes. Each re-skins walls, floor, glow and motes. */
var BIOMES = {
  ember:   { name: 'EMBER CRYPT',   wall: '#ff8a4a', wallDark: '#a83c10', wallCore: '#ffe9c4', floorA: '#200d12', floorB: '#2b1219', glow: 'rgba(255,138,74,',  particle: '#ffb03a', accent: '#ffd75e', torch: '#ffcf7a', mote: 'ember' },
  frost:   { name: 'FROST VAULT',   wall: '#4fd8ff', wallDark: '#14608f', wallCore: '#eafcff', floorA: '#0a1828', floorB: '#10233c', glow: 'rgba(79,216,255,',  particle: '#b7f6ff', accent: '#8ef3ff', torch: '#c8f7ff', mote: 'snow' },
  verdant: { name: 'VERDANT RUIN',  wall: '#54e08a', wallDark: '#147a3c', wallCore: '#eaffef', floorA: '#0c1e10', floorB: '#142b12', glow: 'rgba(84,224,138,',  particle: '#a8ffb0', accent: '#d8ff7a', torch: '#eaffb0', mote: 'firefly' },
  abyss:   { name: 'ABYSSAL VOID',  wall: '#c07bff', wallDark: '#5e249e', wallCore: '#f7ecff', floorA: '#140b28', floorB: '#1e123d', glow: 'rgba(192,123,255,', particle: '#e3b3ff', accent: '#ff8ef3', torch: '#f3c8ff', mote: 'star' }
};

function biomePalette(key) { return BIOMES[key] || BIOMES.ember; }

/* Deterministic per-cell hash so torches, runes and motes stay put. */
function cellHash(x, y, salt) {
  var n = (x * 374761393 + y * 668265263 + (salt || 0) * 974634) >>> 0;
  n = (n ^ (n >> 13)) >>> 0; n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

/* Floor: two-tone tiles, a warm wash on explored cells, faint runes,
   and a soft vignette that lifts the centre of the labyrinth. */
function drawFloor(ctx, game, cell) {
  var pal = game.palette, w = game.level.w, h = game.level.h;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var i = y * w + x;
    ctx.fillStyle = (x + y) % 2 === 0 ? pal.floorA : pal.floorB;
    ctx.fillRect(x * cell, y * cell, cell, cell);
    if (game.visited && game.visited[i]) {
      ctx.fillStyle = pal.glow + '0.13)';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    } else if (game.seen && game.seen[i]) {
      ctx.fillStyle = pal.glow + '0.05)';
      ctx.fillRect(x * cell, y * cell, cell, cell);
    }
    if (cellHash(x, y, 7) > 0.84) {
      var cx = x * cell + cell / 2, cy = y * cell + cell / 2, r = cell * 0.13;
      ctx.fillStyle = pal.glow + '0.16)';
      ctx.beginPath();
      ctx.moveTo(cx, cy - r); ctx.lineTo(cx + r * 0.7, cy); ctx.lineTo(cx, cy + r); ctx.lineTo(cx - r * 0.7, cy);
      ctx.closePath(); ctx.fill();
    }
  }
  var W = w * cell, H = h * cell;
  var vig = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.72);
  vig.addColorStop(0, 'rgba(255,255,255,0.045)');
  vig.addColorStop(1, 'rgba(0,0,0,0.30)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, W, H);
}

/* One dimensional wall bar: drop shadow, dark body, lit face, hot core. */
function drawWallSegment(ctx, pal, x1, y1, x2, y2, thick) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = pal.glow + '0.30)';
  ctx.lineWidth = thick * 2.9;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = 'rgba(0,0,0,0.45)';
  ctx.lineWidth = thick * 1.25;
  ctx.beginPath(); ctx.moveTo(x1, y1 + thick * 0.32); ctx.lineTo(x2, y2 + thick * 0.32); ctx.stroke();
  ctx.strokeStyle = pal.wallDark;
  ctx.lineWidth = thick * 1.18;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = pal.wall;
  ctx.lineWidth = thick;
  ctx.beginPath(); ctx.moveTo(x1, y1 - thick * 0.10); ctx.lineTo(x2, y2 - thick * 0.10); ctx.stroke();
  ctx.strokeStyle = pal.wallCore;
  ctx.lineWidth = Math.max(1.2, thick * 0.36);
  ctx.beginPath(); ctx.moveTo(x1, y1 - thick * 0.16); ctx.lineTo(x2, y2 - thick * 0.16); ctx.stroke();
}

/* Glowing orb cap where wall bars meet — makes the maze read boldly. */
function drawCornerOrb(ctx, pal, cx, cy, cell) {
  var r = Math.max(2, cell * 0.085);
  var grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, 0, cx, cy, r * 1.9);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(0.4, pal.wallCore);
  grad.addColorStop(1, pal.wall);
  ctx.fillStyle = grad;
  ctx.shadowColor = pal.glow + '0.9)'; ctx.shadowBlur = cell * 0.22;
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
}

/* Every standing wall, corner orbs at junctions, torches on some cells. */
function drawWalls(ctx, game, cell, now) {
  var pal = game.palette, walls = game.level.walls, w = game.level.w, h = game.level.h;
  var thick = Math.max(3.2, cell * 0.20);
  var junctions = {};
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var c = walls[y * w + x], px = x * cell, py = y * cell;
    if (c & WALL_N) { drawWallSegment(ctx, pal, px, py, px + cell, py, thick); junctions[x + ',' + y] = 1; junctions[(x + 1) + ',' + y] = 1; }
    if (c & WALL_W) { drawWallSegment(ctx, pal, px, py, px, py + cell, thick); junctions[x + ',' + y] = 1; junctions[x + ',' + (y + 1)] = 1; }
    if (y === h - 1 && (c & WALL_S)) { drawWallSegment(ctx, pal, px, py + cell, px + cell, py + cell, thick); junctions[x + ',' + (y + 1)] = 1; junctions[(x + 1) + ',' + (y + 1)] = 1; }
    if (x === w - 1 && (c & WALL_E)) { drawWallSegment(ctx, pal, px + cell, py, px + cell, py + cell, thick); junctions[(x + 1) + ',' + y] = 1; junctions[(x + 1) + ',' + (y + 1)] = 1; }
    if (cellHash(x, y, 3) > 0.80) drawTorch(ctx, pal, px + cell / 2, py + cell / 2, cell, now, x * 7 + y * 13);
  }
  Object.keys(junctions).forEach(function (k) {
    var p = k.split(',');
    drawCornerOrb(ctx, pal, (+p[0]) * cell, (+p[1]) * cell, cell);
  });
}

/* A wall torch: bracket dot plus a flickering flame with a light halo. */
function drawTorch(ctx, pal, cx, cy, cell, now, phase) {
  var flick = 0.82 + 0.18 * Math.sin(now / 90 + phase) * Math.sin(now / 37 + phase * 2);
  var r = cell * 0.36 * flick;
  var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.8);
  grad.addColorStop(0, pal.glow + '0.36)');
  grad.addColorStop(1, pal.glow + '0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, r * 2.8, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.torch;
  ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.8, r * 0.34), 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.beginPath(); ctx.arc(cx, cy, Math.max(1, r * 0.15), 0, Math.PI * 2); ctx.fill();
}

/* Ambient biome motes: embers rise, snow drifts, fireflies blink,
   void stars twinkle — the still frame stays alive. */
function drawMotes(ctx, game, cell, now) {
  var pal = game.palette, w = game.level.w, h = game.level.h;
  var count = Math.min(90, Math.floor(w * h / 9));
  for (var i = 0; i < count; i++) {
    var hx = cellHash(i, 31, 5), hy = cellHash(i, 47, 9);
    var x = hx * w * cell, y = hy * h * cell, a = 0.25 + 0.5 * cellHash(i, 61, 3);
    var r = Math.max(1, cell * 0.045);
    if (pal.mote === 'ember') {
      y = ((hy * h * cell - now * 0.012 * (0.5 + hx)) % (h * cell) + h * cell) % (h * cell);
      x += Math.sin(now / 700 + i) * cell * 0.2;
      ctx.fillStyle = 'rgba(255,176,58,' + a + ')';
    } else if (pal.mote === 'snow') {
      y = (hy * h * cell + now * 0.008 * (0.5 + hx)) % (h * cell);
      x += Math.sin(now / 900 + i * 2) * cell * 0.25;
      ctx.fillStyle = 'rgba(220,250,255,' + a + ')';
    } else if (pal.mote === 'firefly') {
      x += Math.sin(now / 600 + i * 3) * cell * 0.4;
      y += Math.cos(now / 750 + i * 2) * cell * 0.4;
      a *= 0.4 + 0.6 * Math.abs(Math.sin(now / 500 + i * 1.7));
      ctx.fillStyle = 'rgba(216,255,122,' + a + ')';
      r *= 1.4;
    } else {
      a *= 0.5 + 0.5 * Math.sin(now / 400 + i * 2.3);
      ctx.fillStyle = 'rgba(243,200,255,' + a + ')';
    }
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
  }
}

/* The golden key: a drawn vector key under a beam of light, halo and
   sparkles — unmissable in a still frame. */
function drawKey(ctx, game, cell, now) {
  if (game.hasKey) return;
  var k = game.level.key, cx = k[0] * cell + cell / 2, cy = k[1] * cell + cell / 2;
  var pulse = 1 + 0.10 * Math.sin(now / 220);
  var beam = ctx.createLinearGradient(cx, cy - cell * 1.5, cx, cy);
  beam.addColorStop(0, 'rgba(255,215,94,0)');
  beam.addColorStop(1, 'rgba(255,215,94,0.30)');
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.10, cy); ctx.lineTo(cx + cell * 0.10, cy);
  ctx.lineTo(cx + cell * 0.34, cy - cell * 1.5); ctx.lineTo(cx - cell * 0.34, cy - cell * 1.5);
  ctx.closePath(); ctx.fill();
  var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 1.05 * pulse);
  grad.addColorStop(0, 'rgba(255,215,94,0.55)'); grad.addColorStop(1, 'rgba(255,215,94,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, cell * 1.05 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(cx, cy + Math.sin(now / 320) * cell * 0.05);
  ctx.rotate(-0.5 + Math.sin(now / 600) * 0.12);
  var s = cell * 0.30;
  ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = Math.max(2.2, cell * 0.09);
  ctx.shadowColor = 'rgba(255,190,60,0.95)'; ctx.shadowBlur = cell * 0.35;
  ctx.beginPath(); ctx.arc(-s * 0.75, 0, s * 0.52, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(-s * 0.25, 0); ctx.lineTo(s * 1.05, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s * 0.55, 0); ctx.lineTo(s * 0.55, s * 0.42); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(s * 0.95, 0); ctx.lineTo(s * 0.95, s * 0.55); ctx.stroke();
  ctx.strokeStyle = '#fff3c4'; ctx.lineWidth = Math.max(1, cell * 0.035);
  ctx.beginPath(); ctx.arc(-s * 0.75, 0, s * 0.52, Math.PI * 0.9, Math.PI * 1.7); ctx.stroke();
  ctx.restore();
  for (var i = 0; i < 4; i++) {
    var ang = now / 500 + i * Math.PI / 2;
    var sx = cx + Math.cos(ang) * cell * 0.55, sy = cy + Math.sin(ang) * cell * 0.4;
    ctx.fillStyle = 'rgba(255,243,196,0.9)';
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(1, cell * 0.035), 0, Math.PI * 2); ctx.fill();
  }
  ctx.font = 'bold ' + Math.round(cell * 0.30) + 'px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffd75e';
  ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 4;
  ctx.fillText('KEY', cx, cy + cell * 0.62);
  ctx.shadowBlur = 0;
}

/* The exit portal: a tall light beam, swirling vortex rings, an orbiting
   rune ring and a bold EXIT label — the marked way out. */
function drawPortal(ctx, game, cell, now) {
  var e = game.level.exit, cx = e[0] * cell + cell / 2, cy = e[1] * cell + cell / 2;
  var open = game.hasKey, pal = game.palette;
  var beamCol = open ? pal.glow : 'rgba(150,160,220,';
  var beam = ctx.createLinearGradient(cx, cy - cell * 1.9, cx, cy);
  beam.addColorStop(0, beamCol + '0)');
  beam.addColorStop(1, beamCol + (open ? '0.42)' : '0.20)'));
  ctx.fillStyle = beam;
  ctx.beginPath();
  ctx.moveTo(cx - cell * 0.16, cy); ctx.lineTo(cx + cell * 0.16, cy);
  ctx.lineTo(cx + cell * 0.52, cy - cell * 1.9); ctx.lineTo(cx - cell * 0.52, cy - cell * 1.9);
  ctx.closePath(); ctx.fill();
  var halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.85);
  halo.addColorStop(0, open ? pal.glow + '0.55)' : 'rgba(150,160,220,0.30)');
  halo.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = halo;
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.85, 0, Math.PI * 2); ctx.fill();
  for (var i = 4; i >= 1; i--) {
    ctx.strokeStyle = open ? pal.glow + (0.30 + 0.17 * i) + ')' : 'rgba(150,160,220,' + (0.22 + 0.13 * i) + ')';
    ctx.lineWidth = Math.max(1.8, cell * 0.075);
    ctx.shadowColor = open ? pal.glow + '0.8)' : 'rgba(150,160,220,0.5)';
    ctx.shadowBlur = cell * 0.18;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.12 * i * (1 + 0.05 * Math.sin(now / 300 + i)), now / (400 - i * 55), now / (400 - i * 55) + Math.PI * 1.55);
    ctx.stroke();
  }
  ctx.shadowBlur = 0;
  var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.40);
  grad.addColorStop(0, open ? 'rgba(255,255,255,0.98)' : 'rgba(190,198,235,0.6)');
  grad.addColorStop(0.55, open ? pal.glow + '0.6)' : 'rgba(120,130,185,0.32)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.40, 0, Math.PI * 2); ctx.fill();
  ctx.font = Math.round(cell * 0.34) + 'px serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = open ? '#ffffff' : '#c9cff5';
  ctx.fillText(open ? '✦' : '🔒', cx, cy + 1);
  for (var rIdx = 0; rIdx < 6; rIdx++) {
    var ang = now / 900 + rIdx * Math.PI / 3;
    var rx = cx + Math.cos(ang) * cell * 0.58, ry = cy + Math.sin(ang) * cell * 0.58;
    ctx.fillStyle = open ? pal.accent : '#9aa3d8';
    ctx.font = Math.round(cell * 0.20) + 'px serif';
    ctx.fillText('✧', rx, ry);
  }
  ctx.font = 'bold ' + Math.round(cell * 0.32) + 'px sans-serif';
  ctx.fillStyle = open ? '#ffffff' : '#c9cff5';
  ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 4;
  ctx.fillText('EXIT', cx, cy + cell * 0.66);
  ctx.shadowBlur = 0;
}

/* The portal guardian: a stone sentinel statue stationed beside the
   EXIT — horned helm, glowing eyes that track the hero, a greatsword
   planted in a rune pedestal. Pure set dressing: it never moves and
   never blocks the way, but the way out always looks watched. */
function drawGuardian(ctx, game, cell, now) {
  var e = game.level.exit, pal = game.palette;
  var gx = e[0] * cell - cell * 0.10, gy = e[1] * cell + cell * 0.34;
  var open = game.hasKey;
  var breathe = Math.sin(now / 800) * cell * 0.012;
  /* pedestal */
  ctx.fillStyle = 'rgba(20,22,48,0.9)';
  ctx.strokeStyle = pal.glow + '0.55)'; ctx.lineWidth = Math.max(1.2, cell * 0.045);
  ctx.beginPath();
  ctx.moveTo(gx - cell * 0.34, gy + cell * 0.30);
  ctx.lineTo(gx + cell * 0.34, gy + cell * 0.30);
  ctx.lineTo(gx + cell * 0.26, gy + cell * 0.46);
  ctx.lineTo(gx - cell * 0.26, gy + cell * 0.46);
  ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.fillStyle = pal.accent;
  ctx.font = Math.round(cell * 0.17) + 'px serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('✧', gx, gy + cell * 0.38);
  /* stone body */
  var body = ctx.createLinearGradient(gx, gy - cell * 0.62, gx, gy + cell * 0.30);
  body.addColorStop(0, '#3d4066'); body.addColorStop(0.55, '#26284a'); body.addColorStop(1, '#14152e');
  ctx.fillStyle = body;
  ctx.shadowColor = 'rgba(0,0,0,0.7)'; ctx.shadowBlur = cell * 0.16;
  ctx.beginPath();
  ctx.moveTo(gx - cell * 0.30, gy + cell * 0.30);
  ctx.lineTo(gx - cell * 0.24, gy - cell * 0.18 + breathe);
  ctx.quadraticCurveTo(gx, gy - cell * 0.30 + breathe, gx + cell * 0.24, gy - cell * 0.18 + breathe);
  ctx.lineTo(gx + cell * 0.30, gy + cell * 0.30);
  ctx.closePath(); ctx.fill();
  ctx.shadowBlur = 0;
  /* chest rune */
  ctx.strokeStyle = open ? pal.glow + '0.95)' : 'rgba(150,160,220,0.5)';
  ctx.lineWidth = Math.max(1.2, cell * 0.04);
  ctx.beginPath(); ctx.arc(gx, gy - cell * 0.02 + breathe, cell * 0.10, 0, Math.PI * 2); ctx.stroke();
  ctx.beginPath();
  ctx.moveTo(gx, gy - cell * 0.10 + breathe); ctx.lineTo(gx, gy + cell * 0.06 + breathe);
  ctx.moveTo(gx - cell * 0.07, gy - cell * 0.02 + breathe); ctx.lineTo(gx + cell * 0.07, gy - cell * 0.02 + breathe);
  ctx.stroke();
  /* horned helm */
  ctx.fillStyle = '#2c2e52';
  ctx.beginPath(); ctx.arc(gx, gy - cell * 0.42 + breathe, cell * 0.20, Math.PI, 0); ctx.fill();
  ctx.fillRect(gx - cell * 0.20, gy - cell * 0.42 + breathe, cell * 0.40, cell * 0.10);
  ctx.strokeStyle = '#4a4d80'; ctx.lineWidth = Math.max(1.6, cell * 0.055);
  ctx.beginPath();
  ctx.moveTo(gx - cell * 0.18, gy - cell * 0.50 + breathe);
  ctx.quadraticCurveTo(gx - cell * 0.36, gy - cell * 0.62 + breathe, gx - cell * 0.33, gy - cell * 0.44 + breathe);
  ctx.moveTo(gx + cell * 0.18, gy - cell * 0.50 + breathe);
  ctx.quadraticCurveTo(gx + cell * 0.36, gy - cell * 0.62 + breathe, gx + cell * 0.33, gy - cell * 0.44 + breathe);
  ctx.stroke();
  /* eyes track the hero */
  var look = Math.atan2(game.hero.y - e[1], game.hero.x - e[0]);
  var ex = Math.cos(look) * cell * 0.03, ey = Math.sin(look) * cell * 0.02;
  ctx.fillStyle = open ? '#ffd75e' : '#ff6b6b';
  ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = cell * 0.18;
  ctx.beginPath(); ctx.arc(gx - cell * 0.075 + ex, gy - cell * 0.36 + breathe + ey, Math.max(1.4, cell * 0.032), 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(gx + cell * 0.075 + ex, gy - cell * 0.36 + breathe + ey, Math.max(1.4, cell * 0.032), 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  /* greatsword planted at its side */
  ctx.strokeStyle = '#cfd6f2'; ctx.lineWidth = Math.max(1.6, cell * 0.05);
  ctx.beginPath();
  ctx.moveTo(gx + cell * 0.40, gy - cell * 0.28 + breathe);
  ctx.lineTo(gx + cell * 0.40, gy + cell * 0.30);
  ctx.stroke();
  ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = Math.max(1.4, cell * 0.045);
  ctx.beginPath();
  ctx.moveTo(gx + cell * 0.31, gy - cell * 0.20 + breathe);
  ctx.lineTo(gx + cell * 0.49, gy - cell * 0.20 + breathe);
  ctx.stroke();
  ctx.fillStyle = open ? '#ffffff' : '#9aa3d8';
  ctx.font = 'bold ' + Math.round(cell * 0.17) + 'px sans-serif';
  ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 3;
  ctx.fillText('GUARDIAN', gx, gy + cell * 0.58);
  ctx.shadowBlur = 0;
}

/* Gems: larger faceted diamonds with sparkle flares. */
function drawGems(ctx, game, cell, now) {
  game.level.gems.forEach(function (g, idx) {
    if (game.gemsTaken[idx]) return;
    var cx = g[0] * cell + cell / 2, cy = g[1] * cell + cell / 2 + Math.sin(now / 300 + idx) * cell * 0.05;
    var r = cell * 0.27;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(now / 800 + idx);
    var grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, '#eaffff'); grad.addColorStop(0.5, '#4fe3ff'); grad.addColorStop(1, '#1468c8');
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(79,227,255,0.9)'; ctx.shadowBlur = cell * 0.35;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.72, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.72, 0); ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(0, r); ctx.moveTo(-r * 0.72, 0); ctx.lineTo(r * 0.72, 0); ctx.stroke();
    ctx.restore();
    var tw = 0.5 + 0.5 * Math.sin(now / 240 + idx * 2.1);
    if (tw > 0.72) {
      ctx.strokeStyle = 'rgba(255,255,255,' + (tw - 0.5) + ')';
      ctx.lineWidth = 1.2;
      var sr = cell * 0.16 * tw;
      ctx.beginPath();
      ctx.moveTo(cx - sr, cy - r); ctx.lineTo(cx + sr, cy - r);
      ctx.moveTo(cx, cy - r - sr); ctx.lineTo(cx, cy - r + sr);
      ctx.stroke();
    }
  });
}

/* Spike traps: warning-striped plate, tall steel spikes, red glow. */
function drawTraps(ctx, game, cell, now) {
  game.level.traps.forEach(function (t, idx) {
    var px = t[0] * cell, py = t[1] * cell;
    var hot = game.trapFlash[idx] && now - game.trapFlash[idx] < 450;
    ctx.fillStyle = hot ? 'rgba(255,60,60,0.55)' : 'rgba(110,18,18,0.6)';
    ctx.shadowColor = 'rgba(255,50,50,0.55)'; ctx.shadowBlur = cell * 0.18;
    ctx.fillRect(px + cell * 0.10, py + cell * 0.58, cell * 0.80, cell * 0.30);
    ctx.shadowBlur = 0;
    ctx.save();
    ctx.beginPath(); ctx.rect(px + cell * 0.10, py + cell * 0.58, cell * 0.80, cell * 0.30); ctx.clip();
    ctx.strokeStyle = 'rgba(255,215,94,0.55)'; ctx.lineWidth = Math.max(1.4, cell * 0.05);
    for (var sIdx = -1; sIdx < 5; sIdx++) {
      ctx.beginPath();
      ctx.moveTo(px + cell * (0.10 + sIdx * 0.22), py + cell * 0.92);
      ctx.lineTo(px + cell * (0.26 + sIdx * 0.22), py + cell * 0.56);
      ctx.stroke();
    }
    ctx.restore();
    ctx.fillStyle = hot ? '#ffffff' : '#d6dae8';
    for (var i = 0; i < 3; i++) {
      var sx = px + cell * (0.27 + i * 0.23);
      ctx.beginPath();
      ctx.moveTo(sx - cell * 0.10, py + cell * 0.62);
      ctx.lineTo(sx, py + cell * (hot ? 0.24 : 0.34));
      ctx.lineTo(sx + cell * 0.10, py + cell * 0.62);
      ctx.closePath(); ctx.fill();
    }
  });
}

/* Teleporter pair: twin swirling rings joined by a dashed energy beam. */
function drawTeleporters(ctx, game, cell, now) {
  var tp = game.level.teleporters;
  if (tp.length === 2) {
    var ax = tp[0][0] * cell + cell / 2, ay = tp[0][1] * cell + cell / 2;
    var bx = tp[1][0] * cell + cell / 2, by = tp[1][1] * cell + cell / 2;
    ctx.save();
    ctx.strokeStyle = 'rgba(255,92,225,0.35)';
    ctx.lineWidth = Math.max(1.4, cell * 0.045);
    ctx.setLineDash([cell * 0.16, cell * 0.14]);
    ctx.lineDashOffset = -now / 40;
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    ctx.restore();
  }
  tp.forEach(function (t, idx) {
    var cx = t[0] * cell + cell / 2, cy = t[1] * cell + cell / 2;
    var color = idx === 0 ? 'rgba(255,92,225,' : 'rgba(79,227,255,';
    var halo = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.55);
    halo.addColorStop(0, color + '0.35)'); halo.addColorStop(1, color + '0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.55, 0, Math.PI * 2); ctx.fill();
    for (var i = 0; i < 3; i++) {
      ctx.strokeStyle = color + (0.85 - i * 0.2) + ')';
      ctx.lineWidth = Math.max(1.6, cell * 0.06);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * (0.18 + i * 0.11), now / 240 + i, now / 240 + i + Math.PI * 1.45);
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.6, cell * 0.06), 0, Math.PI * 2); ctx.fill();
  });
}

/* Sentries: hovering red sentinels with a vision cone, scanning eye,
   warning ring, and an alert mark when the hero is near. */
function drawSentries(ctx, game, cell, now) {
  game.level.sentries.forEach(function (s, idx) {
    var cx = s.px * cell + cell / 2, cy = s.py * cell + cell / 2 + Math.sin(now / 260 + idx * 2) * cell * 0.05;
    var distHero = Math.abs(s.x - game.hero.x) + Math.abs(s.y - game.hero.y);
    var alert = distHero <= 4;
    var facing = (s.fx !== undefined) ? Math.atan2(s.fy, s.fx) : Math.atan2(game.hero.y - s.y, game.hero.x - s.x);
    ctx.fillStyle = 'rgba(255,60,60,' + (alert ? 0.16 : 0.08) + ')';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, cell * 2.1, facing - 0.42, facing + 0.42);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,70,70,' + (0.4 + 0.25 * Math.sin(now / 200 + idx)) + ')';
    ctx.lineWidth = 1.8;
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.46, 0, Math.PI * 2); ctx.stroke();
    var grad = ctx.createRadialGradient(cx - cell * 0.09, cy - cell * 0.11, 0, cx, cy, cell * 0.34);
    grad.addColorStop(0, '#ffe1e1'); grad.addColorStop(0.45, '#e02b2b'); grad.addColorStop(1, '#5e0d0d');
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(255,50,50,0.8)'; ctx.shadowBlur = cell * 0.35;
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.31, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,180,180,0.8)'; ctx.lineWidth = 1.2;
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.31, Math.PI * 1.05, Math.PI * 1.55); ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.13, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a0505';
    ctx.beginPath(); ctx.arc(cx + Math.cos(facing) * cell * 0.05, cy + Math.sin(facing) * cell * 0.05, cell * 0.062, 0, Math.PI * 2); ctx.fill();
    if (alert) {
      ctx.font = 'bold ' + Math.round(cell * 0.42) + 'px sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#ff5252';
      ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 3;
      ctx.fillText('!', cx, cy - cell * 0.55);
      ctx.shadowBlur = 0;
    }
  });
}

/* The hero: a hooded Lumen Warden — golden orb, hood arc, bright eyes,
   lantern halo, double pulse ring and a sparkle light trail. */
function drawHero(ctx, game, cell, now) {
  var hx = game.hero.px * cell + cell / 2, hy = game.hero.py * cell + cell / 2;
  game.trail.forEach(function (p, i) {
    var a = (i + 1) / game.trail.length * 0.4;
    ctx.fillStyle = game.palette.glow + a + ')';
    ctx.beginPath(); ctx.arc(p[0] * cell + cell / 2, p[1] * cell + cell / 2, cell * 0.24 * (i + 1) / game.trail.length, 0, Math.PI * 2); ctx.fill();
  });
  var lantern = ctx.createRadialGradient(hx, hy, 0, hx, hy, cell * 1.7);
  lantern.addColorStop(0, 'rgba(255,215,94,0.34)');
  lantern.addColorStop(1, 'rgba(255,215,94,0)');
  ctx.fillStyle = lantern;
  ctx.beginPath(); ctx.arc(hx, hy, cell * 1.7, 0, Math.PI * 2); ctx.fill();
  var blink = game.invulnerableUntil > now && Math.floor(now / 90) % 2 === 0;
  var bob = Math.sin(now / 240) * cell * 0.02;
  var grad = ctx.createRadialGradient(hx - cell * 0.12, hy - cell * 0.14 + bob, 0, hx, hy + bob, cell * 0.40);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.45, '#ffd75e'); grad.addColorStop(1, '#ff9a3c');
  ctx.fillStyle = blink ? 'rgba(255,215,94,0.5)' : grad;
  ctx.shadowColor = 'rgba(255,190,60,0.95)'; ctx.shadowBlur = cell * 0.65;
  ctx.beginPath(); ctx.arc(hx, hy + bob, cell * 0.36, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  var d = DIRS[game.hero.dir];
  ctx.strokeStyle = '#8a4d00'; ctx.lineWidth = Math.max(2, cell * 0.09);
  ctx.beginPath();
  ctx.arc(hx, hy + bob, cell * 0.36, Math.PI * 1.08, Math.PI * 1.92);
  ctx.stroke();
  ctx.fillStyle = '#4a2a00';
  ctx.beginPath(); ctx.arc(hx + d.dx * cell * 0.10 - cell * 0.09, hy + bob + d.dy * cell * 0.08 - cell * 0.03, cell * 0.045, 0, Math.PI * 2); ctx.fill();
  ctx.beginPath(); ctx.arc(hx + d.dx * cell * 0.10 + cell * 0.09, hy + bob + d.dy * cell * 0.08 - cell * 0.03, cell * 0.045, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 1.6;
  ctx.beginPath(); ctx.arc(hx, hy, cell * 0.45 + Math.sin(now / 240) * cell * 0.025, 0, Math.PI * 2); ctx.stroke();
  ctx.strokeStyle = 'rgba(255,215,94,0.55)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(hx, hy, cell * 0.55 + Math.sin(now / 240 + 1.2) * cell * 0.03, 0, Math.PI * 2); ctx.stroke();
}

/* The hint: a thick glowing path with marching chevrons to the objective. */
function drawHintPath(ctx, game, cell, now) {
  if (!game.hintPath || now > game.hintUntil) return;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,233,138,0.35)';
  ctx.lineWidth = Math.max(3, cell * 0.16);
  ctx.lineCap = 'round'; ctx.lineJoin = 'round';
  ctx.beginPath();
  game.hintPath.forEach(function (p, i) {
    var px = p[0] * cell + cell / 2, py = p[1] * cell + cell / 2;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.strokeStyle = '#ffe98a'; ctx.lineWidth = Math.max(2, cell * 0.09);
  ctx.setLineDash([cell * 0.22, cell * 0.16]);
  ctx.lineDashOffset = -now / 28;
  ctx.shadowColor = 'rgba(255,215,94,0.9)'; ctx.shadowBlur = cell * 0.3;
  ctx.beginPath();
  game.hintPath.forEach(function (p, i) {
    var px = p[0] * cell + cell / 2, py = p[1] * cell + cell / 2;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  });
  ctx.stroke();
  ctx.setLineDash([]);
  var step = Math.floor(now / 260) % 3;
  ctx.fillStyle = '#ffffff';
  for (var i = step; i < game.hintPath.length - 1; i += 3) {
    var a = game.hintPath[i], b = game.hintPath[i + 1];
    var mx = (a[0] + b[0]) / 2 * cell + cell / 2, my = (a[1] + b[1]) / 2 * cell + cell / 2;
    var ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    ctx.save(); ctx.translate(mx, my); ctx.rotate(ang);
    ctx.beginPath();
    ctx.moveTo(cell * 0.14, 0); ctx.lineTo(-cell * 0.08, -cell * 0.10); ctx.lineTo(-cell * 0.08, cell * 0.10);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }
  ctx.restore();
}

/* Particles: bursts on pickups, teleports, hits and victory. */
function spawnParticles(game, x, y, color, count) {
  for (var i = 0; i < count; i++) {
    var ang = Math.random() * Math.PI * 2, sp = 0.4 + Math.random() * 1.6;
    game.particles.push({ x: x, y: y, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp - 0.4, life: 1, color: color });
  }
}
function drawParticles(ctx, game, cell, dt) {
  if (!game.paused) game.particles = game.particles.filter(function (p) { return p.life > 0; });
  game.particles.forEach(function (p) {
    if (!game.paused) {
      p.x += p.vx * dt * 0.06; p.y += p.vy * dt * 0.06; p.vy += dt * 0.0016; p.life -= dt * 0.0016;
    }
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x * cell + cell / 2, p.y * cell + cell / 2, Math.max(1, cell * 0.07 * p.life), 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;
}

/* Floating score popups: "+150" / "+300" rising from pickups. */
function spawnPopup(game, x, y, text, color) {
  game.popups.push({ x: x, y: y, text: text, color: color || '#ffffff', life: 1 });
  if (game.popups.length > 8) game.popups.shift();
}
function drawPopups(ctx, game, cell) {
  game.popups.forEach(function (p) {
    var rise = (1 - p.life) * cell * 0.9;
    var px = p.x * cell + cell / 2, py = p.y * cell + cell * 0.18 - rise;
    ctx.save();
    ctx.globalAlpha = Math.min(1, p.life * 1.6);
    ctx.font = 'bold ' + Math.round(cell * 0.38) + 'px sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(2, cell * 0.07);
    ctx.strokeStyle = 'rgba(5,5,20,0.85)';
    ctx.strokeText(p.text, px, py);
    ctx.fillStyle = p.color;
    ctx.shadowColor = p.color; ctx.shadowBlur = cell * 0.22;
    ctx.fillText(p.text, px, py);
    ctx.restore();
  });
}

/* Fog of war: darkness with a soft lantern hole around the hero. */
function drawFog(ctx, game, cell, W, H) {
  if (!game.fog) return;
  var hx = game.hero.px * cell + cell / 2, hy = game.hero.py * cell + cell / 2;
  var radius = cell * 3.4;
  var grad = ctx.createRadialGradient(hx, hy, radius * 0.25, hx, hy, radius);
  grad.addColorStop(0, 'rgba(2,2,10,0)');
  grad.addColorStop(0.55, 'rgba(2,2,10,0.28)');
  grad.addColorStop(1, 'rgba(2,2,10,0.94)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(255,215,94,0.25)';
  ctx.beginPath(); ctx.arc(hx, hy, radius * 0.72, 0, Math.PI * 2); ctx.stroke();
}

/* Start marker: a green flag pad with a readable START label. */
function drawMarkers(ctx, game, cell) {
  var s = game.level.start;
  var px = s[0] * cell, py = s[1] * cell;
  ctx.fillStyle = 'rgba(125,255,176,0.22)';
  ctx.fillRect(px + 2, py + 2, cell - 4, cell - 4);
  ctx.strokeStyle = '#7dffb0'; ctx.lineWidth = Math.max(1.4, cell * 0.05);
  ctx.beginPath(); ctx.moveTo(px + cell * 0.30, py + cell * 0.78); ctx.lineTo(px + cell * 0.30, py + cell * 0.20); ctx.stroke();
  ctx.fillStyle = '#7dffb0';
  ctx.beginPath();
  ctx.moveTo(px + cell * 0.30, py + cell * 0.20);
  ctx.lineTo(px + cell * 0.62, py + cell * 0.30);
  ctx.lineTo(px + cell * 0.30, py + cell * 0.42);
  ctx.closePath(); ctx.fill();
  ctx.font = 'bold ' + Math.round(cell * 0.26) + 'px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.shadowColor = 'rgba(0,0,0,0.85)'; ctx.shadowBlur = 3;
  ctx.fillText('START', px + cell * 0.56, py + cell * 0.88);
  ctx.shadowBlur = 0;
}

/* Full frame: floor, markers, walls, quest objects, actors, hint, fog. */
function renderGame(ctx, game, now, dt) {
  var W = ctx.canvas.width, H = ctx.canvas.height;
  var cell = Math.min(W / game.level.w, H / game.level.h);
  game.cell = cell;
  ctx.fillStyle = '#05060f';
  ctx.fillRect(0, 0, W, H);
  ctx.save();
  ctx.translate((W - cell * game.level.w) / 2, (H - cell * game.level.h) / 2);
  drawFloor(ctx, game, cell);
  drawMarkers(ctx, game, cell);
  drawTraps(ctx, game, cell, now);
  drawTeleporters(ctx, game, cell, now);
  drawWalls(ctx, game, cell, now);
  drawMotes(ctx, game, cell, now);
  drawGems(ctx, game, cell, now);
  drawKey(ctx, game, cell, now);
  drawPortal(ctx, game, cell, now);
  drawGuardian(ctx, game, cell, now);
  drawHintPath(ctx, game, cell, now);
  drawSentries(ctx, game, cell, now);
  drawHero(ctx, game, cell, now);
  drawParticles(ctx, game, cell, dt);
  drawPopups(ctx, game, cell);
  drawFog(ctx, game, cell, cell * game.level.w, cell * game.level.h);
  ctx.restore();
}

/* The explorer minimap: visited cells bright, seen cells dim, glowing
   markers for key, portal and hero. The "map that fills as you go". */
function renderMinimap(ctx, game) {
  var W = ctx.canvas.width, H = ctx.canvas.height, w = game.level.w, h = game.level.h;
  var cell = Math.min(W / w, H / h), ox = (W - cell * w) / 2, oy = (H - cell * h) / 2;
  ctx.fillStyle = '#05060f'; ctx.fillRect(0, 0, W, H);
  var pal = game.palette;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var i = y * w + x;
    if (!game.seen[i]) continue;
    ctx.fillStyle = game.visited[i] ? pal.glow + '0.55)' : 'rgba(120,128,200,0.24)';
    ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    ctx.strokeStyle = game.visited[i] ? pal.wall : 'rgba(120,128,200,0.45)';
    ctx.lineWidth = 1.2;
    var c = game.level.walls[i], px = ox + x * cell, py = oy + y * cell;
    ctx.beginPath();
    if (c & WALL_N) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
    if (c & WALL_W) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
    if (y === h - 1 && (c & WALL_S)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    if (x === w - 1 && (c & WALL_E)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    ctx.stroke();
  }
  function dot(p, color, r, glow) {
    if (glow) { ctx.shadowColor = color; ctx.shadowBlur = 6; }
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + p[0] * cell + cell / 2, oy + p[1] * cell + cell / 2, r, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
  }
  game.level.gems.forEach(function (g, idx) {
    if (!game.gemsTaken[idx] && game.seen[g[1] * w + g[0]]) dot(g, '#4fe3ff', Math.max(1.8, cell * 0.24), false);
  });
  game.level.sentries.forEach(function (s) {
    if (game.seen[s.y * w + s.x]) dot([s.x, s.y], '#ff5252', Math.max(1.8, cell * 0.24), true);
  });
  if (!game.hasKey && game.seen[game.level.key[1] * w + game.level.key[0]]) dot(game.level.key, '#ffd75e', Math.max(2.4, cell * 0.34), true);
  if (game.seen[game.level.exit[1] * w + game.level.exit[0]]) dot(game.level.exit, '#c07bff', Math.max(2.4, cell * 0.36), true);
  dot([game.hero.x, game.hero.y], '#ffffff', Math.max(2.6, cell * 0.38), true);
  ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 1.2;
  ctx.beginPath(); ctx.arc(ox + game.hero.x * cell + cell / 2, oy + game.hero.y * cell + cell / 2, Math.max(4, cell * 0.55), 0, Math.PI * 2); ctx.stroke();
}
