// CYMATICA — core/wavefield.js
// One job: the standing-wave solver. Emitters, pulsers and lenses shape a
// scalar wavefield h(x, y, t) over the world; nodes feel its gradient and
// lock to its antinodes. Pure math: no rendering, no DOM.

import { FREQUENCY } from '../data/constants.js';

/**
 * A wave source in the field. Sources are plain objects so the physics and
 * the renderer can share them without importing part classes:
 *   { kind: 'emitter'|'pulser'|'lens', x, y, freq, phase, amp, angle, focus }
 */
export class Wavefield {
  constructor() {
    this.time = 0; // seconds of simulated wave time
    this.sources = []; // live sources, rebuilt each step by the simulation
    this.mode = 'height'; // visualisation mode: height | phase | energy
  }

  /** Replace the live source list (the simulation owns the parts). */
  setSources(sources) {
    this.sources = sources;
  }

  /** Advance wave time by dt seconds. */
  step(dt) {
    this.time += dt;
  }

  /**
   * Standing-wave height at world point (x, y): the sum of every source's
   * contribution. Emitters radiate a decaying standing wave; pulsers add a
   * travelling burst that fades with distance from its front; lenses add a
   * focused gaussian bump at their focal point.
   */
  heightAt(x, y) {
    let h = 0;
    const t = this.time;
    for (const s of this.sources) {
      const dx = x - s.x;
      const dy = y - s.y;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (s.kind === 'emitter') {
        const k = (2 * Math.PI * s.freq) / 34; // wave number (34 m/s wave speed)
        const envelope = Math.exp(-(d * d) / (s.range * s.range));
        h += s.amp * envelope * Math.sin(k * d - 2 * Math.PI * s.freq * t + s.phase);
      } else if (s.kind === 'pulser') {
        // Travelling burst: a ring expanding from the pulser since its fire time.
        const age = t - s.firedAt;
        if (age >= 0 && age < 1.4) {
          const front = age * 14; // m/s
          const band = Math.exp(-((d - front) * (d - front)) / 0.8);
          h += s.amp * band * Math.sin(2 * Math.PI * (d - front) * 1.4);
        }
      } else if (s.kind === 'lens') {
        // Focal hotspot: a gaussian bump at the focal point along the lens angle.
        const fx = s.x + Math.cos(s.angle) * s.focus;
        const fy = s.y + Math.sin(s.angle) * s.focus;
        const fdx = x - fx;
        const fdy = y - fy;
        const fd = fdx * fdx + fdy * fdy;
        h += s.amp * 1.2 * Math.exp(-fd / 1.1) * Math.sin(2 * Math.PI * s.freq * t + s.phase);
      }
    }
    return h;
  }

  /**
   * Numerical gradient of the field at (x, y): the direction a node is
   * pushed. Central differences with a 0.12 m probe.
   */
  gradientAt(x, y) {
    const e = 0.12;
    const gx = (this.heightAt(x + e, y) - this.heightAt(x - e, y)) / (2 * e);
    const gy = (this.heightAt(x, y + e) - this.heightAt(x, y - e)) / (2 * e);
    return { gx, gy };
  }

  /**
   * Local field energy at (x, y): squared height plus squared gradient,
   * a cheap proxy for "how loud the field is here". Used for the energy
   * visualisation mode and for resonator charging.
   */
  energyAt(x, y) {
    const h = this.heightAt(x, y);
    const { gx, gy } = this.gradientAt(x, y);
    return h * h + 0.12 * (gx * gx + gy * gy);
  }

  /**
   * Find the nearest antinode to (x, y): the local maximum of |height|.
   * Hill-climbs from the point in 8 directions; returns {x, y, strength}
   * or null when the field is flat there.
   */
  nearestAntinode(x, y, maxRadius = 3.2) {
    let best = { x, y, strength: Math.abs(this.heightAt(x, y)) };
    let step = 0.4;
    let cx = x;
    let cy = y;
    for (let iter = 0; iter < 14; iter++) {
      let improved = false;
      for (let a = 0; a < 8; a++) {
        const ang = (a / 8) * Math.PI * 2;
        const nx = cx + Math.cos(ang) * step;
        const ny = cy + Math.sin(ang) * step;
        const s = Math.abs(this.heightAt(nx, ny));
        if (s > best.strength) {
          best = { x: nx, y: ny, strength: s };
          cx = nx;
          cy = ny;
          improved = true;
        }
      }
      if (!improved) step *= 0.5;
      if (step < 0.02) break;
      const moved = Math.hypot(cx - x, cy - y);
      if (moved > maxRadius) break;
    }
    return best.strength > 0.12 ? best : null;
  }

  /**
   * Interference value at (x, y) for puzzle matching: the field height
   * normalised to -1..1, sampled by the goals system against a ghost
   * target pattern.
   */
  patternAt(x, y) {
    const h = this.heightAt(x, y);
    return Math.max(-1, Math.min(1, h / 1.8));
  }

  /** Global dial frequency in Hz, clamped to the dial range. */
  static clampFrequency(hz) {
    return Math.max(FREQUENCY.min, Math.min(FREQUENCY.max, hz));
  }
}
