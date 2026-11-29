// CYMATICA — data/constants.js
// One job: every tunable number of the game in one place. Physics params,
// frequency range, part specs, colours and audio tuning. Nothing here runs
// a simulation; the systems read these values and do the work.

export const WORLD = {
  widthM: 48, // world width in metres (1280 px at 26 px/m, minus UI chrome)
  heightM: 26, // world height in metres (720 px)
  scale: 26, // pixels per metre
  originX: 96, // screen px of world x = 0 (toolbar takes the left 88 px)
  originY: 34, // screen px of world y = 0
  groundY: 24.2, // ground line in metres (y grows downward)
};

export const PHYSICS = {
  gravity: 9.8, // m/s^2, downward
  dt: 1 / 60, // fixed simulation step
  airDrag: 0.995, // per-step velocity retention in air
  nodeDrag: 0.985, // extra drag on free nodes (cymatic damping)
  constraintIterations: 6, // relaxation passes per step
  maxStrutLength: 9, // metres; longer struts cannot be placed
  snapGrid: 0.5, // metres, normal snap
  fineGrid: 0.1, // metres, Shift-drag precision snap
  nodeRadius: 0.42, // metres
  groundBounce: 0.35, // restitution on the ground line
  groundFriction: 0.82, // horizontal velocity kept per ground contact
  lockRadius: 1.6, // metres: a node within this of an antinode starts locking
  lockStrength: 26, // pull toward antinode while locked
  breakImpulse: 900, // extra impulse (m/s) given to nodes flung by a break
};

// Global frequency dial: the one control that drives everything.
export const FREQUENCY = {
  min: 20,
  max: 200,
  start: 47,
  step: 0.5, // [ ] keys
  redZone: 130, // dial turns red at and above this
  sweepSeconds: 10, // Stability Trials sweep length
};

// Part specs. mass in kg, breakLimit in strain (fraction of rest length),
// naturalFreq in Hz (where the part resonates hardest with the dial).
export const PARTS = {
  emitter: {
    name: 'Emitter', key: '1', mass: 6, radius: 0.85, naturalFreq: 47,
    amp: 1.0, range: 7.5, colour: '#22d3ee',
    desc: 'Projects a standing wave. Adjustable frequency, phase, amplitude.',
  },
  node: {
    name: 'Node', key: '2', mass: 1, massMax: 10, radius: 0.42, naturalFreq: 89,
    colour: '#e2e8f0',
    desc: 'Mass particle. Locks to the nearest antinode. Mass 1-10 kg.',
  },
  strut: {
    name: 'Strut', key: '3', mass: 0.4, naturalFreq: 131, breakStrain: 0.09,
    stiffness: 1.0, colour: '#94a3b8',
    desc: 'Rigid constraint between nodes. Breaks past its stress limit.',
  },
  damper: {
    name: 'Damper', key: '4', mass: 2.2, naturalFreq: 63, damping: 0.86,
    heatLimit: 1.0, colour: '#fb923c',
    desc: 'Viscous damper. Turns kinetic energy into heat (it glows).',
  },
  lens: {
    name: 'Lens', key: '5', mass: 3.5, radius: 0.9, naturalFreq: 112,
    focus: 2.4, colour: '#a78bfa',
    desc: 'Refracts the wavefield, focuses it, makes interference hotspots.',
  },
  anchor: {
    name: 'Anchor', key: '6', mass: Infinity, radius: 0.6, naturalFreq: 0,
    breakForce: 2600, colour: '#f43f5e',
    desc: 'Infinite-mass node fixed to the world. Breaks past its reaction limit.',
  },
  pulser: {
    name: 'Pulser', key: '7', mass: 2.8, radius: 0.7, naturalFreq: 63,
    burstPeriod: 1.1, burstAmp: 1.4, colour: '#facc15',
    desc: 'Emits timed travelling-wave bursts. Propels things. Sequenceable.',
  },
  resonator: {
    name: 'Resonator', key: '8', mass: 1.6, radius: 0.75, naturalFreq: 176,
    capacity: 100, colour: '#38bdf8',
    desc: 'Passive ring. Stores energy at harmonic multiples. Releases on detune.',
  },
};

export const PART_ORDER = ['emitter', 'node', 'strut', 'damper', 'lens', 'anchor', 'pulser', 'resonator'];

// Level-set unlocks: what each goal set hands the player.
export const UNLOCKS = {
  stability: 'Heavier masses (up to 10 kg)',
  transport: 'Lens + Resonator parts',
  puzzle: 'Damper tuning (damping 0.5-0.95)',
};

export const AUDIO = {
  masterGain: 0.16,
  humBaseGain: 0.05,
  plinkBaseHz: 220,
  collapseStartHz: 620,
  collapseEndHz: 90,
  pulserDropFrom: 60,
  pulserDropTo: 20,
  resonatorPadHz: 176,
};

export const COLOURS = {
  background: '#0b1220',
  backgroundDeep: '#070d18',
  ground: '#1e293b',
  groundLine: '#334155',
  grid: 'rgba(148, 163, 184, 0.07)',
  text: '#e2e8f0',
  textDim: '#94a3b8',
  accent: '#22d3ee',
  danger: '#f43f5e',
  ok: '#4ade80',
  gold: '#facc15',
  panel: 'rgba(15, 23, 42, 0.88)',
  panelBorder: '#1e293b',
};

export const LEVELS = { stability: 18, transport: 6, puzzle: 9, total: 33 };
