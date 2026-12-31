// Loads the outside models of manifest.js before the world is built, checks them and hands them out by place.
// Nobody waits for them: whoever asks for a model that is not there gets null and builds the game's own.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import LIST from './manifest.js';

// Names that have a place in the game, and the most triangles one model may have
export const SLOTS = {
  truck: { max: 150000 }, interior: { max: 25000, names: ['bottle'] },
  tree: { max: 12000, names: ['mango', 'neem', 'banyan', 'ever', 'gulmohar', 'ashoka', 'coco', 'areca', 'bamboo', 'banana', 'lantana', 'shrub', 'fern'] }, rock: { max: 6000, names: ['boulder0', 'boulder1', 'boulder2', 'boulder3', 'boulder4', 'boulder5', 'boulder6'] },
  building: { max: 40000, names: ['tea stall', 'bus stop', 'village house', 'water tower', 'painted wall', 'eating place', 'provision store', 'puncture shop'] }, prop: { max: 15000, names: ['motorcycle', 'person', 'worker', 'forklift', 'transformer', 'pole', 'coconut cart', 'hay cart'] },
  ground: { names: ['grass', 'dry', 'laterite', 'earth', 'gravel', 'mud', 'concrete', 'canopy', 'leafy'] }, road: { names: ['asphalt'] },
};
const PICTURE = { ground: 1, road: 1 }, MAPS = ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'aoMap', 'emissiveMap', 'alphaMap'];
export class Library {
  constructor(list = LIST) { this.list = list; this.items = new Map(); this.report = []; }
  // What is wrong with an entry, or nothing
  wrong(e) {
    const S = SLOTS[e?.kind]; if (!S) return 'unknown kind'; if (typeof e.file !== 'string' || /^[a-z]+:|^\/|\\|\.\./i.test(e.file)) return 'the file must be a path inside the project'; if (!e.licence || !e.by || !e.from) return 'licence, by and from are needed';
    if (!PICTURE[e.kind] && !/\.(glb|gltf)$/i.test(e.file)) return 'not a .glb or .gltf file'; if (PICTURE[e.kind] && !/\.(png|jpe?g|webp)$/i.test(e.file)) return 'not a .png, .jpg or .webp file'; if (S.names && !S.names.includes(e.name) && !(e.kind === 'interior' && e.at)) return 'no such place: ' + e.name; if (e.kind === 'truck' && !e.at) return 'at is needed'; return '';
  }
  // Fetch everything at the same time. limit: milliseconds after which the game starts without the rest. size: largest side of a picture
  async prepare({ limit = 6000, size = 1024, say = () => {} } = {}) {
    if (!this.list.length) return this; const stop = new AbortController(), clock = setTimeout(() => stop.abort(), limit); let n = 0;
    await Promise.all(this.list.map(async e => { const t = performance.now(), key = e.kind + '/' + e.name + (e.on ? '@' + e.on : ''); let why = this.wrong(e); if (!why) try { const it = await Promise.race([PICTURE[e.kind] ? this.picture(e, stop.signal) : this.model(e, stop.signal, size), new Promise((_, no) => stop.signal.addEventListener('abort', () => no(new Error('took too long'))))]); if (this.items.has(key)) throw new Error('a second file for the same place'); this.items.set(key, it); } catch (x) { why = stop.signal.aborted ? 'took too long' : x.message || String(x); }
      say(++n / this.list.length); this.report.push({ key, file: e.file, ok: !why, why, ms: Math.round(performance.now() - t), triangles: this.items.get(key)?.triangles ?? 0 }); if (why) console.warn(`Outside model ${e.file} is not used (${why}). The built-in one stays.`); }));
    clearTimeout(clock); return this;
  }
  async bytes(file, signal) { const r = await fetch(new URL('../../' + file, import.meta.url), { signal }); if (!r.ok) throw new Error('file not found, ' + r.status); return r; }
  async picture(e, signal) { const b = await createImageBitmap(await (await this.bytes(e.file, signal)).blob(), { imageOrientation: 'flipY' }), t = new THREE.Texture(b); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; t.needsUpdate = true; return { e, texture: t }; }
  async model(e, signal, size) {
    const data = await (await this.bytes(e.file, signal)).arrayBuffer(), { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), L = new GLTFLoader(); if (new TextDecoder().decode(data.slice(0, 20000)).includes('EXT_meshopt_compression')) L.setMeshoptDecoder((await import('three/addons/libs/meshopt_decoder.module.js')).MeshoptDecoder);
    const url = new URL('../../' + e.file, import.meta.url).href, g = await L.parseAsync(data, url.slice(0, url.lastIndexOf('/') + 1)); return this.shape(e, g.scene, size);
  }
  // One mesh for each material, turned, scaled and put on the ground around x = z = 0
  shape(e, scene, size) {
    const by = new Map(), box = new THREE.Box3(), M = new THREE.Matrix4(); let tris = 0; scene.updateMatrixWorld(true);
    scene.traverse(m => { if (!m.isMesh) return; if (m.isSkinnedMesh) throw new Error('models with bones are not supported'); if (Array.isArray(m.material) || !m.material.isMeshStandardMaterial) throw new Error('this kind of material is not supported'); const s = m.geometry, g = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv']) if (s.attributes[k]) { const a = s.attributes[k], o = new Float32Array(a.count * a.itemSize); for (let i = 0; i < a.count; i++) for (let c = 0; c < a.itemSize; c++) o[i * a.itemSize + c] = a.getComponent(i, c); g.setAttribute(k, new THREE.BufferAttribute(o, a.itemSize)); }
      const n = g.attributes.position.count; if (s.index) g.setIndex([...s.index.array]); else g.setIndex([...Array(n).keys()]); if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(n * 2), 2)); if (!g.attributes.normal) g.computeVertexNormals(); const put = W => { const q = g.clone().applyMatrix4(W); if (W.determinant() < 0) { const I = q.index.array; for (let i = 0; i < I.length; i += 3) [I[i], I[i + 1]] = [I[i + 1], I[i]]; } (by.get(m.material) ?? by.set(m.material, []).get(m.material)).push(q); tris += q.index.count / 3; }; if (m.isInstancedMesh) for (let i = 0; i < m.count; i++) { m.getMatrixAt(i, M); put(M.clone().premultiply(m.matrixWorld)); } else put(m.matrixWorld); });
    if (!tris) throw new Error('there is nothing in it'); const max = SLOTS[e.kind].max; if (tris > max) throw new Error(`${Math.round(tris)} triangles, at most ${max} are allowed`); const T = new THREE.Matrix4().makeRotationY((e.turn ?? 0) * Math.PI / 180), parts = [...by].map(([mat, L]) => ({ geo: (L.length > 1 ? mergeGeometries(L) : L[0]).applyMatrix4(T), mat: this.finish(mat, size) }));
    for (const p of parts) { p.geo.computeBoundingBox(); box.union(p.geo.boundingBox); } const s = box.getSize(new THREE.Vector3()); if (!Number.isFinite(s.x + s.y + s.z) || Math.max(s.x, s.y, s.z) < 1e-6) throw new Error('its size cannot be read'); const k = e.height ? e.height / s.y : e.scale ?? 1; T.makeScale(k, k, k).multiply(new THREE.Matrix4().makeTranslation(-(box.min.x + box.max.x) / 2, -box.min.y, -(box.min.z + box.max.z) / 2)); for (const p of parts) { p.geo.applyMatrix4(T); p.geo.computeBoundingBox(); p.geo.computeBoundingSphere(); }
    return { e, parts, size: s.multiplyScalar(k), triangles: tris, sized: !!(e.height || e.scale) };
  }
  finish(m, size) { for (const k of MAPS) { const t = m[k], i = t?.image; if (!i) continue; t.anisotropy = 4; const f = size / Math.max(i.width, i.height); if (f < 1 && !t.userData.cut) { const c = document.createElement('canvas'); c.width = Math.max(1, i.width * f | 0); c.height = Math.max(1, i.height * f | 0); c.getContext('2d').drawImage(i, 0, 0, c.width, c.height); t.image = c; t.userData.cut = true; t.needsUpdate = true; } } m.vertexColors = false; return m; }

  get(kind, name, on) { return this.items.get(kind + '/' + name + (on ? '@' + on : '')) ?? null; }
  // Everything of a kind that was given its own place
  placed(kind, on) { return [...this.items.values()].filter(q => q.e.kind === kind && q.e.at && (!q.e.on || q.e.on === on)); }
  // Add a model to a collection of parts, `at(geometry, material, x, y, z)`. skin: turns its look into a material of the place. False when there is none
  put(kind, name, at, skin) { const q = this.get(kind, name); if (!q) return false; this.add(q, at, skin); return true; }
  add(q, at, skin) { const [x, y, z] = q.e.at ?? [0, 0, 0]; for (const p of q.parts) at(p.geo, skin ? p.skin ??= skin(look(p.mat)) : p.mat, x, y, z); }
  scale(q, k) { const M = new THREE.Matrix4().makeScale(k, k, k); for (const p of q.parts) { p.geo.applyMatrix4(M); p.geo.computeBoundingBox(); p.geo.computeBoundingSphere(); } q.size.multiplyScalar(k); q.sized = true; }
  // The same for a plot w by d metres: a model without a height is made to fit, one that is too big is left out
  fit(kind, name, w, d) { const q = this.get(kind, name); if (!q) return null; if (!q.sized) this.scale(q, Math.min(w / q.size.x, d / q.size.z)); return q.size.x <= w * 1.02 && q.size.z <= d * 1.02 ? q : null; }
  // One closed shape without pictures, about 1 m in radius, for loose rock
  stone(name) { const q = this.get('rock', name); if (!q) return null; const g = mergeGeometries(q.parts.map(p => { const c = p.geo.clone(); c.deleteAttribute('uv'); return c; })), P = g.attributes.position, s = q.size, k = 2 / Math.max(s.x, s.z); g.translate(0, -s.y / 2, 0).scale(k, k, k); void P; return mergeVertices(g, 1e-3); }
}
// The look of a loaded material as plain settings
export const look = m => { const o = { color: m.color.clone(), roughness: m.roughness, metalness: m.metalness, side: m.side }; for (const k of MAPS) if (m[k] && k !== 'aoMap') o[k] = m[k]; if (m.normalMap) o.normalScale = m.normalScale.clone(); if (m.emissiveMap || m.emissive.getHex()) { o.emissive = m.emissive.clone(); o.emissiveIntensity = m.emissiveIntensity; } if (m.transparent) { o.transparent = true; o.opacity = m.opacity; o.depthWrite = false; } if (m.alphaTest) o.alphaTest = m.alphaTest; return o; };
export const library = new Library(globalThis.GHAT_ASSETS ?? LIST);
