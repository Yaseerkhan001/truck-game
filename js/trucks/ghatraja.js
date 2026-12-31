// The hand-painted Ghat Raja, wrapped in the same interface as every other truck.
import * as THREE from 'three';
import { buildTractor, drawCluster } from '../vehicle.js';
import PHYS from './phys/ghatraja.js';
export const SPEC = {
  id: 'ghatraja', maker: 'Ghat Raja', model: '4x2', name: 'Ghat Raja', about: 'Hand-painted highway truck, 290 hp', wb: 3.7, hitch: .35, mass: 8200, wheelR: .5, gears: [14.2, 11, 8.6, 6.7, 5.2, 4.05, 3.15, 2.45, 1.92, 1.5, 1.18, .93], final: 4.1, tank: 350,
  phys: PHYS, rigid: true,
  // Driver's eye, room to move in, mirrors, side window and cab outline; then the outside camera places
  cabin: { eye: [-.6, 2.54, 3.48], pitch: -.13, fov: 62, room: { x: [-1.02, -.14], y: [2.24, 2.96], z: [3.36, 4.0] }, mirror: [1.56, 2.6, 5.0], mirrors: { '1': [1.56, 2.6, 4.86], '-1': [-1.56, 2.6, 5.0] }, window: { x: 1.25, y: 2.52, z: 4.0, out: .30 }, shell: [5.2, 2.5, 3.5] },
  mounts: { hood: { cab: 1, at: [0, 2.26, 5.34], pitch: -.07 }, roof: { cab: 1, at: [0, 4.95, 3.2], pitch: -.14 }, bumper: { at: [0, .86, 5.44], pitch: -.015 }, fifth: [0, 1.62, 2.40, 0, -.25] },
  camY: 1.8, lampZ: 0, lamps: { low: [.95, .76, 5.35], high: [.95, .76, 5.35] }, circles: [4.1, 2.3, .2], shade: [2.1, 3.1, 7], tyres: [[3.7, -1.03, .75], [3.7, 1.03, .75], [0, -.93, 1.05], [0, .93, 1.05]],
};
export function build() {
  const r = buildTractor(), swayY = r.sway.position.y, I = r.interior, faces = r.faces;
  let inside = false, wasIn = false; const glow = I.glass.material.uniforms;
  return { id: 'ghatraja', ...r, spec: SPEC, faces, opt: {}, set() {}, quality() {}, doors: [],
    // The outer shell is hidden from the driver's seat and shown again when the head is out of the window
    view(inCab, dist = 10, lean = 0) { const seated = inCab && lean < .5; r.shell.visible = !seated; I.group.visible = seated; for (const f of faces) f.face.material = f.ready && (inCab || dist < 8) ? f.mat : f.off; },
    mirrorPass(on) { if (on) wasIn = I.group.visible; r.mirG.visible = !on; I.group.visible = !on && wasIn; r.shell.visible = on || !wasIn; }, reflectPass(on) { if (on) { inside = I.group.visible; I.group.visible = false; r.shell.visible = true; } else if (inside) { r.shell.visible = false; I.group.visible = true; } }, lights() {},
    interior: Object.assign(I, { rain: I.glass, draw(t, L) { drawCluster(I.cluster, t, { left: L.left, right: L.right, head: L.low, high: L.high }); } }),
    animate(t, c) { r.sway.rotation.set(-t.cabP, 0, t.cabR); r.sway.position.y = swayY + t.cabH; r.wheels.forEach(w => { const i = w.userData.steer ? 0 : 1, l = w.position.x > 0 ? 1 : 0, q = t.dyn.w[2 * i + l]; w.rotation.y = i ? 0 : q.dl ?? 0; w.position.y = .5 + t.travel[i][l]; w.userData.spin.rotation.x = q.ang % 6.2832; }); I.wipers.forEach(w => w.rotation.z = 1.35 - c.wipe * 2.3); glow.uWipe.value = 1 - c.wipe; glow.uDir.value = -c.wipeDir; glow.uSpeed.value = Math.min(1, t.kmh / 80); if (c.light) glow.uLight.value.copy(c.light); I.wheel.rotation.z = -t.steer * SPEC.phys.steer.ratio; } };
}
