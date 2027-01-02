// A region: many roads joined by junctions, with ground, trees and buildings that are made as the truck gets near.
// It answers the same questions as World, so the truck, cameras and effects do not know which kind of map they are on.
import { folk } from '../life/figure.js';
import * as THREE from 'three';
import { still } from '../render.js';
import { Net } from '../net/net.js';
import { Land } from './land.js';
import { Roads } from './roads.js';
import { Street } from './street.js';
import { cutFords, rut, mud, dips, soak, FORD } from './trail.js';
import { RegionBuildings } from './build.js';
import { Flora } from './flora.js';
import { World } from '../world.js';
import { Site } from '../terrain.js';
import { RoadWorks } from '../roadworks.js';
import { slabCoords } from '../road.js';
import { RockWalls, rockLift } from '../rock.js';
import { Stones } from '../stones.js';
import { SURFACES, mix, AIR, paved } from '../physics/surfaces.js';
import { bumps } from '../physics/maths.js';
import { U, clamp, lerp, smooth, follow } from '../util.js';
import { pool, show, FARTREE } from '../pool.js';
import { FONT, ALL } from './words.js';

// The road under the truck, seen as one line, for the parts of the game that think in one road
export class View {
  constructor(w) { this.w = w; this.r = w.net.roads[0]; this.out = {}; }
  get length() { return this.r.len; } get step() { return this.r.path.step; }
  nearest(x, z, R = 48) { const n = this.w.net.near(x, z, R, this.w.who?.y ?? null, this.out); if (!n) return null; this.r = n.road; return n; }
  at(s, lat, o) { return this.r.path.at(s, lat, o); } wrap(s) { return clamp(s, 0, this.r.len); } delta(a, b) { return b - a; } tan(i) { return this.r.path.tan(i); }
}

export class RegionWorld {
  constructor(map) { this.map = map; this.time = 0; this.hash = new Map(); this.over = new Map(); this.culled = []; this.onHit = () => {}; this.who = null; this.tall = 4.2; this.region = true; this.eye = new THREE.Vector3(1e9, 0, 0); }
  async build(scene, renderer, progress) {
    folk.list = this.folk = [];
    const map = this.map, step = async (p, t) => { progress(p, t); await new Promise(r => setTimeout(r, 0)); };
    await step(.05, 'Drawing the road map'); this.fonts = document.fonts?.load(`700 40px ${FONT.split(',').slice(1, 3).join(',')}`, ALL).catch(() => {}); const net = this.net = new Net(map); this.path = new View(this); this.resolve(); this.nodes = Object.values(net.nodes).filter(n => n.poly);
    await step(.12, 'Raising the Sahyadri hills'); this.group = still(new THREE.Group()); scene.add(this.group); this.terrain = new Land(map, net, this.sites); this.terrain.build(this.group);
    await step(.35, 'Cutting the ghat road'); this.rocks = new RockWalls(this.group, this.terrain);
    await step(.48, `Laying ${Math.round(this.net.roads.reduce((a, r) => a + r.len, 0) / 1000)} km of road`); await Promise.race([this.fonts, new Promise(r => setTimeout(r, 2500))]); this.roads = new Roads(this); this.roads.build(this.group); this.slabs(); this.road = this.adapter();
    await step(.6, 'Painting boards in four languages'); this.street = new Street(this.roads); this.street.build(); this.works = this.humps(); this.roads.finish();
    await step(.72, 'Building Belagavi and the coast'); const B = this.buildings = new RegionBuildings(this); B.build(this.group); for (const b of B.boxes) this.put(b.x, b.z, b.r, { box: b }); for (const b of B.overs) this.put(b.x, b.z, b.r, { box: b }, this.over);
    for (const l of this.roads.lamps) if (!l[3]) this.put(l[0], l[2], 1.4, { box: { x: l[0], z: l[2], c: 1, s: 0, hw: 1.1, hd: 1.1, y0: l[1] - .1, y1: l[1] + .3, name: 'street lamp' } }, this.over);
    await step(.84, 'Planting palms and cane'); this.terrain.bare = (x, z, m = .8) => this.bare(x, z, m); this.terrain.around = (x, z, r) => this.around(x, z, r); await Flora.prepare(renderer, World.leaf); this.veg = new Flora(scene, renderer, this.terrain, null); this.veg.w = this; this.stones = new Stones(this.group, this.terrain, (x, z, r) => !this.bare(x, z, 3 + r), (x, z, r, y) => this.put(x, z, r, { x, z, r, y1: y }), 0); this.rocks.also = this.stones; pool(this.group, this.culled); this.group.traverse(o => { if (o.isMesh && !o.userData.moves) { o.updateMatrixWorld(); } });
  }
  // Turn the places written in the map file into distances along the roads
  resolve() {
    const net = this.net, map = this.map, side = map.driveSide; this.sites = []; const put = (o, extra) => { const r = net.byId[o.road], s = o.f > 1 ? o.f : r.len * o.f, sd = o.side ?? side; this.level(r, s, o.half + 8); const S = new Site(r.path, { near: r.hw - .7, ...o, ...extra, s, side: sd }); S.road = r; S.y = r.path.at(s).y + net.cross(r, s, r.hw, 0) - .02; this.sites.push(S); return S; };
    for (const t of map.tolls ?? []) { const r = net.byId[t.road]; t.s ??= r.len * t.f; (r.tolls ??= []).push(t); this.level(r, t.s, 40); }
    this.depots = map.depots.map(d => put(d)); this.fuels = map.fuels.map(f => put({ ...f, side: f.side }, { fuel: true })); this.repairs = (map.repairs ?? []).map(f => put({ half: 19, depth: 34, ...f }, { repair: true })); for (const s of this.sites) { s.pump = { x: s.x, z: s.z }; }
    for (const r of net.roads) { r.townS = (r.towns ?? []).map(t => ({ ...t, s: r.len * t.f })); r.urbanS = (r.urban ? [r.urban] : []).map(([a, b]) => [Math.max(r.t0 + 4, a * r.len), Math.min(r.len - r.t1 - 4, b * r.len)]); for (const t of r.townS) r.urbanS.push([t.s - t.half, t.s + t.half]); r.lampS = r.urbanS.map(q => [...q]); r.pullS = (r.pulls ?? []).map((f, i) => { const s = this.straight(r, r.len * f), sd = i % 2 ? 1 : -1; put({ road: r.id, f: s, side: sd, half: 24, depth: 6.4, near: r.hw - .7, lane: true, pull: true, name: '' }); return { s, side: sd }; }); }
    for (const r of net.roads) if (r.pf.loose) cutFords(r); this.rows = null;
  }
  straight(r, s) { let b = 1e9, q = s; const o = {}; for (let d = -160; d <= 160; d += 10) { let k = 0; for (let e = -30; e <= 30; e += 10) k = Math.max(k, Math.abs(r.path.at(s + d + e, 0, o).k)); k += Math.abs(d) * 1e-5; if (k < b) { b = k; q = s + d; } } return q; }
  // Even out the slope beside a yard, so that its gate is level with the road
  level(r, s, half) { const P = r.path, y = P.at(s).y; for (let i = 0; i < P.N; i++) { const d = Math.abs(i * P.step - s); if (d < half + 90) { const k = clamp((d - half) / 90, 0, 1), m = k * k * (3 - 2 * k); P.y[i] = lerp(y, P.y[i], m); if (d < half + 20) P.b[i] *= clamp((d - half) / 20, 0, 1); } } }
  slabs() { const R = this.roads, flat = R.mat.clone(); flat.onBeforeCompile = R.mat.onBeforeCompile; flat.customProgramCacheKey = R.mat.customProgramCacheKey; flat.polygonOffsetFactor = 1; flat.polygonOffsetUnits = 2; follow(flat); for (const s of this.sites) { const g = new THREE.BoxGeometry(s.depth, 1.2, s.half * 2, Math.ceil(s.depth / 10), 1, Math.ceil(s.half / 5)); slabCoords(g, !s.fuel && !s.lane); const m = R.add(g, flat); m.position.set(s.x, s.y - .6, s.z); m.rotation.y = s.yaw; this.culled.at(-1).x = s.x; this.culled.at(-1).z = s.z; } }
  adapter() { const w = this, R = this.roads; return { get lamps() { return R.lamps; }, get surface() { return R.surface.filter(m => m.visible); }, limitAt: s => R.limitAt(w.path.r, s), railAt: (s, sd) => R.railAt(w.path.r, s, sd), solidLine: s => R.solidLine(w.path.r, s, 0) }; }
  humps() { const L = new Map(), net = this.net; for (const r of net.roads) { if (r.kind !== 'two' && r.kind !== 'street') continue; const T = r.townS.map(t => ({ ...t, half: t.half })), fake = { path: r.path, low: (s, l) => { const q = r.path.at(s, 0, this.lo ??= {}); return net.cross(r, s, l, q.b); }, terrain: { towns: T, bridgeS: r.decks[0] ? r.decks[0].at : -1e9 }, sites: this.sites.filter(s => s.road === r) }; if (r.pf.kerb || r.len < 600) continue; const W = new RoadWorks(fake); W.holes = W.holes.filter(h => h.s > r.t0 + 25 && h.s < r.len - r.t1 - 25 && !r.ghat || (r.ghat && h.s > r.t0 + 25 && h.s < r.len - r.t1 - 25 && Math.abs(r.path.at(h.s).k) < .004)); for (const k of W.cells.keys()) W.cells.set(k, W.cells.get(k).filter(h => W.holes.includes(h))); W.build(this.group); r.humps = W.humps; L.set(r, W); } const none = { h: 0, g: 0 }; return { of: r => L.get(r), along: () => none, near: () => false, hole: () => 0, update: () => { for (const w of L.values()) w.update(); }, list: L }; }
  // Bookkeeping of solids
  put(x, z, r, o, H = this.hash) { return World.prototype.put.call(this, x, z, r, o, H); }
  take(x, z, r, o, H = this.hash) { const C = 16; for (let i = Math.floor((x - r) / C); i <= Math.floor((x + r) / C); i++) for (let j = Math.floor((z - r) / C); j <= Math.floor((z + r) / C); j++) { const l = H.get(i * 8192 + j), k = l ? l.indexOf(o) : -1; if (k >= 0) l.splice(k, 1); } }
  addSolid(x, z, r, h) { this.put(x, z, r, { x, z, r, y1: h ? this.terrain.height(x, z) + h : 9999 }); }
  addPole(x, z, r, y) { this.put(x, z, r, { x, z, r, y0: y - 3, y1: y + 9.5 }); }
  block(x, z, yaw, hw, hd, y1, name) { const r = Math.hypot(hw, hd); this.put(x, z, r, { box: { x, z, c: Math.cos(yaw), s: Math.sin(yaw), hw, hd, y1, name, r } }); }
  over1(x, z, yaw, hw, hd, y0, y1, name) { const r = Math.hypot(hw, hd); this.put(x, z, r, { box: { x, z, c: Math.cos(yaw), s: Math.sin(yaw), hw, hd, y0, y1, name, r } }, this.over); }
  remove(o) { World.prototype.remove.call(this, o); }
  wet() { return U.uWet.value; }
  // Clouds hang on the ghat slope, thickest in rain and in the early morning. The wind is free on the high bridges
  climate(t, hour, air) {
    const n = this.net.near(t.x, t.z, 12, t.y, this.co ??= {}), gh = smooth(70, 170, t.y) * (n && n.road.ghat ? 1 : .25), dawn = smooth(4, 5.5, hour) * (1 - smooth(8, 10, hour)), deck = n && n.road.deck?.[n.i] ? 1.35 : 1;
    return { fog: gh * (air.w.rain * .0042 + dawn * .0040 * (1 - Math.min(1, air.w.wind / 9))), rain: 1, wind: deck * (n && n.road.ghat ? .75 : 1) };
  }
  bare(x, z, m) {
    if (this.village?.near(x, z, m * .6)) return true; const A = this.area, here = A && m <= 4 && Math.abs(x - A.x) <= A.r && Math.abs(z - A.z) <= A.r; if (!here || A.road) { const n = this.net.near(x, z, 9, null, this.bo ??= {}); if (n && n.edge < (n.road.pf.kerb ? 3 : m) + (n.road.townS?.some(t => Math.abs(t.s - n.s) < t.half) ? 7 : 0)) return true; }
    for (const q of here ? A.nodes : this.nodes) if (Math.abs(x - q.x) < q.trim + 2 && Math.abs(z - q.z) < q.trim + 2 && this.net.inside(q.poly, x, z)) return true; for (const s of here ? A.sites : this.sites) if (s.dist(x, z) < m) return true; return false;
  }
  // Before many questions about one square: leave out the junctions, yards and roads that are too far away to matter there
  around(x, z, r) { const A = this.area ??= {}, d = r * 1.5; A.x = x; A.z = z; A.r = r; A.road = !!this.net.near(x, z, d + 12, null, this.bo ??= {}); A.nodes = this.nodes.filter(q => Math.abs(x - q.x) < q.trim + 3 + r && Math.abs(z - q.z) < q.trim + 3 + r); A.sites = this.sites.filter(s => s.dist(x, z) < d + 6); }
  nodeAt(x, z, y) { for (const n of this.nodes) if (Math.abs(x - n.x) < n.trim && Math.abs(z - n.z) < n.trim && (y == null || Math.abs(y - n.y) < 3.5) && this.net.inside(n.poly, x, z)) return n; return null; }
  ground(x, z) {
    const y = this.who?.y ?? null, m = this.nodeAt(x, z, y); if (m) return m.y; const n = this.net.near(x, z, 8, y, this.go ??= {}), t = this.terrain.height(x, z); if (n && n.edge < .9 && !n.beyond) { const r = n.road, l = clamp(n.d, -r.hw, r.hw), h = n.y + this.net.cross(r, n.s, l, n.b); return n.edge <= 0 ? h : lerp(h, Math.max(t, h - .4), clamp(n.edge / .9, 0, 1)); }
    for (const s of this.sites) { const d = s.dist(x, z); if (d < 1.2) return lerp(s.y, t, d / 1.2); } return n && n.edge < 8 ? t : t + rockLift(x, z, 1 - 1 / Math.hypot(1, this.terrain.slope(x, z)));
  }
  surface(x, z, w) {
    const wet = U.uWet.value, y0 = this.who?.y ?? null, S = this.force ? SURFACES[this.force] : null, set = (a, b, t) => S ? mix(w.surf, S, S, 0) : (mix(w.surf, SURFACES[a], SURFACES[b], t), (AIR.aqua < 1 && b === 'wet' || AIR.white > .02) && paved(w.surf)); w.loose = 0; w.gx = w.gz = 0;
    const m = this.nodeAt(x, z, y0); if (m) { set('asphalt', 'wet', wet); w.gy = m.y + bumps(x * 2.2, z * 2.2) * w.surf.rough; return; }
    const n = this.net.near(x, z, 6, y0, this.so ??= {}); if (n && n.edge < 2.3 && !n.beyond) { const r = n.road, W = r.hw, l = clamp(n.d, -W, W), c = Math.abs(l) > r.pf.med ? -.012 * Math.sign(l) * this.net.crown(r, n.s) - n.b : -n.b; let g = n.g, y = n.y + this.net.cross(r, n.s, l, n.b);
      if (r.pf.loose) { if (n.edge < 1) { const wd = dips(r).some(d => Math.abs(d.s - n.s) < FORD && n.y < d.y); y += rut(r, n.s, n.d) - (n.edge > 0 ? .3 * n.edge : 0); w.loose = 1; w.gx = g * n.tx; w.gz = g * n.tz; set('dirt', 'mud', wd ? .35 : clamp(mud(r, n.s, n.g) * .5 + wet * .22, 0, .6)); if (wd) { w.surf.crr += .03; w.surf.name = 'Water'; } } else y = null; }
      else if (n.edge <= 0) { const k = this.works.of(r); if (k) { const q = k.along(n.s, this.wq ??= {}), e = clamp((4.7 - Math.abs(n.d)) / .4, 0, 1); y += q.h * e + k.hole(x, z); g += q.g * e; } if (n.edge < -.5 || r.pf.kerb) set('asphalt', 'wet', wet); else set('gravel', 'mud', wet * .3); w.gx = g * n.tx - c * n.tz; w.gz = g * n.tz + c * n.tx; }
      else if (r.pf.kerb && n.edge < ((n.d > 0 ? r.kr : r.kl) ?? 2.1)) { if (this.sites.some(s => s.dist(x, z) < .1)) { set('concrete', 'wet', wet); } else { y += .16 * clamp(n.edge / .25, 0, 1); set('concrete', 'wet', wet); } w.gx = g * n.tx; w.gz = g * n.tz; }
      else if (n.edge < .9) { const t = this.terrain.height(x, z), f = clamp(n.edge / .9, 0, 1); y = lerp(y, Math.max(t, y - .4), f); w.gx = g * n.tx; w.gz = g * n.tz; w.loose = n.edge > .2 ? 1 : 0; set('gravel', 'mud', wet * .5); for (const s of this.sites) if (s.dist(x, z) < .1) { w.loose = 0; set('concrete', 'wet', wet); y = lerp(n.y + this.net.cross(r, n.s, l, n.b), s.y, f); } }
      else y = null; if (y != null) { w.gy = y + bumps(x * 2.2, z * 2.2) * w.surf.rough + bumps(x * .4 + 90, z * .4) * w.surf.rough * 1.4; return; } }
    for (const s of this.sites) { const d = s.dist(x, z); if (d < 1.2) { const t = this.terrain.height(x, z); w.gy = lerp(s.y, t, d / 1.2) + bumps(x * 1.7, z * 1.7) * .003; set(s.fuel || s.lane ? 'asphalt' : 'concrete', 'wet', wet); w.loose = d > .3 ? 1 : 0; return; } }
    const y = this.ground(x, z), e = .7; w.gx = (this.ground(x + e, z) - y) / e; w.gz = (this.ground(x, z + e) - y) / e; w.loose = 1; const sand = y < 5 && this.beach(x, z); set(sand ? 'gravel' : 'dirt', 'mud', clamp(wet * 1.3, 0, this.soft)); this.ease(w); w.gy = y + bumps(x * 2.2, z * 2.2) * w.surf.rough + bumps(x * .5, z * .5) * w.surf.rough * 1.5;
  }
  // With Easy handling a bank beside the road pulls no more than a truck can climb on loose ground. Rock walls and steep hills still stop it
  get soft() { return this.who?.aid?.on.calm ? .3 : 1; } // how deep rain makes the soil beside the road
  ease(w) { if (!this.who?.aid?.on.calm) return; const g = Math.hypot(w.gx, w.gz); if (g > .12 && g < 1) { const k = lerp(.12, g, smooth(.65, 1, g)) / g; w.gx *= k; w.gz *= k; } }
  // Is this place in a water crossing?
  ford(x, z) { const n = this.net.near(x, z, 6, null, this.fo ??= {}); return !!n && !!n.road.fordS && n.edge < 2 && n.road.fordS.some(d => Math.abs(d.s - n.s) < FORD); }
  beach(x, z) { this.terrain.base(x, z); return this.terrain.coast > -200; }
  lead(t) { return this.traffic?.ahead(t) ?? null; }
  isOff(x, z) { const n = this.net.near(x, z, 6, this.who?.y ?? null, this.io ??= {}); if (n && n.edge < .2 && !n.beyond) return false; if (this.nodeAt(x, z)) return false; return !this.sites.some(s => s.dist(x, z) < .3); }
  push(x, z, r, low) {
    const y = this.who?.y ?? null, I = Math.floor(x / 16), J = Math.floor(z / 16); let best = null; const take = p => { if (p && (!best || p[2] > best[2])) best = p; };
    for (let q = 0; q < 9; q++) { const l = this.hash.get((I + (q % 3) - 1) * 8192 + J + (q / 3 | 0) - 1); if (!l) continue; for (const o of l) { if (o.box) { const b = o.box; if (low && b.nose || b.clear && this.tall < b.clear || b.arm && b.open || y != null && (b.y1 < y - .5 || b.y0 > y + 4.6 && !b.clear)) continue; take(hit(b, x, z, r)); } else { if (y != null && (o.y1 < y - .5 || o.y0 > y + 4.6)) continue; const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), R = r * .92 + o.r; if (d < R && d > 1e-4) take([dx / d, dz / d, R - d]); } } }
    const n = this.net.near(x, z, 6, y, this.po ??= {}); if (n && !n.beyond) { const R = n.road, sd = Math.sign(n.d) || 1, a = Math.abs(n.d), e = R.hw + (R.ghat || R.kind === 'two' ? .55 : .4); if (a + r > e && a < R.hw + 1.9 && this.roads.railAt(R, n.s, sd)) take([n.tz * sd, -n.tx * sd, Math.min(a + r - e, .4)]); if (R.pf.med && a < R.pf.med + r && n.s > R.t0 + 3 && n.s < R.len - R.t1 - 3) take([-n.tz * sd, n.tx * sd, Math.min(R.pf.med + r - a, .4)]); }
    const H = this.map.half - 20; if (Math.abs(x) > H) take([-Math.sign(x), 0, .4]); if (Math.abs(z) > H) take([0, -Math.sign(z), .4]); if (!n || n.edge > 1) { const h = this.terrain.height(x, z); if (h < .9 && !(n && n.road.deck[n.i])) { const e = 3, gx = this.terrain.height(x + e, z) - this.terrain.height(x - e, z), gz = this.terrain.height(x, z + e) - this.terrain.height(x, z - e), l = Math.hypot(gx, gz) || 1; take([gx / l, gz / l, .15]); } }
    return best ?? this.traffic?.push(x, z, r) ?? null;
  }
  // Signals: two phases take turns, with a short pause on red for everyone
  light(n, ph, ahead = 0) { const C = 46, t = (this.time + ahead + n.x * .01 + ph * C / 2 + 1e4 * C) % C; return t < 17 ? 'g' : t < 20 ? 'y' : 'r'; }
  phase() { return 'g'; } stopAhead() { return 1e9; }
  // Truck-sized help: the place on the road where a tow truck sets you down
  tow(x, z, yaw) { const n = this.net.near(x, z, 900, null, {}); if (!n) return null; const r = n.road; let d = n.tx * Math.sin(yaw) + n.tz * Math.cos(yaw) < 0 ? -1 : 1; if (r.oneway) d = 1; const s = clamp(n.s, Math.min(r.t0 + 26, r.len / 2), Math.max(r.len - r.t1 - 26, r.len / 2)), p = r.path.at(s, r.oneway ? 0 : d * this.map.driveSide * r.pf.lanes[0]); return { x: p.x, z: p.z, yaw: Math.atan2(p.tx * d, p.tz * d), r, s }; }
  get fuel() { const t = this.who; let b = this.fuels[0], d = 1e18; if (t) for (const f of this.fuels) { const q = (f.x - t.x) ** 2 + (f.z - t.z) ** 2; if (q < d) { d = q; b = f; } } return b; }
  distance(a, b) { const k = a.id + b.id, g = this.dist ??= {}; return g[k] ??= this.net.route({ road: a.road, s: a.s, dir: 1 }, { road: b.road, s: b.s, dirs: b.road.pf.med ? [b.side * this.map.driveSide > 0 ? 1 : -1] : [1, -1] }, { height: 4.2, mass: 40000, length: 16.5 }, { turnBack: 0 })?.length ?? 9999; }
  plane(x, z) { const y = this.who?.y ?? null, m = this.nodeAt(x, z, y); if (m) return { x, y: m.y - .01, z, gx: 0, gz: 0 }; const n = this.net.near(x, z, 6, y, this.lo2 ??= {}); if (!n || n.edge > 1.5) return null; const r = n.road, c = -n.b; return { x, y: n.y + this.net.cross(r, n.s, clamp(n.d, -r.hw, r.hw), n.b) - .01, z, gx: n.g * n.tx - c * n.tz, gz: n.g * n.tz + c * n.tx }; }
  show(on) { this.group.visible = on; this.veg.group.visible = on; }
  // Bring in what is near the eye. all: at once, before the picture is shown
  stream(p, quality, all, dist = quality + 1) { this.terrain.update(p, all, [180, 250, 560, 680, 800][dist]); if (all) this.veg.warm = false; this.veg.update(p, quality, all); this.veg.limit(p, FARTREE[dist]); const m = Math.hypot(p.x - this.eye.x, p.z - this.eye.z), up = Math.abs(p.y - this.eye.y) > 2.5; if (m < 9 && !up && !all) { if (this.terrain.swapped && this.hz) this.terrain.hide(this.hz); return; } this.eye.copy(p); const H = this.hz ??= this.terrain.horizon(); H.look(p.x, p.y, p.z); this.terrain.hide(H); const k = [.42, .55, .8, 1, 1.25][dist]; for (const c of this.culled) { const d = Math.hypot(c.x - p.x, c.z - p.z); show(c, d < c.far * k && !(d > 130 && !c.live && H.covers(c))); for (const [b, id, a, l] of c.low ?? []) b.setGeometryIdAt(id, dist < 2 && d > 190 ? l : a); } }
  update(dt) { this.time += dt; if (this.soaked !== U.uWet.value) soak(this.soaked = U.uWet.value); this.works.update(); for (const g of this.street.sig) { const p = this.light(g.n, g.ph); for (const k of 'ryg') g.mats[k].emissiveIntensity = k === p ? 7 : .06; } for (const g of this.street.gates ?? []) { const w = g.open ? 1 : 0; if (g.k !== w) { g.k = clamp(g.k + (w ? 1 : -1) * dt * 1.6, 0, 1); g.arm.rotation.z = -g.k * 1.45; g.arm.updateMatrixWorld(); g.box.box.open = g.k > .6; } } }
}
function hit(b, x, z, r) { const dx = x - b.x, dz = z - b.z, u = dx * b.c - dz * b.s, v = dx * b.s + dz * b.c, eu = u - clamp(u, -b.hw, b.hw), ev = v - clamp(v, -b.hd, b.hd), d = Math.hypot(eu, ev); if (d >= r) return null; let a = eu / (d || 1), e = ev / (d || 1), dp = r - d; if (d < 1e-4) { const px = b.hw - Math.abs(u), pz = b.hd - Math.abs(v); px < pz ? (a = Math.sign(u), e = 0, dp = px + r) : (a = 0, e = Math.sign(v), dp = pz + r); } return [a * b.c + e * b.s, -a * b.s + e * b.c, Math.min(dp, .5)]; }
