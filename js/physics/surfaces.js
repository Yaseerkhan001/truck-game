// Road surfaces. mu: peak grip at the reference wheel load. slide: share of peak grip left when the tyre fully slides.
// kp, ap: slip ratio and tan(slip angle) at peak grip. crr: rolling resistance. rough: height of small bumps in metres.
export const SURFACES = {
  asphalt:  { name: 'Dry asphalt', mu: .80, slide: .78, kp: .15, ap: .30, crr: .0062, rough: .0035 },
  wet:      { name: 'Wet asphalt', mu: .52, slide: .66, kp: .13, ap: .26, crr: .0072, rough: .0035 },
  concrete: { name: 'Concrete', mu: .82, slide: .78, kp: .15, ap: .30, crr: .0058, rough: .002 },
  gravel:   { name: 'Gravel', mu: .55, slide: .92, kp: .28, ap: .42, crr: .021, rough: .011 },
  dirt:     { name: 'Dirt', mu: .50, slide: .90, kp: .28, ap: .42, crr: .038, rough: .020 },
  mud:      { name: 'Mud', mu: .32, slide: .92, kp: .35, ap: .48, crr: .085, rough: .028 },
  snow:     { name: 'Snow', mu: .26, slide: .85, kp: .16, ap: .26, crr: .018, rough: .006 },
  ice:      { name: 'Ice', mu: .11, slide: .75, kp: .07, ap: .13, crr: .009, rough: .002 },
};
for (const s of Object.values(SURFACES)) { const C = 2 - 2 * Math.asin(s.slide) / Math.PI; s.C = C; s.B = Math.tan(Math.PI / (2 * C)); }
// Blend two surfaces into `o`, for example dry and wet asphalt while the road is drying
export function mix(o, a, b, t) { for (const k of ['mu', 'slide', 'kp', 'ap', 'crr', 'rough', 'C', 'B']) o[k] = a[k] + (b[k] - a[k]) * t; o.name = t > .5 ? b.name : a.name; return o; }
// What the weather does to paved roads: standing water at speed, and snow
export const AIR = { aqua: 1, white: 0 };
export function paved(o) { if (AIR.white > .02) { const S = SURFACES.snow, t = Math.min(1, AIR.white * 1.6); for (const k of ['mu', 'slide', 'kp', 'ap', 'crr', 'rough', 'C', 'B']) o[k] += (S[k] - o[k]) * t; if (t > .5) o.name = S.name; } if (AIR.aqua < 1) { o.mu *= AIR.aqua; if (AIR.aqua < .85) o.name = 'Standing water'; } return o; }
// Share of peak grip at combined slip r (r = 1 is the peak). Shaped like the Pacejka sine formula.
export const curve = (s, r) => Math.sin(s.C * Math.atan(s.B * r));
