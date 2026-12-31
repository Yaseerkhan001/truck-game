// Talks to the convoy server: join, reconnect, the shared clock, and the last places of the other trucks. It knows nothing about drawing.
export const PROTO = 1, FLAG = { low: 1, high: 2, left: 4, right: 8, hazard: 16, brake: 32, rev: 64, horn: 128, on: 256, trailer: 512, fog: 1024, roof: 2048, work: 4096, cabin: 8192, legs: 16384, wipe: 32768, lift: 65536, cable: 131072 };
const GRACE = 120e3, PLACE = 'ghatraja.convoy', r3 = v => Math.round(v * 1000) / 1000;
export class Link {
  // o: url, snap() → list of numbers, say(kind, message)
  constructor(o) { Object.assign(this, o); this.state = 'off'; this.members = new Map(); this.n = 0; this.off = 0; this.rtt = null; this.why = ''; this.stat = { in: 0, out: 0, got: 0, sent: 0 }; this.beatT = 0; }
  get on() { return this.state === 'in' || this.state === 'lost'; } get leader() { return this.on && this.lead === this.id; } get now() { return Date.now() + this.off; }
  open(first) {
    this.shut(); this.state = this.state === 'lost' ? 'lost' : 'opening'; let ws; try { ws = new WebSocket(this.url); } catch { this.closed(false); return; } this.ws = ws; let met = false; const t = setTimeout(() => { if (!met) ws.close(); }, 6000);
    ws.onopen = () => { met = true; clearTimeout(t); this.pings = 0; this.ping(); this.send(first); }; ws.onmessage = e => { if (ws !== this.ws || typeof e.data !== 'string') return; this.stat.in += e.data.length; this.stat.got++; let m; try { m = JSON.parse(e.data); } catch { return; } this.got(m); }; ws.onclose = () => { clearTimeout(t); if (ws === this.ws) this.closed(met); };
  }
  shut() { const w = this.ws; this.ws = null; if (w) { w.onclose = w.onmessage = null; w.close(); } }
  send(m) { if (this.ws?.readyState !== 1) return false; const t = JSON.stringify(m); if (m.k === 's' && this.ws.bufferedAmount > 65536) return false; this.stat.out += t.length; this.stat.sent++; this.ws.send(t); return true; }
  ping() { this.send({ k: 'ping', t: Date.now() }); }
  list() { this.open({ k: 'list' }); }
  create(o) { this.want = null; this.open({ k: 'create', v: PROTO, ...o }); }
  join(code, name, cfg) { this.want = { code, name }; this.open({ k: 'join', v: PROTO, code, name, cfg }); }
  // The place in a convoy outlives a reload of the page
  place() { try { const p = JSON.parse(sessionStorage.getItem(PLACE) || 'null'); return p && Date.now() - p.at < GRACE ? p : null; } catch { return null; } }
  again(cfg) { const p = this.place(); if (!p) return false; this.state = 'lost'; this.lostAt ??= Date.now(); this.open({ k: 'join', v: PROTO, code: p.code, name: p.name, token: p.token, cfg, again: true }); return true; }
  keep() { if (this.token) try { sessionStorage.setItem(PLACE, JSON.stringify({ code: this.code, name: this.name, token: this.token, at: Date.now() })); } catch {} } forget() { try { sessionStorage.removeItem(PLACE); } catch {} }
  leave() { this.send({ k: 'leave' }); this.end(''); } end(why) { clearTimeout(this.timer); this.shut(); this.state = 'off'; this.members.clear(); this.job = this.meet = this.token = this.id = null; this.lostAt = null; this.forget(); this.why = why; this.say('end', why); }
  closed(met) { this.ws = null; if (this.token || this.state === 'lost') { if (this.state !== 'lost') { this.state = 'lost'; this.lostAt = Date.now(); this.tries = 0; this.say('lost'); } if (Date.now() - this.lostAt > GRACE) { this.end('The connection to the convoy did not come back'); return; } const w = Math.min(15, 1.2 * 2 ** (this.tries = (this.tries ?? 0) + 1)) * 1000; this.timer = setTimeout(() => { this.keep(); if (!this.again(this.cfg())) this.end('The connection to the convoy did not come back'); }, w); return; } this.state = 'off'; this.say(met ? 'closed' : 'noserver'); }
  got(m) {
    const M = this.members; switch (m.k) {
      case 'in': { this.state = 'in'; this.tries = 0; this.lostAt = null; Object.assign(this, { id: m.id, token: m.token, code: m.code, title: m.title, type: m.type, chat: m.chat, cap: m.cap, map: m.map, lead: m.lead, job: m.job, meet: m.meet, n: 0 }); M.clear(); for (const p of m.members) M.set(p.id, p); this.name = M.get(m.id).name; this.clock(m.world); this.keep(); this.say('in', m); for (const a of m.snaps) this.say('snap', a); break; }
      case 'no': if (['expired', 'moved'].includes(m.code) || this.state === 'lost' && m.code === 'code') this.end(m.why); else { if (this.state === 'opening') { this.shut(); this.state = 'off'; } this.say('no', m); } break; case 'out': this.end(m.why ?? ''); break;
      case 'list': if (this.state === 'opening') { this.shut(); this.state = 'off'; } this.say('list', m.list); break; case 'pong': { const t = Date.now(), r = t - m.t; if (this.rtt == null || r <= this.rtt + 3 || this.pings++ > 5) { this.off = m.at - (m.t + t) / 2; this.rtt = r; this.pings = 0; } this.lag = r; break; }
      case 'join': M.set(m.m.id, m.m); this.say('join', m.m); break; case 'gone': { const p = M.get(m.id); M.delete(m.id); this.say('gone', { ...p, why: m.why, id: m.id }); break; } case 'lost': if (M.get(m.id)) M.get(m.id).on = false; this.say('member', m); break;
      case 'back': case 'cfg': { const p = M.get(m.id); if (p) { p.cfg = m.cfg; p.on = true; this.say(m.k, p); } break; } case 'lead': this.lead = m.id; this.say('lead', M.get(m.id)); break; case 'world': this.clock(m.world); this.say('world'); break;
      case 'job': this.job = m.job; this.say('job', m); break; case 'meet': this.meet = m.meet; this.say('meet', m.meet); break; case 'p': for (const a of m.a) this.say('snap', a); break; case 'award': this.say('award', m); break; case 'chat': this.say('chat', m);
    }
  }
  clock(w) { this.w = { ...w }; }
  // Hour of the day and the clock of the traffic lights, the same for everybody
  get hour() { return (this.w.hour + (this.now - this.w.at) / 1000 * 15 / 3600 + 24) % 24; } get time() { return this.w.time + (this.now - this.w.at) / 1000; }
  tick(dt) { if (this.state !== 'in') return; if ((this.beatT += dt) >= 1 / 15) { this.beatT %= 1 / 15; this.push(); } if ((this.pingT = (this.pingT ?? 0) - dt) < 0) { this.pingT = 4; this.ping(); this.keep(); } }
  push() { const a = this.snap(); if (a) this.send({ k: 's', n: ++this.n, a: a.map(r3) }); }
}
