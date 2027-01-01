// The one place that knows what the driver is asking for. Keyboard, mouse, gamepad, steering wheel with pedals and touch
// all end up in the same state, which the game reads once per frame.
import { clamp } from './util.js';
import { SteeringController, toward } from './steering.js';

// Held actions act while pressed, the rest once per press
export const HELD = ['gas', 'brake', 'left', 'right', 'clutch', 'hand', 'horn', 'flash', 'use', 'lookL', 'lookR', 'lookB'];
export const BINDS = {
  gas: ['KeyW', 'ArrowUp'], brake: ['KeyS', 'ArrowDown'], left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], park: ['Space'], engine: ['KeyI'], hand: [], use: ['Enter'], horn: ['KeyH'],
  reverse: ['KeyR'], neutral: ['KeyN'], drive: [], up: ['ShiftLeft', 'PageUp'], down: ['KeyZ', 'PageDown'], clutch: ['AltLeft'], split: ['Quote'], gearbox: ['Slash'],
  cruise: ['KeyC'], cruiseUp: ['Equal', 'NumpadAdd'], cruiseDown: ['Minus', 'NumpadSubtract'], ebrake: ['KeyB'], retard: ['BracketRight'], retardDown: ['BracketLeft'], diff: ['KeyU'], lift: ['KeyY'], trailer: ['KeyT'],
  lights: ['KeyL'], high: ['KeyK'], flash: ['KeyF'], indL: ['KeyJ'], indR: ['Semicolon'], hazard: ['KeyV'], fog: ['KeyO'], wipers: ['KeyP'], wipeOnce: ['F6'], washer: ['F7'], cabin: ['Comma'], door: ['Period'], winL: [], winR: [], touch: ['Home'], quick: ['Insert'], chat: ['AltRight'], switches: ['Backquote'],
  lookL: ['KeyQ'], lookR: ['KeyE'], lookB: ['KeyX'], lean: ['KeyG'], centre: [], camera: [], cam1: ['Digit1'], cam2: ['Digit2'], cam3: ['Digit3'], cam4: ['Digit4'], cam5: ['Digit5'], cam6: ['Digit6'], cam7: ['Digit7'], cam8: ['Digit8'], cam9: ['Digit9'], cam0: ['Digit0'], mirrors: ['F2'],
  map: ['KeyM'], info: ['Tab'], pause: ['Escape'], recover: ['Backspace'], mouse: ['F8'], mute: ['Backslash'], weather: ['F9'], hour: ['F10'], telemetry: ['F3'], monitor: ['End'], forces: ['Delete'], help: ['F1'], hide: ['F4'],
};
export const LABEL = {
  gas: 'Accelerator', brake: 'Service brake', left: 'Steer left', right: 'Steer right', park: 'Parking brake', engine: 'Engine start, stop', hand: 'Hold the handbrake', use: 'Load, refuel, repair', horn: 'Horn',
  reverse: 'Reverse', neutral: 'Neutral', drive: 'Drive', up: 'Gear up', down: 'Gear down', clutch: 'Clutch', split: 'Splitter, half a gear', gearbox: 'Gearbox type',
  cruise: 'Cruise control', cruiseUp: 'Cruise faster', cruiseDown: 'Cruise slower', ebrake: 'Engine brake', retard: 'Retarder stronger', retardDown: 'Retarder weaker', diff: 'Differential lock', lift: 'Lift axle', trailer: 'Trailer on, off',
  lights: 'Headlights', high: 'High beam', flash: 'Flash the headlights', indL: 'Left indicator', indR: 'Right indicator', hazard: 'Hazard lights', fog: 'Fog lamps', wipers: 'Wiper speed', wipeOnce: 'One wipe', washer: 'Windscreen washer', cabin: 'Cabin light', door: 'Driver’s door', winL: 'Left window', winR: 'Right window', touch: 'Use the control you look at', quick: 'Quick save', chat: 'Write to the convoy', switches: 'All switches',
  lookL: 'Look left', lookR: 'Look right', lookB: 'Look back', lean: 'Lean out of the window', centre: 'Look ahead again', camera: 'Next camera', cam1: 'Driver’s seat', cam2: 'Chase camera', cam3: 'Hood camera', cam4: 'Roof camera', cam5: 'Bumper camera', cam6: 'Wheel camera', cam7: 'Trailer and coupling camera', cam8: 'Cinematic camera', cam9: 'Free camera', cam0: 'Top-down camera', mirrors: 'Mirrors on the screen',
  map: 'Map', info: 'Dashboard information', pause: 'Pause menu', recover: 'Tow truck', mouse: 'Mouse steering', mute: 'Sound', weather: 'Change the weather', hour: 'Daylight one hour later', telemetry: 'Physics readout', monitor: 'Performance monitor', forces: 'Physics drawing', help: 'List of shortcut keys', hide: 'Hide the interface',
};
export const GROUPS = [
  ['Driving', ['gas', 'brake', 'left', 'right', 'park', 'engine', 'horn', 'use', 'hand']], ['Gears', ['reverse', 'neutral', 'drive', 'up', 'down', 'clutch', 'split', 'gearbox']], ['Speed and trailer', ['cruise', 'cruiseUp', 'cruiseDown', 'ebrake', 'retardDown', 'retard', 'diff', 'lift', 'trailer']],
  ['Lights and cab', ['lights', 'high', 'flash', 'indL', 'indR', 'hazard', 'fog', 'wipers', 'wipeOnce', 'washer', 'cabin', 'door', 'winL', 'winR', 'touch', 'switches']], ['Looking around', ['lookL', 'lookR', 'lookB', 'lean', 'centre', 'mirrors']], ['Cameras', ['cam1', 'cam2', 'cam3', 'cam4', 'cam5', 'cam6', 'cam7', 'cam8', 'cam9', 'cam0', 'camera']], ['Game', ['map', 'info', 'pause', 'help', 'hide', 'quick', 'chat', 'recover', 'mouse', 'mute', 'weather', 'hour', 'telemetry', 'forces', 'monitor']],
];
export const PAD = { 0: 'use', 1: 'park', 2: 'lights', 3: 'camera', 4: 'down', 5: 'up', 8: 'info', 9: 'pause', 10: 'horn', 11: 'centre', 12: 'cruise', 13: 'retard', 14: 'indL', 15: 'indR' };
export const PADKEYS = { 0: 'A or cross', 1: 'B or circle', 2: 'X or square', 3: 'Y or triangle', 4: 'Left shoulder', 5: 'Right shoulder', 8: 'Back or share', 9: 'Start or options', 10: 'Left stick press', 11: 'Right stick press', 12: 'D-pad up', 13: 'D-pad down', 14: 'D-pad left', 15: 'D-pad right' };
const WHEEL = { 4: 'up', 5: 'down', 0: 'horn', 1: 'indL', 2: 'indR', 3: 'camera' };
// Free camera: moves with the arrow keys while W, S, A and D still drive
const FLY = { ArrowUp: [0, 1], ArrowDown: [0, -1], ArrowLeft: [1, 1], ArrowRight: [1, -1], PageUp: [2, 1], PageDown: [2, -1], ShiftRight: [3, 1] };

export const DRIVE = {
  v: 2, device: 'auto', sens: 1, back: 1, lin: 1.6, dead: .08, smooth: .5, help: 1, gasSens: 1, brakeSens: 1, clutch: 1, // steering and pedals
  mSens: 1, mRange: 700, mDead: .02, mSmooth: .3, mBack: .2, mBar: 1, // mouse steering
  rumble: .7, wDeg: 900, wTrue: 0, // gamepad and wheel
  tShow: 'auto', tMode: 'wheel', tSize: 1, tAlpha: .75, tSens: 1, tPos: {}, // touch
  axes: {}, gate: {}, keys: {}, pad: {},
};
const NAMES = { Space: 'Space', Enter: 'Enter', Escape: 'Esc', Backspace: 'Backspace', Tab: 'Tab', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl', AltLeft: 'Left Alt', AltRight: 'Right Alt', PageUp: 'Page Up', PageDown: 'Page Down', ArrowUp: 'Up arrow', ArrowDown: 'Down arrow', ArrowLeft: 'Left arrow', ArrowRight: 'Right arrow', Backquote: '`', Quote: "'", Period: '.', Comma: ',', Slash: '/', Backslash: '\\', Semicolon: ';', BracketLeft: '[', BracketRight: ']', Equal: '=', Minus: '-', NumpadAdd: 'Num +', NumpadSubtract: 'Num -', CapsLock: 'Caps Lock' };
export const keyName = c => !c ? '' : NAMES[c] ?? c.replace(/^Key|^Digit/, '').replace(/^Numpad/, 'Num ');
// Keys the browser keeps for itself in some combinations. They can be chosen, with a warning
export const RISKY = { ControlLeft: 'Ctrl with W closes the browser tab, and a page cannot stop that', ControlRight: 'Ctrl with W closes the browser tab, and a page cannot stop that', MetaLeft: 'This key belongs to the computer', MetaRight: 'This key belongs to the computer', F5: 'F5 reloads the page in some browsers', F11: 'F11 switches full screen', F12: 'F12 opens the browser’s tools' };

export class Input {
  // view: { look(dx, dy), wheel(n), reset() }, angles in radians, positive to the left and up
  constructor(el, act, set = {}, view = {}, prefs = null) {
    this.el = el; this.act = act; this.view = view; this.prefs = prefs; this.k = new Set(); this.tap = new Set(); this.gone = new Set(); this.f = new Set(); this.t = { g: 0, b: 0, c: 0, h: 0, u: 0, s: null, tilt: null }; this.pad = {}; this.ph = new Set(); this.set = this.load(set); this.steering = new SteeringController(this.set); this.half = 0; this.gasS = this.brS = this.clS = 0; this.lv = {}; this.lt = {}; this.btn = new Set(); this.turned = -1e9; this.active = false; this.fly = false; this.parked = false; this.locked = false; this.bind(); this.listen();
  }
  // Settings from an older version: one pedal setting becomes two, and own keys win over the new layout
  load(set) {
    const o = { ...set }; Object.assign(set, structuredClone(DRIVE), o, { axes: { ...o.axes }, gate: { ...o.gate }, keys: {}, pad: { ...o.pad }, tPos: { ...o.tPos } }); if (o.pedal != null && o.gasSens == null) { set.gasSens = clamp(o.pedal, .4, 2.5); set.brakeSens = clamp(o.pedal, .4, 2.5); } delete set.pedal;
    for (const a in o.keys ?? {}) if (BINDS[a] && Array.isArray(o.keys[a]) && (o.v === 2 || !a.startsWith('cam'))) set.keys[a] = o.keys[a].filter(c => typeof c === 'string'); set.v = 2; if (o.v !== 2) { const own = new Set(Object.values(set.keys).flat()); for (const a in BINDS) if (!set.keys[a] && BINDS[a].some(c => own.has(c))) set.keys[a] = BINDS[a].filter(c => !own.has(c)); } return set;
  }
  keysOf(a) { return this.set.keys[a] ?? BINDS[a]; }
  keyFor(a) { return keyName(this.keysOf(a)[0]) || 'no key'; }
  bind() { this.map = {}; for (const a in BINDS) for (const c of this.keysOf(a)) this.map[c] ??= a; for (const s of [this.k, this.tap, this.gone]) s.clear(); }
  // Keys that do two things: [[key, [actions]]]
  conflicts() { const m = {}; for (const a in BINDS) for (const c of this.keysOf(a)) (m[c] ??= []).push(a); return Object.entries(m).filter(q => q[1].length > 1); }
  // Give an action one key and take that key away from others. Returns the actions that lost it
  assign(a, code) { const lost = []; for (const b in BINDS) if (b !== a && this.keysOf(b).includes(code)) { this.set.keys[b] = this.keysOf(b).filter(c => c !== code); lost.push(b); } this.set.keys[a] = code ? [code] : []; this.bind(); return lost; }
  get mouse() { return this.set.device === 'mouse'; }
  get looking() { return this.btn.size > 0 || (this.locked && this.looks) || performance.now() - this.turned < 140; }
  get looks() { return !this.mouse && !!this.prefs?.all.lookLock; } // the mouse turns the head without a button

  // Let go of everything: window lost, tab hidden, menu opened
  release() { this.k.clear(); this.tap.clear(); this.gone.clear(); this.f.clear(); this.ph.clear(); this.btn.clear(); Object.assign(this.t, { g: 0, b: 0, c: 0, h: 0, u: 0, s: null }); this.onRelease?.(); }
  lock() { if (this.locked || !this.el.requestPointerLock) return; try { this.el.requestPointerLock()?.catch?.(() => this.noLock = true); } catch { this.noLock = true; } }
  unlock() { this.quiet = true; if (document.pointerLockElement === this.el) document.exitPointerLock?.(); }
  stop() { this.active = false; this.release(); this.unlock(); }
  turn(dx, dy) { const P = this.prefs?.all ?? { lookSens: 1 }; this.turned = performance.now(); this.view.look?.(dx * P.lookSens, dy * P.lookSens * (P.lookInvert ? -1 : 1)); }

  listen() {
    const el = this.el; addEventListener('keydown', e => this.down(e)); addEventListener('keyup', e => { const a = this.map[e.code]; if (e.code.startsWith('Alt') && this.active) e.preventDefault(); if (a) { if (this.tap.has(a)) this.gone.add(a); else { this.k.delete(a); this.lv[a] = 0; } } this.f.delete(e.code); if (e.code.startsWith('Meta')) this.release(); });
    addEventListener('blur', () => this.release()); document.addEventListener('visibilitychange', () => document.hidden && this.release()); addEventListener('pagehide', () => this.release());
    // Mouse: right or left button turns the head, middle looks ahead, wheel zooms
    el.addEventListener('contextmenu', e => e.preventDefault()); el.addEventListener('auxclick', e => e.preventDefault());
    el.addEventListener('mousedown', e => { if (this.grab && e.button === 0) return; if (e.button === 1) { e.preventDefault(); this.view.reset?.(); return; } if (this.active && e.button === 0 && !this.locked && !this.noLock && (this.mouse || this.looks)) { this.lock(); return; } if (e.button === 0 && this.mouse) return; this.btn.add(e.button); }); addEventListener('mouseup', e => this.btn.delete(e.button));
    document.addEventListener('mouseleave', () => this.away = true); this.away = true; // the pointer coming back in at another place is not a movement
    addEventListener('mousemove', e => { if (this.away && !this.locked) { this.away = false; return; } const dx = clamp(e.movementX || 0, -300, 300), dy = clamp(e.movementY || 0, -300, 300); if (!dx && !dy) return; if (this.btn.size || (this.locked && this.looks)) this.turn(-dx * .0034, -dy * .0028); else if (this.active && this.mouse) this.steering.mouse(dx); });
    el.addEventListener('wheel', e => { e.preventDefault(); this.view.wheel?.(clamp(e.deltaY * (e.deltaMode ? 33 : 1) / 100, -1.5, 1.5)); }, { passive: false });
    document.addEventListener('pointerlockchange', () => { const was = this.locked; this.locked = document.pointerLockElement === el; if (was && !this.locked) { this.btn.clear(); if (!this.quiet && this.active) this.act('pause'); } this.quiet = false; }); document.addEventListener('pointerlockerror', () => this.noLock = true);
    // Touch on the picture: one finger looks around, two fingers zoom
    const T = new Map(); el.addEventListener('pointerdown', e => { el.focus?.({ preventScroll: true }); if (e.pointerType === 'mouse') return; T.set(e.pointerId, [e.clientX, e.clientY]); try { el.setPointerCapture(e.pointerId); } catch {} }); for (const n of ['pointerup', 'pointercancel']) el.addEventListener(n, e => T.delete(e.pointerId));
    el.addEventListener('pointermove', e => { const p = T.get(e.pointerId); if (!p) return; const x = e.clientX, y = e.clientY; if (T.size === 1) this.turn(-(x - p[0]) * .0052, -(y - p[1]) * .0042); else { const q = [...T.entries()].find(o => o[0] !== e.pointerId)[1], a = Math.hypot(p[0] - q[0], p[1] - q[1]), b = Math.hypot(x - q[0], y - q[1]); if (a > 10) this.view.wheel?.((a - b) / 45); } p[0] = x; p[1] = y; });
  }
  down(e) {
    if (this.learn) { e.preventDefault(); const f = this.done, a = this.learn; this.learn = null; if (e.code === 'Escape') f?.(null); else if (e.code === 'Delete') { this.assign(a, null); f?.({ lost: [] }); } else f?.({ code: e.code, lost: this.assign(a, e.code), risk: RISKY[e.code] }); return; }
    const c = e.code; if (c.startsWith('Meta')) { this.release(); return; } const typing = /^(INPUT|SELECT|TEXTAREA)$/.test(e.target.tagName) && e.target.type !== 'range' && e.target.type !== 'checkbox'; if (!this.active || typing) { if (this.map[c] === 'pause' && !typing && !e.repeat) this.act('pause'); return; }
    if (e.metaKey || (e.ctrlKey && !this.map.ControlLeft && !this.map.ControlRight)) return; if (this.fly && FLY[c]) { e.preventDefault(); this.f.add(c); return; }
    const a = this.map[c]; if (!a) return; e.preventDefault(); if (e.repeat) return; if (HELD.includes(a)) { this.press(a); this.tap.add(a); this.gone.delete(a); } else this.act(a); // a very short press still counts for one picture
  }
  // A second quick press of a look key looks through the side window
  press(a) { this.k.add(a); if (a.startsWith('look')) { const n = performance.now(); this.lv[a] = n - (this.lt[a] ?? -1e9) < 380 ? 2 : 1; this.lt[a] = n; } }

  pads() { return [...(navigator.getGamepads?.() ?? [])].filter(Boolean); }
  // The device a learned control belongs to. Matched by name, so another controller in the same slot does not inherit its settings
  dev(a) { if (!a) return; const L = this.pads(), same = p => !a.id || p.id === a.id; return L.find(p => p.index === a.pad && same(p)) ?? L.find(p => a.id && p.id === a.id); }
  // Find the wheel or pedal axis that moves most from where it rests, then watch it for a moment to learn how far it goes
  learnAxis(name, done) { const rest = this.pads().map(p => [...p.axes]); this.axis = { name, rest, done, t: performance.now() }; }
  findAxis() {
    const L = this.axis, now = performance.now(), C = this.cal; if (C) { const v = this.dev(C.a)?.axes[C.a.i]; if (v != null) { C.lo = Math.min(C.lo, v); C.hi = Math.max(C.hi, v); } if (now - C.t > 2600) { const a = C.a; if (C.name === 'steer') { a.lo = C.lo < -.5 ? C.lo : -1; a.hi = C.hi > .5 ? C.hi : 1; } else { const far = Math.abs(C.hi - a.rest) > Math.abs(C.lo - a.rest) ? C.hi : C.lo; if (Math.abs(far - a.rest) > .3) a.end = far; } this.cal = null; C.done(true); } }
    if (!L) return; if (now - L.t > 8000) { this.axis = null; L.done(false); return; } this.pads().forEach((p, i) => p.axes.forEach((v, j) => { const r = L.rest[i]?.[j] ?? 0; if (Math.abs(v - r) > .55 && this.axis) { const a = this.set.axes[L.name] = { pad: p.index, id: p.id, i: j, rest: L.name === 'steer' ? 0 : r, end: Math.sign(v - r) }; this.axis = null; this.cal = { name: L.name, a, lo: Math.min(v, r), hi: Math.max(v, r), t: now, done: L.done }; } }));
  }
  // Gear lever positions are buttons that stay down while the lever sits there. Learn one the same way as an axis
  learnButton(name, done) { this.find = { name, done, rest: this.pads().map(p => p.buttons.map(b => b.value > .5)), t: performance.now() }; }
  findButton() { const L = this.find; if (!L) return; if (performance.now() - L.t > 8000) { this.find = null; L.done(false); return; } this.pads().forEach((p, i) => p.buttons.forEach((b, j) => { if (this.find && b.value > .5 && !L.rest[i]?.[j]) { const G = this.set.gate; for (const k in G) if (G[k].pad === p.index && G[k].i === j) delete G[k]; G[L.name] = { pad: p.index, id: p.id, i: j }; this.find = null; L.done(true); } })); }
  gated(p, i) { const G = this.set.gate; for (const k in G) if (G[k].i === +i && this.dev(G[k]) === p) return true; return false; }
  // Where the lever is: null when none is connected, '0' in neutral, else 1 to 6, C or R
  leverAt() { const G = this.set.gate; let on = false, at = '0'; for (const k in G) { const p = this.dev(G[k]), d = p && (p.buttons[G[k].i]?.value ?? 0) > .5; if (!p || k === 'split') continue; on = true; if (d) at = k; } return on ? at : null; }
  splitSwitch() { const g = this.set.gate.split, d = !!g && (this.dev(g)?.buttons[g.i]?.value ?? 0) > .5, was = this.pad.split; this.pad.split = d; if (d && !was) this.act('split'); }
  // Wheels, pedals and levers that were set up by hand are not treated as an ordinary gamepad as well
  own(p) { return p.mapping !== 'standard' && [...Object.values(this.set.axes), ...Object.values(this.set.gate)].some(a => this.dev(a) === p); }
  axisValue(name) { const a = this.set.axes[name], p = this.dev(a); if (!p) return null; const v = p.axes[a.i] ?? a.rest; if (name === 'steer') return clamp(v < 0 ? v / -(a.lo ?? -1) : v / (a.hi ?? 1), -1, 1) * a.end; return clamp((v - a.rest) / (a.end - a.rest || 1), 0, 1); }
  // The gamepad in use, for vibration
  get gamepad() { return this.usingPad ?? null; }

  // o: gas, brake, clutch 0 to 1, steer (+ left), hand, horn, use, flash, gear lever and where to look
  read(dt) {
    this.findAxis(); this.findButton(); this.splitSwitch(); const k = this.k, t = this.t, S = this.set, D = S.device, H = a => k.has(a) || this.ph.has(a), listenPads = D !== 'keys' && D !== 'mouse', wheel = listenPads && D !== 'pad' ? this.axisValue('steer') : null, own = listenPads && D !== 'pad', p = listenPads && D !== 'wheel' ? this.pads().find(q => !this.own(q) && (wheel == null || q !== this.dev(S.axes.steer))) : null; this.usingPad = p; this.ph.clear();
    let ag = 0, ab = 0, ac = 0, stick = 0, mv = null; if (p) {
      const v = i => p.buttons[i]?.value ?? 0; stick = -(p.axes[0] ?? 0); ag = v(7); ab = v(6); this.buttons('p', p, { ...PAD, ...S.pad }); const rx = p.axes[2] ?? 0, ry = p.axes[3] ?? 0, sp = this.prefs?.all.lookSpeed ?? 1, g = x => Math.abs(x) < .14 ? 0 : Math.sign(x) * ((Math.abs(x) - .14) / .86) ** 1.6; if (g(rx) || g(ry)) { const P = this.prefs?.all; this.turned = performance.now(); this.view.look?.(-g(rx) * dt * 2.8 * sp, -g(ry) * dt * 1.7 * sp * (P?.lookInvert ? -1 : 1)); }
      if (this.fly && this.parked) { mv = [-(p.axes[1] ?? 0), stick, v(7) - v(6)].map(x => Math.abs(x) < .15 ? 0 : x); stick = ag = ab = 0; }
    }
    if (wheel != null) { const w = this.dev(S.axes.steer); if (w) this.buttons('w', w, WHEEL); }
    const o = { hand: H('hand'), horn: H('horn') || !!t.h, use: H('use') || !!t.u, flash: H('flash'), lever: own ? this.leverAt() : null, half: this.half }, keys = (k.has('left') ? 1 : 0) - (k.has('right') ? 1 : 0); let tg = t.g, tb = t.b, ts = t.s; if (this.fly && this.parked && (tg || tb || ts)) { mv = [tg - tb, ts ?? 0, 0]; tg = tb = 0; ts = null; }
    this.steering.read(dt, { wheel: wheel == null ? null : -wheel, keys, stick: Math.abs(stick) > S.dead ? stick : 0, touch: ts, tilt: t.tilt, mouse: this.mouse, frozen: this.btn.size > 0 }, o);
    // Keys build up like a foot on a pedal; real pedals follow the foot, with the player's own sensitivity
    const sens = (v, s) => v > 0 ? 1 - (1 - v) ** s : 0; if (own) { ag = Math.max(ag, this.axisValue('gas') ?? 0); ab = Math.max(ab, this.axisValue('brake') ?? 0); ac = this.axisValue('clutch') ?? 0; }
    const G = this.gasS, B = this.brS, wg = Math.max(k.has('gas') ? 1 : 0, tg), wb = Math.max(k.has('brake') ? 1 : 0, tb), wc = H('clutch') || t.c ? 1 : 0; this.gasS = toward(G, wg, dt * (wg > G ? (G < .35 ? 2.6 : 1.5) : 5) * S.gasSens); this.brS = toward(B, wb, dt * (wb > B ? (B < .3 ? 1.6 : 1.15) : 6) * S.brakeSens); this.clS = toward(this.clS, wc, dt * (wc ? 7 : 1.5) * S.clutch);
    ag = sens(ag, S.gasSens); ab = sens(ab, S.brakeSens); o.any = wg > .15 || ag > .15; o.gas = Math.max(this.gasS, ag); o.brake = Math.max(this.brS, ab); o.clutch = Math.max(this.clS, ac);
    const L = a => H(a) ? Math.max(1, this.lv[a] ?? 1) : 0; if (!mv && this.f.size) { mv = [0, 0, 0]; for (const c of this.f) { const [i, s] = FLY[c]; if (i < 3) mv[i] += s; } } o.look = { left: L('lookL'), right: L('lookR'), back: L('lookB'), move: mv ?? [0, 0, 0], fast: this.f.has('ShiftRight') }; if (this.tap.size) { this.tap.clear(); for (const a of this.gone) { this.k.delete(a); this.lv[a] = 0; } this.gone.clear(); } return o;
  }
  buttons(id, p, e) { const b = p.buttons; for (const i in e) { if (this.gated(p, i) || !e[i]) continue; const d = (b[i]?.value ?? 0) > .5, n = id + i, a = e[i]; if (HELD.includes(a)) { if (d) { this.ph.add(a); if (!this.pad[n] && a.startsWith('look')) { this.press(a); this.k.delete(a); } } } else if (d && !this.pad[n]) this.act(a); this.pad[n] = d; } }
}
