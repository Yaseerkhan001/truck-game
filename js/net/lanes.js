// Lanes: where a vehicle drives on each road, and the curved ways through junctions and round islands that join them.
import { clamp } from '../util.js';
export const laneAt = (r, k = 0) => r.oneway ? r.pf.one?.[Math.min(k, r.pf.one.length - 1)] ?? 0 : r.pf.lanes[Math.min(k, r.pf.lanes.length - 1)];
// A dense line with distances
export class Line {
  constructor(p) { this.p = p; this.d = [0]; for (let i = 1; i < p.length; i++) this.d.push(this.d[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); this.length = this.d.at(-1); }
  at(s, o = {}) { const p = this.p, d = this.d; s = clamp(s, 0, this.length); let i = 1; while (i < d.length - 1 && d[i] < s) i++; const a = p[i - 1], b = p[i], L = d[i] - d[i - 1] || 1, t = (s - d[i - 1]) / L, l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1; o.x = a[0] + (b[0] - a[0]) * t; o.z = a[1] + (b[1] - a[1]) * t; o.y = a[2] + (b[2] - a[2]) * t; o.tx = (b[0] - a[0]) / l; o.tz = (b[1] - a[1]) / l; return o; }
}
// The way from lane i of edge e to lane j of edge f. side: -1 for traffic on the left
export function connect(e, i, f, j, side) {
  const n = e.b, A = e.r, B = f.r, la = side * e.dir * laneAt(A, i), lb = side * f.dir * laneAt(B, j), sa = e.dir > 0 ? A.len - (n === A.b ? A.t1 : 0) : (n === A.a ? A.t0 : 0), sb = f.dir > 0 ? (n === B.a ? B.t0 : 0) : B.len - (n === B.b ? B.t1 : 0), p = A.path.at(sa, la), q = B.path.at(sb, lb), pt = [p.tx * e.dir, p.tz * e.dir], qt = [q.tx * f.dir, q.tz * f.dir], P = [];
  if (n.island) { // round the island: clockwise on a map with north up when driving on the left
    const R = n.ring ?? n.island + 5.4, a0 = Math.atan2(p.z - n.z, p.x - n.x), a1 = Math.atan2(q.z - n.z, q.x - n.x), sg = -side, tau = Math.PI * 2; let da = ((a1 - a0) * sg % tau + tau) % tau; if (e.rev === f && da < 4) da = tau - .3; // a curve that leaves the road straight on and meets the circle, the circle, and the same again on the way out
    const w = Math.min(.72, da * .46), on = a => { const A = a0 + sg * a; return [n.x + Math.cos(A) * R, n.z + Math.sin(A) * R, -Math.sin(A) * sg, Math.cos(A) * sg]; }, bez = (a, u, b, v, skip) => { const h = Math.hypot(b[0] - a[0], b[1] - a[1]) * .42, N = 12; for (let k = skip; k <= N; k++) { const t = k / N, m = 1 - t, c0 = m * m * m, c1 = 3 * m * m * t, c2 = 3 * m * t * t, c3 = t * t * t; P.push([c0 * a[0] + c1 * (a[0] + u[0] * h) + c2 * (b[0] - v[0] * h) + c3 * b[0], c0 * a[1] + c1 * (a[1] + u[1] * h) + c2 * (b[1] - v[1] * h) + c3 * b[1], n.y]); } }, A = on(w), B = on(da - w); bez([p.x, p.z], pt, A, [A[2], A[3]], 0); const M = Math.floor((da - 2 * w) * 12); for (let k = 1; k <= M; k++) P.push([...on(w + (da - 2 * w) * k / (M + 1)).slice(0, 2), n.y]); bez(B, [B[2], B[3]], [q.x, q.z], qt, M > 0 || da - 2 * w > .05 ? 0 : 1);
    return new Line(P);
  }
  const d = Math.hypot(q.x - p.x, q.z - p.z), dot = pt[0] * qt[0] + pt[1] * qt[1], h = d * (dot < -.6 ? .9 : .39 + .02 * (1 - dot)), N = Math.max(6, Math.ceil(d / 1.6)); for (let k = 0; k <= N; k++) { const t = k / N, m = 1 - t, a = m * m * m, b = 3 * m * m * t, c = 3 * m * t * t, g = t * t * t; P.push([a * p.x + b * (p.x + pt[0] * h) + c * (q.x - qt[0] * h) + g * q.x, a * p.z + b * (p.z + pt[1] * h) + c * (q.z - qt[1] * h) + g * q.z, p.y + (q.y - p.y) * t]); } n.fit?.(P, A, B); return new Line(P);
}
