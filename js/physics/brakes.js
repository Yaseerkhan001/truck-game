// Compressed-air brakes: compressor, tanks, pipes with delay, brake chambers, spring brakes, heat and fade.
import { clamp, ease, smooth, table } from './maths.js';
const FADE = [[-40, .9], [60, 1], [300, 1], [420, .86], [560, .62], [750, .40], [1000, .3]], FULL = 8.5;
export const CIRCUITS = ['front', 'rear', 'trailer'];

export class Brakes {
  constructor() { this.tank = [11, 11.2, 11]; this.pump = true; this.health = 0; this.thealth = 0; this.pk = 1; this.reset(); }
  reset() { this.pipe = [0, 0, 0]; this.p = [0, 0, 0]; this.springP = 0; this.want = [0, 0, 0]; this.absOn = 0; this.wmax = 32; }
  get low() { return Math.min(this.tank[0], this.tank[1]) < 5.5; }
  // air: false when the trailer's hoses are off. o: pedal 0-1, extra decel demand (m/s²), park, hand 0-1, abs, ebs, v (m/s)
  step(dt, c, dyn, eng, o) {
    const T = this.tank, A = c.air; // compressor runs off the engine; the governor switches at the set pressures
    if (Math.min(...T) > A.cutOut) this.pump = false; else if (Math.min(...T) < A.cutIn) this.pump = true;
    for (let i = 0; i < 3; i++) T[i] = clamp(T[i] + (eng.running && this.pump ? A.fill * eng.rpm / 1000 * dt * (T[i] < 12.6 ? 1 : 0) : 0) - dt * (.0004 + this.health ** 2 * .06), 0, 12.6);
    // Pressure asked for. EBS turns the pedal into a deceleration and shares it by axle load; without it every axle gets the same pressure, later.
    const z = Math.min(.95, o.pedal * .95 + o.extra / 9.81), load = [0, 0, 0], cap = [0, 0, 0], tau = o.ebs ? [.05, .06, .08] : [.12, .17, .26], rel = o.ebs ? 1.3 : 1.7; for (const w of dyn.w) { const k = w.trail ? 2 : w.steer ? 0 : 1; load[k] += w.N; cap[k] += w.cfg.brake; w.ck = k; }
    for (let i = 0; i < 3; i++) { let q = o.ebs && z < .85 ? .35 + z * load[i] * c.R / (cap[i] || 1) * FULL : z * FULL + (z > 0 ? .35 : 0); if (z <= .004) q = 0; if (i === 2) q = Math.max(q, o.hand * 6); q = Math.min(q, T[Math.min(i, 2)]); const t = tau[i] * (q > this.pipe[i] ? 1 : rel); this.pipe[i] = ease(this.pipe[i], q, 1 / t, dt); const p0 = this.p[i]; this.p[i] = ease(p0, this.pipe[i], 1 / (t * 1.1), dt); if (this.p[i] > p0) T[i] -= (this.p[i] - p0) * 2.4 / A.litres[i]; }
    // Spring brakes hold without air: air pushes them off, losing air puts them on
    const sp = o.park ? 0 : Math.min(7.5, Math.max(0, Math.min(T[0], T[1]) * 1.15)) * (1 - o.hand * .75); this.springP = ease(this.springP, sp, sp < this.springP ? 5 : 3.2, dt); const spring = clamp((6 - this.springP) / 6, 0, 1);
    let cyc = 0, hot = 0; for (const w of dyn.w) {
      const a = w.cfg, u = Math.abs(w.vf ?? 0), on = o.abs || w.esc > 0; if (on && u > 1.2 && (w.kappa < -.17 || (w.kappa < -.12 && w.abs < 1))) { w.abs = Math.max(.04, w.abs - dt * (w.kappa < -.3 ? 14 : 7)); if (this.p[w.ck] > 1 || w.esc > .1) cyc = 1; } else w.abs = Math.min(1, w.abs + dt * (w.kappa > -.08 ? 3.6 : 1.2)); if (!on) w.abs = 1;
      const f = table(FADE, w.temp) * (1 - .55 * (w.trail ? this.thealth : this.health)); w.fade = f; const own = Math.max(this.p[w.ck] * w.abs, w.esc * FULL * w.abs, w.tcs * FULL * .6); const cut = w.trail && o.air === false; w.bt = cut ? 0 : clamp((own - .3) / (FULL - .3), 0, 1.1) * a.brake * f; const sb = (a.spring ?? 0) * (cut ? 1 : spring * this.pk) * f; w.fr = w.lifts && dyn.lift > .4 ? 0 : Math.max(w.bt, sb) + .25 * Math.min(w.bt, sb);
      const heat = w.fr * Math.abs(w.om), h = 15 + 3.5 * Math.abs(o.v) + 34 * (w.temp / 500) ** 3; w.temp += dt * (heat - h * (w.temp - 32)) / (c.bigDiscs ? 35000 : 27000); hot = Math.max(hot, w.temp); }
    this.absOn = ease(this.absOn, cyc, cyc ? 40 : 5, dt); this.wmax = hot; this.spring = spring; this.pedal = o.pedal;
  }
}
// Hydraulic retarder on the propshaft plus the exhaust brake, in stages. Returns wheel torque and heat.
export function retarder(c, stage, shaft, temp, health = 0) { const R = c.retarder; if (!R || !stage) return { T: 0, W: 0 }; const w = Math.abs(shaft) * c.final, hot = 1 - .8 * smooth(103, 112, temp), top = R.torque * stage / R.stages, T = Math.min(top, .55 * w * w * stage / R.stages, R.power / Math.max(w, 1)) * hot * (1 - health * .5); return { T: T * c.final, W: T * w }; }
