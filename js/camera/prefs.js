// Camera and view settings: one list with every range and default. Saving, loading, the menu and the presets all read it.
// SHARED settings apply to every truck. TRUCK settings are kept separately for each truck model.
import { clamp } from '../util.js';

export const num = (name, min, max, step, def, unit = '', tip = '') => ({ name, min, max, step, def, unit, tip });
export const flag = (name, def, tip = '') => ({ name, def, flag: true, tip });
export const pick = (name, def, list, tip = '') => ({ name, def, list, tip });

export const SHARED = {
  // Head movement
  headOn: flag('Head movement', 1, 'The driver leans and bobs with the forces from the physics'),
  headAmt: num('Head movement intensity', 0, 2, .05, 1, '×'),
  headBrake: num('Movement when braking and accelerating', 0, 2, .05, 1, '×'),
  headTurn: num('Movement in corners', 0, 2, .05, 1, '×'),
  headVib: num('Camera vibration', 0, 2, .05, 1, '×', 'Engine shake and rough road'),
  horizon: num('Horizon stabilization', 0, 1, .05, .3, '', 'Takes the cab’s rocking out of the view'),
  calm: flag('Motion sickness reduction', 0, 'Less movement, a level horizon and a steady field of view'),
  // Looking around
  lookSens: num('Mouse sensitivity', .2, 3, .05, 1, '×'),
  lookSpeed: num('Look-around speed', .4, 2.5, .05, 1, '×', 'Keys, gamepad and the return to centre'),
  lookInvert: flag('Invert up and down', 0),
  lookAuto: flag('Look ahead again by itself', 1),
  lookWait: num('Wait before looking ahead', .5, 10, .5, 2.5, 's'),
  lookTurn: num('Look into turns', 0, 1, .05, .35),
  lookLock: flag('Look with the mouse without holding a button', 0, 'Click the road to start, Escape to stop'),
  scrSize: num('Screen size', 5, 90, 1, 24, 'in', 'Corner to corner'),
  scrDist: num('Distance from your eyes to the screen', 20, 300, 5, 60, 'cm'),
  // Changing cameras
  camTime: num('Camera transition time', .1, 2, .05, .6, 's'),
  camInstant: flag('Instant camera switching', 0),
  cabOnly: flag('Cabin camera only', 0, 'Outside views are switched off'),
  wear: pick('Wear and damage', 'real', [['off', 'Off'], ['easy', 'Reduced'], ['real', 'Realistic']], 'How fast parts wear and how much knocks break'),
  // Chase camera
  chaseStiff: num('Camera stiffness', .3, 2, .05, 1, '×', 'Lower is smoother, higher follows tighter'),
  chaseAuto: flag('Line up behind the truck again', 1, 'Off keeps the angle you turned to'),
  chaseSpeed: flag('Move back a little at speed', 1),
  chaseRev: flag('Raise the view when reversing', 1),
  // Speed
  fovSpeed: num('Wider view at speed', 0, 1, .05, .4),
  blur: num('Motion blur', 0, 1, .05, 0),
  // Weather
  flashLow: flag('Softer lightning', 0, 'No bright flashes in thunderstorms'),
  wipeEvery: num('Wiper pause', 2, 15, 1, 5, 's', 'Time between two wipes on the intermittent setting'),
  // Picture. 'As chosen' follows the graphics level in the main menu
  gfxScale: num('Sharpness of the picture', .5, 1.5, .05, 1, '×', 'Render scale. Lower is faster'),
  gfxShadow: pick('Shadows', 'auto', [['auto', 'As chosen'], ['0', 'Low'], ['1', 'Medium'], ['2', 'High']]),
  gfxFar: pick('Shadows in the distance', 'auto', [['auto', 'As chosen'], ['0', 'Off'], ['1', 'On']]),
  gfxAO: pick('Shade in corners', 'auto', [['auto', 'As chosen'], ['0', 'Off'], ['1', 'On']]),
  gfxRefl: pick('Reflections on wet roads', 'auto', [['auto', 'As chosen'], ['0', 'Off'], ['1', 'On']]),
  gfxVeg: pick('Grass and near trees', 'auto', [['auto', 'As chosen'], ['0', 'Low'], ['1', 'Full']]),
  gfxCars: num('Traffic', 0, 1.5, .1, 1, '×', 'Number of vehicles around you'),
  gfxBloom: num('Glow of lights', 0, 2, .1, 1, '×'),
  gfxSharp: num('Sharpening', 0, 1, .05, .3),
  gfxCap: pick('Frame limit', '0', [['0', 'Screen rate'], ['60', '60'], ['40', '40'], ['30', '30']], 'The browser always waits for the screen, so there is no tearing'),
  // Sound levels
  sndMaster: num('Overall volume', 0, 1, .05, .8),
  sndEngine: num('Engine and gearbox', 0, 1.5, .05, 1, '×'),
  sndRoad: num('Tyres and road', 0, 1.5, .05, 1, '×'),
  sndTraffic: num('Traffic and horns', 0, 1.5, .05, 1, '×'),
  sndWorld: num('Towns, birds and water', 0, 1.5, .05, 1, '×'),
  sndWeather: num('Wind, rain and thunder', 0, 1.5, .05, 1, '×'),
  sndCab: num('Inside the cab', 0, 1.5, .05, 1, '×', 'Wipers, relays, rain on the roof, ventilation'),
  sndUi: num('Messages and buttons', 0, 1.5, .05, 1, '×'),
  // Mirrors
  mirQ: pick('Mirror quality', 'auto', [['auto', 'Automatic'], ['0', 'Low'], ['1', 'Medium'], ['2', 'High'], ['3', 'Ultra']]),
  crew: pick('Driver in the truck', 'all', [['all', 'Always'], ['out', 'From outside only'], ['off', 'Hidden']], 'The person at the wheel, with hands and arms in the cab view'),
  mirHud: flag('Mirrors on the screen', 0, 'Shows both mirrors at the edges of the picture'),
  mirSize: num('Size of the mirrors on the screen', .6, 1.6, .05, 1, '×'),
  // Reversing and parking
  parkCam: flag('Reversing camera', 1, 'Opens when you select reverse'),
  parkLines: flag('Parking lines', 1),
  parkDyn: flag('Lines that bend with the steering', 1),
  parkAngle: flag('Trailer angle picture', 1),
  parkDist: flag('Distance sensors', 1),
  parkBeep: flag('Distance beeps', 1),
  loading: pick('Loading and unloading', 'full', [['full', 'Load, check the ties, unload'], ['quick', 'Quick']]),
  hookMan: flag('Couple the trailer step by step', 0, 'Legs, cables and lock are one key press each'),
  // Screen
  hud: pick('Information on the screen', 'full', [['full', 'Everything'], ['nav', 'Map and task'], ['dash', 'Speed and gear'], ['min', 'Only messages'], ['off', 'None']]),
};

export const TRUCK = {
  seat: num('Driver seat height', -.06, .08, .005, 0, 'm'),
  seatz: num('Driver seat distance', -.10, .10, .005, 0, 'm', 'Forward is closer to the wheel'),
  wheel: num('Steering wheel height', -.04, .04, .005, 0, 'm'),
  eyeY: num('Camera height', -.12, .14, .005, 0, 'm'),
  eyeZ: num('Camera distance', -.12, .30, .005, 0, 'm', 'Forward is closer to the windscreen'),
  eyeX: num('Seat offset left or right', -.20, .20, .005, 0, 'm'),
  tilt: num('Camera angle', -15, 15, .5, 0, '°'),
  fov: num('Field of view', 40, 85, 1, 0, '°', 'Vertical angle'), // 0 means the truck's own value
  chase: pick('Chase preset', 'standard', [['close', 'Close chase'], ['standard', 'Standard chase'], ['extended', 'Extended chase'], ['full', 'Full trailer view'], ['high', 'High chase'], ['side', 'Side portrait']]),
  chaseDist: num('Chase camera distance', .5, 2, .05, 1, '×'),
  chaseH: num('Chase camera height', -2, 4, .1, 0, 'm'),
  chaseEl: num('Chase camera angle', -8, 25, .5, 0, '°'),
  chaseFov: num('Chase field of view', 35, 80, 1, 54, '°'),
  hoodFov: num('Hood field of view', 40, 85, 1, 62, '°'), roofFov: num('Roof field of view', 40, 85, 1, 60, '°'), bumperFov: num('Bumper field of view', 40, 85, 1, 62, '°'),
  wheelFov: num('Wheel field of view', 30, 75, 1, 48, '°'), trailerFov: num('Trailer field of view', 40, 95, 1, 72, '°'), freeFov: num('Free camera field of view', 25, 85, 1, 58, '°'), topFov: num('Top-down field of view', 25, 60, 1, 42, '°'),
};
export const GLASS = { L: 'Left main', LW: 'Left wide-angle', R: 'Right main', RW: 'Right wide-angle', F: 'Front', K: 'Kerb' }; // names of the mirrors that can be adjusted

const check = (d, v) => d.flag ? (v ? 1 : 0) : d.list ? (d.list.some(q => q[0] === String(v)) ? String(v) : d.def) : Number.isFinite(+v) ? (d.def === 0 && +v === 0 ? 0 : clamp(+v, d.min, d.max)) : d.def;
const fill = (D, o = {}) => { const r = {}; for (const k in D) r[k] = k in o ? check(D[k], o[k]) : D[k].def; return r; };

// Driving experience presets. They set the same switches the player can change one by one, never anything hidden.
export const PRESETS = {
  casual: { name: 'Casual', text: 'Automatic gearbox, strong steering help, parking aids, mirrors on the screen and a calm camera.', level: 'easy', mode: 'auto', ctl: { help: 1, back: 1.15 },
    view: { wear: 'easy', headOn: 1, headAmt: .5, headBrake: .6, headTurn: .6, headVib: .5, horizon: .6, lookAuto: 1, mirHud: 1, hud: 'full', parkCam: 1, parkLines: 1, parkDyn: 1, parkAngle: 1, parkDist: 1, parkBeep: 1, loading: 'quick', hookMan: 0 } },
  real: { name: 'Realistic', text: 'Physical cabin and head movement, working mirrors, little steering help and any gearbox.', level: 'normal', mode: null, ctl: { help: .6, back: 1 },
    view: { wear: 'real', headOn: 1, headAmt: 1, headBrake: 1, headTurn: 1, headVib: 1, horizon: .3, lookAuto: 1, mirHud: 0, hud: 'full', parkCam: 1, parkLines: 1, parkDyn: 1, parkAngle: 0, parkDist: 1, parkBeep: 1, loading: 'full', hookMan: 0 } },
  hard: { name: 'Hardcore simulation', text: 'Manual gearbox with clutch, no driving aids, no parking lines, mirrors on the truck only.', level: 'expert', mode: 'manual', ctl: { help: 0, back: 1 },
    view: { wear: 'real', headOn: 1, headAmt: 1, headBrake: 1, headTurn: 1, headVib: 1, horizon: 0, lookAuto: 0, mirHud: 0, hud: 'min', parkCam: 0, parkLines: 0, parkDyn: 0, parkAngle: 0, parkDist: 0, parkBeep: 0, loading: 'full', hookMan: 1 } },
};

// Saved form: { all: {...}, trucks: { id: {...} }, cam: 'chase', at: { chase: {...} } }
export class ViewPrefs {
  constructor(saved = {}, old = {}) {
    this.all = fill(SHARED, saved.all); this.trucks = {}; this.cam = saved.cam ?? 'cabin'; this.preset = saved.preset ?? 'real'; this.at = saved.at ?? {};
    for (const id in saved.trucks ?? {}) this.trucks[id] = this.one(saved.trucks[id]);
    // Seat and mirror angles from versions that kept one set for every truck
    if (!saved.trucks && old && Object.keys(old).length) this.old = { seat: old.seat, seatz: old.seatz, wheel: old.wheel, glass: { L: [old.ly || 0, old.lp || 0], LW: [old.ly || 0, old.lp || 0], R: [old.ry || 0, old.rp || 0], RW: [old.ry || 0, old.rp || 0] } };
  }
  one(o = {}) { const r = fill(TRUCK, o), g = o.glass ?? {}; r.glass = {}; for (const k in GLASS) r.glass[k] = [0, 1].map(i => clamp(+(g[k]?.[i]) || 0, -.35, .35)); r.fit = Array.isArray(o.fit) && o.fit.length === 3 && o.fit.every(Number.isFinite) ? o.fit : null; return r; }
  truck(id) { return this.trucks[id] ??= this.one(this.old ?? {}); }
  // What a camera remembers about itself: angle, zoom, chosen wheel and so on
  recall(id, mode, def) { const a = this.at[id]?.[mode]; const r = { ...def }; if (a) for (const k in def) if (typeof a[k] === typeof def[k] && (typeof a[k] !== 'number' || Number.isFinite(a[k]))) r[k] = a[k]; return r; }
  keep(id, mode, v) { (this.at[id] ??= {})[mode] = v; }
  toJSON() { return { all: this.all, trucks: this.trucks, cam: this.cam, at: this.at, preset: this.preset }; }
  snapshot() { return JSON.stringify(this); }
  restore(s) { const o = JSON.parse(s); this.all = Object.assign(this.all, fill(SHARED, o.all)); for (const id in o.trucks) Object.assign(this.truck(id), this.one(o.trucks[id])); this.at = o.at ?? {}; this.cam = o.cam; this.preset = o.preset; }
  defaults(id) { Object.assign(this.all, fill(SHARED)); Object.assign(this.truck(id), this.one()); }
}
