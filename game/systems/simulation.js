// CYMATICA — systems/simulation.js
// One job: the simulation loop's brain. Owns the physics world, the
// wavefield, the part list and the goal tracker; steps them in a fixed
// order (wave -> force -> physics -> resonators/pulsers -> goals) and
// reports events (breaks, locks, clears) to the game. No rendering here.

import { PhysicsWorld, mulberry32 } from '../core/physics.js';
import { Wavefield } from '../core/wavefield.js';
import { makePart, spawnPartBody, linkParts, waveSourceOf, resonanceCoupling, resetIds } from '../core/parts.js';
import { GoalTracker } from './goals.js';
import { PHYSICS, WORLD, FREQUENCY, PARTS } from '../data/constants.js';

export class Simulation {
  constructor() {
    this.world = new PhysicsWorld({ ...PHYSICS, worldWidth: WORLD.widthM });
    this.wave = new Wavefield();
    this.goals = new GoalTracker();
    this.parts = []; // every placed part (field parts, nodes, anchors)
    this.links = []; // {kind:'strut'|'damper', constraint, a, b}
    this.frequency = FREQUENCY.start;
    this.playing = false;
    this.time = 0;
    this.energy = 0; // smoothed total kinetic energy 0..1
    this.breaks = 0; // struts broken this attempt
    this.events = []; // drained by the game each frame
    this.rng = mulberry32(20261129);
    this.levelLoaded = false;
    this.demoMode = false; // staged screenshot scenes step without goals
  }

  /** Start a level: clear the world, load its furniture, reset the dial. */
  loadLevel(index) {
    resetIds();
    this.world = new PhysicsWorld({ ...PHYSICS, worldWidth: WORLD.widthM });
    this.wave = new Wavefield();
    this.parts = [];
    this.links = [];
    this.breaks = 0;
    this.time = 0;
    this.energy = 0;
    this.demoMode = false;
    const level = this.goals.load(index);
    this.frequency = level.startFreq;
    for (const f of level.furniture) {
      if (f.kind === 'node' || f.kind === 'anchor') {
        const part = makePart(f.kind, f.x, f.y, { mass: f.mass ?? PARTS[f.kind].mass, payload: f.payload });
        spawnPartBody(this.world, part);
        if (f.payload) this.goals.setPayload(part.body);
        this.parts.push(part);
      } else {
        const part = makePart(f.kind, f.x, f.y, { freq: f.freq });
        spawnPartBody(this.world, part);
        this.parts.push(part);
      }
    }
    this.levelLoaded = true;
    return level;
  }

  /** Empty sandbox (free play): no furniture, no goal pressure. */
  loadSandbox() {
    resetIds();
    this.world = new PhysicsWorld({ ...PHYSICS, worldWidth: WORLD.widthM });
    this.wave = new Wavefield();
    this.parts = [];
    this.links = [];
    this.breaks = 0;
    this.time = 0;
    this.energy = 0;
    this.demoMode = true;
    this.levelLoaded = false;
    this.frequency = FREQUENCY.start;
  }

  /** Place a part at world (x, y). Returns the part, or a link record. */
  place(kind, x, y, opts = {}) {
    if (kind === 'strut' || kind === 'damper') return null; // links need two nodes
    const part = makePart(kind, x, y, opts);
    spawnPartBody(this.world, part);
    this.parts.push(part);
    this.events.push({ type: 'placed', part });
    return part;
  }

  /** Link the two nearest nodes to (x, y) with a strut or damper. */
  placeLink(kind, x, y) {
    const near = this.world.nodesNear(x, y, 2.2).filter((n) => n.kind === 'node' || n.kind === 'anchor');
    if (near.length < 1) return null;
    near.sort((a, b) => (Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y)));
    const a = near[0];
    // Second endpoint: the nearest node to the first that is not itself.
    const others = this.world.nodes.filter((n) => n !== a && (n.kind === 'node' || n.kind === 'anchor'));
    if (others.length === 0) return null;
    others.sort((p, q) => (Math.hypot(p.x - a.x, p.y - a.y) - Math.hypot(q.x - a.x, q.y - a.y)));
    const b = others[0];
    const link = linkParts(this.world, kind, a, b, PHYSICS.maxStrutLength);
    if (!link) return null;
    this.links.push(link);
    this.events.push({ type: 'placed', link });
    return link;
  }

  /** Delete the part (and its links) nearest to world (x, y). */
  deleteAt(x, y) {
    const part = this.nearestPart(x, y, 1.4);
    if (!part) return null;
    if (part.body) this.world.removeNode(part.body);
    this.links = this.links.filter((l) => l.a !== part.body && l.b !== part.body);
    this.parts = this.parts.filter((p) => p !== part);
    this.events.push({ type: 'deleted', part });
    return part;
  }

  /** Nearest part to a world point, within radius. */
  nearestPart(x, y, radius) {
    let best = null;
    let bestD = radius;
    for (const p of this.parts) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** Link two emitters' frequencies (Ctrl+click multi-select). */
  linkFrequencies(a, b) {
    if (!a || !b || a === b) return;
    if (!a.linked.includes(b.id)) a.linked.push(b.id);
    if (!b.linked.includes(a.id)) b.linked.push(a.id);
    b.freq = a.freq;
    this.events.push({ type: 'linked', a, b });
  }

  /** The wavefield force on one node: gradient pull + antinode locking. */
  waveForceOn(node) {
    const { gx, gy } = this.wave.gradientAt(node.x, node.y);
    const coupling = resonanceCoupling(node.naturalFreq, this.frequency);
    let fx = -gx * 2.2 * coupling;
    let fy = -gy * 2.2 * coupling;
    // Antinode lock: when the dial is near the node's natural frequency,
    // pull the node toward the nearest antinode and sparkle.
    if (coupling > 0.55) {
      const anti = this.wave.nearestAntinode(node.x, node.y, PHYSICS.lockRadius);
      if (anti) {
        const dx = anti.x - node.x;
        const dy = anti.y - node.y;
        const d = Math.hypot(dx, dy) || 1;
        fx += (dx / d) * PHYSICS.lockStrength * coupling * 0.5;
        fy += (dy / d) * PHYSICS.lockStrength * coupling * 0.5;
        if (!node.lockedTo) {
          node.lockedTo = anti;
          node.lockGlow = 1;
          this.events.push({ type: 'lock', node, x: node.x, y: node.y });
        }
      }
    } else {
      node.lockedTo = null;
    }
    return { fx, fy };
  }

  /** One fixed step of the whole simulation. */
  step() {
    const dt = PHYSICS.dt;
    // Sweep levels drive the dial themselves.
    if (this.levelLoaded && this.goals.level.goal === 'survive' && this.playing) {
      this.frequency = this.goals.sweepFrequency();
    }
    // Rebuild the wavefield sources from live parts.
    const sources = [];
    for (const p of this.parts) {
      const s = waveSourceOf(p, this.frequency, this.time);
      if (s) sources.push(s);
    }
    this.wave.setSources(sources);
    this.wave.step(dt);

    // Pulsers fire on their sequence clock.
    for (const p of this.parts) {
      if (p.kind !== 'pulser') continue;
      const period = PARTS.pulser.burstPeriod;
      const slot = p.seq * (period / 4);
      if (this.time >= p.nextFire) {
        p.firedAt = this.time;
        p.nextFire = this.time + period + slot;
        this.events.push({ type: 'pulser', part: p, x: p.x, y: p.y });
      }
    }

    // Resonators charge from field energy at harmonic multiples.
    for (const p of this.parts) {
      if (p.kind !== 'resonator') continue;
      const e = this.wave.energyAt(p.x, p.y);
      const harmonic = Math.abs(this.frequency / p.freq - Math.round(this.frequency / p.freq)) < 0.08;
      if (harmonic && e > 0.2) {
        p.energy = Math.min(PARTS.resonator.capacity, p.energy + e * 2.2);
      } else if (p.energy > 0) {
        // Detune release: dump stored energy as a radial kick.
        const release = p.energy;
        p.energy = 0;
        this.events.push({ type: 'resonator', part: p, x: p.x, y: p.y, energy: release });
        for (const n of this.world.nodesNear(p.x, p.y, 3)) {
          if (n.invMass === 0) continue;
          const dx = n.x - p.x;
          const dy = n.y - p.y;
          const d = Math.hypot(dx, dy) || 1;
          n.kick((dx / d) * release * 0.002, (dy / d) * release * 0.002);
        }
      }
    }

    // Physics step with the wavefield force.
    this.world.step(dt, (node) => this.waveForceOn(node));
    this.time += dt;

    // Break events -> counters + game events.
    for (const ev of this.world.events) {
      if (ev.type === 'break') {
        this.breaks++;
        this.events.push({ type: 'break', x: ev.x, y: ev.y, strut: ev.strut });
      } else if (ev.type === 'anchorBreak') {
        this.events.push({ type: 'anchorBreak', x: ev.x, y: ev.y, node: ev.node });
      }
    }

    // Smooth the energy reading for the hum + HUD.
    const raw = Math.min(1, this.world.totalEnergy() / 900);
    this.energy += (raw - this.energy) * 0.08;

    // Goal checks (skipped in demo/sandbox mode).
    if (this.levelLoaded && !this.demoMode) {
      const l = this.goals.level;
      const payload = this.goals.payloadNode;
      const ctx = {
        payloadFell: payload ? payload.y > l.fallY + 2.5 : false,
        cargoInTarget: false,
        patternMatch: 0,
      };
      if (l.goal === 'transport' && payload) {
        const d = Math.hypot(payload.x - l.targetX, payload.y - l.targetY);
        ctx.cargoInTarget = d < l.targetRadius;
      }
      if (l.goal === 'pattern' && l.targetPattern) {
        let sum = 0;
        for (const pt of l.targetPattern.points) {
          sum += Math.abs(this.wave.patternAt(pt.x, pt.y));
        }
        ctx.patternMatch = sum / l.targetPattern.points.length;
      }
      const before = this.goals.status;
      this.goals.update(dt, ctx);
      if (this.goals.status !== before) {
        this.events.push({ type: 'goal', status: this.goals.status, message: this.goals.message });
        if (this.goals.status === 'cleared') this.playing = false;
      }
    }
  }

  /** Drain the event queue (the game consumes it once per frame). */
  drainEvents() {
    const evs = this.events;
    this.events = [];
    return evs;
  }
}
