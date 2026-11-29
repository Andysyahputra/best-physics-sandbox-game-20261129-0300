// CYMATICA — render/wavefield.js
// One job: draw the wavefield. A height-map mesh rippling beneath the
// build (mode: height), phase contour lines (mode: phase), or an energy
// glow (mode: energy), plus antinode markers. Reads the Wavefield solver;
// draws nothing else.

import { waveColour, antinodeColour } from '../assets/palettes.js';
import { WORLD } from '../data/constants.js';

/** Draw the wavefield height-map as a coarse grid of glowing cells. */
export function drawWavefield(ctx, wave, camera, mode) {
  const cols = 64;
  const rows = 36;
  const cw = WORLD.widthM / cols;
  const ch = (WORLD.groundY + 1) / rows;
  ctx.save();
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = c * cw + cw / 2;
      const y = r * ch + ch / 2;
      let v;
      if (mode === 'phase') {
        v = Math.sin(wave.heightAt(x, y) * 2.4);
        if (Math.abs(v) < 0.86) continue; // phase mode: only contour bands
        ctx.fillStyle = 'rgba(165, 243, 252, 0.10)';
      } else if (mode === 'energy') {
        const e = wave.energyAt(x, y);
        if (e < 0.06) continue;
        const a = Math.min(0.5, e * 0.22);
        ctx.fillStyle = `rgba(251, 191, 36, ${a.toFixed(3)})`;
      } else {
        const h = wave.heightAt(x, y);
        if (Math.abs(h) < 0.12) continue;
        ctx.fillStyle = waveColour(h);
      }
      const sx = camera.worldToScreenX(x);
      const sy = camera.worldToScreenY(y);
      const w = cw * camera.scale + 1;
      const hgt = ch * camera.scale + 1;
      ctx.fillRect(sx - w / 2, sy - hgt / 2, w, hgt);
    }
  }
  ctx.restore();
}

/** Draw antinode markers: small pulsing diamonds where |height| peaks. */
export function drawAntinodes(ctx, wave, camera) {
  const t = wave.time;
  ctx.save();
  for (let gx = 3; gx < WORLD.widthM; gx += 6) {
    for (let gy = 4; gy < WORLD.groundY; gy += 4) {
      const anti = wave.nearestAntinode(gx, gy, 1.8);
      if (!anti || anti.strength < 0.45) continue;
      const sx = camera.worldToScreenX(anti.x);
      const sy = camera.worldToScreenY(anti.y);
      const r = 4 + 2.5 * Math.sin(t * 6 + anti.x);
      ctx.strokeStyle = antinodeColour(t * 4 + anti.x);
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx, sy - r);
      ctx.lineTo(sx + r, sy);
      ctx.lineTo(sx, sy + r);
      ctx.lineTo(sx - r, sy);
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Draw the ghost target pattern for Resonance Puzzles (translucent). */
export function drawGhostPattern(ctx, pattern, camera, match01) {
  if (!pattern) return;
  ctx.save();
  ctx.strokeStyle = `rgba(226, 232, 240, ${0.35 + 0.45 * match01})`;
  ctx.fillStyle = `rgba(148, 163, 184, ${0.10 + 0.25 * match01})`;
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 5]);
  for (const pt of pattern.points) {
    const sx = camera.worldToScreenX(pt.x);
    const sy = camera.worldToScreenY(pt.y);
    ctx.beginPath();
    ctx.arc(sx, sy, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();
}
