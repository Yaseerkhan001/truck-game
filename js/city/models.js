// Landmark models. An entry in the landmark list may name a GLB or glTF file; it then takes the place of the imported buildings around that point.
// Without a file only the name board stands there: nothing here claims to show what a landmark really looks like.
import * as THREE from 'three';
export class Models {
  constructor(w) { this.w = w; this.clear = []; this.loaded = []; }
  build() { for (const l of this.w.data.index.landmarks) if (l.model?.file) { if (l.model.clear) this.clear.push({ x: l.x, z: l.z, r: l.model.clear }); this.load(l).catch(e => console.warn('Landmark model not loaded', l.name, e.message)); } }
  // Is a building replaced by a model?
  gone(x, z) { return this.clear.some(c => Math.hypot(c.x - x, c.z - z) < c.r); }
  // model: { file, yaw (degrees), scale, lift (metres), clear (metres), solid: [half width, half depth, height] }
  async load(l) {
    const { GLTFLoader } = await import('three/addons/loaders/GLTFLoader.js'), W = this.w, m = l.model, g = (await new GLTFLoader().loadAsync(new URL(m.file, W.data.base).href)).scene, yaw = (m.yaw ?? 0) / 57.2958, y = W.terrain.height(l.x, l.z) + (m.lift ?? 0); g.position.set(l.x, y, l.z); g.rotation.y = yaw; g.scale.setScalar(m.scale ?? 1); g.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }); g.updateMatrixWorld(true); W.group.add(g);
    const B = new THREE.Box3().setFromObject(g), [hw, hd, h] = m.solid ?? [(B.max.x - B.min.x) / 2, (B.max.z - B.min.z) / 2, B.max.y - y], r = Math.hypot(hw, hd), c = m.solid ? [l.x, l.z, yaw] : [(B.min.x + B.max.x) / 2, (B.min.z + B.max.z) / 2, 0]; W.put(c[0], c[1], r, { box: { x: c[0], z: c[1], c: Math.cos(c[2]), s: Math.sin(c[2]), hw, hd, y1: y + h, name: l.name, r } }); W.culled.push({ o: g, x: l.x, z: l.z, far: 2400, live: true }); this.loaded.push(l.name);
  }
}
