// Collects many small things of plain colours into one mesh: kerbs, posts, rails, roofs. Colours and roughness travel with the corners (see fusedMaterial).
import * as THREE from 'three';
const C = new Map(), K = new THREE.Color(), MAXV = 65535;
// Colour as the fused material wants it: the square root of the linear value
export const tone = (hex, rough = .9, metal = 0) => { const k = hex * 1e4 + Math.round(rough * 99) * 100 + Math.round(metal * 99); let c = C.get(k); if (!c) { K.set(hex); C.set(k, c = [Math.sqrt(K.r) * 255, Math.sqrt(K.g) * 255, Math.sqrt(K.b) * 255, rough * 255, metal * 255]); } return c; };
export class Solid {
  // x0, z0: the corner all numbers are counted from, so that they stay small
  constructor(x0 = 0, z0 = 0) { this.x0 = x0; this.z0 = z0; this.p = []; this.n = []; this.c = []; this.m = []; this.i = []; this.v = 0; }
  put(p, n, c) { this.p.push(p[0] - this.x0, p[1], p[2] - this.z0); this.n.push(n[0] * 127, n[1] * 127, n[2] * 127, 0); this.c.push(c[0], c[1], c[2], 255); this.m.push(c[3], c[4], 0, 255); return this.v++; }
  // Four corners in order round the edge. n: which way the face looks
  quad(a, b, c, d, n, k) { const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2], ok = (uy * vz - uz * vy) * n[0] + (uz * vx - ux * vz) * n[1] + (ux * vy - uy * vx) * n[2] > 0, v = this.v; this.put(a, n, k); this.put(b, n, k); this.put(c, n, k); this.put(d, n, k); ok ? this.i.push(v, v + 1, v + 2, v, v + 2, v + 3) : this.i.push(v, v + 2, v + 1, v, v + 3, v + 2); }
  // A box around its middle, turned by yaw. tilt: slope along its length
  box(x, y, z, w, h, d, yaw, k, tilt = 0) { const c = Math.cos(yaw), s = Math.sin(yaw), X = w / 2, Y = h / 2, Z = d / 2, g = Math.tan(tilt), P = (a, b, e) => [x + a * c + e * s, y + b + e * g, z - a * s + e * c], R = (a, b, e) => [a * c + e * s, b, -a * s + e * c]; for (const q of [-1, 1]) { this.quad(P(-X, -Y, q * Z), P(X, -Y, q * Z), P(X, Y, q * Z), P(-X, Y, q * Z), R(0, 0, q), k); this.quad(P(q * X, -Y, -Z), P(q * X, -Y, Z), P(q * X, Y, Z), P(q * X, Y, -Z), R(q, 0, 0), k); } this.quad(P(-X, Y, -Z), P(X, Y, -Z), P(X, Y, Z), P(-X, Y, Z), [0, 1, 0], k); if (y - Y > .5) this.quad(P(-X, -Y, -Z), P(X, -Y, -Z), P(X, -Y, Z), P(-X, -Y, Z), [0, -1, 0], k); }
  // An upright post or cone from y0 to y1
  post(x, z, y0, y1, r0, r1, k, n = 6, cap = true) { const a0 = this.v; for (let i = 0; i <= n; i++) { const a = i / n * 6.28319, c = Math.cos(a), s = Math.sin(a), q = [c, (r0 - r1) / Math.max(.1, y1 - y0), s]; this.put([x + c * r0, y0, z + s * r0], q, k); this.put([x + c * r1, y1, z + s * r1], q, k); if (i < n) { const v = a0 + i * 2; this.i.push(v, v + 1, v + 2, v + 1, v + 3, v + 2); } } if (cap && r1 > .03) { const m = this.put([x, y1, z], [0, 1, 0], k), b = this.v; for (let i = 0; i <= n; i++) { const a = i / n * 6.28319; this.put([x + Math.cos(a) * r1, y1, z + Math.sin(a) * r1], [0, 1, 0], k); } for (let i = 0; i < n; i++) this.i.push(m, b + i + 1, b + i); } }
  get empty() { return !this.v; }
  mesh(mat) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Int8Array(this.n), 4, true)); g.setAttribute('aCol', new THREE.BufferAttribute(new Uint8Array(this.c), 4, true)); g.setAttribute('aRM', new THREE.BufferAttribute(new Uint8Array(this.m), 4, true)); g.setIndex(new THREE.BufferAttribute(this.v > MAXV ? new Uint32Array(this.i) : new Uint16Array(this.i), 1)); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.position.set(this.x0, 0, this.z0); m.updateMatrixWorld(); m.matrixAutoUpdate = false; return m; }
}
// Flat pictures on boards: rectangles that take their part of an atlas page
export class Sheets {
  constructor(x0, z0) { this.x0 = x0; this.z0 = z0; this.by = new Map(); }
  // a: entry of an atlas with its four texture numbers r. Centre, width, height, and the direction the face looks (yaw)
  add(a, x, y, z, w, h, yaw) { let b = this.by.get(a.mat); if (!b) this.by.set(a.mat, b = { p: [], n: [], t: [], i: [] }); const c = Math.cos(yaw), s = Math.sin(yaw), v = b.p.length / 3, r = a.r; for (const [e, u] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { b.p.push(x + e * w / 2 * c - this.x0, y + u * h / 2, z - e * w / 2 * s - this.z0); b.n.push(s, 0, c); b.t.push(e < 0 ? r[0] : r[2], u < 0 ? r[1] : r[3]); } b.i.push(v, v + 1, v + 2, v, v + 2, v + 3); }
  meshes() { const out = []; for (const [mat, b] of this.by) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(b.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(b.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.t, 2)); g.setIndex(b.i); g.computeBoundingSphere(); const m = new THREE.Mesh(g, mat); m.position.set(this.x0, 0, this.z0); m.updateMatrixWorld(); m.matrixAutoUpdate = false; out.push(m); } return out; }
}
