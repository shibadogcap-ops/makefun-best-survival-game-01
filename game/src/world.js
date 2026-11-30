// World generation: a pine valley with harvestable trees, stones, berry
// bushes, grass tufts, boulders and one pond. Everything is placed from the
// seed, so ?seed=N always builds the same valley.

import { WORLD_W, WORLD_H, TREE_WOOD, STONE_AMOUNT, BUSH_BERRIES, NODE_REGROW_SECONDS } from './config.js';
import { mulberry32, hashSeed, randRange } from './rng.js';

const SPACING = {
  tree: 52, stone: 60, bush: 70, tuft: 26, rock: 90,
};

export function genWorld(seed) {
  const rng = mulberry32(hashSeed(`world:${seed}`));
  const world = {
    w: WORLD_W, h: WORLD_H,
    spawn: { x: WORLD_W / 2, y: WORLD_H / 2 },
    pond: null,
    nodes: [],      // {kind:'tree'|'stone'|'bush', x, y, amount, max, r, phase, regrow}
    tufts: [],      // decorative grass {x,y,s,phase}
    pebbles: [],    // decorative stones {x,y,r}
    flowers: [],    // {x,y,c}
  };

  // One pond, kept clear of the spawn clearing.
  for (let tries = 0; tries < 60; tries++) {
    const px = randRange(rng, 350, WORLD_W - 350);
    const py = randRange(rng, 350, WORLD_H - 350);
    if (Math.hypot(px - world.spawn.x, py - world.spawn.y) < 560) continue;
    world.pond = { x: px, y: py, rx: randRange(rng, 130, 190), ry: randRange(rng, 90, 130) };
    break;
  }
  if (!world.pond) world.pond = { x: 400, y: 400, rx: 150, ry: 110 };

  const inPond = (x, y, pad) => {
    const p = world.pond;
    const nx = (x - p.x) / (p.rx + pad), ny = (y - p.y) / (p.ry + pad);
    return nx * nx + ny * ny < 1;
  };
  const nearSpawn = (x, y, r) => Math.hypot(x - world.spawn.x, y - world.spawn.y) < r;
  const placed = [];

  function scatter(kind, count, minR, maxR, padFromOthers, cb) {
    const sp = SPACING[kind];
    let guard = 0;
    while (count > 0 && guard++ < count * 40) {
      const x = randRange(rng, 60, WORLD_W - 60);
      const y = randRange(rng, 60, WORLD_H - 60);
      if (inPond(x, y, padFromOthers + 20)) continue;
      if (nearSpawn(x, y, minR)) continue;
      let ok = true;
      for (const q of placed) {
        if (Math.hypot(q.x - x, q.y - y) < (q.sp + sp) * padFromOthers) { ok = false; break; }
      }
      if (!ok) continue;
      const item = cb(x, y);
      placed.push({ x, y, sp });
      world.nodes.push(item);
      count--;
    }
  }

  scatter('tree', 64, 200, 320, 0.9, (x, y) => ({
    kind: 'tree', x, y, amount: TREE_WOOD, max: TREE_WOOD,
    r: 26, phase: rng() * Math.PI * 2, regrow: 0, shake: 0,
    size: randRange(rng, 0.85, 1.25),
  }));
  scatter('stone', 30, 240, 380, 0.9, (x, y) => ({
    kind: 'stone', x, y, amount: STONE_AMOUNT, max: STONE_AMOUNT,
    r: 24, phase: rng() * Math.PI * 2, regrow: 0, shake: 0,
    size: randRange(rng, 0.8, 1.2),
  }));
  scatter('bush', 26, 260, 400, 0.9, (x, y) => ({
    kind: 'bush', x, y, amount: BUSH_BERRIES, max: BUSH_BERRIES,
    r: 26, phase: rng() * Math.PI * 2, regrow: 0, shake: 0,
    size: randRange(rng, 0.85, 1.2),
  }));

  // Decorative grass and pebbles fill the rest of the valley floor.
  for (let i = 0; i < 420; i++) {
    const x = randRange(rng, 30, WORLD_W - 30);
    const y = randRange(rng, 30, WORLD_H - 30);
    if (inPond(x, y, 10)) continue;
    world.tufts.push({ x, y, s: randRange(rng, 0.7, 1.3), phase: rng() * 6.28 });
  }
  for (let i = 0; i < 90; i++) {
    const x = randRange(rng, 30, WORLD_W - 30);
    const y = randRange(rng, 30, WORLD_H - 30);
    if (inPond(x, y, 5)) continue;
    world.pebbles.push({ x, y, r: randRange(rng, 2, 5) });
  }
  const flowerCols = ['#e8b4c8', '#f2e394', '#ffffff', '#c9a7eb'];
  for (let i = 0; i < 70; i++) {
    const x = randRange(rng, 40, WORLD_W - 40);
    const y = randRange(rng, 40, WORLD_H - 40);
    if (inPond(x, y, 8)) continue;
    world.flowers.push({ x, y, c: flowerCols[Math.floor(rng() * flowerCols.length)] });
  }

  return world;
}

// Advance node regrowth. Called once per frame from the main update.
export function updateWorld(world, dt) {
  for (const n of world.nodes) {
    if (n.amount < n.max) {
      n.regrow += dt;
      if (n.regrow >= NODE_REGROW_SECONDS) {
        n.amount++;
        n.regrow = 0;
      }
    }
    if (n.shake > 0) n.shake = Math.max(0, n.shake - dt * 4);
  }
}

// Nearest harvestable node within range of (x, y). Returns null when bare.
export function nearestNode(world, x, y, range) {
  let best = null, bd = Infinity;
  for (const n of world.nodes) {
    if (n.amount <= 0) continue;
    const dx = n.x - x, dy = n.y - y;
    const d = Math.hypot(dx, dy) - n.r * 0.5;
    if (d < range && d < bd) { bd = d; best = n; }
  }
  return best;
}

export function nodeYield(kind) {
  return kind === 'tree' ? 'wood' : kind === 'stone' ? 'stone' : 'berries';
}

// Is a circle at (x,y) with radius r blocked by water or world edge?
export function placementBlocked(world, x, y, r) {
  if (x < 40 || y < 40 || x > world.w - 40 || y > world.h - 40) return true;
  const p = world.pond;
  const nx = (x - p.x) / (p.rx + r + 14), ny = (y - p.y) / (p.ry + r + 14);
  if (nx * nx + ny * ny < 1) return true;
  return false;
}

export function distToPond(world, x, y) {
  const p = world.pond;
  const nx = (x - p.x) / (p.rx + 30), ny = (y - p.y) / (p.ry + 30);
  return nx * nx + ny * ny;
}
