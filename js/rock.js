// Stone displacement: a tiling height map of separate stones, and dense meshes near the camera that push it out of the hillside.
import * as THREE from 'three';
import { rng, fbm, clamp, smooth, U } from './util.js';

export const ROCK = { tile: 24, amp: 1.5, n: 512 };
// r = height, g = stone id, ba = slope of the height in metres per metre, stored as value / 6 + 0.5
export function makeRockTexture() {
  const { n, tile, amp } = ROCK, h = new Float32Array(n * n), id = new Float32Array(n * n);
  const layer = (cells, seed) => { // rounded, tilted Voronoi stones
    const r = rng(seed), p = Array.from({ length: cells * cells }, () => [.12 + r() * .76, .12 + r() * .76, .5 + r() * .5, (r() - .5) * 1.1, (r() - .5) * 1.1, r()]);
    return (u, v) => { const x = u * cells, y = v * cells, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9, s, sx, sy;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const q = p[((j + dj + cells) % cells) * cells + (i + di + cells) % cells], dx = x - i - di - q[0], dy = y - j - dj - q[1], d = Math.hypot(dx, dy); if (d < a) { b = a; a = d; s = q; sx = dx; sy = dy; } else if (d < b) b = d; }
      const e = smooth(0, .34, b - a) ** .7; return [e * Math.max(.12, s[2] + sx * s[3] + sy * s[4]), s[5]]; };
  };
  const big = layer(8, 21), small = layer(22, 22);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u = x / n, v = y / n, w = fbm(u * 8, v * 8, 3, 8) * .02, B = big((u + w + 1) % 1, (v - w + 1) % 1), S = small((u - w + 1) % 1, (v + w + 1) % 1), k = y * n + x, s = S[0] * .42, f = fbm(u * 32, v * 32, 3, 32) * .07; h[k] = clamp(Math.max(B[0], s) * .93 + f * (.3 + B[0]), 0, 1); id[k] = B[0] > s ? B[1] : S[1]; }
  const d = new Uint8Array(n * n * 4), at = (x, y) => h[((y + n) % n) * n + (x + n) % n], g = amp / (2 * tile / n) / 6;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const k = y * n + x; d[k * 4] = h[k] * 255; d[k * 4 + 1] = id[k] * 255; d[k * 4 + 2] = clamp(((at(x + 1, y) - at(x - 1, y)) * g + .5) * 255, 0, 255); d[k * 4 + 3] = clamp(((at(x, y + 1) - at(x, y - 1)) * g + .5) * 255, 0, 255); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true;
  U.tRock = { value: t }; ROCK.h = h;
}

// Shared by the hillside shader and the displaced meshes so both agree on where rock is.
export const ROCK_GLSL = `uniform sampler2D tRock;
  float rockMask(float slope,float n){return smoothstep(.13,.3,slope+(n-.5)*.16);}
  // Bend the pattern and vary stone size over distance so the tile never reads as a grid
  vec3 rockP(vec3 b){vec4 n=textureLod(tDetail,b.xz*.0061,2.);return (b+vec3(n.g-.5,n.a-.5,n.b-.5)*vec3(26.,8.,20.))/${ROCK.tile.toFixed(1)};}
  float rockV(vec3 b){return mix(.4,1.45,smoothstep(.3,.7,textureLod(tDetail,b.xz*.0083+.6,2.).g));}
  vec3 rockW(vec3 n){vec3 w=pow(abs(n),vec3(5.));return w/(w.x+w.y+w.z);}`;

const VERT = `uniform sampler2D tH;uniform vec4 uGrid;uniform vec2 uOrg;attribute vec2 aCell;vec3 rkB;
  vec4 tri(ivec2 c,vec2 f){vec4 b=texelFetch(tH,c+ivec2(1,0),0),d=texelFetch(tH,c+ivec2(0,1),0);if(f.x+f.y<1.){vec4 a=texelFetch(tH,c,0);return a+(b-a)*f.x+(d-a)*f.y;}vec4 e=texelFetch(tH,c+ivec2(1),0);return e+(d-e)*(1.-f.x)+(b-e)*(1.-f.y);}`;
const BODY = `vec4 hh=tri(ivec2(aCell),position.xz);vec3 rkN=normalize(vec3(hh.y,sqrt(max(.01,1.-hh.y*hh.y-hh.z*hh.z)),hh.z));
  rkB=vec3((aCell.x+position.x)*uGrid.x+uOrg.x,hh.x,(aCell.y+position.z)*uGrid.x+uOrg.y);
  vec3 rw=rockW(rkN),rp=rockP(rkB);float rh=textureLod(tRock,rp.xz,uGrid.z).r*rw.y+textureLod(tRock,rp.zy,uGrid.z).r*rw.x+textureLod(tRock,rp.xy,uGrid.z).r*rw.z;
  float rm=smoothstep(.05,.6,rockMask(1.-rkN.y,textureLod(tDetail,rkB.xz*.021+.3,2.).b))*(1.-smoothstep(uGrid.w*.8,uGrid.w,distance(rkB.xz,uEye.xz)));
  vec3 rkD=rkB+rkN*mix(-.35,.04+rh*rockV(rkB)*${ROCK.amp.toFixed(2)},rm);`;

export class RockWalls {
  constructor(group, terrain) {
    const { h, NV, C, HALF, NZ = NV, X0 = -HALF, Z0 = -HALF } = terrain.raw(), px = new Float32Array(NV * NZ * 4), cells = this.cells = new Map(), B = this.B = 12; this.C = C; this.X0 = X0; this.Z0 = Z0; this.t = terrain; this.last = null; this.count = 0;
    const H = (i, j) => h[clamp(j, 0, NZ - 1) * NV + clamp(i, 0, NV - 1)], steep = new Uint8Array(NV * NZ);
    for (let j = 0; j < NZ; j++) for (let i = 0; i < NV; i++) { const q = j * NV + i, dx = H(i + 1, j) - H(i - 1, j), dz = H(i, j + 1) - H(i, j - 1), l = Math.hypot(dx, 2 * C, dz); px.set([h[q], -dx / l, -dz / l, 0], q * 4); steep[q] = 1 - 2 * C / l > .075 && h[q] > .6 ? 1 : 0; }
    for (let j = 0; j < NZ - 1; j++) for (let i = 0; i < NV - 1; i++) { const q = j * NV + i; if (steep[q] + steep[q + 1] + steep[q + NV] + steep[q + NV + 1] === 0 || (terrain.top?.((i + .5) * C + X0, (j + .5) * C + Z0) ?? null) !== null) continue; const k = Math.floor(i / B) * 1000 + Math.floor(j / B); (cells.get(k) ?? cells.set(k, []).get(k)).push(i, j); this.count++; }
    const tH = new THREE.DataTexture(px, NV, NZ, THREE.RGBAFormat, THREE.FloatType); tH.needsUpdate = true; this.eye = { value: new THREE.Vector3() };
    this.levels = [[16, 1.2, 4000], [9, 2, 9000], [5, 3.2, 20000]].map(([seg, lod, cap], li) => {
      const p = [], ix = []; for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) p.push(i / seg, 0, j / seg); for (let j = 0; j < seg; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i; ix.push(a, a + seg + 1, a + 1, a + 1, a + seg + 1, a + seg + 2); }
      const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); const at = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('aCell', at); g.instanceCount = 0;
      const grid = { value: new THREE.Vector4(C, HALF, lod, 100) }, hook = (s, depth) => { Object.assign(s.uniforms, { tH: { value: tH }, uGrid: grid, uOrg: { value: new THREE.Vector2(X0, Z0) }, uEye: this.eye, tRock: U.tRock, tDetail: U.tDetail }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform vec3 uEye;uniform sampler2D tDetail;${ROCK_GLSL}${VERT}`); };
      const mat = terrain.material(), base = mat.onBeforeCompile; mat.onBeforeCompile = s => { base(s); hook(s); s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', `${BODY}\nvec3 objectNormal=rkN;`).replace('#include <begin_vertex>', 'vec3 transformed=rkD;').replace('vB=vWP;', 'vB=rkB;'); }; mat.customProgramCacheKey = () => 'rockwall';
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; m.receiveShadow = true; group.add(m);
      if (li < 2) { const dm = new THREE.MeshDepthMaterial(); dm.onBeforeCompile = s => { hook(s, true); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `${BODY}\nvec3 transformed=rkD;`); }; dm.customProgramCacheKey = () => 'rockdepth'; m.customDepthMaterial = dm; m.castShadow = true; }
      return { m, g, at, grid, cap, seg };
    });
  }
  // Dense cells close by, coarse cells further out; rebuilt only after the camera has moved a little.
  update(eye, quality) {
    this.eye.value.copy(eye); const R = [[0, 0, 0], [38, 95, 260], [55, 140, 380], [80, 170, 440]][quality], L = this.levels, k = Math.round(eye.x / 10) * 1e5 + Math.round(eye.z / 10) + quality * .1; if (k === this.last) return; this.last = k;
    const n = [0, 0, 0], C = this.C, BS = this.B * C, X0 = this.X0, Z0 = this.Z0; L.forEach(l => { l.m.visible = quality > 0; l.grid.value.w = R[2]; }); if (!quality) return;
    const r = R[2] + 14, a = v => Math.floor(v / BS); for (let i = a(eye.x - X0 - r); i <= a(eye.x - X0 + r); i++) for (let j = a(eye.z - Z0 - r); j <= a(eye.z - Z0 + r); j++) { const list = this.cells.get(i * 1000 + j); if (!list) continue; for (let q = 0; q < list.length; q += 2) { const d = Math.hypot((list[q] + .5) * C + X0 - eye.x, (list[q + 1] + .5) * C + Z0 - eye.z); if (d > r) continue; const l = d < R[0] ? 0 : d < R[1] ? 1 : 2; if (n[l] < L[l].cap) { L[l].at.setXY(n[l]++, list[q], list[q + 1]); } } }
    L.forEach((l, i) => { l.g.instanceCount = n[i]; l.at.clearUpdateRanges(); l.at.addUpdateRange(0, n[i] * 2); l.at.needsUpdate = true; l.m.visible = n[i] > 0; }); this.shown = n;
  }
}
// Large crags for the distant mountains, from the same map at mountain scale
export function crag(x, z) { const n = ROCK.n, s = 760, u = ((x / s) % 1 + 1) % 1 * n, v = ((z / s) % 1 + 1) % 1 * n, i = u | 0, j = v | 0, a = u - i, b = v - j, h = (p, q) => ROCK.h[(q % n) * n + p % n]; return (h(i, j) * (1 - a) + h(i + 1, j) * a) * (1 - b) + (h(i, j + 1) * (1 - a) + h(i + 1, j + 1) * a) * b; }
// The same bump under the truck's wheels, for driving over stones.
export function rockLift(x, z, slope) { const m = smooth(.15, .3, slope); if (!m) return 0; const n = ROCK.n, i = Math.floor(((x / ROCK.tile) % 1 + 1) % 1 * n), j = Math.floor(((z / ROCK.tile) % 1 + 1) % 1 * n); return m * ROCK.h[j * n + i] * ROCK.amp * .8; }
