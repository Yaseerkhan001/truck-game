import { Horizon } from './occlude.js';
import { folk } from './life/figure.js';
import { Village } from './village.js';
import { FONT, ALL } from './region/words.js';
// Puts a map together and answers physics questions: ground height, grip, solids and signals.
import { pool, FARTREE } from './pool.js';
import * as THREE from 'three';
import { still } from './render.js';
import { RoadPath } from './path.js';
import { Terrain, Site } from './terrain.js';
import { Road, HW, std } from './road.js';
import { Buildings } from './buildings.js';
import { Vegetation } from './vegetation.js';
import { RockWalls, rockLift } from './rock.js';
import { Stones } from './stones.js';
import { Batch, box, cyl, rbox } from './geom.js';
import { U, clamp, lerp, rng } from './util.js';
import { RoadWorks } from './roadworks.js';
import { Tunnel } from './tunnel.js';
import { Roadside } from './roadside.js';
import { surf, flatM } from './mats.js';
import { SURFACES, mix, AIR, paved } from './physics/surfaces.js';
import { bumps } from './physics/maths.js';

export class World {
  constructor(map) { this.map = map; this.time = 0; this.hash = new Map(); this.over = new Map(); this.onHit = () => {}; }
  async build(scene, renderer, progress) {
    folk.list = this.folk = [];
    const map = this.map, step = async (p, t) => { progress(p, t); await new Promise(r => setTimeout(r, 0)); };
    await step(.05, 'Surveying the route'); const path = this.path = new RoadPath(map.road), side = map.driveSide;
    this.sites = [...map.depots.map(d => new Site(path, { ...d, s: path.keyToS(d.at), side })), new Site(path, { ...map.fuel, s: path.keyToS(map.fuel.at), side, fuel: true })];
    this.depots = this.sites.slice(0, map.depots.length); this.fuel = this.sites.at(-1); this.fuels = [this.fuel]; this.repairs = (map.repairs ?? []).map(q => new Site(path, { half: 19, depth: 34, ...q, s: path.keyToS(q.at), side: q.side ?? side, repair: true })); this.sites.push(...this.repairs);
    for (const t of map.towns) for (const sd of [-1, 1]) this.sites.push(new Site(path, { s: path.keyToS(t.at), side: sd, half: 4.5, depth: 62, lane: true }));
    await step(.12, 'Raising the ghats'); this.terrain = new Terrain(map, path, this.sites); this.group = still(new THREE.Group()); scene.add(this.group);
    await step(.4, 'Shaping hills and fields'); if (map.tunnel) { this.tunnel = new Tunnel(this, map.tunnel); this.terrain.top = (x, z) => this.tunnel.top(x, z); }
    this.terrain.build(this.group); this.rocks = new RockWalls(this.group, this.terrain);
    await Promise.race([document.fonts?.load(`700 40px ${FONT.split(',')[1]}`, ALL)?.catch(() => {}), new Promise(r => setTimeout(r, 2500))]); await step(.52, 'Laying the road'); this.road = new Road(map, path, this.terrain, this.sites); this.road.tunnel = this.tunnel; this.road.build(this.group); this.works = new RoadWorks(this); this.works.build(this.group); this.side = new Roadside(this); this.side.build(this.group); for (const b of this.side.walls) this.put(b.x, b.z, b.r, { box: b });
    await step(.66, 'Painting shop signs'); this.buildings = new Buildings(map, path, this.terrain, this.road, this.sites); this.buildings.build(this.group); this.signals(this.group); this.settle(this.buildings); if (this.tunnel) { const B = this.buildings; this.tunnel.build(this.group); this.tunnel.shapes((...a) => B.solid(...a), (...a) => B.over(...a)); }
    for (const b of this.buildings.boxes) this.put(b.x, b.z, b.r, { box: b }); for (const b of this.buildings.overs) this.put(b.x, b.z, b.r, { box: b }, this.over); for (const [x, z, r] of this.road.solids) this.addSolid(x, z, r, 9.7);
    { const S = U.uSpots.value; [...this.sites.filter(s => !s.lane && !s.repair), ...this.sites.filter(s => s.fuel)].slice(0, 8).forEach((s, i) => { const p = path.at(s.s + (i > 3 ? 40 : 0), s.side * 3); S[i].set(p.x, p.z, 0, s.fuel ? 46 : 34); }); }
    for (const b of this.road.boards) this.put(b.x, b.z, b.r, { box: b }, this.over);
    for (const l of this.road.lamps) if (!l[3]) this.put(l[0], l[2], 1.4, { box: { x: l[0], z: l[2], c: 1, s: 0, hw: 1.1, hd: 1.1, y0: l[1] - .1, y1: l[1] + .3, name: 'street lamp' } }, this.over);
    const taken = (x, z) => { if (this.village.near(x, z, 1.6)) return true; if (this.tunnel) { const o = this.tunnel.local(x, z); if (Math.abs(o.u) < this.tunnel.half + 17 && Math.abs(o.l) < 15) return true; } const n = path.nearest(x, z, 60); if (n && Math.abs(n.d) < (this.terrain.verge(n.s) > 24 ? 46 : 11.5)) return true; return this.sites.some(s => s.dist(x, z) < 5); };
    this.stones = new Stones(this.group, this.terrain, (x, z, r) => !taken(x, z) && !this.village.near(x, z, 2 + r) && !this.sites.some(s => s.dist(x, z) < 9 + r), (x, z, r, y) => this.put(x, z, r, { x, z, r, y1: y })); this.rocks.also = this.stones;
    await step(.8, 'Planting palms and neem'); await Vegetation.prepare(renderer, World.leaf); this.veg = new Vegetation(scene, renderer, this.terrain, taken);
    for (const [x, z, r] of this.veg.solid) this.addSolid(x, z, r); for (const [x, y, z, r] of this.veg.crowns) this.put(x, z, r, { x, y, z, crown: r }, this.over); this.works.update(); this.pools = pool(this.group, this.group.children.map(o => ({ o })), 128); this.group.traverse(o => { if (o.isMesh) { o.updateMatrixWorld(); o.matrixAutoUpdate = false; } });
  }
  // Stalls, shops, bus stops and houses along the open road
  settle(B) {
    const P = this.path, T = this.terrain, R = this.road, b = new Batch(), V = this.village = new Village({ night: B.night, lamps: R.lamps, height: (x, z) => T.height(x, z), batch: () => b, solid: (...a) => B.solid(...a), over: (...a) => B.over(...a), taken: (x, z) => { const n = P.nearest(x, z, 60); return n && Math.abs(n.d) < HW + 1.6 || this.sites.some(s => s.dist(x, z) < 7) || B.boxes.some(q => Math.hypot(q.x - x, q.z - z) < q.r + 1.5) || this.side.walls.some(q => Math.hypot(q.x - x, q.z - z) < 3.6) || R.solids.some(q => Math.hypot(q[0] - x, q[1] - z) < 1.7); } });
    const free = (s, sd) => !this.tunnel?.near(s, 45) && Math.abs(P.delta(T.bridgeS, s)) > 130 && !R.railAt(s, sd) && T.onGhat(s) < .5 && !this.sites.some(q => !q.lane && Math.abs(P.delta(q.s, s)) < q.half + 14) && !T.towns.some(t => Math.abs(P.delta(t.s, s)) < t.half + 16);
    const r = rng(4); for (const [i, t] of T.towns.entries()) for (const o of [40, -40, 80, 0, -80, 110]) if (V.tower(P, t.s + o, i % 2 ? 1 : -1, 46, r)) break; V.line(P, P.length, HW, free, 73, 'kn'); { const A = { x: 1e9, z: 0, r: 0, L: [] }, far = this.sites; T.around = (x, z, r) => { A.x = x; A.z = z; A.r = r; A.L = far.filter(s => s.dist(x, z) < r * 1.5 + 3); }; T.bare = (x, z) => { const L = Math.abs(x - A.x) <= A.r && Math.abs(z - A.z) <= A.r ? A.L : this.sites; for (let i = 0; i < L.length; i++) if (L[i].dist(x, z) < .6) return true; return V.near(x, z, .5); }; } b.build(this.group);
  }
  put(x, z, r, o, H = this.hash) { const C = 16; for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) { const k = i * 8192 + j; (H.get(k) ?? H.set(k, []).get(k)).push(o); } }
  addSolid(x, z, r, h) { this.put(x, z, r, { x, z, r, y1: h ? this.terrain.height(x, z) + h : 99 }); }
  remove(o) { for (const l of this.hash.values()) { const i = l.indexOf(o); if (i >= 0) l.splice(i, 1); } }
  wet() { return U.uWet.value; }
  // What this place adds to the weather
  climate(t) { const d = this.tunnel ? this.tunnel.damp(t.x, t.z) : 1; return { fog: 0, rain: 1, wind: d }; }
  ground(x, z) {
    const n = this.path.nearest(x, z, 30), t = this.terrain.height(x, z); if (n) { const a = Math.abs(n.d); if (a < HW + .9) return lerp(n.y - a * .012, Math.max(t, n.y - .4), clamp((a - HW) / .9, 0, 1)); }
    for (const s of this.sites) { const d = s.dist(x, z); if (d < 1.2) return lerp(s.y, t, d / 1.2); } return n && Math.abs(n.d) < 14 ? t : t + rockLift(x, z, 1 - 1 / Math.hypot(1, this.terrain.slope(x, z)));
  }
  // Everything a wheel needs to know: height gy, slope gx and gz, surface grip `surf`, and whether the ground is loose
  surface(x, z, w) {
    const n = this.path.nearest(x, z, 30), wet = U.uWet.value * (this.tunnel ? this.tunnel.damp(x, z) : 1), S = this.force ? SURFACES[this.force] : null, set = (a, b, t) => S ? mix(w.surf, S, S, 0) : (mix(w.surf, SURFACES[a], SURFACES[b], t), (AIR.aqua < 1 && b === 'wet' || AIR.white > .02) && paved(w.surf)); w.loose = 0; w.gx = w.gz = 0;
    if (n && Math.abs(n.d) < HW + .9) {
      const P = this.path, a = Math.abs(n.d), i = n.i, dx = x - P.x[i], dz = z - P.z[i], j = dx * n.tx + dz * n.tz >= 0 ? (i + 1) % P.N : i, k = (j + P.N - 1) % P.N; let g = (P.y[j] - P.y[k]) / P.step, y = n.y - a * .012; if (a < HW) { const q = this.works.along(n.s, this.wq ??= {}), e = clamp((4.7 - a) / .4, 0, 1); y += q.h * e + this.works.hole(x, z); g += q.g * e; const c = .012 * clamp(n.d * 4, -1, 1); w.gx = g * n.tx + c * n.tz; w.gz = g * n.tz - c * n.tx; if (a < 4.75) set('asphalt', 'wet', wet); else set('gravel', 'mud', wet * .3); }
      else { const t = this.terrain.height(x, z), f = clamp((a - HW) / .9, 0, 1); y = lerp(y, Math.max(t, n.y - .4), f); w.gx = g * n.tx; w.gz = g * n.tz; w.loose = a > HW + .2 ? 1 : 0; set('gravel', 'mud', wet * .5); }
      w.gy = y + bumps(x * 2.2, z * 2.2) * w.surf.rough + bumps(x * .4 + 90, z * .4) * w.surf.rough * 1.4; return;
    }
    for (const s of this.sites) { const d = s.dist(x, z); if (d < 1.2) { const t = this.terrain.height(x, z); w.gy = lerp(s.y, t, d / 1.2) + bumps(x * 1.7, z * 1.7) * .003; set(s.fuel || s.lane ? 'asphalt' : 'concrete', 'wet', wet); w.loose = d > .3 ? 1 : 0; return; } }
    const y = this.ground(x, z), e = .7; w.gx = (this.ground(x + e, z) - y) / e; w.gz = (this.ground(x, z + e) - y) / e; w.loose = 1; set('dirt', 'mud', clamp(wet * 1.3, 0, 1)); w.gy = y + bumps(x * 2.2, z * 2.2) * w.surf.rough + bumps(x * .5, z * .5) * w.surf.rough * 1.5;
  }
  low(s, l) { return -Math.abs(l) * .012; }
  tow(x, z, yaw) { const n = this.path.nearest(x, z, 400); if (!n) return null; const d = n.tx * Math.sin(yaw) + n.tz * Math.cos(yaw) < 0 ? -1 : 1, p = this.path.at(n.s, d * this.map.driveSide * 1.9); return { x: p.x, z: p.z, yaw: Math.atan2(p.tx * d, p.tz * d), s: n.s }; }
  distance(a, b) { return Math.abs(this.path.delta(a.s, b.s)); }
  // The road surface under a point as a plane, for reflections
  plane(x, z) { const n = this.path.nearest(x, z, 40); if (!n || Math.abs(n.d) >= 7) return null; const q = this.path.at(n.s); return { x: q.x, y: q.y - .02, z: q.z, gx: q.tx * q.grade, gz: q.tz * q.grade }; }
  stream(p, quality, all, dist = quality + 1) { if (all) this.veg.warm = false; this.veg.update(p, quality); this.veg.limit(p, FARTREE[dist]); this.terrain.stream(p, dist); this.reach(p, [520, 900][dist] ?? 0); this.behind(p); }
  // Low draw distances: squares of buildings and road things beyond r metres are left out
  // Squares of buildings and road things that lie behind hills are left out
  behind(p) {
    const E = this.eyeH ??= new THREE.Vector3(1e9, 0, 0); if (Math.hypot(p.x - E.x, p.z - E.z) < 9 && Math.abs(p.y - E.y) < 2.5) return; E.copy(p); if (!this.hz) { const c = 32, n = 270, x0 = -n * c / 2, h = new Float32Array(n * n); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = this.terrain.height(x0 + i * c, x0 + j * c); this.hz = new Horizon(h, n, c, x0, x0).cut(this.path); } this.hz.look(p.x, p.y, p.z);
    for (const b of this.pools) for (const q of b.userData.squares) { const hid = this.hz.covers(q); if (hid === !!q.hid) continue; q.hid = hid; for (const [m, id] of q.ids) if (m === b) m.setVisibleAt(id, !hid && q.in !== false); }
  }
  reach(p, r) { const l = this.reached; if (l && l.r === r && (!r || Math.hypot(p.x - l.x, p.z - l.z) < 30)) return; this.reached = { r, x: p.x, z: p.z }; this.side?.near(p, r && 260); this.small ??= this.group.children.filter(m => m.isMesh && !m.isBatchedMesh && !m.isInstancedMesh && (m.geometry.computeBoundingSphere(), m.geometry.boundingSphere.radius < 40)); for (const m of this.small) { const c = m.geometry.boundingSphere, e = m.matrixWorld.elements; if (r || m.userData.far) { m.userData.far = !!r && Math.hypot(c.center.x + e[12] - p.x, c.center.z + e[14] - p.z) > r * .5; m.visible = !m.userData.far; } } for (const b of this.pools) for (const q of b.userData.squares) { const on = !r || Math.hypot(q.x - p.x, q.z - p.z) < r + 90; q.in = on; for (const [m, id] of q.ids) if (m === b && m.getVisibleAt(id) !== (on && !q.hid)) m.setVisibleAt(id, on && !q.hid); for (const [m, id, a, c] of q.low ?? []) if (m === b) m.setGeometryIdAt(id, r && Math.hypot(q.x - p.x, q.z - p.z) > 230 ? c : a); } }
  show(on) { this.group.visible = on; this.veg.group.visible = on; }
  lead(t) { return this.traffic?.ahead(t) ?? null; }
  isOff(x, z) { const n = this.path.nearest(x, z, 30); if (n && Math.abs(n.d) < HW + .2) return false; return !this.sites.some(s => s.dist(x, z) < .3); }
  push(x, z, r, low) { // low: a part of the truck that fits under the nose of a parked trailer
    const list = this.hash.get(Math.floor(x / 16) * 8192 + Math.floor(z / 16)); let best = null; const take = p => { if (p && (!best || p[2] > best[2])) best = p; };
    for (let q = 0; q < 9; q++) { const l = q === 0 ? list : this.hash.get((Math.floor(x / 16) + (q % 3) - 1) * 8192 + Math.floor(z / 16) + (q / 3 | 0) - 1); if (!l || (q && l === list)) continue;
      for (const o of l) { if (o.box) { if (low && o.box.nose) continue; const b = o.box, dx = x - b.x, dz = z - b.z, u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, eu = u - clamp(u, -b.hw, b.hw), ev = v - clamp(v, -b.hd, b.hd), d = Math.hypot(eu, ev); if (d < r) { let a = eu / (d || 1), e = ev / (d || 1), dp = r - d; if (d < 1e-4) { const px = b.hw - Math.abs(u), pz = b.hd - Math.abs(v); px < pz ? (a = Math.sign(u), e = 0, dp = px + r) : (a = 0, e = Math.sign(v), dp = pz + r); } take([a * b.c + e * b.s, -a * b.s + e * b.c, Math.min(dp, .5)]); } }
        else { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), R = r * .92 + o.r; if (d < R && d > 1e-4) take([dx / d, dz / d, R - d]); } } }
    const n = this.path.nearest(x, z, 24); if (n) { const sd = Math.sign(n.d), a = Math.abs(n.d); if (a + r > 5.85 && a < 7.2 && this.road.railAt(n.s, sd)) take([n.tz * sd, -n.tx * sd, Math.min(a + r - 5.85, .4)]); }
    if (Math.abs(x) > 1980) take([-Math.sign(x), 0, .4]); if (Math.abs(z) > 1980) take([0, -Math.sign(z), .4]);
    const h = this.terrain.height(x, z); if (h < .9 && !(n && Math.abs(n.d) < 6)) { const e = 3, gx = this.terrain.height(x + e, z) - this.terrain.height(x - e, z), gz = this.terrain.height(x, z + e) - this.terrain.height(x, z - e), l = Math.hypot(gx, gz) || 1; take([gx / l, gz / l, .15]); }
    return best ?? this.traffic?.push(x, z, r) ?? null;
  }
  // Traffic signals at each town square
  phase(i) { const t = (this.time + i * 11) % 30; return t < 17 ? 'g' : t < 20 ? 'y' : 'r'; }
  stopAhead(s, dir) { let best = 1e9; this.terrain.towns.forEach((t, i) => { if (this.phase(i) === 'g') return; const d = this.path.delta(s, t.s - dir * 9.5) * dir; if (d > (this.phase(i) === 'y' ? 14 : -1.5) && d < best) best = Math.max(d, .1); }); return best; }
  signals(group) {
    this.sig = this.terrain.towns.map(t => { const mats = { r: std(0x300806, .4, 0, { emissive: 0xff2414 }), y: std(0x302006, .4, 0, { emissive: 0xffb014 }), g: std(0x063010, .4, 0, { emissive: 0x20ff60 }) }, b = new Batch(), dark = std(0x16181a, .6), pole = std(0xe3b01d, .6), white = surf('paint', { color: 0xcfcabd, grime: .3, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
      for (const d of [1, -1]) { const lat = d * this.map.driveSide, p = this.path.at(t.s + d * 7, lat * 6.7), yaw = Math.atan2(p.tx, p.tz), arm = this.path.at(t.s + d * 7, lat * 3.4), face = yaw + (d > 0 ? Math.PI : 0), fx = Math.sin(face), fz = Math.cos(face); b.add(cyl(.1, 6.2, 10), pole, p.x, p.y + 2.9, p.z); const mid = this.path.at(t.s + d * 7, lat * 5); b.add(box(3.6, .1, .1), pole, mid.x, mid.y + 6, mid.z, 0, yaw);
        for (const [q, h] of [[p, 3], [arm, 5.4]]) { b.add(rbox(.36, 1.05, .22, .05), dark, q.x, q.y + h, q.z, 0, yaw); ['r', 'y', 'g'].forEach((k, i) => b.add(cyl(.12, .04, 18), mats[k], q.x + fx * .13, q.y + h + .32 - i * .32, q.z + fz * .13, Math.PI / 2, face)); }
        for (let i = 0; i < 9; i++) { const z = this.path.at(t.s - d * 4.7, (i - 4) * 1.15); b.add(flatM(.6, 3), white, z.x, z.y + .012 - Math.abs(i - 4) * .014, z.z, 0, yaw); } for (let i = 0; i < 1; i++) { const z = this.path.at(t.s - d * 7.6, lat * 1.9); b.add(flatM(3.6, .4), white, z.x, z.y - .008, z.z, 0, yaw); } this.addSolid(p.x, p.z, .15); }
      b.build(group, { cast: true }); return mats; });
  }
  update(dt) { this.time += dt; this.works.update(); this.sig.forEach((m, i) => { const p = this.phase(i); for (const k of 'ryg') m[k].emissiveIntensity = k === p ? 7 : .06; }); }
}
