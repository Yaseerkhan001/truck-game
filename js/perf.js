// Frame times of the drive so far. Nothing here is estimated: every number comes from frames that were really shown.
const LEN = 9000;
export class Meter {
  constructor() { this.t = new Float32Array(LEN); this.c = new Float32Array(LEN); this.i = this.n = 0; this.now = 0; this.at = 0; this.from = 0; this.span = 0; this.one = []; this.first = null; this.sum = 0; this.gpu = null; this.rows = null; }
  // A break: menus, loading or a changed level. Older frames no longer count for the automatic part
  cut() { this.from = this.now; this.gpus = []; }
  add(ms, cpu) { if (!(ms > 0) || ms > 1000) { this.cut(); return; } const i = this.i; this.t[i] = ms; this.c[i] = cpu; this.i = (i + 1) % LEN; this.n = Math.min(LEN, this.n + 1); this.now += ms / 1000; if (!this.first) { this.one.push(ms); if (this.now >= 60) { this.first = this.sums(this.one); this.one = null; } } if (this.rows) this.rows.push([ms, cpu]); }
  tick() { if (this.now - this.at < 1) return false; this.span = Math.min(2, this.now - this.at); this.at = this.now; return true; }
  last(s, a = this.t) { const L = []; let sum = 0; const lim = Math.min(s, this.now - this.from) * 1000; for (let k = 1; k <= this.n && sum < lim; k++) { const j = (this.i - k + LEN) % LEN; sum += this.t[j]; L.push(a[j]); } return L; }
  p95(s) { if (this.now - this.from < s * .5) return null; const L = this.last(s).sort((a, b) => a - b); return L.length < 10 ? null : L[Math.ceil(L.length * .95) - 1]; }
  mean(s) { const L = this.last(s); return L.reduce((a, b) => a + b, 0) / Math.max(1, L.length); }
  // Share of the frame budget that the page and the graphics chip use. gpu is null where the browser does not measure it
  load(s, budget) { const c = this.last(s, this.c).sort((a, b) => a - b), g = [...this.gpus ?? []].sort((a, b) => a - b), q = L => L[Math.ceil(L.length * .9) - 1] ?? 0; return { cpu: q(c) / budget, gpu: g.length > 4 ? q(g) / budget : null }; }
  took(ms) { (this.gpus ??= []).push(ms); if (this.gpus.length > 60) this.gpus.shift(); this.gpu = ms; }
  sums(L) { if (L.length < 20) return null; const s = [...L].sort((a, b) => a - b), n = s.length, w = Math.ceil(n / 100), t = s.reduce((a, b) => a + b, 0); return { fps: 1000 * n / t, low: 1000 * w / s.slice(-w).reduce((a, b) => a + b, 0), p95: s[Math.ceil(n * .95) - 1], over: s.filter(v => v > 100).length }; }
  minute() { const f = this.from; this.from = 0; const L = this.last(60); this.from = f; return this.sums(L); }
}
// Time the graphics chip needs, where the browser offers it. The answer comes a few frames later and the page never waits for it.
// One frame in `every` is measured. Normally one question covers the whole frame, mirrors and reversing picture included. With `split` on, the frame is cut into named pieces that follow each other:
// WebGL cannot put one time question inside another, so a piece that starts inside another one pauses it, and the outer one goes on afterwards as a second part of the same name.
export class Clock {
  constructor(gl, done) { this.gl = gl; this.done = done; this.x = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.every = 6; this.split = false; this.n = 0; this.live = null; this.stack = []; this.wait = []; this.free = []; this.lost = 0; }
  get able() { return !!this.x; }
  ask(name) { const q = this.free.pop() ?? this.gl.createQuery(); this.gl.beginQuery(this.x.TIME_ELAPSED_EXT, q); this.live.q.push([name, q]); this.open = true; }
  stop() { if (this.open) { this.gl.endQuery(this.x.TIME_ELAPSED_EXT); this.open = false; } }
  begin() { if (!this.x) return; this.read(); if (this.live) this.end(); if (this.n++ % this.every || this.wait.length > 3) return; this.live = { q: [], split: this.split }; this.stack.length = 0; this.stack.push('other'); this.ask('other'); }
  // A named piece of the frame. Every push has its pop
  push(name) { if (!this.live?.split) return; this.stop(); this.stack.push(name); this.ask(name); }
  pop() { if (!this.live?.split) return; this.stop(); this.stack.pop(); this.ask(this.stack.at(-1) ?? 'other'); }
  end() { if (!this.live) return; this.stop(); this.wait.push(this.live); this.live = null; }
  // Oldest frame first. Only when its last answer is there are the others read, so nothing blocks
  read() {
    const { gl, x } = this; while (this.wait.length) { const f = this.wait[0], last = f.q.at(-1)[1]; if (!gl.getQueryParameter(last, gl.QUERY_RESULT_AVAILABLE)) { f.age = (f.age ?? 0) + 1; if (f.age > 240) { this.drop(); continue; } return; } const bad = gl.getParameter(x.GPU_DISJOINT_EXT); if (bad) { while (this.wait.length) this.drop(); this.lost++; return; }
      let sum = 0; const by = f.split ? {} : null; for (const [n, q] of f.q) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; sum += ms; if (by) by[n] = (by[n] ?? 0) + ms; this.free.push(q); } this.wait.shift(); if (sum > 0) this.done(sum, by); }
  }
  drop() { for (const [, q] of this.wait.shift().q) this.gl.deleteQuery(q); }
}
const RING = 300, FRAMES = 3600;
// What the developer's monitor shows. While it is off it costs one comparison per part
export class Perf {
  constructor(renderer, clock) {
    this.r = renderer; this.clock = clock; this.on = false; this.cpu = {}; this.avg = {}; this.gpu = {}; this.gpuAll = null; this.ring = new Float32Array(RING); this.i = 0; this.all = new Float32Array(FRAMES); this.part0 = new Float32Array(FRAMES); this.ai = this.an = 0; this.calls = this.tris = 0; this.stalls = 0; this.took = (sum, by) => { this.gpuAll = this.gpuAll == null ? sum : this.gpuAll + (sum - this.gpuAll) * .2; if (by) { for (const k in by) this.gpu[k] = (this.gpu[k] ?? by[k]) + (by[k] - (this.gpu[k] ?? by[k])) * .2; for (const k in this.gpu) if (!(k in by)) this.gpu[k] *= .8; } };
    const S = renderer.shadowMap, draw = S.render, me = this; S.render = function (...a) { if (!me.on) return draw.apply(S, a); me.open('shadows'); draw.apply(S, a); me.close(); }; this.names = []; this.t0 = []; this.in = [];
  }
  set(on) { if (on === this.on) return; this.on = on; this.clock.split = on; this.clock.every = on ? 4 : 6; this.clear(); }
  clear() { this.cpu = {}; this.avg = {}; this.gpu = {}; this.gpuAll = null; this.i = this.ai = this.an = 0; this.ring.fill(0); this.stalls = 0; this.names.length = 0; }
  add(name, ms) { this.cpu[name] = (this.cpu[name] ?? 0) + ms; }
  // Work of the page only
  part(name, f) { if (!this.on) return f(); const t = performance.now(), r = f(); this.add(name, performance.now() - t); return r; }
  // Work of the page and of the graphics chip. The time of a piece inside another one is counted once, for the inner one
  open(name) { if (!this.on) return; this.names.push(name); this.t0.push(performance.now()); this.in.push(0); this.clock.push(name); }
  close() { if (!this.on || !this.names.length) return; const d = performance.now() - this.t0.pop(), n = this.names.pop(), c = this.in.pop(); this.add(n, d - c); if (this.in.length) this.in[this.in.length - 1] += d; this.clock.pop(); }
  // ms: since the frame before, cpu: work of the page in this one
  frame(ms, cpu) {
    const I = this.r.info.render; this.calls = I.calls; this.tris = I.triangles; if (!this.on) return; if (ms > 1000) return; this.ring[this.i] = ms; this.i = (this.i + 1) % RING; this.all[this.ai] = ms; this.part0[this.ai] = cpu; this.ai = (this.ai + 1) % FRAMES; this.an = Math.min(FRAMES, this.an + 1);
    const A = this.avg, k = .06; A.cpu = (A.cpu ?? cpu) + (cpu - (A.cpu ?? cpu)) * k; A.ms = (A.ms ?? ms) + (ms - (A.ms ?? ms)) * k; const typical = A.ms; if (ms > typical * 2.5 && ms > 30) { this.stalls++; this.stallBy = Object.entries(this.cpu).sort((a, b) => b[1] - a[1])[0]?.[0]; this.stallAt = performance.now(); } for (const n in this.cpu) { A[n] = (A[n] ?? this.cpu[n]) + (this.cpu[n] - (A[n] ?? this.cpu[n])) * k; this.cpu[n] = 0; }
  }
  // Numbers of up to the last 3,600 frames
  report() { const n = this.an, L = Array.from(this.all.subarray(0, n)).sort((a, b) => a - b), C = Array.from(this.part0.subarray(0, n)).sort((a, b) => a - b), q = (a, p) => a.length ? a[Math.min(a.length - 1, Math.ceil(a.length * p) - 1)] : 0, sum = a => a.reduce((x, y) => x + y, 0), w = Math.max(1, Math.ceil(n / 100)); return { frames: n, fps: n ? 1000 * n / sum(L) : 0, low: n ? 1000 * w / sum(L.slice(-w)) : 0, p50: q(L, .5), p95: q(L, .95), p99: q(L, .99), cpu50: q(C, .5), cpu95: q(C, .95), stalls: this.stalls, gpu: this.gpuAll, gpuBy: { ...this.gpu }, cpuBy: { ...this.avg } }; }
  // What holds the frame rate back. It only says what the numbers show
  why(budget) {
    const A = this.avg, ms = A.ms, cpu = A.cpu, g = this.gpuAll; if (!ms || this.an < 60) return 'Measuring'; if (this.stallAt && performance.now() - this.stallAt < 4000 && this.stalls > 1) return `Short stops${this.stallBy ? `, most work in ${this.stallBy}` : ''}`; const full = ms > budget * 1.06;
    if (!full) return 'Held by the frame limit or the screen'; if (cpu > ms * .8 && (g == null || cpu >= g)) return 'Limited by the processor'; if (g != null) return g > ms * .75 ? 'Limited by the graphics chip' : 'Cannot tell: neither is busy the whole frame'; return 'Cannot tell: this browser does not measure the graphics chip';
  }
}
