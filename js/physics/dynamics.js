// Forces and motion. The tractor and the trailer are separate rigid bodies joined by the fifth wheel.
// Each body moves in the ground plane (x, z, yaw) and rides on its own springs (heave, pitch, roll). Every wheel spins,
// moves on its axle and grips on its own. Contacts, brakes, clutch and kingpin are solved together as impulses,
// so the truck can stand still on a hill, lock a wheel or spin one without any special cases.
// Body space: a = metres ahead of the centre of gravity, b = metres to the left. Left turns are positive.
import { G0, RHO, clamp, wrap } from './maths.js';
import { SURFACES, curve } from './surfaces.js';

const JACK = 1.42, IT = 8, VMIN = .05, STOP = 1.6e6, HS = .9;
const body = () => ({ m: 1, I: 1, x: 0, z: 0, yaw: 0, vx: 0, vz: 0, r: 0, s: 0, c: 1, ms: 1, Ip: 1, Ir: 1, h: 1, Y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0, Hf: 0, Hl: 0, Mp: 0, Mr: 0, ax: 0, ay: 0, az: 0, front: 0, back: 0, half: 1.25, top: 3.8, lie: 0, af: 0, al: 0, sl: 0 });

export class Dynamics {
  constructor() { this.A = body(); this.B = body(); this.w = []; this.on = false; this.hx = 0; this.hz = 0; this.kin = 0; this.Pf = 0; this.Pl = 0; this.steer = 0; this.crab = 0; this.lift = 0; this.drv = { Te: 0, Ie: 3, we: 60, G: 0, eta: .93, cap: 0, mult: 1, ret: 0, lock: false, X: 0, slip: 0 }; this.wind = { x: 0, z: 0 }; this.mu = 1; this.toe = 0; this.jack = 0; this.level = 1; }
  // Build both bodies from the vehicle data and the current load
  setup(c, trailer, fuel, cargo, cargoH) {
    this.cfg = c; const A = this.A, old = this.w, m = c.mass + fuel, share = c.tractor.frontShare, g0 = share * c.wb, K = c.tractor.inertia;
    A.cg = (c.mass * g0 + fuel * c.fuel.x) / m; A.m = m; A.I = m * K.yaw ** 2; A.h = c.tractor.cog; const un = c.axles.reduce((s, a) => s + a.unsprung, 0); A.ms = m - un; A.Ip = A.ms * K.pitch ** 2; A.Ir = A.ms * K.roll ** 2; A.half = c.tractor.halfWidth; A.top = c.tractor.height; A.hh = c.hitch - A.cg; A.As = c.tractor.side ?? 13; A.hp = 2.05; A.xp = c.wb - A.cg + .1; A.gust = 0;
    const mk = (B, a, i, z, x, trail) => { const q = old.find(o => o.trail === trail && o.axle === i && o.left === (x > 0)) ?? { u: 0, vu: 0, om: 0, ang: 0, Jx: 0, Jy: 0, rho: 0, N: 0, F0: a.design, temp: 32, abs: 1, tcs: 0, esc: 0, g: 0, g0: 0, gx: 0, gz: 0, surf: { ...SURFACES.asphalt }, x: 0, F: 0, Fx: 0, Fy: 0, kappa: 0, alpha: 0, fr: 0, bt: 0, grip: 1, sus: 1, roll: 1, fresh: true }; const dual = a.dual || trail;
      return Object.assign(q, { B, trail, axle: i, a: z, b: x, z0: z + (trail ? 0 : A.cg), left: x > 0, cfg: a, steer: !!a.steer, turn: !!(a.steer || a.turns), drive: !!a.drive && !trail, lifts: !!a.lift, R: c.R, I: c.tyre.inertia * (dual ? 2.1 : 1.1), kt: c.tyre.k * (dual ? c.tyre.dual : 1), ct: c.tyre.damp * (dual ? 1.75 : 1), Nr: c.tyre.load * (dual ? 1.75 : 1), mu0: a.unsprung / 2, dn: a.design / (c.tyre.k * (dual ? c.tyre.dual : 1)), rc: trail ? .72 : a.steer ? .52 : .70 }); };
    this.w = c.axles.flatMap((a, i) => [mk(A, a, i, a.z - A.cg, -a.track, false), mk(A, a, i, a.z - A.cg, a.track, false)]);
    this.on = !!trailer; if (trailer) { const B = this.B, T = trailer, M = T.mass + cargo, k = T.inertia; this.T = T; B.cg = (T.mass * T.massAt + cargo * T.cargoAt) / M; B.h = (T.mass * T.cog + cargo * (cargoH ?? T.cargoH)) / M * (this.low ?? 1); const pa = T.mass * (T.massAt - B.cg) ** 2 + cargo * (T.cargoAt - B.cg) ** 2, un = T.axles.length * T.axle.unsprung; B.m = M; B.I = M * k.yaw ** 2 + pa; B.ms = M - un; B.Ip = B.ms * k.pitch ** 2; B.Ir = B.ms * k.roll ** 2; B.half = T.halfWidth; B.top = T.height; B.hh = -B.cg; { const top = Math.max(/flat|skeletal|low|logs/.test(T.body) ? T.deck + .45 : T.height, cargo > 500 ? Math.min(4.6, (cargoH ?? T.cargoH) * 2 - 1.2) : 0), len = (T.front ?? 1) - (T.back ?? -12); B.As = Math.max(3, len * (top - 1)); B.hp = (top + 1) / 2; B.xp = ((T.front ?? 1) + (T.back ?? -12)) / 2 - B.cg; B.gust = 0; }
      for (const [i, z] of T.axles.entries()) this.w.push(mk(B, T.axle, i, z - B.cg, -T.track, true), mk(B, T.axle, i, z - B.cg, T.track, true)); }
    this.dw = this.w.filter(w => w.drive); this.drv.eta = c.tractor.drive; this.groups = []; // axles that share air through one pipe
    for (const t of [false, true]) for (const l of [false, true]) { const q = this.w.filter(w => w.trail === t && w.left === l && w.cfg.kind === 'air' && (w.drive || t)); if (q.length > 1) this.groups.push(q); }
  }
  // Put everything at rest on the ground and let the springs find their level
  place(x, z, yaw, world, tyaw = yaw) {
    const A = this.A, B = this.B; for (const b of [A, B]) Object.assign(b, { vx: 0, vz: 0, r: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0, Hf: 0, Hl: 0, Mp: 0, Mr: 0, lie: 0 }); A.yaw = yaw; A.x = x + Math.sin(yaw) * A.cg; A.z = z + Math.cos(yaw) * A.cg; B.yaw = tyaw; this.pin(); for (const w of this.w) Object.assign(w, { vu: 0, om: 0, Jx: 0, Jy: 0, rho: 0, abs: 1, tcs: 0, esc: 0, fr: 0, fresh: true }); this.hx = this.hz = this.kin = 0; this.settle(world);
  }
  pin() { if (!this.on) return; const A = this.A, B = this.B, hx = A.x + Math.sin(A.yaw) * A.hh, hz = A.z + Math.cos(A.yaw) * A.hh; B.x = hx - Math.sin(B.yaw) * B.hh; B.z = hz - Math.cos(B.yaw) * B.hh; }
  settle(world) {
    this.frames(); this.sample(world, 1); const mean = t => { const q = this.w.filter(w => w.trail === t); return q.reduce((s, w) => s + w.g, 0) / q.length; }; this.A.Y = mean(false); if (this.on) this.B.Y = mean(true);
    for (const w of this.w) { w.u = w.g - w.dn; w.vu = 0; w.fresh = true; } this.sample(world, 1); this.level = 60; for (let i = 0; i < 700; i++) { this.vertical(1 / 240, 1); for (const b of [this.A, this.B]) { b.vy *= .97; b.vp *= .97; b.vr *= .97; } } this.level = 1; for (const b of [this.A, this.B]) b.vy = b.vp = b.vr = 0;
  }
  frames() { for (const b of [this.A, this.B]) { b.s = Math.sin(b.yaw); b.c = Math.cos(b.yaw); } }
  speed() { const A = this.A; return A.vx * A.s + A.vz * A.c; }
  setSpeed(v) { for (const b of [this.A, this.B]) { b.vx = Math.sin(b.yaw) * v; b.vz = Math.cos(b.yaw) * v; b.r = 0; } for (const w of this.w) w.om = v / w.R; }
  // Ground height, slope and surface under every wheel, once per physics step
  sample(world, dt) { for (const w of this.w) { const B = w.B, x = B.x + B.s * w.a + B.c * w.b, z = B.z + B.c * w.a - B.s * w.b; w.px = x; w.pz = z; world.surface(x, z, w); w.g0 = w.fresh ? w.gy : w.g1; w.g1 = w.gy; w.gv = w.fresh ? 0 : clamp((w.g1 - w.g0) / dt, -3, 3); w.g = w.g0; w.fresh = false; } }
  heightAt(B, a, b = 0) { return B.Y + a * Math.sin(B.pitch) + b * Math.sin(B.roll); }

  // Springs, dampers, anti-roll bars, tyres as vertical springs, body heave, pitch and roll
  vertical(dt, f) {
    const { A, B } = this; let tag = 0; for (const w of this.dw) tag += w.F0 / this.dw.length * .62; for (const g of this.groups) { let s = 0; for (const w of g) s += w.x; s /= g.length; for (const w of g) w.xm = s; }
    for (const b of this.on ? [A, B] : [A]) { b.sp = Math.sin(b.pitch); b.cp = Math.cos(b.pitch); b.sr = Math.sin(b.roll); b.cr = Math.cos(b.roll); b.Fz = -b.ms * G0; b.Tp = b.Mp; b.Tr = b.Mr; }
    for (let i = 0; i < this.w.length; i++) {
      const w = this.w[i], b = w.B, a = w.cfg, o = this.w[i ^ 1], H = b.Y + w.a * b.sp + w.b * b.sr + HS * (1 - b.cr), vH = b.vy + w.a * b.cp * b.vp + (w.b * b.cr + HS * b.sr) * b.vr, x = w.u + w.dn - H, v = w.vu - vH, up = w.lifts ? this.lift : 0; w.x = x; w.v = v;
      let F; if (a.kind === 'air') { const q = clamp(w.xm ?? x, -a.down, a.bag * .75); if (w.lifts) w.F0 = tag * (1 - up); else w.F0 = clamp(w.F0 + Math.sign(q) * Math.max(0, Math.abs(q) - .006) * a.design * .9 * this.level * dt, a.design * .06, a.design * 2.3); F = w.F0 * (a.bag / (a.bag - q)) ** 1.3 + (x - q) * a.design * .8; } else F = a.design + a.stiff * x;
      F = Math.max(0, F) * w.sus + (v > 0 ? a.bump : a.rebound) * v * w.sus; const t = 2 * Math.abs(w.b), bar = a.bar * (x - o.x) / t / t; F += bar; if (x > a.up) F += STOP * (x - a.up) + Math.max(0, v) * 2.2e4; else if (x < -a.down) F += STOP * (x + a.down); w.F = F;
      if (this.level > 1) w.g = w.g1; else w.g = w.g0 + (w.g1 - w.g0) * f; const d = w.g - w.u - (w.flat ? .07 : 0); w.N = d > 0 ? Math.max(0, w.kt * d + w.ct * (w.gv - w.vu)) : 0; w.d = d;
      const side = (w.Fy * Math.cos(w.dl ?? 0) + o.Fy * Math.cos(o.dl ?? 0)) * w.rc / t * (w.left ? 1 : -1); w.vu += dt * (w.N - F - w.mu0 * G0 + side + up * w.mu0 * G0 * 2.6) / w.mu0; w.un = w.u + dt * w.vu;
      b.Fz += F; b.Tp += F * (w.a * b.cp + b.h * b.sp); b.Tr += F * (w.b * b.cr + b.h * b.sr);
    }
    for (const w of this.w) w.u = w.un;
    for (const b of this.on ? [A, B] : [A]) { if (Math.abs(b.roll) > .3) this.sideContact(b, dt); else b.lie = 0; b.vy += dt * b.Fz / b.ms; b.vp += dt * b.Tp / b.Ip; b.vr += dt * b.Tr / b.Ir; }
    if (this.on) { // the kingpin carries the trailer nose; the fifth wheel plate resists relative roll
      const err = this.heightAt(A, A.hh) - this.heightAt(B, B.hh), rel = A.vy + A.hh * A.cp * A.vp - B.vy - B.hh * B.cp * B.vp, k = 1 / A.ms + A.hh ** 2 / A.Ip + 1 / B.ms + B.hh ** 2 / B.Ip, P = (rel + err * .15 / dt) / k; A.vy -= P / A.ms; A.vp -= P * A.hh / A.Ip; B.vy += P / B.ms; B.vp += P * B.hh / B.Ip; this.kin = P / dt;
      const e = B.yaw - A.yaw, g = Math.cos(e), q = Math.sin(e), T = clamp((A.roll - B.roll * g - B.pitch * q) * 1.1e6 + (A.vr - B.vr * g - B.vp * q) * 3.5e4, -1.8e5, 1.8e5); A.vr -= dt * T / A.Ir; B.vr += dt * T * g / B.Ir; B.vp += dt * T * q / B.Ip; }
    for (const b of this.on ? [A, B] : [A]) { b.Y += dt * b.vy; b.pitch = clamp(b.pitch + dt * b.vp, -.8, .8); b.roll = clamp(b.roll + dt * b.vr, -1.75, 1.75); }
  }
  // A body lying on its side rests on its edges
  sideContact(b, dt) { let g = 0, n = 0, L = 0; for (const w of this.w) if (w.B === b) { g += w.g; n++; } g /= n; for (const s of [-1, 1]) for (const q of [.9, b.top]) { const p = g - (b.Y + s * b.half * b.sr + q * b.cr); if (p <= 0) continue; const arm = s * b.half * b.cr - (q - b.h) * b.sr, v = b.vy + arm * b.vr, F = clamp(5e5 * p - 6e4 * v, 0, b.ms * 40); b.Fz += F; b.Tr += F * arm; L += F; } b.lie = L; }

  // Grip, brakes, driveline and kingpin in the ground plane
  planar(dt) {
    const { A, B, drv: D } = this, W = this.w, list = this.on ? [A, B] : [A], tn = Math.tan(this.steer), rad = Math.abs(tn) > 1e-5 ? this.cfg.wb / tn : 1e9, E = this.on ? this.free : null; this.frames();
    for (const b of list) { b.ox = b.vx; b.oz = b.vz; const sp = Math.hypot(b.vx, b.vz), wx = b.vx - this.wind.x, wz = b.vz - this.wind.z, wf = wx * b.s + wz * b.c, wl = wx * b.c - wz * b.s, Q = .5 * RHO * Math.hypot(wx, wz), F = Q * (b === A ? this.cfg.tractor.cda : this.T.cda) * wf, L = -Q * b.As * wl; b.vx += dt * (L * b.c - F * b.s) / b.m; b.vz += dt * (-L * b.s - F * b.c) / b.m; b.r += dt * L * b.xp / b.I; b.gust = L; b.drag = Math.abs(F); // air drag along the body, and wind from the side at the middle of its side area
      if (E && b === B) { b.vx += dt * (E.Ff * b.s + E.Fl * b.c) / b.m; b.vz += dt * (E.Ff * b.c - E.Fl * b.s) / b.m; } if (b.lie) { const k = Math.max(0, 1 - .55 * b.lie * dt / b.m / Math.max(sp, .05)); b.vx *= k; b.vz *= k; b.r *= k; } }
    for (const w of W) {
      const b = w.B, dl = w.turn ? Math.atan(w.z0 / (rad - w.b)) * (w.lifts ? 1 - this.lift : 1) + (w.steer ? this.toe : 0) + this.crab : this.crab, sd = Math.sin(dl), cd = Math.cos(dl); w.dl = dl; w.fx = b.s * cd + b.c * sd; w.fz = b.c * cd - b.s * sd; w.lx = w.fz; w.lz = -w.fx; w.rx = b.s * w.a + b.c * w.b; w.rz = b.c * w.a - b.s * w.b; w.mf = w.a * sd - w.b * cd; w.ml = w.a * cd + w.b * sd; w.if = (1 / b.m + w.mf ** 2 / b.I) * (w.drive ? this.dw.length : 1); w.il = 1 / b.m + w.ml ** 2 / b.I;
      const N = w.N, s = w.surf; b.vx -= dt * N * w.gx / b.m; b.vz -= dt * N * w.gz / b.m; b.r -= dt * N * (w.gx * w.rz - w.gz * w.rx) / b.I; // gravity along the slope
      const mu = s.mu * clamp(1 - this.cfg.tyre.sens * (N / w.Nr - 1), .72, 1.12) * w.grip * this.mu * (s.crr > .012 ? this.cfg.tyre.loose ?? 1 : s.mu < .7 ? this.cfg.tyre.wet ?? 1 : 1); w.Jm = mu * N * dt; const r = Math.max(w.rho, .02), sec = mu * N * curve(s, r) / r, u = Math.max(Math.abs(w.vf ?? 0), VMIN); w.K0 = dt * sec / (s.kp * u); w.L0 = dt * sec / (s.ap * u); w.K = w.K0 / (1 + w.K0 * w.if); w.L = w.L0 / (1 + w.L0 * w.il); w.w0 = w.om; w.cap = dt * (w.fr + s.crr * N * w.R * w.roll);
      const lim = w.Jm / (Math.hypot(w.Jx, w.Jy) || 1); if (lim < 1) { w.Jx *= lim; w.Jy *= lim; } this.push(w, w.Jx, w.Jy);
    }
    if (this.on) { this.hitchSetup(dt); this.kick(this.hx, this.hz); } const n = this.dw.length, ret = dt * D.ret / n; for (const w of this.dw) w.cap += ret;
    for (let it = 0; it < IT; it++) {
      if (this.on) { this.hitchSolve(); this.stopSolve(); }
      for (const w of W) { this.vel(w); if (!w.drive) { w.uf = w.vf - w.Jx * w.if; this.spin(w, 0); this.push(w, w.J - w.Jx, 0); w.Jx = w.J; } }
      this.driveline(dt);
      for (const w of W) { this.vel(w); const lf = w.vl - w.Jy * w.il; let J = -w.L * lf; const cap = Math.sqrt(Math.max(0, w.Jm ** 2 - w.Jx ** 2)); J = clamp(J, -cap, cap); this.push(w, 0, J - w.Jy); w.Jy = J; }
    }
    if (Math.hypot(A.vx, A.vz) < .006 && Math.abs(A.r) < .002 && W.some(w => w.on === 0 && w.rho < .9 && w.cap > 50 * dt && w.fr > 900 && w.N > 2000)) for (const b of list) b.vx = b.vz = b.r = 0; // held by a brake below its grip limit: truly still
    D.we = Math.max(0, D.wn); D.T = D.X / dt;
    for (const b of list) b.Hf = b.Hl = b.Mr = 0;
    for (const w of W) { this.vel(w); w.om = w.on; w.ang += w.om * dt; const u = Math.max(Math.abs(w.vf), VMIN), s = w.surf; w.kappa = (w.R * w.om - w.vf) / u; w.alpha = w.vl / u; const r = Math.hypot(w.kappa / s.kp, w.alpha / s.ap); w.rho += (Math.min(r, 40) - w.rho) * .6; w.Fx = w.Jx / dt; w.Fy = w.Jy / dt; const b = w.B, sf = -w.N * (w.gx * b.s + w.gz * b.c), sl = -w.N * (w.gx * b.c - w.gz * b.s), cd = Math.cos(w.dl), sd = Math.sin(w.dl), hf = w.Fx * cd - w.Fy * sd + sf, hl = w.Fy * cd + w.Fx * sd + sl; b.Hf += hf; b.Hl += hl; b.Mr += hl * (b.h - w.rc); }
    for (const b of list) { b.Mp = b.Hf * b.h; b.Mr += b.gust * (b.h - b.hp); if (this.on) { const k = b === A ? 1 : -1, px = k * this.hx / dt, pz = k * this.hz / dt, hh = this.cfg.tractor.hitchH; b.Mp += (px * b.s + pz * b.c) * (b.h - hh); b.Mr += (px * b.c - pz * b.s) * (b.h - hh); if (k > 0) { this.Pf = px * b.s + pz * b.c; this.Pl = px * b.c - pz * b.s; } }
      if (E && b === B) { b.Mr += E.Mr; b.Mp += E.Mp; } const ax = (b.vx - b.ox) / dt, az = (b.vz - b.oz) / dt; b.af = ax * b.s + az * b.c; b.al = ax * b.c - az * b.s; b.x += dt * b.vx; b.z += dt * b.vz; b.yaw = wrap(b.yaw + dt * b.r); }
  }
  push(w, jx, jy) { const b = w.B; b.vx += (w.fx * jx + w.lx * jy) / b.m; b.vz += (w.fz * jx + w.lz * jy) / b.m; b.r += (w.mf * jx + w.ml * jy) / b.I; }
  vel(w) { const b = w.B, x = b.vx + b.r * w.rz, z = b.vz - b.r * w.rx; w.vf = x * w.fx + z * w.fz; w.vl = x * w.lx + z * w.lz; }
  // One wheel: spin after torque impulse `t`, grip impulse J, with brakes and rolling resistance as friction
  spin(w, t) {
    const { I, R, K, uf, Jm } = w, q = 1 / (I + R * R * K), go = b => { let o = (b + R * K * uf) * q, J = K * (R * o - uf); w.sl = q; if (J > Jm) { J = Jm; o = (b - R * Jm) / I; w.sl = 1 / I; } else if (J < -Jm) { J = -Jm; o = (b + R * Jm) / I; w.sl = 1 / I; } w.J = J; return o; };
    const b = I * w.w0 + t; let o = go(b); if (w.cap > 0 && o) { const s = Math.sign(o), p = go(b - s * w.cap); if (p * s > 0) o = p; else { o = 0; w.J = clamp(-K * uf, -Jm, Jm); w.sl = 0; } } w.on = o; return o;
  }
  // Engine, clutch, gears and differential against the driven wheels
  driveline(dt) {
    const D = this.drv, W = this.dw, n = W.length, G = D.G * D.mult, free = D.we + dt * D.Te / D.Ie; for (const w of W) { this.vel(w); w.uf = w.vf - w.Jx * w.if; } const cap = D.G ? D.cap * dt : 0; let X = cap ? clamp(D.X, -cap, cap) : 0;
    if (D.lock) X = this.locked(dt, X, cap, free); else if (cap) { for (let i = 0; i < 6; i++) { const e = X >= 0 ? D.eta : 1 / D.eta; let m = 0, k = 0; for (const w of W) { m += this.spin(w, X * G * e / n); k += w.sl; } const f = free - X / D.Ie - D.G * m / n, d = 1 / D.Ie + D.G * G * e * k / n / n, Y = clamp(X + f / d, -cap, cap); if (Math.abs(Y - X) < .02) { X = Y; break; } X = Y; } const e = X >= 0 ? D.eta : 1 / D.eta; for (const w of W) this.spin(w, X * G * e / n); } else for (const w of W) this.spin(w, 0);
    let m = 0; for (const w of W) { this.push(w, w.J - w.Jx, 0); w.Jx = w.J; m += w.on; } D.X = X; D.wn = free - X / D.Ie; D.slip = D.wn - D.G * m / n;
  }
  // Differential lock: every driven wheel turns at one speed
  locked(dt, X, cap, free) {
    const D = this.drv, W = this.dw, G = D.G * D.mult; let o = 0; for (const w of W) o += w.w0 / W.length; const need = o => { let t = 0, k = 0; for (const w of W) { const j = w.K * (w.R * o - w.uf), J = clamp(j, -w.Jm, w.Jm); t += w.I * (o - w.w0) + w.R * J + clamp(o * 400, -1, 1) * w.cap; k += w.I + (j === J ? w.R ** 2 * w.K : 0) + (Math.abs(o) < .0025 ? 400 * w.cap : 0); w.J = J; w.on = o; w.sl = 0; } return [t, k]; };
    const solve = fixed => { for (let i = 0; i < 12; i++) { const [t, k] = need(o), x = fixed ?? (free - D.G * o) * D.Ie, e = x >= 0 ? D.eta : 1 / D.eta, f = t - G * e * x, d = f / (k + (fixed == null ? G * e * D.G * D.Ie : 0)); o -= d; if (Math.abs(d) < 1e-6) break; } need(o); return fixed ?? (free - D.G * o) * D.Ie; };
    if (!cap) return solve(0); X = solve(); return Math.abs(X) > cap ? solve(Math.sign(X) * cap) : X;
  }
  hitchSetup(dt) { const { A, B } = this; this.ra = [A.s * A.hh, A.c * A.hh]; this.rb = [B.s * B.hh, B.c * B.hh]; const [ax, az] = this.ra, [bx, bz] = this.rb, im = 1 / A.m + 1 / B.m, a = im + az * az / A.I + bz * bz / B.I, d = im + ax * ax / A.I + bx * bx / B.I, b = -ax * az / A.I - bx * bz / B.I, q = a * d - b * b; this.H = [d / q, -b / q, a / q]; const lim = this.soft || 1e9; this.ex = clamp((A.x + ax - B.x - bx) * .2 / dt, -lim, lim); this.ez = clamp((A.z + az - B.z - bz) * .2 / dt, -lim, lim); } // soft: slow pull just after coupling
  // Impulse on the tractor from the trailer, and the opposite on the trailer
  kick(jx, jz) { const { A, B, ra, rb } = this; A.vx += jx / A.m; A.vz += jz / A.m; A.r += (jx * ra[1] - jz * ra[0]) / A.I; B.vx -= jx / B.m; B.vz -= jz / B.m; B.r -= (jx * rb[1] - jz * rb[0]) / B.I; }
  // The trailer nose meets the back of the cab: both bodies then turn as one
  stopSolve() { const { A, B } = this, g = wrap(A.yaw - B.yaw), over = Math.abs(g) - JACK; if (over < 0) return; const s = Math.sign(g), rel = (A.r - B.r) * s + Math.min(over * 2, .3); if (rel <= 0) return; const k = 1 / A.I + 1 / B.I, P = rel / k; A.r -= s * P / A.I; B.r += s * P / B.I; this.jack = Math.max(this.jack, rel); }
  hitchSolve() { const { A, B, ra, rb, H } = this, x = A.vx + A.r * ra[1] - B.vx - B.r * rb[1] + this.ex, z = A.vz - A.r * ra[0] - B.vz + B.r * rb[0] + this.ez, jx = -(H[0] * x + H[1] * z), jz = -(H[1] * x + H[2] * z); this.hx += jx; this.hz += jz; this.kick(jx, jz); }

  step(dt, n, world) { this.sample(world, dt); for (let i = 1; i <= n; i++) { this.vertical(dt / n, i / n); this.planar(dt / n); } }
}
