// The books. Every rupee that moves is one entry, counted in whole paise. The balance is always the sum of the entries.
// group: 'op' earnings and running costs, 'asset' things bought and sold, 'debt' loans, 'equity' the money you started with
export const KINDS = {
  start: ['Opening balance', 'equity'], haul: ['Haulage', 'op'], bonus: ['Bonuses', 'op'], wage: ['Wages earned', 'op'], fleet: ['Income from drivers', 'op'], deduct: ['Deductions', 'op'], fuel: ['Diesel', 'op'], toll: ['Tolls', 'op'], fine: ['Fines', 'op'], papers: ['Papers and permits', 'op'], repair: ['Repairs', 'op'], service: ['Service and washing', 'op'], tow: ['Towing', 'op'], pay: ['Salaries', 'op'], insure: ['Insurance', 'op'], rent: ['Garage costs', 'op'], hire: ['Hiring', 'op'], cancel: ['Cancelled jobs', 'op'], interest: ['Loan interest', 'op'],
  truck: ['Trucks', 'asset'], part: ['Truck parts and paint', 'asset'], garage: ['Garages', 'asset'], loan: ['Loans received', 'debt'], repay: ['Loan repayments', 'debt'],
};
const DAY = 1440;
export class Ledger {
  constructor(o) { this.list = o?.list ?? []; this.refs = new Set(o?.refs ?? []); this.sum = o?.sum ?? {}; this.next = o?.next ?? 1; this.paise = o?.paise ?? 0; }
  get rupees() { return this.paise / 100; }
  // ref: a name that may be booked only once, such as the payment of one job. Returns false when it was booked before
  post(t, kind, rupees, text = '', ref = null) {
    if (!KINDS[kind]) throw new Error('unknown kind ' + kind); const a = Math.round(rupees * 100); if (!Number.isSafeInteger(a)) throw new Error('bad amount'); if (ref) { if (this.refs.has(ref)) return false; this.refs.add(ref); if (this.refs.size > 3000) this.refs.delete(this.refs.values().next().value); }
    if (!a && !ref) return true; this.paise += a; const d = Math.floor(t / DAY), S = this.sum[d] ??= {}; S[kind] = (S[kind] ?? 0) + a; const l = this.list.at(-1);
    // Diesel and repairs run while the nozzle is open: one entry for one stop
    if (!ref && l && l.kind === kind && l.text === text && t - l.t < 40 && ['fuel', 'repair'].includes(kind)) { l.a += a; l.t = t; return true; } this.list.push({ n: this.next++, t: Math.round(t), kind, a, text, ref }); if (this.list.length > 400) this.list.splice(0, this.list.length - 400); return true;
  }
  // Totals for the days from..to, both included
  report(from, to) { const by = {}; let rev = 0, cost = 0, asset = 0, debt = 0; for (const d in this.sum) if (+d >= from && +d <= to) for (const k in this.sum[d]) { const a = this.sum[d][k], g = KINDS[k][1]; by[k] = (by[k] ?? 0) + a; if (g === 'op') a > 0 ? rev += a : cost -= a; else if (g === 'asset') asset += a; else if (g === 'debt') debt += a; } for (const k in by) by[k] /= 100; return { by, revenue: rev / 100, expenses: cost / 100, profit: (rev - cost) / 100, assets: asset / 100, debt: debt / 100 }; }
  // The sum of all days has to equal the balance
  check() { let s = 0; for (const d in this.sum) for (const k in this.sum[d]) s += this.sum[d][k]; return s === this.paise; }
  toJSON() { return { list: this.list, refs: [...this.refs], sum: this.sum, next: this.next, paise: this.paise }; }
}
