// Heads-up display: vitals bars, clock, resources, hotbar, objective,
// toasts, control hints, and the craft/build panels. Drawn in screen space.

import { VIEW_W, VIEW_H, HP_MAX, HUNGER_MAX, STAMINA_MAX, VICTORY_DAY } from './config.js';
import { clockLabel, phaseLabel, isNight } from './daynight.js';
import { RECIPES, BUILDABLES } from './config.js';
import { canAfford } from './craft.js';
import { interactHint } from './gather.js';

export function drawHud(ctx, G) {
  const p = G.player;
  ctx.save();
  ctx.textBaseline = 'middle';

  drawVitals(ctx, G);
  drawClock(ctx, G);
  drawResources(ctx, G);
  drawHotbar(ctx, G);
  drawObjective(ctx, G);
  drawHint(ctx, G);
  drawControlsHint(ctx, G);
  drawToasts(ctx, G);
  if (G.craftOpen) drawCraftPanel(ctx, G);
  if (G.buildMenuOpen) drawBuildPanel(ctx, G);
  drawBuildGhostLabel(ctx, G);

  ctx.restore();
}

// ------------------------------------------------------------- vitals

function bar(ctx, x, y, w, h, frac, fill, back = 'rgba(0,0,0,0.55)', label = null) {
  ctx.fillStyle = back;
  ctx.fillRect(x - 2, y - 2, w + 4, h + 4);
  ctx.fillStyle = 'rgba(255,255,255,0.14)';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = fill;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, frac)), h);
  if (label) {
    ctx.fillStyle = '#fff';
    ctx.font = 'bold 13px system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(label, x + 6, y + h / 2);
  }
}

function drawVitals(ctx, G) {
  const p = G.player;
  const x = 18, w = 240;
  bar(ctx, x, 18, w, 22, p.hp / HP_MAX, p.hp > 35 ? '#e74c3c' : '#ff5a4a', 'rgba(0,0,0,0.55)', 'HEALTH');
  bar(ctx, x, 46, w, 18, p.hunger / HUNGER_MAX, p.hunger > 25 ? '#f39c12' : '#e67e22', 'rgba(0,0,0,0.55)', 'HUNGER');
  bar(ctx, x, 70, w, 14, p.stamina / STAMINA_MAX, '#7fb3d5', 'rgba(0,0,0,0.4)', 'STAMINA');
}

// ------------------------------------------------------------- clock

function drawClock(ctx, G) {
  const cx = VIEW_W / 2;
  ctx.textAlign = 'center';
  ctx.font = 'bold 26px system-ui, sans-serif';
  ctx.lineWidth = 5;
  ctx.strokeStyle = 'rgba(0,0,0,0.6)';
  const label = clockLabel(G);
  ctx.strokeText(label, cx, 30);
  ctx.fillStyle = isNight(G) ? '#cfe0ff' : '#fff3d6';
  ctx.fillText(label, cx, 30);
  ctx.font = 'bold 15px system-ui, sans-serif';
  const sub = phaseLabel(G);
  ctx.strokeText(sub, cx, 56);
  ctx.fillStyle = isNight(G) ? '#9fb6e8' : '#ffe9b0';
  ctx.fillText(sub, cx, 56);
  // wolf warning at night
  if (isNight(G) && G.enemies.length > 0) {
    ctx.font = 'bold 14px system-ui, sans-serif';
    ctx.fillStyle = '#ff8080';
    const wolves = G.enemies.length;
    const wolfText = `${wolves} ${wolves === 1 ? 'wolf' : 'wolves'} hunting`;
    ctx.strokeText(wolfText, cx, 78);
    ctx.fillText(wolfText, cx, 78);
  }
}

// ------------------------------------------------------------- resources

function drawResources(ctx, G) {
  const inv = G.player.inv;
  const x = VIEW_W - 20;
  ctx.textAlign = 'right';
  ctx.font = 'bold 17px system-ui, sans-serif';
  const rows = [
    ['Wood', inv.wood, '#c98d4e'],
    ['Stone', inv.stone, '#aab2bd'],
    ['Berries', inv.berries, '#e05a5a'],
    ['Cooked', inv.cooked, '#f2a65a'],
    ['Bandages', inv.bandage, '#e8e0c8'],
  ];
  rows.forEach(([name, n, color], i) => {
    const y = 22 + i * 24;
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.strokeText(`${name}: ${n}`, x, y);
    ctx.fillStyle = color;
    ctx.fillText(`${name}: ${n}`, x, y);
  });
  const score = `Score ${Math.floor(G.player.score)}`;
  ctx.font = 'bold 15px system-ui, sans-serif';
  ctx.fillStyle = '#d8e6c8';
  ctx.strokeText(score, x, 22 + rows.length * 24 + 6);
  ctx.fillText(score, x, 22 + rows.length * 24 + 6);
}

// ------------------------------------------------------------- hotbar

function drawHotbar(ctx, G) {
  const p = G.player;
  const slots = [
    { icon: 'axe', label: 'Axe', sub: 'Space', active: true },
    { icon: 'torch', label: p.hasTorch ? (p.torchLit ? 'Torch' : 'Torch (out)') : 'Torch', sub: p.hasTorch ? '1' : 'craft: 1 wood', active: p.hasTorch },
    { icon: 'wood', label: `${p.inv.wood}`, sub: '3', active: false },
    { icon: 'stone', label: `${p.inv.stone}`, sub: '4', active: false },
    { icon: 'berries', label: `${p.inv.berries}`, sub: '5 · E eats', active: false },
  ];
  const n = slots.length;
  const sw = 104, sh = 58, gap = 8;
  const total = n * sw + (n - 1) * gap;
  const x0 = (VIEW_W - total) / 2;
  const y0 = VIEW_H - 74;
  slots.forEach((s, i) => {
    const x = x0 + i * (sw + gap);
    ctx.fillStyle = 'rgba(10,14,10,0.72)';
    ctx.fillRect(x, y0, sw, sh);
    ctx.strokeStyle = s.active ? '#ffd97a' : 'rgba(255,255,255,0.35)';
    ctx.lineWidth = s.active ? 3 : 1.5;
    ctx.strokeRect(x, y0, sw, sh);
    // icon
    const cx = x + 26, cy = y0 + sh / 2;
    ctx.save();
    ctx.translate(cx, cy);
    drawSlotIcon(ctx, s.icon, p);
    ctx.restore();
    ctx.textAlign = 'left';
    ctx.font = 'bold 15px system-ui, sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText(s.label, x + 48, y0 + 24);
    ctx.font = '12px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.65)';
    ctx.fillText(s.sub, x + 48, y0 + 43);
    ctx.font = 'bold 11px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.5)';
    ctx.fillText(String(i + 1), x + 6, y0 + 14);
  });
}

function drawSlotIcon(ctx, icon, p) {
  switch (icon) {
    case 'axe':
      ctx.rotate(-0.6);
      ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -8); ctx.stroke();
      ctx.fillStyle = '#b9c2cc';
      ctx.beginPath(); ctx.moveTo(2, -10); ctx.lineTo(10, -6); ctx.lineTo(8, 0); ctx.lineTo(1, -3); ctx.closePath(); ctx.fill();
      break;
    case 'torch':
      ctx.strokeStyle = '#6d4c2f'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.moveTo(0, 8); ctx.lineTo(0, -4); ctx.stroke();
      if (p.hasTorch) {
        ctx.fillStyle = '#ff9d2e';
        ctx.beginPath();
        ctx.moveTo(-4, -4); ctx.quadraticCurveTo(-5, -13, 0, -17);
        ctx.quadraticCurveTo(5, -13, 4, -4); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#ffe08a'; ctx.beginPath(); ctx.arc(0, -9, 2.5, 0, 6.29); ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.beginPath(); ctx.arc(0, -6, 4, 0, 6.29); ctx.fill();
      }
      break;
    case 'wood':
      ctx.fillStyle = '#a9743c';
      ctx.fillRect(-9, -4, 18, 8);
      ctx.fillStyle = '#c98d4e';
      ctx.beginPath(); ctx.arc(9, 0, 4, 0, 6.29); ctx.fill();
      ctx.strokeStyle = '#7a4e2a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(9, 0, 4, 0, 6.29); ctx.stroke();
      break;
    case 'stone':
      ctx.fillStyle = '#9aa3ad';
      ctx.beginPath();
      ctx.moveTo(-9, 4); ctx.lineTo(-5, -6); ctx.lineTo(4, -8); ctx.lineTo(9, 2); ctx.lineTo(3, 7); ctx.closePath(); ctx.fill();
      ctx.fillStyle = '#c3cad2';
      ctx.beginPath(); ctx.moveTo(-5, -6); ctx.lineTo(4, -8); ctx.lineTo(7, -2); ctx.lineTo(-2, -3); ctx.closePath(); ctx.fill();
      break;
    case 'berries':
      ctx.fillStyle = '#3d8140';
      ctx.beginPath(); ctx.arc(-2, 2, 9, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#d63031';
      [[-4, 0], [1, -3], [4, 2], [-1, 4]].forEach(([bx, by]) => {
        ctx.beginPath(); ctx.arc(bx, by, 2.6, 0, 6.29); ctx.fill();
      });
      break;
  }
}

// ------------------------------------------------------------- objective / hint / toasts

function drawObjective(ctx, G) {
  const obj = objectiveTextLocal(G);
  ctx.textAlign = 'left';
  ctx.font = 'bold 16px system-ui, sans-serif';
  const w = ctx.measureText(obj).width + 24;
  ctx.fillStyle = 'rgba(10,14,10,0.6)';
  ctx.fillRect(18, 88, w, 30);
  ctx.strokeStyle = 'rgba(255,255,255,0.25)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(18, 88, w, 30);
  ctx.fillStyle = '#ffe9b0';
  ctx.fillText(obj, 30, 103);
}

function objectiveTextLocal(G) {
  const p = G.player;
  if (p.dead) return 'You fell in the vale…  (R to restart)';
  const daysLeft = Math.max(0, VICTORY_DAY - G.clock.day);
  if (daysLeft > 0) return `Objective: survive to dawn of Day ${VICTORY_DAY} — ${daysLeft} day${daysLeft > 1 ? 's' : ''} left`;
  return 'Objective: hold on — dawn is coming';
}

function drawHint(ctx, G) {
  const hint = interactHint(G);
  const buildHint = G.buildMode ? `${BUILDABLES[G.buildMode.type].name}: click to place · right-click/Esc to cancel` : '';
  const text = buildHint || hint;
  if (!text) return;
  ctx.textAlign = 'center';
  ctx.font = 'bold 17px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 30;
  const y = VIEW_H - 140;
  ctx.fillStyle = 'rgba(10,14,10,0.7)';
  ctx.fillRect(VIEW_W / 2 - w / 2, y - 16, w, 32);
  ctx.strokeStyle = 'rgba(255,217,122,0.6)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(VIEW_W / 2 - w / 2, y - 16, w, 32);
  ctx.fillStyle = '#ffd97a';
  ctx.fillText(text, VIEW_W / 2, y);
}

function drawToasts(ctx, G) {
  // Toasts never draw over an open menu; they resume when it closes.
  if (G.craftOpen || G.buildMenuOpen) return;
  ctx.textAlign = 'center';
  ctx.font = 'bold 18px system-ui, sans-serif';
  G.toasts.forEach((t, i) => {
    const a = Math.min(1, (t.life - t.t) / 0.4) * Math.min(1, t.t / 0.15);
    ctx.globalAlpha = Math.max(0, a);
    const w = ctx.measureText(t.text).width + 36;
    const y = 120 + i * 40;
    ctx.fillStyle = 'rgba(10,14,10,0.75)';
    ctx.fillRect(VIEW_W / 2 - w / 2, y - 16, w, 32);
    ctx.strokeStyle = 'rgba(255,217,122,0.5)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(VIEW_W / 2 - w / 2, y - 16, w, 32);
    ctx.fillStyle = '#ffe9b0';
    ctx.fillText(t.text, VIEW_W / 2, y);
  });
  ctx.globalAlpha = 1;
}

function drawControlsHint(ctx, G) {
  if (G.time - G.playStart < 14) {
    ctx.textAlign = 'left';
    ctx.font = '15px system-ui, sans-serif';
    const lines = [
      'WASD move · Shift sprint',
      'E / Click gather · Space attack',
      'C craft · B build · M mute',
    ];
    lines.forEach((l, i) => {
      ctx.fillStyle = 'rgba(0,0,0,0.5)';
      ctx.fillRect(18, VIEW_H - 96 + i * 22 - 12, ctx.measureText(l).width + 14, 18);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.fillText(l, 26, VIEW_H - 96 + i * 22);
    });
  }
}

// ------------------------------------------------------------- panels

function panelFrame(ctx, x, y, w, h, title) {
  ctx.fillStyle = 'rgb(12,16,12)';
  ctx.fillRect(x, y, w, h);
  ctx.strokeStyle = 'rgba(255,217,122,0.7)';
  ctx.lineWidth = 2;
  ctx.strokeRect(x, y, w, h);
  ctx.fillStyle = '#ffd97a';
  ctx.font = 'bold 20px system-ui, sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(title, x + 18, y + 30);
  ctx.strokeStyle = 'rgba(255,255,255,0.2)';
  ctx.beginPath(); ctx.moveTo(x + 14, y + 44); ctx.lineTo(x + w - 14, y + 44); ctx.stroke();
}

function costText(cost) {
  return Object.entries(cost).map(([k, v]) => `${v} ${k}`).join(' + ');
}

function drawCraftPanel(ctx, G) {
  const p = G.player;
  const w = 560, h = 90 + Object.keys(RECIPES).length * 58;
  // Sits below the objective line (which ends at y=118) so it never covers it.
  const x = (VIEW_W - w) / 2, y = 132;
  panelFrame(ctx, x, y, w, h, 'Crafting  (C to close)');
  G.ui.buttons = [];
  let by = y + 58;
  for (const [id, r] of Object.entries(RECIPES)) {
    const ok = canAfford(p.inv, r.cost);
    const bx = x + 18, bw = w - 36, bh = 48;
    ctx.fillStyle = ok ? 'rgba(60,90,50,0.85)' : 'rgba(70,50,45,0.7)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = ok ? 'rgba(140,220,140,0.7)' : 'rgba(255,120,120,0.4)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.textAlign = 'left';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = ok ? '#eaffea' : '#ffb0a0';
    ctx.fillText(`${r.name}  —  ${costText(r.cost)}`, bx + 12, by + 18);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(r.desc, bx + 12, by + 36);
    if (ok) {
      ctx.fillStyle = '#8fd48f';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('CRAFT ▸', bx + bw - 12, by + 24);
    }
    G.ui.buttons.push({ id: `craft:${id}`, x: bx, y: by, w: bw, h: bh });
    by += 58;
  }
}

function drawBuildPanel(ctx, G) {
  const p = G.player;
  const list = Object.entries(BUILDABLES);
  const w = 620, h = 70 + list.length * 62;
  const x = (VIEW_W - w) / 2, y = 140;
  panelFrame(ctx, x, y, w, h, 'Build  (B to close — then click the ground to place)');
  G.ui.buttons = [];
  let by = y + 56;
  for (const [id, b] of list) {
    const ok = canAfford(p.inv, b.cost);
    const bx = x + 18, bw = w - 36, bh = 50;
    ctx.fillStyle = ok ? 'rgba(60,70,90,0.85)' : 'rgba(70,50,45,0.7)';
    ctx.fillRect(bx, by, bw, bh);
    ctx.strokeStyle = ok ? 'rgba(150,190,240,0.7)' : 'rgba(255,120,120,0.4)';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(bx, by, bw, bh);
    ctx.textAlign = 'left';
    ctx.font = 'bold 16px system-ui, sans-serif';
    ctx.fillStyle = ok ? '#eef4ff' : '#ffb0a0';
    ctx.fillText(`${b.name}  —  ${costText(b.cost)}`, bx + 12, by + 18);
    ctx.font = '13px system-ui, sans-serif';
    ctx.fillStyle = 'rgba(255,255,255,0.7)';
    ctx.fillText(b.desc, bx + 12, by + 36);
    if (ok) {
      ctx.fillStyle = '#9cc4f0';
      ctx.font = 'bold 14px system-ui, sans-serif';
      ctx.textAlign = 'right';
      ctx.fillText('BUILD ▸', bx + bw - 12, by + 26);
    }
    G.ui.buttons.push({ id: `build:${id}`, x: bx, y: by, w: bw, h: bh });
    by += 62;
  }
}

function drawBuildGhostLabel(ctx, G) {
  const m = G.buildMode;
  if (!m) return;
  const text = m.valid ? `${BUILDABLES[m.type].name} — click to place` : (m.reason || 'Cannot place here');
  ctx.textAlign = 'center';
  ctx.font = 'bold 15px system-ui, sans-serif';
  const w = ctx.measureText(text).width + 24;
  const sx = G._mouseSX ?? VIEW_W / 2;
  const sy = (G._mouseSY ?? 0) - 24;
  ctx.fillStyle = m.valid ? 'rgba(20,50,25,0.85)' : 'rgba(60,20,20,0.85)';
  ctx.fillRect(sx - w / 2, sy - 14, w, 26);
  ctx.fillStyle = m.valid ? '#b8f5c8' : '#ffb0a0';
  ctx.fillText(text, sx, sy);
}

// Screen overlays: title, game over, victory.
export function drawOverlay(ctx, G) {
  if (G.state === 'title') {
    ctx.fillStyle = 'rgba(8,10,16,0.88)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd97a';
    ctx.font = 'bold 64px Georgia, serif';
    ctx.fillText('EMBERLIGHT VALE', VIEW_W / 2, 250);
    ctx.fillStyle = '#cfe0ff';
    ctx.font = 'italic 20px Georgia, serif';
    ctx.fillText('a lone settler · a pine valley · four nights of wolves', VIEW_W / 2, 300);
    ctx.fillStyle = '#fff';
    ctx.font = '18px system-ui, sans-serif';
    const lines = [
      'Gather wood, stone and berries by day. Craft tools. Build a campfire and walls.',
      'When the sun drops, the wolves come. Survive to dawn of Day 5.',
      '',
      'WASD move · E gather · Space attack · C craft · B build · M mute',
      '',
      'Press ENTER or click to begin',
    ];
    lines.forEach((l, i) => ctx.fillText(l, VIEW_W / 2, 380 + i * 30));
    return;
  }

  if (G.state === 'over' || G.state === 'win') {
    const win = G.state === 'win';
    ctx.fillStyle = win ? 'rgba(20,30,18,0.82)' : 'rgba(30,10,10,0.82)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = win ? '#ffe9a0' : '#ff9a8a';
    ctx.font = 'bold 52px Georgia, serif';
    ctx.fillText(win ? 'DAWN OF DAY 5' : 'THE VALE CLAIMS YOU', VIEW_W / 2, 280);
    ctx.fillStyle = '#fff';
    ctx.font = '20px system-ui, sans-serif';
    const stats = [
      `Days survived: ${G.clock.day}`,
      `Score: ${Math.floor(G.player.score)}`,
      `Resources gathered: ${G.player.gathered}`,
      `Wolves slain: ${G.player.kills}`,
    ];
    stats.forEach((l, i) => ctx.fillText(l, VIEW_W / 2, 350 + i * 32));
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.fillStyle = '#ffd97a';
    ctx.fillText('Press R to play again', VIEW_W / 2, 520);
  }
}
