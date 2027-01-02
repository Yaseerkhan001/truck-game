// The two drivers, the papers of driver and truck, and what breaking a rule costs. Plain data and rules, no pictures.
export const CREW = {
  sincere: { name: 'Satyam', title: 'The sincere one', text: 'Wears his belt, keeps to the speed limit, stops at red and pulls over when the police ask. He renews every paper on time.',
    can: ['Holds the speed limit by himself', 'Brakes for red lights', 'Stops when the police wave', 'Papers are always valid'],
    say: { start: ['Belt on, papers in the box. Let us go.', 'Mirrors checked. We leave slowly and arrive early.'], limit: ['{v} is the limit here. I keep to it.', 'Slowly, slowly. {v} means {v}.'], red: ['Red light. We wait.', 'It is red. Two minutes will not make us poor.'], pass: ['Let them go past. We have a family at home.'], call: ['Police. I am stopping, nothing to hide.'], ok: ['Thank you, sir. Good day to you.'], bad: ['My mistake, sir. It will not happen again.'], hit: ['Oh no. Is everybody all right?'], late: ['The pollution paper was due. I have renewed it.'] } },
  aggressive: { name: 'Toofan', title: 'The wild one', text: 'No belt, no limits, no patience. He jumps signals, shoves through traffic and never stops for a whistle unless you make him.',
    can: ['No speed limiter', 'Others jump out of his way', 'Can run from the police', 'Nobody reminds you of old papers'],
    say: { start: ['Hold on to something. Toofan is at the wheel!', 'Brakes? Those are for people with time.'], limit: ['{v}? That sign is for bullock carts!', 'The needle still has room. So do I!'], red: ['Red is only orange with a bad temper!', 'The signal blinked first. I saw it.'], pass: ['Move it, tortoise! Some of us have a life!', 'Left side, hero! The storm is coming!'], call: ['A whistle? For me? Let them wave.'], chase: ['They want a race? They will get a race!', 'Catch a storm with a jeep? Good luck!'], caught: ['Fine, fine. The engine was tired, not me.'], away: ['Gone like the wind. Did you see their faces?'], ok: ['See? Clean as a temple floor. Mostly.'], bad: ['That is daylight robbery. With a receipt!'], hit: ['He came at ME! You all saw it!', 'That was parked wrong. It is straight now.'] } },
};
// days: how long a new one lasts. cost: to renew it. fine: when it has run out
export const PAPERS = {
  dl: { name: 'Driving licence, heavy vehicles', days: 400, cost: 600, fine: 3000, own: true }, rc: { name: 'Registration certificate', days: 0 }, ins: { name: 'Insurance', days: 45, cost: 1800, fine: 2000 },
  permit: { name: 'National permit', days: 60, cost: 1500, fine: 2500 }, fit: { name: 'Fitness certificate', days: 50, cost: 900, fine: 1500 }, puc: { name: 'Pollution certificate', days: 15, cost: 150, fine: 1000 },
};
export const RULES = {
  speed: ['Driving too fast', 1000], red: ['Jumped a red light', 1000], wrong: ['Driving on the wrong side', 1500], dark: ['No lights at night', 500], hit: ['Hit another vehicle', 2000], rash: ['Dangerous driving', 1500], barrier: ['Hit a police barricade', 2000], fled: ['Did not stop for the police', 5000],
  belt: ['No seat belt', 500], load: ['Overloaded', 4000], tired: ['Too many hours at the wheel', 800], lamp: ['Broken headlamp', 300],
};
export class Law {
  // day(): the day of the career
  constructor(saved, day) { this.day = day; this.load(saved); }
  load(o) { const d = this.day(), v = this.v = { who: CREW[o?.who] ? o.who : null, met: o?.met ?? {}, until: {}, log: { stops: 0, clean: 0, fines: 0, paid: 0, chases: 0, away: 0, ...o?.log } }; for (const k in PAPERS) { const P = PAPERS[k]; for (const key of P.own ? ['sincere', 'aggressive'].map(w => `${k}:${w}`) : [k]) v.until[key] = Number.isFinite(o?.until?.[key]) ? o.until[key] : d + P.days; } }
  toJSON() { return this.v; }
  get who() { return this.v.who ?? 'sincere'; } get crew() { return CREW[this.who]; } get chosen() { return !!this.v.who; } get sincere() { return this.v.who === 'sincere'; } get wild() { return this.v.who === 'aggressive'; }
  key(k) { return PAPERS[k].own ? `${k}:${this.who}` : k; }
  left(k) { return PAPERS[k].days ? this.v.until[this.key(k)] - this.day() : Infinity; }
  valid(k) { return this.left(k) >= 0; }
  // The wild one forgot his pollution paper before you met him
  pick(w) { if (!CREW[w]) return false; this.v.who = w; if (!this.v.met[w]) { this.v.met[w] = 1; if (w === 'aggressive') this.v.until.puc = this.day() - 1; } return true; }
  renew(k) { this.v.until[this.key(k)] = this.day() + PAPERS[k].days; return PAPERS[k].cost; }
  due() { return Object.keys(PAPERS).filter(k => !this.valid(k)); }
  // facts: what the officer sees at the truck { belt, load (t over), tired, lamp, goods }. sins: rules broken before the stop
  check(sins, facts) {
    const papers = Object.entries(PAPERS).map(([k, P]) => { const n = this.left(k); return { k, name: P.name, ok: n >= 0, note: n === Infinity ? 'Valid' : n >= 0 ? `Valid, ${n} day${n === 1 ? '' : 's'} left` : 'Run out', fine: n >= 0 ? 0 : P.fine }; }); papers.push({ k: 'goods', name: 'Goods note', ok: true, note: facts.goods || 'No load', fine: 0 });
    const S = new Set(sins); if (facts.belt === false) S.add('belt'); if (facts.load > 0) S.add('load'); if (facts.tired) S.add('tired'); if (facts.lamp) S.add('lamp'); const rules = [...S].filter(k => RULES[k]).map(k => ({ k, name: RULES[k][0], note: facts.notes?.[k] ?? '', fine: RULES[k][1] })); return { papers, rules, total: [...papers, ...rules].reduce((a, q) => a + q.fine, 0) };
  }
  done(r) { const L = this.v.log; L.stops++; if (!r.total) L.clean++; else { L.fines += r.rules.length + r.papers.filter(p => !p.ok).length; L.paid += r.total; } }
}
