// Shape tools for vehicle bodywork: a curved cab skin that every panel is cut from, sweeps, tubes, plates and cushions.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { clamp, lerp } from '../../util.js';

const PI = Math.PI, HP = PI / 2;
export const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

// Smooth curve through table rows [t, a, b, c...] without overshoot.
export function curve(rows) {
  const n = rows.length, K = rows[0].length - 1, m = rows.map(() => new Float64Array(K)), d = [];
  for (let i = 0; i < n - 1; i++) d.push(rows[i].slice(1).map((v, k) => (rows[i + 1][k + 1] - v) / (rows[i + 1][0] - rows[i][0])));
  for (let k = 0; k < K; k++) for (let i = 0; i < n; i++) m[i][k] = i === 0 ? d[0][k] : i === n - 1 ? d[n - 2][k] : d[i - 1][k] * d[i][k] <= 0 ? 0 : 2 * d[i - 1][k] * d[i][k] / (d[i - 1][k] + d[i][k]);
  return t => {
    let i = 0; while (i < n - 2 && t > rows[i + 1][0]) i++; const h = rows[i + 1][0] - rows[i][0], u = clamp((t - rows[i][0]) / h, 0, 1), u2 = u * u, u3 = u2 * u, o = [];
    for (let k = 0; k < K; k++) o.push((2 * u3 - 3 * u2 + 1) * rows[i][k + 1] + (u3 - 2 * u2 + u) * h * m[i][k] + (3 * u2 - 2 * u3) * rows[i + 1][k + 1] + (u3 - u2) * h * m[i + 1][k]); return o;
  };
}

// Surface on explicit parameter lists.
export function grid(us, vs, fn) {
  const nu = us.length, nv = vs.length, pos = [], uv = [], idx = [];
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { pos.push(...fn(us[i], vs[j], i, j)); uv.push(us[i], vs[j]); }
  for (let j = 0; j < nv - 1; j++) for (let i = 0; i < nu - 1; i++) { const a = j * nu + i; idx.push(a, a + 1, a + nu, a + 1, a + nu + 1, a + nu); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
export const steps = (n, a = 0, b = 1) => Array.from({ length: n + 1 }, (_, i) => a + (b - a) * i / n);

// Cab outer surface. Rows are [height, front z, half width, z where the sides start to curve in].
// A position on it is (a, y): a runs from 0 at the centre of the front, 1 to 2 round the corner, 2 to 3 back along the side; negative a is the truck's right.
export class Skin {
  constructor(rows, { back, n = 4, m = 2.2 } = {}) { this.f = curve(rows); this.zb = back; this.n = n; this.m = m; this.K = .84; this.th = Math.asin(this.K ** (n / 2)); this.c = new Map(); }
  p(y) { const k = Math.round(y * 2e4); let r = this.c.get(k); if (!r) this.c.set(k, r = this.f(y)); return r; }
  front(x, y) { const [zc, W, zs] = this.p(y), q = Math.min(1, Math.abs(x / W)); return zs + (zc - zs) * (1 - q ** this.n) ** (1 / this.m); }
  side(z, y) { const [zc, W, zs] = this.p(y); if (z > zs) return W * Math.max(0, 1 - Math.min(1, (z - zs) / (zc - zs)) ** this.m) ** (1 / this.n); const e = Math.max(0, .07 - (z - this.zb)); return W - .012 * ((zs - z) / (zs - this.zb)) ** 2 - (e > 0 ? .07 - Math.sqrt(Math.max(0, .0049 - e * e)) : 0); }
  at(a, y) {
    const s = a < 0 ? -1 : 1, k = Math.min(3, Math.abs(a)), [zc, W, zs] = this.p(y);
    if (k <= 1) { const x = this.K * W * k; return [s * x, y, this.front(x, y)]; }
    if (k <= 2) { const t = this.th + (HP - this.th) * (k - 1); return [s * W * Math.sin(t) ** (2 / this.n), y, zs + (zc - zs) * Math.max(0, Math.cos(t)) ** (2 / this.m)]; }
    const z = zs + (this.zb - zs) * (k - 2); return [s * this.side(z, y), y, z];
  }
  aX(x, y) { const W = this.p(y)[1], q = Math.min(1, Math.abs(x) / W); return Math.sign(x) * (q <= this.K ? q / this.K : 1 + (Math.asin(q ** (this.n / 2)) - this.th) / (HP - this.th)); }
  aZ(z, y) { const [zc, , zs] = this.p(y); if (z <= zs) return 2 + (zs - z) / (zs - this.zb); const t = Math.acos(Math.min(1, (z - zs) / (zc - zs)) ** (this.m / 2)); return t >= this.th ? 1 + (t - this.th) / (HP - this.th) : this.aX(this.side(z, y), y); }
  nrm(a, y) { const e = 2e-3, A = V3(...this.at(a - e, y)), B = V3(...this.at(a + e, y)), C = V3(...this.at(a, y - e)), D = V3(...this.at(a, y + e)); return B.sub(A).cross(D.sub(C)).normalize(); }
  off(a, y, o) { const p = this.at(a, y); if (!o) return p; const n = this.nrm(a, y); return [p[0] + n.x * o, p[1] + n.y * o, p[2] + n.z * o]; }
  // A body panel with folded, softly rounded edges, so neighbours leave a real shut line. l/r: a or a(y). b/t: y or y(u).
  panel({ l, r, b, t, off = 0, nu = 10, nv = 10, th = .03, bev = .007, vmap = v => v, fold = true, warp }) {
    const F = f => typeof f === 'function' ? f : () => f, L = F(l), R = F(r), B = F(b), T = F(t), pos = (u, v) => { const y = lerp(B(u), T(u), vmap(v)); return [lerp(L(y), R(y), u), y]; };
    const dist = (p, q) => Math.hypot(...p.map((v, i) => v - q[i])), len = (f, n = 6) => { let s = 0, a = f(0); for (let i = 1; i <= n; i++) { const b = f(i / n); s += dist(a, b); a = b; } return Math.max(s, .02); };
    const wu = len(q => this.at(...pos(q, .5))), wv = len(q => this.at(...pos(.5, q)));
    const ring = (n, w) => { if (!fold) return steps(n); const e = [0, 0, bev * .3 / w, bev / w]; const mid = steps(n, bev * 2 / w, 1 - bev * 2 / w); return [...e, ...mid, ...e.map(x => 1 - x).reverse()]; }, us = ring(nu, wu), vs = ring(nv, wv), dep = [-th, -bev, -bev * .3, 0], D = (i, n) => fold ? dep[Math.min(3, i, n - 1 - i)] : 0;
    return grid(us, vs, (u, v, i, j) => { const [a, y] = pos(u, v), d = off + Math.min(D(i, us.length), D(j, vs.length)) + (warp ? warp(u, v, a, y) : 0); return this.off(a, y, d); });
  }
  // An open-fronted recess: walls drop from the skin to a floor `depth` behind it.
  tray({ l, r, b, t, depth = .1, lip = 0, nu = 10, nv = 4 }) { const F = f => typeof f === 'function' ? f : () => f, L = F(l), R = F(r), B = F(b), T = F(t), us = [0, .012, ...steps(nu, .02, .98), .988, 1], vs = [0, .03, ...steps(nv, .06, .94), .97, 1]; const e = (i, n) => i === 0 || i === n - 1 ? 0 : i === 1 || i === n - 2 ? .55 : 1; return crease(grid(us, vs, (u, v, i, j) => { const y = lerp(B(u), T(u), v); return this.off(lerp(L(y), R(y), u), y, lip - depth * Math.min(e(i, us.length), e(j, vs.length))); }), .8); }
  // Points along the skin, for seals, trim and seams.
  line(pts, off = 0, n = 12) { const o = []; for (let i = 0; i < pts.length - 1; i++) for (let k = i ? 1 : 0; k <= n; k++) { const t = k / n; o.push(V3(...this.off(lerp(pts[i][0], pts[i + 1][0], t), lerp(pts[i][1], pts[i + 1][1], t), off))); } return o; }
}

// Sweep a section [[n, up]...] along points; `nrm` is the outward direction at each point.
export function sweep(pts, nrm, section, { caps = true, closed = false } = {}) {
  const P = pts.map(p => p.isVector3 ? p : V3(...p)), n = P.length, m = section.length, pos = [], uv = [], idx = [];
  let ar = 0; for (let i = 0; i < m; i++) { const a = section[i], b = section[(i + 1) % m]; ar += a[0] * b[1] - b[0] * a[1]; }
  const t = V3(), up = V3(), N = V3();
  for (let i = 0; i < n; i++) { t.copy(P[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]).sub(P[closed ? (i + n - 1) % n : Math.max(0, i - 1)]).normalize(); const q = typeof nrm === 'function' ? nrm(i / (n - 1), i) : nrm; N.set(q.x ?? q[0], q.y ?? q[1], q.z ?? q[2]); up.crossVectors(N, t).normalize(); N.crossVectors(t, up).normalize(); for (let k = 0; k <= m; k++) { const s = section[k % m]; pos.push(P[i].x + N.x * s[0] + up.x * s[1], P[i].y + N.y * s[0] + up.y * s[1], P[i].z + N.z * s[0] + up.z * s[1]); uv.push(i / (n - 1), k / m); } }
  const f = ar > 0, w = m + 1; for (let i = 0; i < (closed ? n : n - 1); i++) for (let k = 0; k < m; k++) { const a = i * w + k, b = a + 1, c = ((i + 1) % n) * w + k, d = c + 1; f ? idx.push(a, b, c, b, d, c) : idx.push(a, c, b, b, c, d); }
  if (caps && !closed) { const tr = THREE.ShapeUtils.triangulateShape(section.map(s => new THREE.Vector2(s[0], s[1])), []); for (const [i, e] of [[0, 0], [n - 1, 1]]) { const o = pos.length / 3; for (let k = 0; k < m; k++) { pos.push(pos[(i * w + k) * 3], pos[(i * w + k) * 3 + 1], pos[(i * w + k) * 3 + 2]); uv.push(0, 0); } for (const q of tr) (e ? !f : f) ? idx.push(o + q[0], o + q[2], o + q[1]) : idx.push(o + q[0], o + q[1], o + q[2]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); const h = g.toNonIndexed(); return crease(h, .7);
}
// Smooth normals except across sharp edges.
export function crease(g, ang = .6) {
  g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = p.count, fn = [], map = new Map(), a = V3(), b = V3(), c = V3(), key = i => `${Math.round(p.getX(i) * 2e4)},${Math.round(p.getY(i) * 2e4)},${Math.round(p.getZ(i) * 2e4)}`;
  for (let i = 0; i < n; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); const q = b.clone().sub(a).cross(c.clone().sub(a)); fn.push(q); for (let k = 0; k < 3; k++) { const s = key(i + k); if (!map.has(s)) map.set(s, []); map.get(s).push(i / 3); } }
  const un = fn.map(q => q.clone().normalize()), out = new Float32Array(n * 3), co = Math.cos(ang); for (let i = 0; i < n; i++) { const f = i / 3 | 0; a.set(0, 0, 0); for (const k of map.get(key(i))) if (un[k].dot(un[f]) > co || k === f) a.add(fn[k]); a.normalize(); out[i * 3] = a.x; out[i * 3 + 1] = a.y; out[i * 3 + 2] = a.z; }
  g.setAttribute('normal', new THREE.BufferAttribute(out, 3)); return g;
}
export const ringSec = (r, n = 8, sq = 1) => Array.from({ length: n }, (_, i) => [Math.cos(i / n * 2 * PI) * r, Math.sin(i / n * 2 * PI) * r * sq]);
export function rectSec(w, h, r = .004) { const o = [], q = [[w / 2 - r, h / 2 - r, 0], [-w / 2 + r, h / 2 - r, 1], [-w / 2 + r, -h / 2 + r, 2], [w / 2 - r, -h / 2 + r, 3]]; for (const [x, y, k] of q) for (let i = 0; i <= 2; i++) { const a = (k + i / 2) * HP; o.push([x + Math.cos(a) * r, y + Math.sin(a) * r]); } return o; }
export function tube(pts, r = .01, seg = 0, rad = 8, closed = false) { const c = new THREE.CatmullRomCurve3(pts.map(p => p.isVector3 ? p : V3(...p)), closed, 'centripetal'); return new THREE.TubeGeometry(c, seg || Math.max(8, pts.length * 5), r, rad, closed); }
export const rb = (w, h, d, r = .012, s = Math.max(w, h, d) < .3 ? 1 : 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w * .499, h * .499, d * .499));
// Flat outline [[x, y]...] given thickness and bevelled edges. Faces +z, centred on its thickness.
export function plate(pts, d = .02, { bevel = .003, holes = [], seg = 12 } = {}) {
  const s = pts instanceof THREE.Shape ? pts : new THREE.Shape(pts.map(p => new THREE.Vector2(p[0], p[1]))); for (const [x, y, r] of holes) { const h = new THREE.Path(); h.absarc(x, y, r, 0, 2 * PI, true); s.holes.push(h); }
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-4, d - bevel * 2), bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 2, curveSegments: seg }); g.translate(0, 0, -d / 2 + bevel); return g;
}
export function roundRect(w, h, r) { const s = new THREE.Shape(), x = w / 2, y = h / 2; r = Math.min(r, x * .999, y * .999); s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -HP, 0); s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, HP); s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, HP, PI); s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, PI, 1.5 * PI); return s; }
// Upholstered pad: rounded block, crowned faces, sewn channels across it, optional side bolsters.
export function cushion(w, h, d, { r = .05, crown = .02, rows = 0, depth = .008, bolster = 0, seg = 7, from = -.5, to = .5 } = {}) {
  const g = new RoundedBoxGeometry(w, h, d, rows ? Math.max(seg, 12) : seg, Math.min(r, h * .49, w * .49, d * .49)), p = g.attributes.position; // top is +y, channels run along x and repeat in z
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (w / 2), y = p.getY(i) / (h / 2), z = p.getZ(i) / (d / 2), t = clamp(y, 0, 1); let o = crown * (1 - x * x) * (1 - z * z); if (bolster) o += bolster * Math.max(0, (Math.abs(x) - .52) / .48) ** 1.4 * (1 - Math.max(0, Math.abs(x) - .86) * 3) * (1 - z ** 6); if (rows && Math.abs(x) < .56) { const f = ((z * .5 - from) / (to - from)) * rows; if (f > -.02 && f < rows + .02) { const k = Math.abs(f - Math.round(f)); o -= depth * Math.exp(-k * k * 130) * Math.min(1, (.56 - Math.abs(x)) * 20); } } p.setY(i, p.getY(i) + o * t); if (Math.abs(Math.abs(x) - 1) < .02) p.setX(i, p.getX(i) + Math.sign(x) * crown * .4 * (1 - y * y) * (1 - z * z)); }
  g.computeVertexNormals(); return crease(g, 1.4);
}
export function bolt(r = .012, h = .009) { const g = new THREE.CylinderGeometry(r, r, h, 6); g.rotateX(HP); g.translate(0, 0, h / 2); return g; }
export const xf = (g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => { g.applyMatrix4(new THREE.Matrix4().compose(V3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(rx, ry, rz, 'YXZ')), V3(1, 1, 1))); return g; };
