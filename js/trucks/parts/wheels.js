// 315/70 R22.5 tyres on 22.5 x 9.00 rims, hubs, disc brakes. Sizes in metres; axis is x, outer face is +x.
import * as THREE from 'three';
import { castAs } from '../../lod.js';
import { Batch, lathe, cyl } from '../../geom.js';
import { canvasTex, rng } from '../../util.js';
import { pbr } from './materials.js';
import { plate, bolt, xf, tube, rb, crease } from './shape.js';
const TAU = Math.PI * 2;
export const TYRE = { r: .507, w: .318, loaded: .493 };

const texs = {}; export function sideTex(text, sub) { return texs[text] ??= sidewall(text, sub); }
function sidewall(text, sub) { // sidewall lettering and ribs as a height map, wrapped round the tyre
  return canvasTex(4096, 256, (c, w, h) => { c.fillStyle = '#555'; c.fillRect(0, 0, w, h); const L = (y, t, col) => { c.fillStyle = col; c.fillRect(0, y, w, t); }; L(16, 5, '#888'); L(28, 3, '#777'); L(206, 4, '#888'); L(220, 7, '#999'); for (let i = 0; i < 512; i++) { c.fillStyle = i % 2 ? '#707070' : '#4a4a4a'; c.fillRect(i * 8, 226, 5, 22); }
    c.fillStyle = '#dcdcdc'; c.textBaseline = 'middle'; for (let k = 0; k < 2; k++) { const o = k * w / 2; c.font = '700 104px "Barlow Condensed",Arial'; c.textAlign = 'left'; c.fillText(text, o + 60, 96, 700); c.font = '600 58px "Barlow Condensed",Arial'; c.fillText(sub, o + 830, 78, 460); c.font = '500 38px "Barlow Condensed",Arial'; c.fillText('315/70 R22.5   156/150 L   TUBELESS', o + 830, 136, 620); c.font = '500 22px "Barlow Condensed",Arial'; c.fillText('LOAD RANGE L  STEEL BELTED RADIAL  REGROOVABLE  MAX 9.0 BAR COLD  DOT 3226', o + 60, 178, 1100); c.lineWidth = 3; c.strokeStyle = '#ccc'; c.strokeRect(o + 1530, 52, 170, 84); c.font = '600 34px "Barlow Condensed",Arial'; c.fillText('3PMSF', o + 1560, 96, 130); }
  }, { srgb: false, aniso: 16 });
}
let cache; function tyreGeos() {
  if (cache) return cache; const R = TYRE.r, W = TYRE.w / 2, side = new THREE.LatheGeometry([], 3); side.dispose();
  // Sidewall with uv: u round the tyre, v from bead to shoulder
  const sw = s => { const p = [[.292, .118], [.306, .134], [.33, .145], [.37, .155], [.41, .159], [.445, .157], [.47, .150], [.488, .141]], g = [], uv = [], ix = [], N = 72; for (let i = 0; i <= N; i++) { const a = i / N * TAU; p.forEach(([r, x], k) => { g.push(s * x, Math.cos(a) * r, Math.sin(a) * r); uv.push(s > 0 ? i / N : 1 - i / N, 1 - (r - .292) / .196); }); } const m = p.length; for (let i = 0; i < N; i++) for (let k = 0; k < m - 1; k++) { const a = i * m + k, b = a + 1, c = a + m, d = c + 1; s > 0 ? ix.push(a, b, c, b, d, c) : ix.push(a, c, b, b, c, d); } const q = new THREE.BufferGeometry(); q.setAttribute('position', new THREE.Float32BufferAttribute(g, 3)); q.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); q.setIndex(ix); q.computeVertexNormals(); return q; };
  // Tread: circumferential grooves, then sipes and lugs cut in by displacing the surface
  const tread = drive => {
    const N = drive ? 52 : 60, sub = 6, gs = drive ? [-.075, .075] : [-.098, -.034, .034, .098], gw = drive ? .0065 : .0065, dep = drive ? .019 : .014, xs = [-.141]; const add = v => xs.push(v); add(-.137); for (const g of gs) { add(g - gw); add(g - gw + .0022); add(g + gw - .0022); add(g + gw); } add(.137); add(.141); if (drive) { add(-.004); add(.004); add(-.0062); add(.0062); } xs.sort((a, b) => a - b);
    const pos = [], ix = [], M = xs.length, T = N * sub; for (let i = 0; i <= T; i++) { const cell = Math.floor(i / sub), f = i % sub; for (let k = 0; k < M; k++) { const x = xs[k], row = gs.filter(g => x > g).length, off = drive ? (row % 2 ? .5 : 0) + (x > 0 ? .25 : 0) : 0, base = (cell + [0, .04, .44, .5, .92, .985][f]) / N; const wob = drive ? Math.sign(x) * (Math.abs(x) - .04) * .16 : 0; const a = (base + off / N) * TAU + wob * (Math.abs(x) < .14 ? 1 : .98); let r = R - Math.max(0, Math.abs(x) - .10) ** 2 * 3.2; const inG = gs.some(g => Math.abs(x - g) < gw - .001) || (drive && Math.abs(x) < .005), lug = drive ? f === 0 || f === 5 : (f === 0 || f === 5) && Math.abs(x) > .1; if (inG) r -= dep; else if (lug) r -= drive ? .014 : .004; pos.push(x, Math.cos(a) * r, Math.sin(a) * r); } }
    for (let i = 0; i < T; i++) for (let k = 0; k < M - 1; k++) { const a = i * M + k, b = a + 1, c = a + M, d = c + 1; ix.push(a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); return crease(g, .5);
  };
  return cache = { side: [sw(1), sw(-1)], steer: tread(false), drive: tread(true) };
}
const dished = (g, f) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + f(Math.hypot(p.getX(i), p.getY(i)))); return crease(g.index ? g.toNonIndexed() : g, .6); };

// Rim styles are swappable without touching the tyre or hub
export const RIMS = { forged: 'Forged alloy, ten hole', spoke: 'Milled alloy, eight window', steel: 'Painted steel', chrome: 'Chromed, ten hole', black: 'Black, eight window' };
function rim(b, m, style, dual, D) {
  const metal = { steel: m.steel, chrome: m.chrome, black: m.black }[style] ?? m.alu, X = Math.PI / 2; // disc face sits at x = f; duals are deep-dished, singles nearly flush
  const barrel = dual ? [[.302, .128], [.297, .134], [.288, .131], [.283, .118], [.276, .10], [.272, .02], [.270, -.05]] : [[.302, .128], [.297, .134], [.288, .131], [.283, .118], [.278, .10], [.274, .06]];
  b.add(lathe(barrel, 64), metal).add(lathe([[.30, -.128], [.288, -.131], [.28, -.11], [.262, -.09], [.258, .02], [.272, .06]].reverse(), 48), m.black);
  const face = dual ? -.045 : .052, win = style === 'spoke' || style === 'black', n = style === 'forged' || style === 'chrome' ? 10 : 8, dish = r => r > .2 ? (.277 - r) * -.12 : -.0092 + (r < .15 ? (.15 - r) * (dual ? -.15 : .5) : 0), hr = style === 'steel' ? .034 : .030;
  // Web with real holes: each sector is meshed from its hole outwards, so the dished face shades cleanly
  { const pos = [], ix = [], N = 40, r0 = .188, r1 = .262, rc = .225, da = TAU / n, W2 = rc * da / 2, H2 = (r1 - r0) / 2, put = (x, y, a0, d) => { const r = rc + y, a = a0 + x / rc; pos.push(dish(r) + .01 - d, Math.cos(a) * r, Math.sin(a) * r); };
    for (let q = 0; q < n; q++) { const a0 = q * da + da / 2, base = pos.length / 3; for (let i = 0; i <= N; i++) { const t = i / N * TAU, c = Math.cos(t), s = Math.sin(t), sq = 1 / Math.max(Math.abs(c) / W2, Math.abs(s) / H2), ex = c * sq, ey = s * sq, k = win ? 1 / ((Math.abs(c) / (W2 * .70)) ** 5 + (Math.abs(s) / (H2 * .74)) ** 5) ** .2 : hr, hx = c * k, hy = s * k; for (const [f, d, g] of [[0, .034, 1], [0, .006, 1], [0, .0015, 1.05], [0, 0, 1.13], [.5, 0, 1.13], [1, 0, 1]]) put(f ? hx * 1.13 + (ex - hx * 1.13) * (f === 1 ? 1 : .5) : hx * g, f ? hy * 1.13 + (ey - hy * 1.13) * (f === 1 ? 1 : .5) : hy * g, a0, d); } for (let i = 0; i < N; i++) for (let k = 0; k < 5; k++) { const a = base + i * 6 + k, b2 = a + 1, c = a + 6, d = c + 1; ix.push(a, c, b2, b2, c, d); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(ix); g.computeVertexNormals(); const nn = g.attributes.normal, idx = (4) ; let flipIt = nn.getX(idx) < 0; if (flipIt) { const A = g.index.array; for (let i = 0; i < A.length; i += 3) { const t = A[i]; A[i] = A[i + 1]; A[i + 1] = t; } } b.add(crease(g, .7), metal, face, 0, 0); const ring = l => lathe(l.map(r => [r, dish(r) + .01]), 72); b.add(ring([.279, .272, .262]), metal, face).add(ring([.188, .18, .165, .15, .14, .12, .1, .08]), metal, face); }
  // hub: planetary-style cover on driven axles, oil cap on steered ones
  if (dual) b.add(lathe([[.14, face - .02], [.139, face + .07], [.128, face + .105], [.118, face + .112], [.075, face + .118], [.07, face + .13], [0, face + .133]], 36), m.cast); else b.add(lathe([[.137, face - .01], [.136, face + .03], [.112, face + .052], [.096, face + .06], [.088, face + .098], [.078, face + .11], [0, face + .114]], 36), style === 'steel' ? m.cast : metal);
  for (let i = 0; i < 10; i++) { const a = i / 10 * TAU, y = Math.cos(a) * .1675, z = Math.sin(a) * .1675; b.add(cyl(.0245, .006, 18), m.steel, face + .013, y, z, 0, 0, X).add(cyl(.0165, .03, 6), D, face + .027, y, z, a, 0, X).add(cyl(.011, .022, 10), m.steel, face + .046, y, z, 0, 0, X); if (dual) b.add(bolt(.008, .008), m.steel, face + .112, Math.cos(a) * .1, Math.sin(a) * .1, 0, X); }
  b.add(new THREE.CylinderGeometry(.004, .004, .07, 6), m.steel, face + .03, .25, 0, 0, 0, X + .3).add(new THREE.CylinderGeometry(.006, .006, .016, 8), m.black, face + .066, .26, 0, 0, 0, X + .3);
}
export function makeWheels(m) {
  const T = tyreGeos(), tyre = pbr(m.R, 'EWT', { color: 0x2a2929, roughness: .86, surface: 'cast', nrm: .18, rv: .1 }), wall = pbr(m.R, 'EWT', { color: 0x292828, roughness: .80, bumpMap: sideTex('GIRIRAJ', 'HAULMASTER'), bumpScale: 2.2 }), geo = {}, W = pbrSet(m), nut = W.chrome;
  const build = (dual, drive, style) => {
    const k = `${dual}${drive}${style}`; if (geo[k]) return geo[k]; const b = new Batch(), xs = dual ? [-.172, .172] : [0];
    for (const o of xs) { b.add(drive ? T.drive : T.steer, tyre, o); b.add(T.side[0], wall, o).add(T.side[1], wall, o); }
    const r = new Batch(); rim(r, W, style, dual, nut); for (const [mat, l] of r.map) for (const g of l) b.addM(g, mat, new THREE.Matrix4().makeTranslation(dual ? .172 : 0, 0, 0)); if (dual) { b.add(lathe([[.302, .128], [.27, .1], [.262, -.09], [.302, -.128]], 40), W.black, -.172); }
    // ventilated disc turns with the wheel
    const d = -.12 - (dual ? .1 : 0); for (const e of [-.018, .018]) b.add(lathe([[.12, e - .006], [.215, e - .006], [.215, e + .006], [.12, e + .006]], 40), W.disc, d); for (let i = 0; i < 30; i++) b.add(rb(.026, .09, .006, .001, 1), W.disc, d, Math.cos(i / 30 * TAU) * .165, Math.sin(i / 30 * TAU) * .165, i / 30 * TAU);
    return geo[k] = b;
  };
  return { tyre, wall, make(dual, drive, x, style) { const h = new THREE.Group(), s = new THREE.Group(); const src = build(dual, drive, style).proto ??= build(dual, drive, style).build(); const put = q => { const c = new THREE.Group(); c.add(...q.children.map(m => m.clone())); s.add(...c.children); castAs(s, q); }; put(src); const turn = new THREE.Group(); if (x < 0) turn.rotation.y = Math.PI; turn.add(s); h.add(turn); h.userData.spin = s; h.userData.dir = x < 0 ? -1 : 1; h.userData.set = st => { const q = build(dual, drive, st); q.proto ??= q.build(); s.clear(); put(q.proto); }; return h; } };
}
function pbrSet(m) { const x = (f, o) => pbr(m.R, f, o); return { alu: x('EW', { color: 0xc9ccce, metalness: 1, roughness: .2, surface: 'brushed', nrm: .06, rv: .3, tint: .12 }), steel: x('EW', { color: 0x8f9295, metalness: .85, roughness: .4 }), cast: x('EW', { color: 0x26272a, metalness: .4, roughness: .6, surface: 'cast', nrm: .5 }), black: x('EW', { color: 0x101012, roughness: .7 }), chrome: x('EW', { color: 0xdfe2e4, metalness: 1, roughness: .1 }), disc: x('W', { color: 0x9a948c, metalness: .95, roughness: .34 }) }; }

// Fixed brake gear beside each wheel: caliper, bracket and air chamber
export function brakeGear(b, m, s, x, y, z, rear) { const X = Math.PI / 2; b.add(rb(.12, .15, .27, .025), m.cast, s * (x - .13), y + .2, z - .03, -.25).add(rb(.05, .18, .3, .02), m.cast, s * (x - .2), y + .17, z - .03, -.25).add(cyl(.076, .1, 24), m.black, s * (x - .3), y + .2, z - .07, 0, 0, X).add(cyl(.08, .012, 24), m.steel, s * (x - .3), y + .2, z - .07, 0, 0, X); if (rear) b.add(cyl(.082, .13, 24), m.black, s * (x - .41), y + .2, z - .07, 0, 0, X); b.add(tube([[s * (x - .33), y + .27, z - .07], [s * (x - .4), y + .4, z - .06], [s * .36, y + .42, z + .05]], .009), m.black); }
