// Tiny WebAudio synth: every sound is generated, nothing is loaded.
// The context is created lazily on the first user gesture so autoplay
// policies stay happy. M toggles mute.

export class AudioSys {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.muted = false;
    this._noise = null;
  }

  ensure() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
    const len = this.ctx.sampleRate * 0.5;
    this._noise = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this._noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  _env(gainNode, t0, a, peak, d) {
    const g = gainNode.gain;
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(Math.max(peak, 0.0001), t0 + a);
    g.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  _tone(freq, type, a, d, peak = 0.2, slideTo = null) {
    if (!this.ctx || this.muted) return;
    const t0 = this.ctx.currentTime;
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, t0);
    if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + a + d);
    this._env(g, t0, a, peak, d);
    o.connect(g); g.connect(this.master);
    o.start(t0); o.stop(t0 + a + d + 0.05);
  }

  _noiseBurst(a, d, peak = 0.25, filterFreq = 800) {
    if (!this.ctx || this.muted || !this._noise) return;
    const t0 = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this._noise;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    this._env(g, t0, a, peak, d);
    src.connect(f); f.connect(g); g.connect(this.master);
    src.start(t0); src.stop(t0 + a + d + 0.05);
  }

  chop()    { this._noiseBurst(0.005, 0.12, 0.3, 500); this._tone(140, 'triangle', 0.005, 0.1, 0.15, 70); }
  mine()    { this._noiseBurst(0.005, 0.1, 0.28, 1400); this._tone(220, 'square', 0.005, 0.08, 0.08, 120); }
  pick()    { this._tone(520, 'sine', 0.005, 0.09, 0.14, 760); }
  pickup()  { this._tone(660, 'sine', 0.005, 0.08, 0.12); this._tone(880, 'sine', 0.02, 0.1, 0.1); }
  craft()   { this._tone(523, 'triangle', 0.01, 0.15, 0.14); this._tone(784, 'triangle', 0.05, 0.2, 0.14); }
  build()   { this._noiseBurst(0.01, 0.15, 0.22, 400); this._tone(180, 'triangle', 0.01, 0.18, 0.16, 90); }
  eat()     { this._tone(300, 'sine', 0.01, 0.08, 0.12, 200); this._tone(360, 'sine', 0.06, 0.08, 0.1, 240); }
  hurt()    { this._tone(160, 'sawtooth', 0.005, 0.18, 0.2, 60); this._noiseBurst(0.005, 0.12, 0.2, 300); }
  wolfHit() { this._tone(300, 'sawtooth', 0.005, 0.12, 0.14, 140); }
  wolfDie() { this._tone(400, 'sawtooth', 0.01, 0.4, 0.16, 60); this._noiseBurst(0.01, 0.3, 0.2, 500); }
  growl()   { this._tone(90, 'sawtooth', 0.05, 0.5, 0.1, 60); this._noiseBurst(0.05, 0.4, 0.08, 200); }
  chime(dawn) {
    const base = dawn ? 523 : 392;
    this._tone(base, 'sine', 0.02, 0.5, 0.14);
    this._tone(base * 1.5, 'sine', 0.1, 0.6, 0.12);
    if (dawn) this._tone(base * 2, 'sine', 0.2, 0.7, 0.1);
  }
  step()    { this._noiseBurst(0.003, 0.04, 0.04, 900); }
  ui()      { this._tone(700, 'sine', 0.003, 0.05, 0.08); }
}
