// Ground of a region map. Heights are worked out piece by piece where they are needed, so that a map of any size costs only what is near.
import { Horizon } from '../occlude.js';
import * as THREE from 'three';
import { twin } from '../render.js';
import { fbm, ridged, noise, smooth, lerp, clamp, rand64 } from '../util.js';
import { Terrain } from '../terrain.js';

const T = 256, S = 8, N = T / S + 1, F = 512, FS = 32, FN = F / FS + 1, FA = .42, FC = Math.cos(FA), FZ = Math.sin(FA), FW = 170, FH = 230, R2 = Math.SQRT1_2;
const key = (i, j) => (i + 512) * 1024 + j + 512;

export class Land {
  constructor(map, net, sites) { this.map = map; this.net = net; this.sites = sites; this.tiles = new Map(); this.o = {}; this.towns = []; this.w = 0; this.fld = 0; this.wood = 0; this.made = 0; this.nodes = Object.values(net.nodes).filter(n => n.poly); }
  // Distance to the river bank: below 0 in the water
  riverDist(x, z) { let b = 1e9; const r = this.map.river; for (let i = 0; i < r.length - 1; i++) { const [ax, az] = r[i], dx = r[i + 1][0] - ax, dz = r[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); b = Math.min(b, Math.hypot(ax + dx * t - x, az + dz * t - z) - 26 - 26 * (i + t) / r.length); } return b + noise(x / 70, z / 70) * 9; }
  // Metres to the nearest plateau road, from a coarse grid, so that hills stand back from villages and roads
  open(x, z) {
    const C = 96, M = 100, O = -4800; if (!this.gap) { const P = []; for (const r of this.net.roads) if (!r.ghat && !r.late && r.path.y[0] > 200) { const p = r.path, d = Math.max(1, Math.round(60 / p.step)); for (let i = 0; i < p.N; i += d) P.push(p.x[i], p.z[i]); } const g = this.gap = new Float32Array(M * M); for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { let b = 1e18; const X = O + i * C, Z = O + j * C; for (let k = 0; k < P.length; k += 2) { const q = (P[k] - X) ** 2 + (P[k + 1] - Z) ** 2; if (q < b) b = q; } g[j * M + i] = Math.sqrt(b); } }
    const u = clamp((x - O) / C, 0, M - 1.001), v = clamp((z - O) / C, 0, M - 1.001), i = u | 0, j = v | 0, p = u - i, q = v - j, g = this.gap, k = j * M + i; return lerp(lerp(g[k], g[k + 1], p), lerp(g[k + M], g[k + M + 1], p), q);
  }
  // The land before any road was cut: a plateau, the green wall of the ghats, low laterite hills, a river and the sea
  base(x, z) {
    const u = (x + z) * R2, w = (z - x) * R2, e = w + fbm(u / 640 + 3, w / 900, 3) * 330, a = Math.abs(u - 100);
    const top = 311 + fbm(x / 620 + 5, z / 620, 4) * 34 * smooth(-900, -2300, -a - 1400), low = lerp(46, 7, smooth(1500, 4300, w)) + Math.max(0, fbm(x / 420, z / 420 + 9, 4)) * 74 * (1 - smooth(3500, 4500, w)), k = smooth(-60, 1240, e);
    let h = lerp(top, low, k); const face = Math.sin(Math.PI * clamp(k, 0, 1)); h += face * (ridged(u / 420 + 2, w / 760, 4) - .62) * 120;
    const crest = Math.exp(-(((w + 120) / 640) ** 2)) * smooth(760, 2300, a) * smooth(130, 800, this.open(x, z)); h += crest * (ridged(x / 1100 + 7, z / 1100, 5) - .18) * 520; h += smooth(2600, 4200, a) * smooth(-200, 900, w) * (1 - smooth(1700, 3600, w)) * ridged(x / 900, z / 900 + 4, 4) * 170;
    const far = smooth(4100, 9000, Math.max(Math.abs(x), Math.abs(z))) * (1 - smooth(1500, 3600, w)); if (far) h += far * ridged(x / 1900, z / 1900, 5) * 260;
    const dr = this.riverDist(x, z); if (dr < 190) h = lerp(-5, h, smooth(-12, 190, dr) ** .85); const sea = w - this.map.sea + noise(u / 320, 3) * 190 + noise(u / 90, 8) * 40; if (sea > -330) h = lerp(h, Math.max(-14, 3.4 - (sea + 90) * .035), smooth(-330, -60, sea)); this.coast = sea; this.river = dr; this.k = k; this.face = face; return h;
  }
  forest(x, z) { const n = fbm(x / 260 + 40, z / 260, 3); return clamp(this.face * 1.7 + smooth(.05, .3, n) * .7 + smooth(330, 380, this.lastH ?? 0) * .6 - smooth(-200, 60, this.coast) - (this.k < .04 ? .18 : 0), 0, 1); }
  shape(x, z) {
    let h = this.base(x, z); this.lastH = h; const I = this.net.influence(x, z, 96, this.o); let calm = 1; for (const n of this.nodes) { const d = Math.max(Math.abs(x - n.x), Math.abs(z - n.z)); if (d < n.trim + 24) calm = Math.min(calm, smooth(n.trim + 2, n.trim + 22, d)); } let keep = 1, town = 0, wood = this.forest(x, z), water = h < 2.4;
    if (I.e < 96) { const r = I.road, ur = this.urban(r, x, z), v = ur ? 30 : r.ghat ? 5 : 12, b = ur ? 70 : r.ghat ? 25 : 58, w = 1 - smooth(v, v + b, I.e); h = lerp(h, I.y - I.drop - smooth(2.5, 7, I.e) * (r.ghat ? .1 : .5) * calm * (ur ? 0 : 1 - smooth(14, 34, I.e)), w); keep = smooth(v + 5, v + 20, I.e); town = ur && I.e < 34 ? 1 : 0; wood *= smooth(r.ghat ? 4 : 12, r.ghat ? 12 : 40, I.e); }
    for (const p of this.sites) { const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > 22500) continue; const d = p.dist(x, z); if (d < 64) { h = lerp(h, p.y - .3, 1 - smooth(9, 64, d)); keep *= smooth(12, 30, d); wood *= smooth(8, 40, d); } }
    if (I.e < 14) { h = Math.min(h, I.yn - I.drop + Math.max(0, I.e - 10) * 2.4); if (I.e < 1) h = Math.max(h, I.yn - I.drop - .5); }
    this.fld = town ? -1 : water || this.k > .12 && this.k < .97 ? 0 : keep; this.wood = town ? 0 : wood; return h;
  }
  urban(r, x, z) { if (r.kerb ?? r.pf.kerb) return true; if (!r.urbanS) return false; const o = this.uo ??= {}; let b = 1e18, q = 0; const P = r.path; for (let i = 0; i < P.N; i += 8) { const d = (P.x[i] - x) ** 2 + (P.z[i] - z) ** 2; if (d < b) { b = d; q = i; } } void o; const s = q * P.step; return r.urbanS.some(([a, c]) => s > a && s < c); }
  tile(i, j) {
    const k = key(i, j); let t = this.tiles.get(k); if (t) return t; const M = N + 2, H = new Float32Array(M * M), f = new Float32Array(N * N * 2); for (let b = -1; b <= N; b++) for (let a = -1; a <= N; a++) { H[(b + 1) * M + a + 1] = this.shape(i * T + a * S, j * T + b * S); if (a >= 0 && b >= 0 && a < N && b < N) { const q = (b * N + a) * 2; f[q] = this.fld; f[q + 1] = this.wood; } } t = { i, j, H, f, x: i * T + T / 2, z: j * T + T / 2 }; this.tiles.set(k, t); this.made++; return t;
  }
  height(x, z) { const i = Math.floor(x / T), j = Math.floor(z / T); if (Math.abs(x) > 4600 || Math.abs(z) > 4600) return this.base(x, z); const c = this.last, t = c && c.i === i && c.j === j ? c : this.last = this.tile(i, j), u = (x - i * T) / S, v = (z - j * T) / S, a = Math.min(N - 2, u | 0), b = Math.min(N - 2, v | 0), p = u - a, q = v - b, M = N + 2, k = (b + 1) * M + a + 1, h = t.H; return p + q < 1 ? h[k] + (h[k + 1] - h[k]) * p + (h[k + M] - h[k]) * q : h[k + M + 1] + (h[k + M] - h[k + M + 1]) * (1 - p) + (h[k + 1] - h[k + M + 1]) * (1 - q); }
  slope(x, z) { return Math.hypot(this.height(x + 4, z) - this.height(x - 4, z), this.height(x, z + 4) - this.height(x, z - 4)) / 8; }
  mask(x, z, c = 0) { const i = Math.floor(x / T), j = Math.floor(z / T), t = this.tile(i, j), a = clamp(Math.round((x - i * T) / S), 0, N - 1), b = clamp(Math.round((z - j * T) / S), 0, N - 1); return t.f[(b * N + a) * 2 + c]; }
  field(x, z) { const u = (x * FC + z * FZ) / FW, v = (-x * FZ + z * FC) / FH, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j, on = rand64(i, j, 3) > .38, edge = Math.min(Math.min(fu, 1 - fu) * FW, Math.min(fv, 1 - fv) * FH); return { on: on && this.mask(x, z) > .5 && this.slope(x, z) < .17, edge, kind: rand64(i, j, 0) }; }
  // Ground values as Terrain gives them: only the forest is known here
  lies(x, z, k) { return k === 3 ? this.mask(x, z, 1) : 0; }
  // The steep ground of the ghats as one grid, for the stone walls
  raw() { const [x0, z0, x1, z1] = this.map.rocks, X0 = Math.floor(x0 / S) * S, Z0 = Math.floor(z0 / S) * S, NV = Math.round((x1 - X0) / S) + 1, NZ = Math.round((z1 - Z0) / S) + 1, h = new Float32Array(NV * NZ); for (let j = 0; j < NZ; j++) for (let i = 0; i < NV; i++) h[j * NV + i] = this.height(X0 + i * S, Z0 + j * S); return { h, NV, NZ, C: S, X0, Z0 }; }
  material() { const m = Terrain.prototype.material.call(this); this.mat0 ??= m; return m; }
  // Field value and ground values (cliff, valley, bare soil, forest) from pairs of field and forest
  marks(g, fl) { const n = fl.length / 2, f = new Float32Array(n), v = new Uint8Array(n * 4); for (let i = 0; i < n; i++) { f[i] = fl[i * 2]; v[i * 4 + 3] = clamp(fl[i * 2 + 1], 0, 1) * 255; } g.setAttribute('aField', new THREE.BufferAttribute(f, 1)); g.setAttribute('aGeo', new THREE.BufferAttribute(v, 4, true)); }
  mesh(x0, z0, n, step, at, skirt) { // a square piece with its own origin and a skirt that hides joints
    const pos = [], nor = [], fl = [], idx = [], nn = n; for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) { const [y, dx, dz, f, w] = at(a, b), l = Math.hypot(dx, 2 * step, dz); pos.push(a * step, y, b * step); nor.push(-dx / l, 2 * step / l, -dz / l); fl.push(f, w); if (a < n - 1 && b < n - 1) { const k = b * n + a; idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1); } }
    const edge = []; for (let a = 0; a < n - 1; a++) edge.push([a, a + 1], [(n - 1) * n + a + 1, (n - 1) * n + a], [(a + 1) * n, a * n], [a * n + n - 1, (a + 1) * n + n - 1]); for (const [p, q] of edge) { const o = pos.length / 3; for (const k of [p, q]) for (const d of [0, skirt]) { pos.push(pos[k * 3], pos[k * 3 + 1] - d, pos[k * 3 + 2]); nor.push(nor[k * 3], nor[k * 3 + 1], nor[k * 3 + 2]); fl.push(fl[k * 2], fl[k * 2 + 1]); } idx.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); } void nn;
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); this.marks(g, fl); g.setIndex(idx); const m = new THREE.Mesh(g, this.mat0 ?? this.material()); m.position.set(x0, 0, z0); m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.receiveShadow = true; return m;
  }
  build(group) {
    this.group = group; this.blocks = []; const G = Math.ceil(this.map.half / F), CW = 2 * G * (F / FS), CH = this.ch = { h: new Float32Array(CW * CW), n: CW, x0: -G * F }; for (let i = -G; i < G; i++) for (let j = -G; j < G; j++) { const H = new Float32Array((FN + 2) ** 2), f = []; for (let b = -1; b <= FN; b++) for (let a = -1; a <= FN; a++) { const q = this.shape(i * F + a * FS, j * F + b * FS); H[(b + 1) * (FN + 2) + a + 1] = q; if (a >= 0 && b >= 0 && a < FN && b < FN) f.push(this.fld, this.wood); if (a >= 0 && b >= 0 && a < FN - 1 && b < FN - 1) CH.h[((j + G) * (FN - 1) + b) * CW + (i + G) * (FN - 1) + a] = q; } const M = FN + 2, m = this.mesh(i * F, j * F, FN, FS, (a, b) => { const k = (b + 1) * M + a + 1, q = (b * FN + a) * 2; return [H[k], H[k + 1] - H[k - 1], H[k + M] - H[k - M], f[q], f[q + 1]]; }, 26); this.blocks.push({ i, j, far: this.piece('far', m, (2 * G) ** 2), x: i * F + F / 2, z: j * F + F / 2, near: null, top: H.reduce((a, q) => Math.max(a, q), -1e9) + 24 }); }
    // Hills beyond the map, in the same colours
    const R = 15360, Q = 320, L = R * 2 / Q, E = G * F, pos = [], fl = [], idx = []; for (let j = 0; j <= L; j++) for (let i = 0; i <= L; i++) { const x = i * Q - R, z = j * Q - R, inn = Math.max(Math.abs(x), Math.abs(z)) < E - 40; pos.push(x, inn ? -80 : this.base(x, z) - (Math.max(Math.abs(x), Math.abs(z)) < E + 60 ? 8 : 0), z); fl.push(.8, inn ? 0 : this.forest(x, z)); } for (let j = 0; j < L; j++) for (let i = 0; i < L; i++) { const x = (i + .5) * Q - R, z = (j + .5) * Q - R; if (Math.max(Math.abs(x), Math.abs(z)) < E - Q) continue; const k = j * (L + 1) + i; idx.push(k, k + L + 1, k + 1, k + 1, k + L + 1, k + L + 2); }
    const D = L / 8, parts = new Map(); for (let q = 0; q < idx.length; q += 6) { const k = idx[q], b = Math.floor(k % (L + 1) / D) + 8 * Math.floor(Math.floor(k / (L + 1)) / D); (parts.get(b) ?? parts.set(b, []).get(b)).push(...idx.slice(q, q + 6)); } const all = new THREE.BufferGeometry(); all.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); this.marks(all, fl); all.setIndex(idx); all.computeVertexNormals(); const v = new THREE.Vector3(); for (const l of parts.values()) { const g = new THREE.BufferGeometry(); for (const k in all.attributes) g.setAttribute(k, all.attributes[k]); g.setIndex(l); const B = new THREE.Box3(); for (const k of l) B.expandByPoint(v.fromBufferAttribute(all.attributes.position, k)); g.boundingBox = B; g.boundingSphere = B.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(g, this.mat0); m.matrixAutoUpdate = false; group.add(m); }
  }
  // Ground pieces of one size live in one batch. A place that is no longer needed takes the next piece
  piece(kind, m, room) {
    const g = m.geometry, nv = g.attributes.position.count, ni = g.index.count; let B = (this.sets ??= {})[kind]; if (!B) { B = this.sets[kind] = { b: new THREE.BatchedMesh(room, nv * room, ni * room, twin(this.mat0)), room, spare: [], used: 0 }; B.b.receiveShadow = true; B.b.frustumCulled = false; B.b.matrixAutoUpdate = false; B.b.name = 'ground'; this.group.add(B.b); } const b = B.b;
    let s = B.spare.pop(); if (s) b.setGeometryAt(s.geo, g); else { if (B.used === B.room) { B.room *= 2; b.setGeometrySize(nv * B.room, ni * B.room); b.setInstanceCount(B.room); } B.used++; const geo = b.addGeometry(g); s = { geo, id: b.addInstance(geo) }; } b.setMatrixAt(s.id, m.matrix); b.setVisibleAt(s.id, true); g.dispose(); return { set visible(v) { b.setVisibleAt(s.id, v); }, free() { b.setVisibleAt(s.id, false); B.spare.push(s); } };
  }
  nearMesh(t) { const M = N + 2, H = t.H, f = t.f; return this.mesh(t.i * T, t.j * T, N, S, (a, b) => { const k = (b + 1) * M + a + 1, q = (b * N + a) * 2; return [H[k], H[k + 1] - H[k - 1], H[k + M] - H[k - M], f[q], f[q + 1]]; }, 9); }
  horizon() { const c = this.ch; const H = new Horizon(c.h, c.n, FS, c.x0, c.x0); for (const r of this.net.roads) H.cut(r.path); return H; }
  // Leave out ground that lies behind hills
  hide(H) { this.swapped = false; for (const b of this.blocks) { if (b.near?.length === 4) b.near.forEach((m, q) => { m.visible = !H.hidden((b.i * 2 + (q & 1)) * T + T / 2, (b.j * 2 + (q >> 1)) * T + T / 2, T * .71, b.top); }); else b.far.visible = !H.hidden(b.x, b.z, F * .71, b.top); } }
  // Swap in fine ground near the eye, at most a few pieces per call. all: do everything now
  update(p, all, reach = 640) {
    let left = all ? 1e9 : 1; const near = []; for (const b of this.blocks) { const dx = Math.max(0, Math.abs(p.x - b.x) - F / 2), dz = Math.max(0, Math.abs(p.z - b.z) - F / 2); b.d = Math.hypot(dx, dz); if (b.d < reach) near.push(b); else if (b.near && b.d > reach + 220) { for (const m of b.near) m.free(); b.near = null; b.far.visible = true; this.swapped = true; } } near.sort((a, b) => a.d - b.d);
    for (const b of near) { if (b.near?.length === 4) continue; if (left <= 0) break; b.near ??= []; while (b.near.length < 4 && left-- > 0) { const q = b.near.length, m = this.piece('fine', this.nearMesh(this.tile(b.i * 2 + (q & 1), b.j * 2 + (q >> 1))), 64); m.visible = false; b.near.push(m); } if (b.near.length === 4) { this.swapped = true; for (const m of b.near) m.visible = true; b.far.visible = false; } }
    if (this.tiles.size > 700) for (const [k, t] of this.tiles) if (Math.hypot(t.x - p.x, t.z - p.z) > 2400) { this.tiles.delete(k); if (this.tiles.size < 500) break; } this.waiting = near.some(b => b.near?.length !== 4);
  }
}
