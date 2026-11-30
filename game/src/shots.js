// Deterministic screenshot staging. ?shot=<name>&seed=N builds a fresh world
// and plays it forward with a small autopilot — teleporting to nodes, running
// the real gather/craft/build code — then freezes on the composed frame.
// The grader captures the canvas; nothing here draws the screenshot itself.

import { tryInteract, currentTarget } from './gather.js';
import { craft } from './craft.js';
import { selectBuildable, updateBuildMode, tryPlace, canPlace } from './build.js';
import { BUILDABLES } from './config.js';
import { createWolf } from './enemies.js';
import { dist } from './rng.js';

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
