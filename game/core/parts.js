// CYMATICA — core/parts.js
// One job: the 8 buildable parts. Each part is a plain data object with a
// kind, a position and its tuning; factories validate placement and hand
// back the physics bodies the part owns. No rendering here.

import { PARTS } from '../data/constants.js';
import { Node, Strut, Damper } from './physics.js';

let nextId = 1;

/** Fresh unique id for a part or body. */
export function newId(prefix) {
  return `${prefix}-${nextId++}`;
}

/** Reset the id counter (used when a scene is staged fresh). */
export function resetIds() {
  nextId = 1;
}

/**
 * A part record. `body` is the physics body it owns (a Node for most
 * parts, null for link parts whose bodies are created at link time).
 * `linked` holds the ids of parts sharing its frequency.
 */
export function makePart(kind, x, y, opts = {}) {
  const spec = PARTS[kind];
  if (!spec) throw new Error(`unknown part kind: ${kind}`);
  return {
    id: newId(kind),
    kind,
    x,
    y,
    angle: opts.angle ?? 0,
    freq: opts.freq ?? spec.naturalFreq,
    phase: opts.phase ?? 0,
    amp: opts.amp ?? spec.amp ?? 1,
    mass: opts.mass ?? spec.mass,
    radius: opts.radius ?? spec.radius ?? 0.5,
    linked: [],
    body: null,
    // Per-kind live state:
    energy: 0, // resonator stored energy 0..100
    heat: 0, // damper heat 0..1
    nextFire: opts.nextFire ?? 0, // pulser next burst time
    firedAt: -10, // pulser last burst time (wavefield reads this)
    seq: opts.seq ?? 0, // pulser sequence slot
    broken: false,
    selected: false,
  };
}

/**
 * Create the physics bodies a part owns and register them in the world.
 * Returns the part with .body set. Link parts (strut/damper) need two
 * anchor nodes and are created by linkParts() instead.
 */
export function spawnPartBody(world, part) {
  const spec = PARTS[part.kind];
  switch (part.kind) {
    case 'node': {
      const node = new Node(part.id, part.x, part.y, part.mass, {
        radius: part.radius, naturalFreq: part.freq, kind: 'node',
        payload: part.payload === true,
      });
      world.addNode(node);
      part.body = node;
      break;
    }
    case 'anchor': {
      const node = new Node(part.id, part.x, part.y, Infinity, {
        radius: part.radius, naturalFreq: 0, kind: 'anchor', locked: true,
      });
      node.breakForce = spec.breakForce;
      world.addNode(node);
      part.body = node;
      break;
    }
    case 'emitter':
    case 'lens':
    case 'pulser':
    case 'resonator': {
      // Field parts are fixed in place (they are mounted, not simulated),
      // but they still own a small sensor node so the renderer and the
      // wavefield share one position.
      const node = new Node(part.id, part.x, part.y, Infinity, {
        radius: part.radius, naturalFreq: part.freq, kind: part.kind, locked: true,
      });
      world.addNode(node);
      part.body = node;
      break;
    }
    default:
      break; // strut / damper are links, built by linkParts()
  }
  return part;
}

/**
 * Link two nodes with a strut or a damper. Returns the constraint object
 * ({kind:'strut'|'damper', constraint, a, b}) or null when the link is
 * illegal (too long, same node, already linked).
 */
export function linkParts(world, kind, nodeA, nodeB, maxLength) {
  if (!nodeA || !nodeB || nodeA === nodeB) return null;
  const dist = Math.hypot(nodeB.x - nodeA.x, nodeB.y - nodeA.y);
  if (dist > maxLength || dist < 0.3) return null;
  if (kind === 'strut') {
    const s = new Strut(nodeA, nodeB, PARTS.strut.breakStrain);
    world.addStrut(s);
    return { kind: 'strut', constraint: s, a: nodeA, b: nodeB };
  }
  if (kind === 'damper') {
    const d = new Damper(nodeA, nodeB, PARTS.damper.damping);
    world.addDamper(d);
    return { kind: 'damper', constraint: d, a: nodeA, b: nodeB };
  }
  return null;
}

/**
 * The wavefield source a field part contributes, in the shape the
 * Wavefield solver expects. Emitters follow the global dial unless the
 * part has its own linked frequency; pulsers fire on their sequence clock.
 */
export function waveSourceOf(part, globalFreq, time) {
  const freq = part.linked.length > 0 ? part.freq : globalFreq;
  if (part.kind === 'emitter') {
    return {
      kind: 'emitter', x: part.x, y: part.y, freq,
      phase: part.phase, amp: part.amp, range: PARTS.emitter.range,
    };
  }
  if (part.kind === 'pulser') {
    return {
      kind: 'pulser', x: part.x, y: part.y, freq,
      phase: part.phase, amp: PARTS.pulser.burstAmp, firedAt: part.firedAt,
    };
  }
  if (part.kind === 'lens') {
    return {
      kind: 'lens', x: part.x, y: part.y, freq,
      phase: part.phase, amp: 0.9, angle: part.angle, focus: PARTS.lens.focus,
    };
  }
  return null;
}

/**
 * Resonance coupling 0..1: how strongly a node responds to the global
 * frequency. 1.0 when the dial sits on the node's natural frequency,
 * fading with a 15 Hz bandwidth. This is what makes a bridge "lock solid
 * at 47 Hz, breathe at 89 Hz, shatter at 131 Hz".
 */
export function resonanceCoupling(nodeFreq, globalFreq) {
  const d = (globalFreq - nodeFreq) / 15;
  return Math.exp(-d * d);
}

/** Human-readable spec line for the toolbar tooltip / HUD. */
export function partSpecLine(kind) {
  const s = PARTS[kind];
  return `${s.name} — ${s.desc}`;
}
