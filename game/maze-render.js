/*
 * LUMEN MAZE — maze-render.js
 * All canvas painting: dimensional biome walls, lantern fog, the
 * golden traveled path, chevron hints, sentries with vision cones,
 * the great EXIT PORTAL vortex, key beam, traps, teleporters,
 * popups, particles and the Explorer's Map minimap.
 * v4 polish: explored corridors are drawn as lit gold routes over
 * the fog (never blocky or near-black), actors inside the lantern
 * light are repainted crisp over the fog, and the portal vortex is
 * larger with a label that always stays on-canvas.
 */
(function (global) {
  'use strict';

  var BIOMES = {
    ember: {
      name: 'Ember Crypt', tag: 'Torches & Embers',
      floorA: '#241128', floorB: '#1b0d20',
      wall: '#4a2438', wallDark: '#2c1424', edge: '#ff9a3d', edgeSoft: 'rgba(255,154,61,0.55)',
      glow: 'rgba(255,122,40,0.20)', ambient: 'embers', ambienceRoot: 98,
      exploredTint: 'rgba(255,170,60,0.13)'
    },
    frost: {
      name: 'Frost Vault', tag: 'Ice & Aurora',
      floorA: '#12263f', floorB: '#0d1c31',
      wall: '#274a6e', wallDark: '#16293f', edge: '#7de8ff', edgeSoft: 'rgba(125,232,255,0.55)',
      glow: 'rgba(110,220,255,0.18)', ambient: 'snow', ambienceRoot: 110,
      exploredTint: 'rgba(140,220,255,0.12)'
    },
    verdant: {
      name: 'Verdant Ruin', tag: 'Moss & Fireflies',
      floorA: '#14301f', floorB: '#0f2517',
      wall: '#26503a', wallDark: '#153324', edge: '#5ee08a', edgeSoft: 'rgba(94,224,138,0.5)',
      glow: 'rgba(94,224,138,0.16)', ambient: 'fireflies', ambienceRoot: 104,
      exploredTint: 'rgba(120,230,150,0.12)'
    },
    abyss: {
      name: 'Abyssal Void', tag: 'Stars & Void',
      floorA: '#1d1440', floorB: '#150e30',
      wall: '#3d2a6e', wallDark: '#241847', edge: '#b388ff', edgeSoft: 'rgba(179,136,255,0.6)',
      glow: 'rgba(150,110,255,0.22)', ambient: 'stars', ambienceRoot: 87,
      exploredTint: 'rgba(255,190,80,0.16)'
    }
  };

  function hash2(x, y) {
    var h = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
    return h - Math.floor(h);
  }

  function layout(canvas, grid) {
    var pad = 14;
    var cs = Math.min((canvas.width - pad * 2) / grid.w, (canvas.height - pad * 2) / grid.h);
    cs = Math.max(8, Math.floor(cs));
    var ox = Math.round((canvas.width - cs * grid.w) / 2);
    var oy = Math.round((canvas.height - cs * grid.h) / 2);
    return { cs: cs, ox: ox, oy: oy };
  }

  function cellCenter(L, x, y) {
    return { px: L.ox + (x + 0.5) * L.cs, py: L.oy + (y + 0.5) * L.cs };
  }

  /* ---------------- floor & dimensional walls ---------------- */
  function drawFloor(ctx, state, L, pal) {
    var grid = state.grid;
    ctx.fillStyle = '#05070f';
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    /* biome aurora / void wash behind the maze */
    var wash = ctx.createRadialGradient(ctx.canvas.width / 2, ctx.canvas.height * 0.35, 40,
      ctx.canvas.width / 2, ctx.canvas.height / 2, ctx.canvas.width * 0.75);
    wash.addColorStop(0, pal.glow);
    wash.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = wash;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);

    for (var y = 0; y < grid.h; y++) {
      for (var x = 0; x < grid.w; x++) {
        var px = L.ox + x * L.cs, py = L.oy + y * L.cs;
        ctx.fillStyle = ((x + y) % 2 === 0) ? pal.floorA : pal.floorB;
        ctx.fillRect(px, py, L.cs, L.cs);
        var h = hash2(x * 3 + 1, y * 5 + 2);
        if (state.biome === 'abyss' && h > 0.72) {
          ctx.fillStyle = 'rgba(220,225,255,' + (0.35 + h * 0.4) + ')';
          ctx.beginPath(); ctx.arc(px + h * L.cs, py + (1 - h) * L.cs, 1.1, 0, Math.PI * 2); ctx.fill();
        } else if (state.biome === 'verdant' && h > 0.8) {
          ctx.fillStyle = 'rgba(90,200,120,0.20)';
          ctx.beginPath(); ctx.arc(px + h * L.cs, py + h * L.cs * 0.6, L.cs * 0.16, 0, Math.PI * 2); ctx.fill();
        } else if (state.biome === 'frost' && h > 0.82) {
          ctx.strokeStyle = 'rgba(180,235,255,0.25)';
          ctx.beginPath(); ctx.moveTo(px + 2, py + L.cs - 3); ctx.lineTo(px + L.cs * h, py + 3); ctx.stroke();
        } else if (state.biome === 'ember' && h > 0.84) {
          ctx.fillStyle = 'rgba(255,140,50,0.22)';
          ctx.beginPath(); ctx.arc(px + h * L.cs, py + L.cs * 0.5, 1.4, 0, Math.PI * 2); ctx.fill();
        }
      }
    }
  }

  function wallSegment(ctx, x1, y1, x2, y2, L, pal) {
    var t = Math.max(3, L.cs * 0.26);
    /* drop shadow for depth */
    ctx.strokeStyle = 'rgba(0,0,0,0.55)';
    ctx.lineWidth = t;
    ctx.beginPath(); ctx.moveTo(x1, y1 + 3); ctx.lineTo(x2, y2 + 3); ctx.stroke();
    /* dark body */
    ctx.strokeStyle = pal.wallDark;
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
    /* lit face */
    ctx.strokeStyle = pal.wall;
    ctx.lineWidth = Math.max(2, t * 0.62);
    ctx.beginPath(); ctx.moveTo(x1, y1 - 1); ctx.lineTo(x2, y2 - 1); ctx.stroke();
    /* glowing biome edge */
    ctx.strokeStyle = pal.edgeSoft;
    ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(x1, y1 - t * 0.28); ctx.lineTo(x2, y2 - t * 0.28); ctx.stroke();
  }

  function drawWalls(ctx, state, L, pal) {
    var grid = state.grid;
    ctx.lineCap = 'round';
    for (var y = 0; y < grid.h; y++) {
      for (var x = 0; x < grid.w; x++) {
        var c = grid.cells[y * grid.w + x];
        var px = L.ox + x * L.cs, py = L.oy + y * L.cs;
        if (c.walls.N) wallSegment(ctx, px, py, px + L.cs, py, L, pal);
        if (c.walls.W) wallSegment(ctx, px, py, px, py + L.cs, L, pal);
        if (y === grid.h - 1 && c.walls.S) wallSegment(ctx, px, py + L.cs, px + L.cs, py + L.cs, L, pal);
        if (x === grid.w - 1 && c.walls.E) wallSegment(ctx, px + L.cs, py, px + L.cs, py + L.cs, L, pal);
      }
    }
    /* corner pillars */
    ctx.fillStyle = pal.edge;
    for (var gy = 0; gy <= grid.h; gy++) {
      for (var gx = 0; gx <= grid.w; gx++) {
        if (hash2(gx, gy) > 0.55) {
          ctx.globalAlpha = 0.5;
          ctx.beginPath();
          ctx.arc(L.ox + gx * L.cs, L.oy + gy * L.cs, 1.3, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
    }
  }

  /* ---------------- golden traveled path & chevron hint ---------------- */
  function drawTraveledPath(ctx, state, L, afterFog) {
    if (!state.traveled || state.traveled.length < 2) return;
    ctx.save();
    ctx.strokeStyle = afterFog ? 'rgba(255,197,66,0.9)' : 'rgba(255,180,40,0.55)';
    ctx.lineWidth = Math.max(2.5, L.cs * 0.22);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(255,180,40,0.7)';
    ctx.shadowBlur = afterFog ? 7 : 3;
    ctx.beginPath();
    state.traveled.forEach(function (p, i) {
      var c = cellCenter(L, p.x, p.y);
      if (i === 0) ctx.moveTo(c.px, c.py); else ctx.lineTo(c.px, c.py);
    });
    ctx.stroke();
    ctx.restore();
  }

  function drawHintChevrons(ctx, state, L, t) {
    if (!state.hintPath || state.hintPath.length < 2) return;
    ctx.save();
    ctx.strokeStyle = '#ffe27a';
    ctx.lineWidth = Math.max(2, L.cs * 0.14);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.shadowColor = 'rgba(255,210,80,0.9)';
    ctx.shadowBlur = 6;
    var path = state.hintPath;
    for (var i = 0; i < path.length - 1; i++) {
      var a = cellCenter(L, path[i].x, path[i].y);
      var b = cellCenter(L, path[i + 1].x, path[i + 1].y);
      var ang = Math.atan2(b.py - a.py, b.px - a.px);
      var march = ((t / 380) + i * 0.35) % 1;
      var mx = a.px + (b.px - a.px) * (0.3 + march * 0.4);
      var my = a.py + (b.py - a.py) * (0.3 + march * 0.4);
      var s = L.cs * 0.26;
      ctx.globalAlpha = 0.55 + 0.45 * Math.sin(t / 300 + i);
      ctx.beginPath();
      ctx.moveTo(mx - Math.cos(ang - 0.7) * s, my - Math.sin(ang - 0.7) * s);
      ctx.lineTo(mx + Math.cos(ang) * s * 0.7, my + Math.sin(ang) * s * 0.7);
      ctx.lineTo(mx - Math.cos(ang + 0.7) * s, my - Math.sin(ang + 0.7) * s);
      ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------------- items ---------------- */
  function drawGem(ctx, px, py, cs, gem, t) {
    var bob = Math.sin(t / 420 + gem.x * 1.7 + gem.y) * cs * 0.05;
    var s = cs * (gem.value >= 300 ? 0.36 : 0.28);
    var col = gem.value >= 300 ? '#ff6ec7' : '#4de8c2';
    ctx.save();
    ctx.translate(px, py + bob);
    ctx.shadowColor = col; ctx.shadowBlur = 11;
    ctx.fillStyle = col;
    ctx.beginPath();
    ctx.moveTo(0, -s); ctx.lineTo(s * 0.75, -s * 0.25); ctx.lineTo(0, s); ctx.lineTo(-s * 0.75, -s * 0.25);
    ctx.closePath(); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-s * 0.75, -s * 0.25); ctx.lineTo(s * 0.75, -s * 0.25);
    ctx.moveTo(0, -s); ctx.lineTo(0, s);
    ctx.stroke();
    if (gem.value >= 300) {
      ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -s); ctx.lineTo(s * 0.75, -s * 0.25); ctx.lineTo(0, s); ctx.lineTo(-s * 0.75, -s * 0.25);
      ctx.closePath(); ctx.stroke();
    }
    ctx.restore();
  }

  function drawKey(ctx, px, py, cs, t, afterFog) {
    ctx.save();
    /* light beam — tall, pierces the fog so the key reads across the maze */
    var beamH = cs * 9;
    var grad = ctx.createLinearGradient(px, py - beamH, px, py);
    grad.addColorStop(0, 'rgba(255,215,94,0)');
    grad.addColorStop(0.75, 'rgba(255,215,94,' + (afterFog ? 0.34 : 0.22) + ')');
    grad.addColorStop(1, 'rgba(255,215,94,' + (afterFog ? 0.55 : 0.4) + ')');
    ctx.fillStyle = grad;
    var bw = cs * (0.5 + 0.08 * Math.sin(t / 300));
    ctx.beginPath();
    ctx.moveTo(px - bw * 0.4, py - beamH);
    ctx.lineTo(px + bw * 0.4, py - beamH);
    ctx.lineTo(px + bw, py + cs * 0.2);
    ctx.lineTo(px - bw, py + cs * 0.2);
    ctx.closePath(); ctx.fill();
    /* halo */
    var halo = ctx.createRadialGradient(px, py, 2, px, py, cs * 1.1);
    halo.addColorStop(0, 'rgba(255,225,130,0.75)');
    halo.addColorStop(1, 'rgba(255,225,130,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(px, py, cs * 1.1, 0, Math.PI * 2); ctx.fill();
    /* the key itself */
    ctx.translate(px, py + Math.sin(t / 350) * cs * 0.06);
    ctx.rotate(Math.sin(t / 600) * 0.25 - 0.4);
    ctx.shadowColor = '#ffd75e'; ctx.shadowBlur = 12;
    ctx.strokeStyle = '#ffd75e'; ctx.fillStyle = '#ffd75e';
    ctx.lineWidth = Math.max(2, cs * 0.13);
    ctx.beginPath(); ctx.arc(-cs * 0.18, 0, cs * 0.17, 0, Math.PI * 2); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-cs * 0.02, 0); ctx.lineTo(cs * 0.34, 0); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cs * 0.24, 0); ctx.lineTo(cs * 0.24, cs * 0.16); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cs * 0.34, 0); ctx.lineTo(cs * 0.34, cs * 0.2); ctx.stroke();
    ctx.restore();
  }

  function drawTrap(ctx, px, py, cs, trap, t) {
    ctx.save();
    ctx.translate(px, py);
    ctx.fillStyle = '#2a2f3a';
    ctx.fillRect(-cs * 0.38, cs * 0.18, cs * 0.76, cs * 0.14);
    var up = trap.spark > 0 ? 1 : 0.72 + 0.1 * Math.sin(t / 500 + trap.x);
    ctx.fillStyle = '#c9d4e6';
    for (var i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(i * cs * 0.24 - cs * 0.09, cs * 0.2);
      ctx.lineTo(i * cs * 0.24, cs * 0.2 - cs * 0.42 * up);
      ctx.lineTo(i * cs * 0.24 + cs * 0.09, cs * 0.2);
      ctx.closePath(); ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,90,90,0.7)'; ctx.lineWidth = 1.2;
    ctx.strokeRect(-cs * 0.42, -cs * 0.3, cs * 0.84, cs * 0.62);
    if (trap.spark > 0) {
      ctx.strokeStyle = '#ffe27a'; ctx.lineWidth = 1.6;
      ctx.shadowColor = '#ffd75e'; ctx.shadowBlur = 6;
      for (var s = 0; s < 6; s++) {
        var a = (s / 6) * Math.PI * 2 + t / 60;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * cs * 0.12, -cs * 0.1 + Math.sin(a) * cs * 0.12);
        ctx.lineTo(Math.cos(a) * cs * 0.42, -cs * 0.1 + Math.sin(a) * cs * 0.42);
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawTeleporter(ctx, px, py, cs, color, t) {
    ctx.save();
    ctx.translate(px, py);
    var beam = ctx.createLinearGradient(0, -cs * 4.5, 0, 0);
    beam.addColorStop(0, 'rgba(255,255,255,0)');
    beam.addColorStop(1, color);
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = beam;
    ctx.fillRect(-cs * 0.16, -cs * 4.5, cs * 0.32, cs * 4.5);
    ctx.globalAlpha = 1;
    ctx.strokeStyle = color; ctx.lineWidth = 2.4;
    ctx.shadowColor = color; ctx.shadowBlur = 10;
    ctx.setLineDash([cs * 0.22, cs * 0.14]);
    ctx.lineDashOffset = -t / 40;
    ctx.beginPath(); ctx.arc(0, 0, cs * 0.36, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
    ctx.beginPath(); ctx.arc(0, 0, cs * 0.2, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  /* ---------------- the EXIT PORTAL + guardian ---------------- */
  function drawPortal(ctx, state, L, t) {
    var c = cellCenter(L, state.exit.x, state.exit.y);
    var cs = L.cs;
    var open = state.hasKey;
    var R = cs * 1.5; /* ~3 cells wide with glow — visually dominant */
    ctx.save();
    /* guardian beam first (behind the vortex) */
    if (state.guardian) {
      var g = cellCenter(L, state.guardian.x, state.guardian.y);
      var pulse = 0.35 + 0.25 * Math.sin(t / 260);
      var beamGrad = ctx.createLinearGradient(g.px, g.py, c.px, c.py);
      beamGrad.addColorStop(0, 'rgba(255,70,70,' + pulse + ')');
      beamGrad.addColorStop(1, 'rgba(255,215,94,' + pulse + ')');
      ctx.strokeStyle = beamGrad;
      ctx.lineWidth = Math.max(2, cs * 0.14);
      ctx.shadowColor = 'rgba(255,90,90,0.8)'; ctx.shadowBlur = 8;
      ctx.beginPath(); ctx.moveTo(g.px, g.py - cs * 0.2); ctx.lineTo(c.px, c.py); ctx.stroke();
      ctx.shadowBlur = 0;
    }
    /* outer glow */
    var glow = ctx.createRadialGradient(c.px, c.py, 2, c.px, c.py, R * 1.8);
    glow.addColorStop(0, open ? 'rgba(255,215,94,0.6)' : 'rgba(150,130,220,0.42)');
    glow.addColorStop(0.55, open ? 'rgba(179,136,255,0.3)' : 'rgba(120,110,180,0.2)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(c.px, c.py, R * 1.8, 0, Math.PI * 2); ctx.fill();
    /* vortex rings */
    for (var i = 0; i < 4; i++) {
      var rr = R * (1 - i * 0.2);
      ctx.strokeStyle = open ? (i % 2 ? '#b388ff' : '#ffd75e') : (i % 2 ? '#7d739e' : '#a99cc9');
      ctx.lineWidth = Math.max(3, cs * 0.2 - i * 0.6);
      ctx.shadowColor = open ? '#ffd75e' : '#8d7fc9';
      ctx.shadowBlur = 16;
      ctx.setLineDash([rr * 0.55, rr * 0.3]);
      ctx.lineDashOffset = (i % 2 ? 1 : -1) * t / 26;
      ctx.beginPath();
      ctx.ellipse(c.px, c.py, rr, rr * 0.82, Math.sin(t / 900) * 0.12, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.setLineDash([]);
    ctx.shadowBlur = 0;
    /* swirling core */
    var core = ctx.createRadialGradient(c.px, c.py, 1, c.px, c.py, R * 0.44);
    core.addColorStop(0, open ? '#fff6d8' : '#cfc6ea');
    core.addColorStop(0.5, open ? 'rgba(255,205,80,0.88)' : 'rgba(150,140,190,0.8)');
    core.addColorStop(1, 'rgba(90,60,160,0.15)');
    ctx.fillStyle = core;
    ctx.beginPath(); ctx.ellipse(c.px, c.py, R * 0.44, R * 0.36, 0, 0, Math.PI * 2); ctx.fill();
    /* orbiting sparks */
    ctx.fillStyle = open ? '#ffe27a' : '#b7abdd';
    for (var s = 0; s < 8; s++) {
      var a = t / 420 + (s / 8) * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(c.px + Math.cos(a) * R * 1.05, c.py + Math.sin(a) * R * 0.86, 2, 0, Math.PI * 2);
      ctx.fill();
    }
    /* floating label — clamped so it never leaves the canvas */
    var bobY = Math.sin(t / 480) * 3;
    var label = open ? 'EXIT PORTAL' : 'EXIT PORTAL · LOCKED';
    ctx.font = 'bold ' + Math.max(11, cs * 0.55) + 'px system-ui, sans-serif';
    var tw = ctx.measureText(label).width;
    var labelW = tw + 18, labelH = cs * 0.74;
    var lx = c.px - labelW / 2;
    lx = Math.max(4, Math.min(ctx.canvas.width - labelW - 4, lx));
    var ly = c.py - R - labelH - 4 + bobY;
    ly = Math.max(4, ly);
    ctx.fillStyle = 'rgba(10,8,26,0.9)';
    ctx.strokeStyle = open ? '#ffd75e' : '#9d8fd0';
    ctx.lineWidth = 1.6;
    ctx.shadowColor = open ? 'rgba(255,215,94,0.7)' : 'rgba(140,120,220,0.6)';
    ctx.shadowBlur = 9;
    ctx.beginPath();
    if (ctx.roundRect) ctx.roundRect(lx, ly, labelW, labelH, 8); else ctx.rect(lx, ly, labelW, labelH);
    ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
    ctx.fillStyle = open ? '#ffe9a8' : '#cfc6ea';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(label, lx + labelW / 2, ly + labelH / 2 + 1);
    if (!open) {
      /* padlock glyph */
      ctx.strokeStyle = '#cfc6ea'; ctx.lineWidth = 2;
      ctx.strokeRect(c.px - 5, c.py - 2, 10, 8);
      ctx.beginPath(); ctx.arc(c.px, c.py - 2, 4, Math.PI, 0); ctx.stroke();
    }
    ctx.restore();
  }

  function drawGuardian(ctx, state, L, t) {
    if (!state.guardian) return;
    var c = cellCenter(L, state.guardian.x, state.guardian.y);
    var cs = L.cs;
    ctx.save();
    /* red alert ring */
    var ringR = cs * (0.55 + 0.1 * Math.sin(t / 300));
    ctx.strokeStyle = 'rgba(255,60,60,' + (0.65 + 0.3 * Math.sin(t / 300)) + ')';
    ctx.lineWidth = 2.4;
    ctx.shadowColor = 'rgba(255,60,60,0.8)'; ctx.shadowBlur = 9;
    ctx.beginPath(); ctx.arc(c.px, c.py + cs * 0.28, ringR, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    /* stone statue: pedestal + robed figure */
    ctx.fillStyle = '#3c4356';
    ctx.fillRect(c.px - cs * 0.3, c.py + cs * 0.22, cs * 0.6, cs * 0.18);
    ctx.fillStyle = '#525b73';
    ctx.beginPath();
    ctx.moveTo(c.px - cs * 0.24, c.py + cs * 0.24);
    ctx.lineTo(c.px - cs * 0.13, c.py - cs * 0.18);
    ctx.lineTo(c.px + cs * 0.13, c.py - cs * 0.18);
    ctx.lineTo(c.px + cs * 0.24, c.py + cs * 0.24);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#6b7694';
    ctx.beginPath(); ctx.arc(c.px, c.py - cs * 0.26, cs * 0.14, 0, Math.PI * 2); ctx.fill();
    /* glowing red eyes */
    ctx.fillStyle = '#ff4d4d';
    ctx.shadowColor = '#ff4d4d'; ctx.shadowBlur = 6;
    ctx.beginPath(); ctx.arc(c.px - cs * 0.05, c.py - cs * 0.27, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(c.px + cs * 0.05, c.py - cs * 0.27, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  /* ---------------- sentries & hero ---------------- */
  function drawSentry(ctx, s, L, t) {
    var cs = L.cs;
    var px = L.ox + (s.px + 0.5) * cs, py = L.oy + (s.py + 0.5) * cs;
    ctx.save();
    /* vision cone */
    var range = cs * 4.6;
    var spread = 0.62;
    var coneGrad = ctx.createRadialGradient(px, py, 4, px, py, range);
    coneGrad.addColorStop(0, s.alert ? 'rgba(255,50,50,0.52)' : 'rgba(255,70,60,0.36)');
    coneGrad.addColorStop(1, 'rgba(255,60,60,0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(px, py);
    ctx.arc(px, py, range, s.dirAngle - spread, s.dirAngle + spread);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(255,90,80,0.6)'; ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(s.dirAngle - spread) * range, py + Math.sin(s.dirAngle - spread) * range);
    ctx.moveTo(px, py); ctx.lineTo(px + Math.cos(s.dirAngle + spread) * range, py + Math.sin(s.dirAngle + spread) * range);
    ctx.stroke();
    /* ground ring so the sentry pops at small cell sizes */
    ctx.strokeStyle = s.frozen ? 'rgba(174,233,255,0.85)' : 'rgba(255,77,77,0.75)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(px, py + cs * 0.32, cs * 0.34, cs * 0.13, 0, 0, Math.PI * 2); ctx.stroke();
    /* body */
    ctx.translate(px, py);
    ctx.scale(1.18, 1.18);
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.beginPath(); ctx.ellipse(0, cs * 0.3, cs * 0.3, cs * 0.11, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#232838';
    ctx.beginPath();
    ctx.moveTo(-cs * 0.26, cs * 0.3);
    ctx.lineTo(-cs * 0.18, -cs * 0.12);
    ctx.lineTo(cs * 0.18, -cs * 0.12);
    ctx.lineTo(cs * 0.26, cs * 0.3);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(200,212,240,0.5)'; ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#39415a';
    ctx.beginPath(); ctx.arc(0, -cs * 0.2, cs * 0.17, 0, Math.PI * 2); ctx.fill();
    /* horns */
    ctx.strokeStyle = '#8d99b8'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(-cs * 0.14, -cs * 0.3); ctx.lineTo(-cs * 0.26, -cs * 0.44); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(cs * 0.14, -cs * 0.3); ctx.lineTo(cs * 0.26, -cs * 0.44); ctx.stroke();
    /* red eyes toward facing */
    var ex = Math.cos(s.dirAngle) * cs * 0.05, ey = Math.sin(s.dirAngle) * cs * 0.03;
    ctx.fillStyle = '#ff3b30';
    ctx.shadowColor = '#ff3b30'; ctx.shadowBlur = 7;
    ctx.beginPath(); ctx.arc(ex - cs * 0.06, -cs * 0.21 + ey, 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(ex + cs * 0.06, -cs * 0.21 + ey, 1.9, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    /* alert mark */
    if (s.alert && !s.frozen) {
      var bob = Math.sin(t / 140) * 2;
      ctx.fillStyle = '#ff3b30';
      ctx.beginPath(); ctx.arc(cs * 0.32, -cs * 0.54 + bob, cs * 0.18, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.font = 'bold ' + Math.max(11, cs * 0.36) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('!', cs * 0.32, -cs * 0.53 + bob);
    }
    /* frozen by flare */
    if (s.frozen) {
      ctx.fillStyle = 'rgba(150,225,255,0.42)';
      ctx.beginPath(); ctx.arc(0, -cs * 0.05, cs * 0.44, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#aee9ff'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(0, -cs * 0.05, cs * 0.44, 0, Math.PI * 2); ctx.stroke();
      /* snowflake (drawn, font-independent) + glyph */
      ctx.strokeStyle = '#e8fbff'; ctx.lineWidth = 2.2;
      var fx = cs * 0.36, fy = -cs * 0.54, fr = cs * 0.17;
      for (var a = 0; a < 3; a++) {
        var ang = (a / 3) * Math.PI + t / 900;
        ctx.beginPath();
        ctx.moveTo(fx - Math.cos(ang) * fr, fy - Math.sin(ang) * fr);
        ctx.lineTo(fx + Math.cos(ang) * fr, fy + Math.sin(ang) * fr);
        ctx.stroke();
      }
      ctx.fillStyle = '#e8fbff';
      ctx.font = Math.max(12, cs * 0.42) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('❄', -cs * 0.36, -cs * 0.54);
    }
    ctx.restore();
  }

  function drawHero(ctx, state, L, t) {
    var cs = L.cs;
    var hero = state.hero;
    var px = L.ox + (hero.px + 0.5) * cs, py = L.oy + (hero.py + 0.5) * cs;
    ctx.save();
    /* golden dash trail */
    if (hero.trail) {
      hero.trail.forEach(function (p) {
        ctx.globalAlpha = p.alpha * 0.8;
        ctx.fillStyle = '#ffc542';
        ctx.shadowColor = '#ffc542'; ctx.shadowBlur = 10;
        ctx.beginPath();
        ctx.arc(L.ox + (p.x + 0.5) * cs, L.oy + (p.y + 0.5) * cs, cs * 0.18 * p.alpha + 1.2, 0, Math.PI * 2);
        ctx.fill();
      });
      ctx.globalAlpha = 1; ctx.shadowBlur = 0;
    }
    /* warm lantern halo */
    var haloR = cs * (state.flare && state.flare.active ? 2.2 : 1.35);
    var halo = ctx.createRadialGradient(px, py, 2, px, py, haloR);
    halo.addColorStop(0, 'rgba(255,214,120,0.55)');
    halo.addColorStop(1, 'rgba(255,214,120,0)');
    ctx.fillStyle = halo;
    ctx.beginPath(); ctx.arc(px, py, haloR, 0, Math.PI * 2); ctx.fill();
    /* gold ground ring — the hero must read instantly, even at 43×31 */
    ctx.strokeStyle = 'rgba(255,215,94,0.9)';
    ctx.lineWidth = 2.2;
    ctx.shadowColor = 'rgba(255,215,94,0.8)'; ctx.shadowBlur = 8;
    ctx.beginPath(); ctx.ellipse(px, py + cs * 0.34, cs * 0.36, cs * 0.14, 0, 0, Math.PI * 2); ctx.stroke();
    ctx.shadowBlur = 0;
    /* shadow */
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.beginPath(); ctx.ellipse(px, py + cs * 0.32, cs * 0.28, cs * 0.1, 0, 0, Math.PI * 2); ctx.fill();
    /* invulnerability blink */
    if (state.invulnUntil && state.now < state.invulnUntil && Math.floor(t / 110) % 2 === 0) ctx.globalAlpha = 0.45;
    /* cloak (slightly larger than a cell fraction so the figure pops) */
    ctx.translate(px, py);
    ctx.scale(1.2, 1.2);
    ctx.translate(-px, -py);
    var sway = Math.sin(t / 260) * cs * 0.02;
    ctx.fillStyle = '#2e6f5e';
    ctx.beginPath();
    ctx.moveTo(px - cs * 0.27, py + cs * 0.34);
    ctx.quadraticCurveTo(px - cs * 0.3, py - cs * 0.1, px - cs * 0.12, py - cs * 0.22);
    ctx.lineTo(px + cs * 0.12, py - cs * 0.22);
    ctx.quadraticCurveTo(px + cs * 0.3, py - cs * 0.1, px + cs * 0.27 + sway, py + cs * 0.34);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(220,255,240,0.55)'; ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = '#3f9c7d';
    ctx.beginPath();
    ctx.moveTo(px - cs * 0.2, py + cs * 0.34);
    ctx.lineTo(px, py - cs * 0.16);
    ctx.lineTo(px + cs * 0.2, py + cs * 0.34);
    ctx.closePath(); ctx.fill();
    /* hood + face */
    ctx.fillStyle = '#256b57';
    ctx.beginPath(); ctx.arc(px, py - cs * 0.24, cs * 0.19, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f2d5b0';
    ctx.beginPath(); ctx.arc(px, py - cs * 0.22, cs * 0.12, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#20303a';
    var lookX = Math.cos(hero.dirAngle || 0) * cs * 0.03;
    ctx.beginPath(); ctx.arc(px - cs * 0.045 + lookX, py - cs * 0.23, 1.6, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(px + cs * 0.045 + lookX, py - cs * 0.23, 1.6, 0, Math.PI * 2); ctx.fill();
    /* lantern in hand */
    var lx = px + Math.cos(hero.dirAngle || 0) * cs * 0.3;
    var ly = py + cs * 0.08 + Math.sin(hero.dirAngle || 0) * cs * 0.14;
    ctx.strokeStyle = '#8a6a2f'; ctx.lineWidth = 1.6;
    ctx.beginPath(); ctx.moveTo(px, py + cs * 0.05); ctx.lineTo(lx, ly - cs * 0.08); ctx.stroke();
    ctx.fillStyle = '#ffd75e';
    ctx.shadowColor = '#ffd75e'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(lx, ly, cs * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#8a6a2f';
    ctx.strokeRect(lx - cs * 0.09, ly - cs * 0.13, cs * 0.18, cs * 0.26);
    /* key on belt */
    if (state.hasKey) {
      ctx.strokeStyle = '#ffd75e'; ctx.lineWidth = 1.8;
      ctx.beginPath(); ctx.arc(px - cs * 0.2, py + cs * 0.16, cs * 0.07, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(px - cs * 0.15, py + cs * 0.2); ctx.lineTo(px - cs * 0.08, py + cs * 0.3); ctx.stroke();
    }
    ctx.restore();
  }

  /* ---------------- fog, motes, popups, particles ---------------- */
  function lightRadiusCells(state) {
    return (state.flare && state.flare.active) ? state.flare.radiusCells : 3.8;
  }

  function drawFog(ctx, state, L, t) {
    var cs = L.cs;
    var px = L.ox + (state.hero.px + 0.5) * cs, py = L.oy + (state.hero.py + 0.5) * cs;
    var R = cs * Math.max(3.4, lightRadiusCells(state));
    var grad = ctx.createRadialGradient(px, py, R * 0.25, px, py, R);
    grad.addColorStop(0, 'rgba(4,6,16,0)');
    grad.addColorStop(0.55, 'rgba(4,6,16,0.16)');
    grad.addColorStop(0.82, 'rgba(4,6,16,0.58)');
    grad.addColorStop(1, 'rgba(3,4,12,0.88)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    /* warm lantern tint inside the lit circle */
    var warm = ctx.createRadialGradient(px, py, 2, px, py, R * 0.8);
    warm.addColorStop(0, 'rgba(255,190,90,0.2)');
    warm.addColorStop(1, 'rgba(255,190,90,0)');
    ctx.fillStyle = warm;
    ctx.beginPath(); ctx.arc(px, py, R * 0.8, 0, Math.PI * 2); ctx.fill();
    /* flare pulse ring */
    if (state.flare && state.flare.active) {
      ctx.strokeStyle = 'rgba(255,230,150,' + (0.5 * (1 - state.flare.t)) + ')';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(px, py, R * (0.4 + state.flare.t * 0.6), 0, Math.PI * 2); ctx.stroke();
    }
  }

  /* Explored corridors stay clearly readable over the fog: lit gold
   * routes along open passages plus a faint tint — never near-black,
   * never blocky filled squares. */
  function drawExploredOverFog(ctx, state, L, pal) {
    if (!state.explored) return;
    var grid = state.grid;
    ctx.save();
    ctx.lineCap = 'round';
    state.explored.forEach(function (k) {
      var x = k % grid.w, y = Math.floor(k / grid.w);
      var inset = L.cs * 0.2;
      ctx.fillStyle = pal.exploredTint;
      ctx.fillRect(L.ox + x * L.cs + inset, L.oy + y * L.cs + inset, L.cs - inset * 2, L.cs - inset * 2);
      var c = cellCenter(L, x, y);
      var cell = grid.cells[k];
      ctx.strokeStyle = 'rgba(255,197,66,0.5)';
      ctx.lineWidth = Math.max(2, L.cs * 0.3);
      if (!cell.walls.E && state.explored.has(k + 1)) {
        ctx.beginPath(); ctx.moveTo(c.px, c.py); ctx.lineTo(c.px + L.cs, c.py); ctx.stroke();
      }
      if (!cell.walls.S && state.explored.has(k + grid.w)) {
        ctx.beginPath(); ctx.moveTo(c.px, c.py); ctx.lineTo(c.px, c.py + L.cs); ctx.stroke();
      }
    });
    ctx.restore();
    drawTraveledPath(ctx, state, L, true);
  }

  function drawMotes(ctx, state, L, t) {
    if (!state.motes) return;
    ctx.save();
    state.motes.forEach(function (m) {
      var px = L.ox + m.x * L.cs, py = L.oy + m.y * L.cs;
      var tw = 0.5 + 0.5 * Math.sin(t / 500 + m.phase * 6.28);
      if (state.biome === 'ember') {
        ctx.fillStyle = 'rgba(255,' + Math.floor(140 + tw * 60) + ',60,' + (0.35 + tw * 0.45) + ')';
        ctx.beginPath(); ctx.arc(px, py, 1.7, 0, Math.PI * 2); ctx.fill();
      } else if (state.biome === 'frost') {
        ctx.fillStyle = 'rgba(230,250,255,' + (0.3 + tw * 0.4) + ')';
        ctx.beginPath(); ctx.arc(px, py, 1.5, 0, Math.PI * 2); ctx.fill();
      } else if (state.biome === 'verdant') {
        ctx.fillStyle = 'rgba(170,255,140,' + (0.25 + tw * 0.6) + ')';
        ctx.shadowColor = 'rgba(170,255,140,0.9)'; ctx.shadowBlur = 6;
        ctx.beginPath(); ctx.arc(px, py, 1.6, 0, Math.PI * 2); ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        ctx.fillStyle = 'rgba(225,230,255,' + (0.3 + tw * 0.6) + ')';
        ctx.beginPath(); ctx.arc(px, py, 1.3, 0, Math.PI * 2); ctx.fill();
      }
    });
    ctx.restore();
  }

  function drawParticles(ctx, state, L) {
    if (!state.particles) return;
    ctx.save();
    state.particles.forEach(function (p) {
      var a = Math.max(0, p.life / p.maxLife);
      ctx.globalAlpha = a;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(L.ox + p.x * L.cs, L.oy + p.y * L.cs, p.size * a + 0.6, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.restore();
  }

  function drawPopups(ctx, state, L) {
    if (!state.popups) return;
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    state.popups.forEach(function (p) {
      var c = cellCenter(L, p.x, p.y);
      var rise = p.t * L.cs * 1.1;
      var scale = p.t < 0.18 ? 0.7 + p.t * 2.2 : 1.1;
      ctx.globalAlpha = p.t > 0.75 ? Math.max(0, 1 - (p.t - 0.75) * 4) : 1;
      ctx.font = 'bold ' + Math.max(14, L.cs * 0.66 * scale) + 'px system-ui, sans-serif';
      ctx.lineWidth = 4; ctx.strokeStyle = 'rgba(6,6,18,0.9)';
      ctx.strokeText(p.text, c.px, c.py - rise - L.cs * 0.4);
      ctx.fillStyle = p.color || '#ffd75e';
      ctx.shadowColor = p.color || '#ffd75e'; ctx.shadowBlur = 8;
      ctx.fillText(p.text, c.px, c.py - rise - L.cs * 0.4);
      ctx.shadowBlur = 0;
    });
    ctx.restore();
  }

  /* ---------------- main draw ---------------- */
  function draw(ctx, state, t) {
    var pal = BIOMES[state.biome] || BIOMES.ember;
    var L = layout(ctx.canvas, state.grid);
    state._layout = L;
    drawFloor(ctx, state, L, pal);
    drawTraveledPath(ctx, state, L, false);
    drawHintChevrons(ctx, state, L, t);
    drawWalls(ctx, state, L, pal);
    /* teleporters */
    (state.teleporters || []).forEach(function (tp) {
      var a = cellCenter(L, tp.ax, tp.ay), b = cellCenter(L, tp.bx, tp.by);
      drawTeleporter(ctx, a.px, a.py, L.cs, 'rgba(90,230,255,0.9)', t);
      drawTeleporter(ctx, b.px, b.py, L.cs, 'rgba(255,110,199,0.9)', t);
    });
    /* traps */
    (state.traps || []).forEach(function (trap) {
      var c = cellCenter(L, trap.x, trap.y);
      drawTrap(ctx, c.px, c.py, L.cs, trap, t);
    });
    /* gems */
    (state.gems || []).forEach(function (gem) {
      if (gem.taken) return;
      var c = cellCenter(L, gem.x, gem.y);
      drawGem(ctx, c.px, c.py, L.cs, gem, t);
    });
    /* guardian + portal + key (pre-fog pass) */
    drawGuardian(ctx, state, L, t);
    drawPortal(ctx, state, L, t);
    if (!state.hasKey && state.keyPos) {
      var kc = cellCenter(L, state.keyPos.x, state.keyPos.y);
      drawKey(ctx, kc.px, kc.py, L.cs, t, false);
    }
    /* sentries, then hero */
    (state.sentries || []).forEach(function (s) { drawSentry(ctx, s, L, t); });
    drawHero(ctx, state, L, t);
    drawMotes(ctx, state, L, t);
    /* fog + readability passes */
    if (state.fogOn) {
      drawFog(ctx, state, L, t);
      drawExploredOverFog(ctx, state, L, pal);
      /* beams & portal glow pierce the fog so objectives read at distance */
      if (!state.hasKey && state.keyPos) {
        var kc2 = cellCenter(L, state.keyPos.x, state.keyPos.y);
        drawKey(ctx, kc2.px, kc2.py, L.cs, t, true);
      }
      drawGuardian(ctx, state, L, t);
      drawPortal(ctx, state, L, t);
      drawHintChevrons(ctx, state, L, t);
      /* actors & pickups inside the lantern/flare light stay crisp */
      var R = lightRadiusCells(state);
      (state.gems || []).forEach(function (gem) {
        if (gem.taken) return;
        if (Math.hypot(gem.x - state.hero.px, gem.y - state.hero.py) <= R) {
          var c = cellCenter(L, gem.x, gem.y);
          drawGem(ctx, c.px, c.py, L.cs, gem, t);
        }
      });
      (state.traps || []).forEach(function (trap) {
        if (trap.spark > 0 && Math.hypot(trap.x - state.hero.px, trap.y - state.hero.py) <= R + 2) {
          var c = cellCenter(L, trap.x, trap.y);
          drawTrap(ctx, c.px, c.py, L.cs, trap, t);
        }
      });
      (state.sentries || []).forEach(function (s) {
        if (Math.hypot(s.px - state.hero.px, s.py - state.hero.py) <= R) drawSentry(ctx, s, L, t);
      });
      drawHero(ctx, state, L, t);
    }
    drawParticles(ctx, state, L);
    drawPopups(ctx, state, L);
    /* vignette */
    var vg = ctx.createRadialGradient(ctx.canvas.width / 2, ctx.canvas.height / 2, ctx.canvas.height * 0.45,
      ctx.canvas.width / 2, ctx.canvas.height / 2, ctx.canvas.width * 0.72);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(1, 'rgba(0,0,0,0.34)');
    ctx.fillStyle = vg;
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  }

  /* ---------------- Explorer's Map minimap ---------------- */
  function drawStar(ctx, px, py, r, color) {
    ctx.fillStyle = color;
    ctx.beginPath();
    for (var i = 0; i < 10; i++) {
      var ang = -Math.PI / 2 + (i / 10) * Math.PI * 2;
      var rad = i % 2 === 0 ? r : r * 0.45;
      var x = px + Math.cos(ang) * rad, y = py + Math.sin(ang) * rad;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath(); ctx.fill();
  }

  function drawMinimap(ctx, state, t) {
    var grid = state.grid;
    var W = ctx.canvas.width, H = ctx.canvas.height;
    ctx.fillStyle = '#0a0618';
    ctx.fillRect(0, 0, W, H);
    var pad = 8;
    var cs = Math.min((W - pad * 2) / grid.w, (H - pad * 2) / grid.h);
    var ox = (W - cs * grid.w) / 2, oy = (H - cs * grid.h) / 2;
    function center(x, y) { return { px: ox + (x + 0.5) * cs, py: oy + (y + 0.5) * cs }; }
    /* explored paths in gold/amber */
    ctx.lineCap = 'round';
    if (state.explored) {
      state.explored.forEach(function (k) {
        var x = k % grid.w, y = Math.floor(k / grid.w);
        var c = center(x, y);
        ctx.fillStyle = 'rgba(255,181,46,0.28)';
        ctx.fillRect(ox + x * cs, oy + y * cs, cs, cs);
        var cell = grid.cells[k];
        ctx.strokeStyle = 'rgba(255,197,66,0.9)';
        ctx.lineWidth = Math.max(1.2, cs * 0.3);
        if (!cell.walls.E && state.explored.has(k + 1)) {
          ctx.beginPath(); ctx.moveTo(c.px, c.py); ctx.lineTo(c.px + cs, c.py); ctx.stroke();
        }
        if (!cell.walls.S && state.explored.has(k + grid.w)) {
          ctx.beginPath(); ctx.moveTo(c.px, c.py); ctx.lineTo(c.px, c.py + cs); ctx.stroke();
        }
      });
    }
    /* traveled route brighter */
    if (state.traveled && state.traveled.length > 1) {
      ctx.strokeStyle = '#ffd75e';
      ctx.lineWidth = Math.max(1.6, cs * 0.36);
      ctx.shadowColor = 'rgba(255,197,66,0.8)'; ctx.shadowBlur = 4;
      ctx.beginPath();
      state.traveled.forEach(function (p, i) {
        var c = center(p.x, p.y);
        if (i === 0) ctx.moveTo(c.px, c.py); else ctx.lineTo(c.px, c.py);
      });
      ctx.stroke();
      ctx.shadowBlur = 0;
    }
    /* key */
    if (!state.hasKey && state.keyPos) {
      var kc = center(state.keyPos.x, state.keyPos.y);
      ctx.fillStyle = '#ffd75e';
      ctx.shadowColor = '#ffd75e'; ctx.shadowBlur = 6;
      ctx.beginPath(); ctx.arc(kc.px, kc.py, Math.max(2.2, cs * 0.3), 0, Math.PI * 2); ctx.fill();
      ctx.shadowBlur = 0;
    }
    /* sentries (red ticks) */
    (state.sentries || []).forEach(function (s) {
      var c = center(s.x, s.y);
      ctx.fillStyle = s.frozen ? '#aee9ff' : '#ff4d4d';
      ctx.beginPath(); ctx.arc(c.px, c.py, Math.max(1.8, cs * 0.24), 0, Math.PI * 2); ctx.fill();
    });
    /* blinking gold exit star */
    var ec = center(state.exit.x, state.exit.y);
    var blink = 0.55 + 0.45 * Math.sin(t / 280);
    ctx.globalAlpha = blink;
    ctx.shadowColor = '#ffd75e'; ctx.shadowBlur = 9;
    drawStar(ctx, ec.px, ec.py, Math.max(4.5, cs * 0.62), '#ffd75e');
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 1;
    /* green player dot */
    var hc = center(state.hero.x, state.hero.y);
    ctx.fillStyle = '#39ff6a';
    ctx.strokeStyle = '#eaffea'; ctx.lineWidth = 1.4;
    ctx.shadowColor = '#39ff6a'; ctx.shadowBlur = 7;
    ctx.beginPath(); ctx.arc(hc.px, hc.py, Math.max(3, cs * 0.36), 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    ctx.shadowBlur = 0;
  }

  global.MazeRender = {
    BIOMES: BIOMES,
    draw: draw,
    drawMinimap: drawMinimap,
    layout: layout,
    cellCenter: cellCenter
  };
})(typeof window !== 'undefined' ? window : globalThis);
