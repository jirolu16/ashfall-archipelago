// audio.js — procedural WebAudio: radial engine, wind rush, ring chimes, splash and thud.
export class FlightAudio {
  constructor() { this.ctx = null; this.muted = false; }
  start() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      this.ctx = ctx;
      this.master = ctx.createGain(); this.master.gain.value = 0.5; this.master.connect(ctx.destination);
      // Engine: sawtooth + sub oscillator through a lowpass, pitch follows throttle.
      this.engineOsc = ctx.createOscillator(); this.engineOsc.type = 'sawtooth';
      this.engineSub = ctx.createOscillator(); this.engineSub.type = 'square';
      this.engineFilter = ctx.createBiquadFilter(); this.engineFilter.type = 'lowpass'; this.engineFilter.frequency.value = 420;
      this.engineGain = ctx.createGain(); this.engineGain.gain.value = 0.0;
      this.engineOsc.connect(this.engineFilter); this.engineSub.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain); this.engineGain.connect(this.master);
      this.engineOsc.start(); this.engineSub.start();
      // Wind: filtered noise, gain follows airspeed.
      const len = ctx.sampleRate * 2, buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
      this.windSrc = ctx.createBufferSource(); this.windSrc.buffer = buf; this.windSrc.loop = true;
      this.windFilter = ctx.createBiquadFilter(); this.windFilter.type = 'bandpass'; this.windFilter.frequency.value = 700;
      this.windGain = ctx.createGain(); this.windGain.gain.value = 0;
      this.windSrc.connect(this.windFilter); this.windFilter.connect(this.windGain); this.windGain.connect(this.master);
      this.windSrc.start();
    } catch (e) { this.ctx = null; }
  }
  update(throttle, speed, flying) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const rpm = 38 + throttle * 92;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.08);
    this.engineSub.frequency.setTargetAtTime(rpm / 2, t, 0.08);
    this.engineFilter.frequency.setTargetAtTime(300 + throttle * 900, t, 0.1);
    this.engineGain.gain.setTargetAtTime(flying && !this.muted ? 0.05 + throttle * 0.1 : 0, t, 0.12);
    this.windGain.gain.setTargetAtTime(flying && !this.muted ? Math.min(0.16, speed / 700) : 0, t, 0.15);
    this.windFilter.frequency.setTargetAtTime(420 + speed * 7, t, 0.15);
  }
  tone(freq, dur, type = 'sine', gain = 0.16, when = 0) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime + when;
    const osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = type; osc.frequency.value = freq;
    g.gain.setValueAtTime(gain, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    osc.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + dur + 0.02);
  }
  ringChime(combo) { this.tone(880 + combo * 60, 0.35, 'sine', 0.18); this.tone(1320 + combo * 60, 0.4, 'sine', 0.12, 0.07); }
  dropWhistle() { if (!this.ctx || this.muted) return;
    const ctx = this.ctx, t = ctx.currentTime, osc = ctx.createOscillator(), g = ctx.createGain();
    osc.type = 'sine'; osc.frequency.setValueAtTime(1500, t);
    osc.frequency.exponentialRampToValueAtTime(420, t + 1.1);
    g.gain.setValueAtTime(0.07, t); g.gain.exponentialRampToValueAtTime(0.001, t + 1.15);
    osc.connect(g); g.connect(this.master); osc.start(t); osc.stop(t + 1.2); }
  splash() { this.tone(180, 0.5, 'triangle', 0.2); this.tone(95, 0.7, 'sine', 0.22, 0.05); }
  thud() { this.tone(62, 0.6, 'sine', 0.32); this.tone(140, 0.3, 'triangle', 0.16); }
  fanfare() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.5, 'triangle', 0.16, i * 0.13)); }
  warning() { this.tone(1175, 0.14, 'square', 0.05); }
  toggleMute() { this.muted = !this.muted; return this.muted; }
}
