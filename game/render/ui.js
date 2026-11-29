// CYMATICA — render/ui.js
// One job: the interface drawn on the canvas. Left toolbar with all 8
// part icons, the frequency dial with its readout, the level HUD, the
// ghost placement preview, the heatmap legend and banners. It reads game
// state and draws; it never mutates it.

import { PART_ORDER, PARTS, FREQUENCY, COLOURS } from '../data/constants.js';
import { frequencyColour, stressColour } from '../assets/palettes.js';

/** Toolbar button geometry (shared with the builder's hit-test). */
export const TOOLBAR = { x: 8, y: 96, w: 72, h: 64, gap: 4 };

/** Draw the 8-part toolbar on the left, with the selected part lit. */
export function drawToolbar(ctx, selected) {
  ctx.save();
  ctx.fillStyle = COLOURS.panel;
  ctx.strokeStyle = COLOURS.panelBorder;
  ctx.lineWidth = 1;
  const totalH = PART_ORDER.length * (TOOLBAR.h + TOOLBAR.gap) + 8;
  roundRect(ctx, TOOLBAR.x - 4, TOOLBAR.y - 30, TOOLBAR.w + 8, totalH + 34, 10);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 11px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('PARTS', TOOLBAR.x + TOOLBAR.w / 2, TOOLBAR.y - 12);
  PART_ORDER.forEach((kind, i) => {
    const y = TOOLBAR.y + i * (TOOLBAR.h + TOOLBAR.gap);
    const isSel = kind === selected;
    ctx.fillStyle = isSel ? 'rgba(34, 211, 238, 0.22)' : 'rgba(30, 41, 59, 0.9)';
    roundRect(ctx, TOOLBAR.x, y, TOOLBAR.w, TOOLBAR.h, 8);
    ctx.fill();
    ctx.strokeStyle = isSel ? '#22d3ee' : '#334155';
    ctx.lineWidth = isSel ? 2 : 1;
    ctx.stroke();
    drawPartGlyph(ctx, kind, TOOLBAR.x + TOOLBAR.w / 2, y + 26);
    ctx.fillStyle = isSel ? '#a5f3fc' : COLOURS.textDim;
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(PARTS[kind].name, TOOLBAR.x + TOOLBAR.w / 2, y + 50);
    ctx.fillStyle = '#64748b';
    ctx.font = '9px sans-serif';
    ctx.fillText(`[${PARTS[kind].key}]`, TOOLBAR.x + TOOLBAR.w / 2, y + 61);
  });
  ctx.restore();
}

/** Small icon glyph for a part kind, drawn at (cx, cy). */
function drawPartGlyph(ctx, kind, cx, cy) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.lineWidth = 2;
  switch (kind) {
    case 'emitter':
      ctx.strokeStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(0, 0, 7, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 13, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = '#22d3ee';
      ctx.beginPath();
      ctx.arc(0, 0, 3, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'node':
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#94a3b8';
      ctx.stroke();
      break;
    case 'strut':
      ctx.strokeStyle = '#94a3b8';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(-13, 9);
      ctx.lineTo(13, -9);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.beginPath();
      ctx.arc(-13, 9, 4, 0, Math.PI * 2);
      ctx.arc(13, -9, 4, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'damper':
      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(-14, 0);
      ctx.lineTo(-4, 0);
      ctx.moveTo(4, 0);
      ctx.lineTo(14, 0);
      ctx.stroke();
      ctx.beginPath();
      for (let i = -1; i <= 1; i++) {
        ctx.moveTo(-4 + i * 4, -6);
        ctx.lineTo(-4 + i * 4 + 2, 6);
      }
      ctx.stroke();
      break;
    case 'lens':
      ctx.fillStyle = '#a78bfa';
      ctx.beginPath();
      ctx.ellipse(0, 0, 15, 8, -0.5, 0, Math.PI * 2);
      ctx.fill();
      break;
    case 'anchor':
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(-9, 0);
      ctx.lineTo(9, 0);
      ctx.moveTo(0, -9);
      ctx.lineTo(0, 9);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 11, 0, Math.PI * 2);
      ctx.stroke();
      break;
    case 'pulser':
      ctx.fillStyle = '#facc15';
      ctx.beginPath();
      ctx.arc(0, 0, 9, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#713f12';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('~', 0, 1);
      break;
    case 'resonator':
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 10, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 4, 0, Math.PI * 2);
      ctx.stroke();
      break;
    default:
      break;
  }
  ctx.restore();
}

/** The frequency dial: arc, needle, red zone, numeric readout. */
export function drawDial(ctx, freqHz, playing) {
  const cx = 1140;
  const cy = 620;
  const r = 52;
  ctx.save();
  ctx.fillStyle = COLOURS.panel;
  ctx.strokeStyle = COLOURS.panelBorder;
  ctx.beginPath();
  ctx.arc(cx, cy, r + 12, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  // Arc track from 135 deg to 405 deg (270 deg sweep).
  ctx.lineWidth = 7;
  ctx.strokeStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(cx, cy, r, (135 * Math.PI) / 180, (405 * Math.PI) / 180);
  ctx.stroke();
  // Red zone: 130 Hz and up.
  const redStart = 135 + ((FREQUENCY.redZone - 20) / 180) * 270;
  ctx.strokeStyle = '#f43f5e';
  ctx.beginPath();
  ctx.arc(cx, cy, r, (redStart * Math.PI) / 180, (405 * Math.PI) / 180);
  ctx.stroke();
  // Needle.
  const t = (freqHz - 20) / 180;
  const ang = (135 + t * 270) * (Math.PI / 180);
  ctx.strokeStyle = frequencyColour(freqHz);
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.lineTo(cx + Math.cos(ang) * (r - 6), cy + Math.sin(ang) * (r - 6));
  ctx.stroke();
  ctx.fillStyle = frequencyColour(freqHz);
  ctx.beginPath();
  ctx.arc(cx, cy, 5, 0, Math.PI * 2);
  ctx.fill();
  // Readout.
  ctx.fillStyle = freqHz >= FREQUENCY.redZone ? '#fda4af' : COLOURS.text;
  ctx.font = 'bold 17px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${freqHz.toFixed(1)} Hz`, cx, cy - r - 22);
  ctx.fillStyle = COLOURS.textDim;
  ctx.font = '10px sans-serif';
  ctx.fillText(playing ? 'SWEEPING' : 'SPACE: play / pause', cx, cy + r + 26);
  ctx.restore();
}

/** Top bar: title, level name, progress, energy meter, goal message. */
export function drawHud(ctx, game) {
  const sim = game.sim;
  ctx.save();
  ctx.fillStyle = COLOURS.panel;
  ctx.fillRect(0, 0, 1280, 40);
  ctx.strokeStyle = COLOURS.panelBorder;
  ctx.beginPath();
  ctx.moveTo(0, 40.5);
  ctx.lineTo(1280, 40.5);
  ctx.stroke();
  ctx.fillStyle = '#22d3ee';
  ctx.font = 'bold 16px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('CYMATICA', 12, 26);
  ctx.fillStyle = COLOURS.textDim;
  ctx.font = '11px sans-serif';
  ctx.fillText('build structures that exist only at precise frequencies', 118, 26);
  const l = sim.goals.level;
  ctx.fillStyle = COLOURS.text;
  ctx.font = 'bold 12px sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(sim.demoMode ? 'Sandbox — free build' : sim.goals.progressLine(), 640, 17);
  ctx.fillStyle = COLOURS.textDim;
  ctx.font = '11px sans-serif';
  ctx.fillText(game.statusLine, 640, 33);
  // Energy meter (right).
  ctx.fillStyle = '#1e293b';
  roundRect(ctx, 1060, 12, 150, 10, 5);
  ctx.fill();
  ctx.fillStyle = frequencyColour(sim.frequency);
  const ew = 150 * Math.min(1, sim.energy);
  if (ew > 2) {
    roundRect(ctx, 1060, 12, ew, 10, 5);
    ctx.fill();
  }
  ctx.fillStyle = COLOURS.textDim;
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'right';
  ctx.fillText('ENERGY', 1052, 21);
  ctx.restore();
}

/** Ghost preview of the part under the cursor (green = valid, red = no). */
export function drawGhost(ctx, builder, camera) {
  if (!builder.mouse.inside) return;
  const { wx, wy } = builder.mouse;
  const sx = camera.worldToScreenX(wx);
  const sy = camera.worldToScreenY(wy);
  ctx.save();
  if (builder.selected === 'strut' || builder.selected === 'damper') {
    if (builder.ghostTarget) {
      const tx = camera.worldToScreenX(builder.ghostTarget.x);
      const ty = camera.worldToScreenY(builder.ghostTarget.y);
      ctx.strokeStyle = builder.ghostValid ? 'rgba(74, 222, 128, 0.9)' : 'rgba(244, 63, 94, 0.9)';
      ctx.lineWidth = 2;
      ctx.setLineDash([6, 4]);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(sx, sy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = builder.ghostValid ? '#4ade80' : '#f43f5e';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      const d = Math.hypot(builder.ghostTarget.x - wx, builder.ghostTarget.y - wy);
      ctx.fillText(builder.ghostValid ? `${d.toFixed(1)} m — click to link` : 'too far / too close', sx, sy - 14);
    }
    // Shift-drag precision cursor, also on link previews.
    if (builder.shift) {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(sx - 12, sy);
      ctx.lineTo(sx + 12, sy);
      ctx.moveTo(sx, sy - 12);
      ctx.lineTo(sx, sy + 12);
      ctx.stroke();
      ctx.fillStyle = '#e2e8f0';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('0.1 m precision', sx, sy + 26);
    }
    ctx.restore();
    return;
  }
  const spec = PARTS[builder.selected];
  const r = (spec.radius ?? 0.5) * camera.scale;
  ctx.globalAlpha = 0.55;
  ctx.fillStyle = builder.ghostValid ? '#4ade80' : '#f43f5e';
  ctx.beginPath();
  ctx.arc(sx, sy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = builder.ghostValid ? '#4ade80' : '#f43f5e';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([4, 4]);
  ctx.beginPath();
  ctx.arc(sx, sy, r + 4, 0, Math.PI * 2);
  ctx.stroke();
  ctx.setLineDash([]);
  // Shift-drag precision cursor.
  if (builder.shift) {
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx - 12, sy);
    ctx.lineTo(sx + 12, sy);
    ctx.moveTo(sx, sy - 12);
    ctx.lineTo(sx, sy + 12);
    ctx.stroke();
    ctx.fillStyle = '#e2e8f0';
    ctx.font = 'bold 10px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('0.1 m precision', sx, sy - r - 10);
  }
  ctx.restore();
}

/** Stress heatmap legend, bottom-left. */
export function drawLegend(ctx) {
  ctx.save();
  const x = 100;
  const y = 690;
  ctx.fillStyle = COLOURS.textDim;
  ctx.font = '10px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText('STRESS', x, y - 4);
  for (let i = 0; i < 48; i++) {
    ctx.fillStyle = stressColour(i / 47);
    ctx.fillRect(x + 52 + i * 2, y - 11, 2, 7);
  }
  ctx.fillText('slack', x + 52, y + 8);
  ctx.fillText('BREAK', x + 52 + 96 - 26, y + 8);
  ctx.fillText('F: wavefield   [: freq -   ]: freq +   Space: play   R: rotate lens', x + 180, y - 4);
  ctx.restore();
}

/** Big centre banner (cleared / failed / level title). */
export function drawBanner(ctx, text, subtext, colour) {
  ctx.save();
  ctx.textAlign = 'center';
  ctx.fillStyle = 'rgba(7, 13, 24, 0.72)';
  ctx.fillRect(340, 250, 600, 110);
  ctx.strokeStyle = colour;
  ctx.lineWidth = 2;
  ctx.strokeRect(340, 250, 600, 110);
  ctx.fillStyle = colour;
  ctx.font = 'bold 30px sans-serif';
  ctx.fillText(text, 640, 300);
  ctx.fillStyle = COLOURS.text;
  ctx.font = '14px sans-serif';
  ctx.fillText(subtext, 640, 332);
  ctx.restore();
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
