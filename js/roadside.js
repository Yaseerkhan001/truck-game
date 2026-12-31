// What the road builders left beside the Ghat Highway: stone retaining walls, side drains, culverts, reflective studs and convex mirrors at blind bends.
import * as THREE from 'three';
import { Batch, box, cyl } from './geom.js';
import { patchMaterial, rng } from './util.js';
import { surf, boxM2 } from './mats.js';
import { std } from './road.js';

export class Roadside {
  constructor(world) { this.w = world; this.P = world.path; this.T = world.terrain; this.R = world.road; this.walls = []; }
  // A cross-section [lat, height, along the profile] swept along the road; y(s) is its foot
  sweep(s0, s1, sd, pts, y, step = 3) {
    const n = Math.max(1, Math.ceil((s1 - s0) / step)), pos = [], uv = [], idx = [], P = this.P, seg = pts.length - 1; for (let j = 0; j < seg; j++) { let v0 = 0; for (let q = 0; q < j; q++) v0 += Math.hypot(pts[q + 1][0] - pts[q][0], pts[q + 1][1] - pts[q][1]); const len = Math.hypot(pts[j + 1][0] - pts[j][0], pts[j + 1][1] - pts[j][1]), o = pos.length / 3; for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, f = y(s), end = i === 0 || i === n; for (const k of [0, 1]) { const [l, h] = pts[j + k], p = P.at(s, sd * l); pos.push(p.x, f + (end && pts.taper ? Math.min(h, .1) : h), p.z); uv.push(s, v0 + k * len); } if (i < n) { const a = o + i * 2; sd > 0 ? idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2) : idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  runs(on, step = 6, min = 24) { const L = this.P.length, out = []; let a = null; for (let s = 0; s <= L; s += step) { const v = s < L && on(s); if (v && a == null) a = s; if (!v && a != null) { if (s - a >= min) out.push([a, s - step]); a = null; } } return out; }
  build(group) {
    const { P, T, R, w } = this, H = (s, l) => { const p = P.at(s, l); return T.height(p.x, p.z); }, chunk = new Map(), B = s => { const k = Math.floor(P.wrap(s) / 420); return chunk.get(k) ?? chunk.set(k, new Batch()).get(k); }, clear = s => !w.tunnel?.near(s, 26) && Math.abs(P.delta(T.bridgeS, s)) > 100 && !w.sites.some(q => Math.abs(P.delta(q.s, s)) < q.half + 8) && !T.towns.some(t => Math.abs(P.delta(t.s, s)) < t.half + 20);
    const conc = surf('concrete', { color: 0xd8d2c6, grime: .9 }), dark = std(0x14110e, 1), stone = surf('masonry', { grime: .9 }), soil = surf('laterite', { color: 0xc9b9a8 }), white = surf('plaster', { color: 0xd6d0c0, grime: .8 }), black = std(0x1b1a19, .85), steel = std(0x8d9296, .45, .7), r = rng(77);
    for (const sd of [-1, 1]) {
      const up = s => T.onGhat(s) > .8 && clear(s) && !R.railAt(s, sd) && H(s, sd * 19) - P.at(s).y > 3.2;
      for (const [a, b] of this.runs(up)) for (let s = a; s < b; s += 120) { const e = Math.min(b, s + 120), foot = q => Math.max(H(q, sd * 7.5), P.at(q).y - .75) + .02;
        // Drain: two concrete lips with a dark channel, bridged by slabs here and there
        B(s).add(this.sweep(s, e, sd, [[6.94, -.12], [6.94, .20], [7.12, .20], [7.12, 0]], foot), conc).add(this.sweep(s, e, sd, [[7.72, 0], [7.72, .20], [7.9, .20], [7.9, -.12]], foot), conc).add(this.sweep(s, e, sd, [[7.12, .06], [7.72, .06]], foot), dark); for (let q = s + 9; q < e; q += 23 + r() * 20) { const p = P.at(q, sd * 7.42); B(s).add(boxM2(1.0, .1, 1.6), conc, p.x, foot(q) + .24, p.z, 0, Math.atan2(p.tx, p.tz)); }
        if (e - s < 20) continue; const h = 1.25 + r() * .7, base = q => H(q, sd * 9.1) - .1, W = [[9.0, -.5], [9.18, h], [9.62, h]]; W.taper = true; B(s).add(this.sweep(s, e, sd, W, base), stone); const F = [[9.62, h - .03], [11.6, h + .5]]; F.taper = true; B(s).add(this.sweep(s, e, sd, F, base), soil);
        for (let q = s; q < e; q += 6) { const p = P.at(q + 3, sd * 9.35), yw = Math.atan2(p.tx, p.tz); this.walls.push({ x: p.x, z: p.z, c: Math.cos(yw), s: Math.sin(yw), hw: .3, hd: 3.1, y1: base(q) + h, name: 'retaining wall', r: 3.2 }); } }
    }
    // Culverts: a pair of low painted walls where a stream passes under the road
    for (let s = 260; s < P.length; s += 380 + r() * 260) { if (!clear(s) || R.railAt(s, 1) || R.railAt(s, -1)) continue; for (const sd of [-1, 1]) { const p = P.at(s, sd * 6.75), yw = Math.atan2(p.tx, p.tz), y = p.y - .3; B(s).add(boxM2(.38, 1.0, 4.2), white, p.x, y + .2, p.z, 0, yw).add(boxM2(.5, .1, 4.4), conc, p.x, y + .74, p.z, 0, yw); for (const q of [-1.6, -.55, .55, 1.6]) B(s).add(box(.4, .55, .42), black, p.x + p.tx * q, y + .4, p.z + p.tz * q, 0, yw); this.walls.push({ x: p.x, z: p.z, c: Math.cos(yw), s: Math.sin(yw), hw: .22, hd: 2.15, y1: y + .75, name: 'culvert wall', r: 2.2 }); } }
    // Convex mirrors on the outside of blind bends
    const glass = this.glass = std(0xdfe8ee, .04, 1, { envMapIntensity: 1.15 }), orange = std(0xd9561a, .5); let last = -1e9; for (let s = 0; s < P.length; s += 6) { const k = P.at(s).k; if (Math.abs(k) < .0125 || s - last < 130 || !clear(s)) continue; last = s; const m = [...Array(12).keys()].reduce((b, i) => Math.abs(P.at(s + i * 5).k) > Math.abs(P.at(s + b * 5).k) ? i : b, 0) * 5, q = s + m, sd = -Math.sign(k), p = P.at(q, sd * 7.7), y = Math.max(T.height(p.x, p.z), p.y - .6), yw = Math.atan2(-sd * -p.tz, -sd * p.tx); const b = B(q), D = new THREE.SphereGeometry(1.05, 28, 8, 0, 6.2832, 0, .40).rotateX(Math.PI / 2).translate(0, 0, -.97); b.add(cyl(.05, 3.2, 8), steel, p.x, y + 1.5, p.z); for (const o of [-.55, .55]) { const a = yw + o; b.add(D.clone(), glass, p.x + Math.sin(a) * .16, y + 2.9, p.z + Math.cos(a) * .16, .14, a).add(new THREE.TorusGeometry(.42, .035, 8, 28), orange, p.x + Math.sin(a) * .14, y + 2.9, p.z + Math.cos(a) * .14, .14, a).add(new THREE.CylinderGeometry(.42, .42, .03, 24).rotateX(Math.PI / 2), orange, p.x + Math.sin(a) * .09, y + 2.9, p.z + Math.cos(a) * .09, .14, a); } R.solids.push([p.x, p.z, .12]); }
    for (const b of chunk.values()) b.build(group, { cast: true });
    // Reflective studs: white between the lanes, amber along the edges on the ghat
    const L = []; for (let s = 6.6; s < P.length; s += 9) { if (w.sites.some(q => !q.lane && false)) continue; L.push([s, 0, 0]); if (T.onGhat(s) > .5 || Math.abs(P.at(s).k) > .004) for (const l of [-4.0, 4.0]) L.push([s, l, 1]); }
    const g = new THREE.BoxGeometry(.11, .035, .09), pp = g.attributes.position; for (let i = 0; i < pp.count; i++) if (pp.getY(i) > 0) { pp.setX(i, pp.getX(i) * .72); pp.setZ(i, pp.getZ(i) * .45); } g.computeVertexNormals();
    const mat = patchMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: .35 }), { key: 'stud', post: '{ float d=length(vWP-cameraPosition); outgoingLight+=diffuseColor.rgb*uNight*smoothstep(150.,20.,d)*(1.+d*.10); }' }), m = this.studs = new THREE.InstancedMesh(g, mat, L.length), M = new THREE.Matrix4(), c = [new THREE.Color(.86, .85, .80), new THREE.Color(.95, .52, .08)]; L.forEach(([s, l, k], i) => { const p = P.at(s, l); m.setMatrixAt(i, M.makeRotationY(Math.atan2(p.tx, p.tz)).setPosition(p.x, p.y - Math.abs(l) * .012 + .018, p.z)); m.setColorAt(i, c[k]); }); m.frustumCulled = false; group.add(m);
  }
  // Low draw distances: only the studs within r metres of the eye
  near(p, r) {
    const m = this.studs; if (!m) return; const A = this.all ??= [m.instanceMatrix.array.slice(), m.instanceColor.array.slice(), m.count], l = this.at; if (l && l.r === r && (!r || Math.hypot(p.x - l.x, p.z - l.z) < 30)) return; this.at = { r, x: p.x, z: p.z }; let n = 0;
    for (let i = 0; i < A[2]; i++) { if (r && Math.hypot(A[0][i * 16 + 12] - p.x, A[0][i * 16 + 14] - p.z) > r) continue; m.instanceMatrix.array.set(A[0].subarray(i * 16, i * 16 + 16), n * 16); m.instanceColor.array.set(A[1].subarray(i * 3, i * 3 + 3), n * 3); n++; } m.count = n; m.instanceMatrix.needsUpdate = m.instanceColor.needsUpdate = true;
  }
}
