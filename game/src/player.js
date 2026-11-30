// The lone settler: position, vitals (health / hunger / stamina), inventory,
// eating, damage, death and score.

import {
  PLAYER_RADIUS, PLAYER_SPEED, PLAYER_SPRINT_MULT,
  STAMINA_MAX, STAMINA_DRAIN, STAMINA_REGEN, SPRINT_MIN,
  HP_MAX, HUNGER_MAX, HUNGER_DRAIN, HUNGER_DRAIN_FIRE,
  STARVE_DPS, HP_REGEN, HP_REGEN_HUNGER,
  BERRY_FOOD, COOKED_FOOD, BANDAGE_HEAL, PLAYER_HURT_CD,
  WORLD_W, WORLD_H, VICTORY_DAY,
} from './config.js';
import { clamp } from './rng.js';

export function createPlayer(world) {
  return {
    x: world.spawn.x, y: world.spawn.y,
    vx: 0, vy: 0,
    dir: 1,                       // facing: 1 right, -1 left
    moving: false,
    sprinting: false,
    hp: HP_MAX, hunger: HUNGER_MAX, stamina: STAMINA_MAX,
    hurtCd: 0,
    swing: null,                  // {t, dur, kind, target} set by gather.js
    inv: { wood: 0, stone: 0, berries: 0, cooked: 0, bandage: 0 },
    hasAxe: true,
    hasTorch: false,
    torchLit: true,
    score: 0,
    gathered: 0,
    kills: 0,
    dead: false,
    deathT: 0,
    walkPhase: 0,
  };
}

// Per-frame movement + vitals. Returns true while alive.
export function updatePlayer(G, dt, input) {
  const p = G.player;
  if (p.dead) {
    p.deathT += dt;
    return false;
  }

  const mv = input.moveVector();
  p.moving = mv.x !== 0 || mv.y !== 0;
  const wantSprint = input.isDown('ShiftLeft') || input.isDown('ShiftRight');
  p.sprinting = wantSprint && p.moving && p.stamina > SPRINT_MIN;

  if (p.sprinting) p.stamina = Math.max(0, p.stamina - STAMINA_DRAIN * dt);
  else p.stamina = Math.min(STAMINA_MAX, p.stamina + STAMINA_REGEN * dt);

  const speed = PLAYER_SPEED * (p.sprinting ? PLAYER_SPRINT_MULT : 1);
  // Slowed while swinging so chops feel weighty.
  const swingSlow = p.swing ? 0.45 : 1;
  p.vx = mv.x * speed * swingSlow;
  p.vy = mv.y * speed * swingSlow;
  p.x = clamp(p.x + p.vx * dt, PLAYER_RADIUS, WORLD_W - PLAYER_RADIUS);
  p.y = clamp(p.y + p.vy * dt, PLAYER_RADIUS, WORLD_H - PLAYER_RADIUS);
  if (mv.x !== 0) p.dir = mv.x > 0 ? 1 : -1;
  if (p.moving) p.walkPhase += dt * (p.sprinting ? 13 : 9);

  if (p.hurtCd > 0) p.hurtCd -= dt;

  // Hunger always drains; a campfire's warmth slows it a little.
  const warmed = G.buildings.some((b) => b.type === 'campfire' &&
    Math.hypot(b.x - p.x, b.y - p.y) < 190);
  p.hunger = Math.max(0, p.hunger - (warmed ? HUNGER_DRAIN_FIRE : HUNGER_DRAIN) * dt);

  if (p.hunger <= 0) {
    p.hp -= STARVE_DPS * dt;
  } else if (p.hunger > HP_REGEN_HUNGER && p.hp < HP_MAX) {
    p.hp = Math.min(HP_MAX, p.hp + HP_REGEN * dt);
  }

  if (p.hp <= 0) {
    p.hp = 0;
    p.dead = true;
    p.deathT = 0;
    return false;
  }
  return true;
}

export function damagePlayer(G, amount, srcX, srcY) {
  const p = G.player;
  if (p.dead || p.hurtCd > 0) return false;
  p.hurtCd = PLAYER_HURT_CD;
  p.hp = Math.max(0, p.hp - amount);
  G.audio.hurt();
  G.particles.burst(p.x, p.y - 8, '#c0392b', 10, 140);
  if (srcX !== undefined) {
    const a = Math.atan2(p.y - srcY, p.x - srcX);
    p.x = clamp(p.x + Math.cos(a) * 14, PLAYER_RADIUS, WORLD_W - PLAYER_RADIUS);
    p.y = clamp(p.y + Math.sin(a) * 14, PLAYER_RADIUS, WORLD_H - PLAYER_RADIUS);
  }
  if (p.hp <= 0) {
    p.dead = true;
    p.deathT = 0;
    G.state = 'over';
  }
  return true;
}

// Eat the best food available: cooked berries first, then raw, then a bandage
// if hurt and nothing edible remains.
export function eat(G) {
  const p = G.player;
  const inv = p.inv;
  if (p.dead) return false;
  if (inv.cooked > 0) {
    inv.cooked--; p.hunger = Math.min(HUNGER_MAX, p.hunger + COOKED_FOOD);
    G.audio.eat(); G.toast('+42 hunger (cooked berries)');
    G.particles.burst(p.x, p.y - 10, '#e67e22', 8, 90);
    return true;
  }
  if (inv.berries > 0) {
    inv.berries--; p.hunger = Math.min(HUNGER_MAX, p.hunger + BERRY_FOOD);
    G.audio.eat(); G.toast(`+${BERRY_FOOD} hunger (berries)`);
    G.particles.burst(p.x, p.y - 10, '#d63031', 8, 90);
    return true;
  }
  if (inv.bandage > 0 && p.hp < HP_MAX) {
    inv.bandage--; p.hp = Math.min(HP_MAX, p.hp + BANDAGE_HEAL);
    G.audio.craft(); G.toast(`+${BANDAGE_HEAL} health (bandage)`);
    return true;
  }
  return false;
}

export function healPlayer(G, amount) {
  G.player.hp = Math.min(HP_MAX, G.player.hp + amount);
}

export function addScore(G, n) {
  G.player.score += n;
}

// Night survived, dawn reached — small score bonus handled in main.
export function dayScore(day) {
  return day * 250;
}

export { VICTORY_DAY };
