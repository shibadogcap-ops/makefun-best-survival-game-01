// Crafting: tools and food from the C panel. Recipes live in config.js;
// buildable structures (campfire, wall, workbench) are placed with B instead.

import { RECIPES, BUILDABLES, HP_MAX } from './config.js';
import { healPlayer } from './player.js';

// True when the player's pack covers every cost entry.
export function canAfford(inv, cost) {
  for (const k in cost) if ((inv[k] || 0) < cost[k]) return false;
  return true;
}

export function missingCost(inv, cost) {
  const out = {};
  for (const k in cost) {
    const need = cost[k] - (inv[k] || 0);
    if (need > 0) out[k] = need;
  }
  return out;
}

export function payCost(inv, cost) {
  for (const k in cost) inv[k] -= cost[k];
}

// Craft a consumable/tool recipe. Returns a message string for the toast.
export function craft(G, id) {
  const p = G.player;
  const r = RECIPES[id];
  if (!r || p.dead) return null;
  if (!canAfford(p.inv, r.cost)) {
    const miss = missingCost(p.inv, r.cost);
    const txt = Object.entries(miss).map(([k, v]) => `${v} ${k}`).join(', ');
    G.toast(`Need ${txt}`);
    G.audio.ui();
    return null;
  }
  payCost(p.inv, r.cost);
  switch (id) {
    case 'torch':
      p.hasTorch = true;
      G.toast('Torch crafted — it burns while you carry it');
      break;
    case 'cooked':
      p.inv.cooked += 2;
      G.toast('Cooked 2 berry meals');
      break;
    case 'bandage':
      p.inv.bandage += 1;
      G.toast('Bandage wrapped (E to use when hurt)');
      break;
    default:
      return null;
  }
  G.audio.craft();
  G.particles.burst(p.x, p.y - 16, '#f1c40f', 10, 100);
  return id;
}

// Build-menu structures list, for the HUD panel.
export function buildableList() {
  return Object.entries(BUILDABLES).map(([id, b]) => ({ id, ...b }));
}

// One-line status for the objective tracker.
export function objectiveText(G) {
  const p = G.player;
  const { day, hour } = G.clock;
  if (G.state === 'win') return 'The vale is safe. You survived!';
  if (p.dead) return 'You fell in the vale…';
  const remaining = Math.max(0, 5 - day);
  if (remaining > 0) {
    return `Survive to dawn of Day ${5} — ${remaining} day${remaining > 1 ? 's' : ''} to go`;
  }
  return 'Hold on — dawn is near';
}

export { HP_MAX };
