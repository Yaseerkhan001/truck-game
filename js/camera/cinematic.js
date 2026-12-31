// Film camera. Picks shots that suit the speed, the road ahead, the terrain and the free space around the truck.
// Every place is tested before it is used: it must be clear of obstacles and must see the truck along the road it is about to drive.
import * as THREE from 'three';
import { clamp, lerp, wrapAngle } from '../util.js';
import { spring, follow, followAngle, snap, ramp } from './springs.js';
import { Boom } from './chase.js';

const PI = Math.PI, DEG = PI / 180, V = new THREE.Vector3(), W = new THREE.Vector3(), P = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0), FW = new THREE.Vector3();
const rnd = (a, b) => a + Math.random() * (b - a), side = () => Math.random() < .5 ? -1 : 1;
// Lenses as vertical angles on a full-frame sensor
const MM = { 24: 53, 35: 38, 50: 27, 70: 20, 100: 14 };

// ride: moves with the truck. az in degrees from the nose (90 is the left side), el, d, lens, drift in degrees a second, aim: 1 looks at the front, -1 at the trailer
const RIDE = {
  front34: { name: 'Front three-quarter', az: [28, 48], el: [2, 9], d: [11, 14], mm: 35, drift: 1.6, aim: .7, min: 0 }, rear34: { name: 'Rear three-quarter', az: [128, 152], el: [4, 12], d: [13, 17], mm: 35, drift: 1.4, aim: -.2, min: 0 },
  side: { name: 'Side tracking', az: [80, 98], el: [-3, 2], d: [11, 15], mm: 35, drift: 0, aim: 0, min: 5 }, wheel: { name: 'Wheel level', az: [48, 64], el: [-9, -5], d: [3.4, 4.2], mm: 24, drift: .8, aim: 1, low: 1, min: 0 },
  aerial: { name: 'Aerial', az: [120, 175], el: [48, 62], d: [30, 40], mm: 35, drift: 3, aim: 0, min: 0 }, drone: { name: 'Drone', az: [165, 180], el: [16, 24], d: [17, 23], mm: 24, drift: 0, aim: .4, weave: 1, min: 4 },
  trailer: { name: 'Along the trailer', az: [150, 163], el: [-6, -1], d: [11, 13.5], mm: 24, drift: .6, aim: .6, min: 3, trailer: 1 }, orbit: { name: 'Slow orbit', az: [20, 160], el: [5, 14], d: [13, 17], mm: 35, drift: 7, aim: 0, min: 0 },
};
// stand: stays in the world. ahead: metres along the road, lat: metres outside the truck's lane side, h: height, move: share of the truck's speed
const STAND = {
  roadside: { name: 'Roadside', ahead: [28, 45], lat: [7.6, 10], h: [1.3, 2.2], fill: .55, min: 5 }, low: { name: 'Low pass', ahead: [22, 34], lat: [6.6, 7.4], h: [.45, .6], fill: .9, min: 3 }, long: { name: 'Long lens', ahead: [75, 120], lat: [8, 13], h: [1.6, 4], fill: .8, min: 9 },
  overtake: { name: 'Overtaking', ahead: [20, 28], lat: [5, 5.2], h: [1.1, 1.5], fill: .7, move: [.55, .7], min: 9 }, bridge: { name: 'On the bridge', ahead: [0, 0], lat: [6.2, 6.2], h: [1.9, 2.1], fill: .6, min: 5, bridge: 1 }, high: { name: 'High roadside', ahead: [30, 50], lat: [10, 15], h: [6, 10], fill: .5, min: 5 },
};
export const SHOT_NAMES = Object.fromEntries([...Object.entries(RIDE), ...Object.entries(STAND)].map(([k, v]) => [k, v.name]));

export class CinematicCamera {
  constructor(c) { this.c = c; this.id = 'cinema'; this.boom = new Boom(c); this.recent = []; this.o = null; this.yaw = spring(); this.pitch = spring(); this.f = spring(38); this.foc = spring(12); this.ex = spring(1); this.cy = spring(); this.only = null; }
  enter() { this.o = null; this.recent.length = 0; }
  look() {} wheel() {} reset() { this.o = null; }
  get name() { return this.o ? SHOT_NAMES[this.o.id] : ''; }
  // Point on the truck to look at: aim 1 is the cab, 0 the middle, -1 the back
  aim(a, out, pre = 0) { const t = this.c.truck, g = this.c.trailer(), s = Math.sin(t.yaw), q = Math.cos(t.yaw), [hx, hz] = t.hitch(), fx = t.x + s * (t.spec.wb + .4), fz = t.z + q * (t.spec.wb + .4), rx = g ? hx - Math.sin(t.tyaw) * 8.5 : t.x, rz = g ? hz - Math.cos(t.tyaw) * 8.5 : t.z, u = (1 - a) / 2; return out.set(lerp(fx, rx, u) + s * t.v * pre, t.y + 1.75, lerp(fz, rz, u) + q * t.v * pre); }
  // Where the truck is on the road, and which way it goes
  road() { const t = this.c.truck, P = this.c.world.path, n = P.nearest(t.x, t.z, 14); return n ? { s: n.s, d: n.d, dir: n.tx * Math.sin(t.yaw) + n.tz * Math.cos(t.yaw) > 0 ? 1 : -1 } : null; }
  spot(r, ds, lat, h, out) { const p = this.c.world.path.at(r.s + ds * r.dir, lat), g = this.c.world.ground(p.x, p.z); return out.set(p.x, Math.max(g, lat * lat > 45 ? g : p.y) + h, p.z); }

  tryStand(id) {
    const c = this.c, S = STAND[id], r = this.road(), v = c.truck.v; if (!r || v < S.min || Math.abs(r.d) > 7) return null; const T = c.world.terrain, br = T.map?.bridge; if (S.bridge && !br) return null; let ds = rnd(...S.ahead) * clamp(v / 14, .75, 1.6); if (S.bridge) { ds = c.world.path.delta(r.s, T.bridgeS + rnd(-20, 20)) * r.dir; if (ds < 25 || ds > 160) return null; } else if (br && Math.abs(c.world.path.delta(r.s + ds * r.dir, T.bridgeS)) < br.half + 12 && S.lat[1] > 6) return null;
    const sd = side(), lat = sd * rnd(...S.lat), h = rnd(...S.h), mv = S.move ? rnd(...S.move) * v : 0; this.spot(r, ds, lat, h, V); if (!S.move && c.world.road.railAt?.(c.world.path.wrap(r.s + ds * r.dir), Math.sign(lat)) && h < 1.4) V.y += 1.2; if (!c.collide.free(V, .55)) return null; const y = V.y;
    // It has to see the road the truck is about to use
    const X = c.collide, need = S.move ? [12, 0, -10] : [-Math.min(ds, 60), -25, -8, 6, 20]; for (const q of need) { const at = c.world.path.at(r.s + (ds + q) * r.dir, r.d); W.set(at.x, at.y + 2.1, at.z); if (X.cast(V, W, .12, false) < .97) return null; }
    return { id, S, kind: 'stand', r, ds, lat, h, y, mv, x: V.x, z: V.z, dur: S.move ? 13 : (ds + 34) / Math.max(v, 4) + .6, t: 0, blind: 0 };
  }
  tryRide(id) {
    const c = this.c, S = RIDE[id], v = c.truck.v; if (v < S.min || (S.trailer && !c.trailer())) return null; const sd = side(), az = sd * rnd(...S.az) * DEG, el = rnd(...S.el) * DEG, d = rnd(...S.d) * (c.trailer() || S.low ? 1 : .8); this.aim(S.aim, P); if (S.low) P.y -= .75;
    c.collide.body(c); this.boom.dir(c.truck.yaw + az, el, d, V); V.add(P); if (c.collide.cast(P, V, .6) < .95) return null; return { id, S, kind: 'ride', az, el, d, drift: -sd * S.drift * DEG * side(), dur: rnd(6.5, 9.5), t: 0, blind: 0, ph: rnd(0, 6) };
  }
  pick() {
    const ids = [...Object.keys(RIDE), ...Object.keys(STAND)].filter(k => this.only ? k === this.only : !this.recent.includes(k)); while (ids.length) { const id = ids.splice(Math.random() * ids.length | 0, 1)[0]; for (let i = 0; i < 3; i++) { const o = STAND[id] ? this.tryStand(id) : this.tryRide(id); if (o) { this.recent.push(id); if (this.recent.length > 5) this.recent.shift(); return o; } } }
    this.recent.length = 0; const S = RIDE.drone; return { id: 'drone', S, kind: 'ride', az: PI, el: 20 * DEG, d: 19, drift: 0, dur: 5, t: 0, blind: 0, ph: 0 };
  }
  update(dt, k, out) {
    const c = this.c, t = c.truck, w = c.world; let cut = false; if (!this.o || this.done(this.o)) { this.o = this.pick(); cut = true; } const o = this.o, S = o.S; o.t += dt; const u = o.t / o.dur; let mm;
    if (o.kind === 'ride') {
      this.aim(S.aim, P); if (S.low) P.y -= .75; cut ? snap(this.cy, t.yaw) : followAngle(this.cy, t.yaw, o.id === 'drone' ? 1.6 : 2.6, dt); const weave = S.weave ? Math.sin(o.t * .5 + o.ph) * .22 : 0; this.boom.place(dt, P, this.cy.x + o.az + o.drift * o.t + weave, o.el + (S.weave ? Math.sin(o.t * .37 + o.ph) * .06 : 0), o.d * (1 + .06 * Math.sin(u * PI)), out.pos, cut); o.short = this.boom.len.x < o.d * .6; W.copy(P); mm = S.mm; o.blind = o.short ? o.blind + dt : 0;
    } else {
      o.ds += o.mv * dt; if (o.mv) this.spot(o.r, o.ds, o.lat, o.h, out.pos); else out.pos.set(o.x, o.y, o.z); c.collide.settle(out.pos, .3); this.aim(.45, W, .05); const d = out.pos.distanceTo(W), near = ramp(8, 40, d); mm = null; o.fov = clamp(2 * Math.atan(lerp(2.6, 3.4, near) / S.fill / Math.max(d, 3)) / DEG, 13, 56);
      o.chk = (o.chk ?? 0) - dt; if (o.chk <= 0) { o.chk = .25; o.hid = c.collide.cast(out.pos, W, .1) < .96 && c.collide.what !== 'traffic'; } o.blind = o.hid ? o.blind + dt : 0; const r = this.road(); o.past = r ? w.path.delta(o.r.s + o.ds * o.r.dir, r.s) * o.r.dir : 99;
    }
    // Aim with a little weight, as a camera operator would
    FW.copy(W).sub(out.pos); const ty = Math.atan2(FW.x, FW.z), tp = Math.atan2(FW.y, Math.hypot(FW.x, FW.z)), a = o.kind === 'stand' ? 13 : 7; if (cut) { snap(this.yaw, ty); snap(this.pitch, tp); } else { followAngle(this.yaw, ty, a, dt); follow(this.pitch, tp, a, dt); } V.set(Math.sin(this.yaw.x) * Math.cos(this.pitch.x), Math.sin(this.pitch.x), Math.cos(this.yaw.x) * Math.cos(this.pitch.x)).add(out.pos); out.quat.setFromRotationMatrix(M.lookAt(out.pos, V, UP));
    const fov = mm ? MM[mm] * (c.aspect() < 1 ? 1.5 : 1) : o.fov, d = FW.length(); cut ? snap(this.f, fov) : follow(this.f, fov, 2.6, dt); out.fov = this.f.x; const near = Math.max(1.5, d - (S.aim > .5 || o.kind === 'stand' ? 1.6 : 2.6)); cut ? snap(this.foc, near) : follow(this.foc, near, 3, dt); out.focus = this.foc.x; out.range = 3.5 + d * .4; out.dof = .55; out.near = .2; out.blur = .35;
    // Stop down when looking into the sun
    const sun = c.sun(), into = sun.y > .02 ? Math.max(0, V.sub(out.pos).dot(sun)) : 0, ex = 1 - .24 * ramp(.78, 1, into); cut ? snap(this.ex, ex) : follow(this.ex, ex, 1.6, dt); out.expo = this.ex.x; out.cutMe = cut; return out;
  }
  done(o) { const t = this.c.truck; if (o.t > o.dur || o.blind > .7) return true; if (o.kind === 'stand' && (o.past > 34 || (t.v < 1.5 && o.t > 5))) return true; return o.S.min > 0 && t.v < o.S.min * .35 && o.t > 3; }
}
