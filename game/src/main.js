// Emberlight Vale — main loop and wiring.
// Game states: title -> play -> (game over | victory). ?seed=N fixes the
// valley layout, ?shot=<name> stages a deterministic screenshot scene.

import { VIEW_W, VIEW_H, WORLD_W, WORLD_H } from './config.js';
import { mulberry32, hashSeed } from './rng.js';
import { genWorld, updateWorld } from './world.js';
import { createPlayer, updatePlayer, eat } from './player.js';
import { createClock, updateClock, victoryReached } from './daynight.js';
import { updateGather, tryInteract, attack, interactHint } from './gather.js';
import { updateWolves } from './enemies.js';
import { craft } from './craft.js';
import {
  openBuildMenu, selectBuildable, cancelBuild, updateBuildMode, tryPlace,
} from './build.js';
import { BUILDABLES } from './config.js';
import { Input } from './input.js';
import { AudioSys } from './audio.js';
import { Particles, Floats } from './particles.js';
import { drawWorld, updateCamera } from './render.js';
import { drawHud, drawOverlay } from './hud.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(location.search);
const seedParam = params.get('seed');
const shotName = params.get('shot');

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');

let G = null;

export function createGame(seed) {
  const world = genWorld(seed);
  const g = {
    seed,
    rng: mulberry32(hashSeed(`play:${seed}`)),
    world,
    player: createPlayer(world),
    enemies: [],
    buildings: [],
    clock: createClock(),
    particles: new Particles(),
    floats: new Floats(),
    toasts: [],
    time: 0,
    playStart: 0,
    state: 'title',
    frozen: false,
    shot: null,
    cam: { x: 0, y: 0 },
    input: {
      keys: new Set(), pressed: new Set(),
      mouse: { x: VIEW_W / 2, y: VIEW_H / 2, down: false, clicked: false, rightClicked: false },
      moveVector: () => ({ x: 0, y: 0 }),
      isDown: () => false,
      wasPressed: () => false,
      endFrame: () => {},
    },
    clickQueue: [],
    craftOpen: false,
    buildMenuOpen: false,
    buildMode: null,
    ui: { buttons: [] },
    audio: new AudioSys(),
    _hint: '',
    _buildDef: null,
    _mouseSX: VIEW_W / 2,
    _mouseSY: VIEW_H / 2,
    _night: false,
    toast(text) {
      this.toasts.push({ text, t: 0, life: 1.9 });
      if (this.toasts.length > 4) this.toasts.shift();
    },
  };
  snapCamera(g);
  return g;
}

function snapCamera(g) {
  const p = g.player;
  g.cam.x = Math.max(0, Math.min(WORLD_W - VIEW_W, p.x - VIEW_W / 2));
  g.cam.y = Math.max(0, Math.min(WORLD_H - VIEW_H, p.y - VIEW_H / 2));
}

// One fixed simulation step. Used by the live loop and by shots.js staging.
export function stepGame(g, dt) {
  if (g.frozen || g.state !== 'play') return;
  g.time += dt;

  const events = updateClock(g, dt);
  for (const ev of events) {
    if (ev === 'dawn') {
      g.player.score += 250;
      g.toast(`Day ${g.clock.day} — dawn breaks`);
    } else if (ev === 'dusk') {
      g.toast('Night falls — the wolves are coming');
    }
  }

  const alive = updatePlayer(g, dt, g.input);
  updateGather(g, dt);
  updateWolves(g, dt);
  updateWorld(g.world, dt);
  g.particles.update(dt);
  g.floats.update(dt);

  // Campfire embers drift upward.
  for (const b of g.buildings) {
    if (b.type === 'campfire' && g.rng() < dt * 6) g.particles.ember(b.x, b.y - 18);
  }

  // Toasts age out.
  for (const t of g.toasts) t.t += dt;
  g.toasts = g.toasts.filter((t) => t.t < t.life);

  // Keep the build ghost glued to the mouse in world space.
  const m = g.input.mouse;
  g._mouseSX = m.x; g._mouseSY = m.y;
  if (g.buildMode) {
    g._buildDef = BUILDABLES[g.buildMode.type];
    updateBuildMode(g, m.x + g.cam.x, m.y + g.cam.y);
  } else {
    g._buildDef = null;
  }

  g._hint = interactHint(g);
  g._night = isNightNow(g);

  // Score ticks slowly with survival.
  if (alive) g.player.score += dt * 1.5;

  if (victoryReached(g)) {
    g.state = 'win';
    g.audio.chime(true);
  }
}

function isNightNow(g) {
  const h = g.clock.hour;
  return h >= 22 || h < 6;
}

// Keyboard / mouse actions, processed once per rendered frame.
function handleActions(g) {
  const inp = g.input;
  const p = g.player;

  // Panel buttons get first claim on clicks.
  if (inp.mouse.clicked || inp.mouse.rightClicked) {
    const click = { x: inp.mouse.x, y: inp.mouse.y, button: inp.mouse.rightClicked ? 2 : 1 };
    g.clickQueue.push(click);
  }
  while (g.clickQueue.length) {
    const c = g.clickQueue.shift();
    if (g.state === 'title') { startPlay(g); continue; }
    if (g.state === 'over' || g.state === 'win') continue;
    if (c.button === 2) {
      if (g.buildMode) cancelBuild(g);
      else if (g.buildMenuOpen || g.craftOpen) { g.buildMenuOpen = false; g.craftOpen = false; }
      continue;
    }
    // UI panel buttons (screen space).
    let hit = false;
    if (g.craftOpen || g.buildMenuOpen) {
      for (const b of g.ui.buttons) {
        if (c.x >= b.x && c.x <= b.x + b.w && c.y >= b.y && c.y <= b.y + b.h) {
          if (b.id.startsWith('craft:')) craft(g, b.id.slice(6));
          else if (b.id.startsWith('build:')) selectBuildable(g, b.id.slice(6));
          hit = true;
          break;
        }
      }
      if (!hit) { g.craftOpen = false; g.buildMenuOpen = false; }
      continue;
    }
    // Build placement click.
    if (g.buildMode) {
      g._buildDef = BUILDABLES[g.buildMode.type];
      updateBuildMode(g, c.x + g.cam.x, c.y + g.cam.y);
      tryPlace(g);
      continue;
    }
    // Normal click: gather / attack whatever is in reach.
    tryInteract(g);
  }

  if (g.state === 'title') {
    if (inp.wasPressed('Enter')) startPlay(g);
    return;
  }
  if (g.state === 'over' || g.state === 'win') {
    if (inp.wasPressed('KeyR')) resetRun(g);
    return;
  }
  if (g.frozen) return;

  if (inp.wasPressed('KeyE')) tryInteract(g);
  if (inp.wasPressed('Space')) { attack(g); inp.pressed.delete('Space'); }
  if (inp.wasPressed('KeyB')) openBuildMenu(g);
  if (inp.wasPressed('KeyC')) {
    g.craftOpen = !g.craftOpen;
    if (g.craftOpen) g.buildMenuOpen = false;
    g.buildMode = null;
    g.audio.ui();
  }
  if (inp.wasPressed('KeyM')) {
    const m = g.audio.toggleMute();
    g.toast(m ? 'Muted (M)' : 'Sound on (M)');
  }
  if (inp.wasPressed('Escape')) {
    if (g.buildMode) cancelBuild(g);
    else { g.craftOpen = false; g.buildMenuOpen = false; }
  }
  if (inp.wasPressed('Digit2')) {
    if (p.hasTorch) {
      p.torchLit = !p.torchLit;
      g.toast(p.torchLit ? 'Torch lit' : 'Torch out');
      g.audio.ui();
    } else {
      g.toast('No torch — craft one (C), 1 wood');
      g.audio.ui();
    }
  }
  if (inp.wasPressed('Digit5')) eat(g);
  if (inp.wasPressed('Digit3')) g.toast(`Wood: ${p.inv.wood}`);
  if (inp.wasPressed('Digit4')) g.toast(`Stone: ${p.inv.stone}`);
}

function startPlay(g) {
  g.audio.ensure();
  g.state = 'play';
  g.playStart = g.time;
  g.toast('Day 1 — gather wood, stone and berries');
}

function resetRun(g) {
  const s = g.seed;
  const fresh = createGame(s);
  fresh.input = g.input; // keep the live input device
  fresh.state = 'play';
  fresh.playStart = 0;
  Object.assign(g, fresh);
  g.state = 'play';
  snapCamera(g);
  g.toast('A new dawn over the vale');
}

// ---------------------------------------------------------------- boot

const baseSeed = seedParam ?? `vale-${Date.now() % 100000}`;
G = createGame(baseSeed);
window.__game = G; // debug/QA handle (read-only use)

const input = new Input(canvas);
input.onKey = () => { if (G) G.audio.ensure(); };
input.onCanvasClick = () => { if (G) G.audio.ensure(); };
G.input = {
  keys: input.keys,
  pressed: input.pressed,
  mouse: input.mouse,
  moveVector: () => input.moveVector(),
  isDown: (c) => input.isDown(c),
  wasPressed: (c) => input.wasPressed(c),
  endFrame: () => input.endFrame(),
};
// ?shot=<name> staging: run the autopilot, then freeze on the composed frame.
if (shotName) {
  stageShot(G, shotName, stepGame);
  G.state = 'play';
  G.frozen = true;
  G.shot = shotName;
  snapCamera(G);
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  handleActions(G);
  stepGame(G, dt);
  updateCamera(G, dt);

  ctx.clearRect(0, 0, VIEW_W, VIEW_H);
  drawWorld(ctx, G);
  drawHud(ctx, G);
  drawOverlay(ctx, G);

  G.input.endFrame();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
