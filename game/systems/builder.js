// CYMATICA — systems/builder.js
// One job: the build interaction. Toolbar selection (keys 1-8, click),
// ghost preview with snap-to-grid and Shift sub-grid precision, placement
// validation, multi-select with Ctrl+click, and frequency linking between
// emitters. It owns no physics; it asks the simulation to place things.

import { PART_ORDER, PARTS, PHYSICS, WORLD } from '../data/constants.js';

export class Builder {
  constructor(simulation) {
    this.sim = simulation;
    this.selected = 'emitter'; // currently selected part kind
    this.mouse = { x: 0, y: 0, wx: 0, wy: 0, inside: false }; // screen + world
    this.shift = false; // Shift held: fine 0.1 m snap
    this.ctrl = false; // Ctrl held: multi-select / frequency link
    this.multi = []; // multi-selected parts (Ctrl+click)
    this.ghostValid = false;
    this.ghostTarget = null; // nearest node for a strut/damper ghost
    this.placing = false; // mouse held while placing
  }

  /** Select a part kind by key ('1'..'8') or by toolbar index. */
  selectByKey(key) {
    const kind = PART_ORDER[Number(key) - 1];
    if (kind) {
      this.selected = kind;
      this.multi = [];
      return kind;
    }
    return null;
  }

  /** Snap a world coordinate to the grid (0.5 m, or 0.1 m with Shift). */
  snap(v) {
    const grid = this.shift ? PHYSICS.fineGrid : PHYSICS.snapGrid;
    return Math.round(v / grid) * grid;
  }

  /** Update the mouse position (screen px) and its world projection. */
  trackMouse(sx, sy, camera) {
    this.mouse.x = sx;
    this.mouse.y = sy;
    this.mouse.inside = sx > WORLD.originX && sx < 1280 - 8 && sy > 40 && sy < 700;
    const w = camera.screenToWorld(sx, sy);
    this.mouse.wx = this.snap(w.x);
    this.mouse.wy = this.snap(w.y);
    this.updateGhost();
  }

  /** Refresh the ghost preview: validity + link target for strut/damper. */
  updateGhost() {
    const { wx, wy } = this.mouse;
    if (!this.mouse.inside) {
      this.ghostValid = false;
      this.ghostTarget = null;
      return;
    }
    if (this.selected === 'strut' || this.selected === 'damper') {
      const near = this.sim.world.nodesNear(wx, wy, 2.2)
        .filter((n) => n.kind === 'node' || n.kind === 'anchor');
      if (near.length === 0) {
        this.ghostValid = false;
        this.ghostTarget = null;
        return;
      }
      near.sort((a, b) => Math.hypot(a.x - wx, a.y - wy) - Math.hypot(b.x - wx, b.y - wy));
      this.ghostTarget = near[0];
      // Valid when a second node exists within max length of the first.
      const others = this.sim.world.nodes.filter((n) => n !== near[0] && (n.kind === 'node' || n.kind === 'anchor'));
      const ok = others.some((n) => {
        const d = Math.hypot(n.x - near[0].x, n.y - near[0].y);
        return d >= 0.3 && d <= PHYSICS.maxStrutLength;
      });
      this.ghostValid = ok;
      return;
    }
    // Field parts and nodes: valid anywhere inside the build area, not on
    // top of another part of the same kind.
    const clash = this.sim.parts.some((p) => Math.hypot(p.x - wx, p.y - wy) < 0.7);
    this.ghostValid = !clash && wy < WORLD.groundY - 0.5;
    this.ghostTarget = null;
  }

  /** Left-click: place the selected part / link, or multi-select with Ctrl. */
  click(camera) {
    if (!this.mouse.inside) return null;
    const { wx, wy } = this.mouse;
    if (this.ctrl) {
      const part = this.sim.nearestPart(wx, wy, 1.6);
      if (part) {
        if (!this.multi.includes(part)) this.multi.push(part);
        if (this.multi.length === 2) {
          this.sim.linkFrequencies(this.multi[0], this.multi[1]);
          this.multi = [];
        }
        return { type: 'select', part };
      }
      return null;
    }
    if (this.selected === 'strut' || this.selected === 'damper') {
      if (!this.ghostValid) return null;
      return this.sim.placeLink(this.selected, wx, wy);
    }
    if (!this.ghostValid) return null;
    const opts = {};
    if (this.selected === 'node') opts.mass = 3;
    if (this.selected === 'pulser') opts.seq = this.sim.parts.filter((p) => p.kind === 'pulser').length % 4;
    return this.sim.place(this.selected, wx, wy, opts);
  }

  /** Right-click: delete the part under the cursor. */
  rightClick() {
    if (!this.mouse.inside) return null;
    return this.sim.deleteAt(this.mouse.wx, this.mouse.wy);
  }

  /** Cycle the selected part's frequency with [ / ] (emitters & lenses). */
  nudgeFrequency(deltaHz) {
    const part = this.sim.nearestPart(this.mouse.wx, this.mouse.wy, 2);
    if (part && (part.kind === 'emitter' || part.kind === 'lens')) {
      part.freq = Math.max(20, Math.min(200, part.freq + deltaHz));
      return part;
    }
    return null;
  }

  /** Rotate the selected lens with R (angle steps of 15 degrees). */
  rotateLens() {
    const part = this.sim.nearestPart(this.mouse.wx, this.mouse.wy, 2);
    if (part && part.kind === 'lens') {
      part.angle += Math.PI / 12;
      return part;
    }
    return null;
  }

  /** Toolbar button hit-test: which part button (if any) is at screen (x, y). */
  toolbarHit(x, y) {
    // Toolbar: x 8..80, y 96..96+8*64. Buttons are 64 px tall, 4 px apart.
    if (x < 8 || x > 80) return null;
    const idx = Math.floor((y - 96) / 68);
    if (idx < 0 || idx >= PART_ORDER.length) return null;
    if (y - 96 - idx * 68 > 64) return null;
    return PART_ORDER[idx];
  }

  /** Dial hit-test: is screen (x, y) on the frequency dial? */
  dialHit(x, y) {
    const dx = x - 1140;
    const dy = y - 620;
    return Math.hypot(dx, dy) <= 62;
  }

  /** Set the global frequency from a dial drag angle (radians). */
  dialFromAngle(angle) {
    // Dial sweeps 225 deg (min) to -45 deg (max) clockwise from top.
    let deg = ((angle * 180) / Math.PI + 360) % 360;
    // Map dial angle 135..405 (i.e. -225..45) to 20..200 Hz.
    let t = (deg - 135 + 360) % 360;
    if (t > 270) t = 270;
    return 20 + (t / 270) * 180;
  }
}
