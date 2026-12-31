// Dropping and picking up the trailer. A dropped trailer stands on its landing legs as a solid object in the world.
// It couples again when the fifth wheel is backed under the kingpin; the thud comes from the two masses meeting.
import { clamp, wrap } from './maths.js';

const FRONT = .93, LEGS = -2.3, BACK = -9.6, HALF = 1.25;
export class Coupling {
  // on: { note(text, bad), sound(kind) }
  constructor(truck, world, on) { this.t = truck; this.w = world; this.on = on; this.solids = []; this.p = null; this.legs = 0; }
  get dropped() { return this.p; }
  detach() {
    const t = this.t; if (!t.trailerOn) return 'none'; if (Math.abs(t.v) > .15) return 'moving'; const B = t.dyn.B, b = t.b, n = t.c.axles.length, s = Math.sin(B.yaw), c = Math.cos(B.yaw), p = { x: B.x + s * B.hh, z: B.z + c * B.hh, y: b.ty, yaw: B.yaw, pitch: b.tpitch, roll: b.troll, travel: b.ttravel.map(q => [...q]), ang: t.dyn.w.slice(2 * n).map(w => w.ang), Y: B.Y };
    this.p = t.dropped = p; this.open = true; t.trailerOn = false; t.cruise = 0; t.load_(); t.a.tyaw = t.b.tyaw = B.yaw; const box = (z0, z1, o) => { const m = (z0 + z1) / 2, q = { box: { x: p.x + s * m, z: p.z + c * m, c, s, hw: HALF, hd: (z1 - z0) / 2, y1: p.y + 3.6, name: 'trailer', r: 6, ...o } }; this.w.put(q.box.x, q.box.z, Math.hypot(HALF, (z1 - z0) / 2), q); this.solids.push(q); }; box(LEGS, FRONT, { nose: true, y0: p.y + 1.12 }); box(BACK, LEGS); this.on.sound('air'); return '';
  }
  // Kingpin measured from the jaws: ahead, left and angle
  gap() { const t = this.t, p = this.p; if (!p) return null; const A = t.dyn.A, jx = A.x + Math.sin(A.yaw) * A.hh, jz = A.z + Math.cos(A.yaw) * A.hh, dx = p.x - jx, dz = p.z - jz, s = Math.sin(A.yaw), c = Math.cos(A.yaw); return { ahead: dx * s + dz * c, left: dx * c - dz * s, angle: wrap(p.yaw - A.yaw), dist: Math.hypot(dx, dz) }; }
  attach(force) {
    const t = this.t, p = this.p, g = this.gap(); if (!g) return 'none'; if (!force && (Math.abs(g.ahead) > .42 || Math.abs(g.left) > .26 || Math.abs(g.angle) > 1.1)) return 'far'; if (Math.abs(t.v) > 1.6) return 'fast';
    this.clear(true); const v = [t.dyn.A.vx, t.dyn.A.vz, t.dyn.A.r]; t.trailerOn = true; t.load_(true); const B = t.dyn.B; B.yaw = p.yaw; B.x = p.x - Math.sin(p.yaw) * B.hh; B.z = p.z - Math.cos(p.yaw) * B.hh; Object.assign(B, { vx: 0, vz: 0, r: 0, vy: 0, vp: 0, vr: 0, pitch: 0, roll: 0, Hf: 0, Hl: 0, Mp: 0, Mr: 0 }); t.dyn.w.filter(w => w.trail).forEach((w, i) => { w.ang = p.ang[i] ?? 0; w.fresh = true; });
    t.dyn.settle(this.w); [t.dyn.A.vx, t.dyn.A.vz, t.dyn.A.r] = v; t.dyn.soft = .28; this.pull = 2; t.a.tyaw = t.b.tyaw = p.yaw; t.a.ty = t.b.ty = p.y; const hit = Math.abs(g.v ?? t.v); this.on.sound('lock', hit); return '';
  }
  clear(keep) { for (const o of this.solids) this.w.remove(o); this.solids.length = 0; this.p = this.t.dropped = null; if (!keep) { this.t.trailerOn = true; this.t.dyn.soft = 0; } }
  // Every physics step: jaws that meet the kingpin while reversing close by themselves
  step(dt) { if (this.pull > 0 && (this.pull -= dt) <= 0) this.t.dyn.soft = 0; if (!this.p) return; const g = this.gap(), v = this.t.v; if (this.open) { if (g.dist > .7) this.open = false; return; } /* the released jaws stay open until the truck has pulled out */ if (v < -.02 && g.ahead > -.05 && g.ahead < .3 && Math.abs(g.left) < .2 && Math.abs(g.angle) < 1.1) { if (!this.attach()) this.on.note('Trailer coupled'); } }
  // Line for the screen while backing up to the trailer
  hint(key) { const g = this.gap(); if (!g || g.dist > 14) return ''; if (Math.abs(g.ahead) < .42 && Math.abs(g.left) < .26) return `Press ${key} to couple the trailer`; const s = Math.abs(g.left) > .2 && g.dist < 8 ? `, ${Math.round(Math.abs(g.left) * 100)} cm to the ${g.left > 0 ? 'left' : 'right'}` : ''; return g.ahead < 0 ? `Reverse ${(-g.ahead).toFixed(1)} m under the trailer${s}` : 'Drive forward, then reverse under the trailer'; }
}
