// How often things on the screen are refreshed. Small pictures (round map, dashboard screens) take turns: one per frame at most, the one that waited longest first,
// because painting and sending several of them in the same frame is a visible stumble.
export class Turns {
  constructor() { this.L = []; this.done = 0; }
  // every: seconds between two refreshes now, 0 for not needed. run returns false when there was nothing to paint, then the next one may go
  add(name, every, run) { const e = { name, every, run, wait: 1e9 }; this.L.push(e); return e; }
  soon() { for (const e of this.L) e.wait = 1e9; }
  step(dt) {
    for (const e of this.L) e.wait += dt; for (let n = 0; n < this.L.length; n++) { let best = null, most = 1; for (const e of this.L) { const s = e.every(); if (s && e.wait / s >= most) { most = e.wait / s; best = e; } } if (!best) return; const s = best.every(); best.wait = Math.min(best.wait % s, s * .5); if (best.run() !== false) { this.done++; return; } }
  }
}
// Text and styles on the page: written only when they differ from what is there, so that the browser has nothing to lay out again
export const text = (e, v) => { v = String(v); if (e._text !== v) { e._text = v; e.textContent = v; } };
export const style = (e, k, v) => { const c = e._style ??= {}; if (c[k] !== v) { c[k] = v; e.style[k] = v; } };
