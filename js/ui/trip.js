// The trip panel at the top left: what is on the trailer, what the driver has to do now, how far along the way the truck is, and the times.
import { text, style } from './rates.js';
import { clamp } from '../util.js';

// Line icons, 24 by 24
export const SIGN = {
  box: 'M3 7.5 12 3l9 4.5v9L12 21l-9-4.5zM3 7.5l9 4.5 9-4.5M12 12v9M7.5 5.2l9 4.6', road: 'M8 3 4 21M16 3l4 18M12 4v3M12 10.500v3M12 17v3', load: 'M12 3v10M8 9l4 4 4-4M4 15v5h16v-5', unload: 'M12 13V3M8 7l4-4 4 4M4 15v5h16v-5', tie: 'M9 8H7a4 4 0 000 8h2M15 8h2a4 4 0 010 8h-2M8.500 12h7',
  dock: 'M3 20V9l9-5 9 5v11M7 20v-7h10v7M7 16.500h10', pin: 'M12 21s-6.500-6-6.500-11a6.500 6.500 0 0113 0c0 5-6.500 11-6.500 11zM12 12.300a2.300 2.300 0 100-4.600 2.300 2.300 0 000 4.600', clock: 'M12 21a9 9 0 100-18 9 9 0 000 18M12 7v5l3.300 2', glass: 'M6 3h12M6 21h12M7 3c0 5 10 6 10 9s-10 4-10 9M17 3c0 5-10 6-10 9s10 4 10 9',
  shield: 'M12 3l7.500 2.800v5.700c0 4.700-3.200 7.900-7.500 9.500-4.300-1.600-7.500-4.800-7.500-9.500V5.800zM8.800 12l2.300 2.300 4.200-4.500', warn: 'M12 4 2.800 20h18.400zM12 10v4.500M12 17.300v.2', fuel: 'M4 21V4h9v17M3 21h11M6.500 7h4v4h-4zM13 11h2.500v6a1.800 1.800 0 003.600 0V9L16 6', truck: 'M2 6h12v11H2zM14 10h4l4 4v3h-8M6.500 19.500a2 2 0 100-4 2 2 0 000 4M17.500 19.500a2 2 0 100-4 2 2 0 000 4', moon: 'M20 14.500A8.500 8.500 0 019.500 4 8.500 8.500 0 1020 14.500z', coin: 'M8 5h9M8 9h9M8 5c7 0 7 8 0 8l7 7',
};
export const sign = k => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true"><path d="${SIGN[k]}"/></svg>`;
const LORRY = '<svg viewBox="0 0 40 24" aria-hidden="true"><path class="bx" d="M1 3h23v14H1z"/><path class="cb" d="M26 6h7l6 6v5H26z"/><path class="gl" d="M29 8h3.500l3.500 3.700h-7z"/><circle cx="8" cy="19" r="3.600"/><circle cx="16.500" cy="19" r="3.600"/><circle cx="32" cy="19" r="3.600"/></svg>';
// What the driver has to do now: icon, words, colour
const NOW = { load: ['load', 'Loading', 'y'], tie: ['tie', 'Secure the load', 'y'], go: ['road', 'On the way', 'g'], near: ['dock', 'Almost there', 'g'], unload: ['unload', 'Unloading', 'y'], late: ['warn', 'Running late', 'r'], wrong: ['warn', 'Wrong way', 'r'], free: ['road', 'Free drive', 'b'], pin: ['pin', 'To your place', 'b'] };
const km = m => m >= 9950 ? `${Math.round(m / 1000)}` : m >= 1000 ? (m / 1000).toFixed(1) : `${Math.round(m / 10) * 10}`, unit = m => m >= 1000 ? 'km' : 'm', span = s => { const m = Math.max(0, Math.round(s)); return m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, '0')} min` : `${m} min`; };

export class TripPanel {
  constructor(el) {
    this.el = el; this.was = {}; el.innerHTML = `<div class="th"><i class="tic"></i><div><b class="tn"></b><span class="tt"></span></div><em class="st"><i></i><span></span></em></div><div class="tw"><div class="wy"><span class="fr"></span><span class="to">${sign('pin')}<b></b></span></div><div class="tk" role="progressbar" aria-label="Way driven" aria-valuemin="0" aria-valuemax="100"><div><i></i></div><u>${LORRY}</u></div><div class="dl"><b></b><span></span><em></em></div></div><div class="tc"><span data-c="eta" title="Arrival">${sign('clock')}<small>Arrive</small><b></b></span><span data-c="due" title="Time left">${sign('glass')}<small>Time left</small><b></b></span><span data-c="ok" title="Cargo condition">${sign('shield')}<small>Cargo</small><b></b></span></div>`;
    const q = s => el.querySelector(s); this.q = { ic: q('.tic'), n: q('.tn'), t: q('.tt'), st: q('.st'), sti: q('.st i'), stt: q('.st span'), w: q('.tw'), fr: q('.fr'), to: q('.to b'), tk: q('.tk'), bar: q('.tk i'), lo: q('.tk u'), d: q('.dl b'), du: q('.dl span'), dp: q('.dl em'), ch: Object.fromEntries([...el.querySelectorAll('.tc>span')].map(e => [e.dataset.c, [e, e.querySelector('b')]])) };
  }
  once(k, v, f) { if (this.was[k] !== v) { this.was[k] = v; f(v); } }
  // One small fact with its icon. Empty text hides it
  chip(k, v, c = '') { const [e, b] = this.q.ch[k]; this.once('h' + k, !v, h => e.hidden = h); if (v) text(b, v); this.once('c' + k, c, c => e.className = c); }
  // o: job, way (a place picked on the map), left (metres or null), eta, clock (game hours), used (seconds of the job), stage, wrong, damage, road, hhmm
  draw(o) {
    const q = this.q, { job, way, left } = o, free = job.free, goal = way ?? (free ? null : job), busy = !way && !free && o.stage !== 'go' && o.stage !== 'none' ? o.stage : '', rest = free || job.limit === Infinity ? null : job.limit - o.used;
    const s = busy || (o.wrong ? 'wrong' : way ? 'pin' : free ? 'free' : rest != null && rest < 0 ? 'late' : left != null && left < 400 ? 'near' : 'go'), [ic, words, col] = NOW[s]; this.once('st', s, () => { q.sti.innerHTML = sign(ic); q.stt.textContent = words; q.st.className = `st ${col}`; });
    this.once('ic', free ? 'truck' : 'box', k => q.ic.innerHTML = sign(k)); text(q.n, free ? o.road || 'Open road' : job.cargo); text(q.t, free ? `Time ${o.hhmm(o.clock)}` : `${Math.round(job.tons * 10) / 10} t, now ${o.hhmm(o.clock)}`);
    // The way: a whole trip is what was driven towards this goal and what is left. A longer detour makes the trip longer, the truck never jumps back
    const on = !!goal && left != null; this.once('on', on, v => q.w.hidden = !v); if (on) {
      const T = goal; if (!(T.far > 0)) { T.far = Math.max(left, 1); T.gone = 0; } if (busy === 'load' || busy === 'tie') T.far = Math.max(left, 1), T.gone = 0; T.gone = Math.max(T.gone, 1 - left / Math.max(T.far, left, 1)); const p = clamp(busy === 'unload' ? 1 : T.gone, 0, 1), pc = `${(p * 100).toFixed(1)}%`;
      text(q.fr, way ? 'You' : job.fromName ?? 'Start'); text(q.to, way?.name ?? job.toName); style(q.bar, 'width', pc); style(q.lo, 'left', pc); text(q.d, km(left)); text(q.du, `${unit(left)} left`); text(q.dp, `${Math.floor(p * 100)}% done`); this.once('pc', Math.floor(p * 100), v => q.tk.setAttribute('aria-valuenow', v));
    }
    this.chip('eta', on && o.eta != null && !busy ? o.hhmm(o.clock + o.eta / 240) : ''); this.chip('due', rest == null ? '' : rest < 0 ? 'Late' : span(rest / 4), rest == null ? '' : rest < 0 ? 'r' : o.eta != null && left != null && o.eta > rest ? 'y' : ''); const c = 1 - o.damage; this.chip('ok', free ? '' : `${Math.round(c * 100)}%`, c < .8 ? 'r' : c < .95 ? 'y' : '');
  }
}
