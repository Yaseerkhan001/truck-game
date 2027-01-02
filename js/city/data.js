// The files of a real city: one index, the road graph, the land, and one file per square of the map that is fetched only when the truck comes near.
import { Frame } from './geo.js';
export const sum = a => { let t = 0; return a.map(v => t += v); };
// A line written as differences in centimetres
export const line = a => { const P = []; let x = 0, z = 0; for (let i = 0; i < a.length; i += 2) { x += a[i]; z += a[i + 1]; P.push([x / 100, z / 100]); } return P; };
const fetched = async (u, n = 2, o) => { for (let i = 0; ; i++) try { const r = await fetch(i < n ? u : u.split('?')[0], o); if (!r.ok) throw new Error(`${r.status} ${u}`); return r; } catch (e) { if (i >= n) throw e; await new Promise(f => setTimeout(f, 400 * (i + 1))); } };
export class CityData {
  constructor(base) { this.base = new URL(base.endsWith('/') ? base : base + '/', document.baseURI).href; this.cache = new Map(); this.waiting = new Map(); this.room = 90; this.stats = { fetched: 0, bytes: 0, hits: 0, failed: 0 }; }
  url(f) { return this.base + f + (this.v ? '?v=' + this.v : ''); }
  async open() { // the index is always asked for anew; the rest is named after its version, so that an old copy is never mixed with a new one
    this.index = await (await fetched(this.base + 'index.json', 2, { cache: 'no-cache' })).json(); this.v = `${this.index.made}-${this.index.stamp ?? 0}`; const [roads, land] = await Promise.all(['roads.json', 'land.json'].map(async f => (await fetched(this.url(f))).json())); this.roads = roads; this.land = land; this.frame = new Frame(this.index.frame); if (this.index.real) await Promise.all([this.picture('soil.jpg').then(p => { this.soil = p; }), this.picture('trees.png').then(p => { const a = new Uint8Array(p.n * p.n); for (let i = 0; i < a.length; i++) a[i] = p.data[i * 4]; this.canopy = { n: p.n, a }; })]).catch(e => console.warn('Satellite colours did not load', e.message)); return this;
  }
  // A square picture that covers the map and 116 m around it: numbers of its pixels, north at the top
  async picture(f) { const b = await (await fetched(this.url(f))).blob(), m = await createImageBitmap(b, { colorSpaceConversion: 'none', premultiplyAlpha: 'none' }), c = document.createElement('canvas'); c.width = m.width; c.height = m.height; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(m, 0, 0); m.close(); return { n: c.width, data: x.getImageData(0, 0, c.width, c.height).data }; }
  has(i, j) { return this.index.sectors[`${i}_${j}`] != null; }
  // One square. Kept for a while after use; the one that was not used for longest goes first
  sector(i, j) {
    const k = `${i}_${j}`, c = this.cache.get(k); if (c) { this.cache.delete(k); this.cache.set(k, c); this.stats.hits++; return Promise.resolve(c); } if (!this.has(i, j)) return Promise.resolve(null); let w = this.waiting.get(k); if (w) return w;
    w = fetched(this.url(`s/${k}.json`)).then(r => r.text()).then(t => { this.stats.fetched++; this.stats.bytes += t.length; const d = JSON.parse(t); this.cache.set(k, d); while (this.cache.size > this.room) this.cache.delete(this.cache.keys().next().value); return d; }).catch(e => { this.stats.failed++; console.warn('A part of the map did not load', k, e.message); throw e; }).finally(() => this.waiting.delete(k)); this.waiting.set(k, w); return w;
  }
}
