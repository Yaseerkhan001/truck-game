// Planar reflection of the truck, traffic, buildings and lamps in the wet road.
import * as THREE from 'three';
import { U } from './util.js';
const P = new THREE.Plane(), N = new THREE.Vector3(), O = new THREE.Vector3(), V = new THREE.Vector3(), L = new THREE.Vector3(), Q = new THREE.Vector4(), C = new THREE.Vector4(), R = new THREE.Matrix4(), BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
export class RoadReflection {
  constructor() { this.rt = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cam = new THREE.PerspectiveCamera(); U.tRefl.value = this.rt.texture; }
  setSize(w, h, q) { const k = q > 1 ? .6 : .42; this.rt.setSize(Math.max(2, w * k | 0), Math.max(2, h * k | 0)); }
  // point and normal describe the road surface under the truck
  render(r, scene, cam, point, normal, hide) {
    N.copy(normal); O.copy(point); cam.updateMatrixWorld(); const cp = V.setFromMatrixPosition(cam.matrixWorld); if (L.subVectors(cp, O).dot(N) < .05) { U.uReflOn.value = 0; return; }
    const v = this.cam; v.position.copy(cp).addScaledVector(N, -2 * L.dot(N)); const fwd = new THREE.Vector3(0, 0, -1).transformDirection(cam.matrixWorld).reflect(N), up = new THREE.Vector3(0, 1, 0).transformDirection(cam.matrixWorld).reflect(N); v.up.copy(up); v.lookAt(fwd.add(v.position)); v.near = cam.near; v.far = 1500; v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix);
    U.uReflM.value.copy(BIAS).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse); P.setFromNormalAndCoplanarPoint(N, O); U.uPlane.value.set(P.normal.x, P.normal.y, P.normal.z, P.constant);
    // Clip away everything under the road
    P.applyMatrix4(v.matrixWorldInverse); C.set(P.normal.x, P.normal.y, P.normal.z, P.constant + .06); const e = v.projectionMatrix.elements; Q.set((Math.sign(C.x) + e[8]) / e[0], (Math.sign(C.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); C.multiplyScalar(2 / C.dot(Q)); e[2] = C.x; e[6] = C.y; e[10] = C.z + 1; e[14] = C.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    const was = hide.map(o => o.visible); hide.forEach(o => o.visible = false); const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(scene, v); r.setRenderTarget(null); r.shadowMap.autoUpdate = au; hide.forEach((o, i) => o.visible = was[i]); U.uReflOn.value = 1;
  }
}
