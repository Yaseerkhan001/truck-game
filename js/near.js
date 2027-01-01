// The nearest few things of a long list, found in one pass and without making anything new. The result is ordered from near to far.
export class Nearest {
  constructor(k) { this.k = k; this.n = 0; this.item = new Array(k).fill(null); this.d = new Float64Array(k); }
  clear() { this.n = 0; return this; }
  // d: squared distance
  add(o, d) { let i = this.n; if (i === this.k) { if (d >= this.d[i - 1]) return; i--; } else this.n++; while (i > 0 && this.d[i - 1] > d) { this.d[i] = this.d[i - 1]; this.item[i] = this.item[i - 1]; i--; } this.d[i] = d; this.item[i] = o; }
}
