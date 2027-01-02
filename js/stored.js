// Stored shadows. Houses, trees, poles, hills and parked things throw their shadow into a picture that is kept and drawn again only when the
// truck has moved on or the sun has turned. Only what moves (truck, trailer, traffic, people, animals) is drawn into it for every frame.
import * as THREE from 'three';

const list = new Set();
export const mover = o => { if (o) list.add(o); return o; };
export const still = o => list.delete(o);
// Something that stands still was added or changed d metres from the truck: the stored pictures have to be drawn again soon, not at the next turn of the wheel
export const news = { near: 1e9, far: 1e9 };
export const stir = d => { if (d < news.near) news.near = d; if (d < news.far) news.far = d; };
// Simple solids that are seen only by the shadow maps, in place of the detailed houses
export const shades = new Set();
export class StoredShadows {
  constructor(renderer) { this.r = renderer; this.on = true; this.age = 9; this.key = new THREE.Vector3(1e9, 0, 0); this.at = new THREE.Vector3(1e9, 0, 0); this.count = { kept: 0, drawn: 0 }; this.group = { visible: true, layers: new THREE.Layers(), children: [] }; }
  // The place around which the shadows are drawn. It stays where it is while the truck drives inside a margin, and then jumps ahead of it
  focus(f, R, v, yaw) { const m = R * .11, A = this.at; if (!this.on) return f; if (Math.hypot(f.x - A.x, f.z - A.z) > m || Math.abs(f.y - A.y) > m * .6) { const k = Math.min(1, Math.abs(v) / 4) * m * .85 * Math.sign(v); A.set(f.x + Math.sin(yaw) * k, f.y, f.z + Math.cos(yaw) * k); } return A; }
  movers(scene) { const G = this.group.children; G.length = 0; for (const o of list) { if (!o.parent) { if (o.userData.gone) list.delete(o); continue; } let p = o; while (p.parent && p.visible) p = p.parent; if (p === scene) G.push(o); } return G; }
  render(draw, self, lights, scene, cam) { for (const o of shades) o.visible = true; try { this.paint(draw, self, lights, scene, cam); } finally { for (const o of shades) o.visible = false; } }
  paint(draw, self, lights, scene, cam) {
    if (!this.on) return draw.call(self, lights, scene, cam); const M = this.movers(scene); for (const l of lights) { const s = l.shadow; if (s.autoUpdate === false && !s.needsUpdate) continue;
      if (!l.userData.store) { for (const o of M) o.visible = false; draw.call(self, [l], scene, cam); for (const o of M) o.visible = true; continue; }
      const size = s.mapSize.x; let keep = this.keep; if (!keep || keep.width !== size) { keep?.dispose(); keep = this.keep = new THREE.WebGLRenderTarget(size, size, { format: THREE.RedFormat, generateMipmaps: false }); keep.depthTexture = new THREE.DepthTexture(size, size, THREE.UnsignedIntType); this.key.x = 1e9; }
      if (!s.map || this.R !== s.camera.right || this.key.distanceToSquared(l.position) > 1e-6 || ++this.age > 75 || this.stale || this.age > 5 && news.near < s.camera.right * 1.6) {
        this.stale = false; news.near = 1e9; this.R = s.camera.right; this.key.copy(l.position); this.age = 0; for (const o of M) o.visible = false; s.needsUpdate = true; draw.call(self, [l], scene, cam); for (const o of M) o.visible = true; this.count.drawn++; if (!s.map) return; if (!this.copy(s.map, keep)) { this.on = false; s.needsUpdate = true; return draw.call(self, lights, scene, cam); }
      } else this.count.kept++;
      const r = this.r, clear = r.clear; s.needsUpdate = true; r.clear = () => this.copy(keep, s.map); try { draw.call(self, [l], this.group, cam); } finally { r.clear = clear; } }
  }
  copy(a, b) { const r = this.r, gl = r.getContext(), P = r.properties, S = r.state, T = r.getRenderTarget(); if (!P.get(b).__webglFramebuffer) { r.setRenderTarget(b); r.setRenderTarget(T); } const fa = P.get(a).__webglFramebuffer, fb = P.get(b).__webglFramebuffer; if (!fa || !fb) return false; if (!this.tried) while (gl.getError()); S.bindFramebuffer(gl.READ_FRAMEBUFFER, fa); S.bindFramebuffer(gl.DRAW_FRAMEBUFFER, fb); gl.disable(gl.SCISSOR_TEST); S.buffers.depth.setMask(true); gl.blitFramebuffer(0, 0, a.width, a.height, 0, 0, b.width, b.height, gl.DEPTH_BUFFER_BIT, gl.NEAREST); S.bindFramebuffer(gl.READ_FRAMEBUFFER, null); if (b === this.keep) S.bindFramebuffer(gl.FRAMEBUFFER, T ? P.get(T).__webglFramebuffer ?? null : null); if (!this.tried) { this.tried = true; if (gl.getError()) return false; } return true; }
}
