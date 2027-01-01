// Reversing help: camera picture, guide lines, trailer angle picture and distance sensors. Each part has its own switch.
// The lines come from the real wheelbase, steering angle and trailer angle, stepped backwards with the same geometry the truck follows.
import * as THREE from 'three';
import { clamp, wrapAngle } from '../util.js';

export const LINES = 2; // drawing layer that only the reversing and overhead cameras see
const N = 32;
const COL = { path: [1, .78, .12], still: [.85, .9, .95], near: [1, .12, .06], mid: [1, .72, .05], far: [.15, .85, .3] };

// Path of the outer corners for the steering angle held now. dir: -1 backwards, 1 forwards. Returns [left x, z, right x, z] per step
export function trace(t, dir, steps = N, len = 8, out = []) {
  const L = t.spec.wb, h = t.spec.hitch, on = t.trailerOn, D2 = t.T.len, BACK = -t.T.back - .05, HALF = dir < 0 && on ? t.T.halfWidth : 1.25, ds = dir * len / steps, k = Math.tan(t.steer) / L; let x = t.x, z = t.z, p = t.yaw, q = t.tyaw; out.length = 0; const tail = (t.spec.tail ?? -1.1) - .08, nose = L + 1.46;
  for (let i = 0; i <= steps; i++) {
    const s = Math.sin(p), c = Math.cos(p); if (dir < 0 && on) { const S = Math.sin(q), C = Math.cos(q), bx = x + s * h - S * BACK, bz = z + c * h - C * BACK; out.push([bx + C * HALF, bz - S * HALF, bx - C * HALF, bz + S * HALF]); } else { const f = dir < 0 ? tail : nose, bx = x + s * f, bz = z + c * f; out.push([bx + c * HALF, bz - s * HALF, bx - c * HALF, bz + s * HALF]); }
    if (on) { q += ds * (Math.sin(p - q) + h * k * Math.cos(p - q)) / D2; if (Math.abs(wrapAngle(p - q)) > 1.4) break; } const m = p + ds * k / 2; x += Math.sin(m) * ds; z += Math.cos(m) * ds; p += ds * k;
  }
  return out;
}

export class ParkAssist {
  // o: { scene, renderer, cams, truck, world, prefs, uH, canvas, beep(n) }
  constructor(o) {
    Object.assign(this, o); this.rt = null; this.cam = new THREE.PerspectiveCamera(); this.cam.layers.enable(LINES); this.active = false; this.hold = 0; this.t = 0; this.bt = 0; this.dist = { rear: [9, 9, 9, 9], left: 9, right: 9, front: 9 }; this.frame = 0; this.path = []; this.still = []; this.want = null;
    const V = (N + 1) * 2 * 8 + 80, g = this.g = new THREE.BufferGeometry(); this.p = new Float32Array(V * 3); this.c = new Float32Array(V * 3); this.idx = new Uint16Array(V * 3); g.setAttribute('position', new THREE.BufferAttribute(this.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('color', new THREE.BufferAttribute(this.c, 3).setUsage(THREE.DynamicDrawUsage)); g.setIndex(new THREE.BufferAttribute(this.idx, 1).setUsage(THREE.DynamicDrawUsage));
    this.lines = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .92, depthTest: false, depthWrite: false, side: 2, fog: false, toneMapped: false })); this.lines.frustumCulled = false; this.lines.renderOrder = 30; this.lines.layers.set(LINES); this.lines.visible = false; this.scene.add(this.lines);
  }
  // Distance from a point to the first solid thing along a direction, up to L metres
  sense(x, z, dx, dz, L, y) {
    const w = this.world; let m = L; const hit = (bx, bz, c, s, hw, hd) => { const ex = x - bx, ez = z - bz, px = ex * c - ez * s, pz = ex * s + ez * c, vx = dx * c - dz * s, vz = dx * s + dz * c; let a = 0, b = m; for (const [p, v, h] of [[px, vx, hw], [pz, vz, hd]]) { if (Math.abs(v) < 1e-6) { if (Math.abs(p) > h) return; continue; } const u = (-h - p) / v, q = (h - p) / v; a = Math.max(a, Math.min(u, q)); b = Math.min(b, Math.max(u, q)); } if (a <= b) m = Math.min(m, a); };
    for (const o of this.cams.collide.gather(x, z, x + dx * L, z + dz * L)) { if (o.box) { const b = o.box; if ((b.y0 ?? -99) < y + 1 && (b.y1 ?? 99) > y + .3) hit(b.x, b.z, b.c, b.s, b.hw, b.hd); } else if (o.r != null && !o.crown) { const ex = o.x - x, ez = o.z - z, a = ex * dx + ez * dz, d2 = ex * ex + ez * ez - a * a; if (a > 0 && d2 < (o.r + .12) ** 2) m = Math.min(m, Math.max(0, a - o.r)); } }
    for (const q of w.traffic?.list ?? []) if (q.x != null && Math.abs(q.x - x) < L + 7 && Math.abs(q.z - z) < L + 7) hit(q.x, q.z, Math.cos(q.yaw), Math.sin(q.yaw), q.d.wid / 2, q.d.len / 2);
    for (let a = 0; a < m; a += .25) { const px = x + dx * a, pz = z + dz * a, n = w.path.nearest(px, pz, 10); if (n && Math.abs(n.d) > 5.8 && Math.abs(n.d) < 6.6 && w.road.railAt(n.s, Math.sign(n.d))) { m = a; break; } }
    return m;
  }
  sensors() {
    const t = this.truck, on = t.trailerOn, [hx, hz] = t.hitch(), yaw = on ? t.tyaw : t.yaw, s = Math.sin(yaw), c = Math.cos(yaw), ox = on ? hx : t.x, oz = on ? hz : t.z, b = on ? t.T.back + .05 : (t.spec.tail ?? -1.1) - .1, y = on ? t.ty : t.y, at = (f, l) => [ox + s * f + c * l, oz + c * f - s * l], D = this.dist; [1.1, .4, -.4, -1.1].forEach((l, i) => { const [x, z] = at(b, l), a = l * .14, dx = -s + c * a, dz = -c - s * a, k = Math.hypot(dx, dz); D.rear[i] = this.sense(x, z, dx / k, dz / k, 6, y); });
    const side = q => Math.min(...(on ? [b + .4, b * .7, b * .36] : [b + .3, t.spec.wb * .5]).map(f => { const [x, z] = at(f, q * ((on ? t.T.halfWidth : 1.25) + .02)); return this.sense(x, z, q * c, -q * s, 2.5, y); })); D.left = side(1); D.right = side(-1); const S = Math.sin(t.yaw), C = Math.cos(t.yaw), n = t.spec.wb + 1.5; D.front = Math.min(...[-.9, 0, .9].map(l => this.sense(t.x + S * n + C * l, t.z + C * n - S * l, S, C, 4, t.y)));
  }
  build(dir) {
    let v = 0, k = 0; const P = this.p, C = this.c, I = this.idx, W = this.world, quad = (a, b, c, d, col) => { for (const q of [a, b, c, d]) { P[v * 3] = q[0]; P[v * 3 + 1] = q[1]; P[v * 3 + 2] = q[2]; C.set(col, v * 3); v++; } I.set([v - 4, v - 3, v - 2, v - 3, v - 1, v - 2], k); k += 6; }, G = (x, z) => [x, W.ground(x, z) + .05, z];
    const ribbon = (pts, side, col, w) => { let last = null; for (let i = 0; i < pts.length; i++) { const p = pts[i], q = pts[Math.min(i + 1, pts.length - 1)], r = pts[Math.max(i - 1, 0)], o = side * 2, x = p[o], z = p[o + 1]; let nx = q[o + 1] - r[o + 1], nz = -(q[o] - r[o]); const l = Math.hypot(nx, nz) || 1; nx *= w / l; nz *= w / l; const a = G(x - nx, z - nz), b = G(x + nx, z + nz); if (last && v < this.p.length / 3 - 8) quad(last[0], last[1], a, b, col); last = [a, b]; } };
    const bar = (pts, i, col) => { const p = pts[Math.min(i, pts.length - 1)], q = pts[Math.min(i, pts.length - 1) - 1] ?? pts[1]; if (!q) return; const fx = p[0] - q[0], fz = p[1] - q[1], l = Math.hypot(fx, fz) || 1, ux = fx / l * .09, uz = fz / l * .09; quad(G(p[0] - ux, p[1] - uz), G(p[0] + ux, p[1] + uz), G(p[2] - ux, p[3] - uz), G(p[2] + ux, p[3] + uz), col); };
    const t = this.truck, dyn = this.prefs.all.parkDyn; trace(t, dir, N, 8, this.path); if (dyn) { ribbon(this.path, 0, COL.path, .06); ribbon(this.path, 1, COL.path, .06); }
    // Where the back would go if it kept its present heading
    const a = this.path[0], yaw = dir < 0 && t.trailerOn ? t.tyaw : t.yaw, s = Math.sin(yaw) * dir * 6, c = Math.cos(yaw) * dir * 6; this.still.length = 0; for (let i = 0; i <= 8; i++) this.still.push([a[0] + s * i / 8, a[1] + c * i / 8, a[2] + s * i / 8, a[3] + c * i / 8]); ribbon(this.still, 0, COL.still, .028); ribbon(this.still, 1, COL.still, .028);
    const m = dyn ? [this.path, N / 8] : [this.still, 8 / 6]; if (m[0].length > 2) { bar(m[0], Math.round(m[1]), COL.near); bar(m[0], Math.round(m[1] * 3), COL.mid); bar(m[0], Math.round(m[1] * 5.9), COL.far); }
    this.g.setDrawRange(0, k); for (const q of [this.g.attributes.position, this.g.attributes.color, this.g.index]) q.needsUpdate = true;
  }
  // showLines: the main camera is one that shows them
  update(dt, driving, showLines) {
    const t = this.truck, P = this.prefs.all, rev = driving && (t.gear < 0 || t.v < -.25); this.hold = rev ? 2.2 : t.v > 2.5 ? 0 : Math.max(0, this.hold - dt); this.active = driving && this.hold > 0; this.pic = this.active && !!P.parkCam || (driving && this.want); const need = P.parkLines && (showLines || this.pic); if (need) this.build(this.active || t.gear <= 0 || !showLines ? -1 : 1); this.lines.visible = !!need;
    const slow = driving && t.kmh < 14, sense = P.parkDist && slow && (this.active || t.kmh > .4); this.t += dt; if (sense && this.t > .09) { this.t = 0; this.sensors(); } this.sensing = sense; const D = this.dist, near = this.active ? Math.min(...D.rear) : 9; if (sense && P.parkBeep && this.active && near < 3) { this.bt -= dt; if (this.bt <= 0) { this.beep(near); this.bt = near < .45 ? .09 : clamp(near * .32, .14, .9); } } else this.bt = 0;
    const cv = this.canvas, on = driving && ((P.parkAngle && t.trailerOn && (this.active || Math.abs(wrapAngle(t.tyaw - t.yaw)) > .35 && slow)) || (sense && this.active)); if (cv.hidden === !!on) cv.hidden = !on; if (on && (this.dt = (this.dt ?? 0) + dt) > .06) { this.dt = 0; this.paint(cv, P); }
  }
  // Small plan of truck and trailer at their true angle, with the sensor distances
  paint(cv, P) {
    const c = cv.getContext('2d'), w = cv.width, h = cv.height, t = this.truck, on = t.trailerOn, a = wrapAngle(t.tyaw - t.yaw), T = t.T, back = -T.back, k = Math.min(h / (on ? 11.9 + back : 21.5), (w / 2 - 6) / ((on ? back : 0) * Math.abs(Math.sin(a)) + 1.2)), D = this.dist; c.clearRect(0, 0, w, h); c.fillStyle = 'rgba(18,22,25,.82)'; c.beginPath(); c.roundRect(0, 0, w, h, 16); c.fill(); c.save(); c.translate(w / 2, h * (on ? .33 : .45)); // canvas up is the truck's nose, left is left
    const tone = d => d < 1 ? '#ff4a30' : d < 2.5 ? '#ffc62b' : '#59c26a', box = (x, y, bw, bh, f) => { c.fillStyle = f; c.beginPath(); c.roundRect(x * k, y * k, bw * k, bh * k, 3); c.fill(); }, wb = t.spec.wb, hh = t.spec.hitch;
    c.translate(0, hh * k); box(-1.25, -(wb + 1.45), 2.5, 2.35, '#ffc62b'); box(-.5, -(wb - .8), 1, wb + 1.7, '#4b545c'); for (const x of [-1.05, 1.05]) { c.save(); c.translate(x * k, -wb * k); c.rotate(-t.steer); c.fillStyle = '#fff3da'; c.fillRect(-.16 * k, -.5 * k, .32 * k, k); c.restore(); } c.fillStyle = '#fff3da'; for (const x of [-1.05, 1.05]) c.fillRect((x - .25) * k, -.5 * k, .5 * k, k);
    c.translate(0, -hh * k); let b; if (on) { c.rotate(-a); const deg = Math.abs(a) * 57.3; box(-T.halfWidth, -T.front, T.halfWidth * 2, back + T.front - .1, deg > 60 ? '#ff4a30dd' : deg > 40 ? '#e0a21bdd' : '#0f8c85dd'); c.fillStyle = '#fff3da'; for (const y of T.axles) for (const x of [-1, 1]) c.fillRect((x - .2) * k, (-y - .45) * k, .4 * k, .9 * k); b = back - .1; } else { c.translate(0, hh * k); b = 1.1; }
    if (this.sensing && P.parkDist) { for (let i = 0; i < 4; i++) { const d = D.rear[i], x = [-.93, -.31, .31, .93][i]; if (d > 5.5) continue; c.strokeStyle = tone(d); c.lineWidth = 5; c.beginPath(); const y = b + .45 + Math.min(d, 5) * .42; c.moveTo((x - .27) * k, y * k); c.lineTo((x + .27) * k, y * k); c.stroke(); } for (const [d, s] of [[D.left, -1], [D.right, 1]]) if (d < 2.3) { c.strokeStyle = tone(d * 1.6); c.lineWidth = 5; const x = s * (1.45 + d * .5) * k; c.beginPath(); c.moveTo(x, (b - 3) * k); c.lineTo(x, (b - .4) * k); c.stroke(); } }
    c.restore(); c.textAlign = 'center'; c.fillStyle = '#fff3da'; c.font = '600 26px "Barlow Condensed",sans-serif'; const near = Math.min(...D.rear); if (this.sensing && P.parkDist && near < 5.5) { c.fillStyle = tone(near); c.fillText(`${near.toFixed(1)} m`, w / 2, h - 14); } else if (on && P.parkAngle) { const d = Math.round(a * 57.3); c.fillText(d ? `${Math.abs(d)}° ${d > 0 ? 'right' : 'left'}` : 'Straight', w / 2, h - 14); }
  }
  // Draw the reversing picture. every: how many frames to wait between pictures
  draw(every, night) {
    if (!this.pic) return null; const r = this.renderer; if (!this.rt) { this.rt = new THREE.WebGLRenderTarget(480, 300, { type: THREE.HalfFloatType, samples: 2 }); const x = this.rt.texture; x.repeat.set(-1, 1); x.offset.set(1, 0); x.wrapS = THREE.RepeatWrapping; } if (this.frame++ % every && this.once) return this.rt.texture; this.once = true;
    this.cams.rear(this.cam, 1.6); this.cam.layers.set(0); if (this.prefs.all.parkLines) this.cam.layers.enable(LINES); const auto = r.shadowMap.autoUpdate, uh = this.uH.value; r.shadowMap.autoUpdate = false; this.uH.value = 300; this.begin?.(this.cam.position); r.setRenderTarget(this.rt); r.render(this.scene, this.cam); r.setRenderTarget(null); this.end?.(); r.shadowMap.autoUpdate = auto; this.uH.value = uh; return this.rt.texture;
  }
}
