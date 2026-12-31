// Settings screen: driving experience, cameras, head movement, mirrors, driving, devices, keys, reversing and touch controls.
// Every row is built from the same lists that hold the ranges and defaults. Changes show at once; Cancel puts everything back.
import { LEVELS, NAMES } from './physics/assists.js';
import { SURFACES } from './physics/surfaces.js';
import { BINDS, LABEL, GROUPS, DRIVE, PAD, PADKEYS, RISKY, keyName } from './input.js';
import { SHARED, TRUCK, GLASS, PRESETS, num, flag, pick } from './camera/prefs.js';
import { trueFov } from './camera/springs.js';
import { clamp } from './util.js';

export const DRV = { level: 'easy', on: (({ name, ...o }) => o)(LEVELS.easy), mode: 'auto', limit: 90, surf: '', ctl: {} };
export const MODES = { auto: 'Automatic', seq: 'Sequential: you pick gears', manual: 'Manual with clutch' };
const GATE = [...'123456'].map(k => [k, 'Position ' + k]).concat([['C', 'Crawler'], ['R', 'Reverse'], ['split', 'Splitter switch']]);
// Driving and device settings
const CTL = {
  device: pick('Input device', 'auto', [['auto', 'Use what is connected'], ['keys', 'Keyboard only'], ['mouse', 'Mouse steering with keyboard'], ['pad', 'Gamepad'], ['wheel', 'Steering wheel and pedals']]),
  sens: num('Steering sensitivity', .4, 2, .05, 1, '×', 'How fast the wheel turns'), back: num('Steering return speed', .3, 2.5, .05, 1, '×', 'When you let go of the keys'), help: num('Steering assistance', 0, 1, .05, 1, '', 'Limits the angle at speed so that the truck stays stable'), lin: num('Steering linearity', 1, 3, .05, 1.6, '', 'Higher is finer near the centre'), dead: num('Dead zone', 0, .3, .01, .08), smooth: num('Stick smoothing', 0, 1, .05, .5),
  gasSens: num('Throttle sensitivity', .4, 2.5, .05, 1, '×'), brakeSens: num('Brake sensitivity', .4, 2.5, .05, 1, '×'), clutch: num('Clutch sensitivity', .3, 3, .05, 1, '×', 'How fast the pedal comes up'),
  mSens: num('Mouse steering sensitivity', .3, 3, .05, 1, '×'), mRange: num('Steering range', 200, 1600, 20, 700, 'px', 'Hand movement from the centre to full lock'), mDead: num('Mouse dead zone', 0, .2, .01, .02), mSmooth: num('Mouse smoothing', 0, 1, .05, .3), mBack: num('Return to the centre', 0, 1, .05, .2, '', '0 stays where you leave it'), mBar: flag('Show the steering position', 1),
  rumble: num('Controller vibration', 0, 1, .05, .7), wDeg: num('Wheel rotation', 270, 1800, 10, 900, '°', 'Lock to lock, as set on your wheel'), wTrue: flag('Turn degree for degree with the truck’s wheel', 0, 'Off spreads full lock over your wheel’s whole range'),
  tShow: pick('Touch controls', 'auto', [['auto', 'On touch screens'], ['on', 'Always'], ['off', 'Never']]), tMode: pick('Steer with', 'wheel', [['wheel', 'Steering wheel'], ['buttons', 'Buttons'], ['tilt', 'Tilting the device']]), tSize: num('Size', .7, 1.5, .05, 1, '×'), tAlpha: num('Opacity', .25, 1, .05, .75), tSens: num('Steering sensitivity', .5, 2, .05, 1, '×'),
};
const CAMS = { fov: 'cabin', seat: 'cabin', seatz: 'cabin', wheel: 'cabin', eyeY: 'cabin', eyeZ: 'cabin', eyeX: 'cabin', tilt: 'cabin', chase: 'chase', chaseDist: 'chase', chaseH: 'chase', chaseEl: 'chase', chaseFov: 'chase', hoodFov: 'hood', roofFov: 'roof', bumperFov: 'bumper', wheelFov: 'wheel', trailerFov: 'trailer', topFov: 'top' }; // camera that shows what a setting does
const PAGES = [
  ['mode', 'Experience'], ['camera', 'Camera', 'cabin'], ['head', 'Head and looking', 'cabin'], ['mirrors', 'Mirrors', 'cabin'], ['driving', 'Driving'], ['devices', 'Devices'], ['keys', 'Keys'], ['parking', 'Reversing'], ['touch', 'Touch'], ['sound', 'Sound'], ['picture', 'Picture', 'chase'],
];
const LISTS = {
  camera: [['Driver’s seat', 'truck', ['fov', 'seat', 'seatz', 'wheel', 'eyeY', 'eyeZ', 'eyeX', 'tilt']], ['Chase camera', 'truck', ['chase', 'chaseDist', 'chaseH', 'chaseEl', 'chaseFov']], ['', 'all', ['chaseStiff', 'chaseAuto', 'chaseSpeed', 'chaseRev']], ['Changing cameras', 'all', ['camTime', 'camInstant', 'cabOnly']], ['Speed', 'all', ['fovSpeed', 'blur']], ['Weather', 'all', ['flashLow', 'wipeEvery']], ['Other cameras', 'truck', ['hoodFov', 'roofFov', 'bumperFov', 'wheelFov', 'trailerFov', 'topFov', 'freeFov']]],
  head: [['Driver', 'all', ['crew']], ['Head movement', 'all', ['headOn', 'headAmt', 'headBrake', 'headTurn', 'headVib', 'horizon', 'calm']], ['Looking around', 'all', ['lookSens', 'lookSpeed', 'lookInvert', 'lookLock', 'lookAuto', 'lookWait', 'lookTurn']]],
  picture: [['Picture', 'all', ['gfxScale', 'gfxShadow', 'gfxFar', 'gfxAO', 'gfxRefl', 'gfxVeg', 'gfxBloom', 'gfxSharp', 'gfxCap']], ['World', 'all', ['gfxCars']]],
  sound: [['Volume', 'all', ['sndMaster', 'sndEngine', 'sndRoad', 'sndTraffic', 'sndWorld', 'sndWeather', 'sndCab', 'sndUi']]],
  mirrors: [['Picture', 'all', ['mirQ', 'mirHud', 'mirSize']]], driving: [['Steering', 'ctl', ['sens', 'back', 'help']], ['Pedals', 'ctl', ['gasSens', 'brakeSens', 'clutch']]],
  devices: [['', 'ctl', ['device']], ['Mouse steering', 'ctl', ['mSens', 'mRange', 'mDead', 'mSmooth', 'mBack', 'mBar']], ['Gamepad and wheel', 'ctl', ['lin', 'dead', 'smooth', 'rumble', 'wDeg', 'wTrue']]], parking: [['Reversing and parking', 'all', ['parkCam', 'parkLines', 'parkDyn', 'parkAngle', 'parkDist', 'parkBeep']], ['Trailer and load', 'all', ['loading', 'hookMan']]], touch: [['Touch controls', 'ctl', ['tShow', 'tMode', 'tSize', 'tAlpha', 'tSens']]], keys: [],
};
const DEF = { all: SHARED, truck: TRUCK, ctl: CTL };

export class Settings {
  // o: { drv, store, truck, input, world, prefs, rig(), mirrors, touch, show(camera, side), changed(what), closed() }
  constructor(root, o) {
    Object.assign(this, o); this.root = root; this.page = 'mode'; root.innerHTML = `<header><h2>Settings</h2><nav role="tablist">${PAGES.map(([k, n]) => `<button role="tab" data-p="${k}">${n}</button>`).join('')}</nav></header><div class="body"></div><p class="say" role="status"></p><footer><button data-q="apply">Apply settings</button><button data-q="cancel" class="alt">Cancel changes</button><button data-q="page" class="lite">Defaults for this page</button><button data-q="all" class="lite">All defaults</button></footer>`; this.body = root.querySelector('.body'); this.line = root.querySelector('.say');
    root.addEventListener('input', e => this.edit(e, false)); root.addEventListener('change', e => this.edit(e, true)); root.addEventListener('click', e => this.click(e)); const drag = on => e => { if (!on || e.target.type === 'range') root.classList.toggle('drag', on && !!this.live); }; root.addEventListener('pointerdown', drag(true)); for (const n of ['pointerup', 'pointercancel']) addEventListener(n, drag(false)); this.apply();
  }
  get S() { return this.input.set; }
  // Hand the settings to the parts that use them
  apply() { const { drv, truck, input, world } = this; Object.assign(truck.aid.on, drv.on); truck.aid.limit = +drv.limit; truck.box.mode = drv.mode; if (drv.mode === 'auto') truck.box.neutral = false; world.force = drv.surf || null; input.gears = drv.mode !== 'auto'; const c = document.body.classList; c.toggle('gears', drv.mode !== 'auto'); c.toggle('clutch', drv.mode === 'manual'); const h = this.prefs.all.hud; for (const q of ['nav', 'dash', 'min', 'off']) c.toggle('hud-' + q, h === q); }
  save() { this.drv.ctl = { ...this.S }; this.store(); }
  done() { this.save(); this.apply(); if (!this.root.hidden) this.draw(); } // called when the game changes a setting by itself

  open(page) { this.was = { view: this.prefs.snapshot(), drv: JSON.stringify(this.drv), ctl: JSON.stringify(this.S) }; this.root.hidden = false; this.live = true; this.go(page ?? this.page); this.root.querySelector('[aria-selected=true]')?.focus({ preventScroll: true }); }
  close(keep) { if (this.root.hidden) return; if (!keep) this.back(); this.input.learn = null; this.input.axis = this.input.cal = this.input.find = null; this.root.hidden = true; this.root.classList.remove('drag'); this.touch.edit(false); this.save(); this.apply(); this.changed('*'); this.closed(); }
  back() { const w = this.was; this.prefs.restore(w.view); const d = JSON.parse(w.drv); Object.assign(this.drv, d); const c = JSON.parse(w.ctl), S = this.S; for (const k in S) delete S[k]; Object.assign(S, c); this.input.bind(); }
  go(p) { this.page = p; this.say(''); this.draw(); this.body.scrollTop = 0; const cam = PAGES.find(q => q[0] === p)[2]; this.show(cam ?? null, 0); }
  say(t) { this.line.textContent = t; }

  get(path) { const [a, k, i] = path.split('.'); if (a === 'all') return this.prefs.all[k]; if (a === 'truck') { const v = this.prefs.truck(this.rig().id)[k]; return k === 'fov' && !v ? this.rig().spec.cabin.fov : v; } if (a === 'glass') return this.prefs.truck(this.rig().id).glass[k][i]; if (a === 'ctl') return this.S[k]; if (a === 'on') return this.drv.on[k]; return this.drv[k]; }
  put(path, v) { const [a, k, i] = path.split('.'); if (a === 'all') this.prefs.all[k] = v; else if (a === 'truck') this.prefs.truck(this.rig().id)[k] = v; else if (a === 'glass') this.prefs.truck(this.rig().id).glass[k][i] = v; else if (a === 'ctl') this.S[k] = v; else if (a === 'on') { this.drv.on[k] = v; this.drv.level = 'own'; } else { this.drv[k] = v; if (k === 'level' && LEVELS[v]) { const { name, ...on } = LEVELS[v]; Object.assign(this.drv.on, on); } } }
  shownAs(d, v) { if (d.unit === '×') return `${(+v).toFixed(2)} ×`; const n = d.step >= 1 ? Math.round(v) : (+v).toFixed(d.step < .01 ? 3 : d.step < .1 ? 2 : 1); return `${v > 0 && d.min < 0 ? '+' : ''}${n}${d.unit ? (d.unit === '°' ? '' : ' ') + d.unit : ''}`; }
  row(path, d) {
    const v = this.get(path), tip = d.tip ? `<small>${d.tip}</small>` : ''; if (d.flag) return `<label class="ck"><input type="checkbox" data-v="${path}"${v ? ' checked' : ''}><span>${d.name}${tip}</span></label>`; if (d.list) return `<label class="sl"><span>${d.name}${tip}</span><select data-v="${path}">${d.list.map(([k, n]) => `<option value="${k}"${String(k) === String(v) ? ' selected' : ''}>${n}</option>`).join('')}</select></label>`;
    return `<label class="rg"><span>${d.name}${tip}</span><output>${this.shownAs(d, v)}</output><input type="range" data-v="${path}" min="${d.min}" max="${d.max}" step="${d.step}" value="${v}"></label>`;
  }
  rows(k) { return LISTS[k].map(([t, a, keys]) => `${t ? `<h3>${t}</h3>` : ''}<div class="rows">${keys.filter(q => DEF[a][q]).map(q => this.row(`${a}.${q}`, DEF[a][q])).join('')}</div>`); }
  // Which preset the settings match now
  match(k) { const p = PRESETS[k], d = this.drv; return Object.entries(p.view).every(([q, v]) => this.prefs.all[q] === v) && d.level === p.level && (!p.mode || d.mode === p.mode) && Object.entries(p.ctl).every(([q, v]) => Math.abs(this.S[q] - v) < .01); }
  preset(k) { const p = PRESETS[k]; this.prefs.preset = k; Object.assign(this.prefs.all, p.view); this.put('drv.level', p.level); if (p.mode) this.drv.mode = p.mode; Object.assign(this.S, p.ctl); this.apply(); this.changed('*'); }

  draw() {
    const top = this.body.scrollTop; this.root.querySelectorAll('[data-p]').forEach(b => b.setAttribute('aria-selected', b.dataset.p === this.page)); const f = this['page_' + this.page]; this.body.innerHTML = f ? f.call(this) : this.rows(this.page).join(''); this.body.scrollTop = top;
  }
  page_mode() {
    const d = this.drv; return `<div class="cards">${Object.entries(PRESETS).map(([k, p]) => `<button class="job" data-preset="${k}" aria-pressed="${this.prefs.preset === k}"><b>${p.name}</b><b class="p">${this.prefs.preset === k ? (this.match(k) ? 'Chosen' : 'Changed by you') : ''}</b><span>${p.text}</span></button>`).join('')}</div><p class="note">A mode sets the switches on the other pages. You can change any of them afterwards.</p><div class="rows">${this.row('drv.level', pick('Driving aids', 'easy', [...Object.entries(LEVELS).map(([k, v]) => [k, v.name]), ['own', 'My own choice']]))}${this.row('drv.mode', pick('Transmission', 'auto', Object.entries(MODES)))}${this.row('all.wear', SHARED.wear)}${this.row('all.hud', SHARED.hud)}${this.row('all.cabOnly', SHARED.cabOnly)}</div>`;
  }
  page_camera() {
    const r = this.rows('camera'), P = this.prefs.all, a = Math.min(screen.width, screen.height) / Math.max(screen.width, screen.height), h = P.scrSize * 2.54 * a / Math.hypot(1, a), t = trueFov(h, P.scrDist), good = this.goodFov = Math.round(clamp(62 * (t / 28) ** .35, 50, 75)); r[0] = `<p class="note">Saved for ${this.rig().spec.name ?? 'this truck'}. Drag a slider to see the change behind this panel.</p>` + r[0] + `<h3>Your screen</h3><div class="rows">${this.row('all.scrSize', SHARED.scrSize)}${this.row('all.scrDist', SHARED.scrDist)}</div><p class="note">At true size your screen covers ${Math.round(t)}°. For driving, ${good}° suits this screen and distance.</p><div class="bind"><button data-do="fov">Use ${good}°</button></div>`; return r.join('');
  }
  page_mirrors() {
    const F = [...new Map(this.rig().faces.map(f => [f.key, f])).keys()], turn = num('', -.35, .35, .005, 0), say = v => `${(v * 57.3).toFixed(1)}°`; return this.rows('mirrors').join('') + `<h3>Mirror angles</h3><p class="note">Saved for ${this.rig().spec.name ?? 'this truck'}. If you moved the seat, set the mirrors for it first, then fine-tune.</p><div class="bind"><button data-do="fit">Set all mirrors for my seat</button><button data-do="flat">Undo my mirror angles</button></div><div class="glass">${F.map(k => `<fieldset data-m="${k}"><legend>${GLASS[k]}</legend>${[['Turn', 0], ['Tilt', 1]].map(([n, i]) => { const v = this.get(`glass.${k}.${i}`); return `<label class="rg"><span>${n}</span><output>${say(v)}</output><input type="range" data-v="glass.${k}.${i}" min="${turn.min}" max="${turn.max}" step="${turn.step}" value="${v}"></label>`; }).join('')}</fieldset>`).join('')}</div>`;
  }
  page_driving() {
    return `<div class="rows">${this.row('drv.level', pick('Driving aids', 'easy', [...Object.entries(LEVELS).map(([k, v]) => [k, v.name]), ['own', 'My own choice']]))}${this.row('drv.mode', pick('Transmission', 'auto', Object.entries(MODES)))}${this.row('drv.limit', pick('Speed limiter', '90', [['0', 'Off'], ['60', '60 km/h'], ['80', '80 km/h'], ['90', '90 km/h, Europe'], ['100', '100 km/h']]))}${this.row('drv.surf', pick('Road surface', '', [['', 'As on the map'], ...Object.entries(SURFACES).map(([k, v]) => [k, v.name + ' everywhere'])]))}</div>${this.rows('driving').join('')}<h3>Single driving aids</h3><div class="rows">${Object.entries(NAMES).map(([k, [n, t]]) => this.row('on.' + k, flag(n, 1, t))).join('')}</div>`;
  }
  page_devices() {
    const S = this.S, L = this.input.pads(), r = this.rows('devices'), act = Object.keys(LABEL).map(k => `<option value="${k}">${LABEL[k]}</option>`).join(''), ax = k => S.axes[k] ? `axis ${S.axes[k].i + 1}` : 'not set', bt = k => S.gate[k] ? `button ${S.gate[k].i + 1}` : 'not set';
    return `<p class="note">${L.length ? 'Connected: ' + L.map(p => p.id.replace(/\(.*?\)/g, '').trim() || 'Controller').join(', ') : 'No controller is connected. Connect it and press one of its buttons.'}</p>${r.join('')}<p class="note">Steering wheel or pedals: press a button below, then move that control all the way, the wheel to both sides. Browsers cannot send force feedback to a steering wheel. Gamepads can vibrate.</p><div class="bind">${[['steer', 'Wheel'], ['gas', 'Accelerator'], ['brake', 'Brake'], ['clutch', 'Clutch']].map(([k, n]) => `<button data-x="${k}">${n}: <i>${ax(k)}</i></button>`).join('')}</div>
    <p class="note">Gear lever: press a position below, then move the lever there. 1 to 3 are the low range, 4 to 6 the high range. It works with the sequential and clutch gearboxes.</p><div class="bind">${GATE.map(([k, n]) => `<button data-l="${k}">${n}: <i>${bt(k)}</i></button>`).join('')}</div><h3>Gamepad buttons</h3><p class="note">Left stick steers, right stick looks, right trigger accelerates, left trigger brakes.</p><div class="rows">${Object.entries(PADKEYS).map(([i, n]) => `<label class="sl"><span>${n}</span><select data-pad="${i}"><option value="">Nothing</option>${act.replace(`"${S.pad[i] ?? PAD[i]}"`, `"${S.pad[i] ?? PAD[i]}" selected`)}</select></label>`).join('')}</div>`;
  }
  page_keys() {
    const I = this.input, C = new Set(I.conflicts().map(q => q[0])); return `<p class="note">Press a button, then the new key. Delete clears it, Esc keeps the old one.</p>${GROUPS.map(([t, L]) => `<h3>${t}</h3><div class="bind">${L.map(k => { const q = I.keysOf(k); return `<button data-b="${k}"${q.some(c => C.has(c)) ? ' class="bad"' : ''}>${LABEL[k]}: <i>${q.map(keyName).join(' or ') || 'none'}</i></button>`; }).join('')}</div>`).join('')}<p class="note">Gear down is on Z because Ctrl with W closes the browser tab, and no page can prevent that. If pressing Shift five times opens a Windows message, switch Sticky Keys off there or choose another key for gear up. In the free camera the arrow keys, Page Up and Page Down move the camera, and Right Shift goes faster.</p>`;
  }
  page_touch() { return this.rows('touch').join('') + `<div class="bind"><button data-do="move">Move the controls</button><button data-do="place">Put them back</button></div><p class="note" id="tiltsay">${this.touch.tiltText()}</p>`; }

  edit(e, end) {
    const t = e.target, path = t.dataset.v; if (t.dataset.pad != null && end) { this.S.pad[t.dataset.pad] = t.value; this.save(); return; } if (!path) return; const v = t.type === 'checkbox' ? (t.checked ? 1 : 0) : t.type === 'range' ? +t.value : t.value, [a, k, i] = path.split('.'); if (t.type !== 'range' && !end) return; this.put(path, v);
    if (t.type === 'range') { const d = a === 'glass' ? null : DEF[a][k]; t.previousElementSibling.textContent = d ? this.shownAs(d, v) : `${(v * 57.3).toFixed(1)}°`; } if (a === 'truck' && CAMS[k]) this.show(CAMS[k], 0); if (a === 'glass') this.show('cabin', k[0] === 'L' ? 1 : k[0] === 'R' ? -1 : k); if (a === 'drv' || a === 'on' || k === 'hud') this.apply(); this.changed(path); if (end && (t.type !== 'range' || k === 'scrSize' || k === 'scrDist')) this.draw();
  }
  click(e) {
    const b = e.target.closest('button'); if (!b) return; const D = b.dataset, I = this.input, S = this.S; if (D.p) this.go(D.p); else if (D.q === 'apply') this.close(true); else if (D.q === 'cancel') this.close(false);
    else if (D.q === 'page' || D.q === 'all') { this.reset(D.q === 'all' ? null : this.page); this.draw(); this.say(D.q === 'all' ? 'All settings are back to their defaults. Cancel undoes this' : 'This page is back to its defaults. Cancel undoes this'); }
    else if (D.preset) { this.preset(D.preset); this.draw(); } else if (D.do === 'fov') { this.put('truck.fov', this.goodFov); this.show('cabin', 0); this.changed('truck.fov'); this.draw(); } else if (D.do === 'fit' || D.do === 'flat') { if (D.do === 'fit') this.mirrors.aim(true); else { const g = this.prefs.truck(this.rig().id).glass; for (const k in g) g[k] = [0, 0]; this.mirrors.aim(); } this.draw(); this.say(D.do === 'fit' ? 'The mirrors are set for your seat position' : 'Your own mirror angles are removed'); }
    else if (D.do === 'move') { this.touch.edit(!this.touch.editing); this.say(this.touch.editing ? 'Drag a group of controls to its new place' : ''); } else if (D.do === 'place') { S.tPos = {}; this.touch.apply(); }
    else if (D.x) { if (S.axes[D.x]) { delete S.axes[D.x]; this.draw(); return; } b.querySelector('i').textContent = 'move it now'; I.learnAxis(D.x, ok => { this.save(); this.draw(); this.say(ok ? 'Found and calibrated' : 'Nothing moved. Check that the device is connected'); }); } else if (D.l) { if (S.gate[D.l]) { delete S.gate[D.l]; this.draw(); return; } b.querySelector('i').textContent = 'move it now'; I.learnButton(D.l, ok => { this.draw(); this.say(ok ? 'Position learned' : 'No button was pressed'); }); }
    else if (D.b) { const a = D.b; b.querySelector('i').textContent = 'press a key'; I.learn = a; I.done = r => { this.draw(); if (!r) { this.say(''); return; } const lost = r.lost.map(k => LABEL[k]).join(' and '); this.say([lost && `${keyName(r.code)} was also ${lost}, which now has ${r.lost.map(k => I.keysOf(k).map(keyName).join(' or ') || 'no key').join(' and ')}`, r.risk].filter(Boolean).join('. ') || (r.code ? `${LABEL[a]} is now ${keyName(r.code)}` : `${LABEL[a]} has no key`)); this.changed('keys'); }; }
  }
  // Defaults for one page, or for everything
  reset(p) {
    const id = this.rig().id, T = this.prefs.truck(id), one = k => { for (const [, a, keys] of LISTS[k] ?? []) for (const q of keys) this.put(`${a}.${q}`, structuredClone((a === 'ctl' ? DRIVE[q] : DEF[a][q]?.def) ?? 0)); if (k === 'mirrors') { for (const q in T.glass) T.glass[q] = [0, 0]; T.fit = null; } if (k === 'driving') { Object.assign(this.drv, { level: DRV.level, mode: DRV.mode, limit: DRV.limit, surf: '' }); Object.assign(this.drv.on, DRV.on); } if (k === 'keys') { this.S.keys = {}; this.input.bind(); } if (k === 'devices') Object.assign(this.S, { axes: {}, gate: {}, pad: {} }); if (k === 'touch') this.S.tPos = {}; if (k === 'mode') this.preset(this.touch.coarse ? 'casual' : 'real'); };
    if (p) one(p); else { this.prefs.defaults(id); for (const [k] of PAGES) one(k); } this.apply(); this.changed('*');
  }
}
