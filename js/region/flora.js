// Trees of a region, planted cell by cell around the eye and cleared again behind it. The same place always grows the same trees.
import * as THREE from 'three';
import { rng } from '../util.js';
import { Vegetation } from '../vegetation.js';

const CELL = 128, CROWN = [[6.6, 3.7], [11.2, 2.4], [8, 1.9], [6.8, 3.6]], REACH = [900, 1300, 1700, 2100];
export class Flora extends Vegetation {
  scatter() { this.solid = []; this.crowns = []; this.cells = new Map(); this.count = 0; }
  // list of [x, y, z, kind, size, turn] for one cell
  plant(i, j) {
    const r = rng(i * 7919 + j * 104729 + 17), T = this.t, L = [], put = (x, z, k, s) => { if (T.bare(x, z, 3.2)) return; const y = T.height(x, z); if (y < 1.7) return; L.push([x, y - .15, z, k, s, r() * 6.28]); }; const cx = (i + .5) * CELL, cz = (j + .5) * CELL; if (Math.abs(cx) > 4300 || Math.abs(cz) > 4300) return L; T.base(cx, cz); if (T.coast > 110) return L;
    for (let q = 0; q < 150; q++) { const x = (i + r()) * CELL, z = (j + r()) * CELL, w = T.mask(x, z, 1), y = T.height(x, z); if (r() > w * .95 + .015) continue; const f = T.field(x, z); if (f.on || T.slope(x, z) > 1.1) continue; const low = y < 70; put(x, z, low ? (r() < .52 ? 1 : r() < .6 ? 0 : 3) : r() < .72 ? 0 : r() < .8 ? 3 : 2, (w > .6 ? .85 : .65) + r() * .6); }
    for (let q = 0; q < 46; q++) { const x = (i + r()) * CELL, z = (j + r()) * CELL, f = T.field(x, z), low = T.height(x, z) < 70; if (f.on ? f.edge < 3 && r() < .75 : T.mask(x, z) > -.5 && r() < .06) put(x, z, low ? (r() < .75 ? 1 : 0) : r() < .6 ? 0 : r() < .8 ? 3 : 2, .55 + r() * .5); }
    // Palms along the beach
    if (T.coast > -260) for (let q = 0; q < 40; q++) { const x = (i + r()) * CELL, z = (j + r()) * CELL; T.base(x, z); if (T.coast > -190 && T.coast < -70 && r() < .8) put(x, z, 1, .7 + r() * .5); } return L;
  }
  grow(i, j) {
    const list = this.plant(i, j), ch = { i, j, list, far: null, near: null, c: new THREE.Vector3((i + .5) * CELL, 0, (j + .5) * CELL), own: [] }; this.cells.set(i * 1000 + j, ch); if (!list.length) return ch; const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color();
    const g = this.farG.clone(), far = ch.far = new THREE.InstancedMesh(g, this.farM, list.length), ak = new Float32Array(list.length); ch.tint = k => C.setHSL(.2 + .08 * Math.sin(k * 7.1), .22, .78 + .2 * Math.sin(k * 3.7) * Math.cos(k)); list.forEach((t, k) => { far.setMatrixAt(k, M.compose(V.set(t[0], t[1], t[2]), Q.setFromEuler(E.set(0, t[5], 0)), S.setScalar(t[4]))); far.setColorAt(k, ch.tint(k)); ak[k] = t[3]; }); g.setAttribute('aK', new THREE.InstancedBufferAttribute(ak, 1)); far.computeBoundingSphere(); this.group.add(far); this.count += list.length;
    const W = this.w; if (W) for (const t of list) { const n = W.net.near(t[0], t[2], 34); if (!n) continue; const a = { x: t[0], z: t[2], r: .45, y1: 99 + t[1] }, b = { x: t[0], y: t[1] + CROWN[t[3]][0] * t[4], z: t[2], crown: CROWN[t[3]][1] * t[4] }; W.put(a.x, a.z, a.r, a); W.put(b.x, b.z, b.crown, b, W.over); ch.own.push(a, b); } this.chunks.push(ch); return ch;
  }
  fell(k, ch) { this.cells.delete(k); if (!ch.far) return; this.count -= ch.list.length; this.group.remove(ch.far); ch.far.geometry.dispose(); ch.far.dispose(); if (ch.near) { ch.near.children.forEach(m => m.dispose()); this.group.remove(ch.near); } this.chunks.splice(this.chunks.indexOf(ch), 1); for (const o of ch.own) o.crown ? this.w.take(o.x, o.z, o.crown, o, this.w.over) : this.w.take(o.x, o.z, o.r, o); }
  update(p, quality, all) {
    const R = REACH[quality], a = v => Math.floor(v / CELL); let left = all ? 1e9 : 2; const k = a(p.x) * 1000 + a(p.z); if (k !== this.at0 || this.todo || all) { this.at0 = k; this.todo = false; const D = []; for (let i = a(p.x - R); i <= a(p.x + R); i++) for (let j = a(p.z - R); j <= a(p.z + R); j++) { const d = Math.hypot((i + .5) * CELL - p.x, (j + .5) * CELL - p.z); if (d < R && !this.cells.has(i * 1000 + j)) D.push([d, i, j]); } D.sort((x, y) => x[0] - y[0]); for (const [, i, j] of D) { if (left <= 0) { this.todo = true; break; } if (this.grow(i, j).list.length) left--; else left -= .3; } for (const [q, c] of this.cells) if (Math.hypot(c.c.x - p.x, c.c.z - p.z) > R + 260) this.fell(q, c); }
    super.update(p, quality);
  }
}
