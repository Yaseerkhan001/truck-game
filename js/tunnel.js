// A short road tunnel through the spur below Kottigere: lining, portals, lamps, the earth on top, and the shapes that wheels, cameras and trees meet.
// Map data: tunnel: { at: road key of the middle, half: half length in metres, name }. The road must be straight there.
import * as THREE from 'three';
import { U, canvasTex, rng, clamp, lerp, smooth, noise, patchMaterial } from './util.js';
import { Batch, box, cyl } from './geom.js';
import { std, signTex } from './road.js';

const W = 5.6, WALL = 2.9, ARCH = 4, KERB = 4.95, WING = 10.5, SIDE = 60, RUN = 18, LAMP = [4.3, 5.1, 9]; // half width, straight wall, arch height, kerb face, wing wall, earth to each side and past the ends, lamps
const arch = x => WALL + ARCH * Math.sqrt(Math.max(0, 1 - (x / W) ** 2));
U.uTunA = { value: new THREE.Vector4() }; U.uTunB = { value: new THREE.Vector4() };

// Light inside: no sun, little sky away from the ends, and the lamps on both sides. gTun is 1 inside, gOpen how near the open end is
export const TUNNEL_GLSL = `uniform vec4 uTunA,uTunB;float gTun=0.,gOpen=1.,gWet=0.;vec3 gTq;
  void tunnel(vec3 p){vec2 d=p.xz-uTunA.xy;float u=dot(d,uTunA.zw);gTq=vec3(dot(d,vec2(-uTunA.w,uTunA.z)),p.y-uTunB.y-uTunB.z*u,u);float e=uTunB.x-abs(u);gTun=uTunB.x>0.&&e>0.&&abs(gTq.x)<6.3&&gTq.y>-2.&&gTq.y<7.4?1.:0.;gOpen=mix(1.,exp(-max(e,0.)/5.5),gTun);gWet=uWet*mix(1.,exp(-max(e,0.)/3.),gTun);}
  vec3 tunnelLamps(vec3 n){vec3 N=vec3(dot(n.xz,vec2(-uTunA.w,uTunA.z)),n.y,dot(n.xz,uTunA.zw));float z0=floor(gTq.z/${LAMP[2]}.)*${LAMP[2]}.+${LAMP[2] / 2},s=0.;
    for(int i=-1;i<=1;i++)for(int j=0;j<2;j++){float z=z0+float(i)*${LAMP[2]}.,sd=j==0?-1.:1.;if(abs(z)>uTunB.x)continue;vec3 q=vec3(sd*${LAMP[0]},${LAMP[1]},z)-gTq;float d2=dot(q,q)+.2;vec3 L=q/sqrt(d2);s+=(max(dot(N,L),0.)*.86+.14)*max(dot(-L,normalize(vec3(-sd*.55,-.84,0.))),0.)/d2;}
    return vec3(1.,.88,.7)*s*30.;}`;
const SUN = 'getDirectionalLightInfo( directionalLight, directLight );';
// Gives a material made with patchMaterial (with TUNNEL_GLSL declared and tunnel(vWP) called) the light inside the tunnel
export function tunnelLit(mat) {
  const base = mat.onBeforeCompile; mat.onBeforeCompile = s => { base(s); s.uniforms.uTunA = U.uTunA; s.uniforms.uTunB = U.uTunB;
    s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin.replace(SUN, `${SUN}directLight.color*=1.-gTun*(1.-smoothstep(.12,.4,gOpen));`))
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\nif(gTun>.5){float ta=.03+.5*gOpen;irradiance*=ta;iblIrradiance*=ta;radiance*=ta;irradiance+=tunnelLamps(inverseTransformDirection(normal,viewMatrix));}'); }; return mat;
}
const lit = (color, roughness = .85, metalness = 0, o = {}) => tunnelLit(patchMaterial(new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o }), { key: 'tunnel', decl: TUNNEL_GLSL, color: 'tunnel(vWP);' }));

export class Tunnel {
  constructor(world, def) {
    const P = world.path, s = P.keyToS(def.at), p = P.at(s), a = P.at(s - def.half), b = P.at(s + def.half); Object.assign(this, { w: world, T: world.terrain, name: def.name, s, half: def.half, x: p.x, z: p.z, tx: p.tx, tz: p.tz, y: (a.y + b.y) / 2, g: (b.y - a.y) / (2 * def.half) }); this.yaw = Math.atan2(p.tx, p.tz);
    U.uTunA.value.set(p.x, p.z, p.tx, p.tz); U.uTunB.value.set(def.half, this.y, this.g, 0);
  }
  // Along the tunnel (u), across it (l, right is positive) and the road height there
  local(x, z, o = this.o ??= {}) { const dx = x - this.x, dz = z - this.z; o.u = dx * this.tx + dz * this.tz; o.l = dz * this.tx - dx * this.tz; o.y = this.y + this.g * o.u; return o; }
  at(u, l) { return [this.x + this.tx * u - this.tz * l, this.z + this.tz * u + this.tx * l]; }
  near(s, more = 0) { return Math.abs(this.w.path.delta(this.s, s)) < this.half + more; }
  // Is there earth on top at this place, and how high. Null in the open
  top(x, z) { const o = this.local(x, z); if (Math.abs(o.u) > this.half + RUN || Math.abs(o.l) > SIDE || (Math.abs(o.l) < WING && Math.abs(o.u) > this.half)) return null; const y = this.earth(o.u, o.l); return y > this.T.height(x, z) + .02 ? y : null; }
  // Fill between the two hillsides, sloping down to the headwalls at both ends
  earth(u, l) { const h = d => { const [x, z] = this.at(u, d); return this.T.height(x, z); }, road = this.y + this.g * u, in_ = this.half - Math.abs(u), [x, z] = this.at(u, l), rough = Math.max(smooth(WING, WING + 6, Math.abs(l)), smooth(3, 9, in_)); return Math.min(lerp(h(-SIDE), h(SIDE), clamp((l + SIDE) / (2 * SIDE), 0, 1)), road + 8.4 + .62 * in_) + noise(x / 8, z / 8) * .55 * rough * smooth(SIDE, SIDE - 8, Math.abs(l)); }
  // How much of the rain on the road reaches this place
  damp(x, z) { const o = this.local(x, z), e = this.half - Math.abs(o.u); return e > 0 && Math.abs(o.l) < W ? Math.exp(-e / 3) : 1; }
  // 0 in the open, 1 well inside: for the eye's adaptation, the sky light and the rain
  cover(p) { const o = this.local(p.x, p.z); return Math.abs(o.l) > W + .4 || p.y > o.y + 7.2 || p.y < o.y - 2 ? 0 : smooth(-2, 13, this.half - Math.abs(o.u)); }
  // Solid sides for wheels and cameras, and the vault and the earth for cameras
  shapes(solid, over) {
    const H = this.half, wall = (u, l, hw, hd, y1, name) => { const [x, z] = this.at(u, l); solid(x, z, this.yaw, hw, hd, y1, name); }, roof = (u, l, hw, hd, y0, y1) => { const [x, z] = this.at(u, l); over(x, z, this.yaw, hw, hd, y0, y1, 'tunnel'); };
    for (const d of [-1, 1]) { wall(0, d * (KERB + WING) / 2, (WING - KERB) / 2, H + .6, this.y + 8.6, 'tunnel'); for (const e of [-1, 1]) for (let i = 0; i < 3; i++) wall(e * (H + 2.6 + i * 4.4), d * (WING + .25), .3, 2.2, this.y + this.g * e * H + 8.6 - i * 2.8, 'tunnel'); }
    for (let u = -H + 5; u < H; u += 10) { const y = this.y + this.g * u, cap = l => Math.max(y + 8.4, ...[-5, 0, 5].map(q => this.earth(clamp(u + q, -H, H), l))); for (const [l, hw, y0] of [[0, 2.5, 5.75], [-3.25, .75, arch(4)], [3.25, .75, arch(4)], [-4.5, .5, arch(5)], [4.5, .5, arch(5)]]) roof(u, l, hw, 5, y + y0, cap(l)); for (const d of [-1, 1]) for (let l = WING; l < SIDE; l += 10) roof(u, d * (l + 5), 5, 5, -99, Math.max(cap(d * l), cap(d * (l + 10)))); }
    for (const e of [-1, 1]) for (const d of [-1, 1]) for (let l = WING; l < SIDE; l += 10) for (const u of [H + 3, H + 9]) roof(e * u, d * (l + 5), 5, 3, -99, Math.max(...[l, l + 5, l + 10].map(q => Math.min(this.earth(e * (u - 3), d * q), this.y + this.g * e * u + 8.4 - (u - H - 3) * .62))));
  }
  build(group) {
    const H = this.half, g = new THREE.Group(), b = new Batch(), b2 = new Batch(); g.position.set(this.x, this.y, this.z); g.rotation.set(-Math.atan(this.g), this.yaw, 0, 'YXZ'); group.add(g);
    // Lining: painted walls, sooty vault, ring joints and damp streaks. One picture covers 9 m by the way from the road to the crown
    const len = WALL + 7.55, map = canvasTex(1024, 1024, (c, w, h) => {
      const r = rng(77), Y = m => h - m / len * h; c.fillStyle = '#8f897d'; c.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { c.fillStyle = `rgba(${r() < .5 ? '30,26,22' : '214,206,190'},${r() * .06})`; c.beginPath(); c.ellipse(r() * w, r() * h, 6 + r() * 70, 5 + r() * 40, 0, 0, 7); c.fill(); }
      const soot = c.createLinearGradient(0, Y(10.4), 0, Y(4)); soot.addColorStop(0, 'rgba(22,19,17,.62)'); soot.addColorStop(1, 'rgba(22,19,17,0)'); c.fillStyle = soot; c.fillRect(0, 0, w, Y(4)); c.fillStyle = '#cfc9b8'; c.fillRect(0, Y(2.5), w, h); c.fillStyle = '#27598c'; c.fillRect(0, Y(2.5), w, 9);
      for (let i = 0; i < 900; i++) { c.fillStyle = `rgba(${r() < .75 ? '70,56,42' : '240,236,226'},${r() * .09})`; c.beginPath(); c.ellipse(r() * w, Y(r() * 2.4), 8 + r() * 60, 3 + r() * 16, 0, 0, 7); c.fill(); } const dirt = c.createLinearGradient(0, h, 0, Y(1.3)); dirt.addColorStop(0, 'rgba(48,38,28,.8)'); dirt.addColorStop(1, 'rgba(48,38,28,0)'); c.fillStyle = dirt; c.fillRect(0, Y(1.3), w, h);
      for (let i = 0; i < 15; i++) { const x = r() * w, y0 = Y(9.5 - r() * 3), y1 = Y(1 + r() * 3), wd = 5 + r() * 22, q = c.createLinearGradient(0, y0, 0, y1), k = r() < .7 ? '24,20,17' : '205,200,188'; q.addColorStop(0, `rgba(${k},0)`); q.addColorStop(.3, `rgba(${k},.3)`); q.addColorStop(1, `rgba(${k},0)`); c.fillStyle = q; c.fillRect(x, y0, wd, y1 - y0); }
      for (const x of [2, w / 2]) { c.fillStyle = 'rgba(20,17,15,.75)'; c.fillRect(x, 0, 5, h); c.fillStyle = 'rgba(230,224,210,.25)'; c.fillRect(x + 6, 0, 3, h); } c.fillStyle = 'rgba(25,20,16,.35)'; for (let y = 1; y < 5; y++) c.fillRect(0, Y(2.5 + y * 1.6), w, 2);
    }); map.anisotropy = 8;
    const prof = []; for (const y of [-1, 0, 1.45, WALL]) prof.push([W, y, -1, 0, y]); for (let i = 1; i <= 14; i++) { const a = i / 14 * Math.PI / 2, x = W * Math.cos(a), y = WALL + ARCH * Math.sin(a), q = prof.at(-1), n = Math.hypot(Math.cos(a) / W, Math.sin(a) / ARCH); prof.push([x, y, -Math.cos(a) / W / n, -Math.sin(a) / ARCH / n, q[4] + Math.hypot(x - q[0], y - q[1])]); }
    const pos = [], nor = [], uv = [], idx = [], N = 10, K = prof.length; for (const sd of [1, -1]) { const o = pos.length / 3; for (let i = 0; i <= N; i++) { const z = -H + 2 * H * i / N; for (const [x, y, nx, ny, d] of prof) { pos.push(sd * x, y, z); nor.push(sd * nx, ny, 0); uv.push((z + H) / 9 + (sd > 0 ? 0 : .37), Math.min(d / len, .998)); } } for (let i = 0; i < N; i++) for (let j = 0; j < K - 1; j++) { const a = o + i * K + j, c = a + K; sd > 0 ? idx.push(a, a + 1, c, a + 1, c + 1, c) : idx.push(a, c, a + 1, a + 1, c, c + 1); } }
    const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); lg.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); lg.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); lg.setIndex(idx); const lining = new THREE.Mesh(lg, lit(0xffffff, .82, 0, { map, bumpMap: map, bumpScale: 1.2, side: 2 })); lining.receiveShadow = true; g.add(lining);
    // Kerbs, cable trays, pipes, fans, lamps and emergency boxes
    const yel = lit(0xd9a21a, .75), blk = lit(0x1b1a18, .8), steel = lit(0x83898c, .5, .6), red = lit(0xa8231a, .6), glow = lit(0xfff1d6, .4, 0, { emissive: 0xffdca4, emissiveIntensity: 5 }), sos = lit(0xffffff, .5, 0, { map: canvasTex(128, 64, (c, w, h) => { c.fillStyle = '#0d6b3a'; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; c.font = 'bold 46px "Barlow Condensed",sans-serif'; c.textAlign = 'center'; c.fillText('SOS', w / 2, 49); }, { repeat: false }), emissive: 0x1fae60, emissiveIntensity: .35 });
    for (const d of [-1, 1]) {
      for (let z = -H + 1, i = 0; z < H; z += 2, i++) b.add(box(.72, .5, 2), i % 2 ? yel : blk, d * (KERB + .33), -.03, z); b.add(box(.3, .08, 2 * H - 1), steel, d * 4.98, 4.18, 0).add(cyl(.05, 2 * H - 1, 8), red, d * 5.36, 3.35, 0, Math.PI / 2).add(cyl(.035, 2 * H - 1, 8), blk, d * 4.93, 4.26, 0, Math.PI / 2).add(cyl(.028, 2 * H - 1, 8), blk, d * 5.03, 4.25, 0, Math.PI / 2);
      for (let z = -H + LAMP[2] / 2; z < H; z += LAMP[2]) { b.add(box(.34, .14, 1.7), steel, d * LAMP[0], LAMP[1] + .1, z, 0, 0, -d * .58); b2.add(box(.26, .03, 1.56), glow, d * (LAMP[0] - .045), LAMP[1] + .02, z, 0, 0, -d * .58); b.add(cyl(.02, .5, 6), steel, d * (LAMP[0] + .1), LAMP[1] + .34, z); }
      for (const z of [-H * .55, H * .1, H * .62]) { b.add(box(.22, .85, .6), red, d * 5.52, 1.35, z); b2.add(new THREE.PlaneGeometry(.6, .3), sos, d * 5.4, 2.05, z, 0, -d * Math.PI / 2); }
      for (const z of [-H * .42, H * .42]) { b.add(cyl(.4, 2.6, 20), steel, d * 1.45, 6.18, z, Math.PI / 2).add(cyl(.33, 2.66, 20), blk, d * 1.45, 6.18, z, Math.PI / 2); for (const e of [-1, 1]) b.add(box(.06, .3, .1), steel, d * 1.45, 6.62, z + e * .9); }
    }
    b.build(g, { cast: false }); b2.build(g, { cast: false, receive: false });
    // Portals: stone headwall with a lighter arch ring, coping, name board, hazard plates and sloping wing walls
    const stoneT = canvasTex(512, 512, (c, w, h) => { const r = rng(31); c.fillStyle = '#b1a792'; c.fillRect(0, 0, w, h); for (let y = 0; y < 8; y++) { let x = -r() * 90; while (x < w) { const q = 80 + r() * 90, v = 92 + r() * 46 | 0; for (const o of [0, w]) { c.fillStyle = `rgb(${v},${v * .93 | 0},${v * .83 | 0})`; c.fillRect(x + 3 - (x < 0 ? -o : o ? 1e4 : 0), y * 64 + 3, q - 6, 58); } x += q; } } for (let i = 0; i < 2400; i++) { c.fillStyle = `rgba(${r() < .6 ? '34,28,22' : '236,228,208'},${r() * .13})`; c.fillRect(r() * w, r() * h, 2 + r() * 12, 2 + r() * 7); } });
    const stone = lit(0xffffff, .95, 0, { map: stoneT, bumpMap: stoneT, bumpScale: 2.5, side: 2 }); stoneT.repeat.set(.25, .25); stoneT.anisotropy = 8; const cap = lit(0xb9b1a0, .9), hazard = lit(0xffffff, .6, 0, { map: canvasTex(64, 192, (c, w, h) => { c.fillStyle = '#e8b01c'; c.fillRect(0, 0, w, h); c.fillStyle = '#141210'; for (let y = -64; y < h; y += 48) { c.beginPath(); c.moveTo(0, y + 40); c.lineTo(w, y); c.lineTo(w, y + 24); c.lineTo(0, y + 64); c.fill(); } }, { repeat: false }) });
    const mouth = (w, a, y0) => { const p = [[w, y0], [w, WALL]]; for (let i = 1; i < 28; i++) p.push([w * Math.cos(i / 28 * Math.PI), WALL + a * Math.sin(i / 28 * Math.PI)]); p.push([-w, WALL], [-w, y0]); return p.map(q => new THREE.Vector2(...q)); };
    const face = new THREE.Shape([[-WING, -1.4], [WING, -1.4], [WING, 8.75], [7, 8.75], [7, 9.55], [-7, 9.55], [-7, 8.75], [-WING, 8.75]].map(q => new THREE.Vector2(...q))); face.holes.push(new THREE.Path(mouth(W, ARCH, -1.2))); const ring = new THREE.Shape(mouth(W + .62, ARCH + .62, -1.2)); ring.holes.push(new THREE.Path(mouth(W - .04, ARCH - .04, -1.19)));
    const wing = new THREE.Shape([[0, -1.4], [14.2, -1.4], [14.2, .1], [0, 8.8]].map(q => new THREE.Vector2(...q))), ext = (s, depth) => new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: false, curveSegments: 1 }), pb = new Batch(), title = lit(0xffffff, .6, 0, { map: canvasTex(1024, 144, (c, w, h) => { c.fillStyle = '#0c5a39'; c.fillRect(0, 0, w, h); c.strokeStyle = '#f3ead2'; c.lineWidth = 6; c.strokeRect(9, 9, w - 18, h - 18); c.fillStyle = '#f7efda'; c.textAlign = 'center'; c.font = 'bold 88px "Barlow Condensed",sans-serif'; c.fillText(`${this.name.toUpperCase()}   ${2 * H} M`, w / 2, 103); }, { repeat: false }) });
    const wallG = ext(face, .9), ringG = ext(ring, .22), wingG = ext(wing, .5), slope = Math.atan(8.7 / 14.2), run = Math.hypot(8.7, 14.2);
    for (const e of [1, -1]) { const y = e > 0 ? 0 : Math.PI, z = q => e * (H + q); pb.add(wallG, stone, 0, 0, z(-.2), 0, y).add(ringG, cap, 0, 0, z(.66), 0, y).add(box(14.5, .3, 1.35), cap, 0, 9.68, z(.25)).add(new THREE.PlaneGeometry(8.4, 1.18), title, 0, 8.5, z(.73), 0, y); for (const d of [-1, 1]) { pb.add(box(3.75, .3, 1.35), cap, d * 8.85, 8.88, z(.25)).add(new THREE.PlaneGeometry(.55, 1.7), hazard, d * 6.45, 1.35, z(.9), 0, y); pb.add(wingG, stone, d * WING + (e > 0 ? (d > 0 ? .5 : 0) : d > 0 ? 0 : -.5), 0, z(.6), 0, e * -Math.PI / 2); pb.add(box(.85, .22, run), cap, d * (WING + .25), 4.56, z(.6 + 7.1), e * slope, 0, 0); } }
    pb.build(g);
    // The earth on top, in the same ground material as the hills
    const L = [], Z = []; for (let l = -61.5; l <= 61.6; l += 3) L.push(l); for (let u = -H - RUN; u <= H + RUN + .1; u += 3) Z.push(u); const ep = [], ei = [], n = L.length; for (const u of Z) for (const l of L) { const [x, z] = this.at(u, l), t = this.T.height(x, z), y = Math.abs(l) > SIDE ? t - .6 : this.earth(u, l); ep.push(x, y > t ? y : t - .6, z); }
    for (let j = 0; j < Z.length - 1; j++) for (let i = 0; i < n - 1; i++) { if (Math.abs((L[i] + L[i + 1]) / 2) < WING && Math.abs((Z[j] + Z[j + 1]) / 2) > H) continue; const a = j * n + i, c = a + n; ei.push(a, c, a + 1, a + 1, c, c + 1); }
    const eg = new THREE.BufferGeometry(); eg.setAttribute('position', new THREE.Float32BufferAttribute(ep, 3)); eg.setAttribute('aField', new THREE.Float32BufferAttribute(new Float32Array(ep.length / 3), 1)); eg.setAttribute('aGeo', new THREE.BufferAttribute(new Uint8Array(ep.length / 3 * 4), 4, true)); eg.setIndex(ei); eg.computeVertexNormals(); if (eg.attributes.normal.getY(Math.floor(Z.length / 2) * n + (n >> 1)) < 0) { for (let i = 0; i < ei.length; i += 3) [ei[i + 1], ei[i + 2]] = [ei[i + 2], ei[i + 1]]; eg.setIndex(ei); eg.computeVertexNormals(); }
    const em = this.T.material(); em.shadowSide = 2; const earth = new THREE.Mesh(eg, em); earth.castShadow = earth.receiveShadow = true; group.add(earth); this.mesh = { inside: g, earth };
  }
}
