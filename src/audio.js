// Tiny WebAudio synth — no external audio files needed.
export class Sfx {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this._ambient = null;
    this._noiseBuf = null;
  }

  _ensure() {
    if (this.ctx) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) { this.enabled = false; return; }
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.55;
    this.master.connect(this.ctx.destination);
    // white noise buffer
    const len = this.ctx.sampleRate * 1;
    this._noiseBuf = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
    const d = this._noiseBuf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
  }

  resume() {
    this._ensure();
    if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume();
  }

  _env(node, t0, a, d, peak = 1) {
    const g = node.gain;
    g.cancelScheduledValues(t0);
    g.setValueAtTime(0.0001, t0);
    g.exponentialRampToValueAtTime(peak, t0 + a);
    g.exponentialRampToValueAtTime(0.0001, t0 + a + d);
  }

  _osc(type, freq, t0, a, d, peak = 0.3, dest = null) {
    const o = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t0);
    this._env(g, t0, a, d, peak);
    o.connect(g).connect(dest || this.master);
    o.start(t0); o.stop(t0 + a + d + 0.05);
    return o;
  }

  _noise(t0, a, d, peak = 0.3, filterFreq = 1200, type = 'lowpass') {
    const src = this.ctx.createBufferSource();
    src.buffer = this._noiseBuf;
    const f = this.ctx.createBiquadFilter();
    f.type = type; f.frequency.value = filterFreq;
    const g = this.ctx.createGain();
    this._env(g, t0, a, d, peak);
    src.connect(f).connect(g).connect(this.master);
    src.start(t0); src.stop(t0 + a + d + 0.05);
  }

  step() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.005, 0.08, 0.16, 700 + Math.random() * 500, 'bandpass');
  }
  jump() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this._osc('square', 240, t, 0.02, 0.18, 0.12);
    o.frequency.exponentialRampToValueAtTime(620, t + 0.16);
    this._noise(t, 0.01, 0.1, 0.1, 2400, 'highpass');
  }
  land() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.006, 0.16, 0.3, 420);
    this._osc('sine', 90, t, 0.01, 0.14, 0.3);
  }
  clank() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    this._osc('triangle', 1350, t, 0.004, 0.1, 0.2);
    this._noise(t, 0.004, 0.07, 0.18, 5200, 'highpass');
  }
  emp() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this._osc('sawtooth', 1400, t, 0.01, 0.5, 0.22);
    o.frequency.exponentialRampToValueAtTime(60, t + 0.45);
    this._noise(t, 0.02, 0.4, 0.2, 900, 'bandpass');
  }
  hurt() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const o = this._osc('sawtooth', 220, t, 0.01, 0.28, 0.25);
    o.frequency.exponentialRampToValueAtTime(70, t + 0.25);
  }
  pickup() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    this._osc('sine', 880, t, 0.01, 0.1, 0.2);
    this._osc('sine', 1320, t + 0.08, 0.01, 0.16, 0.2);
  }
  kill() {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    this._noise(t, 0.01, 0.3, 0.3, 1600, 'bandpass');
    const o = this._osc('square', 300, t, 0.01, 0.25, 0.12);
    o.frequency.exponentialRampToValueAtTime(50, t + 0.22);
  }
  sting(win) {
    if (!this.enabled || !this.ctx) return;
    const t = this.ctx.currentTime;
    const notes = win ? [523, 659, 784, 1046] : [330, 262, 208, 165];
    notes.forEach((f, i) => this._osc('triangle', f, t + i * 0.14, 0.02, 0.4, 0.22));
  }

  startAmbient() {
    if (!this.enabled || !this._ensure()) return;
    if (this._ambient) return;
    const t = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.value = 0.05;
    const f = this.ctx.createBiquadFilter();
    f.type = 'lowpass'; f.frequency.value = 320;
    const o1 = this.ctx.createOscillator(); o1.type = 'sawtooth'; o1.frequency.value = 55;
    const o2 = this.ctx.createOscillator(); o2.type = 'sawtooth'; o2.frequency.value = 55.7;
    const lfo = this.ctx.createOscillator(); lfo.frequency.value = 0.13;
    const lfoG = this.ctx.createGain(); lfoG.gain.value = 140;
    lfo.connect(lfoG).connect(f.frequency);
    o1.connect(f); o2.connect(f); f.connect(g).connect(this.master);
    o1.start(t); o2.start(t); lfo.start(t);
    this._ambient = { o1, o2, lfo, g };
  }

  stopAmbient() {
    if (!this._ambient) return;
    const { o1, o2, lfo } = this._ambient;
    try { o1.stop(); o2.stop(); lfo.stop(); } catch (_) {}
    this._ambient = null;
  }
}
