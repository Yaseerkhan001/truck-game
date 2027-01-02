// The traffic of a map: bodies for the minds in traffic/sim.js, people, road events, and what the truck's own sensors can see of them.
import { mover } from './stored.js';
import { Animals } from './life/animals.js';
import * as THREE from 'three';
import { first, FIRST } from './render.js';
import { Flow } from './traffic/sim.js';
import { People } from './traffic/people.js';
import { Force } from './police/force.js';
import { Events, dresser } from './traffic/events.js';
import { FLEET, M, std, rbox, loft, cyl, box, Batch, tail, stop, indL, indR, indOn, blueL, redL } from './traffic/models.js';
import { rng, clamp } from './util.js';
import { makeFar, setFar } from './lod.js';
const LAMPS = new Set([tail, stop, indL, indR, indOn, blueL, redL, M.lamp, M.tail].filter(Boolean));

const LEVEL = 3; // metres of height between things that cannot touch
const LAMP = new Map(); // bodies are made once and shared by both maps
// Which roads have animals beside them, and where the towns are
function makeAnimals(w, scene) { const R = w.net ? w.net.roads.filter(r => r.kind !== 'slip').map(r => [r.path, r, r.len]) : [[w.path, null, w.path.length]]; return new Animals(w, scene, { roads: R, town: (s, r) => r ? (r.urbanS ?? []).some(([a, b]) => s > a - 20 && s < b + 20) : w.terrain.towns.some(t => Math.abs(w.path.delta(t.s, s)) < t.half) }); }
export class Traffic extends Flow {
  constructor(world, scene) { super(world, FLEET); this.scene = scene; this.makePool(); this.animals = makeAnimals(world, scene); this.people = new People(this); this.people.build(scene); this.events = new Events(this); dresser(this.events, scene); this.police = new Force(this); this.people.force = this.police; this.extra = (dt, t) => { this.people.update(dt, t); this.events.update(dt, t); this.police.update(dt, t); }; }
  makePool() {
    this.pool = []; for (const k of FLEET) for (let i = 0; i < k.n; i++) for (let j = 0; j < (k.siren || k.night || k.big === 2 ? 1 : 2); j++) this.pool.push(this.body(k, i, j)); }
  // Each body is built at the first use, and copies share its shapes
  body(kind, i, j) {
    const key = kind.id + i; let d = LAMP.get(key); if (!d) { d = kind.make(i); const b = new THREE.Box3().setFromObject(d.g); d.hgt = b.max.y; LAMP.set(key, d); } if (d.taken) { const g = d.g.clone(); d = { ...d, g, w: null, tr: d.tr && { ...d.tr } }; } else { d.taken = true; const keep = m => !!m.map || LAMPS.has(m) || m.emissive?.getHex() > 0; makeFar(d.g, keep); if (d.tr) makeFar(d.tr.g, keep); }
    const g = d.g; g.rotation.order = 'YXZ'; g.traverse(m => m.frustumCulled = true); d.kind = kind; d.busy = false; g.visible = false; d.tails = []; d.ind = [[], []]; d.w = []; const wheel = r => { for (const c of r.children) if (c.userData.r) d.w.push(c); }; wheel(g); if (d.tr) { const s = d.tr.src ??= d.tr.g, t = s.userData.used ? s.clone() : s; s.userData.used = true; d.tr.g = t; wheel(t); this.scene.add(mover(t)); t.visible = false; t.rotation.order = 'YXZ'; }
    for (const r of [g, d.tr?.g]) r?.traverse(m => { if (m.material === tail || m.material === stop) d.tails.push(m); else if (m.material === indL) d.ind[0].push(m); else if (m.material === indR) d.ind[1].push(m); }); first(g, FIRST.traffic); if (d.tr) first(d.tr.g, FIRST.traffic); this.scene.add(mover(g)); void j; return d;
  }
  show(on) { for (const q of this.list) { q.d.g.visible = on; if (q.d.tr) q.d.tr.g.visible = on; } this.people.show(on); this.animals.show(on); for (const e of [...this.events.list, ...this.police.posts, this.police.walled]) if (e?.g) e.g.visible = on; }
  drop(q) { super.drop(q); if (q.d.tr) q.d.tr.g.visible = false; this.lamps(q, true); }
  reset(x, z) { this.police?.clear(); this.events?.clear(); super.reset(x, z); if (this.people) { this.people.list.length = 0; for (let i = 0; i < 60; i++) this.people.spawn(x, z, true); this.people.nt = undefined; this.people.draw(.5, { x, z, v: 0 }); } this.events.next = 60; this.events.call = 140; }
  update(dt, truck, horn, env) { this.eye = truck; if (horn && !this.was) this.people.honk = 3; this.was = horn; super.update(dt, truck, horn, env); this.people.draw(dt, truck, this.cam ?? truck); this.animals.update(dt, truck, this.cam ?? truck, horn); const b = this.t % .9 < .45; blueL.emissiveIntensity = this.t % .5 < .25 ? 9 : 0; redL.emissiveIntensity = this.t % .5 < .25 ? 0 : 9; this.flash = b; }
  lamps(q, off) { const d = q.d, br = !off && (q.a < -.9 || q.v < .3) && !q.frozen; if (br !== q.br) { q.br = br; for (const m of d.tails) m.material = br ? stop : tail; } const l = !off && this.flash && (q.hazard || q.blink < 0), r = !off && this.flash && (q.hazard || q.blink > 0); if (l !== q.il) { q.il = l; for (const m of d.ind[0]) m.material = l ? indOn : indL; } if (r !== q.ir) { q.ir = r; for (const m of d.ind[1]) m.material = r ? indOn : indR; } }
  draw(q, dt) {
    q.blink = Math.sign(q.blink) * Math.max(0, Math.abs(q.blink) - dt); const d = q.d, g = d.g, m = d.mid ?? 0, S = Math.sin(q.yaw), C = Math.cos(q.yaw), pitch = -Math.atan(q.grade ?? 0) + clamp(-q.a * .006, -.03, .03); g.visible = true; g.position.set(q.x - S * m, q.y + Math.tan(-pitch) * -m, q.z - C * m); g.rotation.set(pitch, q.yaw, 0); q.spin += q.v * dt; for (const w of d.w) w.rotation.x = q.spin / w.userData.r; const E = this.eye ?? q, fd = (q.x - E.x) ** 2 + (q.z - E.z) ** 2, fo = fd > (q.farOn ? 62 : 70) ** 2; q.farOn = fo; const dot = fd > (q.dotOn ? 210 : 230) ** 2; q.dotOn = dot; setFar(g, fo, dot); if (d.tr) { const t = d.tr.g, p = d.tr.pin; t.visible = true; setFar(t, fo, dot); t.position.set(q.x + S * p, q.y - Math.sin(pitch) * p, q.z + C * p); t.rotation.set(pitch, q.tyaw ?? q.yaw, 0); } this.lamps(q);
  }
  // Boxes of a vehicle: one, or two for a tractor with its semitrailer
  boxes(q, f) { const s = Math.sin(q.yaw), c = Math.cos(q.yaw); f(q.x, q.z, s, c, q.hl, q.hw); if (q.d.tr) { const t = q.d.tr, S = Math.sin(q.tyaw ?? q.yaw), C = Math.cos(q.tyaw ?? q.yaw), l = t.len / 2 - .45; f(q.x + s * t.pin - S * l, q.z + c * t.pin - C * l, S, C, l + .8, 1.23); } }
  // Is something at this place on another level, like a road below a bridge? Far away the truck's own road tells which height belongs to it
  apart(t, x, z, y, own) {
    if (y == null) return false; if (own) { const p = own.path.near(x, z); if (p && Math.abs(p.d) < own.hw + 2) return Math.abs(p.y - y) > LEVEL; } return Math.abs(y - t.y) > LEVEL + .12 * Math.hypot(x - t.x, z - t.z);
  }
  // Nearest vehicle or person ahead in the path of the truck, for adaptive cruise. The path bends with the steering
  ahead(t) {
    const f1 = t.spec.wb + 1.45, k = clamp(t.v > 2 ? t.yawRate / t.v : 0, -.05, .05), S = Math.sin(t.yaw), C = Math.cos(t.yaw); let best = null, own; const road = () => own === undefined ? own = this.w.net?.near(t.x, t.z, 12, t.y, {})?.road ?? null : own; const see = (x, z, s, c, hl, hw, v, q, y) => { const dx = x - t.x, dz = z - t.z; if (dx * dx + dz * dz > 22500) return; const al = s * S + c * C; for (const e of [-1, -.5, 0, .5, 1]) { const px = dx + s * hl * e, pz = dz + c * hl * e, a = px * S + pz * C, l = px * C - pz * S - k * a * a / 2, w = hw * Math.abs(al) + (Math.abs(al) < .7 ? .4 : 0); if (a < f1 - 1 || Math.abs(l) > 1.12 + w - Math.min(.25, a * .004)) continue; const g = a - f1 - (Math.abs(e) === 1 || Math.abs(al) < .7 ? 0 : 0) - (e === -1 || e === 1 ? 0 : 0); if (al < -.5 && (g > 30 || Math.abs(l) > .8 + hw * .4)) continue; if (g < 130 && (!best || g < best.gap) && !(road() && q.L?.road === own) && this.apart(t, t.x + px, t.z + pz, y, own)) return; if (g < 130 && (!best || g < best.gap)) best = { gap: Math.max(g, .1), v: v * al, q }; } };
    for (const q of this.list) if (q.x != null && q.D < 170) this.boxes(q, (x, z, s, c, hl, hw) => see(x, z, s, c, hl, hw, q.v, q, q.y)); for (const q of this.guests ?? []) for (const b of q.boxes) see(b.x, b.z, b.s, b.c, b.hl, b.hw, q.v, q, b.y); for (const p of this.people.crossing) see(p.x, p.z, 0, 1, .2, .3, 0, p, p.y); for (const b of this.events.solids) see(b.x, b.z, b.c, -b.s, b.hw, b.hl, 0, b, b.y); return best;
  }
  setNight(n) { tail.emissiveIntensity = n * 2.2; }
  // Push for a circle against vehicle boxes. Returns [nx, nz, depth, soft, closing speed, vehicle]
  push(x, z, r) {
    const Y = this.w.who?.y, off = y => Y != null && y != null && Math.abs(y - Y) > LEVEL; let out = null; for (const q of this.list) { if (q.x == null || off(q.y)) continue; const dx = x - q.x, dz = z - q.z; if (dx * dx + dz * dz > (q.d.tr ? 330 : 90)) continue; this.boxes(q, (X, Z, s, c, hl, hw) => { if (out) return; const ax = x - X, az = z - Z, a = ax * s + az * c, b = ax * c - az * s, ex = a - clamp(a, -hl, hl), ez = b - clamp(b, -hw, hw), d = Math.hypot(ex, ez); if (d < r && d > 1e-4) { const na = ex / d, nb = ez / d, nx = na * s + nb * c, nz = na * c - nb * s, ov = q.v * (s * nx + c * nz) + q.sv * ((q.lx ?? 0) * nx + (q.lz ?? 0) * nz); out = [nx, nz, r - d, 1, ov, q]; } }); if (out) return out; }
    for (const B of this.events.solids) { if (off(B.y)) continue; const ax = x - B.x, az = z - B.z; if (ax * ax + az * az > 16) continue; const a = ax * B.s + az * B.c, b = ax * B.c - az * B.s, ex = a - clamp(a, -B.hl, B.hl), ez = b - clamp(b, -B.hw, B.hw), d = Math.hypot(ex, ez); if (d < r && d > 1e-4) { const na = ex / d, nb = ez / d; if (B.light && Math.abs(this.w.who?.v ?? 0) > 2) { this.events.knock(B, this.w.who); return null; } return [na * B.s + nb * B.c, na * B.c - nb * B.s, r - d, 1, 0, undefined]; } } return null;
  }
}
