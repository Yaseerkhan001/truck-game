// Assembles one truck from its spec and options. Each option slot is its own group, so changing it swaps that part only.
import * as THREE from 'three';
import { Batch, lathe, cyl } from '../../geom.js';
import { canvasTex, clamp, damp, lerp } from '../../util.js';
import { V3, rb, tube, sweep, rectSec, steps, grid, plate, roundRect, crease } from './shape.js';
import { truckMaterials, glow } from './materials.js';
import { makeWheels, TYRE } from './wheels.js';
import { buildChassis, CHASSIS, track } from './chassis.js';
import * as H from '../himadri.js';
import { Caster } from '../../lod.js';
import { buildInterior, buildDoorCard } from './interior.js';
import { glassGeo } from '../../camera/mirrors.js';
const X = Math.PI / 2, PI = Math.PI;

export const DEFAULTS = { chassis: '4x2', paint: 'kaveri', interior: 'tan', rims: 'forged', grille: 'peaks', tank: 'twin', skirts: 'open', stacks: 'low', bar: 'none', roofbar: 'none', accessory: 'none', plate: '', drive: 'rhd', mirrors: 'glass', visor: 'dark', horns: 'none', decal: 'none', flaps: 'black' };

function rearEnd(ch, m, lm, D) { // light clusters, plate, rear cross member
  const b = new Batch(), z = ch.spec.tail; b.add(rb(.80, .2, .07, .012), m.frame, 0, .86, z).add(rb(1.9, .05, .06, .01), m.frame, 0, .80, z - .01); const lens = new Batch();
  for (const s of [-1, 1]) { const ind = s > 0 ? lm.indL : lm.indR, x = s * .74; b.add(rb(.44, .16, .07, .025, 3), m.plastic, x, .80, z - .045).add(rb(.415, .135, .004, .018), m.gloss, x, .80, z - .083); const c = (dx, w, mat, h = .10, dy = 0) => b.add(rb(w, h, .012, .006), mat, x + s * dx, .80 + dy, z - .088); c(.17, .055, ind); c(.075, .09, lm.stop, .055, -.022); c(.075, .09, lm.tail, .032, .034); c(-.025, .07, lm.tail, .10); c(-.105, .06, lm.rfog); c(-.172, .05, lm.rev); for (let i = 0; i < 12; i++) D.add(rb(.004, .10, .004, .001, 1), m.gloss, x + (i - 5.5) * .034, .80, z - .096); b.add(rb(.05, .05, .01, .004), lm.tail, s * .94, .86, z - .05); }
  b.add(rb(.42, .13, .012, .006), m.black, 0, .68, z - .05).add(cyl(.025, .1, 14), m.steel, 0, .80, z - .05, X); return b;
}
function skirts(style, ch, m) { const b = new Batch(); if (style !== 'full') return b; const z0 = ch.rr - .02, z1 = ch.fr - .02; for (const s of [-1, 1]) { const f = (u, v) => { const y = lerp(.30, 1.10, v); return [s * (1.232 - .018 * (1 - v) ** 2 - .03 * Math.max(0, (v - .9) / .1) ** 2), y, lerp(z1, z0, u)]; }; b.add(grid(s > 0 ? steps(8) : steps(8, 1, 0), steps(12), f), m.paint).add(grid(s > 0 ? steps(8, 1, 0) : steps(8), steps(12), f), m.plastic); b.add(tube([V3(...f(0, 0)), V3(...f(.5, 0)), V3(...f(1, 0))], .014), m.rubber).add(rb(.12, .05, z1 - z0, .012), m.plastic, s * 1.17, 1.10, (z0 + z1) / 2); for (const u of [.33, .66]) b.add(rb(.006, .78, .008, .002, 1), m.hole, s * 1.231, .7, lerp(z1, z0, u)); } return b; }
function coil(turns, r, wire) { const p = []; for (let i = 0; i <= turns * 10; i++) { const t = i / (turns * 10), a = i / 10 * 2 * PI, k = Math.min(1, t * 9, (1 - t) * 9); p.push(V3(Math.cos(a) * r * k, Math.sin(a) * r * k, t)); } return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p), turns * 12, wire, 6); }

export function buildRig(options = {}) {
  const opt = { ...DEFAULTS, ...options }, m = truckMaterials(opt), lm = H.lampMaterials(), W = makeWheels(m), ch = { spec: CHASSIS[opt.chassis] }, S = H.SPEC;
  const root = new THREE.Group(), sprung = new THREE.Group(), sway = new THREE.Group(), cab = new THREE.Group(), shell = new THREE.Group(), detail = new THREE.Group(), cabDetail = new THREE.Group(); root.add(sprung); root.userData.keep = true; let dz = 0, wheels = [];
  const slots = {}, slot = (name, parent, batch, o) => { const g = slots[name] ??= new THREE.Group(); clear(g); (batch.map ? batch.build(g, o) : batch) && (g.parent !== parent && parent.add(g)); return g; }, clear = g => { g.traverse(q => { if (!q.isMesh) return; q.geometry.dispose(); if (q.material.userData.temp) { q.material.alphaMap?.dispose(); q.material.dispose(); } }); g.clear(); };

  // Chassis: everything that depends on the axle layout
  const chassisG = new THREE.Group(), axleG = new THREE.Group(); sprung.add(chassisG, detail); root.add(axleG); let cs = null;
  function setChassis(key) {
    ch.spec = CHASSIS[key]; clear(chassisG); clear(axleG); clear(detail); const D = new Batch(); cs = buildChassis(ch.spec, m, opt, D, opt.stacks); dz = cs.dz; m.R.uDz.value = dz; cs.root.build(chassisG); cs.guards.build(chassisG); chassisG.add(cs.fifth, cs.propG); if (cs.propG.userData.second) chassisG.add(cs.propG.userData.second);
    rearEnd(ch, m, lm, D).build(chassisG); slot('tank', sprung, cs.tanks); slot('skirts', sprung, skirts(opt.skirts, { ...cs, spec: ch.spec }, m)); D.build(detail, { cast: false }); wheels = [];
    for (const a of cs.axles) { axleG.add(a); chassisG.add(a.userData.fixed); a.userData.travel = 0; for (const s of [-1, 1]) { const w = W.make(!!a.spec.dual, !!a.spec.drive, s, opt.rims); w.position.x = s * track(a.spec); w.userData.steer = !!(a.spec.steer || a.spec.turns); w.userData.axle = a; w.userData.side = s; a.add(w); wheels.push(w); } }
    sprung.position.set(0, 1, ch.spec.wb * .5); for (const g of [chassisG, detail, slots.tank, slots.skirts]) g.position.set(0, -1, -ch.spec.wb * .5); sway.position.set(0, S.pivot[1] - 1, ch.spec.wb * .5); api.spec = specFor();
    if (api.hoses) api.hoses.position.set(0, -1, -ch.spec.wb * .5);
  }
  function specFor(o) { const c = CHASSIS[o?.chassis] ?? ch.spec; return { ...S, ...c, wheelR: S.wheelR, dz, name: `${S.maker} ${S.model}`, hitch: c.hitch, lamps: S.lamps, tyres: c.axles.flatMap(a => [-1, 1].map(s => [a.z, s * track(a), a.dual ? 1.05 : .75, a.lift])), circles: [c.wb + .45, c.wb * .5, .2], ...seats(), shade: [(c.wb + 1.46 + c.tail) / 2, 2.9, c.wb + 1.46 - c.tail + .3], lampZ: dz }; }

  const side = () => opt.drive === 'lhd' ? 1 : -1; // side the driver sits on
  // Seat, eye and camera places for this chassis and steering side
  function seats() { const d = side(), C = S.cabin, M = S.mounts, x = C.room.x; const at = s => opt.mirrors === 'digital' ? [s * 1.03, 2.44, 4.67] : H.MIRROR.at(s, s === d); return { cabin: { ...C, mirrors: { '1': at(1), '-1': at(-1) }, eye: [-d * C.eye[0], C.eye[1], C.eye[2]], room: { ...C.room, x: d < 0 ? x : [-x[1], -x[0]] } }, mounts: { ...M, bumper: { ...M.bumper, at: [M.bumper.at[0], M.bumper.at[1], M.bumper.at[2] + dz] }, fifth: [M.fifth[0], M.fifth[1], M.fifth[2] + dz, M.fifth[3], M.fifth[4]] } }; }

  // Cab
  sprung.add(sway); sway.add(cab); cab.position.set(0, -S.pivot[1], -S.pivot[2]); cab.add(shell); const Dc = new Batch(), body = H.buildCab(m, lm, opt, Dc);  const lamps = H.buildLamps(m, lm, Dc); lamps.solid.build(shell); lamps.lens.build(shell, { cast: false }); H.doorSeal(m, 1).build(shell); H.doorSeal(m, -1).build(shell); body.body.build(shell); Dc.build(cabDetail, { cast: false }); shell.add(cabDetail);
  const grilleS = s => slot('grille', shell, H.buildGrille(s, m)), barS = s => slot('bar', shell, H.buildBar(s, m, lm)), roofS = s => slot('roofbar', shell, H.buildRoofBar(s, m, lm)), stackS = s => slot('stacks', shell, s === 'stack' ? H.buildStacks(m) : new Batch()); const visorS = s => slot('visor', shell, s === 'none' ? new Batch() : H.buildVisor(m, lm, s === 'paint' ? m.paint : m.dark)), hornS = s => slot('horns', shell, H.buildHorns(s, m)), signS = () => slot('decal', shell, H.buildSign(opt.decal, m, opt.mark)); visorS(opt.visor); hornS(opt.horns); signS(); grilleS(opt.grille); barS(opt.bar); roofS(opt.roofbar); stackS(opt.stacks);
  const doors = [-1, 1].map(s => { const g = new THREE.Group(), inner = new THREE.Group(), pv = [s * 1.17, 0, 4.78]; g.position.set(...pv); inner.position.set(-pv[0], 0, -pv[2]); g.add(inner); H.buildDoor(s, m, lm, Dc).build(inner); buildDoorCard(s, m, lm, H).build(inner); cab.add(g); g.userData = { s, open: 0, want: 0 }; return g; });
  const high = (g, y) => { g.traverse(q => { if (q.isMesh) { q.geometry.translate(0, y, 0); q.position.y -= y; } }); return g; }; // keeps road dust off parts drawn near their own origin
  const wipeG = new THREE.Group(); shell.add(wipeG); const wipers = [-.62, .34].map(x => { const p = new THREE.Group(), q = high(H.buildWiper(m).build(), 2); p.position.set(x, 2.075, H.skin.front(x, 2.075) + .012); p.rotation.set(-.242, 0, 0); p.rotation.order = 'YXZ'; p.rotation.y = x * .10; p.add(q); wipeG.add(p); return q; }), panes = doors.map(g => g.children[0].children.find(q => q.material === m.glass));
  // Mirrors: two glasses on each side, two small ones on the passenger side. Each glass turns on its own pivot; the mirror manager gives it its live picture
  const mirG = new THREE.Group(), screenG = new THREE.Group(), faces = []; cab.add(mirG, screenG);
  function fitMirrors() {
    clear(mirG); clear(screenG); faces.length = 0; const d = side(), eye = V3(-d * S.cabin.eye[0], S.cabin.eye[1], S.cabin.eye[2]), M = H.MIRROR, glass = (g, key, s, q, more) => { const pv = new THREE.Group(), f = new THREE.Mesh(glassGeo(q.w, q.h, q.R), m.mirror); pv.position.set(0, q.y ?? 0, q.z); pv.add(f); g.add(pv); faces.push({ key, side: s, wide: q.wide ?? 0, pivot: pv, face: f, w: q.w, h: q.h, R: q.R, out: q.out, weight: 1, off: m.mirror, ...more }); };
    for (const s of [-1, 1]) {
      const k = s > 0 ? 'L' : 'R'; if (opt.mirrors === 'digital') {
        H.buildPod(s, m).build(mirG); const h = new THREE.Group(), at = V3(s * 1.03, 2.44, 4.67), to = eye.clone().sub(at); h.position.copy(at); h.rotation.set(-Math.atan2(to.y, Math.hypot(to.x, to.z)), Math.atan2(to.x, to.z), 0, 'YXZ'); new Batch().add(rb(.182, .392, .024, .012, 3), m.piano, 0, 0, -.014).add(cyl(.013, .10, 12), m.plastic, 0, -.11, -.06, X).build(h, { cast: false }); screenG.add(h);
        for (const [key, w, ht, y, fov, out, wide] of [[k, .164, .246, .062, 36, [.14, .13], 0], [k + 'W', .164, .108, -.126, 52, [.50, .30], 1]]) { const pv = new THREE.Group(), f = new THREE.Mesh(new THREE.PlaneGeometry(w, ht), m.piano); pv.position.set(...H.POD(s, wide)); mirG.add(pv); f.position.set(0, y, .0005); h.add(f); faces.push({ key, side: s, wide, pivot: pv, face: f, screen: f, w, h: ht, lens: 1, fov, out, weight: 1, off: m.piano }); }
      } else { const turn = M.turn[s === d ? 0 : 1], g = new THREE.Group(); g.position.set(...M.at(s, s === d)); g.rotation.y = s * turn; high(H.buildMirror(s, m).build(g), 2.4); mirG.add(g); H.mirrorArms(s, m, turn, s === d).build(mirG); glass(g, k, s, M.main); glass(g, k + 'W', s, M.wide); }
    }
    for (const q of H.SPOTS) { const p = -d, at = V3(p * q.at[0], q.at[1], q.at[2]), to = [p * q.to[0], q.to[1], q.to[2]], n = eye.clone().sub(at).normalize().add(V3(...to).sub(at).normalize()).normalize(), g = new THREE.Group(); g.position.copy(at); g.rotation.set(Math.asin(n.y), Math.atan2(-n.x, -n.z), 0, 'YXZ'); high(H.buildSpot(q, m).build(g), 2.6); mirG.add(g); H.spotArm(q, p, m, at).build(mirG); glass(g, q.key, p, q, { at: to, extra: 1, weight: .7 }); }
  }
  const interior = buildInterior(m, lm, H, opt); cab.add(interior.group); for (const q of interior.controls) if (q.in != null) q.o = doors[q.in].children[0]; const base = {}, leanW = {}, putW = s => { const a = Math.max(base[s] ?? 0, leanW[s] ?? 0), p = panes[s < 0 ? 0 : 1]; if (p && p.userData.down !== a) { p.userData.down = a; p.position.set(s * .02 * a, -.95 * a, 0); } }; const setSide = () => { const d = side(); interior.setSide(d); wipeG.scale.x = -d; fitMirrors(); };
  // Coiled air and electric lines from the cab to the trailer
  const hoses = new THREE.Group(); sprung.add(hoses); const lines = [[m.red, -.22, .009], [m.yellow, -.07, .009], [m.black, .08, .008], [m.green, .22, .007]].map(([mat, x, w]) => { const g = new THREE.Mesh(coil(13, .038, w), mat); g.castShadow = true; g.userData.x = x; hoses.add(g); return g; }); { const b = new Batch(); b.add(rb(.62, .14, .05, .015), m.frame, 0, 1.62, 0); for (const l of lines) b.add(cyl(.022, .05, 14), m.alu, l.userData.x, 1.62, -.04, X).add(rb(.05, .05, .02, .008), l.material, l.userData.x, 1.62, -.03); b.build(hoses); }

  const api = {
    id: S.id, opt, m, lm, root, sprung, sway, cab, shell, interior, doors, wipers, faces, hoses, slots, specFor, get wheels() { return wheels; }, get axles() { return cs.axles; }, spec: null, seat: { h: 0, z: 0, wh: 0, ws: 0 }, st: { gas: 0, brake: 0, clutch: 0, gearX: 0, gearY: 0, park: 1, wipe: 0, fold: 0, cabin: 0, dash: 0, look: 0 },
    brand(o) { Object.assign(H.BRAND, o); H.signMat(m); },
    set(name, v) { opt[name] = v; if (name === 'chassis' || name === 'tank') setChassis(opt.chassis); else if (name === 'drive') { setSide(); api.spec = specFor(); } else if (name === 'mirrors') { fitMirrors(); api.spec = specFor(); } else if (['paint', 'interior', 'hex', 'hex2', 'finish', 'design', 'curtain', 'amb'].includes(name)) m.userSet(opt); else if (name === 'visor') visorS(v); else if (name === 'horns') hornS(v); else if (name === 'decal' || name === 'mark') signS(); else if (name === 'flaps') setChassis(opt.chassis); else if (name === 'accessory') interior.setAcc(v); else if (name === 'plate') { opt.plate = v; H.setPlate(body.np, v); } else if (name === 'rims') wheels.forEach(w => w.userData.set(v)); else if (name === 'grille') grilleS(v); else if (name === 'bar') barS(v); else if (name === 'roofbar') roofS(v); else if (name === 'stacks') { stackS(v); setChassis(opt.chassis); } else if (name === 'skirts') slot('skirts', sprung, skirts(v, { ...cs, spec: ch.spec }, m)).position.set(0, -1, -ch.spec.wb * .5); },
    quality(q) { detail.visible = cabDetail.visible = q > 0; api.lod = q; }, // small bolts and ribs go first
    view(inCab, dist = 10) { interior.first(inCab); for (const f of faces) f.face.material = f.ready && (inCab || dist < 8) ? f.mat : f.off; const sh = inCab && api.lod > 1; if (sh !== api.inSh) { api.inSh = sh; interior.group.traverse(q => { if (q.isMesh) q.castShadow = sh && !q.material.transparent; }); } const near = api.lod > 0 && (inCab || dist < 26); detail.visible = near && !inCab; cabDetail.visible = near; interior.group.visible = screenG.visible = inCab || (api.lod > 0 && dist < 40); shell.visible = true; },
    mirrorPass(on, level = 3) { if (on) { api.wasMir = interior.group.visible; api.wasDet = [detail.visible, cabDetail.visible]; if (level < 3) detail.visible = cabDetail.visible = false; } else [detail.visible, cabDetail.visible] = api.wasDet; mirG.visible = !on; interior.group.visible = screenG.visible = !on && api.wasMir; },
    // Side window glass: 0 closed, 1 fully down inside the door
    window(s, a) { leanW[s] = a; putW(s); }, glass(s, a) { base[s] = a; putW(s); }, reflectPass(on) { api.wasIn ??= false; if (on) { api.wasIn = interior.group.visible; interior.group.visible = false; detail.visible = false; } else interior.group.visible = api.wasIn; },
    // L: brightness of every lamp circuit, set by the game
    wear(d) { const u = d.use === d.p, R = m.R, g = d.use.glass; R.uDirt.value = .05 + .6 * d.dirt; const k = u ? 1 : 0, q = d.mark; R.uHurt.value.set(q.fl * k, q.fr * k, q.l * k, q.r * k); H.LAMPOUT.value.set(d.lampOut(true) ? 0 : 1, d.lampOut(false) ? 0 : 1); R.uCrack.value = g > .25 ? (g - .25) / .75 : 0; },
    lights(L) { const v = { low: L.low ? 14 : 0, high: L.high ? 18 : 0, drl: L.drl ? (L.low ? 1.6 : 5) : L.low ? 1.2 : 0, indL: L.left ? 8 : 0, indR: L.right ? 8 : 0, fog: L.fog ? 8 : 0, rfog: L.rfog ? 8 : 0, roof: L.roof ? 5 : 0, side: L.side ? 3.4 : 0, tail: L.tail ? 1.7 : .06, stop: L.brake ? 9 : .05, rev: L.rev ? 6 : 0, cabin: L.cabin ? 2.2 : 0, work: L.work ? 14 : 0 }; for (const k in v) lm[k].emissiveIntensity = damp(lm[k].emissiveIntensity, v[k], 30, L.dt ?? 1); api.st.cabin = damp(api.st.cabin, L.cabin ? 1 : 0, 6, L.dt ?? 1); m.R.uCabin.value = api.st.cabin * 1.0; m.R.uDash.value = L.dash; interior.dim(L.dash, L); },
    // Everything that moves. t: vehicle state, c: controls and camera context
    animate(t, c, dt) {
      const st = api.st, wb = ch.spec.wb, sp = api.spec; m.R.uUp.value.set(0, 1, 0).applyQuaternion(root.quaternion); sprung.rotation.set(-(t.sp ?? 0), 0, t.sr ?? 0, 'YXZ'); sprung.position.y = 1 + (t.sh ?? 0); sway.rotation.set(-t.cabP, 0, t.cabR); sway.position.y = S.pivot[1] - 1 + (t.cabH ?? 0);
      const turn = Math.tan(t.steer), rad = Math.abs(turn) > 1e-4 ? wb / turn : 1e9; // one turning centre for every steered wheel
      cs.axles.forEach((a, i) => { const lift = a.spec.lift ? (t.lift ?? 0) * .115 : 0, tr = t.travel?.[i] ?? [0, 0]; a.position.y = TYRE.loaded + (tr[0] + tr[1]) / 2 + lift; a.rotation.z = Math.atan2(tr[1] - tr[0], 2.0); const up = sprung.position.y - 1 - (a.position.y - TYRE.loaded); a.userData.bellows?.forEach(b => b.scale.y = clamp((1.42 + up / .19), .62, 1.9)); });
      for (const w of wheels) { const u = w.userData, a = u.axle; w.rotation.y = u.steer ? Math.atan(a.spec.z / (rad - w.position.x)) * (a.spec.lift ? 1 - t.lift : 1) : 0; const q = t.dyn.w[2 * cs.axles.indexOf(a) + (w.position.x > 0 ? 1 : 0)]; u.ang = q ? q.ang % (2 * PI) : 0; u.spin.rotation.x = u.dir * u.ang; } cs.propS.rotation.z = (st.prop = ((st.prop ?? 0) + t.dyn.dw[0].om * S.final * dt) % (2 * PI));
      doors.forEach(d => { const q = d.userData; q.open = damp(q.open, q.want, 3.2, dt); d.rotation.y = q.s * -1.15 * q.open; }); 
      wipers.forEach(w => w.rotation.z = -1.42 + c.wipe * 1.95);
      root.updateMatrixWorld(true); m.R.uCab.value.copy(cab.matrixWorld).invert(); interior.animate(t, c, dt, st, api.seat);
      // hoses reach for the trailer headboard
      const hz = -.02 - 0, by = 1.62, bz = 2.88 + dz, L = c.trailer; hoses.visible = !!L; if (L) lines.forEach(l => { const A = V3(l.userData.x, by, bz - .06), B = V3(...L).add(V3(l.userData.x * 1.3, 0, 0)); l.position.copy(A); l.lookAt(l.parent.localToWorld(B.clone())); l.scale.set(1, 1, A.distanceTo(B)); }); hoses.children.at(-1); hoses.children.forEach(q => { if (!lines.includes(q)) q.position.z = bz; });
    },
  };
  H.signMat?.(m); setSide(); setChassis(opt.chassis); hoses.position.set(0, -1, -ch.spec.wb * .5); api.quality(2); const casters = [new Caster(chassisG), new Caster(shell), new Caster(interior.group), new Caster(slots.tank), new Caster(slots.skirts), ...doors.map(d => new Caster(d))], put = api.set; api.set = (k, v) => { put.call(api, k, v); for (const c of casters) c.stale = true; }; return api;
}
