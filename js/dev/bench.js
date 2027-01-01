// Repeatable measurements of the game: the same places, traffic seed, weather, hour and driver every time.
// Loaded only when asked for: open the game with ?bench (see tools/perf/README.md). It only uses window.GAME, so it can measure older versions too.
const rng = seed => { let s = seed >>> 0; return () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
// map, road ('' = the one road of the first map), start in metres, side of the road, hour, weather, camera, speed in km/h, vehicles
export const SCENES = {
  menu: { text: 'Main menu', map: 'highway', menu: 1 },
  yard: { text: 'Nandipura Goods Yard', map: 'highway', yard: 1, hour: 9, weather: 'clear', cam: 'chase', v: 6 },
  cabin: { text: 'Cabin with mirrors', map: 'highway', road: '', s: 2600, lat: -1.85, hour: 9.5, weather: 'clear', cam: 'cabin', v: 50 },
  chase: { text: 'Chase camera', map: 'highway', road: '', s: 2600, lat: -1.85, hour: 9.5, weather: 'clear', cam: 'chase', v: 50 },
  highway: { text: 'Highway', map: 'goa', road: 'nh', s: 900, lat: -5.4, hour: 11, weather: 'clear', cam: 'chase', v: 60 },
  hairpins: { text: 'Mountain hairpin bends', map: 'goa', road: 'ghat', s: 300, lat: -1.8, hour: 16, weather: 'clear', cam: 'cabin', v: 28 },
  traffic: { text: 'Dense traffic', map: 'goa', road: 'nh', s: 500, lat: -5.4, hour: 18, weather: 'clear', cam: 'chase', v: 40, cars: 40 },
  rain: { text: 'Heavy monsoon rain', map: 'goa', road: 'ghat', s: 900, lat: -1.8, hour: 15, weather: 'rain', cam: 'cabin', v: 28 },
  night: { text: 'Night', map: 'goa', road: 'nh', s: 900, lat: -5.4, hour: 21.5, weather: 'clear', cam: 'cabin', v: 50 },
  rainnight: { text: 'Rain at night', map: 'goa', road: 'nh', s: 900, lat: -5.4, hour: 21.5, weather: 'rain', cam: 'chase', v: 50 },
  reverse: { text: 'Reversing with a trailer', map: 'highway', road: '', s: 3000, lat: -1.85, hour: 10, weather: 'clear', cam: 'cabin', v: -6 },
  slow: { text: 'Catching up at 10 pictures a second', map: 'goa', road: 'nh', s: 900, lat: -5.4, hour: 11, weather: 'clear', cam: 'chase', v: 50, dt: .1 },
};
// Steers along a road, one side of it, at a wanted speed
function driver(P, lat, kmh) {
  return t => {
    const back = kmh < 0, n = P.nearest(t.x, t.z, 200); if (!n) return { gas: 0, brake: 1, steer: 0, hand: false, analog: true, any: true }; const want = Math.abs(kmh) / 3.6, L = 7 + Math.abs(t.v) * .8, q = P.at(n.s + L, lat); let e = back ? 0 : Math.atan2(q.x - t.x, q.z - t.z) - t.yaw; e = Math.atan2(Math.sin(e), Math.cos(e)); let k = 0; for (let a = 0; a < 60; a += 10) k = Math.max(k, Math.abs(P.at(n.s + a).k ?? 0));
    const v = Math.min(want, Math.sqrt(1.5 / Math.max(k, 1e-4))), now = Math.abs(t.v); return { gas: now < v - .1 ? Math.min(1, (v - now) * .5 + .3) : 0, brake: now > v + .6 ? Math.min(.8, (now - v) * .22) : 0, steer: 0, angle: back ? .12 : Math.max(-1, Math.min(1, Math.atan(t.c.wb * 2 * Math.sin(e) / L) / t.c.steer.lock)), analog: true, hand: false, any: true };
  };
}
const q = (L, p) => L.length ? L[Math.min(L.length - 1, Math.ceil(L.length * p) - 1)] : 0, mean = L => L.reduce((a, b) => a + b, 0) / Math.max(1, L.length), r2 = x => Math.round(x * 100) / 100;
export const stats = L => { const s = [...L].sort((a, b) => a - b), w = Math.max(1, Math.ceil(s.length / 100)); return { mean: r2(mean(s)), p50: r2(q(s, .5)), p95: r2(q(s, .95)), p99: r2(q(s, .99)), max: r2(s.at(-1) ?? 0), fps: r2(1000 / Math.max(.001, mean(s))), low: r2(1000 / Math.max(.001, mean(s.slice(-w)))) }; };

export async function place(G, name) {
  const S = SCENES[name]; Math.random = rng(4711); G.drive = null; if (G.world.map.id !== S.map) { if (G.state === 'drive') G.openMenu(false); if (G.job) G.endFree(); await G.setMap(S.map); }
  if (S.menu) { if (G.state === 'drive') G.openMenu(false); return S; }
  if (!G.job) { G.freeDrive(); } const W = G.world, T = G.truck; if (G.state !== 'drive') G.resume(); G.drive = null; G.sky.weather = S.weather; G.sky.air.set(S.weather, true); G.sky.hour = S.hour; G.gfx.pin && (G.traffic.max = S.cars ?? G.E.gCars);
  let P = W.path, lat = S.lat; if (S.road) P = W.net.byId[S.road].path; if (P.nearest == null) P.nearest = (x, z, R) => { const n = W.net.near(x, z, R, T.y, {}); return n && n.road.path === P ? n : null; };
  if (S.yard) { const d = W.depots.find(d => d.name.startsWith('Nandipura')), b = d.bay; G.link.clear(); T.reset(b.x + Math.sin(b.yaw) * 3, b.z + Math.cos(b.yaw) * 3, b.yaw); } else { const p = P.at(S.s, lat); G.link.clear(); T.reset(p.x, p.z, Math.atan2(p.tx, p.tz)); }
  T.trailerOn = true; T.engine = true; T.park = false; T.fuel = 1; G.traffic.r = rng(99); G.traffic.people.r = rng(98); W.stream(T, G.E.gVeg, true, G.E.gDist); G.traffic.reset(T.x, T.z); G.cams.set(S.cam, true); G.cams.snap(); if (G.tick.first !== undefined) G.tick.first = undefined;
  G.drive = S.yard ? () => ({ gas: 0, brake: .3, steer: 0, hand: false, analog: true, any: true }) : driver(P, lat, S.v); if (S.v < 0) T.select?.('R'); else T.select?.('D'); return S;
}
// Time of the named parts. The parts are wrapped from outside and put back afterwards
function watch(G) {
  const T = {}, undo = [], inside = []; const wrap = (o, k, n) => { if (!o?.[k]) return; const own = Object.hasOwn(o, k), f = o[k]; o[k] = function (...a) { const t = performance.now(), me = { c: 0 }; inside.push(me); const r = f.apply(this, a); inside.pop(); const d = performance.now() - t; if (inside.length) inside.at(-1).c += d; T[n] = (T[n] ?? 0) + d - me.c; return r; }; undo.push(() => own ? o[k] = f : delete o[k]); };
  const W = G.world.cur ?? G.world; wrap(G.truck, 'step', 'physics'); wrap(G.link, 'step', 'physics'); wrap(G.traffic, 'update', 'traffic'); wrap(W, 'stream', 'streaming'); wrap(W.rocks, 'update', 'streaming'); wrap(G.mirrors, 'draw', 'mirrors'); wrap(G.mirrors, 'overlay', 'overlay'); wrap(G.park, 'draw', 'parking'); wrap(G.mirrorRoad, 'render', 'reflection'); wrap(G.renderer.shadowMap, 'render', 'shadows'); wrap(G.post, 'pass', 'post'); wrap(G.post.bloom, 'render', 'post'); wrap(G.sound, 'update', 'sound'); wrap(G.maps, 'small', 'map'); wrap(G.rig.interior, 'draw', 'dashboard'); wrap(G.sky, 'update', 'sky'); wrap(G.spray, 'update', 'effects'); wrap(G.cams, 'update', 'cameras'); wrap(W, 'update', 'world');
  return { T, stop() { for (const f of undo.reverse()) f(); } };
}
// Orders and triangles of whole frames, every pass counted
function counter(G) { const I = G.renderer.info, was = I.autoReset; I.autoReset = false; I.reset(); return { take() { const r = { calls: I.render.calls, tris: I.render.triangles }; I.reset(); return r; }, stop() { I.autoReset = was; } }; }
// Step the game by hand: n frames of dt seconds. draw: picture every so many frames. nogpu: leave the drawing orders out, so that only the work of the page is timed
export function run(G, S, { seconds = 60, dt = S.dt ?? 1 / 60, draw = 1, nogpu = false, parts = true, finish = false } = {}) {
  const gl = G.renderer.getContext(), undo = []; if (nogpu) { for (const k of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced', 'clear', 'generateMipmap', 'blitFramebuffer', 'drawBuffers']) { const own = Object.hasOwn(gl, k), f = gl[k]; gl[k] = () => {}; undo.push(() => own ? gl[k] = f : delete gl[k]); } const x = gl.getExtension('WEBGL_multi_draw'); if (x) for (const k of ['multiDrawElementsWEBGL', 'multiDrawArraysWEBGL']) { const f = x[k]; x[k] = () => {}; undo.push(() => x[k] = f); } }
  const w = parts ? watch(G) : null, c = counter(G), ticks = [], draws = [], all = [], calls = [], tris = [], n = Math.round(seconds / dt), px = new Uint8Array(4), adv = G.advance ?? (d => { const m = Math.max(1, Math.ceil(d / .05 - .001)); for (let i = 0; i < m; i++) G.tick(d / m); }); let hit = 0;
  for (let i = 0; i < n; i++) { if (S.hour != null) G.sky.hour = S.hour; const a = performance.now(); adv(dt); const b = performance.now(); let e = b; if (i % draw === 0) { G.draw(Math.min(dt, .05)); if (finish) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); e = performance.now(); draws.push(e - b); const k = c.take(); calls.push(k.calls); tris.push(k.tris); all.push(e - a); } ticks.push(b - a); if (!isFinite(G.truck.x)) hit++; }
  w?.stop(); c.stop(); for (const f of undo) f(); const I = G.renderer.info, out = { frames: n, drawn: draws.length, frame: stats(all), tick: stats(ticks), draw: stats(draws), calls: Math.round(mean(calls)), callsMax: Math.max(...calls), tris: Math.round(mean(tris)), geometries: I.memory.geometries, textures: I.memory.textures, programs: I.programs.length, bad: hit, kmh: Math.round(G.truck.kmh), cars: G.traffic.list.length };
  if (w) { out.parts = {}; for (const k in w.T) out.parts[k] = r2(w.T[k] / (['physics', 'traffic', 'streaming', 'sound', 'sky', 'effects', 'cameras', 'world', 'map', 'dashboard'].includes(k) ? n : draws.length)); } return out;
}
// On a real screen: let the game run by itself and read its own measurements
export async function live(G, name, seconds = 60) {
  const S = await place(G, name); G.manual = true; if (!S.menu) run(G, S, { seconds: 1, draw: 15, parts: false }); G.manual = false; const P = G.perf; P?.set?.(true); await wait(1500); P?.clear?.(); const L = []; let last = 0, sum = 0, n = 0, calls = 0, tris = 0;
  await new Promise(done => { const f = t => { if (last) { L.push(t - last); sum += t - last; } last = t; if (S.hour != null) G.sky.hour = S.hour; if (P) { calls += P.calls; tris += P.tris; n++; } if (sum > seconds * 1000) return done(); requestAnimationFrame(f); }; requestAnimationFrame(f); });
  const own = P?.report?.(); P?.set?.(!!G.prefs.all.gMon); return { name, text: S.text, seconds: Math.round(sum / 1000), frame: stats(L), calls: Math.round(calls / Math.max(1, n)), tris: Math.round(tris / Math.max(1, n)), own };
}
const wait = ms => new Promise(r => setTimeout(r, ms));
// The page behind ?bench: every place for a while, then a table to copy. Nothing is saved meanwhile
export async function page(G) {
  const Q = new URLSearchParams(location.search), sec = +Q.get('seconds') || 60, list = Q.get('bench') ? Q.get('bench').split(',').filter(k => SCENES[k]) : ['menu', 'yard', 'cabin', 'chase', 'reverse', 'highway', 'hairpins', 'traffic', 'rain', 'night', 'rainnight'], preset = Q.get('quality') ?? G.gfx.preset, box = document.createElement('div'), out = [];
  box.style.cssText = 'position:fixed;right:12px;top:12px;z-index:99;max-width:min(760px,94vw);max-height:90vh;overflow:auto;background:#0a0f14ee;color:#e8eef3;font:13px/1.5 ui-monospace,monospace;padding:12px;border-radius:8px;white-space:pre'; document.body.append(box);
  const f = (v, d = 1) => v == null ? '-' : v.toFixed(d), head = 'Place                          fps  low 1%   p50   p95   p99  page  chip  orders  triangles', line = r => `${r.text.padEnd(28).slice(0, 28)} ${f(r.frame.fps, 0).padStart(5)} ${f(r.frame.low, 0).padStart(7)} ${f(r.frame.p50).padStart(5)} ${f(r.frame.p95).padStart(5)} ${f(r.frame.p99).padStart(5)} ${f(r.own?.cpu50).padStart(5)} ${f(r.own?.gpu).padStart(5)} ${String(r.calls).padStart(7)} ${r.tris.toLocaleString('en-IN').padStart(10)}`;
  if (Q.get('quality')) G.gfx.pick(preset); const gl = G.renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'), who = x ? gl.getParameter(x.UNMASKED_RENDERER_WEBGL) : 'unknown', show = t => { box.textContent = [`Ghat Raja measurement, ${preset}, ${gl.drawingBufferWidth} x ${gl.drawingBufferHeight}`, who, 'Times in ms. page: work of the processor, chip: graphics chip (- where the browser does not tell)', '', head, ...out.map(line), '', t].join('\n'); };
  for (const [i, k] of list.entries()) { show(`${i + 1} of ${list.length}: ${SCENES[k].text}, ${sec} seconds. Please leave this tab in front`); out.push(await live(G, k, sec)); } G.openMenu?.(false); show('Ready. This text can be selected and copied. Open the game without ?bench to play'); window.BENCH = out; return out;
}
