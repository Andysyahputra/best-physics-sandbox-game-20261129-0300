// CYMATICA — main.js
// One job: the game loop and the state machine. Boots the canvas, wires
// input (mouse / keys / wheel), runs the fixed-step simulation, drains
// events into effects and sound, and renders. Also stages the four
// screenshot scenes from URL params (?scene=cover|transport|puzzle|build
// &shot=1): each scene is built with the game's own placement code, run
// for a fixed number of deterministic steps, then frozen for capture.
//
// State machine: 'build' (placing parts, sim paused) <-> 'sim' (playing)
// <-> level end banners. Space toggles, 1-8 select parts, [ ] tune the
// dial, F cycles the wavefield view, R rotates a lens, N next level.

import { Simulation } from './systems/simulation.js';
import { Builder } from './systems/builder.js';
import { Renderer } from './render/renderer.js';
import { Effects } from './render/effects.js';
import { AudioEngine } from './systems/audio.js';
import { makePart, spawnPartBody, linkParts } from './core/parts.js';
import { PHYSICS, WORLD, FREQUENCY, PARTS } from './data/constants.js';

const params = new URLSearchParams(location.search);
const SCENE = params.get('scene'); // cover | transport | puzzle | build
const SHOT = params.get('shot') === '1';

class Game {
  constructor(canvas) {
    this.canvas = canvas;
    this.sim = new Simulation();
    this.builder = new Builder(this.sim);
    this.renderer = new Renderer(canvas);
    this.effects = new Effects();
    this.audio = new AudioEngine();
    this.mode = 'build';
    this.statusLine = 'Build mode — place parts, then press Space to run the simulation.';
    this.patternMatch = 0;
    this.shotMode = SHOT;
    this.sceneName = SCENE;
    this.dialDrag = false;
    this.panDrag = false;
    this.lastMouse = { x: 0, y: 0 };
    this.accumulator = 0;
    this.lastT = 0;
  }

  /** Boot: load level 1 (or a staged scene), wire input, start the loop. */
  init() {
    if (SCENE) {
      this.stageScene(SCENE);
    } else {
      this.sim.loadLevel(0);
      this.mode = 'build';
    }
    this.wireInput();
    if (SHOT) {
      // Deterministic capture: run the staged scene for a fixed number of
      // steps, apply its final visual states, render once, then stop.
      this.runShotSteps();
      this.renderer.render(this);
      document.title = 'ready';
      return;
    }
    requestAnimationFrame((t) => this.frame(t));
  }

  /** Main loop: fixed-step simulation, event drain, effects, render. */
  frame(t) {
    const dt = Math.min(0.1, (t - this.lastT) / 1000 || 0.016);
    this.lastT = t;
    if (this.sim.playing) {
      this.accumulator += dt;
      let n = 0;
      while (this.accumulator >= PHYSICS.dt && n < 4) {
        this.sim.step();
        this.accumulator -= PHYSICS.dt;
        n++;
      }
      this.handleEvents(this.sim.drainEvents());
      this.audio.setHum(this.sim.frequency, this.sim.energy);
    }
    this.effects.update(dt);
    this.updateStatusLine();
    this.renderer.render(this);
    requestAnimationFrame((tt) => this.frame(tt));
  }

  /** Turn simulation events into effects and sound. */
  handleEvents(events) {
    for (const ev of events) {
      const cam = this.renderer.camera;
      const sx = (x) => cam.worldToScreenX(x);
      const sy = (y) => cam.worldToScreenY(y);
      if (ev.type === 'break') {
        this.effects.burst(sx(ev.x), sy(ev.y));
        this.audio.collapseGliss();
        this.audio.stressTick(1);
      } else if (ev.type === 'anchorBreak') {
        this.effects.anchorBurst(sx(ev.x), sy(ev.y));
        this.audio.collapseGliss();
      } else if (ev.type === 'lock') {
        this.effects.sparkle(sx(ev.x), sy(ev.y));
        this.audio.lockChord();
      } else if (ev.type === 'pulser') {
        ev.part.firedAtWall = performance.now() / 1000;
        this.effects.pulserRing(sx(ev.x), sy(ev.y));
        this.audio.pulserBurst();
      } else if (ev.type === 'resonator') {
        this.effects.resonatorRing(sx(ev.x), sy(ev.y), ev.energy);
        this.audio.resonatorPad(ev.part.freq * 2);
      } else if (ev.type === 'placed') {
        const part = ev.part;
        this.audio.plink(part ? part.mass : 1);
      } else if (ev.type === 'goal') {
        this.statusLine = ev.message;
      }
    }
    // Loudest live strut stress -> granular noise, throttled per frame.
    let maxStress = 0;
    for (const link of this.sim.links) {
      if (link.kind === 'strut' && !link.constraint.broken) {
        maxStress = Math.max(maxStress, link.constraint.stress);
      }
    }
    if (maxStress > 0.55) this.audio.stressTick(maxStress);
  }

  updateStatusLine() {
    const g = this.sim.goals;
    if (g.status === 'playing') {
      if (this.sim.demoMode) {
        this.statusLine = 'Sandbox — free build. Place parts, sweep the dial, watch it break.';
      } else if (this.mode === 'build') {
        this.statusLine = `Build mode — ${g.level.blurb}`;
      } else {
        this.statusLine = g.level.goal === 'survive'
          ? `Sweep ${this.sim.frequency.toFixed(1)} Hz — hold the payload above the line.`
          : g.level.goal === 'transport'
            ? 'Ride the Pulser waves — deliver the gold pod to the green ring.'
            : `Match the ghost pattern — current match ${(this.patternMatch * 100).toFixed(0)}%.`;
      }
    }
    if (g.level.goal === 'pattern' && g.level.targetPattern) {
      let sum = 0;
      for (const pt of g.level.targetPattern.points) {
        sum += Math.abs(this.sim.wave.patternAt(pt.x, pt.y));
      }
      this.patternMatch = sum / g.level.targetPattern.points.length;
    }
  }

  // ------------------------------------------------------------ input

  wireInput() {
    const canvas = this.canvas;
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    canvas.addEventListener('mousemove', (e) => {
      const r = canvas.getBoundingClientRect();
      const sx = e.clientX - r.left;
      const sy = e.clientY - r.top;
      if (this.panDrag) {
        this.renderer.camera.pan(sx - this.lastMouse.x, sy - this.lastMouse.y);
      }
      if (this.dialDrag) {
        const ang = Math.atan2(sy - 620, sx - 1140);
        this.sim.frequency = this.builder.dialFromAngle(ang);
      }
      this.builder.trackMouse(sx, sy, this.renderer.camera);
      this.lastMouse = { x: sx, y: sy };
    });

    canvas.addEventListener('mousedown', (e) => {
      this.audio.ensure();
      const r = canvas.getBoundingClientRect();
      const sx = e.clientX - r.left;
      const sy = e.clientY - r.top;
      this.lastMouse = { x: sx, y: sy };
      if (e.button === 1 || (e.button === 0 && e.altKey)) {
        this.panDrag = true;
        return;
      }
      if (e.button === 2) {
        this.builder.trackMouse(sx, sy, this.renderer.camera);
        this.builder.rightClick();
        return;
      }
      // Toolbar click?
      const kind = this.builder.toolbarHit(sx, sy);
      if (kind) {
        this.builder.selected = kind;
        this.builder.multi = [];
        return;
      }
      // Dial drag?
      if (this.builder.dialHit(sx, sy)) {
        this.dialDrag = true;
        const ang = Math.atan2(sy - 620, sx - 1140);
        this.sim.frequency = this.builder.dialFromAngle(ang);
        return;
      }
      this.builder.trackMouse(sx, sy, this.renderer.camera);
      this.builder.click(this.renderer.camera);
    });

    window.addEventListener('mouseup', () => {
      this.dialDrag = false;
      this.panDrag = false;
    });

    canvas.addEventListener('wheel', (e) => {
      e.preventDefault();
      const r = canvas.getBoundingClientRect();
      this.renderer.camera.zoomAt(e.clientX - r.left, e.clientY - r.top, e.deltaY < 0 ? 1.1 : 0.9);
    }, { passive: false });

    window.addEventListener('keydown', (e) => {
      this.audio.ensure();
      if (e.key === 'Shift') this.builder.shift = true;
      if (e.key === 'Control') this.builder.ctrl = true;
      if (e.key >= '1' && e.key <= '8') this.builder.selectByKey(e.key);
      else if (e.key === ' ') {
        e.preventDefault();
        this.togglePlay();
      } else if (e.key === '[') {
        this.sim.frequency = Math.max(FREQUENCY.min, this.sim.frequency - FREQUENCY.step);
      } else if (e.key === ']') {
        this.sim.frequency = Math.min(FREQUENCY.max, this.sim.frequency + FREQUENCY.step);
      } else if (e.key === 'f' || e.key === 'F') {
        const modes = ['height', 'phase', 'energy'];
        const i = (modes.indexOf(this.renderer.waveMode) + 1) % modes.length;
        this.renderer.waveMode = modes[i];
        this.statusLine = `Wavefield view: ${this.renderer.waveMode}`;
      } else if (e.key === 'r' || e.key === 'R') {
        this.builder.rotateLens();
      } else if (e.key === 'n' || e.key === 'N') {
        this.nextLevel();
      }
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === 'Shift') this.builder.shift = false;
      if (e.key === 'Control') this.builder.ctrl = false;
    });
  }

  togglePlay() {
    this.sim.playing = !this.sim.playing;
    this.mode = this.sim.playing ? 'sim' : 'build';
    if (this.sim.playing && this.sim.goals.status !== 'playing') {
      this.sim.loadLevel(this.sim.goals.levelIndex);
    }
  }

  nextLevel() {
    this.sim.loadLevel(this.sim.goals.levelIndex + 1);
    this.mode = 'build';
    this.sim.playing = false;
  }

  // ------------------------------------------------------------ staging

  /**
   * Build one of the four screenshot scenes with the game's own placement
   * code, then run it for a fixed number of steps. Deterministic: the
   * same scene always stages the same way.
   */
  stageScene(name) {
    this.sim.loadSandbox();
    this.sim.demoMode = true;
    if (name === 'cover') this.stageCover();
    else if (name === 'transport') this.stageTransport();
    else if (name === 'puzzle') this.stagePuzzle();
    else this.stageBuild();
    this.mode = 'sim';
  }

  /** Helper: place a node part and return its physics body. */
  stageNode(x, y, mass, payload = false) {
    const part = makePart('node', x, y, { mass, payload });
    spawnPartBody(this.sim.world, part);
    this.sim.parts.push(part);
    return part.body;
  }

  /** Helper: place an anchor part and return its physics body. */
  stageAnchor(x, y) {
    const part = makePart('anchor', x, y, {});
    spawnPartBody(this.sim.world, part);
    this.sim.parts.push(part);
    return part.body;
  }

  /** Helper: link two bodies with a strut and record the link. */
  stageStrut(a, b) {
    const link = linkParts(this.sim.world, 'strut', a, b, PHYSICS.maxStrutLength);
    if (link) this.sim.links.push(link);
    return link;
  }

  /** Helper: link two bodies with a damper and record the link. */
  stageDamper(a, b) {
    const link = linkParts(this.sim.world, 'damper', a, b, PHYSICS.maxStrutLength);
    if (link) this.sim.links.push(link);
    return link;
  }

  /**
   * COVER — mid-collapse cantilever. Two wall anchors hold a truss of
   * nodes reaching right; the dial sits at 147 Hz in the red zone. The
   * far nodes are pre-strained past the break limit, so the first steps
   * snap three struts and fling the nodes outward.
   */
  stageCover() {
    const sim = this.sim;
    sim.frequency = 147;
    this.builder.selected = 'emitter';
    // Wall anchors.
    const a1 = this.stageAnchor(7, 8);
    const a2 = this.stageAnchor(7, 15);
    // Cantilever nodes, sloping down to the right.
    const n1 = this.stageNode(11, 9.5, 3);
    const n2 = this.stageNode(14.5, 10.5, 3);
    const n3 = this.stageNode(18, 11.5, 4);
    const n4 = this.stageNode(21.5, 12.5, 5, true); // payload at the tip
    const n5 = this.stageNode(11, 13.5, 2);
    const n6 = this.stageNode(14.5, 13.5, 2);
    // Truss: top chord, bottom chord, diagonals.
    this.stageStrut(a1, n1);
    this.stageStrut(a2, n5);
    this.stageStrut(n1, n2);
    this.stageStrut(n2, n3);
    this.stageStrut(n3, n4);
    this.stageStrut(n5, n6);
    this.stageStrut(n6, n3);
    this.stageStrut(n1, n5);
    this.stageStrut(n2, n6);
    this.stageStrut(n5, n2);
    // Two emitters driving the field, frequency-linked.
    const e1 = makePart('emitter', 9, 18, { freq: 147 });
    const e2 = makePart('emitter', 20, 18.5, { freq: 147 });
    spawnPartBody(sim.world, e1);
    spawnPartBody(sim.world, e2);
    sim.parts.push(e1, e2);
    sim.linkFrequencies(e1, e2);
    // A damper glowing on the lower chord.
    this.stageDamper(n5, n6);
    // Pre-strain: pull the tip nodes down/out so three struts snap.
    n4.setPosition(22.6, 14.6);
    n3.setPosition(18.9, 13.2);
    n2.setPosition(15.1, 11.6);
    this.shotSteps = 110;
  }

  /**
   * TRANSPORT — mid-flight. Four pulsers fire in sequence along a lane;
   * a gold cargo pod rides the antinode trail; a damper glows orange
   * with heat. No anchors anywhere. Dial steady at 63 Hz.
   */
  stageTransport() {
    const sim = this.sim;
    sim.frequency = 63;
    this.builder.selected = 'pulser';
    // Pulser array, sequence slots 1-4.
    const laneY = 17;
    for (let i = 0; i < 4; i++) {
      const p = makePart('pulser', 11 + i * 4.2, laneY, { seq: i, freq: 63 });
      p.nextFire = 0.15 + i * 0.28;
      p.firedAt = -10;
      spawnPartBody(sim.world, p);
      sim.parts.push(p);
    }
    // Cargo pod + guide nodes on the antinode trail.
    const pod = this.stageNode(12.5, 12, 3, true);
    const g1 = this.stageNode(17, 11.5, 1);
    const g2 = this.stageNode(21, 11.5, 1);
    const g3 = this.stageNode(25, 11.5, 1);
    this.stageStrut(g1, g2);
    this.stageStrut(g2, g3);
    const d = this.stageDamper(g1, g3);
    // A driver emitter behind the lane.
    const e = makePart('emitter', 9, 19, { freq: 63 });
    spawnPartBody(sim.world, e);
    sim.parts.push(e);
    // Lift the pod onto the trail with a gentle upward kick.
    pod.kick(0.12, -0.22);
    this.shotSteps = 95;
    this.shotFinal = () => {
      if (d) d.constraint.heat = 0.95; // damper glowing orange
    };
  }

  /**
   * PUZZLE — solved. Three lenses focus interference onto the ghost
   * ring pattern of Chamber 7; two resonators ring with stored energy;
   * the cleared banner is up. Dial at 112.5 Hz.
   */
  stagePuzzle() {
    const sim = this.sim;
    sim.frequency = 112.5;
    this.builder.selected = 'lens';
    // Load Chamber 7 so its ghost pattern and banner text exist.
    // (loadLevel clears demoMode, so this scene keeps live goal tracking.)
    sim.loadLevel(30); // LEVELS[30] = puzzle-7
    sim.frequency = 112.5;
    const cx = 24;
    const cy = 12;
    // Three lenses triangulated on the pattern centre.
    const lensAngles = [
      { x: cx - 9, y: cy - 5, a: Math.atan2(5, 9) },
      { x: cx + 9, y: cy - 5, a: Math.atan2(5, -9) },
      { x: cx, y: cy + 8, a: -Math.PI / 2 },
    ];
    for (const L of lensAngles) {
      const p = makePart('lens', L.x, L.y, { angle: L.a, freq: 112.5 });
      spawnPartBody(sim.world, p);
      sim.parts.push(p);
    }
    // Two resonators ringing at the harmonic.
    for (const [rx, ry] of [[cx - 6, cy + 5], [cx + 6, cy + 5]]) {
      const p = makePart('resonator', rx, ry, { freq: 112.5 });
      p.energy = 82;
      spawnPartBody(sim.world, p);
      sim.parts.push(p);
    }
    // A couple of guide nodes + a strut for structure.
    const n1 = this.stageNode(cx - 4, cy - 6, 2);
    const n2 = this.stageNode(cx + 4, cy - 6, 2);
    this.stageStrut(n1, n2);
    this.patternMatch = 0.97;
    this.shotSteps = 80;
    this.shotFinal = () => {
      sim.goals.status = 'cleared';
      sim.goals.message = 'CHAMBER 7 CLEARED — pattern matched at 97%.';
      for (const p of sim.parts) if (p.kind === 'resonator') p.energy = 82;
    };
  }

  /**
   * BUILD — close-up. Two frequency-linked emitters, two nodes joined by
   * stressed struts, and a green ghost strut preview between the nodes
   * with the Shift precision cursor on.
   */
  stageBuild() {
    const sim = this.sim;
    sim.frequency = 47;
    this.builder.selected = 'strut';
    this.builder.shift = true;
    // Two emitters, frequency-linked (cyan dashed line).
    const e1 = makePart('emitter', 15, 8, { freq: 47 });
    const e2 = makePart('emitter', 30, 8.5, { freq: 47 });
    spawnPartBody(sim.world, e1);
    spawnPartBody(sim.world, e2);
    sim.parts.push(e1, e2);
    sim.linkFrequencies(e1, e2);
    // Two nodes with a stressed strut between them.
    const n1 = this.stageNode(20, 14, 3);
    const n2 = this.stageNode(26, 14, 3);
    const n3 = this.stageNode(23, 10.5, 2);
    const s1 = this.stageStrut(n1, n2);
    const s2 = this.stageStrut(n1, n3);
    const s3 = this.stageStrut(n3, n2);
    // A damper under the pair.
    const n4 = this.stageNode(23, 17.5, 2);
    this.stageDamper(n1, n4);
    this.stageDamper(n2, n4);
    // Pre-stress the triangle so the heatmap shows yellow/orange.
    n2.setPosition(26.45, 14.15);
    n3.setPosition(23, 10.1);
    // Ghost strut preview: mouse near n2, valid link back to the pair.
    const cam = this.renderer.camera;
    const mx = cam.worldToScreenX(25);
    const my = cam.worldToScreenY(13.2);
    this.builder.mouse = { x: mx, y: my, wx: 25, wy: 13.2, inside: true };
    this.builder.ghostTarget = n2;
    this.builder.ghostValid = true;
    this.shotSteps = 40;
    this.shotFinal = () => {
      // Re-assert the ghost after stepping (mouse tracking is idle in shots).
      this.builder.mouse = { x: mx, y: my, wx: 25, wy: 13.2, inside: true };
      this.builder.ghostTarget = n2;
      this.builder.ghostValid = true;
      if (s1) s1.constraint.stress = Math.max(s1.constraint.stress, 0.72);
      if (s2) s2.constraint.stress = Math.max(s2.constraint.stress, 0.55);
      if (s3) s3.constraint.stress = Math.max(s3.constraint.stress, 0.62);
    };
  }

  /** Run the staged scene's fixed steps, then apply its final states. */
  runShotSteps() {
    this.sim.playing = true;
    const steps = this.shotSteps ?? 60;
    for (let i = 0; i < steps; i++) {
      this.sim.step();
      this.handleEvents(this.sim.drainEvents());
      this.effects.update(PHYSICS.dt);
    }
    this.sim.playing = false;
    if (this.shotFinal) this.shotFinal();
    this.updateStatusLine();
  }
}

const canvas = document.getElementById('game');
const game = new Game(canvas);
game.init();
