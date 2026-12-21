// Synthesised sound for Moonlit Rescue: engine, wind, beacon chimes,
// supply-drop thumps and the little fanfare when a camp is reached.
// Everything is WebAudio oscillators and filtered noise, no audio files.

export class RescueSound {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.engineOsc = null;
    this.engineGain = null;
    this.windGain = null;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === "suspended") this.ctx.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    const ctx = this.ctx;

    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.master.connect(ctx.destination);

    // Engine: two detuned saws through a lowpass, pitch follows throttle.
    this.engineOsc = ctx.createOscillator();
    this.engineOsc.type = "sawtooth";
    this.engineOsc.frequency.value = 62;
    this.engineOsc2 = ctx.createOscillator();
    this.engineOsc2.type = "square";
    this.engineOsc2.frequency.value = 31;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = "lowpass";
    engineFilter.frequency.value = 420;
    this.engineGain = ctx.createGain();
    this.engineGain.gain.value = 0;
    this.engineOsc.connect(engineFilter);
    this.engineOsc2.connect(engineFilter);
    engineFilter.connect(this.engineGain);
    this.engineGain.connect(this.master);
    this.engineOsc.start();
    this.engineOsc2.start();

    // Wind: looping noise buffer through a bandpass, gain follows speed.
    const len = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < len; i++) {
      const white = Math.random() * 2 - 1;
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const windFilter = ctx.createBiquadFilter();
    windFilter.type = "bandpass";
    windFilter.frequency.value = 700;
    windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0;
    noise.connect(windFilter);
    windFilter.connect(this.windGain);
    this.windGain.connect(this.master);
    noise.start();
  }

  update(throttle, speedKnots, running) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    const engineLevel = this.muted || !running ? 0 : 0.028 + throttle * 0.075;
    const windLevel = this.muted || !running ? 0 : Math.min(0.16, speedKnots / 900);
    this.engineGain.gain.setTargetAtTime(engineLevel, t, 0.12);
    this.windGain.gain.setTargetAtTime(windLevel, t, 0.2);
    const rpm = 52 + throttle * 88;
    this.engineOsc.frequency.setTargetAtTime(rpm, t, 0.1);
    this.engineOsc2.frequency.setTargetAtTime(rpm / 2, t, 0.1);
  }

  tone(freq, dur, type, gain, when, slideTo) {
    if (!this.ctx || this.muted) return;
    const ctx = this.ctx;
    const start = ctx.currentTime + (when || 0);
    const osc = ctx.createOscillator();
    osc.type = type || "sine";
    osc.frequency.setValueAtTime(freq, start);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, start + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, start);
    g.gain.linearRampToValueAtTime(gain || 0.12, start + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(g);
    g.connect(this.master);
    osc.start(start);
    osc.stop(start + dur + 0.05);
  }

  beacon(combo) {
    const base = 523 * Math.pow(1.059, Math.min(combo, 8));
    this.tone(base, 0.35, "sine", 0.14, 0);
    this.tone(base * 1.5, 0.45, "sine", 0.1, 0.07);
  }

  drop() {
    this.tone(880, 0.7, "sine", 0.07, 0, 220);
  }

  delivered(bullseye) {
    const notes = bullseye ? [659, 784, 988, 1319] : [587, 740, 880];
    notes.forEach((n, i) => this.tone(n, 0.4, "triangle", 0.13, i * 0.09));
  }

  thud() {
    this.tone(90, 0.35, "sine", 0.22, 0, 45);
  }

  alarm() {
    this.tone(1175, 0.16, "square", 0.05, 0);
    this.tone(1175, 0.16, "square", 0.05, 0.22);
  }

  fanfare() {
    [523, 659, 784, 1047].forEach((n, i) =>
      this.tone(n, 0.55, "triangle", 0.14, i * 0.13));
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }
}
