// Living things as one drawing call for each kind: a soft body whose joints are bent on the graphics card, one shared material for all of them.
import * as THREE from 'three';
import { mover } from '../stored.js';

const X = new THREE.Vector3();
// Collects tubes into one mesh. Each point knows its joint (bone), its colour place (zone) and, for zone 3, a colour of its own
export class Shape {
  constructor(seg = 10) { this.seg = seg; this.pos = []; this.nor = []; this.z = []; this.f = []; this.idx = []; }
  // rings: [y, z, half width, half depth, x]. The tube follows the rings and is closed at both ends
  hose(bone, zone, rings, { x = 0, seg = this.seg, fix = 0, warp, skip = 0 } = {}) {
    const n = rings.length, C = new THREE.Color(fix), g = new THREE.BufferGeometry(), p = [], ix = []; for (let i = 0; i < n; i++) { const r = rings[i], a = rings[Math.max(0, i - 1)], b = rings[Math.min(n - 1, i + 1)]; let dy = b[0] - a[0], dz = b[1] - a[1]; const l = Math.hypot(dy, dz) || 1; dy /= l; dz /= l; for (let k = 0; k < seg; k++) { const t = k / seg * Math.PI * 2, c = Math.cos(t) * r[2], s = Math.sin(t) * (r[3] ?? r[2]), q = [x + (r[4] ?? 0) + c, r[0] - dz * s, r[1] + dy * s]; warp?.(q, i, t); p.push(...q); } }
    for (let i = 0; i < n - 1; i++) for (let k = 0; k < seg; k++) { const a = i * seg + k, b = i * seg + (k + 1) % seg; ix.push(a, a + seg, b, b, a + seg, b + seg); } for (const [o, d] of skip ? [] : [[0, 1], [(n - 1) * seg, -1]]) for (let k = 1; k < seg - 1; k++) ix.push(...(d > 0 ? [o, o + k, o + k + 1] : [o, o + k + 1, o + k]));
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setIndex(ix); this.take(g, bone, zone, C); return this;
  }
  take(g, bone, zone, C) { g.computeVertexNormals(); const a = g.attributes.position, b = g.attributes.normal, o = this.pos.length / 3, ix = g.index; for (let i = 0; i < a.count; i++) { this.pos.push(a.getX(i), a.getY(i), a.getZ(i)); this.nor.push(b.getX(i), b.getY(i), b.getZ(i)); this.z.push(zone, bone); this.f.push(C.r, C.g, C.b); } for (let i = 0; i < ix.count; i++) this.idx.push(o + ix.getX(i)); }
  blob(bone, zone, x, y, z, rx, ry, rz, fix = 0, w = 7, h = 5) { const g = new THREE.SphereGeometry(1, w, h).scale(rx, ry, rz).translate(x, y, z); this.take(g, bone, zone, new THREE.Color(fix)); return this; }
  block(bone, zone, x, y, z, w, h, d, fix = 0, rot = 0) { const g = new THREE.BoxGeometry(w, h, d); if (rot) g.rotateX(rot); g.translate(x, y, z); this.take(g, bone, zone, new THREE.Color(fix)); return this; }
  build() { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.nor, 3)); g.setAttribute('aZ', new THREE.Float32BufferAttribute(this.z, 2)); g.setAttribute('aF', new THREE.Float32BufferAttribute(this.f, 3)); g.setIndex(this.idx); return g; }
}

const HEAD = (bend, fur) => `attribute vec2 aZ; attribute vec3 aF; attribute vec4 pA,pB,pC; ${fur !== null ? 'attribute vec3 cA,cB,cS; varying vec3 vCA; varying vec4 vCB;' : ''}
vec3 rX(vec3 p,vec3 o,float a){p-=o;float c=cos(a),s=sin(a);return o+vec3(p.x,c*p.y-s*p.z,s*p.y+c*p.z);}
vec3 rY(vec3 p,vec3 o,float a){p-=o;float c=cos(a),s=sin(a);return o+vec3(c*p.x+s*p.z,p.y,c*p.z-s*p.x);}
vec3 rZ(vec3 p,vec3 o,float a){p-=o;float c=cos(a),s=sin(a);return o+vec3(c*p.x-s*p.y,s*p.x+c*p.y,p.z);}
vec3 bend(vec3 p){vec3 q=p;float b=floor(aZ.y+.5);${bend} return q;}
`;
// fur: patches of the second colour over zone 0, from the place on the resting body
export function lifeMaterial(bend, fur, key) {
  const m = new THREE.MeshStandardMaterial({ roughness: .86 }), put = (s, a, b) => { if (!s.vertexShader.includes(a)) throw new Error('life shader changed: ' + a); s.vertexShader = s.vertexShader.replace(a, b); };
  m.onBeforeCompile = s => { s.vertexShader = HEAD(bend, fur) + s.vertexShader; put(s, '#include <beginnormal_vertex>', 'vec3 P0=bend(position); vec3 objectNormal=normalize(bend(position+normal*.01)-P0); float zn=aZ.x; vCA=zn<.5?cA:zn<1.5?cB:zn<2.5?cS:aF; vCB=vec4(position+vec3(cS.x*9.,0.,cS.y*7.),zn<.5?1.:0.); ' + (fur ? 'vFur=cB;' : '')); put(s, '#include <begin_vertex>', 'vec3 transformed=P0;'); if (fur) s.vertexShader = 'varying vec3 vFur;\n' + s.vertexShader; s.fragmentShader = (fur ? 'varying vec3 vFur;' : '') + 'varying vec3 vCA; varying vec4 vCB;\n' + s.fragmentShader.replace('#include <color_fragment>', `diffuseColor.rgb=vCA; ${fur ?? ''}`); };
  m.customProgramCacheKey = () => 'life' + key; const d = m.userData.depth = new THREE.MeshDepthMaterial(); d.onBeforeCompile = s => { s.vertexShader = HEAD(bend, null) + s.vertexShader; put(s, '#include <begin_vertex>', 'vec3 transformed=bend(position);'); }; d.customProgramCacheKey = () => 'lifedepth' + key; return m;
}
// All the living things of one kind: close ones in detail, the others simple
export class Herd {
  constructor(scene, near, far, mat, n) {
    this.n = n; this.lod = [near, far].map(g => { const q = new THREE.InstancedMesh(g, mat, n), I = {}; for (const [k, s] of [['pA', 4], ['pB', 4], ['pC', 4], ['cA', 3], ['cB', 3], ['cS', 3]]) { const a = I[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(k, a); } q.customDepthMaterial = mat.userData.depth; q.castShadow = q.receiveShadow = true; q.frustumCulled = false; q.count = 0; q.userData.live = true; scene.add(mover(q)); return { q, I, k: 0 }; }); this.M = new THREE.Matrix4(); this.S = X.clone(); this.C = new THREE.Color();
  }
  begin() { this.lod[0].k = this.lod[1].k = 0; }
  // e: { x, y, z, yaw, size, pose: 12 numbers, tint: 9 numbers }
  put(e, far) { const L = this.lod[far ? 1 : 0], i = L.k; if (i >= this.n) return; L.k++; const k = e.size ?? 1; L.q.setMatrixAt(i, this.M.makeRotationY(e.yaw).scale(this.S.set(k, k, k)).setPosition(e.x, e.y, e.z)); const p = e.pose, c = e.tint, I = L.I; I.pA.array.set(p.subarray(0, 4), i * 4); I.pB.array.set(p.subarray(4, 8), i * 4); I.pC.array.set(p.subarray(8, 12), i * 4); I.cA.array.set(c.subarray(0, 3), i * 3); I.cB.array.set(c.subarray(3, 6), i * 3); I.cS.array.set(c.subarray(6, 9), i * 3); }
  end() { for (const { q, I, k } of this.lod) { const was = q.count; q.count = k; q.visible = k > 0 && !this.hidden; if (!k && !was) continue; q.instanceMatrix.needsUpdate = true; for (const a in I) { I[a].clearUpdateRanges(); I[a].addUpdateRange(0, k * I[a].itemSize); I[a].needsUpdate = true; } } }
  show(on) { this.hidden = !on; for (const { q } of this.lod) q.visible = on && q.count > 0; }
}
const K = new THREE.Color();
export const tint = (...c) => { const a = new Float32Array(9); c.forEach((h, i) => K.set(h).toArray(a, i * 3)); return a; };
