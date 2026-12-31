// Small maths helpers. No rendering imports, so the physics also runs in Node for tests.
// The roads are short and the clock runs fast. The tank empties this many times as fast as the litres on the trip computer say
export const BURN = 8;
export const G0 = 9.81, RPM = 60 / (2 * Math.PI), RHO = 1.2;
export const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const ease = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = a => Math.atan2(Math.sin(a), Math.cos(a));
export const toward = (a, b, step) => a < b ? Math.min(b, a + step) : Math.max(b, a - step);
// Straight-line lookup in a table of [x, y] rows
export const table = (t, x) => { if (x <= t[0][0]) return t[0][1]; for (let i = 1; i < t.length; i++) if (x <= t[i][0]) return lerp(t[i - 1][1], t[i][1], (x - t[i - 1][0]) / (t[i][0] - t[i - 1][0])); return t.at(-1)[1]; };
// Repeatable value noise in metres, -1 to 1. Used for road unevenness.
const hash = (i, j) => { let h = Math.imul(i, 374761393) ^ Math.imul(j, 668265263); h = Math.imul(h ^ h >>> 13, 1274126177); return ((h ^ h >>> 16) >>> 0) / 2147483648 - 1; };
export const bumps = (x, z) => { const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v); return lerp(lerp(hash(i, j), hash(i + 1, j), a), lerp(hash(i, j + 1), hash(i + 1, j + 1), a), b); };
