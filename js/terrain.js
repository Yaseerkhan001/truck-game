// Terrain height field, shaped around the road, lake, river and level sites, plus the mountain ranges beyond, and the ground material that all land shares.
import * as THREE from 'three';
import { fbm, ridged, noise, smooth, lerp, clamp, rand64, patchMaterial, tiered, U } from './util.js';
import { ROCK, ROCK_GLSL } from './rock.js';
import { LAYER as L } from './gen/bake.js';
import { Ghats, FAR } from './gen/ghats.js';

const SIZE = 4096, CELLS = 640, C = SIZE / CELLS, HALF = SIZE / 2, NV = CELLS + 1, CH = 32;
const FA = .42, FC = Math.cos(FA), FS = Math.sin(FA), FW = 170, FH = 230;

export class Terrain {
  constructor(map, path, sites) {
    this.map = map; this.path = path; this.sites = sites;
    this.bridgeS = path.keyToS(map.bridge.at); this.ghat = map.ghat.map(k => path.keyToS(k));
    this.towns = map.towns.map(t => ({ ...t, s: path.keyToS(t.at) })); if (map.land) { this.land = new Ghats(map); this.land.slide((x, z) => { const n = path.nearest(x, z, 900); return n ? Math.abs(n.d) : 999; }, map.land.slips ?? 0); }
    const h = this.h = new Float32Array(NV * NV), f = this.f = new Float32Array(NV * NV), g = this.geo = new Uint8Array(NV * NV * 4), o = this.o = {}, m = new Float32Array(NV * NV);
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) { const q = j * NV + i, x = i * C - HALF, z = j * C - HALF; o.f = o.v = o.e = o.s = o.m = 0; h[q] = this.shape(x, z); f[q] = this.fld; m[q] = o.m; g[q * 4] = Math.max(o.f, o.s) * 255; g[q * 4 + 1] = o.v * 255; g[q * 4 + 2] = o.e * 255; g[q * 4 + 3] = this.keep * 255; }
    if (this.land) for (let i = 0; i < NV; i++) if (i % 5) for (const e of [0, CELLS]) { const a = i - i % 5, t = i % 5 / 5; h[e * NV + i] = lerp(h[e * NV + a], h[e * NV + a + 5], t); h[i * NV + e] = lerp(h[a * NV + e], h[(a + 5) * NV + e], t); } // the rim meets the next ring, which has every fifth point
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) { const q = j * NV + i, k = q * 4, dx = h[j * NV + Math.min(i + 1, CELLS)] - h[j * NV + Math.max(i - 1, 0)], dz = h[Math.min(j + 1, CELLS) * NV + i] - h[Math.max(j - 1, 0) * NV + i]; g[k + 3] = 255 * Math.min(g[k + 3] / 255, this.cover(i * C - HALF, j * C - HALF, h[q], Math.hypot(dx, dz) / (2 * C), m[q], g[k] / 255, g[k + 1] / 255, g[k + 2] / 255)); }
  }
  // How thickly the place is wooded, 0 to 1: valleys and middle slopes carry forest, high shoulders are grass, cliffs and slides are bare
  cover(x, z, h, s, m, f, v, e) { const plain = smooth(.05, .24, fbm(x / 310 + 20, z / 310, 3)) * .85 * smooth(1.2, 3.5, h); if (m < 2) return clamp(plain - f * .9, 0, 1); const w = .56 + v * .55 + fbm(x / 250 + 5, z / 250, 3) * 1.2 + smooth(30, 150, m) * .2 - smooth(1.0, 1.55, s) * 1.2 - f * .36 - smooth(360, 600, h) * (.95 - v * 1.15); return clamp(lerp(plain, clamp(w, 0, 1), smooth(2, 26, m)) - e * 1.6, 0, 1); }
  lakeDist(x, z) { const L = this.map.lake; return Math.hypot(x - L.x, z - L.z) + noise(x / 150, z / 150) * 75 - L.r; }
  riverDist(x, z) {
    let b = 1e9; const r = this.map.river;
    for (let i = 0; i < r.length - 1; i++) { const [ax, az] = r[i], dx = r[i + 1][0] - ax, dz = r[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); b = Math.min(b, Math.hypot(ax + dx * t - x, az + dz * t - z)); }
    return b + noise(x / 60, z / 60) * 7 - 17;
  }
  base(x, z, fine = true, o = null) {
    let h; if (this.land) h = this.land.height(x, z, fine, o); else { const r = Math.max(Math.abs(x), Math.abs(z)) + noise(x / 700, z / 700) * 300, m = smooth(1420, 3600, r); h = Math.max(4, 25 + fbm(x / 560 + 7, z / 560, 5) * 62); if (m > 0) h += m * (ridged(x / 1500 + 3, z / 1500 + 9, 6) * 900 - 130); }
    const dl = this.lakeDist(x, z); if (dl < 230) h = lerp(-9, h, smooth(-70, 230, dl));
    if (x > 400) { const dr = this.riverDist(x, z); if (dr < 130) h = lerp(-5, h, smooth(-10, 130, dr) ** .8); }
    return Math.max(h, -9);
  }
  // Is this stretch of road on the ghat, 0 to 1
  onGhat(s) { const P = this.path, [a, b] = this.ghat; return smooth(-60, 40, P.delta(a, s)) * smooth(-60, 40, P.delta(s, b)); }
  // Flat verge width beside the road: wide through towns, narrow on the ghat, where the hillside starts right behind the parapet.
  verge(s) { let v = lerp(15, 9.4, this.onGhat(s)); for (const t of this.towns) { const d = Math.abs(this.path.delta(t.s, s)); v = Math.max(v, lerp(44, v, smooth(t.half - 10, t.half + 60, d))); } return v; }
  onBridge(s) { return Math.abs(this.path.delta(this.bridgeS, s)) < this.map.bridge.half; }
  shape(x, z) {
    const o = this.o; let town = false, h = this.base(x, z, true, o), keep = 1, water = h < 2.5;
    const n = this.path.nearest(x, z, 130);
    if (n) {
      const v = this.verge(n.s), a = Math.abs(n.d), leg = a > 5 && this.onGhat(n.s) > 0 ? this.path.across(x, z, n, 150) : null; town = v > 34 && a < 40; const db = Math.abs(this.path.delta(this.bridgeS, n.s)), B = this.map.bridge.half, gh = this.onGhat(n.s), ry = a < 4 ? n.y : this.path.blendY(x, z, 130), wob = gh ? noise(x / 64 + 3, z / 64) + .5 * noise(x / 23, z / 23 + 8) : 0;
      // Between the legs of a hairpin the land is only a low hump that falls from the upper leg to the lower one
      if (leg) { const m = Math.min(a, leg.d); h = lerp(h, ry + smooth(v - 1, v + 17, m) * (3.4 + 5 * wob + 2.4 * noise(x / 11, z / 11)), gh * (1 - smooth(95, 170, a + leg.d))); }
      const D = h - ry, far = lerp(85, clamp(Math.abs(D) * (D > 0 ? 1.15 : 1.5) * (1 + .34 * wob), 18, 82), gh);
      const w = (1 - smooth(v, v + far, a)) * smooth(B - 18, B + 4, db);
      h = lerp(h, ry - .32 - smooth(8, 15, a) * .55 * (1 - smooth(16, 40, v)) * (1 - gh * .6), w); keep = smooth(v + 6, v + 24, a);
      // Fresh cuts above the road show red earth and stone
      if (gh > .1 && D > 3) o.e = Math.max(o.e ?? 0, gh * smooth(3, 12, D) * smooth(v - 2, v + 3, a) * (1 - smooth(v + far * .35, v + far * .7, a)) * clamp(.75 + noise(x / 26, z / 26) * 1.1, 0, 1));
    }
    for (const p of this.sites) { const d = p.dist(x, z); if (d < 60) { h = lerp(h, p.y - .3, 1 - smooth(10, 60, d)); keep *= smooth(12, 30, d); } }
    this.keep = keep; this.fld = town ? -1 : water || (o.m ?? 0) > 6 ? 0 : keep; return h;
  }
  height(x, z) {
    const u = clamp((x + HALF) / C, 0, CELLS - .001), v = clamp((z + HALF) / C, 0, CELLS - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, h = this.h, q = j * NV + i;
    return a + b < 1 ? h[q] + (h[q + 1] - h[q]) * a + (h[q + NV] - h[q]) * b : h[q + NV + 1] + (h[q + NV] - h[q + NV + 1]) * (1 - a) + (h[q + 1] - h[q + NV + 1]) * (1 - b);
  }
  // Nearest ground values: cliff, valley, bare soil, forest (0 to 1)
  lies(x, z, k) { return this.geo[(clamp(Math.round((z + HALF) / C), 0, CELLS) * NV + clamp(Math.round((x + HALF) / C), 0, CELLS)) * 4 + k] / 255; }
  raw() { return { h: this.h, NV, C, HALF, geo: this.geo }; }
  slope(x, z) { return Math.hypot(this.height(x + 4, z) - this.height(x - 4, z), this.height(x, z + 4) - this.height(x, z - 4)) / 8; }
  // Farmland: which field a point is in, distance to the hedge line, and how field-like the ground is.
  field(x, z) {
    const u = (x * FC + z * FS) / FW, v = (-x * FS + z * FC) / FH, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const on = rand64(i, j, 3) > .38, edge = Math.min(Math.min(fu, 1 - fu) * FW, Math.min(fv, 1 - fv) * FH);
    const g = this.f[clamp(Math.round((z + HALF) / C), 0, CELLS) * NV + clamp(Math.round((x + HALF) / C), 0, CELLS)];
    return { on: on && g > .5 && this.slope(x, z) < .17, edge, kind: rand64(i, j, 0), turn: rand64(i, j, 1) < .5 };
  }
  build(group) {
    const mat = this.material(), h = this.h, f = this.f, G = this.geo, n = CH + 1, ix = new Uint16Array(CH * CH * 6); { let q = 0; for (let j = 0; j < CH; j++) for (let i = 0; i < CH; i++) { const k = j * n + i; ix.set([k, k + n, k + 1, k + 1, k + n, k + n + 1], q); q += 6; } } const index = new THREE.BufferAttribute(ix, 1);
    // A square piece: at(i, j) gives [height, slope x, slope z, field, ground values offset]
    const L = [], piece = (x0, z0, step, at, gsrc) => { const pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), fl = new Float32Array(n * n), geo = new Uint8Array(n * n * 4); for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const [y, dx, dz, fd, q] = at(i, j), k = j * n + i, l = Math.hypot(dx, 1, dz); pos.set([x0 + i * step, y, z0 + j * step], k * 3); nor.set([-dx / l, 1 / l, -dz / l], k * 3); fl[k] = fd; for (let c = 0; c < 4; c++) geo[k * 4 + c] = gsrc[q * 4 + c]; }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aField', new THREE.BufferAttribute(fl, 1)); g.setAttribute('aGeo', new THREE.BufferAttribute(geo, 4, true)); g.setIndex(index); L.push([g, x0 + step * CH / 2, z0 + step * CH / 2, step]); };
    for (let cj = 0; cj < CELLS / CH; cj++) for (let ci = 0; ci < CELLS / CH; ci++) piece(ci * CH * C - HALF, cj * CH * C - HALF, C, (i, j) => { const gi = ci * CH + i, gj = cj * CH + j, q = gj * NV + gi; return [h[q], (h[gj * NV + Math.min(gi + 1, CELLS)] - h[gj * NV + Math.max(gi - 1, 0)]) / (2 * C), (h[Math.min(gj + 1, CELLS) * NV + gi] - h[Math.max(gj - 1, 0) * NV + gi]) / (2 * C), f[q], q]; }, G);
    // The ranges beyond, in two rings: the nearer one finer, each cut into blocks so that only those in view are drawn
    for (const [inner, outer, S, fine] of [[HALF, 4096, 32, true], [4096, FAR, 64, false]]) {
      const N = 2 * outer / S + 3, H = new Float32Array(N * N), g = new Uint8Array(N * N * 4), o = {}, X = i => (i - 1) * S - outer, skip = r => r < inner - 2 * S;
      for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = X(i), z = X(j), r = Math.max(Math.abs(x), Math.abs(z)), q = j * N + i; if (skip(r)) continue; o.f = o.v = o.e = o.s = o.m = 0; H[q] = this.base(x, z, fine || r < inner + 1, o); g[q * 4] = Math.max(o.f, o.s) * 255; g[q * 4 + 1] = o.v * 255; g[q * 4 + 2] = o.e * 255; g[q * 4 + 3] = Math.min(255, o.m); }
      if (fine) for (let i = 2; i < N - 1; i += 2) for (const e of [1, N - 2]) { H[e * N + i] = (H[e * N + i - 1] + H[e * N + i + 1]) / 2; H[i * N + e] = (H[(i - 1) * N + e] + H[(i + 1) * N + e]) / 2; } // no gaps where the next ring has only every second point
      for (let j = 1; j < N - 1; j++) for (let i = 1; i < N - 1; i++) { const q = j * N + i, k = q * 4, x = X(i), z = X(j); if (skip(Math.max(Math.abs(x), Math.abs(z)))) continue; const s = Math.hypot(H[q + 1] - H[q - 1], H[q + N] - H[q - N]) / (2 * S); g[k + 3] = 255 * this.cover(x, z, H[q], s, g[k + 3], g[k] / 255, g[k + 1] / 255, g[k + 2] / 255); }
      const B = (N - 3) / CH; for (let bj = 0; bj < B; bj++) for (let bi = 0; bi < B; bi++) { const x0 = X(bi * CH + 1), z0 = X(bj * CH + 1), w = CH * S; if (Math.max(Math.abs(x0), Math.abs(x0 + w)) <= inner && Math.max(Math.abs(z0), Math.abs(z0 + w)) <= inner) continue; piece(x0, z0, S, (i, j) => { const q = (bj * CH + 1 + j) * N + bi * CH + 1 + i; return [H[q], (H[q + 1] - H[q - 1]) / (2 * S), (H[q + N] - H[q - N]) / (2 * S), 0, q]; }, g); }
    }
    this.pieces(group, mat, L);
  }
  // The whole ground in one batch. Every piece has two simpler versions for low draw distances. A skirt hides the joints between them
  pieces(group, mat, L) {
    const n = CH + 1, P = this.path, thin = (g, st, step) => { const k = CH / st + 1, src = [], drop = [], ix = [], at = (i, j) => j * st * n + i * st, Y = g.attributes.position; const low = v => { const i = v % n, j = v / n | 0; let y = Y.getY(v); if (step === C && P.nearest(Y.getX(v), Y.getZ(v), 26 + st * C)) for (let b = Math.max(0, j - st); b <= Math.min(CH, j + st); b++) for (let a = Math.max(0, i - st); a <= Math.min(CH, i + st); a++) y = Math.min(y, Y.getY(b * n + a)); return Y.getY(v) - y; };
      for (let j = 0; j < k; j++) for (let i = 0; i < k; i++) { src.push(at(i, j)); drop.push(low(at(i, j))); if (i < k - 1 && j < k - 1) { const q = j * k + i; ix.push(q, q + k, q + 1, q + 1, q + k, q + k + 1); } } const edge = []; for (let a = 0; a < k - 1; a++) edge.push([a, a + 1], [(k - 1) * k + a + 1, (k - 1) * k + a], [(a + 1) * k, a * k], [a * k + k - 1, (a + 1) * k + k - 1]); for (const e of edge) { const o = src.length; for (const v of e) for (const d of [0, st * step * .55]) { src.push(src[v]); drop.push(drop[v] + d); } ix.push(o, o + 2, o + 1, o + 1, o + 2, o + 3); }
      const r = new THREE.BufferGeometry(); for (const name in g.attributes) { const A = g.attributes[name], z = A.itemSize, a = new A.array.constructor(src.length * z); src.forEach((v, i) => { for (let c = 0; c < z; c++) a[i * z + c] = A.array[v * z + c]; }); if (name === 'position') drop.forEach((d, i) => { a[i * 3 + 1] -= d; }); r.setAttribute(name, new THREE.BufferAttribute(a, z, A.normalized)); } r.setIndex(ix); return r; };
    const sets = L.map(([g, , , w]) => [g, thin(g, 2, w), thin(g, 4, w)]), sum = f => sets.reduce((s, q) => s + q.reduce((t, g) => t + f(g), 0), 0), b = this.batch = new THREE.BatchedMesh(L.length, sum(g => g.attributes.position.count), sum(g => g.index.count), mat); b.receiveShadow = true; b.frustumCulled = false; b.matrixAutoUpdate = false; b.name = 'ground';
    this.parts = L.map(([, x, z, w], i) => { const ids = sets[i].map(g => b.addGeometry(g)); for (const g of sets[i]) g.dispose(); return { x, z, w, ids, id: b.addInstance(ids[0]), on: 0 }; }); group.add(b);
  }
  // dist: draw distance 0 to 4. The two highest show every piece in full
  stream(p, dist) { const D = [[110, 240], [230, 520], [480, 1000]][dist]; if (this.dist === dist && (!D || Math.hypot(p.x - this.sx, p.z - this.sz) < 25)) return; this.dist = dist; this.sx = p.x; this.sz = p.z; for (const q of this.parts) { const h = CH * q.w / 2, d = Math.hypot(Math.max(0, Math.abs(p.x - q.x) - h), Math.max(0, Math.abs(p.z - q.z) - h)), l = !D ? 0 : q.w > C ? [2, 1, 0][dist] : d < D[0] ? 0 : d < D[1] ? 1 : 2; if (l !== q.on) { q.on = l; this.batch.setGeometryIdAt(q.id, q.ids[l]); } } }
  material() {
    const m = patchMaterial(new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .8 }), {
      key: 'terrain', vertDecl: 'attribute float aField;attribute vec4 aGeo;varying float vF;varying vec3 vB;varying vec4 vG;', vert: 'vF=aField;vB=vWP;vG=aGeo;',
      decl: `varying float vF;varying vec3 vB;varying vec4 vG;float gRock;vec3 gRW,gRG;vec4 gN;vec2 gRow;uniform sampler2DArray tGA,tGN;${ROCK_GLSL}
      // One surface picture, p in metres. Two shifted copies are mixed by slow noise k, so that the repeat of the picture never shows. A colour and height, N normal, roughness and shade
      void lay(float id,vec2 p,vec2 dx,vec2 dy,float tile,float k,out vec4 A,out vec4 N){vec2 u=p/tile;dx/=tile;dy/=tile;
        #if DETAIL < 2
        A=textureGrad(tGA,vec3(u,id),dx,dy);N=vec4(.5,.5,.92,1.);
        #else
        float l=k*7.,i=floor(l),f=l-i;vec2 oa=sin(vec2(3.,7.)*i),ob=sin(vec2(3.,7.)*(i+1.));A=textureGrad(tGA,vec3(u+oa,id),dx,dy);vec4 B=textureGrad(tGA,vec3(u+ob,id),dx,dy);f=smoothstep(.25,.75,f-.25*(A.a-B.a));A=mix(A,B,f);N=textureGrad(tGN,vec3(u+(f>.5?ob:oa),id),dx,dy);
        #endif
      }
      // Lay B over A with weight w: high places of the picture win, so the seam follows stones and tufts
      void over(inout vec4 A,inout vec4 N,vec4 B,vec4 M,float w){float t=smoothstep(.30,.70,w+(B.a-A.a)*2.2*w*(1.-w));A=mix(A,B,t);N=mix(N,M,t);}`,
      color: SIMPLE_GROUND + `
      { vec2 p=vB.xz,dx=dFdx(p),dy=dFdy(p); float dist=length(vWP-cameraPosition), slope=1.-vWN.y; vec4 A,N,B,M;
        vec4 a=texture2D(tDetail,p*.19), b=texture2D(tDetail,p*.021+.3), c=texture2D(tDetail,p*.0019), e=texture2D(tDetail,p*.0063+.7); float k=b.g*1.4+e.a*.5;
        float wd=smoothstep(.28,.60,vG.w+(b.a-.5)*.6+(a.g-.5)*.16);
        // Grass: green where it is damp, straw where it dries out
        float dry=smoothstep(.40,.64,c.g*.50+e.g*.42+(b.a-.5)*.42+slope*.30-vG.y*.22-wd*.12);
        if(dry<.99)lay(${L.grass}.,p,dx,dy,2.1,k,A,N);else{A=vec4(0.);N=vec4(.5,.5,1.,1.);} if(dry>.01){lay(${L.dry}.,p,dx,dy,2.4,k+.37,B,M);over(A,N,B,M,dry);}
        A.rgb*=mix(vec3(.80,.95,.80),vec3(1.22,1.10,.92),clamp(c.a*.6+e.g*.5,0.,1.));
        // Farmland: ripe and young rice, ploughed earth, leafy crops, with grass banks between the fields
        vec2 fp=vec2(p.x*${FC.toFixed(5)}+p.y*${FS.toFixed(5)},-p.x*${FS.toFixed(5)}+p.y*${FC.toFixed(5)}), fs=vec2(${FW}.,${FH}.), id=floor(fp/fs), fu=fract(fp/fs); vec4 r=texture2D(tRand,(id+.5)/64.);
        vec2 ed=min(fu,1.-fu)*fs; float en=min(ed.x,ed.y), isF=step(.38,r.a)*max(vF,0.)*smoothstep(2.,4.,en+b.a*3.-1.5)*(1.-smoothstep(.008,.02,slope)); gRow=vec2(0.); float fl=0.;
        if(isF>.004){ bool rip=r.r<.28,plo=!rip&&r.r<.48,lef=!rip&&!plo&&r.r<.80; vec2 dir=r.g<.5?vec2(${FC.toFixed(5)},${FS.toFixed(5)}):vec2(-${FS.toFixed(5)},${FC.toFixed(5)}); float along=dot(p,dir),rows=sin(along*(plo?7.:lef?5.2:9.)),near=1.-smoothstep(25.,120.,dist);
          lay(rip?${L.dry}.:plo?${L.laterite}.:lef?${L.leafy}.:${L.grass}.,p,dx,dy,plo?3.4:lef?2.6:1.9,k,B,M); B.rgb*=rip?vec3(1.35,1.12,.62):plo?vec3(.62,.60,.62):lef?vec3(1.05,1.02,.8):vec3(1.25,1.5,.62);
          fl=(!rip&&!plo&&!lef)?smoothstep(.42,.36,B.a+b.a*.12):0.; B.rgb=mix(B.rgb,vec3(.045,.05,.035),fl*.8); M.z=mix(M.z,.12,fl); B.rgb*=1.+rows*(plo?.34:.22)*near-.35*(1.-smoothstep(.0,.35,abs(fract(along/21.)-.5)*21.-.5)); gRow=dir*cos(along*(plo?7.:lef?5.2:9.))*(plo?.55:.3)*near*isF*(1.-fl); over(A,N,B,M,isF); }
        // Red laterite and trodden earth in patches, on steeper ground, in cuts and slides
        float so=smoothstep(.54,.76,b.g*.92+(a.r-.5)*.16+min(slope,.2)*.75+vG.z*.85-wd*.20-.05)*(1.-isF);
        if(so>.004){lay(${L.laterite}.,p,dx,dy,4.3,k+.11,B,M);B.rgb*=mix(vec3(.62,.78,.98),vec3(.86,.94,1.05),c.g);over(A,N,B,M,so);}
        // Under trees: leaf litter and low green plants. From far away the crowns close up into a canopy
        float cv=wd*smoothstep(80.,300.,dist);
        if(wd>.004&&cv<.99){lay(b.a>.5?${L.leafy}.:${L.earth}.,p,dx,dy,4.6,k+.23,B,M);B.rgb=mix(B.rgb*.62,vec3(.040,.055,.018),smoothstep(30.,110.,dist)*.6);over(A,N,B,M,wd*.86);}
        if(cv>.004){lay(${L.canopy}.,p,dx,dy,58.,b.g*.9,B,M);B.rgb*=mix(vec3(.72,.86,.80),vec3(1.32,1.22,.92),clamp(e.a*.6+c.g*.5-.05,0.,1.));over(A,N,B,M,cv);}
        // Trampled earth in towns, stones and mud at the water
        float tw=smoothstep(.15,.7,-vF+(b.g-.5)*.5); if(tw>.004){lay(b.a>.44?${L.earth}.:${L.gravel}.,p,dx,dy,1.7,k,B,M);B.rgb*=vec3(1.02,.88,.76);over(A,N,B,M,tw);}
        float sh=1.-smoothstep(.6,2.7,vWP.y+b.a*1.4); if(sh>.004){lay(b.g>.5?${L.gravel}.:${L.mud}.,p,dx,dy,3.6,k,B,M);over(A,N,B,M,sh);M.z*=.7;}
        float rk=rockMask(slope,b.b,vG); gRock=rk; vec3 col=A.rgb; gN=N; gRW=vec3(0.,1.,0.); gRG=vec3(0.);
        if(rk>.004){
          // Rock: height, tint and slope from the relief pictures, projected from three sides; larger copies take over far away
          gRW=rockW(vWN); vec3 q=rockP(vB),qx=dFdx(vB)/${ROCK.tile.toFixed(1)},qy=dFdy(vB)/${ROCK.tile.toFixed(1)}; float fw=smoothstep(90.,520.,dist); vec4 ty=vec4(0.),tx=vec4(0.),tz=vec4(0.);
          if(fw<.99){ty=textureGrad(tRock,vec3(q.xz,1.),qx.xz,qy.xz);tx=textureGrad(tRock,vec3(q.zy,0.),qx.zy,qy.zy);tz=textureGrad(tRock,vec3(q.xy,0.),qx.xy,qy.xy);}
          if(fw>.01){vec3 q9=q/8.3,q4=q/3.1+.37;vec4 y9=textureGrad(tRock,vec3(q9.xz,1.),qx.xz/8.3,qy.xz/8.3)*.5+textureGrad(tRock,vec3(q4.xz,1.),qx.xz/3.1,qy.xz/3.1)*.5,x9=textureGrad(tRock,vec3(q9.zy,0.),qx.zy/8.3,qy.zy/8.3)*.55+textureGrad(tRock,vec3(q4.zy,0.),qx.zy/3.1,qy.zy/3.1)*.45,z9=textureGrad(tRock,vec3(q9.xy,0.),qx.xy/8.3,qy.xy/8.3)*.55+textureGrad(tRock,vec3(q4.xy,0.),qx.xy/3.1,qy.xy/3.1)*.45;ty=mix(ty,y9,fw);tx=mix(tx,x9,fw);tz=mix(tz,z9,fw);}
          vec4 st=ty*gRW.y+tx*gRW.x+tz*gRW.z; vec2 gy=(ty.ba-.5)*6.,gx=(tx.ba-.5)*6.,gz=(tz.ba-.5)*6.; gRG=mix(rockV(vB),1.7,fw)*vec3(gy.x*gRW.y+gz.x*gRW.z,gx.y*gRW.x+gz.y*gRW.z,gy.y*gRW.y+gx.x*gRW.x);
          #if DETAIL > 1
          if(dist<70.){float dw=1.-smoothstep(25.,70.,dist);bool ty1=gRW.y>.58,tx1=!ty1&&gRW.x>gRW.z;vec2 dq=ty1?q.xz:tx1?q.zy:q.xy,d1=ty1?qx.xz:tx1?qx.zy:qx.xy,d2=ty1?qy.xz:tx1?qy.zy:qy.xy;vec4 d=textureGrad(tRock,vec3(dq*7.3+.19,ty1?1.:0.),d1*7.3,d2*7.3);vec2 g=(d.ba-.5)*3.4*dw;gRG+=ty1?vec3(g.x,0.,g.y):tx1?vec3(0.,g.y,g.x):vec3(g.x,g.y,0.);st.r=mix(st.r,st.r*.72+d.r*.34,dw);st.g=mix(st.g,d.g,dw*.35);}
          #endif
          float bed=texture2D(tDetail,vec2(vB.y*.0165+b.a*.06,c.g*.6)).a, run=texture2D(tDetail,vec2(dot(vB.xz,vec2(.031,.027)),vB.y*.0036)).g;
          vec3 rock=mix(vec3(.082,.074,.067),vec3(.245,.222,.197),clamp(st.g*.36+bed*.62+(c.a-.5)*.5,0.,1.)); rock=mix(rock,vec3(.265,.150,.088),smoothstep(.54,.76,bed*.5+b.g*.55)*.42); rock*=.72+.5*a.g;
          rock=mix(rock,vec3(.045,.043,.040),smoothstep(.50,.66,run+(st.r-.5)*.12)*smoothstep(.22,.5,slope)*.62); rock=mix(rock,vec3(.205,.225,.165),smoothstep(.56,.74,a.a*.5+b.r*.5)*.30);
          rock=mix(rock,vec3(.050,.078,.020)*(.7+a.r),smoothstep(.58,.86,vWN.y+st.r*.16-.04)*smoothstep(.40,.60,b.a+vG.w*.2)*.85); rock*=mix(mix(.26,.40,fw),1.12,smoothstep(.12,.62,st.r));
          col=mix(col,rock,smoothstep(.22,.78,rk+(st.r-A.a)*1.4*rk*(1.-rk)));
        }
        col*=mix(1.,gN.a,.75*(1.-rk)); col*=.86+.28*b.a; col*=1.-uWet*.38*(1.-.35*rk); diffuseColor.rgb=col; }
      #endif`,
      rough: '{ float wl=uWet*(1.-gRock*.4); roughnessFactor=mix(mix(gN.z,.93,gRock),mix(gN.z*.62,.5,gRock),wl); }',
      light: 'material.specularColor*=mix(.35,1.,uWet);material.specularF90=mix(.12,1.,uWet*(1.-gN.z*.5));',
      normal: `{ float dn=length(vWP-cameraPosition); vec2 o=(gN.xy*2.-1.)*(1.-smoothstep(60.,260.,dn)*.55)*1.15*(1.-gRock)-gRow; vec4 q2=texture2D(tNorm,vWP.xz*.021)-.5; o+=q2.zw*.42*(1.-.75*smoothstep(150.,900.,dn));
        normal=normalize(normal+mat3(viewMatrix)*vec3(o.x,0.,o.y)); vec3 rg=gRG-vWN*dot(gRG,vWN); normal=normalize(normal-mat3(viewMatrix)*rg*gRock*(1.-.30*smoothstep(1500.,6000.,dn))); }`,
    }); return tiered(m);
  }
}
const SIMPLE = `
      #if DETAIL == 0
      // Simple ground for slow devices: every pixel belongs to one material only, chosen by the same rules. Stones and tufts in the noise keep the seams natural
      { vec2 p=vB.xz; float dist=length(vWP-cameraPosition),slope=1.-vWN.y; vec4 a=texture2D(tDetail,p*.19),b=texture2D(tDetail,p*.021+.3),c=texture2D(tDetail,p*.0019); float th=.5+(a.g-.5)*.7;
        float wd=smoothstep(.28,.60,vG.w+(b.a-.5)*.6+(a.g-.5)*.16),dry=smoothstep(.40,.64,c.g*.92+(b.a-.5)*.42+slope*.30-vG.y*.22-wd*.12),id=GRASS_,tile=2.1; gRow=vec2(0.); vec3 ti=mix(vec3(.80,.95,.80),vec3(1.22,1.10,.92),clamp(c.a*1.05,0.,1.)); if(dry>th){id=DRY_;tile=2.4;}
        vec2 fp=vec2(p.x*FC_+p.y*FS_,-p.x*FS_+p.y*FC_),fs=vec2(FW_,FH_),fi=floor(fp/fs),fu=fract(fp/fs); vec4 r=texture2D(tRand,(fi+.5)/64.); vec2 ed=min(fu,1.-fu)*fs; float en=min(ed.x,ed.y),isF=step(.38,r.a)*max(vF,0.)*smoothstep(2.,4.,en+b.a*3.-1.5)*(1.-smoothstep(.008,.02,slope));
        if(isF>.5){ bool rip=r.r<.28,plo=!rip&&r.r<.48,lef=!rip&&!plo&&r.r<.80; vec2 dir=r.g<.5?vec2(FC_,FS_):vec2(-FS_,FC_); id=rip?DRY_:plo?LATERITE_:lef?LEAFY_:GRASS_; tile=plo?3.4:lef?2.6:1.9; ti=rip?vec3(1.35,1.12,.62):plo?vec3(.62,.60,.62):lef?vec3(1.05,1.02,.8):vec3(1.25,1.5,.62); ti*=1.+sin(dot(p,dir)*(plo?7.:lef?5.2:9.))*(plo?.34:.22)*(1.-smoothstep(25.,120.,dist)); }
        else if(smoothstep(.54,.76,b.g*.92+(a.r-.5)*.16+min(slope,.2)*.75+vG.z*.85-wd*.20-.05)>th){id=LATERITE_;tile=4.3;ti=mix(vec3(.62,.78,.98),vec3(.86,.94,1.05),c.g);}
        float cv=wd*smoothstep(80.,300.,dist); if(cv>th){id=CANOPY_;tile=58.;ti=mix(vec3(.72,.86,.80),vec3(1.32,1.22,.92),clamp(c.g*1.1-.05,0.,1.));}else if(wd*.86>th){id=b.a>.5?LEAFY_:EARTH_;tile=4.6;ti=vec3(.62)*mix(1.,.7,smoothstep(30.,110.,dist));}
        if(smoothstep(.15,.7,-vF+(b.g-.5)*.5)>th){id=b.a>.44?EARTH_:GRAVEL_;tile=1.7;ti=vec3(1.02,.88,.76);} if(1.-smoothstep(.6,2.7,vWP.y+b.a*1.4)>th){id=b.g>.5?GRAVEL_:MUD_;tile=3.6;ti=vec3(1.);}
        vec2 dx=dFdx(p),dy=dFdy(p); float rk=rockMask(slope,b.b,vG); gRock=step(th,rk); gN=vec4(.5,.5,.95,1.); gRW=vec3(0.,1.,0.); gRG=vec3(0.); vec3 col;
        if(gRock>.5){ vec3 q=rockP(vB),qx=dFdx(vB)/TILE_,qy=dFdy(vB)/TILE_,w=abs(vWN); bool T=w.y>.62,X=!T&&w.x>w.z; float sc=dist*(.8+.4*a.r)>170.?.18:1.; vec2 u=T?q.xz:X?q.zy:q.xy,ux=T?qx.xz:X?qx.zy:qx.xy,uy=T?qy.xz:X?qy.zy:qy.xy; vec4 st=textureGrad(tRock,vec3(u*sc,T?1.:0.),ux*sc,uy*sc); vec2 g=(st.ba-.5)*(sc<1.?9.:7.); gRG=T?vec3(g.x,0.,g.y):X?vec3(0.,g.y,g.x):vec3(g.x,g.y,0.);
          float bed=texture2D(tDetail,vec2(vB.y*.0165+b.a*.06,c.g*.6)).a; col=mix(vec3(.082,.074,.067),vec3(.245,.222,.197),clamp(st.g*.36+bed*.62+(c.a-.5)*.5,0.,1.)); col=mix(col,vec3(.265,.150,.088),smoothstep(.54,.76,bed*.5+b.g*.55)*.42)*(.72+.5*a.g); col=mix(col,vec3(.050,.078,.020)*(.7+a.r),smoothstep(.58,.86,vWN.y+st.r*.16-.04)*smoothstep(.40,.60,b.a+vG.w*.2)*.85); col*=mix(.34,1.12,smoothstep(.12,.62,st.r)); }
        else col=textureGrad(tGA,vec3(p/tile,id),dx/tile,dy/tile).rgb*ti;
        col*=.86+.28*b.a; col*=1.-uWet*.38*(1.-.35*gRock); diffuseColor.rgb=col; }
      #else`, SIMPLE_GROUND = SIMPLE.replace(/(GRASS|DRY|LATERITE|EARTH|GRAVEL|MUD|LEAFY|CANOPY)_/g, (_, k) => L[k.toLowerCase()] + '.').replace(/FC_/g, FC.toFixed(5)).replace(/FS_/g, FS.toFixed(5)).replace(/FW_/g, FW + '.').replace(/FH_/g, FH + '.').replace(/TILE_/g, ROCK.tile.toFixed(1));

// A level rectangular site beside the road (yard, fuel stop, side street).
export class Site {
  constructor(path, { s, side = -1, half, near = 4.6, depth, ...rest }) {
    const p = path.at(s, side * (near + depth / 2)); Object.assign(this, rest, { s, side, half, depth, x: p.x, z: p.z, y: p.y - .03, tx: p.tx, tz: p.tz, nx: -p.tz * side, nz: p.tx * side, hd: depth / 2 });
    this.yaw = Math.atan2(this.tx, this.tz);
  }
  local(x, z) { const dx = x - this.x, dz = z - this.z; return [dx * this.tx + dz * this.tz, dx * this.nx + dz * this.nz]; }
  world(a, b) { return [this.x + this.tx * a + this.nx * b, this.z + this.tz * a + this.nz * b]; } // a along the road, b away from it
  dist(x, z) { const [a, b] = this.local(x, z); return Math.hypot(Math.max(0, Math.abs(a) - this.half), Math.max(0, Math.abs(b) - this.hd)); }
}
