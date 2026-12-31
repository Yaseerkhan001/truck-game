// Driver's head and upper body as masses on springs and dampers, sitting in the moving cab.
// It is driven only by accelerations read from the physics, once per physics step, so it behaves the same at any frame rate.
// The cab's own suspension already moves the camera (the camera hangs in the cab), so only the movement relative to the seat is worked out here.
import { clamp, lerp } from '../util.js';

const TAU = Math.PI * 2, EYE = 1.62; // eyes above the cab mounts, metres
//               Hz   damping  limit in metres
const AXES = { z: [2.0, .55, .07], x: [1.85, .55, .05], y: [2.1, 1.35, .06], e: [1.45, .45, .006] };
const soft = (x, l) => l * Math.tanh(x / l);

export class HeadMovement {
  constructor() { this.a = {}; this.b = {}; this.v = {}; this.out = { x: 0, y: 0, z: 0, nod: 0, roll: 0, vib: 0 }; this.reset(); }
  reset() { for (const k in AXES) this.a[k] = this.b[k] = this.v[k] = 0; this.vib0 = this.vib1 = 0; this.last = null; this.peak = 0; }

  // t: the truck, straight after its physics step
  step(dt, t) {
    const A = t.dyn.A, q = t.sway, L = this.last, now = { x: A.x, z: A.z, vx: A.vx, vz: A.vz, r: A.r, vp: A.vp, cp: q.vp, ch: q.vh, steps: t.steps };
    this.last = now; if (!L || Math.hypot(now.x - L.x, now.z - L.z) > 2) { this.a = { ...this.b }; return; } // first step, or the truck was moved by the tow service
    const s = Math.sin(A.yaw), c = Math.cos(A.yaw), ax = (A.vx - L.vx) / dt, az = (A.vz - L.vz) / dt, lim = v => clamp(v, -60, 60);
    const nose = (A.vp - L.vp) / dt, cabNose = (q.vp - L.cp) / dt, turn = (A.r - L.r) / dt; // pitching and turning also throw the head about
    const fwd = lim(ax * s + az * c) - clamp(nose * EYE * .5 + cabNose * EYE * .4, -20, 20), left = lim(ax * c - az * s) + clamp(turn * 2.4, -20, 20), up = clamp(t.aZ + (q.vh - L.ch) / dt, -30, 30), w = t.eng.w * .5, shake = -(t.vib ?? 0) * w * w;
    this.a = { ...this.b }; this.vib0 = this.vib1; this.vib1 = t.vib ?? 0;
    this.axis('z', -fwd, dt); this.axis('x', -left, dt); this.axis('y', -up, dt); this.axis('e', -shake, dt); this.peak = Math.max(this.peak, Math.abs(this.b.z), Math.abs(this.b.x), Math.abs(this.b.y));
  }
  axis(k, a, dt) { const [hz, d, l] = AXES[k], w = TAU * hz, back = k === 'z' && this.b.z < 0 ? 1.9 : 1; // the backrest is firmer than the belt
    this.v[k] += dt * (-w * w * back * this.b[k] - 2 * d * w * this.v[k] + a); this.b[k] = clamp(this.b[k] + dt * this.v[k], -l * 2, l * 2); }

  // Offsets for drawing: metres to the left, up and forward, and radians of nod and roll. t blends the last two physics steps
  pose(t, P) {
    const o = this.out, calm = P.calm ? .3 : 1, on = P.headOn ? P.headAmt * calm : 0, at = k => soft(lerp(this.a[k], this.b[k], t), AXES[k][2]), z = at('z') * on * P.headBrake, x = at('x') * on * P.headTurn, vib = P.headOn && !P.calm ? P.headVib : 0;
    o.x = x; o.z = z; o.y = at('y') * on * (.5 + .5 * Math.min(P.headVib, 1)) + at('e') * vib; o.nod = -z * .55; o.roll = x * .5; o.vib = lerp(this.vib0, this.vib1, t) * (vib - 1); return o;
  }
}
