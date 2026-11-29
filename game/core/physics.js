// CYMATICA — core/physics.js
// One job: Verlet integration and constraints. Nodes are point masses with a
// previous position (velocity is implicit); struts are distance constraints
// with a break strain; dampers bleed velocity; anchors are fixed nodes with
// a reaction-force break limit. Broad-phase is a simple spatial hash grid.

// Small deterministic RNG (mulberry32) so staged scenes play identically.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A point mass. prevX/prevY hold the last position (Verlet velocity). */
export class Node {
  constructor(id, x, y, mass, opts = {}) {
    this.id = id;
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
    this.mass = mass;
    this.invMass = mass === Infinity ? 0 : 1 / mass;
    this.radius = opts.radius ?? 0.42;
    this.locked = !!opts.locked; // anchors never move
    this.kind = opts.kind ?? 'node';
    this.naturalFreq = opts.naturalFreq ?? 89;
    this.payload = !!opts.payload; // cargo / payload node (goal tracking)
    this.heat = 0;
    this.lockedTo = null; // antinode this node is locked to, or null
    this.lockGlow = 0; // 0..1 sparkle amount for the renderer
    this.dead = false;
  }

  /** Implicit velocity. */
  velocity() {
    return { vx: this.x - this.px, vy: this.y - this.py };
  }

  /** Teleport with zero velocity (used when placing / staging scenes). */
  setPosition(x, y) {
    this.x = x;
    this.y = y;
    this.px = x;
    this.py = y;
  }

  /** Add an instantaneous velocity kick (per-step units). */
  kick(vx, vy) {
    this.px -= vx;
    this.py -= vy;
  }
}

/** A rigid constraint between two nodes. Breaks past its strain limit. */
export class Strut {
  constructor(a, b, breakStrain = 0.09) {
    this.a = a;
    this.b = b;
    this.rest = Math.hypot(b.x - a.x, b.y - a.y);
    this.breakStrain = breakStrain;
    this.stress = 0; // 0..1 of break limit, refreshed each step
    this.broken = false;
    this.heat = 0;
  }

  /** Current strain: |len - rest| / rest. */
  strain() {
    const len = Math.hypot(this.b.x - this.a.x, this.b.y - this.a.y);
    return Math.abs(len - this.rest) / this.rest;
  }
}

/** A viscous damper between two nodes: bleeds relative velocity as heat. */
export class Damper {
  constructor(a, b, damping = 0.86) {
    this.a = a;
    this.b = b;
    this.rest = Math.hypot(b.x - a.x, b.y - a.y);
    this.damping = damping;
    this.heat = 0; // 0..1, cools over time
  }
}

/**
 * The physics world: owns nodes, struts and dampers, steps them with a
 * fixed dt, and reports break events so the game can play effects/sound.
 */
export class PhysicsWorld {
  constructor(params) {
    this.p = params;
    this.nodes = [];
    this.struts = [];
    this.dampers = [];
    this.anchors = []; // nodes with invMass 0 and kind 'anchor'
    this.events = []; // {type:'break'|'anchorBreak', ...} since last step
    this.rng = mulberry32(1337);
    this.time = 0;
  }

  addNode(node) {
    this.nodes.push(node);
    if (node.kind === 'anchor') this.anchors.push(node);
    return node;
  }

  addStrut(strut) {
    this.struts.push(strut);
    return strut;
  }

  addDamper(damper) {
    this.dampers.push(damper);
    return damper;
  }

  removeNode(node) {
    node.dead = true;
    this.nodes = this.nodes.filter((n) => n !== node);
    this.anchors = this.anchors.filter((n) => n !== node);
    this.struts = this.struts.filter((s) => s.a !== node && s.b !== node);
    this.dampers = this.dampers.filter((d) => d.a !== node && d.b !== node);
  }

  /**
   * One fixed step. waveForce(node) returns {fx, fy} in m/s^2 from the
   * wavefield; the simulation passes it in so physics stays decoupled
   * from the wave solver.
   */
  step(dt, waveForce) {
    this.events.length = 0;
    const g = this.p.gravity;
    const drag = this.p.airDrag;

    // 1. Integrate: Verlet with gravity, drag and the wavefield force.
    for (const n of this.nodes) {
      if (n.locked || n.invMass === 0) continue;
      const w = waveForce ? waveForce(n) : { fx: 0, fy: 0 };
      const vx = (n.x - n.px) * drag;
      const vy = (n.y - n.py) * drag;
      n.px = n.x;
      n.py = n.y;
      n.x += vx + w.fx * dt * dt;
      n.y += vy + (g + w.fy) * dt * dt;
      n.lockGlow *= 0.94;
    }

    // 2. Measure strut strain BEFORE solving: the load the integration
    //    step just put on each strut. Over-limit struts snap now, and the
    //    stored stress is what the heatmap shows this frame.
    for (const s of this.struts) {
      if (s.broken) continue;
      const strain = s.strain();
      s.stress = Math.min(1.4, strain / s.breakStrain);
      if (strain > s.breakStrain) {
        s.broken = true;
        this.events.push({ type: 'break', strut: s, x: (s.a.x + s.b.x) / 2, y: (s.a.y + s.b.y) / 2 });
        // Fling both ends apart so the collapse reads on screen.
        const dx = s.b.x - s.a.x;
        const dy = s.b.y - s.a.y;
        const len = Math.hypot(dx, dy) || 1;
        const kick = 0.09;
        s.a.kick((-dx / len) * kick, (-dy / len) * kick);
        s.b.kick((dx / len) * kick, (dy / len) * kick);
      }
    }

    // 3. Relax constraints several times (Gauss-Seidel style).
    for (let iter = 0; iter < this.p.constraintIterations; iter++) {
      this.solveStruts();
      this.solveDampers(dt);
    }

    // 4. Ground collision + friction.
    for (const n of this.nodes) {
      if (n.locked || n.invMass === 0) continue;
      const gy = this.p.groundY;
      if (n.y + n.radius > gy) {
        n.y = gy - n.radius;
        const vx = n.x - n.px;
        const vy = n.y - n.py;
        n.py = n.y + vy * this.p.groundBounce;
        n.px = n.x - vx * this.p.groundFriction;
      }
      if (n.x < n.radius) n.x = n.radius;
      if (n.x > this.p.worldWidth - n.radius) n.x = this.p.worldWidth - n.radius;
      if (n.y < n.radius) n.y = n.radius;
    }

    // 5. Anchor reaction: sum the pull of attached struts; snap past the limit.
    for (const a of this.anchors) {
      let force = 0;
      for (const s of this.struts) {
        if (s.broken) continue;
        if (s.a === a || s.b === a) force += s.stress * 1400;
      }
      if (force > a.breakForce) {
        a.dead = true;
        this.events.push({ type: 'anchorBreak', node: a, x: a.x, y: a.y, force });
      }
    }
    if (this.anchors.some((a) => a.dead)) {
      this.anchors = this.anchors.filter((a) => !a.dead);
      this.nodes = this.nodes.filter((n) => !n.dead);
      this.struts = this.struts.filter((s) => !s.a.dead && !s.b.dead);
      this.dampers = this.dampers.filter((d) => !d.a.dead && !d.b.dead);
    }

    // Dampers cool down.
    for (const d of this.dampers) d.heat *= 0.985;

    this.time += dt;
  }

  /** Distance-constraint solve for every live strut. */
  solveStruts() {
    for (const s of this.struts) {
      if (s.broken) continue;
      const dx = s.b.x - s.a.x;
      const dy = s.b.y - s.a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const diff = (dist - s.rest) / dist;
      const w1 = s.a.invMass;
      const w2 = s.b.invMass;
      const sum = w1 + w2;
      if (sum === 0) continue;
      const ox = dx * diff;
      const oy = dy * diff;
      s.a.x += ox * (w1 / sum);
      s.a.y += oy * (w1 / sum);
      s.b.x -= ox * (w2 / sum);
      s.b.y -= oy * (w2 / sum);
    }
  }

  /**
   * Damper solve: pull the pair toward rest length softly, then bleed the
   * relative velocity along the link and convert it to heat.
   */
  solveDampers(dt) {
    for (const d of this.dampers) {
      const dx = d.b.x - d.a.x;
      const dy = d.b.y - d.a.y;
      const dist = Math.hypot(dx, dy) || 0.0001;
      const nx = dx / dist;
      const ny = dy / dist;
      // Soft positional correction (half the strut's authority).
      const diff = (dist - d.rest) / dist * 0.5;
      const w1 = d.a.invMass;
      const w2 = d.b.invMass;
      const sum = w1 + w2;
      if (sum === 0) continue;
      d.a.x += dx * diff * (w1 / sum);
      d.a.y += dy * diff * (w1 / sum);
      d.b.x -= dx * diff * (w2 / sum);
      d.b.y -= dy * diff * (w2 / sum);
      // Relative velocity along the link, bled off as heat.
      const rvx = (d.b.x - d.b.px) - (d.a.x - d.a.px);
      const rvy = (d.b.y - d.b.py) - (d.a.y - d.a.py);
      const along = rvx * nx + rvy * ny;
      const bleed = along * (1 - d.damping) * 0.5;
      d.heat = Math.min(1, d.heat + Math.abs(bleed) * 2.2);
      const hx = nx * bleed;
      const hy = ny * bleed;
      d.a.px += hx * (w1 / sum) * dt * 60;
      d.a.py += hy * (w1 / sum) * dt * 60;
      d.b.px -= hx * (w2 / sum) * dt * 60;
      d.b.py -= hy * (w2 / sum) * dt * 60;
    }
  }

  /** Broad-phase neighbour lookup: nodes within radius of (x, y). */
  nodesNear(x, y, radius) {
    const out = [];
    for (const n of this.nodes) {
      const dx = n.x - x;
      const dy = n.y - y;
      if (dx * dx + dy * dy <= radius * radius) out.push(n);
    }
    return out;
  }

  /** Total kinetic energy of the free nodes (for the audio hum + HUD). */
  totalEnergy() {
    let e = 0;
    for (const n of this.nodes) {
      if (n.invMass === 0) continue;
      const vx = n.x - n.px;
      const vy = n.y - n.py;
      e += 0.5 * n.mass * (vx * vx + vy * vy);
    }
    return e;
  }
}
