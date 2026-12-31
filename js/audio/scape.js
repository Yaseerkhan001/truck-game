// What can be heard around a place: how much town, trees and sea there is, and where the nearest river, works, pump and bells are.
import { clamp, smooth } from '../util.js';
function along(L, x, z) { let b = null, m = 1e9; for (let i = 0; i < L.length - 1; i++) { const [ax, az] = L[i], dx = L[i + 1][0] - ax, dz = L[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), px = ax + dx * t, pz = az + dz * t, d = Math.hypot(px - x, pz - z); if (d < m) { m = d; b = [px, pz]; } } return [b, m]; }
export function scape(W, x, y, z) {
  const M = W.map, o = { town: 0, trees: .6, sea: 0, deck: false }, D = (a, b) => Math.hypot(a - x, b - z); let bell = M.places?.find(p => p.kind === 'temple');
  if (W.region) {
    const n = W.net.near(x, z, 90, null, {}); if (n) { const r = n.road; let u = 0; for (const [a, b] of r.urbanS ?? []) u = Math.max(u, 1 - smooth(0, 120, Math.max(a - n.s, n.s - b))); for (const t of r.townS ?? []) u = Math.max(u, 1 - smooth(t.half, t.half + 130, Math.abs(t.s - n.s))); o.town = u; o.deck = !!r.deck?.[n.i] && n.edge < 1; if (r.ghat) o.trees = 1; }
    W.terrain.base(x, z); o.sea = smooth(-900, -60, W.terrain.coast) * (1 - smooth(20, 70, y)); o.trees *= 1 - o.town * .7; if (bell) { const p = W.net.byId[bell.road].path.at(bell.s, bell.lat); bell = [p.x, y + 8, p.z]; }
  } else {
    const P = W.path, n = P.nearest(x, z, 200); if (n) for (const t of M.towns ?? []) { const s = P.keyToS(t.at), d = Math.abs(P.delta(s, n.s)); o.town = Math.max(o.town, 1 - smooth(t.half, t.half + 140, d)); } if (n && M.bridge) o.deck = Math.abs(n.s - P.keyToS(M.bridge.at)) < M.bridge.half && Math.abs(n.d) < 6; o.trees *= 1 - o.town * .6; const t = M.towns?.[0], p = t && P.at(P.keyToS(t.at), 20); bell = p && [p.x, y + 8, p.z];
  }
  if (bell && D(bell[0], bell[2]) < 260) o.bell = bell; if (M.river) { const [p, d] = along(M.river, x, z); if (d < 260) o.river = [p[0], W.terrain.height(p[0], p[1]) + 1, p[1]]; }
  const E = W.traffic?.events?.list?.find(e => e.kind === 'works' && D(e.x, e.z) < 260), yard = W.sites?.find(s => !s.fuel && D(s.x, s.z) < 160), pump = W.sites?.find(s => s.fuel && D(s.x, s.z) < 140); if (E) o.works = [E.x, y + 1, E.z]; else if (yard) o.works = [yard.x - yard.nx * -20, yard.y + 2, yard.z + yard.nz * 20]; if (pump) o.motor = [pump.x, pump.y + 1, pump.z]; else if (o.town > .5) o.motor = null; return o;
}
