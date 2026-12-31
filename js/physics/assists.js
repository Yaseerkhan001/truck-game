// Driver assistance. Each system reads the vehicle state and acts through the throttle, retarder or single brakes.
import { G0, clamp, ease, smooth } from './maths.js';
export const LEVELS = {
  easy: { name: 'Assisted', abs: 1, ebs: 1, tcs: 1, esc: 1, hill: 1, aeb: 1, acc: 1, limiter: 1 },
  normal: { name: 'Realistic', abs: 1, ebs: 1, tcs: 1, esc: 1, hill: 1, aeb: 0, acc: 0, limiter: 1 },
  expert: { name: 'Hard: no assists', abs: 0, ebs: 0, tcs: 0, esc: 0, hill: 0, aeb: 0, acc: 0, limiter: 0 },
};
export const NAMES = { abs: ['ABS', 'Stops wheels locking under braking'], ebs: ['EBS', 'Quick brake response, shared by axle load'], tcs: ['Traction control', 'Cuts power and brakes a spinning wheel'], esc: ['Stability control', 'Brakes single wheels in a slide or before a rollover'], hill: ['Hill start assist', 'Holds the brakes for a moment on a slope'], acc: ['Adaptive cruise', 'Cruise control keeps its distance'], aeb: ['Emergency braking', 'Brakes by itself before a collision'], limiter: ['Speed limiter', 'Stops adding power at the set speed'] };

// Sideways acceleration (in g) at which the inner wheels lift, allowing for body lean on the springs
export const tipping = d => Math.min(.86, d.on ? .74 * .93 / d.B.h : .86);
export class Assists {
  constructor() { this.on = { ...LEVELS.easy }; this.limit = 90; this.reset(); }
  reset() { this.cut = 0; this.tcsOn = this.escOn = this.aebOn = 0; this.hold = 0; this.holding = false; this.warn = false; this.int = 0; this.gap = null; this.stopped = false; }
  // s: truck state. Returns { gas, brake, extra, stage, cut }
  step(dt, s) {
    const { c, dyn, on, box, eng } = Object.assign(s, { on: this.on }), A = dyn.A, B = dyn.B, v = s.v, av = Math.abs(v); let gas = s.gas, extra = 0, stage = s.stage, brake = s.brake, cut = 0;
    const lead = (on.aeb || (on.acc && s.cruise)) && v > 1 ? s.world.lead?.(s.truck) : null; this.gap = lead?.gap ?? null;
    // Cruise: works out the pull needed for the road and turns it into pedal, retarder or brake
    if (s.cruise) { let a = clamp((s.cruise - v) * .45, -1.2, .7); if (on.acc && lead) { const want = 6 + 2 * v, k = .18 * (lead.gap - want) / Math.max(1, v * .25) + .9 * (lead.v - v) * .6; a = Math.min(a, clamp(k, -3, 1)); } this.int = clamp(this.int + a * dt * .12, -.15, .3); const F = s.resist + s.mass * (a + this.int), P = Math.max(1, box.pull(c, eng, box.i, Math.max(v, 1))); gas = Math.max(gas, clamp(F / P, 0, 1)); if (F < -s.mass * .02) { stage = Math.max(stage, Math.min(s.stages, Math.ceil(-F / (s.mass * .12)))); if (a < -.7) extra = -a - .3; } } else this.int = 0;
    if (on.limiter && this.limit && s.dir > 0) { const l = this.limit / 3.6; cut = Math.max(cut, smooth(l - .7, l + .1, v)); }
    // Emergency braking: warn first, brake hard when only braking can help
    this.warn = false; if (on.aeb && lead && v > 3 && v - lead.v > 1.5) { const dv = v - lead.v, t = lead.gap / dv, need = dv * dv / 2 / Math.max(lead.gap - 1.5, .3); this.warn = t < 2.6; if (need > 3.4 && t < 1.9) this.aebOn = 1.2; } if (this.aebOn > 0) { this.aebOn -= dt; if (lead ? v - lead.v > .3 : v < 1.2) this.aebOn = Math.max(this.aebOn, .3); if (v < .4) { this.aebOn = 0; this.stopped = true; } else if (!lead && this.aebOn < .8 && v > 1.2) this.aebOn = 0; else { extra = 8.5; gas = 0; } } if (this.stopped) { if (gas < .05 || !on.aeb) this.stopped = false; else { extra = 4; gas = 0; } } // stays stopped until the driver lifts off
    // Hill start assist
    const up = A.sl * s.dir; if (brake > .15 && av < .25) this.hold = 2.6; else if (this.hold > 0) this.hold -= dt; this.holding = !!on.hill && this.hold > 0 && brake <= .15 && up > .012 && av < .4 && !s.park; if (this.holding) { if (s.drive > s.mass * G0 * up * 1.02) this.hold = 0; else extra = Math.max(extra, G0 * up * 1.8 + .4); }
    // Traction control
    let sp = 0; for (const w of dyn.dw) { const e = Math.abs(w.om * w.R) - Math.abs(w.vf ?? 0); sp = Math.max(sp, e / (.35 + av * .12)); } const spin = on.tcs && gas > .05 ? clamp((sp - .6) * .5, 0, 1) : 0; this.cut = ease(this.cut, spin, spin > this.cut ? 14 : 9, dt); if (this.cut > .02) cut = Math.max(cut, this.cut * .92); this.tcsOn = on.tcs && spin > .05 ? 1 : ease(this.tcsOn, 0, 4, dt);
    const m = dyn.dw.reduce((q, w) => q + w.om, 0) / (dyn.dw.length || 1); for (const w of dyn.dw) w.tcs = on.tcs && !s.lock && gas > .05 && av < 12 ? clamp((Math.abs(w.om) - Math.abs(m)) * w.R / (.3 + av * .1), 0, .8) : 0;
    // Stability control: compare the turn asked for with the turn made, and watch sideways force against the tipping point
    for (const w of dyn.w) w.esc = 0; let act = 0; if (on.esc && v > 5) {
      const d = dyn.steer, mu = s.mu, ref = this.ref = ease(this.ref ?? 0, clamp(v * Math.tan(d) / (c.wb * (1 + v * v / 900)), -mu * G0 / v * .95, mu * G0 / v * .95), 4.5, dt), e = A.r - ref, tip = tipping(dyn), ay = Math.max(Math.abs(A.al), dyn.on ? Math.abs(B.al) : 0) / G0, over = Math.sign(e) === Math.sign(A.r) && Math.abs(A.r) > Math.abs(ref);
      if (Math.abs(e) > .11) { act = clamp((Math.abs(e) - .09) * 5, 0, 1); for (const w of dyn.w) if (!w.trail) { const outer = w.left !== A.r > 0; if (over ? w.steer && outer : w.drive && !outer) w.esc = act * .7; else if (w.trail) w.esc = act * .3; } cut = Math.max(cut, act); }
      const sway = dyn.on ? Math.abs(B.r - A.r) : 0; if (dyn.on && sway > .16 && v > 9) { const k = clamp((sway - .14) * 4, 0, 1); for (const w of dyn.w) if (w.trail) w.esc = Math.max(w.esc, k * .8); act = Math.max(act, k); cut = 1; }
      if (ay > tip * .74) { const k = clamp((ay / tip - .74) * 6, .15, 1); act = Math.max(act, k); cut = 1; for (const w of dyn.w) w.esc = Math.max(w.esc, k * (w.trail ? .85 : w.steer ? .55 : .45)); } }
    if (v <= 5) this.ref = 0; this.escOn = act > .05 ? 1 : ease(this.escOn, 0, 4, dt); return { gas, brake, extra, stage, cut };
  }
}
