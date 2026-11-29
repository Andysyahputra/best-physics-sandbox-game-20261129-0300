// CYMATICA — systems/goals.js
// One job: goals and progression. Loads a level's furniture into the
// world, tracks its win condition (survive / transport / pattern),
// records clears and unlocks, and reports progress to the HUD.

import { LEVELS } from '../data/levels.js';
import { UNLOCKS } from '../data/constants.js';

/**
 * Goal tracker for one level attempt. The simulation calls update() every
 * step with the live world; it returns a status string:
 * 'playing' | 'cleared' | 'failed' | 'failed-payload'.
 */
export class GoalTracker {
  constructor() {
    this.levelIndex = 0; // index into LEVELS
    this.level = LEVELS[0];
    this.status = 'playing';
    this.elapsed = 0; // seconds since the attempt started
    this.sweepT = 0; // 0..1 progress through the frequency sweep
    this.matchHeld = 0; // seconds the pattern match has held
    this.message = '';
    this.cleared = new Set(); // level ids cleared this session
    this.unlocked = new Set(['stability']); // goal sets unlocked
    this.payloadNode = null;
    this.startTime = 0;
  }

  /** Load a level by index: returns its furniture list for the simulation. */
  load(index) {
    this.levelIndex = ((index % LEVELS.length) + LEVELS.length) % LEVELS.length;
    this.level = LEVELS[this.levelIndex];
    this.status = 'playing';
    this.elapsed = 0;
    this.sweepT = 0;
    this.matchHeld = 0;
    this.message = this.level.blurb;
    this.payloadNode = null;
    return this.level;
  }

  /** The payload node the level's furniture created (set by the simulation). */
  setPayload(node) {
    this.payloadNode = node;
  }

  /** Current dial frequency for a sweep level (lerps freqFrom -> freqTo). */
  sweepFrequency() {
    const l = this.level;
    if (l.goal !== 'survive' || l.sweepSeconds <= 0) return l.startFreq;
    const t = Math.min(1, this.elapsed / l.sweepSeconds);
    this.sweepT = t;
    return l.freqFrom + (l.freqTo - l.freqFrom) * t;
  }

  /**
   * Per-step win/fail check.
   * ctx: { payloadY, payloadFell, cargoInTarget, patternMatch, timeLimit }
   */
  update(dt, ctx) {
    if (this.status !== 'playing') return this.status;
    this.elapsed += dt;
    const l = this.level;

    if (l.goal === 'survive') {
      if (ctx.payloadFell || (this.payloadNode && this.payloadNode.y > l.fallY)) {
        this.status = 'failed';
        this.message = `Payload fell at ${this.elapsed.toFixed(1)} s — the sweep broke it. Rebuild and try again.`;
        return this.status;
      }
      if (this.elapsed >= l.sweepSeconds) {
        return this.clear(`Trial ${l.index} cleared — payload held through the whole sweep.`);
      }
    }

    if (l.goal === 'transport') {
      if (ctx.cargoInTarget) {
        return this.clear(`Cargo delivered in ${this.elapsed.toFixed(1)} s — Transport Run ${l.index} cleared.`);
      }
      if (this.elapsed > l.timeLimit) {
        this.status = 'failed';
        this.message = `Out of time (${l.timeLimit} s) — the cargo never arrived.`;
        return this.status;
      }
      if (ctx.payloadFell) {
        this.status = 'failed';
        this.message = 'Cargo dropped to the ground. Ride the antinode trail, not the floor.';
        return this.status;
      }
    }

    if (l.goal === 'pattern') {
      if (ctx.patternMatch >= l.tolerance) {
        this.matchHeld += dt;
        if (this.matchHeld >= l.matchTime) {
          return this.clear(`CHAMBER ${l.index} CLEARED — pattern matched at ${(ctx.patternMatch * 100).toFixed(0)}%.`);
        }
      } else {
        this.matchHeld = 0;
      }
    }
    return this.status;
  }

  /** Mark the level cleared, record unlocks, advance the set state. */
  clear(message) {
    this.status = 'cleared';
    this.message = message;
    this.cleared.add(this.level.id);
    if (this.level.unlock) {
      this.unlocked.add(this.level.set);
    }
    return this.status;
  }

  /** Progress line for the HUD: "Trial 4/18 — 6.2 s / 10 s". */
  progressLine() {
    const l = this.level;
    if (this.status === 'cleared') return `${l.name} — CLEARED`;
    if (this.status === 'failed') return `${l.name} — FAILED`;
    const total = l.set === 'stability' ? 18 : l.set === 'transport' ? 6 : 9;
    if (l.goal === 'survive') return `${l.name} — ${this.elapsed.toFixed(1)} s / ${l.sweepSeconds} s sweep`;
    if (l.goal === 'transport') return `${l.name} — ${this.elapsed.toFixed(1)} s / ${l.timeLimit} s`;
    return `${l.name} — hold the match ${this.matchHeld.toFixed(1)} s / ${l.matchTime} s`;
  }

  /** Unlock banner text, or '' when this level grants nothing. */
  unlockLine() {
    if (!this.level.unlock) return '';
    return `Unlocked: ${this.level.unlock}`;
  }

  /** Names of the goal sets, for the level-select list. */
  static setNames() {
    return [
      { set: 'stability', label: 'Stability Trials', count: 18, unlock: UNLOCKS.stability },
      { set: 'transport', label: 'Transport Missions', count: 6, unlock: UNLOCKS.transport },
      { set: 'puzzle', label: 'Resonance Puzzles', count: 9, unlock: UNLOCKS.puzzle },
    ];
  }

  /** Levels of one set, for the level-select list. */
  static levelsOf(set) {
    return LEVELS.filter((l) => l.set === set);
  }
}
