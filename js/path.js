// Closed road centreline: rounded polygon in plan, smoothed height profile, fast nearest-point lookup.
import { clamp, lerp } from './util.js';

export const STEP = 2;
export class RoadPath {
  constructor({ verts, heights }) {
    const raw = [], n = verts.length;
    for (let i = 0; i < n; i++) {
      const p = verts[i], a = verts[(i + n - 1) % n], b = verts[(i + 1) % n], R = p[2] ?? 160;
      const u = [p[0] - a[0], p[1] - a[1]], v = [b[0] - p[0], b[1] - p[1]], lu = Math.hypot(...u), lv = Math.hypot(...v);
      u[0] /= lu; u[1] /= lu; v[0] /= lv; v[1] /= lv;
      const ang = Math.atan2(u[0] * v[1] - u[1] * v[0], u[0] * v[0] + u[1] * v[1]), T = R * Math.tan(Math.abs(ang) / 2), sg = Math.sign(ang);
      const cx = p[0] - u[0] * T - u[1] * sg * R, cz = p[1] - u[1] * T + u[0] * sg * R, a0 = Math.atan2(p[1] - u[1] * T - cz, p[0] - u[0] * T - cx);
      const k = Math.ceil(Math.abs(ang) * R / 4);
      for (let j = 0; j <= k; j++) { const t = a0 + ang * j / k; raw.push([cx + Math.cos(t) * R, cz + Math.sin(t) * R]); }
    }
    let pts = resample(raw, STEP);
    for (let k = 0; k < 2; k++) pts = blur(pts, 14); // eases into bends like a real road
    pts = resample(pts, STEP);
    this.N = pts.length; this.length = pts.total; this.step = pts.total / this.N;
    const N = this.N; this.x = new Float32Array(N); this.z = new Float32Array(N); this.y = new Float32Array(N); this.k = new Float32Array(N);
    pts.forEach((p, i) => { this.x[i] = p[0]; this.z[i] = p[1]; });
    this.grid = new Map(); this.cell = 32;
    for (let i = 0; i < N; i++) { const key = this.key(Math.floor(this.x[i] / 32), Math.floor(this.z[i] / 32)); (this.grid.get(key) ?? this.grid.set(key, []).get(key)).push(i); }
    for (let i = 0; i < N; i++) { const a = this.tan(i - 6), b = this.tan(i + 6); this.k[i] = Math.atan2(a[0] * b[1] - a[1] * b[0], a[0] * b[0] + a[1] * b[1]) / (12 * this.step); }
    this.out = {}; this.verts = verts;
    // heights: [key, metres], key = corner index + fraction towards the next corner
    const H = heights.map(([k, h]) => [this.keyToS(k), h]).sort((a, b) => a[0] - b[0]);
    let y = [];
    for (let i = 0; i < N; i++) {
      const s = i * this.step; let j = H.findIndex(h => h[0] > s); if (j < 0) j = 0;
      const b = H[j], a = H[(j + H.length - 1) % H.length], L = this.length, span = (b[0] - a[0] + L) % L || 1;
      y.push([lerp(a[1], b[1], ((s - a[0] + L) % L) / span)]);
    }
    for (let k = 0; k < 2; k++) y = blur(y, 38);
    y.forEach((v, i) => this.y[i] = v[0]);
  }
  key(i, j) { return i * 4096 + j; }
  tan(i) { const N = this.N, a = ((i - 1) % N + N) % N, b = ((i + 1) % N + N) % N, dx = this.x[b] - this.x[a], dz = this.z[b] - this.z[a], l = Math.hypot(dx, dz); return [dx / l, dz / l]; }
  keyToS(k) {
    const i = Math.floor(k), f = k - i, n = this.verts.length, a = this.verts[i % n], b = this.verts[(i + 1) % n];
    const q = this.nearest(lerp(a[0], b[0], f), lerp(a[1], b[1], f), 200); return q.s;
  }
  wrap(s) { return ((s % this.length) + this.length) % this.length; }
  delta(a, b) { const d = this.wrap(b - a); return d > this.length / 2 ? d - this.length : d; } // signed shortest a -> b
  at(s, lat = 0, o = {}) {
    const f = this.wrap(s) / this.step, i = Math.floor(f) % this.N, j = (i + 1) % this.N, t = f - Math.floor(f);
    const N = this.N, X = this.x, Y = this.z, i0 = (i - 1 + N) % N, i1 = (i + 1) % N, j0 = (j - 1 + N) % N, j1 = (j + 1) % N, ax = X[i1] - X[i0], az = Y[i1] - Y[i0], al = Math.hypot(ax, az), bx = X[j1] - X[j0], bz = Y[j1] - Y[j0], bl = Math.hypot(bx, bz); let tx = lerp(ax / al, bx / bl, t), tz = lerp(az / al, bz / bl, t); const l = Math.hypot(tx, tz); tx /= l; tz /= l;
    o.x = lerp(this.x[i], this.x[j], t) - tz * lat; o.z = lerp(this.z[i], this.z[j], t) + tx * lat; o.y = lerp(this.y[i], this.y[j], t);
    o.tx = tx; o.tz = tz; o.k = this.k[i]; o.grade = (this.y[j] - this.y[i]) / this.step; return o;
  }
  // Road height near a point, blended across legs so hairpins do not leave steps in the ground.
  blendY(x, z, R) {
    const c = this.cell, ci = Math.floor(x / c), cj = Math.floor(z / c), k = Math.ceil(R / c); let a = 0, b = 0;
    for (let i = ci - k; i <= ci + k; i++) for (let j = cj - k; j <= cj + k; j++) for (const q of this.grid.get(this.key(i, j)) ?? []) { const dx = this.x[q] - x, dz = this.z[q] - z, w = (dx * dx + dz * dz + .5) ** -3; a += w * this.y[q]; b += w; }
    return a / b;
  }
  // Another leg of the road on the far side of a point, as inside a hairpin: distance and height, or null. n: what nearest() gave
  across(x, z, n, R) {
    const c = this.cell, ci = Math.floor(x / c), cj = Math.floor(z / c), k = Math.ceil(R / c), ux = this.x[n.i] - x, uz = this.z[n.i] - z, ul = Math.hypot(ux, uz) || 1; let best = R, bi = -1;
    for (let i = ci - k; i <= ci + k; i++) for (let j = cj - k; j <= cj + k; j++) for (const q of this.grid.get(this.key(i, j)) ?? []) { const dx = this.x[q] - x, dz = this.z[q] - z, d = Math.hypot(dx, dz); if (d < best && dx * ux + dz * uz < -.25 * d * ul) { best = d; bi = q; } }
    return bi < 0 ? null : { d: best, y: this.y[bi] };
  }
  // Nearest road point. d is metres to the right of the direction of travel. The returned object is reused.
  nearest(x, z, R = 48) {
    const c = this.cell, ci = Math.floor(x / c), cj = Math.floor(z / c), k = Math.ceil(R / c); let best = R * R, bi = -1;
    for (let i = ci - k; i <= ci + k; i++) for (let j = cj - k; j <= cj + k; j++) {
      const l = this.grid.get(this.key(i, j)); if (!l) continue;
      for (const q of l) { const dx = this.x[q] - x, dz = this.z[q] - z, d = dx * dx + dz * dz; if (d < best) { best = d; bi = q; } }
    }
    if (bi < 0) return null;
    const [tx, tz] = this.tan(bi), dx = x - this.x[bi], dz = z - this.z[bi], a = clamp(dx * tx + dz * tz, -this.step, this.step), o = this.out;
    const j = (bi + (a > 0 ? 1 : this.N - 1)) % this.N;
    o.i = bi; o.s = this.wrap(bi * this.step + a); o.d = -dx * tz + dz * tx; o.y = lerp(this.y[bi], this.y[j], Math.abs(a) / this.step); o.tx = tx; o.tz = tz; return o;
  }
}
function resample(p, step) {
  const n = p.length, L = [0]; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; L.push(L[i] + Math.hypot(b[0] - a[0], b[1] - a[1])); }
  const total = L[n], m = Math.round(total / step), out = []; let j = 0;
  for (let i = 0; i < m; i++) { const s = i * total / m; while (L[j + 1] < s) j++; const t = (s - L[j]) / (L[j + 1] - L[j] || 1), a = p[j], b = p[(j + 1) % n]; out.push([lerp(a[0], b[0], t), lerp(a[1], b[1], t)]); }
  out.total = total; return out;
}
function blur(p, w) {
  const n = p.length, d = p[0].length, sum = Array(d).fill(0), out = [];
  for (let k = -w; k <= w; k++) for (let c = 0; c < d; c++) sum[c] += p[(k + n) % n][c];
  for (let i = 0; i < n; i++) { out.push(sum.map(v => v / (2 * w + 1))); for (let c = 0; c < d; c++) sum[c] += p[(i + w + 1) % n][c] - p[(i - w + n) % n][c]; }
  return out;
}
