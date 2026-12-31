// Terrain height field, shaped around the road, lake, river and level sites, plus the distant mountain ring.
import * as THREE from 'three';
import { fbm, ridged, noise, smooth, lerp, clamp, rand64, patchMaterial } from './util.js';
import { ROCK, ROCK_GLSL, crag } from './rock.js';

const SIZE = 4096, CELLS = 640, C = SIZE / CELLS, HALF = SIZE / 2, NV = CELLS + 1, CH = 32;
const FA = .42, FC = Math.cos(FA), FS = Math.sin(FA), FW = 170, FH = 230;

export class Terrain {
  constructor(map, path, sites) {
    this.map = map; this.path = path; this.sites = sites;
    this.bridgeS = path.keyToS(map.bridge.at);
    this.towns = map.towns.map(t => ({ ...t, s: path.keyToS(t.at) }));
    const h = this.h = new Float32Array(NV * NV), f = this.f = new Float32Array(NV * NV);
    for (let j = 0; j < NV; j++) for (let i = 0; i < NV; i++) { const q = j * NV + i, x = i * C - HALF, z = j * C - HALF; h[q] = this.shape(x, z); f[q] = this.fld; }
  }
  lakeDist(x, z) { const L = this.map.lake; return Math.hypot(x - L.x, z - L.z) + noise(x / 150, z / 150) * 75 - L.r; }
  riverDist(x, z) {
    let b = 1e9; const r = this.map.river;
    for (let i = 0; i < r.length - 1; i++) { const [ax, az] = r[i], dx = r[i + 1][0] - ax, dz = r[i + 1][1] - az, t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz), 0, 1); b = Math.min(b, Math.hypot(ax + dx * t - x, az + dz * t - z)); }
    return b + noise(x / 60, z / 60) * 7 - 17;
  }
  base(x, z) {
    const r = Math.max(Math.abs(x), Math.abs(z)) + noise(x / 700, z / 700) * 300, m = smooth(1420, 3600, r);
    let h = Math.max(4, 25 + fbm(x / 560 + 7, z / 560, 5) * 62);
    if (m > 0) h += m * (ridged(x / 1500 + 3, z / 1500 + 9, 6) * 900 - 130);
    const dl = this.lakeDist(x, z); if (dl < 230) h = lerp(-9, h, smooth(-70, 230, dl));
    if (x > 400) { const dr = this.riverDist(x, z); if (dr < 130) h = lerp(-5, h, smooth(-10, 130, dr) ** .8); }
    return Math.max(h, -9);
  }
  // Flat verge width beside the road: wide through towns.
  verge(s) { let v = 15; for (const t of this.towns) { const d = Math.abs(this.path.delta(t.s, s)); v = Math.max(v, lerp(44, 15, smooth(t.half - 10, t.half + 60, d))); } return v; }
  onBridge(s) { return Math.abs(this.path.delta(this.bridgeS, s)) < this.map.bridge.half; }
  shape(x, z) {
    let town = false, h = this.base(x, z), keep = 1, water = h < 2.5;
    const n = this.path.nearest(x, z, 130);
    if (n) {
      const v = this.verge(n.s), a = Math.abs(n.d); town = v > 34 && a < 40; const db = Math.abs(this.path.delta(this.bridgeS, n.s)), B = this.map.bridge.half;
      const w = (1 - smooth(v, v + 85, a)) * smooth(B - 18, B + 4, db);
      const ry = a < 4 ? n.y : this.path.blendY(x, z, 130);
      h = lerp(h, ry - .32 - smooth(8, 15, a) * .55 * (1 - smooth(16, 40, v)), w); keep = smooth(v + 6, v + 24, a);
    }
    for (const p of this.sites) { const d = p.dist(x, z); if (d < 60) { h = lerp(h, p.y - .3, 1 - smooth(10, 60, d)); keep *= smooth(12, 30, d); } }
    this.fld = town ? -1 : water ? 0 : keep; return h;
  }
  height(x, z) {
    const u = clamp((x + HALF) / C, 0, CELLS - .001), v = clamp((z + HALF) / C, 0, CELLS - .001), i = u | 0, j = v | 0, a = u - i, b = v - j, h = this.h, q = j * NV + i;
    return a + b < 1 ? h[q] + (h[q + 1] - h[q]) * a + (h[q + NV] - h[q]) * b : h[q + NV + 1] + (h[q + NV] - h[q + NV + 1]) * (1 - a) + (h[q + 1] - h[q + NV + 1]) * (1 - b);
  }
  raw() { return { h: this.h, NV, C, HALF }; }
  slope(x, z) { return Math.hypot(this.height(x + 4, z) - this.height(x - 4, z), this.height(x, z + 4) - this.height(x, z - 4)) / 8; }
  // Farmland: which field a point is in, distance to the hedge line, and how field-like the ground is.
  field(x, z) {
    const u = (x * FC + z * FS) / FW, v = (-x * FS + z * FC) / FH, i = Math.floor(u), j = Math.floor(v), fu = u - i, fv = v - j;
    const on = rand64(i, j, 3) > .38, edge = Math.min(Math.min(fu, 1 - fu) * FW, Math.min(fv, 1 - fv) * FH);
    const g = this.f[clamp(Math.round((z + HALF) / C), 0, CELLS) * NV + clamp(Math.round((x + HALF) / C), 0, CELLS)];
    return { on: on && g > .5 && this.slope(x, z) < .17, edge };
  }
  build(group) {
    const mat = this.material(), h = this.h, f = this.f;
    for (let cj = 0; cj < CELLS / CH; cj++) for (let ci = 0; ci < CELLS / CH; ci++) {
      const n = CH + 1, pos = new Float32Array(n * n * 3), nor = new Float32Array(n * n * 3), fl = new Float32Array(n * n), idx = [];
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const gi = ci * CH + i, gj = cj * CH + j, q = gj * NV + gi, k = j * n + i;
        const dx = h[gj * NV + Math.min(gi + 1, CELLS)] - h[gj * NV + Math.max(gi - 1, 0)], dz = h[Math.min(gj + 1, CELLS) * NV + gi] - h[Math.max(gj - 1, 0) * NV + gi], l = Math.hypot(dx, 2 * C, dz);
        pos.set([gi * C - HALF, h[q], gj * C - HALF], k * 3); nor.set([-dx / l, 2 * C / l, -dz / l], k * 3); fl[k] = f[q];
        if (i < CH && j < CH) idx.push(k, k + n, k + 1, k + 1, k + n, k + n + 1);
      }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('aField', new THREE.BufferAttribute(fl, 1)); g.setIndex(idx);
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; m.matrixAutoUpdate = false; group.add(m);
    }
    // Far ring of mountains
    const R = 9000, S = 75, N = R * 2 / S + 1, pos = [], idx = [];
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = i * S - R, z = j * S - R, r = Math.max(Math.abs(x), Math.abs(z)); pos.push(x, r < HALF - 60 ? -60 : this.base(x, z) - (r < HALF + 160 ? 14 : 0) + smooth(HALF + 160, HALF + 700, r) * (crag(x, z) - .35) * 62, z); }
    for (let j = 0; j < N - 1; j++) for (let i = 0; i < N - 1; i++) { const r = Math.max(Math.abs((i + .5) * S - R), Math.abs((j + .5) * S - R)); if (r < HALF - 200) continue; const k = j * N + i; idx.push(k, k + N, k + 1, k + 1, k + N, k + N + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aField', new THREE.Float32BufferAttribute(new Float32Array(N * N), 1)); g.setIndex(idx); g.computeVertexNormals();
    // One vertex set, drawn in 5 x 5 blocks so that only the mountains in view are processed
    const blocks = new Map(), D = (N - 1) / 5; for (let q = 0; q < idx.length; q += 6) { const k = idx[q], b = Math.floor(k % N / D) + 5 * Math.floor(Math.floor(k / N) / D); (blocks.get(b) ?? blocks.set(b, []).get(b)).push(...idx.slice(q, q + 6)); }
    for (const list of blocks.values()) { const t = new THREE.BufferGeometry(); for (const k in g.attributes) t.setAttribute(k, g.attributes[k]); t.setIndex(list); const box = new THREE.Box3(), v = new THREE.Vector3(); for (const k of list) box.expandByPoint(v.fromBufferAttribute(g.attributes.position, k)); t.boundingBox = box; t.boundingSphere = box.getBoundingSphere(new THREE.Sphere()); const m = new THREE.Mesh(t, mat); m.matrixAutoUpdate = false; group.add(m); }
  }
  material(wood = false) {
    const W = s => wood ? s.replace('smoothstep(60.,200.,vWP.y)*(1.-rk)*.8', 'vW*(1.-rk)*.85').replace('varying float vF;', 'varying float vF,vW;') : s;
    return patchMaterial(new THREE.MeshStandardMaterial({ roughness: 1, envMapIntensity: .8 }), {
      key: wood ? 'terrainW' : 'terrain', vertDecl: wood ? 'attribute vec2 aField;varying float vF,vW;varying vec3 vB;' : 'attribute float aField;varying float vF;varying vec3 vB;', vert: wood ? 'vF=aField.x;vW=aField.y;vB=vWP;' : 'vF=aField;vB=vWP;',
      decl: W(`varying float vF;varying vec3 vB;float gRock;vec3 gRW,gRG;${ROCK_GLSL}`),
      color: W(`
      { vec2 p=vB.xz; float dist=length(vWP-cameraPosition), slope=1.-vWN.y;
        vec4 a=texture2D(tDetail,p*.19), b=texture2D(tDetail,p*.021+.3), c=texture2D(tDetail,p*.0019);
        vec3 grass=mix(vec3(.05,.095,.016),vec3(.17,.125,.05),smoothstep(.3,.75,c.g*.6+b.g*.4));
        grass=mix(grass,vec3(.07,.12,.022),smoothstep(.45,.8,b.a)*.6); grass=mix(grass,vec3(.23,.105,.05),smoothstep(.56,.72,b.g+(a.r-.5)*.15)*.75);
        vec2 fp=vec2(p.x*${FC.toFixed(5)}+p.y*${FS.toFixed(5)},-p.x*${FS.toFixed(5)}+p.y*${FC.toFixed(5)});
        vec2 fs=vec2(${FW}.,${FH}.), id=floor(fp/fs), fu=fract(fp/fs); vec4 r=texture2D(tRand,(id+.5)/64.);
        vec2 ed=min(fu,1.-fu)*fs; float e=min(ed.x,ed.y);
        float isF=step(.38,r.a)*max(vF,0.)*smoothstep(2.,4.,e+b.a*3.-1.5)*(1.-smoothstep(.008,.02,slope));
        vec3 crop=r.r<.3?vec3(.30,.225,.075):r.r<.5?vec3(.19,.085,.042):r.r<.82?vec3(.085,.185,.02):vec3(.14,.17,.04);
        float along=r.g<.5?fp.x:fp.y; float rows=sin(along*(r.r<.5&&r.r>.3?4.2:2.6)); crop*=1.+rows*.2*(1.-smoothstep(40.,170.,dist))-.35*(1.-smoothstep(.0,.35,abs(fract(along/21.)-.5)*21.-.5));
        grass=mix(grass,crop,isF);
        float rk=rockMask(slope,b.b); gRock=rk;
        // Stones: height, per-stone tint and slope from the displacement map, projected from three sides
        gRW=rockW(vWN); vec3 q=rockP(vB); vec4 ty=texture2D(tRock,q.xz),tx=texture2D(tRock,q.zy),tz=texture2D(tRock,q.xy); float fw=smoothstep(110.,650.,dist); vec3 q9=q/9.,q4=q/3.7+.37; ty=mix(ty,texture2D(tRock,q9.xz)*.5+texture2D(tRock,q4.xz)*.5,fw);tx=mix(tx,texture2D(tRock,q9.zy)*.5+texture2D(tRock,q4.zy)*.5,fw);tz=mix(tz,texture2D(tRock,q9.xy)*.5+texture2D(tRock,q4.xy)*.5,fw); vec4 st=ty*gRW.y+tx*gRW.x+tz*gRW.z;
        vec2 gy=(ty.ba-.5)*6.,gx=(tx.ba-.5)*6.,gz=(tz.ba-.5)*6.; gRG=mix(rockV(vB),1.5,fw)*vec3(gy.x*gRW.y+gz.x*gRW.z,gx.y*gRW.x+gz.y*gRW.z,gy.y*gRW.y+gx.x*gRW.x);
        vec3 rock=mix(vec3(.125,.09,.068),vec3(.29,.23,.175),st.g*.75+c.g*.35)*(.62+.6*a.g)*(.8+.4*b.g);
        rock=mix(rock,vec3(.075,.095,.035),smoothstep(.5,.72,b.a)*smoothstep(.55,.95,vWN.y)*.55); rock*=mix(mix(.22,.42,fw),1.1,smoothstep(.0,.5,st.r));
        vec3 col=mix(grass,rock,rk); col=mix(col,vec3(.21,.145,.1)*(.75+.5*b.a),smoothstep(.15,.7,-vF+(b.g-.5)*.5));
        col=mix(col,vec3(.2,.17,.12),(1.-smoothstep(.7,2.2,vWP.y+b.a))*(1.-rk));
        col=mix(col,vec3(.05,.085,.022)*(.6+b.a),smoothstep(60.,200.,vWP.y)*(1.-rk)*.8);
        float g=mix(a.r,.5,smoothstep(60.,220.,dist)); col*=.62+.76*g; col*=.8+.4*b.a;
        col*=1.-uWet*.35; diffuseColor.rgb=col; }`),
      rough: 'roughnessFactor=mix(1.,.72,uWet);',
      normal: `{ float dn=length(vWP-cameraPosition); vec4 q=texture2D(tNorm,vWP.xz*.19)-.5, q2=texture2D(tNorm,vWP.xz*.021)-.5; vec2 o=q.xy*.9*(1.-smoothstep(30.,150.,dn))+q2.zw*.5*(1.-.75*smoothstep(150.,900.,dn));
        normal=normalize(normal+mat3(viewMatrix)*vec3(o.x,0.,o.y)); vec3 rg=gRG-vWN*dot(gRG,vWN); normal=normalize(normal-mat3(viewMatrix)*rg*gRock*(1.-.35*smoothstep(1500.,5000.,dn))); }`,
    });
  }
}

// A level rectangular site beside the road (yard, fuel stop, side street).
export class Site {
  constructor(path, { s, side = -1, half, near = 4.6, depth, ...rest }) {
    const p = path.at(s, side * (near + depth / 2)); Object.assign(this, rest, { s, side, half, depth, x: p.x, z: p.z, y: p.y - .03, tx: p.tx, tz: p.tz, nx: -p.tz * side, nz: p.tx * side, hd: depth / 2 });
    this.yaw = Math.atan2(this.tx, this.tz);
  }
  local(x, z) { const dx = x - this.x, dz = z - this.z; return [dx * this.tx + dz * this.tz, dx * this.nx + dz * this.nz]; }
  world(a, b) { return [this.x + this.tx * a + this.nx * b, this.z + this.tz * a + this.nz * b]; } // a along the road, b away from it
  dist(x, z) { const [a, b] = this.local(x, z); return Math.hypot(Math.max(0, Math.abs(a) - this.half), Math.max(0, Math.abs(b) - this.hd)); }
}
