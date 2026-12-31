// Mechanical damage by part. The overall figure is what the workshop repairs and the game saves.
import { clamp } from './maths.js';
export const PARTS = ['engine', 'tyres', 'suspension', 'steering', 'brakes', 'body'], WEIGHT = [.22, .14, .16, .14, .14, .20];
export class Damage {
  constructor() { this.p = Object.fromEntries(PARTS.map(k => [k, 0])); this.side = 1; }
  get total() { return Math.min(1, PARTS.reduce((s, k, i) => s + this.p[k] * WEIGHT[i], 0)); }
  set total(v) { const t = this.total; if (v <= 0) for (const k of PARTS) this.p[k] = 0; else if (t < 1e-6) for (const k of PARTS) this.p[k] = v; else for (const k of PARTS) this.p[k] = clamp(this.p[k] * v / t, 0, 1); }
  add(k, v) { this.p[k] = clamp(this.p[k] + v, 0, 1); }
  // A knock at `f` metres ahead of the drive axle. e: impact speed after the bumpers have soaked up the first part. k: share of the full momentum
  hit(e, f, wb, trailer, side, k = 1) { const s = (e * e * .008 + e * .012) * k; this.add('body', s * 1.6); if (trailer) { this.add('brakes', s * .4); this.add('tyres', s * .4); return; } if (f > wb - .2) { this.add('engine', s * 1.3); this.add('steering', s * 1.2); this.add('suspension', s * .6); } else { this.add('suspension', s); this.add('tyres', s); this.add('brakes', s * .8); } this.side = Math.sign(side) || 1; }
}
