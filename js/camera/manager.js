// Runs one camera at a time, remembers each camera's angle and zoom, and moves between them without touching the truck.
import * as THREE from 'three';
import { clamp, lerp, wrapAngle } from '../util.js';
import { CabinCamera } from './cabin.js';
import { ChaseCamera } from './chase.js';
import { FixedCamera, WheelCamera, TrailerCamera, TopCamera, viewPlace } from './mounts.js';
import { CinematicCamera } from './cinematic.js';
import { FreeCamera } from './free.js';
import { HeadMovement } from './head.js';
import { CameraCollision } from './collide.js';
import { fitFov } from './springs.js';
import { TRUCK } from './prefs.js';

// In the order of the number keys 1 to 9 and 0
export const MODES = { cabin: 'Driver’s seat', chase: 'Chase', hood: 'Hood', roof: 'Roof', bumper: 'Bumper', wheel: 'Wheels', trailer: 'Trailer and coupling', cinema: 'Cinematic', free: 'Free camera', top: 'Top-down' };
export const ORDER = Object.keys(MODES);
const blank = () => ({ pos: new THREE.Vector3(), quat: new THREE.Quaternion(), fov: 60, near: .3 }), UP = new THREE.Vector3(0, 1, 0), V = new THREE.Vector3(), Q = new THREE.Quaternion(), A = new THREE.Vector3(), P0 = new THREE.Vector3();

export class CameraManager {
  // o: { camera, truck, world, prefs, rig(), trailer(), trailerParts(), sun(), fade(x), note(text) }
  constructor(o) {
    this.camera = o.camera; this.truck = o.truck; this.world = o.world; this.prefs = o.prefs; this.o = o; this.rig = o.rig; this.sun = o.sun; this.head = new HeadMovement(); this.collide = new CameraCollision(o.world); this.a = 1; this.hold = false;
    this.cams = { cabin: new CabinCamera(this), chase: new ChaseCamera(this), hood: new FixedCamera(this, 'hood', 'hoodFov'), roof: new FixedCamera(this, 'roof', 'roofFov'), bumper: new FixedCamera(this, 'bumper', 'bumperFov'), wheel: new WheelCamera(this), trailer: new TrailerCamera(this), cinema: new CinematicCamera(this), free: new FreeCamera(this), top: new TopCamera(this) };
    this.id = this.shown = this.back = 'chase'; this.out = blank(); this.from = blank(); this.t = 1; this.way = ''; this.black = 0; this.cut = true;
  }
  get cam() { return this.cams[this.id]; }
  get inside() { return this.shown === 'cabin'; } // what is on the screen now, which during a fade is still the old camera
  get leaning() { return this.shown === 'cabin' && (this.out.lean ?? 0) > .55; }
  alpha() { return this.a; } aspect() { return this.camera.aspect; } held() { return this.hold; }
  trailer() { return this.o.trailer(); } trailerRoot() { return this.o.trailerParts().root; } trailerWheels() { return this.o.trailerParts().wheels; }
  // Angle from the driver's eye to the middle of the mirrors on one side
  mirrorYaw(side) { const C = this.rig().spec.cabin, m = C.mirrors?.[side] ?? [side * C.mirror[0], 0, C.mirror[2]]; this.cams.cabin.seatEye(A); return Math.abs(Math.atan2(m[0] - A.x, m[2] - A.z)) * .92; }

  // Pick a camera. Choosing the current one again goes to its next view. Returns a line for the screen
  set(id, now) {
    if (!this.cams[id]) return ''; if (this.prefs.all.cabOnly && id !== 'cabin') return 'Only the driver’s view is switched on in the settings';
    if (id === this.id) { const n = this.cam.again?.(); return !n ? '' : id === 'chase' ? TRUCK.chase.list.find(q => q[0] === n)[1] : n; }
    const P = this.prefs.all, was = this.id; this.keep(); if (was !== 'cinema') this.back = was; if (id !== 'cinema' && id !== 'free') this.prefs.cam = id; this.save(was);
    this.cam.leave?.(); this.id = id; this.cam.enter?.(this.prefs.recall(this.rig().id, id, this.cam.state?.() ?? {}), { pos: this.camera.position, quat: this.camera.quaternion });
    if (now || P.camInstant) { this.t = 1; this.way = ''; this.shown = id; this.cut = true; } else { this.t = 0; this.cam.update(0, {}, this.out); this.way = this.apart(was, id) || this.crosses() ? 'fade' : 'glide'; if (this.way === 'glide') this.shown = id; }
    const n = this.cam.name; return MODES[id] + (n && (id === 'trailer' || id === 'wheel') ? `: ${n}` : '');
  }
  next(d = 1) { const L = ORDER.filter(k => k !== 'free'), i = L.indexOf(this.id); return this.set(L[(i + d + L.length) % L.length]); }
  keep() { const s = this.cam.state?.(); if (s) this.prefs.keep(this.rig().id, this.id, s); }
  // Between inside and outside, or far apart, a short fade is kinder than flying through the bodywork
  apart(a, b) { return (a === 'cabin') !== (b === 'cabin') || a === 'cinema' || b === 'cinema' || a === 'free' || (b === 'free' && a === 'cabin'); }
  // Measured from the truck, so that the truck can drive on during the change
  save(was) { const t = this.truck; this.fix = was === 'free' || was === 'cinema'; const f = this.from; f.pos.copy(this.camera.position); f.quat.copy(this.camera.quaternion); f.fov = this.camera.fov; f.near = this.camera.near; if (!this.fix) { f.pos.sub(V.set(t.x, t.y, t.z)).applyAxisAngle(UP, -t.yaw); f.quat.premultiply(Q.setFromAxisAngle(UP, -t.yaw)); } }
  // Point at share u of the way round the truck from the old camera to the new one
  between(u, p) { const t = this.truck, f = this.from, z0 = t.spec.wb * .5, q = V.copy(this.out.pos).sub(A.set(t.x, t.y, t.z)).applyAxisAngle(UP, -t.yaw), r0 = Math.hypot(f.pos.x, f.pos.z - z0), r1 = Math.hypot(q.x, q.z - z0), a0 = Math.atan2(f.pos.x, f.pos.z - z0), a = a0 + wrapAngle(Math.atan2(q.x, q.z - z0) - a0) * u, r = lerp(r0, r1, u); return p.set(Math.sin(a) * r, lerp(f.pos.y, q.y, u), z0 + Math.cos(a) * r).applyAxisAngle(UP, t.yaw).add(A.set(t.x, t.y, t.z)); }
  crosses() { this.collide.body(this); let p = null; this.far = 0; for (let i = 0; i <= 12; i++) { const q = this.between(i / 12, P0); if (p) this.far += p.distanceTo(q); if (i > 1 && i < 11 && this.collide.inOwn(q, .15) > 0) return true; if (p && this.collide.cast(p, q, .1, false) < 1 && this.collide.what !== 'ground') return true; p = (this.pp ??= new THREE.Vector3()).copy(q); } return false; }
  look(dx, dy) { if (this.id === 'cinema') { this.o.note(this.set(this.back)); return; } this.cam.look?.(dx, dy); }
  wheel(n) { if (this.id === 'cinema') { this.o.note(this.set(this.back)); return; } const s = this.cam.wheel?.(n); if (this.id === 'free') this.o.note(`Free camera speed ${Math.round(s)} m/s`); }
  reset() { this.cam.reset?.(); }
  // After the truck was moved: no sliding from the old place
  snap() { this.cut = true; this.t = 1; this.way = ''; this.shown = this.id; for (const k in this.cams) if ('fresh' in this.cams[k]) this.cams[k].fresh = true; this.cams.cinema.o = null; if (this.id === 'free') this.set(this.back, true); this.head.reset(); }

  // k: { left, right, back, move, fast }. look: the player is turning the camera right now
  update(dt, k = {}, alpha = 1, look = false) {
    this.a = alpha; this.hold = look; const rig = this.rig(), P = this.prefs.all, o = this.out, c = this.camera, t = this.truck; if (P.cabOnly && this.id !== 'cabin') this.set('cabin', true); rig.root.updateMatrixWorld(true); if (this.trailer()) this.trailerRoot().updateMatrixWorld(true);
    Object.assign(o, { near: .3, dof: 0, focus: 10, range: 6.5, blur: 0, expo: 1, lines: false, lean: 0, cutMe: false }); this.cam.update(dt, k, o); if (o.cutMe) this.cut = true; this.black = 0; let done = true;
    if (this.way) {
      this.t += dt / Math.max(.05, this.way === 'fade' ? Math.min(P.camTime, .8) : P.camTime * Math.max(1, this.far / 22)); // a long way round takes longer
      if (this.t >= 1) { this.t = 1; this.way = ''; this.shown = this.id; }
      else if (this.way === 'fade') { this.black = 1 - Math.abs(this.t * 2 - 1); if (this.t < .5) { done = false; const f = this.from; c.position.copy(f.pos); c.quaternion.copy(f.quat); if (!this.fix) { Q.setFromAxisAngle(UP, t.yaw); c.position.applyQuaternion(Q).add(A.set(t.x, t.y, t.z)); c.quaternion.premultiply(Q); } c.fov = f.fov; c.near = f.near; } else if (this.shown !== this.id) { this.shown = this.id; this.cut = true; } this.black = clamp(this.black * 1.25, 0, 1); }
      else { done = false; const u = this.t * this.t * this.t * (this.t * (this.t * 6 - 15) + 10), f = this.from; this.between(u, c.position); c.quaternion.copy(Q.setFromAxisAngle(UP, t.yaw)).multiply(f.quat).slerp(o.quat, u); c.fov = lerp(f.fov, o.fov, u); c.near = Math.min(f.near, o.near); if (this.id !== 'top') this.collide.settle(c.position, .2); }
    }
    if (done) { c.position.copy(o.pos); c.quaternion.copy(o.quat); c.fov = o.fov; c.near = o.near; }
    this.o.fade(this.black); c.updateProjectionMatrix(); c.updateMatrixWorld(true); this.jumped = this.cut; this.cut = false; return o;
  }
  // The reversing picture uses the same places as camera 7
  rear(cam, aspect) { const id = this.trailer() ? 'rear' : 'tail'; viewPlace(this, id, cam.position, cam.quaternion); cam.fov = clamp(fitFov(80, aspect), 30, 95); cam.aspect = aspect; cam.near = .08; cam.far = 160; cam.updateProjectionMatrix(); cam.updateMatrixWorld(true); return id; }
}
