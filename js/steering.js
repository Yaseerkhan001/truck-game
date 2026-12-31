// Turns every steering device into one request for the truck: keys, mouse, gamepad stick, steering wheel, touch wheel or tilt.
// It only says where the driver wants the wheel. The physics decides how fast it gets there.
import { clamp, damp } from './util.js';

export const toward = (a, b, d) => a < b ? Math.min(b, a + d) : Math.max(b, a - d);
// Dead zone around the centre, then a curve: linearity 1 is straight, higher is finer near the centre
export const curve = (v, dead, lin) => { const a = Math.abs(v); return a <= dead ? 0 : Math.sign(v) * Math.min(1, (a - dead) / (1 - dead)) ** lin; };

export class SteeringController {
  constructor(set) { this.set = set; this.m = 0; this.idle = 9; this.s = 0; this.from = 'keys'; this.lockDeg = 680; }
  // The mouse moved this many pixels to the right. The pointer's place on the screen does not matter, so looking around never upsets it
  mouse(px) { const S = this.set; this.m = clamp(this.m + clamp(px, -250, 250) * S.mSens / S.mRange, -1, 1); this.idle = 0; }
  centre() { this.m = this.s = 0; }
  // d: what each device asks for now, -1 right to 1 left; null when it is not in use. Writes steer, analog and angle into o
  read(dt, d, o) {
    const S = this.set; o.steerSpeed = S.sens; o.steerHelp = S.help; o.steerBack = S.back; o.analog = false; o.angle = null; o.steer = 0; this.idle += dt;
    if (d.wheel != null) { // a real wheel: its position is the truck's wheel position, scaled to full lock or degree for degree
      const v = curve(d.wheel, S.dead * .25, Math.max(1, S.lin * .625)); o.angle = S.wTrue ? clamp(d.wheel * S.wDeg / 2 / this.lockDeg, -1, 1) : v * Math.min(1, S.sens); this.from = 'wheel'; this.s = v; return o;
    }
    if (d.keys) { o.steer = d.keys; this.from = 'keys'; this.s = d.keys; return o; }
    let v = null, w = 0; if (d.touch != null) { v = clamp(Math.sign(d.touch) * Math.abs(d.touch) ** 1.15 * S.tSens, -1, 1); w = 24; this.from = 'touch'; } else if (d.tilt != null) { v = curve(d.tilt * S.tSens, .04, 1.2); w = 9; this.from = 'tilt'; } else if (d.stick) { v = curve(d.stick, S.dead, S.lin); w = 22 - 18 * S.smooth; this.from = 'pad'; }
    else if (d.mouse) { if (!d.frozen && S.mBack > 0 && this.idle > .12) this.m = toward(this.m, 0, dt * S.mBack * 1.6); v = -curve(this.m, S.mDead, 1.25); w = 30 - 25 * S.mSmooth; this.from = 'mouse'; }
    else if (this.from === 'pad' && Math.abs(this.s) > .01) v = 0, w = 22 - 18 * S.smooth; // stick let go: ease back
    if (v == null) { this.s = 0; if (this.from !== 'keys') this.from = 'keys'; return o; } this.s = w > 0 ? damp(this.s, v, w, dt) : v; o.steer = this.s; o.analog = true; return o;
  }
}
