// Listening to the truck in the workshop. The same engine model as on the road runs on a test bench: a brake on the crankshaft takes the place of the load.
import { Engine } from '../physics/engine.js';
import { clamp } from '../util.js';

export const TRY = [['start', 'Start engine'], ['idle', 'Idle'], ['rev', 'Rev engine'], ['pull', 'Accelerate under load'], ['brake', 'Engine brake'], ['horn', 'Horn'], ['air', 'Air brake'], ['stop', 'Stop engine']];
const DT = 1 / 240;
export class Bench {
  constructor(sound, c) { this.s = sound; this.c = c; this.on = false; }
  // The bench is there from the first button until the workshop is left
  press(k) {
    this.s.start(); if (!this.on) { this.on = true; this.e = new Engine(); this.e.stop(); this.e.w = 0; this.e.temp = 85; this.t = { x: 0, y: 0, z: 0, yaw: 0, v: 0, rpm: 0, gear: 0, trailerOn: false, cargo: 0, stageOn: 0, stages: 5, park: true, box: { phase: 0, mode: 'auto' }, brk: { p: [0, 0, 0], pump: false, low: false } }; this.mode = 'idle'; this.air = this.hoot = 0; }
    const run = this.e.state === 'run'; if (k === 'horn') { this.hoot = .9; return ''; } if (k === 'air') { this.air = 1.6; return ''; } if (k === 'stop') { this.e.stop(); this.mode = 'idle'; return ''; } if (k === 'start') { this.want = !run; this.mode = 'idle'; return ''; } if (!run) { this.want = true; this.next = k; return ''; } this.go(k); return '';
  }
  go(k) { this.mode = k; this.k = 0; if (k === 'brake') this.up = true; }
  // cam: the camera of the workshop, cab: looking from the driver's seat
  update(dt, cam, cab) {
    const e = this.e, t = this.t, c = this.c(), E = c.engine; dt = Math.min(dt, .1); this.acc = (this.acc ?? 0) + dt; while (this.acc >= DT) { this.acc -= DT; this.step(DT, e, E); }
    if (this.next && e.state === 'run' && e.young > 2.2) { this.go(this.next); this.next = null; } this.hoot -= dt; this.air -= dt; const p = this.air > .6 ? 6.5 : 0; t.brk.p = t.brk.p.map(q => q + (p - q) * (1 - Math.exp(-dt * (p ? 9 : 14)))); t.rpm = e.rpm; t.eng = e; t.c = c; t.engine = e.state === 'run'; t.stages = c.retarder?.stages ?? 5;
    this.s.update(t, { horn: this.hoot > 0 }, { dt, cam, cab, open: 0, paused: false, shade: .22, rain: 0, air: null, hour: 12, traffic: null, scape: { trees: 0, town: 0 }, wiper: null, fan: 0 }); if (this.want) { this.want = false; if (e.state === 'off') e.start(); } // after the silence was heard, so that the starter is not missed
  }
  step(dt, e, E) {
    this.k = (this.k ?? 0) + dt; let ask = 0, load = 0, exhaust = 0; const k = this.k, rpm = e.rpm, hold = (aim, top) => clamp((rpm - aim) * 30, 0, top);
    if (this.mode === 'rev') { ask = k < .9 || (k > 2.6 && k < 3.7) ? .9 : 0; if (k > 6) this.mode = 'idle'; } // two blips of the pedal
    if (this.mode === 'pull') { const aim = 900 + 1050 * clamp((k - .6) / 8.5, 0, 1); ask = k < 10 ? 1 : 0; load = k < 10 ? hold(aim, E.peak * 1.3) : 0; if (k > 13) this.mode = 'idle'; } // full pedal, the bench lets the speed rise slowly
    if (this.mode === 'brake') { if (this.up) { ask = .7; if (rpm > 1950 || k > 6) { this.up = false; this.k = 0; } } else { exhaust = k < 5 ? 1 : 0; load = -clamp((1950 - 110 * k - rpm) * 30, 0, E.brake * 1.6) * exhaust; if (k > 8) this.mode = 'idle'; } } // the wheels push the engine
    const T = e.step(dt, E, ask, { exhaust }); e.w = Math.max(0, e.w + (T - load) / E.inertia * dt);
  }
  // Leaving the workshop: silence, without the sound of switching off
  end() { if (!this.on) return; this.on = false; this.next = null; this.s.truck?.quiet(); }
}
