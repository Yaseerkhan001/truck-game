// A camera that flies anywhere on the map, whether or not the truck is moving.
import * as THREE from 'three';
import { clamp } from '../util.js';
import { spring, follow, fitFov } from './springs.js';

const E = new THREE.Euler(0, 0, 0, 'YXZ'), D = new THREE.Vector3();
export class FreeCamera {
  constructor(c) { this.c = c; this.id = 'free'; this.p = new THREE.Vector3(); this.v = new THREE.Vector3(); this.yaw = this.pitch = 0; this.sy = spring(); this.sp = spring(); this.speed = 12; this.zoom = 1; this.sz = spring(1); }
  // Starts where the last camera was
  enter(s, from) { if (from) { this.p.copy(from.pos); D.set(0, 0, -1).applyQuaternion(from.quat); this.yaw = Math.atan2(D.x, D.z); this.pitch = Math.asin(clamp(D.y, -.99, .99)); } this.sy.x = this.yaw; this.sp.x = this.pitch; this.v.set(0, 0, 0); this.c.collide.settle(this.p, .4); }
  look(dx, dy) { this.yaw += dx; this.pitch = clamp(this.pitch + dy, -1.5, 1.5); }
  wheel(n) { this.speed = clamp(this.speed * 1.2 ** -n, 1.5, 120); return this.speed; }
  reset() { const t = this.c.truck; this.yaw = t.yaw + .5; this.pitch = -.15; this.p.set(t.x - Math.sin(this.yaw) * 14, t.y + 4, t.z - Math.cos(this.yaw) * 14); this.v.set(0, 0, 0); }
  update(dt, k, out) {
    const m = k.move ?? [0, 0, 0], s = this.speed * (k.fast ? 3 : 1); follow(this.sy, this.yaw, 22, dt); follow(this.sp, this.pitch, 22, dt); const sy = Math.sin(this.sy.x), cy = Math.cos(this.sy.x), cp = Math.cos(this.sp.x), sp = Math.sin(this.sp.x);
    D.set(sy * cp * m[0] + cy * m[1], sp * m[0] + m[2], cy * cp * m[0] - sy * m[1]).multiplyScalar(s); const e = 1 - Math.exp(-6 * dt); this.v.lerp(D, e);
    // Short steps, so that it cannot jump through a wall
    const n = Math.max(1, Math.ceil(this.v.length() * dt / .35)); for (let i = 0; i < n; i++) { this.p.addScaledVector(this.v, dt / n); if (this.c.collide.settle(this.p, .4)) this.v.multiplyScalar(.8); } this.p.x = clamp(this.p.x, -1980, 1980); this.p.z = clamp(this.p.z, -1980, 1980); this.p.y = Math.min(this.p.y, 700);
    out.pos.copy(this.p); out.quat.setFromEuler(E.set(this.sp.x, this.sy.x + Math.PI, 0)); out.fov = fitFov(this.c.prefs.truck(this.c.rig().id).freeFov, this.c.aspect(), 50); out.near = .15; return out;
  }
}
