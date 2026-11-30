// Particles (chips, sparks, blood-ish puffs) and floating "+1 Wood" labels.
// Both live in world space and are drawn by render.js.

import { clamp } from './rng.js';

export class Particles {
  constructor() { this.list = []; }

  burst(x, y, color, n = 8, speed = 120) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const s = speed * (0.4 + Math.random() * 0.8);
      this.list.push({
        x, y,
        vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40,
        life: 0.5 + Math.random() * 0.4, t: 0,
        color, size: 2 + Math.random() * 3,
      });
    }
  }

  ember(x, y) {
    this.list.push({
      x: x + (Math.random() - 0.5) * 8, y,
      vx: (Math.random() - 0.5) * 20, vy: -30 - Math.random() * 40,
      life: 0.9 + Math.random() * 0.6, t: 0,
      color: Math.random() < 0.5 ? '#ffb347' : '#ff7b2f',
      size: 1.5 + Math.random() * 2.5, ember: true,
    });
  }

  update(dt) {
    for (const p of this.list) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.ember) p.vy -= 20 * dt;
      else p.vy += 300 * dt;
    }
    this.list = this.list.filter((p) => p.t < p.life);
  }

  draw(ctx, camX, camY) {
    for (const p of this.list) {
      const a = 1 - p.t / p.life;
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.fillStyle = p.color;
      const s = p.size * (p.ember ? (0.6 + a * 0.6) : a);
      ctx.fillRect(p.x - camX - s / 2, p.y - camY - s / 2, s, s);
    }
    ctx.globalAlpha = 1;
  }
}

// Floating text labels, also world space.
export class Floats {
  constructor() { this.list = []; }

  add(x, y, text, color = '#fff') {
    this.list.push({ x, y, text, color, t: 0, life: 1.4 });
  }

  update(dt) {
    for (const f of this.list) { f.t += dt; f.y -= 34 * dt; }
    this.list = this.list.filter((f) => f.t < f.life);
  }

  draw(ctx, camX, camY) {
    ctx.textAlign = 'center';
    ctx.font = 'bold 17px system-ui, sans-serif';
    for (const f of this.list) {
      const a = 1 - f.t / f.life;
      ctx.globalAlpha = clamp(a, 0, 1);
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(0,0,0,0.75)';
      const sx = f.x - camX, sy = f.y - camY;
      ctx.strokeText(f.text, sx, sy);
      ctx.fillStyle = f.color;
      ctx.fillText(f.text, sx, sy);
    }
    ctx.globalAlpha = 1;
  }
}
