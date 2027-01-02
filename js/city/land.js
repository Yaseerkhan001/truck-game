// The ground of a real city: heights from the Copernicus elevation model, evened out beside the roads, and what covers each place (streets, fields, woods, water, works).
import * as THREE from 'three';
import { Land } from '../region/land.js';
import { smooth, lerp, clamp, noise } from '../util.js';
import { sum, line } from './data.js';
export const COVER = { open: 0, town: 1, farm: 2, wood: 3, water: 4, works: 5, camp: 6, rail: 7, park: 8, scrub: 9, bare: 10 };
const WOOD = [.05, 0, .03, .95, 0, .02, .2, 0, .3, .28, 0], BUILT = 64, T = 256, S = 8, N = T / S + 1;
const grid = o => ({ n: o.n, c: o.cell, x0: o.x0, h: Float32Array.from(sum(o.dm), v => v / 10) });
// Height between the points of a grid, without creases at its lines
const spot = (g, x, z) => { const u = clamp((x - g.x0) / g.c, 1, g.n - 2.001), v = clamp((z - g.x0) / g.c, 1, g.n - 2.001), i = u | 0, j = v | 0, p = u - i, q = v - j, h = g.h, k = j * g.n + i; return lerp(lerp(h[k], h[k + 1], p), lerp(h[k + g.n], h[k + g.n + 1], p), q); };

export class CityLand extends Land {
  constructor(map, net, sites, data) {
    super(map, net, sites); const L = data.land; this.near = grid(L.grid); this.wide = grid(L.far); this.lim = map.half + 420; const C = L.cover, n = this.cn = C.n, a = this.cov = new Uint8Array(n * n); this.cc = C.cell; this.c0 = C.x0; for (let i = 0, k = 0; i < C.rle.length; i += 2) { a.fill(C.rle[i], k, k += C.rle[i + 1]); }
    this.lakes = L.water.map(w => { const p = line(w.p), X = p.map(q => q[0]), Z = p.map(q => q[1]); return { name: w.n, y: w.y, p, x0: Math.min(...X), x1: Math.max(...X), z0: Math.min(...Z), z1: Math.max(...Z) }; }); this.streams = L.streams.map(line); this.rails = L.rails.map(r => ({ p: line(r.p), y: r.y.map(v => v / 100), bridge: !!r.b })); this.trees = L.trees; this.half0 = map.half + 116; this.canopy = data.canopy; this.soil = data.soil; this.coast = -1e9; this.river = 1e9; this.k = 0; this.face = 0;
  }
  // What covers a place: a number of COVER, and whether a building stands there
  cover(x, z) { const i = Math.floor((x - this.c0) / this.cc), j = Math.floor((z - this.c0) / this.cc); return i < 0 || j < 0 || i >= this.cn || j >= this.cn ? -1 : this.cov[j * this.cn + i]; }
  kind(x, z) { const c = this.cover(x, z); return c < 0 ? 0 : c & 63; }
  built(x, z) { const c = this.cover(x, z); return c >= 0 && (c & BUILT) > 0; }
  base(x, z) { this.coast = -1e9; this.river = 1e9; this.k = 0; this.face = 0; const E = this.near, e = -E.x0 - 40, d = Math.max(Math.abs(x), Math.abs(z)); if (d < e - 300) return spot(E, x, z); const w = spot(this.wide, x, z); return d > e ? w : lerp(spot(E, x, z), w, smooth(e - 300, e, d)); }
  // How much of a place lies under trees, measured on satellite pictures: 0 to 1, or -1 where nothing was measured
  green(x, z) { const C = this.canopy; if (!C) return -1; const u = (x / this.half0 + 1) / 2 * C.n - .5, v = (z / this.half0 + 1) / 2 * C.n - .5, i = Math.floor(u), j = Math.floor(v); if (i < 0 || j < 0 || i >= C.n - 1 || j >= C.n - 1) return -1; const k = j * C.n + i, a = C.a; return lerp(lerp(a[k], a[k + 1], u - i), lerp(a[k + C.n], a[k + C.n + 1], u - i), v - j) / 255; }
  // The ground takes its colour from the satellite picture: red laterite, pale dust, green fields, each where it really is
  material() {
    const m = super.material(), S = this.soil; if (!S) return m; const t = new THREE.DataTexture(new Uint8Array(S.data.buffer.slice(0)), S.n, S.n); t.colorSpace = THREE.SRGBColorSpace; t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; const base = m.onBeforeCompile, key = m.customProgramCacheKey, tex = { value: t }, H = this.half0.toFixed(1);
    m.onBeforeCompile = (s, r) => { base.call(m, s, r); s.uniforms.tSoil = tex; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D tSoil;varying vec4 vSoil;').replace('vF=aField;', `vF=aField;{vec2 q=vWP.xz/${H};vSoil=vec4(texture2D(tSoil,q*.5+.5).rgb,1.-smoothstep(.94,1.,max(abs(q.x),abs(q.y))));}`); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec4 vSoil;').replace('#include <roughnessmap_fragment>', `{ const vec3 W=vec3(.3,.59,.11); float l=dot(diffuseColor.rgb,W),q=max(dot(vSoil.rgb,W),.01); vec3 c=vSoil.rgb/q; c=max(mix(vec3(1.),c,1.25),vec3(.05)); diffuseColor.rgb=mix(diffuseColor.rgb,c*mix(l,q*.62*(.55+l*3.2),.55),vSoil.a*(vF<-.1?.38:.68)); }\n#include <roughnessmap_fragment>`); }; m.customProgramCacheKey = () => key.call(m) + '|soil'; return m;
  }
  forest(x, z) { const g = this.green(x, z); if (g >= 0) return clamp(g * 1.15 - .06, 0, 1); const c = this.cover(x, z), w = c < 0 ? .1 : WOOD[c & 63]; return clamp(w + smooth(.1, .4, noise(x / 130, z / 130 + 7)) * (c < 0 || (c & 63) !== COVER.town ? .22 : .1), 0, 1); }
  lake(x, z, m = 0) { for (const l of this.lakes) if (x > l.x0 - m && x < l.x1 + m && z > l.z0 - m && z < l.z1 + m && this.net.inside(l.p, x, z)) return l; return null; }
  shape(x, z) {
    let h = this.base(x, z); this.lastH = h; const I = this.net.influence(x, z, 40, this.o), c = this.cover(x, z), k = c < 0 ? 0 : c & 63; let keep = k === COVER.open || k === COVER.farm ? 1 : 0, wood = this.forest(x, z), town = k === COVER.town || k === COVER.works || k === COVER.rail;
    if (I.e < 40) { const r = I.road, up = Math.abs(I.y - h) > 1.2, v = r.kl ? 5 : 3, b = up ? 12 : 22, w = 1 - smooth(v, v + b, I.e); h = lerp(h, I.y - I.drop, w); if (I.e < 12) { h = Math.min(h, I.yn - I.drop + Math.max(0, I.e - 5) * (up ? .7 : 2.4)); if (I.e < 1) h = Math.max(h, I.yn - I.drop - .5); } keep *= smooth(6, 20, I.e); wood *= smooth(2, 9, I.e); }
    if (this.net.cells) for (const n of this.net.around(x, z, 5)) { const d = Math.max(Math.abs(x - n.x), Math.abs(z - n.z)) - n.trim; h = Math.min(h, n.y - .3 + Math.max(0, d) * .5); }
    for (const p of this.sites) { const dx = x - p.x, dz = z - p.z; if (dx * dx + dz * dz > 12000) continue; const d = p.dist(x, z); if (d < 34) { h = lerp(h, p.y - .3, 1 - smooth(9, 34, d)); if (d < 9) h = Math.min(h, p.y - .3); keep *= smooth(10, 26, d); wood *= smooth(6, 20, d); } }
    if (k === COVER.water && I.e > 6) { const l = this.lake(x, z); if (l) { h = Math.min(h, l.y - 1.5); keep = 0; wood = 0; } } this.fld = town && !(k === COVER.works && I.e > 30 && !(c & BUILT)) ? -1 : keep; this.wood = town ? 0 : wood; return h;
  }
  urban() { return true; }
  open() { return 0; }
  // Like Land.height, but for any size of city
  height(x, z) { if (Math.abs(x) > this.lim || Math.abs(z) > this.lim) return this.base(x, z); const i = Math.floor(x / T), j = Math.floor(z / T), c = this.last, t = c && c.i === i && c.j === j ? c : this.last = this.tile(i, j), u = (x - i * T) / S, v = (z - j * T) / S, a = Math.min(N - 2, u | 0), b = Math.min(N - 2, v | 0), p = u - a, q = v - b, M = N + 2, k = (b + 1) * M + a + 1, h = t.H; return p + q < 1 ? h[k] + (h[k + 1] - h[k]) * p + (h[k + M] - h[k]) * q : h[k + M + 1] + (h[k + M] - h[k + M + 1]) * (1 - p) + (h[k + 1] - h[k + M + 1]) * (1 - q); }
}
