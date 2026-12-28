/* Colours for the parts that do not understand CSS: the 3D model and the canvases. hex('oklch(.7 .13 232)') gives '#2aace2'; anything else comes back as it is. */
const rgb = (L, C, H) => {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180), l = (L + .3963377774 * a + .2158037573 * b) ** 3, m = (L - .1055613458 * a - .0638541728 * b) ** 3, s = (L - .0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + .2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - .3413193965 * s, -.0041960863 * l - .7034186147 * m + 1.707614701 * s];
}, inside = c => c.every(x => x > -.0002 && x < 1.0002);
export const fits = (L, C, H) => inside(rgb(L, C, H));
/* a colour that a normal screen (sRGB) cannot show keeps its lightness and hue and loses chroma until it fits; result 0 to 255 */
export function toRgb(L, C, H) { let c = rgb(L, C, H); if (!inside(c)) { let lo = 0, hi = C; for (let i = 0; i < 30; i++) { const m = (lo + hi) / 2; if (inside(rgb(L, m, H))) lo = m; else hi = m; } c = rgb(L, lo, H); } return c.map(x => { x = Math.min(1, Math.max(0, x)); return Math.round(255 * (x <= .0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - .055)); }); }
export const OKLCH = /oklch\(\s*([\d.]+%?)\s+([\d.]+)\s+([\d.]+)(?:\s*\/\s*([\d.]+%?))?\s*\)/g;
const num = s => s.endsWith('%') ? parseFloat(s) / 100 : +s;
/* alpha: true keeps it as rgba(), false drops it (three.js colours have none) */
export const hex = (css, alpha = true) => String(css).trim().replace(OKLCH, (_, L, C, H, A) => { const c = toRgb(num(L), +C, +H); return A == null || !alpha || num(A) === 1 ? '#' + c.map(x => x.toString(16).padStart(2, '0')).join('') : `rgba(${c.join(',')},${num(A)})`; });
