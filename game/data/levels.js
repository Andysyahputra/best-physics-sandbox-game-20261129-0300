// CYMATICA — data/levels.js
// One job: all 33 levels. Three goal sets:
//   Stability Trials (18) — survive a 10 s frequency sweep, payload must
//     not fall; unlock heavier masses.
//   Transport Missions (6) — move cargo A to B with Pulser waves, no
//     anchors; unlock Lens and Resonator.
//   Resonance Puzzles (9) — match a ghost interference pattern; unlock
//     Damper tuning.
// Levels are data, not code: layout, goals, unlocks, target patterns.

/**
 * Stability Trial level. The dial sweeps from freqFrom to freqTo over
 * sweepSeconds; the payload node must stay above fallY the whole time.
 * spanM is the gap the player's bridge must cross; payloadKg grows with
 * the trial number.
 */
function stabilityLevel(i) {
  const n = i + 1;
  const spanM = 6 + n * 0.45; // gap widens: 6.45 m .. 14.1 m
  const payloadKg = Math.min(10, 1 + Math.floor(n / 2)); // 1 .. 10 kg
  const freqFrom = 30 + ((n * 7) % 60);
  const freqTo = freqFrom + 40 + (n % 5) * 12;
  return {
    id: `stability-${n}`,
    set: 'stability',
    index: n,
    name: `Stability Trial ${n}`,
    blurb: `Bridge a ${spanM.toFixed(1)} m gap. Survive the sweep ${freqFrom}-${freqTo} Hz with a ${payloadKg} kg payload.`,
    goal: 'survive',
    sweepSeconds: 10,
    freqFrom,
    freqTo,
    fallY: 21.5, // payload must stay above this (metres, y down)
    payloadKg,
    spanM,
    anchors: 2, // anchors the player may place
    startFreq: freqFrom,
    par: { struts: 6 + n, nodes: 4 + Math.ceil(n / 2) },
    unlock: n === 18 ? 'Heavier masses (up to 10 kg)' : null,
    // Fixed world furniture: two anchor cliffs at the gap edges.
    furniture: [
      { kind: 'anchor', x: 12, y: 12 },
      { kind: 'anchor', x: 12 + spanM, y: 12 },
      { kind: 'node', x: 12 + spanM / 2, y: 10.5, mass: payloadKg, payload: true },
    ],
    targetPattern: null,
  };
}

/**
 * Transport Mission level. A cargo pod starts at startX and must reach
 * the target zone at targetX; anchors are banned, so the player must ride
 * Pulser travelling waves. Pulsers unlock here.
 */
function transportLevel(i) {
  const n = i + 1;
  const startX = 8 + n;
  const targetX = 30 + n * 1.6;
  return {
    id: `transport-${n}`,
    set: 'transport',
    index: n,
    name: `Transport Run ${n}`,
    blurb: `Carry the pod from ${startX.toFixed(0)} m to ${targetX.toFixed(0)} m on Pulser waves. No anchors allowed.`,
    goal: 'transport',
    sweepSeconds: 0,
    freqFrom: 63,
    freqTo: 63,
    startFreq: 63,
    startX,
    targetX,
    targetY: 12,
    targetRadius: 2.2,
    timeLimit: 45 + n * 5,
    anchors: 0,
    par: { pulsers: 2 + n, dampers: n >= 3 ? 1 : 0 },
    unlock: n === 6 ? 'Lens + Resonator parts' : null,
    furniture: [
      { kind: 'node', x: startX, y: 12, mass: 3, payload: true },
      { kind: 'emitter', x: startX + 3, y: 16, freq: 63 },
    ],
    targetPattern: null,
  };
}

/**
 * Resonance Puzzle level. A ghost target pattern (a set of antinode
 * points) is shown translucent; the player places lenses (and emitters)
 * so the live interference matches it within tolerance. Precision
 * placement; Damper tuning unlocks here.
 */
function puzzleLevel(i) {
  const n = i + 1;
  const points = [];
  const cx = 24;
  const cy = 12;
  // Target patterns: ring, line, triangle, cross, arc, grid, star, wave, crown.
  const shapes = ['ring', 'line', 'triangle', 'cross', 'arc', 'grid', 'star', 'wave', 'crown'];
  const shape = shapes[i % shapes.length];
  const R = 3.5 + (n % 3);
  if (shape === 'ring') {
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      points.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R * 0.7 });
    }
  } else if (shape === 'line') {
    for (let k = 0; k < 5; k++) points.push({ x: cx - 6 + k * 3, y: cy });
  } else if (shape === 'triangle') {
    points.push({ x: cx, y: cy - R }, { x: cx - R, y: cy + R * 0.7 }, { x: cx + R, y: cy + R * 0.7 });
  } else if (shape === 'cross') {
    points.push({ x: cx, y: cy }, { x: cx - R, y: cy }, { x: cx + R, y: cy }, { x: cx, y: cy - R }, { x: cx, y: cy + R });
  } else if (shape === 'arc') {
    for (let k = 0; k < 5; k++) {
      const a = Math.PI * (0.15 + (k / 4) * 0.7);
      points.push({ x: cx + Math.cos(a) * R, y: cy - Math.sin(a) * R });
    }
  } else if (shape === 'grid') {
    for (const gx of [-3, 0, 3]) for (const gy of [-2.4, 0, 2.4]) points.push({ x: cx + gx, y: cy + gy });
  } else if (shape === 'star') {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2 - Math.PI / 2;
      points.push({ x: cx + Math.cos(a) * R, y: cy + Math.sin(a) * R });
      points.push({ x: cx + Math.cos(a + Math.PI / 5) * R * 0.45, y: cy + Math.sin(a + Math.PI / 5) * R * 0.45 });
    }
  } else if (shape === 'wave') {
    for (let k = 0; k < 7; k++) points.push({ x: cx - 9 + k * 3, y: cy + Math.sin(k * 1.1) * 2.2 });
  } else {
    points.push({ x: cx, y: cy - R }, { x: cx - R * 0.8, y: cy }, { x: cx + R * 0.8, y: cy }, { x: cx - R * 0.4, y: cy + R * 0.6 }, { x: cx + R * 0.4, y: cy + R * 0.6 });
  }
  return {
    id: `puzzle-${n}`,
    set: 'puzzle',
    index: n,
    name: `Resonance Chamber ${n}`,
    blurb: `Match the ghost ${shape} pattern with focused interference. Precision placement wins.`,
    goal: 'pattern',
    sweepSeconds: 0,
    freqFrom: 90 + n * 4,
    freqTo: 90 + n * 4,
    startFreq: 90 + n * 4,
    tolerance: Math.max(0.55, 0.8 - n * 0.03), // pattern match threshold 0..1
    matchTime: 3, // seconds the match must hold
    anchors: 1,
    par: { lenses: 1 + Math.ceil(n / 3), emitters: 2 },
    unlock: n === 9 ? 'Damper tuning (damping 0.5-0.95)' : null,
    furniture: [
      { kind: 'emitter', x: cx - 10, y: cy, freq: 90 + n * 4 },
      { kind: 'emitter', x: cx + 10, y: cy, freq: 90 + n * 4 },
    ],
    targetPattern: { shape, points, centre: { x: cx, y: cy } },
  };
}

/** All 33 levels, in play order: 18 Stability, 6 Transport, 9 Puzzles. */
export function buildLevels() {
  const levels = [];
  for (let i = 0; i < 18; i++) levels.push(stabilityLevel(i));
  for (let i = 0; i < 6; i++) levels.push(transportLevel(i));
  for (let i = 0; i < 9; i++) levels.push(puzzleLevel(i));
  return levels;
}

export const LEVELS = buildLevels();

/** Find a level by id, or null. */
export function levelById(id) {
  return LEVELS.find((l) => l.id === id) ?? null;
}
