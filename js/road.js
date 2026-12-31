// Road surface with painted markings, bridge, parapets, signs, milestones and street furniture.
import * as THREE from 'three';
import { patchMaterial, canvasTex, rng, clamp, smooth } from './util.js';
import { Batch, box, cyl, boxM } from './geom.js';
import { TUNNEL_GLSL, tunnelLit } from './tunnel.js';
export const HW = 5.3, LANE = 1.85; // paved half width, lane centre

export function asphaltMaterial() {
  return tunnelLit(patchMaterial(new THREE.MeshStandardMaterial({ roughness: .9, polygonOffset: true, polygonOffsetFactor: 0 }), {
    key: 'asphalt', vertDecl: 'attribute vec3 aR;varying vec3 vR;', vert: 'vR=aR;',
    decl: `varying vec3 vR;float gPud,gPaint;vec4 gW;uniform sampler2D tRough,tRefl;uniform mat4 uReflM;uniform vec4 uPlane;uniform float uReflOn;float band(float x,float c,float w){float f=fwidth(x)+.0005;return smoothstep(w+f,w-f,abs(x-c));}${TUNNEL_GLSL}`,
    color: `tunnel(vWP); { vec2 p=vWP.xz; vec4 a=texture2D(tDetail,p*.45),b=texture2D(tDetail,p*.037),c=texture2D(tDetail,p*.006+.4); float dist=length(vWP-cameraPosition);
      bool road=vR.x<50.; float x=vR.x,s=vR.y;
      vec3 col=mix(vec3(.052,.05,.048),vec3(.098,.092,.086),b.g*.7+c.g*.5-.1);
      float pt=smoothstep(.70,.72,texture2D(tDetail,floor(vec2(x*.4,s*.11))*.137+.5).g); if(road) col=mix(col,vec3(.035),pt*.55);
      float cr=smoothstep(.93,.985,texture2D(tDetail,p*.11).b); col*=1.-cr*.45*(1.-smoothstep(30.,90.,dist));
      gPaint=0.;
      if(road){ float w=exp(-pow((abs(abs(x)-1.85)-.95)/.42,2.)); col*=1.-.24*w;
        float dash=vR.z>.5?1.:step(fract(s/9.),.36); float wear=.45+.55*smoothstep(.32,.6,b.a+a.r*.3-.05);
        float m=band(abs(x),3.75,.07)+(vR.z>.5?band(abs(x),.13,.055):band(x,0.,.075)*dash); gPaint=clamp(m,0.,1.)*wear;
        float ed=smoothstep(4.15,5.2,abs(x)+(b.a-.5)*1.5+(a.g-.5)*.4); col=mix(col,vec3(.21,.12,.072)*(.7+.6*a.g),ed*.93); }
      else { col=mix(col*1.25,vec3(.17,.125,.09),smoothstep(.55,.8,b.g+(a.r-.5)*.25)*.5); }
      float g=mix(a.r,.5,smoothstep(20.,120.,dist)); col*=.55+.9*g;
      col=mix(col,vec3(.62,.6,.54)*(.8+.3*a.r),gPaint*.85);
      gW=texture2D(tRough,p*.043); float rut=road?exp(-pow((abs(abs(x)-1.85)-.95)/.45,2.)):0.; gPud=smoothstep(.33,.55,(gW.g+rut*(.16+uPool*.3))*mix(.45,1.05,gWet))*smoothstep(.25,.8,gWet); col*=1.-gWet*.5; col*=1.-gPud*.35; diffuseColor.rgb=col; }`,
    rough: '{ float wr=clamp(gW.r+(texture2D(tDetail,vWP.xz*.45).r-.5)*.25,.08,.8); roughnessFactor=mix(mix(.92,.5,gPaint*.3),wr,smoothstep(0.,.7,gWet)); roughnessFactor=mix(roughnessFactor,.035,gPud); }',
    normal: `{ float dn=length(vWP-cameraPosition); vec4 q=texture2D(tNorm,vWP.xz*.45)-.5; vec2 o=q.xy*1.1*(1.-smoothstep(12.,60.,dn))*(1.-gPud);
      if(uRain>.1&&gTun<.5){ vec2 cp=vWP.xz*3.5,id=floor(cp); vec4 r=texture2D(tRand,(id+.5)/64.); float t=fract(uTime*1.4+r.x); vec2 dd=fract(cp)-.5-(r.yz-.5)*.5; float l=length(dd); o+=normalize(dd+.001)*sin((l-t*.45)*48.)*smoothstep(.09,.0,abs(l-t*.45))*(1.-t)*uRain*.55*(1.-smoothstep(8.,30.,dn)); }
      normal=normalize(normal+mat3(viewMatrix)*vec3(o.x,0.,o.y)); }`,
    post: `if(uReflOn>.5&&gWet>.02){ float nv=clamp(dot(normal,normalize(vViewPosition)),0.,1.),off=abs(dot(vec4(vWP,1.),uPlane)),near=1.-smoothstep(.25,1.1,off);
      if(near>.01){ vec4 rp=uReflM*vec4(vWP,1.); vec2 ru=rp.xy/rp.w; vec3 wn=inverseTransformDirection(normal,viewMatrix); ru+=(wn.xz-vWN.xz)*.05; float ro=roughnessFactor,lod=ro*6.; vec3 rf=vec3(0.); float ws=0.;
        for(int i=-2;i<=2;i++){ float k=1.-abs(float(i))*.28; rf+=min(textureLod(tRefl,clamp(ru+vec2(0.,float(i)*ro*.05),.002,.998),lod).rgb,vec3(14.))*k; ws+=k; } rf/=ws;
        float f=mix(.12,.36,gPud)+.62*pow(1.-nv,4.); f*=mix(1.-ro*.95,1.,gPud)*smoothstep(0.,.6,gWet)*(1.-gPaint*.4); outgoingLight=mix(outgoingLight,rf,clamp(f,0.,.92)*near); } }`,
  }));
}

export const signTex = (w, h, draw) => new THREE.MeshStandardMaterial({ map: canvasTex(w, h, draw, { repeat: false }), roughness: .5, side: 2 });
export const std = (color, roughness = .8, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });

export class Road {
  constructor(map, path, terrain, sites) {
    Object.assign(this, { map, path, terrain, sites }); this.solids = []; this.boards = []; this.lamps = [];
    this.bridgeS = terrain.bridgeS; this.ghat = map.ghat.map(k => path.keyToS(k));
    // Parapets: [side, from, to] in road distance
    this.rails = [[-1, this.bridgeS - 70, this.bridgeS + 70], [1, this.bridgeS - 70, this.bridgeS + 70]];
    for (const sd of [-1, 1]) { let st = null; for (let s = this.ghat[0]; s <= this.ghat[1]; s += 6) { const p = path.at(s, sd * 15), drop = path.at(s).y - terrain.height(p.x, p.z), q = path.at(s, sd * 26), d2 = path.at(s).y - terrain.height(q.x, q.z), on = d2 > 1.6 || drop > 1.2 || (Math.abs(p.k) > .008 && Math.sign(p.k) !== sd); if (on && st == null) st = s; if ((!on || s + 6 > this.ghat[1]) && st != null) { if (s - st > 20) this.rails.push([sd, st, s]); st = null; } } }
  }
  railAt(s, side) { return this.rails.some(r => r[0] === side && this.path.delta(r[1], s) > 0 && this.path.delta(s, r[2]) > 0); }
  limitAt(s) { return this.terrain.towns.some(t => Math.abs(this.path.delta(t.s, s)) < t.half) ? this.map.townLimit : this.map.limit; }
  solidLine(s) { return this.tunnel?.near(s, 45) || Math.abs(this.path.at(s).k) > .0028 || this.limitAt(s) < this.map.limit || Math.abs(this.path.delta(this.bridgeS, s)) < 90; }
  build(group) {
    const P = this.path, mat = asphaltMaterial(), cols = [-HW - .5, -HW, -3.75, -1.85, 0, 1.85, 3.75, HW, HW + .5], step = 4, segs = Math.floor(P.length / 200);
    for (let q = 0; q < segs; q++) {
      const s0 = P.length * q / segs, n = Math.ceil(P.length / segs / step), pos = [], ar = [], idx = [];
      for (let i = 0; i <= n; i++) { const s = s0 + P.length / segs * i / n, so = this.solidLine(s) ? 1 : 0; cols.forEach((c, j) => { const p = P.at(s, c), e = j === 0 || j === cols.length - 1; pos.push(p.x, p.y - Math.abs(c) * .012 - (e ? .9 : 0), p.z); ar.push(c, s, so); }); if (i < n) for (let j = 0; j < cols.length - 1; j++) { const a = i * cols.length + j, b = a + cols.length; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; group.add(m); (this.surface ??= []).push(m);
    }
    const flat = mat.clone(); flat.onBeforeCompile = mat.onBeforeCompile; flat.customProgramCacheKey = mat.customProgramCacheKey; flat.polygonOffsetFactor = 1; flat.polygonOffsetUnits = 2;
    for (const s of this.sites) { const g = new THREE.BoxGeometry(s.depth, .8, s.half * 2, Math.ceil(s.depth / 10), 1, Math.ceil(s.half / 5)); g.setAttribute('aR', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(99), 3)); const m = new THREE.Mesh(g, flat); m.position.set(s.x, s.y - .4, s.z); m.rotation.y = s.yaw; m.receiveShadow = true; group.add(m); this.surface.push(m); }
    this.furniture(group);
  }
  place(b, geo, mat, s, lat, y, ry = 0, rx = 0, rz = 0) { const p = this.path.at(s, lat); return b.add(geo, mat, p.x, (y >= 100 ? 0 : p.y) + y, p.z, rx, Math.atan2(p.tx, p.tz) + ry, rz); }
  furniture(group) {
    const P = this.path, T = this.terrain, chunks = new Map(), B = s => { const k = Math.floor(P.wrap(s) / 350); return chunks.get(k) ?? chunks.set(k, new Batch()).get(k); };
    const conc = std(0x9c958a, .95), white = std(0xd9d4c6, .8), black = std(0x1c1b1a, .8), steel = std(0x8d9296, .45, .7), yellow = std(0xe0a81c, .7);
    // Painted parapet blocks along the ghat, concrete barriers on the bridge
    const onB = s => Math.abs(P.delta(this.bridgeS, s)) < 71;
    for (const [sd, a, b] of this.rails) { if (onB((a + b) / 2)) { for (let s = a; s < b; s += 4) { const p = P.at(s); this.place(B(s), box(.28, 1, 4.05), white, s + 2, sd * 5.95, .4, 0, -Math.atan(p.grade)); this.place(B(s), cyl(.05, 4.05, 8), yellow, s + 2, sd * 5.95, 1.12, 0, Math.PI / 2 - Math.atan(p.grade)); this.place(B(s), box(.3, .5, .4), black, s, sd * 5.95, .66); } }
      else for (let s = a, i = 0; s < b; s += 2.6, i++) { this.place(B(s), box(.42, .95, 1.9), white, s, sd * 6.05, .15); this.place(B(s), box(.44, .5, .62), i % 2 ? black : yellow, s, sd * 6.05, .32); } }
    // Bridge deck, girders and piers
    const br = B(this.bridgeS); for (let s = -T.map.bridge.half - 8; s < T.map.bridge.half + 8; s += 4) { this.place(br, box(12.6, .5, 4.1), conc, this.bridgeS + s + 2, 0, -.42); for (const l of [-3.6, 0, 3.6]) this.place(br, box(.7, 1.5, 4.1), conc, this.bridgeS + s + 2, l, -1.4); }
    for (let s = -42; s <= 42; s += 28) for (const l of [-3.4, 3.4]) { this.place(br, cyl(.75, 26, 16), conc, this.bridgeS + s, l, -15); if (l > 0) this.place(br, box(10, 1, 1.9), conc, this.bridgeS + s, 0, -2.5); }
    // Milestones: yellow cap, white body
    for (let s = 500, i = 1; s < P.length; s += 1000, i++) { if (T.towns.some(t => Math.abs(P.delta(t.s, s)) < t.half)) continue; const m = signTex(128, 160, (c, w, h) => { c.fillStyle = '#efe9da'; c.fillRect(0, 0, w, h); c.fillStyle = '#e4a712'; c.fillRect(0, 0, w, 58); c.fillStyle = '#1a1a1a'; c.textAlign = 'center'; c.font = 'bold 40px sans-serif'; c.fillText('GH 7', w / 2, 44); c.font = 'bold 56px sans-serif'; c.fillText(i, w / 2, 118); }); for (const sd of [-1, 1]) { this.place(B(s), box(.5, .75, .24), m, s, sd * 6.9, .2); this.place(B(s), cyl(.25, .24, 20), yellow, s, sd * 6.9, .575, 0, Math.PI / 2); } }
    // Signs. Drivers keep left, so signs for forward traffic stand on the left.
    const sign = (s, dir, w, h, draw, pole = 2.1, lat = 7) => { const l = -dir * lat, at = P.at(s, l), yw = Math.atan2(at.tx, at.tz); this.boards.push({ x: at.x, z: at.z, c: Math.cos(yw), s: Math.sin(yw), hw: w / 2, hd: .08, y0: at.y + pole - .1, y1: at.y + pole + h, name: 'sign', r: w / 2 }); const m = signTex(w > h ? 512 : 256, Math.round((w > h ? 512 : 256) * h / w), draw); this.place(B(s), new THREE.PlaneGeometry(w, h), m, s, l, pole + h / 2, dir > 0 ? Math.PI : 0); this.place(B(s), box(w, h, .03), steel, s + dir * .04, l, pole + h / 2); for (const o of w > 2 ? [-w * .38, w * .38] : [0]) this.place(B(s), cyl(.045, pole + h + .6, 8), steel, s + dir * .08, l + o, (pole + h) / 2 - .3); };
    const round = txt => (c, w) => { c.clearRect(0, 0, w, w); c.fillStyle = '#e8e4da'; c.fillRect(0, 0, w, w); c.beginPath(); c.arc(w / 2, w / 2, w * .44, 0, 7); c.fillStyle = '#fff'; c.fill(); c.lineWidth = w * .09; c.strokeStyle = '#c3151c'; c.stroke(); c.fillStyle = '#111'; c.font = `bold ${w * .44}px sans-serif`; c.textAlign = 'center'; c.fillText(txt, w / 2, w * .655); };
    const board = (bg, lines, fg = '#fff') => (c, w, h) => { c.fillStyle = bg; c.fillRect(0, 0, w, h); c.strokeStyle = fg; c.lineWidth = 7; c.strokeRect(12, 12, w - 24, h - 24); c.fillStyle = fg; c.textAlign = 'center'; const fs = Math.min(h / (lines.length + .8), 74); lines.forEach((t, i) => { let f = fs; do c.font = `bold ${f}px "Barlow Condensed",sans-serif`; while (c.measureText(t).width > w - 60 && (f -= 3)); c.fillText(t, w / 2, h * (i + 1) / (lines.length + 1) + f * .35); }); };
    for (const t of T.towns) for (const d of [1, -1]) { sign(t.s - d * (t.half + 45), d, 3.4, 1.5, board('#0c6b3c', [t.name, 'Drive slowly']), 2); sign(t.s - d * t.half, d, .85, .85, round(this.map.townLimit)); sign(t.s + d * t.half, d, .85, .85, round(this.map.limit)); }
    for (const t of T.towns) for (const e of [-1, 1]) for (const d of [1, -1]) sign(t.s + e * (t.half - 46) - d * 36, d, 1.5, .95, board('#e9b51a', ['Speed breaker', 'ahead'], '#16130c'), 1.9);
    for (const s of this.sites) if (s.name) for (const d of [1, -1]) sign(s.s - d * (s.half + 130), d, 3.4, 1.5, board('#14509b', [s.name, '200 m']), 2);
    sign(this.ghat[0] - 60, 1, 3.2, 1.7, board('#e9b51a', ['Ghat section starts', 'Use low gear', 'Horn at bends'], '#16130c'), 1.8); sign(this.ghat[1] + 60, -1, 3.2, 1.7, board('#e9b51a', ['Ghat section starts', 'Use low gear', 'Horn at bends'], '#16130c'), 1.8);
    const tn = this.tunnel; if (tn) for (const d of [1, -1]) sign(tn.s - d * (tn.half + 85), d, 3.2, 1.7, board('#e9b51a', ['Tunnel ahead', 'Switch on headlights', 'No overtaking'], '#16130c'), 1.8);
    // Chevrons on tight bends
    const chev = signTex(256, 256, (c, w) => { c.fillStyle = '#e9b51a'; c.fillRect(0, 0, w, w); c.fillStyle = '#111'; c.beginPath(); c.moveTo(60, 30); c.lineTo(130, 30); c.lineTo(210, 128); c.lineTo(130, 226); c.lineTo(60, 226); c.lineTo(140, 128); c.fill(); });
    for (let s = 0; s < P.length; s += 14) { const k = P.at(s).k; if (Math.abs(k) < .012) continue; const sd = -Math.sign(k); for (const d of [1, -1]) { const m = new THREE.PlaneGeometry(.75, .75); if (d * Math.sign(k) < 0) m.scale(-1, 1, 1); const g = d * Math.sign(k) < 0 ? m.setIndex([0, 1, 2, 2, 1, 3]) : m; this.place(B(s), g, chev, s - d * .05, sd * 6.9, 1.6, d > 0 ? Math.PI : 0); } this.place(B(s), cyl(.04, 2, 6), steel, s, sd * 6.9, .7); }
    // Power poles and wires
    const pole = std(0x8a8378, .95), wire = new THREE.LineBasicMaterial({ color: 0x14130f, transparent: true, opacity: .7 }), wp = []; let prev = null;
    for (let s = 0; s < P.length; s += 48) { const p = P.at(s, 10.5); if (this.tunnel?.near(s, 18) || Math.abs(P.delta(this.bridgeS, s)) < 90 || T.towns.some(t => Math.abs(P.delta(t.s, s)) < 24)) { prev = null; continue; } const y = T.height(p.x, p.z), a = Math.atan2(p.tx, p.tz); B(s).add(cyl(.17, 9.5, 8, .11), pole, p.x, y + 4.2, p.z).add(box(2.1, .1, .12), steel, p.x, y + 8.5, p.z, 0, a); this.solids.push([p.x, p.z, .25]); const cur = [-.95, 0, .95].map(o => [p.x - p.tz * o, y + 8.62 + (o ? 0 : .3), p.z + p.tx * o]); if (prev) cur.forEach((c, i) => { const a = prev[i]; for (let k = 0; k < 8; k++) for (const t of [k / 8, (k + 1) / 8]) wp.push(a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t - 4 * .75 * t * (1 - t), a[2] + (c[2] - a[2]) * t); }); prev = cur; }
    const wg = new THREE.BufferGeometry(); wg.setAttribute('position', new THREE.Float32BufferAttribute(wp, 3)); group.add(new THREE.LineSegments(wg, wire));
    // Street lamps in towns
    const lampM = this.lampM = std(0xfff1d0, .4, 0, { emissive: 0xffc070, emissiveIntensity: 0 });
    for (const t of T.towns) for (let d = -t.half, i = 0; d < t.half; d += 32, i++) { if (Math.abs(d) < 10) continue; const s = t.s + d, sd = i % 2 ? 1 : -1; this.place(B(s), cyl(.09, 7.6, 10, .06), steel, s, sd * 7.3, 3.6); this.place(B(s), box(2, .07, .07), steel, s, sd * 6.4, 7.35); this.place(B(s), box(.65, .1, .24), lampM, s, sd * 5.4, 7.28); const p = P.at(s, sd * 5.4); this.lamps.push([p.x, p.y + 7.15, p.z]); const q = P.at(s, sd * 7.3); this.solids.push([q.x, q.z, .2]); }
    for (const b of chunks.values()) b.build(group);
  }
}
