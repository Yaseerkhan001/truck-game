// A real city as a map to drive in. Roads, buildings, water and heights come from files that tools/city made out of OpenStreetMap and Copernicus data.
// The road graph is in memory as a whole. What is seen is made square by square around the truck, and given back behind it.
import * as THREE from 'three';
import { RegionWorld, View } from '../region/world.js';
import { RegionBuildings } from '../region/build.js';
import { World } from '../world.js';
import { Site } from '../terrain.js';
import { Flora } from '../region/flora.js';
import { still } from '../render.js';
import { stir, shades } from '../stored.js';
import { pool } from '../pool.js';
import { folk } from '../life/figure.js';
import { U, clamp, lerp } from '../util.js';
import { SURFACES, mix } from '../physics/surfaces.js';
import { bumps } from '../physics/maths.js';
import { FONT, ALL } from '../region/words.js';
import { CityData } from './data.js';
import { CityNet } from './net.js';
import { CityLand, COVER } from './land.js';
import { CityRoads, SECTOR, QUARTER } from './roads.js';
import { CityStreet } from './street.js';
import { CityFlora } from './flora.js';
import { Models } from './models.js';
import { forts } from './fort.js';
import { sacred } from './sacred.js';
import { facades, geometry } from './facade.js';

const NIL = { h: 0, g: 0 }, FAR = [650, 850, 1150, 1450, 1750], NEAR = [150, 200, 270, 340, 420];
// Shapes of buildings are worked out in a worker. Where a page may not start one, the same code runs here
class Shaper {
  constructor() { this.wait = new Map(); this.n = 0; this.mode = 'page'; try { const w = this.w = new Worker(new URL('./worker.js', import.meta.url), { type: 'module' }); w.onmessage = e => { const { id, o, error } = e.data, f = this.wait.get(id); this.wait.delete(id); this.mode = 'worker'; f && (error ? this.here(f) : f.done(o)); }; w.onerror = () => this.fall(); } catch { this.w = null; } }
  fall() { this.w = null; this.mode = 'page'; for (const f of this.wait.values()) this.here(f); this.wait.clear(); }
  async here(f) { this.mod ??= import('./shape.js'); try { f.done((await this.mod).build(f.list, f.ys)); } catch (e) { f.fail(e); } }
  make(list, ys) { return new Promise((done, fail) => { const f = { list, ys, done, fail }; if (!this.w) return this.here(f); const id = ++this.n; this.wait.set(id, f); this.w.postMessage({ id, list, ys }); setTimeout(() => { if (this.wait.has(id) && this.mode !== 'worker') this.fall(); }, 6000); }); }
}
class CityBuildings extends RegionBuildings {
  build(root) { this.root = root; this.stuff(); this.lime = null; for (const s of this.sites) { const g = new THREE.Group(); root.add(g); s.kind ? this.yard(g, s) : s.fuel ? this.dhaba(g, s) : this.workshop(g, s); this.w.culled.push({ o: g, x: s.x, z: s.z, far: 1100 }); } }
  setNight(n) { super.setNight(n); this.w.fac.night.value = n; }
}

export class CityWorld extends RegionWorld {
  constructor(map) { super(map); this.cells = new Map(); this.jobs = []; this.spent = 0; this.count = { made: 0, dropped: 0, longest: 0 }; }
  async build(scene, renderer, progress) {
    shades.clear();     folk.list = this.folk = []; const map = this.map, step = async (p, t) => { progress(p, t); await new Promise(r => setTimeout(r, 0)); }, T = this.took = {}, time = (k, t) => T[k] = Math.round(performance.now() - t); let t = performance.now();
    await step(.05, `Fetching the map of ${map.place ?? map.name}`); this.fonts = document.fonts?.load(`700 40px ${FONT.split(',').slice(1, 3).join(',')}`, ALL).catch(() => {}); const D = this.data = new CityData(map.city); await D.open(); this.frame = D.frame; map.half = D.index.half; time('files', t);
    await step(.12, `Joining ${D.roads.roads.length.toLocaleString('en-IN')} real streets`); t = performance.now(); const net = this.net = new CityNet(D, { nodes: {}, roads: [] }); this.nodes = net.list.filter(n => n.poly); this.sites = []; this.terrain = new CityLand(map, net, this.sites, D); this.resolve(); time('roads', t);
    await step(.25, 'Measuring the hills'); t = performance.now(); this.group = still(new THREE.Group()); scene.add(this.group); this.terrain.build(this.group); time('land', t); this.stubs();
    await step(.45, `Opening ${Math.round(net.roads.reduce((a, r) => a + r.len, 0) / 1000)} km of road`); t = performance.now(); await Promise.race([this.fonts, new Promise(r => setTimeout(r, 2500))]); this.roads = new CityRoads(this); this.roads.rev = 0; this.roads.build(this.group); this.slabs(); this.road = this.adapter(); this.street = new CityStreet(this.roads); this.street.build(); this.roads.finish(); time('signs', t);
    await step(.62, 'Opening yards and fuel stops'); t = performance.now(); this.fac = facades(); this.fac.mat.side = THREE.FrontSide; const B = this.buildings = new CityBuildings(this); B.build(this.group); for (const b of B.boxes) this.put(b.x, b.z, b.r, { box: b }); for (const b of B.overs) this.put(b.x, b.z, b.r, { box: b }, this.over); this.waters(); forts(this); sacred(this); this.models = new Models(this); this.models.build(); this.fixed = this.roads.lamps.slice(); time('yards', t);
    await step(.74, 'Planting neem and gulmohar'); t = performance.now(); this.terrain.bare = (x, z, m = .8) => this.bare(x, z, m); this.terrain.around = (x, z, r) => this.around(x, z, r); await Flora.prepare(renderer, World.leaf); this.veg = new CityFlora(scene, renderer, this.terrain, null); this.veg.w = this; time('plants', t); pool(this.group, this.culled); this.group.traverse(o => { if (o.isMesh && !o.userData.moves) o.updateMatrixWorld(); });
    this.land0 = new THREE.Group(); this.group.add(this.land0); this.shaper = new Shaper(); await step(.9, 'Building the streets around you'); { const d = this.depots[0]; await this.gather({ x: d.x, y: d.y, z: d.z }, 2); }
  }
  resolve() {
    const S = this.data.index.sites, net = this.net; this.path = new View(this); const put = (o, extra) => { const r = net.roads[o.road]; this.level(r, o.s, o.half + 6); const { road: _, s, side, ...q } = o, m = r.path.at(s, 0, {}), bow = Math.max(...[-1, -.9, -.75, -.5, 0, .5, .75, .9, 1].map(k => { const p = r.path.at(s + k * o.half, 0, {}); return side * ((p.z - m.z) * m.tx - (p.x - m.x) * m.tz); })), /* a yard has a straight front: where the street bends towards it, it stands back */ c = new Site(r.path, { near: r.hw - .5 + Math.max(0, bow - .2), ...q, ...extra, s, side }); c.road = r; c.y = r.path.at(s).y + net.cross(r, s, r.hw, 0) - .02; c.pump = { x: c.x, z: c.z }; c.lang = undefined; this.sites.push(c); return c; };
    this.depots = S.depots.map(d => put(d)); this.fuels = S.fuels.map(f => put(f, { fuel: true })); this.repairs = S.repairs.map(f => put(f, { repair: true })); this.works = { of: () => undefined, along: () => NIL, near: () => false, hole: () => 0, update() { }, list: new Map() }; this.soaked = 0;
  }
  // Even out the slope of a road beside a yard. Junctions keep their height
  level(r, s, half) { const P = r.path, y = P.at(s).y, L = Math.max(4, Math.min(70, s - half - r.t0)), R = Math.max(4, Math.min(70, r.len - r.t1 - s - half)); for (let i = 0; i < P.N; i++) { const q = i * P.step, l = q < s, a = l ? r.t0 : r.len - r.t1, h = Math.min(half, Math.abs(a - s) - 4), d = Math.abs(q - s), m = clamp((d - h) / (l ? L : R), 0, 1); if (l ? q > a : q < a) P.y[i] = lerp(y, P.y[i], m * m * (3 - 2 * m)); } }
  stubs() { const m = () => ({ m: new THREE.Object3D() }); this.rocks = { levels: [m(), m(), m()], update() { }, resize() { } }; this.stones = null; }
  waters() {
    const g = new THREE.Group(); this.buildings.water(g); const m = g.children[0].material; g.children[0].geometry.dispose(); for (const l of this.terrain.lakes) { const V = l.p.map(p => new THREE.Vector2(p[0] - l.x0, p[1] - l.z0)), T = THREE.ShapeUtils.triangulateShape(V, []), ix = []; for (const [a, b, c] of T) { const p = V[a], q = V[b], w = V[c]; (q.x - p.x) * (w.y - p.y) - (q.y - p.y) * (w.x - p.x) < 0 ? ix.push(a, b, c) : ix.push(a, c, b); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(V.flatMap(v => [v.x, 0, v.y]), 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(V.flatMap(() => [0, 1, 0]), 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(V.flatMap(v => [v.x / 50, v.y / 50]), 2)); q.setIndex(ix); const w = new THREE.Mesh(q, m); w.position.set(l.x0, l.y - .35, l.z0); w.receiveShadow = true; this.group.add(w); this.culled.push({ o: w, x: (l.x0 + l.x1) / 2, z: (l.z0 + l.z1) / 2, far: 3000 + l.x1 - l.x0, live: true }); }
    // Streams: a narrow band of water that follows the ground
    const o = this.terrain, N = this.net; for (const s of o.streams) { const P = [], I = []; let v = 0, open = false; const flush = () => { if (I.length) { const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(P.splice(0), 3)); q.setAttribute('normal', new THREE.Float32BufferAttribute(new Array(v).fill([0, 1, 0]).flat(), 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(v * 2), 2)); q.setIndex(I.splice(0)); q.computeBoundingSphere(); const w = new THREE.Mesh(q, m), c = q.boundingSphere; this.group.add(w); this.culled.push({ o: w, x: c.center.x, z: c.center.z, far: 700 + c.radius, live: true }); } P.length = 0; v = 0; open = false; }; for (let i = 1; i < s.length; i++) { const a = s[i - 1], b = s[i], l = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.round(l / 8)), tx = (b[0] - a[0]) / (l || 1), tz = (b[1] - a[1]) / (l || 1); for (let k = 0; k < n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n, near = N.near(x, z, 8, null, this.st ??= {}); if (near && near.edge < 3 || Math.max(Math.abs(x), Math.abs(z)) > this.map.half) { flush(); continue; } for (const e of [-1, 1]) { const X = x - tz * e * 1.3, Z = z + tx * e * 1.3; P.push(X, o.height(X, Z) + .07, Z); } if (open) I.push(v - 2, v, v - 1, v - 1, v, v + 1); open = true; v += 2; if (v > 160) flush(); } } flush(); }
  }
  // ---- questions about places
  nodeAt(x, z, y) { return this.net.nodeAt(x, z, y); }
  around(x, z, r) { const A = this.area ??= {}, d = r * 1.5; A.x = x; A.z = z; A.r = r; A.sites = this.sites.filter(s => s.dist(x, z) < d + 6); }
  bare(x, z, m) { const T = this.terrain; if (this.forts?.cells.has(`${Math.round(x / 6)}_${Math.round(z / 6)}`) || T.built(x, z) || m > 2 && (T.built(x + m, z) || T.built(x - m, z) || T.built(x, z + m) || T.built(x, z - m))) return true; const n = this.net.near(x, z, 9, null, this.bo ??= {}); if (n && n.edge < (n.d > 0 ? n.road.kr : n.road.kl) + m * .6 + (m > 1 && Math.abs(n.road.path.at(n.s, 0, this.bp ??= {}).k) > .025 ? 2.2 : 0)) return true; /* more room at corners, where the rear of a lorry cuts in */ for (const q of this.net.around(x, z, 3)) { const I = (a, b) => this.net.inside(q.poly, x + a, z + b); if (I(0, 0) || m > 1 && (I(2, 0) || I(-2, 0) || I(0, 2) || I(0, -2))) return true; } const A = this.area, L = A && Math.abs(x - A.x) <= A.r && Math.abs(z - A.z) <= A.r ? A.sites : this.sites; for (const s of L) if (s.dist(x, z) < m) return true; return T.kind(x, z) === COVER.water; }
  // The ground beside the tarmac: kerb and footpath or median first, then a shoulder of earth that slopes down to the land, so that nothing stands like a wall.
  // Returns null far from any road. b: metres from the tarmac to where the shoulder begins, w: how wide it is
  verge(x, z, y0, o = this.vg ??= {}) {
    const N = this.net, n = N.near(x, z, 11, y0, this.vn ??= {}); let e = 1e9, yE = 0, k = 0, lift = 0; if (n && !n.beyond) { const r = n.road, m = n.d > 0 ? r.mr : 0, f = n.d > 0 ? r.kr : r.kl; e = Math.max(0, n.edge); yE = n.y + N.cross(r, n.s, clamp(n.d, -r.hw, r.hw), n.b); if (m > .35) { k = m; lift = .24; } else if (f >= .9) { k = f; lift = .16; } }
    for (const q of N.around(x, z, 11)) { if (y0 != null && Math.abs(q.y - y0) > 3.5) continue; for (const [X, Z, dx, dz, l] of q.walls ??= N.walls(q)) { const t = clamp(((x - X) * dx + (z - Z) * dz) / l, 0, 1), d = Math.hypot(X + dx * t - x, Z + dz * t - z); if (d < e - .05) { e = d; yE = q.y; q.walk ??= q.ends.some(a => a.r.kl >= .9 || a.r.kr >= .9) ? 1.8 : 0; k = q.walk; lift = k ? .16 : 0; } } }
    if (e > 11) return null; const t = this.terrain.height(x, z); let h = yE; if (lift) h += lift * clamp(e / .45, 0, 1); const u = e - k, d = t - yE - lift, w = clamp(Math.abs(d) / .15, 2.6, 10); if (u > 0) h += d * clamp(u / w, 0, 1); o.h = h; o.e = e; o.b = k; o.w = w; o.t = t; return o;
  }
  paved(x, z, y) { if (this.nodeAt(x, z, y)) return true; const n = this.net.near(x, z, 6, y, this.pv ??= {}); return !!n && !n.beyond && n.edge <= 0 || this.sites.some(s => Math.abs(s.x - x) < 90 && Math.abs(s.z - z) < 90 && s.dist(x, z) < 1.2); }
  ground(x, z) { const y = this.who?.y ?? null; if (this.paved(x, z, y)) return super.ground(x, z); return this.verge(x, z, y)?.h ?? super.ground(x, z); }
  surface(x, z, w) {
    const y = this.who?.y ?? null; if (this.force || this.paved(x, z, y)) return super.surface(x, z, w); const v = this.verge(x, z, y); if (!v) return super.surface(x, z, w);
    const { h, e, b } = v, q = .5, g = (a, c) => (this.paved(a, c, y) ? super.ground(a, c) : this.verge(a, c, y)?.h ?? h) - h, wet = U.uWet.value, walk = b > 0 && e < b, near = e < b + 2.6; w.gx = clamp(g(x + q, z) / q, -.4, .4); w.gz = clamp(g(x, z + q) / q, -.4, .4); if (walk) mix(w.surf, SURFACES.concrete, SURFACES.wet, wet); else mix(w.surf, SURFACES[near ? 'gravel' : 'dirt'], SURFACES.mud, clamp(wet * (near ? .5 : 1.1), 0, this.soft)); w.loose = walk ? 0 : 1; this.ease(w); w.gy = h + bumps(x * 2.2, z * 2.2) * w.surf.rough + (walk ? 0 : bumps(x * .5, z * .5) * w.surf.rough * (near ? .7 : 1.5));
  }
  climate(t, hour, air) { const c = super.climate(t, hour, air); c.fog *= .5; return c; }
  beach() { return false; }
  push(x, z, r, low) { const q = super.push(x, z, r, low); if (q || this.terrain.kind(x, z) !== COVER.water || this.paved(x, z, this.who?.y ?? null)) return q; const l = this.terrain.lake(x, z, r); if (!l) return null; const T = this.terrain, gx = T.height(x + 4, z) - T.height(x - 4, z), gz = T.height(x, z + 4) - T.height(x, z - 4), k = Math.hypot(gx, gz); return k > .05 ? [gx / k, gz / k, .15] : null; }
  // Ways offered on the world map. There are no tolls in the city
  get choices() { return [['Fastest', {}], ['Main roads', { main: true }], ['Shortest', { short: true }]]; }

  // ---- squares around the eye
  cell(i, j) { const k = `${i}_${j}`; let c = this.cells.get(k); if (!c) this.cells.set(k, c = { i, j, k, x0: i * SECTOR, z0: j * SECTOR, d: 1e9, e: 1e9, state: 'new', q: [null, null, null, null], g: null, far: null, err: 0 }); return c; }
  // Distances to all squares, with a look ahead along the way the truck goes and along its route
  aim(p, dist) {
    const R = FAR[dist], N = NEAR[dist], t = this.who, P = [[p.x, p.z, 0]], v = t?.v ?? 0; if (t && Math.abs(v) > 3 && Math.hypot(t.x - p.x, t.z - p.z) < 200) { const a = Math.min(500, Math.abs(v) * 14); P.push([t.x + Math.sin(t.yaw) * a, t.z + Math.cos(t.yaw) * a, a * .6]); const G = this.guide, L = G?.route; if (L) for (const s of [250, 500]) if (G.at + s < L.length) { const q = L.at(G.at + s, 0, this.ao ??= {}); P.push([q.x, q.z, s * .6]); } }
    const box = (x0, z0, S) => { let b = 1e9; for (const [x, z, more] of P) { const dx = Math.max(x0 - x, 0, x - x0 - S), dz = Math.max(z0 - z, 0, z - z0 - S); b = Math.min(b, Math.hypot(dx, dz) + more); } return b; };
    const m = Math.ceil(this.map.half / SECTOR), a = v => Math.floor(v / SECTOR); for (let i = Math.max(-m, a(p.x - R) - 1); i <= Math.min(m - 1, a(p.x + R) + 1); i++) for (let j = Math.max(-m, a(p.z - R) - 1); j <= Math.min(m - 1, a(p.z + R) + 1); j++) { const d = box(i * SECTOR, j * SECTOR, SECTOR); if (d < R || this.cells.has(`${i}_${j}`)) this.cell(i, j).d = d; }
    for (const c of this.cells.values()) { c.d = box(c.x0, c.z0, SECTOR); if (c.d > R + 260) { this.drop(c); continue; } if (c.state === 'new' && c.d < R) this.load(c); for (let q = 0; q < 4; q++) { const x = c.x0 + (q & 1) * QUARTER, z = c.z0 + (q >> 1) * QUARTER, d = c.d < N + 60 ? box(x, z, QUARTER) : c.d; let Q = c.q[q]; if (d < N && !Q) { Q = c.q[q] = { c, n: q, d, x0: x, z0: z, state: 'wait', o: null }; this.jobs.push(Q); } else if (Q) { Q.d = d; if (d > N + 110) { this.strip(Q); c.q[q] = null; } } } }
  }
  load(c) { c.state = 'load'; this.jobs.push({ c, road: true, get d() { return c.d; } }); this.data.sector(c.i, c.j).then(async s => { if (this.cells.get(c.k) !== c) return; c.list = (s?.b ?? []).filter(b => !this.models.clear.length || !this.models.gone(c.x0 + b[7][0] / 10, c.z0 + b[7][1] / 10)); if (!c.list.length) { c.state = 'ready'; return; } const T = this.terrain, ys = c.list.map(b => { const r = b[7]; let a = 1e9, e = -1e9; const n = r.length / 2, st = Math.max(1, Math.floor(n / 4)); for (let i = 0; i < n; i += st) { const h = T.shape(c.x0 + r[i * 2] / 10, c.z0 + r[i * 2 + 1] / 10); a = Math.min(a, h); e = Math.max(e, h); } return Math.round((a + Math.min(a + 1, e)) * 50) / 100 + .12; }); for (const b of c.list) this.yard(b, c); const o = await this.shaper.make(c.list, ys); if (this.cells.get(c.k) !== c) return; c.geo = o; this.jobs.push({ c, get d() { return c.d; } }); }).catch(e => { c.err++; console.warn(e); if (this.cells.get(c.k) === c) setTimeout(() => { if (this.cells.get(c.k) === c && c.state === 'load') { c.state = 'new'; } }, 5000); }); }
  // How far in front of a house its compound wall can stand: 0 for none. Free of footpaths, roads, yards and neighbours
  yard(b, c) {
    if (b[10] != null) return; b[8] ??= 0; b[9] ??= 0; b[10] = 0; const [k, , , , seed, f, , r] = b; if (f < 0 || ![0, 1, 7, 8, 9].includes(k) || k < 2 && (seed >> 3 & 7) > 5) return; const n = r.length / 2, g = (f + 1) % n, px = c.x0 + r[f * 2] / 10, pz = c.z0 + r[f * 2 + 1] / 10, tx = c.x0 + r[g * 2] / 10, tz = c.z0 + r[g * 2 + 1] / 10, l = Math.hypot(tx - px, tz - pz); if (l < 4.5) return; const nx = (tz - pz) / l, nz = -(tx - px) / l, N = this.net, w = this.yd ??= {}, free = (x, z) => { const q = N.near(x, z, 24, null, w); return q ? q.edge - Math.max(q.road.kl, q.road.kr) : 24; };
    let d = Math.min(free((px + tx) / 2, (pz + tz) / 2), free(px, pz), free(tx, tz)) - .7; if (d < 1.1 || d > 17) return; d = Math.min(d, k < 2 ? 2.6 + (seed >> 15 & 7) * .4 : 8); const K = Math.ceil(l / 2.5), J = Math.ceil(d / 2.5), at = []; for (let i = 0; i <= K; i++) at.push([i / K, d]); for (let i = 1; i < J; i++) at.push([0, d * i / J], [1, d * i / J]); for (const [e, q] of at) { const x = px + (tx - px) * e + nx * q, z = pz + (tz - pz) * e + nz * q; if (free(x, z) < .5 || this.terrain.built(x, z) && d > 4 || N.around(x, z, 3).some(q => Math.hypot(q.x - x, q.z - z) < q.trim + 2) || this.sites.some(s => s.dist(x, z) < 3)) return; } b[10] = Math.round(d * 10) / 10;
  }
  hang(c, m) { c.g ??= (() => { const g = new THREE.Group(); g.matrixAutoUpdate = false; this.land0.add(g); return g; })(); c.g.add(m); }
  // Jobs in small steps, nearest square first. ms: time for this picture, or null to finish everything
  work(ms) {
    const J = this.jobs, t0 = performance.now(); let n = 0; while (J.length) { if (ms != null && performance.now() - t0 > ms) break; let b = -1; for (let i = 0; i < J.length; i++) if (b < 0 || J[i].d < J[b].d) b = i; const j = J[b], a = performance.now(); if (j.gone || this.cells.get(j.c.k) !== j.c || j.n != null && j.c.q[j.n] !== j) { J.splice(b, 1); continue; } if (this.step(j)) J.splice(J.indexOf(j), 1); n++; this.count.longest = Math.max(this.count.longest, performance.now() - a); } this.spent = performance.now() - t0; return n;
  }
  step(j) {
    const c = j.c; if (j.road) { j.out ??= {}; j.it ??= this.roads.farPart(c.k, c.x0, c.z0, j.out); if (!j.it.next().done) return false; for (const m of [j.out.road, j.out.track]) if (m) this.hang(c, m); if (j.out.road) { c.road = j.out.road; this.roads.surface.push(c.road); } this.count.made++; return true; }
    if (j.n == null) { const g = geometry(c.geo.far), m = new THREE.Mesh(g, this.fac.mat); g.computeBoundingSphere(); m.position.set(c.x0, 0, c.z0); m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.receiveShadow = true; m.name = 'houses'; this.hang(c, m); { const g = new THREE.BufferGeometry(), S = c.geo.shade; g.setAttribute('position', new THREE.BufferAttribute(S.p, 3)); g.setIndex(new THREE.BufferAttribute(S.i, 1)); g.computeBoundingSphere(); const q = c.shade = new THREE.Mesh(g, this.shadeMat ??= new THREE.MeshBasicMaterial()); q.position.copy(m.position); q.updateMatrixWorld(); q.matrixAutoUpdate = false; q.visible = false; q.castShadow = true; q.name = 'house shadows'; this.hang(c, q); shades.add(q); } stir(c.d); c.top = g.boundingSphere.center.y + g.boundingSphere.radius; c.state = 'ready'; return true; }
    if (j.state === 'wait') { j.out = { meshes: [], solids: [], lamps: [] }; j.it = this.roads.nearPart(`${c.i * 2 + (j.n & 1)}_${c.j * 2 + (j.n >> 1)}`, j.x0, j.z0, j.out); j.state = 'road'; } if (j.state === 'road') { if (!j.it.next().done) return false; j.g = new THREE.Group(); j.g.matrixAutoUpdate = false; for (const m of j.out.meshes) j.g.add(m); this.land0.add(j.g); for (const s of j.out.solids) this.put(...s); if (j.out.lamps.length) { this.roads.rev++; this.lit(); } j.state = 'houses'; return false; }
    if (!c.geo && c.state !== 'ready') { j.wait = true; return this.later(j); } if (c.geo) { const n = c.geo.near[j.n]; if (n.i.length) { const g = geometry(n), m = new THREE.Mesh(g, this.fac.mat); g.computeBoundingSphere(); m.position.set(c.x0, 0, c.z0); m.updateMatrixWorld(); m.matrixAutoUpdate = false; m.castShadow = m.receiveShadow = true; m.name = 'house parts'; j.g.add(m); } this.walls(c, j); } j.state = 'ready'; stir(j.d); return true;
  }
  // A quarter whose houses are still on their way waits outside the queue
  later(j) { setTimeout(() => { if (j.c.q[j.n] === j && j.state === 'houses' && !this.jobs.includes(j)) this.jobs.push(j); }, 120); return true; }
  // What the truck can hit: outlines that fill their rectangle are one box, the others one thin box for each wall
  walls(c, Q) { for (const b of c.geo.boxes) { if ((b.x > QUARTER ? 1 : 0) + (b.z > QUARTER ? 2 : 0) !== Q.n) continue; const name = b.name ?? 'building', add = (x, z, cs, sn, hw, hd) => { const r = Math.hypot(hw, hd), o = { box: { x, z, c: cs, s: sn, hw, hd, y1: 9999, name, r } }; Q.out.solids.push([x, z, r, o]); this.put(x, z, r, o); }; if (!b.P) { add(b.x + c.x0, b.z + c.z0, b.c, -b.s, b.hw, b.hd); continue; } for (let i = 0; i < b.P.length; i++) { const p = b.P[i], q = b.P[(i + 1) % b.P.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (l < .4) continue; add((p[0] + q[0]) / 2 + c.x0, (p[1] + q[1]) / 2 + c.z0, (q[0] - p[0]) / l, -(q[1] - p[1]) / l, l / 2, .2); } } }
  lit() { const L = this.fixed.slice(); for (const c of this.cells.values()) for (const q of c.q) if (q?.out) L.push(...q.out.lamps); this.roads.lamps = L; }
  strip(Q) { Q.gone = true; if (Q.g) { Q.g.removeFromParent(); for (const m of Q.g.children) m.geometry.dispose(); } for (const s of Q.out?.solids ?? []) this.take(...s); if (Q.out?.lamps.length) { Q.out.lamps = []; this.roads.rev++; this.lit(); } }
  drop(c) { this.cells.delete(c.k); this.count.dropped++; if (c.shade) shades.delete(c.shade); for (const Q of c.q) if (Q) this.strip(Q); if (c.road) { const S = this.roads.surface, i = S.indexOf(c.road); if (i >= 0) S.splice(i, 1); } if (c.g) { c.g.removeFromParent(); for (const m of c.g.children) m.geometry.dispose(); } c.geo = null; }
  stream(p, quality, all, dist = quality + 1) {
    super.stream(p, quality, all, dist); const o = this.at9; if (!o || all || Math.hypot(p.x - o.x, p.z - o.z) > 14 || o.dist !== dist || (o.n = (o.n + 1) % 90) === 0) { this.at9 = { x: p.x, z: p.z, dist, n: 0 }; this.aim(p, dist); this.hide(p); } this.work(all ? 400 : this.veg.budget > 1 ? 3 : 2);
  }
  // Squares behind a hill are not drawn
  hide(p) { const H = this.hz; for (const c of this.cells.values()) if (c.g) c.g.visible = !(H && c.d > 130 && H.hidden(c.x0 + SECTOR / 2, c.z0 + SECTOR / 2, SECTOR * .71, c.top ?? 400)); }
  // Everything that is near this place, files included. The game waits for it behind the loading picture
  async gather(p, dist = this.at9?.dist ?? 2, tell) { this.at9 = { x: p.x, z: p.z, dist, n: 0 }; this.aim(p, dist); const t0 = performance.now(); for (; ;) { this.work(200); const left = [...this.cells.values()].filter(c => c.d < FAR[dist] && (c.state !== 'ready' || c.q.some(q => q && q.state !== 'ready'))).length; if (!left && !this.jobs.length) break; if (performance.now() - t0 > 25000) { console.warn('Some squares of the map are still missing', left); break; } tell?.(left); await new Promise(r => setTimeout(r, 15)); } }
  // The truck was put somewhere else, for example in another yard: fetch that place at once, without holding the game up
  arrive(p, dist) { const o = this.at9; if (o && Math.hypot(p.x - o.x, p.z - o.z) > 150) this.gather(p, dist ?? o.dist).catch(e => console.warn('A part of the map is late', e.message)); }
  facts() { const C = [...this.cells.values()]; return { squares: C.length, ready: C.filter(c => c.state === 'ready').length, close: C.reduce((n, c) => n + c.q.filter(q => q?.state === 'ready').length, 0), jobs: this.jobs.length, ms: +this.spent.toFixed(1), solids: this.hash.size, lamps: this.roads.lamps.length, worker: this.shaper.mode, ...this.data.stats, cache: this.data.cache.size, ...this.count }; }
}
