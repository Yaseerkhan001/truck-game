// Graphics memory of things that are not on the road any more.
// Everything here still has its data in normal memory: whatever is drawn again is simply sent again, so shared shapes and pictures are safe.
import { forget } from './lod.js';

// Of a hidden map or a trailer left behind: shapes, and pictures painted on a canvas
export function unload(root) {
  const seen = new Set(); root?.traverse(o => {
    o.geometry?.dispose(); if (o.isInstancedMesh) o.dispose(); for (const m of [o.material].flat()) { if (!m || seen.has(m)) continue; seen.add(m); for (const k of ['map', 'normalMap', 'roughnessMap', 'emissiveMap', 'aoMap', 'bumpMap', 'alphaMap']) if (m[k]?.isCanvasTexture) m[k].dispose(); }
  });
}
// The things used last, up to a number. The oldest one goes for good
export class Few {
  constructor(max, gone) { this.max = max; this.gone = gone; this.m = new Map(); }
  get(k, make) { let v = this.m.get(k); if (v) this.m.delete(k); else v = make(); this.m.set(k, v); if (this.m.size > this.max) { const [old, o] = this.m.entries().next().value; this.m.delete(old); this.gone(o); } return v; }
}
export const drop = t => { unload(t.root); forget(t.root); };
