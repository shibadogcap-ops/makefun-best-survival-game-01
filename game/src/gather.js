// Gathering and melee: the swing timer, node yields, floating feedback and
// node depletion. Interact is E or a left click; Space always attacks.

import {
  GATHER_RANGE, ATTACK_RANGE, SWING_TIME, SWING_STAMINA, AXE_DAMAGE,
} from './config.js';
import { nearestNode, nodeYield } from './world.js';
import { dist } from './rng.js';
import { eat } from './player.js';

const YIELD_NAME = { wood: 'Wood', stone: 'Stone', berries: 'Berries' };
const YIELD_COLOR = { wood: '#a9743c', stone: '#9aa3ad', berries: '#d63031' };
const HIT_SOUND = { tree: 'chop', stone: 'mine', bush: 'pick' };

// What the settler would hit right now: a wolf in axe range wins over a node.
export function currentTarget(G) {
  const p = G.player;
  if (p.dead || p.swing) return null;
  let wolf = null, wd = ATTACK_RANGE;
  for (const w of G.enemies) {
    if (w.dead) continue;
    const d = dist(p.x, p.y, w.x, w.y) - 12;
    if (d < wd) { wd = d; wolf = w; }
  }
  if (wolf) return { kind: 'wolf', ref: wolf };
  const node = nearestNode(G.world, p.x, p.y, GATHER_RANGE);
  if (node) return { kind: 'node', ref: node };
  return null;
}

// Begin a swing at the current target. Returns true when a swing started.
export function tryInteract(G) {
  const p = G.player;
  if (p.dead || p.swing) return false;
  const t = currentTarget(G);
  if (t) {
    startSwing(G, t);
    return true;
  }
  // Nothing in reach: E with food in the pack means "eat".
  return eat(G);
}

export function attack(G) {
  const p = G.player;
  if (p.dead || p.swing) return false;
  const t = currentTarget(G);
  if (t && t.kind === 'wolf') {
    startSwing(G, t);
    return true;
  }
  // Swing at air anyway so Space always feels responsive.
  p.swing = { t: 0, dur: SWING_TIME, kind: 'air', ref: null };
  return true;
}

export function startSwing(G, target) {
  const p = G.player;
  if (p.stamina < SWING_STAMINA) return;
  p.stamina -= SWING_STAMINA;
  p.swing = { t: 0, dur: SWING_TIME, kind: target.kind, ref: target.ref };
  if (target.kind === 'node') target.ref.shake = 1;
}

// Advance any in-flight swing; applies the hit when the timer completes.
export function updateGather(G, dt) {
  const p = G.player;
  const s = p.swing;
  if (!s) return;
  s.t += dt;
  if (s.t < s.dur) return;
  p.swing = null;

  if (s.kind === 'node') {
    const n = s.ref;
    if (!n || n.amount <= 0) return;
    if (dist(p.x, p.y, n.x, n.y) > GATHER_RANGE + n.r) return; // walked away
    n.amount--;
    n.shake = 1;
    const y = nodeYield(n.kind);
    p.inv[y]++;
    p.gathered++;
    p.score += 2;
    const label = `+1 ${YIELD_NAME[y]}`;
    G.floats.add(n.x, n.y - 30, label, YIELD_COLOR[y]);
    G.particles.burst(n.x, n.y - 6, YIELD_COLOR[y], 8, 120);
    G.audio[HIT_SOUND[n.kind]]();
    if (y === 'wood') G.audio.pickup();
    if (n.amount <= 0) {
      n.regrow = -12; // bare a moment before regrowth ticks
      G.floats.add(n.x, n.y - 46, 'Depleted', '#e8e0c8');
    }
  } else if (s.kind === 'wolf') {
    const w = s.ref;
    if (!w || w.dead) return;
    if (dist(p.x, p.y, w.x, w.y) > ATTACK_RANGE + 20) return;
    w.hp -= AXE_DAMAGE;
    w.flash = 0.2;
    w.knockX = (w.x - p.x) / (dist(p.x, p.y, w.x, w.y) || 1) * 26;
    w.knockY = (w.y - p.y) / (dist(p.x, p.y, w.x, w.y) || 1) * 26;
    G.audio.wolfHit();
    G.particles.burst(w.x, w.y - 8, '#7f8c9b', 8, 130);
    G.floats.add(w.x, w.y - 26, `-${AXE_DAMAGE}`, '#f1c40f');
    if (w.hp <= 0) {
      w.dead = true;
      p.kills++;
      p.score += 60;
      G.audio.wolfDie();
      G.floats.add(w.x, w.y - 40, 'Wolf down', '#ecf0f1');
      G.particles.burst(w.x, w.y, '#95a5a6', 16, 170);
    }
  }
}

// Ghost highlight helper: is there anything worth interacting with nearby?
export function interactHint(G) {
  if (G.player.dead) return '';
  const t = currentTarget(G);
  if (!t) {
    // Standing by a campfire, the prompt is about the camp — not a random snack.
    const food = G.player.inv.berries + G.player.inv.cooked + G.player.inv.bandage;
    for (const b of G.buildings) {
      if (b.type === 'campfire' && dist(G.player.x, G.player.y, b.x, b.y) < 140) {
        return food > 0 ? 'Campfire — warmth and light · E to eat' : 'Campfire — warmth and light';
      }
    }
    // Nothing in reach: E with food in the pack means "eat".
    return food > 0 ? 'E — eat' : '';
  }
  if (t.kind === 'wolf') return 'Space / Click — attack wolf';
  const n = t.ref;
  const verb = n.kind === 'tree' ? 'chop' : n.kind === 'stone' ? 'mine' : 'pick';
  return `E / Click — ${verb} ${n.kind}`;
}
