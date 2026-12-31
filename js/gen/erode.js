// Mountains carved the way rivers do it: the land rises, water collects downhill and cuts valleys, and slopes that get too steep slide.
// The rivers are solved from the outlets upwards (Braun and Willett 2013), so a few dozen rounds are enough.
import { clamp, noise } from '../util.js';

const DX = [1, -1, 0, 0, 1, 1, -1, -1], DZ = [0, 0, 1, -1, 1, -1, 1, -1], DL = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2];
// Visits every cell from the outlets upwards, always the lowest first. order: that sequence, to: where the water of a cell goes
function flood(n, h, hold, order, to, seen, heap, key) {
  let c = 0, m = 0; seen.fill(0); const up = i => { const k = key[i], v = heap[i]; while (i > 0) { const p = (i - 1) >> 1; if (key[p] <= k) break; key[i] = key[p]; heap[i] = heap[p]; i = p; } key[i] = k; heap[i] = v; }, push = (v, k) => { key[m] = k; heap[m] = v; up(m++); };
  const pop = () => { const v = heap[0]; m--; if (m > 0) { const k = key[m], w = heap[m]; let i = 0; for (;;) { let q = 2 * i + 1; if (q >= m) break; if (q + 1 < m && key[q + 1] < key[q]) q++; if (key[q] >= k) break; key[i] = key[q]; heap[i] = heap[q]; i = q; } key[i] = k; heap[i] = w; } return v; };
  for (let i = 0; i < n * n; i++) if (hold[i]) { seen[i] = 1; to[i] = i; push(i, h[i]); }
  while (m) { const v = pop(), x = v % n, z = (v / n) | 0; order[c++] = v; for (let q = 0; q < 8; q++) { const a = x + DX[q], b = z + DZ[q]; if (a < 0 || b < 0 || a >= n || b >= n) continue; const w = b * n + a; if (seen[w]) continue; seen[w] = 1; to[w] = v; push(w, Math.max(h[w], h[v] + 1e-3)); } }
  // Where a cell has a steeper way down than the one it was found from, the water takes that
  for (let j = 0; j < c; j++) { const v = order[j]; if (hold[v]) continue; const x = v % n, z = (v / n) | 0; let best = (h[v] - h[to[v]]) / (Math.abs(x - to[v] % n) + Math.abs(z - ((to[v] / n) | 0)) > 1 ? Math.SQRT2 : 1); for (let q = 0; q < 8; q++) { const a = x + DX[q], b = z + DZ[q]; if (a < 0 || b < 0 || a >= n || b >= n) continue; const w = b * n + a, s = (h[v] - h[w]) / DL[q]; if (s > best) { best = s; to[v] = w; } } }
  return c;
}
// levels: grid sizes from coarse to fine with their rounds. rise(x, z): metres per round. floor(x, z): height of the plain where the land is held, or null where it rises
export function carve({ R, levels, rise, floor, K = .26, m = .45, talus = .95, soft = .06, hard = () => 1, seed = 5 }) {
  let h = null, n0 = 0, area = null;
  for (const [n, rounds] of levels) {
    const N = n * n, cell = 2 * R / (n - 1), H = new Float32Array(N), U = new Float32Array(N), hold = new Uint8Array(N), order = new Int32Array(N), to = new Int32Array(N), A = new Float32Array(N), seen = new Uint8Array(N), heap = new Int32Array(N), key = new Float32Array(N), HD = new Float32Array(N);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const q = j * n + i, x = i * cell - R, z = j * cell - R, f = floor(x, z), edge = i === 0 || j === 0 || i === n - 1 || j === n - 1; hold[q] = f != null || edge ? 1 : 0; U[q] = rise(x, z); H[q] = f != null ? f : edge ? 40 : h ? sample(h, n0, R, x, z) + noise(x / cell / 1.7 + seed, z / cell / 1.7) * cell * .05 : U[q] * 4 + noise(x / cell / 1.9 + seed, z / cell / 1.9) * cell * .12; }
    for (let r = 0; r < rounds; r++) {
      for (let q = 0; q < N; q++) { if (!hold[q]) H[q] += U[q]; if (r % 6 === 0) HD[q] = K * hard(q % n * cell - R, ((q / n) | 0) * cell - R, H[q]); }
      const c = flood(n, H, hold, order, to, seen, heap, key); A.fill(cell * cell); for (let j = c - 1; j >= 0; j--) { const v = order[j]; if (to[v] !== v) A[to[v]] += A[v]; }
      for (let j = 0; j < c; j++) { const v = order[j], w = to[v]; if (w === v) continue; const d = cell * (Math.abs(v % n - w % n) + Math.abs(((v / n) | 0) - ((w / n) | 0)) > 1 ? Math.SQRT2 : 1), F = HD[v] * A[v] ** m / d; H[v] = Math.min((H[v] + F * H[w]) / (1 + F), H[w] + talus * d); if (H[v] < H[w]) H[v] = H[w] + 1e-3; }
      if (soft) for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) { const q = j * n + i; if (!hold[q]) H[q] += soft * ((H[q - 1] + H[q + 1] + H[q - n] + H[q + n]) * .25 - H[q]); }
    }
    h = H; n0 = n; area = A;
  }
  return { h, n: n0, R, area };
}
// Smooth look-up between the grid points (Catmull and Rom)
const cr = (a, b, c, d, t) => b + .5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)));
export function sample(h, n, R, x, z) {
  const u = clamp((x + R) / (2 * R) * (n - 1), 0, n - 1.001), v = clamp((z + R) / (2 * R) * (n - 1), 0, n - 1.001), i = u | 0, j = v | 0, a = u - i, b = v - j, X = [Math.max(i - 1, 0), i, i + 1, Math.min(i + 2, n - 1)], r = [0, 0, 0, 0];
  for (let k = 0; k < 4; k++) { const q = Math.min(Math.max(j + k - 1, 0), n - 1) * n; r[k] = cr(h[q + X[0]], h[q + X[1]], h[q + X[2]], h[q + X[3]], a); } return cr(r[0], r[1], r[2], r[3], b);
}
// Gullies: small waves that run straight down the slope and branch, from the slope (gx, gz) at that point. Returns about -1 (bottom of a gully) to 1 (its crest).
const RX = new Float32Array(4096), RZ = new Float32Array(4096); { let s = 77; const r = () => (s = Math.imul(s, 1664525) + 1013904223 | 0, (s >>> 0) / 4294967296); for (let i = 0; i < 4096; i++) { RX[i] = r() * .5; RZ[i] = r() * .5; } }
export function gully(x, z, gx, gz, oct = 3) {
  let sum = 0, a = .62, dx = -gz * 5.2, dz = gx * 5.2, ex = 0, ez = 0; const l0 = Math.hypot(dx, dz); if (l0 > 6.6) { dx *= 6.6 / l0; dz *= 6.6 / l0; }
  for (let o = 0; o < oct; o++) {
    const ix = Math.floor(x), iz = Math.floor(z), fx = x - ix, fz = z - iz, kx = dx + ez * 1.6, kz = dz - ex * 1.6; let c = 0, sx = 0, w = 0;
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) { const k = ((ix + i) * 73 + (iz + j) * 3037 + o * 911) & 4095, px = fx - i - RX[k], pz = fz - j - RZ[k], d = px * px + pz * pz, q = Math.exp(-2.4 * d), p = px * kx + pz * kz; c += Math.cos(p) * q; sx += Math.sin(p) * q; w += q; }
    c /= w; sx /= w; sum += c * a; ex -= sx * kx * a * .35; ez -= sx * kz * a * .35; a *= .46; x = x * 2.03 + 17.3; z = z * 2.03 - 9.1;
  }
  return sum;
}
