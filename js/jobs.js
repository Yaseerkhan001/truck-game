// Jobs: what is on offer at a yard, pay, fines and the delivery bill.
import { rng } from './util.js';
export const CARGO = {
  port: [['Cotton bales', 'tarp', 9, 1], ['Glass bangles', 'tarp', 6, 1.6, true], ['Kitchen steel', 'tarp', 14, 1.15], ['Steel coils', 'tarp', 24, 1.3]],
  mill: [['Sona masoori rice', 'sacks', 16, 1.1], ['Turmeric sacks', 'sacks', 10, 1.25], ['Clay pots', 'tarp', 7, 1.55, true], ['Paddy, full load', 'sacks', 24, 1.25]],
  timber: [['Red bricks', 'bricks', 20, 1.2], ['Roof tiles', 'bricks', 15, 1.35, true], ['Floor tiles', 'bricks', 17, 1.3], ['Granite slabs', 'bricks', 24, 1.35]],
};
export const rs = n => (n < 0 ? '−' : '') + '₹' + Math.abs(Math.round(n)).toLocaleString('en-IN');
export function offers(world, from, seed) {
  const r = rng(seed * 97 + from.length * 13 + from.charCodeAt(0)), a = world.depots.find(d => d.id === from), list = CARGO[from];
  return list.map(([cargo, load, tons, k, fragile], i) => { const o = world.depots.filter(d => d.id !== from), to = o[(i + seed) % o.length], m = Math.abs(world.path.delta(a.s, to.s)); return { cargo, load, tons, fragile: !!fragile, from, to: to.id, toName: to.name, fromName: a.name, dist: m, pay: Math.round((900 + m * 1.15 * k * (1 + tons / 26)) * (.94 + r() * .14) / 50) * 50, par: m / 8.6 + 60 }; });
}
export function bill(job, cargoDamage, time, fines) { const lines = [['Haulage', job.pay]], d = Math.round(job.pay * Math.min(1, cargoDamage * (job.fragile ? 2.4 : 1.3))); if (time < job.par) lines.push(['On time bonus', Math.round(job.pay * .15)]); if (cargoDamage < .005) lines.push(['No damage bonus', Math.round(job.pay * .1)]); else lines.push(['Cargo damage', -d]); if (fines) lines.push(['Fines already paid', 0, fines]); return { lines, total: lines.reduce((a, l) => a + l[1], 0) }; }
