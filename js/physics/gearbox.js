// Gearbox and clutch. Gear choice works from forces: what the road asks for now against what each gear could pull.
import { G0, RPM, clamp, lerp, smooth, toward } from './maths.js';

const PACE = { splitter: .62, main: 1, range: 1.2 };

export class Gearbox {
  constructor() { this.mode = 'auto'; this.slow = 1; this.grip = 1; this.reset(); }
  reset() { this.i = 0; this.dir = 1; this.phase = 0; this.t = 0; this.next = null; this.cap = 0; this.locked = false; this.since = 9; this.last = 0; this.kick = 0; this.out = 1; this.pedal = 0; this.think = 0; this.grind = 0; this.neutral = false; this.stuck = 0; }
  list(c) { return this.dir < 0 ? c.gearbox.rev : c.gearbox.list; }
  gear(c) { return this.neutral ? null : this.list(c)[this.i]; }
  name(c) { const g = this.gear(c); return g ? g.name : 'N'; }
  get shifting() { return this.phase > 0; }
  rpmAt(c, i, v) { return Math.abs(v) / c.R * this.list(c)[i].r * c.final * RPM * Math.sign(this.list(c)[i].r); }
  // Pull at the wheels in gear i at speed v with full boost
  pull(c, eng, i, v) { const g = this.list(c)[i], r = this.rpmAt(c, i, v); return r > c.engine.cut - 120 ? 0 : eng.avail(c.engine, Math.max(r, c.engine.idle + 350), 1) * Math.abs(g.r) * c.final * c.tractor.drive / c.R; }
  // Highest gear that still pulls away briskly on this slope with this weight
  startGear(c, eng, s) { const L = this.list(c), need = s.mass * G0 * (Math.max(0, s.grade) * 1.35 + .008) + s.mass * .5; let k = 0; for (let i = 0; i < L.length; i++) if (.17 * c.engine.peak * Math.abs(L[i].r) * c.final * c.tractor.drive / c.R > need) k = i; return Math.min(k, L.length > 8 ? c.gearbox.crawlers.length + 4 : 1); }
  // What has to move: just the splitter (quick), the main gears, or the range as well (slowest)
  part(a, b) { return !a?.main || !b?.main ? 'main' : a.high !== b.high ? 'range' : a.main === b.main ? 'splitter' : 'main'; }
  ask(c, i, why = '') { const L = this.list(c); i = clamp(i, 0, L.length - 1); if (this.phase || (i === this.i && !this.neutral)) return false; this.next = i; this.phase = 1; this.t = 0; this.last = i - this.i; this.why = why; this.moved = this.part(L[this.i], L[i]); this.since = 0; return true; }
  // Pick a gear. s: v, gas, brake, grade (rising = +), mass, resist (N), accel, retard stage, kick
  decide(c, eng, s, dt) {
    this.think -= dt; if (this.think > 0 || this.phase) return; this.think = .1; const L = this.list(c), E = c.engine, v = s.v, n = L.length, i = this.i, now = this.rpmAt(c, i, v), F = s.resist;
    if (s.gas > .2 && v < .5 && s.brake < .1) this.stuck += .1; else if (v > 1.2 || s.gas < .1) this.stuck = 0;
    if (v < .6) { const g = Math.max(0, this.startGear(c, eng, s) - Math.floor(Math.max(0, this.stuck - .8) / .9)); /* cannot move off: try lower gears */ if (g !== i && (v < .25 || g < i)) this.ask(c, g, 'start'); return; }
    if (this.dir < 0 || (!this.locked && v < 3.2 && s.gas > .02 && now < E.idle)) return; const slope = Math.max(0, s.grade), drive = s.gas > .04, C = c.gearbox.crawlers.length; // crawlers only when the load or the slope calls for them
    if (!drive) { // coasting: hold gears for engine braking when the retarder or pedal asks, otherwise let revs drop
      const lo = s.retard ? (s.accel > .02 ? Math.min(1150 + 130 * s.retard, 1700) : 800) : s.brake > .1 ? 1000 : 820, hi = s.retard || s.brake > .1 ? E.cut - 130 : 1550; const low = s.retard ? 0 : C; if (now < lo && i > low) { let k = i - 1; while (k > low && this.rpmAt(c, k, v) < lo + 120 && this.rpmAt(c, k - 1, v) < E.cut - 350) k--; if (this.rpmAt(c, k, v) < E.cut - 250) this.ask(c, k, s.retard ? 'engine braking' : 'slowing'); } else if (now > hi && i < n - 1) this.ask(c, i + 1, 'coasting'); return; }
    // Upshift: only into a gear that can hold this road, after the speed lost while the drive is interrupted
    const up = lerp(1110, 1780, s.gas ** 1.6) + Math.min(slope * 2600, 170), t = c.gearbox.type === 'at' ? .1 : .6;
    if (now > Math.min(up, E.cut - 260) && i < n - 1 && (this.since > (this.last < 0 ? (now > up + 260 ? 2.2 : 5) : .5) || now > E.cut - 220)) { const v2 = Math.max(0, v - F / s.mass * t), top = now > E.cut - 260, floor = lerp(880, top ? 960 : 1060, s.gas) + (top ? 0 : Math.min(slope * 1500, 90)), need = F * (top ? 1.03 : 1.06) + s.mass * (top ? .01 : .035) * s.gas; let k = i; for (let j = i + 1; j <= Math.min(n - 1, i + 4); j++) if (this.rpmAt(c, j, v2) >= floor && this.pull(c, eng, j, v2) > need) k = j; if (k > i) { this.ask(c, k, 'up'); return; } }
    // Downshift: revs too low, the engine is losing to the hill, or the driver floors the pedal
    const dn = lerp(860, 1060, s.gas) + slope * 1200, losing = s.gas > .6 && s.accel < -.015 && now < 1330 && eng.boost > .5, kick = s.kick && v > 4 && now < 1330 && this.kick === 0 && this.since > 1.2, low = losing || this.startGear(c, eng, s) < C ? 0 : C;
    if (i > low && this.since > (this.last > 0 ? 1.4 : .35) && ((now < dn && !(s.accel > .1 && now > E.idle * .9)) || losing || kick)) { const goal = kick ? 1480 : losing || slope > .02 ? lerp(1180, 1500, s.gas) : 1200; let k = i - 1; while (k > low && this.rpmAt(c, k, v) < goal * .9 && this.rpmAt(c, k - 1, v) < goal * 1.12) k--; if (this.rpmAt(c, k, v) < E.cut - 250) { if (kick) this.kick = 1; this.ask(c, k, kick ? 'kickdown' : losing ? 'hill' : 'down'); } }
    if (!s.kick) this.kick = 0;
  }
  // Clutch and shift sequence. Returns { G, cap, mult, hold, cut } for the driveline and engine.
  step(dt, c, eng, s) {
    const B = c.gearbox, E = c.engine, L = this.list(c), at = B.type === 'at', full = E.peak * B.clutch * (at ? 1 : this.grip), o = this.o ??= {}; this.since += dt; this.t += dt; o.hold = 0; o.cut = 0; o.sync = 0; o.mult = 1; let g = L[this.i], shaft = s.shaft * Math.abs(g.r) * c.final * (this.dir < 0 ? -1 : 1) * RPM;
    if (this.phase) {
      const sp = B.shift * this.slow * PACE[this.moved ?? 'main'] * (s.grade > .03 && s.gas > .5 ? .72 : 1); if (at) { // power shift: two clutches overlap, torque dips but never stops
        if (this.phase === 1) { o.cut = .45; if (this.t > .14 * sp) { this.i = this.next; this.neutral = false; this.phase = 3; this.t = 0; } } else { o.cut = .3; if (this.t > .22 * sp) this.phase = 0; } this.cap = Math.min(full * .62, this.converter(E, eng, shaft, full, o)); }
      else if (this.phase === 1) { o.cut = 1; this.cap = toward(this.cap, 0, full * dt / (.13 * sp)); if (this.t > .14 * sp) { this.phase = 2; this.t = 0; this.locked = false; } }
      else if (this.phase === 2) { this.cap = 0; const q = L[this.next], want = s.shaft * Math.abs(q.r) * c.final * (this.dir < 0 ? -1 : 1) * RPM, aim = Math.max(want, E.idle); o.hold = aim; o.sync = eng.rpm > aim + 30 ? 1 : 0; if ((this.t > .2 * sp && Math.abs(eng.rpm - aim) < 70) || this.t > 1.1) { this.i = this.next; this.neutral = false; this.phase = 3; this.t = 0; } g = null; }
      else { o.cut = 1 - clamp(this.t / (.26 * sp), 0, 1); this.cap = full * clamp(this.t / (.22 * sp), 0, 1); if (this.t > .26 * sp) { this.phase = 0; this.next = null; } }
      if (this.phase === 3) { g = L[this.i]; shaft = s.shaft * Math.abs(g.r) * c.final * (this.dir < 0 ? -1 : 1) * RPM; if (shaft < E.idle * .9) this.cap = Math.min(this.cap, this.launch(eng, E, full, s)); }
    } else if (this.neutral) { g = null; this.cap = 0; }
    else if (this.mode === 'manual' && !at) { this.cap = full * clamp((.72 - this.pedal) / .5, 0, 1) ** 1.6; } // driver's own clutch
    else if (at) this.cap = this.converter(E, eng, shaft, full, o); // torque converter
    else { const slip = eng.rpm - shaft; if (this.locked) { if (shaft < E.idle * .84) this.locked = false; } else if (shaft > E.idle * .92 && Math.abs(slip) < 40) this.locked = true; const want = this.locked ? full : shaft > E.idle * 1.02 ? full * .8 : this.launch(eng, E, full, s); this.cap = this.locked ? toward(this.cap, full, full * dt / .2) : want; if (!eng.running && !this.locked) this.cap = 0; }
    if ((this.mode !== 'manual' || at) && eng.running && eng.rpm < E.idle * .74) { this.cap = 0; this.locked = false; } // never stalls by itself
    this.out = this.cap / full; o.G = g ? (this.dir < 0 ? -Math.abs(g.r) : g.r) * c.final : 0; o.cap = eng.state === 'crank' ? 0 : this.cap; o.shaft = shaft; return o;
  }
  // Torque converter: pushes harder than the engine at a standstill, then locks solid
  converter(E, eng, shaft, full, o) { const ratio = clamp(shaft / Math.max(eng.rpm, 1), 0, 1); this.locked = shaft > E.idle * (this.locked ? 1.5 : 1.75); if (this.locked) return full; o.mult = lerp(1.85, 1, Math.min(1, ratio / .86)); return E.peak / (1550 / RPM) ** 2 * 1.02 * eng.w ** 2 * (ratio > .9 ? Math.max(.12, (1 - ratio) * 10) : 1); }
  // Pulling away: the clutch takes up as revs rise above idle, and lets go when they fall
  launch(eng, E, full, s) { if (s.gas < .02 || s.hold) return 0; const lo = E.idle - 40, hi = E.idle + 170 + 330 * s.gas + Math.min(this.stuck, 3) * 130; return full * .9 * clamp((eng.rpm - lo) / (hi - lo), 0, 1) ** 1.5; }
}
