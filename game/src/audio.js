// Synthesised sound: a piston-engine drone and wind noise that follow speed and throttle, plus
// short cues for beacons, warnings, touchdown and crashes. No audio files, no network.

export class KestrelAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engine = null;
    this.wind = null;
    this.muted = false;
    this.started = false;
  }

  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.5;
      this.master.connect(this.ctx.destination);

      // Engine: two detuned oscillators through a low-pass filter.
      const osc1 = this.ctx.createOscillator();
      const osc2 = this.ctx.createOscillator();
      osc1.type = 'sawtooth';
      osc2.type = 'triangle';
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      filter.Q.value = 1.4;
      const eg = this.ctx.createGain();
      eg.gain.value = 0;
      osc1.connect(filter);
      osc2.connect(filter);
      filter.connect(eg);
      eg.connect(this.master);
      osc1.start();
      osc2.start();

      // Wind: looped white noise through a band-pass.
      const len = Math.floor(this.ctx.sampleRate * 2);
      const buffer = this.ctx.createBuffer(1, len, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      let seed = 12345;
      for (let i = 0; i < len; i += 1) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        data[i] = (seed / 0x7fffffff) * 2 - 1;
      }
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      noise.loop = true;
      const bp = this.ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 640;
      bp.Q.value = 0.7;
      const wg = this.ctx.createGain();
      wg.gain.value = 0;
      noise.connect(bp);
      bp.connect(wg);
      wg.connect(this.master);
      noise.start();

      this.engine = { osc1, osc2, filter, gain: eg };
      this.wind = { noise, bp, gain: wg };
      this.started = true;
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.setTargetAtTime(this.muted ? 0 : 0.5, this.ctx.currentTime, 0.05);
  }

  setEngine({ speed = 0, throttle = 0, boost = false, running = true }) {
    if (!this.ctx || !this.engine) return;
    const t = this.ctx.currentTime;
    const sp = Math.max(0, Math.min(1.3, speed / 70));
    const base = 58 + sp * 110 + throttle * 46 + (boost ? 34 : 0);
    const vol = running ? 0.05 + throttle * 0.12 + sp * 0.06 + (boost ? 0.05 : 0) : 0;
    this.engine.osc1.frequency.setTargetAtTime(base, t, 0.08);
    this.engine.osc2.frequency.setTargetAtTime(base * 0.503, t, 0.08);
    this.engine.filter.frequency.setTargetAtTime(320 + throttle * 900 + sp * 420, t, 0.1);
    this.engine.gain.gain.setTargetAtTime(vol, t, 0.12);
    this.wind.gain.gain.setTargetAtTime(running ? 0.02 + sp * 0.09 : 0, t, 0.15);
    this.wind.bp.frequency.setTargetAtTime(480 + sp * 900, t, 0.15);
  }

  blip(freq, duration = 0.12, type = 'sine', gain = 0.18, slideTo = null) {
    if (!this.ctx || !this.master) return;
    try {
      const t = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration);
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(gain, t + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t + duration);
      osc.connect(g);
      g.connect(this.master);
      osc.start(t);
      osc.stop(t + duration + 0.03);
    } catch {}
  }

  event(type) {
    if (!this.ctx || this.muted) return;
    if (type === 'ring') {
      this.blip(880, 0.14, 'sine', 0.16, 1320);
      setTimeout(() => this.blip(1320, 0.16, 'sine', 0.1), 70);
    } else if (type === 'select') {
      this.blip(520, 0.06, 'triangle', 0.1);
    } else if (type === 'start' || type === 'liftoff') {
      this.blip(330, 0.22, 'triangle', 0.14, 660);
    } else if (type === 'all-clear') {
      this.blip(660, 0.16, 'sine', 0.15, 990);
      setTimeout(() => this.blip(990, 0.22, 'sine', 0.12), 120);
    } else if (type === 'miss' || type === 'fuel-out') {
      this.blip(240, 0.28, 'square', 0.1, 140);
    } else if (type === 'touchdown') {
      this.blip(140, 0.2, 'triangle', 0.18, 80);
      setTimeout(() => this.blip(2100, 0.05, 'square', 0.05), 30);
    } else if (type === 'landed') {
      this.blip(523, 0.16, 'sine', 0.14);
      setTimeout(() => this.blip(784, 0.22, 'sine', 0.13), 130);
    } else if (type === 'crash') {
      this.blip(90, 0.7, 'sawtooth', 0.24, 38);
      this.blip(160, 0.5, 'square', 0.14, 50);
    }
  }
}
