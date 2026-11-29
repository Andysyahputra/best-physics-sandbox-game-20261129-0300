// CYMATICA — render/parts.js
// One job: draw the parts. Procedural textures (brushed metal, faceted
// crystal, fibrous weave) plus the stress heatmap on struts, the heat glow
// on dampers, the cyan dashed frequency-link lines between emitters, and
// the resonator ring glow. Reads part state; changes nothing.

import { stressColour, heatColour, resonatorColour } from '../assets/palettes.js';
import { PARTS } from '../data/constants.js';

/** Draw every part and link, in world order: links first, then bodies. */
export function drawParts(ctx, sim, camera, textures) {
  drawLinks(ctx, sim, camera);
  for (const part of sim.parts) {
    const sx = camera.worldToScreenX(part.x);
    const sy = camera.worldToScreenY(part.y);
    const r = part.radius * camera.scale;
    switch (part.kind) {
      case 'emitter': drawEmitter(ctx, sx, sy, r, part); break;
      case 'node': drawNode(ctx, sx, sy, r, part, textures); break;
      case 'anchor': drawAnchor(ctx, sx, sy, r, part, textures); break;
      case 'lens': drawLens(ctx, sx, sy, r, part, textures); break;
      case 'pulser': drawPulser(ctx, sx, sy, r, part); break;
      case 'resonator': drawResonator(ctx, sx, sy, r, part, textures); break;
      default: break;
    }
  }
  drawFrequencyLinks(ctx, sim, camera);
}

/** Struts (stress heatmap) and dampers (heat glow) between nodes. */
function drawLinks(ctx, sim, camera) {
  ctx.save();
  ctx.lineCap = 'round';
  for (const link of sim.links) {
    const ax = camera.worldToScreenX(link.a.x);
    const ay = camera.worldToScreenY(link.a.y);
    const bx = camera.worldToScreenX(link.b.x);
    const by = camera.worldToScreenY(link.b.y);
    if (link.kind === 'strut') {
      const s = link.constraint;
      if (s.broken) continue;
      ctx.strokeStyle = stressColour(s.stress);
      ctx.lineWidth = 5 + s.stress * 3;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      // Bright core line so the heatmap reads at a glance.
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
    } else {
      const d = link.constraint;
      const heat = Math.min(1, d.heat);
      ctx.strokeStyle = heatColour(heat);
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.moveTo(ax, ay);
      ctx.lineTo(bx, by);
      ctx.stroke();
      // Damper coils: small zig-zag across the middle third.
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.7)';
      ctx.lineWidth = 2;
      const mx = (ax + bx) / 2;
      const my = (ay + by) / 2;
      const dx = bx - ax;
      const dy = by - ay;
      const len = Math.hypot(dx, dy) || 1;
      const px = (-dy / len) * 6;
      const py = (dx / len) * 6;
      ctx.beginPath();
      for (let i = -2; i <= 2; i++) {
        const t = i / 4;
        const x = mx + dx * t * 0.3 + (i % 2 === 0 ? px : -px);
        const y = my + dy * t * 0.3 + (i % 2 === 0 ? py : -py);
        if (i === -2) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Cyan dashed lines between frequency-linked emitters. */
function drawFrequencyLinks(ctx, sim, camera) {
  ctx.save();
  ctx.strokeStyle = 'rgba(34, 211, 238, 0.85)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([7, 6]);
  const seen = new Set();
  for (const p of sim.parts) {
    if (p.kind !== 'emitter') continue;
    for (const id of p.linked) {
      const key = [p.id, id].sort().join('|');
      if (seen.has(key)) continue;
      seen.add(key);
      const q = sim.parts.find((o) => o.id === id);
      if (!q) continue;
      ctx.beginPath();
      ctx.moveTo(camera.worldToScreenX(p.x), camera.worldToScreenY(p.y));
      ctx.lineTo(camera.worldToScreenX(q.x), camera.worldToScreenY(q.y));
      ctx.stroke();
    }
  }
  ctx.restore();
}

function drawEmitter(ctx, sx, sy, r, part) {
  ctx.save();
  // Radiating rings: radius breathes with the wave phase.
  const t = performance.now() / 1000;
  for (let i = 0; i < 3; i++) {
    const rr = r + ((t * 14 + i * 11) % 34);
    ctx.strokeStyle = `rgba(34, 211, 238, ${Math.max(0, 0.5 - i * 0.14)})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(sx, sy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.fillStyle = '#0e7490';
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#22d3ee';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Core: a sine glyph.
  ctx.strokeStyle = '#a5f3fc';
  ctx.lineWidth = 2;
  ctx.beginPath();
  for (let a = -r * 0.7; a <= r * 0.7; a += 2) {
    const y = sy + Math.sin((a / r) * 2.4) * r * 0.35;
    if (a === -r * 0.7) ctx.moveTo(sx + a, y);
    else ctx.lineTo(sx + a, y);
  }
  ctx.stroke();
  ctx.fillStyle = '#a5f3fc';
  ctx.font = 'bold 10px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${part.freq.toFixed(0)}Hz`, sx, sy + r + 12);
  ctx.restore();
}

function drawNode(ctx, sx, sy, r, part, textures) {
  ctx.save();
  const body = part.body;
  const lock = body ? body.lockGlow : 0;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fillStyle = textures.fibre;
  ctx.fill();
  ctx.strokeStyle = lock > 0.2 ? '#a5f3fc' : '#cbd5e1';
  ctx.lineWidth = lock > 0.2 ? 2.5 : 1.5;
  ctx.stroke();
  if (part.payload) {
    // Payload cargo: gold band + mass label.
    ctx.strokeStyle = '#facc15';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.72, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 11px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(`${part.mass}kg`, sx, sy - r - 6);
  }
  if (lock > 0.05) {
    ctx.fillStyle = `rgba(165, 243, 252, ${lock.toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(sx, sy, r + 4 + lock * 5, 0, Math.PI * 2);
    ctx.globalAlpha = 0.25 * lock;
    ctx.fill();
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawAnchor(ctx, sx, sy, r, part, textures) {
  ctx.save();
  // Bolted base plate.
  ctx.fillStyle = '#1e293b';
  ctx.fillRect(sx - r - 4, sy + r * 0.4, (r + 4) * 2, 6);
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fillStyle = textures.metal;
  ctx.fill();
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // Cross bolt.
  ctx.strokeStyle = '#fda4af';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(sx - r * 0.5, sy);
  ctx.lineTo(sx + r * 0.5, sy);
  ctx.moveTo(sx, sy - r * 0.5);
  ctx.lineTo(sx, sy + r * 0.5);
  ctx.stroke();
  ctx.restore();
}

function drawLens(ctx, sx, sy, r, part, textures) {
  ctx.save();
  ctx.translate(sx, sy);
  ctx.rotate(part.angle);
  ctx.beginPath();
  ctx.ellipse(0, 0, r * 1.25, r * 0.62, 0, 0, Math.PI * 2);
  ctx.fillStyle = textures.crystal;
  ctx.fill();
  ctx.strokeStyle = '#a78bfa';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Focal ray: a bright line out of the lens along its axis.
  ctx.strokeStyle = 'rgba(167, 139, 250, 0.8)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(r * 0.8, 0);
  ctx.lineTo(r * 2.6, 0);
  ctx.stroke();
  ctx.fillStyle = '#ede9fe';
  ctx.beginPath();
  ctx.arc(r * 2.6, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawPulser(ctx, sx, sy, r, part) {
  ctx.save();
  // Expanding burst ring right after a fire. firedAtWall is wall-clock
  // time set by the game when the pulser event fires (the wavefield's
  // firedAt is simulation time and must never be mixed with it).
  const sinceFire = performance.now() / 1000 - (part.firedAtWall ?? -10);
  if (sinceFire >= 0 && sinceFire < 0.8) {
    const rr = Math.max(0, r + sinceFire * 70);
    ctx.strokeStyle = `rgba(250, 204, 21, ${Math.max(0, 0.8 - sinceFire)})`;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(sx, sy, rr, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fillStyle = '#713f12';
  ctx.fill();
  ctx.strokeStyle = '#facc15';
  ctx.lineWidth = 2;
  ctx.stroke();
  // Sequence slot number.
  ctx.fillStyle = '#fde68a';
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(String(part.seq + 1), sx, sy + 0.5);
  ctx.restore();
}

function drawResonator(ctx, sx, sy, r, part, textures) {
  ctx.save();
  const energy01 = part.energy / PARTS.resonator.capacity;
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fillStyle = textures.crystal;
  ctx.fill();
  ctx.strokeStyle = resonatorColour(energy01);
  ctx.lineWidth = 2 + energy01 * 3;
  ctx.stroke();
  // Inner ring: fill level of stored energy.
  if (energy01 > 0.02) {
    ctx.beginPath();
    ctx.arc(sx, sy, r * 0.55, -Math.PI / 2, -Math.PI / 2 + energy01 * Math.PI * 2);
    ctx.strokeStyle = 'rgba(224, 242, 254, 0.9)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }
  ctx.restore();
}
