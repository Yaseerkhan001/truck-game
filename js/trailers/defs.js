// Semi-trailer definitions. SI units. Positions are metres from the kingpin: forward is positive, so most are negative.
// The physics, the drawing, collision, cameras, parking help, lamps and shadows all read the same entry.
const AXLE = { kind: 'air', bag: .20, bump: 12e3, rebound: 27e3, bar: 7.5e5, up: .09, down: .11, unsprung: 750, design: 42000, brake: 18500, spring: 11500 };
const TRI = { ...AXLE, design: 34000, bar: 6.4e5, brake: 16500, spring: 9500 };
const BASE = { cog: 1.15, inertia: { pitch: 3.1, roll: .92, yaw: 3.2 }, track: .93, halfWidth: 1.25, front: .93, back: -9.6, height: 3.9, cda: 1.7, legs: -2.35, axle: AXLE, deck: 1.32, built: true, secure: 'doors' };
const mk = (id, o) => { const d = { id, ...BASE, ...o }; d.len = -d.axles.reduce((s, a) => s + a, 0) / d.axles.length; d.massAt ??= (d.front + d.back) / 2 - .9; d.cargoAt ??= (d.front + d.back) / 2 - .35; d.length = d.front - d.back; return d; };

export const TRAILERS = Object.fromEntries([
  // The painted one the game started with. Its three loads keep their own looks
  mk('haul', { name: 'Painted open body', body: 'haul', axles: [-7, -8.25], mass: 7000, massAt: -5.3, cargoAt: -5.15, cargoH: 2.05, payload: 25000, secure: 'ropes', about: 'High sides, rope and tarpaulin' }),
  mk('box', { name: 'Box trailer', body: 'box', axles: [-7, -8.25], mass: 7600, height: 4.0, cargoH: 2.15, payload: 24000, cda: 1.6, about: '32 ft closed box with swing doors' }),
  mk('reefer', { name: 'Refrigerated trailer', body: 'reefer', front: 1.05, back: -11.1, axles: [-6.95, -8.26, -9.57], axle: TRI, mass: 8900, height: 4.05, cargoH: 2.15, payload: 27000, cda: 1.7, cold: true, about: 'Insulated 40 ft body with its own cooling unit' }),
  mk('curtain', { name: 'Curtain-side trailer', body: 'curtain', front: 1.05, back: -11.1, axles: [-6.95, -8.26, -9.57], axle: TRI, mass: 7400, height: 4.0, cargoH: 2.1, payload: 28000, cda: 1.75, secure: 'straps', about: 'Sliding curtains, loaded from the side' }),
  mk('flat', { name: 'Flatbed trailer', body: 'flat', front: 1.05, back: -11.1, axles: [-6.95, -8.26, -9.57], axle: TRI, mass: 6300, height: 3.4, deck: 1.38, cargoH: 1.95, payload: 29000, cda: 1.2, cog: 1.0, secure: 'straps', about: '40 ft open deck for steel, timber and machines' }),
  mk('container', { name: 'Container chassis', body: 'skeletal', front: 1.05, back: -11.2, axles: [-6.95, -8.26, -9.57], axle: TRI, mass: 5300, height: 3.95, deck: 1.33, cargoH: 2.4, payload: 28000, cda: 1.8, cog: .95, secure: 'locks', tare: 3800, about: 'Skeletal frame with twist locks for one 40 ft box' }),
  mk('fuel', { name: 'Fuel tanker', body: 'tank', skin: 'fuel', front: .85, back: -10.1, axles: [-6.1, -7.41, -8.72], axle: TRI, mass: 7200, height: 3.55, cargoH: 2.2, payload: 24000, cda: 1.35, secure: 'valves', tank: { litres: 29000, density: .835, r: 1.12, cells: 5, baffle: .14 }, about: 'Five compartments with baffles, 29,000 litres' }),
  mk('milk', { name: 'Milk tanker', body: 'tank', skin: 'milk', front: .85, back: -10.1, axles: [-6.1, -7.41, -8.72], axle: TRI, mass: 7000, height: 3.5, cargoH: 2.15, payload: 25000, cda: 1.3, cold: true, secure: 'valves', tank: { litres: 24000, density: 1.03, r: 1.02, cells: 1, baffle: .05 }, about: 'One smooth steel tank without baffles, so the milk moves freely' }),
  mk('water', { name: 'Water tanker', body: 'tank', skin: 'water', front: .85, back: -9.6, axles: [-6.6, -7.9], mass: 6400, height: 3.45, cargoH: 2.1, payload: 23000, cda: 1.35, secure: 'valves', tank: { litres: 23000, density: 1, r: 1.02, cells: 3, baffle: .10 }, about: 'Three compartments, two axles' }),
  mk('cement', { name: 'Cement tanker', body: 'silo', front: .85, back: -9.9, axles: [-6.2, -7.51, -8.82], axle: TRI, mass: 7400, height: 3.75, cargoH: 2.35, payload: 27000, cda: 1.45, cog: 1.35, secure: 'valves', about: 'Three pressure hoppers for loose powder' }),
  mk('low', { name: 'Low-bed trailer', body: 'low', front: 1.0, back: -11.6, axles: [-7.5, -8.81, -10.12], axle: { ...TRI, design: 42000, brake: 18500, spring: 11500 }, mass: 9800, height: 3.6, deck: .98, cargoH: 1.75, payload: 34000, halfWidth: 1.4, cda: 1.6, cog: .85, secure: 'chains', about: 'Gooseneck and a deck under one metre for heavy machines' }),
  mk('tipper', { name: 'Tipper trailer', body: 'tip', front: .85, back: -9.1, axles: [-6.2, -7.5], mass: 7300, height: 3.3, cargoH: 2.05, payload: 26000, cda: 1.6, cog: 1.2, secure: 'tarp', about: 'Half-round steel body that lifts to empty' }),
  mk('logs', { name: 'Logging trailer', body: 'logs', front: .9, back: -10.6, axles: [-7.4, -8.7], mass: 5600, height: 3.6, deck: 1.35, cargoH: 2.15, payload: 26000, cda: 1.6, cog: .95, secure: 'chains', about: 'Four bunks with steel stakes' }),
  mk('cattle', { name: 'Livestock trailer', body: 'cattle', front: .93, back: -9.6, axles: [-7, -8.25], mass: 7900, height: 3.85, cargoH: 1.95, payload: 14000, cda: 1.7, secure: 'doors', about: 'Slatted aluminium sides and a loading ramp' }),
  // Measured and planned, without a model. They need a second hitch, moving parts or car models
  mk('cars', { name: 'Car carrier', body: null, built: false, front: 1.4, back: -12.0, axles: [-8.2, -9.5], mass: 9500, height: 4.6, cargoH: 2.4, payload: 16000, about: 'Two decks' }),
  mk('extend', { name: 'Extendable trailer', body: null, built: false, front: 1.05, back: -18, axles: [-13.2, -14.5, -15.8], mass: 11500, cargoH: 1.9, payload: 36000, about: '13 to 21 m for wind blades and beams' }),
  mk('double', { name: 'Double trailer', body: null, built: false, axles: [-6.5], mass: 5200, cargoH: 2.0, payload: 11000, about: 'Two short trailers with a dolly' }),
  mk('bdouble', { name: 'B-double', body: null, built: false, axles: [-7, -8.3, -9.6], mass: 9000, cargoH: 2.1, payload: 22000, about: 'Second fifth wheel on the first trailer' }),
].map(d => [d.id, d]));
export const BUILT = Object.values(TRAILERS).filter(d => d.built);
export const HAUL = TRAILERS.haul;
