// People: five kinds of figure, one material. Their joints bend in the shader; here are the shapes and the way they move.
import * as THREE from 'three';
import { clamp, wrapAngle, rng } from '../util.js';
import { Shape, Herd, lifeMaterial, tint } from './body.js';

const DARK = 0x17110d, GREY = 0xb9b4aa, GOLD = 0xc9962e, SOLE = 0x2b1d15;
// Joints: 0 trunk, 1 and 2 legs, 3 and 4 arms, 5 head, 6 skirt, 7 stool that shows only when someone sits.  Pose: hip l r, knee l r | shoulder l r, elbow l r | head turn, head nod, lean, sink
const BEND = `float y=p.y; if(b>.5&&b<2.5){float l=step(1.5,b),h=mix(pA.x,pA.y,l),k=mix(pA.z,pA.w,l); float w=smoothstep(.57,.41,y); q=rX(q,vec3(0.,.49,.0),k*w); q=rX(q,vec3(0.,.91,0.),-h*smoothstep(.98,.84,y));}
else if(b>5.5&&b<6.5){float l=smoothstep(-.1,.1,p.x),h=mix(pA.x,pA.y,l),k=mix(pA.z,pA.w,l); q=rX(q,vec3(0.,.49,0.),k*smoothstep(.62,.36,y)*.8); q=rX(q,vec3(0.,.91,0.),-h*smoothstep(1.,.7,y)*.9);}
else if(b>2.5&&b<4.5){float l=step(3.5,b),h=mix(pB.x,pB.y,l),k=mix(pB.z,pB.w,l),sx=l*2.-1.; float in2=smoothstep(.9,1.9,k)*.55; q=rX(q,vec3(0.,1.14,0.),-k*smoothstep(1.2,1.08,y)); q=rZ(q,vec3(sx*.2,1.14,0.),sx*in2*smoothstep(1.2,1.08,y)); q=rX(q,vec3(0.,1.41,0.),-h);}
else if(b>4.5&&b<5.5){float w=smoothstep(1.44,1.52,y); q=rY(q,vec3(0.),pC.x*w); q=rX(q,vec3(0.,1.5,0.),pC.y*w);}
if(b>6.5){q*=step(.2,pC.w);}else{ if(b<.5||b>2.5)q=rX(q,vec3(0.,.92,0.),pC.z*(b>5.5?smoothstep(.9,1.02,y):1.)); q.y-=pC.w;}`;
let MAT = null; export const figureMaterial = () => MAT ??= lifeMaterial(BEND, '', 'person');

function head(S, d, o) {
  S.hose(5, 2, [[1.42, -.004, .05, .052], [1.53, .004, .046, .05]], { skip: 1 }); S.hose(5, 2, [[1.497, .034, .022, .022], [1.512, .03, .045, .05], [1.55, .018, .063, .078], [1.6, .01, .073, .092], [1.655, .004, .077, .098], [1.71, -.002, .07, .088], [1.75, -.006, .046, .06], [1.765, -.008, .01, .014]], { seg: d ? 12 : 6 });
  // Hair: a second cap that leaves the face free
  if (o.hair !== null) S.hose(5, 3, [[1.56, -.03, .06, .06], [1.6, -.02, .08, .088], [1.655, -.012, .0845, .1], [1.715, -.006, .08, .098], [1.76, -.008, .055, .068], [1.781, -.01, .012, .016]], { seg: d ? 12 : 6, fix: o.hair ?? DARK, warp: q => { const f = q[1] < 1.7 ? clamp((q[2] - .005) * 22, 0, 1) : 0; q[2] -= f * .06; q[0] *= 1 - f * .14; } });
  if (!d) return; S.blob(5, 2, 0, 1.612, .107, .0125, .02, .016, 0, 6, 4); for (const s of [-1, 1]) { S.blob(5, 2, s * .078, 1.612, -.002, .009, .024, .016, 0, 5, 4); S.blob(5, 3, s * .029, 1.637, .091, .0125, .0085, .008, 0xefe9df, 6, 4); S.blob(5, 3, s * .029, 1.637, .0975, .0058, .0062, .004, 0x1a0f0a, 5, 3); S.block(5, 3, s * .03, 1.656, .0925, .03, .005, .01, DARK); } S.blob(5, 3, 0, 1.566, .09, .021, .0055, .008, 0x7a3b34, 6, 3); if (o.tache) S.block(5, 3, 0, 1.583, .0965, .052, .0085, .012, o.tache); if (o.beard) S.hose(5, 3, [[1.49, .038, .02, .02], [1.52, .034, .05, .054], [1.56, .024, .066, .08]], { seg: 10, fix: o.beard, skip: 1 });
}
function arms(S, d, sleeve, zone = 0, o = {}) { for (const s of [-1, 1]) { const b = s < 0 ? 3 : 4, x = s * .2; S.hose(b, zone, [[1.432, -.004, .03, .04, -s * .05], [1.415, 0, .052, .056, -s * .026], [1.37, 0, .053, .057, -s * .006], [1.26, 0, .048, .052], [sleeve, 0, .047, .05], [sleeve - .004, 0, .036, .038]], { x, seg: d ? 9 : 5 }); S.hose(b, 2, [[sleeve + .02, 0, .037, .04], [1.14, .002, .034, .037], [1.02, .006, .031, .034], [.9, .01, .023, .025]], { x, seg: d ? 8 : 5, skip: 1 }); S.hose(b, 2, [[.905, .01, .02, .024], [.87, .012, .019, .038], [.82, .018, .017, .038], [.77, .022, .012, .026]], { x, seg: d ? 8 : 4 }); if (d) S.hose(b, 2, [[.875, .04, .011, .012], [.835, .058, .009, .01]], { x: x - s * .004, seg: 5 }); if (o.bangles && d) for (const y of [.925, .94, .955]) S.hose(b, 3, [[y - .004, .009, .029, .031], [y + .004, .009, .029, .031]], { x, fix: o.bangles, seg: 8 }); } }
function shoe(S, d, fix = SOLE) { for (const s of [-1, 1]) S.hose(s < 0 ? 1 : 2, 3, [[.045, -.075, .03, .03], [.045, -.05, .043, .045], [.05, .0, .041, .05], [.035, .08, .047, .035], [.028, .14, .038, .026], [.024, .165, .016, .012]], { x: s * .088, fix, seg: d ? 8 : 5 }); }
function legs(S, d, rings, zone) { for (const s of [-1, 1]) S.hose(s < 0 ? 1 : 2, zone, rings.map(r => [...r, -s * (r[0] > .8 ? .012 : 0)]), { x: s * .088, seg: d ? 10 : 5 }); }
const TROUSER = [[.96, -.002, .07, .09], [.88, -.006, .088, .1], [.72, 0, .078, .085], [.54, .002, .062, .068], [.42, -.004, .06, .066], [.25, -.004, .054, .06], [.085, 0, .056, .066], [.08, 0, .03, .03]];
const stool = S => { S.hose(7, 3, [[.42, 0, .15, .15], [.45, 0, .16, .16]], { fix: 0xa62f2a, seg: 9 }); for (let i = 0; i < 4; i++) S.hose(7, 3, [[0, 0, .018, .018], [.43, 0, .018, .018]], { x: i % 2 ? .1 : -.1, warp: q => { q[2] += i < 2 ? .1 : -.1; }, fix: 0xa62f2a, seg: 4, skip: 1 }); };
const TRUNK = [[.885, -.004, .135, .1], [.93, -.004, .152, .108], [1.02, 0, .148, .104], [1.12, .004, .153, .107], [1.24, .006, .172, .117], [1.33, .002, .19, .114], [1.385, -.002, .197, .098], [1.42, -.005, .158, .082], [1.445, -.006, .1, .066], [1.465, -.004, .06, .056]];
const hips = (S, d, zone, k = 1) => S.hose(0, zone, [[.825, -.004, .05, .06], [.86, -.004, .125, .092], [.93, -.004, .151, .107]].map(r => [r[0], r[1], r[2] * k, r[3] * k]), { seg: d ? 12 : 7 });
const KIT = {
  man(S, d) { head(S, d, { tache: DARK }); hips(S, d, 1); S.hose(0, 0, TRUNK.slice(1), { seg: d ? 14 : 7 }); if (d) { S.hose(0, 3, [[.925, -.004, .1535, .1095], [.955, -.003, .1535, .1095]], { seg: 14, fix: 0x241a14, skip: 1 }); S.block(0, 3, 0, .94, .107, .035, .028, .008, GOLD); S.block(0, 0, -.075, 1.28, .117, .07, .075, .01); for (const y of [1.06, 1.15, 1.24, 1.33]) S.blob(0, 3, 0, y, .113 + (y > 1.1 ? .008 : 0) - (y > 1.3 ? .008 : 0), .006, .006, .004, 0xe8e2d4, 5, 3); } arms(S, d, 1.19); legs(S, d, TROUSER, 1); shoe(S, d); },
  woman(S, d) {
    head(S, d, {}); S.blob(5, 3, 0, 1.63, -.118, .05, .05, .042, DARK, d ? 9 : 5, d ? 7 : 4); if (d) { S.blob(5, 3, 0, 1.668, .099, .0065, .0065, .004, 0xb3202a, 6, 4); for (const s of [-1, 1]) S.blob(5, 3, s * .083, 1.583, .002, .006, .012, .006, GOLD, 5, 4); S.hose(5, 3, [[1.63, -.17, .035, .02], [1.66, -.16, .045, .022]], { fix: 0xf2ead8, seg: 8 }); }
    S.hose(0, 1, [[1.05, 0, .118, .092], [1.14, .004, .122, .096], [1.25, .018, .145, .118], [1.33, .008, .165, .106], [1.385, -.002, .175, .09], [1.415, -.004, .135, .078], [1.44, -.006, .085, .06], [1.46, -.004, .056, .052]], { seg: d ? 14 : 7 }); S.hose(0, 2, [[.97, 0, .135, .102], [1.06, 0, .117, .091]], { seg: d ? 12 : 6, skip: 1 });
    S.hose(6, 0, [[1.01, 0, .128, .1], [.94, -.004, .155, .125], [.84, -.01, .175, .145], [.66, 0, .165, .145], [.42, .004, .16, .15], [.2, .006, .17, .165], [.055, .008, .185, .18], [.05, .008, .1, .1]], { seg: d ? 16 : 8, warp: (q, i, t) => { if (d && i > 2 && i < 7) q[2] += Math.cos(t * 5) * .006 * i * (q[2] > 0 ? 1 : .3); } }); S.hose(6, 3, [[.052, .008, .187, .182], [.085, .008, .1865, .181]], { seg: d ? 16 : 8, fix: GOLD, skip: 1 });
    // The end of the saree: across the chest, over the left shoulder and down the back
    for (const [z0, off, f] of d ? [[0, 0, 0], [3, .045, GOLD]] : [[0, 0, 0]]) { const w = z0 ? .012 : .045; S.hose(0, z0, [[.98, .09, w * 1.6, .014, .1], [1.1, .108, w * 1.5, .012, .065], [1.24, .135, w * 1.4, .012, .0], [1.36, .106, w * 1.2, .012, -.07], [1.445, .02, w, .014, -.105], [1.42, -.07, w, .014, -.11], [1.25, -.125, w * 1.2, .012, -.11], [1.0, -.14, w * 1.4, .012, -.115], [.72, -.175, w * 1.5, .012, -.12]], { seg: 6, x: off, fix: f || DARK }); } arms(S, d, 1.27, 1, { bangles: GOLD }); shoe(S, d, 0x6b3a24);
  },
  elder(S, d) { head(S, d, { hair: GREY, tache: 0xd8d4ca, beard: d ? 0xcfcac0 : 0 }); S.hose(5, 1, [[1.66, -.006, .088, .108], [1.7, -.006, .108, .125], [1.745, -.008, .105, .12], [1.79, -.01, .07, .08], [1.81, -.01, .02, .02]], { seg: d ? 14 : 7, warp: (q, i, t) => { if (d) q[1] += Math.sin(t * 2 + i) * .008; } }); S.hose(0, 0, TRUNK.map((r, i) => i < 2 ? [r[0] - .12 * (1 - i), r[1], r[2] + .025, r[3] + .025] : r), { seg: d ? 14 : 7 }); arms(S, d, 1.0); S.hose(6, 3, [[.95, 0, .15, .11], [.8, 0, .175, .14], [.5, .004, .165, .14], [.3, .006, .17, .15], [.2, .008, .175, .155], [.195, .008, .08, .08]], { seg: d ? 14 : 7, fix: 0xe6dfcf, warp: (q, i, t) => { if (d && i > 1 && i < 5) q[2] += Math.cos(t * 4) * .012; } }); legs(S, d, [[.4, 0, .045, .05], [.25, -.004, .042, .046], [.08, 0, .034, .038]], 2); shoe(S, d, 0x4d2f1d); if (d) S.hose(0, 1, [[1.2, .125, .03, .01, .11], [1.38, .1, .035, .01, .1], [1.44, .01, .04, .012, .1], [1.38, -.09, .035, .01, .1], [1.15, -.12, .03, .01, .1]], { seg: 6 }); },
  child(S, d) { head(S, d, {}); hips(S, d, 1, .9); S.hose(0, 0, TRUNK.slice(1).map(r => [r[0], r[1], r[2] * .9, r[3] * .92]), { seg: d ? 12 : 7 }); arms(S, d, 1.24); legs(S, d, [[.95, 0, .07, .088], [.87, -.004, .09, .1], [.66, 0, .088, .096], [.6, 0, .09, .098], [.598, 0, .04, .04]], 1); legs(S, d, [[.64, 0, .052, .058], [.5, 0, .046, .052], [.3, -.006, .04, .046], [.16, 0, .033, .038]], 2); legs(S, d, [[.2, 0, .036, .042], [.07, 0, .038, .044]], 3); shoe(S, d, 0x161616); S.hose(0, 3, [[1.0, -.17, .11, .055], [1.05, -.175, .135, .07], [1.25, -.17, .13, .07], [1.37, -.155, .1, .055], [1.385, -.15, .05, .03]], { fix: 0x1f4f9c, seg: d ? 10 : 6 }); if (d) { for (const s of [-1, 1]) S.hose(0, 3, [[1.05, .1, .016, .008], [1.25, .12, .016, .008], [1.4, .07, .018, .008], [1.43, -.02, .018, .008], [1.36, -.11, .016, .008]], { x: s * .095, fix: 0x1a3f80, seg: 4 }); S.block(0, 1, 0, 1.28, .116, .035, .2, .012); } },
  worker(S, d) { head(S, d, { tache: DARK }); S.hose(5, 3, [[1.672, .0, .1, .135], [1.685, .0, .105, .138], [1.69, -.004, .096, .114], [1.74, -.006, .09, .108], [1.785, -.008, .06, .074], [1.805, -.008, .012, .016]], { seg: d ? 14 : 7, fix: 0xf2c11d }); hips(S, d, 3); S.hose(0, 0, TRUNK.slice(1), { seg: d ? 14 : 7 }); S.hose(0, 1, TRUNK.slice(1, 7).map(r => [r[0], r[1], r[2] + .012, r[3] + .012]), { seg: d ? 14 : 7, skip: 1 }); if (d) { for (const y of [1.03, 1.17]) S.hose(0, 3, [[y - .02, .002, .166, .122], [y + .02, .004, .169, .124]], { seg: 14, fix: 0xe9eaec, skip: 1 }); S.block(0, 0, 0, 1.2, .132, .02, .4, .006, 0); } arms(S, d, .98); legs(S, d, TROUSER, 3); shoe(S, d, 0x14110f); },
};
// Trousers of the workers and socks take a fixed colour: zone 3 without one is near black
const GEO = {}; export function figure(kind, far) { const k = kind + (far ? 0 : 1); if (!GEO[k]) { const S = new Shape(far ? 6 : 12); KIT[kind](S, far ? 0 : 1); stool(S); GEO[k] = S.build(); } return GEO[k]; }
export const KINDS = Object.keys(KIT);

// The same bend on the processor, for people who sit still in a vehicle: one plain shape for each colour place
export function seated(kind, pose, size = 1) {
  const g = figure(kind, true), P = g.attributes.position, N = g.attributes.normal, Z = g.attributes.aZ, F = g.attributes.aF, out = new Map(), sm = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, rx = (q, y, a) => { const c = Math.cos(a), s = Math.sin(a), Y = q[1] - y; return [q[0], y + c * Y - s * q[2], s * Y + c * q[2]]; };
  const bend = p => { const b = Z.getY(bend.i), y = p[1]; let q = p; if (b === 1 || b === 2 || b === 6) { const l = b === 6 ? sm(-.1, .1, p[0]) : b - 1, h = pose[0] + (pose[1] - pose[0]) * l, k = pose[2] + (pose[3] - pose[2]) * l; q = rx(q, .49, k * sm(.57, .41, y)); q = rx(q, .91, -h * sm(.98, .84, y)); } else if (b === 3 || b === 4) { q = rx(q, 1.14, -pose[6 + b - 3] * sm(1.2, 1.08, y)); q = rx(q, 1.41, -pose[4 + b - 3]); } else if (b === 5) q = rx(q, 1.5, pose[9] * sm(1.44, 1.52, y)); if (b === 0 || b > 2 && b !== 6) q = rx(q, .92, pose[10]); return [q[0] * size, (q[1] - .91) * size, q[2] * size]; };
  for (let i = 0; i < g.index.count; i += 3) { const t = [0, 1, 2].map(k => g.index.getX(i + k)), b = Z.getY(t[0]); if (b === 7) continue; const z = Z.getX(t[0]), k = z < 2.5 ? z : '#' + new THREE.Color(F.getX(t[0]), F.getY(t[0]), F.getZ(t[0])).getHexString(), o = out.get(k) ?? out.set(k, { p: [], n: [] }).get(k); for (const j of t) { bend.i = j; const a = [P.getX(j), P.getY(j), P.getZ(j)], n = [N.getX(j), N.getY(j), N.getZ(j)], q = bend(a), w = bend(a.map((v, c) => v + n[c] * .01)), d = w.map((v, c) => v - q[c]), l = Math.hypot(...d) || 1; o.p.push(...q); o.n.push(...d.map(v => v / l)); } }
  return [...out].map(([k, o]) => { const G = new THREE.BufferGeometry(); G.setAttribute('position', new THREE.Float32BufferAttribute(o.p, 3)); G.setAttribute('normal', new THREE.Float32BufferAttribute(o.n, 3)); return [k, G]; });
}

// How a figure holds itself. e.act: what it is doing when it does not walk
const T = new Float32Array(12);
export function move(e, dt, time) {
  const p = e.pose, v = e.v ?? 0, t = time + e.seed * 50; T.fill(0); let k = 9;
  if (v > .12) { const run = v > 2.2, A = clamp(.16 + v * .2, 0, .78); e.ph += v * dt * Math.PI / (1.75 * e.size * Math.sin(A)); const s = Math.sin(e.ph), c = Math.cos(e.ph), K = A * (run ? 2 : 1.35); T[0] = A * s + .04; T[1] = -A * s + .04; T[2] = .07 + K * Math.max(0, c); T[3] = .07 + K * Math.max(0, -c); T[4] = -A * s * .75; T[5] = A * s * .75; T[6] = (run ? 1.35 : .22) + Math.max(0, -s) * A * .5; T[7] = (run ? 1.35 : .22) + Math.max(0, s) * A * .5; T[10] = run ? .2 : .03; T[11] = .9 * e.size * (1 - Math.cos(A * s)) * .7; k = 22; }
  else {
    const sway = Math.sin(t * .55) * .03, br = Math.sin(t * 1.7) * .012; T[0] = sway; T[1] = -sway; T[2] = .03 + Math.max(0, sway); T[3] = .03 + Math.max(0, -sway); T[4] = .03 + br; T[5] = .03 - br; T[6] = T[7] = .16; T[10] = br * .6; T[8] = Math.sin(t * .31) * .35 * (Math.sin(t * .13) > 0 ? 1 : .2);
    switch (e.act) {
      case 'fold': T[4] = T[5] = .42; T[6] = T[7] = 1.95; break;
      case 'call': T[5] = .55; T[7] = 2.45; T[8] += .12; T[9] = .05; break;
      case 'text': T[4] = T[5] = .38; T[6] = T[7] = 1.5; T[8] = 0; T[9] = .42; break;
      case 'talk': { const g = Math.max(0, Math.sin(t * .7)); T[4] = .2 + g * (.3 + Math.sin(t * 3.1) * .18); T[6] = .6 + g * (.7 + Math.sin(t * 3.7) * .3); T[5] = .12 + g * .2; T[7] = .5 + g * Math.sin(t * 2.6 + 1) * .25 + g * .4; T[8] = Math.sin(t * .9) * .14; T[9] = Math.sin(t * 2.3) * .05 * g; break; }
      case 'hear': T[6] = T[7] = .35; T[9] = .05 + Math.max(0, Math.sin(t * 1.9)) * .1; T[8] = Math.sin(t * .4) * .12; break;
      case 'sit': T[0] = T[1] = 1.5; T[2] = 1.5; T[3] = 1.42; T[4] = T[5] = .5; T[6] = .9; T[7] = .9 + Math.max(0, Math.sin(t * .35)) * 1; T[10] = .1; T[11] = .45 * e.size; break;
      case 'work': { const g = Math.sin(t * 2.2); T[4] = .95 + g * .12; T[5] = .95 - g * .12; T[6] = .75 + g * .2; T[7] = .75 - g * .2; T[10] = .2; T[9] = .25; T[8] = g * .05; break; }
      case 'wave': T[5] = 2.5 + Math.sin(t * 7) * .1; T[7] = .5 + Math.sin(t * 7) * .35; break;
      case 'look': T[8] = Math.sin(t * 1.3) * .95; break;
    }
  }
  if (e.eye != null) { T[8] = clamp(wrapAngle(e.eye - e.yaw), -1.15, 1.15); if (e.act !== 'sit') T[9] *= .3; } const f = 1 - Math.exp(-k * dt), h = 1 - Math.exp(-5 * dt); for (let i = 0; i < 12; i++) p[i] += (T[i] - p[i]) * (i === 8 || i === 9 ? h : f);
}
// Everyone in sight, whatever they are: walkers, and the people who belong to yards, shops and stalls
export class Crowd {
  constructor(scene, n = 30) { const m = figureMaterial(); this.herd = {}; for (const k of KINDS) this.herd[k] = new Herd(scene, figure(k, false).clone(), figure(k, true).clone(), m, n); }
  begin() { for (const k in this.herd) this.herd[k].begin(); }
  put(e, far) { this.herd[e.kind].put(e, far); }
  end() { for (const k in this.herd) this.herd[k].end(); }
  show(on) { for (const k in this.herd) this.herd[k].show(on); }
}
export const LOOKS = { shirt: [0xc7503a, 0x2f6f9a, 0xe4ddcb, 0x5a7a3a, 0xd99a2b, 0x86b0c4, 0x7a2f56, 0xd8d3c6, 0x3f6d64], trousers: [0x26282c, 0x3a4256, 0x6a5a44, 0x8b8474, 0x20304a], saree: [0xb0306a, 0xd8742a, 0x1f7a6b, 0x7a2f8c, 0xc43a32, 0x2b5fa5, 0xe0a72e], blouse: [0xe8c65a, 0x8c1f3f, 0x1c4f6e, 0xf0e2c4, 0x2f6b3c], turban: [0xd9651e, 0xf0ead8, 0xc22f2f, 0xe3b02c], skin: [0x8a5636, 0x9c6844, 0x6d432a, 0xad7850, 0x7b4c30] };
export function dressed(kind, r) { const L = LOOKS, a = q => q[r() * q.length | 0], skin = a(L.skin); return kind === 'woman' ? tint(a(L.saree), a(L.blouse), skin) : kind === 'elder' ? tint(a([0xf0ece0, 0xe2dccb, 0xc9d4d8]), a(L.turban), skin) : kind === 'child' ? tint(0xeef1f4, 0x2a4470, skin) : kind === 'worker' ? tint(a([0x3c5f86, 0x6c7a80, 0x8a7a5a]), a([0xf06a1c, 0xd5e02a]), skin) : tint(a(L.shirt), a(L.trousers), skin); }
export const person = (kind, r, o = {}) => ({ kind, tint: dressed(kind, r), pose: new Float32Array(12), seed: r(), ph: r() * 6, v: 0, yaw: 0, size: kind === 'child' ? .74 + r() * .08 : kind === 'woman' ? .9 + r() * .08 : .97 + r() * .1, act: 'stand', ...o });

// People who belong to a place. A yard or a shop puts one down with the same call that places its furniture
export const folk = { list: [] };
export function stand(at, kind, act, o = {}) { const list = folk.list, r = rngOf(list.length); const e = person(kind, r, { act, place: true }); if (o.size) e.size = o.size; at({ spot: m => { const q = m.elements; e.x = q[12]; e.y = q[13]; e.z = q[14]; e.yaw = e.home = Math.atan2(q[8], q[10]); list.push(e); } }, null, o.x ?? 0, o.y ?? 0, o.z ?? 0); return e; }
const rngOf = i => rng(i * 7 + 11);
