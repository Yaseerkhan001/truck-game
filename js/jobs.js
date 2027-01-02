// Jobs: what is on offer at a yard, pay, fines and the delivery bill.
import { rng } from './util.js';
import { GOODS } from './trailers/cargo.js';
import { TRAILERS } from './trailers/defs.js';
export const CARGO = {
  port: [['Cotton bales', 'tarp', 9, 1], ['Glass bangles', 'tarp', 6, 1.6, true], ['Kitchen steel', 'tarp', 14, 1.15], ['Steel coils', 'tarp', 24, 1.3]],
  mill: [['Sona masoori rice', 'sacks', 16, 1.1], ['Turmeric sacks', 'sacks', 10, 1.25], ['Clay pots', 'tarp', 7, 1.55, true], ['Paddy, full load', 'sacks', 24, 1.25]],
  timber: [['Red bricks', 'bricks', 20, 1.2], ['Roof tiles', 'bricks', 15, 1.35, true], ['Floor tiles', 'bricks', 17, 1.3], ['Granite slabs', 'bricks', 24, 1.35]],
  belagavi: [['Foundry castings', 'tarp', 22, 1.3], ['Cotton bales', 'tarp', 9, 1], ['Kunda sweets', 'tarp', 6, 1.6, true], ['Machine tools', 'tarp', 18, 1.35, true]],
  sugar: [['Sugar, 50 kg bags', 'sacks', 24, 1.2], ['Jaggery blocks', 'sacks', 14, 1.25], ['Sugar for export', 'sacks', 25, 1.25]],
  khanapur: [['Red bricks', 'bricks', 20, 1.2], ['Mangalore roof tiles', 'bricks', 15, 1.4, true], ['Clay pots', 'tarp', 7, 1.55, true]],
  ponda: [['Cashew nuts', 'sacks', 12, 1.45], ['Coconuts', 'sacks', 15, 1.15], ['Kokum syrup crates', 'tarp', 9, 1.5, true]],
  kakati: [['Parcels for the coast', 'tarp', 9, 1.35], ['Aluminium coils', 'tarp', 22, 1.3], ['Cement bags', 'sacks', 24, 1.15], ['Tractor parts', 'tarp', 14, 1.35]],
  panaji: [['Fresh fish on ice', 'tarp', 9, 1.6, true], ['Vegetables', 'sacks', 12, 1.3], ['Red stone blocks', 'bricks', 24, 1.15], ['Floor tiles', 'bricks', 17, 1.3, true]],
  quarry: [['Granite blocks', 'bricks', 24, 1.4], ['Paving stone', 'bricks', 20, 1.35]],
  camp: [['Bamboo bundles', 'tarp', 12, 1.5], ['Forest honey jars', 'tarp', 6, 1.9, true], ['Firewood', 'tarp', 16, 1.4]],
  mine: [['Ore samples and machines', 'tarp', 18, 1.5], ['Stone slabs', 'bricks', 24, 1.45]],
  udy: [['Foundry castings', 'tarp', 20, 1.3], ['Machine tools', 'tarp', 16, 1.35, true], ['Valves and pumps', 'tarp', 12, 1.3]],
  fdy: [['Pig iron', 'bricks', 22, 1.25], ['Hydraulic parts', 'tarp', 14, 1.4], ['Engine blocks', 'tarp', 20, 1.3]],
  sta: [['Cement bags', 'sacks', 24, 1.15], ['Fertiliser bags', 'sacks', 22, 1.2], ['Parcels by rail', 'tarp', 9, 1.35]],
  sha: [['Shahapur sarees', 'tarp', 6, 1.7, true], ['Cotton yarn', 'tarp', 9, 1.2], ['Power loom parts', 'tarp', 12, 1.35]],
  frt: [['Kunda sweets', 'tarp', 6, 1.6, true], ['Groceries', 'sacks', 12, 1.2], ['Vegetables', 'sacks', 12, 1.3]],
  brk: [['Red bricks', 'bricks', 20, 1.2], ['Roof tiles', 'bricks', 15, 1.35, true], ['Clay pots', 'tarp', 7, 1.55, true]],
  zuari: [['Fertiliser bags', 'sacks', 24, 1.2], ['Dried fish', 'sacks', 10, 1.3], ['Glass panes', 'tarp', 8, 1.7, true], ['Edible oil drums', 'tarp', 18, 1.3]],
};
// What each kind of yard sends out besides its first load
const SHIPS = { udy: ['machine', 'steelware', 'coils', 'pipes', 'rods', 'parcels'], fdy: ['machine', 'coils', 'rods', 'steelware', 'pipes', 'cement'], sta: ['cement', 'parcels', 'rice', 'sugar', 'rods', 'export', 'tiles'], sha: ['cotton', 'furniture', 'parcels', 'machine', 'export'], frt: ['veg', 'parcels', 'furniture', 'medicine', 'milk', 'rice', 'water'], brk: ['bricks', 'tiles', 'sand', 'gravel', 'granite', 'cement'], quarry: ['gravel', 'granite', 'sand', 'gravel'], camp: ['timber', 'veg', 'timber', 'cashew'], mine: ['gravel', 'sand', 'granite', 'machine'], belagavi: ['machine', 'steelware', 'coils', 'parcels', 'milk', 'cotton', 'pipes', 'furniture', 'export', 'rods', 'cement'], sugar: ['sugar', 'water', 'veg', 'cattle', 'export'], khanapur: ['cane', 'timber', 'granite', 'sand', 'gravel', 'milk', 'tiles', 'veg', 'cattle'], ponda: ['mango', 'fish', 'medicine', 'parcels', 'furniture', 'water', 'cashew', 'granite'], kakati: ['parcels', 'machine', 'coils', 'rods', 'cement', 'furniture', 'pipes', 'medicine', 'export', 'cotton'], panaji: ['fish', 'veg', 'mango', 'cashew', 'furniture', 'parcels', 'water', 'tiles', 'granite', 'milk'], zuari: ['import', 'export', 'fish', 'diesel', 'petrol', 'coils', 'machine', 'cement', 'medicine', 'rods', 'roller'], port: ['export', 'import', 'coils', 'fish', 'diesel', 'cotton', 'parcels', 'petrol', 'machine', 'medicine'], mill: ['rice', 'turmeric', 'pots', 'milk', 'veg', 'mango', 'cattle', 'water', 'furniture', 'cement'], timber: ['timber', 'bricks', 'tiles', 'granite', 'sand', 'gravel', 'pipes', 'cement', 'roller'] };
export const rs = n => (n < 0 ? '−' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');
export function offers(world, from, seed) {
  const r = rng(seed * 97 + from.length * 13 + from.charCodeAt(0)), a = world.depots.find(d => d.id === from), list = CARGO[from];
  const own = SHIPS[from] ?? SHIPS.port, mix = [list[(seed * 3) % list.length]]; if (list[mix.length - 1]) { for (let i = 0, k = Math.floor(r() * own.length); mix.length < 5 && i < own.length * 2; i++, k += 1 + Math.floor(r() * 2)) { const id = own[k % own.length], g = GOODS[id], t = g.on[Math.floor(r() * g.on.length)], T = TRAILERS[t]; if (mix.some(m => m[5] === id) || T.length > (world.map.maxTrailer ?? 99)) continue; mix.push([g.name, g.look === 'inside' ? 'tarp' : g.look, Math.min(Math.round(g.tons[0] + (g.tons[1] - g.tons[0]) * r()), Math.floor(T.payload / 1000)), 1.02 + Math.min(.6, g.value / 6e5) + (g.fragile ? .2 : 0) + (g.danger || g.wide ? .25 : 0), (g.fragile ?? 0) > .5, id, t]); } }
  return mix.map(([cargo, load, tons, k, fragile, item, trailer = 'haul'], i) => { const o = world.depots.filter(d => d.id !== from), to = o[(i + seed) % o.length], m = world.distance(a, to); return { cargo, load, tons, fragile: !!fragile, item, trailer, from, to: to.id, toName: to.name, fromName: a.name, dist: m, pay: Math.round((900 + m * 1.15 * k * (1 + tons / 26)) * (.94 + r() * .14) / 50) * 50, par: m / 8.6 + 60 }; });
}
export function bill(job, cargoDamage, time, fines, park, tolls) { const lines = [['Haulage', job.pay]], d = Math.round(job.pay * Math.min(1, cargoDamage * (job.fragile ? 2.4 : 1.3))); if (time < job.par) lines.push(['On time bonus', Math.round(job.pay * .15)]); if (cargoDamage < .005) lines.push(['No damage bonus', Math.round(job.pay * .1)]); else lines.push(['Cargo damage', -d]); if (park?.[1]) lines.push(park); if (tolls) lines.push(['Tolls already paid', 0, tolls]); if (fines) lines.push(['Fines already paid', 0, fines]); return { lines, total: lines.reduce((a, l) => a + l[1], 0) }; }
