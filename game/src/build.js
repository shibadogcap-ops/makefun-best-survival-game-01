// Build mode: pick a structure from the B menu, a ghost follows the mouse,
// green when the spot is legal, red when it is not. Left click places it.

import { BUILDABLES, WORLD_W, WORLD_H, LIGHT_TORCH_RADIUS, LIGHT_FIRE_RADIUS } from './config.js';
import { placementBlocked } from './world.js';
import { canAfford, payCost } from './craft.js';
import { dist } from './rng.js';

// G.buildMode = null | { type, x, y, valid, reason }

export function openBuildMenu(G) {
  G.buildMenuOpen = !G.buildMenuOpen;
  if (G.buildMenuOpen) G.craftOpen = false;
  G.audio.ui();
}

export function selectBuildable(G, type) {
  if (!BUILDABLES[type]) return;
  G.buildMode = { type, x: 0, y: 0, valid: false, reason: '' };
  G.buildMenuOpen = false;
  G.audio.ui();
}

export function cancelBuild(G) {
  G.buildMode = null;
  G.audio.ui();
}

// Called every frame while a ghost is active; mouse pos is world coords.
export function updateBuildMode(G, wx, wy) {
  const m = G.buildMode;
  if (!m) return;
  const def = BUILDABLES[m.type];
  // Snap to a loose grid so walls line up nicely.
  m.x = Math.round(wx / 24) * 24;
  m.y = Math.round(wy / 24) * 24;
  const check = canPlace(G, m.type, m.x, m.y);
  m.valid = check.ok;
  m.reason = check.ok ? '' : check.reason;
}

export function canPlace(G, type, x, y) {
  const def = BUILDABLES[type];
  const hw = def.w / 2, hh = def.h / 2;
  if (x - hw < 30 || y - hh < 30 || x + hw > WORLD_W - 30 || y + hh > WORLD_H - 30) {
    return { ok: false, reason: 'Too close to the valley edge' };
  }
  if (placementBlocked(G.world, x, y, Math.max(hw, hh) * 0.7)) {
    return { ok: false, reason: 'In the pond' };
  }
  const p = G.player;
  if (Math.hypot(x - p.x, y - p.y) < 46) {
    return { ok: false, reason: 'Too close to you' };
  }
  // Not on top of harvest nodes or other buildings.
  for (const n of G.world.nodes) {
    if (dist(x, y, n.x, n.y) < n.r + Math.max(hw, hh) * 0.7) {
      return { ok: false, reason: 'Blocked by a resource' };
    }
  }
  for (const b of G.buildings) {
    if (Math.abs(x - b.x) < (b.w + def.w) / 2 - 6 && Math.abs(y - b.y) < (b.h + def.h) / 2 - 6) {
      return { ok: false, reason: 'Overlaps a building' };
    }
  }
  if (!canAfford(p.inv, def.cost)) {
    const miss = Object.entries(def.cost)
      .filter(([k, v]) => (p.inv[k] || 0) < v)
      .map(([k, v]) => `${v - (p.inv[k] || 0)} ${k}`)
      .join(', ');
    return { ok: false, reason: `Need ${miss}` };
  }
  return { ok: true };
}

export function tryPlace(G) {
  const m = G.buildMode;
  if (!m) return false;
  const check = canPlace(G, m.type, m.x, m.y);
  if (!check.ok) {
    G.toast(check.reason);
    G.audio.ui();
    return false;
  }
  const def = BUILDABLES[m.type];
  payCost(G.player.inv, def.cost);
  G.buildings.push({
    type: m.type, x: m.x, y: m.y, w: def.w, h: def.h,
    phase: G.rng() * 6.28,
    heat: 1,
  });
  G.particles.burst(m.x, m.y, '#e67e22', 14, 150);
  G.audio.build();
  G.toast(`${def.name} built`);
  G.buildMode = null;
  return true;
}

// Wolves treat buildings as walls: they cannot path through them.
export function buildingBlocks(x, y, buildings, radius = 20) {
  for (const b of buildings) {
    const hw = b.w / 2 + radius * 0.4, hh = b.h / 2 + radius * 0.4;
    if (Math.abs(x - b.x) < hw && Math.abs(y - b.y) < hh) return b;
  }
  return null;
}

// All light sources: {x, y, radius, warmth}
export function lightSources(G) {
  const lights = [];
  for (const b of G.buildings) {
    if (b.type === 'campfire') lights.push({ x: b.x, y: b.y, r: LIGHT_FIRE_RADIUS, kind: 'fire' });
    else if (b.type === 'workbench') lights.push({ x: b.x, y: b.y, r: 60, kind: 'dim' });
  }
  const p = G.player;
  if (p.hasTorch && p.torchLit && !p.dead) {
    lights.push({ x: p.x, y: p.y - 10, r: LIGHT_TORCH_RADIUS, kind: 'torch', follow: true });
  }
  return lights;
}
