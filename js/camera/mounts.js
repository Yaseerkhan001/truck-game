// Cameras bolted to the truck: hood, roof, bumper, wheels, trailer, and the picture from straight above.
// Positions come from each truck's own spec and axle list, so every chassis gets its own set.
import * as THREE from 'three';
import { clamp, lerp } from '../util.js';
import { spring, follow, followAngle, snap, fitFov, ramp, Leveller } from './springs.js';

const PI = Math.PI, DEG = PI / 180, E = new THREE.Euler(0, 0, 0, 'YXZ'), Q = new THREE.Quaternion(), QP = new THREE.Quaternion(), S = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), M = new THREE.Matrix4();

// Shared looking around: a set angle that the player can turn, with a spring behind it
class Look {
  constructor(c) { this.c = c; this.yaw = this.pitch = 0; this.zoom = 1; this.sy = spring(); this.sp = spring(); this.sz = spring(1); this.qy = spring(); this.idle = 9; this.fresh = true; this.lim = [2.6, -1.2, .9]; }
  state() { return { yaw: this.yaw, pitch: this.pitch, zoom: this.zoom }; }
  enter(s) { if (s) { this.yaw = s.yaw; this.pitch = s.pitch; this.zoom = clamp(s.zoom, .3, 2.5); } this.fresh = true; }
  look(dx, dy) { this.idle = 0; this.yaw = clamp(this.yaw + dx, -this.lim[0], this.lim[0]); this.pitch = clamp(this.pitch + dy, this.lim[1], this.lim[2]); }
  wheel(n) { this.zoom = clamp(this.zoom * 1.09 ** n, .3, 2.5); }
  reset() { this.yaw = this.pitch = 0; this.zoom = 1; }
  ease(dt, k) {
    const P = this.c.prefs.all, f = this.fresh; this.fresh = false; this.idle += dt; if (P.lookAuto && !this.stay && !this.c.held() && this.idle > P.lookWait && this.c.truck.kmh > 3) { const e = Math.exp(-2 * P.lookSpeed * dt); this.yaw *= e; this.pitch *= e; }
    const q = k.back ? PI * .98 : k.left ? 1.25 : k.right ? -1.25 : 0; if (f) { snap(this.sy, this.yaw); snap(this.sp, this.pitch); snap(this.sz, this.zoom); snap(this.qy, q); } else { follow(this.sy, this.yaw, 26, dt); follow(this.sp, this.pitch, 26, dt); follow(this.sz, this.zoom, 11, dt); follow(this.qy, q, 10 * P.lookSpeed, dt); } return f;
  }
}

// Fixed to the cab or the chassis, looking ahead
export class FixedCamera extends Look {
  constructor(c, id, fov) { super(c); this.id = id; this.key = fov; this.level = new Leveller(); }
  update(dt, k, out) {
    this.ease(dt, k); const c = this.c, rig = c.rig(), m = rig.spec.mounts[this.id], P = c.prefs.all, node = m.cab ? rig.cab : rig.root, t = c.truck; node.matrixWorld.decompose(A, QP, S); out.pos.set(...m.at).applyMatrix4(node.matrixWorld);
    this.level.apply(dt, t, QP, P.calm ? .9 : Math.max(.25, P.horizon)); out.quat.copy(QP).multiply(Q.setFromEuler(E.set(m.pitch + this.sp.x, PI + this.sy.x + this.qy.x, 0)));
    out.fov = clamp(fitFov(c.prefs.truck(rig.id)[this.key], c.aspect()) * lerp(1, this.sz.x, .6) + (P.calm ? 0 : P.fovSpeed * 7 * ramp(20, 95, t.kmh)), 20, 95); out.near = .08; return out;
  }
}

// Next to one wheel. The camera rides with the body while the wheel turns, steers and moves on its suspension in front of it
export class WheelCamera extends Look {
  constructor(c) { super(c); this.id = 'wheel'; this.i = 0; this.lim = [1.35, -.5, .75]; this.stay = true; }
  state() { return { ...super.state(), i: this.i }; }
  enter(s) { super.enter(s); if (s?.i != null) this.i = s.i; }
  // Every wheel of the truck, then of the trailer: where it sits and what to call it
  list() {
    const c = this.c, rig = c.rig(), L = [], n = new Map(); for (const w of rig.wheels) { const a = w.userData.axle, z = a ? a.spec.z + (a.parent === rig.root ? 0 : 0) : w.position.z; L.push({ w, x: w.position.x, z, y: a ? a.position.y : w.position.y, steer: w.userData.steer, body: 'truck' }); }
    for (const w of L) n.set(w.z, 0); const zs = [...n.keys()].sort((a, b) => b - a), name = z => { const i = zs.indexOf(z), w = L.find(q => q.z === z); return w.steer && i === 0 ? 'Front' : zs.length === 2 ? 'Drive' : `Axle ${i + 1}`; }; for (const w of L) w.name = `${name(w.z)} wheel, ${w.x > 0 ? 'left' : 'right'}`;
    if (c.trailer()) c.trailerWheels().forEach(w => L.push({ w, x: w.position.x, z: w.position.z, y: w.position.y, body: 'trailer', name: `Trailer ${['first', 'second', 'third', 'fourth'][Math.max(0, c.truck.T.axles.indexOf(w.position.z))]} axle, ${w.position.x > 0 ? 'left' : 'right'}` })); return L.sort((a, b) => (a.body < b.body ? 1 : a.body > b.body ? -1 : b.z - a.z || a.x - b.x));
  }
  again() { this.i = (this.i + 1) % this.list().length; this.reset(); this.fresh = true; return this.list()[this.i].name; }
  get name() { const L = this.list(); return L[Math.min(this.i, L.length - 1)].name; }
  update(dt, k, out) {
    const f = this.ease(dt, k), c = this.c, L = this.list(), w = L[this.i = Math.min(this.i, L.length - 1)], node = w.body === 'truck' ? c.rig().root : c.trailerRoot(), s = Math.sign(w.x), fwd = w.body === 'truck' ? 1 : .8, a = (s > 0 ? 1 : -1) * (PI / 2 - .72 * fwd) + this.sy.x, d = (w.body === 'truck' ? 2.15 : 2.5) * this.sz.x, e = .02 - this.sp.x;
    B.set(w.x, .52, w.z); A.set(B.x + Math.sin(a) * Math.cos(e) * d, B.y + Math.sin(e) * d, B.z + Math.cos(a) * Math.cos(e) * d); A.applyMatrix4(node.matrixWorld); B.applyMatrix4(node.matrixWorld); const g = c.world.ground(A.x, A.z) + .16; if (A.y < g) A.y = g;
    c.collide.body(c); c.collide.settle(A, .14); out.pos.copy(A); out.quat.setFromRotationMatrix(M.lookAt(A, B, UP)); out.fov = clamp(fitFov(c.prefs.truck(c.rig().id).wheelFov, c.aspect(), 40), 20, 90); out.near = .06; out.dof = .55; out.focus = A.distanceTo(B); out.cutMe = f; return out;
  }
}

// Views for reversing, coupling and watching the load
export const VIEWS = {
  rear: { name: 'Reversing camera', trailer: 1, wide: 12 }, left: { name: 'Left side of the trailer', trailer: 1 }, right: { name: 'Right side of the trailer', trailer: 1 }, cargo: { name: 'Load', trailer: 1 }, fifth: { name: 'Fifth wheel' }, tail: { name: 'Rear of the truck', solo: 1, wide: 12 },
};
export function viewPlace(c, id, pos, quat, yaw = 0, pitch = 0) {
  const rig = c.rig(), S1 = rig.spec, T = c.trailerRoot(), put = (node, x, y, z, ry, rx) => { node.matrixWorld.decompose(pos, QP, S); pos.set(x, y, z).applyMatrix4(node.matrixWorld); quat.copy(QP).multiply(Q.setFromEuler(E.set(rx + pitch, ry + yaw, 0))); };
  const D = c.truck.T; if (id === 'rear') put(T, 0, Math.min(3.62, D.height - .28), D.back - .20, 0, -.72); else if (id === 'left' || id === 'right') { const s = id === 'left' ? 1 : -1; put(T, s * (D.halfWidth + .53), 2.75, D.front + .12, s * .10, -.20); } else if (id === 'cargo') put(T, 0, Math.max(D.height, 3.6) + 1.45, D.front + .77, 0, -.34);
  else if (id === 'tail') put(rig.root, 0, 1.5, (S1.tail ?? -1.1) + .3, 0, -.62); else { const z = S1.mounts.fifth; put(rig.root, z[0], z[1], z[2], z[3], z[4]); }
}
export class TrailerCamera extends Look {
  constructor(c) { super(c); this.id = 'trailer'; this.v = 'rear'; this.lim = [1.4, -.8, .8]; this.stay = true; }
  state() { return { ...super.state(), v: this.v }; }
  enter(s) { super.enter(s); if (s && VIEWS[s.v]) this.v = s.v; this.check(); }
  list() { const on = !!this.c.trailer(); return Object.keys(VIEWS).filter(k => VIEWS[k].trailer ? on : VIEWS[k].solo ? !on : true); }
  check() { const L = this.list(); if (!L.includes(this.v)) this.v = L[0]; }
  again() { const L = this.list(); this.v = L[(L.indexOf(this.v) + 1) % L.length]; this.reset(); this.fresh = true; return this.name; }
  get name() { return VIEWS[this.v].name; }
  update(dt, k, out) { const f = this.ease(dt, k); this.check(); viewPlace(this.c, this.v, out.pos, out.quat, this.sy.x + this.qy.x, this.sp.x); out.fov = clamp(fitFov(this.c.prefs.truck(this.c.rig().id).trailerFov + (VIEWS[this.v].wide ?? 0), this.c.aspect()) * lerp(1, this.sz.x, .6), 20, 100); out.near = .08; out.lines = this.v === 'rear' || this.v === 'tail' || this.v === 'fifth'; out.cutMe = f; return out; }
}

// Straight down with the truck's nose at the top. Roofs above the truck are cut away
export class TopCamera extends Look {
  constructor(c) { super(c); this.id = 'top'; this.cy = spring(); this.cx = spring(); this.cz = spring(); this.h = spring(30); this.near = spring(.3); this.lim = [PI, -.75, .001]; this.stay = true; }
  update(dt, k, out) {
    const f = this.ease(dt, k), c = this.c, t = c.truck, g = c.trailer(), [hx, hz] = t.hitch(), w = g ? 1 : 0, s = Math.sin(t.yaw), q = Math.cos(t.yaw), fx = t.x + s * (t.spec.wb + 1.5), fz = t.z + q * (t.spec.wb + 1.5), rx = g ? hx - Math.sin(t.tyaw) * -t.T.back : t.x - s, rz = g ? hz - Math.cos(t.tyaw) * -t.T.back : t.z - q, go = (S, v, r) => f ? snap(S, v) : follow(S, v, r, dt); const portrait = c.aspect() < 1, v = f ? 0 : t.v, lead = clamp(v * .3, -4, 5) + v * .25; // 2 / 8 of a second is how far this spring trails behind
    const x = go(this.cx, (fx + rx) / 2 + s * lead, 8), z = go(this.cz, (fz + rz) / 2 + q * lead, 8), yaw = f ? snap(this.cy, t.yaw) : followAngle(this.cy, t.yaw, 5, dt), fov = c.prefs.truck(c.rig().id).topFov, h = go(this.h, (w ? 28 + Math.max(0, -t.T.back - 9.6) * 1.4 : 18) * (portrait ? 1.25 : 1) * (1 + .4 * ramp(20, 80, t.kmh)), 3) * this.sz.x * Math.tan(21 * DEG) / Math.tan(fov * DEG / 2), a = yaw + this.sy.x + this.qy.x, tl = -this.sp.x, y = t.y + Math.cos(tl) * h;
    out.pos.set(x - Math.sin(a) * Math.sin(tl) * h, y, z - Math.cos(a) * Math.sin(tl) * h); out.quat.setFromEuler(E.set(-PI / 2 + tl, a + PI, 0)); const roof = c.collide.ceiling(t.x, t.y + 3.2, t.z), r2 = g ? Math.min(roof, c.collide.ceiling((hx + rx) / 2, t.y + 3.2, (hz + rz) / 2)) : roof, cut = r2 < y ? y - Math.min(r2, t.y + 5) + .35 : .3; go(this.near, cut, 9); out.near = clamp(this.near.x, .3, h - 4.4); out.fov = fov; out.lines = true; return out;
  }
}
