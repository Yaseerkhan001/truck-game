// Route pictures: the round map that turns with the truck, also shown on the cab's screen, and the large map of the whole road.
const TOWN = '#6b5a48', WATER = '#3b7f97', ROAD = '#e9dfc6', EDGE = '#17221d';
export class MapPics {
  // round: small canvas, big: large canvas
  constructor(world, round, big) { this.w = world; this.c = round; this.x = round.getContext('2d'); this.b = big; let a = 1e9, b = -1e9, c = 1e9, d = -1e9; const P = world.path; for (let s = 0; s < P.length; s += 20) { const p = P.at(s); a = Math.min(a, p.x); b = Math.max(b, p.x); c = Math.min(c, p.z); d = Math.max(d, p.z); } this.box = [(a + b) / 2, (c + d) / 2, Math.max(b - a, d - c) + 420]; }
  land(c, k) { // water, towns and road, in metres
    const W = this.w, P = W.path, L = W.map.lake; c.fillStyle = WATER; c.beginPath(); c.arc(L.x, L.z, L.r, 0, 7); c.fill(); c.strokeStyle = WATER; c.lineWidth = 34; c.beginPath(); W.map.river.forEach(([x, z], i) => i ? c.lineTo(x, z) : c.moveTo(x, z)); c.stroke();
    for (const t of W.terrain.towns) { const p = P.at(t.s); c.save(); c.translate(p.x, p.z); c.rotate(Math.atan2(-p.tx, p.tz)); c.fillStyle = TOWN; c.fillRect(-40, -t.half, 80, t.half * 2); c.restore(); } this.line(c, 0, P.length, EDGE, 26 * k); this.line(c, 0, P.length, ROAD, 17 * k);
  }
  line(c, a, n, col, w) { const P = this.w.path; c.strokeStyle = col; c.lineWidth = w; c.lineJoin = 'round'; c.beginPath(); for (let i = 0; i <= n; i += 12) { const p = P.at(a + i); i ? c.lineTo(p.x, p.z) : c.moveTo(p.x, p.z); } c.stroke(); }
  dot(c, x, z, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, z, r, 0, 7); c.fill(); }
  route(c, t, to, last, k) { if (!to) return; const P = this.w.path, n = P.nearest(t.x, t.z, 400), s = n ? n.s : last ?? 0, D = P.delta(s, to.s); this.line(c, D > 0 ? s : to.s, Math.abs(D), '#ff5a2a', 17 * k); this.dot(c, to.bay.x, to.bay.z, 26 * k, '#ffb31a'); }
  arrow(c, s) { c.fillStyle = '#fff'; c.strokeStyle = '#1b1f23'; c.lineWidth = 6 * s; c.beginPath(); c.moveTo(0, -26 * s); c.lineTo(18 * s, 18 * s); c.lineTo(0, 8 * s); c.lineTo(-18 * s, 18 * s); c.closePath(); c.stroke(); c.fill(); }
  // t: truck, to: yard of the job, last: last known place on the road
  small(t, to, last) {
    const c = this.x, S = this.c.width; c.fillStyle = '#26443a'; c.fillRect(0, 0, S, S); c.save(); c.translate(S / 2, S * .64); c.rotate(t.yaw + Math.PI); c.scale(.62, .62); c.translate(-t.x, -t.z); this.land(c, 1); this.route(c, t, to, last, 1); this.dot(c, this.w.fuel.x, this.w.fuel.z, 18, '#7fd0ff'); if (t.dropped) this.dot(c, t.dropped.x, t.dropped.z, 14, '#5ad1c6'); for (const f of this.friends?.() ?? []) this.dot(c, f.x, f.z, 15, '#ff9ad5'); c.restore(); c.save(); c.translate(S / 2, S * .64); this.arrow(c, 1); c.restore();
  }
  full(t, to, last) {
    const c = this.b.getContext('2d'), S = this.b.width, [cx, cz, w] = this.box, k = S / w, P = this.w.path, at = (x, z) => [(x - cx) * k + S / 2, (z - cz) * k + S / 2]; c.fillStyle = '#26443a'; c.fillRect(0, 0, S, S); c.save(); c.translate(S / 2, S / 2); c.scale(k, k); c.translate(-cx, -cz); this.land(c, 1.7); this.route(c, t, to, last, 1.7); c.restore();
    c.font = '600 27px "Barlow Condensed",sans-serif'; c.textAlign = 'center'; c.lineWidth = 6; c.strokeStyle = '#17221dcc'; const say = (x, z, s, col = '#f4f2ec') => { let [a, b] = at(x, z); const h = c.measureText(s).width / 2 + 14; a = Math.min(Math.max(a, h), S - h); b = Math.min(Math.max(b, 34), S - 14); c.strokeText(s, a, b); c.fillStyle = col; c.fillText(s, a, b); }, mark = (x, z, r, col) => { const [a, b] = at(x, z); this.dot(c, a, b, r, col); };
    for (const q of this.w.terrain.towns) { const p = P.at(q.s); say(p.x + 210, p.z, q.name ?? ''); } for (const d of this.w.depots) { const on = to && d.id === to.id; mark(d.bay.x, d.bay.z, on ? 15 : 10, on ? '#ffb31a' : '#f0d9a8'); say(d.bay.x, d.bay.z - 60, d.name, on ? '#ffb31a' : '#f4f2ec'); } mark(this.w.fuel.x, this.w.fuel.z, 10, '#7fd0ff'); say(this.w.fuel.x, this.w.fuel.z + 95, this.w.map.fuel.name, '#bfe6ff');
    if (t.dropped) { mark(t.dropped.x, t.dropped.z, 11, '#5ad1c6'); say(t.dropped.x, t.dropped.z + 90, 'Your trailer', '#9ff0e6'); } const [a, b] = at(t.x, t.z); c.save(); c.translate(a, b); c.rotate(Math.PI - t.yaw); this.arrow(c, 1.15); c.restore();
  }
}
