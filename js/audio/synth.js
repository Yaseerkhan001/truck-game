// Original sounds, all calculated here: engine loops built from single combustion events, and textures such as gravel, rain on a roof,
// insects, voices of a market. Nothing is downloaded or recorded.
import { rng } from '../util.js';
const TAU = Math.PI * 2;

// Two-pole band pass run twice around the loop, so that the end flows into the start
function ring(x, sr, f, q, out, gain) { const w = TAU * Math.min(f, sr * .45) / sr, al = Math.sin(w) / (2 * q), a0 = 1 + al, b = al / a0, a1 = -2 * Math.cos(w) / a0, a2 = (1 - al) / a0, n = x.length; let x1 = 0, x2 = 0, y1 = 0, y2 = 0; for (let p = 0; p < 2; p++) for (let i = 0; i < n; i++) { const y = b * (x[i] - x2) - a1 * y1 - a2 * y2; x2 = x1; x1 = x[i]; y2 = y1; y1 = y; if (p) out[i] += y * gain; } }
function norm(o, rms = .2) { let s = 0, m = 0; for (const v of o) m += v; m /= o.length; for (let i = 0; i < o.length; i++) { o[i] -= m; s += o[i] * o[i]; } const k = rms / Math.sqrt(s / o.length || 1); for (let i = 0; i < o.length; i++) o[i] = Math.tanh(o[i] * k * 1.1) / 1.1; return o; }

// How each engine and each way of running it sounds. ex: exhaust pulse, wide: its length, kn: combustion knock, mech: valve gear, pipe and body: resonances
const V8 = { cyl: 8, pipe: [[62, 2.2, 1], [118, 2.6, .8], [205, 2.4, .45], [420, 1.8, .18]], body: [[900, 2.4, .5], [1750, 3, .34], [3100, 3, .2]] };
export const ENGINES = {
  load: { ...V8, ex: 1, wide: .34, kn: 1.7, mech: .16, seed: 3 }, coast: { ...V8, ex: .36, wide: .6, kn: .16, mech: .42, seed: 5 }, brake: { ...V8, ex: 1.25, wide: .13, kn: .05, mech: .2, seed: 7, pipe: [[90, 1.6, .7], [230, 1.8, 1], [480, 1.6, .7], [980, 1.6, .3]] },
  six: { cyl: 6, ex: .8, wide: .4, kn: .8, mech: .3, seed: 11, pipe: [[78, 2.2, 1], [150, 2.4, .8], [290, 2, .5]], body: [[1000, 2.2, .6], [2100, 3, .4]] },
  car: { cyl: 4, ex: .6, wide: .5, kn: .16, mech: .22, seed: 13, pipe: [[95, 2, 1], [190, 2, .8], [380, 1.6, .4]], body: [[1200, 2, .25], [2500, 2, .12]] },
  auto: { cyl: 1, stroke: 2, ex: 1, wide: .22, kn: .3, mech: .3, seed: 17, pipe: [[210, 2.4, 1], [430, 2.4, .8], [860, 2, .5]], body: [[1700, 2, .4]] },
  bike: { cyl: 1, ex: 1, wide: .3, kn: .15, mech: .2, seed: 19, pipe: [[105, 2.4, 1], [240, 2.2, .8], [520, 2, .4]], body: [[1400, 2, .2]] },
};
export function engineLoop(sr, id, rpm, revs = 12) {
  const E = ENGINES[id], r = rng(E.seed), n = Math.round(revs * 60 / rpm * sr), x = new Float32Array(n), k = new Float32Array(n), o = new Float32Array(n), fires = Math.max(1, Math.round(revs * E.cyl / (E.stroke ?? 4) * 2)), gap = n / fires;
  const cyl = [...Array(E.cyl)].map(() => ({ a: 1 + (r() - .5) * .3, d: (r() - .5) * .05 }));
  for (let i = 0; i < fires; i++) { const c = cyl[i % E.cyl], at = (i + c.d + (r() - .5) * .012) * gap, a = c.a * (1 + (r() - .5) * .14), w = Math.max(8, gap * E.wide); for (let j = 0; j < w; j++) x[(Math.floor(at) + j + n) % n] += a * E.ex * Math.sin(Math.PI * j / w) ** 2 * (1 - .5 * j / w); const kn = Math.floor(sr * .0035); for (let j = 0; j < kn; j++) k[(Math.floor(at) + j + n) % n] += a * E.kn * (r() * 2 - 1) * Math.exp(-j / kn * 4); }
  for (let i = 0; i < fires * 2; i++) { const at = Math.floor((i + .3) * gap / 2 + (r() - .5) * gap * .05), m = Math.floor(sr * .0012), a = E.mech * (.6 + r() * .6); for (let j = 0; j < m; j++) k[(at + j + n) % n] += a * (r() * 2 - 1); }
  for (const [f, q, g] of E.pipe) ring(x, sr, f, q, o, g); for (const [f, q, g] of E.body) ring(k, sr, f, q, o, g * 1.5); return norm(o);
}
export function noise(sr, secs, colour, seed = 1) { const r = rng(seed), n = Math.round(sr * secs), o = new Float32Array(n); let a = 0, b = 0, c = 0; for (let i = 0; i < n; i++) { const w = r() * 2 - 1; if (colour === 'white') o[i] = w * .35; else if (colour === 'brown') { a = a * .995 + w * .05; o[i] = a; } else { a = .99765 * a + w * .099046; b = .963 * b + w * .2965164; c = .57 * c + w * 1.0526913; o[i] = (a + b + c + w * .1848) * .06; } } const f = Math.round(sr * .08); for (let i = 0; i < f; i++) { const t = i / f; o[i] = o[i] * Math.sqrt(t) + o[n - f + i] * Math.sqrt(1 - t); } return norm(o.slice(0, n - f), .16); }
// Many short hits: stones under a tyre, drops on a roof, distant hammering
export function grains(sr, secs, per, lo, hi, q, seed, len = .01) { const r = rng(seed), n = Math.round(sr * secs), o = new Float32Array(n); for (let i = 0; i < per * secs; i++) { const at = r() * n | 0, f = lo * (hi / lo) ** r(), a = r() ** 2.2 + .08, L = Math.round(sr * len * (1 + r() * 2)), p = r() * TAU; for (let j = 0; j < L; j++) o[(at + j) % n] += a * Math.exp(-j / L * 5) * (Math.sin(p + TAU * f * j / sr) * q + (r() * 2 - 1) * (1 - q)); } return norm(o, .14); }
export function crickets(sr, seed = 4) { const r = rng(seed), n = sr * 4, o = new Float32Array(n); for (let k = 0; k < 7; k++) { const f = 3900 + r() * 900, rate = [2, 2.5, 3, 1.5][k % 4], ph = r(), a = .25 + r() * .75; for (let i = 0; i < n; i++) { const t = i / sr, c = (t * rate + ph) % 1; if (c < .34) { const s = Math.sin(TAU * 3 * c / .34 - Math.PI / 2) * .5 + .5; o[i] += a * s * s * Math.sin(TAU * f * t); } } } return norm(o, .12); }
// People far away: several voices, each a buzzing tone through moving vowels
export function murmur(sr, seed = 6) { const r = rng(seed), n = sr * 6, o = new Float32Array(n), x = new Float32Array(n); for (let v = 0; v < 9; v++) { x.fill(0); let t = r() * sr, f0 = 105 + r() * 130; while (t < n) { const len = sr * (.09 + r() * .16), p = sr / (f0 * (.9 + r() * .25)); if (r() < .72) for (let q = 0; q < len; q += p) { const i = (t + q | 0) % n; x[i] += Math.sin(Math.PI * q / len); } t += len; if (r() < .1) t += sr * r(); } const F = [420 + r() * 300, 1000 + r() * 800]; ring(x, sr, F[0], 4, o, 1); ring(x, sr, F[1], 5, o, .5); } return norm(o, .12); }
export function echo(sr, secs, seed = 9) { const r = rng(seed), n = Math.round(sr * secs), L = [0, 1].map(() => { const o = new Float32Array(n); let lp = 0; for (let i = 0; i < n; i++) { const t = i / n; lp += ((r() * 2 - 1) - lp) * (.55 - .4 * t); o[i] = lp * Math.exp(-t * 5.2); } for (let k = 1; k < 7; k++) o[Math.round(sr * (.011 * k + r() * .008))] += .6 / k; return o; }); return L; }
