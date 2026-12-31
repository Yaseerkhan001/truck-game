// An open road centre line: rounded corners, eased bends, smoothed heights and banking. Same questions and answers as the closed RoadPath.
import { clamp, lerp, smooth } from '../util.js';

export const STEP = 2;
const PROFILE = {
  // hw: paved half width. med: half width of the median. lanes: distance of each lane's centre from the axis, slow lane first. sh: shoulder outside the edge line. v: design speed in km/h
  two: { hw: 5.3, med: 0, lanes: [1.85], edge: 3.75, v: 60 }, street: { hw: 6.2, med: 0, lanes: [2.0], edge: 5.9, v: 40, kerb: 1 }, narrow: { hw: 3.5, med: 0, lanes: [1.6], edge: 3.15, v: 40 },
  dual: { hw: 11.2, med: 1.6, lanes: [7.55, 3.95], edge: 9.4, v: 90 }, avenue: { hw: 9.6, med: .9, lanes: [7.0, 3.2], edge: 9.1, v: 50, kerb: 1 }, six: { hw: 15.6, med: 2, lanes: [12.0, 8.3, 4.6], edge: 13.9, v: 110 },
  slip: { hw: 3.4, med: 0, lanes: [0], edge: 2.3, v: 45, oneway: 1 }, dirt: { hw: 3.6, med: 0, lanes: [1.6], edge: 9, v: 30, loose: 1 },
};
export const profile = kind => PROFILE[kind];

export function fillet(verts) { // polygon with corner radii to a dense line
  const raw = [verts[0].slice(0, 2)], n = verts.length;
  for (let i = 1; i < n - 1; i++) { const p = verts[i], a = verts[i - 1], b = verts[i + 1], R = p[2] ?? 160, u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v); u[0] /= lu; u[1] /= lu; v[0] /= lv; v[1] /= lv; const ang = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]); if (Math.abs(ang) < 1e-4) { raw.push([p[0], p[1]]); continue; } const T = R * Math.tan(Math.abs(ang) / 2), sg = Math.sign(ang), cx = p[0] - u[0] * T - u[1] * sg * R, cz = p[1] - u[1] * T + u[0] * sg * R, a0 = Math.atan2(p[1] - u[1] * T - cz, p[0] - u[0] * T - cx), k = Math.max(2, Math.ceil(Math.abs(ang) * R / 3)); if (T > Math.min(lu, lv) * .98) console.warn('corner too tight', p, 'needs', T | 0, 'has', Math.min(lu, lv) | 0); for (let j = 0; j <= k; j++) { const t = a0 + ang * j / k; raw.push([cx + Math.cos(t) * R, cz + Math.sin(t) * R]); } }
  raw.push(verts[n - 1].slice(0, 2)); return raw;
}
function resample(p, step) { const L = [0]; for (let i = 1; i < p.length; i++) L.push(L[i - 1] + Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1])); const total = L.at(-1), m = Math.max(2, Math.round(total / step)), out = []; let j = 0; for (let i = 0; i <= m; i++) { const s = i * total / m; while (j < p.length - 2 && L[j + 1] < s) j++; const t = clamp((s - L[j]) / (L[j + 1] - L[j] || 1), 0, 1); out.push([lerp(p[j][0], p[j + 1][0], t), lerp(p[j][1], p[j + 1][1], t)]); } out.total = total; return out; }
// Running mean whose window shrinks towards both ends, so that the ends stay where they are
export function blur(a, w) { const n = a.length, S = new Float64Array(n + 1), o = new Float32Array(n); for (let i = 0; i < n; i++) S[i + 1] = S[i] + a[i]; for (let i = 0; i < n; i++) { const k = Math.min(w, i, n - 1 - i); o[i] = (S[i + k + 1] - S[i - k]) / (2 * k + 1); } return o; }

export class OpenPath {
  // o: { pts: corners [x, z, radius] or line: dense points, heights: [[corner index + fraction, metres]] or y: function of the share 0 to 1, ease }
  constructor(o) {
    let p = resample(o.line ?? fillet(o.pts), STEP); const ease = o.ease ?? 10; if (ease) for (let k = 0; k < 2; k++) { const X = blur(p.map(q => q[0]), ease), Z = blur(p.map(q => q[1]), ease); p = p.map((_, i) => [X[i], Z[i]]); } p = resample(p, STEP);
    const N = this.N = p.length; this.length = p.total; this.step = p.total / (N - 1); this.x = new Float32Array(N); this.z = new Float32Array(N); this.k = new Float32Array(N); this.b = new Float32Array(N); p.forEach((q, i) => { this.x[i] = q[0]; this.z[i] = q[1]; });
    this.tx = new Float32Array(N); this.tz = new Float32Array(N); for (let i = 0; i < N; i++) { const a = Math.max(0, i - 1), b = Math.min(N - 1, i + 1), dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz) || 1; this.tx[i] = dx / l; this.tz[i] = dz / l; }
    for (let i = 0; i < N; i++) { const a = Math.max(0, i - 5), b = Math.min(N - 1, i + 5); this.k[i] = Math.atan2(this.tx[a] * this.tz[b] - this.tz[a] * this.tx[b], this.tx[a] * this.tx[b] + this.tz[a] * this.tz[b]) / ((b - a) * this.step); }
    let y = new Float32Array(N); if (o.y) for (let i = 0; i < N; i++) y[i] = o.y(i / (N - 1), i * this.step, this.length); if (o.even) y = blur(blur(y, 13), 13); if (!o.y) { const H = (o.heights ?? [[0, 0]]).map(([k, h]) => [this.keyToS(o.pts, k), h]); for (let i = 0; i < N; i++) { const s = i * this.step; let j = H.findIndex(h => h[0] > s); if (j < 0) y[i] = H.at(-1)[1]; else if (j === 0) y[i] = H[0][1]; else { const a = H[j - 1], b = H[j]; y[i] = lerp(a[1], b[1], (s - a[0]) / (b[0] - a[0])); } } const w = o.soft ?? 34; y = blur(blur(y, w), w); }
    this.y = y; this.out = {};
  }
  keyToS(pts, k) { const n = pts.length, i = Math.min(n - 2, Math.floor(k)), f = k - i, x = lerp(pts[i][0], pts[i + 1][0], f), z = lerp(pts[i][1], pts[i + 1][1], f); let b = 1e18, q = 0; for (let j = 0; j < this.N; j++) { const d = (this.x[j] - x) ** 2 + (this.z[j] - z) ** 2; if (d < b) { b = d; q = j; } } return q * this.step; }
  // Banking into bends for the design speed, eased in and out
  bank(v, max = .05) { const u = (v / 3.6) ** 2 / 9.81 * .45; let b = this.k.map(k => clamp(k * u, -max, max)); this.b = blur(blur(b, 12), 12); }
  wrap(s) { return clamp(s, 0, this.length); }
  delta(a, b) { return b - a; }
  tan(i) { i = clamp(i, 0, this.N - 1); return [this.tx[i], this.tz[i]]; }
  at(s, lat = 0, o = {}) { const f = clamp(s, 0, this.length) / this.step, i = Math.min(this.N - 2, Math.floor(f)), j = i + 1, t = f - i; let tx = lerp(this.tx[i], this.tx[j], t), tz = lerp(this.tz[i], this.tz[j], t); const l = Math.hypot(tx, tz) || 1; tx /= l; tz /= l; const over = s < 0 ? s : s > this.length ? s - this.length : 0; o.x = lerp(this.x[i], this.x[j], t) - tz * lat + tx * over; o.z = lerp(this.z[i], this.z[j], t) + tx * lat + tz * over; o.y = lerp(this.y[i], this.y[j], t); o.tx = tx; o.tz = tz; o.k = lerp(this.k[i], this.k[j], t); o.grade = (this.y[j] - this.y[i]) / this.step; o.b = lerp(this.b[i], this.b[j], t); return o; }
  near(x, z) { let b = 1e18, q = 0; for (let i = 0; i < this.N; i++) { const d = (this.x[i] - x) ** 2 + (this.z[i] - z) ** 2; if (d < b) { b = d; q = i; } } return this.hit(q, x, z, {}); }
  // Turn a grid hit into road terms. i: nearest sample
  hit(i, x, z, o = this.out) { const tx = this.tx[i], tz = this.tz[i], dx = x - this.x[i], dz = z - this.z[i], end = i === 0 || i === this.N - 1, a0 = dx * tx + dz * tz, a = end ? a0 : clamp(a0, -this.step, this.step), j = clamp(i + (a > 0 ? 1 : -1), 0, this.N - 1), t = Math.min(1, Math.abs(a) / this.step); o.i = i; o.s = clamp(i * this.step + a, 0, this.length); o.beyond = end ? (i === 0 ? Math.max(0, -a0) : Math.max(0, a0)) : 0; o.d = -dx * tz + dz * tx; o.y = lerp(this.y[i], this.y[j], t); o.b = lerp(this.b[i], this.b[j], t); o.g = (this.y[Math.min(i + 1, this.N - 1)] - this.y[Math.max(i - 1, 0)]) / (this.step * (i === 0 || i === this.N - 1 ? 1 : 2)); o.tx = tx; o.tz = tz; o.k = this.k[i]; return o; }
}
