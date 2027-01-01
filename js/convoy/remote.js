// A truck that somebody else drives. It is drawn slightly in the past, between two known places, so it moves smoothly. It has no physics of its own.
import { mover } from '../stored.js';
import * as THREE from 'three';
import { clamp, lerp, wrapAngle } from '../util.js';
import { Truck } from '../physics.js';
import { TRUCKS } from '../trucks/index.js';
import { BRAND } from '../trucks/himadri.js';
import { CATALOG, clean, tune } from '../garage/parts.js';
import { buildTrailer } from '../trailers/build.js';
import { TRAILERS, HAUL } from '../trailers/defs.js';
import { GOODS } from '../trailers/cargo.js';
import { M } from '../vehicle.js';
import { SHIRTS } from '../trucks/parts/driver.js';
import { makeFar, setFar } from '../lod.js';
import { FLAG } from './client.js';
const LATE = 160, LAMP = ['lamp', 'red', 'amberL', 'amberR', 'rev', 'fairy', 'sideLamp'];
// Own copies of the shared lamp materials, so that this truck can brake and signal alone
function own(root) { const m = {}; for (const k of LAMP) if (M[k]) m[k] = M[k].clone(); root.traverse(q => { if (q.isMesh) { const k = LAMP.find(k => M[k] && q.material === M[k]); if (k) q.material = m[k]; } }); return m; }
const free = g => g.traverse(q => { if (q.isMesh) q.geometry.dispose(); });
export class Remote {
  constructor(p, scene, world) { this.p = p; this.scene = scene; this.world = world; this.buf = []; this.key = ''; this.fade = 0; this.jit = { n: 0, late: 0, max: 0 }; }
  // Parts are built again only when the driver changed something
  dress() {
    const c = this.p.cfg, T = TRUCKS.find(t => t.id === c.model) ?? TRUCKS[0], k1 = JSON.stringify([c.model, c.opts, c.company, c.mark, c.colour]), k2 = JSON.stringify([c.trailer, c.load]);
    if (k1 !== this.k1) { this.k1 = k1; if (this.rig) { this.scene.remove(this.rig.root); free(this.rig.root); } const o = clean(CATALOG[T.id], T.defaults, c.opts); const was = { ...BRAND }; Object.assign(BRAND, { text: c.company || was.text, mark: c.mark && c.mark !== '\u0950' ? c.mark : '★', colour: /^#[0-9a-f]{6}$/i.test(c.colour ?? '') ? c.colour : was.colour }); const rig = this.rig = T.build(o); rig.brand?.({}); Object.assign(BRAND, was); this.lm = T.id === 'ghatraja' ? own(rig.root) : null; rig.driver?.mats.shirt.color.set(Object.values(SHIRTS)[[...String(this.p.id ?? this.p.name ?? '')].reduce((s, c) => s + c.charCodeAt(0), 0) % 5]); rig.shell && (rig.shell.visible = true); rig.quality(1); this.t = new Truck(this.world, tune(rig.spec, T.id, o)); for (const k of ['v', 'rpm', 'gear', 'yawRate']) Object.defineProperty(this.t, k, { value: 0, writable: true }); this.scene.add(mover(rig.root)); this.k2 = ''; const keep = m => !!m.map || (m.emissiveIntensity ?? 0) > 0 && m.emissive?.getHex() > 0; const odd = []; rig.root.traverse(q => { if (q.isMesh && !q.geometry.attributes.normal) odd.push(q.material); }); makeFar(rig.root, m => keep(m) || odd.includes(m)); }
    if (k2 !== this.k2) { this.k2 = k2; if (this.trailer) { this.scene.remove(this.trailer.root); free(this.trailer.root); } const D = TRAILERS[c.trailer] ?? HAUL; this.trailer = buildTrailer(D.id, D, ['tarp', 'sacks', 'bricks'].includes(c.load) ? c.load : 'tarp'); this.tm = own(this.trailer.root); this.scene.add(mover(this.trailer.root)); this.t.setTrailer(D, null); }
    this.item = this.t.T === HAUL && ['tarp', 'sacks', 'bricks'].includes(c.load) ? null : GOODS[c.item] ?? null;
  }
  push(a, now) { const s = { t: a[1], a: a.slice(2) }, L = this.buf, l = L.at(-1); if (l && s.t <= l.t) return; const late = now - s.t; this.jit.n++; this.jit.max = Math.max(this.jit.max, late); if (late > LATE) this.jit.late++; if (l && Math.hypot(s.a[0] - l.a[0], s.a[2] - l.a[2]) > 40) L.length = 0; L.push(s); if (L.length > 30) L.shift(); }
  // now: time on the server
  update(now, dt, eye, blink) {
    const L = this.buf; if (!L.length) { return; } if (this.key !== this.p.cfg) { this.key = this.p.cfg; this.dress(); } const at = now - LATE; while (L.length > 2 && L[1].t <= at) L.shift(); const A = L[0], B = L[1] ?? null; let a = A.a, P; const t = this.t;
    if (B && at >= A.t) { const T = (B.t - A.t) / 1000, k = clamp((at - A.t) / (B.t - A.t), 0, 1), b = B.a, h = (i, va, vb) => { const k2 = k * k, k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * a[i] + (k3 - 2 * k2 + k) * T * va + (3 * k2 - 2 * k3) * b[i] + (k3 - k2) * T * vb; }; P = a.map((v, i) => [3, 6].includes(i) ? v + wrapAngle(b[i] - v) * k : i === 14 || i === 13 ? (k < .5 ? v : b[i]) : lerp(v, b[i], k)); P[0] = h(0, Math.sin(a[3]) * a[10], Math.sin(b[3]) * b[10]); P[2] = h(2, Math.cos(a[3]) * a[10], Math.cos(b[3]) * b[10]); }
    else { P = [...a]; const e = clamp((at - A.t) / 1000, 0, .35) * (this.p.on === false ? 0 : 1); P[0] += Math.sin(a[3]) * a[10] * e; P[2] += Math.cos(a[3]) * a[10] * e; if (at - A.t > 1500 || this.p.on === false) P[10] = 0; }
    [t.x, t.y, t.z, t.yaw, t.pitch, t.roll, t.tyaw, t.tpitch, t.troll, t.ty, t.v, t.steer] = P; const f = P[14]; t.rpm = P[12]; t.gear = P[13]; t.cabR = P[16] * .5; t.sr = P[16] * .3; t.cabP = 0; t.cargo = P[17]; t.on = !!(f & FLAG.on); t.trailerOn = !!(f & FLAG.trailer); t.lift = f & FLAG.lift ? 1 : 0; t.yawRate = B ? wrapAngle(B.a[3] - A.a[3]) / Math.max(.02, (B.t - A.t) / 1000) : 0;
    for (const w of t.dyn.w) w.ang += t.v / .5 * dt; this.f = f; this.D = Math.hypot(t.x - eye.x, t.z - eye.z); const r = this.rig, X = this.trailer; r.root.position.set(t.x, t.y, t.z); r.root.rotation.set(-t.pitch, t.yaw, t.roll, 'YXZ'); const show = this.D < 1400; r.root.visible = show; X.root.visible = show && (t.trailerOn); if (!show) return this.place();
    setFar(r.root, this.D > 130); const [hx, hz] = t.hitch(); X.root.position.set(hx, t.ty, hz); X.root.rotation.set(-t.tpitch, t.tyaw, t.troll, 'YXZ'); X.legs.position.y = f & FLAG.legs ? -.325 : 0; X.open(0); X.freight(this.item, t.cargo > 1 ? 1 : 0, 0, 0); X.wheels.forEach((w, i) => { w.position.y = .5; w.userData.spin.rotation.x = (t.dyn.w[2 * t.c.axles.length + i]?.ang ?? 0) % 6.2832; });
    const on = blink < .4, hz2 = f & FLAG.hazard, Lb = (hz2 || f & FLAG.left) && on, Rb = (hz2 || f & FLAG.right) && on, low = f & FLAG.low, br = f & FLAG.brake, rv = f & FLAG.rev; for (const m of [this.lm, t.trailerOn && f & FLAG.cable ? this.tm : null]) if (m) { m.amberL.emissiveIntensity = Lb ? 9 : 0; m.amberR.emissiveIntensity = Rb ? 9 : 0; m.red.emissiveIntensity = br ? 8 : low ? 1.6 : .1; m.rev.emissiveIntensity = rv ? 5 : 0; if (m.sideLamp) m.sideLamp.emissiveIntensity = low ? 4 : 0; m.lamp.emissiveIntensity = low ? 9 : 0; m.fairy.emissiveIntensity = low ? 5 : 0; }
    this.lit = { left: !!Lb, right: !!Rb, brake: !!br }; r.lights({ dt, low, high: f & FLAG.high, drl: t.on, left: Lb, right: Rb, hazard: hz2, fog: f & FLAG.fog, rfog: 0, brake: br, rev: rv, tail: low, roof: f & FLAG.roof, side: low, work: f & FLAG.work, cabin: 0, dash: 0 });
    if (this.D < 130) { let tl = null; if (t.trailerOn && r.spec.axles) { const d = wrapAngle(t.tyaw - t.yaw); tl = [Math.sin(d) * .93, 1.62, r.spec.hitch + Math.cos(d) * .93]; } r.animate(t, { wipe: f & FLAG.wipe ? .5 - .5 * Math.cos(now / 300) : 0, wipeDir: 0, wiping: false, gas: P[15], brake: br ? .5 : 0, ind: hz2 ? 0 : f & FLAG.left ? 1 : f & FLAG.right ? -1 : 0, trailer: tl }, dt); } r.view(false, this.D);
    this.place();
  }
  // What the traffic, the driver aids and the sound need to know about this truck
  place() { const t = this.t, q = this.guest ??= { guest: true, kind: { id: 'artic' }, d: {}, hw: 1.28 }, f1 = t.spec.wb + 1.45, m = (f1 - 1.1) / 2, s = Math.sin(t.yaw), c = Math.cos(t.yaw); Object.assign(q, { x: t.x + s * m, y: t.y, z: t.z + c * m, yaw: t.yaw, tyaw: t.tyaw, v: Math.max(0, t.v), a: 0, hl: (f1 + 1.1) / 2, D: this.D, off: this.p.on === false }); const L = -t.T.back + .4; q.boxes = [{ x: q.x, z: q.z, s, c, hl: q.hl, hw: 1.28, v: t.v, y: t.y }]; q.d.tr = null; if (t.trailerOn) { const [hx, hz] = t.hitch(), S = Math.sin(t.tyaw), C = Math.cos(t.tyaw), z = (t.T.back + .4) / 2; q.boxes.push({ x: hx + S * z, z: hz + C * z, s: S, c: C, hl: L / 2, hw: t.T.halfWidth ?? 1.28, v: t.v, y: t.y }); } }
  dispose() { for (const o of [this.rig, this.trailer]) if (o) { this.scene.remove(o.root); free(o.root); } this.rig = this.trailer = null; }
}
