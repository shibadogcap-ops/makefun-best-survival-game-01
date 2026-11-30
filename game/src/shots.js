// Deterministic screenshot staging. ?shot=<name>&seed=N builds a fresh world
// and plays it forward with a small autopilot — teleporting to nodes, running
// the real gather/craft/build code — then freezes on the composed frame.
// The grader captures the canvas; nothing here draws the screenshot itself.

import { tryInteract, currentTarget } from './gather.js';
import { craft } from './craft.js';
import { selectBuildable, updateBuildMode, tryPlace, canPlace } from './build.js';
import { BUILDABLES, VIEW_W, VIEW_H, WORLD_W, WORLD_H, GATHER_RANGE } from './config.js';
import { createWolf } from './enemies.js';
import { dist } from './rng.js';
import { placementBlocked } from './world.js';

const DT = 1 / 60;

function sim(g, step, seconds, each) {
  const n = Math.max(1, Math.round(seconds / DT));
  for (let i = 0; i < n; i++) {
    if (each) each(g, i);
    step(g, DT);
  }
}

function nodeOf(g, kind, fromX, fromY) {
  let best = null, bd = Infinity;
  for (const n of g.world.nodes) {
    if (n.kind !== kind || n.amount <= 0) continue;
    const d = dist(n.x, n.y, fromX, fromY);
    if (d < bd) { bd = d; best = n; }
  }
  return best;
}

const KIND_INV = { tree: 'wood', stone: 'stone', bush: 'berries' };

// Stand next to a node and swing at it until `want` more of its yield is held
// or the node runs dry. Uses the real interact pipeline.
function gatherFrom(g, step, kind, want) {
  const invKey = KIND_INV[kind];
  const start = g.player.inv[invKey];
  let guard = 0;
  while (g.player.inv[invKey] - start < want && guard++ < 600) {
    // Catch our breath when the swing arm gets tired.
    if (g.player.stamina < 30) { sim(g, step, 1.6); continue; }
    const n = nodeOf(g, kind, g.player.x, g.player.y);
    if (!n) break;
    // Stand to the node's left, inside gather range.
    g.player.x = n.x - n.r - 30;
    g.player.y = n.y + 8;
    g.player.dir = 1;
    const t = currentTarget(g);
    // Only swing when the node in reach is the kind we came for.
    if (!g.player.swing && t && t.kind === 'node' && t.ref.kind === kind) tryInteract(g);
    step(g, DT);
  }
}

function teleport(g, x, y) {
  g.player.x = x; g.player.y = y;
  g.player.vx = 0; g.player.vy = 0;
}

// Find a legal spot for a building near (cx, cy); nudges until canPlace agrees.
function spotFor(g, type, cx, cy) {
  const def = BUILDABLES[type];
  const tries = [
    [cx, cy], [cx + 60, cy], [cx - 60, cy], [cx, cy + 60], [cx, cy - 60],
    [cx + 90, cy + 40], [cx - 90, cy - 40], [cx + 40, cy + 90], [cx - 40, cy - 90],
    [cx + 130, cy], [cx, cy + 130], [cx - 130, cy], [cx, cy - 130],
  ];
  for (const [x, y] of tries) {
    if (canPlace(g, type, x, y).ok) return { x, y };
  }
  return null;
}

function placeBuilding(g, type, x, y) {
  // Stand clear so the "too close to you" rule doesn't fire.
  teleport(g, x, y - 160);
  selectBuildable(g, type);
  updateBuildMode(g, x, y);
  tryPlace(g);
}

function stageDay(g, step) {
  g.clock.day = 1; g.clock.hour = 9.2; g.clock.prevHour = 9.2;
  gatherFrom(g, step, 'tree', 3);
  sim(g, step, 0.8);
}

function ensureSupplies(g, step) {
  // Wood for campfire + workbench + 3 walls = 23; stone = 5; plus a torch.
  gatherFrom(g, step, 'tree', Math.max(0, 26 - g.player.inv.wood));
  gatherFrom(g, step, 'stone', Math.max(0, 6 - g.player.inv.stone));
  gatherFrom(g, step, 'bush', Math.max(0, 4 - g.player.inv.berries));
}

function buildCamp(g, step) {
  const s = g.world.spawn;
  const fire = spotFor(g, 'campfire', s.x + 150, s.y - 40);
  if (!fire) return null;
  placeBuilding(g, 'campfire', fire.x, fire.y);
  // Walls in a loose ring around the fire.
  const ring = [
    [70, 0], [-70, 0], [0, 70], [0, -70],
    [50, 50], [-50, 50], [50, -50], [-50, -50],
  ];
  let placed = 0;
  for (const [dx, dy] of ring) {
    if (placed >= 3) break;
    const spot = spotFor(g, 'wall', fire.x + dx, fire.y + dy);
    if (spot) { placeBuilding(g, 'wall', spot.x, spot.y); placed++; }
  }
  const bench = spotFor(g, 'workbench', fire.x, fire.y - 130);
  if (bench) placeBuilding(g, 'workbench', bench.x, bench.y);
  // Step back beside the fire, torch in hand.
  teleport(g, fire.x - 60, fire.y + 30);
  g.player.dir = 1;
  if (!g.player.hasTorch) craft(g, 'torch');
  return fire;
}

function stageBuild(g, step) {
  ensureSupplies(g, step);
  const fire = buildCamp(g, step);
  // Stock the pack a little more for the HUD.
  gatherFrom(g, step, 'tree', 4);
  gatherFrom(g, step, 'stone', 3);
  gatherFrom(g, step, 'bush', Math.max(0, 6 - g.player.inv.berries));
  if (fire) teleport(g, fire.x - 90, fire.y + 55);
  // Set the clock last so the long gathering sim doesn't burn the day.
  g.clock.day = 2; g.clock.hour = 12.5; g.clock.prevHour = 12.4;
  sim(g, step, 1.2);
}

function stageNight(g, step) {
  ensureSupplies(g, step);
  const fire = buildCamp(g, step);
  if (!fire) return;
  // Stand beside the fire (clear of the flame glow and the wall ring) so the
  // settler, the fire and the closing wolves are all readable in frame.
  teleport(g, fire.x - 90, fire.y + 55);
  g.player.hp = 74; g.player.hunger = 58;
  // Set the clock last, then let the wolves close in.
  g.clock.day = 2; g.clock.hour = 23.0; g.clock.prevHour = 22.9;
  // Wolves closing in from the treeline.
  const spots = [
    [fire.x - 240, fire.y - 140], [fire.x + 230, fire.y - 160],
    [fire.x + 40, fire.y - 260], [fire.x - 200, fire.y + 220],
  ];
  const n = Math.min(3, 2 + (g.clock.day - 1));
  for (let i = 0; i < n; i++) {
    const [x, y] = spots[i % spots.length];
    g.enemies.push(createWolf(x, y, g.rng));
  }
  sim(g, step, 2.6);
}

// The craft panel is a fixed screen-space rect (360,132)-(920,396) at
// 1280x800. The camera centres on the player, so the only way to stand fully
// clear of it is near a world edge where the camera clamp lets the player
// render off-centre. Park beside a berry bush in the lower-left valley so the
// settler, the open panel, the HUD and the "pick bush" prompt all read at once.
const CRAFT_PANEL = { x: 360, y: 132, w: 560, h: 264 };

function screenOf(x, y) {
  const camX = Math.max(0, Math.min(WORLD_W - VIEW_W, x - VIEW_W / 2));
  const camY = Math.max(0, Math.min(WORLD_H - VIEW_H, y - VIEW_H / 2));
  return { x: x - camX, y: y - camY };
}

function parkForCraftShot(g) {
  const p = g.player;
  // Player sprite spans roughly sy-38 (head) to sy+12 (feet shadow).
  const clearOfPanel = (sx, sy) =>
    sy + 12 < CRAFT_PANEL.y || sy - 38 > CRAFT_PANEL.y + CRAFT_PANEL.h ||
    sx + 18 < CRAFT_PANEL.x || sx - 18 > CRAFT_PANEL.x + CRAFT_PANEL.w;
  const belowPanel = (sx, sy) =>
    sy - 38 > CRAFT_PANEL.y + CRAFT_PANEL.h && sx + 18 < CRAFT_PANEL.x + CRAFT_PANEL.w;

  let best = null, bestScore = Infinity;
  for (const n of g.world.nodes) {
    if (n.kind !== 'bush' || n.amount <= 0) continue;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const x = n.x + Math.cos(a) * (n.r + 34);
      const y = n.y + Math.sin(a) * (n.r + 34);
      if (x < 46 || y < 46 || x > WORLD_W - 46 || y > WORLD_H - 46) continue;
      if (placementBlocked(g.world, x, y, 20)) continue;
      // Must stay inside gather range of this bush for the pick prompt.
      if (dist(x, y, n.x, n.y) - n.r * 0.5 >= GATHER_RANGE) continue;
      const s = screenOf(x, y);
      if (!clearOfPanel(s.x, s.y)) continue;
      // Prefer below the panel, left of centre, around y=520-600.
      const score = (belowPanel(s.x, s.y) ? 0 : 1000) +
        Math.abs(s.y - 560) + Math.abs(s.x - 260) + dist(x, y, p.x, p.y) * 0.05;
      if (score < bestScore) { bestScore = score; best = { x, y }; }
    }
  }
  if (best) teleport(g, best.x, best.y);
  else teleport(g, 300, 1560); // corner fallback: still renders below the panel
  p.dir = 1;
}

function stageCraft(g, step) {
  gatherFrom(g, step, 'tree', 5);
  gatherFrom(g, step, 'stone', 4);
  gatherFrom(g, step, 'bush', 5);
  if (g.player.inv.berries >= 2) craft(g, 'cooked');
  if (g.player.inv.berries >= 2) craft(g, 'bandage');
  g.clock.day = 3; g.clock.hour = 6.8; g.clock.prevHour = 6.7;
  sim(g, step, 0.5);
  g.craftOpen = true;
  g.buildMenuOpen = false;
  g.buildMode = null;
  parkForCraftShot(g);
}

export function stageShot(g, name, step) {
  g.state = 'play';
  g.frozen = false;
  g.toasts = [];
  if (name === 'day') stageDay(g, step);
  else if (name === 'build') stageBuild(g, step);
  else if (name === 'night') stageNight(g, step);
  else if (name === 'craft') stageCraft(g, step);
  else stageDay(g, step);
  g.frozen = true;
}
