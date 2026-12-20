// All sound is synthesised with WebAudio — no audio files, no network.
// Engine putter + wind rush follow throttle and speed; chimes, thumps and a
// little victory arpeggio mark the events. M toggles mute.

export class SoundBank {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engine = null;
    this.wind = null;
  }

  /** Must be called from a user gesture at least once. */
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.8;
    this.master.connect(this.ctx.destination);
    this.startEngine();
    this.startWind();
  }

  startEngine() {
    const ctx = this.ctx;
    // Two detuned saws through a lowpass: a small piston engine, roughly.
    const oscA = ctx.createOscillator(); oscA.type = 'sawtooth';
    const oscB = ctx.createOscillator(); oscB.type = 'square';
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass'; filter.frequency.value = 420;
    const gain = ctx.createGain(); gain.gain.value = 0;
    oscA.connect(filter); oscB.connect(filter); filter.connect(gain); gain.connect(this.master);
    oscA.start(); oscB.start();
    this.engine = { oscA, oscB, filter, gain };
  }

  startWind() {
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {           // pinkish noise
      const white = Math.random() * 2 - 1;
      last = last * 0.94 + white * 0.06;
      data[i] = last * 3.2;
    }
    const source = ctx.createBufferSource(); source.buffer = buffer; source.loop = true;
    const filter = ctx.createBiquadFilter(); filter.type = 'bandpass'; filter.frequency.value = 700; filter.Q.value = 0.6;
    const gain = ctx.createGain(); gain.gain.value = 0;
    source.connect(filter); filter.connect(gain); gain.connect(this.master);
    source.start();
    this.wind = { filter, gain };
  }

  /** Called every frame while flying. */
  updateFlight(throttle, speed, flying) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const rpm = 52 + throttle * 118;
    this.engine.oscA.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engine.oscB.frequency.setTargetAtTime(rpm * 0.5 + 2, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
    this.engine.gain.gain.setTargetAtTime(flying ? 0.035 + throttle * 0.075 : 0, t, 0.12);
    this.wind.gain.gain.setTargetAtTime(flying ? Math.min(0.16, speed / 620) : 0, t, 0.15);
    this.wind.filter.frequency.setTargetAtTime(420 + speed * 9, t, 0.15);
  }

  tone(freq, start, dur, type = 'sine', volume = 0.16) {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const osc = ctx.createOscillator(); osc.type = type; osc.frequency.value = freq;
    const gain = ctx.createGain();
    const t0 = ctx.currentTime + start;
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    osc.connect(gain); gain.connect(this.master);
    osc.start(t0); osc.stop(t0 + dur + 0.05);
  }

  ring(centre) {
    this.tone(centre ? 1046 : 880, 0, 0.34, 'sine', 0.18);
    this.tone(centre ? 1568 : 1318, 0.07, 0.4, 'sine', 0.14);
    if (centre) this.tone(2093, 0.14, 0.45, 'triangle', 0.1);
  }
  click() { this.tone(660, 0, 0.07, 'triangle', 0.08); }
  warning() { this.tone(392, 0, 0.16, 'square', 0.05); this.tone(392, 0.2, 0.16, 'square', 0.05); }
  touchdown(soft) {
    this.tone(soft ? 140 : 92, 0, 0.28, 'sine', soft ? 0.14 : 0.26);
    if (soft) { this.tone(523, 0.1, 0.3, 'triangle', 0.1); this.tone(784, 0.2, 0.42, 'triangle', 0.1); }
  }
  crash() {
    if (!this.ctx) return;
    const ctx = this.ctx;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.7, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const source = ctx.createBufferSource(); source.buffer = buffer;
    const filter = ctx.createBiquadFilter(); filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1400, ctx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(90, ctx.currentTime + 0.65);
    const gain = ctx.createGain(); gain.gain.value = 0.5;
    source.connect(filter); filter.connect(gain); gain.connect(this.master);
    source.start();
    this.tone(58, 0, 0.8, 'sine', 0.32);
  }
  victory() {
    [523, 659, 784, 1046, 784, 1046].forEach((f, i) => this.tone(f, i * 0.13, 0.5, 'triangle', 0.14));
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.8;
    return this.muted;
  }
}
