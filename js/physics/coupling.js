// Dropping and picking up the trailer. A dropped trailer stands on its landing legs as a solid object in the world.
// Two ways to do it. Assisted: one key, the steps run by themselves while you stand still. Manual: every step is one press.
// Order: back under, jaws lock, connect air and light cables, raise the legs. The other way round to park it.
import { clamp, wrap } from './maths.js';
import { SURFACES } from './surfaces.js';

export const STEPS = { legsDown: ['Lowering the landing legs', 2.6], linesOff: ['Taking off the air and light cables', 1.4], open: ['Opening the fifth wheel lock', .7], linesOn: ['Connecting the air and light cables', 1.6], legsUp: ['Raising the landing legs', 2.6] };
const UNDO = ['legsDown', 'linesOff', 'open'], DO = ['linesOn', 'legsUp'];
const SAY = { far: 'Line the fifth wheel up with the kingpin first', fast: 'Too fast to couple', high: 'The kingpin is too high for the fifth wheel here. Try flatter ground', low: 'The fifth wheel is too high here. Try flatter ground', angle: 'The angle to the trailer is too big', moving: 'Stand still first', park: 'Set the parking brake first', ground: 'The ground is too uneven for the landing legs', soft: 'The ground is too soft for the landing legs', none: 'There is no trailer here', load: 'Finish loading first' };
export class Coupling {
  // on: { note(text, bad), sound(kind) }. manual(): true when the driver does every step
  constructor(truck, world, on) { this.t = truck; this.w = world; this.on = on; this.solids = []; this.p = null; this.queue = []; this.k = 0; this.manual = () => false; }
  get dropped() { return this.p; }
  get busy() { return this.queue[0] ?? null; }
  say(e) { return SAY[e] ?? e; }
  // The one key. Starts, or in manual mode does the next step. Returns '' or the reason it cannot
  press() {
    const t = this.t, H = t.hook; if (this.queue.length) return 'busy'; const still = Math.abs(t.v) < .15; if (this.undo && t.trailerOn) { if (!still) return 'moving'; if (this.next()) return ''; } if (t.trailerOn) {
      if (!H.air || H.legs > .05 && !this.undo) { if (!still) return 'moving'; this.queue = this.manual() ? [H.air ? 'legsUp' : 'linesOn'] : H.air ? ['legsUp'] : [...DO]; this.k = 0; return ''; }
      if (!still) return 'moving'; if (!t.park) { if (this.manual()) return 'park'; t.park = true; } const g = this.footing(); if (g) return g; this.undo = true; this.queue = this.manual() ? ['legsDown'] : [...UNDO]; this.k = 0; return ''; }
    return this.attach();
  }
  // In manual mode the parking steps go on from where they are
  next() { const H = this.t.hook; if (!this.undo || !this.manual()) return false; this.queue = [H.legs < .95 ? 'legsDown' : H.air ? 'linesOff' : 'open']; this.k = 0; return true; }
  footing() { const t = this.t, T = t.T, B = t.dyn.B, s = Math.sin(B.yaw), c = Math.cos(B.yaw), z = T.legs - B.cg, out = { surf: { ...SURFACES.asphalt } }, h = l => { this.w.surface(B.x + s * z + c * l, B.z + c * z - s * l, out); return out.gy; }, a = h(.6), soft = out.loose && /mud|snow|sand/i.test(out.surf?.name ?? ''), b = h(-.6); if (soft) return 'soft'; const top = t.b.ty + T.legs * Math.sin(t.b.tpitch); return Math.abs(a - b) > .22 || Math.abs((a + b) / 2 - top) > .30 ? 'ground' : ''; }
  detach() {
    const t = this.t; if (!t.trailerOn) return 'none'; if (Math.abs(t.v) > .15) return 'moving'; const T = t.T, B = t.dyn.B, b = t.b, n = t.c.axles.length, s = Math.sin(B.yaw), c = Math.cos(B.yaw), p = { x: B.x + s * B.hh, z: B.z + c * B.hh, y: b.ty, yaw: B.yaw, pitch: b.tpitch, roll: b.troll, travel: b.ttravel.map(q => [...q]), ang: t.dyn.w.slice(2 * n).map(w => w.ang), Y: B.Y, T };
    this.stand(p); this.open = true; this.queue.length = 0; this.undo = false; Object.assign(t.hook, { air: false, cable: false, legs: 1 }); t.trailerOn = false; t.cruise = 0; t.load_(); t.a.tyaw = t.b.tyaw = B.yaw; this.on.sound('air'); return '';
  }
  // The parked trailer as something solid
  stand(p) {
    const T = p.T, s = Math.sin(p.yaw), c = Math.cos(p.yaw); this.p = this.t.dropped = p; const HALF = T.halfWidth, box = (z0, z1, o) => { const m = (z0 + z1) / 2, q = { box: { x: p.x + s * m, z: p.z + c * m, c, s, hw: HALF, hd: (z1 - z0) / 2, y1: p.y + T.height - .3, name: 'trailer', r: 6, ...o } }; this.w.put(q.box.x, q.box.z, Math.hypot(HALF, (z1 - z0) / 2), q); this.solids.push(q); }; box(T.legs, T.front, { nose: true, y0: p.y + 1.12 }); box(T.back, T.legs);
  }
  // Kingpin measured from the jaws: ahead, left, up and angle
  gap() { const t = this.t, p = this.p; if (!p) return null; const A = t.dyn.A, jx = A.x + Math.sin(A.yaw) * A.hh, jz = A.z + Math.cos(A.yaw) * A.hh, dx = p.x - jx, dz = p.z - jz, s = Math.sin(A.yaw), c = Math.cos(A.yaw); return { ahead: dx * s + dz * c, left: dx * c - dz * s, up: p.y - (t.b.y + Math.sin(t.b.pitch) * t.spec.hitch), angle: wrap(p.yaw - A.yaw), dist: Math.hypot(dx, dz) }; }
  attach(force) {
    const t = this.t, p = this.p, g = this.gap(); if (!g) return 'none'; if (!force) { if (Math.abs(g.ahead) > .42 || Math.abs(g.left) > .26) return 'far'; if (Math.abs(g.angle) > 1.1) return 'angle'; if (g.up > .2) return 'high'; if (g.up < -.2) return 'low'; } if (Math.abs(t.v) > 1.6) return 'fast';
    this.clear(true); const v = [t.dyn.A.vx, t.dyn.A.vz, t.dyn.A.r]; t.trailerOn = true; t.load_(true); const B = t.dyn.B; B.yaw = p.yaw; B.x = p.x - Math.sin(p.yaw) * B.hh; B.z = p.z - Math.cos(p.yaw) * B.hh; Object.assign(B, { vx: 0, vz: 0, r: 0, vy: 0, vp: 0, vr: 0, pitch: 0, roll: 0, Hf: 0, Hl: 0, Mp: 0, Mr: 0 }); t.dyn.w.filter(w => w.trail).forEach((w, i) => { w.ang = p.ang[i] ?? 0; w.fresh = true; });
    t.dyn.settle(this.w); [t.dyn.A.vx, t.dyn.A.vz, t.dyn.A.r] = v; t.dyn.soft = .28; this.pull = 2; t.a.tyaw = t.b.tyaw = p.yaw; t.a.ty = t.b.ty = p.y; const hit = Math.abs(g.v ?? t.v); this.on.sound('lock', hit); Object.assign(t.hook, { air: false, cable: false, legs: 1 }); this.queue = this.manual() ? [] : [...DO]; this.k = 0; return '';
  }
  clear(keep) { for (const o of this.solids) this.w.remove(o); this.solids.length = 0; this.p = this.t.dropped = null; if (!keep) { this.t.trailerOn = true; this.t.dyn.soft = 0; this.queue.length = 0; this.undo = false; Object.assign(this.t.hook, { air: true, cable: true, legs: 0 }); } }
  // Every physics step: the running step moves on while the truck stands still, and jaws that meet the kingpin while reversing close by themselves
  step(dt) {
    if (this.pull > 0 && (this.pull -= dt) <= 0) this.t.dyn.soft = 0; const t = this.t; if (this.undo && t.trailerOn && Math.abs(t.v) > 1 && t.hook.air) { this.undo = false; this.queue.length = 0; } const H = t.hook, q = this.queue[0];
    if (q && Math.abs(t.v) < .25) { const T = STEPS[q][1], k0 = this.k; this.k += dt / T; if (q === 'legsDown') H.legs = Math.min(1, Math.max(H.legs, this.k)); if (q === 'legsUp') H.legs = Math.max(0, Math.min(H.legs, 1 - this.k)); if (q[0] === 'l' && k0 < .5 && this.k >= .5 && q.startsWith('lines')) { H.air = H.cable = q === 'linesOn'; this.on.sound('air'); } if (this.k >= 1) { this.queue.shift(); this.k = 0; if (q === 'open') { this.detach(); this.on.note('Trailer parked on its legs. Pull away slowly'); return; } if (!this.queue.length && q === 'legsUp') this.on.note('Trailer ready'); if (q === 'legsUp') this.undo = false; this.on.step?.(q); } }
    if (!this.p) return; const g = this.gap(), v = t.v; if (this.open) { if (g.dist > .7) this.open = false; return; } /* the released jaws stay open until the truck has pulled out */ if (v < -.02 && g.ahead > -.05 && g.ahead < .3 && Math.abs(g.left) < .2 && Math.abs(g.angle) < 1.1 && Math.abs(g.up) < .2) { if (!this.attach()) this.on.note('Fifth wheel locked'); }
  }
  // Line for the screen while a step runs, while something is still missing, or while backing up to the trailer
  hint(key) {
    const t = this.t, H = t.hook, q = this.queue[0]; if (q) return Math.abs(t.v) < .25 ? STEPS[q][0] : 'Stand still while the trailer is made ready'; if (t.trailerOn) { if (this.undo) return `Press ${key} to ${H.legs < .95 ? 'lower the legs' : H.air ? 'take off the cables' : 'open the lock'}`; if (!H.air) return `Trailer brakes are on. Press ${key} to connect the cables`; if (H.legs > .05) return `Press ${key} to raise the landing legs`; return ''; }
    const g = this.gap(); if (!g || g.dist > 14) return ''; if (Math.abs(g.ahead) < .42 && Math.abs(g.left) < .26) return `Press ${key} to couple the trailer`; const s = Math.abs(g.left) > .2 && g.dist < 8 ? `, ${Math.round(Math.abs(g.left) * 100)} cm to the ${g.left > 0 ? 'left' : 'right'}` : ''; return g.ahead < 0 ? `Reverse ${(-g.ahead).toFixed(1)} m under the trailer${s}` : 'Drive forward, then reverse under the trailer'; }
}
