// Career: the driver, the company, jobs with their stages, trucks, garages, hired drivers and loans. Plain data and rules, no pictures.
import { rng, clamp } from '../util.js';
import { BURN } from '../physics/maths.js';
import { GOODS } from '../trailers/cargo.js';
import { Ledger } from './ledger.js';
export const DAY = 1440, DIESEL = 92, TANK = 380;
export const RANKS = [[0, 'Trainee'], [1, 'Local driver'], [3, 'Regional driver'], [6, 'Long-haul driver'], [9, 'Professional driver'], [12, 'Specialist'], [15, 'Independent operator'], [19, 'Fleet owner'], [24, 'Logistics owner']];
export const SKILLS = {
  far: ['Long distance', 'Better pay above 6 km of road'], heavy: ['Heavy loads', 'Loads above 21 tonnes, then wide loads'], care: ['Fragile loads', 'Glass, pots and animals. Better pay for them'], fast: ['Urgent jobs', 'Opens urgent jobs'], hazard: ['Dangerous goods', 'Licence for diesel and petrol'], eco: ['Saving diesel', 'Bonus for low consumption'], park: ['Parking', 'Bigger bonus for a tidy bay'],
};
export const MAXSKILL = 5, STAGES = ['accepted', 'loaded', 'transit', 'docked', 'inspected', 'paid'];
const need = L => 350 * L * (L + 1) / 2; // experience for level L
const NAMES = ['Ravi Kamat', 'Sunita Naik', 'Imran Shaikh', 'Lakshmi Gowda', 'Joseph D’Souza', 'Meena Patil', 'Arjun Hegde', 'Fatima Mulla', 'Prakash Desai', 'Anita Fernandes', 'Basavaraj Kulkarni', 'Deepa Rane'];

export class Career {
  constructor(o = {}, base = {}) {
    const v = this.v = { ver: 1, name: 'Driver', company: 'My Transport', mark: '★', colour: '#c8102e', mode: 'career', min: 570, xp: 0, points: 1, skills: {}, rep: 50, jobs: 0, late: 0, broken: 0, km: 0, litres: 0, drive: 0, wake: 0, trucks: [], garages: [], staff: [], loans: [], contract: null, active: null, seq: 1, log: [], best: 0, perfect: 0, lastDay: 0, seen: [], ...o }; if (v.mark === '\u0950') v.mark = '★'; // an old sign that is not offered any more
    this.book = new Ledger(o.book); delete v.book; if (!o.ver) this.found(base); this.say = () => {};
  }
  // First start, or the first start after an older version of the game: money, trucks and deliveries are carried over
  found({ money = 5000, done = 0, trucks = [], depot = 'port', map = 'highway' }) {
    const v = this.v; this.book.post(v.min, 'start', money, 'Opening balance', 'start'); v.jobs = done; if (done) { v.xp = Math.min(need(6), done * 420); v.points = 1 + this.level; } v.lastDay = this.day; for (const t of trucks) v.trucks.push({ id: 'T' + v.seq++, value: 0, cond: {}, fuel: 1, odo: 0, opts: {}, driver: null, ...t }); v.active = v.trucks[0]?.id ?? null; v.garages.push({ id: 'G' + v.seq++, depot, map, bays: 3 });
  }
  // Another saved career, or a new one, in place of this one
  load(o, base) { const n = new Career(o ?? {}, base); this.v = n.v; this.book = n.book; }
  toJSON() { return { ...this.v, book: this.book.toJSON() }; }
  get day() { return Math.floor(this.v.min / DAY) + 1; } get hour() { return this.v.min % DAY / 60; } get money() { return this.book.rupees; } get level() { let L = 0; while (this.v.xp >= need(L + 1) && L < 60) L++; return L; }
  get rank() { return RANKS.filter(r => r[0] <= this.level).at(-1)[1]; } get step() { const L = this.level; return clamp((this.v.xp - need(L)) / (need(L + 1) - need(L)), 0, 1); }
  post(kind, a, text, ref) { return this.book.post(this.v.min, kind, a, text, ref); }
  // Costs of a drive go to the employer when the truck is theirs
  spend(kind, a, text) { const J = this.v.job; if (J && ['fuel', 'toll', 'fine', 'tow', 'repair'].includes(kind)) J.costs[kind] = (J.costs[kind] ?? 0) + a; if (J?.type === 'quick' && kind !== 'fine') return true; return this.post(kind, -a, text); }

  // Time -------------------------------------------------------------------------------------------------------------------------------
  pass(min) { const v = this.v; v.min += min; while (this.day > v.lastDay) { v.lastDay++; this.newDay(v.lastDay); } }
  // Wait until this hour of the day, always forwards
  until(hour) { this.pass(((hour - this.hour) % 24 + 24) % 24 * 60); }
  // Waiting for an hour before a job: once for each finished job, so that waiting alone does not earn the drivers' income
  wait(hour) { if (this.v.waited === this.v.jobs) return false; this.v.waited = this.v.jobs; this.until(hour); return true; }
  drive(sec, km, litres) { const v = this.v; v.drive += sec / 4; v.km += km; v.litres += litres; } // the clock of the game runs 15 times as fast: 4 s are one minute
  get tired() { return clamp(this.v.drive / 600, 0, 1.4); } // 1 after ten hours at the wheel
  sleep(h = 8) { this.pass(h * 60); this.v.drive = Math.max(0, this.v.drive - h * 75); }
  newDay(d) {
    const v = this.v, r = rng(d * 7919 + 13); for (const s of v.staff) { const t = v.trucks.find(t => t.id === s.truck); this.post('pay', -s.wage, `Salary, ${s.name}`, `pay:${s.id}:${d}`); if (!t || t.id === v.active && v.job) { s.idle++; continue; } const k = .75 + s.skill * .09 + r() * .3 - (t.wear ?? 0) * .25, km = 160 + r() * 140, inc = km * 52 * k, fuel = km / (3.1 + s.skill * .12) * DIESEL; t.odo += km; t.wear = Math.min(1, (t.wear ?? 0) + km / 26000 * (1.5 - s.skill * .12)); s.km += km; s.jobs += 1 + (r() < .5); s.made += inc - fuel - s.wage; s.days++; this.post('fleet', inc, s.name, `run:${s.id}:${d}`); this.post('fuel', -fuel, `Diesel, ${s.name}`, `gas:${s.id}:${d}`); if (r() < .05 + (t.wear ?? 0) * .1) { this.post('repair', -(1500 + r() * 6000), `Breakdown, ${s.name}`, `brk:${s.id}:${d}`); } if (s.days % 12 === 0 && s.skill < 5) s.skill++; }
    for (const t of v.trucks) if (t.value) this.post('insure', -Math.max(60, t.value * .00012), `Insurance, ${t.name}`, `ins:${t.id}:${d}`); for (const g of v.garages) this.post('rent', -(80 + g.bays * 45), 'Garage', `rent:${g.id}:${d}`);
    for (const L of [...v.loans]) this.instal(L, d);
  }
  // Loans: equal parts of the principal every day plus interest on what is left ------------------------------------------------------------
  offers() { const cap = 150000 + this.level * 120000 + v_(this) * .5; return [[100000, 30, .11], [400000, 60, .125], [1200000, 120, .14], [3000000, 200, .155]].map(([sum, days, rate]) => ({ sum, days, rate, ok: this.debt + sum <= cap + 1, daily: Math.round(sum / days + sum * rate / 365) })); }
  get debt() { return this.v.loans.reduce((s, l) => s + l.left, 0); }
  borrow(sum, days) { const o = this.offers().find(q => q.sum === sum && q.days === days); if (!o?.ok) return 'The bank does not lend more to you yet'; const id = 'L' + this.v.seq++; this.v.loans.push({ id, sum, days, rate: o.rate, left: sum, from: this.day, paid: 0, interest: 0 }); this.post('loan', sum, 'Bank loan', 'loan:' + id); return ''; }
  instal(L, d) { const p = Math.min(L.left, Math.round(L.sum / L.days)), i = Math.round(L.left * L.rate / 365 * 100) / 100; if (this.post('repay', -p, 'Loan instalment', `rep:${L.id}:${d}`)) { L.left -= p; L.paid += p; this.post('interest', -i, 'Loan interest', `int:${L.id}:${d}`); L.interest += i; } if (L.left <= 0) this.v.loans.splice(this.v.loans.indexOf(L), 1); }
  settleLoan(id) { const L = this.v.loans.find(l => l.id === id); if (!L) return 'This loan is already paid'; if (this.money < L.left) return 'Not enough money'; this.post('repay', -L.left, 'Loan paid off early', 'off:' + id); this.v.loans.splice(this.v.loans.indexOf(L), 1); return ''; }

  // What stands between you and a job. '' means you may take it
  lock(j) { const s = this.v.skills, g = GOODS[j.item] ?? {}, S = k => s[k] ?? 0; if (this.v.mode === 'free' || j.type === 'quick') return ''; if (g.danger && !S('hazard')) return 'Needs the skill Dangerous goods'; if (g.wide && S('heavy') < 2) return 'Needs Heavy loads, level 2'; if (j.tons > 21 && !S('heavy')) return 'Needs the skill Heavy loads'; if ((j.fragile || (g.fragile ?? 0) >= .7) && !S('care')) return 'Needs the skill Fragile loads'; if (j.type === 'urgent' && !S('fast')) return 'Needs the skill Urgent jobs'; return ''; }
  learn(k) { const v = this.v, n = v.skills[k] ?? 0; if (!SKILLS[k] || v.points < 1 || n >= MAXSKILL) return false; v.points--; v.skills[k] = n + 1; return true; }
  // Offers get a type, a deadline and an honest estimate
  dress(list, seed) {
    const r = rng(seed * 31 + 7), v = this.v, S = k => v.skills[k] ?? 0, C = v.contract; list = list.map((j, i) => {
      j = { ...j, type: 'own' }; const g = GOODS[j.item] ?? {}; if (i > 0) { const q = r(); if (q < .16) j.type = 'urgent'; else if (g.wide || g.danger) j.type = 'special'; else if (q > .84 && !C) j.type = 'contract'; }
      const k = (1 + (v.rep - 50) / 400) * (1 + (j.dist > 6000 ? S('far') * .04 : 0)) * (1 + (j.fragile ? S('care') * .03 : 0)) * (1 + (j.tons > 21 ? S('heavy') * .03 : 0)) * ({ urgent: 1.35 + S('fast') * .03, special: 1.12, contract: 1.05 }[j.type] ?? 1); j.pay = Math.round(j.pay * k / 50) * 50; j.par = j.par * (j.type === 'urgent' ? .82 : 1); j.limit = j.par * (j.type === 'urgent' ? 1.25 : 1.9);
      j.fuel = Math.round(j.dist / 1000 * (.30 + (15 + j.tons) * .006) * BURN * DIESEL); return j; });
    const q = { ...list[0], type: 'quick' }; q.pay = Math.round(q.pay * .55 / 50) * 50; q.fuel = 0; q.quick = true; list = list.map(j => ({ ...j, lock: this.lock(j) })); list.sort((a, b) => !!a.lock - !!b.lock); if (this.level < 8) { q.lock = ''; list.splice(Math.min(1, list.length), 0, q); }
    if (C && C.from === list[0].from) { const j = { ...C.job, type: 'contract', part: C.done + 1, lock: '' }; list.unshift(j); } return list.map((j, i) => ({ ...j, id: `J${v.jobs}-${seed}-${i}` }));
  }

  // One job from start to payment ---------------------------------------------------------------------------------------------------------
  accept(j) { if (this.v.job) return 'Finish or cancel the job you have'; const e = this.lock(j); if (e && !j.forced) return e; this.v.job = { id: `${j.id ?? 'J'}#${this.v.seq++}`, ...plain(j), stage: 'accepted', t0: this.v.min, costs: {}, km0: this.v.km, fines: 0 }; this.v.job.id ||= 'J' + this.v.seq++; this.v.job.uid = 'P' + this.v.seq++; return ''; }
  stage(s) { const J = this.v.job; if (J && STAGES.indexOf(s) > STAGES.indexOf(J.stage)) J.stage = s; }
  // r: { harm, warm, time (s), park: [name, rupees], km, litres, wear }. Returns the bill, or null when there is nothing left to pay
  settle(r) {
    const v = this.v, J = v.job; if (!J || J.stage === 'paid') return null; const quick = J.type === 'quick', S = k => v.skills[k] ?? 0, L = [], add = (kind, text, a) => { a = Math.round(a); if (a) { L.push([text, a]); this.post(kind, a, text, `${J.uid}:${text}`); } }, late = r.time > J.limit, harm = clamp(r.harm + (r.warm ?? 0), 0, 1);
    J.stage = 'inspected'; add(quick ? 'wage' : 'haul', quick ? 'Wage for the trip' : 'Haulage', J.pay); if (r.time < J.par) add('bonus', 'On time bonus', J.pay * .15); else if (late) add('deduct', 'Late delivery', -J.pay * Math.min(.5, .12 + (r.time / J.limit - 1) * .8)); if (harm < .005) add('bonus', 'No damage bonus', J.pay * .1); else add('deduct', 'Cargo damage', -J.pay * Math.min(1, harm * (J.fragile ? 2.4 : 1.3))); if (r.park?.[1]) add('bonus', r.park[0], r.park[1] * (1 + S('park') * .15));
    const km = Math.max(0, r.km ?? 0), l100 = km > .5 ? r.litres / km * 100 : 0, aim = 30 + (15 + J.tons) * .75; if (l100 && l100 < aim && S('eco')) add('bonus', 'Low consumption bonus', J.pay * .02 * S('eco')); let done = null;
    if (J.type === 'contract') { const C = v.contract; if (C) { C.done++; if (C.done >= C.of) { add('bonus', 'Contract completed', J.pay * .6); v.contract = null; done = 'Contract completed'; } } else v.contract = { from: J.from, to: J.to, of: 3, done: 1, job: plain(J) }; }
    const total = L.reduce((s, q) => s + q[1], 0), costs = quick ? 0 : Object.values(J.costs).reduce((s, a) => s + a, 0), xp = Math.round((60 + J.dist / 12) * (quick ? .8 : 1) * (J.type === 'urgent' || J.type === 'special' ? 1.3 : 1) * (late ? .6 : 1) * (1 - harm) * (r.park?.[1] ? 1.1 : 1)), rep = (late ? -4 : 1) + (harm < .005 ? 1 : -harm * 25) - J.fines * 1.5; const L0 = this.level; v.xp += xp; v.points += this.level - L0; v.rep = clamp(v.rep + rep, 0, 100); v.jobs++; if (late) v.late++; if (harm > .05) v.broken++; if (harm < .005 && !late) v.perfect++; v.best = Math.max(v.best, total);
    const B = { cargo: J.cargo, to: J.toName, type: J.type, lines: L, total, costs: { ...J.costs }, net: total - costs, quick, km, time: r.time, avg: r.time > 0 ? km / r.time * 3600 : 0, l100, xp, rep: +rep.toFixed(1), up: this.level > L0 ? this.rank + ', level ' + this.level : '', late, harm, done, t: v.min }; v.log.unshift(B); v.log.length = Math.min(v.log.length, 60); J.stage = 'paid'; v.job = null; return B;
  }
  cancelFee() { const J = this.v.job; return !J || J.type === 'quick' ? 0 : Math.round(J.pay * (J.stage === 'accepted' ? .05 : .2)); }
  cancel(why = 'cancelled') { const J = this.v.job; if (!J) return 0; const fee = this.cancelFee(); if (fee) this.post('cancel', -fee, `${J.cargo} ${why}`, `${J.uid}:cancel`); this.v.rep = clamp(this.v.rep - (J.stage === 'accepted' ? 1 : 5), 0, 100); if (J.type === 'contract') this.v.contract = null; this.v.job = null; return fee; }

  // Trucks, garages and drivers --------------------------------------------------------------------------------------------------------------
  get bays() { return this.v.garages.reduce((s, g) => s + g.bays, 0); } truck(id = this.v.active) { return this.v.trucks.find(t => t.id === id); }
  // New and used trucks at the dealer. The used ones change every four days
  dealer(models) { const r = rng(Math.floor(this.day / 4) * 101 + 5), out = models.map(m => ({ key: 'new-' + m.id, model: m.id, name: m.name, price: m.price, km: 0, wear: 0, used: false })); models.forEach((m, i) => { for (let q = 0; q < 2; q++) { const km = Math.round(80 + r() * 700) * 1000, w = clamp(km / 1.3e6 + r() * .15, .04, .7); out.push({ key: `used-${Math.floor(this.day / 4)}-${i}-${q}`, model: m.id, name: m.name, price: Math.round(m.price * (.86 - w * .75) / 1000) * 1000, km, wear: +w.toFixed(2), used: true }); } }); return out.filter(o => !this.v.seen.includes(o.key) || !o.used); }
  buy(o) { const v = this.v; if (v.trucks.length >= this.bays) return 'No free bay. Make your garage bigger first'; if (this.money < o.price) return 'Not enough money'; if (o.used && v.seen.includes(o.key)) return 'This truck is already sold'; const id = 'T' + v.seq++; if (!this.post('truck', -o.price, `Bought ${o.name}`, 'buy:' + id)) return 'Already bought'; if (o.used) v.seen.push(o.key); v.trucks.push({ id, model: o.model, name: `${o.name} ${v.trucks.filter(t => t.model === o.model).length + 1}`, value: o.price, wear: o.wear, cond: {}, fuel: 1, odo: o.km, opts: {}, driver: null }); return ''; }
  worth(t) { return Math.round((t.value || 0) * (.82 - (t.wear ?? 0) * .4) / 1000) * 1000; }
  sell(id) { const v = this.v, t = this.truck(id); if (!t) return 'This truck is gone'; if (!t.value) return 'This truck came with the company and stays'; if (id === v.active) return 'You are driving this truck'; if (t.driver) return 'Take the driver off this truck first'; if (!this.post('truck', this.worth(t), `Sold ${t.name}`, 'sell:' + id)) return 'Already sold'; v.trucks.splice(v.trucks.indexOf(t), 1); return ''; }
  use(id) { const t = this.truck(id); if (!t) return 'This truck is gone'; if (this.v.job) return 'Finish the job first'; if (t.driver) return `${this.v.staff.find(s => s.id === t.driver)?.name ?? 'A driver'} uses this truck`; this.v.active = id; return ''; }
  grow(id) { const g = this.v.garages.find(g => g.id === id), c = this.growCost(g); if (!g || g.bays >= 9) return 'This garage cannot get bigger'; if (this.money < c) return 'Not enough money'; this.post('garage', -c, 'Garage extended', `grow:${g.id}:${g.bays}`); g.bays += 2; return ''; } growCost(g) { return 90000 + (g?.bays ?? 3) * 45000; }
  found2(depot, map, name) { const v = this.v; if (v.garages.some(g => g.depot === depot && g.map === map)) return 'You have a garage here'; if (this.money < 260000) return 'Not enough money'; const id = 'G' + v.seq++; this.post('garage', -260000, `Garage at ${name}`, 'gar:' + id); v.garages.push({ id, depot, map, bays: 3, name }); return ''; }
  people() { const r = rng(Math.floor(this.day / 3) * 53 + 9), k = Math.floor(r() * NAMES.length); return [0, 1, 2].map(i => { const skill = Math.floor(r() * 4); return { key: `${Math.floor(this.day / 3)}-${i}`, name: NAMES[(k + i * 5) % NAMES.length], skill, wage: 700 + skill * 260 + Math.round(r() * 12) * 10, fee: 2500 + skill * 1500 }; }).filter(p => !this.v.staff.some(s => s.key === p.key || s.name === p.name)); }
  hire(p) { if (this.money < p.fee) return 'Not enough money'; if (this.v.staff.some(s => s.key === p.key)) return 'Already hired'; const id = 'S' + this.v.seq++; this.post('hire', -p.fee, `Hired ${p.name}`, 'hire:' + id); this.v.staff.push({ id, key: p.key, name: p.name, skill: p.skill, wage: p.wage, truck: null, km: 0, jobs: 0, made: 0, days: 0, idle: 0 }); return ''; }
  assign(sid, tid) { const s = this.v.staff.find(s => s.id === sid), t = tid ? this.truck(tid) : null; if (!s) return 'This driver is gone'; if (tid && !t) return 'This truck is gone'; if (t && t.driver && t.driver !== sid) return 'Another driver has this truck'; if (t && t.id === this.v.active) return 'You drive this truck yourself'; for (const q of this.v.trucks) if (q.driver === sid) q.driver = null; s.truck = t?.id ?? null; if (t) t.driver = sid; return ''; }
  fire(sid) { const s = this.v.staff.find(s => s.id === sid); if (!s) return ''; this.assign(sid, null); this.v.staff.splice(this.v.staff.indexOf(s), 1); return ''; }
}
const v_ = c => c.v.trucks.reduce((s, t) => s + (t.value ? c.worth(t) : 0), 0);
const plain = j => JSON.parse(JSON.stringify(j));
