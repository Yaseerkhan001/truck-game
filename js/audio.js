// All sound is synthesised: engine, tyres, wind, rain, horn, air brakes, indicators.
import { clamp } from './util.js';
export class Sound {
  constructor() { this.vol = .8; }
  start() {
    if (this.c) { this.c.resume?.(); return; } const C = window.AudioContext || window.webkitAudioContext; if (!C) return; const c = this.c = new C(), m = this.m = c.createGain(); m.gain.value = this.vol; const comp = c.createDynamicsCompressor(); m.connect(comp).connect(c.destination);
    const nb = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = nb.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; this.nb = nb;
    const noise = (type, f, q) => { const s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = nb; s.loop = true; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.value = 0; s.connect(fl).connect(g).connect(m); s.start(); return { fl, g }; };
    const eng = this.eng = c.createGain(), lp = this.lp = c.createBiquadFilter(), sh = c.createWaveShaper(); lp.type = 'lowpass'; lp.Q.value = 1.2; const cv = new Float32Array(257); for (let i = 0; i < 257; i++) cv[i] = Math.tanh((i / 128 - 1) * 2.4); sh.curve = cv; eng.gain.value = 0; this.osc = [[.5, .5, 'sawtooth'], [1, .55, 'sawtooth'], [1.007, .3, 'square'], [2, .16, 'sawtooth'], [3.02, .08, 'triangle']].map(([k, a, t]) => { const o = c.createOscillator(), g = c.createGain(); o.type = t; g.gain.value = a; o.connect(g).connect(sh); o.start(); return [o, k]; }); sh.connect(lp).connect(eng).connect(m);
    this.turbo = noise('bandpass', 2600, 7); this.road = noise('lowpass', 420, .4); this.wind = noise('bandpass', 700, .5); this.rain = noise('highpass', 2600, .3); this.skid = noise('bandpass', 1050, 5);
    this.horn = [262, 330, 392, 523].map(f => { const o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o2.type = 'square'; o.frequency.value = f; o2.frequency.value = f * 1.006; g.gain.value = 0; const l = c.createBiquadFilter(); l.type = 'lowpass'; l.frequency.value = 2400; o.connect(l); o2.connect(l); l.connect(g).connect(m); o.start(); o2.start(); return g; });
  }
  set(g, v, t = .06) { g.gain.setTargetAtTime(v, this.c.currentTime, t); }
  update(t, inp, rain, inCab, paused) {
    if (!this.c) return; const on = paused ? 0 : 1, f = Math.max(12, t.rpm / 60 * 3), now = this.c.currentTime, sp = Math.abs(t.v); for (const [o, k] of this.osc) o.frequency.setTargetAtTime(f * k, now, .03);
    this.lp.frequency.setTargetAtTime((190 + t.load * 900 + t.eng.brakeOn * 700 + t.rpm * .26) * (inCab ? .6 : 1), now, .06); this.set(this.eng, on * clamp(t.rpm / 500, 0, 1) * (.12 + t.load * .15 + t.eng.brakeOn * .07) * (inCab ? .8 : 1)); this.turbo.fl.frequency.setTargetAtTime(1500 + t.rpm * 1.5, now, .1); this.set(this.turbo.g, on * t.eng.boost * t.rpm / 2000 * .032);
    this.set(this.road.g, on * clamp(sp / 26, 0, 1) * (.16 + t.offroad * .5)); this.set(this.wind.g, on * clamp(sp / 30, 0, 1) ** 2 * .1); this.set(this.rain.g, on * rain * (inCab ? .055 : .035), .4); this.set(this.skid.g, on * (t.skid > .4 && sp > 3 ? (t.skid - .35) * .24 : 0), .05);
    // Pressure horn: tap for a two note blast, hold for a rolling pattern
    if (inp.horn && on) this.ht = (this.ht ?? 0) + 1 / 60; else this.ht = 0; const s = this.ht ? (this.ht < .32 ? [0, 2] : [[0, 2], [1, 3], [0, 2], [1, 2], [0, 3], [1, 2]][Math.floor((this.ht - .32) / .15) % 6]) : []; this.horn.forEach((g, i) => this.set(g, s.includes(i) ? .085 : 0, .012));
  }
  burst(type, f, dur, vol, q = 1) { if (!this.c) return; const c = this.c, s = c.createBufferSource(), fl = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.nb; fl.type = type; fl.frequency.value = f; fl.Q.value = q; g.gain.setValueAtTime(vol, c.currentTime); g.gain.exponentialRampToValueAtTime(.0001, c.currentTime + dur); s.connect(fl).connect(g).connect(this.m); s.start(0, Math.random()); s.stop(c.currentTime + dur); }
  air() { this.burst('highpass', 3200, .55, .16); } click() { this.burst('bandpass', 2200, .035, .22, 3); } hit(e) { this.burst('lowpass', 260, .5, clamp(.25 + e * .1, 0, 1)); this.burst('bandpass', 1500, .22, clamp(e * .05, 0, .4), 2); }
  lock(v = .3) { const k = clamp(v / .8, .25, 1); this.burst('bandpass', 1900, .12, .3 * k, 4); this.burst('lowpass', 190, .4, .55 * k); setTimeout(() => this.burst('bandpass', 900, .16, .3 * k, 3), 70); } // kingpin going home
  tone(f, d = .12, v = .1, at = 0) { if (!this.c) return; const c = this.c, o = c.createOscillator(), g = c.createGain(), t = c.currentTime + at; o.frequency.value = f; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.0001, t + d); o.connect(g).connect(this.m); o.start(t); o.stop(t + d); }
  chime() { [523, 659, 784, 1047].forEach((f, i) => this.tone(f, .4, .1, i * .1)); } warn() { this.tone(420, .16, .12); this.tone(330, .24, .12, .15); } beep() { this.tone(1000, .3, .035); }
}
