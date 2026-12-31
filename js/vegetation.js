// Trees with near models and rendered far impostors, plus grass that follows the camera.
import * as THREE from 'three';
import { rng, fbm, canvasTex, U, clamp } from './util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const soft = (mat, sway) => { // light foliage from its outward normal, never flipped, and sway it
  mat.onBeforeCompile = s => { s.uniforms.uTime = U.uTime; s.uniforms.uWind = U.uWind;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;uniform vec2 uWind;').replace('#include <begin_vertex>', `#include <begin_vertex>\n#ifdef USE_INSTANCING\nfloat ph=instanceMatrix[3].x*.7+instanceMatrix[3].z*.3;transformed.xz+=vec2(sin(uTime*1.3+ph+position.y*.4),cos(uTime*1.1+ph))*${sway}*(.7+min(length(uWind),18.)*.11)*max(position.y,0.)*max(position.y,0.);\n#endif`);
    s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'); };
  mat.customProgramCacheKey = () => 'soft' + sway; return mat;
};
function leafTex(kind) {
  const r = rng(kind.length * 31);
  return canvasTex(256, 256, (c, w) => {
    const base = { neem: [80, 112, 36], palm: [88, 118, 42], ashoka: [48, 84, 30], gulmohar: [96, 116, 40] }[kind];
    if (kind !== 'palm') for (let i = 0; i < 330; i++) {
      const a = r() * 6.28, d = Math.sqrt(r()) * 112, k = .5 + r() * .85; c.save(); c.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); c.rotate(r() * 6.28); c.fillStyle = kind === 'gulmohar' && r() < .42 ? `rgb(${205 * k | 0},${62 * k | 0},${24 * k | 0})` : `rgb(${base.map(v => v * k | 0)})`; c.beginPath(); c.ellipse(0, 0, 11, 5.5, 0, 0, 6.3); c.fill(); c.restore();
    } else { // coconut frond pointing up the card
      c.lineCap = 'round'; for (let i = 0; i < 120; i++) { const t = i / 120, y = 250 - t * 240, n = 100 * Math.sin(Math.PI * Math.min(1, t * .8 + .16)) ** .8, k = .55 + r() * .8; c.strokeStyle = `rgb(${base.map(v => v * k | 0)})`; c.lineWidth = 4; for (const q of [-1, 1]) { c.beginPath(); c.moveTo(128, y); c.quadraticCurveTo(128 + q * n * .6, y - 22, 128 + q * n, y + 6 + r() * 16); c.stroke(); } }
      c.strokeStyle = '#8c8440'; c.lineWidth = 5; c.beginPath(); c.moveTo(128, 254); c.lineTo(128, 12); c.stroke();
    }
  }, { repeat: false });
}
function treeGeo(kind, seed) {
  const r = rng(seed), P = [], N = [], T = [], K = [], I = [], up = new THREE.Vector3(0, 1, 0);
  const card = (p, ax, ay, w, h, n, k, base) => { const o = P.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const q = p.clone().addScaledVector(ax, (u - .5) * w).addScaledVector(ay, (base ? v : v - .5) * h); P.push(q.x, q.y, q.z); N.push(n.x, n.y, n.z); T.push(u, v); K.push(k, k, k); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); };
  let H, tr;
  if (kind !== 'palm') {
    const [h0, t0, rx, q0, n, sz] = { neem: [10.5, .34, 4.3, .4, 100, 2.9], ashoka: [13, .16, 1.25, .46, 80, 1.5], gulmohar: [8.5, .28, 4.9, .2, 95, 2.7] }[kind]; H = h0; tr = t0; const ry = H * q0, cy = H - ry;
    for (let i = 0; i < n; i++) { const a = r() * 6.28, c = r() * 2 - 1, s = Math.sqrt(1 - c * c), q = .55 + .45 * Math.sqrt(r()) + .1 * Math.sin(a * 3 + seed), d = new THREE.Vector3(Math.cos(a) * s, c, Math.sin(a) * s), p = new THREE.Vector3(d.x * rx * q, cy + d.y * ry * q, d.z * rx * q);
      const nn = d.clone().multiplyScalar(.9).add(up.clone().multiplyScalar(.35)).normalize(), ax = new THREE.Vector3(r() - .5, r() - .5, r() - .5).normalize(), ay = ax.clone().cross(new THREE.Vector3(r() - .5, r() - .5, r() - .5)).normalize(), z = sz * (.75 + r() * .5); card(p, ax, ay, z, z, nn, .38 + .62 * clamp((q - .5) * 1.1 + d.y * .3 + .3, 0, 1)); }
  } else {
    H = 11.5; tr = .2; // arching fronds, each a strip of three bent cards
    for (let i = 0; i < 17; i++) { const a = i * 2.4, sd = new THREE.Vector3(-Math.sin(a), 0, Math.cos(a)); let p = new THREE.Vector3(0, H, 0), el = 1.15 - i * .085; const L = 1.55 + r() * .3;
      for (let k = 0; k < 3; k++) { const d = new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)), o = P.length / 3; for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) { const q = p.clone().addScaledVector(sd, (u - .5) * 1.7).addScaledVector(d, v * L); P.push(q.x, q.y, q.z); N.push(d.x * .3, .9, d.z * .3); T.push(u, (k + v) / 3); const e = .55 + .45 * (k + v) / 3; K.push(e, e, e); } I.push(o, o + 1, o + 2, o, o + 2, o + 3); p = p.addScaledVector(d, L); el -= .55; } }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(T, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(K, 3)); g.setIndex(I);
  const tk = new THREE.CylinderGeometry(tr * (kind === 'palm' ? .7 : .3), tr, H * (kind === 'palm' ? 1.02 : .85), 7, 1, true); tk.translate(0, H * (kind === 'palm' ? .5 : .425) - .2, 0);
  return { leaf: g, trunk: tk, H };
}
const KINDS = ['neem', 'palm', 'ashoka', 'gulmohar'], CELL = 128, CROWN = [[6.6, 3.7], [11.2, 2.4], [8, 1.9], [6.8, 3.6]]; // crown: middle height and radius for cameras

export class Vegetation {
  constructor(scene, renderer, terrain, blocked) {
    this.t = terrain; this.scene = scene; this.group = new THREE.Group(); scene.add(this.group); this.chunks = []; this.near = 190;
    this.kinds = KINDS.map((k, i) => { const g = treeGeo(k, 40 + i), map = leafTex(k); return { ...g, leafM: soft(new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: .42, side: THREE.DoubleSide, roughness: .85, envMapIntensity: .75 }), '.0007'), trunkM: new THREE.MeshStandardMaterial({ color: k === 'palm' ? 0x8a7d69 : 0x54432f, roughness: 1 }), map }; });
    this.makeAtlas(renderer); this.scatter(blocked); this.makeGrass();
  }
  makeAtlas(renderer) {
    const W = 256, H = 384, rt = new THREE.WebGLRenderTarget(W * 4, H, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, colorSpace: THREE.SRGBColorSpace }); rt.texture.anisotropy = 4;
    const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-5.6, 5.6, 16, -.8, .1, 60); cam.position.set(0, 0, 30);
    const tm = renderer.toneMapping; renderer.toneMapping = THREE.NoToneMapping; const cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(); renderer.setClearColor(0x26331a, 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.autoClear = false;
    this.kinds.forEach((k, i) => { sc.clear(); sc.add(new THREE.Mesh(k.leaf, new THREE.MeshBasicMaterial({ map: k.map, vertexColors: true, alphaTest: .4, side: 2 })), new THREE.Mesh(k.trunk, new THREE.MeshBasicMaterial({ color: k.trunkM.color }))); rt.viewport.set(W * i, 0, W, H); rt.scissor.set(W * i, 0, W, H); rt.scissorTest = true; renderer.setRenderTarget(rt); renderer.render(sc, cam); });
    renderer.setRenderTarget(null); renderer.autoClear = true; renderer.toneMapping = tm; renderer.setClearColor(cc, ca);
    const quads = [0, 1].map(q => { const g = new THREE.PlaneGeometry(11.2, 16.8); g.translate(0, 7.6, 0); g.rotateY(q * Math.PI / 2); const n = g.attributes.normal, p = g.attributes.position; for (let i = 0; i < 4; i++) { const v = new THREE.Vector3(p.getX(i) * .08, .75, p.getZ(i) * .08 + .1).normalize(); n.setXYZ(i, v.x, v.y, v.z); } return g; });
    this.farG = mergeGeometries(quads);
    const m = this.farM = new THREE.MeshStandardMaterial({ map: rt.texture, alphaTest: .36, side: 2, color: 0xa3ad98, roughness: .95, envMapIntensity: .75 });
    m.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float aK;').replace('#include <uv_vertex>', '#include <uv_vertex>\nvMapUv=vec2((uv.x+aK)*.25,uv.y);'); s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;'); };
  }
  scatter(blocked) {
    const r = rng(this.t.map.seed), cells = new Map(), T = this.t; this.solid = []; this.crowns = [];
    const put = (x, z, k, s) => { const y = T.top?.(x, z) ?? T.height(x, z); if (y < 1.6 || blocked(x, z)) return; const key = Math.floor(x / CELL) * 1000 + Math.floor(z / CELL); (cells.get(key) ?? cells.set(key, []).get(key)).push([x, y - .15, z, k, s, r() * 6.28]); const n = T.path.nearest(x, z, 40); if (n) { this.solid.push([x, z, .45]); const [c, w] = CROWN[k]; this.crowns.push([x, y + c * s, z, w * s]); } };
    for (let i = 0; i < 60000; i++) { const x = (r() - .5) * 4060, z = (r() - .5) * 4060, d = fbm(x / 310 + 20, z / 310, 3) + (r() - .5) * .22; if (d < .035) continue; const y = T.height(x, z); if (y > 300 || T.slope(x, z) > .75) continue; const f = T.field(x, z); if (f.on) continue; if (r() > .8) continue; const high = y / 90 + noiseK(x, z) * 1.1; put(x, z, high > 1 ? (r() < .8 ? 0 : 2) : r() < .5 ? 0 : r() < .72 ? 1 : r() < .75 ? 2 : 3, .7 + r() * .6); }
    // Hedgerow trees and lone trees
    for (let i = 0; i < 26000; i++) { const x = (r() - .5) * 3600, z = (r() - .5) * 3600, f = T.field(x, z); if (f.on ? (f.edge < 2.4 && r() < .5) : r() < .02) put(x, z, r() < .6 ? 1 : r() < .8 ? 0 : 3, .55 + r() * .45); }
    const M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3(), C = new THREE.Color(); let total = 0;
    for (const list of cells.values()) {
      total += list.length; const box = new THREE.Box3(); list.forEach(t => box.expandByPoint(V.set(t[0], t[1], t[2]))); const c = box.getCenter(new THREE.Vector3());
      const far = new THREE.InstancedMesh(this.farG.clone(), this.farM, list.length), ak = new Float32Array(list.length), rn = rng(list.length);
      const tint = i => C.setHSL(.2 + .08 * Math.sin(i * 7.1), .22, .78 + .2 * Math.sin(i * 3.7) * Math.cos(i));
      list.forEach((t, i) => { far.setMatrixAt(i, M.compose(V.set(t[0], t[1], t[2]), Q.setFromEuler(E.set(0, t[5], 0)), S.setScalar(t[4]))); far.setColorAt(i, tint(i)); ak[i] = t[3]; });
      far.geometry.setAttribute('aK', new THREE.InstancedBufferAttribute(ak, 1)); this.group.add(far);
      this.chunks.push({ c, list, far, tint, near: null });
    }
    this.count = total;
  }
  buildNear(ch) {
    const g = new THREE.Group(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), S = new THREE.Vector3();
    this.kinds.forEach((k, ki) => { const L = ch.list.map((t, i) => [t, i]).filter(([t]) => t[3] === ki); if (!L.length) return; const a = new THREE.InstancedMesh(k.leaf, k.leafM, L.length), b = new THREE.InstancedMesh(k.trunk, k.trunkM, L.length); L.forEach(([t, i], j) => { M.compose(V.set(t[0], t[1], t[2]), Q.setFromEuler(E.set(0, t[5], 0)), S.setScalar(t[4])); a.setMatrixAt(j, M); b.setMatrixAt(j, M); a.setColorAt(j, ch.tint(i)); }); a.castShadow = b.castShadow = true; a.receiveShadow = true; g.add(a, b); });
    this.group.add(g); return g;
  }
  makeGrass() {
    const tex = canvasTex(128, 128, c => { const r = rng(5); for (let i = 0; i < 46; i++) { const x = 8 + r() * 112, h = 45 + r() * 72, l = (r() - .5) * 38, k = .6 + r() * .7; c.fillStyle = `rgb(${[104 * k | 0, 124 * k | 0, 52 * k | 0]})`; c.beginPath(); c.moveTo(x - 2.4, 128); c.quadraticCurveTo(x, 128 - h * .6, x + l, 128 - h); c.quadraticCurveTo(x + 2, 128 - h * .5, x + 2.4, 128); c.fill(); } }, { repeat: false });
    const qs = [0, 1, 2].map(q => { const g = new THREE.PlaneGeometry(.95, .52); g.translate(0, .24, 0); g.rotateY(q * Math.PI / 3); const n = g.attributes.normal; for (let i = 0; i < 4; i++) n.setXYZ(i, 0, 1, 0); return g; });
    this.grassG = mergeGeometries(qs); this.grassM = soft(new THREE.MeshStandardMaterial({ map: tex, alphaTest: .35, side: 2, roughness: 1, envMapIntensity: .8 }), '.12');
    this.tiles = new Map(); this.pool = []; this.TS = 22; this.grassR = 3; this.per = 520;
  }
  update(p, quality) {
    const near = quality > 0 ? this.near : 110;
    let built = 0;
    for (const c of this.chunks) { const d = Math.hypot(c.c.x - p.x, c.c.z - p.z), n = d < near + (c.on ? 20 : 0); if (n && !c.near) { if (built++ > 1 && this.warm) continue; c.near = this.buildNear(c); } if (n !== c.on) { c.on = n; c.far.visible = !n; if (c.near) c.near.visible = n; } if (!n && c.near && d > 700) { c.near.children.forEach(m => m.dispose()); this.group.remove(c.near); c.near = null; } }
    const R = quality > 0 ? this.grassR : 0, S = this.TS, ci = Math.floor(p.x / S), cj = Math.floor(p.z / S);
    for (const [k, t] of this.tiles) if (Math.abs(t.i - ci) > R || Math.abs(t.j - cj) > R || !R) { t.m.visible = false; this.pool.push(t.m); this.tiles.delete(k); }
    if (!R) return; let made = 0;
    for (let i = ci - R; i <= ci + R; i++) for (let j = cj - R; j <= cj + R; j++) { const k = i + ',' + j; if (this.tiles.has(k) || (made > 2 && this.warm)) continue; made++; this.tiles.set(k, { i, j, m: this.fillTile(i, j) }); }
    this.warm = true;
  }
  // Simple crowns that only cast shadows, for trees that are drawn flat
  shade(on) {
    const G = this.blob ??= new THREE.IcosahedronGeometry(1, 1), m = this.blobM ??= new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); for (const c of this.chunks) { if (!on) { if (c.shade) c.shade.visible = false; continue; } if (!c.list.length || c.on) { if (c.shade) c.shade.visible = false; continue; }
      if (!c.shade) { const q = c.shade = new THREE.InstancedMesh(G, m, c.list.length), M = new THREE.Matrix4(); c.list.forEach((t, i) => { const [h, w] = CROWN[t[3]]; M.makeScale(w * t[4] * .92, h * t[4] * .42, w * t[4] * .92).setPosition(t[0], t[1] + h * t[4] * .98, t[2]); q.setMatrixAt(i, M); }); q.castShadow = true; this.group.add(q); } c.shade.visible = true; }
  }
  // For small pictures such as the mirrors: full trees only within r metres, flat ones beyond. fine() puts everything back
  coarse(p, r) { const L = this.swap ??= []; for (const c of this.chunks) if (c.on && c.near && Math.hypot(c.c.x - p.x, c.c.z - p.z) > r) { c.near.visible = false; c.far.visible = true; L.push(c); } }
  fine() { for (const c of this.swap ?? []) { c.near.visible = true; c.far.visible = false; } if (this.swap) this.swap.length = 0; }
  fillTile(i, j) {
    const S = this.TS, m = this.pool.pop() ?? (() => { const q = new THREE.InstancedMesh(this.grassG, this.grassM, this.per); q.receiveShadow = true; this.group.add(q); return q; })(), r = rng(i * 7349 + j * 911), T = this.t, M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), V = new THREE.Vector3(), Z = new THREE.Vector3(), C = new THREE.Color(); let n = 0;
    for (let q = 0; q < this.per; q++) { const x = (i + r()) * S, z = (j + r()) * S, top = T.top?.(x, z) ?? null; if (T.bare?.(x, z)) continue; const a = top === null && T.path ? T.path.nearest(x, z, 32) : null; if (a && Math.abs(a.d) < (T.verge(a.s) > 20 ? 14 : 6.3)) continue; if (!T.bare && T.sites.some(s => s.dist(x, z) < .6)) continue; const y = top ?? T.height(x, z); if (y < 1.2 || T.field(x, z).on || T.slope(x, z) > .72) continue; const s = .6 + r() * .9; m.setMatrixAt(n, M.compose(V.set(x, y - .03, z), Q.setFromEuler(E.set(0, r() * 6.28, 0)), Z.set(s, s * (.6 + r() * .7), s))); m.setColorAt(n++, C.setHSL(.16 + r() * .08, .35, .55 + r() * .3)); }
    m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; m.computeBoundingSphere(); return m;
  }
}
const noiseK = (x, z) => fbm(x / 420 - 9, z / 420 + 4, 2);
