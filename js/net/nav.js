// The driver's guide: where the truck is, the speed limit, how far it is to the goal, the next turn, and whether the truck has left the way.
// Lane guides a map with one ring road, Guide a region with many roads. Both fill the same answer.
import { clamp } from '../util.js';
// How much longer a loaded truck needs in the region than the limits say, for its hills, bends, lights and traffic. metre(): seconds for one metre at a limit
const PACE = 1.22, metre = limit => 3.6 / Math.min(limit, 75) / .85;
// The low ghat limits already count the bends: there a truck drives close to them
const pace = r => metre(r.limit) * (r.slow < .8 ? 1.06 : PACE);
// Seconds from a place on a route to its end
export const driveTime = (R, at = 0) => R.legs.reduce((t, l) => t + Math.max(0, l.at + l.len - Math.max(l.at, at)) * pace(l.r), 0);
const blank = () => ({ on: false, limit: 50, left: null, wrong: false, keep: false, eta: null, next: null, note: '', red: false, road: '' });

export class Lane {
  constructor(world) { this.w = world; this.s = blank(); this.prev = null; }
  aim(goal) { this.goal = goal; this.prev = null; this.t = 9; }
  // Looked up along the road once a second
  time(s, d, dt) { if ((this.t = (this.t ?? 9) + dt) > 1) { this.t = 0; const n = Math.ceil(Math.abs(d) / 50), q = d / (n || 1); this.tm = 0; for (let i = 0; i < n; i++) this.tm += Math.abs(q) * metre(this.w.road.limitAt(s + q * (i + .5))); } return this.tm; }
  update(dt, t) {
    const W = this.w, P = W.path, s = this.s, n = P.nearest(t.x, t.z, 60); s.red = false; s.on = !!n; if (!n) return s; const dir = n.tx * Math.sin(t.yaw) + n.tz * Math.cos(t.yaw) > 0 ? 1 : -1; s.limit = W.road.limitAt(n.s); s.lat = n.d; s.off = Math.abs(n.d) > 7; s.dir = dir;
    if (this.prev != null && Math.abs(n.d) < 6 && t.v > .5) W.terrain.towns.forEach((w, i) => { const line = w.s - dir * 7.5, a = P.delta(this.prev + dir * 5.2, line) * dir, b = P.delta(n.s + dir * 5.2, line) * dir; if (a > 0 && b <= 0 && a < 8 && W.phase(i) === 'r') s.red = true; }); this.prev = n.s; this.last = n.s;
    const d = this.goal ? P.delta(n.s, this.goal.s) : null; s.left = d == null ? null : Math.abs(d); s.eta = d == null ? null : this.time(n.s, d, dt); s.wrong = d != null && Math.abs(d) > 60 && Math.sign(d) !== dir && Math.abs(n.d) < 7 && t.v > 3; s.keep = Math.abs(n.d) < 5 && n.d * dir * W.map.driveSide < -.6; return s;
  }
}

export class Guide {
  constructor(world) { this.w = world; this.net = world.net; this.s = blank(); this.o = {}; this.route = null; this.t = 9; this.off = 0; this.bad = 0; this.pay = () => {}; this.say = () => {}; this.stops = new Map(); }
  // A yard as a goal: on a road with a median it can only be entered from its own side
  spot(site) { const r = site.road; return { road: r, s: site.s, dirs: r.pf.med ? [site.side * this.w.map.driveSide > 0 ? 1 : -1] : [1, -1] }; }
  size(t) { return { height: t.trailerOn ? Math.max(t.T.top ?? t.T.height, 4) : 4, mass: t.mass ?? 40000, length: t.trailerOn ? 16.5 : 7 }; }
  aim(goal, opt = {}) { this.goal = goal; this.opt = opt; this.route = null; this.at = 0; this.t = 9; this.off = 0; this.fresh = true; }
  // A road was closed or opened: look for a better way from here
  redo() { this.again = true; }
  plan(n, dir, t) { const free = this.fresh || this.inYard; this.fresh = false; const R = this.goal ? this.net.route({ road: n.road, s: n.s, dir }, this.spot(this.goal), this.size(t), { ...this.opt, turnBack: free ? 0 : 200 }) : null; this.route = R; this.none = this.goal && !R; if (R?.bars.length) this.none = R.bars[0]; return R; }
  update(dt, t) {
    const W = this.w, s = this.s, y = t.y; s.red = false; this.gates(dt, t); const node = W.nodeAt(t.x, t.z, y), n = W.net.near(t.x, t.z, 60, y, this.o); s.on = !!n; if (!n) return s; const r = n.road, al = n.tx * Math.sin(t.yaw) + n.tz * Math.cos(t.yaw), dir = al > 0 ? 1 : -1; s.lat = n.d; s.road = r.name; s.off = n.edge > 1.5 && !node; s.dir = dir; if (!node) s.limit = W.roads.limitAt(r, n.s); s.r = r; s.s = n.s;
    this.inYard = W.sites.some(q => q.dist(t.x, t.z) < 1); this.lights(t, n, dir); const roll = t.v > 2 && Math.abs(al) > .8;
    if (this.goal && !this.route) { if ((this.t += dt) > 1.5) { this.t = 0; this.plan(n, dir, t); if (this.none) this.say(typeof this.none === 'string' ? `No legal way for this load: ${this.none}` : 'No legal way to the yard from here', true); } }
    if (this.again && !node && !s.off) { this.again = false; const old = this.route?.legs.map(l => l.r.id).join(); this.plan(n, dir, t); if (this.route && this.route.legs.map(l => l.r.id).join() !== old) this.say('Road closed ahead. New route'); }
    const R = this.route; if (R) {
      let p = node ? null : R.place(r, n.s); if (node || this.inYard) this.off = Math.max(0, this.off - dt); else if (!p && !s.off) { if ((this.off += dt) > 2.2) { this.off = 0; this.plan(n, dir, t); if (this.route) this.say('New route'); return s; } }
      if (node && this.at != null) this.at = Math.min(this.at + Math.max(0, t.v) * dt, R.length); if (p) { this.off = 0; const back = roll && p.dir !== dir && !s.off; if (back) { if ((this.bad += dt) > 6) { this.bad = 0; this.plan(n, dir, t); p = this.route?.place(r, n.s) ?? p; } } else this.bad = 0; s.wrong = back; this.at = p.s; } else s.wrong = false; const L = (this.route ?? R).length; s.left = Math.max(0, L - (this.at ?? 0)); const q = (this.route ?? R).next(this.at ?? 0); s.next = q ? { text: q.text, ang: q.ang, dist: Math.max(0, q.at - (this.at ?? 0)), road: q.road } : null; s.eta = driveTime(this.route ?? R, this.at ?? 0); s.back = R.back && !this.inYard;
    } else { s.left = null; s.next = null; s.wrong = false; s.eta = null; }
    s.keep = !node && !s.off && (r.oneway ? roll && dir < 0 : n.d * dir * W.map.driveSide < -.6 && Math.abs(n.d) < r.hw); s.keepText = r.oneway ? 'No entry. This lane goes the other way' : r.pf.med ? 'Wrong carriageway. Turn round when it is safe' : 'Keep left'; return s;
  }
  lights(t, n, dir) { // did the nose cross a stop line on red? redIn: metres to a stop line that shows red now
    this.s.redIn = null; const f = t.spec.wb + 1.4; for (const k of [n.road.a, n.road.b]) { if (!k?.signal) continue; const a = k.arms.find(q => q.r === n.road && (q.end === 1) === (k === n.road.b)); if (!a || (a.end ? 1 : -1) !== dir) { this.stops.delete(k); continue; } const left = (a.end ? n.road.len - n.s : n.s) - a.stop - f, was = this.stops.get(k); this.stops.set(k, left); if (left > 0 && left < 130) { const l = this.w.light(k, a.ph); if (l === 'r' || l === 'y' && left > 2 + t.v * t.v / 5) this.s.redIn = Math.min(this.s.redIn ?? 999, left); } if (was > 0 && left <= 0 && was < 8 && t.v > .5 && n.edge < 0 && this.w.light(k, a.ph) === 'r') this.s.red = true; }
  }
  // Toll lanes: a tag opens the arm while rolling, the other lanes want a stop. One payment per passage
  gates(dt, t) {
    const G = this.w.street?.gates; if (!G) return; const f = t.spec.wb + 1.4; let near = null; for (const g of G) { const p = g.road.path.at(g.s, 0, this.gp ??= {}), dx = t.x - p.x, dz = t.z - p.z; if (dx * dx + dz * dz > 14400) { g.paid = false; g.open = false; g.wait = 0; continue; } const s = dx * p.tx + dz * p.tz, l = -dx * p.tz + dz * p.tx, ahead = (5.4 * g.dir - s) * g.dir - f; if (g.paid) { if (ahead < -30 - (t.trailerOn ? 12 : 0)) g.open = false; if (ahead < -60) g.paid = false; continue; } if (Math.abs(l - g.lat) > 1.9 || ahead < -1 || ahead > 60 || (Math.sin(t.yaw) * p.tx + Math.cos(t.yaw) * p.tz) * g.dir < .8) { g.wait = 0; continue; } near = g; const fee = Math.round((t.trailerOn ? 540 : 340) * (g.fee ?? 1) / 10) * 10; if (g.tag ? ahead < 24 && t.kmh < 48 : ahead < 14 && t.kmh < 1.5 && (g.wait += dt) > 1.4) { g.paid = g.open = true; this.pay(fee, g.tag ? 'FASTag toll' : 'Toll'); } else if (g.tag && ahead < 24) this.hint = 'Slow down for the toll gate'; else if (!g.tag && ahead < 30) this.hint = t.kmh < 1.5 ? 'Paying the toll' : 'Stop at the toll booth'; } if (!near || near.paid) this.hint = '';
  }
  // The scale: reads the axles while the truck stands on it
  scale(t, axles) { for (const q of this.w.street?.scales ?? []) { const d = Math.hypot(t.x - q.x, t.z - q.z); if (d > 40) { q.done = false; if (q.shown) { q.shown = false; q.show(['STOP ON', 'THE SCALE']); } continue; } if (d < 9 && t.kmh < 1 && !q.done) { q.done = q.shown = true; const g = axles().reduce((a, b) => a + b, 0); q.show([`${(g / 1000).toFixed(1)} t`, g > 45500 ? 'OVERWEIGHT' : 'OK, GO']); return { gross: g, over: g > 45500 }; } } return null; }
}
export const arrow = a => clamp(a ?? 0, -2.6, 2.6);
