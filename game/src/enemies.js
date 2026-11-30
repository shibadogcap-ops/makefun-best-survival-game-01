// Wolves: they slip out at dusk from the valley's edge, hunt the settler
// through the night, and are driven off by firelight or cut down with the axe.
// Each night brings more of them.

import {
  WOLF_HP, WOLF_SPEED, WOLF_DAMAGE, WOLF_ATTACK_RANGE, WOLF_ATTACK_CD,
  WOLF_FIRST_NIGHT, WOLF_PER_DAY, WOLF_MAX, WOLF_AGGRO,
  WOLF_FIRE_SLOW, WOLF_TORCH_SLOW, WORLD_W, WORLD_H,
} from './config.js';
import { isNight } from './daynight.js';
import { damagePlayer } from './player.js';
import { buildingBlocks, lightSources } from './build.js';
import { dist } from './rng.js';

export function createWolf(x, y, rng) {
  return {
    x, y, hp: WOLF_HP, maxHp: WOLF_HP,
    speed: WOLF_SPEED * (0.9 + rng() * 0.25),
    state: 'stalk',       // stalk | chase | attack | flee
    atkCd: 0,
    flash: 0,
    phase: rng() * 6.28,
    dead: false,
    knockX: 0, knockY: 0,
    growlT: rng() * 4,
    fleeT: 0,
  };
}

export function nightWolfCount(G) {
  return Math.min(WOLF_MAX, WOLF_FIRST_NIGHT + (G.clock.day - 1) * WOLF_PER_DAY);
}

// Wolves appear just past dusk, streaming in from the treeline.
export function updateWolves(G, dt) {
  const night = isNight(G);
  const p = G.player;

  if (night && !p.dead) {
    const want = nightWolfCount(G);
    const alive = G.enemies.filter((w) => !w.dead).length;
    if (alive < want && G.rng() < dt * 0.7) {
      spawnWolf(G);
    }
  } else {
    // Dawn: survivors melt back into the treeline.
    for (const w of G.enemies) {
      if (!w.dead && w.state !== 'flee') { w.state = 'flee'; w.fleeT = 0; }
    }
  }

  const lights = lightSources(G);
  const fires = lights.filter((l) => l.kind === 'fire');
  const torches = lights.filter((l) => l.kind === 'torch');

  for (const w of G.enemies) {
    if (w.dead) continue;
    w.phase += dt * 8;
    if (w.flash > 0) w.flash -= dt;
    if (w.atkCd > 0) w.atkCd -= dt;
    if (w.knockX || w.knockY) {
      w.x += w.knockX * dt * 6; w.y += w.knockY * dt * 6;
      w.knockX *= 0.86; w.knockY *= 0.86;
      if (Math.abs(w.knockX) < 0.5) w.knockX = 0;
      if (Math.abs(w.knockY) < 0.5) w.knockY = 0;
    }

    const dp = dist(w.x, w.y, p.x, p.y);

    if (w.state === 'flee') {
      // Run for the map edge and despawn.
      const cx = WORLD_W / 2, cy = WORLD_H / 2;
      const a = Math.atan2(w.y - cy, w.x - cx) || 0;
      w.x += Math.cos(a) * w.speed * 1.4 * dt;
      w.y += Math.sin(a) * w.speed * 1.4 * dt;
      w.fleeT += dt;
      if (w.fleeT > 6 || w.x < 20 || w.y < 20 || w.x > WORLD_W - 20 || w.y > WORLD_H - 20) {
        w.dead = true;
      }
      continue;
    }

    // Firelight frightens wolves: inside a campfire's radius they hang back
    // unless the settler is right on top of the flames.
    let feared = 0;
    for (const f of fires) {
      const d = dist(w.x, w.y, f.x, f.y);
      const fr = f.r * 0.55 + 30;
      if (d < fr) {
        const playerNearFire = dist(p.x, p.y, f.x, f.y) < 120;
        if (!playerNearFire) feared = Math.max(feared, 1 - d / fr);
      }
    }

    // Choose a heading.
    let tx = p.x, ty = p.y, spd = w.speed;
    const aggro = dp < WOLF_AGGRO || (!night && dp < 500);
    if (!aggro && feared <= 0) {
      // Prowl: wander near the player but keep some distance.
      const a = Math.atan2(w.y - p.y, w.x - p.x) + Math.sin(G.time * 0.7 + w.phase) * 0.9;
      tx = p.x + Math.cos(a) * 260;
      ty = p.y + Math.sin(a) * 260;
      spd = w.speed * 0.45;
    }

    // Light slows them; deep firelight nearly stops them.
    for (const t of torches) {
      if (dist(w.x, w.y, t.x, t.y) < t.r) spd *= WOLF_TORCH_SLOW;
    }
    for (const f of fires) {
      if (dist(w.x, w.y, f.x, f.y) < f.r) spd *= WOLF_FIRE_SLOW;
    }
    spd *= 1 - feared * 0.85;

    // Flee vector from the nearest fire when feared.
    if (feared > 0.25) {
      let fx = 0, fy = 0, best = Infinity;
      for (const f of fires) {
        const d = dist(w.x, w.y, f.x, f.y);
        if (d < best) { best = d; fx = f.x; fy = f.y; }
      }
      const a = Math.atan2(w.y - fy, w.x - fx);
      tx = w.x + Math.cos(a) * 200;
      ty = w.y + Math.sin(a) * 200;
      spd = Math.max(spd, w.speed * 0.8);
    }

    // Steer toward target, sliding around buildings.
    const a = Math.atan2(ty - w.y, tx - w.x);
    let nx = w.x + Math.cos(a) * spd * dt;
    let ny = w.y + Math.sin(a) * spd * dt;

    const block = buildingBlocks(nx, ny, G.buildings, 16);
    if (block) {
      // Try sliding along each axis.
      const bx = buildingBlocks(nx, w.y, G.buildings, 16);
      const by = buildingBlocks(w.x, ny, G.buildings, 16);
      if (!bx) { ny = w.y; }
      else if (!by) { nx = w.x; }
      else {
        // Push out along the smaller penetration axis.
        const px = (block.w / 2 + 16) - Math.abs(nx - block.x);
        const py = (block.h / 2 + 16) - Math.abs(ny - block.y);
        if (px < py) nx = block.x + Math.sign(nx - block.x) * (block.w / 2 + 18);
        else ny = block.y + Math.sign(ny - block.y) * (block.h / 2 + 18);
      }
    }
    w.x = Math.max(14, Math.min(WORLD_W - 14, nx));
    w.y = Math.max(14, Math.min(WORLD_H - 14, ny));

    // Separation between wolves.
    for (const o of G.enemies) {
      if (o === w || o.dead) continue;
      const d = dist(w.x, w.y, o.x, o.y);
      if (d < 26 && d > 0.01) {
        w.x += (w.x - o.x) / d * 20 * dt;
        w.y += (w.y - o.y) / d * 20 * dt;
      }
    }

    // Attack.
    if (!p.dead && dp < WOLF_ATTACK_RANGE && w.atkCd <= 0) {
      w.atkCd = WOLF_ATTACK_CD;
      w.state = 'attack';
      damagePlayer(G, WOLF_DAMAGE, w.x, w.y);
    } else if (dp > WOLF_ATTACK_RANGE * 1.6) {
      w.state = 'chase';
    }

    w.growlT -= dt;
    if (w.growlT <= 0 && dp < 500) {
      w.growlT = 5 + G.rng() * 6;
      if (dist(w.x, w.y, p.x, p.y) < 600) G.audio.growl();
    }
  }

  // Cull the dead.
  G.enemies = G.enemies.filter((w) => !w.dead);
}

function spawnWolf(G) {
  const edge = Math.floor(G.rng() * 4);
  const m = 30;
  let x, y;
  if (edge === 0) { x = m; y = G.rng() * WORLD_H; }
  else if (edge === 1) { x = WORLD_W - m; y = G.rng() * WORLD_H; }
  else if (edge === 2) { x = G.rng() * WORLD_W; y = m; }
  else { x = G.rng() * WORLD_W; y = WORLD_H - m; }
  // Keep spawns away from the player so night one is fair.
  if (dist(x, y, G.player.x, G.player.y) < 500) {
    x = WORLD_W - x; y = WORLD_H - y;
  }
  const w = createWolf(x, y, G.rng);
  G.enemies.push(w);
  G.audio.growl();
}
