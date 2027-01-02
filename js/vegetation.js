// Trees, bushes and grass of a map: where they grow, full models near the eye, flat pictures further away.
import { news } from './stored.js';
import * as THREE from 'three';
import { rng, fbm, noise, clamp, smooth, rand64 } from './util.js';
import { paintCards, CARD } from './veg/cards.js';
import { grow } from './veg/species.js';
import { thinner } from './pool.js';
import { F, plantMaterial, plantShadow, grassMaterial, farMaterial, farShadow, bakeFar } from './veg/foliage.js';

const BLOCK = 32, NEAR = [[70, 0], [130, 34], [170, 52], [220, 72]], M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Vector4();
let KIT = null; // painted once for all maps
const tree = m => { if (m.transparent) { m.transparent = false; m.alphaTest ||= .4; m.depthWrite = true; } return m; };
export class Vegetation {
  // Paint the leaves, grow the plants and take their distant pictures. size: pixels of one leaf picture
  static async prepare(renderer, size = 512) {
    if (KIT) return KIT; const rest = () => new Promise(r => setTimeout(r, 0)), c = await paintCards(size, rest); F.tLeaf.value = c.leaf; F.tTilt.value = c.tilt; const kinds = grow(); await rest(); const by = {}; kinds.forEach((k, i) => (by[k.kind] ??= []).push(i)); bakeFar(renderer, kinds, size > 256 ? 128 : 64); KIT = { kinds, by }; return KIT;
  }
  constructor(scene, renderer, terrain, blocked) {
    this.t = terrain; this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.cells = new Map(); this.CELL = 128; this.kinds = KIT.kinds; this.by = KIT.by; this.solid = []; this.crowns = []; this.count = 0; this.at0 = null; this.used = 0; this.dirty = true;
    this.makeNear(); this.makeFar(); this.scatter(blocked); this.makeGrass();
  }
  // One of the individuals of a kind
  pick(kind, r) { const L = this.by[kind]; return L[r() * L.length | 0]; }
  makeNear() {
    const cap = this.cap = 2600; let nv = 0, ni = 0; for (const k of this.kinds) for (const g of k.geo) { nv += g.attributes.position.count; ni += g.index.count; } const m = this.near = new THREE.BatchedMesh(cap, nv, ni, plantMaterial()); this.ids = this.kinds.map(k => k.geo.map(g => m.addGeometry(g))); for (let i = 0; i < cap; i++) { m.addInstance(this.ids[0][1]); m.setVisibleAt(i, false); } m.setColorAt(0, C.set(1, 1, 1, 1)); m.customDepthMaterial = plantShadow(); m.sortObjects = false; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m);
    // Trees from outside models are drawn beside them, one order for each material and level
    this.outs = this.kinds.map(k => k.own && [0, 1].map(l => k.own.parts.map(p => { const g = l ? p.low ??= thinner(p.geo, k.own.size.y / 45) : p.geo, q = new THREE.InstancedMesh(g, tree(p.mat), 300); q.count = 0; q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.matrixAutoUpdate = false; this.group.add(q); return q; })));
  }
  makeFar(cap = 48000) {
    const n = this.farCap = cap, g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(1, 1); g.setIndex(q.index); for (const k of ['position', 'normal', 'uv']) g.setAttribute(k, q.attributes[k]); this.aP = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); this.aV = new THREE.InstancedBufferAttribute(new Float32Array(n * 4), 4); for (const a of [this.aP, this.aV]) a.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aP', this.aP); g.setAttribute('aV', this.aV); g.instanceCount = 0; this.free = []; this.top = 0;
    const m = this.far = new THREE.Mesh(g, farMaterial()); m.customDepthMaterial = farShadow(); m.frustumCulled = false; m.receiveShadow = true; m.matrixAutoUpdate = false; this.group.add(m);
  }
  // Take over the plants of one square of land. list: [x, y, z, kind number, size, turn, tone, brightness], the last two 0 to 1
  hold(key, list) {
    const c = { list, blocks: [] }; this.cells.set(key, c); this.count += list.length; this.dirty = true; for (let o = 0; o < list.length; o += BLOCK) { const b = this.free.pop() ?? (this.top + BLOCK <= this.farCap ? (this.top += BLOCK) - BLOCK : -1); if (b < 0) break; c.blocks.push(b); for (let i = 0; i < BLOCK; i++) { const t = list[o + i]; if (t) { this.aP.setXYZW(b + i, t[0], t[1], t[2], t[4]); this.aV.setXYZW(b + i, t[3], t[5], t[6], t[7]); } else this.aP.setXYZW(b + i, 0, 0, 0, 0); } for (const a of [this.aP, this.aV]) { a.addUpdateRange(b * 4, BLOCK * 4); a.needsUpdate = true; } } if (!this.few) this.far.geometry.instanceCount = this.top; return c;
  }
  drop(key) { const c = this.cells.get(key); if (!c) return; this.cells.delete(key); this.count -= c.list.length; this.dirty = true; for (const b of c.blocks) { for (let i = 0; i < BLOCK; i++) this.aP.setW(b + i, 0); this.aP.addUpdateRange(b * 4, BLOCK * 4); this.aP.needsUpdate = true; this.free.push(b); } }
  scatter(blocked) {
    const T = this.t, r = rng(T.map.seed + 3), cells = new Map(), CE = this.CELL, side = T.map.driveSide ?? -1; void side;
    const put = (x, z, kind, s, free) => { const y = T.top?.(x, z) ?? T.height(x, z); if (y < 1.5 || (!free && blocked(x, z))) return false; const k = this.pick(kind, r), v = this.kinds[k], key = Math.floor(x / CE) * 1000 + Math.floor(z / CE); (cells.get(key) ?? cells.set(key, []).get(key)).push([x, y - .08, z, k, s, r() * 6.283, r(), r()]); if (v.trunk) { const n = T.path.nearest(x, z, 40); if (n) { this.solid.push([x, z, v.trunk * s]); if (v.crown) this.crowns.push([x, y + v.crown[0] * s, z, v.crown[1] * s]); } } return true; };
    const size = () => .74 + r() * .5 + (r() < .1 ? .18 : 0), of = L => { let q = r(); for (const [k, p] of L) { if ((q -= p) < 0) return k; } return L[0][0]; };
    // Hills and woods: tall evergreens, bamboo in the damp hollows, bushes where it is open
    for (let i = 0; i < 66000; i++) {
      const x = (r() - .5) * 4060, z = (r() - .5) * 4060, w = T.lies(x, z, 3); if (r() > w * 1.05 + .02) continue; const s = T.slope(x, z); if (s > 1.05) continue; if (T.field(x, z).on) continue; const y = T.height(x, z), v = T.lies(x, z, 1), low = y < 70;
      const k = w < .16 ? of([['shrub', .4], ['lantana', .22], ['neem', .16], ['gulmohar', .05], ['coco', .08], ['mango', .09]]) : low ? of([['ever', .30], ['mango', .16], ['neem', .16], ['shrub', .18], ['bamboo', .05 + v * .1], ['coco', .08], ['banyan', .012], ['gulmohar', .03]]) : of([['ever', .56 + v * .1], ['shrub', .17], ['bamboo', .05 + v * .14], ['mango', .07], ['areca', v * .06], ['neem', .05]]);
      put(x, z, k, size() * (s > .7 ? .8 : 1));
    }
    // Farmland: palms and shade trees on the banks between fields, and whole gardens of coconut, areca and banana
    for (let i = 0; i < 24000; i++) { const x = (r() - .5) * 3700, z = (r() - .5) * 3700, f = T.field(x, z); if (f.on ? f.edge < 2.6 && r() < .55 : r() < .03) put(x, z, of([['coco', .34], ['shrub', .22], ['mango', .12], ['neem', .12], ['lantana', .1], ['banana', .06], ['gulmohar', .02], ['banyan', .006]]), size() * .92); }
    this.gardens(put, r);
    // Beside the road: bushes, ferns and lantana on the banks, old shade trees in rows on some stretches
    const L = T.path.length; for (let s = 0; s < L; s += 3.2) for (const sd of [-1, 1]) { const lat = 11.6 + r() ** 1.7 * 46, p = T.path.at(s + r() * 3, sd * lat), g = T.onGhat?.(s) ?? 0, d = noise(s / 46, sd * 9) + .3 * noise(s / 13, sd * 5); if (d < -.12 - g * .3) continue; if (T.field(p.x, p.z).on || T.slope(p.x, p.z) > 1.1) continue; put(p.x, p.z, g > .5 ? of([['fern', .34], ['shrub', .34], ['lantana', .2], ['banana', .03], ['bamboo', .05]]) : of([['shrub', .36], ['lantana', .42], ['fern', .1], ['banana', .05]]), .7 + r() * .6); }
    for (let s = 60; s < L; s += 15 + r() * 7) { const g = T.onGhat?.(s) ?? 0; if (g > .1 || noise(s / 330 + 4, 2.5) < -.02) continue; for (const sd of [-1, 1]) { if (r() < .28) continue; const p = T.path.at(s + r() * 5, sd * (13.4 + r() * 2.6)); put(p.x, p.z, of([['neem', .42], ['mango', .2], ['gulmohar', .14], ['banyan', .05], ['ever', .1], ['ashoka', .05]]), .78 + r() * .3); } }
    // Coconuts and ashoka around the towns
    for (const t of T.towns ?? []) for (let i = 0; i < 90; i++) { const p = T.path.at(t.s + (r() - .5) * 2.3 * t.half, (r() < .5 ? -1 : 1) * (47 + r() * 50)); put(p.x, p.z, of([['coco', .42], ['ashoka', .16], ['mango', .14], ['neem', .14], ['banana', .1], ['gulmohar', .06]]), size() * .92); }
    for (const [k, l] of cells) this.hold(k, l);
  }
  // Planted fields in rows. The ground there is painted as a leafy crop
  gardens(put, r) {
    const T = this.t, FA = .42, FC = Math.cos(FA), FS = Math.sin(FA), FW = 170, FH = 230; for (let i = -14; i < 14; i++) for (let j = -11; j < 11; j++) { const q = rand64(i, j, 0); if (rand64(i, j, 3) <= .38 || q < .58 || q >= .80) continue; const k = q < .69 ? 'coco' : q < .75 ? 'areca' : 'banana', st = k === 'coco' ? 8.6 : k === 'areca' ? 4.4 : 3.6, w = k === 'coco' ? FW : 74, h = k === 'coco' ? FH : 96; for (let a = 7; a < w - 7; a += st) for (let b = 7; b < h - 7; b += st) { const u = i * FW + a + (r() - .5) * .9, v = j * FH + b + (r() - .5) * .9, x = u * FC - v * FS, z = u * FS + v * FC; if (Math.abs(x) > 1990 || Math.abs(z) > 1990 || !T.field(x, z).on || r() < .05) continue; put(x, z, k, .82 + r() * .3); } }
  }
  makeGrass() {
    const at = [], nor = [], uv = [], d = [], ix = []; for (let q = 0; q < 3; q++) { const a = q * Math.PI / 3 + .3, c = Math.cos(a), s = Math.sin(a), o = at.length / 3; for (let j = 0; j < 3; j++) for (const u of [0, 1]) { const x = (u - .5) * 1.05, y = j / 2 * .78, b = (j / 2) ** 2 * .12 * (q - 1); at.push(c * x - s * b, y - .03, s * x + c * b); nor.push(-s * .25, 1, c * .25); uv.push(u, j / 2); d.push(0, 255, 0, 128); } ix.push(o, o + 1, o + 2, o + 1, o + 3, o + 2, o + 2, o + 3, o + 4, o + 3, o + 5, o + 4); }
    const g = this.grassG = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(at, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aD', new THREE.BufferAttribute(new Uint8Array(d), 4)); g.setIndex(ix); this.grassM = grassMaterial(); this.grassM.uFar.value = 74; this.tiles = new Map(); this.pool = []; this.TS = 22; this.grassR = 3; this.per = 760;
  }
  // Tufts of one square. The work is cut into portions: sow() goes on where it stopped and returns true when the square is full. The same square always looks the same
  tile(i, j) {
    const m = this.pool.pop() ?? (() => { const g = this.grassG.clone(); g.setAttribute('aT', new THREE.InstancedBufferAttribute(new Float32Array(this.per * 4), 4)); const q = new THREE.InstancedMesh(g, this.grassM, this.per); q.receiveShadow = true; q.matrixAutoUpdate = false; this.group.add(q); return q; })(); m.visible = false; return { i, j, m, r: rng(i * 7349 + j * 911), q: 0, n: 0, lo: 1e9, hi: -1e9, tall: smooth(-.05, .35, fbm(i * this.TS / 60 + 3, j * this.TS / 60, 2)) };
  }
  sow(t0, until) {
    const TS = this.TS, T = this.t, { i, j, m, r, tall } = t0, a = m.geometry.attributes.aT.array, B = m.instanceMatrix.array; let n = t0.n, q = t0.q; T.around?.((i + .5) * TS, (j + .5) * TS, TS / 2 + .1);
    for (; q < this.per; q++) {
      if (until && q % 24 === 23 && performance.now() > until) { t0.q = q; t0.n = n; return false; }
      let x = (i + r()) * TS, z = (j + r()) * TS; const top = T.top?.(x, z) ?? null; if (T.bare?.(x, z)) continue; const e = top === null && T.path ? T.path.nearest(x, z, 32) : null, l = e ? Math.abs(e.d) : 99; if (e && l < (T.verge(e.s) > 20 ? 14 : 5.25)) continue; if (!T.bare && T.sites.some(s => s.dist(x, z) < .6)) continue; const f = T.field(x, z), rice = f.on && (f.kind < .28 || f.kind >= .8); if (f.on && !rice && (r() < .7 || f.edge > 6 && f.kind < .48)) continue;
      const y = top ?? T.height(x, z); if (y < 1.1 || T.slope(x, z) > .85) continue; const edge = 1 - smooth(5.6, 8, l), wild = r() < tall * .5; let k = CARD.grass, s, h, tone = .36 + r() * .26, turn = 9; if (rice) { k = CARD.rice; s = .8 + r() * .3; h = f.kind < .28 ? 1.0 : .62; tone = f.kind < .28 ? .02 + r() * .08 : .52 + r() * .2; } else { const q = r(); k = q < .74 ? CARD.grass : q < .90 ? CARD.weed : q < .95 ? CARD.dry : CARD.fern; s = (.55 + r() * .75) * (1 - edge * .5); h = (.42 + r() * .5 + (wild && k !== CARD.weed ? .75 : 0)) * (1 - edge * .55); turn = .2 + r() * .55; if (edge > .4 && r() < .45) continue; }
      const w = r() * 6.28, cs = Math.cos(w) * s, sn = Math.sin(w) * s, o = n * 16, g = n * 4; B[o] = cs; B[o + 1] = 0; B[o + 2] = -sn; B[o + 3] = 0; B[o + 4] = 0; B[o + 5] = h; B[o + 6] = 0; B[o + 7] = 0; B[o + 8] = sn; B[o + 9] = 0; B[o + 10] = cs; B[o + 11] = 0; B[o + 12] = x; B[o + 13] = y - .02; B[o + 14] = z; B[o + 15] = 1; a[g] = k; a[g + 1] = tone; a[g + 2] = turn; a[g + 3] = 0; n++; if (y < t0.lo) t0.lo = y; if (y > t0.hi) t0.hi = y;
    }
    t0.q = q; t0.n = n; m.count = n; m.visible = n > 0; if (n) { for (const [b, s] of [[m.instanceMatrix, 16], [m.geometry.attributes.aT, 4]]) { b.clearUpdateRanges(); b.addUpdateRange(0, n * s); b.needsUpdate = true; } (m.boundingSphere ??= new THREE.Sphere()).center.set((i + .5) * TS, (t0.lo + t0.hi) / 2 + .5, (j + .5) * TS); m.boundingSphere.radius = Math.hypot(TS * .7072 + 1.4, (t0.hi - t0.lo) / 2 + 1.8); } return true;
  }
  update(p, quality) {
    this.last = p; const [R, R0] = NEAR[quality]; F.uEye.value.copy(p); F.uR.value.set(R, quality ? 18 : 12, R0, 7); this.R = R; const k = Math.round(p.x / 5) * 1e5 + Math.round(p.z / 5) + quality * .1; if (k !== this.at0 || this.dirty) { this.at0 = k; this.dirty = false; this.fill(p, R, R0); news.near = Math.min(news.near, 30); }
    const G = quality > 0 ? this.grassR : 0, TS = this.TS, ci = Math.floor(p.x / TS), cj = Math.floor(p.z / TS), H = this.sowing ??= [], at = ci * 1e5 + cj + G * .1;
    // Squares that come into reach are put on a list, nearest first, and filled little by little
    if (at !== this.tileAt) { this.tileAt = at; for (const [k, t] of this.tiles) if (Math.abs(t.i - ci) > G || Math.abs(t.j - cj) > G || !G) { t.m.visible = false; this.pool.push(t.m); this.tiles.delete(k); const q = H.indexOf(t); if (q >= 0) H.splice(q, 1); } if (!G) return; for (let i = ci - G; i <= ci + G; i++) for (let j = cj - G; j <= cj + G; j++) { const k = i * 1e5 + j; if (this.tiles.has(k)) continue; const t = this.tile(i, j); this.tiles.set(k, t); H.push(t); } H.sort((a, b) => Math.hypot(b.i - ci, b.j - cj) - Math.hypot(a.i - ci, a.j - cj)); }
    if (!G || !H.length) return; const until = this.warm ? performance.now() + (this.budget ?? 1.4) : 0; while (H.length && this.sow(H.at(-1), until)) H.pop(); this.warm = true;
  }
  // Choose the models around the eye. In the band where two levels meet, both are there and the shader mixes them
  fill(p, R, R0) {
    const m = this.near, CE = this.CELL, a = v => Math.floor(v / CE); let n = 0; for (const o of this.outs) if (o) for (const l of o) for (const q of l) q.count = 0;
    const add = (t, l, s) => { if (n >= this.cap) return; M.compose(P.set(t[0], t[1], t[2]), Q.setFromEuler(E.set(0, t[5], 0)), S.setScalar(s)); const o = this.outs[t[3]]; if (o) { if (R0 && Math.hypot(t[0] - p.x, t[2] - p.z) < R0 !== !l) return; for (const q of o[l ? 1 : 0]) if (q.count < 300) { q.setMatrixAt(q.count++, M); q.instanceMatrix.needsUpdate = true; } return; } m.setMatrixAt(n, M); m.setGeometryIdAt(n, this.ids[t[3]][l ? 1 : 0]); const w = (t[6] - .5) * 2, b = .82 + .36 * t[7]; m.setColorAt(n, C.set(b * (1 + .16 * w), b * (1 + .06 * w), b * (1 - .1 * w), l === 0 ? 1 : l === 1 ? .5 : .2)); if (n >= this.used) m.setVisibleAt(n, true); n++; };
    for (let i = a(p.x - R); i <= a(p.x + R); i++) for (let j = a(p.z - R); j <= a(p.z + R); j++) { const c = this.cells.get(i * 1000 + j); if (!c) continue; for (const t of c.list) { const d = Math.hypot(t[0] - p.x, t[2] - p.z); if (d > R + 5) continue; const lim = this.kinds[t[3]].near; if (lim && d > lim) continue; const s = lim ? t[4] * (1 - .55 * smooth(lim * .8, lim, d)) : t[4]; if (d < R0 + 5) add(t, 0, s); if (d > R0 - 12) add(t, R0 ? 1 : 2, s); } }
    for (let i = n; i < this.used; i++) m.setVisibleAt(i, false); this.used = n;
  }
  // Low draw distances: only the flat trees within r metres, copied into a small set. 0 shows all of them
  limit(p, r) {
    const G = this.far.geometry; if (!r) { if (this.few) { this.few = null; G.setAttribute('aP', this.aP); G.setAttribute('aV', this.aV); G.instanceCount = this.top; } return; } const F0 = this.few; if (F0 && F0.r === r && F0.n0 === this.count && Math.hypot(p.x - F0.x, p.z - F0.z) < 60) return;
    const cap = 12000, S0 = this.small ??= [0, 1].map(() => { const a = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); a.setUsage(THREE.DynamicDrawUsage); return a; }), CE = this.CELL, L = []; for (const [key, c] of this.cells) { const i = Math.round(key / 1000), j = key - i * 1000, x = (i + .5) * CE, z = (j + .5) * CE, d = Math.hypot(x - p.x, z - p.z); if (d < r + CE) L.push([d, c]); } L.sort((a, b) => a[0] - b[0]); let n = 0; for (const [, c] of L) for (const b of c.blocks) { if (n + BLOCK > cap) break; S0[0].array.set(this.aP.array.subarray(b * 4, (b + BLOCK) * 4), n * 4); S0[1].array.set(this.aV.array.subarray(b * 4, (b + BLOCK) * 4), n * 4); n += BLOCK; }
    for (const a of S0) { a.clearUpdateRanges(); a.addUpdateRange(0, n * 4); a.needsUpdate = true; } G.setAttribute('aP', S0[0]); G.setAttribute('aV', S0[1]); G.instanceCount = n; this.few = { r, x: p.x, z: p.z, n0: this.count };
  }
  // Flat trees cast their shadows only into the wide shadow map
  shade(on) { this.far.castShadow = on; }
  // For small pictures such as the mirrors: levels of detail measured from their own eye, full trees only within r metres. fine() puts everything back
  coarse(p, r) { F.uEye.value.copy(p); F.uR.value.set(Math.min(r, this.R), 8, Math.min(18, this.R), 4); }
  fine() { if (this.last) { F.uEye.value.copy(this.last); const q = NEAR.find(q => q[0] === this.R); F.uR.value.set(q[0], q[0] > 100 ? 18 : 12, q[1], 7); } }
}
