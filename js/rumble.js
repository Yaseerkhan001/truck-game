// Gamepad vibration made from the physics: road surface, bumps, wheels that slide or lock, ABS, knocks and the engine.
// Browsers offer this for gamepads only. There is no browser interface for force feedback in steering wheels.
import { clamp } from './util.js';
export class Rumble {
  constructor(set) { this.set = set; this.t = 0; this.last = 0; this.ok = null; this.low = this.high = 0; }
  // Vibration strengths 0 to 1: slow heavy motor and fast light motor
  measure(t) {
    const w = t.dyn.w, v = Math.abs(t.v); let rough = 0, slip = 0, bump = 0; for (const q of w) { if (q.trail) continue; rough = Math.max(rough, (q.surf?.rough ?? 0)); slip = Math.max(slip, Math.abs(q.kappa ?? 0)); bump = Math.max(bump, Math.abs(q.vx ?? 0)); }
    const idle = t.engine ? .035 * clamp(1 - (t.rpm - 550) / 700, 0, 1) + .02 * t.load : 0; this.low = clamp(idle + clamp(Math.abs(t.aZ ?? 0) - 1.2, 0, 8) * .075 + (t.hit > .1 ? .5 * Math.min(1, t.hit) : 0) + (t.box.grind > 0 ? .3 : 0), 0, 1); this.high = clamp(rough * clamp(v / 14, 0, 1) * 5 + (slip > .2 && v > 1 ? .28 * clamp(slip, 0, 1) : 0) + (t.brk.absOn > .3 ? .3 : 0) + clamp(t.skid - .4, 0, 1) * .25, 0, 1); return this;
  }
  update(dt, t, pad, on) {
    this.t += dt; if (this.t < .06) return; this.t = 0; const a = pad?.vibrationActuator, k = on ? this.set.rumble : 0; if (!a?.playEffect || !(k > 0)) { if (this.last && a?.reset) a.reset().catch?.(() => {}); this.last = 0; return; }
    this.measure(t); const lo = this.low * k, hi = this.high * k; if (lo + hi < .015 && !this.last) return; this.last = lo + hi; try { a.playEffect('dual-rumble', { startDelay: 0, duration: 110, strongMagnitude: clamp(lo, 0, 1), weakMagnitude: clamp(hi, 0, 1) })?.then?.(() => this.ok = true, () => this.ok = false); } catch { this.ok = false; }
  }
}
