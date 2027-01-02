// The page on which a new career chooses its first yard: a small map of the region with the yards on it, and a list beside it.
import { MAPS } from '../maps/index.js';
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]), yardsOf = id => MAPS.find(m => m.id === id)?.depots ?? [];
// Smooth line through the bends of a road: each point pulls the line, which passes half way between them
const bend = P => { let d = `M${P[0][0]} ${P[0][1]}`; for (let i = 1; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], e = i === P.length - 2 ? b : [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; d += `Q${a[0]} ${a[1]} ${e[0]} ${e[1]}`; } return P.length > 2 ? d : d + `L${P[1][0]} ${P[1][1]}`; };
const along = (P, f) => { const L = P.slice(1).map((p, i) => Math.hypot(p[0] - P[i][0], p[1] - P[i][1])), all = L.reduce((a, b) => a + b, 0); let s = f > 1 ? f : f * all; for (let i = 0; i < L.length; i++) { if (s <= L[i] || i === L.length - 1) { const t = Math.min(1, s / L[i]); return [P[i][0] + (P[i + 1][0] - P[i][0]) * t, P[i][1] + (P[i + 1][1] - P[i][1]) * t]; } s -= L[i]; } };
// { half, back: svg, yards: { id: [x, z] }, marks: [[name, x, z]] }. A city brings a small file with its streets, the other maps are drawn from their own plan
async function picture(m) {
  if (m.city) { const r = await fetch(new URL(`${m.city}overview.json`, document.baseURI), { cache: 'no-cache' }); if (!r.ok) throw new Error(r.status); const o = await r.json(); return { half: o.half, back: `<path class="wet" d="${o.water}"/><path class="lane" d="${o.roads[2]}"/><path class="way" d="${o.roads[1]}"/><path class="rail" d="${o.rails}"/><path class="main" d="${o.roads[0]}"/>`, yards: o.yards, marks: (m.marks ?? []).flatMap(([n, left, move]) => o.marks.filter(q => q[0] === n).map(q => [...q, left, move])) }; }
  const N = m.nodes, H = m.half, ends = m.roads.filter(r => r.from && N[r.from] && (r.to ? N[r.to] : r.pts?.length)).map(r => [r, [N[r.from].at, ...(r.pts ?? []), ...(r.to ? [N[r.to].at] : [])]]), cls = k => ({ six: 'main', dual: 'main', dirt: 'lane', narrow: 'lane' })[k] ?? 'way', c = m.sea ? m.sea * Math.SQRT2 : 0, W = H * 1.1, yards = {};
  for (const d of m.depots) { const e = ends.find(q => q[0].id === d.road); if (e) yards[d.id] = along(e[1], d.f); }
  return { half: H, back: (c ? `<path class="wet" d="M${-W} ${c - W}L${W - c} ${W}L${-W} ${W}z"/>` : '') + (m.river ? `<path class="river" d="${bend(m.river)}"/>` : '') + ['lane', 'way', 'main'].map(k => `<path class="${k}" d="${ends.filter(q => cls(q[0].kind) === k).map(q => bend(q[1])).join('')}"/>`).join(''), yards, marks: m.marks ?? [], view: [-55, -55, 110, 110] };
}

export class StartPlace {
  // o: box, now() [map, yard], go(map, yard, fresh) with '' or the reason why not, closed()
  constructor(o) {
    Object.assign(this, o); this.on = false; this.pics = {}; this.box.addEventListener('click', e => { const b = e.target.closest('[data-v]'); if (b && !this.busy) this.press(b.dataset.v); });
    this.box.addEventListener('keydown', e => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key], L = [...this.box.querySelectorAll('.yd')], i = L.indexOf(document.activeElement); if (!d || i < 0) return; e.preventDefault(); const b = L[(i + d + L.length) % L.length]; b.focus(); this.press(b.dataset.v); });
  }
  // fresh: a new career in place of the one that runs now. Otherwise the career that has just begun gets its place
  open(fresh) { this.fresh = !!fresh; this.on = true; this.busy = false; this.note = fresh ? 'This starts a new career. A copy of the game that runs now is kept under Saved games.' : ''; const [m, y] = this.now(); this.map = MAPS.find(q => q.city && !q.soon)?.id ?? m; this.yard = m === this.map && yardsOf(m).some(d => d.id === y) ? y : yardsOf(this.map)[0].id; this.box.hidden = false; this.draw(); this.box.querySelector('.yd[aria-pressed=true]')?.focus({ preventScroll: true }); }
  close(quiet) { this.on = false; this.box.hidden = true; if (!quiet) this.closed(); }
  get name() { return yardsOf(this.map).find(d => d.id === this.yard)?.name ?? ''; }
  draw() {
    const M = MAPS.filter(m => !m.old && !m.soon).sort((a, b) => !!b.city - !!a.city), m = M.find(q => q.id === this.map), L = m.depots;
    this.box.innerHTML = `<div class="sv plc"><header><h2>Where do you start?</h2>${M.length > 1 ? `<div class="seg" role="group" aria-label="Map">${M.map(q => `<button data-v="map|${q.id}" aria-pressed="${q.id === m.id}">${esc(q.name)}</button>`).join('')}</div>` : ''}<button class="b q" data-v="close">Back</button></header>
      <p>Your truck, your first garage and your first loads are here. You can drive to every other place later.</p>
      <div class="plc2"><figure><svg viewBox="-10 -10 20 20" aria-hidden="true"></svg><figcaption>${m.credit ? '© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap contributors</a>' : ''}</figcaption></figure>
      <div class="list" role="group" aria-label="Yards">${L.map((d, i) => `<button class="yd" data-v="pick|${d.id}" aria-pressed="${d.id === this.yard}"><i>${i + 1}</i><b>${esc(d.name)}</b><span>${esc(d.about ?? '')}</span></button>`).join('')}</div></div>
      <div class="payline"><p class="say" role="status">${esc(this.note)}</p><button class="b" data-v="go"></button></div></div>`; this.mark(); this.paint(m);
  }
  mark() { for (const b of this.box.querySelectorAll('.yd,.pin')) b.setAttribute('aria-pressed', b.dataset.v === 'pick|' + this.yard); const g = this.box.querySelector('[data-v=go]'); g.textContent = this.busy ? 'Driving to the yard' : `Start at ${this.name}`; g.disabled = !!this.busy; const top = this.box.querySelector('.pin[aria-pressed=true]'); top?.parentNode.append(top); }
  async paint(m) {
    let P; try { P = await (this.pics[m.id] ??= picture(m)); } catch (e) { delete this.pics[m.id]; console.warn('no picture of', m.id, e.message); } const s = this.box.querySelector('figure svg'); if (!s || this.map !== m.id) return; if (!P) { s.closest('figure').hidden = true; return; }
    // Measures in hundredths of the width, so that both maps get the same pins and letters
    const u = P.half / 50, [x, z, w, h] = P.view ?? [-50, -50, 100, 100], at = q => `${(q[0] / u).toFixed(1)} ${(q[1] / u).toFixed(1)}`; s.setAttribute('viewBox', `${x} ${z} ${w} ${h}`);
    s.innerHTML = `<g transform="scale(${1 / u})" style="--u:${u}">${P.back}</g>${P.marks.map(q => `<g class="mk" transform="translate(${at([q[1], q[2]])})"><circle r=".8"/><text x="${(q[3] ? -1.6 : 1.6) + (q[4]?.[0] ?? 0)}" y="${1 + (q[4]?.[1] ?? 0)}"${q[3] ? ' text-anchor="end"' : ''}>${esc(q[0])}</text></g>`).join('')}${m.depots.map((d, i) => P.yards[d.id] ? `<g class="pin" data-v="pick|${d.id}" transform="translate(${at(P.yards[d.id])})"><circle r="3.1"/><text y="1.45" text-anchor="middle">${i + 1}</text></g>` : '').join('')}`; this.mark();
  }
  async press(v) {
    const [a, id] = v.split('|'); if (a === 'close') this.close(); else if (a === 'map') { if (id === this.map) return; this.map = id; const [m, y] = this.now(), L = yardsOf(id); this.yard = m === id && L.some(d => d.id === y) ? y : L[0].id; this.draw(); this.box.querySelector(`[data-v="map|${id}"]`)?.focus(); } else if (a === 'pick') { this.yard = id; this.mark(); this.box.querySelector(`.yd[data-v="pick|${id}"]`)?.scrollIntoView({ block: 'nearest' }); }
    else if (a === 'go') { this.busy = true; this.mark(); let e = ''; try { e = await this.go(this.map, this.yard, this.fresh); } catch (q) { console.error(q); e = 'That did not work. Try it once more'; } this.busy = false; if (e) { this.box.hidden = false; this.box.querySelector('.say').textContent = e; this.mark(); } else this.close(true); }
  }
}
