// The driver's hands: point at a real switch in the cab, press, turn or drag it. Every control calls the same action as its key, so all rules
// (doors only when stopped, reverse only when still, and so on) stay in one place.
import * as THREE from 'three';
import { clamp } from '../util.js';
const P = new THREE.Vector3(), D = new THREE.Vector3(), R = new THREE.Vector3(), M = new THREE.Matrix4(), A = new THREE.Vector3(), B = new THREE.Vector3(), N2 = new THREE.Vector2();
// How each kind is used, for the label
const HOW = { press: 'Click', turn: 'Scroll or drag up and down', stalk: 'Click, or drag up and down', hold: 'Hold', aim: 'Drag to turn the glass', slide: 'Drag up, down, forward and back' }, TAP = { press: 'Tap', turn: 'Tap to change', stalk: 'Tap', hold: 'Hold', aim: 'Drag', slide: 'Drag' };
export class CabinHands {
  // o: canvas, camera, box, input, on() may be used now, rig(), info(id) → { n name, v state, k key }, tap(id), turn(id, n), hold(id, down), aim(id, dx, dy)
  constructor(o) {
    Object.assign(this, o); this.id = null; this.grab = null; this.xy = null; this.t = 0; this.poke = {}; const c = this.canvas; this.box.innerHTML = '<i></i><div><b></b><span></span><small></small></div>'; [this.ring, this.card] = this.box.children;
    c.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse') { this.touchMove(e); return; } this.xy = [e.clientX, e.clientY]; if (this.grab) this.drag(e.movementX || 0, e.movementY || 0); }); c.addEventListener('pointerleave', () => { if (!this.grab) this.xy = null; });
    c.addEventListener('pointerdown', e => { if (!this.ok()) return; if (e.pointerType !== 'mouse') { const q = this.pick(e.clientX, e.clientY, .045); this.tc = q && this.tc == null ? { q, id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() } : null; if (q?.g === 'hold') { this.hold(q.id, true); this.tc.held = true; } return; } if (e.button !== 0) return; const q = this.pick(e.clientX, e.clientY, .013); if (!q) return; this.input.grab = true; this.start(q); try { c.setPointerCapture(e.pointerId); } catch {} });
    addEventListener('pointerup', e => { if (e.pointerType !== 'mouse') { const T = this.tc; if (T && T.id === e.pointerId) { this.tc = null; if (T.held) this.hold(T.q.id, false); else if (performance.now() - T.t < 450) { this.use(T.q); this.show(T.q); this.t = 1.6; } } return; } if (e.button === 0) this.end(true); }); addEventListener('pointercancel', () => this.cancel()); addEventListener('blur', () => this.cancel()); document.addEventListener('visibilitychange', () => document.hidden && this.cancel());
    c.addEventListener('wheel', e => { if (!this.ok() || !this.xy) return; const q = this.cur(); if (!q || !/turn|stalk/.test(q.g)) return; e.preventDefault(); e.stopImmediatePropagation(); this.acc = (this.acc ?? 0) - clamp(e.deltaY * (e.deltaMode ? 33 : 1) / 100, -1, 1); if (Math.abs(this.acc) >= .6) { this.step(q, Math.sign(this.acc)); this.acc = 0; } }, { passive: false, capture: true });
  }
  ok() { return this.on() && !this.input.locked; }
  // The switches of this truck, plus its two large mirrors
  list() { const r = this.rig(), c = r.interior.controls ?? [], f = r.faces, k = f?.map(q => q.key).join() + r.id; if (k !== this.lk || this.lf !== f?.[0]) { this.lk = k; this.lf = f?.[0]; this.all = [...c, ...(f ?? []).filter(q => q.key === 'L' || q.key === 'R').map(q => ({ id: 'mir' + q.key, g: 'aim', o: q.face, r: Math.max(q.w, q.h) * .5, far: 3.2 }))]; } return this.all; }
  cur() { return this.list().find(q => q.id === this.id); }
  touchMove(e) { const T = this.tc; if (T && T.id === e.pointerId && Math.hypot(e.clientX - T.x, e.clientY - T.y) > 12) { if (T.held) this.hold(T.q.id, false); this.tc = null; } }
  at(q, out) { return q.o.localToWorld(out.set(...(q.p ?? [0, 0, 0]))); }
  // The nearest control to the ray, by angle, so that small switches are easy to reach and neighbours never overlap. The wheel hides what is behind it
  pick(x, y, min) {
    const c = this.camera, r = this.canvas.getBoundingClientRect(); D.set((x - r.left) / r.width * 2 - 1, 1 - (y - r.top) / r.height * 2, .5).unproject(c).sub(c.position).normalize(); return this.along(D, min);
  }
  along(dir, min) {
    const c = this.camera, w = this.rig().interior.wheel, far = 2.2; let best = null, bs = 1; if (w) { M.copy(w.matrixWorld).invert(); A.copy(c.position).applyMatrix4(M); }
    for (const q of this.list()) { if (q.when && !q.when()) continue; this.at(q, P).sub(c.position); const d = P.length(); if (d > (q.far ?? far)) continue; const cs = P.dot(dir) / d; if (cs < .8) continue; const s = Math.acos(Math.min(1, cs)) / Math.max(q.r / d, min); if (s >= bs) continue; if (w && q.o !== w && this.hidden(P.add(c.position))) continue; bs = s; best = q; } return best;
  }
  hidden(p) { B.copy(p).applyMatrix4(M); if (A.z * B.z >= 0) return false; const k = A.z / (A.z - B.z), x = A.x + (B.x - A.x) * k, y = A.y + (B.y - A.y) * k; return Math.abs(x) < .083 && Math.abs(y) < .063; }
  start(q) { this.id = q.id; this.grab = { q, m: 0, a: 0 }; this.show(q); if (q.g === 'hold') this.hold(q.id, true); }
  drag(dx, dy) { const G = this.grab, q = G.q; G.m += Math.abs(dx) + Math.abs(dy); if (q.g === 'aim' || q.g === 'slide') { this.aim(q.id, dx, dy); return; } if (q.g === 'turn' || q.g === 'stalk') { if (G.m < 5) return; G.a -= dy; const n = q.g === 'stalk' ? 26 : q.px ?? 16; while (Math.abs(G.a) >= n) { const s = Math.sign(G.a); G.a -= s * n; if (q.g === 'stalk' && G.did === s) continue; G.did = s; this.step(q, s); } } }
  end(ok) { const G = this.grab; this.input.grab = false; if (!G) return; this.grab = null; if (G.q.g === 'hold') this.hold(G.q.id, false); else if (ok && G.m < 6) this.use(G.q); }
  cancel() { if (this.tc?.held) this.hold(this.tc.q.id, false); this.tc = null; this.end(false); }
  use(q) { this.poke[q.id] = 1; if (q.g !== 'aim' && q.g !== 'slide' && q.g !== 'hold') this.tap(q.id); }
  step(q, n) { this.poke[q.id] = 1; this.turn(q.id, n); }
  // For keys and gamepads: the first press names the control in the middle of the view, the second one uses it
  look() { if (!this.on()) return false; this.camera.getWorldDirection(D); const q = this.along(D, .14); if (!q) { this.box.hidden = true; return false; } if (this.gaze === q.id && this.t > 0) this.use(q); this.gaze = q.id; this.id = q.id; this.show(q); this.t = 3; return true; }
  show(q) { const f = this.info(q.id); if (!f) return; const [b, s, k] = this.card.children, w = f.v ? `${f.v}` : ''; if (b.textContent !== f.n) b.textContent = f.n; if (s.textContent !== w) s.textContent = w; const h = `${(this.coarse ? TAP : HOW)[q.g]}${f.k ? `, or press ${f.k}` : ''}`; if (k.textContent !== h) k.textContent = h; this.box.hidden = false; this.place(q); }
  place(q) { const c = this.camera, r = this.canvas.getBoundingClientRect(); this.at(q, P); const d = P.distanceTo(c.position); P.project(c); const x = r.left + (P.x + 1) / 2 * r.width, y = r.top + (1 - P.y) / 2 * r.height, z = clamp(q.r / d * r.height / (2 * Math.tan(c.fov * Math.PI / 360)) * 1.25, 11, 90); this.ring.style.cssText = `left:${x}px;top:${y}px;width:${z * 2}px;height:${z * 2}px`; const w = this.card.offsetWidth, up = y > r.height * .55; this.card.style.cssText = `left:${clamp(x - w / 2, 8, r.width - w - 8)}px;top:${up ? y - z - this.card.offsetHeight - 8 : y + z + 8}px`; }
  update(dt) {
    for (const k in this.poke) { this.poke[k] -= dt * 5; if (this.poke[k] <= 0) delete this.poke[k]; } this.t -= dt; if (!this.on()) { if (this.grab) this.cancel(); if (!this.box.hidden) this.box.hidden = true; this.id = null; return; }
    if (this.grab) { this.show(this.grab.q); return; } if (this.input.btn.size) { this.box.hidden = true; return; } if (this.xy && this.ok()) { const q = this.pick(...this.xy, .013); this.id = q?.id ?? null; if (q) { this.show(q); this.t = 0; } this.canvas.style.cursor = q ? 'pointer' : ''; if (q) return; } if (this.t > 0) { const q = this.list().find(q => q.id === this.gaze || q.id === this.id); if (q) { this.show(q); return; } } if (!this.box.hidden) this.box.hidden = true;
  }
}
