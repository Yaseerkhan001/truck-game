// Controls for touch screens: steering wheel, pedals, selector and buttons. Each finger is followed on its own, so you can steer,
// accelerate and look around together. Size, place, opacity and sensitivity come from the settings.
import { clamp } from './util.js';
const TURN = 150; // degrees of the touch wheel to full lock
const wheelArt = '<svg viewBox="-50 -50 100 100" aria-hidden="true"><circle r="43" fill="none" stroke="#1d0508" stroke-width="12"/><circle r="43" fill="none" stroke="#ffc62b" stroke-width="2.5" stroke-dasharray="10 12.5"/><path d="M-39-3H39V7H7V40H-7V7H-39Z" fill="#1d0508"/><circle r="11" fill="#b8231c" stroke="#ffc62b" stroke-width="2"/></svg>';
const I = { left: '◀', right: '▶' };
export class TouchControls {
  // o: { coarse, act(name), state() } state gives what is switched on now
  constructor(root, input, o) {
    this.root = root; this.in = input; Object.assign(this, o); this.rot = 0; this.held = null; this.editing = false; this.seen = 0; this.t = 0;
    const B = (a, n, c = '', t = '') => `<button data-a="${a}" class="${c}"${t ? ` aria-label="${t}"` : ''}>${n}</button>`, H = (a, n, c = '', t = '') => `<button data-t="${a}" class="${c}"${t ? ` aria-label="${t}"` : ''}>${n}</button>`;
    root.innerHTML = `<div class="tg steer" data-g="steer"><div class="wh" role="slider" aria-label="Steering wheel" aria-valuemin="-100" aria-valuemax="100" aria-valuenow="0">${wheelArt}</div><div class="lr">${H('l', I.left, '', 'Steer left')}${H('r', I.right, '', 'Steer right')}</div></div>
      <div class="tg pedals" data-g="pedals">${H('c', 'Clutch', 'cl')}<div class="pd b" data-pd="b"><i></i><span>Brake</span></div><div class="pd g" data-pd="g"><i></i><span>Go</span></div></div>
      <div class="tg gears" data-g="gears">${B('reverse', 'R', 'sel')}${B('neutral', 'N', 'sel')}${B('drive', 'D', 'sel')}${B('park', 'P', 'sel', 'Parking brake')}${B('down', '−', 'gr', 'Gear down')}${B('up', '+', 'gr', 'Gear up')}</div>
      <div class="tg lamps" data-g="lamps">${B('indL', I.left, '', 'Left indicator')}${B('hazard', '▲', '', 'Hazard lights')}${B('indR', I.right, '', 'Right indicator')}${B('lights', 'Lights')}${B('high', 'Beam')}${B('wipers', 'Wipers')}${H('h', 'Horn')}${H('u', 'Use')}</div>
      <div class="tg top" data-g="top">${B('camera', 'View')}${B('mirrors', 'Mirrors')}${B('lookleft', 'Look ' + I.left, '', 'Look left')}${B('lookright', 'Look ' + I.right, '', 'Look right')}${B('retard', 'Retarder')}${B('trailer', 'Trailer')}${B('switches', 'Switches')}${B('recover', 'Tow')}${B('pause', 'Menu')}</div>`;
    const t = input.t, wh = this.wh = root.querySelector('.wh'), on = (el, k, f) => el.addEventListener(k, f), cap = (el, e) => { try { el.setPointerCapture(e.pointerId); } catch {} };
    // Wheel: the finger drags the rim round, the wheel springs back when it is let go
    const ang = e => { const r = wh.getBoundingClientRect(); return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 57.2958; }; on(wh, 'pointerdown', e => { if (this.editing) return; e.preventDefault(); cap(wh, e); this.held = e.pointerId; this.last = ang(e); }); on(wh, 'pointermove', e => { if (e.pointerId !== this.held) return; let d = ang(e) - this.last; if (d > 180) d -= 360; if (d < -180) d += 360; this.last = ang(e); this.rot = clamp(this.rot + d, -TURN, TURN); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) on(wh, n, e => { if (e.pointerId === this.held) this.held = null; });
    // Pedals: the higher the finger, the further the pedal goes down
    for (const p of root.querySelectorAll('.pd')) { const k = p.dataset.pd, set = e => { const r = p.getBoundingClientRect(); t[k] = clamp(1.08 - (e.clientY - r.top) / r.height * .85, .15, 1); p.firstChild.style.height = t[k] * 100 + '%'; }, off = () => { t[k] = 0; p.classList.remove('on'); p.firstChild.style.height = 0; }; let id = null; on(p, 'pointerdown', e => { if (this.editing) return; e.preventDefault(); cap(p, e); id = e.pointerId; p.classList.add('on'); set(e); }); on(p, 'pointermove', e => e.pointerId === id && set(e)); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) on(p, n, e => { if (e.pointerId === id) { id = null; off(); } }); this['off' + k] = off; }
    for (const b of root.querySelectorAll('[data-t]')) { const k = b.dataset.t; on(b, 'pointerdown', e => { if (this.editing) return; e.preventDefault(); cap(b, e); this.key(k, 1); b.classList.add('on'); }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) on(b, n, () => { if (b.classList.contains('on')) { this.key(k, 0); b.classList.remove('on'); } }); } for (const b of root.querySelectorAll('[data-a]')) on(b, 'click', () => { if (!this.editing) this.act(b.dataset.a); });
    input.onRelease = () => { this.held = null; this.l = this.r = 0; this.offb(); this.offg(); root.querySelectorAll('.on').forEach(b => b.classList.remove('on')); }; this.l = this.r = 0;
    // Moving a group in the settings
    let g = null, sx, sy, p0; on(root, 'pointerdown', e => { if (!this.editing) return; g = e.target.closest('.tg'); if (!g) return; e.preventDefault(); cap(root, e); sx = e.clientX; sy = e.clientY; p0 = this.in.set.tPos[g.dataset.g] ?? [0, 0]; }); addEventListener('resize', () => this.apply()); on(root, 'pointermove', e => { if (!g) return; this.in.set.tPos[g.dataset.g] = [p0[0] + (e.clientX - sx) / innerWidth * 100, p0[1] + (e.clientY - sy) / innerHeight * 100].map(v => clamp(+v.toFixed(1), -80, 80)); this.apply(); }); for (const n of ['pointerup', 'pointercancel']) on(root, n, () => g = null); this.apply();
  }
  // Room for the mirrors on the screen: under the job panel at the left, under the buttons at the right
  get mirrors() { return innerWidth < 620 ? { l: 196, r: 196, k: .42, main: 1 } : { l: 84, r: 62, k: clamp(innerHeight / 900, .42, .8), main: innerHeight < 560 }; }
  key(k, v) { if (k === 'l' || k === 'r') this[k] = v; else this.in.t[k] = v; }
  get on() { const s = this.in.set.tShow; return s === 'on' || (s !== 'off' && this.coarse); }
  apply() { const S = this.in.set, r = this.root; document.body.classList.toggle('touch', this.on); const k = (S.tSize * clamp(Math.min(innerWidth / 844, innerHeight / 390), .7, 1.25)).toFixed(3); r.style.setProperty('--ts', k); r.style.setProperty('--ta', S.tAlpha); document.documentElement.style.setProperty('--th', k); r.dataset.mode = S.tMode === 'tilt' && this.tiltOk ? 'tilt' : S.tMode === 'buttons' ? 'buttons' : 'wheel'; for (const g of r.querySelectorAll('.tg')) { const p = S.tPos[g.dataset.g]; g.style.translate = p ? `${p[0]}vw ${p[1]}vh` : ''; } if (S.tMode === 'tilt' && this.on) this.startTilt(); else this.in.t.tilt = null; }
  edit(on) { this.editing = !!on && this.on; this.root.classList.toggle('edit', this.editing); }

  // Tilt needs the browser's motion sensors. Many pages, this one on claude.ai too, are not allowed to read them, so it is tried and reported
  startTilt() {
    if (this.tilting) return; this.tilting = true; const E = window.DeviceOrientationEvent; const listen = () => { addEventListener('deviceorientation', e => { if (e.beta == null) return; this.tiltOk = true; if (this.in.set.tMode !== 'tilt' || !this.on) { this.in.t.tilt = null; return; } const a = screen.orientation?.angle ?? window.orientation ?? 0, v = a === 90 ? e.beta : a === 270 || a === -90 ? -e.beta : e.gamma; this.in.t.tilt = clamp(-v / 32, -1, 1); if (this.root.dataset.mode !== 'tilt') this.apply(); }); setTimeout(() => { this.tried = true; const el = document.getElementById('tiltsay'); if (el) el.textContent = this.tiltText(); }, 1500); };
    try { E?.requestPermission ? E.requestPermission().then(r => r === 'granted' ? listen() : this.tried = true, () => this.tried = true) : listen(); } catch { this.tried = true; }
  }
  tiltText() { return this.in.set.tMode !== 'tilt' ? 'Steer, accelerate and drag the picture to look around, all at the same time.' : this.tiltOk ? 'Tilt steering works on this device.' : this.tried ? 'This page is not allowed to read the tilt sensor here, so the touch wheel is used.' : 'Checking the tilt sensor.'; }

  update(dt) {
    if (!this.on) { if (this.seen) { this.in.t.s = null; this.seen = 0; } return; } this.seen = 1; const t = this.in.t, m = this.root.dataset.mode; if (m === 'buttons') t.s = this.l || this.r ? this.l - this.r : null; else if (m === 'wheel') { if (this.held == null && this.rot) { const d = 300 * dt; this.rot = Math.abs(this.rot) <= d ? 0 : this.rot - Math.sign(this.rot) * d; } t.s = this.held != null || this.rot ? -this.rot / TURN : null; this.wh.firstChild.style.transform = `rotate(${this.rot.toFixed(1)}deg)`; } else t.s = null;
    this.t += dt; if (this.t < .2) return; this.t = 0; this.wh.setAttribute('aria-valuenow', Math.round(this.rot / TURN * 100)); const s = this.state(); for (const b of this.root.querySelectorAll('[data-a]')) { const v = s[b.dataset.a]; if (v !== undefined) b.classList.toggle('act', !!v); }
  }
}
