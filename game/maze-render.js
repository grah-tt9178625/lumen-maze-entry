// LUMEN MAZE — Tactical AI & Hazard Simulation (rendering half) plus
// the biome palettes of the Procedural World & Biome Engine.
// Everything is drawn with Canvas 2D shapes: dimensional walls, lantern
// fog, vision cones, portal vortex, explorer minimap. No image assets.
(function (global) {
  'use strict';

  // ------------------------------------------------------------------
  // Biome palettes. Walls stay dark and desaturated so the golden
  // traveled path, the key beam and the portal always read first.
  // ------------------------------------------------------------------
  const BIOMES = [
    {
      key: 'ember', name: 'Ember Crypt', tag: 'Level 1 · torches & embers',
      floorA: '#1c130e', floorB: '#17100c', wall: '#3d2620', wallTop: '#5a382c',
      edge: '#ff9a3c', mote: '#ffb066', accent: '#ff8c42', ambient: 'rgba(255,140,66,0.10)'
    },
    {
      key: 'frost', name: 'Frost Vault', tag: 'Level 2 · ice & aurora',
      floorA: '#0d1a2c', floorB: '#0a1524', wall: '#22385c', wallTop: '#35507c',
      edge: '#7fd4ff', mote: '#bfe9ff', accent: '#6fd3ff', ambient: 'rgba(111,211,255,0.10)'
    },
    {
      key: 'verdant', name: 'Verdant Ruin', tag: 'Level 3 · moss & fireflies',
      floorA: '#0f2013', floorB: '#0c1a10', wall: '#274a2b', wallTop: '#3a6b40',
      edge: '#8fe388', mote: '#d8ffb0', accent: '#7ee787', ambient: 'rgba(126,231,135,0.10)'
    },
    {
      key: 'abyss', name: 'Abyssal Void', tag: 'Level 4 · stars & void',
      floorA: '#120b26', floorB: '#0d0820', wall: '#2c2050', wallTop: '#43307a',
      edge: '#b79cff', mote: '#e6dcff', accent: '#a78bfa', ambient: 'rgba(167,139,250,0.12)'
    }
  ];

  const GOLD = '#f5c542';
  const GOLD_BRIGHT = '#ffd970';
  const PORTAL_PURPLE = '#9b6bff';

  function computeMazeLayout(canvas, cols, rows) {
    const cell = Math.max(8, Math.floor(Math.min(canvas.width / cols, canvas.height / rows)));
    const width = cell * cols;
    const height = cell * rows;
    return {
      cell: cell,
      offsetX: Math.floor((canvas.width - width) / 2),
      offsetY: Math.floor((canvas.height - height) / 2),
      width: width,
      height: height
    };
  }

  function cellCenterX(layout, cellX) { return layout.offsetX + (cellX + 0.5) * layout.cell; }
  function cellCenterY(layout, cellY) { return layout.offsetY + (cellY + 0.5) * layout.cell; }

  function cellHash(x, y) {
    let h = (x * 374761393 + y * 668265263) >>> 0;
    h = (h ^ (h >> 13)) >>> 0;
    return (h % 1000) / 1000;
  }

  // ------------------------------------------------------------------
  // Floor and dimensional walls: a dark floor, raised wall blocks with
  // a lit top face and a biome-tinted glow along the corridor edge.
  // ------------------------------------------------------------------
  function drawFloorAndWalls(ctx, state, layout) {
    const maze = state.maze;
    const biome = BIOMES[state.biomeIndex];
    const cell = layout.cell;
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        ctx.fillStyle = cellHash(x, y) > 0.5 ? biome.floorA : biome.floorB;
        ctx.fillRect(layout.offsetX + x * cell, layout.offsetY + y * cell, cell, cell);
      }
    }
    const thick = Math.max(3, Math.round(cell * 0.24));
    const half = thick / 2;
    for (let y = 0; y < maze.rows; y++) {
      for (let x = 0; x < maze.cols; x++) {
        const walls = maze.cells[y][x].walls;
        const px = layout.offsetX + x * cell;
        const py = layout.offsetY + y * cell;
        if (walls.n) drawWallBlock(ctx, biome, px - half, py - half, cell + thick, thick, 'n');
        if (walls.w) drawWallBlock(ctx, biome, px - half, py - half, thick, cell + thick, 'w');
        if (y === maze.rows - 1 && walls.s) drawWallBlock(ctx, biome, px - half, py + cell - half, cell + thick, thick, 's');
        if (x === maze.cols - 1 && walls.e) drawWallBlock(ctx, biome, px + cell - half, py - half, thick, cell + thick, 'e');
      }
    }
    ctx.strokeStyle = biome.edge;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2;
    ctx.strokeRect(layout.offsetX - 3, layout.offsetY - 3, layout.width + 6, layout.height + 6);
    ctx.globalAlpha = 1;
  }

  function drawWallBlock(ctx, biome, x, y, w, h, side) {
    ctx.fillStyle = biome.wall;
    ctx.fillRect(x, y, w, h);
    ctx.fillStyle = biome.wallTop;
    if (side === 'n' || side === 's') ctx.fillRect(x, y, w, Math.max(1, h * 0.38));
    else ctx.fillRect(x, y, Math.max(1, w * 0.38), h);
    ctx.strokeStyle = biome.edge;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    if (side === 'n') { ctx.moveTo(x, y + h - 0.7); ctx.lineTo(x + w, y + h - 0.7); }
    if (side === 's') { ctx.moveTo(x, y + 0.7); ctx.lineTo(x + w, y + 0.7); }
    if (side === 'w') { ctx.moveTo(x + w - 0.7, y); ctx.lineTo(x + w - 0.7, y + h); }
    if (side === 'e') { ctx.moveTo(x + 0.7, y); ctx.lineTo(x + 0.7, y + h); }
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  // Golden thread of everywhere the hero has walked.
  function drawTraveledPath(ctx, state, layout) {
    const cell = layout.cell;
    ctx.fillStyle = 'rgba(245,197,66,0.30)';
    state.traveledSet.forEach(function (key) {
      const parts = key.split(',');
      const cx = cellCenterX(layout, Number(parts[0]));
      const cy = cellCenterY(layout, Number(parts[1]));
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, cell * 0.13), 0, Math.PI * 2);
      ctx.fill();
    });
    if (state.trailPath && state.trailPath.length > 1) {
      ctx.strokeStyle = 'rgba(255,217,112,0.75)';
      ctx.lineWidth = Math.max(2, cell * 0.12);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      state.trailPath.forEach(function (spot, index) {
        const cx = cellCenterX(layout, spot.x);
        const cy = cellCenterY(layout, spot.y);
        if (index === 0) ctx.moveTo(cx, cy); else ctx.lineTo(cx, cy);
      });
      ctx.stroke();
    }
  }

  // Chevron arrows marching along the hint route. Very long routes
  // (the 43x31 Abyssal Void) draw every second chevron so the path
  // stays a readable ribbon instead of a solid band.
  function drawHintChevrons(ctx, state, layout) {
    const path = state.hintPath;
    if (!path || path.length < 2) return;
    const cell = layout.cell;
    const pulse = 0.65 + 0.35 * Math.sin(state.clockMs / 220);
    const step = path.length > 140 ? 2 : 1;
    ctx.fillStyle = 'rgba(255,217,112,' + (0.85 * pulse).toFixed(3) + ')';
    for (let i = 1; i < path.length; i += step) {
      const from = path[i - 1];
      const to = path[i];
      const cx = cellCenterX(layout, to.x);
      const cy = cellCenterY(layout, to.y);
      const angle = Math.atan2(to.y - from.y, to.x - from.x);
      const size = Math.max(4, cell * 0.30);
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(angle);
      ctx.beginPath();
      ctx.moveTo(size * 0.7, 0);
      ctx.lineTo(-size * 0.5, -size * 0.62);
      ctx.lineTo(-size * 0.16, 0);
      ctx.lineTo(-size * 0.5, size * 0.62);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  function drawGemStone(ctx, state, layout, gem) {
    const cell = layout.cell;
    const bob = Math.sin(state.clockMs / 380 + gem.x * 1.7 + gem.y) * cell * 0.06;
    const cx = cellCenterX(layout, gem.x);
    const cy = cellCenterY(layout, gem.y) + bob;
    const r = Math.max(4, cell * 0.26);
    const rare = gem.value >= 300;
    ctx.save();
    ctx.shadowColor = rare ? '#ff6bd5' : '#4fe3ff';
    ctx.shadowBlur = 12;
    ctx.fillStyle = rare ? '#ff6bd5' : '#4fe3ff';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r);
    ctx.lineTo(cx + r * 0.72, cy);
    ctx.lineTo(cx, cy + r);
    ctx.lineTo(cx - r * 0.72, cy);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    ctx.beginPath();
    ctx.moveTo(cx, cy - r * 0.55);
    ctx.lineTo(cx + r * 0.34, cy - r * 0.05);
    ctx.lineTo(cx, cy + r * 0.2);
    ctx.lineTo(cx - r * 0.34, cy - r * 0.05);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawSpikeTrap(ctx, state, layout, trap) {
    const cell = layout.cell;
    const px = layout.offsetX + trap.x * cell;
    const py = layout.offsetY + trap.y * cell;
    ctx.fillStyle = '#23202e';
    ctx.fillRect(px + 2, py + 2, cell - 4, cell - 4);
    ctx.strokeStyle = 'rgba(200,190,230,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(px + 2.5, py + 2.5, cell - 5, cell - 5);
    let rise = 0;
    if (trap.phase === 'warn') rise = 0.25 + 0.2 * trap.phaseT;
    if (trap.phase === 'up') rise = 1;
    if (rise > 0) {
      const spikeH = cell * 0.55 * rise;
      ctx.fillStyle = '#cfd4e8';
      for (let i = 0; i < 3; i++) {
        const sx = px + cell * (0.24 + i * 0.26);
        ctx.beginPath();
        ctx.moveTo(sx - cell * 0.09, py + cell * 0.82);
        ctx.lineTo(sx, py + cell * 0.82 - spikeH);
        ctx.lineTo(sx + cell * 0.09, py + cell * 0.82);
        ctx.closePath();
        ctx.fill();
      }
    }
    if (trap.phase === 'warn') {
      ctx.strokeStyle = '#ffd970';
      ctx.lineWidth = 1.4;
      const cx = px + cell / 2;
      const cy = py + cell / 2;
      for (let i = 0; i < 4; i++) {
        const a = state.clockMs / 90 + i * 1.7;
        ctx.beginPath();
        ctx.moveTo(cx + Math.cos(a) * cell * 0.12, cy + Math.sin(a) * cell * 0.12);
        ctx.lineTo(cx + Math.cos(a) * cell * 0.34, cy + Math.sin(a) * cell * 0.34);
        ctx.stroke();
      }
    }
  }

  function drawTeleporterPad(ctx, state, layout, x, y, color) {
    const cell = layout.cell;
    const cx = cellCenterX(layout, x);
    const cy = cellCenterY(layout, y);
    const r = Math.max(5, cell * 0.34);
    const beamHeight = cell * 2.3;
    const beam = ctx.createLinearGradient(cx, cy - beamHeight, cx, cy);
    beam.addColorStop(0, 'rgba(140,240,255,0)');
    beam.addColorStop(1, color);
    ctx.fillStyle = beam;
    ctx.globalAlpha = 0.62 + 0.2 * Math.sin(state.clockMs / 300 + x);
    ctx.fillRect(cx - r * 0.55, cy - beamHeight, r * 1.1, beamHeight);
    ctx.globalAlpha = 1;
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 10;
    ctx.strokeStyle = color;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(state.clockMs / 700);
    ctx.strokeStyle = 'rgba(255,255,255,0.7)';
    ctx.lineWidth = 1.4;
    for (let i = 0; i < 3; i++) {
      ctx.beginPath();
      ctx.arc(0, 0, r * 0.62, i * 2.1, i * 2.1 + 1.2);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawVerticalBeam(ctx, cx, baseY, height, width, colorTop, colorBase) {
    const gradient = ctx.createLinearGradient(cx, baseY - height, cx, baseY);
    gradient.addColorStop(0, colorTop);
    gradient.addColorStop(1, colorBase);
    ctx.fillStyle = gradient;
    ctx.fillRect(cx - width / 2, baseY - height, width, height);
  }

  function drawGoldenKey(ctx, state, layout) {
    if (state.key.taken) return;
    const cell = layout.cell;
    const cx = cellCenterX(layout, state.key.x);
    const cy = cellCenterY(layout, state.key.y) + Math.sin(state.clockMs / 420) * cell * 0.05;
    drawVerticalBeam(ctx, cx, cy + cell * 0.3, cell * 2.8, Math.max(5, cell * 0.44), 'rgba(255,217,112,0)', 'rgba(255,217,112,0.68)');
    ctx.save();
    ctx.shadowColor = GOLD_BRIGHT;
    ctx.shadowBlur = 16;
    ctx.strokeStyle = GOLD_BRIGHT;
    ctx.fillStyle = GOLD;
    ctx.lineWidth = Math.max(2, cell * 0.09);
    const bowR = Math.max(3.5, cell * 0.17);
    ctx.beginPath();
    ctx.arc(cx - cell * 0.16, cy - cell * 0.14, bowR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx - cell * 0.05, cy - cell * 0.03);
    ctx.lineTo(cx + cell * 0.28, cy + cell * 0.30);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(cx + cell * 0.16, cy + cell * 0.18);
    ctx.lineTo(cx + cell * 0.30, cy + cell * 0.10);
    ctx.moveTo(cx + cell * 0.24, cy + cell * 0.26);
    ctx.lineTo(cx + cell * 0.38, cy + cell * 0.18);
    ctx.stroke();
    ctx.restore();
  }

  function drawGuardianStatue(ctx, state, layout) {
    const cell = layout.cell;
    const cx = layout.offsetX + (state.exit.x + 0.18) * cell;
    const baseY = layout.offsetY + (state.exit.y + 0.92) * cell;
    const alert = state.guardianAlert;
    ctx.strokeStyle = alert ? '#ff4d5e' : 'rgba(255,77,94,0.35)';
    ctx.lineWidth = 2;
    ctx.globalAlpha = alert ? 0.65 + 0.35 * Math.sin(state.clockMs / 160) : 0.6;
    ctx.beginPath();
    ctx.ellipse(cx, baseY, cell * 0.30, cell * 0.10, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.globalAlpha = 1;
    ctx.fillStyle = '#4a4560';
    ctx.fillRect(cx - cell * 0.10, baseY - cell * 0.62, cell * 0.20, cell * 0.58);
    ctx.fillRect(cx - cell * 0.16, baseY - cell * 0.10, cell * 0.32, cell * 0.10);
    ctx.beginPath();
    ctx.arc(cx, baseY - cell * 0.72, cell * 0.11, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = alert ? '#ff4d5e' : '#8f86ad';
    ctx.beginPath();
    ctx.arc(cx - cell * 0.04, baseY - cell * 0.72, Math.max(1.2, cell * 0.022), 0, Math.PI * 2);
    ctx.arc(cx + cell * 0.04, baseY - cell * 0.72, Math.max(1.2, cell * 0.022), 0, Math.PI * 2);
    ctx.fill();
  }

  function drawExitPortal(ctx, state, layout) {
    const cell = layout.cell;
    const cx = cellCenterX(layout, state.exit.x);
    const cy = cellCenterY(layout, state.exit.y);
    const unlocked = state.hasKey;
    drawVerticalBeam(ctx, cx, cy + cell * 0.4, cell * 3.1, Math.max(5, cell * 0.5),
      unlocked ? 'rgba(255,217,112,0)' : 'rgba(155,107,255,0)',
      unlocked ? 'rgba(255,217,112,0.6)' : 'rgba(155,107,255,0.45)');
    ctx.save();
    ctx.shadowColor = unlocked ? GOLD_BRIGHT : PORTAL_PURPLE;
    ctx.shadowBlur = unlocked ? 22 : 12;
    for (let ring = 0; ring < 3; ring++) {
      const radius = cell * (0.46 - ring * 0.11);
      const spin = state.clockMs / (620 + ring * 240) * (ring % 2 === 0 ? 1 : -1);
      ctx.strokeStyle = ring % 2 === 0 ? GOLD : PORTAL_PURPLE;
      ctx.globalAlpha = unlocked ? 0.95 : 0.6;
      ctx.lineWidth = Math.max(2, cell * 0.07);
      ctx.beginPath();
      ctx.ellipse(cx, cy, radius, radius * 0.82, 0, spin, spin + Math.PI * 1.55);
      ctx.stroke();
    }
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    const core = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.3);
    core.addColorStop(0, unlocked ? 'rgba(255,240,190,0.95)' : 'rgba(200,180,255,0.55)');
    core.addColorStop(1, 'rgba(120,80,220,0)');
    ctx.fillStyle = core;
    ctx.beginPath();
    ctx.arc(cx, cy, cell * 0.3, 0, Math.PI * 2);
    ctx.fill();
    if (!unlocked) {
      ctx.fillStyle = '#2a2438';
      const lockW = Math.max(8, cell * 0.3);
      ctx.fillRect(cx - lockW / 2, cy - lockW * 0.3, lockW, lockW * 0.72);
      ctx.strokeStyle = '#cfc6ea';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(cx, cy - lockW * 0.3, lockW * 0.3, Math.PI, 0);
      ctx.stroke();
      ctx.fillStyle = GOLD_BRIGHT;
      ctx.beginPath();
      ctx.arc(cx, cy + lockW * 0.05, Math.max(1.6, lockW * 0.1), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // The floating EXIT PORTAL label hovers above the portal, flipping
  // below it when the exit sits on the top row so it never clips.
  function drawPortalLabel(ctx, state, layout) {
    const cell = layout.cell;
    const text = 'EXIT PORTAL';
    ctx.font = '700 ' + Math.max(10, Math.round(cell * 0.34)) + 'px "Segoe UI", system-ui, sans-serif';
    const width = ctx.measureText(text).width + 16;
    const h = Math.max(16, cell * 0.5);
    let cx = cellCenterX(layout, state.exit.x);
    cx = Math.max(width / 2 + 3, Math.min(ctx.canvas.width - width / 2 - 3, cx));
    const bob = Math.sin(state.clockMs / 500) * 2;
    let cy = layout.offsetY + state.exit.y * cell - h / 2 - 5 + bob;
    if (cy - h / 2 < 3) {
      cy = layout.offsetY + (state.exit.y + 1) * cell + h / 2 + 5 + bob;
    }
    ctx.fillStyle = state.hasKey ? 'rgba(92,64,8,0.92)' : 'rgba(38,26,74,0.92)';
    ctx.strokeStyle = state.hasKey ? GOLD_BRIGHT : PORTAL_PURPLE;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.rect(cx - width / 2, cy - h / 2, width, h);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#fff6d8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, cx, cy + 1);
  }

  function drawSentryVisionCone(ctx, layout, sentry) {
    const cell = layout.cell;
    const cx = layout.offsetX + (sentry.px + 0.5) * cell;
    const cy = layout.offsetY + (sentry.py + 0.5) * cell;
    const angle = [ -Math.PI / 2, 0, Math.PI / 2, Math.PI ][sentry.dir];
    const range = cell * 4;
    const gradient = ctx.createRadialGradient(cx, cy, cell * 0.3, cx, cy, range);
    gradient.addColorStop(0, sentry.alert ? 'rgba(255,60,70,0.34)' : 'rgba(255,80,90,0.20)');
    gradient.addColorStop(1, 'rgba(255,60,70,0)');
    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.arc(cx, cy, range, angle - 0.62, angle + 0.62);
    ctx.closePath();
    ctx.fill();
  }

  function drawSentryFigure(ctx, layout, sentry) {
    const cell = layout.cell;
    const cx = layout.offsetX + (sentry.px + 0.5) * cell;
    const cy = layout.offsetY + (sentry.py + 0.5) * cell;
    const r = Math.max(5, cell * 0.34);
    ctx.fillStyle = '#241a3d';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.85, cy + r);
    ctx.quadraticCurveTo(cx - r * 0.9, cy - r * 0.7, cx, cy - r * 1.05);
    ctx.quadraticCurveTo(cx + r * 0.9, cy - r * 0.7, cx + r * 0.85, cy + r);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = 'rgba(155,107,255,0.55)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.fillStyle = '#120a24';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.42, r * 0.46, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawSentryMarks(ctx, state, layout, sentry) {
    const cell = layout.cell;
    const cx = layout.offsetX + (sentry.px + 0.5) * cell;
    const cy = layout.offsetY + (sentry.py + 0.5) * cell;
    const r = Math.max(5, cell * 0.34);
    ctx.save();
    ctx.shadowColor = '#ff3040';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#ff4455';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.42, Math.max(2.2, cell * 0.085), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    if (sentry.alert && !sentry.frozen) {
      ctx.fillStyle = '#ffd970';
      ctx.font = '900 ' + Math.max(12, Math.round(cell * 0.5)) + 'px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      ctx.fillText('!', cx, cy - r * 1.05);
    }
    if (sentry.frozen) {
      drawSnowflakeMark(ctx, cx + r * 0.9, cy - r * 1.1, Math.max(5, cell * 0.2));
    }
  }

  function drawSnowflakeMark(ctx, cx, cy, r) {
    ctx.save();
    ctx.strokeStyle = '#bfe9ff';
    ctx.lineWidth = 1.8;
    ctx.shadowColor = '#7fd4ff';
    ctx.shadowBlur = 6;
    for (let i = 0; i < 3; i++) {
      const a = i * Math.PI / 3;
      ctx.beginPath();
      ctx.moveTo(cx - Math.cos(a) * r, cy - Math.sin(a) * r);
      ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawHeroTrail(ctx, state, layout) {
    const cell = layout.cell;
    const trail = state.hero.trail || [];
    for (let i = 0; i < trail.length; i++) {
      const spot = trail[i];
      const fade = (i + 1) / trail.length;
      const cx = layout.offsetX + (spot.x + 0.5) * cell;
      const cy = layout.offsetY + (spot.y + 0.5) * cell;
      ctx.fillStyle = 'rgba(255,217,112,' + (0.5 * fade).toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(cx, cy, Math.max(2, cell * 0.22 * fade), 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function drawHeroFigure(ctx, state, layout) {
    const cell = layout.cell;
    const hero = state.hero;
    const cx = layout.offsetX + (hero.px + 0.5) * cell;
    const cy = layout.offsetY + (hero.py + 0.5) * cell;
    const r = Math.max(6, cell * 0.36);
    if (state.invulnerable && Math.floor(state.clockMs / 120) % 2 === 0) ctx.globalAlpha = 0.45;
    ctx.fillStyle = '#d98a3d';
    ctx.beginPath();
    ctx.moveTo(cx - r * 0.9, cy + r * 1.05);
    ctx.quadraticCurveTo(cx - r * 0.95, cy - r * 0.75, cx, cy - r * 1.1);
    ctx.quadraticCurveTo(cx + r * 0.95, cy - r * 0.75, cx + r * 0.9, cy + r * 1.05);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#8a4b1f';
    ctx.lineWidth = 1.4;
    ctx.stroke();
    ctx.fillStyle = '#f3d9b0';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.45, r * 0.48, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#5a3418';
    ctx.beginPath();
    ctx.arc(cx, cy - r * 0.62, r * 0.5, Math.PI * 1.02, Math.PI * 1.98);
    ctx.fill();
    ctx.fillStyle = '#2b1c10';
    ctx.beginPath();
    ctx.arc(cx - r * 0.16, cy - r * 0.42, Math.max(1.2, r * 0.07), 0, Math.PI * 2);
    ctx.arc(cx + r * 0.16, cy - r * 0.42, Math.max(1.2, r * 0.07), 0, Math.PI * 2);
    ctx.fill();
    const dirVector = [ { x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 } ][hero.dir];
    const lx = cx + dirVector.x * r * 0.95 + r * 0.35;
    const ly = cy + dirVector.y * r * 0.5 + r * 0.35;
    ctx.save();
    ctx.shadowColor = GOLD_BRIGHT;
    ctx.shadowBlur = 14;
    ctx.fillStyle = '#ffe9a3';
    ctx.fillRect(lx - r * 0.16, ly - r * 0.2, r * 0.32, r * 0.4);
    ctx.restore();
    ctx.strokeStyle = '#6b4423';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(lx - r * 0.16, ly - r * 0.2, r * 0.32, r * 0.4);
    ctx.globalAlpha = 1;
  }

  // ------------------------------------------------------------------
  // Lantern fog: a darkness layer punched open by the hero's warm
  // lantern, dimmer over explored corridors, wider during a flare.
  // ------------------------------------------------------------------
  let fogCanvas = null;
  function drawLanternFog(ctx, state, layout) {
    if (!state.fogOn) return;
    const main = ctx.canvas;
    if (!fogCanvas) fogCanvas = document.createElement('canvas');
    if (fogCanvas.width !== main.width || fogCanvas.height !== main.height) {
      fogCanvas.width = main.width;
      fogCanvas.height = main.height;
    }
    const fog = fogCanvas.getContext('2d');
    fog.clearRect(0, 0, fogCanvas.width, fogCanvas.height);
    fog.globalCompositeOperation = 'source-over';
    fog.fillStyle = 'rgba(3,5,16,0.90)';
    fog.fillRect(0, 0, fogCanvas.width, fogCanvas.height);
    fog.globalCompositeOperation = 'destination-out';
    const cell = layout.cell;
    fog.fillStyle = 'rgba(0,0,0,0.52)';
    state.explored.forEach(function (key) {
      const parts = key.split(',');
      fog.fillRect(layout.offsetX + Number(parts[0]) * cell, layout.offsetY + Number(parts[1]) * cell, cell, cell);
    });
    function punch(cx, cy, radius, strength) {
      const gradient = fog.createRadialGradient(cx, cy, radius * 0.15, cx, cy, radius);
      gradient.addColorStop(0, 'rgba(0,0,0,' + strength + ')');
      gradient.addColorStop(0.7, 'rgba(0,0,0,' + (strength * 0.72) + ')');
      gradient.addColorStop(1, 'rgba(0,0,0,0)');
      fog.fillStyle = gradient;
      fog.beginPath();
      fog.arc(cx, cy, radius, 0, Math.PI * 2);
      fog.fill();
    }
    const heroX = layout.offsetX + (state.hero.px + 0.5) * cell;
    const heroY = layout.offsetY + (state.hero.py + 0.5) * cell;
    punch(heroX, heroY, cell * 3.4, 1);
    if (state.flareActive) {
      punch(layout.offsetX + (state.flareX + 0.5) * cell, layout.offsetY + (state.flareY + 0.5) * cell, cell * 7.6, 0.96);
    }
    if (!state.key.taken) punch(cellCenterX(layout, state.key.x), cellCenterY(layout, state.key.y), cell * 1.7, 0.8);
    punch(cellCenterX(layout, state.exit.x), cellCenterY(layout, state.exit.y), cell * 2.1, 0.88);
    ctx.drawImage(fogCanvas, 0, 0);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const warm = ctx.createRadialGradient(heroX, heroY, 4, heroX, heroY, cell * 3.4);
    warm.addColorStop(0, 'rgba(255,190,90,0.22)');
    warm.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = warm;
    ctx.beginPath();
    ctx.arc(heroX, heroY, cell * 3.4, 0, Math.PI * 2);
    ctx.fill();
    if (state.flareActive) {
      const fx = layout.offsetX + (state.flareX + 0.5) * cell;
      const fy = layout.offsetY + (state.flareY + 0.5) * cell;
      const flareGlow = ctx.createRadialGradient(fx, fy, 6, fx, fy, cell * 7.6);
      flareGlow.addColorStop(0, 'rgba(255,230,160,0.30)');
      flareGlow.addColorStop(1, 'rgba(255,230,160,0)');
      ctx.fillStyle = flareGlow;
      ctx.beginPath();
      ctx.arc(fx, fy, cell * 7.6, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawAmbientMotes(ctx, state, layout) {
    const biome = BIOMES[state.biomeIndex];
    ctx.fillStyle = biome.mote;
    state.motes.forEach(function (mote) {
      const driftX = Math.sin(state.clockMs / 1600 * mote.speed + mote.phase) * layout.cell * 0.4;
      const driftY = Math.cos(state.clockMs / 1900 * mote.speed + mote.phase * 1.3) * layout.cell * 0.3;
      const cx = layout.offsetX + mote.x * layout.cell + driftX;
      const cy = layout.offsetY + mote.y * layout.cell + driftY;
      ctx.globalAlpha = 0.25 + 0.3 * (0.5 + 0.5 * Math.sin(state.clockMs / 700 + mote.phase));
      ctx.beginPath();
      ctx.arc(cx, cy, mote.radius, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
  }

  function drawScorePopups(ctx, state, layout) {
    state.popups.forEach(function (popup) {
      const age = state.clockMs - popup.bornMs;
      if (age < 0 || age > 1600) return;
      const cx = cellCenterX(layout, popup.x);
      const cy = Math.max(14, cellCenterY(layout, popup.y) - age * 0.028 - layout.cell * 0.4);
      ctx.globalAlpha = age > 1100 ? Math.max(0, 1 - (age - 1100) / 500) : 1;
      ctx.font = '800 ' + Math.max(12, Math.round(layout.cell * 0.42)) + 'px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(10,8,24,0.85)';
      ctx.strokeText(popup.text, cx, cy);
      ctx.fillStyle = popup.color || GOLD_BRIGHT;
      ctx.fillText(popup.text, cx, cy);
    });
    ctx.globalAlpha = 1;
  }

  // Full frame: world first, fog over it, then the marks that must
  // stay readable through the dark (labels, eyes, chevrons, popups).
  function drawMazeScene(ctx, state, layout) {
    drawFloorAndWalls(ctx, state, layout);
    drawTraveledPath(ctx, state, layout);
    state.teleporters.forEach(function (pair, index) {
      drawTeleporterPad(ctx, state, layout, pair.ax, pair.ay, index % 2 === 0 ? '#5ee7ff' : '#c99aff');
      drawTeleporterPad(ctx, state, layout, pair.bx, pair.by, index % 2 === 0 ? '#5ee7ff' : '#c99aff');
    });
    state.traps.forEach(function (trap) { drawSpikeTrap(ctx, state, layout, trap); });
    state.gems.forEach(function (gem) { if (!gem.taken) drawGemStone(ctx, state, layout, gem); });
    drawGuardianStatue(ctx, state, layout);
    drawExitPortal(ctx, state, layout);
    drawGoldenKey(ctx, state, layout);
    state.sentries.forEach(function (sentry) { drawSentryVisionCone(ctx, layout, sentry); });
    state.sentries.forEach(function (sentry) { drawSentryFigure(ctx, layout, sentry); });
    drawHeroTrail(ctx, state, layout);
    drawLanternFog(ctx, state, layout);
    drawHintChevrons(ctx, state, layout);
    drawPortalLabel(ctx, state, layout);
    state.sentries.forEach(function (sentry) { drawSentryMarks(ctx, state, layout, sentry); });
    drawHeroFigure(ctx, state, layout);
    drawAmbientMotes(ctx, state, layout);
    drawScorePopups(ctx, state, layout);
    if (state.paused) {
      ctx.fillStyle = 'rgba(4,6,18,0.55)';
      ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
      ctx.fillStyle = '#e8ecff';
      ctx.font = '800 34px "Segoe UI", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('PAUSED', ctx.canvas.width / 2, ctx.canvas.height / 2);
    }
  }

  // ------------------------------------------------------------------
  // Explorer's Map: gold explored corridors on deep purple-black,
  // a glowing green hero dot and a blinking gold star at the exit.
  // ------------------------------------------------------------------
  function drawStarMark(ctx, cx, cy, radius, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const angle = -Math.PI / 2 + i * Math.PI / 5;
      const r = i % 2 === 0 ? radius : radius * 0.45;
      const px = cx + Math.cos(angle) * r;
      const py = cy + Math.sin(angle) * r;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.fill();
  }

  function drawExplorerMap(ctx, state) {
    const canvas = ctx.canvas;
    const maze = state.maze;
    ctx.fillStyle = '#12081f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    const cellW = canvas.width / maze.cols;
    const cellH = canvas.height / maze.rows;
    state.explored.forEach(function (key) {
      const parts = key.split(',');
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      ctx.fillStyle = state.traveledSet.has(key) ? '#f5c542' : '#9a7a33';
      ctx.fillRect(x * cellW, y * cellH, Math.ceil(cellW), Math.ceil(cellH));
    });
    ctx.strokeStyle = 'rgba(10,6,24,0.9)';
    ctx.lineWidth = 1;
    state.explored.forEach(function (key) {
      const parts = key.split(',');
      const x = Number(parts[0]);
      const y = Number(parts[1]);
      const walls = maze.cells[y][x].walls;
      const px = x * cellW;
      const py = y * cellH;
      ctx.beginPath();
      if (walls.n) { ctx.moveTo(px, py); ctx.lineTo(px + cellW, py); }
      if (walls.s) { ctx.moveTo(px, py + cellH); ctx.lineTo(px + cellW, py + cellH); }
      if (walls.w) { ctx.moveTo(px, py); ctx.lineTo(px, py + cellH); }
      if (walls.e) { ctx.moveTo(px + cellW, py); ctx.lineTo(px + cellW, py + cellH); }
      ctx.stroke();
    });
    if (!state.key.taken && state.explored.has(state.key.x + ',' + state.key.y)) {
      ctx.fillStyle = GOLD_BRIGHT;
      ctx.beginPath();
      ctx.arc((state.key.x + 0.5) * cellW, (state.key.y + 0.5) * cellH, Math.max(2, cellW * 0.3), 0, Math.PI * 2);
      ctx.fill();
    }
    const blink = 0.55 + 0.45 * Math.sin(state.clockMs / 260);
    ctx.save();
    ctx.globalAlpha = blink;
    ctx.shadowColor = GOLD_BRIGHT;
    ctx.shadowBlur = 8;
    drawStarMark(ctx, (state.exit.x + 0.5) * cellW, (state.exit.y + 0.5) * cellH, Math.max(4, cellW * 0.55), GOLD_BRIGHT);
    ctx.restore();
    ctx.save();
    ctx.shadowColor = '#3dff7a';
    ctx.shadowBlur = 10;
    ctx.fillStyle = '#3dff7a';
    ctx.beginPath();
    ctx.arc((state.hero.px + 0.5) * cellW, (state.hero.py + 0.5) * cellH, Math.max(2.5, cellW * 0.32), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    ctx.strokeStyle = 'rgba(245,197,66,0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(0.75, 0.75, canvas.width - 1.5, canvas.height - 1.5);
  }

  global.LumenRender = {
    BIOMES: BIOMES,
    computeMazeLayout: computeMazeLayout,
    drawMazeScene: drawMazeScene,
    drawExplorerMap: drawExplorerMap,
    drawFloorAndWalls: drawFloorAndWalls,
    drawLanternFog: drawLanternFog,
    drawHintChevrons: drawHintChevrons,
    drawExitPortal: drawExitPortal,
    drawGoldenKey: drawGoldenKey,
    drawHeroFigure: drawHeroFigure,
    drawStarMark: drawStarMark
  };
})(typeof window !== 'undefined' ? window : globalThis);
