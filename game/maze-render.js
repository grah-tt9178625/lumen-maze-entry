/* LUMEN MAZE — maze-render.js
   Canvas rendering: four biome art directions, glowing walls with flickering
   torches, the Lumen Warden hero with a light trail, golden key and swirling
   portal, gems, spike traps, teleporters, sentry patrols, particles,
   fog-of-war lantern light, the animated hint path, and the explorer minimap. */
'use strict';

/* The four biome palettes. Each re-skins walls, floor, glow and particles. */
var BIOMES = {
  ember:   { name: 'EMBER CRYPT',   wall: '#ff8a4a', wallCore: '#ffd9a8', floorA: '#1c0f14', floorB: '#241218', glow: 'rgba(255,138,74,',  particle: '#ffb03a', accent: '#ffd75e', torch: '#ffcf7a' },
  frost:   { name: 'FROST VAULT',   wall: '#4fd8ff', wallCore: '#e6fbff', floorA: '#0a1626', floorB: '#0e1e33', glow: 'rgba(79,216,255,',  particle: '#b7f6ff', accent: '#8ef3ff', torch: '#c8f7ff' },
  verdant: { name: 'VERDANT RUIN',  wall: '#54e08a', wallCore: '#e2ffe9', floorA: '#0c1a10', floorB: '#12240f', glow: 'rgba(84,224,138,',  particle: '#a8ffb0', accent: '#d8ff7a', torch: '#eaffb0' },
  abyss:   { name: 'ABYSSAL VOID',  wall: '#c07bff', wallCore: '#f3e6ff', floorA: '#120a24', floorB: '#1a0f33', glow: 'rgba(192,123,255,', particle: '#e3b3ff', accent: '#ff8ef3', torch: '#f3c8ff' }
};

function biomePalette(key) { return BIOMES[key] || BIOMES.ember; }

/* Deterministic per-cell hash so torches and floor runes stay put. */
function cellHash(x, y, salt) {
  var n = (x * 374761393 + y * 668265263 + (salt || 0) * 974634) >>> 0;
  n = (n ^ (n >> 13)) >>> 0; n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >> 16)) >>> 0) / 4294967296;
}

/* Draw the floor: two-tone tiles with faint runes in some cells. */
function drawFloor(ctx, game, cell) {
  var pal = game.palette;
  for (var y = 0; y < game.level.h; y++) for (var x = 0; x < game.level.w; x++) {
    ctx.fillStyle = (x + y) % 2 === 0 ? pal.floorA : pal.floorB;
    ctx.fillRect(x * cell, y * cell, cell, cell);
    if (cellHash(x, y, 7) > 0.86) {
      ctx.fillStyle = pal.glow + '0.10)';
      ctx.beginPath();
      ctx.arc(x * cell + cell / 2, y * cell + cell / 2, cell * 0.16, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/* Draw one wall segment with a hot core and an outer glow. */
function drawWallSegment(ctx, pal, x1, y1, x2, y2, thick) {
  ctx.lineCap = 'round';
  ctx.strokeStyle = pal.glow + '0.28)';
  ctx.lineWidth = thick * 2.6;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = pal.wall;
  ctx.lineWidth = thick;
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
  ctx.strokeStyle = pal.wallCore;
  ctx.lineWidth = Math.max(1, thick * 0.34);
  ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
}

/* Draw every standing wall; a flickering torch sits on some junctions. */
function drawWalls(ctx, game, cell, now) {
  var pal = game.palette, walls = game.level.walls, w = game.level.w, h = game.level.h;
  var thick = Math.max(2.4, cell * 0.14);
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var c = walls[y * w + x], px = x * cell, py = y * cell;
    if (c & WALL_N) drawWallSegment(ctx, pal, px, py, px + cell, py, thick);
    if (c & WALL_W) drawWallSegment(ctx, pal, px, py, px, py + cell, thick);
    if (y === h - 1 && (c & WALL_S)) drawWallSegment(ctx, pal, px, py + cell, px + cell, py + cell, thick);
    if (x === w - 1 && (c & WALL_E)) drawWallSegment(ctx, pal, px + cell, py, px + cell, py + cell, thick);
    if (cellHash(x, y, 3) > 0.78) drawTorch(ctx, pal, px + cell / 2, py + cell / 2, cell, now, x * 7 + y * 13);
  }
}

/* A wall torch: bracket dot plus a flickering flame with a light halo. */
function drawTorch(ctx, pal, cx, cy, cell, now, phase) {
  var flick = 0.82 + 0.18 * Math.sin(now / 90 + phase) * Math.sin(now / 37 + phase * 2);
  var r = cell * 0.34 * flick;
  var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 2.6);
  grad.addColorStop(0, pal.glow + '0.34)');
  grad.addColorStop(1, pal.glow + '0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, r * 2.6, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = pal.torch;
  ctx.beginPath(); ctx.arc(cx, cy, Math.max(1.6, r * 0.34), 0, Math.PI * 2); ctx.fill();
}

/* The golden key: a rotating key glyph with a pulsing halo. */
function drawKey(ctx, game, cell, now) {
  if (game.hasKey) return;
  var k = game.level.key, cx = k[0] * cell + cell / 2, cy = k[1] * cell + cell / 2;
  var pulse = 1 + 0.12 * Math.sin(now / 220);
  var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.9 * pulse);
  grad.addColorStop(0, 'rgba(255,215,94,0.5)'); grad.addColorStop(1, 'rgba(255,215,94,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.9 * pulse, 0, Math.PI * 2); ctx.fill();
  ctx.save();
  ctx.translate(cx, cy); ctx.rotate(Math.sin(now / 500) * 0.35);
  ctx.font = Math.round(cell * 0.72) + 'px serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('🗝️', 0, 1);
  ctx.restore();
}

/* The exit portal: concentric swirling rings; grey with a lock until keyed. */
function drawPortal(ctx, game, cell, now) {
  var e = game.level.exit, cx = e[0] * cell + cell / 2, cy = e[1] * cell + cell / 2;
  var open = game.hasKey, pal = game.palette;
  var base = open ? pal.accent : '#8a8fb8';
  for (var i = 3; i >= 1; i--) {
    ctx.strokeStyle = open ? pal.glow + (0.25 + 0.2 * i) + ')' : 'rgba(138,143,184,' + (0.2 + 0.15 * i) + ')';
    ctx.lineWidth = Math.max(1.5, cell * 0.06);
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.13 * i * (1 + 0.06 * Math.sin(now / 300 + i)), now / (420 - i * 60), now / (420 - i * 60) + Math.PI * 1.55);
    ctx.stroke();
  }
  var grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, cell * 0.42);
  grad.addColorStop(0, open ? 'rgba(255,255,255,0.95)' : 'rgba(160,165,200,0.55)');
  grad.addColorStop(0.55, open ? pal.glow + '0.55)' : 'rgba(110,115,160,0.3)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = grad;
  ctx.beginPath(); ctx.arc(cx, cy, cell * 0.42, 0, Math.PI * 2); ctx.fill();
  ctx.font = Math.round(cell * 0.4) + 'px serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillStyle = base;
  ctx.fillText(open ? '✦' : '🔒', cx, cy + 1);
}

/* Gems: spinning diamonds with a sparkle cross. */
function drawGems(ctx, game, cell, now) {
  game.level.gems.forEach(function (g, idx) {
    if (game.gemsTaken[idx]) return;
    var cx = g[0] * cell + cell / 2, cy = g[1] * cell + cell / 2 + Math.sin(now / 300 + idx) * cell * 0.05;
    var r = cell * 0.21;
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(now / 700 + idx);
    var grad = ctx.createLinearGradient(-r, -r, r, r);
    grad.addColorStop(0, '#d8fbff'); grad.addColorStop(0.5, '#4fe3ff'); grad.addColorStop(1, '#1a7fd4');
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(79,227,255,0.8)'; ctx.shadowBlur = cell * 0.3;
    ctx.beginPath(); ctx.moveTo(0, -r); ctx.lineTo(r * 0.7, 0); ctx.lineTo(0, r); ctx.lineTo(-r * 0.7, 0); ctx.closePath(); ctx.fill();
    ctx.restore();
  });
}

/* Spike traps: a dark plate with three metal spikes; flash when triggered. */
function drawTraps(ctx, game, cell, now) {
  game.level.traps.forEach(function (t, idx) {
    var px = t[0] * cell, py = t[1] * cell;
    var hot = game.trapFlash[idx] && now - game.trapFlash[idx] < 450;
    ctx.fillStyle = hot ? 'rgba(255,60,60,0.5)' : 'rgba(90,16,16,0.55)';
    ctx.fillRect(px + cell * 0.14, py + cell * 0.62, cell * 0.72, cell * 0.24);
    ctx.fillStyle = hot ? '#ffd9d9' : '#c8ccd8';
    for (var i = 0; i < 3; i++) {
      var sx = px + cell * (0.26 + i * 0.24);
      ctx.beginPath();
      ctx.moveTo(sx - cell * 0.09, py + cell * 0.64);
      ctx.lineTo(sx, py + cell * (hot ? 0.3 : 0.42));
      ctx.lineTo(sx + cell * 0.09, py + cell * 0.64);
      ctx.closePath(); ctx.fill();
    }
  });
}

/* Teleporter pair: twin swirling rings in magenta and cyan. */
function drawTeleporters(ctx, game, cell, now) {
  game.level.teleporters.forEach(function (t, idx) {
    var cx = t[0] * cell + cell / 2, cy = t[1] * cell + cell / 2;
    var color = idx === 0 ? 'rgba(255,92,225,' : 'rgba(79,227,255,';
    for (var i = 0; i < 3; i++) {
      ctx.strokeStyle = color + (0.75 - i * 0.2) + ')';
      ctx.lineWidth = Math.max(1.4, cell * 0.05);
      ctx.beginPath();
      ctx.arc(cx, cy, cell * (0.16 + i * 0.1), now / 260 + i, now / 260 + i + Math.PI * 1.4);
      ctx.stroke();
    }
  });
}

/* Sentries: hovering red sentinels with a scanning eye and a warning ring. */
function drawSentries(ctx, game, cell, now) {
  game.level.sentries.forEach(function (s, idx) {
    var cx = s.px * cell + cell / 2, cy = s.py * cell + cell / 2 + Math.sin(now / 260 + idx * 2) * cell * 0.05;
    ctx.strokeStyle = 'rgba(255,70,70,' + (0.35 + 0.2 * Math.sin(now / 200 + idx)) + ')';
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.42, 0, Math.PI * 2); ctx.stroke();
    var grad = ctx.createRadialGradient(cx - cell * 0.08, cy - cell * 0.1, 0, cx, cy, cell * 0.3);
    grad.addColorStop(0, '#ffd9d9'); grad.addColorStop(0.45, '#e02b2b'); grad.addColorStop(1, '#5e0d0d');
    ctx.fillStyle = grad;
    ctx.shadowColor = 'rgba(255,50,50,0.7)'; ctx.shadowBlur = cell * 0.3;
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.27, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.arc(cx, cy, cell * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#1a0505';
    ctx.beginPath(); ctx.arc(cx + Math.sin(now / 400 + idx) * cell * 0.04, cy, cell * 0.055, 0, Math.PI * 2); ctx.fill();
  });
}

/* The hero: a glowing warden orb with a direction notch and light trail. */
function drawHero(ctx, game, cell, now) {
  var hx = game.hero.px * cell + cell / 2, hy = game.hero.py * cell + cell / 2;
  game.trail.forEach(function (p, i) {
    var a = (i + 1) / game.trail.length * 0.35;
    ctx.fillStyle = game.palette.glow + a + ')';
    ctx.beginPath(); ctx.arc(p[0] * cell + cell / 2, p[1] * cell + cell / 2, cell * 0.2 * (i + 1) / game.trail.length, 0, Math.PI * 2); ctx.fill();
  });
  var blink = game.invulnerableUntil > now && Math.floor(now / 90) % 2 === 0;
  var grad = ctx.createRadialGradient(hx - cell * 0.1, hy - cell * 0.12, 0, hx, hy, cell * 0.34);
  grad.addColorStop(0, '#ffffff'); grad.addColorStop(0.45, '#ffd75e'); grad.addColorStop(1, '#ff9a3c');
  ctx.fillStyle = blink ? 'rgba(255,215,94,0.45)' : grad;
  ctx.shadowColor = 'rgba(255,190,60,0.9)'; ctx.shadowBlur = cell * 0.55;
  ctx.beginPath(); ctx.arc(hx, hy, cell * 0.3, 0, Math.PI * 2); ctx.fill();
  ctx.shadowBlur = 0;
  var d = DIRS[game.hero.dir];
  ctx.fillStyle = '#5e3200';
  ctx.beginPath(); ctx.arc(hx + d.dx * cell * 0.13, hy + d.dy * cell * 0.13, cell * 0.07, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(hx, hy, cell * 0.38 + Math.sin(now / 240) * cell * 0.02, 0, Math.PI * 2); ctx.stroke();
}

/* The hint: an animated dashed path of light to the current objective. */
function drawHintPath(ctx, game, cell, now) {
  if (!game.hintPath || now > game.hintUntil) return;
  ctx.save();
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
  game.particles = game.particles.filter(function (p) { return p.life > 0; });
  game.particles.forEach(function (p) {
    p.x += p.vx * dt * 0.06; p.y += p.vy * dt * 0.06; p.vy += dt * 0.0016; p.life -= dt * 0.0016;
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x * cell + cell / 2, p.y * cell + cell / 2, Math.max(1, cell * 0.06 * p.life), 0, Math.PI * 2); ctx.fill();
  });
  ctx.globalAlpha = 1;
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

/* Start and exit markers drawn under the actors. */
function drawMarkers(ctx, game, cell) {
  var s = game.level.start;
  ctx.fillStyle = 'rgba(125,255,176,0.2)';
  ctx.fillRect(s[0] * cell + 2, s[1] * cell + 2, cell - 4, cell - 4);
  ctx.fillStyle = '#7dffb0';
  ctx.font = 'bold ' + Math.round(cell * 0.34) + 'px sans-serif';
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
  ctx.fillText('START', s[0] * cell + cell / 2, s[1] * cell + cell * 0.82);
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
  drawGems(ctx, game, cell, now);
  drawKey(ctx, game, cell, now);
  drawPortal(ctx, game, cell, now);
  drawHintPath(ctx, game, cell, now);
  drawSentries(ctx, game, cell, now);
  drawHero(ctx, game, cell, now);
  drawParticles(ctx, game, cell, dt);
  drawFog(ctx, game, cell, cell * game.level.w, cell * game.level.h);
  ctx.restore();
}

/* The explorer minimap: visited cells bright, seen cells dim, markers
   appear once discovered. This is the "map that fills as you go". */
function renderMinimap(ctx, game) {
  var W = ctx.canvas.width, H = ctx.canvas.height, w = game.level.w, h = game.level.h;
  var cell = Math.min(W / w, H / h), ox = (W - cell * w) / 2, oy = (H - cell * h) / 2;
  ctx.fillStyle = '#05060f'; ctx.fillRect(0, 0, W, H);
  var pal = game.palette;
  for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
    var i = y * w + x;
    if (!game.seen[i]) continue;
    ctx.fillStyle = game.visited[i] ? pal.glow + '0.5)' : 'rgba(120,128,200,0.22)';
    ctx.fillRect(ox + x * cell, oy + y * cell, cell, cell);
    ctx.strokeStyle = game.visited[i] ? pal.wall : 'rgba(120,128,200,0.4)';
    ctx.lineWidth = 1;
    var c = game.level.walls[i], px = ox + x * cell, py = oy + y * cell;
    ctx.beginPath();
    if (c & WALL_N) { ctx.moveTo(px, py); ctx.lineTo(px + cell, py); }
    if (c & WALL_W) { ctx.moveTo(px, py); ctx.lineTo(px, py + cell); }
    if (y === h - 1 && (c & WALL_S)) { ctx.moveTo(px, py + cell); ctx.lineTo(px + cell, py + cell); }
    if (x === w - 1 && (c & WALL_E)) { ctx.moveTo(px + cell, py); ctx.lineTo(px + cell, py + cell); }
    ctx.stroke();
  }
  function dot(p, color, r) {
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.arc(ox + p[0] * cell + cell / 2, oy + p[1] * cell + cell / 2, r, 0, Math.PI * 2); ctx.fill();
  }
  game.level.gems.forEach(function (g, idx) {
    if (!game.gemsTaken[idx] && game.seen[g[1] * w + g[0]]) dot(g, '#4fe3ff', Math.max(1.6, cell * 0.22));
  });
  if (!game.hasKey && game.seen[game.level.key[1] * w + game.level.key[0]]) dot(game.level.key, '#ffd75e', Math.max(2, cell * 0.3));
  if (game.seen[game.level.exit[1] * w + game.level.exit[0]]) dot(game.level.exit, '#c07bff', Math.max(2, cell * 0.32));
  dot([game.hero.x, game.hero.y], '#ffffff', Math.max(2.2, cell * 0.34));
}
