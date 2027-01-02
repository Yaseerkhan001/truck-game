// Weather as one state shared by sky, light, road, tyres, traffic, wipers and sound: the kinds of weather, wind, lightning, a seeded
// forecast, and the wipers with a record of when each part of the glass was last wiped.
import { clamp, lerp, damp, smooth, rng, noise } from './util.js';

// cover: clouds, rain: 0 to 1, fog: density, grey: overcast light, wind in m/s, gust: share, dust, snow, bolt: lightning strikes per minute
const S = (name, say, o) => ({ name, say, cover: .3, rain: 0, fog: .00013, grey: 0, wind: 2, gust: .3, dust: 0, snow: 0, bolt: 0, ...o });
export const WEATHER = {
  clear: S('Clear', 'Skies clearing', {}), scattered: S('Scattered clouds', 'A few clouds', { cover: .52, fog: .00017, grey: .12, wind: 3 }), cloudy: S('Overcast', 'Clouds gathering', { cover: .82, fog: .00026, grey: .55, wind: 4 }),
  drizzle: S('Drizzle', 'Light drizzle', { cover: .9, rain: .28, fog: .0005, grey: .75, wind: 3 }), rain: S('Monsoon rain', 'Monsoon rain on the way', { cover: .97, rain: .72, fog: .00085, grey: .9, wind: 6, gust: .45 }), downpour: S('Heavy downpour', 'Very heavy rain', { cover: 1, rain: 1, fog: .0021, grey: 1, wind: 9, gust: .5 }),
  storm: S('Thunderstorm', 'Thunderstorm coming', { cover: 1, rain: .95, fog: .0014, grey: 1, wind: 13, gust: .65, bolt: 5 }), mist: S('Morning mist', 'Mist over the road', { cover: .45, fog: .0021, grey: .4, wind: .6 }), fog: S('Dense fog', 'Fog rolling in', { cover: .8, fog: .0062, grey: .8, wind: .4 }),
  windy: S('Strong wind', 'Strong wind. Hold the wheel', { cover: .5, fog: .0002, grey: .15, wind: 16, gust: .55 }), dust: S('Dust storm', 'Dust storm. Slow down', { cover: .7, fog: .0042, grey: .5, wind: 14, gust: .6, dust: 1 }), snow: S('Snow', 'Snow is falling', { cover: .95, fog: .0016, grey: .85, wind: 3, snow: 1 }),
};
const KEYS = ['cover', 'rain', 'fog', 'grey', 'wind', 'gust', 'dust', 'snow', 'bolt'];
// What usually follows what, by month: the monsoon runs from June to September. Snow never comes by itself
const NEXT = { clear: { clear: 3, scattered: 4, windy: .5, mist: .5 }, scattered: { clear: 3, cloudy: 3, scattered: 1, windy: .5 }, cloudy: { scattered: 3, drizzle: 3, rain: 1.5, cloudy: 1 }, drizzle: { cloudy: 2, rain: 3, scattered: 1 }, rain: { drizzle: 3, downpour: 2, storm: 1, cloudy: 1 }, downpour: { rain: 4, storm: 1.5 }, storm: { rain: 4, drizzle: 1 }, mist: { clear: 4, scattered: 2 }, fog: { mist: 4 }, windy: { clear: 2, scattered: 3 }, dust: { windy: 3, clear: 1 }, snow: { cloudy: 1 } };

// Time and weather of a new drive, by chance: [from, to, weight] hours, and how often each weather comes. Two drives in a row never have the same part of the day or the same weather
const PARTS = [[5.6, 7.2, 1.2], [7.2, 11, 2.6], [11, 15.5, 2.4], [15.5, 17.6, 2], [17.6, 19, 1.3], [19, 23.5, 1.6], [23.5, 29.6, .9]], OFTEN = { clear: 4, scattered: 4, cloudy: 2.6, drizzle: 1.6, rain: 2, downpour: .7, storm: .8, mist: 4, fog: .5, windy: 1, dust: .4 };
export function chance(last = {}, r = Math.random) {
  const draw = L => { let t = L.reduce((s, e) => s + e[1], 0) * r(); for (const e of L) if ((t -= e[1]) < 0) return e[0]; return L.at(-1)[0]; };
  const part = draw(PARTS.map((p, i) => [i, i === last.part ? 0 : p[2]])), [a, b] = PARTS[part], hour = (a + (b - a) * r()) % 24, early = hour > 4.5 && hour < 8.5, hot = hour > 11 && hour < 17.6;
  return { part, hour, kind: draw(Object.entries(OFTEN).map(([k, w]) => [k, k === last.kind || (k === 'mist' && !early) || (k === 'dust' && !hot) || (k === 'fog' && hot) ? 0 : w])) };
}
export class Weather {
  constructor(seed = 11) { this.seed = seed; this.r = rng(seed); this.kind = 'clear'; this.auto = false; this.left = 0; this.w = {}; for (const k of KEYS) this.w[k] = WEATHER.clear[k]; this.wet = 0; this.pool = 0; this.white = 0; this.t = 0; this.dir = 4.1; this.wind = { x: 0, z: 0, v: 0, dir: 4.1 }; this.flash = 0; this.next = 9; this.thunder = []; this.calm = false; this.say = () => {}; this.local = { fog: 0, rain: 1, wind: 1 }; }
  set(kind, snap) { this.auto = kind === 'auto'; if (this.auto) { this.left = 0; if (snap) this.pick(9); } else this.kind = WEATHER[kind] ? kind : 'clear'; if (snap) this.snap(); }
  // Starts with this weather at once, then lets it change by itself after some minutes
  begin(kind) { this.set(kind, true); this.auto = true; this.left = 200 + this.r() * 420; }
  snap() { const T = WEATHER[this.kind]; for (const k of KEYS) this.w[k] = T[k]; this.wet = T.rain > .1 ? Math.min(1, .5 + T.rain) : 0; this.pool = smooth(.5, 1, T.rain); this.white = T.snow * .8; }
  pick(hour) { const o = { ...NEXT[this.kind] }, wetS = this.monsoon ?? .5; for (const k in o) { if (WEATHER[k].rain) o[k] *= .4 + wetS * 1.8; if (k === 'mist') o[k] *= hour > 4 && hour < 9 ? 6 : .05; if (k === 'windy' && hour > 11 && hour < 18) o[k] *= 2; } if (hour > 11 && hour < 17 && this.kind === 'windy' && wetS < .3) o.dust = .6; let t = 0; for (const k in o) t += o[k]; t *= this.r(); for (const k in o) if ((t -= o[k]) < 0) { this.kind = k; break; } this.left = 200 + this.r() * 420; return this.kind; }
  // local: what the place adds, for example fog on a wet mountain side, or no rain in a tunnel
  update(dt, hour, local) {
    this.t += dt; if (this.auto && (this.left -= dt) < 0) { const was = this.kind; this.pick(hour); if (this.kind !== was) this.say(WEATHER[this.kind].say); } const T = WEATHER[this.kind], w = this.w; for (const k of KEYS) w[k] = damp(w[k], T[k], k === 'rain' ? .1 : .12, dt); const L = this.local; if (local) for (const k in local) L[k] = damp(L[k], local[k], .5, dt);
    // The road gets wet at the pace of the rain and dries slower under clouds and at night. Water stands only in heavy rain
    const rain = w.rain, day = smooth(6, 9, hour) * (1 - smooth(16, 19, hour)); this.wet = clamp(this.wet + dt * (rain > .06 ? rain * .075 : -(.004 + .010 * day * (1 - w.grey * .6) + Math.min(w.wind, 14) * .0004)), 0, rain > .06 ? Math.max(this.wet, Math.min(1, .35 + rain * 1.1)) : 1); this.pool = clamp(this.pool + dt * (rain > .5 ? (rain - .45) * .05 : -.014), 0, 1); this.white = clamp(this.white + dt * (w.snow * .02 - (w.snow < .1 ? .006 : 0) - rain * .02), 0, 1);
    // Wind turns slowly and comes in gusts. The same numbers repeat for the same seed
    this.dir = 4.1 + noise(this.t / 190, this.seed) * 1.5; const g = noise(this.t / 5.5, this.seed + 7) * .7 + noise(this.t / 1.9, this.seed + 31) * .4, v = Math.max(0, w.wind * L.wind * (1 + g * w.gust * 1.6)); Object.assign(this.wind, { v, dir: this.dir, x: Math.sin(this.dir) * v, z: Math.cos(this.dir) * v });
    // Lightning first, thunder when the sound has come the distance
    this.flash = Math.max(0, this.flash - dt * (this.calm ? 1.2 : 5.5)); if (this.again > 0 && (this.again -= dt) <= 0) this.flash = Math.max(this.flash, this.calm ? .16 : .8); if (w.bolt > .5 && (this.next -= dt) < 0) { this.next = (.35 + this.r() * 1.5) * 60 / w.bolt; const d = 350 + this.r() ** 1.6 * 4800; this.flash = (this.calm ? .22 : 1) * clamp(1.25 - d / 5000, .3, 1); this.again = this.calm ? 0 : .09 + this.r() * .12; this.bolt = { d, a: this.r() * 6.283 }; this.thunder.push({ d, at: this.t + d / 343 }); }
    this.boom = null; if (this.thunder.length && this.thunder[0].at <= this.t) this.boom = this.thunder.shift(); if (this.thunder.length > 1) this.thunder.sort((a, b) => a.at - b.at);
  }
  get fog() { return this.w.fog + this.local.fog; }
  // 0 clear air to 1 dense fog, for drivers
  get blind() { return clamp((this.fog + this.w.rain * .0012 - .0008) / .0055, 0, 1); }
  // Grip loss of standing water at speed: nothing below about 55 km/h
  aqua(v) { return 1 - .42 * this.pool * smooth(15, 30, v); }
}

// Wipers. Position 0 is parked, 1 is the far end. `glass` holds the water on 64 strips across the arc: a wipe empties every strip between
// the last and the present place of the blade, so that slow frames leave no gaps
export const WIPE = [['off', 'Off'], ['auto', 'Automatic'], ['int', 'Intermittent'], ['low', 'Slow'], ['med', 'Medium'], ['high', 'Fast']];
const RATE = { int: 1.35, low: 1.45, med: 1.95, high: 2.6 }; // sweeps per second
export class Wiper {
  constructor() { this.mode = 'auto'; this.p = 0; this.d = 1; this.busy = false; this.wait = 0; this.once = 0; this.jet = 0; this.glass = new Float32Array(64); this.side = 0; this.every = 5; this.worn = 0; this.count = 0; }
  get on() { return this.mode !== 'off' && (this.mode !== 'auto' || this.auto > 0) || this.busy || this.once > 0; }
  cycle(back) { const i = WIPE.findIndex(q => q[0] === this.mode), n = WIPE.length; this.mode = WIPE[(i + (back ? n - 1 : 1)) % n][0]; this.wait = 0; return WIPE.find(q => q[0] === this.mode)[1]; }
  single() { this.once = Math.max(this.once, 1); } wash() { this.jet = 1.1; }
  update(dt, rain, speed) {
    const G = this.glass, was = this.p; this.auto = rain > .82 ? 3 : rain > .5 ? 2 : rain > .12 ? 1 : 0; let m = this.mode === 'auto' ? [null, 'int', 'low', 'high'][this.auto] : this.mode === 'off' ? null : this.mode; const pause = this.mode === 'auto' ? lerp(7, 1.6, clamp((rain - .12) / .38, 0, 1)) : this.every;
    if (this.jet > 0) { this.jet -= dt; if (this.jet <= 0) this.once = 3; } if (!this.busy) { this.wait -= dt; if (this.once > 0 || (m && (m !== 'int' || this.wait <= 0))) { this.busy = true; this.d = 1; } } const rate = RATE[m ?? 'low'] ?? 1.45;
    if (this.busy) { let s = rate * dt; while (s > 0 && this.busy) { const go = this.d > 0 ? 1 - this.p : this.p, k = Math.min(go, s), a = this.p; this.p += this.d * k; s -= k; const lo = Math.min(a, this.p) * 63, hi = Math.max(a, this.p) * 63; for (let i = Math.floor(lo); i <= Math.min(63, Math.ceil(hi)); i++) G[i] = this.worn * .25 + (rain > .1 ? 0 : 0); if (this.p >= 1 - 1e-9) { this.p = 1; this.d = -1; } else if (this.p <= 1e-9 && this.d < 0) { this.p = 0; this.d = 1; this.busy = false; this.wait = pause; this.count++; if (this.once > 0) this.once--; if (this.once > 0 || (m && m !== 'int')) this.busy = true; } } }
    // Rain that lands, water that the wind drives off
    const add = (rain * (.36 + Math.min(speed, 25) * .016) + (this.jet > 0 ? 2.5 : 0)) * dt, dry = (rain < .02 && this.jet <= 0 ? .012 + speed * .0016 : 0) * dt; for (let i = 0; i < 64; i++) G[i] = clamp(G[i] + add - dry * 1.5, 0, 1); this.side = clamp(this.side + add * .8 - dry, 0, 1); this.v = (this.p - was) / Math.max(dt, 1e-4);
  }
}
