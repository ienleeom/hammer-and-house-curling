// audio.js — synthesized ice sounds with WebAudio. No audio files, no
// network: sliding rumble, stone clicks, sweeping swishes and a score chime
// are all generated from oscillators and filtered noise.

export class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.slideNodes = null;
    this.lastSweepAt = 0;
  }

  // Browsers require a user gesture before audio; call on first input.
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    this.ctx = new AC();
    this.master = this.ctx.createGain();
    this.master.gain.value = 0.5;
    this.master.connect(this.ctx.destination);
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.master) this.master.gain.value = this.muted ? 0 : 0.5;
    return this.muted;
  }

  noiseBuffer(seconds = 1) {
    const rate = this.ctx.sampleRate;
    const buffer = this.ctx.createBuffer(1, rate * seconds, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  // Continuous low rumble while a stone slides; level follows its speed.
  setSlideLevel(speed) {
    if (!this.ctx || this.muted) return;
    if (speed > 12 && !this.slideNodes) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer(2);
      src.loop = true;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 320;
      const gain = this.ctx.createGain(); gain.gain.value = 0;
      src.connect(filter).connect(gain).connect(this.master);
      src.start();
      this.slideNodes = { src, gain };
    }
    if (this.slideNodes) {
      const target = Math.min(0.16, speed / 2600);
      this.slideNodes.gain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.08);
      if (speed <= 12) {
        const nodes = this.slideNodes;
        this.slideNodes = null;
        setTimeout(() => { try { nodes.src.stop(); } catch { /* already stopped */ } }, 250);
      }
    }
  }

  // Granite-on-granite click, louder and brighter with impact speed.
  collide(impactSpeed) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(620 + Math.min(500, impactSpeed * 1.6), t);
    osc.frequency.exponentialRampToValueAtTime(210, t + 0.09);
    const gain = this.ctx.createGain();
    const level = Math.min(0.5, 0.08 + impactSpeed / 420);
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.14);
    osc.connect(gain).connect(this.master);
    osc.start(t); osc.stop(t + 0.16);
  }

  // Short band-passed noise swish for each broom stroke.
  sweep() {
    if (!this.ctx || this.muted) return;
    const now = performance.now();
    if (now - this.lastSweepAt < 260) return;
    this.lastSweepAt = now;
    const t = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer(0.3);
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass'; filter.frequency.value = 1500; filter.Q.value = 0.7;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.001, t);
    gain.gain.exponentialRampToValueAtTime(0.12, t + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    src.connect(filter).connect(gain).connect(this.master);
    src.start(t); src.stop(t + 0.3);
  }

  release() { this.blip(330, 0.08, 0.1); }
  score() { this.blip(523, 0.16, 0.16); setTimeout(() => this.blip(784, 0.22, 0.16), 140); }

  blip(freq, seconds, level) {
    if (!this.ctx || this.muted) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    osc.type = 'sine'; osc.frequency.value = freq;
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(level, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain).connect(this.master);
    osc.start(t); osc.stop(t + seconds + 0.02);
  }
}
