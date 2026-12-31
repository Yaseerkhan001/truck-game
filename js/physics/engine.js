// Turbocharged diesel: torque from fuel, boost and friction; power is always torque times speed.
import { RPM, clamp, ease, lerp, smooth, table } from './maths.js';

export class Engine {
  constructor() { this.temp = 62; this.air = 30; this.health = 0; this.derate = 1; this.reset(); }
  // Warm start: running at idle
  reset() { this.state = 'run'; this.crank = 0; this.up = true; this.young = 0; this.w = 63; this.boost = 0; this.fuel = 0; this.int = .1; this.load = 0; this.torque = 0; this.brakeOn = 0; this.stalled = false; this.rate = 0; this.kW = 0; this.lim = 0; }
  get rpm() { return this.w * RPM; }
  get running() { return this.state === 'run'; }
  start(ok = true) { if (this.state === 'off') { this.state = 'crank'; this.crank = 0; this.ok = ok; this.stalled = false; } }
  stop() { this.state = 'off'; this.fuel = 0; }
  // Best torque available at this speed with the present boost
  avail(E, rpm, boost = 1) { return E.full(rpm) * (E.na + (1 - E.na) * boost) * (1 - .6 * this.health) * this.derate; }
  // ask: 0 to 1 pedal after the assists. hold: rpm the gearbox wants during a shift. Returns net crankshaft torque.
  step(dt, E, ask, { hold = 0, exhaust = 0, cut = 0, fuel = true, retard = 0, kmh = 0, open = false } = {}) {
    const rpm = this.rpm, idle = E.idle, fric = E.drag(rpm) * (1 + smooth(60, 10, this.temp) * .5), full = E.full(Math.max(rpm, 500)); let T = 0; this.derate = 1 - .45 * smooth(109, 118, this.temp);
    if (this.state === 'crank') { this.crank += dt; if (rpm > 170 && this.crank > .55 && this.ok && fuel) { this.state = 'run'; this.int = .3; this.up = false; this.young = 0; } else if (this.crank > 3) this.state = 'off'; this.boost = 0; this.load = 0; this.rate = 0; this.torque = T = clamp((235 - rpm) / 235, 0, 1) * (fric * 2.2 + 260) - (rpm > 1 ? fric * .8 : 0); return T; }
    if (this.state === 'run' && !fuel) this.stop(); if (this.state === 'run') { if (rpm > 480) this.up = true; this.young += dt; if (rpm < (this.up ? 290 : 90) || (!this.up && this.young > 3)) { this.stop(); this.stalled = true; } }
    if (this.state === 'off') { this.boost = ease(this.boost, 0, 3, dt); this.load = this.rate = this.kW = 0; this.torque = rpm > .5 ? -(fric + rpm * .25) : -this.w * 40; return this.torque; }
    // Idle governor (proportional plus integral) or speed match during a shift, then the rev limiter
    const target = hold || idle, err = (target - rpm) / 100; if (rpm < target + 250) this.int = clamp(this.int + err * dt * (hold ? 0 : .35), 0, .5); const gov = clamp(err * (hold ? .55 : .28) + (hold ? 0 : this.int), 0, 1);
    let f = hold ? gov : Math.max(ask * (1 - cut), gov); this.lim = smooth(E.cut - 190, E.cut - 60, rpm); if (open) f = Math.max(gov, Math.min(f, smooth(idle + 1100, idle + 850, rpm) * f)); f *= 1 - this.lim; this.fuel = ease(this.fuel, f, f > this.fuel ? 9 : 22, dt); // injection and pedal delay
    // The turbine follows exhaust energy, so boost lags behind the pedal, most of all at low speed
    const flow = smooth(700, 1250, rpm) * .82 + .18 * smooth(1100, 1700, rpm), want = clamp(this.fuel * flow * 1.05, 0, 1); this.boost = ease(this.boost, want, want > this.boost ? lerp(.9, 2.4, smooth(700, 1500, rpm)) / E.spool : 2.6, dt);
    const smoke = this.avail(E, rpm, this.boost), gross = Math.min(this.fuel * (full + fric), smoke + fric); this.brakeOn = exhaust * (this.fuel < .05 ? 1 : 0) * smooth(780, 1050, rpm); /* an exhaust brake needs gas flow */ const eb = this.brakeOn * E.brake * clamp(rpm / 2100, 0, 1.15) ** 1.35;
    T = gross - fric - E.accessory - eb; this.load = clamp(gross / (full + fric), 0, 1); this.torque = T; this.kW = Math.max(0, T) * this.w / 1000; this.demand = this.fuel;
    // Fuel from indicated work, so idling and low load cost what they should (Willans line)
    const eta = E.eff * (1 - .07 * smooth(1300, 2300, rpm) - .11 * smooth(.35, .02, this.load)); this.rate = gross > 0 ? gross * this.w / (eta * 42.8e6) : 0; // kg per second
    return T;
  }
  // Heat from burning fuel and from the retarder against radiator, fan and air flow
  heat(dt, E, kmh, outside, retardW) { const C = E.cool, run = this.running, q = this.rate * 42.8e6 * C.share + retardW * .85, open = smooth(80, 91, this.temp), fan = run ? smooth(94, 102, this.temp) * clamp(this.rpm / 1500, .35, 1) : 0; this.fan = fan; const ua = 28 + (1 - .6 * this.health) * open * (C.air * kmh / 3.6 + C.fan * fan + (run ? 260 : 60)); this.temp += dt * (q - ua * (this.temp - outside)) / C.cap; this.hot = this.temp > 105; if (this.temp > 117) this.health = Math.min(1, this.health + dt * .004); }
}
// Brake specific fuel use in g/kWh at a steady point, for checks and the telemetry screen
export function bsfc(E, rpm, load) { const w = rpm / RPM, fr = E.drag(rpm), g = load * (E.full(rpm) + fr), net = g - fr - E.accessory; const eta = E.eff * (1 - .07 * smooth(1300, 2300, rpm) - .11 * smooth(.35, .02, load)); return net > 0 ? g / net / eta / 42.8e6 * 3.6e9 : Infinity; }
