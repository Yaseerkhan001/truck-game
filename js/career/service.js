// Workshop service: inspection, honest quotes, one payment, and a service book for every truck.
import { PART, KEYS, FIXED } from '../physics/damage.js';
export const WASH = 250, HELP = 1500, r50 = v => Math.round(v / 50) * 50;
// New parts have a smallest price: a tyre is changed or it is not. Repairs cost what is worn
export const price = (k, v) => { const [, , full, , fresh] = PART[k]; return v <= FIXED && k !== 'oil' ? 0 : k === 'oil' ? full : Math.max(150, r50(full * (fresh ? Math.max(.3, v) : v))); };
export const hours = (k, v) => PART[k][3] * (PART[k][4] ? 1 : .3 + .7 * v);
export const advised = d => KEYS.filter(k => d.p[k] >= .3 || (d.flat && Object.keys(d.flat).some(id => k === (id[0] === 't' ? 'tTyres' : /^a[01]$/.test(id) ? 'tyreF' : 'tyreD'))));
export const word = v => v < .1 ? 'Like new' : v < .3 ? 'Good' : v < .5 ? 'Worn' : v < .7 ? 'Poor' : 'Repair now';
export function quote(d, keys, wash) { const L = keys.filter(k => price(k, d.p[k]) > 0).map(k => ({ k, name: PART[k][0], price: price(k, d.p[k]), h: hours(k, d.p[k]) })); if (wash) L.push({ k: 'wash', name: 'Wash', price: WASH, h: .5 }); return { lines: L, total: L.reduce((s, l) => s + l.price, 0), hours: L.reduce((s, l) => s + l.h, 0) }; }
// Checks, takes the money once, repairs only what was chosen and writes the service book. Returns '' or the reason why not
export function service(C, t, d, keys, wash, odo) {
  const q = quote(d, keys, wash), free = C.v.mode === 'free'; if (!q.lines.length) return 'Choose something first'; if (!free && C.money < q.total) return 'Not enough money'; const id = 'svc:' + C.v.seq++, fix = q.lines.filter(l => l.k !== 'wash'), w = wash ? WASH : 0;
  if (!free) { if (q.total - w) C.post('repair', -(q.total - w), `${t.name}: ${fix.map(l => l.name.toLowerCase()).join(', ')}`.slice(0, 120), id); if (w) C.post('service', -w, `${t.name}: wash`, id + ':w'); }
  d.mend(fix.map(l => l.k)); if (wash) d.dirt = 0; if (t.wear) t.wear = Math.min(t.wear, d.total); (t.book ??= []).unshift({ day: C.day, odo: Math.round(odo), items: q.lines.map(l => l.name), cost: free ? 0 : q.total, h: q.hours }); t.book.length = Math.min(t.book.length, 30); C.pass(q.hours * 60); return '';
}
// Help at the roadside: enough to drive on, never a full repair. null when nothing is wrong
export function rescue(t) {
  const d = t.dmg, L = [], flats = Object.keys(d.flat).length; let cost = HELP; if (flats) { L.push(flats > 1 ? `${flats} tyres changed` : 'Tyre changed'); cost += 2500 * flats; } if (!t.engine && !d.canCrank) { L.push('Batteries charged'); cost += 300; } if (t.fuel < .02) { L.push('40 litres of diesel'); cost += 40 * 110; } const bad = KEYS.filter(k => d.p[k] > .8 && k !== 'oil' && !/lamp|yre|ody|glass/.test(k)); if (bad.length) { L.push(`${bad.length} ${bad.length > 1 ? 'parts' : 'part'} patched`); cost += 1800 * bad.length; } if (t.temp > 108) { L.push('Engine cooled'); cost += 200; } if (!L.length) return null;
  return { L, cost, fix() { for (const id in d.flat) { const k = id[0] === 't' ? 'tTyres' : t.dyn.w[+id.slice(1)]?.steer ? 'tyreF' : 'tyreD'; d.p[k] = Math.min(d.p[k], .6); } d.flat = {}; if (!d.canCrank) d.charge = .5; if (t.fuel < .02) t.fuel = 40 / t.c.tank; for (const k of bad) d.p[k] = .6; if (t.temp > 95) t.temp = 95; } };
}
