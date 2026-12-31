// Road surface with painted markings, bridge, parapets, signs, milestones and street furniture.
import * as THREE from 'three';
import { patchMaterial, tiered, follow, canvasTex, rng, clamp, smooth } from './util.js';
import { Batch, box, cyl, boxM } from './geom.js';
import { TUNNEL_GLSL, tunnelLit } from './tunnel.js';
export const HW = 5.3, LANE = 1.85; // paved half width, lane centre

export function asphaltMaterial() {
  return tiered(tunnelLit(patchMaterial(new THREE.MeshStandardMaterial({ roughness: .9, polygonOffset: true, polygonOffsetFactor: 0 }), {
    key: 'asphalt', vertDecl: 'attribute vec3 aR;varying vec3 vR;', vert: 'vR=aR;',
    decl: `varying vec3 vR;float gPud,gPaint,gOil,gTar;vec4 gW,gN2;uniform vec4 uSpots[8];uniform sampler2DArray tGA,tGN;float h1(float n){return fract(sin(mod(n,911.)*12.9898)*43758.5453);}float n1(float x){float i=floor(x),f=x-i;f=f*f*(3.-2.*f);return mix(h1(i),h1(i+1.),f);}
      // A thin line of half width w at distance d, softened to the size of a pixel
      float line(float d,float w,float px){return smoothstep(w+px,w*.35,d)*min(1.,w*1.6/px);}
      uniform sampler2D tRough,tRefl;uniform mat4 uReflM;uniform vec4 uPlane;uniform float uReflOn;float band(float x,float c,float w){float f=fwidth(x)+.0005;return smoothstep(w+f,w-f,abs(x-c));}${TUNNEL_GLSL}`,
    color: `tunnel(vWP); { vec2 p=vWP.xz,dx=dFdx(p),dy=dFdy(p); vec4 a=texture2D(tDetail,p*.45),b=texture2D(tDetail,p*.037),c=texture2D(tDetail,p*.006+.4); float dist=length(vWP-cameraPosition),px=dist*.0011;
      bool road=vR.x<50.,yard=vR.x>500.; float x=vR.x,s=vR.y; gN2=vec4(0.); gOil=0.;
      vec4 A=textureGrad(tGA,vec3(p/1.15,8.),dx/1.15,dy/1.15);
      #if DETAIL > 0
      vec4 N=textureGrad(tGN,vec3(p/1.15,8.),dx/1.15,dy/1.15);
      #else
      vec4 N=vec4(.5,.5,.9,1.);
      #endif
      float ag=A.a;
      // Stretches laid in different years, with the seams of the paver between them
      float yr=road?h1(floor(s/173.)+floor(x*.27+.5)*7.):.5; vec3 col=A.rgb*mix(.80,1.22,yr)*mix(.84,1.16,b.g*.6+c.g*.4); col=mix(col,col*vec3(1.08,1.0,.91),c.a*.7);
      float cr=0.,tar=0.,pt=0.,loose=0.; gPaint=0.;
      if(road){
        // Repairs: squares of newer asphalt with a tar rim
        float pc=floor(s/19.),r1=h1(pc+3.),r2=h1(pc+17.),r3=h1(pc+41.); if(r1<.34){ vec2 q=vec2(x-(r2*6.-3.),fract(s/19.)*19.-(4.+r3*10.)),hw=vec2(.55+r3*.95,.6+r2*2.4),e=hw-abs(q)-(n1(s*3.+r1*9.)-.5)*.05; float in1=min(e.x,e.y); pt=smoothstep(-.01-px,.01+px,in1); col=mix(col,A.rgb*mix(.55,.86,r2),pt); tar=max(tar,smoothstep(.05+px,.015,abs(in1))*.8*min(1.,.05/px)); }
        float w=exp(-pow((abs(abs(x)-1.85)-.95)/.42,2.)); col*=1.-.24*w; col=mix(col,col*1.34+.006,w*.55*smoothstep(.35,.65,b.a)); ag=mix(ag,.55,w*.35);
        float mid=exp(-pow((abs(x)-1.85)/.36,2.)); col*=1.-.20*mid*smoothstep(.3,.7,b.g+a.g*.2-.1);
        #if DETAIL > 0
        if(dist<170.&&pt<.9){
          // Long cracks at the joints of the lanes and beside the wheel tracks, across the road, and a net of small ones where the base is weak
          float ln=(n1(s*.31)-.5)*.34+(n1(s*2.3+7.)-.5)*.10+(n1(s*11.)-.5)*.03, k0=smoothstep(.45,.62,n1(s*.043+3.)),k1=smoothstep(.52,.68,n1(s*.057+19.)),k2=smoothstep(.55,.70,n1(s*.049+47.));
          float d0=abs(x-.16-ln),d1=abs(x-2.86-ln*1.3),d2=abs(x+2.70+ln*1.2); cr=max(cr,max(max(line(d0,.006+.006*n1(s*5.),px)*k0,line(d1,.007,px)*k1),line(d2,.006,px)*k2));
          float ts=s/11.,ti=floor(ts); for(int i=0;i<2;i++){ float id=ti+float(i),h=h1(id+71.); if(h<.62){ float sc=(id+.15+h)*11.-5.,wx=(n1(x*1.1+id*5.)-.5)*.75+(n1(x*5.+id)-.5)*.16,d=abs(s-sc-wx),half0=mix(1.5,5.2,h1(id+5.)),on=smoothstep(half0,half0-.6,abs(x-(h1(id+9.)-.5)*4.)); float g=line(d,.007,px)*on; if(h>.40)tar=max(tar,line(d,.035,px)*on*.9); else cr=max(cr,g); } }
          float weak=smoothstep(.60,.72,texture2D(tDetail,vec2(s*.013+x*.02,x*.03+.4)).g)*w; if(weak>.02&&dist<70.){ vec2 g=vec2(x,s)*4.2+(a.gb-.5)*.7,ci=floor(g); float m1=9.,m2=9.; for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){ vec2 o=vec2(i,j),q=texture2D(tRand,(ci+o+.5)/64.).rg; float l=length(o+q-fract(g)); if(l<m1){m2=m1;m1=l;}else m2=min(m2,l); } cr=max(cr,line((m2-m1)*.12,.007,px)*weak); col*=1.-.12*weak; }
        }
        #else
        cr=line(abs(x-.16-(n1(s*.31)-.5)*.34-(n1(s*2.3+7.)-.5)*.10),.009,px)*smoothstep(.45,.62,n1(s*.043+3.));
        #endif
        float dash=vR.z>.5?1.:step(fract(s/9.),.36); float wear=.45+.55*smoothstep(.32,.6,b.a+a.r*.3-.05);
        float m=band(abs(x),3.75,.07)+(vR.z>.5?band(abs(x),.13,.055):band(x,0.,.075)*dash); wear*=mix(1.,smoothstep(.16,.62,ag+b.a*.25)*.95+.05,.8*smoothstep(70.,10.,dist))*(1.-w*.45); gPaint=clamp(m,0.,1.)*wear*(1.-pt*.8)*(1.-cr);
        // The edge breaks off into gravel; red dust creeps in from the side
        float ed=smoothstep(4.15,5.2,abs(x)+(b.a-.5)*1.5+(a.g-.5)*.4); if(ed>.01){ vec4 G=textureGrad(tGA,vec3(p/1.5,4.),dx/1.5,dy/1.5),D=textureGrad(tGA,vec3(p/3.7,2.),dx/3.7,dy/3.7),GN=N;
          #if DETAIL > 0
          GN=textureGrad(tGN,vec3(p/1.5,4.),dx/1.5,dy/1.5);
          #endif
 vec3 so=mix(G.rgb*vec3(1.02,.90,.78),D.rgb*vec3(.80,.86,.92),smoothstep(.35,.65,b.g*.7+c.a*.3)); loose=smoothstep(.50,.60,ed+(G.a-ag)*.22); col=mix(col,so,max(loose,ed*.42*smoothstep(.2,.8,1.-ag+b.a*.4))); col*=1.-.45*smoothstep(.12,0.,abs(ed+(G.a-ag)*.22-.52))*smoothstep(60.,20.,dist); N=mix(N,GN,loose); cr*=1.-loose; tar*=1.-loose; gPaint*=1.-loose; } }
      else if(yard&&vR.z>.5){ // Concrete slabs of a goods yard: joints, cracks, tyre marks
        vec4 K=textureGrad(tGA,vec3(p/3.1,6.),dx/3.1,dy/3.1),KN=N; vec2 q=vec2(x-1000.,s),cl=floor(q/4.5),f=abs(fract(q/4.5)-.5)*4.5; float j=2.25-max(f.x,f.y),h=h1(cl.x*3.7+cl.y*11.3+90.); col=K.rgb*mix(.80,1.06,h)*vec3(.94,.92,.88)*mix(.86,1.08,b.g); N=KN; ag=K.a;
        col*=1.-.72*line(j,.012,px);
        #if DETAIL > 0
        N=textureGrad(tGN,vec3(p/3.1,6.),dx/3.1,dy/3.1);
        #endif
        col=mix(col,vec3(.10,.065,.04),smoothstep(.16,.02,j)*.35*b.a); if(h>.72&&dist<90.){ vec2 u=fract(q/4.5)-.5; float an=h*40.,d=abs(u.x*cos(an)+u.y*sin(an)+(n1((u.x-u.y)*7.+h*30.)-.5)*.16)*4.5; cr=line(d,.006,px); }
        float tm=0.; for(int i=0;i<3;i++){ float fi=float(i),y0=-8.+fi*9.+sin(q.y*.045+fi*2.)*5.; tm=max(tm,smoothstep(.2,.1,abs(abs(q.x-y0)-1.02))*smoothstep(.42,.7,n1(q.y*.12+fi*13.)+b.a*.25)); } col*=1.-.34*tm; }
      else { col=mix(col*1.1,vec3(.17,.125,.09),smoothstep(.55,.8,b.g+(a.r-.5)*.25)*.4); if(dist<80.){ float d=abs(texture2D(tDetail,p*.021).g-.5)*3.+(a.a-.5)*.05; cr=line(abs(d),.012,px)*smoothstep(.45,.6,b.a); } }
      // Oil where trucks stand: drips in the middle, larger pools by the parking places
      for(int i=0;i<8;i++){ vec4 o=uSpots[i]; if(o.w<=0.)continue; float l=distance(p,o.xy); if(l<o.w)gOil=max(gOil,(1.-l/o.w)); } if(gOil>0.||yard){ float k=yard?.55:gOil; vec4 o1=texture2D(tDetail,p*.23+.2),o2=texture2D(tDetail,p*.09+.6); gOil=smoothstep(.66,.80,o1.g*.7+o2.g*.45-.22+k*.16+(a.r-.5)*.06)*k*1.5; gOil=min(gOil,.8); }
      col*=1.-.62*cr*min(1.,1.2); col=mix(col,vec3(.018),tar*.85); col*=mix(1.,.55+.75*smoothstep(0.,.75,ag),smoothstep(45.,8.,dist)*.55*(1.-loose)); col=mix(col,vec3(.62,.6,.54)*(.8+.3*a.r)*(.82+.3*ag),gPaint*.85); col=mix(col,vec3(.016,.015,.014),gOil*.78); gTar=max(tar,gOil); gN2=N;
      gW=texture2D(tRough,p*.043); float rut=road?exp(-pow((abs(abs(x)-1.85)-.95)/.45,2.)):0.; gPud=smoothstep(.33,.55,(gW.g+rut*(.16+uPool*.3))*mix(.45,1.05,gWet))*smoothstep(.25,.8,gWet)*(1.-loose*.5); col*=1.-gWet*.5; col*=1.-gPud*.35; diffuseColor.rgb=col; }`,
    rough: '{ float wr=clamp(gW.r+(texture2D(tDetail,vWP.xz*.45).r-.5)*.25,.08,.8); roughnessFactor=mix(mix(mix(.84,.98,gN2.z),.5,gPaint*.3),wr,smoothstep(0.,.7,gWet)); roughnessFactor=mix(roughnessFactor,.34,gTar*.8*(1.-gWet)); roughnessFactor=mix(roughnessFactor,.035,gPud); }', light: 'material.specularColor*=mix(.62,1.,max(gWet,gTar));',
    normal: `{ float dn=length(vWP-cameraPosition); vec2 o=(gN2.xy*2.-1.)*.95*(1.-smoothstep(18.,85.,dn))*(1.-gPud)*(1.-gTar*.7);
      if(uRain>.1&&gTun<.5){ vec2 cp=vWP.xz*3.5,id=floor(cp); vec4 r=texture2D(tRand,(id+.5)/64.); float t=fract(uTime*1.4+r.x); vec2 dd=fract(cp)-.5-(r.yz-.5)*.5; float l=length(dd); o+=normalize(dd+.001)*sin((l-t*.45)*48.)*smoothstep(.09,.0,abs(l-t*.45))*(1.-t)*uRain*.55*(1.-smoothstep(8.,30.,dn)); }
      normal=normalize(normal+mat3(viewMatrix)*vec3(o.x,0.,o.y)); }`,
    post: `if(uReflOn>.5&&gWet>.02){ float nv=clamp(dot(normal,normalize(vViewPosition)),0.,1.),off=abs(dot(vec4(vWP,1.),uPlane)),near=1.-smoothstep(.25,1.1,off);
      if(near>.01){ vec4 rp=uReflM*vec4(vWP,1.); vec2 ru=rp.xy/rp.w; vec3 wn=inverseTransformDirection(normal,viewMatrix); ru+=(wn.xz-vWN.xz)*.05; float ro=roughnessFactor,lod=ro*6.; vec3 rf=vec3(0.); float ws=0.;
        for(int i=-2;i<=2;i++){ float k=1.-abs(float(i))*.28; rf+=min(textureLod(tRefl,clamp(ru+vec2(0.,float(i)*ro*.05),.002,.998),lod).rgb,vec3(14.))*k; ws+=k; } rf/=ws;
        float f=mix(.12,.36,gPud)+.62*pow(1.-nv,4.); f*=mix(1.-ro*.95,1.,gPud)*smoothstep(0.,.6,gWet)*(1.-gPaint*.4); outgoingLight=mix(outgoingLight,rf,clamp(f,0.,.92)*near); } }`,
  })));
}

export const signTex = (w, h, draw) => new THREE.MeshStandardMaterial({ map: canvasTex(w, h, draw, { repeat: false }), roughness: .5, side: 2 });
export const std = (color, roughness = .8, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });

// Yard slabs know their own axes, so that joints run along the walls. concrete: slabs, else plain asphalt
export function slabCoords(g, concrete) { const p = g.attributes.position, a = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) { a[i * 3] = 1000 + p.getX(i); a[i * 3 + 1] = p.getZ(i); a[i * 3 + 2] = concrete ? 1 : 0; } g.setAttribute('aR', new THREE.Float32BufferAttribute(a, 3)); }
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
    const P = this.path, mat = asphaltMaterial(), cols = [-HW - 1.15, -HW, -3.75, -1.85, 0, 1.85, 3.75, HW, HW + 1.15], step = 4, segs = Math.floor(P.length / 200);
    for (let q = 0; q < segs; q++) {
      const s0 = P.length * q / segs, n = Math.ceil(P.length / segs / step), pos = [], ar = [], idx = [];
      for (let i = 0; i <= n; i++) { const s = s0 + P.length / segs * i / n, so = this.solidLine(s) ? 1 : 0; cols.forEach((c, j) => { const p = P.at(s, c), e = j === 0 || j === cols.length - 1; pos.push(p.x, p.y - Math.abs(c) * .012 - (e ? .9 : 0), p.z); ar.push(c, s, so); }); if (i < n) for (let j = 0; j < cols.length - 1; j++) { const a = i * cols.length + j, b = a + cols.length; idx.push(a, a + 1, b, a + 1, b + 1, b); } }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aR', new THREE.Float32BufferAttribute(ar, 3)); g.setIndex(idx); g.computeVertexNormals();
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true; group.add(m); (this.surface ??= []).push(m);
    }
    const flat = mat.clone(); flat.onBeforeCompile = mat.onBeforeCompile; flat.customProgramCacheKey = mat.customProgramCacheKey; flat.polygonOffsetFactor = 1; flat.polygonOffsetUnits = 2; follow(flat);
    for (const s of this.sites) { const g = new THREE.BoxGeometry(s.depth, .8, s.half * 2, Math.ceil(s.depth / 10), 1, Math.ceil(s.half / 5)); slabCoords(g, !s.fuel && !s.lane); const m = new THREE.Mesh(g, flat); m.position.set(s.x, s.y - .4, s.z); m.rotation.y = s.yaw; m.receiveShadow = true; group.add(m); this.surface.push(m); }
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
