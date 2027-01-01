// Graphics presets, the player's own choices, and the automatic part that keeps the picture smooth.
// Three things stay apart: what the player chose (saved), what is asked for now (preset plus own changes), and what really runs (after temporary reductions, never saved).
import { SHARED, num, flag, pick } from './camera/prefs.js';
import { Meter } from './perf.js';
import { clamp } from './util.js';

export const COARSE = !!globalThis.matchMedia?.('(pointer:coarse)').matches;
const N = (...a) => a.map((n, i) => [String(i), n]);
export const PRESET = { auto: 'Auto', saver: 'Battery Saver', vlow: 'Very Low', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra', custom: 'Custom' };
export const ABOUT = { auto: 'Starts simple and rises only as far as this device can hold', saver: '30 frames, smallest picture. Coolest and longest lasting', vlow: 'For old phones', low: 'For most phones, 30 frames', medium: 'For good phones and simple laptops', high: 'For fast phones and gaming computers', ultra: 'For strong graphics cards', custom: 'Your own mix from the list below' };
// Everything the player can change. The list is the menu, the limits and the saved form at the same time
export const GFX = {
  gPre: pick('Preset', COARSE ? 'auto' : 'medium', Object.entries(PRESET)),
  gCap: pick('Frame limit', '60', [['30', '30'], ['45', '45'], ['60', '60'], ['0', 'As fast as the screen']], 'Fewer frames keep the phone cooler. The game picks the nearest rate your screen can show evenly'),
  gAdapt: flag('Adaptive graphics quality', 1, 'Lowers the picture for a while when the game runs slowly, and raises it again. Your choice stays saved'),
  gFps: flag('Show frames per second', 0),
  gMon: flag('Performance monitor', 0, 'For developers: what each part of a frame costs. Also on the key End'),
  gDyn: flag('Dynamic 3D resolution', 1, 'Draws the world with fewer dots when it gets slow. Text and buttons stay sharp'),
  gMax: num('3D resolution', .5, 3, .05, 1.6, '×', 'Dots for each unit of the screen'),
  gMin: num('Lowest 3D resolution', .5, 1, .05, .7, '×', 'How far the dynamic resolution may go down, as a part of the 3D resolution'),
  gTex: pick('Texture quality', '512', [['256', 'Low'], ['512', 'Medium'], ['1024', 'High']], 'Ground, road and rock'),
  gDetail: pick('Surface detail', '1', N('Simple', 'Medium', 'Full'), 'Layers and relief in the ground, road and walls. This costs the most'),
  gModel: pick('Vehicle detail', '1', N('Simple', 'Medium', 'Full')),
  gShadow: pick('Shadows', '1', N('Only near the truck', 'Low', 'Medium', 'High')),
  gFar: flag('Shadows in the distance', 0),
  gMir: pick('Mirror quality', '1', N('Economy', 'Low', 'Medium', 'High', 'Ultra')),
  gMirHz: pick('Mirror refresh', '1', [['.5', 'Half as often'], ['1', 'Normal'], ['2', 'Twice as often']]),
  gRefl: pick('Reflections on wet roads', '0', N('Off', 'Medium', 'High')),
  gVeg: pick('Grass and near trees', '0', N('Low', 'Medium', 'High', 'Ultra')),
  gDist: pick('Draw distance', '1', N('Very short', 'Short', 'Medium', 'Far', 'Very far')),
  gCars: num('Traffic', 0, 40, 2, 14, 'vehicles'),
  gPart: pick('Rain, spray and dust', '1', N('Few', 'Medium', 'Full'), 'Only the picture. The road is equally slippery'),
  gAA: pick('Smooth edges', '0', [['0', 'Off'], ['2', '2 samples'], ['4', '4 samples']]),
  gAO: flag('Shade in corners', 0), gMist: flag('Light beams in mist and rain', 0),
  gBloom: num('Glow of lights', 0, 2, .1, 1, '×'), gSharp: num('Sharpening', 0, 1, .05, .3),
};
Object.assign(SHARED, GFX); // saved, restored and cancelled together with the camera settings
const KEYS = Object.keys(GFX).filter(k => !['gPre', 'gAdapt', 'gFps', 'gMon'].includes(k)), ROWK = ['gCap', 'gMax', 'gMin', 'gTex', 'gDetail', 'gModel', 'gShadow', 'gFar', 'gMir', 'gMirHz', 'gRefl', 'gVeg', 'gDist', 'gCars', 'gPart', 'gAA', 'gAO', 'gMist', 'gBloom', 'gSharp'];
const T = (...v) => ({ gDyn: 1, ...Object.fromEntries(ROWK.map((k, i) => [k, GFX[k].list ? String(v[i]) : v[i]])) });
//              cap   max   min  tex  det mod shad far mir hz   refl veg dist cars part aa ao mist bloom sharp
const PRE = {
  saver:  T(     30, 1,    .6,  256,  0,  0,  0,  0,  0, .5,  0,  0,  0,   6,   0,  0, 0, 0,   0,    0),
  vlow:   T(     30, 1,    .65, 256,  0,  0,  0,  0,  0, 1,   0,  0,  0,   8,   0,  0, 0, 0,   0,    0),
  low:    T(     30, 1.25, .7,  512,  0,  0,  1,  0,  1, 1,   0,  0,  1,  10,   1,  0, 0, 0,   0,    0),
  medium: T(     60, 1.25, .8, 1024,  2,  1,  2,  0,  2, 1,   1,  1,  2,  24,   2,  4, 1, 1,   1,   .3),
  high:   T(     60, 1.6,  .9, 1024,  2,  2,  3,  1,  3, 1,   2,  2,  3,  28,   2,  4, 1, 1,   1,   .3),
  ultra:  T(      0, 2,    1,  1024,  2,  2,  3,  1,  4, 1,   2,  3,  4,  28,   2,  4, 1, 1,   1,   .3),
};
// Phones draw more dots on a small screen and get warm, so the middle levels are lighter there
if (COARSE) { Object.assign(PRE.medium, { gMax: 1.4, gTex: '512', gDetail: '1', gModel: '0', gAA: '2', gAO: 0, gMist: 0, gMir: '1', gDist: '1', gShadow: '1', gCars: 18, gPart: '1' }); Object.assign(PRE.high, { gDetail: '1', gFar: 0, gMir: '2', gDist: '2', gVeg: '1', gShadow: '2', gMin: .8 }); PRE.ultra.gCap = '60'; }
export const LADDER = ['saver', 'vlow', 'low', 'medium', 'high', 'ultra'], GOAL = { saver: 30, vlow: 30, low: 30, medium: 45, high: 60, ultra: 60 };
// Auto climbs these steps one by one: more detail first, then more frames
const STEPS = [['saver', 30], ['vlow', 30], ['low', 30], ['medium', 30], ['medium', 60], ['high', 60], ['ultra', 60]], TOP = COARSE ? 5 : 6;
export const START = COARSE ? 2 : 4;

// Settings from before this menu: the level and the changes on the old Picture page look as they did
export function migrate(all = {}, q = 1) {
  const p = ['low', 'medium', 'high', 'ultra'][clamp(q | 0, 0, 3)], P = PRE[p], o = {}, own = (k, v) => { if (v != null) o[k] = v; }, on = (k, to) => { if (all[k] != null && all[k] !== 'auto') to(+all[k]); }, dpr = globalThis.devicePixelRatio ?? 1;
  if (all.gfxScale != null && +all.gfxScale !== 1) own('gMax', Math.min(dpr, P.gMax) * all.gfxScale); on('gfxShadow', v => own('gShadow', String(v + 1))); on('gfxFar', v => own('gFar', v)); on('gfxAO', v => own('gAO', v)); on('gfxRefl', v => own('gRefl', v ? (q > 1 ? '2' : '1') : '0')); on('gfxVeg', v => own('gVeg', v ? String(Math.max(1, q)) : '0')); on('mirQ', v => own('gMir', String(v + 1)));
  if (all.gfxCars != null && +all.gfxCars !== 1) own('gCars', Math.round(P.gCars * all.gfxCars)); if (all.gfxBloom != null && +all.gfxBloom !== 1) own('gBloom', +all.gfxBloom); if (all.gfxSharp != null && +all.gfxSharp !== .3) own('gSharp', +all.gfxSharp); const c = String(all.gfxCap ?? '0'); if (c !== '0') own('gCap', c === '40' ? '45' : c);
  const keep = Object.keys(o).length; return { ...P, gCap: '0', ...o, gPre: keep ? 'custom' : p, gAdapt: 1 };
}

export class Graphics {
  // o: { prefs, apply(E, changed), say(text), mirrors(d) -> whether anything changed, store(), hint: last Auto step }
  constructor(o) {
    Object.assign(this, o); this.meter = new Meter(); this.k = 1; this.down = 0; this.cool = 0; this.wait = 60; this.calm = 0; this.miss = 0; this.pin = null; this.eff = {}; this.hz = 60; this.hot = ''; this.low = false; this.step = clamp(this.hint ?? START, 0, TOP); this.list = []; this.cut0(); this.battery(); this.pressure();
  }
  get all() { return this.prefs.all; }
  get preset() { return this.pin?.p ?? this.all.gPre; }
  get auto() { return this.preset === 'auto'; }
  // What the player asked for. Presets answer from the table, Custom from the saved values
  want(k) { const p = this.preset; if (p === 'custom' || !(k in PRE.low)) return this.all[k]; const v = PRE[p === 'auto' ? STEPS[this.step][0] : p][k]; return k === 'gCap' && p === 'auto' ? String(STEPS[this.step][1]) : k === 'gMax' ? Math.min(devicePixelRatio, v) : v; }
  // One value by hand turns any preset into Custom, starting from what was shown
  put(k, v) { const A = this.all; if (k === 'gPre') { this.pick(v); return; } if (KEYS.includes(k) && A.gPre !== 'custom') { for (const q of KEYS) A[q] = this.want(q); A.gPre = 'custom'; A.gAdapt = 0; } A[k] = v; this.fresh(); }
  pick(p, { fixed = false } = {}) {
    if (!(p in PRESET)) return; const A = this.all, was = this.preset; this.pin = fixed ? { p } : null; if (fixed) { this.fresh(); return; }
    if (p === 'custom' && was !== 'custom') for (const q of KEYS) A[q] = this.want(q); if (was !== p) { if (p === 'custom') A.gAdapt = 0; else if (was === 'custom') A.gAdapt = 1; if (p === 'auto') this.step = START; } A.gPre = p; this.fresh();
  }
  fresh() { this.k = 1; this.down = 0; this.cut0?.(); this.calm = this.miss = 0; this.wait = 60; this.cool = 6; this.meter.cut(); this.update(); }
  // Temporary savings, mildest first. g: for the graphics chip (refl 0 to 2, mist, shadow), c: for the processor, 0 to 5. They never touch what the player chose
  cut0() { this.g = { refl: 0, mist: 0, shadow: 0 }; this.c = 0; this.pages = 0; }
  // Graphics chip too slow: reflection, mirrors, light beams, shadows. The resolution of the picture comes after these. Only what is on the screen now can save anything
  easeGpu() { const E = this.eff, g = this.g, on = this.uses?.() ?? {}; if (E.gRefl && g.refl < 2 && on.refl) { g.refl++; return true; } if (this.easeMir?.(-1)) return true; if (E.gMist && !g.mist && on.mist) { g.mist = 1; return true; } if (E.gShadow > 0 && !g.shadow) { g.shadow = 1; return true; } return false; }
  // Back again in the opposite order
  backGpu() { const g = this.g; if (g.shadow) { g.shadow = 0; return true; } if (g.mist) { g.mist = 0; return true; } if (this.mirDown?.()) return !!this.easeMir(1); if (g.refl) { g.refl--; return true; } return false; }
  // Processor too slow: far traffic thinks less often, things are hidden and shown in larger steps, less land is prepared per frame, small screens are painted less often, and last fewer vehicles and a shorter view. The resolution stays
  get saving() { const g = this.g; return g.refl || g.mist || g.shadow || this.c || !!this.mirDown?.(); }
  // What a frame is waiting for: 'page', 'chip', or '' when neither is busy for most of it
  bound(load, budget, avg) { const c = load.cpu * budget, g = load.gpu == null ? null : load.gpu * budget; if (c > avg * .78 && (g == null || c >= g)) return 'page'; if (g == null) return 'chip'; return g > avg * .7 ? 'chip' : ''; }
  get adapts() { return !this.pin && (this.auto || !!this.all.gAdapt); }
  // The level that really runs: Auto's step or the preset, less the temporary steps down
  level() { const p = this.preset; if (p === 'custom') return null; const i = LADDER.indexOf(p === 'auto' ? STEPS[this.step][0] : p); return LADDER[Math.max(p === 'saver' ? 0 : Math.min(1, i), i - this.down)]; }
  // Work out what runs now and hand over only what differs
  update() {
    const p = this.level(), E = {}; for (const k in PRE.low) E[k] = p ? (k === 'gCap' ? this.want(k) : PRE[p][k]) : this.all[k]; let cap = +E.gCap; if (this.low) { Object.assign(E, { gMax: Math.min(E.gMax, 1), gShadow: '0', gMir: '0', gCars: Math.min(E.gCars, 6) }); cap = 30; }
    const top = p || this.low ? Math.min(devicePixelRatio, this.low ? E.gMax : Math.max(E.gMax, this.pages)) : +E.gMax; E.cap = cap; { /* savings for now */ const g = this.g, low = k => p ? PRE[LADDER[Math.max(0, LADDER.indexOf(p) - 1)]][k] : null; E.reflK = [1, .75, .55][g.refl]; E.reflN = g.refl > 1 ? 2 : 1; E.mistK = g.mist ? .6 : 1; E.soft = g.shadow; E.save = this.c; if (this.c > 4 && p) for (const k of ['gCars', 'gDist', 'gMir']) E[k] = +E[k] > +low(k) ? low(k) : E[k]; } E.goal = Math.min(p && !this.low ? (this.auto ? cap || 60 : GOAL[p]) : cap || 60, cap || 1e3); E.pr = Math.max(.3, Math.round(top * (E.gDyn && !this.pin ? Math.max(+E.gMin, this.k) : 1) * 40) / 40); E.name = p ? PRESET[p] : 'Custom'; for (const k of ['gDetail', 'gModel', 'gShadow', 'gMir', 'gRefl', 'gVeg', 'gDist', 'gPart', 'gAA', 'gTex', 'gMirHz']) E[k] = +E[k];
    E.blur = this.all.blur; E.post = E.gAA > 0 || E.gAO > 0 || E.gMist > 0 || E.gBloom > 0 || E.gRefl > 0 || E.gSharp > 0 || E.blur > 0; const ch = new Set(Object.keys(E).filter(k => E[k] !== this.eff[k])); if (ch.size) { this.eff = E; this.apply(E, ch); }
  }
  // Frame limit that the screen can show evenly: every frame, every second one, every third one
  every() { const c = this.eff.cap, h = this.hz; if (!c || c >= h * .95) return 1; return Math.max(1, Math.ceil(h / c - .12)); }
  get rate() { return this.hz / this.every(); }
  // One screen refresh passed. Returns whether to draw a frame now. rest: a lower limit for menus
  due(real, rest) {
    if (real > .0035 && real < .05) { const L = this.list; L.push(real); if (L.length >= 90) { L.sort((a, b) => a - b); const r = 1 / L[18]; for (const h of [48, 50, 60, 72, 75, 90, 100, 120, 144, 165, 240]) if (Math.abs(r - h) < h * .05) this.seen = h; if (this.seen && this.seen !== this.hz && (this.seen > this.hz || (this.fewer = (this.fewer ?? 0) + 1) > 6)) { this.hz = this.seen; this.fewer = 0; } L.length = 0; } }
    const c = rest ? Math.min(rest, this.eff.cap || 1e3) : this.eff.cap; if (!c || c >= this.hz * .95) { this.owe = 0; return true; } const step = Math.max(1, Math.ceil(this.hz / c - .12)) / this.hz; this.owe = (this.owe ?? 0) + real; if (this.owe < step - .45 / this.hz) return false; this.owe = Math.min(this.owe - step, step * .5); if (this.owe < 0) this.owe = 0; return true;
  }
  // After every drawn frame: ms since the last one, ms of work in the page, whether the player drives
  frame(ms, cpu, driving) {
    const M = this.meter; if (!driving || document.hidden) { M.cut(); return; } M.add(ms, cpu); if (!this.adapts || !M.tick(ms)) return; const dt = M.span, E = this.eff, goal = Math.min(E.goal, this.rate), budget = 1000 / goal, p95 = M.p95(5), load = M.load(5, budget); this.cool -= dt; if (this.cool > 0 || p95 == null) return;
    const slow = p95 > budget * 1.1 && M.mean(5) > budget * 1.03 || this.hot === 'critical'; if (slow) { this.calm = 0; this.miss += dt; } else { this.miss = Math.max(0, this.miss - dt); this.calm = this.hot === 'serious' ? 0 : this.calm + dt; } // a busy processor is no reason to lower, but one to stay
    const kmin = E.gDyn ? +E.gMin : 1, avg = M.mean(5), why = this.limit = slow ? this.bound(load, budget, avg) : '';
    if (slow) { // the mildest saving that helps what is really too slow; a lower level only when all of them are used up
      if (this.miss < 2.5 || why === '' && this.miss < 12) return; if (why === 'page') { if (this.c < 5) { this.c++; this.fail(); this.update(); this.settle(3); return; } }
      else { if (this.easeGpu()) { this.fail(); this.update(); this.settle(2); return; } if (this.k > kmin + .01) { this.k = Math.max(kmin, this.k * clamp(Math.sqrt(budget / avg), .75, .93)); this.fail(); this.update(); this.settle(3); return; } }
      if (this.miss < 5 || this.preset === 'custom') return; const was = this.level(); if (why === 'page') this.pages = Math.max(this.pages, +PRE[was].gMax); if (this.auto) { if (this.step > 0) { this.fail(true); this.step--; } } else this.down++; if (this.level() === was && !this.auto) { this.down--; return; } if (why !== 'page') this.k = Math.min(1, Math.max(this.k, .85)); this.update(); this.settle(10); if (was !== this.level()) this.say(`Graphics: ${this.eff.name} for now, to keep driving smooth`); this.keep?.(this.step); return;
    }
    // Back up: soon for the resolution, after a calm minute for a level. Without a measured reserve a failed try doubles the wait
    const room = load.gpu == null ? (this.calm >= this.wait) : Math.max(load.gpu, load.cpu) < .72; if (this.k < 1 || this.saving) { if (this.calm < (load.gpu == null ? Math.min(this.wait, 20 * (1 + (this.fails ?? 0))) : 10) || load.gpu != null && !room) return; if (this.k < 1) this.k = Math.min(1, this.k + .08); else if (!this.backGpu() && this.c) this.c--; this.tried = M.now; this.update(); this.settle(3); return; }
    if (this.calm < this.wait || !room) return; if (this.auto) { const nx = STEPS[this.step + 1]; if (this.step >= TOP || !nx || this.low) return; const more = nx[1] / STEPS[this.step][1]; if (more > 1 && Math.max(load.gpu ?? 0, load.cpu) * more > .8 || nx[1] > this.hz * 1.05) return; this.step++; } else if (this.down > 0) { this.down--; if (!this.down) this.pages = 0; } else return;
    this.tried = M.now; this.update(); this.settle(10); if (!this.auto) this.say(this.down ? `Graphics: ${this.eff.name}` : `Graphics back to ${PRESET[this.preset]}`); this.keep?.(this.step);
  }
  fail(tier) { if (this.tried != null && this.meter.now - this.tried < 45) { this.wait = Math.min(960, this.wait * 2); this.fails = Math.min(8, (this.fails ?? 0) + 1); } this.tried = null; }
  settle(s) { this.cool = s; this.miss = this.calm = 0; this.meter.cut(); }
  // Battery and heat: only what the browser really tells us
  async battery() { try { const b = await navigator.getBattery?.(); if (!b) return; const f = () => { this.batt = { level: b.level, plug: b.charging }; const low = b.level <= .2 && !b.charging; if (low !== this.low) { this.low = low; if (this.eff.name) { this.update(); this.meter.cut(); this.say(low ? 'Battery is low: 30 frames and simpler shadows until you charge' : 'Graphics as before'); } } }; f(); b.addEventListener('levelchange', f); b.addEventListener('chargingchange', f); } catch {} }
  pressure() { try { if (!globalThis.PressureObserver) return; const o = new PressureObserver(L => { this.hot = L.at(-1)?.state ?? ''; this.sees = true; }); Promise.resolve(o.observe('cpu', { sampleInterval: 2000 })).catch(() => {}); } catch {} }
  // One honest line on what runs now
  get reduced() { return this.down > 0 || this.k < .99 || this.low || this.g.shadow > 0 || this.g.refl > 1 || this.c > 4; }
  why() { const g = this.g; return [this.low && 'battery is low', this.down > 0 && 'a lower level', this.k < .99 && 'smaller picture', g.refl && 'simpler reflections', this.mirDown?.() && 'simpler mirrors', g.mist && 'simpler light beams', g.shadow && 'simpler shadows', this.c && `processor savings ${this.c} of 5`].filter(Boolean).join(', '); }
  text(w, h) { const E = this.eff, p = this.preset, s = `${E.name}, 3D picture ${w} × ${h}, limit ${E.cap ? Math.round(this.rate) : 'screen rate'}`; const why = [this.low && 'battery is low', this.down > 0 && `level lowered from ${PRESET[p]}`, this.k < .99 && `resolution at ${Math.round(E.pr / Math.max(.01, this.top()) * 100)}%`].filter(Boolean); return s + (why.length ? `. For now: ${why.join(', ')}` : ''); }
  top() { const p = this.level(); return p ? Math.min(devicePixelRatio, PRE[p].gMax) : +this.all.gMax; }
}
