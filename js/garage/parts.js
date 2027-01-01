// Workshop catalogue: every part with its price, what it does to the truck, and which parts fit together.
import { makeConfig } from '../physics/config.js';
import { AUTOMATIC } from '../trucks/phys/summit.js';
// slot: [title, group, needs a rebuild of the physics, choices { id: [name, price, note] }]
const one = (n, g, phys, items, more) => ({ n, g, phys, items, ...more });
export const GROUPS = [['drive', 'Engine and axles'], ['body', 'Body'], ['paint', 'Paint'], ['wheels', 'Wheels'], ['cab', 'Cabin']];
export const SUMMIT = {
  engine: one('Engine', 'drive', 1, { e620: ['12.8 litre, 620 hp', 240000, 'Lighter and saves diesel'], std: ['16.4 litre V8, 770 hp', 420000, 'Comes with the truck'], e860: ['16.4 litre V8, 860 hp', 690000, 'Needs two driven axles for its torque'] }),
  gearbox: one('Gearbox', 'drive', 1, { amt: ['14-speed automated', 160000, ''], at: ['7-speed torque converter', 230000, 'Soft pulling away, a little more diesel'] }),
  final: one('Axle ratio', 'drive', 1, { std: ['2.92, all-round', 60000, ''], fast: ['2.59, long distance', 60000, 'Lower engine speed on the highway'], low: ['3.42, mountain', 60000, 'More pull on ghats, lower top speed'] }),
  retarder: one('Retarder', 'drive', 1, { none: ['None', 0, 'Brakes only. Saves 120 kg'], std: ['Five stages, 4,100 Nm', 110000, ''], big: ['Five stages, 5,200 Nm', 170000, 'For long descents with heavy loads'] }),
  brakes: one('Brakes', 'drive', 1, { std: ['Standard discs', 45000, ''], big: ['Large discs', 95000, 'More brake torque and more metal to take the heat'] }),
  front: one('Front suspension', 'drive', 1, { leaf: ['Leaf springs', 40000, ''], air: ['Air suspension', 90000, 'Softer ride, needs a 4x2 or 6x2'] }),
  chassis: one('Chassis', 'drive', 1, { '4x2': ['4x2 tractor', 350000, ''], '6x2': ['6x2, steered lift axle', 470000, ''], '6x4': ['6x4 heavy haul', 560000, ''], '8x4': ['8x4 heavy haul', 720000, ''] }),
  tank: one('Fuel tanks', 'drive', 1, { single: ['One tank, 450 l', 22000, ''], twin: ['Two tanks, 900 l', 48000, ''], long: ['Long range, 1,300 l', 82000, 'Does not fit the 8x4'] }),
  grille: one('Grille', 'body', 0, { peaks: ['Summit bars', 14000, ''], mesh: ['Black honeycomb', 12000, ''], chrome: ['Chrome bars', 19000, ''] }),
  bar: one('Bull bar', 'body', 0, { none: ['None', 0, ''], low: ['Low bull bar', 28000, ''] }),
  roofbar: one('Roof lights', 'body', 0, { none: ['None', 0, ''], lights: ['Four lamp roof bar', 32000, ''] }),
  visor: one('Sun visor', 'body', 0, { dark: ['Smoked', 9000, ''], paint: ['In body colour', 11000, ''], none: ['None', 0, ''] }),
  horns: one('Roof horns', 'body', 0, { none: ['None', 0, ''], twin: ['Two trumpets', 7000, ''], four: ['Four trumpets', 13000, ''] }),
  skirts: one('Side skirts', 'body', 1, { open: ['Open tanks', 0, ''], full: ['Aero side skirts', 52000, 'Less air drag'] }),
  stacks: one('Exhaust', 'body', 0, { low: ['Twin side pipes', 16000, ''], stack: ['Chrome stacks', 38000, ''] }),
  flaps: one('Mud flaps', 'body', 0, { black: ['Plain black', 1500, ''], sign: ['With the company sign', 3500, ''], none: ['None', 0, ''] }),
  mirrors: one('Mirrors', 'body', 0, { glass: ['Mirror glass', 18000, ''], digital: ['Digital mirror cameras', 64000, ''] }),
  decal: one('Company sign on the doors', 'body', 0, { none: ['None', 0, ''], mark: ['Your company name', 6000, 'Uses the name and sign from the Company page'] }),
  plate: { n: 'Number plate', g: 'body', text: 14, price: 1200 },
  paint: one('Colour', 'paint', 0, { kaveri: ['Kaveri blue', 45000, ''], silver: ['Monsoon silver', 45000, ''], crimson: ['Sindoor red', 45000, ''], pearl: ['Pearl white', 52000, ''], night: ['Midnight black', 45000, ''], saffron: ['Saffron', 45000, ''], green: ['Nilgiri green', 45000, ''], own: ['Your own colour', 60000, 'Pick any colour'] }),
  hex: { n: 'Your own colour', g: 'paint', colour: 1, price: 0, when: o => o.paint === 'own' },
  finish: one('Finish', 'paint', 0, { metal: ['Metallic', 12000, ''], gloss: ['Plain gloss', 0, ''], pearl: ['Pearl', 26000, ''], matte: ['Matte', 30000, ''] }),
  design: one('Pattern', 'paint', 0, { plain: ['One colour', 0, ''], two: ['Two-tone', 18000, ''], stripe: ['Waist stripe', 12000, ''], wave: ['Rising sweep', 22000, ''], band: ['Three bands', 16000, ''] }),
  hex2: { n: 'Second colour', g: 'paint', colour: 1, price: 0, when: o => (o.design ?? 'plain') !== 'plain' },
  rims: one('Wheels', 'wheels', 0, { forged: ['Forged alloy, ten hole', 96000, ''], spoke: ['Milled alloy, eight window', 112000, ''], steel: ['Painted steel', 42000, ''], chrome: ['Chromed, ten hole', 138000, ''], black: ['Black, eight window', 118000, ''] }),
  tyres: one('Tyres', 'wheels', 1, { std: ['All-round', 88000, ''], eco: ['Low rolling', 99000, 'Saves diesel, a little less grip in the wet'], mud: ['Block tread', 108000, 'More grip on dirt and mud, more rolling resistance'] }),
  interior: one('Leather', 'cab', 0, { tan: ['Tan leather', 38000, ''], black: ['Black leather', 38000, ''], cream: ['Cream leather', 44000, ''] }),
  curtain: one('Curtains', 'cab', 0, { blue: ['Blue', 4000, ''], red: ['Deep red', 4000, ''], green: ['Green', 4000, ''], gold: ['Gold', 5500, ''] }),
  amb: one('Cabin night light', 'cab', 0, { cool: ['Cool white', 3000, ''], amber: ['Amber', 3000, ''], red: ['Red', 3000, ''], blue: ['Blue', 3000, ''], violet: ['Violet', 3000, ''] }),
  accessory: one('Dashboard', 'cab', 0, { none: ['Plain', 0, ''], garland: ['Marigold garland', 600, ''] }),
  drive: one('Steering side', 'cab', 0, { rhd: ['Right-hand drive', 65000, ''], lhd: ['Left-hand drive', 65000, ''] }),
};
const pick = (...k) => Object.fromEntries(k.map(q => [q, SUMMIT[q]]));
export const CATALOG = { summit: SUMMIT, ghatraja: { final: SUMMIT.final, brakes: SUMMIT.brakes, tyres: SUMMIT.tyres } };
export const BASE = { engine: 'std', gearbox: 'amt', final: 'std', retarder: 'std', brakes: 'std', front: 'leaf', tyres: 'std', finish: 'metal', design: 'plain', visor: 'dark', horns: 'none', flaps: 'black', decal: 'none', curtain: 'blue', amb: 'cool', hex: '#1f6fb2', hex2: '#f1ede2' };
export const LABOUR = { drive: 9000, body: 2500, paint: 6000, wheels: 3000, cab: 3500 };
// Two parts that cannot go together, with the reason in plain words
export function clash(o) {
  const bad = []; if (o.engine === 'e860' && ['4x2', '6x2'].includes(o.chassis)) bad.push(['engine', 'The 860 hp engine needs a 6x4 or 8x4 chassis']); if (o.final === 'fast' && ['6x4', '8x4'].includes(o.chassis)) bad.push(['final', 'The 2.59 axle is made for one driven axle only']);
  if (o.front === 'air' && ['6x4', '8x4'].includes(o.chassis)) bad.push(['front', 'Air suspension in front needs a 4x2 or 6x2 chassis']); if (o.tank === 'long' && o.chassis === '8x4') bad.push(['tank', 'The long tank has no room beside the second steered axle']); if (o.engine === 'e620' && o.chassis === '8x4') bad.push(['engine', 'The 620 hp engine is too small for the 8x4']); if (o.gearbox === 'at' && o.engine === 'e860') bad.push(['gearbox', 'The torque converter gearbox takes up to 3,700 Nm']); return bad;
}
const ok = (v, re) => re.test(v ?? '');
// Bring saved or typed settings into the catalogue again. Unknown parts fall back to the standard ones
export function clean(cat, defaults, o) { const r = { ...BASE, ...defaults }; for (const k in cat) { const c = cat[k], v = o?.[k]; if (v == null) continue; if (c.items ? c.items[v] : c.colour ? ok(v, /^#[0-9a-f]{6}$/i) : typeof v === 'string') r[k] = c.text ? v.toUpperCase().replace(/[^A-Z0-9 -]/g, '').slice(0, c.text) : v; } return r; }
// What the change from one build to another costs. Parts bought before belong to the truck: fitting them again costs only the work
export function quote(cat, was, now, owned = []) { const lines = [], work = new Set(); for (const k in cat) { const c = cat[k]; if (was[k] === now[k] || (c.when && !c.when(now))) continue; const key = `${k}:${now[k]}`, it = c.items?.[now[k]], had = !c.colour && c.items && owned.includes(key); const p = had ? 0 : it ? it[1] : c.price ?? 0; lines.push({ k, name: c.n, to: it ? it[0] : now[k], price: p, had }); work.add(c.colour || ['decal', 'plate'].includes(k) ? 'paint' : c.g); } const labour = [...work].reduce((s, g) => s + LABOUR[g], 0); return { lines, labour, parts: lines.reduce((s, l) => s + l.price, 0), total: lines.reduce((s, l) => s + l.price, 0) + labour }; }
// The same truck with its chosen parts, as numbers for the physics
export function tune(spec, model, o = {}) {
  const p = spec.phys ?? {}, q = { ...p, engine: { ...p.engine }, tractor: { ...p.tractor }, tyre: { ...p.tyre } }, s = { ...spec, phys: q }; let kg = 0;
  if (model === 'summit') {
    if (o.engine === 'e620') { Object.assign(q.engine, { torque: 3000, litres: 12.8, inertia: 3.7, brake: 1350, accessory: 38, eff: .488 }); kg -= 260; } if (o.engine === 'e860') { Object.assign(q.engine, { torque: 4100, boost: 2.7, brake: 1850, eff: .474, cool: { ...q.engine.cool, air: 275, fan: 4700 } }); kg += 40; }
    if (o.retarder === 'none') { q.retarder = null; kg -= 120; } if (o.retarder === 'big') { q.retarder = { stages: 5, torque: 5200, power: 6e5 }; kg += 35; }
    if (o.front === 'air') { q.front = { ...q.front, kind: 'air', bag: .21, bump: 9e3, rebound: 20e3, bar: 3e5, spring: 0 }; kg += 45; } s.tank = { single: 450, twin: 900, long: 1300 }[o.tank] ?? spec.tank; kg += { single: -70, long: 55 }[o.tank] ?? 0; if (o.skirts === 'full') { q.tractor.cda = (q.tractor.cda ?? 5.6) * .94; kg += 85; } if (o.roofbar === 'lights') q.tractor.cda *= 1.015; if (o.bar === 'low') kg += 70; s.box = o.gearbox === 'at' ? AUTOMATIC : null;
  }
  const f = { fast: 2.59 / 2.92, low: 3.42 / 2.92 }[o.final]; if (f) s.final = spec.final * f; if (o.brakes === 'big') { q.front = { ...q.front, brake: 23000 }; q.rear = { ...q.rear, brake: 22500 }; q.bigDiscs = true; kg += 60; } if (o.tyres === 'eco') Object.assign(q.tyre, { roll: .84, wet: .95 }); if (o.tyres === 'mud') Object.assign(q.tyre, { roll: 1.22, loose: 1.24, wet: .98 }); s.mass = spec.mass + kg; return s;
}
// Numbers for the workshop panel, worked out from the same data the driving uses
export function facts(spec, tons = 25) {
  const c = makeConfig(spec), G = c.gearbox.list, m = spec.mass + 7000 + tons * 1000, R = c.R, top = Math.min(...G.map(g => g.r)), low = Math.max(...G.map(g => g.r)), v = 80 / 3.6, F = .0062 * (c.tyre.roll ?? 1) * m * 9.81 + .6 * (c.tractor.cda + 1.2) * v * v, T = c.engine.peak * low * c.final * c.tractor.drive * .85;
  return { kW: c.engine.kW, hp: c.engine.kW * 1.35962, Nm: c.engine.peak, mass: spec.mass, tank: c.tank, rpm80: v / R * top * c.final * 9.5493, top: Math.min(1900 / 9.5493 / (top * c.final) * R * 3.6, 140), grade: Math.min(T / R / (m * 9.81), .45), l100: F * 1e5 / ((c.engine.eff * .87) * 42.8e6) / .835 + 3, axles: (spec.axles ?? spec.phys?.axles ?? [1, 1]).length, wb: spec.wb };
}
