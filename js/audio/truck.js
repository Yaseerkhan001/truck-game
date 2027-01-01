// The voice of the player's truck, made of recordings of real trucks only. Loops recorded at several engine speeds play side by side and in step;
// the physics decide which are heard: engine speed, load, boost, engine brake, retarder, gear changes, air pressure. Nothing here is synthesised,
// and nothing synthesised takes the place of a recording that is missing.
import { clamp, lerp, smooth } from '../util.js';
import { Clips } from './clips.js';
import { BANKS, SHARED } from './banks.js';

// How each truck is mixed. cab: how much the closed cab lets through (Hz), its loudness, and its own resonance (Hz, width, dB). at: where engine and exhaust sit (m ahead, m up)
export const MIX = {
  summit: { level: .92, cab: { lp: 820, g: .48, res: [74, 1.1, 4.5] }, eng: [3.4, 1.3], exh: [1.6, 2.6], turbo: .5, rattle: .05, bright: -7 },
  ghatraja: { level: 1, cab: { lp: 1500, g: .58, res: [112, 1.3, 3.5] }, eng: [4.0, 1.4], exh: [.6, .9], turbo: .75, rattle: .5, bright: -4 },
};
const LAYERS = ['load', 'light', 'coast', 'brake'], LOUD = { load: 1, light: .74, coast: .56, brake: 1.02 };
export const filesOf = id => { const B = BANKS[id], out = []; const walk = v => { if (!v) return; if (typeof v === 'object') { if (v.f) out.push(v.f); for (const k in v) if (typeof v[k] === 'object') walk(v[k]); } }; walk(B); return [...new Set(out)]; };
export const SHAREDFILES = [...new Set(Object.values(SHARED).flat().filter(Boolean).map(q => q.f))];

export class TruckVoice {
  // S: the Sound that owns the context, the buses and the panners. say: told when a recording is missing
  constructor(S, say = () => {}) {
    this.S = S; this.c = S.c; this.say = say; this.id = ''; this.turn = 0; this.loops = []; this.beds = {}; this.last = {}; this.ready = false; this.clips = new Clips(S.c, f => this.lost(f)); this.missing = []; this.live = new Set(); this.r0 = 0;
    const { G, F, bus } = S; this.pE = S.pan(bus.engine, 9, 500, true); this.pX = S.pan(bus.exhaust, 9, 500, true); this.pT = S.pan(bus.turbo, 8, 500, true); this.pG = S.pan(bus.gear, 8, 500, true); this.pA = S.pan(bus.air, 8, 500, true); this.pH = S.pan(bus.horn, 12, 700, true); this.pans = [this.pE, this.pX, this.pT, this.pG, this.pA, this.pH];
    // The low part of each engine recording goes to the exhaust outlet and the upper part to the engine itself
    this.eG = G(0); this.air = F('highshelf', 1700, .7); this.eG.connect(this.air); const X = 300, Q = -3.01 /* dB: flat */, l1 = F('lowpass', X, Q), l2 = F('lowpass', X, Q, this.pX), h1 = F('highpass', X, Q), h2 = F('highpass', X, Q, this.pE); this.air.connect(l1).connect(l2); this.air.connect(h1).connect(h2);
  }
  lost(f) { if (!this.missing.includes(f)) this.missing.push(f); }
  // Change to the bank of another truck. What is needed to drive comes first, the rest follows
  async use(id) {
    if (this.id === id || !BANKS[id]) return; this.id = id; const turn = ++this.turn, B = BANKS[id]; this.drop(); this.ready = false; this.clips.only([...filesOf(id), ...SHAREDFILES]);
    const first = [...B.loops.map(q => q.f), ...(B.start ? [B.start.f] : [])], got = await Promise.all(first.map(f => this.clips.get(f))); if (turn !== this.turn) return;
    const t0 = this.c.currentTime + .03; this.loops = B.loops.map((q, i) => got[i] && this.loop(q, got[i], this.eG, t0)).filter(Boolean); this.r0 = 0; this.ready = this.loops.length > 0; if (!this.ready) this.say('The engine recordings could not be loaded, so the engine is silent. Check the connection and open the game again.'); else { const no = B.loops.filter((q, i) => !got[i]).map(q => q.f.split('/')[1]); if (no.length) this.say(`${no.length} of ${B.loops.length} engine recordings did not load (${no.join(', ')}). The nearest recorded one is used instead.`); }
    this.table = Object.fromEntries(LAYERS.map(k => [k, this.loops.filter(q => q.d.in.includes(k)).sort((a, b) => a.d.rpm - b.d.rpm)]));
    for (const f of [...filesOf(id), ...SHAREDFILES]) { if (!this.clips.now(f)) await this.clips.get(f); if (turn !== this.turn) return; }
    const bed = (k, q, to) => { const b = q && this.clips.now(q.f); if (b) this.beds[k] = this.loop(q, b, to, this.c.currentTime + .02); }; bed('turbo', B.turbo, this.pT); bed('retarder', B.retarder, this.pG); bed('compressor', SHARED.compressor?.[0], this.pA); bed('rattle', SHARED.rattle?.[0], this.S.bus.cabin);
  }
  loop(d, b, to, at) { const s = this.c.createBufferSource(), g = this.S.G(0, to); s.buffer = b; s.loop = true; s.loopStart = d.ls ?? 0; s.loopEnd = d.le ?? b.duration; s.connect(g); s.start(at, d.ls ?? 0); return { d, s, g }; }
  end(q) { try { q.s.stop(); } catch { /* not started */ } q.s.disconnect(); q.g.disconnect(); }
  // Stops and lets go of every sound of this truck
  drop() { for (const q of [...this.loops, ...Object.values(this.beds)]) this.end(q); this.loops = []; this.beds = {}; this.table = null; for (const q of this.live) this.end(q); this.live.clear(); this.starter = this.hooter = null; }
  dispose() { this.turn++; this.drop(); this.id = ''; this.ready = false; for (const p of this.pans) p.disconnect(); }
  // One recorded sound. d: an entry or a list to choose from. Returns a handle or null
  play(d, to, v = 1, { rate = 1, vary = .03, from = 0, loop, fade = 0, at = 0 } = {}) {
    if (Array.isArray(d)) { if (!d.length) return null; let n = Math.floor(Math.random() * d.length); if (d.length > 1 && d[n] === d.used) n = (n + 1) % d.length; d.used = d[n]; d = d[n]; } if (!d) return null; const b = this.clips.now(d.f); if (!b) { this.clips.get(d.f); return null; } if (this.live.size > 20) return null;
    const c = this.c, s = c.createBufferSource(), t = c.currentTime + at, g = this.S.G(0, to); s.buffer = b; s.playbackRate.value = rate * (1 + (Math.random() * 2 - 1) * vary); if (loop) { s.loop = true; s.loopStart = loop[0]; s.loopEnd = loop[1]; } s.connect(g); g.gain.setValueAtTime(fade ? 0 : v * (d.g ?? 1), t); if (fade) g.gain.linearRampToValueAtTime(v * (d.g ?? 1), t + fade); s.start(t, from); const q = { d, s, g }; this.live.add(q); s.onended = () => { this.live.delete(q); s.disconnect(); g.disconnect(); }; return q;
  }
  fadeOut(q, d = .06) { if (!q || !this.live.has(q)) return; const t = this.c.currentTime, p = q.g.gain; p.cancelScheduledValues(t); p.setTargetAtTime(0, t, d / 3); try { q.s.stop(t + d * 2); } catch { /* ended */ } }
  tick(k) { this.S.tick(k); }
  // o: cab, open, back (first moment after a pause), dop, shade
  update(t, inp, o, dt) {
    const S = (p, v, tc) => this.S.set(p, v, tc), X = MIX[this.id] ?? MIX.summit, B = BANKS[this.id] ?? {}, E = t.eng, L = this.last, rpm = t.rpm, sp = Math.abs(t.v), back = o.back, s = Math.sin(t.yaw), k = Math.cos(t.yaw), cab = o.cab ? 1 : 0;
    const put = (p, a, y) => this.S.put(p, t.x + s * a, t.y + y, t.z + k * a); put(this.pE, ...X.eng); put(this.pX, ...X.exh); put(this.pT, X.eng[0] - .4, X.eng[1] + .2); put(this.pG, 1.4, .8); put(this.pA, .8, .7); put(this.pH, 4.4, 3);
    const load = clamp(E.load ?? 0, 0, 1), eb = clamp(E.brakeOn ?? 0, 0, 1), boost = clamp(E.boost ?? 0, 0, 1), idle = t.c?.engine?.idle ?? 600, rn = clamp((rpm - idle) / 1500, 0, 1.2), run = E.state === 'run', now = this.c.currentTime;
    // Starting and stopping follow the engine's own state, once for each change
    if (L.state !== undefined && L.state !== E.state && !back) {
      const Q = B.start; if (E.state === 'crank') { this.fadeOut(this.stopper, .1); if (Q) this.starter = this.play(Q, this.pE, .9, { vary: 0, from: Q.from, loop: [Q.from + Q.lead, Q.at - .03] }); this.tick('starter'); }
      if (run && L.state === 'crank') { this.fadeOut(this.starter, .05); this.starter = null; if (Q) this.catcher = this.play(Q, this.pE, .95, { vary: 0, from: Q.at, fade: .03 }); this.fired = this.t ?? 0; this.tick('fired'); }
      if (!run && E.state === 'off') { this.fadeOut(this.starter, .15); this.fadeOut(this.catcher, .1); this.starter = null; if (L.state === 'run') { this.stopper = this.play(B.stop, this.pE, .9, { vary: 0, fade: .03 }); this.tick('stopped'); } }
    } L.state = E.state; this.t = (this.t ?? 0) + dt; const since = this.fired === undefined ? 9 : this.t - this.fired, on = run ? (B.start && this.clips.now(B.start.f) ? smooth((B.start.tail ?? 1.6) - 1.4, B.start.tail ?? 1.6, since) : 1) : 0;
    if (this.ready) {
      // How much of each way of running: pulling, running light, pushed by the truck, engine brake
      const fuel = E.fuel ?? load, w = { brake: eb }, push = run && rpm > idle + 130 ? smooth(.07, .015, fuel) : 0; w.load = smooth(.12, .78, load) * (1 - eb); w.coast = push * (1 - eb) * (1 - w.load); w.light = Math.max(0, 1 - w.load - w.coast - eb); for (const q of this.loops) q.w = 0;
      for (const m of LAYERS) { let A = this.table[m], a = w[m] * LOUD[m] ** 2; if (a < 1e-4) continue; if (!A.length) { A = this.table[m === 'brake' ? 'coast' : 'light']; if (!A?.length) A = this.loops; } let i = 0; while (i < A.length - 2 && rpm > A[i + 1].d.rpm) i++; if (A.length < 2) { A[0].w += a; continue; } const f = smooth(.12, .88, Math.log(Math.max(rpm, 200) / A[i].d.rpm) / Math.log(A[i + 1].d.rpm / A[i].d.rpm)); A[i].w += a * Math.cos(f * Math.PI / 2) ** 2; A[i + 1].w += a * Math.sin(f * Math.PI / 2) ** 2; }
      for (const q of this.loops) S(q.g.gain, Math.sqrt(q.w) * (q.d.g ?? 1), .045);
      // All loops get the same change of speed at the same moment, so they never drift apart and never cancel each other
      const r = Math.max(rpm, 120) * o.dop; if (Math.abs(r - this.r0) > r * .0008) { this.r0 = r; for (const q of this.loops) q.s.playbackRate.setTargetAtTime(clamp(r / q.d.rpm, .2, 4), now, .03); }
      S(this.eG.gain, on * X.level * (.36 + .2 * rn + (.3 + .24 * rn) * w.load + .16 * eb), .06); S(this.air.gain, X.bright * (1 - w.load) * (cab ? .6 : 1), .15);
    } else S(this.eG.gain, 0, .05);
    const bed = this.beds, T = B.turbo; if (bed.turbo) { S(bed.turbo.g.gain, run ? boost ** 1.7 * (.3 + .7 * load) * X.turbo * (T.g ?? 1) : 0, .12); S(bed.turbo.s.playbackRate, lerp(T.lo ?? .6, T.hi ?? 1.15, clamp(boost * .8 + rn * .2, 0, 1)) * o.dop, .1); }
    if (run && T?.release && boost > .55 && (L.load ?? 0) > .5 && load < .25 && !back) { this.play(T.release, this.pT, .22 * boost); this.tick('spool down'); } L.load = load > (L.load ?? 0) ? load : lerp(load, L.load ?? 0, Math.exp(-dt * 6));
    if (bed.retarder) { const r = (t.stageOn ?? 0) / Math.max(1, t.stages ?? 5) * clamp(sp / 8, 0, 1); S(bed.retarder.g.gain, r * .6 * (B.retarder.g ?? 1), .15); S(bed.retarder.s.playbackRate, clamp(lerp(.72, 1.2, sp / 25), .7, 1.25), .1); }
    if (bed.rattle) S(bed.rattle.g.gain, cab * run * X.rattle * (.10 + .22 * smooth(idle + 120, idle - 40, rpm) + .25 * clamp((o.rough ?? 0), 0, 1) + .2 * smooth(.6, 1, load) * smooth(1200, 850, rpm)), .1);
    // Gears: the lever or the air cylinders move when the drive lets go, the teeth meet when it comes back
    const ph = t.box?.phase ?? 0, hand = t.box?.mode === 'manual' || !B.shift?.auto, K = B.shift?.[hand ? 'manual' : 'auto']; if (!back) { const q = { splitter: .55, main: 1, range: 1.1 }[t.box?.moved] ?? 1; if (ph === 1 && L.ph !== 1) { this.play(K?.out, this.pG, .6 * q); this.tick('shift'); } if (ph === 3 && L.ph !== 3) this.play(K?.in, this.pG, .8 * q); if ((t.box?.grind ?? 0) > .35 && !(L.grind > .35)) { this.play(SHARED.grind, this.pG, .7); this.tick('grind'); } } L.ph = ph; L.grind = t.box?.grind ?? 0;
    this.pneumatics(t, t.brk, back, dt, S); this.horn(inp?.horn, B.horn);
  }
  // Paused: nothing that was held down goes on afterwards
  quiet() { if (this.hooter) { this.fadeOut(this.hooter, .05); this.hooter = null; } }
  pneumatics(t, B, back, dt, S) {
    if (!B) return; const L = this.last, p = Math.max(...B.p); L.top = Math.max(p, (L.top ?? p) - dt * .01);
    if (!back) {
      // Pressing: once when pressure goes in. Letting go: once when it comes out, louder after a hard stop. Holding the pedal is silent
      if (p < .25) L.armed = true; if (L.armed && p > .9) { L.armed = false; this.play(SHARED.apply, this.pA, clamp(.18 + p * .05, .2, .5)); this.tick('apply'); }
      if (p > (L.high ?? 0)) { L.high = p; L.out = false; } if (!L.out && L.high > 1 && p < L.high - Math.max(.25, L.high * .12)) { L.out = true; this.play(SHARED.release, this.pA, clamp(L.high / 7, .15, .9)); this.tick('release'); L.peak = L.high; } if (L.out && p < .3) L.high = 0; if (L.out && p > (L.dip ?? p) + .8) { L.high = p; L.out = false; } L.dip = L.out ? Math.min(L.dip ?? p, p) : undefined;
      if (L.park !== undefined && L.park !== !!t.park) { this.play(t.park ? SHARED.parkOn : SHARED.parkOff, this.pA, .8); this.tick(t.park ? 'park on' : 'park off'); }
      if (L.pump && !B.pump && t.engine) { this.play(SHARED.purge, this.pA, .6); this.tick('purge'); }
    } else { L.high = p; L.out = p < 1; L.armed = p < .25; } L.park = !!t.park; L.pump = B.pump; if (this.beds.compressor) S(this.beds.compressor.g.gain, B.pump && t.engine ? .1 * (this.beds.compressor.d.g ?? 1) : 0, .3);
  }
  // Plays as long as the button is down: the blow, the steady part as a loop, then the end of the recording
  horn(on, d) { if (on && !this.hooter && d) { this.hooter = this.play(d, this.pH, .9, { vary: 0, loop: [d.ls, d.le] }); this.hooterT = this.c.currentTime; if (this.hooter) this.tick('horn'); } else if (!on && this.hooter && this.c.currentTime - this.hooterT > .12) { const q = this.hooter; this.hooter = null; if (d?.tail) { const t = this.c.currentTime; this.play(d, this.pH, .9, { vary: 0, from: d.le, fade: .02 }); this.fadeOut(q, .03); this.tick('horn end'); return t; } this.fadeOut(q, .12); } return 0; }
}
