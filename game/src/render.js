// Canvas drawing: valley terrain, resource nodes, the settler, wolves,
// buildings, firelight, the day/night grade and particles. Everything is
// drawn in world space under a camera transform; HUD lives in hud.js.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H } from './config.js';
import { darkness, duskGlow } from './daynight.js';
import { lightSources } from './build.js';
import { clamp, lerp } from './rng.js';

export function updateCamera(G, dt) {
  const p = G.player;
  const tx = clamp(p.x - VIEW_W / 2, 0, Math.max(0, WORLD_W - VIEW_W));
  const ty = clamp(p.y - VIEW_H / 2, 0, Math.max(0, WORLD_H - VIEW_H));
  const k = 1 - Math.pow(0.001, dt); // frame-rate independent lerp
  G.cam.x = lerp(G.cam.x, tx, k);
  G.cam.y = lerp(G.cam.y, ty, k);
}

export function drawWorld(ctx, G) {
  const camX = G.cam.x, camY = G.cam.y;
  const w = G.world;
  const night = darkness(G);
  const glow = duskGlow(G);

  ctx.save();
  ctx.translate(-camX, -camY);

  drawTerrain(ctx, G, camX, camY);
  drawPond(ctx, G);
  drawBuildGhost(ctx, G);

  // Depth-sorted drawables: nodes and entities.
  const items = [];
  for (const n of w.nodes) items.push({ y: n.y, kind: 'node', n });
  for (const b of G.buildings) items.push({ y: b.y + b.h / 2, kind: 'building', b });
  for (const e of G.enemies) items.push({ y: e.y, kind: 'wolf', e });
  if (!G.player.dead) items.push({ y: G.player.y, kind: 'player' });
  items.sort((a, b) => a.y - b.y);

  for (const it of items) {
    if (it.kind === 'node') drawNode(ctx, G, it.n);
    else if (it.kind === 'building') drawBuilding(ctx, G, it.b);
    else if (it.kind === 'wolf') drawWolf(ctx, G, it.e);
    else drawPlayer(ctx, G);
  }

  G.particles.draw(ctx, camX, camY);
  G.floats.draw(ctx, camX, camY);
  ctx.restore();

  drawNightGrade(ctx, G, night, glow);
}

// ---------------------------------------------------------------- terrain

function drawTerrain(ctx, G, camX, camY) {
  const w = G.world;
  // Base grass with a soft checker of lighter/darker patches.
  ctx.fillStyle = '#4d7c3a';
  ctx.fillRect(camX - 4, camY - 4, VIEW_W + 8, VIEW_H + 8);

  const x0 = Math.max(0, Math.floor(camX / 160) - 1);
  const x1 = Math.min(Math.ceil(WORLD_W / 160), Math.ceil((camX + VIEW_W) / 160) + 1);
  const y0 = Math.max(0, Math.floor(camY / 160) - 1);
  const y1 = Math.min(Math.ceil(WORLD_H / 160), Math.ceil((camY + VIEW_H) / 160) + 1);
  for (let gy = y0; gy <= y1; gy++) {
    for (let gx = x0; gx <= x1; gx++) {
      const h = (gx * 73856093) ^ (gy * 19349663);
      const v = ((h >>> 0) % 100) / 100;
      if (v < 0.4) {
        ctx.fillStyle = 'rgba(255,255,220,0.05)';
        ctx.fillRect(gx * 160, gy * 160, 160, 160);
      } else if (v > 0.85) {
        ctx.fillStyle = 'rgba(0,40,0,0.06)';
        ctx.fillRect(gx * 160, gy * 160, 160, 160);
      }
    }
  }

  // Grass tufts, only those near the view.
  ctx.strokeStyle = 'rgba(30,60,25,0.55)';
  ctx.lineWidth = 1.5;
  for (const t of w.tufts) {
    if (t.x < camX - 20 || t.x > camX + VIEW_W + 20 || t.y < camY - 20 || t.y > camY + VIEW_H + 20) continue;
    const sway = Math.sin(G.time * 1.6 + t.phase) * 2;
    ctx.beginPath();
    ctx.moveTo(t.x - 3 * t.s, t.y);
    ctx.lineTo(t.x - 4 * t.s + sway, t.y - 8 * t.s);
    ctx.moveTo(t.x, t.y);
    ctx.lineTo(t.x + sway, t.y - 10 * t.s);
    ctx.moveTo(t.x + 3 * t.s, t.y);
    ctx.lineTo(t.x + 4 * t.s + sway, t.y - 8 * t.s);
    ctx.stroke();
  }

  // Pebbles and flowers.
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (const pb of w.pebbles) {
    if (pb.x < camX - 10 || pb.x > camX + VIEW_W + 10 || pb.y < camY - 10 || pb.y > camY + VIEW_H + 10) continue;
    ctx.beginPath(); ctx.arc(pb.x, pb.y, pb.r, 0, 6.29); ctx.fill();
  }
  for (const f of w.flowers) {
    if (f.x < camX - 10 || f.x > camX + VIEW_W + 10 || f.y < camY - 10 || f.y > camY + VIEW_H + 10) continue;
    ctx.fillStyle = f.c;
    ctx.beginPath(); ctx.arc(f.x, f.y, 2.4, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#f7e08a';
    ctx.beginPath(); ctx.arc(f.x, f.y, 1, 0, 6.29); ctx.fill();
  }

  // World border: dense treeline so the edge reads as forest.
  ctx.strokeStyle = 'rgba(20,40,18,0.9)';
  ctx.lineWidth = 26;
  ctx.strokeRect(10, 10, WORLD_W - 20, WORLD_H - 20);
}

function drawPond(ctx, G) {
  const p = G.world.pond;
  const shimmer = Math.sin(G.time * 1.3) * 4;
  ctx.fillStyle = '#3f7fae';
  ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, 6.29); ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.beginPath(); ctx.ellipse(p.x - p.rx * 0.2, p.y - p.ry * 0.25 + shimmer * 0.3, p.rx * 0.55, p.ry * 0.4, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = '#2c5f86';
  ctx.lineWidth = 5;
  ctx.beginPath(); ctx.ellipse(p.x, p.y, p.rx, p.ry, 0, 0, 6.29); ctx.stroke();
}

// ---------------------------------------------------------------- nodes

function drawNode(ctx, G, n) {
  const t = G.time;
  const shake = n.shake > 0 ? Math.sin(t * 60) * n.shake * 3 : 0;
  const x = n.x + shake, y = n.y;
  const depleted = n.amount <= 0;
  const regrowK = n.amount < n.max ? n.amount / n.max : 1;

  if (n.kind === 'tree') {
    const s = n.size;
    // shadow
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(x, y + 4, 22 * s, 8 * s, 0, 0, 6.29); ctx.fill();
    // trunk
    ctx.fillStyle = '#5d4037';
    ctx.fillRect(x - 4 * s, y - 26 * s, 8 * s, 30 * s);
    // three pine tiers
    const sway = Math.sin(t * 1.4 + n.phase) * 2;
    const alpha = depleted ? 0.35 : 1;
    ctx.globalAlpha = alpha * (0.55 + 0.45 * regrowK);
    const tiers = [
      { w: 34, h: 26, dy: -34 },
      { w: 44, h: 30, dy: -52 },
      { w: 54, h: 34, dy: -72 },
    ];
    for (const tr of tiers) {
      ctx.fillStyle = tr.dy < -50 ? '#2e6b34' : '#3a7d3f';
      ctx.beginPath();
      ctx.moveTo(x - tr.w * s / 2 + sway, y + tr.dy * s);
      ctx.lineTo(x + sway, y + (tr.dy - tr.h) * s);
      ctx.lineTo(x + tr.w * s / 2 + sway, y + tr.dy * s);
      ctx.closePath(); ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (depleted) {
      ctx.fillStyle = '#7a5c3e';
      ctx.fillRect(x - 3 * s, y - 30 * s, 6 * s, 34 * s);
    }
  } else if (n.kind === 'stone') {
    const s = n.size;
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(x, y + 3, 20 * s, 7 * s, 0, 0, 6.29); ctx.fill();
    ctx.globalAlpha = depleted ? 0.4 : 1;
    ctx.fillStyle = '#8d949e';
    ctx.beginPath();
    ctx.moveTo(x - 18 * s, y + 2);
    ctx.lineTo(x - 10 * s, y - 16 * s);
    ctx.lineTo(x + 6 * s, y - 20 * s);
    ctx.lineTo(x + 18 * s, y - 8 * s);
    ctx.lineTo(x + 16 * s, y + 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#aab2bd';
    ctx.beginPath();
    ctx.moveTo(x - 10 * s, y - 16 * s);
    ctx.lineTo(x + 6 * s, y - 20 * s);
    ctx.lineTo(x + 12 * s, y - 8 * s);
    ctx.lineTo(x - 2 * s, y - 6 * s);
    ctx.closePath(); ctx.fill();
    ctx.globalAlpha = 1;
    // ore glints while it still has stone
    if (!depleted && Math.sin(t * 3 + n.phase) > 0.4) {
      ctx.fillStyle = '#e8f0ff';
      ctx.fillRect(x + 4 * s, y - 14 * s, 3, 3);
      ctx.fillRect(x - 6 * s, y - 8 * s, 2.5, 2.5);
    }
  } else {
    // berry bush
    const s = n.size;
    ctx.fillStyle = 'rgba(0,0,0,0.18)';
    ctx.beginPath(); ctx.ellipse(x, y + 3, 20 * s, 7 * s, 0, 0, 6.29); ctx.fill();
    ctx.globalAlpha = depleted ? 0.45 : 1;
    ctx.fillStyle = '#2f6b2f';
    ctx.beginPath(); ctx.arc(x, y - 8 * s, 16 * s, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#3d8140';
    ctx.beginPath(); ctx.arc(x - 8 * s, y - 12 * s, 11 * s, 0, 6.29); ctx.fill();
    ctx.beginPath(); ctx.arc(x + 8 * s, y - 11 * s, 10 * s, 0, 6.29); ctx.fill();
    // berries
    if (n.amount > 0) {
      ctx.fillStyle = '#d63031';
      const berries = n.amount * 3;
      for (let i = 0; i < berries; i++) {
        const a = n.phase + i * 2.1;
        ctx.beginPath();
        ctx.arc(x + Math.cos(a) * 12 * s, y - 8 * s + Math.sin(a) * 9 * s, 2.6, 0, 6.29);
        ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }
}

// ---------------------------------------------------------------- buildings

function drawBuilding(ctx, G, b) {
  const x = b.x, y = b.y;
  ctx.fillStyle = 'rgba(0,0,0,0.22)';
  ctx.beginPath(); ctx.ellipse(x, y + b.h / 2 - 2, b.w * 0.55, b.h * 0.22, 0, 0, 6.29); ctx.fill();

  if (b.type === 'campfire') {
    // stone ring
    ctx.fillStyle = '#7d8794';
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2;
      ctx.beginPath();
      ctx.arc(x + Math.cos(a) * 20, y + Math.sin(a) * 12, 5, 0, 6.29);
      ctx.fill();
    }
    // logs
    ctx.strokeStyle = '#6d4c2f';
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(x - 12, y + 4); ctx.lineTo(x + 12, y - 4);
    ctx.moveTo(x - 12, y - 4); ctx.lineTo(x + 12, y + 4);
    ctx.stroke();
    // flame: layered teardrops, animated
    const fl = 1 + Math.sin(G.time * 9 + b.phase) * 0.15 + Math.sin(G.time * 23) * 0.08;
    const glow = ctx.createRadialGradient(x, y - 8, 4, x, y - 8, 60 * fl);
    glow.addColorStop(0, 'rgba(255,190,80,0.85)');
    glow.addColorStop(0.5, 'rgba(255,120,40,0.35)');
    glow.addColorStop(1, 'rgba(255,120,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(x, y - 8, 60 * fl, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.moveTo(x - 8, y + 2);
    ctx.quadraticCurveTo(x - 10, y - 18 * fl, x, y - 26 * fl);
    ctx.quadraticCurveTo(x + 10, y - 18 * fl, x + 8, y + 2);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath();
    ctx.moveTo(x - 4, y + 1);
    ctx.quadraticCurveTo(x - 5, y - 12 * fl, x, y - 17 * fl);
    ctx.quadraticCurveTo(x + 5, y - 12 * fl, x + 4, y + 1);
    ctx.closePath(); ctx.fill();
  } else if (b.type === 'wall') {
    ctx.fillStyle = '#8a5a33';
    ctx.fillRect(x - b.w / 2, y - b.h / 2, b.w, b.h);
    ctx.fillStyle = '#a06a3d';
    ctx.fillRect(x - b.w / 2 + 3, y - b.h / 2 + 3, b.w - 6, b.h / 2 - 6);
    ctx.strokeStyle = '#5f3d20';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - b.w / 2, y - b.h / 2, b.w, b.h);
    // plank lines
    ctx.beginPath();
    ctx.moveTo(x - b.w / 2 + b.w / 3, y - b.h / 2);
    ctx.lineTo(x - b.w / 2 + b.w / 3, y + b.h / 2);
    ctx.moveTo(x - b.w / 2 + (2 * b.w) / 3, y - b.h / 2);
    ctx.lineTo(x - b.w / 2 + (2 * b.w) / 3, y + b.h / 2);
    ctx.stroke();
  } else {
    // workbench: top plank on legs
    ctx.fillStyle = '#7a4e2a';
    ctx.fillRect(x - b.w / 2, y - b.h / 2, 6, b.h);
    ctx.fillRect(x + b.w / 2 - 6, y - b.h / 2, 6, b.h);
    ctx.fillStyle = '#a06a3d';
    ctx.fillRect(x - b.w / 2 - 4, y - b.h / 2 - 6, b.w + 8, 14);
    ctx.strokeStyle = '#5f3d20';
    ctx.lineWidth = 2;
    ctx.strokeRect(x - b.w / 2 - 4, y - b.h / 2 - 6, b.w + 8, 14);
    // little tools on top
    ctx.fillStyle = '#c8ccd4';
    ctx.fillRect(x - 8, y - b.h / 2 - 14, 16, 4);
    ctx.fillStyle = '#8d949e';
    ctx.beginPath(); ctx.arc(x + 14, y - b.h / 2 - 10, 4, 0, 6.29); ctx.fill();
  }
}

function drawBuildGhost(ctx, G) {
  const m = G.buildMode;
  if (!m) return;
  const def = G._buildDef;
  const w = def.w, h = def.h;
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = m.valid ? 'rgba(80,220,110,0.5)' : 'rgba(230,70,70,0.5)';
  ctx.fillRect(m.x - w / 2, m.y - h / 2, w, h);
  ctx.globalAlpha = 0.9;
  ctx.strokeStyle = m.valid ? '#4ade80' : '#f87171';
  ctx.lineWidth = 2;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(m.x - w / 2, m.y - h / 2, w, h);
  ctx.setLineDash([]);
  ctx.globalAlpha = 1;
}

// ---------------------------------------------------------------- actors

function drawPlayer(ctx, G) {
  const p = G.player;
  const t = G.time;
  const x = p.x, y = p.y;
  const swing = p.swing;
  const swingK = swing ? swing.t / swing.dur : 0;
  const walk = p.moving ? Math.sin(p.walkPhase) * 3 : 0;

  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y + 12, 13, 5, 0, 0, 6.29); ctx.fill();

  // legs
  ctx.fillStyle = '#4a3626';
  ctx.fillRect(x - 6, y + 2 + walk * 0.4, 5, 10 - walk * 0.4);
  ctx.fillRect(x + 1, y + 2 - walk * 0.4, 5, 10 + walk * 0.4);

  // cloak: rounded triangle, hooded settler
  ctx.fillStyle = p.hurtCd > 0 && Math.sin(t * 40) > 0 ? '#c96a5a' : '#7a4a2b';
  ctx.beginPath();
  ctx.moveTo(x - 11, y + 12);
  ctx.quadraticCurveTo(x - 12, y - 8, x, y - 16);
  ctx.quadraticCurveTo(x + 12, y - 8, x + 11, y + 12);
  ctx.closePath(); ctx.fill();
  // cloak shading
  ctx.fillStyle = 'rgba(0,0,0,0.15)';
  ctx.beginPath();
  ctx.moveTo(x, y - 16);
  ctx.quadraticCurveTo(x + 12, y - 8, x + 11, y + 12);
  ctx.lineTo(x + 2, y + 12);
  ctx.quadraticCurveTo(x + 6, y - 6, x, y - 14);
  ctx.closePath(); ctx.fill();

  // head + hood
  ctx.fillStyle = '#e8b98a';
  ctx.beginPath(); ctx.arc(x, y - 20, 7.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#5d3d22';
  ctx.beginPath();
  ctx.arc(x, y - 21, 8.5, Math.PI * 0.95, Math.PI * 2.05);
  ctx.fill();
  // eyes
  ctx.fillStyle = '#2b1d12';
  ctx.fillRect(x + p.dir * 3 - 1, y - 21, 2, 2);
  ctx.fillRect(x + p.dir * 3 + 2, y - 21, 2, 2);

  // axe arm: rotates through the swing
  const hasSwing = !!swing;
  const armA = hasSwing
    ? -2.2 + swingK * 2.8
    : (p.moving ? Math.sin(p.walkPhase) * 0.3 : 0.5);
  const hx = x + Math.cos(armA) * 16 * p.dir;
  const hy = y - 6 + Math.sin(armA) * 16;
  ctx.strokeStyle = '#e8b98a';
  ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(x + p.dir * 4, y - 8); ctx.lineTo(hx, hy); ctx.stroke();
  // axe
  ctx.save();
  ctx.translate(hx, hy);
  ctx.rotate(armA * 0.4 * p.dir);
  ctx.strokeStyle = '#7a4a2b';
  ctx.lineWidth = 3.5;
  ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(12 * p.dir, -2); ctx.stroke();
  ctx.fillStyle = '#b9c2cc';
  ctx.beginPath();
  ctx.moveTo(10 * p.dir, -6); ctx.lineTo(17 * p.dir, -2); ctx.lineTo(15 * p.dir, 4); ctx.lineTo(9 * p.dir, 1);
  ctx.closePath(); ctx.fill();
  ctx.restore();

  // torch in the off hand
  if (p.hasTorch && p.torchLit) {
    const tx = x - p.dir * 10, ty = y - 12;
    ctx.strokeStyle = '#6d4c2f';
    ctx.lineWidth = 3;
    ctx.beginPath(); ctx.moveTo(tx, ty + 8); ctx.lineTo(tx, ty - 4); ctx.stroke();
    const fl = 1 + Math.sin(t * 11 + x) * 0.2;
    ctx.fillStyle = '#ff9d2e';
    ctx.beginPath();
    ctx.moveTo(tx - 3, ty - 4); ctx.quadraticCurveTo(tx - 4, ty - 12 * fl, tx, ty - 15 * fl);
    ctx.quadraticCurveTo(tx + 4, ty - 12 * fl, tx + 3, ty - 4);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffe08a';
    ctx.beginPath(); ctx.arc(tx, ty - 8 * fl, 2.4 * fl, 0, 6.29); ctx.fill();
  }

  // interact hint ring
  const hint = G._hint;
  if (hint) {
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.setLineDash([4, 4]);
    ctx.lineWidth = 1.5;
    ctx.beginPath(); ctx.arc(x, y + 4, 20 + Math.sin(t * 4) * 2, 0, 6.29); ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawWolf(ctx, G, w) {
  const t = G.time;
  const x = w.x, y = w.y;
  const flash = w.flash > 0;
  const bodyC = flash ? '#e8f0ff' : (w.state === 'flee' ? '#6d7a8a' : '#5d6b7d');
  const darkC = flash ? '#b9c8e0' : '#45536a';
  const bob = Math.sin(w.phase) * 2;

  ctx.fillStyle = 'rgba(0,0,0,0.25)';
  ctx.beginPath(); ctx.ellipse(x, y + 8, 16, 5, 0, 0, 6.29); ctx.fill();

  // legs
  ctx.strokeStyle = darkC;
  ctx.lineWidth = 3.5;
  const lp = Math.sin(w.phase) * 4;
  ctx.beginPath();
  ctx.moveTo(x - 8, y + 2); ctx.lineTo(x - 8 + lp * 0.4, y + 10);
  ctx.moveTo(x - 2, y + 3); ctx.lineTo(x - 2 - lp * 0.4, y + 11);
  ctx.moveTo(x + 6, y + 2); ctx.lineTo(x + 6 - lp * 0.4, y + 10);
  ctx.moveTo(x + 11, y + 1); ctx.lineTo(x + 11 + lp * 0.4, y + 9);
  ctx.stroke();

  // body
  ctx.fillStyle = bodyC;
  ctx.beginPath(); ctx.ellipse(x, y - 2 + bob * 0.3, 17, 9, 0, 0, 6.29); ctx.fill();
  // head toward movement/player
  const p = G.player;
  const ang = Math.atan2(p.y - w.y, p.x - w.x);
  const hx = x + Math.cos(ang) * 16;
  const hy = y - 2 + Math.sin(ang) * 8 + bob * 0.3;
  ctx.fillStyle = bodyC;
  ctx.beginPath(); ctx.arc(hx, hy - 3, 8, 0, 6.29); ctx.fill();
  // snout + ears
  ctx.beginPath();
  ctx.moveTo(hx + Math.cos(ang) * 6, hy - 3 + Math.sin(ang) * 6);
  ctx.lineTo(hx + Math.cos(ang) * 13, hy - 3 + Math.sin(ang) * 13);
  ctx.lineTo(hx + Math.cos(ang) * 7, hy - 3 + Math.sin(ang) * 10);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = darkC;
  ctx.beginPath();
  ctx.moveTo(hx - 4, hy - 9); ctx.lineTo(hx - 1, hy - 15); ctx.lineTo(hx + 3, hy - 9); ctx.closePath(); ctx.fill();
  ctx.beginPath();
  ctx.moveTo(hx + 2, hy - 10); ctx.lineTo(hx + 6, hy - 15); ctx.lineTo(hx + 8, hy - 8); ctx.closePath(); ctx.fill();
  // eyes — red at night
  const night = G._night;
  ctx.fillStyle = night ? '#ff4d4d' : '#f1c40f';
  ctx.beginPath(); ctx.arc(hx + Math.cos(ang + 0.5) * 4, hy - 5 + Math.sin(ang + 0.5) * 4, 1.8, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(hx + Math.cos(ang - 0.5) * 4, hy - 5 + Math.sin(ang - 0.5) * 4, 1.8, 0, 6.29); ctx.fill();
  // tail
  ctx.strokeStyle = darkC;
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(x - Math.cos(ang) * 15, y - 4 - Math.sin(ang) * 8 + bob * 0.3);
  ctx.quadraticCurveTo(x - Math.cos(ang) * 24, y - 12 + bob, x - Math.cos(ang) * 26, y - 6 + bob);
  ctx.stroke();
}

// ---------------------------------------------------------------- night grade

function drawNightGrade(ctx, G, night, glow) {
  // Warm dusk/dawn wash over the whole scene.
  if (glow > 0.02) {
    ctx.fillStyle = `rgba(255,140,50,${0.16 * glow})`;
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
  }

  if (night <= 0.01) return;

  // Darkness layer on an offscreen so lights can punch holes in it.
  if (!G._darkCanvas) {
    G._darkCanvas = document.createElement('canvas');
    G._darkCanvas.width = VIEW_W; G._darkCanvas.height = VIEW_H;
    G._darkCtx = G._darkCanvas.getContext('2d');
  }
  const dctx = G._darkCtx;
  dctx.globalCompositeOperation = 'source-over';
  dctx.clearRect(0, 0, VIEW_W, VIEW_H);
  dctx.fillStyle = `rgba(8,12,34,${0.82 * night})`;
  dctx.fillRect(0, 0, VIEW_W, VIEW_H);

  // Carve light holes.
  dctx.globalCompositeOperation = 'destination-out';
  const camX = G.cam.x, camY = G.cam.y;
  for (const L of lightSources(G)) {
    const sx = L.x - camX, sy = L.y - camY;
    const r = L.r * (L.kind === 'torch' ? 0.8 : 1);
    const g = dctx.createRadialGradient(sx, sy, r * 0.15, sx, sy, r);
    g.addColorStop(0, `rgba(0,0,0,${0.95 * night})`);
    g.addColorStop(0.6, `rgba(0,0,0,${0.55 * night})`);
    g.addColorStop(1, 'rgba(0,0,0,0)');
    dctx.fillStyle = g;
    dctx.beginPath(); dctx.arc(sx, sy, r, 0, 6.29); dctx.fill();
  }
  // A faint personal glow so the player is never fully lost.
  const px = G.player.x - camX, py = G.player.y - camY;
  const pg = dctx.createRadialGradient(px, py, 10, px, py, 130);
  pg.addColorStop(0, `rgba(0,0,0,${0.5 * night})`);
  pg.addColorStop(1, 'rgba(0,0,0,0)');
  dctx.fillStyle = pg;
  dctx.beginPath(); dctx.arc(px, py, 130, 0, 6.29); dctx.fill();

  ctx.drawImage(G._darkCanvas, 0, 0);

  // Warm additive glow around fires so they read as light sources.
  ctx.globalCompositeOperation = 'lighter';
  for (const L of lightSources(G)) {
    if (L.kind !== 'fire' && L.kind !== 'torch') continue;
    const sx = L.x - camX, sy = L.y - camY;
    const r = L.r * 0.7;
    const g = ctx.createRadialGradient(sx, sy, 4, sx, sy, r);
    g.addColorStop(0, 'rgba(255,170,70,0.28)');
    g.addColorStop(1, 'rgba(255,170,70,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(sx, sy, r, 0, 6.29); ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}
