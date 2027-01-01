// Fewer draw calls without a change up close: one merged shape casts the shadow of a whole body, and one merged shape stands in for far vehicles.
import * as THREE from 'three';
const I = new THREE.Matrix4(), A = new THREE.Matrix4(), N3 = new THREE.Matrix3(), v = new THREE.Vector3(), c = new THREE.Color();
// Triangles of all meshes, in the space of `root`. Parts smaller than `min` metres are left out: they are less than a pixel in these pictures
export function merge(root, meshes, { min = 0, look = false, grid = 0 } = {}) {
  root.updateWorldMatrix(true, true); I.copy(root.matrixWorld).invert(); let n = 0; const L = [];
  for (const m of meshes) { const g = m.geometry, all = g.index ? g.index.count : g.attributes.position.count, parts = g.userData.parts, use = !g.index && parts && min ? parts.filter(p => p[2] >= min) : [[0, all, 9]]; const k = use.reduce((s, p) => s + p[1], 0); if (k) { L.push([m, use]); n += k; } }
  if (!n) return null; const pos = new Float32Array(n * 3), nor = look && new Int8Array(n * 4), col = look && new Uint8Array(n * 4); let o = 0;
  for (const [m, use] of L) { const g = m.geometry, P = g.attributes.position, Q = g.attributes.normal, ix = g.index; A.multiplyMatrices(I, m.matrixWorld); N3.getNormalMatrix(A); const flip = A.determinant() < 0; if (look) { const M = m.material; c.copy(M.color ?? c.set(0x888888)); if (M.transparent) c.setRGB(.02, .025, .03); if (M.metalness > .8) c.multiplyScalar(.75); c.convertLinearToSRGB(); }
    for (const [a, k] of use) for (let i = 0; i < k; i++) { const q = flip ? a + i - i % 3 + [0, 2, 1][i % 3] : a + i, j = ix ? ix.getX(q) : q; v.fromBufferAttribute(P, j).applyMatrix4(A); pos[o * 3] = v.x; pos[o * 3 + 1] = v.y; pos[o * 3 + 2] = v.z; if (look) { v.fromBufferAttribute(Q, j).applyMatrix3(N3).normalize(); nor[o * 4] = v.x * 127; nor[o * 4 + 1] = v.y * 127; nor[o * 4 + 2] = v.z * 127; col[o * 4] = c.r * 255; col[o * 4 + 1] = c.g * 255; col[o * 4 + 2] = c.b * 255; col[o * 4 + 3] = 255; } o++; } }
  // Corners closer than `grid` fall together; triangles that collapse and doubles are dropped
  if (grid) { const G = 1 / grid, seen = new Set(); let w = 0; for (let t = 0; t < o; t += 3) { const k = [0, 1, 2].map(j => { const a = (t + j) * 3; return Math.round(pos[a] * G) * 73856093 + Math.round(pos[a + 1] * G) * 8388617 + Math.round(pos[a + 2] * G); }); if (k[0] === k[1] || k[1] === k[2] || k[0] === k[2]) continue; const id = k.sort((a, b) => a - b).join(); if (seen.has(id)) continue; seen.add(id); for (let j = 0; j < 3; j++) { const a = t + j, b = w + j; for (let i = 0; i < 3; i++) pos[b * 3 + i] = Math.round(pos[a * 3 + i] * G) / G; if (look) for (let i = 0; i < 4; i++) { nor[b * 4 + i] = nor[a * 4 + i]; col[b * 4 + i] = col[a * 4 + i]; } } w += 3; } o = w; if (!o) return null; }
  const cut = (a, k) => o * k < a.length ? a.slice(0, o * k) : a;
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(cut(pos, 3), 3)); if (look) { g.setAttribute('normal', new THREE.BufferAttribute(cut(nor, 4), 4, true)); g.setAttribute('color', new THREE.BufferAttribute(cut(col, 4), 4, true)); } g.computeBoundingSphere(); return g;
}
const plain = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), all = new Set();
export const farMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .5, metalness: .1 });
// Shadow shape of a group. `skip` tells which children move on their own and keep their own shadow
let coarse = 0; export function castDetail(size) { if (size === coarse) return; coarse = size; for (const k of all) if (k instanceof Caster) k.stale = true; else if (k.proto) k.m.geometry = casting(k.proto); }
const casting = p => coarse ? (p.userData.cgc ??= {})[coarse] ??= merge(p, p.children.filter(m => m.isMesh), { min: coarse, grid: coarse > .15 ? .13 : .08 }) : p.userData.cg ??= merge(p, p.children.filter(m => m.isMesh), { min: .05, grid: .03 }); // rougher shadow shapes for low shadow levels
export class Caster {
  constructor(root, o = {}) { this.root = root; this.o = o; this.m = null; this.stale = true; all.add(this); }
  bake() { this.stale = false; const L = [], skip = this.o.skip ?? []; const walk = q => { if (q !== this.root && (skip.includes(q) || q.userData.caster)) return; if (q.isMesh && !q.isInstancedMesh && (q.castShadow || q.userData.casts || this.o.any) && !q.material.transparent && !q.customDepthMaterial) { L.push(q); q.userData.casts = true; q.castShadow = false; } for (const c of q.children) walk(c); }; walk(this.root); this.m?.geometry.dispose(); const g = merge(this.root, L, { min: Math.max(this.o.min ?? .05, coarse), grid: Math.max(this.o.grid ?? .03, coarse) }); if (!g) { this.m?.removeFromParent(); this.m = null; return; } this.m ??= Object.assign(new THREE.Mesh(g, plain), { castShadow: true, receiveShadow: false, visible: false }); this.m.userData.caster = true; this.m.geometry = g; this.root.add(this.m); }
}
// Shadow shape of a part that many groups share, such as a wheel
export function castAs(spin, proto) { for (const m of spin.children) m.castShadow = false; const m = new THREE.Mesh(casting(proto), plain); m.castShadow = true; m.visible = false; m.userData.caster = true; spin.add(m); for (const k of all) if (k.root === spin) all.delete(k); all.add({ root: spin, m, proto, prune: true }); }
// During the shadow pass the merged shapes are visible. The list of the main picture is made before that pass, so they never show there
export function hookShadows(renderer, store) {
  const S = renderer.shadowMap, draw = S.render; S.render = function (lights, scene, cam) { if (!lights.length) return draw.call(this, lights, scene, cam); const on = []; for (const k of all) { if (k.o?.when && !k.o.when()) continue; let r = k.root; while (r.parent && r.visible) r = r.parent; if (r !== scene) { if (k.prune && !r.isScene && !r.userData.keep && !r.parent) all.delete(k); continue; } if (k.stale) { k.bake(); k.m?.updateMatrixWorld(true); } if (k.m && !k.m.visible) { k.m.visible = true; on.push(k.m); } } if (store) store.render(draw, this, lights, scene, cam); else draw.call(this, lights, scene, cam); for (const m of on) m.visible = false; };
}
// A vehicle that is thrown away takes its shadow shapes along
export function forget(root) { for (const k of all) { let r = k.root; while (r && r !== root) r = r.parent; if (r) { k.m?.geometry.dispose(); all.delete(k); } } }
// Two versions of a vehicle: the full one near, one merged mesh far away. Lamps and painted boards stay as they are
export function makeFar(g, keep) {
  const L = [], stay = []; g.traverse(m => { if (!m.isMesh) return; if (keep(m.material)) stay.push(m); else { L.push(m); m.userData.near = true; } }); const geo = merge(g, L, { min: .09, look: true, grid: .05 }); if (!geo) return null; const m = new THREE.Mesh(geo, farMat); m.castShadow = true; m.receiveShadow = true; m.visible = false; m.userData.farOf = true; for (const q of L) q.castShadow = false; for (const q of stay) q.castShadow = false; g.add(m); return m;
}
const FL = new WeakMap();
// dot: so far away that single lamps and boards are smaller than a dot of the picture
export function setFar(g, on, dot = false) { let F = FL.get(g); if (!F) { F = { far: null, near: [], lamps: [], on: false, dot: false }; FL.set(g, F); g.traverse(m => { if (m.userData.farOf) F.far = m; }); if (F.far) { g.traverse(m => { if (m.isMesh && m !== F.far) (m.userData.near ? F.near : F.lamps).push(m); }); all.add({ root: g, m: F.far, stale: false }); } } if (F.far && F.on !== on) { F.on = on; F.far.visible = on; for (const m of F.near) m.visible = !on; } if (F.far && F.dot !== dot) { F.dot = dot; for (const m of F.lamps) m.visible = !dot; } }
