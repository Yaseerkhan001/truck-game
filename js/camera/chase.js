// Camera behind and above the truck, on a boom that swings, stretches and lifts like a sprung arm.
import * as THREE from 'three';
import { clamp, lerp, wrapAngle } from '../util.js';
import { spring, follow, followAngle, snap, fitFov, ramp } from './springs.js';

// How much the view follows the trailer and not the cab, while the two are nearly in line and when the cab has turned far; how tightly it follows;
// seconds it is late when the cab moves sideways; metres that it looks ahead into the turn. So the cab is seen to turn first, and the trailer after it
export const FOLD = [.82, .6, 4.6, .4, 7];
const SWING = [.12, .24, .36], DEG = Math.PI / 180, A = new THREE.Vector3(), B = new THREE.Vector3(), C = new THREE.Vector3(), D = new THREE.Vector3(), LOOK = new THREE.Vector3(), M = new THREE.Matrix4(), UP = new THREE.Vector3(0, 1, 0);
// Distance and height angle without and with a trailer, turn from straight behind, and whether it aims at the middle of everything.
// With a trailer the camera stands high enough to see the cab over the load
export const CHASE = {
  close: { d: [8.2, 15], el: [13, 26], az: 0, mid: 0 }, standard: { d: [11.2, 18.5], el: [12, 24], az: 0, mid: 0 }, extended: { d: [16, 25], el: [13, 20], az: 0, mid: 0 },
  full: { d: [13, 21], el: [12, 13], az: 40, mid: 1 }, high: { d: [13, 20], el: [36, 34], az: 0, mid: 0 }, side: { d: [9, 9.5], el: [-3, -3], az: -125, mid: 0, near: 1 },
};

// The arm between the truck and an outside camera. Shortens, lifts or steps aside before the camera would touch something
export class Boom {
  constructor(c) { this.c = c; this.len = spring(); this.lift = spring(); this.px = spring(); this.py = spring(); this.pz = spring(); this.what = ''; }
  dir(az, el, d, o) { const k = Math.cos(el) * d; return o.set(Math.sin(az) * k, Math.sin(el) * d, Math.cos(az) * k); }
  // P: point on the truck. az, el, d: where the camera would like to be. Writes the camera position to `out`
  place(dt, P, az, el, d, out, snapTo) {
    const X = this.c.collide, t = this.c.truck; X.body(this.c); const swing = snapTo || !(dt > 0) ? 0 : clamp(wrapAngle(az - (this.az0 ?? az)) / dt, -3, 3); this.az0 = az; const v = t.v, f = t.kmh > 8 ? .32 : 0, sx = Math.sin(t.yaw) * v * f, sz = Math.cos(t.yaw) * v * f;
    // Room along the arm at a height angle: now, a moment ahead on the road, and where a turning arm will be, measured with a generous ball
    const room = e => { this.dir(az, e, d, D); B.copy(P).add(D); let u = X.cast(P, B, .7), w = X.what; if (f) { A.set(P.x + sx, P.y, P.z + sz); C.copy(A).add(D); const q = X.cast(A, C, .7); if (q < u) { u = q; w = X.what; } } if (Math.abs(swing) > .1) for (const q of SWING) { this.dir(az + swing * q, e, d, C).add(P); const r = X.cast(P, C, .7); if (r < u) { u = r; w = X.what; } } return [u * d, X.exit(P, B, .45) * d, w]; };
    // Roofs over the road: a second before one comes between, the camera goes down and looks under it
    const soon = e => { if (!f) return d; this.dir(az, e, d, D); A.set(P.x + sx * 3, P.y, P.z + sz * 3); C.copy(A).add(D); return X.cast(A, C, .7) * d; };
    let [free, out0, what] = room(el), lift = 0, far = Math.min(free, soon(el)); if (far < d - 1.5) for (const q of [-7, -14]) { const e = el + q * DEG; if (e < 7 * DEG) break; const m = Math.min(room(e)[0], soon(e)); if (m > far + 2) { far = m; lift = q * DEG; } }
    if (!lift && free < Math.min(d, out0 + .4)) { let best = free - out0; for (const e of [8, 16, 26, 38, 52, 68]) { if (el + e * DEG > 82 * DEG) break; const [a, b] = room(el + e * DEG); if (a - b > best + .15) { best = a - b; lift = e * DEG; } if (best > .4) break; } }
    snapTo ? snap(this.lift, lift) : follow(this.lift, lift, lift < 0 || lift > Math.max(0, this.lift.x) ? 4.5 : 1.8, dt); const e = el + this.lift.x; [free, out0, what] = room(e); this.what = free < d - .05 ? what : '';
    // Shorten quickly, lengthen slowly. A smaller ball gives the limit that must never be passed
    const want = clamp(d, Math.min(out0 + .2, free), Math.max(free, .6)); snapTo ? snap(this.len, want) : follow(this.len, want, want < this.len.x ? 12 : 2.4, dt); this.dir(az, e, d, D); B.copy(P).add(D); const hard = Math.max(.5, X.cast(P, B, .3) * d); if (this.len.x > hard) { this.len.x = hard; this.len.v = Math.min(0, this.len.v); }
    out.copy(P).addScaledVector(D, this.len.x / d);
    // Poles, crowns, vehicles and rising ground push the camera aside, eased so that it glides round them
    C.copy(out); X.settle(C, .75, true); const k = snapTo ? 1e4 : 7; follow(this.px, C.x - out.x, k, dt); follow(this.py, C.y - out.y, k, dt); follow(this.pz, C.z - out.z, k, dt); out.x += this.px.x; out.y += this.py.x; out.z += this.pz.x; X.settle(out, .3, true); return out;
  }
}

export class ChaseCamera {
  constructor(c) { this.c = c; this.id = 'chase'; this.boom = new Boom(c); this.cy = spring(); this.az = this.el = 0; this.zoom = 1; this.sa = spring(); this.se = spring(); this.d = spring(18); this.base = spring(); this.pre = spring(); this.mid = spring(); this.rv = spring(); this.lag = spring(); this.y = spring(); this.slope = spring(); this.long = spring(1); this.side = spring(); this.sf = spring(54); this.idle = 9; this.fresh = true; }
  state() { return { az: this.az, el: this.el, zoom: this.zoom }; }
  enter(s) { if (s && !this.c.prefs.all.chaseAuto) { this.az = s.az; this.el = s.el; } if (s) this.zoom = clamp(s.zoom, .25, 2.4); this.fresh = true; }
  look(dx, dy) { this.idle = 0; this.az = wrapAngle(this.az + dx); this.el = clamp(this.el - dy, -30 * DEG, 78 * DEG); }
  wheel(n) { this.zoom = clamp(this.zoom * 1.09 ** n, .25, 2.4); }
  reset() { this.az = this.el = 0; this.zoom = 1; }
  again() { const T = this.c.prefs.truck(this.c.rig().id), k = Object.keys(CHASE); T.chase = k[(k.indexOf(T.chase) + 1) % k.length]; this.az = this.el = 0; return T.chase; }
  get close() { return CHASE[this.c.prefs.truck(this.c.rig().id).chase].near === 1; }
  update(dt, k, out) {
    const c = this.c, t = c.truck, P = c.prefs.all, T = c.prefs.truck(c.rig().id), Z = CHASE[T.chase], snp = this.fresh; this.fresh = false; this.idle += dt; const go = (s, v, w) => snp ? snap(s, v) : follow(s, v, w, dt), st = P.chaseStiff;
    if (P.chaseAuto && !c.held() && this.idle > P.lookWait && t.kmh > 6) { const e = Math.exp(-1.7 * P.lookSpeed * dt); this.az *= e; this.el *= e; }
    const long = go(this.long, t.trailerOn ? 1 : 0, 2), rv = go(this.rv, P.chaseRev && (t.gear < 0 || t.v < -.4) ? 1 : 0, 2.2), art = wrapAngle(t.tyaw - t.yaw) * (t.trailerOn ? 1 : 0), back = t.yaw + art * lerp(lerp(FOLD[0], FOLD[1], ramp(.25, .9, Math.abs(art))), .95, rv);
    snp ? snap(this.cy, back) : followAngle(this.cy, back, FOLD[2] * st, dt); const quick = (k.left ? 1.2 : 0) - (k.right ? 1.2 : 0) + (k.back ? Math.PI : 0), az = this.turn(dt, this.az + quick, snp), el = go(this.se, this.el, 16);
    const fast = P.chaseSpeed ? ramp(25, 90, t.kmh) : 0, dist = go(this.d, lerp(Z.d[0], Z.d[1] + (Z.near ? 0 : Math.max(0, -t.T.back - 9.6)), long) * T.chaseDist, 3) * this.stretch(dt, snp) * (1 + .11 * fast + .08 * rv) + go(this.lag, clamp(t.accel * .22, -.9, .7), 4 * st), mid = go(this.mid, Z.mid, 3), pre = this.preset(dt, Z.az * DEG, snp), base = go(this.base, (lerp(Z.el[0], Z.el[1], long) + T.chaseEl) * DEG, 3);
    // Point on the truck that the arm hangs from: just behind the cab, or the middle of truck and trailer
    const cy = this.cy.x, s = Math.sin(cy), q = Math.cos(cy), q0 = q, b = 1.5 + 3.5 * rv * long, [hx, hz] = t.hitch(), wb = t.spec.wb, y = go(this.y, t.y, 7), sl = go(this.slope, t.pitch, 2.4);
    const fx = t.x + Math.sin(t.yaw) * (wb + 1.4), fz = t.z + Math.cos(t.yaw) * (wb + 1.4), rx = lerp(t.x - Math.sin(t.yaw), hx - Math.sin(t.tyaw) * -t.T.back, long), rz = lerp(t.z - Math.cos(t.yaw), hz - Math.cos(t.tyaw) * -t.T.back, long); A.set(lerp(t.x - s * b, (fx + rx) / 2, mid), 0, lerp(t.z - q * b, (fz + rz) / 2, mid)); A.y = y + 2.5; { const q = go(this.side, mid > .5 ? 0 : -clamp((t.dyn.A.vx * q0 - t.dyn.A.vz * s) * FOLD[3], -1, 1), 6); A.x += q0 * q; A.z -= s * q; }
    const a = cy + Math.PI + pre + az, e = clamp(base + el + rv * 13 * DEG, -20 * DEG, 80 * DEG), tilt = Math.asin(clamp(Math.sin(sl) * Math.cos(pre + az) * .75, -.4, .4)); const P0 = this.P0 ??= new THREE.Vector3(); P0.copy(A); P0.y += clamp(T.chaseH, -1.6, 4); this.boom.place(dt, P0, a, e - tilt, Math.max(2.5, dist), out.pos, snp);
    const see = (1 - mid) * Math.max(0, Math.cos(pre + az)), ah = 3 * see, into = FOLD[4] * see * long * (1 - rv); LOOK.set(A.x + s * ah + (Math.sin(t.yaw) - s) * into, A.y + .1 + T.chaseH * .35, A.z + q * ah + (Math.cos(t.yaw) - q) * into); out.quat.setFromRotationMatrix(M.lookAt(out.pos, LOOK, UP));
    out.fov = clamp(fitFov(T.chaseFov, c.aspect(), 46, 104) + (P.calm ? 0 : P.fovSpeed * 7 * ramp(20, 95, t.kmh)), 20, 92); out.near = this.boom.len.x < 9 ? .1 : .3; if (this.close) { out.dof = 1; out.focus = Math.hypot(out.pos.x - t.x - Math.sin(t.yaw) * 1.8, out.pos.y - t.y - 1.5, out.pos.z - t.z - Math.cos(t.yaw) * 1.8); } return out;
  }
  turn(dt, v, snp) { return snp ? snap(this.sa, v) : followAngle(this.sa, v, 14, dt); }
  preset(dt, v, snp) { return snp ? snap(this.pre, v) : followAngle(this.pre, v, 3, dt); }
  stretch(dt, snp) { this.sz ??= spring(1); return snp ? snap(this.sz, this.zoom) : follow(this.sz, this.zoom, 10, dt); }
}
