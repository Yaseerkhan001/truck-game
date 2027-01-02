// Works out the shapes of one square of buildings beside the game, so that driving stays smooth while the city loads.
import { build } from './shape.js';
addEventListener('message', e => { const { id, list, ys, half } = e.data; try { const o = build(list, ys, half), t = []; for (const m of [o.far, o.shade, ...o.near]) for (const k in m) t.push(m[k].buffer); postMessage({ id, o }, t); } catch (x) { postMessage({ id, error: String(x) }); } });
