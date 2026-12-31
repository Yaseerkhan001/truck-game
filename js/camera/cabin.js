// The driver's seat. The eye sits where a seated driver's eyes are, hangs in the moving cab and turns about the neck.
import * as THREE from 'three';
import { clamp, lerp, wrapAngle } from '../util.js';
import { spring, follow, snap, fitFov, ramp, Leveller } from './springs.js';

const E = new THREE.Euler(0, 0, 0, 'YXZ'), QC = new THREE.Quaternion(), QA = new THREE.Quaternion(), QB = new THREE.Quaternion(), V = new THREE.Vector3(), W = new THREE.Vector3(), N = new THREE.Vector3();
const PI = Math.PI, DEG = PI / 180, NECK = [.08, .10]; // the eyes sit 8 cm above and 10 cm ahead of the point the head turns about

export class CabinCamera {
  constructor(c) { this.c = c; this.id = 'cabin'; this.inside = true; this.yaw = this.pitch = 0; this.sy = spring(); this.sp = spring(); this.qy = spring(); this.qp = spring(); this.zoom = 1; this.sz = spring(1); this.lean = 0; this.sl = spring(); this.side = -1; this.ly = this.lp = 0; this.idle = 9; this.level = new Leveller(); this.eye = new THREE.Vector3(); }
  enter() { snap(this.sy, this.yaw); snap(this.sp, this.pitch); this.lean = 0; snap(this.sl, 0); }
  leave() { this.lean = 0; snap(this.sl, 0); this.c.rig().window?.(-1, 0); this.c.rig().window?.(1, 0); }
  look(dx, dy) { this.idle = 0; if (this.lean) { this.ly = clamp(this.ly + dx, -1.5, 1.5); this.lp = clamp(this.lp + dy, -.9, .7); return; } this.yaw = clamp(this.yaw + dx, -2.75, 2.75); const far = ramp(1.6, 2.4, Math.abs(this.yaw)); this.pitch = clamp(this.pitch + dy, lerp(-1.15, -.75, far), lerp(.95, .6, far)); }
  wheel(n) { this.zoom = clamp(this.zoom * 1.1 ** n, .4, 1.25); }
  reset() { this.yaw = this.pitch = this.ly = this.lp = 0; this.zoom = 1; this.lean = 0; }
  // Out of the window on the side being looked at, or on the driver's side
  toggleLean() { const T = this.c.truck; if (this.lean) { this.lean = 0; return 'back'; } if (T.kmh > 20) return 'fast'; const w = this.c.rig().spec.cabin.window; if (!w) return 'none'; const y = this.sy.x + this.qy.x, own = Math.sign(this.c.rig().spec.cabin.eye[0]) || -1; this.side = Math.abs(y) > .6 && Math.sign(y) !== own ? -own : own; if (this.side !== own && T.kmh > 5) return 'fast'; this.lean = 1; this.ly = this.lp = 0; this.yaw = this.pitch = 0; return 'out'; }

  // Eye position in cab space for this driver's settings, before any movement
  seatEye(out) { const S = this.c.rig().spec.cabin, P = this.c.prefs.truck(this.c.rig().id), r = S.room, s = Math.sign(S.eye[0]) || -1; return out.set(clamp(S.eye[0] + P.eyeX, r.x[0], r.x[1]), clamp(S.eye[1] + P.seat + P.eyeY, r.y[0], r.y[1]), clamp(S.eye[2] + P.seatz + P.eyeZ, r.z[0], r.z[1])); }
  update(dt, k, out) {
    const c = this.c, t = c.truck, rig = c.rig(), S = rig.spec.cabin, P = c.prefs.all, T = c.prefs.truck(rig.id), own = Math.sign(S.eye[0]) || -1; this.idle += dt;
    // Quick looks: once towards the mirror, twice through the side window, X over the inner shoulder
    const L = c.mirrorYaw(1), R = c.mirrorYaw(-1); let gy = 0, gp = 0; if (k.back) { gy = -own * 152 * DEG; gp = -.03; } else if (k.left) gy = k.left > 1 ? (own > 0 ? 74 : 84) * DEG : L; else if (k.right) gy = k.right > 1 ? (own < 0 ? -74 : -84) * DEG : -R;
    if (this.lean) gy = 0; follow(this.qy, gy, 11 * P.lookSpeed, dt); follow(this.qp, gp, 11 * P.lookSpeed, dt);
    if (P.lookAuto && !c.held() && this.idle > P.lookWait && t.kmh > 3 && !this.lean) { const e = Math.exp(-2.4 * P.lookSpeed * dt); this.yaw *= e; this.pitch *= e; }
    follow(this.sy, this.yaw, 30, dt); follow(this.sp, this.pitch, 30, dt); follow(this.sz, this.zoom, 12, dt); if (this.lean && t.kmh > 25) this.lean = 0; follow(this.sl, this.lean, 5.5, dt); const q = clamp(this.sl.x, 0, 1);
    const yaw = clamp(this.sy.x + this.qy.x + (P.calm ? 0 : t.steer * .6 * P.lookTurn), -2.85, 2.85), pitch = (S.pitch + T.tilt * DEG) * Math.cos(Math.min(Math.abs(yaw), 1.2)) ** .5 + this.sp.x + this.qp.x, h = c.head.pose(c.alpha(), P);
    // Turn about the neck. Far to the side the whole upper body moves round the headrest
    this.seatEye(V); this.eye.copy(V); const cy = Math.cos(yaw), sy = Math.sin(yaw), cp = Math.cos(this.sp.x), sp = Math.sin(this.sp.x), up = NECK[0], fw = NECK[1], ahead = fw * cp - up * sp, far = ramp(.9, 2.5, Math.abs(yaw)), r = S.room;
    V.x += ahead * sy + Math.sign(yaw) * far * .17; V.y += -up + up * cp + fw * sp; V.z += -fw + ahead * cy + far * .05; V.x += h.x; V.y += h.y; V.z += h.z;
    V.x = clamp(V.x, r.x[0], r.x[1]); V.y = clamp(V.y, r.y[0], r.y[1]); V.z = clamp(V.z, r.z[0] - .05 * far, r.z[1]);
    QA.setFromEuler(E.set(pitch + h.nod, PI + yaw, h.roll));
    // Leaning out: glass down first, then head and shoulders through the opening, looking back along the truck
    if (q > .001) { const w = S.window, s = this.side, m = ramp(.12, 1, q); rig.window?.(s, ramp(0, .3, q)); W.set(s * (w.x + w.out), w.y, w.z); N.set(s * (w.x - .16), w.y, w.z); const a = (1 - m) * (1 - m), b = 2 * m * (1 - m), d = m * m; V.multiplyScalar(a).addScaledVector(N, b).addScaledVector(W, d); QB.setFromEuler(E.set(-.16 + this.lp, PI + s * (PI - .10) + this.ly, 0)); QA.slerp(QB, ramp(.05, .95, q)); } else { rig.window?.(-1, 0); rig.window?.(1, 0); }
    // Cab pose, with as much of its rocking taken out of the view as the player wants. The road's own slope stays in
    const cab = rig.cab; cab.matrixWorld.decompose(out.pos, QC, W); this.level.apply(dt, t, QC, P.calm ? Math.max(P.horizon, .85) : P.horizon);
    out.pos.copy(V.applyMatrix4(cab.matrixWorld)); out.pos.y += h.vib; out.quat.copy(QC).multiply(QA);
    const base = fitFov(T.fov || S.fov, c.aspect()), fast = P.calm ? 0 : P.fovSpeed * 6 * ramp(20, 95, t.kmh); out.fov = clamp((base + fast) * lerp(this.sz.x, 1, q * .4), 18, 95); out.near = q > .5 ? .08 : .05; out.lean = q; return out;
  }
}
