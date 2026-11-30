// Keyboard + mouse input. Keys use KeyboardEvent.code so layouts stay sane.
// main.js calls endFrame() once per frame after handling pressed/click flags.

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();          // currently held
    this.pressed = new Set();       // went down this frame
    this.mouse = { x: 0, y: 0, down: false, clicked: false, rightClicked: false };
    this.onCanvasClick = null;      // (x, y, button) => void, canvas coords
    this.onKey = null;              // (code, down) => void, for UI shortcuts

    window.addEventListener('keydown', (e) => {
      if (e.repeat) return;
      this.keys.add(e.code);
      this.pressed.add(e.code);
      if (this.onKey) this.onKey(e.code, true);
      if (GAME_KEYS.has(e.code)) e.preventDefault();
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.code);
      if (this.onKey) this.onKey(e.code, false);
    });
    window.addEventListener('blur', () => { this.keys.clear(); this.mouse.down = false; });

    canvas.addEventListener('mousemove', (e) => {
      const p = toCanvas(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
    });
    canvas.addEventListener('mousedown', (e) => {
      const p = toCanvas(e);
      this.mouse.x = p.x; this.mouse.y = p.y;
      this.mouse.down = true;
      if (e.button === 0) this.mouse.clicked = true;
      if (e.button === 2) this.mouse.rightClicked = true;
      if (this.onCanvasClick) this.onCanvasClick(p.x, p.y, e.button);
    });
    window.addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.down = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  isDown(code) { return this.keys.has(code); }
  wasPressed(code) { return this.pressed.has(code); }

  // Movement vector from WASD / arrows. y is negative when moving up.
  moveVector() {
    let x = 0, y = 0;
    if (this.isDown('KeyW') || this.isDown('ArrowUp')) y -= 1;
    if (this.isDown('KeyS') || this.isDown('ArrowDown')) y += 1;
    if (this.isDown('KeyA') || this.isDown('ArrowLeft')) x -= 1;
    if (this.isDown('KeyD') || this.isDown('ArrowRight')) x += 1;
    if (x !== 0 && y !== 0) { const s = Math.SQRT1_2; x *= s; y *= s; }
    return { x, y };
  }

  endFrame() {
    this.pressed.clear();
    this.mouse.clicked = false;
    this.mouse.rightClicked = false;
  }
}

const GAME_KEYS = new Set([
  'KeyW', 'KeyA', 'KeyS', 'KeyD',
  'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight',
  'KeyE', 'KeyB', 'KeyC', 'KeyM', 'KeyR', 'Space',
  'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5',
  'Enter', 'Escape',
]);

function toCanvas(e) {
  const r = e.target.getBoundingClientRect();
  return {
    x: (e.clientX - r.left) / r.width * 1280,
    y: (e.clientY - r.top) / r.height * 800,
  };
}
