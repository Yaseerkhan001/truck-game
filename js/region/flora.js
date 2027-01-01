// Plants of a region, put in square by square around the eye and cleared again behind it. The same place always grows the same trees.
import { rng, noise, smooth } from '../util.js';
import { Vegetation } from '../vegetation.js';

const CELL = 128, REACH = [900, 1300, 1700, 2100];
const of = (r, L) => { let q = r(), s = 0; for (const [, p] of L) s += p; q *= s; for (const [k, p] of L) if ((q -= p) < 0) return k; return L[0][0]; };
// What grows where: the wet wall of the ghats, the dry plateau above it, the coast below
const GHAT = [['ever', .56], ['shrub', .16], ['bamboo', .13], ['mango', .06], ['fern', .05], ['areca', .04]], DRY = [['neem', .27], ['shrub', .24], ['lantana', .16], ['mango', .12], ['gulmohar', .07], ['banyan', .012], ['ever', .12]], WET = [['coco', .34], ['areca', .10], ['mango', .15], ['shrub', .16], ['banana', .08], ['ever', .14], ['lantana', .05], ['bamboo', .03]];
export class Flora extends Vegetation {
  scatter() { }
  zone(y, w) { return y < 70 ? WET : w > .45 ? GHAT : DRY; }
  plant(i, j) {
    const r = rng(i * 7919 + j * 104729 + 17), T = this.t, L = [], put = (x, z, kind, s, gap = 3.2) => { if (T.bare(x, z, gap)) return; const y = T.height(x, z); if (y < 1.6) return; L.push([x, y - .08, z, this.pick(kind, r), s, r() * 6.283, r(), r()]); }; const cx = (i + .5) * CELL, cz = (j + .5) * CELL; if (Math.abs(cx) > 4300 || Math.abs(cz) > 4300) return L; T.base(cx, cz); if (T.coast > 110) return L; T.around?.(cx, cz, CELL / 2); const any = () => [(i + r()) * CELL, (j + r()) * CELL];
    for (let q = 0; q < 74; q++) { const [x, z] = any(), w = T.mask(x, z, 1); if (r() > w * .95 + .02) continue; if (T.field(x, z).on) continue; const s = T.slope(x, z); if (s > 1.1) continue; put(x, z, of(r, this.zone(T.height(x, z), w)), .74 + r() * .5); }
    for (let q = 0; q < 34; q++) { const [x, z] = any(), f = T.field(x, z); if (f.on ? f.edge < 3 && r() < .75 : T.mask(x, z) > -.5 && r() < .08) put(x, z, of(r, T.height(x, z) < 70 ? WET : DRY), .68 + r() * .4); }
    // Bushes and ferns close to the roads
    const net = this.w?.net; if (net && net.near(cx, cz, 130)) for (let q = 0; q < 110; q++) { const [x, z] = any(), n = net.near(x, z, 46); if (!n || r() > smooth(46, 12, Math.abs(n.d)) || noise(x / 40, z / 40) < -.1) continue; if (T.field(x, z).on || T.slope(x, z) > 1.15) continue; put(x, z, of(r, n.road.ghat ? [['fern', .36], ['shrub', .36], ['lantana', .2], ['bamboo', .04]] : [['shrub', .4], ['lantana', .42], ['fern', .08], ['banana', .05]]), .65 + r() * .6, 1.6); }
    if (T.coast > -260) for (let q = 0; q < 40; q++) { const [x, z] = any(); T.base(x, z); if (T.coast > -190 && T.coast < -70 && r() < .8) put(x, z, 'coco', .72 + r() * .4); } return L;
  }
  grow(i, j) {
    const list = this.plant(i, j), k = i * 1000 + j, c = this.hold(k, list), W = this.w; c.x = (i + .5) * CELL; c.z = (j + .5) * CELL; c.own = [];
    if (W) for (const t of list) { const v = this.kinds[t[3]]; if (!v.trunk || !W.net.near(t[0], t[2], 34)) continue; const a = { x: t[0], z: t[2], r: v.trunk * t[4], y1: 99 + t[1] }; W.put(a.x, a.z, a.r, a); c.own.push(a); if (v.crown) { const b = { x: t[0], y: t[1] + v.crown[0] * t[4], z: t[2], crown: v.crown[1] * t[4] }; W.put(b.x, b.z, b.crown, b, W.over); c.own.push(b); } } return c;
  }
  fell(k, c) { this.drop(k); for (const o of c.own) o.crown ? this.w.take(o.x, o.z, o.crown, o, this.w.over) : this.w.take(o.x, o.z, o.r, o); }
  update(p, quality, all) {
    const R = REACH[quality], a = v => Math.floor(v / CELL); const until = all ? 0 : performance.now() + (this.budget ?? 1.4); let left = 1; const k = a(p.x) * 1000 + a(p.z); if (k !== this.on || this.todo || all) { this.on = k; this.todo = false; const D = []; for (let i = a(p.x - R); i <= a(p.x + R); i++) for (let j = a(p.z - R); j <= a(p.z + R); j++) { const d = Math.hypot((i + .5) * CELL - p.x, (j + .5) * CELL - p.z); if (d < R && !this.cells.has(i * 1000 + j)) D.push([d, i, j]); } D.sort((x, y) => x[0] - y[0]); for (const [, i, j] of D) { if (until && !left && performance.now() > until) { this.todo = true; break; } this.grow(i, j); left = 0; } for (const [q, c] of this.cells) if (Math.hypot(c.x - p.x, c.z - p.z) > R + 260) this.fell(q, c); }
    super.update(p, quality);
  }
}
