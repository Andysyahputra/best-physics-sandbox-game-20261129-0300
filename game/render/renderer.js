// CYMATICA — render/renderer.js
// One job: the frame. Owns the camera (world <-> screen), clears and
// paints the background grid and ground, then draws in layer order:
// wavefield -> ghost pattern -> parts -> effects -> UI. Called once per
// animation frame by main.js.

import { WORLD, COLOURS } from '../data/constants.js';
import { drawWavefield, drawAntinodes, drawGhostPattern } from './wavefield.js';
import { drawParts } from './parts.js';
import { drawToolbar, drawDial, drawHud, drawGhost, drawLegend, drawBanner } from './ui.js';
import { buildTextureSet } from '../assets/textures.js';

/** Camera: pan + zoom over the world, with world<->screen projection. */
export class Camera {
  constructor() {
    this.scale = WORLD.scale; // px per metre
    this.ox = WORLD.originX; // screen px of world x = 0
    this.oy = WORLD.originY; // screen px of world y = 0
  }

  worldToScreenX(wx) {
    return this.ox + wx * this.scale;
  }

  worldToScreenY(wy) {
    return this.oy + wy * this.scale;
  }

  screenToWorld(sx, sy) {
    return { x: (sx - this.ox) / this.scale, y: (sy - this.oy) / this.scale };
  }

  zoomAt(sx, sy, factor) {
    const before = this.screenToWorld(sx, sy);
    this.scale = Math.max(10, Math.min(60, this.scale * factor));
    this.ox = sx - before.x * this.scale;
    this.oy = sy - before.y * this.scale;
  }

  pan(dx, dy) {
    this.ox += dx;
    this.oy += dy;
  }
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.camera = new Camera();
    this.textures = buildTextureSet(this.ctx);
    this.waveMode = 'height'; // height | phase | energy
  }

  /** Paint one frame of the game. */
  render(game) {
    const ctx = this.ctx;
    const sim = game.sim;
    const cam = this.camera;
    const W = this.canvas.width;
    const H = this.canvas.height;

    // Background: dark slate gradient.
    const bg = ctx.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, COLOURS.background);
    bg.addColorStop(1, COLOURS.backgroundDeep);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, W, H);

    this.drawGrid(ctx, cam);
    this.drawGround(ctx, cam);

    // Layer 1: wavefield height-map beneath the build.
    drawWavefield(ctx, sim.wave, cam, this.waveMode);
    drawAntinodes(ctx, sim.wave, cam);

    // Layer 2: ghost target pattern (puzzle levels) + transport target zone.
    const level = sim.goals.level;
    if (level && level.goal === 'pattern') {
      const match = game.patternMatch ?? 0;
      drawGhostPattern(ctx, level.targetPattern, cam, match);
    }
    if (level && level.goal === 'transport') {
      const tx = cam.worldToScreenX(level.targetX);
      const ty = cam.worldToScreenY(level.targetY);
      ctx.save();
      ctx.strokeStyle = 'rgba(74, 222, 128, 0.8)';
      ctx.setLineDash([8, 6]);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(tx, ty, level.targetRadius * cam.scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = '#4ade80';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('DELIVER HERE', tx, ty - level.targetRadius * cam.scale - 8);
      ctx.restore();
    }

    // Layer 3: parts and links.
    drawParts(ctx, sim, cam, this.textures);

    // Layer 4: effects (particles, rings, sparkles, heat shimmer).
    game.effects.draw(ctx);
    game.effects.drawHeatShimmer(ctx, sim, cam);

    // Layer 5: UI — ghost preview, toolbar, dial, HUD, legend, banners.
    if (game.mode === 'build' || game.mode === 'sim') {
      drawGhost(ctx, game.builder, cam);
    }
    drawToolbar(ctx, game.builder.selected);
    drawDial(ctx, sim.frequency, sim.playing);
    drawHud(ctx, game);
    drawLegend(ctx);

    if (sim.goals.status === 'cleared') {
      drawBanner(ctx, level.goal === 'pattern' ? `CHAMBER ${level.index} CLEARED` : 'LEVEL CLEARED', sim.goals.message, '#4ade80');
    } else if (sim.goals.status === 'failed') {
      drawBanner(ctx, 'STRUCTURE FAILED', sim.goals.message, '#f43f5e');
    }
  }

  /** Faint 1 m grid + brighter 5 m lines. */
  drawGrid(ctx, cam) {
    ctx.save();
    ctx.strokeStyle = COLOURS.grid;
    ctx.lineWidth = 1;
    for (let x = 0; x <= WORLD.widthM; x++) {
      const sx = cam.worldToScreenX(x);
      ctx.beginPath();
      ctx.moveTo(sx, cam.worldToScreenY(0));
      ctx.lineTo(sx, cam.worldToScreenY(WORLD.groundY + 1));
      ctx.stroke();
    }
    for (let y = 0; y <= WORLD.groundY + 1; y++) {
      const sy = cam.worldToScreenY(y);
      ctx.beginPath();
      ctx.moveTo(cam.worldToScreenX(0), sy);
      ctx.lineTo(cam.worldToScreenX(WORLD.widthM), sy);
      ctx.stroke();
    }
    ctx.restore();
  }

  /** Ground slab + its top line. */
  drawGround(ctx, cam) {
    const gy = cam.worldToScreenY(WORLD.groundY);
    ctx.save();
    ctx.fillStyle = COLOURS.ground;
    ctx.fillRect(0, gy, this.canvas.width, this.canvas.height - gy);
    ctx.strokeStyle = COLOURS.groundLine;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(this.canvas.width, gy);
    ctx.stroke();
    ctx.restore();
  }
}
