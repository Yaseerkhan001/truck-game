// Vehicle physics data. SI units: metres, kilograms, seconds, newtons, watts. Torque in Nm, angles in radians.
// makeConfig() turns a truck spec plus its `phys` block into one complete set of numbers, filling gaps from DEFAULTS.
import { table } from './maths.js';

const E = (idle, cut, curve) => ({ idle, cut, curve });
export const DEFAULTS = {
  tractor: { frontShare: .70, cog: 1.02, inertia: { yaw: 2.35, pitch: 1.65, roll: .85 }, hitchH: 1.17, cda: 5.6, drive: .93, halfWidth: 1.25, height: 3.8 },
  engine: { ...E(600, 2300, [[600, .5], [1000, 1], [1450, 1], [1900, .75], [2300, 0]]), torque: 2500, litres: 12, inertia: 3, friction: [[500, .10], [1200, .125], [2300, .2]], na: .45, spool: .8, boost: 2.2, brake: 1200, eff: .47, accessory: 35, cool: { cap: 7e5, fan: 5200, air: 180, share: .24 } },
  gearbox: { type: 'amt', first: 0, crawlers: [], reverse: [-13], range: 6, shift: 1, clutch: 1.35 },
  retarder: null, // { stages, torque at the propshaft, power limit }
  steer: { ratio: 18, lock: .82, rate: .72, lateral: 3.6 },
  front: { kind: 'leaf', stiff: 285e3, bump: 9e3, rebound: 21e3, bar: 2.6e5, up: .085, down: .10, unsprung: 700, design: 34000, brake: 19000 },
  rear: { kind: 'air', bag: .21, bump: 12e3, rebound: 27e3, bar: 5.2e5, up: .095, down: .12, unsprung: 1200, design: 32000, brake: 19500, spring: 13000 },
  tag: { kind: 'air', bag: .21, bump: 9e3, rebound: 20e3, bar: 2.2e5, up: .095, down: .12, unsprung: 750, design: 24000, brake: 15000, spring: 0 },
  tyre: { k: 9.2e5, dual: 1.75, damp: 2600, inertia: 11, load: 34000, sens: .10 },
  cab: { pitch: [1.45, .32], roll: [1.35, .34], heave: [1.55, .5], arm: 1.35 }, // natural frequency in Hz, damping ratio
  air: { cutIn: 10.6, cutOut: 12.2, fill: .055, litres: [30, 30, 40] },
  fuel: { x: 1.9 }, limiter: 90,
};
// Semi-trailer shared by both trucks. Positions are metres behind the kingpin (negative = towards the rear).
export const TRAILER = { len: 7.6, axles: [-7, -8.25], mass: 7000, massAt: -5.3, cog: 1.15, cargoAt: -5.15, cargoH: 2.05, inertia: { pitch: 3.1, roll: .92, yaw: 3.2 }, track: .93, halfWidth: 1.25, front: .93, back: -9.6, height: 3.9, cda: 1.7,
  axle: { kind: 'air', bag: .20, bump: 12e3, rebound: 27e3, bar: 7.5e5, up: .09, down: .11, unsprung: 750, design: 42000, brake: 18500, spring: 11500 } };

const over = (a, b) => { const o = { ...a }; for (const k in b) o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && !Array.isArray(a[k]) ? over(a[k], b[k]) : b[k]; return o; };

export function makeConfig(spec) {
  const c = over(DEFAULTS, spec.phys ?? {}), R = spec.wheelR;
  c.axles = (spec.phys?.axles ?? spec.axles).map(a => { const base = a.steer ? c.front : a.small ? c.tag : c.rear; return { ...base, ...a, track: a.track ?? (a.steer ? 1.035 : a.small ? 1.03 : .927), R, name: a.steer ? 'front' : a.small ? 'tag' : 'rear' }; });
  c.R = R; c.wb = spec.wb; c.hitch = spec.hitch; c.mass = spec.mass; c.tank = spec.tank; c.final = spec.final;
  const E = c.engine; E.peak = E.torque; E.full = rpm => E.peak * Math.max(0, table(E.curve, rpm)); E.drag = rpm => E.peak * table(E.friction, rpm) * .45;
  // Forward gears: crawlers first, then the normal gears. Names are what the dashboard shows.
  const B = c.gearbox; B.list = [...B.crawlers.map((r, i) => ({ r, name: 'C' + (i + 1), crawl: true })), ...spec.gears.map((r, i) => ({ r, name: String(i + 1), main: Math.floor((i % B.range) / 2) + 1, high: i >= B.range, split: i % 2 ? 'high' : 'low' }))];
  if (spec.box) { Object.assign(B, spec.box); }
  B.rev = B.reverse.map((r, i) => ({ r, name: 'R' + (i + 1) }));
  let best = 0; for (let r = 600; r <= E.cut; r += 25) best = Math.max(best, E.full(r) * r / 9549.3); E.kW = best;
  return c;
}
