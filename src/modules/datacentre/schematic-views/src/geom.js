/* Small geometry helpers shared by the drawings. */
export const r1 = n => Math.round(n * 10) / 10;
/* orthogonal polyline with rounded corners */
export function pathD(pts, r = 14) {
  const p = pts.filter((q, i) => !i || Math.abs(q[0] - pts[i - 1][0]) + Math.abs(q[1] - pts[i - 1][1]) > .01);
  if (p.length < 2) return '';
  let d = `M${r1(p[0][0])} ${r1(p[0][1])}`;
  for (let i = 1; i < p.length - 1; i++) {
    const [ax, ay] = p[i - 1], [bx, by] = p[i], [cx, cy] = p[i + 1], l1 = Math.hypot(bx - ax, by - ay), l2 = Math.hypot(cx - bx, cy - by), q = Math.min(r, l1 / 2, l2 / 2);
    if ((bx - ax) * (cy - by) === (by - ay) * (cx - bx) || q < .5) { d += `L${r1(bx)} ${r1(by)}`; continue; }
    d += `L${r1(bx - (bx - ax) / l1 * q)} ${r1(by - (by - ay) / l1 * q)}Q${r1(bx)} ${r1(by)} ${r1(bx + (cx - bx) / l2 * q)} ${r1(by + (cy - by) / l2 * q)}`;
  }
  const e = p[p.length - 1]; return d + `L${r1(e[0])} ${r1(e[1])}`;
}
/* from a to b through one or two channels: 'h' leaves sideways through the vertical channel at m, 'v' the other way round */
export const viaX = (a, m, b) => [a, [m, a[1]], [m, b[1]], b];
export const viaY = (a, m, b) => [a, [a[0], m], [b[0], m], b];
export function arrow(pts, s = 9) {
  const n = pts.length; let i = n - 2; while (i > 0 && Math.hypot(pts[n - 1][0] - pts[i][0], pts[n - 1][1] - pts[i][1]) < 1) i--;
  const [x, y] = pts[n - 1], a = Math.atan2(y - pts[i][1], x - pts[i][0]), c = Math.cos(a), q = Math.sin(a);
  return `M${r1(x)} ${r1(y)}L${r1(x - s * 1.5 * c + s * .8 * q)} ${r1(y - s * 1.5 * q - s * .8 * c)}L${r1(x - s * 1.5 * c - s * .8 * q)} ${r1(y - s * 1.5 * q + s * .8 * c)}z`;
}
export const bbox = list => { const b = [1e9, 1e9, -1e9, -1e9]; for (const n of list) { b[0] = Math.min(b[0], n.x); b[1] = Math.min(b[1], n.y); b[2] = Math.max(b[2], n.x + n.w); b[3] = Math.max(b[3], n.y + n.h); } return { x: b[0], y: b[1], w: b[2] - b[0], h: b[3] - b[1] }; };
/* smooth zoom and pan between two views (van Wijk and Nuij) */
export function flight(a, b) {
  const [ux0, uy0, w0] = a, [ux1, uy1, w1] = b, dx = ux1 - ux0, dy = uy1 - uy0, d2 = dx * dx + dy * dy, rho = 1.3;
  if (d2 < 1e-6 * w0 * w0) { const S = Math.log(w1 / w0) / rho; return { ms: Math.abs(S) * 420, at: t => [ux0 + t * dx, uy0 + t * dy, w0 * Math.exp(rho * t * S)] }; }
  const d1 = Math.sqrt(d2), r2 = rho * rho, b0 = (w1 * w1 - w0 * w0 + r2 * r2 * d2) / (2 * w0 * r2 * d1), b1 = (w1 * w1 - w0 * w0 - r2 * r2 * d2) / (2 * w1 * r2 * d1), g0 = Math.log(Math.sqrt(b0 * b0 + 1) - b0), g1 = Math.log(Math.sqrt(b1 * b1 + 1) - b1), S = (g1 - g0) / rho;
  return { ms: Math.abs(S) * 420, at: t => { const s = t * S, c0 = Math.cosh(g0), u = w0 / (r2 * d1) * (c0 * Math.tanh(rho * s + g0) - Math.sinh(g0)); return [ux0 + u * dx, uy0 + u * dy, w0 * c0 / Math.cosh(rho * s + g0)]; } };
}
