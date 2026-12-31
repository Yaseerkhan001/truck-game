// The player's decorated tractor unit, its cab interior, and the trailer.
import * as THREE from 'three';
import { Batch, box, cyl, rbox, loft, patch, lathe } from './geom.js';
import { canvasTex, rng, U } from './util.js';
import { std } from './road.js';
import { glassGeo } from './camera/mirrors.js';
import { PAL, border, lotus, star, peacock, elephant, letter, artMat } from './art.js';

const paint = c => new THREE.MeshPhysicalMaterial({ color: c, roughness: .42, metalness: .08, clearcoat: 1, clearcoatRoughness: .035, envMapIntensity: 1.2 });
export const M = {
  body: paint(0xdc4a08), blue: paint(0x123f86), yellow: paint(0xe9a514), green: paint(0x0d6a3f), cream: paint(0xe9dcc0),
  chrome: std(0xd8dadb, .16, 1), black: std(0x121212, .75), rubber: std(0x17171a, .92), frame: std(0x3a1210, .6, .3), glass: new THREE.MeshPhysicalMaterial({ color: 0x07090a, roughness: .05, metalness: .2, envMapIntensity: 1.3 }),
  red: std(0x7d0f0c, .3, 0, { emissive: 0xff1a10, emissiveIntensity: .1 }), amberL: std(0xb86a10, .3, 0, { emissive: 0xff8a10, emissiveIntensity: 0 }), amberR: std(0xb86a10, .3, 0, { emissive: 0xff8a10, emissiveIntensity: 0 }), rev: std(0xdddddd, .3, 0, { emissive: 0xffffff, emissiveIntensity: 0 }),
  lamp: std(0xf4f4ee, .1, .2, { emissive: 0xfff0cf, emissiveIntensity: 0 }), fairy: std(0xffe9b8, .4, 0, { emissive: 0xffa53a, emissiveIntensity: 0 }), wood: std(0x7a5532, .85), marigold: std(0xf08a08, .9), tassel: std(0x111015, 1), tarp: std(0x3f5c52, .85), jute: std(0xb59a68, 1), brick: std(0xa04a2c, .95),
};

export function wheelGeo(dual) {
  const b = new Batch(), T = [[.3, -.13], [.42, -.145], [.475, -.13], [.5, -.09], [.5, .09], [.475, .13], [.42, .145], [.3, .13]];
  const tyre = lathe(T, 40), side = dual ? [-.17, .17] : [0]; for (const o of side) { b.add(tyre, M.rubber, o, 0, 0); for (let i = 0; i < 40; i++) { const a = i / 40 * 6.283; for (const q of [-.06, .06]) b.add(box(.075, .014, .05), M.rubber, o + q, Math.cos(a) * .503, Math.sin(a) * .503, a); } }
  const f = side.at(-1), dish = dual ? [[.3, .12], [.27, .1], [.25, -.05], [.12, -.06], [.12, .1], [.0, .12]] : [[.3, .12], [.28, .1], [.26, .06], [.17, .13], [.1, .14], [.09, .2], [0, .21]];
  b.add(lathe(dish, 32), M.yellow, f, 0, 0); b.add(lathe([[.305, .125], [.29, .14], [.275, .12]], 32), M.body, f, 0, 0);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; b.add(cyl(.018, .05, 6), M.chrome, f + (dual ? -.03 : .12), Math.cos(a) * .19, Math.sin(a) * .19, 0, 0, Math.PI / 2); b.add(cyl(.03, .012, 10), M.black, f + (dual ? -.045 : .098), Math.cos(a + .4) * .225, Math.sin(a + .4) * .225, 0, 0, Math.PI / 2); }
  b.add(cyl(.28, .22, 20), M.black, side[0], 0, 0, 0, 0, Math.PI / 2); return b;
}
function wheel(dual, x) { const g = wheelGeo(dual).build(); g.scale.x = Math.sign(x) || 1; const h = new THREE.Group(); h.add(g); h.userData.spin = g; return h; }

function crownShape() { const s = new THREE.Shape(); s.moveTo(-1.28, 0); s.lineTo(1.28, 0); s.lineTo(1.34, .42); s.quadraticCurveTo(1.05, .5, .82, .72); s.quadraticCurveTo(.45, .74, 0, 1.12); s.quadraticCurveTo(-.45, .74, -.82, .72); s.quadraticCurveTo(-1.05, .5, -1.34, .42); s.lineTo(-1.28, 0); return s; }
function garland(b, x0, x1, y, z, sag, n = 26, k = .055) { for (let i = 0; i <= n; i++) { const u = i / n; b.add(new THREE.IcosahedronGeometry(k, 0), i % 5 === 2 ? M.cream : M.marigold, x0 + (x1 - x0) * u, y - 4 * sag * u * (1 - u), z, u * 9, i); } }

export function buildTractor() {
  const root = new THREE.Group(), ch = new Batch(), cab = new THREE.Group(), sh = new Batch(), at = new THREE.Group();
  // Chassis
  for (const x of [-.43, .43]) ch.add(box(.09, .26, 5.6), M.frame, x, .86, 1.85); for (const z of [-.7, .6, 1.6, 2.6]) ch.add(box(.8, .16, .12), M.frame, 0, .86, z);
  ch.add(cyl(.09, 1.9, 12), M.black, 0, .5, 0, 0, 0, Math.PI / 2).add(new THREE.SphereGeometry(.2, 12, 8), M.black, 0, .5, 0).add(cyl(.07, 1.9, 12), M.black, 0, .5, 3.7, 0, 0, Math.PI / 2);
  ch.add(cyl(.5, .1, 24), M.black, 0, 1.12, .35).add(box(1.1, .12, .8), M.frame, 0, 1.03, .35);
  for (const s of [-1, 1]) { ch.add(cyl(.33, 1.15, 28), s > 0 ? M.chrome : M.blue, s * .92, .78, 1.75, Math.PI / 2); for (const z of [1.35, 2.15]) ch.add(new THREE.TorusGeometry(.337, .018, 6, 28), M.yellow, s * .92, .78, z); 
    const arc = patch((u, v) => { const a = -.25 + u * 3.64; return [s * (.62 + v * .6), .52 + Math.sin(a) * .62, -Math.cos(a) * .62]; }, 16, 1); ch.add(arc, M.blue).add(arc, M.blue, s * 1.84, 0, 0, 0, 0, 0, -1, 1, 1); ch.add(box(.6, .46, .03), s > 0 ? M.black : M.black, s * .92, .5, -.72);
    ch.add(rbox(.34, .13, .06), M.red, s * .75, .86, -1).add(box(.14, .1, .07), s > 0 ? M.amberL : M.amberR, s * 1.02, .86, -1).add(box(.12, .1, .07), M.rev, s * .5, .86, -1); }
  ch.add(cyl(.06, 1.7, 14), M.chrome, .95, 2.1, 2.36).add(cyl(.1, .9, 14), M.black, .95, 1.6, 2.36);
  // Bumper
  ch.add(loft([[4.72, .42], [5.2, .46], [5.24, .94], [4.72, .98]], 1.27, { r: .12, bulge: .14, front: 5.2 }), M.yellow); for (let i = 0; i < 9; i++) ch.add(box(.13, .5, .02), i % 2 ? M.black : M.yellow, (i - 4) * .145, .7, 5.235, 0, 0, .5);
  const plate = artMat(256, 64, (c, w, h) => { c.fillStyle = '#f2c21c'; c.fillRect(0, 0, w, h); c.fillStyle = '#111'; c.font = 'bold 46px "Barlow Condensed",sans-serif'; c.textAlign = 'center'; c.fillText('GR 07 RJ 3518', w / 2, 49); }); ch.add(box(.72, .18, .02), M.black, 0, .56, 5.24).add(new THREE.PlaneGeometry(.7, .17), plate, 0, .56, 5.255);
  for (const s of [-1, 1]) { ch.add(rbox(.42, .27, .1, .07), M.chrome, s * .93, .74, 5.18, 0, s * .1).add(cyl(.105, .05, 24), M.lamp, s * .99, .74, 5.225, Math.PI / 2, 0).add(cyl(.075, .05, 20), M.lamp, s * .8, .74, 5.24, Math.PI / 2, 0); ch.add(rbox(.12, .2, .06), s > 0 ? M.amberL : M.amberR, s * 1.2, .74, 5.12); ch.add(box(.5, .06, .28), M.black, s * 1.02, .62, 4.62).add(box(.44, .06, .24), M.chrome, s * 1.04, .98, 4.58); }
  // Cab shell: flat nosed, raked screen
  const body = [[2.5, 1.08], [5, 1.08], [5.07, 2.06], [4.9, 3.12], [4.72, 3.32], [2.5, 3.34]]; const zf = y => y < 2.06 ? 5 + (y - 1.08) / .98 * .07 : 5.07 - (y - 2.06) * .16;
  sh.add(loft(body, 1.24, { r: .1, bulge: .16, front: 5.05, round: .09 }), M.body);
  const front = (x0, x1, y0, y1, o = .012) => patch((u, v) => { const x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * v; return [x, y, zf(y) + o - .16 * Math.abs(x / 1.24) ** 2.6]; }, 12, 4);
  for (const s of [[-1.1, -.03], [.03, 1.1]]) sh.add(front(s[0], s[1], 2.14, 3), M.glass); sh.add(front(-1.14, 1.14, 2.08, 2.14, .03), M.chrome).add(front(-1.14, 1.14, 3, 3.05, .03), M.chrome);
  sh.add(front(-.78, .78, 1.22, 1.84, .02), M.black); for (let i = 0; i < 6; i++) sh.add(front(-.76, .76, 1.27 + i * .095, 1.3 + i * .095, .055), M.chrome);
  const badge = artMat(256, 256, (c, w) => { star(c, w / 2, w / 2, w * .49, 16); }); sh.add(new THREE.CircleGeometry(.2, 28), badge, 0, 1.55, 5.12); for (const s of [-1, 1]) { const m = artMat(128, 256, (c, w, h) => { c.fillStyle = PAL.blue; c.fillRect(0, 0, w, h); border(c, w, h, 14); lotus(c, w / 2, 90, 34); lotus(c, w / 2, 180, 34); }); sh.add(front(s > 0 ? .82 : -1.1, s > 0 ? 1.1 : -.82, 1.2, 1.9, .02), m); }
  const door = f => artMat(512, 512, (c, w, h) => { c.fillStyle = PAL.orange; c.fillRect(0, 0, w, h); const g = c.createRadialGradient(w / 2, h / 2, 20, w / 2, h / 2, 300); g.addColorStop(0, '#ffd34d'); g.addColorStop(1, 'rgba(232,116,26,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h); border(c, w, h, 30); peacock(c, 238, 270, 1.9, f); lotus(c, 110, 455, 46); lotus(c, 402, 455, 46); });
  for (const s of [-1, 1]) { const g = new THREE.PlaneGeometry(1.36, .92); sh.add(g, door(1), s * 1.253, 1.56, 4.1, 0, s * Math.PI / 2); sh.add(patch((u, v) => [0, v * .84, (u - .5) * (1.22 - v * .16)], 2, 2), M.glass, s * 1.252, 2.18, 4.12 - .02, 0, 0, 0, 1, 1, s > 0 ? -1 : 1); sh.add(box(.02, .06, 1.34), M.yellow, s * 1.25, 2.1, 4.1).add(box(.05, .04, .2), M.chrome, s * 1.27, 1.98, 3.55); for (const z of [3.42, 4.77]) sh.add(box(.012, 2, .014), M.black, s * 1.247, 2.1, z);
    const sl = artMat(256, 512, (c, w, h) => { c.fillStyle = PAL.green; c.fillRect(0, 0, w, h); border(c, w, h, 22, PAL.blue); star(c, w / 2, 130, 74); lotus(c, w / 2, 290, 58); star(c, w / 2, 410, 62, 10, PAL.pink, PAL.yellow); }); sh.add(new THREE.PlaneGeometry(.78, 1.9), sl, s * 1.25, 2.2, 2.98, 0, s * Math.PI / 2);
    ch.add(patch((u, v) => { const a = .1 + u * 2.95; return [s * (.86 + v * .42), .5 + Math.sin(a) * .6, 3.7 - Math.cos(a) * .6]; }, 14, 1), M.black); }
  for (const m of sh.map.keys()) if (m === M.black) m.side = 2; M.blue.side = 2;
  // Crown board, sun visor, lights, garlands, tassels
  const cs = crownShape(), cg = new THREE.ShapeGeometry(cs, 16), uv = cg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2.72 + .5, uv.getY(i) / 1.16);
  const crown = artMat(1024, 440, (c, w, h) => { c.fillStyle = PAL.blue; c.fillRect(0, 0, w, h); c.fillStyle = PAL.red; c.fillRect(0, h - 170, w, 170); for (let i = 0; i < 28; i++) { c.fillStyle = [PAL.yellow, PAL.cream, PAL.pink][i % 3]; c.beginPath(); c.arc(18 + i * 38, h - 170, 14, Math.PI, 0); c.fill(); } letter(c, 'GHAT RAJA', w / 2, h - 44, 128); peacock(c, 235, h - 236, .72); peacock(c, w - 235, h - 236, .72, -1); star(c, w / 2, 130, 82, 16); lotus(c, 385, h - 196, 40); lotus(c, w - 385, h - 196, 40); }, { side: 2 });
  sh.add(cg, crown, 0, 3.24, 4.86, .06); sh.add(new THREE.ExtrudeGeometry(cs, { depth: .05, bevelEnabled: false, curveSegments: 16 }), M.yellow, 0, 3.225, 4.795, .06, 0, 0, 1.02, 1.03, 1);
  const pts = cs.getSpacedPoints(44); pts.forEach((p, i) => { if (p.y > .3) sh.add(new THREE.SphereGeometry(.028, 8, 6), M.fairy, p.x, 3.24 + p.y, 4.87 + p.y * .06); });
  sh.add(patch((u, v) => { const x = (u - .5) * 2.4; return [x, 3.2 - v * .16, 4.95 + v * .3 - .16 * Math.abs(x / 1.24) ** 2.6]; }, 14, 2), M.green); M.green.side = 2; for (let i = 0; i < 30; i++) { const x = (i / 29 - .5) * 2.34; sh.add(new THREE.ConeGeometry(.022, .12, 5), [M.yellow, M.marigold, M.cream][i % 3], x, 2.98, 5.25 - .16 * Math.abs(x / 1.24) ** 2.6, Math.PI); }
  garland(sh, -.95, .95, 2.06, 5.13, .2, 34, .042); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) sh.add(new THREE.ConeGeometry(.035, .34, 6), M.tassel, s * (1.05 - i * .07), .3, 5.16);
  for (let i = -2; i <= 2; i++) sh.add(rbox(.12, .06, .06), i % 2 ? M.amberL : M.fairy, i * .42, 3.3, 4.94); for (const x of [-.5, .5]) sh.add(lathe([[0, 0], [.03, 0], [.035, .3], [.09, .42]], 14), M.chrome, x, 3.42, 4.2, 0, -Math.PI / 2);
  // Mirrors stay visible from inside
  const mir = new Batch(), mirG = new THREE.Group(), faces = [], chrome = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: .04 }); for (const s of [-1, 1]) {
    const mz = s < 0 ? 5 : 4.86; /* the far mirror sits further back, clear of the pillar as the driver sees it */ mir.add(cyl(.016, .41, 8), M.black, s * 1.425, 2.95, mz - .03, 0, 0, Math.PI / 2).add(cyl(.016, .41, 8), M.black, s * 1.425, 2.25, mz - .01, 0, 0, Math.PI / 2).add(new THREE.ConeGeometry(.05, .34, 6), M.tassel, s * 1.56, 2.12, mz);
    const q = new THREE.Group(), h = new Batch(); q.position.set(s * 1.56, 2.6, mz); q.rotation.set(-.107, s * (s < 0 ? .207 : .42), 0, 'YXZ'); h.add(rbox(.32, .66, .09, .05), M.black, 0, 0, .03).add(rbox(.298, .64, .02, .01), M.black, 0, 0, -.012); for (const x of [-.156, .156]) h.add(rbox(.013, .66, .10, .006), M.chrome, x, 0, -.045); for (const y of [-.323, -.124, .323]) h.add(rbox(.315, .013, y > -.2 && y < 0 ? .07 : .10, .006), M.chrome, 0, y, -.045); h.build(q);
    for (const [k, w, hh, y, z, R, out, wide] of [['', .29, .42, .100, -.083, 1.2, [.155, .16], 0], ['W', .29, .178, -.2235, -.094, .35, [.44, .34], 1]]) { const pv = new THREE.Group(), f = new THREE.Mesh(glassGeo(w, hh, R), chrome); pv.position.set(0, y, z); pv.add(f); q.add(pv); faces.push({ key: (s > 0 ? 'L' : 'R') + k, side: s, wide, pivot: pv, face: f, w, h: hh, R, out, weight: 1, off: chrome }); } mirG.add(q); } mir.build(mirG);
  const shell = sh.build(); root.add(ch.build()); at.position.set(0, 1, 3.6); root.add(at); cab.position.set(0, -1, -3.6); at.add(cab); cab.add(shell, mirG);
  const wheels = []; for (const x of [-1.03, 1.03]) { const w = wheel(false, x); w.position.set(x, .5, 3.7); w.userData.steer = true; root.add(w); wheels.push(w); const r = wheel(true, x); r.position.set(x * .9, .5, 0); root.add(r); wheels.push(r); }
  const interior = buildInterior(); cab.add(interior.group); interior.group.visible = false;
  return { root, sway: at, cab, shell, wheels, interior, mirG, faces };
}

function buildInterior() {
  const g = new THREE.Group(), b = new Batch(), dash = std(0x3a2a20, .82), cloth = artMat(512, 512, (c, w, h) => { c.fillStyle = '#7c1420'; c.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) star(c, x * 64 + 32, y * 64 + 32, (x + y) % 2 ? 24 : 13, 8, '#d9a02a', '#7c1420', '#e8c98a'); }, { clearcoat: 0, roughness: 1 }), trim = std(0x1c1a19, .7), head = std(0x8f7a5c, 1), ledge = std(0x4b3526, .75);
  M.blue.side = 2; const dx = -.6;
  // Dash: moulded body with a sloped face and an instrument hood
  b.add(loft([[4.42, 1.35], [5, 1.35], [5.0, 2.03], [4.62, 2.06], [4.4, 1.92]], 1.19, { r: .02, round: .05 }), dash); b.add(box(2.36, .015, .42), cloth, 0, 2.062, 4.82); b.add(loft([[4.4, 1.9], [4.72, 1.96], [4.72, 2.2], [4.52, 2.24], [4.36, 2.16]], .36, { r: .05, round: .05 }), trim, dx, 0, 0);
  for (let i = 0; i < 34; i++) b.add(new THREE.ConeGeometry(.012, .07, 4), i % 2 ? M.marigold : M.yellow, (i / 33 - .5) * 2.3 , 2.02, 4.6 - .0, Math.PI);
  for (let i = 0; i < 6; i++) b.add(cyl(.016, .02, 10), i % 2 ? M.chrome : M.red, -.12 + i * .06, 1.86, 4.385, Math.PI / 2 - .5); for (const x of [.22, .62, 1]) { b.add(rbox(.24, .1, .03), trim, x, 1.9, 4.41, -.5); for (let k = 0; k < 4; k++) b.add(box(.21, .008, .02), M.chrome, x, 1.87 + k * .02, 4.395 + k * .009, -.5); }
  // Doors, pillars, header, roof, rear wall, seats
  for (const s of [-1, 1]) { b.add(box(.06, 1.05, 2.4), dash, s * 1.2, 1.65, 3.7).add(box(.1, .05, 1.5), ledge, s * 1.17, 2.17, 4.05).add(rbox(.07, .09, .5), trim, s * 1.13, 1.95, 3.9); b.add(box(.07, 1.15, .1), trim, s * 1.19, 2.7, 3.38); b.add(box(.08, 1.12, .1), trim, s * 1.17, 2.64, 4.86, -.15, 0, 0).add(box(.05, .1, 2.4), trim, s * 1.19, 3.18, 3.7); }
  b.add(box(.045, 1.02, .05), trim, 0, 2.6, 4.98, -.16).add(box(2.4, .16, .12), trim, 0, 3.15, 4.8).add(box(2.44, .05, 2.5), head, 0, 3.27, 3.7).add(box(2.44, 2.2, .06), head, 0, 2.2, 2.55).add(box(2.44, .06, 2.4), trim, 0, 1.2, 3.7);
  for (const x of [dx, .62]) b.add(rbox(.56, .16, .55, .06), cloth, x, 1.66, 3.5).add(rbox(.54, .8, .15, .06), cloth, x, 2.1, 3.18, -.12).add(box(.4, .4, .4), trim, x, 1.4, 3.5);
  b.add(box(.36, .3, 1), dash, 0, 1.35, 3.85).add(cyl(.013, .5, 8), M.chrome, -.06, 1.7, 3.95, .25).add(new THREE.SphereGeometry(.04, 12, 10), M.yellow, -.06, 1.95, 4.01); for (const x of [-.7, -.55, -.42]) b.add(box(.08, .11, .02), M.chrome, x, 1.4, 4.4, .6);
  // Hanging decorations along the header
  garland(b, -1.05, 1.05, 3.12, 4.83, .1, 44, .024); for (let i = 0; i < 26; i++) b.add(new THREE.ConeGeometry(.014, .08, 5), [M.yellow, M.marigold, M.green][i % 3], (i / 25 - .5) * 2.2, 3.04, 4.78, Math.PI);
  b.add(rbox(.14, .2, .1, .03), M.yellow, .0, 2.17, 4.86).add(new THREE.ConeGeometry(.09, .1, 4), M.body, 0, 2.32, 4.86, 0, .785); lotusLamp(b);
  const sw = new THREE.Group(), w = new Batch(); w.add(new THREE.TorusGeometry(.245, .017, 12, 48), trim).add(cyl(.06, .05, 20), trim, 0, 0, .02, Math.PI / 2).add(cyl(.035, .052, 20), M.yellow, 0, 0, .012, Math.PI / 2); for (const a of [0, 2.094, 4.189]) w.add(box(.03, .2, .014), M.chrome, Math.sin(a) * .13, -Math.cos(a) * .13, .015, 0, 0, a); for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; w.add(new THREE.TorusGeometry(.0195, .004, 5, 10), [M.body, M.yellow, M.green][i % 3], Math.cos(a) * .245, Math.sin(a) * .245, 0, Math.PI / 2, 0, 0); }
  const wg = w.build(); sw.add(wg); sw.position.set(dx, 1.97, 4.2); sw.rotation.set(.5, 0, 0); g.add(sw); b.add(cyl(.03, .4, 10), trim, dx, 1.85, 4.36, .5 + Math.PI / 2 - .0);
  // Live gauges and map
  const cv = document.createElement('canvas'); cv.width = 768; cv.height = 256; const ct = new THREE.CanvasTexture(cv); ct.colorSpace = THREE.SRGBColorSpace; ct.anisotropy = 4; const gauge = new THREE.Mesh(new THREE.PlaneGeometry(.62, .207), new THREE.MeshBasicMaterial({ map: ct, toneMapped: true })); gauge.position.set(dx, 2.12, 4.425); gauge.rotation.set(0, Math.PI, 0); const gp = new THREE.Group(); gauge.rotation.order = 'YXZ'; gauge.rotation.x = -.42; gauge.position.set(dx, 2.085, 4.335); gp.add(gauge); g.add(gp);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(.26, .26), new THREE.MeshBasicMaterial({ color: 0xffffff })); scr.rotation.order = 'YXZ'; scr.rotation.set(-.25, Math.PI + .3, 0); scr.position.set(-.1, 2.25, 4.52); g.add(scr); b.add(rbox(.29, .29, .025, .02), trim, -.1 + .0, 2.247, 4.537, .25, .3);
  // Wipers and windscreen glass
  const wip = [-.62, .5].map(x => { const p = new THREE.Group(), q = new Batch(); q.add(box(.016, .74, .012), M.black, 0, .37, 0); p.add(q.build()); p.position.set(x, 2.1, 5.02); p.rotation.x = -.16; g.add(p); return p; });
  const glass = new THREE.Mesh(patch((u, v) => { const x = (u - .5) * 2.3, y = 2.06 + v * 1.08; return [x, y, 5.03 - (y - 2.06) * .16]; }, 6, 4), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: 2, uniforms: { uTime: U.uTime, uRain: U.uRain, uWipe: { value: 0 }, uDir: { value: 1 }, uSpeed: { value: 0 }, uLight: { value: new THREE.Color(1, 1, 1) } },
    vertexShader: 'varying vec2 vP;varying vec2 vUv;void main(){vUv=uv;vP=position.xy;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `varying vec2 vP;varying vec2 vUv;uniform float uTime,uRain,uWipe,uDir,uSpeed;uniform vec3 uLight;vec3 h(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
      float arc(vec2 c){vec2 d=vP-c;float r=length(d),a=atan(d.x,d.y);if(r<.12||r>.75||a<-.95||a>1.05)return 1.;float t=(a+.95)/2.;return uDir>0.?(t<uWipe?(uWipe-t)*.5:1.-(1.-uWipe)*0.-.0*(t)):(t>uWipe?(t-uWipe)*.5:.5+.5*(1.-t)*0.);}
      void main(){float age=min(arc(vec2(-.62,2.1)),arc(vec2(.5,2.1)));vec4 o=vec4(uLight*.6,.02);
        for(int i=0;i<3;i++){float s=i==0?26.:i==1?44.:80.;vec2 p=vP*s;p.y+=i==0?uTime*(.4-uSpeed*1.3):0.;vec2 id=floor(p);vec3 r=h(id+float(i)*71.);vec2 f=fract(p)-.5-(r.xy-.5)*.55;f.y*=.8;float life=fract(r.z*7.+uTime*(.25+r.x*.3));float show=step(.02,uRain)*step(r.z,uRain*.62)*step(.12+r.y*.5,age+.0)*smoothstep(0.,.12,life)*smoothstep(1.,.8,life);float rad=.16+.2*r.x;float d=length(f)/rad;if(d<1.&&show>.01){float k=f.y/rad;vec3 c=uLight*mix(.35,1.5,smoothstep(.5,-.8,k))+uLight*1.6*smoothstep(.35,.0,length(f/rad-vec2(-.3,.35)));o=mix(o,vec4(c,.62),smoothstep(1.,.72,d)*show);}}
        gl_FragColor=o;
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` }));
  glass.renderOrder = 5; g.add(glass); b.build(g); 
  return { group: g, wheel: wg, cluster: { cv, tex: ct, ctx: cv.getContext('2d') }, screen: scr, wipers: wip, glass };
}
function lotusLamp(b) { garland(b, -.12, .12, 2.3, 4.8, .1, 8, .02); }

export function buildTrailer(kind) {
  const root = new THREE.Group(), b = new Batch(), F = .9, B = -9.4, L = F - B, H = 2.05, y0 = 1.32, W = 1.25;
  for (const x of [-.45, .45]) { const z1 = -1.95, z0 = B + .2; b.add(box(.12, .34, z1 - z0), M.frame, x, 1.05, (z0 + z1) / 2).add(box(.12, .055, F - .2 - z1), M.frame, x, 1.2, (F - .2 + z1) / 2); } b.add(box(W * 2, .1, L), M.wood, 0, y0 - .06, (F + B) / 2); for (let z = B + .3; z < F; z += 1.1) b.add(box(W * 2, .1, .1), M.frame, 0, 1.18, z);
  const N = 5, pw = L / N, cols = [PAL.blue, PAL.red, PAL.green, PAL.orange, PAL.teal];
  for (let i = 0; i < N; i++) { const m = artMat(512, 512, (c, w, h) => { c.fillStyle = cols[i]; c.fillRect(0, 0, w, h); for (let q = 1; q < 6; q++) { c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(0, q * h / 6, w, 4); } border(c, w, h, 30, i % 2 ? PAL.yellow : PAL.red, i % 2 ? PAL.red : PAL.yellow); star(c, 90, 92, 40, 10); star(c, w - 90, 92, 40, 10); if (i % 2) { elephant(c, w / 2 - 10, h / 2 - 10, 2.2); } else peacock(c, w / 2 - 14, h / 2 + 34, 2.05, i ? -1 : 1); for (const x of [120, 256, 392]) lotus(c, x, h - 52, 38); }), z = F - pw * (i + .5); for (const s of [-1, 1]) { b.add(new THREE.PlaneGeometry(pw - .1, H), m, s * (W + .012), y0 + H / 2, z, 0, s * Math.PI / 2); } }
  for (const s of [-1, 1]) { b.add(box(.06, H, L), M.wood, s * (W - .03), y0 + H / 2, (F + B) / 2); for (let i = 0; i <= N; i++) b.add(box(.09, H + .2, .12), M.yellow, s * (W + .03), y0 + H / 2, F - pw * i + (i ? .02 : -.06)); b.add(box(.12, .09, L), M.yellow, s * W, y0 + H + .04, (F + B) / 2); b.add(rbox(.04, .34, 3.4), M.body, s * 1.2, .85, -4.2); for (let i = 0; i < 9; i++) b.add(new THREE.SphereGeometry(.03, 6, 5), M.fairy, s * (W + .07), y0 + H + .05, F - .4 - i * 1.18); }
  b.add(box(W * 2, H + .35, .07), M.wood, 0, y0 + H / 2 + .17, F); const fr = artMat(512, 480, (c, w, h) => { c.fillStyle = PAL.pink; c.fillRect(0, 0, w, h); border(c, w, h); star(c, w / 2, h / 2, 150, 16); }); b.add(new THREE.PlaneGeometry(W * 2, H + .35), fr, 0, y0 + H / 2 + .17, F + .04);
  // Tailgate, the part you look at most
  const tail = artMat(1024, 840, (c, w, h) => { c.fillStyle = PAL.blue; c.fillRect(0, 0, w, h); const g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, '#0e3b86'); g.addColorStop(1, '#0f7a79'); c.fillStyle = g; c.fillRect(0, 0, w, h); for (let q = 1; q < 5; q++) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, q * h / 5, w, 6); } border(c, w, h, 44); c.fillStyle = PAL.red; c.fillRect(66, 70, w - 132, 172); letter(c, 'HORN OK PLEASE', w / 2, 204, 138, PAL.yellow, '#5a0d08', w - 180); peacock(c, 262, 500, 1.95); peacock(c, w - 262, 500, 1.95, -1); lotus(c, w / 2, 560, 92); star(c, w / 2, 360, 74, 16); c.fillStyle = PAL.yellow; c.fillRect(66, h - 190, w - 132, 118); letter(c, 'GHAT RAJA', w / 2, h - 98, 96, PAL.red, PAL.cream, 420); letter(c, '40', 160, h - 98, 76, PAL.blue, PAL.cream); letter(c, 'USE DIPPER', w - 210, h - 104, 52, PAL.blue, PAL.cream); });
  b.add(box(W * 2, H, .07), M.wood, 0, y0 + H / 2, B).add(new THREE.PlaneGeometry(W * 2 - .06, H), tail, 0, y0 + H / 2, B - .045, 0, Math.PI); for (const x of [-W, W]) b.add(box(.08, H + .16, .1), M.yellow, x, y0 + H / 2, B - .03);
  b.add(box(2.5, .32, .1), M.black, 0, 1.02, B); for (let i = 0; i < 12; i++) b.add(box(.2, .12, .02), i % 2 ? M.body : M.cream, (i - 5.5) * .205, .62, B - .06); b.add(box(2.46, .13, .08), M.frame, 0, .62, B);
  for (const s of [-1, 1]) { b.add(rbox(.36, .15, .06), M.red, s * .92, 1.03, B - .06).add(rbox(.16, .15, .06), s > 0 ? M.amberL : M.amberR, s * .62, 1.03, B - .06).add(box(.1, .1, .06), M.rev, s * .45, 1.03, B - .06); for (let i = 0; i < 4; i++) b.add(new THREE.ConeGeometry(.035, .4, 6), M.tassel, s * (.7 + i * .15), .4, B - .06); b.add(box(.62, .5, .03), M.black, s * .92, .42, B + .5); b.add(box(.12, .55, .12), M.frame, s * .55, .895, -2.4); }
  garland(b, -1.15, 1.15, y0 + H - .02, B - .09, .22, 40, .045);
  // Loads
  const mz = (F + B) / 2, r = rng(4);
  if (kind === 'sacks') { for (let l = 0; l < 3; l++) for (let z = B + .6; z < F - .3; z += .92) for (let x = -1; x <= 1; x++) if (l < 2 || Math.abs(x) < 1) b.add(rbox(.78, .3, .9, .12), M.jute, x * .8 + (r() - .5) * .06, y0 + H - .22 + l * .27, z + (r() - .5) * .1, 0, (r() - .5) * .2); for (let z = B + 1; z < F; z += 1.6) b.add(patch((u, v) => { const a = (u - .5) * 2; return [a * 1.27, y0 + H + .62 - Math.abs(a) ** 3 * .55, z + v * .04]; }, 14, 1), M.black); }
  else if (kind === 'bricks') { for (let z = B + .5; z < F - .3; z += .62) for (let x = -1; x <= 1; x++) { const h = .55 + r() * .12; b.add(box(.76, h, .58), M.brick, x * .79, y0 + H - .25 + h / 2 - .1, z); } }
  else { b.add(loft([[B + .08, y0 + H - .1], [F - .08, y0 + H - .1], [F - .2, y0 + H + .5], [mz + 2, y0 + H + .72], [mz, y0 + H + .6], [mz - 2.4, y0 + H + .74], [B + .25, y0 + H + .46]], W + .02, { r: .42, round: .3 }), M.tarp); for (let z = B + .8; z < F - .3; z += 1.3) b.add(patch((u, v) => { const a = (u - .5) * 2; return [a * 1.29, y0 + H + .74 - Math.abs(a) ** 5 * .7, z + v * .04 + a * .3]; }, 18, 1), M.cream); }
  root.add(b.build()); const wheels = []; for (const z of [-7, -8.25]) for (const x of [-.93, .93]) { b.map.clear; const w = wheel(true, x); w.position.set(x, .5, z); root.add(w); wheels.push(w); const ax = new THREE.Mesh(cyl(.07, 1.8, 8).rotateZ(Math.PI / 2), M.black); ax.position.set(0, .5, z); if (x > 0) root.add(ax); }
  // Landing legs slide down when the trailer is parked. Its lamps go dark without the truck's cable
  const lg = new Batch(); for (const x of [-.55, .55]) lg.add(box(.085, .62, .085), M.black, x, .65, -2.4).add(box(.26, .03, .26), M.frame, x, .34, -2.4); lg.add(box(1.02, .05, .05), M.frame, 0, .56, -2.4); const legs = lg.build(); root.add(legs); const dark = new Map(); let live = true;
  return { root, wheels, legs, power(on) { if (on === live) return; live = on; root.traverse(o => { if (!o.isMesh) return; if (on) { if (o.userData.lit) o.material = o.userData.lit; } else if ([M.red, M.amberL, M.amberR, M.rev, M.fairy].includes(o.material)) { o.userData.lit = o.material; if (!dark.has(o.material)) { const m = o.material.clone(); m.emissiveIntensity = .03; dark.set(o.material, m); } o.material = dark.get(o.material); } }); } };
}
export function drawCluster(cl, t, lights) {
  const c = cl.ctx, w = 768, h = 256; c.fillStyle = '#0c0b0a'; c.fillRect(0, 0, w, h); const ng = U.uNight.value > .4;
  const dial = (x, r, v, max, step, lab, red) => { c.strokeStyle = '#c9b88c'; c.lineWidth = 3; c.beginPath(); c.arc(x, 128, r, 0, 7); c.stroke(); c.fillStyle = ng ? '#ffce7a' : '#f3ead2'; c.textAlign = 'center'; c.font = '600 21px "Barlow Condensed",sans-serif'; for (let q = 0; q <= max; q += step) { const a = 2.356 + q / max * 4.712; c.strokeStyle = red && q >= red ? '#e0301e' : c.fillStyle; c.lineWidth = 3; c.beginPath(); c.moveTo(x + Math.cos(a) * r * .95, 128 + Math.sin(a) * r * .95); c.lineTo(x + Math.cos(a) * r * .84, 128 + Math.sin(a) * r * .84); c.stroke(); c.fillText(q, x + Math.cos(a) * r * .66, 135 + Math.sin(a) * r * .66); } c.font = '500 16px "Barlow Condensed",sans-serif'; c.fillText(lab, x, 128 + r * .62); const a = 2.356 + Math.min(v / max, 1.03) * 4.712; c.strokeStyle = '#ff5a2a'; c.lineWidth = 5; c.beginPath(); c.moveTo(x - Math.cos(a) * 12, 128 - Math.sin(a) * 12); c.lineTo(x + Math.cos(a) * r * .8, 128 + Math.sin(a) * r * .8); c.stroke(); c.fillStyle = '#2a2522'; c.beginPath(); c.arc(x, 128, 11, 0, 7); c.fill(); };
  dial(130, 116, t.kmh, 120, 20, 'km/h'); dial(638, 116, t.rpm / 100, 30, 5, 'rpm x100', 25);
  c.fillStyle = ng ? '#ffce7a' : '#f3ead2'; c.textAlign = 'center'; c.font = '700 84px "Barlow Condensed",sans-serif'; c.fillText(t.gearText.replace(/^D/, ''), 384, 118); c.fillStyle = '#3a342c'; c.fillRect(290, 150, 188, 14); c.fillStyle = t.fuel < .15 ? '#e0301e' : '#6cc04a'; c.fillRect(290, 150, 188 * t.fuel, 14); c.fillStyle = '#c9b88c'; c.font = '500 20px "Barlow Condensed",sans-serif'; c.fillText(`Fuel   air ${Math.min(t.air[0], t.air[1]).toFixed(1)} bar   ${Math.round(t.temp)}°C`, 384, 188);
  const ic = (x, y, on, col, d) => { c.fillStyle = on ? col : '#2b2723'; c.beginPath(); d(x, y); c.fill(); }; ic(272, 60, lights.left, '#35d05a', (x, y) => { c.moveTo(x, y); c.lineTo(x + 22, y - 16); c.lineTo(x + 22, y + 16); }); ic(496, 60, lights.right, '#35d05a', (x, y) => { c.moveTo(x, y); c.lineTo(x - 22, y - 16); c.lineTo(x - 22, y + 16); }); ic(310, 222, t.park, '#ff3b25', (x, y) => c.arc(x, y, 11, 0, 7)); ic(360, 222, lights.head, '#35d05a', (x, y) => c.arc(x, y, 11, 0, 7)); ic(410, 222, lights.high, '#3d8bff', (x, y) => c.arc(x, y, 11, 0, 7)); ic(460, 222, t.retard > 0, '#ffb02a', (x, y) => c.arc(x, y, 11, 0, 7)); cl.tex.needsUpdate = true;
}
