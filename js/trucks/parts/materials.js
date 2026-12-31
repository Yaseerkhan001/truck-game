// Physically based vehicle materials. Surface detail is projected in part space, so no unwrapping is needed and every part keeps real-world grain size.
import * as THREE from 'three';
import { U, noise, fbm, rng, clamp, canvasTex } from '../../util.js';

// Height function -> tiling texture: rg normal, b height, a roughness variation
function surf(n, h, k = 2, ro) {
  const H = new Float32Array(n * n), d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) H[y * n + x] = h(x / n, y / n, x, y);
  const at = (x, y) => H[((y + n) % n) * n + (x + n) % n]; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const i = (y * n + x) * 4, v = at(x, y); d[i] = clamp(128 + (at(x - 1, y) - at(x + 1, y)) * 127 * k, 0, 255); d[i + 1] = clamp(128 + (at(x, y - 1) - at(x, y + 1)) * 127 * k, 0, 255); d[i + 2] = clamp(v * 255, 0, 255); d[i + 3] = clamp((ro ? ro(x / n, y / n, v) : v) * 255, 0, 255); }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
function cells(n, seed) { // distance to nearest and second-nearest point, tiling
  const r = rng(seed), P = Array.from({ length: n * n }, () => [r(), r()]); return (u, v) => { const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y); let a = 9, b = 9; for (let q = -1; q < 2; q++) for (let p = -1; p < 2; p++) { const c = P[((j + q + n) % n) * n + (i + p + n) % n], d = Math.hypot(i + p + c[0] - x, j + q + c[1] - y); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return [a, b]; };
}
let T; export function surfaces() {
  if (T) return T; const c1 = cells(26, 5), c2 = cells(44, 9), r = rng(21);
  return T = {
    leather: surf(256, (u, v) => { const [a, b] = c1(u, v); return clamp((b - a) * 2.2, 0, 1) * .6 + .25 + noise(u * 40, v * 40, 40) * .06; }, 1.6),
    grain: surf(256, (u, v) => { const [a, b] = c2(u, v); return .4 + clamp((b - a) * 1.6, 0, 1) * .35 + fbm(u * 60, v * 60, 2, 60) * .1; }, 1.3),
    weave: surf(256, (u, v) => { const x = u * 32, y = v * 32, o = (Math.floor(x) + Math.floor(y)) & 1, a = Math.sin((x % 1) * Math.PI), b = Math.sin((y % 1) * Math.PI); return .2 + (o ? a * (.6 + .4 * b) : b * (.6 + .4 * a)) * .6 + (r() - .5) * .12; }, 1.5),
    brushed: surf(256, (u, v, x, y) => .5 + noise(u * 3, v * 128, 128) * .16 + noise(u * 9 + 3, v * 250, 250) * .16, 1),
    cast: surf(256, (u, v) => .5 + fbm(u * 44, v * 44, 3, 44) * .55, 1.3),
    checker: surf(256, (u, v) => { const x = u * 4, y = v * 4, i = Math.floor(x), j = Math.floor(y), s = (i + j) & 1 ? 1 : -1, a = (x % 1 - .5), b = (y % 1 - .5), p = (a + s * b) * .707, q = (a - s * b) * .707; return .2 + .6 * clamp((1 - Math.hypot(p / .42, q / .13)) * 3, 0, 1); }, 2.4),
  };
}
const SCALE = { leather: 7, grain: 9, weave: 14, brushed: 3.5, cast: 5, checker: 9 };

// Values shared by all parts of one truck.
export const rigUniforms = () => ({ uDirt: { value: .09 }, uHurt: { value: new THREE.Vector4() }, uLampOut: { value: new THREE.Vector2(1, 1) }, uCrack: { value: 0 }, uCabin: { value: 0 }, uDash: { value: 0 }, uAmb: { value: new THREE.Color(.75, .88, 1) }, uUp: { value: new THREE.Vector3(0, 1, 0) }, uSag: { value: .493 }, uDz: { value: 0 }, uCab: { value: new THREE.Matrix4() } });

const FN = `
vec3 h33(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.103,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xxy+q.yzz)*q.zyx);}
struct Pj{vec2 uv,dx,dy;vec3 a,b;};
Pj proj(){vec3 n=abs(vLN);vec3 dx=dFdx(vLP),dy=dFdy(vLP);Pj o;if(n.y>=max(n.x,n.z)){o.uv=vLP.xz;o.dx=dx.xz;o.dy=dy.xz;o.a=vec3(1.,0.,0.);o.b=vec3(0.,0.,1.);}else if(n.x>=n.z){o.uv=vLP.zy;o.dx=dx.zy;o.dy=dy.zy;o.a=vec3(0.,0.,1.);o.b=vec3(0.,1.,0.);}else{o.uv=vLP.xy;o.dx=dx.xy;o.dy=dy.xy;o.a=vec3(1.,0.,0.);o.b=vec3(0.,1.,0.);}return o;}
vec3 bead(vec2 uv,float s,float cover,out float on){vec2 p=uv*s,id=floor(p);vec3 r=h33(id);vec2 f=fract(p)-.5-(r.xy-.5)*.5;float rad=.16+.24*r.x;f.y*=.86;float d=length(f)/rad;on=step(r.z,cover)*smoothstep(1.,.75,d);return vec3(f/rad*on,d);}
`;
// f: feature letters. S surface texture, E exterior grime and rain, I cabin occlusion and lamps, F metallic flake, T tyre contact patch, G glass, C chassis occlusion, W spins
export function pbr(R, f, o = {}) {
  const { surface, nrm = .5, rv = .25, scale, flop, ao = 1, tint, ...p } = o; if (surface) f += 'S';
  const phys = f.includes('F') || f.includes('G') || p.clearcoat || p.sheen, m = new (phys ? THREE.MeshPhysicalMaterial : THREE.MeshStandardMaterial)({ roughness: .5, metalness: 0, ...p });
  const own = { tSurf: { value: surface ? surfaces()[surface] : null }, uSurf: { value: new THREE.Vector3(scale ?? SCALE[surface] ?? 1, nrm, rv) }, uFlop: { value: new THREE.Color(flop ?? 0x000000) }, uAO: { value: ao } }; if (f.includes('F')) Object.assign(own, { uPc2: { value: new THREE.Color(0xffffff) }, uPd: { value: new THREE.Vector2(0, 1) } }); m.userData.own = own; const has = k => f.includes(k);
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, own, R, { uRain: U.uRain, uWet: U.uWet, uNight: U.uNight, tDetail: U.tDetail, tNorm: U.tNorm, uTime: U.uTime });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLP,vLN;varying float vWY;uniform vec3 uUp;uniform float uSag;' + (has('I') ? 'uniform mat4 uCab;varying vec3 vCP,vCN;' : '')).replace('#include <begin_vertex>', '#include <begin_vertex>\nvLP=position;vLN=objectNormal;').replace('#include <project_vertex>', has('T') ? `vec4 wq=modelMatrix*vec4(transformed,1.);vec3 hub=modelMatrix[3].xyz,ax=normalize(modelMatrix[0].xyz);float hh=dot(wq.xyz-hub,uUp);float sq=smoothstep(-.34,-.5,hh)*smoothstep(.3,.42,length(position.yz))*(1.-smoothstep(.485,.5,length(position.yz)));wq.xyz+=ax*sign(position.x)*sq*smoothstep(.09,.15,abs(position.x))*.013;float lim=-uSag;if(hh<lim)wq.xyz+=uUp*(lim-hh);vec4 mvPosition=viewMatrix*wq;gl_Position=projectionMatrix*mvPosition;vWY=hh;` : '#include <project_vertex>\nvWY=(modelMatrix*vec4(transformed,1.)).y;' + (has('I') ? 'mat4 cm=uCab*modelMatrix;vCP=(cm*vec4(transformed,1.)).xyz;vCN=mat3(cm)*objectNormal;' : ''));
    let F = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vLP,vLN;varying float vWY;uniform mat3 normalMatrix;uniform sampler2D tSurf,tDetail,tNorm;uniform vec3 uSurf,uFlop;uniform float uDirt,uCabin,uDash,uRain,uWet,uNight,uAO,uTime,uDz;${has('F') ? 'uniform vec3 uPc2;uniform vec2 uPd;uniform vec4 uHurt;' : ''}float gDust=0.,gH=0.;vec4 gS=vec4(.5);${has('I') ? 'varying vec3 vCP,vCN;uniform vec3 uAmb;' : ''}\n${FN}`);
    let map = '\nPj pj=proj();vec3 bN=vec3(0.);float bOn=0.;', rough = '', nor = '', phy = '', aom = '', post = '';
    // Second colour of the paint. uPd: pattern, amount of flake
    if (has('F')) map += `{float pw=fwidth(vLP.y)+.0015,pz=vLP.z+dot(vLN,vec3(0.))*0.,ds=0.;int pt=int(uPd.x+.5);
#define BD(a,b) (smoothstep(a-pw,a+pw,vLP.y)*(1.-smoothstep(b-pw,b+pw,vLP.y)))
if(pt==1)ds=1.-smoothstep(1.52-pw,1.52+pw,vLP.y);else if(pt==2)ds=BD(1.80,1.90)+BD(1.60,1.765);else if(pt==3){float c=1.05+.95*smoothstep(5.4,2.9,pz)*smoothstep(5.4,2.9,pz)+.35*(5.2-min(pz,5.2));ds=1.-smoothstep(c-pw,c+pw,vLP.y);ds=max(ds,smoothstep(c+.05-pw,c+.05+pw,vLP.y)*(1.-smoothstep(c+.10-pw,c+.10+pw,vLP.y)));}else if(pt==4)ds=BD(1.32,1.42)+BD(1.46,1.56)+BD(1.60,1.70);diffuseColor.rgb=mix(diffuseColor.rgb,uPc2,clamp(ds,0.,1.));}`;
    if (has('S')) { map += `gS=textureGrad(tSurf,pj.uv*uSurf.x,pj.dx*uSurf.x,pj.dy*uSurf.x);diffuseColor.rgb*=mix(1.,.72+.56*gS.b,${(o.tint ?? .5).toFixed(2)});`; rough += 'roughnessFactor=clamp(roughnessFactor*(1.+(gS.a-.5)*uSurf.z*2.),.03,1.);'; nor += 'normal=normalize(normal+faceDirection*normalMatrix*((pj.a*(gS.x-.502)+pj.b*(gS.y-.502))*2.*uSurf.y));'; }
    if (has('E')) {
      const low = has('W') ? 'smoothstep(.15,.5,length(vLP.yz))*.75' : 'smoothstep(1.7,.25,vLP.y)';
      map += `vec4 gN=textureGrad(tDetail,pj.uv*.9,pj.dx*.9,pj.dy*.9),gM=textureGrad(tDetail,pj.uv*4.3,pj.dx*4.3,pj.dy*4.3);float lo=${low};gDust=clamp(uDirt*(lo*lo*1.9*(.35+1.1*gN.g)+.12*max(0.,vLN.y)+.05)+uDirt*lo*smoothstep(.56,.74,gN.g*.5+gM.a*.5)*.6,0.,.92)*(1.-.35*uWet);float spk=smoothstep(.70,.82,gM.r)*lo*uDirt*1.4;gDust=clamp(gDust+spk,0.,.95);vec3 dustC=mix(vec3(.30,.245,.18),vec3(.085,.065,.048),uWet);diffuseColor.rgb=mix(diffuseColor.rgb,dustC,gDust);`;
      rough += 'roughnessFactor=mix(roughnessFactor,.88-.45*uWet,gDust);'; if (!has('G')) F = F.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-gDust;');
      nor += `if(uRain>.02||uWet>.3){float lod=max(length(pj.dx),length(pj.dy))*55.;if(lod<.9){float on1,on2;vec3 b1=bead(pj.uv,55.,.75*max(uRain,uWet*.7),on1),b2=bead(pj.uv+3.7,115.,.6*max(uRain,uWet*.7),on2);bOn=max(on1,on2*.8)*smoothstep(.9,.4,lod);bN=(pj.a*(b1.x+b2.x*.7)+pj.b*(b1.y+b2.y*.7))*smoothstep(.9,.4,lod);normal=normalize(normal+faceDirection*normalMatrix*bN*.35);}}`;
    }
    if (has('F')) { map += `{float fz=smoothstep(4.1,5.0,vLP.z),sx=smoothstep(.55,.95,abs(vLP.x)),lx=step(0.,vLP.x);float dm=max(fz*mix(uHurt.y,uHurt.x,smoothstep(-.7,.7,vLP.x)),(1.-fz*.6)*sx*mix(uHurt.w,uHurt.z,lx))*smoothstep(2.6,1.2,vLP.y);gH=dm;if(dm>.01){vec4 a1=textureGrad(tDetail,pj.uv*vec2(.22,2.6),pj.dx*vec2(.22,2.6),pj.dy*vec2(.22,2.6)),a2=textureGrad(tDetail,pj.uv*.55,pj.dx*.55,pj.dy*.55);float sc=smoothstep(.80-.33*dm,.86-.33*dm,a1.g*.7+a2.r*.45),pr=smoothstep(.86-.36*dm,.90-.36*dm,a2.g*.6+a1.r*.4);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.41,.39),sc*.85);diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.16,.13,.11),pr*sc);gDust=max(gDust,sc*.8);}}`; nor += `if(gH>.02){float bx=sin(vLP.z*7.+vLP.y*3.)*sin(vLP.y*9.-vLP.x*4.)+.6*sin(vLP.x*13.+vLP.y*5.);normal=normalize(normal+faceDirection*normalMatrix*(pj.a*bx+pj.b*cos(vLP.x*8.+vLP.z*9.))*.16*gH);}`; nor += `{float nv=clamp(dot(normal,normalize(vViewPosition)),0.,1.);diffuseColor.rgb=mix(uFlop,diffuseColor.rgb,mix(1.,smoothstep(.05,.95,nv),1.-gDust));float ld=max(length(pj.dx),length(pj.dy))*900.;if(ld<2.5){vec3 fk=h33(floor(pj.uv*900.))-.5;normal=normalize(normal+fk*.22*uPd.y*smoothstep(2.5,.6,ld)*(1.-gDust));}}`; phy += 'material.clearcoat*=1.-gDust*.9;material.clearcoatRoughness=clamp(material.clearcoatRoughness+gDust*.5+.03*smoothstep(.62,.9,gM.r),.02,1.);'; }
    if (has('I')) {
      const L = 'vec3 q=vCP;float wn=smoothstep(3.0,4.7,q.z)*.75+.25;float hh=smoothstep(1.35,2.35,q.y);float occ=mix(.42,1.,hh)*mix(.68,1.,wn)*mix(1.,.8,smoothstep(2.9,3.35,q.y));occ*=.86+.14*clamp(vCN.y*.5+vCN.z*.4+.5,0.,1.);occ=min(occ*uAO*1.75,1.35);';
      aom = `{${L}reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=occ;\n#ifdef USE_CLEARCOAT\nclearcoatSpecularIndirect*=occ;\n#endif\nvec3 lp=vec3(0.,3.12,3.9)-q,l=normalize(lp);float d2=dot(lp,lp);reflectedLight.indirectDiffuse+=diffuseColor.rgb*vec3(1.,.86,.66)*uCabin*(.10+.55*max(0.,dot(vCN,l)))/(1.+d2*.9);vec3 dp=vec3(-.6,2.22,4.6)-q;reflectedLight.indirectDiffuse+=diffuseColor.rgb*uAmb*uDash*.05*max(0.,dot(vCN,normalize(dp))*.6+.4)/(.12+dot(dp,dp)*3.);}`;
    }
    if (has('C')) aom = '{float ex=smoothstep(.35,1.05,abs(vLP.x)),uc=smoothstep(2.4+uDz,3.1+uDz,vLP.z);float occ=mix(.55+.45*max(vLN.y,0.),1.,ex)*mix(1.,.35+.4*ex,uc)*(.7+.3*smoothstep(-1.,.3,vLN.y));reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=occ;}';
    if (has('E') && !has('C') && !has('W')) aom = '{float occ=(.62+.38*smoothstep(-1.,.2,vLN.y))*mix(.55,1.,smoothstep(.2,.9,vLP.y));reflectedLight.indirectDiffuse*=occ;reflectedLight.indirectSpecular*=occ;}';
    if (has('G')) post = 'float sp=max(max(outgoingLight.r,outgoingLight.g),outgoingLight.b);float ga=clamp(opacity+gDust*.5+sp*.9,0.,1.);diffuseColor.a=ga;outgoingLight/=max(ga,.05);';
    F = F.replace('#include <map_fragment>', '#include <map_fragment>' + map).replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + rough).replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + nor).replace('#include <clearcoat_normal_fragment_maps>', '#include <clearcoat_normal_fragment_maps>\n' + (has('E') ? '#ifdef USE_CLEARCOAT\nclearcoatNormal=normalize(clearcoatNormal+faceDirection*normalMatrix*bN*.8);\n#endif\n' : '')).replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n' + phy).replace('#include <aomap_fragment>', '#include <aomap_fragment>\n' + aom).replace('#include <opaque_fragment>', post + '\n#include <opaque_fragment>');
    s.fragmentShader = F;
  };
  m.customProgramCacheKey = () => 'veh-' + f + (o.tint ?? .5); return m;
}

export const PAINTS = {
  kaveri: { name: 'Kaveri blue', color: 0x0d4a9c, flop: 0x08275a, metal: .45 }, silver: { name: 'Monsoon silver', color: 0x9aa3a8, flop: 0x3c4348, metal: .8 }, crimson: { name: 'Sindoor red', color: 0x9c0d12, flop: 0x2c0206, metal: .5 },
  pearl: { name: 'Pearl white', color: 0xe4e2da, flop: 0xa9b0ba, metal: .06 }, night: { name: 'Midnight black', color: 0x0c0e12, flop: 0x030407, metal: .5 }, saffron: { name: 'Saffron', color: 0xd25a06, flop: 0x5e1a02, metal: .4 }, green: { name: 'Nilgiri green', color: 0x0c4a36, flop: 0x031610, metal: .6 },
};
export const TRIMS = {
  tan: { name: 'Tan leather', seat: 0x6e3f22, soft: 0x2b2927, low: 0x8a7a66, head: 0xb9ae9d, thread: 0xe0b27c }, black: { name: 'Black leather', seat: 0x17171a, soft: 0x1f1f22, low: 0x3a3a3d, head: 0x8b8b8c, thread: 0xb01c1c }, cream: { name: 'Cream leather', seat: 0xb8a88c, soft: 0x31261f, low: 0x9c8d77, head: 0xc6bdae, thread: 0x5e3d22 },
};

export function truckMaterials(opt) {
  const R = rigUniforms(), P = PAINTS[opt.paint] ?? PAINTS.kaveri, I = TRIMS[opt.interior] ?? TRIMS.tan, x = (f, o) => pbr(R, f, o);
  const m = {
    R, paint: x('EF', { color: P.color, flop: P.flop, metalness: P.metal, roughness: .36, clearcoat: 1, clearcoatRoughness: .03, envMapIntensity: 1.1 }),
    chrome: x('E', { color: 0xdfe2e4, metalness: 1, roughness: .06 }), alu: x('E', { color: 0xc4c7ca, metalness: 1, roughness: .3, surface: 'brushed', nrm: .16, rv: .35, tint: .2 }), steel: x('EC', { color: 0x8d9093, metalness: .9, roughness: .42, surface: 'cast', nrm: .25 }),
    frame: x('EC', { color: 0x1c1d20, metalness: .25, roughness: .55, surface: 'cast', nrm: .18 }), cast: x('EC', { color: 0x2a2b2d, metalness: .5, roughness: .68, surface: 'cast', nrm: .9 }), check: x('EC', { color: 0xb4b7b9, metalness: 1, roughness: .38, surface: 'checker', nrm: .9, tint: .25 }),
    plastic: x('E', { color: 0x17181a, roughness: .62, surface: 'grain', nrm: .5 }), gloss: x('E', { color: 0x08090a, roughness: .12, clearcoat: 1, clearcoatRoughness: .05 }), rubber: x('E', { color: 0x101011, roughness: .85, surface: 'cast', nrm: .3 }), hole: new THREE.MeshStandardMaterial({ color: 0x030304, roughness: 1, envMapIntensity: .1 }),
    grease: x('C', { color: 0x1a140c, roughness: .22, metalness: .5 }), red: x('EC', { color: 0xa01010, roughness: .4 }), yellow: x('EC', { color: 0xd9a10c, roughness: .4 }), black: x('EC', { color: 0x0d0d0e, roughness: .45 }), green: x('EC', { color: 0x1c5a34, roughness: .5 }), blue: x('EC', { color: 0x1450a8, roughness: .4 }),
    glass: x('EG', { color: 0x050807, roughness: .02, metalness: 0, opacity: .16, transparent: true, depthWrite: false, envMapIntensity: 1.25, ior: 1.52 }), dark: x('EG', { color: 0x020303, roughness: .03, opacity: .7, transparent: true, depthWrite: false }), frit: x('E', { color: 0x050505, roughness: .1, side: 2 }),
    lampIn: new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: .32, metalness: .3 }), trimC: new THREE.MeshStandardMaterial({ color: 0xe0e4e8, metalness: 1, roughness: .1, side: 2 }), lens: x('EG', { color: 0x0a0b0c, roughness: .02, opacity: .05, transparent: true, depthWrite: false, envMapIntensity: 1.2 }), reflector: new THREE.MeshStandardMaterial({ color: 0xd8dcdf, metalness: 1, roughness: .12 }), projector: new THREE.MeshPhysicalMaterial({ color: 0x1b242c, metalness: .1, roughness: .02, clearcoat: 1, clearcoatRoughness: 0, envMapIntensity: 1.6 }),
    // interior
    seat: x('I', { color: I.seat, roughness: .5, surface: 'leather', nrm: .55, tint: .35 }), soft: x('I', { color: I.soft, roughness: .66, surface: 'grain', nrm: .7 }), low: x('I', { color: I.low, roughness: .7, surface: 'grain', nrm: .5, tint: .3 }), head: x('I', { color: I.head, roughness: .95, surface: 'weave', nrm: .4, tint: .3, sheen: .4 }), carpet: x('I', { color: 0x1a1a1c, roughness: 1, surface: 'weave', nrm: 1 }), cloth: x('I', { color: 0x24364e, roughness: 1, surface: 'weave', nrm: .8, sheen: .5 }), sheet: x('I', { color: 0xc9c4b8, roughness: 1, surface: 'weave', nrm: .5, sheen: .5 }),
    thread: x('I', { color: I.thread, roughness: .8 }), trim: x('I', { color: 0xaeb2b5, metalness: 1, roughness: .28, surface: 'brushed', nrm: .15, tint: .15 }), piano: x('I', { color: 0x060607, roughness: .08, clearcoat: 1, clearcoatRoughness: .03 }), inrub: x('I', { color: 0x0c0c0d, roughness: .85 }), knob: x('I', { color: 0x202124, roughness: .4 }), belt: x('I', { color: 0x0f0f10, roughness: .8, surface: 'weave', nrm: 1 }),
  };
  m.mirror = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 1, roughness: .03 });
  m.userSet = o => { const own = o.paint === 'own' ? new THREE.Color(o.hex ?? '#1f6fb2') : null, p = own ? { color: own, flop: own.clone().multiplyScalar(.3), metal: .45 } : PAINTS[o.paint] ?? P, fin = o.finish ?? 'metal', q = m.paint, t = TRIMS[o.interior] ?? I; m.paint.color.set(p.color); q.metalness = { metal: p.metal, gloss: 0, pearl: .12, matte: p.metal * .5 }[fin] ?? p.metal; q.roughness = fin === 'matte' ? .62 : .36; q.clearcoat = fin === 'matte' ? .04 : 1; q.clearcoatRoughness = fin === 'matte' ? .7 : .03; { const F = q.userData.own.uFlop.value.set(p.flop); if (fin === 'gloss') F.set(p.color).multiplyScalar(.85); if (fin === 'pearl') F.set(p.color).lerp(new THREE.Color(0xa8b4d8), .45); } q.userData.own.uPc2.value.set(o.hex2 ?? '#f1ede2'); q.userData.own.uPd.value.set({ two: 1, stripe: 2, wave: 3, band: 4 }[o.design] ?? 0, { metal: 1, gloss: 0, pearl: .55, matte: .25 }[fin] ?? 1); m.curtain?.color.set({ red: 0x5c1016, green: 0x174a34, gold: 0x8a6a1e }[o.curtain] ?? 0x24364e); m.R.uAmb.value.set({ amber: 0xffa84a, red: 0xff4a3a, blue: 0x5a8cff, violet: 0xb06aff }[o.amb] ?? 0xbfe0ff); m.seat.color.set(t.seat); m.soft.color.set(t.soft); m.low.color.set(t.low); m.head.color.set(t.head); m.thread.color.set(t.thread); }; m.userSet(opt);
  return m;
}
export function glow(color, emissive, o = {}) { const m = new THREE.MeshStandardMaterial({ color, emissive, emissiveIntensity: 0, roughness: .25, ...o }); return m; }
export function mesh(w, h, draw) { return canvasTex(w, h, draw); }
