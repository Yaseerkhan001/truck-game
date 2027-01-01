// Unpaved roads: two worn wheel tracks each way, mud in the dips and shallow water crossings. The picture and the physics use the same shape.
import * as THREE from 'three';
import { noise, smooth, clamp, rng, canvasTex } from '../util.js';

export const FORD = 15; // half length of a water crossing in metres
// Height of the surface against the middle line: ruts where the wheels run, and a soft roll along the way
export function rut(r, s, l) { const a = Math.abs(l), g = Math.exp(-(((a - .68) / .36) ** 2)) + Math.exp(-(((a - 2.5) / .4) ** 2)); return -.045 * g * (.55 + .9 * noise(s / 9 + r.i * 31, 2)) + (noise(s / 5.5, l / 2.6 + r.i * 17) - .5) * .035; }
// How muddy a place is, 0 to 1. Never on a climb, so that a loaded lorry can always get away
export const mud = (r, s, g) => smooth(.58, .76, noise(s / 27 + r.i * 53, 7)) * (1 - smooth(.022, .04, Math.abs(g)));
export const dips = r => r.fordS ?? [];
// Lower the road into each crossing. Called before the land is shaped
export function cutFords(r) { const P = r.path; r.fordS = (r.fords ?? []).map(f => { const s = f * r.len, y = P.at(s).y, H = FORD + 26; for (let i = 0; i < P.N; i++) { const d = Math.abs(i * P.step - s); if (d < H + 40) { const k = smooth(H, H + 40, d); P.y[i] = (y - .62 * (1 - smooth(FORD * .5, H, d))) * (1 - k) + P.y[i] * k; P.b[i] *= k; } } return { s, y: y - .24 }; }); }

let MAT = null, WATER = null;
function material() {
  if (MAT) return MAT; const W = 512, H = 1024, k = rng(77), pic = bump => canvasTex(W, H, c => {
    const X = l => (l / 8.8 + .5) * W; c.fillStyle = bump ? '#808080' : '#94684a'; c.fillRect(0, 0, W, H); for (let i = 0; i < 5200; i++) { const v = k(); c.fillStyle = bump ? `rgba(${v < .5 ? '40,40,40' : '215,215,215'},${.10 + k() * .2})` : `rgba(${['74,48,32', '176,134,98', '120,82,56', '196,160,122'][v * 4 | 0]},${.07 + k() * .16})`; const a = 2 + k() * 13; c.beginPath(); c.ellipse(k() * W, k() * H, a, a * (.5 + k()), k() * 6, 0, 7); c.fill(); }
    for (const l of [-2.5, -.68, .68, 2.5]) for (let i = 0; i < 260; i++) { c.fillStyle = bump ? 'rgba(60,60,60,.16)' : 'rgba(92,60,40,.13)'; c.beginPath(); c.ellipse(X(l + (k() + k() - 1) * .42), k() * H, 5 + k() * 8, 16 + k() * 34, 0, 0, 7); c.fill(); }
    for (const [l, n, w] of [[0, 1500, .34], [-4.1, 1500, .5], [4.1, 1500, .5], [-1.6, 500, .3], [1.6, 500, .3]]) for (let i = 0; i < n; i++) { const g = k(); c.strokeStyle = bump ? 'rgba(200,200,200,.5)' : g < .5 ? 'rgba(104,112,52,.6)' : 'rgba(150,138,76,.5)'; c.lineWidth = 1.3; const x = X(l + (k() + k() - 1) * w), y = k() * H; c.beginPath(); c.moveTo(x, y); c.lineTo(x + (k() - .5) * 8, y - 4 - k() * 9); c.stroke(); }
    for (let i = 0; i < 1300; i++) { const v = 120 + k() * 90 | 0, a = 1 + k() * 3.2; c.fillStyle = bump ? '#dcdcdc' : `rgb(${v},${v * .86 | 0},${v * .7 | 0})`; c.beginPath(); c.ellipse(k() * W, k() * H, a, a * .7, k() * 3, 0, 7); c.fill(); } });
  const map = pic(false), b = pic(true); b.colorSpace = THREE.NoColorSpace; return MAT = new THREE.MeshStandardMaterial({ map, bumpMap: b, bumpScale: 2.2, roughness: .96, vertexColors: true });
}
// Draw a trail as a strip that carries its ruts
export function trail(R, r) {
  const P = r.path, W = r.hw, cols = [-W - 1.1, -W, -2.9, -2.5, -2.1, -1.05, -.68, -.3, .3, .68, 1.05, 2.1, 2.5, 2.9, W, W + 1.1], a0 = r.t0 - .5, a1 = r.len - r.t1 + .5, n = Math.max(1, Math.round((a1 - a0) / 170)), o = {};
  for (let q = 0; q < n; q++) { const s0 = a0 + (a1 - a0) * q / n, s1 = a0 + (a1 - a0) * (q + 1) / n, c = Math.ceil((s1 - s0) / 2.5), pos = [], uv = [], col = [], idx = [];
    for (let i = 0; i <= c; i++) { const s = s0 + (s1 - s0) * i / c, g = P.at(s, 0, o).grade, m = mud(r, s, g), wet = dips(r).some(d => Math.abs(d.s - s) < FORD + 4) ? 1 : 0, near = Math.min(smooth(0, 9, s - a0), smooth(0, 9, a1 - s)); cols.forEach((l, j) => { const p = P.at(s, l, o), e = j === 0 || j === cols.length - 1, z = Math.max(m * (Math.abs(l) < W ? 1 : .4), wet); pos.push(p.x, R.y(r, s, clamp(l, -W, W), p) + (e ? -.42 : rut(r, s, l) * near + .012), p.z); uv.push(l / 8.8 + .5, s / 17.6); const v = 1 - z * .5; col.push(v, v * (1 - z * .04), v * (1 - z * .08)); }); if (i < c) for (let j = 0; j < cols.length - 1; j++) { const a = i * cols.length + j, b = a + cols.length; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals(); R.add(g, material(), 1900); }
  WATER ??= new THREE.MeshStandardMaterial({ color: 0x4a4232, roughness: .12, metalness: 0, transparent: true, vertexColors: true, envMapIntensity: .75, depthWrite: false });
  for (const d of dips(r)) { const p = P.at(d.s), w = []; for (let i = 0; i < 40; i++) { const a = i / 40 * 6.2832, k = 1 + .09 * Math.sin(a * 3 + d.s) + .05 * Math.sin(a * 7); w.push(new THREE.Vector2(Math.cos(a) * (W + 9) * k, Math.sin(a) * (FORD + 5) * k)); } const P3 = [0, 0, 0], C4 = [1, 1, 1, .86], ix = []; for (const [k, al] of [[.72, .84], [1, 0]]) for (const v of w) { P3.push(v.x * k, 0, v.y * k); C4.push(1, 1, 1, al); } for (let i = 0; i < 40; i++) { const a = 1 + i, c = 1 + (i + 1) % 40; ix.push(0, c, a, a, c, a + 40, c, c + 40, a + 40); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P3, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C4, 4)); g.setIndex(ix); g.computeVertexNormals(); const m = new THREE.Mesh(g, WATER); m.position.set(p.x, d.y, p.z); m.rotation.y = Math.atan2(p.tx, p.tz); m.receiveShadow = true; m.renderOrder = 1; R.group.add(m); R.w.culled.push({ o: m, x: p.x, z: p.z, far: 900 }); }
}
// Rain darkens the earth
export const soak = w => { if (MAT) { MAT.color.setScalar(1 - .34 * w); MAT.roughness = .96 - .5 * w; } };
