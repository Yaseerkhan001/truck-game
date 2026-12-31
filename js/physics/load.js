// The load on the trailer as a moving mass: liquid that surges, goods that slide when they are badly tied, and cold goods that warm up.
// It adds forces to the trailer body. The weight itself is already part of the trailer, so only the shift is added here.
import { G0, clamp, ease } from './maths.js';

export class Freight {
  constructor() { this.item = null; this.reset(); }
  reset() { this.x = this.y = this.vx = this.vy = this.sx = this.sy = this.wx = this.wy = 0; this.f = { Fl: 0, Ff: 0, Mr: 0, Mp: 0 }; this.tight = 1; this.knock = 0; this.hurt = 0; this.warm = 0; this.unit = true; }
  // T: trailer entry, item: goods entry or null, kg: weight, tight: 0 to 1 how well it is tied, hold: strength of the fixing
  set(T, item, kg, hold = .6) {
    const c = T.tank && (item?.liquid || !item) ? T.tank : null; this.T = T; this.item = item; this.kg = kg; this.hold = hold; this.liquid = !!c; this.want = item?.temp; this.temp ??= item?.temp ?? 25;
    if (c && kg > 200) { const f = this.fill = clamp(kg / (c.litres * c.density), 0, 1.05), free = Math.max(0, 1 - f), L = (T.front - T.back) * .9 / c.cells, h = Math.max(.15, 2 * c.r * f); // share that moves and how fast it swings, from the free surface left in the tank
      this.ml = kg * clamp(1.15 * Math.sqrt(free) * (1 - .25 * f), 0, .85); this.wl = Math.sqrt(G0 / c.r * (1.05 + .75 * f)); this.wf = Math.sqrt(Math.PI * G0 / L * Math.tanh(Math.PI * h / L)); this.z = c.baffle; this.ly = c.r * .62 * Math.min(1, 2.2 * free); this.lx = L * .24 * Math.min(1, 2.2 * free); } else { this.ml = 0; this.fill = 0; }
  }
  // B: trailer body from the solver. Gives the extra side force, push, roll and pitch moments
  step(dt, B, outside, on = true) {
    const F = this.f, al = clamp(B.al ?? 0, -12, 12), af = clamp(B.af ?? 0, -12, 12), g = G0; if (!this.kg || !on) { F.Fl = F.Ff = F.Mr = F.Mp = 0; return F; } this.al = ease(this.al ?? al, al, 40, dt); this.af = ease(this.af ?? af, af, 40, dt); let ax = 0, ay = 0, m = 0; const tilt = g * Math.sin(B.roll ?? 0), nose = g * Math.sin(B.pitch ?? 0);
    if (this.ml > 0) { m = this.ml; const go = (p, v, w, lim, a) => { let k = a - w * w * this[p] - 2 * this.z * w * this[v]; this[v] += k * dt; this[p] += this[v] * dt; if (Math.abs(this[p]) > lim) { const s = Math.sign(this[p]); this[p] = lim * s; if (this[v] * s > 0) { k -= this[v] * 1.25 / dt * .2; this[v] *= -.25; } } return clamp(k, -9, 9); };
      ay = go('y', 'vy', this.wl, this.ly, -this.al + tilt); ax = go('x', 'vx', this.wf, this.lx, -this.af - nose); }
    else { // dry goods stay put until the push beats friction plus the straps, then slide until something stops them
      m = this.kg; const mu = this.item?.mu ?? .45, h = (mu + this.hold * this.tight) * g, py = -this.al + tilt, px = -this.af - nose, a = Math.hypot(px, py), moving = Math.hypot(this.wx, this.wy) > .01; if (a > h || moving) { const k = moving ? Math.max(0, h * .8) : h, s = Math.hypot(this.wx, this.wy) || 1, dx = px - (moving ? k * this.wx / s : k * px / a), dy = py - (moving ? k * this.wy / s : k * py / a); const ox = this.wx, oy = this.wy; this.wx += dx * dt; this.wy += dy * dt; if (moving && this.wx * ox + this.wy * oy <= 0 && a < h) this.wx = this.wy = 0; this.sx += this.wx * dt; this.sy += this.wy * dt; const hit = (p, v, L) => { if (Math.abs(this[p]) > L) { const q = Math.abs(this[v]); this[p] = L * Math.sign(this[p]); if (q > .15) { this.knock = Math.max(this.knock, q); this.hurt += q * q * .03; } this[v] = 0; } }; hit('sx', 'wx', .55); hit('sy', 'wy', .30); this.tight = Math.max(0, this.tight - dt * .25); } }
    F.Fl = ease(F.Fl, -m * ay, 14, dt); F.Ff = ease(F.Ff, -m * ax, 14, dt); const y = this.y * (this.ml > 0 ? 1 : 0) + this.sy, x = this.x * (this.ml > 0 ? 1 : 0) + this.sx; F.Mr = -m * g * y - F.Fl * .25; F.Mp = -m * g * x + F.Ff * .25; this.knock = Math.max(0, this.knock - dt * 2);
    if (this.want != null && this.T.cold) { const aim = this.unit ? this.want : outside, r = this.unit ? 1 / 240 : 1 / 2400; this.temp += (aim - this.temp) * r * dt; const off = Math.abs(this.temp - this.want); if (off > 3) this.warm = Math.min(1, this.warm + (off - 3) * dt * 6e-5); }
    return F;
  }
  get shifted() { return Math.hypot(this.sx, this.sy); }
}
