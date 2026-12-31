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
// Time the graphics chip needs for a frame, where the browser offers it. The answer comes a few frames later
export class Clock {
  constructor(gl, done) { this.gl = gl; this.done = done; this.x = gl.getExtension('EXT_disjoint_timer_query_webgl2'); this.wait = []; this.n = 0; }
  begin() { if (!this.x || this.n++ % 6 || this.wait.length > 3) return; const q = this.gl.createQuery(); this.gl.beginQuery(this.x.TIME_ELAPSED_EXT, q); this.cur = q; }
  end() { const { gl, x } = this; if (!x) return; if (this.cur) { gl.endQuery(x.TIME_ELAPSED_EXT); this.wait.push(this.cur); this.cur = null; } const q = this.wait[0]; if (q && gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) { this.wait.shift(); const ns = gl.getQueryParameter(q, gl.QUERY_RESULT); if (!gl.getParameter(x.GPU_DISJOINT_EXT) && ns > 0) this.done(ns / 1e6); gl.deleteQuery(q); } }
}
