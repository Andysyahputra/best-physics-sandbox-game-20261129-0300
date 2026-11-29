// CYMATICA — assets/palettes.js
// One job: colour ramps. Stress (blue -> yellow -> red), heat, frequency
// and the wavefield height map. Pure functions of a 0..1 value; no state.

/** Clamp a number into 0..1. */
export function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Linear interpolation between two [r, g, b] colours. */
function lerpRgb(a, b, t) {
  return [
    Math.round(a[0] + (b[0] - a[0]) * t),
    Math.round(a[1] + (b[1] - a[1]) * t),
    Math.round(a[2] + (b[2] - a[2]) * t),
  ];
}

/** Turn an [r, g, b] triple into a css rgb() string. */
export function css(rgb, alpha = 1) {
  return alpha >= 1
    ? `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`
    : `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${alpha})`;
}

// Stress ramp: calm blue -> warm yellow -> breaking red.
const STRESS_STOPS = [
  [59, 130, 246], // blue
  [34, 211, 238], // cyan
  [74, 222, 128], // green
  [250, 204, 21], // yellow
  [249, 115, 22], // orange
  [244, 63, 94], // red
];

/** Strut stress colour: t = 0 (slack) .. 1 (at break limit). */
export function stressColour(t) {
  const x = clamp01(t) * (STRESS_STOPS.length - 1);
  const i = Math.min(STRESS_STOPS.length - 2, Math.floor(x));
  return css(lerpRgb(STRESS_STOPS[i], STRESS_STOPS[i + 1], x - i));
}

// Heat ramp: cold slate -> orange glow -> white-hot.
const HEAT_STOPS = [
  [51, 65, 85],
  [194, 65, 12],
  [251, 146, 60],
  [253, 224, 71],
  [255, 255, 255],
];

/** Damper heat colour: t = 0 (cold) .. 1 (white-hot). */
export function heatColour(t) {
  const x = clamp01(t) * (HEAT_STOPS.length - 1);
  const i = Math.min(HEAT_STOPS.length - 2, Math.floor(x));
  return css(lerpRgb(HEAT_STOPS[i], HEAT_STOPS[i + 1], x - i));
}

// Frequency ramp: low Hz deep violet -> mid cyan -> high red.
const FREQ_STOPS = [
  [124, 58, 237], // violet 20 Hz
  [34, 211, 238], // cyan ~90 Hz
  [74, 222, 128], // green ~130 Hz
  [250, 204, 21], // yellow ~165 Hz
  [244, 63, 94], // red 200 Hz
];

/** Colour for a dial frequency between 20 and 200 Hz. */
export function frequencyColour(hz) {
  const t = clamp01((hz - 20) / 180);
  const x = t * (FREQ_STOPS.length - 1);
  const i = Math.min(FREQ_STOPS.length - 2, Math.floor(x));
  return css(lerpRgb(FREQ_STOPS[i], FREQ_STOPS[i + 1], x - i));
}

/** Wavefield height colour: negative trough deep blue, crest bright cyan. */
export function waveColour(h) {
  // h in -1..1
  if (h >= 0) return css(lerpRgb([15, 23, 42], [34, 211, 238], clamp01(h)), 0.12 + 0.38 * clamp01(h));
  return css(lerpRgb([15, 23, 42], [99, 102, 241], clamp01(-h)), 0.12 + 0.32 * clamp01(-h));
}

/** Antinode marker colour, pulsing with the wave phase. */
export function antinodeColour(phase) {
  const glow = 0.55 + 0.45 * Math.sin(phase);
  return `rgba(165, 243, 252, ${glow.toFixed(3)})`;
}

/** Resonator ring glow: stored energy 0..1 -> dim blue to bright white-blue. */
export function resonatorColour(energy) {
  const t = clamp01(energy);
  return css(lerpRgb([56, 189, 248], [224, 242, 254], t), 0.35 + 0.65 * t);
}
