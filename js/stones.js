// Loose rock: boulders and rubble that lie in groups where they would really come to rest, below cliffs, on granite shoulders and along the water.
import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, noise, fbm, smooth, clamp, patchMaterial } from './util.js';
import { ROCK_GLSL } from './rock.js';
import { library } from './assets/library.js';
import { thinner } from './pool.js';

const CELL = 64, SHAPES = 7, DETAIL = [10, 4, 1];
// One boulder of about 1 m radius: a block split along flat planes, with worn edges. soft: rolled smooth by water
function shape(seed, detail, soft) {
  const r = rng(seed * 97 + 5), planes = [], p = soft ? 5 : 15; for (let i = 0; i < 15; i++) { const y = r() * 2 - 1, a = r() * 6.28, s = Math.sqrt(1 - y * y); planes.push([Math.cos(a) * s, y, Math.sin(a) * s, .58 + r() * .42]); }
  const sx = 1, sy = .62 + r() * .3, sz = .72 + r() * .35, g = mergeVertices(new THREE.IcosahedronGeometry(1, detail).deleteAttribute('uv').deleteAttribute('normal'), 1e-3), P = g.attributes.position, o = seed * 13.7;
  for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let q = 0; for (const [a, b, c, d] of planes) { const t = (x * a + y * b + z * c) / d; if (t > 0) q += t ** p; }
    const n = (a, f) => noise(x * f + o + a, y * f + a) + noise(y * f + o, z * f + a + 5) + noise(z * f + a, x * f + o + 9); let k = q ** (-1 / p); k *= 1 + (soft ? .035 : .06) * n(1, 1.7) + (soft ? .008 : .026) * n(4, 5.1) + (soft ? 0 : .012) * n(8, 12); P.setXYZ(i, x * k * sx, y * k * sy, z * k * sz); }
  g.computeVertexNormals(); return g;
}
export class Stones {
  // open(x, z, r): may a stone lie here? put(x, z, r, top): called once for each stone that a truck cannot roll over, when the eye first comes near
  constructor(group, terrain, open, put, shore = 1) {
    this.shore = shore;
    this.t = terrain; this.open = open; this.put = put; this.seen = new Set(); this.cells = new Map(); this.last = null; const G = [], V = [0, 0, 0]; let nv = 0, ni = 0; for (let k = 0; k < SHAPES; k++) { const own = library.stone('boulder' + k); G.push(DETAIL.map((d, l) => { const g = own ? l ? mergeVertices(thinner(own, l > 1 ? .3 : .12), 1e-3) : own : shape(k + 1, d, k > 4); nv += g.attributes.position.count; ni += g.index.count; V[l] = g.index.count / 3; return g; })); }
    this.cap = 1500; const m = this.m = new THREE.BatchedMesh(this.cap, nv, ni, Stones.material()); this.ids = G.map(L => L.map(g => m.addGeometry(g))); for (let i = 0; i < this.cap; i++) { m.addInstance(this.ids[0][2]); m.setVisibleAt(i, false); } m.setColorAt(0, new THREE.Color(1, 1, 1)); m.sortObjects = false; m.frustumCulled = false; m.castShadow = m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m); this.used = 0;
  }
  static material() {
    return patchMaterial(new THREE.MeshStandardMaterial({ roughness: .95, envMapIntensity: .8 }), {
      key: 'stones', vertDecl: 'varying float vUp;', vert: '#ifdef USE_BATCHING\nvUp=vWP.y-batchingMatrix[3].y;\n#else\nvUp=1.;\n#endif', decl: `varying float vUp;vec3 gRG;${ROCK_GLSL}`,
      color: `{ vec3 w=rockW(vWN),q=vWP/4.6; vec4 ty=texture(tRock,vec3(q.xz,1.)),tx=texture(tRock,vec3(q.zy+.3,1.)),tz=texture(tRock,vec3(q.xy+.6,1.)),st=ty*w.y+tx*w.x+tz*w.z; vec2 gy=(ty.ba-.5)*6.,gx=(tx.ba-.5)*6.,gz=(tz.ba-.5)*6.; gRG=vec3(gy.x*w.y+gz.x*w.z,gx.y*w.x+gz.y*w.z,gy.y*w.y+gx.x*w.x);
        vec4 a=texture2D(tDetail,vWP.xz*.83+vWP.y*.61),b=texture2D(tDetail,vWP.xz*.13+vWP.y*.09); vec3 k=mix(vec3(.105,.096,.087),vec3(.27,.245,.215),clamp(st.g*.5+b.a*.45,0.,1.))*(.7+.55*a.g);
        k=mix(k,vec3(.31,.31,.27),smoothstep(.60,.72,a.a*.55+b.r*.5)*.42); k*=mix(.42,1.12,smoothstep(.10,.6,st.r)); k=mix(k,vec3(.050,.078,.020)*(.7+a.r),smoothstep(.62,.95,vWN.y+st.r*.22-.05)*smoothstep(.44,.62,b.g)*.85);
        k=mix(k,vec3(.150,.082,.045)*(.6+.7*a.r),(1.-smoothstep(-.05,.42,vUp+(a.g-.5)*.5))*.75); k*=1.-uWet*.38; diffuseColor.rgb=k; }`,
      rough: 'roughnessFactor=mix(.94,.5,uWet);', light: 'material.specularColor*=mix(.5,1.,uWet);', normal: '{ vec3 rg=gRG-vWN*dot(gRG,vWN); normal=normalize(normal-mat3(viewMatrix)*rg*.8); }',
    });
  }
  // The stones of one cell: [x, y, z, size, shape, turn, tilt, tint]. Always the same for the same place
  cell(i, j) {
    const key = i * 4096 + j; let L = this.cells.get(key); if (L) return L; this.cells.set(key, L = []); const T = this.t, r = rng(i * 73856 + j * 19349 + 7), H = (x, z) => T.height(x, z);
    for (let q = 0; q < 4; q++) {
      const x = (i + r()) * CELL, z = (j + r()) * CELL, y = H(x, z), e = 6; if (y < .4) continue; const gx = (H(x + e, z) - H(x - e, z)) / 12, gz = (H(x, z + e) - H(x, z - e)) / 12, s = Math.hypot(gx, gz), ux = gx / (s || 1), uz = gz / (s || 1), up = Math.max(T.slope(x + ux * 16, z + uz * 16), T.slope(x + ux * 32, z + uz * 32));
      const rock = T.lies?.(x, z, 0) ?? 0, soil = T.lies?.(x, z, 2) ?? 0, foot = smooth(.55, .95, up) * (1 - smooth(.55, .95, s)), knoll = rock * (1 - smooth(.6, .9, s)), shore = this.shore * smooth(.4, 1.2, y) * (1 - smooth(2.6, 4.2, y)), hill = smooth(.10, .34, fbm(x / 170 + 40, z / 170, 2)) * smooth(.10, .3, s); const c = clamp(foot * .95 + knoll * .7 + shore * .42 + soil * .8 + hill * .3, 0, 1); if (r() > c) continue;
      const water = shore > .5 && foot < .3, big = water ? .35 + r() * .7 : .55 + 2.5 * r() ** 2.6 * (.5 + .5 * Math.max(foot, knoll)), n = 4 + (r() * (soil > .4 ? 22 : 13) | 0), tint = .82 + r() * .3;
      for (let k = 0; k < n; k++) { const f = k ? big * (.10 + .55 * r() ** 2.4) : big; if (f < .12) continue; const d = k ? big * .8 + (2.2 + big * 2.6) * Math.abs(r() + r() - 1) * 1.6 : 0, a = r() * 6.28, o = k ? -r() * big * 1.5 : 0, X = x + Math.cos(a) * d + ux * o, Z = z + Math.sin(a) * d + uz * o, Y = H(X, Z); if (Y < .25 || !this.open(X, Z, f)) continue; L.push([X, Y - f * (.16 + .2 * r()), Z, f, water ? 5 + (r() * 2 | 0) : r() * 5 | 0, r() * 6.28, (r() - .5) * .5, tint * (.9 + r() * .2)]); }
    }
    return L;
  }
  update(eye, quality) {
    const k = Math.round(eye.x / 9) * 1e5 + Math.round(eye.z / 9) + quality * .1; if (k === this.last) return; this.last = k; const R = [120, 230, 330, 430][quality], far = [60, 95, 130, 165][quality], m = this.m, a = v => Math.floor(v / CELL), M = Stones.M, Q = Stones.Q, E = Stones.E, V = Stones.V, S = Stones.S, C = Stones.C; let n = 0;
    for (let i = a(eye.x - R); i <= a(eye.x + R); i++) for (let j = a(eye.z - R); j <= a(eye.z + R); j++) { const key = i * 4096 + j, L = this.cell(i, j); if (!this.seen.has(key)) { this.seen.add(key); for (const s of L) if (s[3] > .5) this.put?.(s[0], s[2], s[3] * .82, s[1] + s[3] * .7); } for (const s of L) { const d = Math.hypot(s[0] - eye.x, s[2] - eye.z); if (d > R || d > s[3] * far || n >= this.cap) continue; const q = d / s[3], l = q < 9 && quality > 0 ? 0 : q < 34 ? 1 : 2; m.setMatrixAt(n, M.compose(V.set(s[0], s[1], s[2]), Q.setFromEuler(E.set(s[6], s[5], s[6] * .7)), S.setScalar(s[3]))); m.setGeometryIdAt(n, this.ids[s[4]][l]); m.setColorAt(n, C.setScalar(s[7])); if (n >= this.used) m.setVisibleAt(n, true); n++; } }
    for (let i = n; i < this.used; i++) m.setVisibleAt(i, false); this.used = n; if (this.cells.size > 9000) this.cells.clear();
  }
}
Object.assign(Stones, { M: new THREE.Matrix4(), Q: new THREE.Quaternion(), E: new THREE.Euler(), V: new THREE.Vector3(), S: new THREE.Vector3(), C: new THREE.Color() });
