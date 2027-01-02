// Keeps outside cameras out of things. A ball is swept from the truck to the camera against the map's own collision shapes:
// ground and hills, buildings, roofs, tree trunks and crowns, poles, rails, traffic and the truck with its trailer.
import { clamp } from '../util.js';

// Where a segment p + d*t enters and leaves a box given in the box's own axes. Returns null when it misses
function slab(px, py, pz, dx, dy, dz, ax, bx, ay, by, az, bz, o) {
  let a = -1e9, b = 1e9; const one = (p, d, lo, hi) => { if (Math.abs(d) < 1e-9) return p >= lo && p <= hi; let u = (lo - p) / d, v = (hi - p) / d; if (u > v) { const w = u; u = v; v = w; } if (u > a) a = u; if (v < b) b = v; return a <= b; };
  if (!one(px, dx, ax, bx) || !one(py, dy, ay, by) || !one(pz, dz, az, bz)) return false; o.a = a; o.b = b; return b >= 0 && a <= 1;
}
const O = { a: 0, b: 0 };

export class CameraCollision {
  constructor(world) { this.w = world; this.near = []; this.own = []; this.key = ''; this.extra = []; } // extra: more boxes, for a parked trailer or tests
  // Solid things near the line from a to b. Boxes carry y0 and y1 in world height
  gather(ax, az, bx, bz) {
    const H = this.w.hash, L = this.near; L.length = 0; const x0 = Math.floor((Math.min(ax, bx) - 7) / 16), x1 = Math.floor((Math.max(ax, bx) + 7) / 16), z0 = Math.floor((Math.min(az, bz) - 7) / 16), z1 = Math.floor((Math.max(az, bz) + 7) / 16); this.mark = (this.mark ?? 0) + 1;
    for (let i = x0; i <= x1; i++) for (let j = z0; j <= z1; j++) for (const map of [H, this.w.over]) { const l = map?.get(i * 8192 + j); if (l) for (const o of l) if (o.mk !== this.mark) { o.mk = this.mark; L.push(o); } }
    for (const o of this.extra) L.push(o); return L;
  }
  // How far (0 to 1) a ball of radius r gets from A to B before it touches the map
  cast(A, B, r, traffic = true) {
    const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, len = Math.hypot(dx, dy, dz); if (len < 1e-3) return 1; let t = 1; this.what = '';
    const box = (x, z, c, s, hw, hd, y0, y1, name) => { const ex = A.x - x, ez = A.z - z; if (slab(ex * c - ez * s, A.y, ex * s + ez * c, dx * c - dz * s, dy, dx * s + dz * c, -hw - r, hw + r, y0 - r, y1 + r, -hd - r, hd + r, O) && O.a < t && O.a > 0) { t = O.a; this.what = name; } };
    for (const o of this.gather(A.x, A.z, B.x, B.z)) {
      if (o.box) { const b = o.box; if (b.name === 'street lamp') continue; /* too small to hide the truck; settle() keeps the camera out of it */ box(b.x, b.z, b.c, b.s, b.hw, b.hd, b.y0 ?? -99, b.y1 ?? 99, b.name ?? 'building'); }
      else if (o.crown) { const ex = A.x - o.x, ey = A.y - o.y, ez = A.z - o.z, R = o.crown + r, a = len * len, b = ex * dx + ey * dy + ez * dz, q = ex * ex + ey * ey + ez * ez - R * R; if (q > 0) { const D = b * b - a * q; if (D > 0) { const u = (-b - Math.sqrt(D)) / a; if (u > 0 && u < t) { t = u; this.what = 'tree'; } } } }
    }
    if (traffic) for (const q of this.w.traffic?.list ?? []) { if (q.x == null || Math.hypot(q.x - B.x, q.z - B.z) > len + 8) continue; box(q.x, q.z, Math.cos(q.yaw), Math.sin(q.yaw), q.d.wid / 2, q.d.len / 2, q.y, q.y + q.d.hgt, 'traffic'); }
    // Ground: walk along the line, then refine the crossing
    const n = Math.ceil(len * t / 1.1), g = u => A.y + dy * u - this.w.ground(A.x + dx * u, A.z + dz * u) - Math.min(r, .45); let p = 0, h0 = g(0); for (let i = 1; i <= n; i++) { const u = t * i / n, h = g(u); if (h < 0 && h0 > 0) { let lo = p, hi = u; for (let k = 0; k < 5; k++) { const m = (lo + hi) / 2; g(m) < 0 ? hi = m : lo = m; } t = lo; this.what = 'ground'; break; } p = u; h0 = h; }
    return t;
  }
  // Boxes around the truck and trailer: [centre x, z, cos, sin, half width, half length, bottom, top]
  body(c) {
    const t = c.truck, S = c.rig().spec, L = this.own; L.length = 0; const add = (ox, oz, yaw, y, a, b, hw, y0, y1) => { const s = Math.sin(yaw), k = Math.cos(yaw), m = (a + b) / 2; L.push([ox + s * m, oz + k * m, k, s, hw, (a - b) / 2, y + y0, y + y1]); }, dz = S.dz ?? 0, z = S.cabin.shell;
    add(t.x, t.z, t.yaw, t.y, z[0] + dz, z[1] + dz, 1.32, .2, z[2]); add(t.x, t.z, t.yaw, t.y, z[1] + dz, (S.tail ?? -1.1) - .1, 1.28, .2, 1.45);
    const m = S.cabin.mirrors?.['1']; if (m) add(t.x, t.z, t.yaw, t.y, m[2] + dz + .3, m[2] + dz - .35, m[0] + .22, m[1] - .75, m[1] + .5); // mirrors
    const g = c.trailer(); if (g) add(g.x, g.z, g.yaw, g.y, t.T.front + .05, t.T.back - .02, t.T.halfWidth + .11, .2, g.top ?? 4.15); return L;
  }
  // Ball against the truck itself: how deep inside, 0 when clear
  inOwn(p, r) { let m = 0; for (const [x, z, c, s, hw, hd, y0, y1] of this.own) { const ex = p.x - x, ez = p.z - z, u = Math.abs(ex * c - ez * s), v = Math.abs(ex * s + ez * c), d = Math.min(hw + r - u, hd + r - v, p.y - y0 + r, y1 + r - p.y); if (d > m) m = d; } return m; }
  // Distance along A to B after which the ball is outside the truck
  exit(A, B, r) { const dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z; let t = 0; for (const [x, z, c, s, hw, hd, y0, y1] of this.own) { const ex = A.x - x, ez = A.z - z; if (slab(ex * c - ez * s, A.y, ex * s + ez * c, dx * c - dz * s, dy, dx * s + dz * c, -hw - r, hw + r, y0 - r, y1 + r, -hd - r, hd + r, O)) t = Math.max(t, O.b); } return t; }
  // Push a ball out of thin things and roofs it ended up in, and with `own` out of the truck and trailer too. Returns true when it had to move
  settle(p, r, own) {
    let hit = false; for (let k = 0; k < 3; k++) { let moved = false;
      if (own) for (const [x, z, c, s, hw, hd, y0, y1] of this.own) { const ex = p.x - x, ez = p.z - z, u = ex * c - ez * s, v = ex * s + ez * c, du = hw + r - Math.abs(u), dv = hd + r - Math.abs(v), up = y1 + r - p.y; if (du <= 0 || dv <= 0 || up <= 0 || p.y < y0 - r) continue; const m = Math.min(du, dv, up); if (m === up) p.y += up; else { const a = m === du ? Math.sign(u) * du : 0, e = m === du ? 0 : Math.sign(v) * dv; p.x += a * c + e * s; p.z += -a * s + e * c; } moved = true; }
      for (const o of this.gather(p.x, p.z, p.x, p.z)) {
        if (o.box) { const b = o.box, y0 = b.y0 ?? -99, y1 = b.y1 ?? 99, ex = p.x - b.x, ez = p.z - b.z, u = ex * b.c - ez * b.s, v = ex * b.s + ez * b.c, du = b.hw + r - Math.abs(u), dv = b.hd + r - Math.abs(v), up = y1 + r - p.y, dn = p.y - y0 + r; if (du <= 0 || dv <= 0 || up <= 0 || dn <= 0) continue; const m = Math.min(du, dv, up, dn); if (m === up) p.y += up; else if (m === dn) p.y -= dn; else { const a = m === du ? Math.sign(u) * du : 0, e = m === du ? 0 : Math.sign(v) * dv; p.x += a * b.c + e * b.s; p.z += -a * b.s + e * b.c; } moved = true; }
        else if (o.crown) { const ex = p.x - o.x, ey = p.y - o.y, ez = p.z - o.z, d = Math.hypot(ex, ey, ez), R = o.crown + r; if (d < R && d > 1e-3) { p.x += ex / d * (R - d); p.y += ey / d * (R - d); p.z += ez / d * (R - d); moved = true; } }
        else if (o.r != null) { const top = o.y1 ?? 99, ex = p.x - o.x, ez = p.z - o.z, d = Math.hypot(ex, ez), R = o.r + r; if (d < R && d > 1e-3 && p.y < top + r) { p.x += ex / d * (R - d); p.z += ez / d * (R - d); moved = true; } }
      }
      for (const q of this.w.traffic?.list ?? []) { if (q.x == null || Math.abs(q.x - p.x) > 9 || Math.abs(q.z - p.z) > 9) continue; const s = Math.sin(q.yaw), c = Math.cos(q.yaw), ex = p.x - q.x, ez = p.z - q.z, u = ex * c - ez * s, v = ex * s + ez * c, du = q.d.wid / 2 + r - Math.abs(u), dv = q.d.len / 2 + r - Math.abs(v), up = q.y + q.d.hgt + r - p.y; if (du <= 0 || dv <= 0 || up <= 0) continue; const m = Math.min(du, dv, up); if (m === up) p.y += up; else { const a = m === du ? Math.sign(u) * du : 0, e = m === du ? 0 : Math.sign(v) * dv; p.x += a * c + e * s; p.z += -a * s + e * c; } moved = true; }
      const n = this.w.path.nearest(p.x, p.z, 12); if (n && Math.abs(Math.abs(n.d) - (n.road ? n.road.hw + .65 : 5.95)) < .3 + r && this.w.road.railAt(n.s, Math.sign(n.d))) { const top = n.y + 1.15 + r; if (p.y < top) { p.y = top; moved = true; } }
      const g = this.w.ground(p.x, p.z) + r; if (p.y < g) { p.y = g; moved = true; } hit ||= moved; if (!moved) break; }
    return hit;
  }
  // Nothing between two points, apart from thin poles
  sees(A, B, r = .15) { return this.cast(A, B, r) > .995; }
  // Free place for a camera ball
  free(p, r = .5) { const x = p.x, y = p.y, z = p.z, hit = this.settle(p, r); p.x = x; p.y = y; p.z = z; return !hit; }
  // Lowest thing overhead at a place, or Infinity in the open
  ceiling(x, y, z) { let m = Infinity; for (const o of this.gather(x, z, x, z)) { const b = o.box; if (!b || b.y0 == null || b.y0 < y) continue; const ex = x - b.x, ez = z - b.z; if (Math.abs(ex * b.c - ez * b.s) < b.hw + .3 && Math.abs(ex * b.s + ez * b.c) < b.hd + .3) m = Math.min(m, b.y0); } return m; }
}
