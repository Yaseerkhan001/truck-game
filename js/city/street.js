// Boards and signals of a real city: direction boards worked out with the route finder, landmark boards, the end of the map, and pictures for street names.
import { Street } from '../region/street.js';
import { box, cyl } from '../geom.js';
import { local, FONT } from '../region/words.js';
const km = m => m < 950 ? `${Math.round(m / 50) * 50} m` : `${(m / 1000).toFixed(1)} km`;
export class CityStreet extends Street {
  // Half the picture size of a country map: there are many more boards here
  art(k, w, h, draw) { return w < 400 ? super.art(k, w, h, draw) : super.art(k, w / 2 | 0, h / 2 | 0, c => { c.scale(.5, .5); draw(c, w, h); }); }
  name(r) { const en = r.name, kn = r.names[1] && r.names[1] !== en ? r.names[1] : r.names[2]; return super.art('s' + en, 228, 84, (c, w, h) => { c.fillStyle = r.rank >= 6 ? '#0b6a3a' : '#14509b'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 3; c.strokeRect(4, 4, w - 8, h - 8); c.fillStyle = '#fff'; c.textAlign = 'center'; const t = (s, y, f) => { do c.font = `700 ${f--}px ${FONT}`; while (c.measureText(s).width > w - 20 && f > 9); c.fillText(s, w / 2, y); }; if (kn) { t(en, 41, 33); t(kn, 69, 23); } else t(en, 54, 36); }); }
  // A mast stands off every road and off the paved middle of the junction; if the first place is taken, further back or on the other side. Arms that only lead away have none
  mast(a, l) {
    const r = a.r, o = {}, N = this.net; if (r.oneway && !a.end) return null; for (const q of [0, 2, 4, 7, 10, 14, 19]) for (const e of r.oneway ? [l, -l] : [l]) { const s = a.end ? r.len - a.e.t + 1 - q : a.e.t - 1 + q, p = r.path.at(s, e, o); if (s < 1 || s > r.len - 1) continue; let ok = true; for (const [x, z] of [[0, 0], [.9, 0], [-.9, 0], [0, .9], [0, -.9]]) { const n = N.near(p.x + x, p.z + z, 8, p.y, this.mo ??= {}); if (n && n.edge < 0 || N.around(p.x, p.z, 2).some(k => Math.abs(k.y - p.y) < 3 && N.inside(k.poly, p.x + x, p.z + z))) { ok = false; break; } } if (ok) return [s, e]; } this.nomast = (this.nomast ?? 0) + 1; return null;
  }
  build() { this.gates = []; this.scales = []; this.signals(); this.ends(); this.places(); this.towards(); }
  ends() { for (const n of this.net.list) { const q = n.stop; if (!q || q.r.hw < 2.6) continue; const s = q.dir > 0 ? Math.max(q.r.t0 + 4, q.s - 6) : Math.min(q.r.len - q.r.t1 - 4, q.s + 6); this.board(q.r, s, q.dir, 3.4, 2.1, this.text('rim', 512, 310, '#e9b51a', '#16130c', [['Map ends here', 1.2], ['The real road goes on', .8], ['Turn back', .9]]), { far: 700, lat: 0, pole: 1.3 }); } }
  // A board with its name at each landmark, beside the nearest road
  places() {
    this.marks = []; for (const l of this.w.data.index.landmarks) { const n = this.net.near(l.x, l.z, 400, null, {}); if (!n) continue; const r = n.road, s = Math.min(Math.max(n.s, r.t0 + 12), Math.max(r.t0 + 12, r.len - r.t1 - 12)), L = local(l.name, this.map.langs.plateau); this.marks.push({ ...l, road: r, s }); if (r.len - r.t0 - r.t1 < 26) continue; const A = this.text('l' + l.name, 640, 300, '#6b1d1d', '#ffe9b0', [[l.name, 1.1], ...L.slice(0, 1).map(q => [q, .95])]); for (const dir of r.oneway ? [1] : [1, -1]) this.board(r, s, dir, 3.6, 1.7, A, { pole: 4.9, off: .8 }); /* above the lorry: streets here have no shoulder */ }
  }
  // Before the large junctions: where each arm leads. The way to every landmark is worked out on the real road graph, so a board never points the wrong way
  towards() {
    const N = this.net, big = N.list.filter(n => n.rank >= 6 && n.ends.filter(e => e.r.rank >= 5).length >= 3), T = this.marks.map(m => ({ m, W: N.toward(m.road, m.s) })); let count = 0; for (const n of big) for (const e of n.ends) {
      const r = e.r, dir = e.end ? 1 : -1, back = e.t + Math.min(55, (r.len - r.t0 - r.t1) * .5), s = e.end ? r.len - back : back; if (r.rank < 5 || r.oneway && dir < 0 || r.len - r.t0 - r.t1 < 50) continue; const from = N.edgeAt(r, s, dir), by = new Map(); if (!from) continue;
      for (const { m, W } of T) { let b = null; for (const f of n.out ?? []) { if (f === from.rev || n.no?.has(r.id + f.r.id)) continue; const c = W.cost[f.i]; if (c < 1e11 && (!b || c < b.c)) b = { c, f, d: W.dist[f.i] }; } if (b && b.d > 180) { const q = by.get(b.f.r); if (!q || b.d < q.d) by.set(b.f.r, { ...b, m }); } }
      const rows = [...by.values()].sort((a, b) => a.d - b.d).slice(0, 3).map(({ f, m, d }) => { const q = n.ends.find(k => k.r === f.r && (k.end === 0) === f.dir > 0) ?? n.ends.find(k => k.r === f.r), a = Math.atan2(q.dz, q.dx) - Math.atan2(-e.dz, -e.dx); return [Math.atan2(Math.sin(a), Math.cos(a)), m.name.replace('Belagavi ', ''), d]; }).sort((a, b) => a[0] - b[0]); if (rows.length < 2) continue;
      if (!this.R.free(r, s, -dir, 1)) continue; const A = this.ways(`${n.id}.${r.id}`, rows.map(([a, t, d]) => [a, t, km(d)]), this.map.langs.plateau); this.board(r, s, dir, 3.5, 3.5 * A.h / 720, A, { pole: 4.9, off: .7, far: 900 }); count++; }
    this.count = count; void box; void cyl;
  }
}
