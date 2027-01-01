// Procedural geometry: rounded lofts for bodywork, wheels, and a batcher that merges parts by material.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// [[a,b,radius]...] polygon -> dense outline with rounded corners.
export function roundPoly(pts, defR = .06, seg = 5) {
  const out = [], n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    let ax = a[0] - p[0], ay = a[1] - p[1], bx = b[0] - p[0], by = b[1] - p[1];
    const la = Math.hypot(ax, ay), lb = Math.hypot(bx, by); ax /= la; ay /= la; bx /= lb; by /= lb;
    const r = Math.min(p[2] ?? defR, la * .48, lb * .48);
    for (let k = 0; k <= seg; k++) {
      const t = k / seg, u = (1 - t) ** 2, w = t * t;
      out.push([p[0] + ax * r * u + bx * r * w, p[1] + ay * r * u + by * r * w]);
    }
  }
  return out;
}

// Extrudes a side outline of [z, y] points across x, with rounded edges, optional front bulge and side taper.
export function loft(outline, half, { r = .08, bulge = 0, front = 1e9, taper = () => 1, round = .06 } = {}) {
  const p = roundPoly(outline, round), n = p.length, st = [];
  let area = 0; for (let i = 0; i < n; i++) { const a = p[i], b = p[(i + 1) % n]; area += a[0] * b[1] - b[0] * a[1]; }
  const sg = Math.sign(area);
  const nr = p.map((_, i) => { const a = p[(i + n - 1) % n], b = p[(i + 1) % n], dx = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dx, dy) || 1; return [-dy / l * sg, dx / l * sg]; });
  for (let k = 0; k <= 5; k++) { const a = k / 5 * Math.PI / 2; st.push([half - r + r * Math.sin(a), r * (1 - Math.cos(a))]); }
  const xs = [...st.map(([x, e]) => [-x, e]).reverse()];
  for (let k = 1; k < 8; k++) xs.push([(half - r) * (k / 4 - 1), 0]);
  xs.push(...st);
  const pos = [], idx = [], m = xs.length;
  const at = (j, i) => { const [x, e] = xs[j], z = p[i][0] + nr[i][0] * e, y = p[i][1] + nr[i][1] * e; return [x * taper(y, z), y, z - bulge * Math.abs(x / half) ** 2.6 * THREE.MathUtils.smoothstep(z, front - .7, front)]; };
  for (let j = 0; j < m; j++) for (let i = 0; i < n; i++) pos.push(...at(j, i));
  for (let j = 0; j < m - 1; j++) for (let i = 0; i < n; i++) { const a = j * n + i, b = j * n + (i + 1) % n, c = a + n, d = b + n; idx.push(a, b, c, b, d, c); }
  const tris = THREE.ShapeUtils.triangulateShape(p.map((_, i) => { const q = at(0, i); return new THREE.Vector2(q[2], q[1]); }), []);
  for (const [j, f] of [[0, 1], [m - 1, 0]]) { const o = pos.length / 3; for (let i = 0; i < n; i++) pos.push(...at(j, i)); for (const t of tris) f ? idx.push(o + t[0], o + t[2], o + t[1]) : idx.push(o + t[0], o + t[1], o + t[2]); }
  const vol = (s, e) => { let v = 0; for (let q = s; q < e; q += 3) { const [a, b, c] = [idx[q] * 3, idx[q + 1] * 3, idx[q + 2] * 3]; v += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]); } return v; };
  const sideEnd = (m - 1) * n * 6, capN = tris.length * 3;
  const flip = (s, e) => { for (let q = s; q < e; q += 3) { const t = idx[q + 1]; idx[q + 1] = idx[q + 2]; idx[q + 2] = t; } };
  if (vol(0, sideEnd) < 0) flip(0, sideEnd);
  for (const s of [sideEnd, sideEnd + capN]) if (vol(s, s + capN) < 0) flip(s, s + capN);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(pos.length / 3 * 2), 2));
  return g;
}

// Surface from fn(u, v) -> [x, y, z].
export function patch(fn, nu = 8, nv = 8) {
  const pos = [], uv = [], idx = [];
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { pos.push(...fn(i / nu, j / nv)); uv.push(i / nu, j / nv); }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; idx.push(a, a + 1, a + nu + 1, a + 1, a + nu + 2, a + nu + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (r, h, s = 20, r2 = r) => new THREE.CylinderGeometry(r2, r, h, s);
// Box whose texture coordinates are in metres / size.
export function boxM(w, h, d, size = 1) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < 24; i++) { const [a, b] = dims[i >> 2]; uv.setXY(i, uv.getX(i) * a / size, uv.getY(i) * b / size); }
  return g;
}
export function rbox(w, h, d, r = .04) {
  const g = loft([[-d / 2, -h / 2], [d / 2, -h / 2], [d / 2, h / 2], [-d / 2, h / 2]], w / 2, { r: Math.min(r, w * .49), round: r * 1.4 }); return g;
}
// Box with cut edges in 44 triangles, for things that stand about in numbers
export function cbox(w, h, d, r = .04) {
  const s = [w / 2, h / 2, d / 2], e = Math.min(r, ...s.map(q => q * .8)), pos = [], nor = [], idx = [], id = (c, a) => c * 3 + a; for (let c = 0; c < 8; c++) { const q = [c & 1 ? 1 : -1, c & 2 ? 1 : -1, c & 4 ? 1 : -1]; for (let a = 0; a < 3; a++) { for (let k = 0; k < 3; k++) { pos.push(q[k] * (k === a ? s[k] : s[k] - e)); nor.push(k === a ? q[k] : 0); } } }
  const tri = (a, b, c) => { const P = i => [pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]], [A, B, C] = [P(a), P(b), P(c)], u = B.map((x, i) => x - A[i]), v = C.map((x, i) => x - A[i]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], m = A.map((x, i) => x + B[i] + C[i]); n[0] * m[0] + n[1] * m[1] + n[2] * m[2] > 0 ? idx.push(a, b, c) : idx.push(a, c, b); }, quad = (a, b, c, d) => { tri(a, b, c); tri(b, d, c); };
  for (let a = 0; a < 3; a++) { const b = (a + 1) % 3, c = (a + 2) % 3; for (const o of [0, 1 << a]) quad(id(o, a), id(o | 1 << b, a), id(o | 1 << c, a), id(o | 1 << b | 1 << c, a)); for (const o of [0, 1 << b, 1 << c, 1 << b | 1 << c]) quad(id(o, b), id(o | 1 << a, b), id(o, c), id(o | 1 << a, c)); } for (let c = 0; c < 8; c++) tri(id(c, 0), id(c, 1), id(c, 2));
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(48), 2)); g.setIndex(idx); return g;
}
export function lathe(pts, seg = 32) { const g = new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), seg); g.rotateZ(-Math.PI / 2); return g; } // axis -> x

const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
export class Batch {
  constructor() { this.map = new Map(); }
  add(geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
    return this.addM(geo, mat, M.compose(V.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz, 'YXZ')), S.set(sx, sy, sz)));
  }
  addM(geo, mat, m) {
    if (geo.spot) { geo.spot(m); return this; }
    const g = geo.index ? geo.toNonIndexed() : geo.clone();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    g.applyMatrix4(m); g.clearGroups();
    if (m.determinant() < 0) for (const k of ['position', 'normal', 'uv']) { const a = g.attributes[k], s = a.itemSize; for (let i = 0; i < a.count; i += 3) for (let c = 0; c < s; c++) { const t = a.array[(i + 1) * s + c]; a.array[(i + 1) * s + c] = a.array[(i + 2) * s + c]; a.array[(i + 2) * s + c] = t; } }
    if (!this.map.has(mat)) this.map.set(mat, []);
    this.map.get(mat).push(g); return this;
  }
  both(geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) { this.add(geo, mat, x, y, z, rx, ry, rz); return this.add(geo, mat, -x, y, z, rx, -ry, -rz); }
  build(group = new THREE.Group(), { cast = true, receive = true } = {}) {
    for (const [mat, list] of this.map) { const m = new THREE.Mesh(mergeGeometries(list), mat); { let at = 0; m.geometry.userData.parts = list.map(g => { g.computeBoundingSphere(); const n = g.attributes.position.count, p = [at, n, g.boundingSphere.radius]; at += n; return p; }); } m.castShadow = cast && !mat.transparent; m.receiveShadow = receive; group.add(m); }
    return group;
  }
}
