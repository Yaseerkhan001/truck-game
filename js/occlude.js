// Occlusion culling: what stands behind a hill is not drawn. From the eye, rays run over a coarse height grid in all directions and remember how
// steep the land has been so far. A group of things whose highest point lies under that line, over its whole width, cannot be seen.
import * as THREE from 'three';

const N = 240, K = 70, R0 = 55, G = 1.054, B3 = new THREE.Box3(), B4 = new THREE.Box3(), M4 = new THREE.Matrix4(), LOG = Math.log(G), TAU = Math.PI * 2;
export class Horizon {
  // h: heights on a square grid, n points a side, c metres apart, first point at (x0, z0)
  constructor(h, n, c, x0, z0) { Object.assign(this, { h, n, c, x0, z0 }); this.s = new Float32Array(N * K); this.R = Float32Array.from({ length: K }, (_, k) => R0 * G ** k); this.x = 1e9; this.y = this.z = 0; this.on = true; this.hid = 0; this.seen = 0; }
  // A road may run through a cutting that the grid is too coarse to know
  cut(path, N = path.N) { const n = this.n; for (let i = 0; i < N; i += 4) { const a = Math.round((path.x[i] - this.x0) / this.c), b = Math.round((path.z[i] - this.z0) / this.c); for (let q = -1; q < 2; q++) for (let w = -1; w < 2; w++) { const k = (b + q) * n + a + w; if (a + w >= 0 && b + q >= 0 && a + w < n && b + q < n && this.h[k] > path.y[i]) this.h[k] = path.y[i]; } } return this; }
  // Lowest of the four grid points around a place, so that a hill is never taken for higher than it is
  low(x, z) { const i = Math.floor((x - this.x0) / this.c), j = Math.floor((z - this.z0) / this.c), n = this.n; if (i < 0 || j < 0 || i >= n - 1 || j >= n - 1) return -1e9; const h = this.h, k = j * n + i; return Math.min(h[k], h[k + 1], h[k + n], h[k + n + 1]); }
  look(x, y, z) { this.x = x; this.y = y += 3.5; this.z = z; this.hid = this.seen = 0; const s = this.s, R = this.R; for (let a = 0; a < N; a++) { const c = Math.cos(a / N * TAU), d = Math.sin(a / N * TAU); let m = -1e9; for (let k = 0; k < K; k++) { const q = (this.low(x + c * R[k], z + d * R[k]) - 1 - y) / R[k]; if (q > m) m = q; s[a * K + k] = m; } } }
  hidden(x, z, r, top) {
    if (!this.on) return false; const dx = x - this.x, dz = z - this.z, D = Math.hypot(dx, dz), near = D - r - 12; if (near < 130) { this.seen++; return false; } const e = top + 1 - this.y, need = e / (e > 0 ? near : D + r) + .006, k = Math.min(K - 1, Math.floor(Math.log(near / R0) / LOG)), a = Math.atan2(dz, dx) / TAU * N, w = Math.asin(Math.min(1, (r + 8) / D)) / TAU * N + 1, s = this.s;
    for (let i = Math.floor(a - w); i <= Math.ceil(a + w); i++) if (s[((i % N + N) % N) * K + k] < need) { this.seen++; return false; } this.hid++; return true;
  }
  // The same for an entry of a list of groups: { o, ids }. Its size is measured once
  covers(e) { const b = e.size3 ??= measure(e); return !!b && this.hidden(b[0], b[1], b[2], b[3]); }
}
export function measure(e) { B3.makeEmpty(); for (const [b, id] of e.ids ?? []) { b.getBoundingBoxAt(b.getGeometryIdAt(id), B4); b.getMatrixAt(id, M4); B3.union(B4.applyMatrix4(M4)); } if (e.o) { e.o.updateWorldMatrix(true, true); e.o.traverse(m => { if (m.isMesh || m.isLine || m.isPoints) { if (m.isInstancedMesh) { m.computeBoundingBox(); B3.union(B4.copy(m.boundingBox).applyMatrix4(m.matrixWorld)); } else if (!m.isBatchedMesh) { m.geometry.boundingBox ?? m.geometry.computeBoundingBox(); B3.union(B4.copy(m.geometry.boundingBox).applyMatrix4(m.matrixWorld)); } } }); } if (B3.isEmpty()) return null; return [(B3.min.x + B3.max.x) / 2, (B3.min.z + B3.max.z) / 2, Math.hypot(B3.max.x - B3.min.x, B3.max.z - B3.min.z) / 2, B3.max.y]; }
