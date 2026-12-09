// OKLCH <-> sRGB hex. Out-of-gamut colors are mapped by lowering chroma.

const lin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);

function oklchToLinear(L, C, H) {
  const h = (H * Math.PI) / 180;
  const a = C * Math.cos(h), b = C * Math.sin(h);
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

const inGamut = rgb => rgb.every(c => c >= -1e-4 && c <= 1 + 1e-4);

/** returns { hex, clipped } with chroma lowered until the color fits sRGB; alpha < 1 adds an alpha byte */
export function oklchToHex(L, C, H, A = 1) {
  let rgb = oklchToLinear(L, C, H), clipped = false;
  if (!inGamut(rgb)) {
    clipped = true;
    let lo = 0, hi = C;
    for (let i = 0; i < 24; i++) {
      const mid = (lo + hi) / 2;
      if (inGamut(oklchToLinear(L, mid, H))) lo = mid; else hi = mid;
    }
    rgb = oklchToLinear(L, lo, H);
  }
  const hex = '#' + rgb.map(c => Math.round(Math.min(1, Math.max(0, gam(Math.min(1, Math.max(0, c))))) * 255)
    .toString(16).padStart(2, '0')).join('') + (A < 1 ? Math.round(A * 255).toString(16).padStart(2, '0') : '');
  return { hex, clipped };
}

/** '#rrggbb[aa]' -> ['#rrggbb', alpha 0..1] */
export function splitAlpha(hex) {
  return hex.length === 9 ? [hex.slice(0, 7), parseInt(hex.slice(7), 16) / 255] : [hex, 1];
}

export function hexToOklch(hex) {
  const A = splitAlpha(hex)[1];
  const n = parseInt(hex.slice(1, 7), 16);
  const [r, g, b] = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(v => lin(v / 255));
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const L = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s;
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s;
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  const C = Math.hypot(a, bb);
  let H = (Math.atan2(bb, a) * 180) / Math.PI;
  if (H < 0) H += 360;
  return { L, C, H: C < 1e-4 ? 0 : H, A };
}

/** CSS linear-gradient stops for a slider varying one channel */
export const CHECKER = 'repeating-conic-gradient(var(--checkA) 0 25%, var(--checkB) 0 50%) 0 0 / 10px 10px';
export function sliderGradient(channel, L, C, H) {
  if (channel === 'A') { const hex = oklchToHex(L, C, H).hex; return `linear-gradient(to right, ${hex}00, ${hex}), ${CHECKER}`; }
  const stops = [];
  for (let i = 0; i <= 12; i++) {
    const t = i / 12;
    const v = channel === 'H' ? oklchToHex(L, C, t * 360) : channel === 'L' ? oklchToHex(t, C, H) : oklchToHex(L, t * MAX_C, H);
    stops.push(v.hex);
  }
  return `linear-gradient(to right, ${stops.join(', ')})`;
}

export const MAX_C = 0.37;
