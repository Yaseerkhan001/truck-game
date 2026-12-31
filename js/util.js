// Shared maths, noise, random numbers and texture helpers.
import * as THREE from 'three';

// Seconds of driving as time on the clock of the game, which runs 15 times as fast: 4 s are one minute
export const span = s => { const m = Math.max(1, Math.round(s / 4)); return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`; };
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => lerp(a, b, 1 - Math.exp(-k * dt));
export const wrapAngle = a => Math.atan2(Math.sin(a), Math.cos(a));

export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}

// Gradient noise. `period` makes it tile.
const P = new Uint8Array(512), GX = new Float32Array(256), GY = new Float32Array(256);
{ const r = rng(7741), a = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = r() * (i + 1) | 0; [a[i], a[j]] = [a[j], a[i]]; }
  for (let i = 0; i < 512; i++) P[i] = a[i & 255];
  for (let i = 0; i < 256; i++) { const t = r() * 6.2832; GX[i] = Math.cos(t); GY[i] = Math.sin(t); } }
export function noise(x, y, period = 256) {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const w = v => ((v % period) + period) % period & 255;
  const x0 = w(xi), x1 = w(xi + 1), y0 = w(yi), y1 = w(yi + 1);
  const g = (a, b, dx, dy) => { const h = P[P[a] + b]; return GX[h] * dx + GY[h] * dy; };
  const u = fx * fx * fx * (fx * (fx * 6 - 15) + 10), v = fy * fy * fy * (fy * (fy * 6 - 15) + 10);
  return 1.5 * lerp(lerp(g(x0, y0, fx, fy), g(x1, y0, fx - 1, fy), u), lerp(g(x0, y1, fx, fy - 1), g(x1, y1, fx - 1, fy - 1), u), v);
}
export function fbm(x, y, oct = 4, period = 256) {
  let s = 0, a = .5, f = 1;
  for (let i = 0; i < oct; i++) { s += a * noise(x * f, y * f, Math.min(256, period * f)); a *= .5; f *= 2; }
  return s;
}
export function ridged(x, y, oct = 4) {
  let s = 0, a = .5, f = 1;
  for (let i = 0; i < oct; i++) { const n = 1 - Math.abs(noise(x * f, y * f)); s += a * n * n; a *= .5; f *= 2.03; }
  return s;
}

// Uniforms shared by every custom material.
export const U = {
  uTime: { value: 0 }, uWet: { value: 0 }, uNight: { value: 0 }, uRain: { value: 0 }, uPool: { value: 0 }, uSnow: { value: 0 }, uWind: { value: new THREE.Vector2(.6, .3) }, tGlass: { value: null }, uSide: { value: 0 },
  tDetail: { value: null }, tNorm: { value: null }, tRand: { value: null }, tRough: { value: null },
  tRock: { value: null }, tGA: { value: null }, tGN: { value: null }, // baked surfaces: rock relief, ground colour and height, ground normal
  uSpots: { value: Array.from({ length: 8 }, () => new THREE.Vector4()) }, // oily places on the road: x, z, -, radius
  tRefl: { value: null }, uReflM: { value: new THREE.Matrix4() }, uPlane: { value: new THREE.Vector4(0, 1, 0, 0) }, uReflOn: { value: 0 },
};

export function canvasTex(w, h, draw, { srgb = true, repeat = true, aniso = 8 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  return t;
}
function dataTex(data, n) {
  const t = new THREE.DataTexture(data, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
// tDetail: r fine grain, g soft clouds, b ridges, a coarse grain. tNorm: xy = grain normal, zw = ridge normal.
export function makeNoiseTextures(n = 512) {
  const d = new Uint8Array(n * n * 4), H = new Float32Array(n * n), R = new Float32Array(n * n), r = rng(3);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = y * n + x, u = x / n, v = y / n;
    const fine = fbm(u * 64, v * 64, 2, 64) + (r() - .5) * .55;
    const soft = fbm(u * 4, v * 4, 6, 4), mid = fbm(u * 16, v * 16, 4, 16);
    let rd = 0, a = .55, f = 6; for (let k = 0; k < 5; k++) { rd += a * (1 - Math.abs(noise(u * f + 0, v * f, f))) ** 2; a *= .5; f *= 2; }
    H[i] = fine * .6 + mid * .5; R[i] = rd;
    d[i * 4] = clamp(128 + fine * 170, 0, 255); d[i * 4 + 1] = clamp(128 + soft * 210, 0, 255);
    d[i * 4 + 2] = clamp(rd * 235, 0, 255); d[i * 4 + 3] = clamp(128 + mid * 190, 0, 255);
  }
  const m = new Uint8Array(n * n * 4), at = (A, x, y) => A[((y + n) % n) * n + (x + n) % n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4;
    m[i] = clamp(128 + (at(H, x - 1, y) - at(H, x + 1, y)) * 130, 0, 255); m[i + 1] = clamp(128 + (at(H, x, y - 1) - at(H, x, y + 1)) * 130, 0, 255);
    m[i + 2] = clamp(128 + (at(R, x - 1, y) - at(R, x + 1, y)) * 520, 0, 255); m[i + 3] = clamp(128 + (at(R, x, y - 1) - at(R, x, y + 1)) * 520, 0, 255);
  }
  const rd = new Uint8Array(64 * 64 * 4), rr = rng(99); for (let i = 0; i < rd.length; i++) rd[i] = rr() * 256;
  // Wet road roughness map: r = water film roughness, g = puddle depth, b = drying streaks
  const w = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, u = x / n, v = y / n, a = fbm(u * 5, v * 5, 5, 5), b = fbm(u * 14 + 3, v * 14, 4, 14), c = fbm(u * 40, v * 40, 3, 40), pd = clamp((a * .8 + b * .35 - .1) * 3.4, 0, 1); w[i] = clamp(.40 + b * .5 + c * .3 - pd * .36, .02, .85) * 255; w[i + 1] = pd * 255; w[i + 2] = clamp(.5 + a * .8 + c * .3, 0, 1) * 255; w[i + 3] = 255; }
  U.tRough.value = dataTex(w, n);
  U.tDetail.value = dataTex(d, n); U.tNorm.value = dataTex(m, n);
  const t = new THREE.DataTexture(rd, 64, 64, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true;
  U.tRand.value = t; U.randData = rd;
}
export const rand64 = (i, j, k) => U.randData[((((j % 64) + 64) % 64) * 64 + ((i % 64) + 64) % 64) * 4 + k] / 255;

// Patch a standard material: world position varying, plus replacement GLSL at the colour, roughness and normal steps.
// light: changes to the surface just before it is lit (material.specularF90 and so on).
// How much work the surface shaders do: 0 simple, 1 medium, 2 full. Every material that has variants is listed, so that a change reaches all of them
export const TIER = { v: 2 }, tiers = new Set();
export function tiered(mat) { const w = new WeakRef(mat), key = mat.customProgramCacheKey, base = mat.onBeforeCompile; tiers.add(w); mat.onBeforeCompile = (s, r) => { base.call(mat, s, r); s.fragmentShader = `#define DETAIL ${TIER.v}\n` + s.fragmentShader; }; mat.customProgramCacheKey = () => key.call(mat) + '|' + TIER.v; return mat; }
export const follow = mat => { tiers.add(new WeakRef(mat)); return mat; }; // for copies that share the shader of a listed material
export function setTier(v) { if (TIER.v === v) return false; TIER.v = v; for (const w of tiers) { const m = w.deref(); if (m) m.needsUpdate = true; else tiers.delete(w); } return true; }
export function patchMaterial(mat, { key, vertDecl = '', vert = '', decl = '', color = '', rough = '', normal = '', light = '', post = '' }) {
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { uTime: U.uTime, uWet: U.uWet, uNight: U.uNight, uRain: U.uRain, uPool: U.uPool, uSnow: U.uSnow, tDetail: U.tDetail, tNorm: U.tNorm, tRand: U.tRand, tRock: U.tRock, tGA: U.tGA, tGN: U.tGN, tRough: U.tRough, uSpots: U.uSpots, tRefl: U.tRefl, uReflM: U.uReflM, uPlane: U.uPlane, uReflOn: U.uReflOn });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;varying vec3 vWN;uniform float uTime;\n${vertDecl}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\nvec4 wpp=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nwpp=instanceMatrix*wpp;\n#endif\nvec3 wnn=objectNormal;\n#ifdef USE_BATCHING\nwpp=batchingMatrix*wpp;{mat3 q=mat3(batchingMatrix);wnn=q*(wnn/vec3(dot(q[0],q[0]),dot(q[1],q[1]),dot(q[2],q[2])));}\n#endif\nvWP=(modelMatrix*wpp).xyz;vWN=normalize(mat3(modelMatrix)*wnn);\n${vert}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWP;varying vec3 vWN;uniform float uTime,uWet,uNight,uRain,uPool,uSnow;uniform sampler2D tDetail,tNorm,tRand;\n${decl}`)
      .replace('#include <map_fragment>', `#include <map_fragment>\n${color}\nif(uSnow>.01){float sn=smoothstep(.45,.85,vWN.y)*smoothstep(0.,.35,uSnow*1.3-.3*texture2D(tDetail,vWP.xz*.11).a);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.80,.85,.92),sn*.93);}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${light}`)
      .replace('#include <opaque_fragment>', `${post}\n#include <opaque_fragment>`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
}
