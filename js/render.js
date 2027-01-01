// Small helpers that save work without changing the picture: world matrices once per frame, near things drawn first, and no switching between two forms of one material.
import * as THREE from 'three';

// World matrices of the whole scene, worked out once for all pictures of a frame instead of once per picture.
// A group marked with `still` holds things that never move: each child is worked out once, when it is first met. What moves inside such a group updates itself.
export function still(group) { group.userData.still = true; return group; }
const fixed = new WeakSet();
export function matrices(scene) {
  if (scene.matrixWorldAutoUpdate) { scene.matrixWorldAutoUpdate = false; scene.updateMatrixWorld(true); return; }
  for (const c of scene.children) {
    if (c.userData.still) { for (const q of c.children) if (!fixed.has(q)) { fixed.add(q); q.updateMatrixWorld(true); } } else if (c.visible || !c.isGroup) c.updateMatrixWorld();
  }
}

// Three.js draws solid things sorted by material, so the sky came first and the truck that hides it came last. Each level here is drawn before the next one; what is behind is then skipped by the graphics chip.
export const FIRST = { truck: -9, trailer: -8, traffic: -7, sky: 9 };
export function first(root, level) { root.traverse(m => { if (m.isMesh && m.renderOrder === 0 && !Array.isArray(m.material) && !m.material.transparent) m.renderOrder = level; }); return root; }

// A batch and a plain mesh need two different programs. One material used by both is looked up again at every switch, several times per picture.
// The twin reads every value from its original (colour, lamps, pictures, patches), but the renderer keeps its program apart.
const twins = new WeakMap(); let uid = 1e6;
export function twin(mat) {
  let t = twins.get(mat); if (t) return t; t = Object.create(mat); Object.defineProperty(t, 'id', { value: uid++ }); Object.defineProperty(t, 'uuid', { value: THREE.MathUtils.generateUUID() }); Object.defineProperty(t, '_listeners', { value: undefined, writable: true }); mat.addEventListener('dispose', () => t.dispatchEvent({ type: 'dispose' })); twins.set(mat, t); return t;
}

// Batches and instanced meshes of which nothing is in view still cost a program, all its values and an empty order. They are left out, in every picture
export function skipEmpty(renderer) {
  const draw = renderer.renderBufferDirect; renderer.renderBufferDirect = function (camera, scene, geometry, material, object, group) { if (object.isBatchedMesh ? object._multiDrawCount === 0 : object.isInstancedMesh ? object.count === 0 : geometry.isInstancedBufferGeometry && geometry.instanceCount === 0) return; draw(camera, scene, geometry, material, object, group); };
}
