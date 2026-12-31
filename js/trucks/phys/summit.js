// Physics data for the Himadri Summit 770: 16.4 litre V8, 770 metric hp (566 kW), 3,700 Nm from 1,000 to 1,450 rpm.
// Engine figures follow the design brief. The rest are typical values for a heavy European tractor unit.
export default {
  tractor: { frontShare: .69, cog: 1.02, cda: 4.9 },
  engine: { idle: 600, cut: 2300, torque: 3700, litres: 16.4, inertia: 4.6, na: .42, spool: .85, boost: 2.4, brake: 1750, eff: .478, accessory: 45, curve: [[500, .40], [700, .62], [850, .84], [1000, 1], [1450, 1], [1600, .914], [1800, .812], [1900, .765], [2100, .55], [2300, 0]], friction: [[500, .085], [1200, .105], [1800, .15], [2300, .2]], cool: { cap: 8.5e5, fan: 4200, air: 250, share: .27 } },
  gearbox: { crawlers: [18.9, 14.9], reverse: [-17.6, -13.9, -4.05], range: 6, shift: 1 },
  retarder: { stages: 5, torque: 4100, power: 5e5 },
  steer: { ratio: 18, lock: .66, rate: .72, lateral: 3.6 },
};
// Torque converter gearbox offered in the garage
export const AUTOMATIC = { type: 'at', crawlers: [], range: 9, shift: 1, clutch: 1.35, reverse: [-6.7], list: [5.9, 3.4, 2.35, 1.75, 1.32, 1, .78].map((r, i) => ({ r: r * 1.2, name: String(i + 1) })) };
