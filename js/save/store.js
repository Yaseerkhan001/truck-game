// Saved games. The running game lives in localStorage under one key; named saves and rotating backups live in IndexedDB. Where a browser has
// no IndexedDB, they go into localStorage as well. Every record carries a version and a checksum and is checked before it is used.
export const VER = 2, KEY = 'ghatraja.v1', BAK = 'ghatraja.v1.bak', RING = 5, MOST = 12;
export const sum = s => { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return (h >>> 0).toString(36) + '.' + s.length; };
const num = (v, a, b) => typeof v === 'number' && Number.isFinite(v) && v >= a && v <= b;
// '' when a save can be loaded, otherwise the reason in plain words. maps and models: what this version of the game has
export function check(o, maps, models) {
  if (!o || typeof o !== 'object') return 'This save cannot be read'; if ((o.ver ?? 1) > VER) return 'This save comes from a newer version of the game. Update the game first'; if (o.map && !maps.includes(o.map)) return 'This save needs a map that is not in this version'; const c = o.career; if (!c) return num(o.money ?? 0, -1e12, 1e12) ? '' : 'The money in this save is not a number';
  if (!num(c.min, 0, 1e9) || !num(c.xp, 0, 1e12) || !Array.isArray(c.trucks) || !c.trucks.length || !Array.isArray(c.garages)) return 'Parts of this save are missing'; if (c.trucks.some(t => !t.id || !models.includes(t.model))) return 'This save has a truck that is not in this version'; const b = c.book; if (!b || !Number.isSafeInteger(b.paise)) return 'The accounts in this save are damaged'; let s = 0; for (const d in b.sum) for (const k in b.sum[d]) s += b.sum[d][k]; if (s !== b.paise) return 'The accounts in this save do not add up'; const S = o.sim; if (S && (![S.truck?.x, S.truck?.z, S.truck?.yaw].every(v => num(v, -1e6, 1e6)) || !S.job)) return 'The position in this save is damaged'; return '';
}
// The copy that the game continues from. Returns { text, from } with the newest one that can be read
export function readNow() { for (const [k, from] of [[KEY, 'now'], [BAK, 'backup']]) { let t = null; try { t = localStorage.getItem(k); } catch { return { none: true }; } if (!t) { if (k === KEY) { let b = null; try { b = localStorage.getItem(BAK); } catch {} if (!b) return { none: true }; } continue; } try { const o = JSON.parse(t); if (o && typeof o === 'object') { if (k === KEY) try { localStorage.setItem(BAK, t); } catch {} return { o, from }; } } catch {} } return { broken: true }; }
export function writeNow(o) { try { localStorage.setItem(KEY, JSON.stringify(o)); return ''; } catch (e) { return /quota/i.test(e?.name + e?.message) ? 'full' : 'off'; } }

export class Saves {
  constructor(name = 'ghatraja') { this.name = name; this.db = null; }
  open() {
    return this.ready ??= new Promise(done => { let over = false; const end = d => { if (!over) { over = true; this.db = d; done(this); } else d?.close(); }; setTimeout(() => end(null), 3000); try { const q = indexedDB.open(this.name, 1); q.onupgradeneeded = () => { if (!q.result.objectStoreNames.contains('saves')) q.result.createObjectStore('saves', { keyPath: 'id' }); }; q.onsuccess = () => end(q.result); q.onerror = q.onblocked = () => end(null); } catch { end(null); } });
  }
  get kind() { return this.db ? 'IndexedDB' : 'localStorage'; }
  tx(mode, f) { return new Promise((ok, no) => { let r; const t = this.db.transaction('saves', mode), q = f(t.objectStore('saves')); if (q) q.onsuccess = () => r = q.result; t.oncomplete = () => ok(r); t.onabort = t.onerror = () => no(t.error ?? q?.error ?? new Error('write failed')); }); }
  low() { try { return JSON.parse(localStorage.getItem('ghatraja.slots') || '{}'); } catch { return {}; } }
  async all() { await this.open(); return this.db ? await this.tx('readonly', s => s.getAll()) : Object.values(this.low()); }
  // Newest first, without the heavy part
  async list() { return (await this.all()).map(({ data, ...r }) => ({ ...r, ok: r.hash === sum(data ?? '') })).sort((a, b) => b.at - a.at); }
  async raw(id) { await this.open(); return this.db ? this.tx('readonly', s => s.get(id)) : this.low()[id]; }
  // Writes a record and reads it back. An interrupted write leaves the old record as it was
  async put(r) { await this.open(); const rec = { ...r, ver: VER, at: r.at ?? Date.now(), hash: sum(r.data) }; if (this.db) await this.tx('readwrite', s => s.put(rec)); else { const L = this.low(); delete rec.pic; L[rec.id] = rec; try { localStorage.setItem('ghatraja.slots', JSON.stringify(L)); } catch (e) { if (/quota/i.test(e?.name + e?.message)) throw e; throw new Error('This browser does not let the game save. Show the game as text below and keep the text'); } } const b = await this.raw(rec.id); if (!b || b.hash !== sum(b.data ?? '')) throw new Error('The save could not be checked'); return rec; }
  async del(id) { await this.open(); if (this.db) await this.tx('readwrite', s => s.delete(id)); else { const L = this.low(); delete L[id]; localStorage.setItem('ghatraja.slots', JSON.stringify(L)); } }
  // Automatic saves take turns: the oldest of five is replaced
  async auto(r) { const L = (await this.list()).filter(q => q.kind === 'auto'), free = [...Array(RING).keys()].map(i => 'auto-' + i).find(id => !L.some(q => q.id === id)); return this.put({ ...r, kind: 'auto', id: free ?? L.at(-1).id }); }
  async load(id) { const r = await this.raw(id); if (!r) throw new Error('This save is gone'); if (r.ver > VER) throw new Error('This save comes from a newer version of the game'); if (r.hash !== sum(r.data ?? '')) throw new Error('This save is damaged'); return JSON.parse(r.data); }
  async newest(fits = () => true) { for (const r of await this.list()) if (r.ok) try { const o = await this.load(r.id); if (fits(o)) return { o, r }; } catch {} return null; }
}
