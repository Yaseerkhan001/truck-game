// The vehicle: ties engine, gearbox, brakes, assists and body motion together and publishes a smooth pose for drawing.
// The simulation lives in this.dyn, this.eng, this.box, this.brk. Public fields (x, y, z, yaw and so on) are copies
// blended between physics steps by present(), so drawing never changes the simulation.
import { BURN, G0, RPM, clamp, ease, lerp, smooth, toward, wrap } from './maths.js';
import { makeConfig } from './config.js';
import { HAUL } from '../trailers/defs.js';
import { HOLD } from '../trailers/cargo.js';
import { Freight } from './load.js';
import { Dynamics } from './dynamics.js';
import { Engine } from './engine.js';
import { Gearbox } from './gearbox.js';
import { Brakes, retarder } from './brakes.js';
import { Assists, tipping } from './assists.js';
import { Damage } from './damage.js';

export const HZ = 120, SUB = 2, DIESEL = .835; // steps per second, solver steps inside each, kg per litre
const POSE = ['x', 'y', 'z', 'pitch', 'roll', 'ty', 'tpitch', 'troll', 'sp', 'sr', 'sh', 'cabP', 'cabR', 'cabH', 'steer', 'kx', 'kz'], TURN = ['yaw', 'tyaw'];

export class Truck {
  constructor(world, spec) {
    this.w = world; this.dyn = new Dynamics(); this.eng = new Engine(); this.box = new Gearbox(); this.brk = new Brakes(); this.aid = new Assists(); this.dmg = new Damage(); this.T = HAUL; this.freight = new Freight(); this.item = null; this.hook = { air: true, cable: true, legs: 0 };
    Object.assign(this, { odo: 0, trip: 0, tripT: 0, litres: 0, burned: 0, lift: 0, liftOn: false, fuel: 1, cargoDamage: 0, trailerOn: true, cargo: 12000, cargoH: null, diff: false, retard: 0, cruise: 0, outside: 30, use: 2.6, avg: 0, l100: 38, inst: 0, lph: 0, range: 0, oil: 0, volt: 24.6, fogOn: false, ebrake: false, dropped: null, vib: 0, steps: 0, a: {}, b: {} });
    this.setSpec(spec); this.reset(0, 0, 0);
  }
  setSpec(s) { this.spec = s; this.c = makeConfig(s); this.travel = this.c.axles.map(() => [0, 0]); this.ttravel = this.T.axles.map(() => [0, 0]); this.a.travel = this.b.travel = null; if (!s.axles?.some(a => a.lift)) this.liftOn = false; this.retard = Math.min(this.retard ?? 0, this.stages); this.key = null; this.box.reset(); this.box.i = this.c.gearbox.crawlers.length; if (this.st) { const T = this.b.tyaw; this.load_(true); this.dyn.place(this.b.x, this.b.z, this.b.yaw, this.w, T); this.pose(1); this.a = this.copy(this.b); this.present(1); } }
  // Another trailer behind the truck: masses, axles and size all come from its entry
  setTrailer(T, item = null) { this.item = item; this.freight.reset(); this.freight.temp = item?.temp ?? this.outside; if (T === this.T) { this.key = null; return; } this.T = T; this.ttravel = T.axles.map(() => [0, 0]); this.dyn.w = this.dyn.w.filter(w => !w.trail); this.a.ttravel = this.b.ttravel = null; this.key = null; if (this.st) { this.load_(true); this.dyn.pin(); this.dyn.settle(this.w); this.pose(1); this.a = this.copy(this.b); this.present(1); } }
  get stages() { return this.c.retarder?.stages ?? 0; }
  get mass() { return this.dyn.A.m + (this.trailerOn ? this.dyn.B.m : 0); }
  get kmh() { return Math.abs(this.v) * 3.6; }
  get v() { return this.dyn.speed(); }
  set v(v) { this.dyn.setSpeed(v); if (this.box && Math.abs(v) > 1) { const n = this.box.list(this.c).length; let k = 0; for (let i = 0; i < n; i++) if (this.box.rpmAt(this.c, i, v) > 1150) k = i; this.box.i = k; this.box.phase = 0; this.eng.w = Math.max(63, this.box.rpmAt(this.c, k, v) / RPM); } }
  get engine() { return this.eng.state !== 'off'; } set engine(on) { on ? this.eng.start(this.fuel > 0 && this.dmg.canCrank) : this.eng.stop(); }
  get rpm() { return this.eng.rpm; } get load() { return this.eng.load; } get boost() { return this.eng.boost * this.c.engine.boost * this.eng.load ** .15; }
  get temp() { return this.eng.temp; } set temp(v) { this.eng.temp = v; } get air() { return this.brk.tank; }
  get gear() { const b = this.box; return b.neutral ? 0 : b.dir * (b.i + 1); } get gearName() { return this.box.name(this.c); } get shift() { return this.box.phase ? .3 : 0; }
  get gearText() { const n = this.gearName; return this.park && this.kmh < .5 ? 'P' : n === 'N' || n[0] === 'R' ? n.replace('R1', 'R') : (this.box.mode === 'auto' ? 'D' : 'M') + n; }
  get clutch() { return this.park && this.kmh < .5 ? 0 : this.eng.running ? 1 - this.box.out : 0; }
  get yawRate() { return this.dyn.A.r; } get trate() { return this.dyn.B.r; }
  get damage() { return this.dmg.total; } set damage(v) { this.dmg.total = v; }
  get driveLoad() { return this.dyn.dw.reduce((s, w) => s + w.N, 0) / G0; }
  hitch() { return [this.x + Math.sin(this.yaw) * this.spec.hitch, this.z + Math.cos(this.yaw) * this.spec.hitch]; }

  reset(x, z, yaw) {
    Object.assign(this, { park: true, cruise: 0, retard: 0, skid: 0, hit: 0, offroad: 0, stopT: 0, rolled: false, accel: 0, lat: 0, sway: { p: 0, vp: 0, r: 0, vr: 0, h: 0, vh: 0 }, plane: null, spin: 0, pedals: { gas: 0, brake: 0, clutch: 0 }, resist: 0, drive: 0, aZ: 0, vy0: 0, vp0: 0, kickT: 0, gradeS: null });
    const s = this.st = { x, z, yaw }; this.b = { x, z, yaw, tyaw: yaw }; this.steerT = 0; this.dyn.steer = this.dyn.crab = 0; this.box.reset(); this.box.i = this.c.gearbox.crawlers.length; this.eng.reset(); this.brk.reset(); this.aid.reset(); this.load_(true); this.dyn.place(s.x, s.z, s.yaw, this.w); this.pose(1); this.a = this.copy(this.b); this.present(1);
  }
  // Rebuild masses when the load, trailer or truck changes, and every few seconds as fuel burns off
  load_(force) { const k = `${this.trailerOn}|${this.T.id}|${this.cargo}|${this.cargoH}|${this.spec.id}|${this.spec.wb}|${this.aid.on.calm}`, kg = this.fuel * this.c.tank * DIESEL; if (k === this.key && !force && Math.abs(kg - this.fuelKg) < 8) return; const changed = k !== this.key; this.key = k; this.fuelKg = kg; this.freight.set(this.T, this.item, this.trailerOn ? this.cargo : 0, HOLD[this.T.secure] ?? .6); this.dyn.low = this.aid.on.calm ? .6 : 1; this.dyn.setup(this.c, this.trailerOn ? this.T : null, kg, this.trailerOn ? this.cargo : 0, this.cargoH); if (changed && !force) { this.dyn.pin(); this.dyn.settle(this.w); } }

  // Direction selector: 'R' reverse, 'N' neutral, 'D' forward. Reverse and forward only go in when the truck is nearly still
  select(k) {
    const b = this.box, c = this.c; if (k === 'N') { if (!b.neutral) { b.neutral = true; b.locked = false; b.phase = 0; } return ''; } const dir = k === 'R' ? -1 : 1; if (!b.neutral && b.dir === dir) return ''; const roll = this.v * dir; if (roll < -1.2 || (dir < 0 && Math.abs(this.v) > 1.2)) return 'moving'; if (b.mode === 'manual' && c.gearbox.type !== 'at' && b.pedal <= .55) { b.grind = .4; return 'clutch'; }
    b.dir = dir; b.i = dir < 0 ? 0 : Math.abs(this.v) < 1.2 ? c.gearbox.crawlers.length : this.fit(); b.neutral = false; b.locked = false; b.phase = 0; return '';
  }
  get lane() { return this.box.neutral ? 'N' : this.box.dir < 0 ? 'R' : 'D'; }
  // Gear lever: +1 up, -1 down, through reverse, neutral and forward gears
  shiftBy(d) {
    const b = this.box, c = this.c, L = b.list(c), slow = Math.abs(this.v) < 1.2; if (b.mode === 'auto') { b.mode = 'seq'; } if (b.phase) return 'busy';
    const foot = b.mode !== 'manual' || c.gearbox.type === 'at' || b.pedal > .55, go = (dir, i) => { if (dir === b.dir && !b.neutral) { const ok = foot || Math.abs(this.eng.rpm - b.rpmAt(c, i, this.v)) < 90; if (!ok) { b.grind = .4; return 'clutch'; } if (b.rpmAt(c, i, this.v) > c.engine.cut + 60) return 'overspeed'; if (b.mode === 'manual' && b.pedal > .3) { b.i = i; b.since = 0; return ''; } b.ask(c, i, 'driver'); return ''; } if (!foot) { b.grind = .4; return 'clutch'; } b.dir = dir; b.i = i; b.neutral = false; b.locked = false; return ''; };
    if (b.neutral) return d > 0 ? go(1, slow ? c.gearbox.crawlers.length : this.fit()) : slow ? go(-1, 0) : 'moving'; const i = b.i + d * b.dir; if (b.dir > 0) { if (i < 0) { b.neutral = true; b.locked = false; return ''; } if (i >= L.length) return ''; return go(1, i); } if (i < 0) { b.neutral = true; return ''; } if (i >= L.length) return ''; return go(-1, i);
  }
  // H-pattern lever. Positions 1 to 3 are the low range and 4 to 6 the high range, each with a low and a high split (hi = 0 or 1),
  // C is the crawler, R reverse and 0 neutral. Called every frame: a gear that will not go in grinds until the clutch is down
  lever(p, hi = 0) {
    const b = this.box, c = this.c, B = c.gearbox, at = B.type === 'at', v = Math.abs(this.v); if (b.mode === 'auto' || b.phase) return '';
    if (!p || p === '0') { if (!b.neutral) { b.neutral = true; b.locked = false; } return ''; }
    const dir = p === 'R' ? -1 : 1, L = dir < 0 ? B.rev : B.list, i = clamp(p === 'R' ? hi : p === 'C' ? Math.min(hi, Math.max(0, B.crawlers.length - 1)) : at ? p - 1 : B.crawlers.length + (p - 1) * 2 + hi, 0, L.length - 1);
    if (!b.neutral && b.dir === dir && b.i === i) return ''; if (b.dir !== dir && v > 1.2) return 'moving';
    const want = v / c.R * Math.abs(L[i].r) * c.final * RPM; if (b.mode === 'manual' && !at && b.pedal <= .55 && Math.abs(this.eng.rpm - want) > 90) { b.grind = .4; b.neutral = true; b.locked = false; return 'clutch'; } if (want > c.engine.cut + 60) return 'overspeed';
    if (b.dir === dir && v > 1.2 && (b.mode !== 'manual' || at)) { b.ask(c, i, 'driver'); return ''; }
    b.dir = dir; b.i = i; b.neutral = false; b.locked = false; b.since = 0; return '';
  }
  // Splitter: half a gear up from the low split, half a gear down from the high split
  splitter() { const b = this.box, g = b.gear(this.c); return g?.main && b.dir > 0 ? this.shiftBy(g.split === 'low' ? 1 : -1) : 'none'; }
  fit() { const L = this.c.gearbox.list; let k = 0; for (let i = 0; i < L.length; i++) if (this.box.rpmAt(this.c, i, this.v) > 1050) k = i; return k; }
  setNeutral() { const b = this.box; b.neutral = !b.neutral; b.locked = false; b.phase = 0; if (!b.neutral && b.dir > 0) b.i = Math.abs(this.v) < 1.2 ? this.c.gearbox.crawlers.length : this.fit(); }

  step(dt, inp) {
    const c = this.c, d = this.dyn, b = this.box, e = this.eng, v = this.v, W = this.w; this.load_(); this.steps++;
    // Pedals. The accelerator always drives in the selected direction and the brake only ever brakes
    let gas = inp.gas, brake = inp.brake; const auto = b.mode === 'auto'; if (gas > .1 && this.park && inp.any && !b.neutral) this.park = false; if (this.cruise && (inp.brake > .025 || inp.hand || inp.clutch > .3 || v < 3 || b.neutral)) this.cruise = 0;
    b.pedal = inp.clutch ?? 0; b.grind = Math.max(0, b.grind - dt); const hand = inp.hand ? 1 : 0; this.hand = toward(this.hand ?? 0, hand, dt * 4); const alive = e.running && this.fuel > 0;
    // Road load as the truck's computer sees it: slope, rolling resistance and air
    const A = d.A, m = this.mass; let sl = 0, rr = 0, Nt = 0, mu = 0; for (const w of d.w) { sl += w.N * (w.gx * Math.sin(A.yaw) + w.gz * Math.cos(A.yaw)); rr += w.N * w.surf.crr * w.roll; Nt += w.N; mu += w.N * w.surf.mu; } A.sl = Nt ? sl / Nt : 0; this.gradeS = ease(this.gradeS ?? A.sl, A.sl, 5, dt); this.muAvg = Nt ? mu / Nt : .8; this.rr = rr; const drag = .6 * (c.tractor.cda + (this.trailerOn ? this.T.cda : 0)) * v * v; this.dragF = drag; this.resist = m * G0 * this.gradeS * b.dir + rr + drag;
    this.kickT = gas > .97 ? this.kickT + dt : 0; const S = { c, dyn: d, box: b, eng: e, truck: this, world: W, v, gas: alive ? gas : 0, brake, stage: this.retard, stages: this.stages, cruise: this.cruise, resist: this.resist, mass: m, dir: b.dir, park: this.park, drive: this.drive, lock: this.diff, mu: this.muAvg }, o = this.aid.step(dt, S); gas = o.gas; this.pedals.gas = gas; this.pedals.brake = o.extra > 0 ? Math.max(brake, Math.min(1, o.extra / 8)) : brake; this.pedals.clutch = b.pedal; const stage = gas > .04 ? 0 : o.stage; this.stageOn = stage;
    // Gearbox and clutch
    let shaft = 0; for (const w of d.dw) shaft += w.om / d.dw.length; const gs = { v: b.dir > 0 ? v : -v, gas, brake: o.brake, grade: this.gradeS * b.dir, mass: m, resist: this.resist, accel: this.accel * b.dir, retard: Math.max(stage, this.ebrake && gas <= .04 ? 2 : 0), kick: this.kickT > .35 && this.kickT < .9, shaft: shaft, hold: this.park || o.brake > .3 && gas < .3 }; if (auto && e.running && !this.park && !b.neutral) b.decide(c, e, gs, dt); const g = b.step(dt, c, e, gs);
    // Engine and retarder
    const ret = v * b.dir > .5 ? retarder(c, stage, shaft, e.temp, this.dmg.use.gearbox) : { T: 0, W: 0 }; this.retT = ret.T; const T = e.step(dt, c.engine, gas, { hold: g.hold, exhaust: g.sync || this.ebrake && gas <= .04 ? 1 : stage ? stage / (this.stages || 1) : 0, cut: Math.max(o.cut, g.cut), fuel: this.fuel > 0, open: g.cap < 1 || !g.G });
    Object.assign(d.drv, { Te: T, Ie: c.engine.inertia, we: e.w, G: g.G, cap: g.cap, mult: g.mult, ret: Math.abs(ret.T), lock: this.diff }); d.drv.eta = c.tractor.drive * (d.lossy ?? 1);
    this.brk.step(dt, c, d, e, { pedal: o.brake, extra: o.extra, park: this.park, hand: this.hand, abs: this.aid.on.abs, ebs: this.aid.on.ebs, v, air: this.hook.air });
    this.steering(dt, inp, v); this.lift = d.lift = ease(this.lift, this.liftOn ? 1 : 0, 1.4, dt);
    // Move
    A.vy0 = A.vy; A.vp0 = A.vp; const e0 = d.w.map(w => w.F); d.free = this.trailerOn ? this.freight.step(dt, d.B, this.outside) : null; if (d.free && this.hook.legs > .25 && Math.abs(v) > .25) { d.free.Ff -= Math.sign(v) * 9000 * this.hook.legs; this.dmg.hurt('tBody', dt * .004 * Math.abs(v)); } d.step(dt, SUB, W); e.w = d.drv.we; this.drive = d.dw.reduce((s, w) => s + w.Fx, 0) * b.dir; this.clutchT = d.drv.T;
    this.accel = ease(this.accel, A.af, 9, dt); this.lat = ease(this.lat, A.al, 9, dt); this.spin += shaft * dt;
    this.cabin(dt); this.books(dt, ret, o); this.collide(dt); this.watch(dt, e0); this.dmg.step(dt, this); this.dmg.apply(this); this.a = this.b; this.pose(dt);
  }
  // Steering wheel: limited hand speed. A key can only be fully on, so at speed it asks for a side force the truck can hold, up to 1.6 times
  // that without steering help. Sticks and the mouse get more room, a real wheel is never limited. A tap turns gently, a held key faster. Let go, and the tyres pull it straight over about
  // three metres of rolling, so it stays put at a standstill. Easy handling turns the wheel faster and compares the turn made with the turn asked for, so the truck
  // answers the same with any load and at any speed
  steering(dt, inp, v) {
    const K = this.c.steer, wb = this.c.wb, u = Math.abs(v), assist = (this.engine ? 1 : .35) * (1 - .4 * this.dmg.use.steering), calm = this.aid.on.calm ? 1 : 0, most = calm ? lerp(K.lateral, K.quick ?? 4.8, smooth(8, 16, u)) : K.lateral, side = this.aid.on.esc ? Math.min(most, tipping(this.dyn) * G0 * .76, Math.max(1.2, this.muAvg * G0 * (calm ? .58 : .5))) : K.lateral, help = inp.steerHelp ?? 1, top = calm ? tipping(this.dyn) * G0 * (inp.analog ? .84 : .76) : 99, force = Math.min(side * (inp.analog ? lerp(4, 1.5, help) : lerp(1.6, 1, help)), top); let t, r;
    if (inp.angle != null) { t = clamp(inp.angle, -1, 1) * K.lock; r = K.rate * 1.25; } else { const lim = Math.min(K.lock, Math.atan(wb * force / Math.max(u * u, .1)) + .0055 * force); t = inp.steer * lim; if (calm && u > 5) { const want = inp.steer * force, miss = clamp(want - u * this.dyn.A.r, -3, 3), same = Math.abs(inp.steer) > .02 && inp.steer * (this.sumS ?? 0) >= 0; if (!same) this.sum = 0; this.sumS = Math.abs(inp.steer) > .02 ? inp.steer : 0; this.sum = clamp((this.sum ?? 0) + miss * dt * .04, -.045, .03); this.trim = clamp(toward(this.trim ?? 0, clamp(miss * .012, -.03, .03) + this.sum, dt * .2), -.05, .05); t = Math.abs(inp.steer) < .02 ? clamp(-u * this.dyn.A.r * .006, -.02, .02) : Math.sign(t) * clamp(Math.abs(t) + this.trim * Math.sign(t), 0, K.lock); } else this.trim = 0; const back = Math.abs(inp.steer) < .02, way = back ? 0 : Math.sign(inp.steer); this.held = way && way === this.way ? this.held + dt : 0; this.way = way; r = inp.analog ? K.rate * 1.2 : back ? Math.min(.42, Math.min(.05, u * .03) + Math.abs(this.steerT) * u / 3) * (inp.steerBack ?? 1) : lerp(.68, calm ? .5 : .17, smooth(1, 24, u)) * (calm ? 1 : .4 + .6 * Math.min(1, this.held / .4)) * (Math.sign(t) !== Math.sign(this.steerT) ? 1.7 : 1); r *= inp.steerSpeed ?? 1; }
    this.steerT = toward(this.steerT, t, r * assist * dt); this.dyn.steer = this.steerT;
    // Easy handling at speed: the whole truck also moves over sideways, trailer and all, the moment a key goes down, and stops moving over the moment it is let go. Every axle points a few
    // degrees to that side and the direction of travel turns with them, as far as the grip of the road allows. Without it a loaded truck needs a second before it has moved one metre
    const D = this.dyn, ask = inp.angle != null ? clamp(t / Math.max(.02, Math.atan(wb * force / Math.max(u * u, .1)) + .0055 * force), -1, 1) : inp.steer, grip = Math.min(1, this.muAvg / .75), want = calm && v > 0 ? ask * Math.min(.1, 2.3 / Math.max(u, 1)) * smooth(4, 10, u) * grip * assist : 0, was = D.crab;
    D.crab = toward(was, want, Math.min(.6, 6.5 * grip / Math.max(u, 1)) * dt); const q = D.crab - was; if (q && v > 2) for (const b of D.on ? [D.A, D.B] : [D.A]) { const x = b.vx, c = Math.cos(q), s = Math.sin(q); b.vx = x * c + b.vz * s; b.vz = b.vz * c - x * s; }
  }
  // The cab floats on its own springs above the chassis
  cabin(dt) {
    const A = this.dyn.A, q = this.sway, K = this.c.cab, run = (x, v, [f, z], a, L, st, k, c) => { const w = 2 * Math.PI * f, d = Math.abs(q[x]) - L * st, s = Math.sign(q[x]); /* rubber stops: beyond the share st of the travel L they add stiffness k and damping c */ q[v] += dt * (-w * w * q[x] - 2 * z * w * q[v] + a * w * w - (d > 0 ? k * d * s + c * q[v] : 0)); q[x] += dt * q[v]; if (Math.abs(q[x]) > L) { q[x] = L * s; if (q[v] * s > 0) q[v] = 0; } }; const az = clamp((A.vy - A.vy0) / dt + 2.6 * (A.vp - A.vp0) / dt, -25, 25); this.aZ = ease(this.aZ, az, 60, dt);
    run('p', 'vp', K.pitch, clamp(A.af, -12, 12) * .0072 - this.aZ * .0006, .1, .8, 700, 16); run('r', 'vr', K.roll, clamp(A.al, -10, 10) * .0068, .09, .8, 700, 16); const wh = 2 * Math.PI * K.heave[0]; run('h', 'vh', K.heave, -this.aZ / (wh * wh), .065, .12, 40, 14);
  }
  // Fuel, heat, air, oil, electrics and trip computer
  books(dt, ret, o) {
    const e = this.eng, c = this.c, km = Math.abs(this.v) * dt / 1000, l = e.rate * dt / DIESEL; this.fuel = Math.max(0, this.fuel - l * BURN / c.tank); this.litres += l; this.odo += km; this.trip += km; if (Math.abs(this.v) > .5) this.tripT += dt; this.avg = this.tripT > 1 ? this.trip / this.tripT * 3600 : 0; this.lph = ease(this.lph, e.rate / DIESEL * 3600, 3, dt); this.inst = this.kmh > 4 ? this.lph / this.kmh * 100 : 0;
    this.use = this.trip > .3 && this.litres > .05 ? this.trip / this.litres : this.use; this.l100 = 100 / Math.max(this.use, .1); this.range = this.fuel * c.tank * this.use / BURN; e.heat(dt, c.engine, this.kmh, this.outside, ret.W);
    const run = e.running; this.oil = ease(this.oil, e.rpm > 60 ? .4 * e.rpm / c.engine.idle + (run ? 1.2 : 0) + 2.7 * clamp((e.rpm - c.engine.idle) / 900, 0, 1) - Math.max(0, e.temp - 90) * .02 : 0, 4, dt); this.volt = ease(this.volt, e.state === 'crank' ? 21.5 : run ? 28.1 : 24.6, e.state === 'crank' ? 12 : 2, dt);
  }
  // Slides, cargo, rough ground and rollover
  watch(dt) {
    const d = this.dyn, A = d.A, B = d.B; let k = 0, off = 0, n = 0; for (const w of d.w) { if (w.N > 500) { const s = Math.hypot(w.R * w.om - w.vf, w.vl); k = Math.max(k, clamp((w.rho - .85) * .8, 0, 1) * clamp(s / 1.2, 0, 1)); } if (!w.trail) { off += w.loose ? 1 : 0; n++; } }
    this.skid = k > this.skid ? ease(this.skid, k, 14, dt) : Math.max(0, this.skid - dt * 2.5); this.offroad = ease(this.offroad, off / n, 6, dt); this.hit = Math.max(0, this.hit - dt * 2); this.touch = Math.max(0, (this.touch ?? 0) - dt); if (!this.touch) this.dmg.ep = 0;
    if (d.jack > .15) { if (this.hit < .3) { this.hit = Math.min(1, .3 + d.jack); this.dmg.hurt('body', d.jack * .06); this.w.onHit(1 + d.jack * 3, 0); } } d.jack = 0;
    if (this.trailerOn) { let h = 0; const L = Math.abs(B.al), z = Math.abs((B.vy - (this.bvy ?? B.vy)) / dt); this.bvy = B.vy; this.jolt = ease(this.jolt ?? 0, z, 30, dt); if (this.touch <= 0 && L > 3.4 && this.kmh > 12) h += (Math.min(L, 9) - 3.4) * .03; if (this.touch <= 0 && B.af < -6.6) h += .012; if (this.jolt > 7) h += (this.jolt - 7) * .012; if (this.freight.liquid) h = 0; else if (this.item) h *= Math.max(.2, 1.3 - this.freight.hold * this.freight.tight * .5); if (B.lie) h += .3; if (this.freight.hurt) { this.cargoDamage = Math.min(1, this.cargoDamage + this.freight.hurt); this.freight.hurt = 0; } this.cargoDamage = Math.min(1, this.cargoDamage + h * dt); }
    if (!this.rolled && (Math.abs(A.roll) > .75 || (d.on && Math.abs(B.roll) > .75))) { this.rolled = true; this.dmg.hurt('body', .4); this.dmg.hurt('suspension', .2); this.eng.stop(); this.w.onEvent?.('rolled'); }
  }

  circles() { const d = this.dyn, o = []; for (const f of this.spec.circles) o.push([d.A.x + d.A.s * (f - d.A.cg), d.A.z + d.A.c * (f - d.A.cg), 1.25, f, d.A]); if (this.trailerOn) { const T = this.T, r = T.halfWidth, z0 = -.32, z1 = T.back + r, n = Math.ceil((z0 - z1) / 2.2), put = (f, l, q) => o.push([d.B.x + d.B.s * (f - d.B.cg) + d.B.c * l, d.B.z + d.B.c * (f - d.B.cg) - d.B.s * l, q, f, d.B]); for (let i = 0; i <= n; i++) put(z0 + (z1 - z0) * i / n, 0, r); for (const l of [-1, 1]) put(T.back + .3, l * (r - .3), .3); } return o; }
  collide(dt) { this.dyn.frames(); for (const q of this.circles()) { const p = this.w.push(q[0], q[1], q[2], q[4] === this.dyn.A && q[3] < this.c.wb * .75); if (p) this.impact(q, p, dt); } }
  // Collision impulse with friction. Mostly crushes rather than bounces, and works on whichever body was struck
  impact([cx, cz, rad, f, b], [nx, nz, depth, soft = 0, ov = 0, other], dt) {
    const px = cx - nx * rad, pz = cz - nz * rad, rx = px - b.x, rz = pz - b.z, vx = b.vx + b.r * rz, vz = b.vz - b.r * rx, vn = vx * nx + vz * nz - ov, tr = b === this.dyn.B, mo = other?.d ? (other.mass ??= clamp(other.d.len * other.d.wid * 190, 180, 15000)) : 0;
    // Position first: ease the bodies apart without adding speed
    const cr = rx * nz - rz * nx, k = 1 / b.m + cr * cr / b.I, give = mo ? b.m / (b.m + mo) : 0, push = Math.min(depth, .12) * .35 * (1 - give) / k; if (give) other.move?.(-nx * Math.min(depth, .12) * .5 * give, -nz * Math.min(depth, .12) * .5 * give); b.x += nx * push / b.m; b.z += nz * push / b.m; b.yaw = wrap(b.yaw - cr * push / b.I);
    this.touch = .6; if (vn < 0) { const J = -(1.05) * vn / (k + (mo ? 1 / mo : 0)), tx = -nz, tz = nx, vt = vx * tx + vz * tz, ct = rx * tz - rz * tx, Jt = clamp(-vt / (1 / b.m + ct * ct / b.I), -.35 * J, .35 * J), jx = nx * J + tx * Jt, jz = nz * J + tz * Jt; b.vx += jx / b.m; b.vz += jz / b.m; b.r += (jx * rz - jz * rx) / b.I; if (mo) other.shove?.(-(nx * J) / mo, -(nz * J) / mo);
      const f3 = this.dyn.A, side = rx * f3.c - rz * f3.s, nf = -(nx * b.s + nz * b.c); this.dmg.scrape(Math.abs(vt) * dt, tr, side); const e = Math.max(0, -vn - .8), share = mo ? Math.min(1, mo / b.m * 1.6) : 1; if (e > 0) this.dmg.hit(e, { f, wb: this.c.wb, trailer: tr, left: Math.abs(side) < .3 ? 0 : Math.sign(side), nf, k: share }); if (e > 0 && this.hit < .3) { this.hit = Math.max(.6, Math.min(1, .3 + e / 6) * share);  this.cargoDamage = Math.min(1, this.cargoDamage + e * .008 * share); this.w.onHit(e * (mo ? Math.max(.5, share) : 1), soft); } }
  }

  // Work out where everything is for drawing. The truck body hangs between the ground plane under the wheels and its springs
  pose(dt) {
    const d = this.dyn, A = d.A, B = d.B, W = d.w, o = { yaw: A.yaw, tyaw: B.yaw }, s = Math.sin(A.yaw), cs = Math.cos(A.yaw), n = this.c.axles.length, wb = this.c.wb; o.x = A.x - s * A.cg; o.z = A.z - cs * A.cg;
    let gf = 0, zf = 0, nf = 0, gr = 0, nr = 0, zr = 0, rl = 0; for (let i = 0; i < n; i++) { const r = W[2 * i], l = W[2 * i + 1], y = (r.g1 + l.g1) / 2; rl += Math.atan2(l.g1 - r.g1, 2 * l.b) / n; if (r.steer) { gf += y; zf += r.z0; nf++; } else if (r.drive) { gr += y; zr += r.z0; nr++; } } gf /= nf; zf /= nf; gr /= nr; zr /= nr; const pp = Math.atan2(gf - gr, zf - zr), P = this.plane ??= { p: pp, r: rl, y: gr - zr * pp }, k = dt >= 1 ? 1e4 : 18; P.p = ease(P.p, pp, k, dt); P.r = ease(P.r, rl, k, dt); P.y = lerp(P.y + this.v * Math.sin(P.p) * (dt >= 1 ? 0 : dt), gr - zr * Math.sin(P.p), 1 - Math.exp(-k * dt));
    const by = d.heightAt(A, -A.cg), rigid = this.spec.rigid ? 1 : smooth(.12, .35, Math.abs(A.roll - P.r)); o.pitch = lerp(P.p, A.pitch, rigid); o.roll = lerp(P.r, A.roll, rigid); o.y = lerp(P.y, by + HSoff(A), rigid); o.sp = A.pitch - o.pitch; o.sr = A.roll - o.roll; o.sh = by + HSoff(A) + wb / 2 * Math.sin(A.pitch) - o.y - wb / 2 * Math.sin(o.pitch);
    o.travel = this.c.axles.map((a, i) => [0, 1].map(j => { const w = W[2 * i + j], h = w.u + w.dn - o.y - w.z0 * Math.sin(o.pitch) - w.b * Math.sin(o.roll) - .9 * (1 - Math.cos(o.roll)) * rigid; return clamp(h, -.16, .16) * (a.lift ? 1 - this.lift : 1); })); o.ttravel = this.ttravel.map((_, i) => [0, 1].map(j => { const w = W[2 * n + 2 * i + j]; return w ? clamp(w.x, -.16, .16) : 0; }));
    o.ty = this.trailerOn ? d.heightAt(B, -B.cg) + HSoff(B) : o.y; o.tpitch = this.trailerOn ? B.pitch : 0; o.troll = this.trailerOn ? B.roll : 0; const q = this.sway; o.cabP = q.p; o.cabR = q.r; this.vib = this.eng.w > 5 ? Math.sin(this.spinE = ((this.spinE ?? 0) + this.eng.w * dt * .5) % 6.2832) * .0004 * (1 + this.eng.load) : 0; o.cabH = q.h + this.vib; o.steer = d.steer; o.kx = this.trailerOn ? B.x + Math.sin(B.yaw) * B.hh - A.x - Math.sin(A.yaw) * A.hh : 0; o.kz = this.trailerOn ? B.z + Math.cos(B.yaw) * B.hh - A.z - Math.cos(A.yaw) * A.hh : 0; this.b = o;
  }
  copy(o) { return { ...o, travel: o.travel?.map(q => [...q]), ttravel: o.ttravel?.map(q => [...q]) }; }
  present(t) { const a = this.a, b = this.b; for (const k of POSE) this[k] = a[k] + (b[k] - a[k]) * t; for (const k of TURN) this[k] = wrap(a[k] + wrap(b[k] - a[k]) * t); for (const k of ['travel', 'ttravel']) b[k].forEach((q, i) => { for (const j of [0, 1]) this[k][i][j] = lerp(a[k]?.[i]?.[j] ?? q[j], q[j], t); }); }
}
const HSoff = b => .9 * (1 - Math.cos(b.roll)); // the body leans about a point above the axles
