// Towns, freight yards, fuel stop and dhaba, temple, hoardings and water.
import * as THREE from 'three';
import { canvasTex, rng, U, patchMaterial } from './util.js';
import { Batch, box, cyl, boxM, rbox } from './geom.js';
import { signTex, std } from './road.js';

const WALLS = ['#d9c7a0', '#c96f4a', '#7fa8a4', '#e0a7a0', '#e6dfcf', '#8fa36b', '#d8a441'];
function facade(col, seed) { // 4 x 4 bays of 3.2 m
  const lit = document.createElement('canvas'); lit.width = lit.height = 512; const L = lit.getContext('2d'); L.fillRect(0, 0, 512, 512);
  const map = canvasTex(512, 512, c => {
    const r = rng(seed); c.fillStyle = col; c.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 700; i++) { c.fillStyle = `rgba(${r() < .5 ? '40,28,18' : '255,250,235'},${r() * .06})`; c.fillRect(r() * 512, r() * 512, 10 + r() * 60, 4 + r() * 50); }
    for (let y = 0; y < 4; y++) { c.fillStyle = 'rgba(30,20,14,.28)'; c.fillRect(0, y * 128, 512, 5); for (let q = 0; q < 14; q++) { const x = r() * 512; const g = c.createLinearGradient(0, y * 128, 0, y * 128 + 90); g.addColorStop(0, 'rgba(35,25,18,.32)'); g.addColorStop(1, 'rgba(35,25,18,0)'); c.fillStyle = g; c.fillRect(x, y * 128, 3 + r() * 10, 90); }
      for (let x = 0; x < 4; x++) { const X = x * 128, Y = y * 128, door = r() < .22, h = door ? 88 : 52, w = 44; c.fillStyle = '#efe8d6'; c.fillRect(X + 36, Y + 32, w + 12, h + 10); c.fillStyle = '#20282c'; c.fillRect(X + 42, Y + 37, w, h); c.fillStyle = ['#4d6a52', '#6a4630', '#3f5e74'][r() * 3 | 0]; if (r() < .5) { c.fillRect(X + 42, Y + 37, 12, h); c.fillRect(X + 74, Y + 37, 12, h); } c.strokeStyle = '#3c3a36'; c.lineWidth = 2; for (let b = 1; b < 6; b++) { c.beginPath(); c.moveTo(X + 42 + b * w / 6, Y + 37); c.lineTo(X + 42 + b * w / 6, Y + 37 + h); c.stroke(); } c.fillStyle = 'rgba(20,14,10,.35)'; c.fillRect(X + 32, Y + 26, w + 22, 6); c.fillStyle = '#cfc5b0'; c.fillRect(X + 32, Y + 21, w + 22, 6);
        if (r() < .5) { L.fillStyle = r() < .6 ? '#ffca7a' : '#dfeaff'; L.globalAlpha = .5 + r() * .5; L.fillRect(X + 42, Y + 37, w, h); L.globalAlpha = 1; } } }
  });
  const em = new THREE.CanvasTexture(lit); em.colorSpace = THREE.SRGBColorSpace; em.wrapS = em.wrapT = THREE.RepeatWrapping;
  return new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: 0xffffff, emissiveIntensity: 0, roughness: .9 });
}
const SHOPS = ['Sri Medicals', 'New Tyre Works', 'Mobile Point', 'Chai Corner', 'Balaji Hardware', 'Fresh Juice', 'Anand Sweets', 'Royal Tailors', 'City Bakery', 'Kirana Store', 'Auto Electricals', 'Lakshmi Textiles', 'Puncture Shop', 'Photo Studio'];

export class Buildings {
  constructor(map, path, terrain, road, sites) { Object.assign(this, { map, path, terrain, road, sites }); this.boxes = []; this.overs = []; this.glow = []; this.night = []; this.zones = {}; }
  // Solid boxes stand on the ground up to world height y1. Overheads (roofs, panels) stop cameras but not wheels
  solid(x, z, yaw, hw, hd, y1 = 9999, name = 'building') { this.boxes.push({ x, z, c: Math.cos(yaw), s: Math.sin(yaw), hw, hd, y1, name, r: Math.hypot(hw, hd) }); }
  over(x, z, yaw, hw, hd, y0, y1, name = 'roof') { this.overs.push({ x, z, c: Math.cos(yaw), s: Math.sin(yaw), hw, hd, y0, y1, name, r: Math.hypot(hw, hd) }); }
  build(group) {
    this.stuff();
    for (const t of this.terrain.towns) this.town(group, t);
    for (const s of this.sites) if (s.kind) this.yard(group, s); else if (s.fuel) this.dhaba(group, s);
    this.water(group); this.hoardings(group);
  }
  stuff() {
    this.fac = WALLS.map((c, i) => facade(c, 60 + i)); this.night.push(...this.fac);
    this.conc = std(0xa39a8a, .95); this.dark = std(0x24211e, .7); this.steel = std(0x8b9094, .45, .7); this.red = std(0x9e2b20, .7); this.wood = std(0x6b4a2e, .9); this.tank = std(0x17191a, .5); this.brick = std(0x9a4a2f, .95);
    this.shut = std(0x587a86, .55, .4, { map: canvasTex(64, 128, (c, w, h) => { c.fillStyle = '#ddd'; c.fillRect(0, 0, w, h); for (let y = 0; y < h; y += 8) { c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, y, w, 2); c.fillStyle = 'rgba(255,255,255,.4)'; c.fillRect(0, y + 3, w, 2); } }) });
    this.tin = std(0x9aa3a6, .5, .5, { map: canvasTex(128, 128, (c, w, h) => { for (let x = 0; x < w; x++) { const v = 170 + Math.sin(x / w * Math.PI * 16) * 60; c.fillStyle = `rgb(${v},${v},${v})`; c.fillRect(x, 0, 1, h); } const r = rng(8); for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(130,66,30,${r() * .3})`; c.fillRect(r() * w, r() * h, 3 + r() * 16, 8 + r() * 40); } }) });
    this.warm = std(0xfff2d2, .5, 0, { emissive: 0xffc678, emissiveIntensity: 0 }); this.night.push(this.warm);
  }
  shopSign(txt, i) { const hue = ['#b3201f', '#0d4f8c', '#d79a12', '#0b6b45', '#6d2272', '#e7e1d2'][i % 6], fg = i % 6 === 5 || i % 6 === 2 ? '#7c1313' : '#fff6d8'; const m = signTex(512, 96, (c, w, h) => { c.fillStyle = hue; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 4; c.strokeRect(7, 7, w - 14, h - 14); c.fillStyle = fg; c.font = 'bold 58px "Barlow Condensed",sans-serif'; c.textAlign = 'center'; c.fillText(txt, w / 2, 68); }); m.emissiveMap = m.map; m.emissive = new THREE.Color(0xffffff); m.emissiveIntensity = 0; this.night.push(m); return m; }
  house(b, x, y, z, yaw, w, d, fl, k, r) { // front faces local +z
    const h = fl * 3.2, c = Math.cos(yaw), s = Math.sin(yaw), at = (g, m, lx, ly, lz, ry = 0) => b.add(g, m, x + lx * c + lz * s, y + ly, z - lx * s + lz * c, 0, yaw + ry), wall = this.fac[k];
    at(boxM(w, h - 3.2, d, 12.8), wall, 0, 3.2 + (h - 3.2) / 2, 0); at(box(w, 6.4, d), this.conc, 0, 0, 0); at(box(w + .5, .22, d + .5), this.conc, 0, 3.2, .1); at(box(w + .3, .2, d + .3), this.conc, 0, h, 0);
    for (const [a, bb, lx, lz] of [[w, .14, 0, d / 2], [w, .14, 0, -d / 2], [.14, d, w / 2, 0], [.14, d, -w / 2, 0]]) at(box(a, .9, bb), this.conc, lx, h + .5, lz);
    for (let f = 1; f < fl; f++) if (r() < .7) { const bw = w * (.35 + r() * .4), o = (r() - .5) * (w - bw); at(box(bw, .14, 1.2), this.conc, o, f * 3.2 + .05, d / 2 + .6); at(box(bw, .06, .06), this.steel, o, f * 3.2 + 1.05, d / 2 + 1.15); for (let q = 0; q <= 8; q++) at(box(.035, 1, .035), this.steel, o + (q / 8 - .5) * bw, f * 3.2 + .55, d / 2 + 1.15); }
    const n = Math.max(1, Math.round(w / 3.6)), sw = w / n; for (let i = 0; i < n; i++) { const lx = (i + .5) * sw - w / 2; const open = r() < .55; const op = open ? this.warm : this.shut; at(box(sw - .5, 2.4, .1), op === this.warm ? this.dark : op, lx, 1.25, d / 2 + .03); if (open) { at(box(sw - .9, .12, .06), this.warm, lx, 2.3, d / 2 + .1); for (let q = 0; q < 6; q++) at(box(.28, .35, .3), [this.red, this.wood, this.shut, this.brick][r() * 4 | 0], lx + (q / 5 - .5) * (sw - 1), .45, d / 2 + .3); } at(new THREE.PlaneGeometry(sw - .2, .72), this.signs[(r() * this.signs.length) | 0], lx, 2.88, d / 2 + .28); at(box(sw - .1, .05, 1.5), r() < .5 ? this.tin : this.red, lx, 2.5, d / 2 + .9); }
    if (r() < .75) { at(cyl(.75, 1.5, 14), this.tank, w * .25, h + 1.6, -d * .2); at(box(1.6, .5, 1.6), this.conc, w * .25, h + .5, -d * .2); } else at(boxM(3, 2.6, 3, 12.8), wall, -w * .2, h + 1.3, -d * .15);
    if (r() < .4) for (const [a, e] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) for (let q = 0; q < 3; q++) at(cyl(.02, 1.3, 4), this.brick, a * (w / 2 - .2) + q * .09, h + 1.3, e * (d / 2 - .2));
    this.solid(x, z, yaw, w / 2 + .1, d / 2 + .1, y + h + 1); this.over(x, z, yaw, w / 2 + .1, d / 2 + 1.7, y + 2.4, y + 3.3, 'awning');
  }
  town(group, t) {
    const r = rng(t.name.length * 77), P = this.path, b = new Batch(); this.signs ??= SHOPS.map((s, i) => this.shopSign(s, i));
    for (const sd of [-1, 1]) for (let row = 0; row < 2; row++) { let s = t.s - t.half + 12; while (s < t.s + t.half - 14) { const w = 7.4 + r() * 6, d = 8.5 + r() * 3, mid = s + w / 2; s += w + (r() < .2 ? 5 : .7); if (Math.abs(P.delta(t.s, mid)) < 14 || (row && r() < .35)) continue; const p = P.at(mid, sd * (12.6 + d / 2 + row * 15)); this.house(b, p.x, row ? this.terrain.height(p.x, p.z) : p.y - .2, p.z, Math.atan2(p.tx, p.tz) + (sd < 0 ? -Math.PI / 2 : Math.PI / 2) * 1, w, d, 1 + (r() * 3.4 | 0) || 1, r() * 7 | 0, r); } }
    // Parked bikes and pushcarts, tea stall umbrellas
    for (let i = 0; i < 26; i++) { const s = t.s + (r() - .5) * 2 * t.half * .9, sd = r() < .5 ? -1 : 1; if (Math.abs(P.delta(t.s, s)) < 14) continue; const p = P.at(s, sd * (9.4 + r())), a = Math.atan2(p.tx, p.tz) + r() * .5; const y = p.y - .3, put = (g, m, lx, ly, lz, rx = 0, rz = 0) => b.add(g, m, p.x + lx * Math.cos(a) + lz * Math.sin(a), y + ly, p.z - lx * Math.sin(a) + lz * Math.cos(a), rx, a, rz);
      if (r() < .6) { for (const z of [-.62, .62]) put(new THREE.TorusGeometry(.28, .06, 6, 16).rotateY(Math.PI / 2), this.tank, 0, .34, z); put(rbox(.26, .3, .6, .1), [this.red, this.tank, this.shut][i % 3], 0, .82, .15); put(box(.24, .1, .7), this.tank, 0, .88, -.42); put(cyl(.02, .7, 5), this.steel, 0, 1.08, .52, 0, Math.PI / 2); put(box(.2, .3, .4), this.steel, 0, .48, 0); }
      else { put(box(1.1, .1, 1.9), this.wood, 0, .85, 0); for (const [x, z] of [[-.5, -.7], [.5, -.7], [-.5, .7], [.5, .7]]) put(new THREE.TorusGeometry(.26, .03, 5, 14).rotateY(Math.PI / 2), this.steel, x, .3, z); for (let q = 0; q < 14; q++) put(new THREE.IcosahedronGeometry(.13, 1), [this.brick, this.red, this.yel ??= std(0xe3a91d)][q % 3], (r() - .5) * .9, .98 + r() * .1, (r() - .5) * 1.6); put(cyl(.03, 2.2, 5), this.steel, 0, 1.7, 0); put(new THREE.ConeGeometry(1.4, .5, 10), [this.red, this.yel, this.shut][i % 3], 0, 2.9, 0); } }
    this.temple(b, t);
    // Bunting across the road
    for (let q = -3; q <= 3; q++) { const s = t.s + q * 58 + 20, col = [0xd8431f, 0xf0b51e, 0x1f8a5b, 0xd43f7b]; for (let i = 0; i < 26; i++) { const u = i / 25, lat = (u - .5) * 24.4, p = P.at(s, lat), g = new THREE.ConeGeometry(.17, .38, 3); b.add(g, (this.bunt ??= col.map(c => std(c, .8)))[i % 4], p.x, p.y + 7.6 - 4 * 1.1 * u * (1 - u), p.z, Math.PI, Math.atan2(p.tx, p.tz)); } }
    b.build(group);
  }
  temple(b, t) { // generic stepped tower beside the square
    const P = this.path, p = P.at(t.s - 2, t.lat ?? 24), a = Math.atan2(p.tx, p.tz) + Math.PI / 2, c = [std(0xe8d9b5), std(0xd98b3a), std(0x4d9a9a), std(0xc9546a), std(0xe3b33a, .35, .8)], y = p.y - .3; b.add(box(11, 5, 11), c[0], p.x, y - 1.5, p.z, 0, a); b.add(box(7, 4.4, 7), c[0], p.x, y + 3, p.z, 0, a);
    for (let i = 0; i < 7; i++) { const w = 7.6 - i * .92; b.add(box(w, .28, w), c[4], p.x, y + 5.3 + i * 1.25, p.z, 0, a); b.add(box(w - .55, 1, w - .55), c[1 + i % 3], p.x, y + 5.9 + i * 1.25, p.z, 0, a); for (let q = -2; q <= 2; q++) for (let f = 0; f < 4; f++) { const g = f * Math.PI / 2 + a, o = q * w * .19, e = w / 2 - .2; b.add(cyl(.18 * w / 6, .95, 6, .1), c[(q + i + 5) % 4], p.x + Math.cos(g) * o + Math.sin(g) * e, y + 5.95 + i * 1.25, p.z - Math.sin(g) * o + Math.cos(g) * e); } }
    b.add(new THREE.SphereGeometry(.95, 16, 10), c[4], p.x, y + 14.4, p.z); b.add(new THREE.ConeGeometry(.2, 1.4, 8), c[4], p.x, y + 15.8, p.z); this.solid(p.x, p.z, a, 5.6, 5.6, y + 1.2, 'temple'); this.over(p.x, p.z, a, 3.9, 3.9, y + 1, y + 9.5, 'temple'); this.over(p.x, p.z, a, 2.2, 2.2, y + 9.5, y + 16.5, 'temple');
  }
  yard(group, s) {
    const b = new Batch(), r = rng(s.name.length * 13), a0 = s.yaw, put = (g, m, a, y, d, ry = 0, rx = 0) => { const [x, z] = s.world(a, d); return b.add(g, m, x, s.y + y, z, rx, a0 + ry); }, block = (a, d, ha, hd, h, name) => { const [x, z] = s.world(a, d); this.solid(x, z, a0, hd, ha, s.y + h, name); };
    const D = s.hd; // main shed at the back: depth axis is local x
    const L = s.half * 1.35, W = 19; put(boxM(W, 9, L, 3), this.tin, 0, 4.5, D - W / 2 - 1); block(0, D - W / 2 - 1, L / 2, W / 2, 9.3); put(box(W + 1.2, .3, L + 1.2), this.steel, 0, 9.1, D - W / 2 - 1);
    const f = D - W - 1, m = this.shopSign(s.name, s.name.length); { const [x, z] = s.world(0, f - .2); b.add(new THREE.PlaneGeometry(17, 2.6), m, x, s.y + 7.2, z, 0, a0 + (s.side < 0 ? -Math.PI / 2 : Math.PI / 2)); }
    for (let i = -2; i <= 2; i++) { put(box(.2, 4.2, 4.4), this.shut, i * L * .19, 2.1, f - .02); put(box(.3, .25, 5), this.warm, i * L * .19, 4.6, f - .1); }
    if (s.kind === 'containers') { const cs = [0xb5402a, 0x2c6f8f, 0x3c7a4b, 0xc9962b, 0x7a3a5a].map(c => std(c, .6, .3, { map: this.tin.map })); for (let i = 0; i < 5; i++) for (let h = 0; h < 1 + (i * 7) % 3; h++) put(boxM(2.44, 2.55, 12, 2), cs[(i + h * 2) % 5], -s.half + 10, 1.28 + h * 2.58, -D + 14 + i * 2.7); block(-s.half + 10, -D + 14 + 5.4, 6, 6.8, 7.8, 'containers'); }
    if (s.kind === 'factory') { for (const o of [-1, 1]) { put(cyl(3.4, 14, 24), this.tin, o * 8 + s.half * .62, 7, D - 12); put(new THREE.ConeGeometry(3.7, 2.4, 24), this.steel, o * 8 + s.half * .62, 15.2, D - 12); } put(cyl(.9, 24, 14, .65), this.brick, -s.half + 5, 12, D - 8); const jute = std(0xb79a63, 1); for (let i = 0; i < 60; i++) put(rbox(.55, .3, .95, .13), jute, s.half - 8 + (i % 6) * 1, .2 + (i / 24 | 0) * .3, -D + 14 + (i % 24 / 6 | 0) * .6); block(s.half - 5.5, -D + 15, 3.4, 1.5, 1.6, 'sacks'); }
    if (s.kind === 'bricks') { put(cyl(2.3, 32, 16, 1.2), this.brick, s.half - 9, 16, D - 8); for (let i = 0; i < 6; i++) { put(box(2.4, 1.7, 5), this.brick, -s.half + 8, .85, -D + 14 + i * 3.6); } block(-s.half + 8, -D + 23, 2.6, 10.4, 1.8, 'bricks'); }
    for (const e of [-1, 1]) { put(cyl(.13, 10, 8, .08), this.steel, e * (s.half - 2), 5, -D + 9); put(box(.5, .16, 1.6), this.warm, e * (s.half - 2), 10, -D + 9); const [x, z] = s.world(e * (s.half - 2), -D + 9); this.road.lamps.push([x, s.y + 9.9, z, 1]); this.solid(x, z, a0, .2, .2, s.y + 10, 'pole'); }
    // Boundary wall on three sides
    for (const e of [-1, 1]) { put(box(s.depth - 14, 2, .25), this.conc, e * (s.half - .3), 1, 7); block(e * (s.half - .3), 7, .3, (s.depth - 14) / 2, 2, 'wall'); }
    // Loading bay in front of the shed, parallel to the road
    const bay = signTex(512, 128, (c, w, h) => { c.fillStyle = '#5b554c'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f0c52a'; c.lineWidth = 9; c.strokeRect(8, 8, w - 16, h - 16); c.fillStyle = '#f0c52a'; c.font = 'bold 60px sans-serif'; c.textAlign = 'center'; c.fillText('LOADING BAY', w / 2, 86); }); bay.polygonOffset = true; bay.polygonOffsetFactor = -1; bay.polygonOffsetUnits = -2;
    { const [x, z] = s.world(4, -4), g = new THREE.PlaneGeometry(22, 5.6).rotateX(-Math.PI / 2).rotateY(s.side < 0 ? Math.PI / 2 : -Math.PI / 2); b.add(g, bay, x, s.y + .03, z, 0, a0); s.bay = { x, z, y: s.y, a: 4, b: -4, yaw: a0 }; }
    // Two docks to reverse to: a raised edge with rubber bumpers and a painted lane
    const lane = this.laneMat ??= signTex(128, 512, (c, w, h) => { c.fillStyle = '#5b554c'; c.fillRect(0, 0, w, h); c.fillStyle = '#e9e4d4'; c.fillRect(4, 0, 6, h); c.fillRect(w - 10, 0, 6, h); for (let y = 30; y < h; y += 60) c.fillRect(w / 2 - 2, y, 4, 26); }); lane.polygonOffset = true; lane.polygonOffsetFactor = -1; lane.polygonOffsetUnits = -2; s.docks = [-1, -2].map((i, k) => { const a = i * L * .19, e = f - 1.07; put(box(1.0, 1.18, 4.6), this.conc, a, .59, f - .5); block(a, f - .535, 2.3, .535, 1.2, 'dock'); for (const q of [-1.1, 1.1]) put(box(.14, .5, .3), this.rubber ??= std(0x141414, .9), a + q, .95, f - 1.0); for (const q of [-2.1, 2.1]) put(box(.16, .55, .16), this.warnY ??= std(0xe2b01a, .6), a + q, 1.4, f - .4); const [lx, lz] = s.world(a, f - 9.2); b.add(new THREE.PlaneGeometry(3.5, 16).rotateX(-Math.PI / 2), lane, lx, s.y + .032, lz, 0, Math.atan2(s.nx, s.nz)); const [nx, nz] = s.world(a, f - .08); b.add(new THREE.PlaneGeometry(1.1, 1.1), signTex(128, 128, (c, w) => { c.fillStyle = '#f0c52a'; c.fillRect(0, 0, w, w); c.fillStyle = '#1a1a1a'; c.font = 'bold 110px sans-serif'; c.textAlign = 'center'; c.fillText(k + 1, w / 2, 102); }), nx, s.y + 5.2, nz, 0, a0 + (s.side < 0 ? -Math.PI / 2 : Math.PI / 2)); return { a, b: e, y: s.y, yaw: Math.atan2(-s.nx, -s.nz) }; }); s.dock = s.docks[0];
    b.build(group);
  }
  dhaba(group, s) {
    const b = new Batch(), a0 = s.yaw, D = s.hd, put = (g, m, a, y, d, ry = 0) => { const [x, z] = s.world(a, d); return b.add(g, m, x, s.y + y, z, 0, a0 + ry); }, block = (a, d, ha, hd, h, name) => { const [x, z] = s.world(a, d); this.solid(x, z, a0, hd, ha, s.y + h, name); }, face = s.side < 0 ? -Math.PI / 2 : Math.PI / 2;
    // Fuel canopy on the near half (towards arriving traffic)
    const A = -26, can = std(0xf2efe6, .5), blue = std(0x1d5fa8, .5); put(box(13, .9, 20), can, A, 6, -6); put(box(13.1, .3, 20.1), blue, A, 6.1, -6); for (const [x, y] of [[-8, -10], [8, -10], [-8, -2], [8, -2]]) { put(box(.4, 6, .4), can, A + x, 3, y); block(A + x, y, .3, .3, 6, 'pillar'); } { const [x, z] = s.world(A, -6); this.over(x, z, a0, 6.6, 10.1, s.y + 5.45, s.y + 6.5, 'canopy'); } for (let i = -1; i <= 1; i += 2) for (const y of [-10, -2]) { put(rbox(.7, 1.7, 1, .08), i > 0 ? this.red : blue, A + i * 4, 1, y); put(box(1.3, .2, 2.4), this.conc, A + i * 4, .1, y); block(A + i * 4, y, 1.1, .6, 1.9, 'pump'); } for (const x of [-5, 5]) put(box(8, .06, .5), this.warm, A + x, 5.52, -6);
    const [lx, lz] = s.world(A, -6); this.road.lamps.push([lx, s.y + 5.4, lz, 1]); s.pump = { x: lx, z: lz };
    { const [x, z] = s.world(A, -12.6); b.add(new THREE.PlaneGeometry(9, .8), this.shopSign(s.pumps ?? 'Ghat Fuels', 1), x, s.y + 6, z, 0, a0 + face); }
    // Dhaba: open front, tin roof, tables and charpais, string lights
    const X = 24; put(box(8, 3.4, 26), this.fac[6], X, 1.7, D - 5); block(X, D - 5, 13, 4, 3.6); { const [x, z] = s.world(X, D - 8.4); this.over(x, z, a0, 7.6, 14, s.y + 3.8, s.y + 4.1, 'tin roof'); } put(box(15, .12, 28), this.tin, X, 3.9, D - 8.4); for (let i = 0; i < 6; i++) { put(cyl(.09, 3.9, 8), this.wood, X - 13 + i * 5.2, 1.95, D - 15.4); } { const [x, z] = s.world(X, D - 15.9); b.add(new THREE.PlaneGeometry(15, 2.1), this.shopSign(s.name ?? 'Ghat View Dhaba', 0), x, s.y + 5, z, 0, a0 + face); }
    for (let i = 0; i < 8; i++) { const a = X - 11 + (i % 4) * 7, d = D - 12.6 - (i > 3 ? 7 : 0); put(box(1, .08, 1.9), this.wood, a, .5, d); for (const [p, q] of [[-.85, -.42], [.85, -.42], [.85, .42], [-.85, .42]]) put(cyl(.045, .5, 6), this.wood, a + p, .25, d + q); if (i < 4) { put(box(.9, .06, .9), this.shut, a + 2.4, .75, d); put(cyl(.05, .75, 6), this.steel, a + 2.4, .37, d); } }
    for (let q = 0; q < 3; q++) for (let i = 0; i <= 22; i++) { const u = i / 22; put(new THREE.IcosahedronGeometry(.07, 0), this.warm, X - 13 + u * 26, 4.6 - 4 * .7 * u * (1 - u), D - 16 - q * 4); } for (const o of [-13, 13]) put(cyl(.06, 4.8, 6), this.wood, X + o, 2.4, D - 24);
    const [gx, gz] = s.world(X, D - 14); this.road.lamps.push([gx, s.y + 3.7, gz, 1]);
    put(rbox(1.4, 1.1, 1.4, .1), this.brick, X + 10, .55, D - 11); b.build(group);
  }
  hoardings(group) {
    const P = this.path, ads = [['Thunder Tyres', 'Grip for every ghat', '#c2371d', '#ffe9b0'], ['Nimbu Tonic', 'Ice cold. Every halt.', '#0f7d74', '#fff3cf'], ['Sona Cement', 'Built to stay', '#e0a21b', '#4a1410'], ['Raja Masala', 'Taste of the road', '#7b1f3f', '#ffd76a']], b = new Batch();
    [0.93, 5.35, 6.05, 7.4, 8.1, 9.45, 11.3, 12.6].forEach((k, i) => { const s = P.keyToS(k), d = i % 2 ? -1 : 1, p = P.at(s, -d * 13), [t, u, bg, fg] = ads[i % 4], m = signTex(768, 384, (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.13)'; for (let q = 0; q < 16; q++) { c.beginPath(); c.moveTo(w * .8, h * .5); c.arc(w * .8, h * .5, 600, q * .3927, q * .3927 + .196); c.fill(); } c.fillStyle = fg; c.font = 'bold 118px "Barlow Condensed",sans-serif'; c.fillText(t, 40, 190); c.font = '600 54px "Barlow Condensed",sans-serif'; c.fillText(u, 44, 270); }), a = Math.atan2(p.tx, p.tz) + (d > 0 ? Math.PI : 0) + d * .0, y = this.terrain.height(p.x, p.z);
      b.add(new THREE.PlaneGeometry(9, 4.5), m, p.x, y + 7, p.z, 0, a); b.add(box(9.2, 4.7, .12), this.steel, p.x - Math.sin(a) * .1, y + 7, p.z - Math.cos(a) * .1, 0, a); for (const o of [-3, 3]) { b.add(cyl(.16, 9, 8), this.steel, p.x + Math.cos(a) * o - Math.sin(a) * .25, y + 3.4, p.z - Math.sin(a) * o - Math.cos(a) * .25); this.solid(p.x + Math.cos(a) * o, p.z - Math.sin(a) * o, a, .2, .2, y + 9, 'pole'); } this.over(p.x, p.z, a, 4.6, .2, y + 4.6, y + 9.4, 'hoarding'); });
    b.build(group);
  }
  water(group) {
    const m = patchMaterial(new THREE.MeshStandardMaterial({ color: 0x1b2a22, roughness: .09, metalness: .1 }), { key: 'water', color: '', normal: '{ vec2 a=(texture2D(tNorm,vWP.xz*.045+uTime*vec2(.006,.004)).xy-.5)+(texture2D(tNorm,vWP.xz*.017-uTime*vec2(.003,.005)).zw-.5); normal=normalize(normal+mat3(viewMatrix)*vec3(a.x,0.,a.y)*(.35+uRain*.5)); }' });
    const w = new THREE.Mesh(new THREE.PlaneGeometry(...(this.map.water?.size ?? [3400, 2600])).rotateX(-Math.PI / 2), m); w.position.set(...(this.map.water?.at ?? [900, 1, 300])); w.receiveShadow = true; group.add(w);
  }
  setNight(n) { for (const m of this.fac) m.emissiveIntensity = n * 1.1; for (const m of this.night) if (!this.fac.includes(m)) m.emissiveIntensity = n * (m === this.warm ? 5 : .75); this.road.lampM.emissiveIntensity = n * 9; }
}
