// Smooth followers. Each uses the exact solution of a critically damped spring, so 30 and 144 frames a second look the same.
import * as THREE from 'three';
import { clamp, wrapAngle } from '../util.js';

export const spring = (x = 0) => ({ x, v: 0 });
// Move s.x towards `target`. w sets the speed: about 4 / w seconds to settle
export function follow(s, target, w, dt) {
  const d = s.x - target, c = s.v + w * d, e = Math.exp(-w * dt);
  s.x = target + (d + c * dt) * e; s.v = (s.v - w * c * dt) * e; return s.x;
}
export function followAngle(s, target, w, dt) { const t = s.x + wrapAngle(target - s.x); follow(s, t, w, dt); if (Math.abs(s.x) > 9) s.x = wrapAngle(s.x); return s.x; }
export function snap(s, x) { s.x = x; s.v = 0; return x; }
// Vertical field of view that suits the shape of the picture. Narrow screens get more, very wide ones less
export function fitFov(v, aspect, lo = 56, hi = 112) {
  const R = Math.PI / 180, h = 2 * Math.atan(Math.tan(v * R / 2) * aspect) / R;
  if (h < lo) return Math.min(92, 2 * Math.atan(Math.tan(lo * R / 2) / aspect) / R); if (h > hi) return 2 * Math.atan(Math.tan(hi * R / 2) / aspect) / R; return v;
}
// Field of view at which the picture has its true size: screen height and eye distance in the same unit
export const trueFov = (height, distance) => 2 * Math.atan(height / 2 / distance) * 180 / Math.PI;
export const ramp = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// Turns a camera part of the way back to level. Slow slopes of the road stay in the picture, rocking and rolling go
const N = new THREE.Vector3(), REF = new THREE.Vector3(), QS = new THREE.Quaternion(), Q = new THREE.Quaternion();
export class Leveller {
  constructor() { this.p = spring(); }
  apply(dt, t, q, amount) { follow(this.p, t.pitch, 3.2, dt); if (amount <= 0) return q; const f = Math.sin(this.p.x); REF.set(-Math.sin(t.yaw) * f, Math.cos(this.p.x), -Math.cos(t.yaw) * f); N.set(0, 1, 0).applyQuaternion(q); QS.setFromUnitVectors(N, REF); return q.premultiply(Q.identity().slerp(QS, amount)); }
}
