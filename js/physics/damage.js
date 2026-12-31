// Condition of every part of the truck and its trailer: 0 is new, 1 is worn out. Wear comes from distance, load, heat, slip and knocks that the
// physics already works out. `use` holds what the physics may lose to it, so every weakness is applied in one place only.
import { clamp, smooth } from './maths.js';
// name, share in the overall figure, price of a full repair, hours, new part or repair, group
export const PART = {
  engine: ['Engine', .16, 42000, 6, 0, 'Engine'], oil: ['Engine oil and filters', 0, 3200, .5, 1, 'Engine'], radiator: ['Radiator', .05, 9500, 1.5, 1, 'Engine'], fuel: ['Fuel system', .04, 8500, 1.5, 0, 'Engine'], battery: ['Batteries', .02, 9000, .3, 1, 'Engine'],
  gearbox: ['Gearbox', .10, 30000, 5, 0, 'Driveline'], clutch: ['Clutch', .06, 15000, 3, 1, 'Driveline'], axle: ['Drive axle', .06, 20000, 3, 0, 'Driveline'],
  suspension: ['Suspension', .10, 16000, 2.5, 0, 'Wheels and brakes'], steering: ['Steering', .08, 12000, 2, 0, 'Wheels and brakes'], brakes: ['Brake pads and discs', .09, 13000, 2, 1, 'Wheels and brakes'], parking: ['Parking brake', .02, 4500, .7, 0, 'Wheels and brakes'], tyreF: ['Front tyres', .04, 22000, .7, 1, 'Wheels and brakes'], tyreD: ['Drive tyres', .04, 38000, 1, 1, 'Wheels and brakes'],
  lampL: ['Left headlamp', .01, 3200, .3, 1, 'Body'], lampR: ['Right headlamp', .01, 3200, .3, 1, 'Body'], glass: ['Windscreen', .02, 7500, 1, 1, 'Body'], body: ['Bodywork and paint', .10, 18000, 4, 0, 'Body'],
  tTyres: ['Trailer tyres', 0, 34000, 1, 1, 'Trailer'], tBrakes: ['Trailer brakes', 0, 11000, 1.5, 1, 'Trailer'], tBody: ['Trailer body', 0, 13000, 3, 0, 'Trailer'],
};
export const KEYS = Object.keys(PART), MODES = { off: ['Off', 0, 0], easy: ['Reduced', .35, .5], real: ['Realistic', 1, 1] }, FIXED = .02;
const ZERO = Object.fromEntries(KEYS.map(k => [k, 0])), OLD = { tyres: ['tyreF', 'tyreD'] }, MARKS = ['fl', 'fr', 'l', 'r'];
const sev = e => e * e * .008 + e * .012;

export class Damage {
  constructor() { this.mode = 'real'; this.p = { ...ZERO }; this.log = []; this.fresh(); }
  fresh() { Object.assign(this.p, ZERO); this.side = 1; this.charge = 1; this.flat = {}; this.mark = { fl: 0, fr: 0, l: 0, r: 0 }; this.clT = 40; this.ep = 0; this.dirt ??= 0; }
  // What the parts cost in driving. Nothing at all when wear is switched off
  get use() { return MODES[this.mode][1] ? this.p : ZERO; }
  get total() { return Math.min(1, KEYS.reduce((s, k) => s + this.p[k] * PART[k][1], 0)); }
  set total(v) { const t = this.total; if (v <= 0) this.fresh(); else for (const k of KEYS) if (PART[k][1]) this.p[k] = t < 1e-6 ? v : clamp(this.p[k] * v / t, 0, 1); }
  add(k, v) { this.p[k] = clamp(this.p[k] + v, 0, 1); }
  hurt(k, v) { this.add(k, v * MODES[this.mode][2]); }
  save() { return { ...this.p, charge: this.charge, flat: { ...this.flat }, mark: { ...this.mark }, dirt: this.dirt, side: this.side }; }
  // Also reads the six groups that older saves have
  load(o) { this.fresh(); if (!o) return; for (const k in o) { if (k in ZERO) this.p[k] = clamp(+o[k] || 0, 0, 1); for (const q of OLD[k] ?? []) this.p[q] = clamp(+o[k] || 0, 0, 1); } this.charge = clamp(o.charge ?? 1, 0, 1); this.flat = { ...o.flat }; Object.assign(this.mark, o.mark); this.dirt = clamp(o.dirt ?? 0, 0, 1); this.side = o.side ?? 1; if (!o.mark && this.p.body) for (const k of MARKS) this.mark[k] = this.p.body * .6; }
  event(text, big) { this.log.push({ text, big }); if (this.log.length > 20) this.log.shift(); }

  // One contact is billed once: `ep` is the hardest speed of the present contact, and only what goes beyond it counts. nf: how much the push comes
  // from the front (1) or the back (-1). left: 1 when the left side was struck
  hit(e, { f = 0, wb = 3.7, trailer = false, left = 1, nf = 0, k = 1 }) {
    const q = MODES[this.mode][2] * k, s = (sev(e) - sev(this.ep)) * q; if (!q || s <= 0) return; const first = this.ep === 0; this.ep = e; const say = where => { if (first || e > 3) this.event(`${where}, ${Math.round(e * 3.6)} km/h`, e > 2.5); };
    if (trailer) { this.add('tBody', s * 1.6); this.add('tBrakes', s * .4); this.add('tTyres', s * .4); say('Knock on the trailer'); return; } this.add('body', s * 1.6); const mid = left === 0; if (!mid) this.side = left; const S = left >= 0 ? 'l' : 'r';
    if (nf > .5 && f > wb - .4) { this.mark['f' + S] = clamp(this.mark['f' + S] + s * 3, 0, 1); this.mark['f' + (S === 'l' ? 'r' : 'l')] = clamp(this.mark['f' + (S === 'l' ? 'r' : 'l')] + s * (mid ? 3 : 1.2), 0, 1); this.add('radiator', s * 1.5); this.add('engine', s * .6); this.add('steering', s * 1.1); this.add('suspension', s * .5); this.add(left >= 0 ? 'lampL' : 'lampR', s * (mid ? 2.5 : 4)); this.add(left >= 0 ? 'lampR' : 'lampL', s * (mid ? 2.5 : 1.5)); if (e > 4) this.add('glass', s * 1.4); say('Front hit'); }
    else if (nf < -.5) { this.add('axle', s * 1.1); this.add('suspension', s * .6); this.add('brakes', s * .4); say('Hit from behind'); }
    else { this.mark[S] = clamp(this.mark[S] + s * 3, 0, 1); this.add('suspension', s); this.add(f > wb * .6 ? 'tyreF' : 'tyreD', s); this.add('steering', s * (f > wb * .6 ? 1 : .3)); this.add('fuel', s * (f < wb * .8 ? .9 : .2)); this.add('brakes', s * .5); say(`Knock on the ${left > 0 ? 'left' : 'right'} side`); }
  }
  // Sliding along a wall scrapes the paint, a little for every metre
  scrape(m, trailer, left) { const q = MODES[this.mode][2]; if (!q) return; this.add(trailer ? 'tBody' : 'body', m * .0012 * q); if (!trailer) this.mark[left > 0 ? 'l' : 'r'] = clamp(this.mark[left > 0 ? 'l' : 'r'] + m * .012 * q, 0, 1); }
  burst(id, name) { if (this.flat[id]) return; this.flat[id] = 1; this.event(`${name} has burst`, true); }

  // Wear of one physics step
  step(dt, t) {
    const k = MODES[this.mode][1], P = this.p, d = t.dyn, e = t.eng, b = t.box, v = Math.abs(t.v), km = v * dt / 1000, L = e.load, run = e.running, D = d.drv;
    // Batteries: the starter and lamps draw, the alternator fills
    const room = 1 - .6 * this.use.battery; if (run) this.charge = Math.min(room, this.charge + dt / 240); else if (e.state === 'crank') this.charge = Math.max(0, this.charge - dt * .02 * (1 + this.use.battery)); else if (t.draw) this.charge = Math.max(0, this.charge - dt * t.draw / 1500); this.charge = Math.min(this.charge, room);
    if (!k) return; const add = (n, x) => { P[n] = Math.min(1, P[n] + x * k); };
    // Clutch heat from slip
    if (t.c.gearbox.type !== 'at') { const E = Math.abs(D.T * D.slip) * dt * (b.out < .995 ? 1 : .3); this.clT = Math.max(30, this.clT + E / 15000 - (this.clT - 40) * dt / 70); if (E > 1) add('clutch', E * 8e-10 * (this.clT > 220 ? 1 + (this.clT - 220) / 60 : 1)); }
    if (run) { const dry = 1 + 4 * smooth(.6, 1, P.oil), hot = smooth(1850, 2300, e.rpm); add('engine', (km * .0003 * (.4 + 1.2 * L * L) + dt * (1.5e-7 + 1.4e-5 * hot)) * dry + dt * .004 * smooth(115, 122, e.temp)); add('oil', km * .0033 * (.6 + .8 * L) + dt * 1.2e-6); if (e.rpm > t.c.engine.cut + 250) add('engine', dt * (e.rpm - t.c.engine.cut - 250) * .00012); if (t.lampsOn) { add('lampL', dt * 9e-6); add('lampR', dt * 7.5e-6); } } else if (e.state === 'crank') add('battery', dt * .0004);
    if (b.phase && !this.ph) add('gearbox', .00003 * (1 + L)); this.ph = b.phase; if (b.grind > 0) add('gearbox', dt * .012);
    const turn = Math.abs(d.steer); if (v < .5 && turn !== this.st0) add('steering', Math.abs(turn - (this.st0 ?? turn)) * .0004); this.st0 = turn;
    if (km > 0) { add('gearbox', km * .00018 * (.4 + L)); add('axle', km * .00016 * (.5 + 1.5 * L) + (t.diff && turn > .1 && v > 2 ? dt * .0003 : 0)); add('suspension', km * .0001); add('steering', km * .00012); add('battery', km * .0001); add('radiator', km * .00008); add('fuel', km * .0001 + (t.fuel < .04 ? dt * 4e-5 : 0)); if (t.park && v > 1) add('parking', dt * .002 * v); }
    let nd = 0; for (const w of d.w) if (w.drive) nd++; for (let i = 0; i < d.w.length; i++) {
      const w = d.w[i], g = w.trail ? 'tTyres' : w.steer ? 'tyreF' : 'tyreD', n = w.trail ? d.w.length - t.c.axles.length * 2 : w.steer ? t.c.axles.length * 2 - nd : nd || 2, om = Math.abs(w.om); if (w.fr > 0 && om > .01) add(w.trail ? 'tBrakes' : 'brakes', w.fr * om * dt * 1.2e-10 * (1 + 4 * smooth(300, 500, w.temp)));
      const S = (Math.abs((w.Fx ?? 0) * (w.R * w.om - (w.vf ?? 0))) + Math.abs((w.Fy ?? 0) * (w.vl ?? 0))) * dt; add(g, km * .0006 / n * Math.max(.3, w.N / (w.Nr || 3e4)) * (w.loose ? 1.6 : 1) + (S < 4000 ? S : 4000) * 3.5e-9 * (n > 4 ? 1 : 1.6)); if (!w.trail) add('suspension', dt * w.v * w.v * .00015); else add('tBody', dt * w.v * w.v * .00002);
      if (w.x > w.cfg.up + .012 && w.v > .3) { add('suspension', dt * .08 * w.v); add(g, dt * .05 * w.v); }
      if (P[g] >= 1) { const j = w.trail ? i - t.c.axles.length * 2 : i; if (!Object.keys(this.flat).some(q => (q[0] === 't') === !!w.trail && (w.trail || !!d.w[+q.slice(1)]?.steer === !!w.steer)) && v > 3) this.burst((w.trail ? 't' : 'a') + j, w.trail ? 'A trailer tyre' : w.steer ? `The ${w.left ? 'left' : 'right'} front tyre` : 'A drive tyre'); }
    }
    if (P.fuel > .5 && run) t.fuel = Math.max(0, t.fuel - dt * (P.fuel - .5) * 2e-4);
    const w = d.w[0], loose = w?.loose, wet = !loose && (w?.surf?.mu ?? 1) < .62; this.dirt = clamp(this.dirt + km * (loose ? .12 : wet ? .03 : .006), 0, 1);
  }
  // Hands the losses to the parts of the physics that feel them
  apply(t) {
    const U = this.use, d = t.dyn, c = t.c, n = c.axles.length * 2; t.eng.power = (1 - .6 * U.engine) * (1 - .25 * U.fuel); t.eng.cool = 1 - .6 * U.radiator; t.box.slow = 1 + 1.2 * U.gearbox; t.box.grip = 1 - .6 * smooth(.3, 1, U.clutch); d.lossy = 1 - .1 * U.axle; t.brk.health = U.brakes; t.brk.thealth = U.tBrakes; t.brk.pk = 1 - .55 * U.parking; d.toe = .02 * U.steering * this.side;
    const on = MODES[this.mode][1], roll = c.tyre.roll ?? 1; for (let i = 0; i < d.w.length; i++) { const w = d.w[i], x = w.trail ? U.tTyres : w.steer ? U.tyreF : U.tyreD, f = on && this.flat[w.trail ? 't' + (i - n) : 'a' + i] ? 1 : 0; w.flat = f; w.grip = (1 - x * ((w.surf?.mu ?? 1) < .7 ? .38 : .16)) * (f ? .6 : 1); w.roll = (1 + .3 * x + 5 * f) * roll; w.sus = 1 - .45 * (w.trail ? U.tBody * .5 : U.suspension); }
  }
  get canCrank() { return this.charge > .12; }
  // The same list feeds the dashboard, the messages and the workshop. Level 2 asks for a repair now
  faults() {
    const o = []; if (!MODES[this.mode][1]) return o; for (const k of KEYS) { const v = this.p[k]; if (v >= .35) o.push({ k, lv: v >= .7 ? 2 : 1, text: `${PART[k][0]}: ${v >= .7 ? 'repair now' : 'worn'}` }); } for (const id in this.flat) o.push({ k: 'flat', id, lv: 2, text: id[0] === 't' ? 'Flat trailer tyre' : 'Flat tyre' }); if (this.charge < .25) o.push({ k: 'charge', lv: 2, text: 'Batteries are almost empty' }); return o.sort((a, b) => b.lv - a.lv);
  }
  get lamp() { const f = this.faults(); return !f.length ? '' : f.some(q => q.k === 'flat') ? 'TYRE' : f.some(q => q.k === 'charge' || q.k === 'battery') && f[0].lv < 2 ? 'BATT' : f.some(q => q.k === 'charge') ? 'BATT' : f.some(q => /rakes|parking/.test(q.k)) ? 'BRAKE' : f.length === 1 && f[0].k === 'oil' ? 'OILS' : 'CHECK'; }
  lampOut(left) { return this.use[left ? 'lampL' : 'lampR'] >= .5; }
  // Quick repairs at the pumps: only bad parts, only to a passable state. Returns rupees
  patch(v) { let sum = 0; for (const k of KEYS) if (k !== 'oil' && this.p[k] > .5) { const q = Math.min(this.p[k] - .5, v); this.p[k] -= q; sum += q * PART[k][2] * 1.2; } for (const id in this.flat) { delete this.flat[id]; sum += 2500; } return sum; }
  // Repairs: keys to put right, and how good they are afterwards
  mend(keys, to = 0) { for (const k of keys) { this.p[k] = Math.min(this.p[k], to); if (k === 'battery') this.charge = 1; if (/yre/.test(k)) for (const id in this.flat) if ((id[0] === 't') === (k === 'tTyres')) delete this.flat[id]; if (k === 'body') for (const m of MARKS) this.mark[m] = Math.min(this.mark[m], to); } }
}
