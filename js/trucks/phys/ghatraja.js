// Physics data for the painted Ghat Raja: older 9.8 litre six, about 290 hp, leaf springs all round, exhaust brake only.
export default {
  axles: [{ z: 3.7, steer: 1, track: 1.03 }, { z: 0, dual: 1, drive: 1, track: .927 }],
  tractor: { frontShare: .62, cog: 1.05, cda: 7 },
  engine: { idle: 600, cut: 2300, torque: 1150, litres: 9.8, inertia: 2.4, na: .55, spool: .7, boost: 1.5, brake: 620, eff: .43, accessory: 25, curve: [[500, .5], [800, .82], [1000, .95], [1200, 1], [1500, 1], [1800, .93], [2100, .82], [2300, 0]], friction: [[500, .13], [1200, .17], [2300, .26]], cool: { cap: 5e5, fan: 3300, air: 120, share: .26 } },
  gearbox: { crawlers: [], reverse: [-13], range: 6, shift: 1.25 },
  retarder: { stages: 2, torque: 0, power: 1 },
  rear: { kind: 'leaf', stiff: 520e3, bump: 16e3, rebound: 34e3, bar: 1.5e5, up: .08, down: .09, unsprung: 1150, design: 42000, brake: 17000, spring: 12000 },
  front: { stiff: 250e3, brake: 15000, design: 30000 },
  steer: { ratio: 20, lock: .64, rate: .62, lateral: 3.4 }, limiter: 80,
};
