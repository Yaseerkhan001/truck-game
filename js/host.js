// One lasting handle for "the world", so that every part of the game keeps working when the map changes underneath it.
export function hostOf(first) {
  let cur = first, bound = new Map(); const KEEP = ['onHit', 'onEvent', 'who', 'tall', 'force'];
  const h = new Proxy({}, { get(_, k) { if (k === 'cur') return cur; const v = cur[k]; if (typeof v !== 'function' || KEEP.includes(k)) return v; let b = bound.get(k); if (!b || b.f !== v) bound.set(k, b = { f: v, g: v.bind(cur) }); return b.g; }, set(_, k, v) { if (k === 'cur') { for (const q of KEEP) if (cur[q] !== undefined) v[q] = cur[q]; cur = v; bound = new Map(); } else cur[k] = v; return true; }, has: (_, k) => k in cur }); return h;
}
