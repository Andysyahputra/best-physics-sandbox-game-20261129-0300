// CYMATICA — systems/audio.js
// One job: WebAudio synthesis, no audio files. A master hum at the global
// frequency whose gain follows total system energy; placement plinks,
// stress noise, lock triads, collapse glissandi, pulser drops and
// resonator pads. Created lazily on the first user gesture; silent until
// then (and silent in headless screenshot runs, which never gesture).

import { AUDIO } from '../data/constants.js';

export class AudioEngine {
  constructor() {
    this.ctx = null; // AudioContext, created on first user gesture
    this.master = null;
    this.humOsc = null;
    this.humGain = null;
    this.filter = null;
    this.enabled = true;
    this.collapseVoices = 0;
  }

  /** Create the context + master chain. Call from a user gesture only. */
  ensure() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      this.ctx = new AC();
      this.filter = this.ctx.createBiquadFilter();
      this.filter.type = 'lowpass';
      this.filter.frequency.value = 2400;
      this.master = this.ctx.createGain();
      this.master.gain.value = AUDIO.masterGain;
      this.master.connect(this.filter);
      this.filter.connect(this.ctx.destination);
      // Master hum: a sine at the global frequency, gain follows energy.
      this.humOsc = this.ctx.createOscillator();
      this.humOsc.type = 'sine';
      this.humOsc.frequency.value = 47;
      this.humGain = this.ctx.createGain();
      this.humGain.gain.value = 0;
      this.humOsc.connect(this.humGain);
      this.humGain.connect(this.master);
      this.humOsc.start();
      return true;
    } catch {
      this.ctx = null;
      return false;
    }
  }

  /** True when the context exists and is running. */
  get ready() {
    return !!this.ctx && this.ctx.state === 'running';
  }

  /** Track the dial: hum pitch = global frequency, gain = system energy. */
  setHum(freqHz, energy01) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    this.humOsc.frequency.setTargetAtTime(Math.max(20, freqHz), t, 0.08);
    this.humGain.gain.setTargetAtTime(AUDIO.humBaseGain + energy01 * 0.14, t, 0.15);
  }

  /** Short FM plink on placement; pitch rises with the part's mass. */
  plink(massKg) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const base = AUDIO.plinkBaseHz * (1 + Math.min(2, massKg / 4));
    const osc = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = base;
    mod.type = 'sine';
    mod.frequency.value = base * 2.01;
    modGain.gain.setValueAtTime(base * 0.6, t);
    modGain.gain.exponentialRampToValueAtTime(1, t + 0.09);
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
    mod.connect(modGain);
    modGain.connect(osc.frequency);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    mod.start(t);
    osc.stop(t + 0.25);
    mod.stop(t + 0.25);
  }

  /** Granular stress noise: density follows strut stress. */
  stressTick(stress01) {
    if (!this.ready || stress01 < 0.55) return;
    const t = this.ctx.currentTime;
    const len = 0.03 + Math.random() * 0.03;
    const buffer = this.ctx.createBuffer(1, Math.floor(this.ctx.sampleRate * len), this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    const bp = this.ctx.createBiquadFilter();
    bp.type = 'bandpass';
    bp.frequency.value = 900 + stress01 * 2200;
    bp.Q.value = 2.5;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.05 + stress01 * 0.12;
    src.connect(bp);
    bp.connect(gain);
    gain.connect(this.master);
    src.start(t);
  }

  /** Major triad when a node settles into an antinode lock. */
  lockChord() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    [0, 4, 7].forEach((semi, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.value = 330 * Math.pow(2, semi / 12);
      gain.gain.setValueAtTime(0.0001, t + i * 0.02);
      gain.gain.exponentialRampToValueAtTime(0.16, t + i * 0.02 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.7);
      osc.connect(gain);
      gain.connect(this.master);
      osc.start(t + i * 0.02);
      osc.stop(t + 0.75);
    });
  }

  /** Descending gliss, one voice per break, detuned per voice count. */
  collapseGliss() {
    if (!this.ready) return;
    this.collapseVoices = Math.min(6, this.collapseVoices + 1);
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(AUDIO.collapseStartHz + this.collapseVoices * 40, t);
    osc.frequency.exponentialRampToValueAtTime(AUDIO.collapseEndHz, t + 0.6);
    gain.gain.setValueAtTime(0.22, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.65);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.7);
    setTimeout(() => { this.collapseVoices = Math.max(0, this.collapseVoices - 1); }, 650);
  }

  /** Pulser burst: click + fast 60 -> 20 Hz sine drop. */
  pulserBurst() {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(AUDIO.pulserDropFrom, t);
    osc.frequency.exponentialRampToValueAtTime(AUDIO.pulserDropTo, t + 0.28);
    gain.gain.setValueAtTime(0.5, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.32);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    osc.stop(t + 0.35);
  }

  /** Resonator ring: slow-attack FM pad at the nearest harmonic. */
  resonatorPad(harmonicHz) {
    if (!this.ready) return;
    const t = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const mod = this.ctx.createOscillator();
    const modGain = this.ctx.createGain();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = harmonicHz;
    mod.type = 'sine';
    mod.frequency.value = harmonicHz * 1.5;
    modGain.gain.value = harmonicHz * 0.25;
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.linearRampToValueAtTime(0.14, t + 0.5);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 2.2);
    mod.connect(modGain);
    modGain.connect(osc.frequency);
    osc.connect(gain);
    gain.connect(this.master);
    osc.start(t);
    mod.start(t);
    osc.stop(t + 2.3);
    mod.stop(t + 2.3);
  }
}
