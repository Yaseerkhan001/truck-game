// Loading, tying down, docking, inspection and unloading. Parking is scored from the trailer's real corners, so a tractor alone never counts.
import { clamp, wrapAngle } from './util.js';
import { GOODS, TIES } from './trailers/cargo.js';

const DEG = 57.2958;
// How the trailer stands against a loading dock: gap to the bumpers, sideways error and angle, all from its rear edge
export function dockFit(t, D) { const d = D.dock, T = t.T, [hx, hz] = t.hitch(), s = Math.sin(t.tyaw), c = Math.cos(t.tyaw), [a, b] = D.local(hx + s * T.back, hz + c * T.back); return { gap: d.b - b, side: a - d.a, deg: wrapAngle(t.tyaw - d.yaw) * DEG, near: Math.hypot(d.b - b, a - d.a) }; }
// How much of the trailer lies inside the painted bay
export function bayFit(t, D) { const B = D.bay, T = t.T, [hx, hz] = t.hitch(), s = Math.sin(t.tyaw), c = Math.cos(t.tyaw); let out = 0; for (const f of [T.front - .3, T.back]) for (const o of [-1, 1]) { const [a, b] = D.local(hx + s * f + c * o * T.halfWidth, hz + c * f - s * o * T.halfWidth); out = Math.max(out, Math.abs(a - B.a) - 11, Math.abs(b - B.b) - 2.8); } return { out, deg: Math.asin(clamp(Math.sin(t.tyaw - B.yaw), -1, 1)) * DEG }; }
export const GRADES = { precision: ['Precision docking', 900], dock: ['Docked at the door', 450], bay: ['Parked in the bay', 0], rough: ['Badly parked', -150], yard: ['Yard driver', -300] };
export function rate(t, D) {
  if (!t.trailerOn) return null; if (D.dock) { const f = dockFit(t, D); if (f.near < 2.5 && Math.abs(f.deg) < 8) { const g = Math.abs(f.gap), s = Math.abs(f.side), a = Math.abs(f.deg), score = Math.round(clamp(100 - g * 30 - s * 60 - a * 6, 0, 100)); if (g < .3 && s < .18 && a < 1.6) return { grade: 'precision', score, f }; if (g < .8 && s < .5 && a < 4.5) return { grade: 'dock', score, f }; return { grade: null, near: true, score, f }; } }
  const b = bayFit(t, D); if (b.out < .05 && Math.abs(b.deg) < 12) return { grade: 'bay', score: Math.round(clamp(80 - Math.abs(b.deg) * 3, 0, 80)) }; if (b.out < 1.7 && Math.abs(b.deg) < 20) return { grade: 'rough', score: 30 }; return { grade: null, out: b.out };
}

export class Delivery {
  // o: { truck, prefs, note(text, bad), sound(kind), done(result) }
  constructor(o) { Object.assign(this, o); this.stage = 'none'; this.k = 0; this.hold = 0; this.open = 0; this.share = 1; }
  get full() { return this.prefs.all.loading === 'full'; }
  get time() { return this.full ? 6 : 1.4; }
  begin(job) { this.job = job; this.kg = job.tons * 1000; this.item = GOODS[job.item] ?? null; this.stage = 'load'; this.k = 0; this.hold = 0; this.share = 0; this.truck.cargo = 0; this.truck.freight.tight = .3; this.result = null; this.tie = TIES[this.truck.T.secure] ?? TIES.doors; }
  // A saved or tested drive that starts with everything on board
  skip() { this.stage = 'go'; this.share = 1; this.truck.cargo = this.kg; this.truck.freight.tight = 1; this.open = 0; this.truck.load_(true); }
  stop() { this.stage = 'none'; this.open = 0; this.share = 1; }
  // Every frame while driving. Returns a line for the screen or ''
  step(dt, use, D, USE) {
    const t = this.truck, s = this.stage; let line = ''; this.hold = use ? this.hold + dt : 0; const want = s === 'load' || s === 'unload' ? 1 : 0; this.open += clamp(want - this.open, -dt * .9, dt * .9);
    if (s === 'load') { t.park = true; t.cruise = 0; if (this.open > .85) this.k += dt / this.time; this.share = Math.min(1, this.k); const kg = Math.round(this.kg * this.share / 500) * 500; if (Math.abs(kg - t.cargo) >= 500 || this.k >= 1) t.cargo = this.k >= 1 ? this.kg : kg; line = `Loading ${this.job.cargo.toLowerCase()}, ${(t.cargo / 1000).toFixed(1)} of ${this.job.tons} t`; if (this.k >= 1) { this.stage = 'tie'; if (!this.full) { t.freight.tight = 1; this.stage = 'go'; this.note(this.tie[1]); } } return line; }
    if (s === 'tie') { if (t.kmh > 6) { this.stage = 'go'; this.note(`You left without checking the ${this.tie[0]}`, true); return ''; } if (this.hold > .8) { t.freight.tight = 1; this.stage = 'go'; this.sound('click'); this.note(this.tie[1]); this.hold = 0; return ''; } return use ? `Checking the ${this.tie[0]}` : `${USE} to check the ${this.tie[0]}`; }
    if (s === 'unload') { t.park = true; if (this.open > .85) this.k += dt / this.time; this.share = Math.max(0, 1 - this.k); const kg = Math.round(this.kg * this.share / 500) * 500; if (Math.abs(kg - t.cargo) >= 500 || this.k >= 1) t.cargo = this.k >= 1 ? 0 : kg; line = `Unloading, ${(t.cargo / 1000).toFixed(1)} t left`; if (this.k >= 1) { this.stage = 'none'; this.share = 0; this.done(this.result); } return line; }
    if (s === 'go' && t.trailerOn && t.freight.tight < .6 && t.kmh < 1.5) { if (this.hold > .8) { t.freight.tight = 1; this.hold = 0; this.note(this.tie[1]); } return `${USE} to tighten the ${this.tie[0]}`; }
    return line;
  }
  // In the destination yard: say what is missing, or take the delivery
  arrive(dt, use, D, USE) {
    const t = this.truck; this.hold = use ? this.hold + dt : 0; if (!t.trailerOn) return 'The trailer has to come too'; const r = rate(t, D); if (r.grade) { if (t.kmh > 1.5) return 'Stop here to unload'; if (this.hold > .9) { this.result = r; this.stage = 'unload'; this.k = 0; this.hold = 0; return 'Unloading'; } const G = GRADES[r.grade]; return `${USE} to unload. ${G[0]}${r.f ? `, ${Math.max(0, r.f.gap * 100).toFixed(0)} cm from the bumpers, ${Math.abs(r.f.side * 100).toFixed(0)} cm off centre` : ''}`; }
    if (r.near) { const f = r.f; return `Dock: ${f.gap.toFixed(1)} m to go, ${Math.abs(f.side) < .1 ? 'centred' : `${(Math.abs(f.side) * 100).toFixed(0)} cm to the ${this.sideOf(f.side, D)}`}, ${Math.abs(f.deg).toFixed(0)}° off`; } return D.dock ? 'Park in the yellow bay, or reverse to dock 1 for a bonus' : 'Park in the yellow loading bay';
  }
  // Which way the trailer's back has to go, as seen in the mirrors
  sideOf(a, D) { const y = D.dock.yaw, l = a * (D.tx * Math.cos(y) - D.tz * Math.sin(y)); return l > 0 ? 'right' : 'left'; }
  // A yard driver parks it for a fee
  yard(D) { const b = D.bay, t = this.truck, T = t.T, off = -(T.front + T.back) / 2 - t.spec.hitch; t.reset(b.x + Math.sin(b.yaw) * off, b.z + Math.cos(b.yaw) * off, b.yaw); this.result = { grade: 'yard', score: 0 }; this.stage = 'unload'; this.k = 0; }
}
