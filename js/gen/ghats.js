// The lie of the land of the Ghat Highway: a wide valley with low hills and granite knolls, ringed by carved mountain ranges with cliffs, ledges and landslides.
import { fbm, noise, ridged, smooth, lerp, clamp, rng } from '../util.js';
import { carve, sample, gully } from './erode.js';

const seg = (x, z, P) => { let b = 1e9, at = 0; for (let i = 0; i < P.length - 1; i++) { const [ax, az] = P[i], dx = P[i + 1][0] - ax, dz = P[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1), d = Math.hypot(ax + dx * t - x, az + dz * t - z); if (d < b) { b = d; at = i + t; } } return [b, at]; };
export const FAR = 10240;
// Steps in the rock: beds of different hardness weather into cliffs with ledges between them. p: height of one bed
const step = (h, p, sharp) => { const q = h / p, i = Math.floor(q), t = q - i; return (i + smooth(.5 - sharp, .5 + sharp, t)) * p; };

export class Ghats {
  constructor(def) {
    this.def = def; const L = def.land; this.L = L; this.slips = [];
    const lift = (x, z) => { let u = 0; for (const g of L.ranges) { const [d] = seg(x, z, g.at), w = g.w * (1 + .45 * noise(x / 900 + g.h, z / 900)); u = Math.max(u, g.h * Math.exp(-((d / w) ** 2))); } const r = Math.max(Math.abs(x), Math.abs(z)); return Math.max(u, smooth(2900, 5600, r) * (.42 + .75 * fbm(x / 2600 + 3, z / 2600 + 8, 3)) * L.far) * (1 + .5 * fbm(x / 1300, z / 1300 + 4, 2)); };
    const flat = (x, z) => { const r = this.rim(x, z); return r < 0 ? 0 : null; };
    this.g = carve({ R: FAR, levels: [[81, 46], [161, 26], [321, 12]], rise: (x, z) => lift(x, z) * .05, floor: flat, hard: (x, z, h) => .62 + .55 * smooth(-.25, .3, noise(x / 1500 + 9, z / 1500)) - .30 * smooth(.35, .6, (h / 190 + noise(x / 2600, z / 2600) * .8) % 1) });
    // Bring the highest summit to the height that the map asks for
    let top = 0; for (const v of this.g.h) top = Math.max(top, v); this.k = L.top / top;
  }
  // Below 0 on the valley floor. The rim wanders, and the river leaves through a gap in the east
  rim(x, z) { let d = 1e9; const L = this.L; d = Math.hypot(x - L.basin[0], (z - L.basin[1]) * 1.02) - L.basin[2] - noise(x / 620 + 2, z / 620) * 260 - noise(x / 210, z / 210 + 6) * 60; for (const [a, b, w] of L.spurs) { const [q, t] = seg(x, z, [a, b]); d = Math.max(d, w * (1 - t * .55) - q); } if (L.gap) { const [q, t] = seg(x, z, L.gap.at); d = Math.min(d, q - L.gap.w * (1 + t * .8)); } return d; }
  // Height of the mountains alone, without small detail
  bulk(x, z) { const w = 1 + 0; return sample(this.g.h, this.g.n, FAR, x + noise(x / 330 + 40, z / 330) * 88 * w + noise(x / 120, z / 120 + 9) * 26, z + noise(x / 330, z / 330 + 70) * 88 * w + noise(x / 120 + 31, z / 120) * 26) * this.k; }
  // Finished height. out: s how much rock shows, f cliff, v valley (wet and wooded), e bare soil
  height(x, z, fine, out) {
    const L = this.L; let h = Math.max(4, 24 + fbm(x / 560 + 7, z / 560, 5) * L.roll), cliff = 0, vale = 0, bare = 0, rock = 0;
    for (const [kx, kz, r, t] of L.knolls) { const dx = x - kx, dz = z - kz, d = Math.hypot(dx, dz) / (r * (1 + .28 * noise(x / 130 + kx, z / 130) + .1 * noise(x / 46, z / 46 + kz))); if (d < 1) { const q = 1 - d * d, y = t * (q * q * (3 - 2 * q)) * (1 + .10 * noise(x / 40, z / 40)); h += y; rock = Math.max(rock, smooth(.18, .62, q) * smooth(-.35, .25, noise(x / 60 + 5, z / 60) + .25)); } }
    const m = this.bulk(x, z); if (m > .4) {
      const e = 26, gx = (this.bulk(x + e, z) - this.bulk(x - e, z)) / (2 * e), gz = (this.bulk(x, z + e) - this.bulk(x, z - e)) / (2 * e), s = Math.hypot(gx, gz), k = smooth(.12, .55, s) * smooth(4, 60, m), g = gully(x / 210, z / 210, gx, gz, fine ? 4 : 2); let y = m + (g - .38) * 34 * k + fbm(x / 95 + 11, z / 95, fine ? 4 : 2) * 13 * smooth(10, 90, m); vale = clamp(.5 - g * .9, 0, 1) * k;
      // Cliffs only where the hard beds come out, in bands that follow the contour
      const hb = smooth(-.02, .3, fbm(x / 760 + 21, z / 760 + 5, 2) + (s - .55) * .55) * smooth(.34, .7, s) * smooth(40, 120, m); if (hb > .01) { const wob = noise(x / 340, z / 340) * 30 + noise(x / 90, z / 90) * 9, a = step(y + wob, 74, .2) - wob, b = fine ? step(y + wob * .7, 23, .24) - wob * .7 : y; y = lerp(y, lerp(a, b, fine ? .42 : 0), hb * .86); cliff = hb; }
      h += y * smooth(0, 22, m); if (h < 4) h = 4;
    }
    for (const q of this.slips) { const dx = x - q.x, dz = z - q.z, u = dx * q.dx + dz * q.dz, v = Math.abs(-dx * q.dz + dz * q.dx), t = u / q.len, W = q.w * (.55 + .75 * t) * (1 + .3 * noise(x / 14, z / 14)); if (t < -.08 || t > 1.35 || v > W * 1.3) continue; const c = 1 - smooth(.55, 1, v / W), up = smooth(-.05, .06, t) * (1 - smooth(.55, .8, t)), low = smooth(.6, .85, t) * (1 - smooth(1.05, 1.3, t)); h += c * (low * q.w * .17 - up * q.w * .24) + c * noise(x / 5, z / 5) * .9 * (up * .5 + low); bare = Math.max(bare, (1 - smooth(.7, 1.12, v / W)) * smooth(-.07, 0, t) * (1 - smooth(1.12, 1.3, t))); }
    if (out) { out.f = cliff; out.v = vale; out.e = bare; out.s = rock; out.m = m; } return h;
  }
  // A few fresh landslides: long bare scars on steep wooded slopes with a fan of rubble below. near(x, z): metres to the road
  slide(near, count, seed = 9) {
    const r = rng(seed), H = (x, z) => this.height(x, z, true); for (let i = 0; i < 4000 && this.slips.length < count; i++) { const x = (r() - .5) * 3900, z = (r() - .5) * 3900, e = 14, gx = (H(x + e, z) - H(x - e, z)) / (2 * e), gz = (H(x, z + e) - H(x, z - e)) / (2 * e), s = Math.hypot(gx, gz); if (s < .42 || s > 1.25) continue; const len = 70 + r() * 120, w = 9 + r() * 12, dx = -gx / s, dz = -gz / s, d0 = near(x, z), d1 = near(x + dx * len * 1.3, z + dz * len * 1.3); if (d0 < 45 || d1 < 34 || d0 > 900 || this.slips.some(q => Math.hypot(q.x - x, q.z - z) < 380)) continue; this.slips.push({ x, z, dx, dz, len, w }); } return this.slips;
  }
}
