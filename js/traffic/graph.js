// The lanes that traffic drives on, for both kinds of map: one closed road, or a network with junctions.
// A lane has a length and a direction of travel. `off` is metres to the right of the lane's middle, seen by the driver.
import { clamp, wrapAngle } from '../util.js';
import { connect } from '../net/lanes.js';

const RANK = { way: 5, slipway: 1, six: 5, dual: 5, avenue: 4, two: 3, street: 2, slip: 1, narrow: 1, dirt: 0 };
class Lane {
  constructor(o) { Object.assign(this, o); this.next = []; this.cars = []; this.side = []; this.opp = null; this.merge = null; this.dead = false; }
  // Distance along the road for a distance along this lane, and back
  rs(s) { return this.dir > 0 ? this.s0 + s : this.s1 - s; }
  ls(r) { return this.dir > 0 ? r - this.s0 : this.s1 - r; }
}
class RoadLane extends Lane {
  at(s, off = 0, o = {}) { const S = this.rs(s), l = this.lat + this.dir * off; this.path.at(S, l, o); if (this.dir < 0) { o.tx *= -1; o.tz *= -1; o.grade *= -1; o.k *= -1; } o.y = this.g.ground(this, S, l, o); return o; }
  limit(s) { return this.g.limit(this, this.rs(s)); }
}
// A curve through a junction
class Turn extends Lane {
  constructor(o) { super(o); this.len = this.line.length; this.turn = true; const p = this.line.p, A = (i, j) => Math.atan2(p[j][1] - p[i][1], p[j][0] - p[i][0]), n = p.length; this.ang = wrapAngle(A(n - 2, n - 1) - A(0, 1)); let k = 0; for (let i = 3; i < n - 3; i += 2) k = Math.max(k, Math.abs(wrapAngle(A(i, i + 3 >= n ? n - 1 : i + 3) - A(i - 3, i))) / Math.max(1, this.line.d[Math.min(n - 1, i + 3)] - this.line.d[i])); this.v = clamp(Math.sqrt(2.1 / Math.max(k, .004)), 2.6, 16); this.pts = []; for (let s = 0; s <= this.len; s += 2) { const q = this.line.at(s); this.pts.push([q.x, q.z, s, q.tx, q.tz]); } }
  at(s, off = 0, o = {}) { this.line.at(s, o); o.x -= o.tz * off; o.z += o.tx * off; o.k = 0; o.grade = 0; return o; }
  limit() { return this.v * 3.6; }
}
export class Lanes {
  constructor(W) { this.w = W; this.list = []; this.nodes = []; this.side = W.map.driveSide; W.net ? this.region() : this.ring(); this.anchors = []; for (const L of this.list) if (!L.turn) { const n = Math.max(1, Math.round(L.len / 45)); for (let i = 0; i < n; i++) { const s = (i + .5) * L.len / n, p = L.at(s); this.anchors.push({ L, s, x: p.x, z: p.z }); } } }
  put(L) { L.g = this; L.i = this.list.length; this.list.push(L); return L; }
  ring() { const P = this.w.path, two = [1, -1].map(dir => this.put(new RoadLane({ path: P, road: { id: 'ring', kind: 'two', pf: { lanes: [1.9] }, hw: 5.3 }, dir, k: 0, s0: 0, s1: P.length, len: P.length, lat: dir * this.side * 1.9, ring: true }))); for (const L of two) L.next = [L]; two[0].opp = two[1]; two[1].opp = two[0]; }
  region() {
    const N = this.w.net, side = this.side, by = this.by = new Map(); this.arrive = new Map(); for (const e of N.drive ?? N.edges) {
      const r = e.r, t0 = e.s0 < 1 && e.r.a && !e.r.a.joint ? r.t0 : 0, t1 = e.s1 > r.len - 1 && r.b && !r.b.joint ? r.t1 : 0, s0 = e.s0 + t0, s1 = e.s1 - t1; if (s1 - s0 < 4) continue; const l = (r.oneway ? r.pf.one ?? [0] : r.pf.lanes).map((a, k) => this.put(new RoadLane({ path: r.path, road: r, e, dir: e.dir, k, s0, s1, len: s1 - s0, lat: r.oneway && !r.pf.one ? 0 : side * e.dir * a }))); by.set(e, l); l.forEach((L, k) => { L.side = [l[k - 1] ?? null, l[k + 1] ?? null]; }); // side[0] is the slower neighbour, side[1] the faster one
    }
    for (const [e, l] of by) if (e.rev && l.length === 1 && !e.r.pf.med) l[0].opp = by.get(e.rev)?.[0] ?? null;
    for (const [e, l] of by) {
      const n = e.b; if (n.joint) { for (const f of n.out ?? []) { if (f === e.rev || !N.through(e, f, n)) continue; const m = by.get(f); if (!m) continue; if (f.r === e.r) l.forEach((L, k) => L.next.push(m[k])); else if (e.r === n.main) l[0].next.push(m[0]); /* exit */ else { l[0].next.push(m[0]); for (const [q, u] of by) if (q.b === n && q.r === n.main && q.dir === f.dir) { l[0].merge = { with: u[0], main: false }; u[0].merge = { with: l[0], main: true }; } } } continue; }
      if (n.dead || !(n.out ?? []).some(f => f !== e.rev && by.has(f))) { if (e.rev && by.has(e.rev)) { const L = l[0], M = by.get(e.rev)[0], p = L.at(L.len - 7), q = M.at(7), pts = [], R = Math.hypot(p.x - q.x, p.z - q.z) / 2, cx = (p.x + q.x) / 2, cz = (p.z + q.z) / 2; for (let i = 0; i <= 14; i++) { const a = Math.PI * i / 14, c = Math.cos(a), s = Math.sin(a); pts.push([cx + (p.x - cx) * c + p.tx * R * s * 1.6, cz + (p.z - cz) * c + p.tz * R * s * 1.6, p.y]); } const T = this.turn(null, L, M, pts); L.len -= 7; M.cut = 7; T.back = true; L.dead = true; } continue; }
      const J = this.node(n), out = n.out.filter(f => f !== e.rev && by.has(f) && !n.ban?.some(b => b[0] === e.r.id && b[1] === f.r.id) && !n.no?.has(e.r.id + f.r.id)); const arm = n.arms?.find(a => a.r === e.r && (a.end === 1) === (n === e.r.b)); for (const L of l) { L.node = J; L.arm = arm; L.stop = L.len - (arm ? Math.max(0, arm.stop - (e.dir > 0 ? e.r.t1 : e.r.t0)) : 1.2); }
      for (const f of out) { const m = by.get(f), probe = connect(e, 0, f, 0, side), P = probe.p, a = wrapAngle(Math.atan2(P.at(-1)[1] - P.at(-2)[1], P.at(-1)[0] - P.at(-2)[0]) - Math.atan2(P[1][1] - P[0][1], P[1][0] - P[0][0])), pairs = l.length === 1 ? [[0, n.island ? 0 : a > .7 && side < 0 ? m.length - 1 : 0]] : Math.abs(a) < .7 ? l.map((_, k) => [k, Math.min(k, m.length - 1)]) : (a > 0) === (side < 0) ? [[l.length - 1, m.length - 1]] : [[0, 0]]; for (const [i, j] of pairs) { const T = this.turn(J, l[i], m[j], connect(e, i, f, j, side)); T.rank = RANK[e.r.kind] * 10 + (Math.abs(a) < .5 ? 3 : (a > 0) === (side < 0) ? 1 : 2); T.straight = Math.abs(a) < .5; T.across = !T.straight && (a > 0) === (side < 0); } }
      for (const L of l) if (!L.next.length) { const s = l.find(q => q.next.length); if (s) for (const T of s.next) L.next.push(T); }
    }
    for (const J of this.nodes) this.conflicts(J);
  }
  node(n) { return this.map ??= new Map(), this.map.get(n) ?? (this.map.set(n, { n, turns: [], hold: [], wait: [], x: n.x, z: n.z, R: n.trim }), this.nodes.push(this.map.get(n)), this.map.get(n)); }
  turn(J, a, b, line) { if (Array.isArray(line)) { const d = [0]; for (let i = 1; i < line.length; i++) d.push(d[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1])); const p = line; line = { p, d, length: d.at(-1), at: connect.at ?? ((s, o = {}) => { s = clamp(s, 0, d.at(-1)); let i = 1; while (i < d.length - 1 && d[i] < s) i++; const u = p[i - 1], v = p[i], l = d[i] - d[i - 1] || 1, t = (s - d[i - 1]) / l; o.x = u[0] + (v[0] - u[0]) * t; o.z = u[1] + (v[1] - u[1]) * t; o.y = u[2]; o.tx = (v[0] - u[0]) / l; o.tz = (v[1] - u[1]) / l; return o; }) }; } const T = this.put(new Turn({ line, J, from: a, to: b, road: b.road, dir: b.dir, k: b.k })); T.next = [b]; a.next.push(T); J?.turns.push(T); return T; }
  // Where two ways through a junction come closer than a lorry's width: [from, to] on each
  conflicts(J) { const M = J.meet = new Map(), W = J.wide = new Map(), T = J.turns; for (let i = 0; i < T.length; i++) for (let j = i + 1; j < T.length; j++) { const A = T[i], B = T[j]; if (A.from === B.from) continue; let a0 = 1e9, a1 = -1, b0 = 1e9, b1 = -1; for (const p of A.pts) for (const q of B.pts) { const d = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2; if (d < 30) { const u = W.get(A.i * 4096 + B.i); if (!u) { W.set(A.i * 4096 + B.i, [p[2], p[2], q[2], q[2]]); } else { u[0] = Math.min(u[0], p[2]); u[1] = Math.max(u[1], p[2]); u[2] = Math.min(u[2], q[2]); u[3] = Math.max(u[3], q[2]); } } if (d < 8.4) { a0 = Math.min(a0, p[2]); a1 = Math.max(a1, p[2]); b0 = Math.min(b0, q[2]); b1 = Math.max(b1, q[2]); } } const u = W.get(A.i * 4096 + B.i); if (u) W.set(B.i * 4096 + A.i, [u[2], u[3], u[0], u[1]]); if (a1 >= 0) { M.set(A.i * 4096 + B.i, [a0, a1, b0, b1]); M.set(B.i * 4096 + A.i, [b0, b1, a0, a1]); } } }
  meet(A, B, wide) { return A.J?.[wide ? 'wide' : 'meet'].get(A.i * 4096 + B.i); }
  ground(L, S, l, o) { const W = this.w; if (!W.net) return o.y - Math.abs(l) * .012 + W.works.along(S, this.wo ??= {}).h; const r = L.road, w = W.works.of(r); return o.y + W.net.cross(r, S, l, o.b) + (w ? w.along(S, this.wo ??= {}).h : 0); }
  limit(L, S) { const W = this.w; return W.net ? W.roads.limitAt(L.road, S) : W.road.limitAt(S); }
  hump(L, s, d) { const W = this.w, w = W.net ? W.works.of(L.road) : W.works; return !!w && w.near(L.rs(s), L.dir, d); }
  on(r) { const M = this.roads ??= new Map(); if (!M.size) for (const L of this.list) if (!L.turn) (M.get(L.road) ?? M.set(L.road, []).get(L.road)).push(L); return M.get(r) ?? []; }
  // Lanes at a point: every lane of the road there, with the distance along each and the metres off its middle
  find(x, z, y, out = []) {
    out.length = 0; const W = this.w; if (!W.net) { const n = W.path.nearest(x, z, 20); if (n && Math.abs(n.d) < 9) for (const L of this.list) out.push({ L, s: L.ls(n.s), off: (n.d - L.lat) * L.dir }); return out; }
    const n = W.net.near(x, z, 6, y, this.no ??= {}); if (!n || n.beyond > 3) return out; for (const L of this.on(n.road)) if ( n.s >= L.s0 - 8 && n.s <= L.s1 + 8) out.push({ L, s: L.ls(n.s), off: (n.d - L.lat) * L.dir }); return out;
  }
}
