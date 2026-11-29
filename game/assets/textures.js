// CYMATICA — assets/textures.js
// One job: procedural canvas patterns. Brushed metal, faceted crystal and
// fibrous weave, drawn once into offscreen canvases and reused as fills.
// No image files, no network: every texture is generated in code.

/** Make an offscreen canvas of the given size. */
function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * Brushed metal: horizontal streaks of slightly varied grey, plus a few
 * darker score lines. Used on struts, anchors and the toolbar frame.
 */
export function brushedMetal(size = 128) {
  const c = makeCanvas(size, size);
  const g = c.getContext('2d');
  g.fillStyle = '#8b98a9';
  g.fillRect(0, 0, size, size);
  for (let y = 0; y < size; y++) {
    const v = 118 + Math.floor(Math.random() * 46) - 23;
    g.fillStyle = `rgb(${v},${v + 6},${v + 14})`;
    g.fillRect(0, y, size, 1);
  }
  g.strokeStyle = 'rgba(15, 23, 42, 0.25)';
  g.lineWidth = 1;
  for (let i = 0; i < 9; i++) {
    const y = Math.random() * size;
    g.beginPath();
    g.moveTo(0, y);
    g.lineTo(size, y + (Math.random() * 6 - 3));
    g.stroke();
  }
  return c;
}

/**
 * Faceted crystal: a jittered triangle mesh in violet-blue tones with bright
 * facet edges. Used on lenses and resonators.
 */
export function facetedCrystal(size = 128) {
  const c = makeCanvas(size, size);
  const g = c.getContext('2d');
  g.fillStyle = '#312e81';
  g.fillRect(0, 0, size, size);
  const step = 32;
  const pts = [];
  for (let y = -step; y <= size + step; y += step) {
    const row = [];
    for (let x = -step; x <= size + step; x += step) {
      row.push([x + (Math.random() * 14 - 7), y + (Math.random() * 14 - 7)]);
    }
    pts.push(row);
  }
  const shades = ['#4338ca', '#6366f1', '#818cf8', '#4f46e5', '#7c3aed', '#a78bfa'];
  for (let r = 0; r < pts.length - 1; r++) {
    for (let col = 0; col < pts[r].length - 1; col++) {
      const a = pts[r][col];
      const b = pts[r][col + 1];
      const d = pts[r + 1][col];
      const e = pts[r + 1][col + 1];
      g.fillStyle = shades[Math.floor(Math.random() * shades.length)];
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
      g.lineTo(e[0], e[1]);
      g.closePath();
      g.fill();
      g.fillStyle = shades[Math.floor(Math.random() * shades.length)];
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(e[0], e[1]);
      g.lineTo(d[0], d[1]);
      g.closePath();
      g.fill();
    }
  }
  g.strokeStyle = 'rgba(224, 242, 254, 0.35)';
  g.lineWidth = 1;
  for (let r = 0; r < pts.length - 1; r++) {
    for (let col = 0; col < pts[r].length - 1; col++) {
      const a = pts[r][col];
      const b = pts[r][col + 1];
      const d = pts[r + 1][col];
      g.beginPath();
      g.moveTo(a[0], a[1]);
      g.lineTo(b[0], b[1]);
      g.lineTo(d[0], d[1]);
      g.closePath();
      g.stroke();
    }
  }
  return c;
}

/**
 * Fibrous weave: crossing diagonal strands in warm slate tones.
 * Used on dampers and node shells.
 */
export function fibrousWeave(size = 128) {
  const c = makeCanvas(size, size);
  const g = c.getContext('2d');
  g.fillStyle = '#475569';
  g.fillRect(0, 0, size, size);
  for (let d = -size; d < size * 2; d += 7) {
    const v = 90 + Math.floor(Math.random() * 50);
    g.strokeStyle = `rgba(${v},${v + 8},${v + 22},0.55)`;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(d, 0);
    g.lineTo(d + size, size);
    g.stroke();
    g.strokeStyle = `rgba(${Math.max(0, v - 40)},${Math.max(0, v - 32)},${Math.max(0, v - 18)},0.4)`;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(d + size, 0);
    g.lineTo(d, size);
    g.stroke();
  }
  return c;
}

/**
 * Build all three textures once and hand back CanvasPatterns bound to a
 * rendering context. Call after the canvas exists.
 */
export function buildTextureSet(ctx) {
  return {
    metal: ctx.createPattern(brushedMetal(), 'repeat'),
    crystal: ctx.createPattern(facetedCrystal(), 'repeat'),
    fibre: ctx.createPattern(fibrousWeave(), 'repeat'),
  };
}
