// Recorded sounds: fetched, decoded and kept. Every browser gets a format it can play; if one fails, the other is tried.
const KEEP = new Map(); // decoded sounds, shared by everything in the page
let first = null;
function order() { if (first) return first; let ogg = true; try { ogg = !!document.createElement('audio').canPlayType('audio/ogg; codecs="vorbis"'); } catch { /* tests without a page */ } return first = ogg ? ['ogg', 'mp3'] : ['mp3', 'ogg']; }
export class Clips {
  constructor(c, trouble = () => {}) { this.c = c; this.trouble = trouble; this.report = []; }
  url(file, ext) { return new URL(`../../assets/audio/${file}.${ext}`, import.meta.url); }
  // A promise for the decoded sound, or for null when no format works
  get(file) { const key = file + '@' + this.c.sampleRate; let p = KEEP.get(key); if (!p) { p = this.fetch(file); KEEP.set(key, p); p.then(b => { if (!b) KEEP.delete(key); else p.buffer = b; }); } return p; }
  now(file) { return KEEP.get(file + '@' + this.c.sampleRate)?.buffer ?? null; }
  async fetch(file) {
    const t = performance.now(), why = [];
    for (const ext of order()) try { const r = await fetch(this.url(file, ext)); if (!r.ok) throw new Error('not found, ' + r.status); const a = await r.arrayBuffer(), b = await new Promise((yes, no) => { const q = this.c.decodeAudioData(a, yes, e => no(e ?? new Error('cannot be decoded'))); q?.catch?.(no); }); this.report.push({ file, ext, ok: true, s: +b.duration.toFixed(2), ms: Math.round(performance.now() - t) }); return b; } catch (e) { why.push(`${ext}: ${e.message || e}`); }
    this.report.push({ file, ok: false, why: why.join('; ') }); console.warn(`Recorded sound ${file} could not be loaded (${why.join('; ')}).`); this.trouble(file, why); return null;
  }
  // Let go of everything that is not on the list
  only(files) { const keep = new Set(files); for (const k of [...KEEP.keys()]) if (!keep.has(k.slice(0, k.lastIndexOf('@')))) KEEP.delete(k); }
}
