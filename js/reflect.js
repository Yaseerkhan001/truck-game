// Planar reflection of the truck, traffic, buildings and lamps in the wet road.
import * as THREE from 'three';
import { U } from './util.js';
const P = new THREE.Plane(), N = new THREE.Vector3(), O = new THREE.Vector3(), V = new THREE.Vector3(), L = new THREE.Vector3(), F = new THREE.Vector3(), UP = new THREE.Vector3(), Q = new THREE.Vector4(), C = new THREE.Vector4(), BIAS = new THREE.Matrix4().set(.5, 0, 0, .5, 0, .5, 0, .5, 0, 0, .5, .5, 0, 0, 0, 1);
export class RoadReflection {
  constructor() { this.rt = new THREE.WebGLRenderTarget(512, 288, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.cam = new THREE.PerspectiveCamera(); U.tRefl.value = this.rt.texture; this.ease = 1; this.every = 1; this.age = 99; this.was = []; this.seen = new Float64Array(20); this.count = this.reused = 0; }
  setSize(w, h, q) { this.full = [w, h, q]; const k = (q > 1 ? .6 : .42) * this.ease, a = Math.max(2, w * k | 0), b = Math.max(2, h * k | 0); if (a !== this.rt.width || b !== this.rt.height) { this.rt.setSize(a, b); this.age = 99; } }
  // k: share of the usual size, every: pictures that may pass before a new one while driving. Both only for a while, when the graphics chip has too much to do
  lower(k, every) { this.every = every; if (k !== this.ease) { this.ease = k; if (this.full) this.setSize(...this.full); } }
  // The picture is kept together with the view it was made for, so it stays in the right place on the road. It is used again while camera and truck stand (nearly) still and nothing moves around them
  still(cam, body, busy) {
    const e = cam.matrixWorld.elements, p = cam.projectionMatrix.elements, S = this.seen; this.age++; let d = 0, a = 0; for (let i = 0; i < 3; i++) d = Math.max(d, Math.abs(e[12 + i] - S[12 + i]), Math.abs(body[i] - S[16 + i])); for (let i = 0; i < 11; i++) a = Math.max(a, Math.abs(e[i] - S[i])); const zoom = p[5] !== S[15] || p[0] !== S[11]; if (this.age < (busy ? this.every : Math.max(3, this.every)) && !zoom && (d < .012 && a < .0012 || this.every > 1 && d < .6 && a < .02)) return true;
    for (let i = 0; i < 11; i++) S[i] = e[i]; for (let i = 0; i < 3; i++) { S[12 + i] = e[12 + i]; S[16 + i] = body[i]; } S[15] = p[5]; S[11] = p[0]; this.age = 0; return false;
  }
  // point and normal describe the road surface under the truck
  render(r, scene, cam, point, normal, hide) {
    N.copy(normal); O.copy(point); cam.updateMatrixWorld(); const cp = V.setFromMatrixPosition(cam.matrixWorld); if (L.subVectors(cp, O).dot(N) < .05) { U.uReflOn.value = 0; this.age = 99; return; }
    const v = this.cam; v.position.copy(cp).addScaledVector(N, -2 * L.dot(N)); F.set(0, 0, -1).transformDirection(cam.matrixWorld).reflect(N); UP.set(0, 1, 0).transformDirection(cam.matrixWorld).reflect(N); v.up.copy(UP); v.lookAt(F.add(v.position)); v.near = cam.near; v.far = 1500; v.updateMatrixWorld(); v.projectionMatrix.copy(cam.projectionMatrix);
    U.uReflM.value.copy(BIAS).multiply(v.projectionMatrix).multiply(v.matrixWorldInverse); P.setFromNormalAndCoplanarPoint(N, O); U.uPlane.value.set(P.normal.x, P.normal.y, P.normal.z, P.constant);
    // Clip away everything under the road
    P.applyMatrix4(v.matrixWorldInverse); C.set(P.normal.x, P.normal.y, P.normal.z, P.constant + .06); const e = v.projectionMatrix.elements; Q.set((Math.sign(C.x) + e[8]) / e[0], (Math.sign(C.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]); C.multiplyScalar(2 / C.dot(Q)); e[2] = C.x; e[6] = C.y; e[10] = C.z + 1; e[14] = C.w; v.projectionMatrixInverse.copy(v.projectionMatrix).invert();
    const was = this.was; for (let i = 0; i < hide.length; i++) { was[i] = hide[i].visible; hide[i].visible = false; } const au = r.shadowMap.autoUpdate; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.rt); r.clear(); r.render(scene, v); r.setRenderTarget(null); r.shadowMap.autoUpdate = au; for (let i = hide.length - 1; i >= 0; i--) hide[i].visible = was[i]; U.uReflOn.value = 1; this.count++;
  }
}
