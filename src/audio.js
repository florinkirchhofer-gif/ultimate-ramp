// Alle Klänge werden live erzeugt, es gibt keine Audiodateien.
const ENGINE = {
  starter: { base: 34, span: 62, tone: 700, rough: 0.5, gears: 4, gain: 0.8 },
  sports: { base: 46, span: 105, tone: 1300, rough: 0.25, gears: 6, gain: 0.8 },
  muscle: { base: 27, span: 60, tone: 950, rough: 0.75, gears: 5, gain: 1.05 },
  super: { base: 58, span: 150, tone: 1900, rough: 0.18, gears: 7, gain: 0.75 },
  hyper: { base: 62, span: 175, tone: 2300, rough: 0.2, gears: 7, gain: 0.75 },
  future: { base: 110, span: 420, tone: 2600, rough: 0.0, gears: 1, gain: 0.5 },
};

export class Sound {
  constructor() { this.enabled = true; this.volume = 0.7; this.ctx = null; }

  /** Browser erlauben Ton erst nach einer Eingabe. */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { this.ctx = new AC(); } catch { return; }
      this.build();
    }
    if (this.ctx.state === 'suspended' && !document.hidden) this.ctx.resume().catch(() => {});
  }
  suspend() { this.ctx?.suspend().catch(() => {}); }

  set(enabled, volume) {
    this.enabled = enabled; this.volume = volume;
    if (this.ctx) this.master.gain.setTargetAtTime(enabled ? volume * volume : 0, this.ctx.currentTime, 0.03);
  }

  build() {
    const c = this.ctx, node = (n, to) => { n.connect(to); return n; };
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 5; comp.connect(c.destination);
    this.master = c.createGain(); this.master.gain.value = this.enabled ? this.volume ** 2 : 0; this.master.connect(comp);
    const len = c.sampleRate * 2, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    this.noise = buf;

    this.drive = node(c.createGain(), this.master); this.drive.gain.value = 0;
    // Motor: drei Oszillatoren durch Verzerrer und Tiefpass
    this.eGain = node(c.createGain(), this.drive); this.eGain.gain.value = 0;
    this.eFilter = node(c.createBiquadFilter(), this.eGain); this.eFilter.type = 'lowpass'; this.eFilter.Q.value = 1.2;
    const shaper = node(c.createWaveShaper(), this.eFilter), k = new Float32Array(256); for (let i = 0; i < 256; i++) k[i] = Math.tanh(((i / 128) - 1) * 2.4); shaper.curve = k;
    this.osc = [['sawtooth', 0.34], ['square', 0.22], ['sawtooth', 0.2]].map(([type, g]) => { const o = c.createOscillator(), a = node(c.createGain(), shaper); a.gain.value = g; o.type = type; o.connect(a); o.start(); return o; });
    this.trem = c.createGain(); this.trem.gain.value = 0; this.lfo = c.createOscillator(); this.lfo.type = 'triangle'; this.lfo.connect(this.trem); this.trem.connect(this.eGain.gain); this.lfo.start();
    // Dauerrauschen: Wind, Reifen, Boost
    const loop = (type, f, q) => { const s = c.createBufferSource(); s.buffer = buf; s.loop = true; s.playbackRate.value = 0.8 + Math.random() * 0.4; const fl = c.createBiquadFilter(), g = node(c.createGain(), this.drive); fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl); fl.connect(g); s.start(); return { fl, g }; };
    this.wind = loop('bandpass', 500, 0.6); this.road = loop('lowpass', 220, 0.8); this.jet = loop('bandpass', 700, 0.7); this.jetLow = loop('lowpass', 130, 1);
  }

  startRun(car) { this.type = ENGINE[car]; if (!this.ctx) return; this.osc[0].type = car === 'future' ? 'triangle' : 'sawtooth'; this.osc[1].type = car === 'future' ? 'sine' : 'square'; this.drive.gain.setTargetAtTime(1, this.ctx.currentTime, 0.15); }
  stopRun() { if (this.ctx) this.drive.gain.setTargetAtTime(0, this.ctx.currentTime, 0.25); }

  /** Läuft jedes Bild während der Fahrt */
  engine({ speed, top, throttle, grounded, boost }) {
    if (!this.ctx || !this.type) return;
    const t = this.ctx.currentTime, e = this.type, f = Math.min(1, speed / top), set = (p, v, k = 0.06) => p.setTargetAtTime(v, t, k);
    const g = f * e.gears, gear = Math.min(e.gears - 1, Math.floor(g)), rpm = throttle ? (gear ? 0.45 : 0.12) + (g - gear) * (gear ? 0.55 : 0.88) : 0.08 + f * 0.35;
    const hz = e.base + e.span * Math.min(1.1, rpm) * (grounded || !throttle ? 1 : 1.12);
    set(this.osc[0].frequency, hz); set(this.osc[1].frequency, hz * 0.5); set(this.osc[2].frequency, hz * 1.505);
    set(this.lfo.frequency, hz * 0.25); set(this.trem.gain, e.rough * 0.05);
    set(this.eFilter.frequency, e.tone * (0.35 + rpm)); set(this.eGain.gain, (throttle ? 0.17 : 0.05) * e.gain);
    const w = Math.min(1, speed / 160);
    set(this.wind.g.gain, 0.32 * w ** 1.4 * (grounded ? 0.8 : 1.25)); set(this.wind.fl.frequency, 280 + 1500 * w);
    set(this.road.g.gain, grounded ? 0.34 * Math.min(1, speed / 45) : 0, 0.03); set(this.road.fl.frequency, 110 + 380 * w);
    set(this.jet.g.gain, boost ? 0.42 : 0, 0.05); set(this.jet.fl.frequency, boost ? 1100 : 400, 0.25); set(this.jetLow.g.gain, boost ? 0.7 : 0, 0.05);
  }

  tone(freq, dur, { type = 'sine', gain = 0.2, to, delay = 0, attack = 0.004 } = {}) {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
  }
  burst(freq, dur, { type = 'lowpass', gain = 0.4, to, q = 0.8, delay = 0, attack = 0.004 } = {}) {
    if (!this.ctx || !this.enabled) return;
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; f.type = type; f.Q.value = q; f.frequency.setValueAtTime(freq, t); if (to) f.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(gain, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.02);
  }

  hover() { this.tone(1500, 0.03, { gain: 0.018 }); }
  click() { this.tone(520, 0.06, { type: 'triangle', gain: 0.12, to: 760 }); this.burst(3000, 0.02, { type: 'highpass', gain: 0.05 }); }
  deny() { this.tone(180, 0.14, { type: 'square', gain: 0.06 }); this.tone(140, 0.18, { type: 'square', gain: 0.06, delay: 0.09 }); }
  buy() { for (let i = 0; i < 4; i++) this.burst(2600 + i * 250, 0.035, { type: 'bandpass', gain: 0.35, q: 4, delay: i * 0.05 }); this.burst(190, 0.16, { gain: 0.6, delay: 0.21 }); [784, 1175].forEach((f, i) => this.tone(f, 0.35, { type: 'triangle', gain: 0.13, delay: 0.24 + i * 0.07 })); }
  unlockBig() { [523, 659, 784, 1047, 1319].forEach((f, i) => this.tone(f, 0.55, { type: 'triangle', gain: 0.15, delay: i * 0.09 })); this.burst(200, 0.5, { gain: 0.6 }); }
  start() { this.burst(90, 0.5, { gain: 0.7, to: 320 }); this.tone(70, 0.6, { type: 'sawtooth', gain: 0.14, to: 160 }); }
  jump(v) { this.burst(500, 0.45, { type: 'bandpass', gain: 0.1 + 0.2 * v, to: 1900, q: 0.7, attack: 0.05 }); }
  land(v) { this.burst(170, 0.18 + v * 0.2, { gain: 0.35 + v * 0.8, to: 60 }); this.tone(85, 0.2, { gain: 0.2 + v * 0.3, to: 38 }); this.burst(1900, 0.12, { type: 'bandpass', gain: 0.1 * v + 0.03, q: 1.5, delay: 0.02 }); }
  hit(v) { this.burst(850, 0.14, { type: 'bandpass', gain: 0.3 + v * 0.4, to: 260, q: 0.9 }); this.tone(130, 0.12, { type: 'square', gain: 0.08 + v * 0.08, to: 60 }); }
  crash() { this.burst(1300, 0.5, { gain: 0.9, to: 120 }); this.tone(100, 0.4, { type: 'sawtooth', gain: 0.2, to: 35 }); this.burst(4200, 0.25, { type: 'highpass', gain: 0.14, delay: 0.05 }); }
  scrape() { this.burst(3100, 0.22, { type: 'bandpass', gain: 0.1, q: 3, to: 2200 }); }
  coin(n) { const f = 1050 * 2 ** (Math.min(n, 12) / 12); this.tone(f, 0.09, { type: 'triangle', gain: 0.11 }); this.tone(f * 1.5, 0.2, { type: 'triangle', gain: 0.09, delay: 0.05 }); }
  pad() { this.burst(400, 0.5, { type: 'bandpass', gain: 0.45, to: 2600, attack: 0.03 }); this.tone(170, 0.4, { type: 'sawtooth', gain: 0.07, to: 520 }); }
  perfect() { this.tone(880, 0.16, { type: 'triangle', gain: 0.12 }); this.tone(1320, 0.28, { type: 'triangle', gain: 0.12, delay: 0.08 }); }
  milestone() { [660, 880, 1100].forEach((f, i) => this.tone(f, 0.22, { type: 'triangle', gain: 0.12, delay: i * 0.07 })); }
  empty() { this.tone(330, 0.12, { type: 'square', gain: 0.045 }); this.tone(250, 0.2, { type: 'square', gain: 0.045, delay: 0.14 }); }
  tick(k) { this.tone(700 + 700 * k, 0.03, { type: 'triangle', gain: 0.05 }); }
  cash() { this.tone(1568, 0.5, { type: 'triangle', gain: 0.13 }); this.tone(2093, 0.6, { type: 'triangle', gain: 0.1, delay: 0.07 }); this.burst(5200, 0.12, { type: 'bandpass', gain: 0.14, q: 3 }); }
}
