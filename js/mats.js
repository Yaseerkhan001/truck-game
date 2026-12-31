// Weathered building materials made from the baked surfaces. Pictures are laid in world metres from three sides, so any shape can use them.
import * as THREE from 'three';
import { patchMaterial, tiered } from './util.js';
import { LAYER as L } from './gen/bake.js';

const TRI = `uniform sampler2DArray tGA,tGN;vec4 mN;float mR;
  float mh(vec2 p){return fract(sin(dot(mod(p,97.),vec2(12.9898,78.233)))*43758.5453);}
  #if DETAIL == 0
  void tri(float id,float tile,out vec4 A,out vec3 G){vec3 w=abs(vWN);vec2 q=(w.y>w.x&&w.y>w.z?vWP.xz:w.x>w.z?vWP.zy:vWP.xy)/tile;A=texture(tGA,vec3(q,id));G=vec3(0.);}
  #else
  void tri(float id,float tile,out vec4 A,out vec3 G){vec3 w=pow(abs(vWN),vec3(6.));w/=w.x+w.y+w.z;vec3 q=vWP/tile;vec3 qx=dFdx(q),qy=dFdy(q);vec4 a=textureGrad(tGA,vec3(q.xz,id),qx.xz,qy.xz),b=textureGrad(tGA,vec3(q.zy,id),qx.zy,qy.zy),c=textureGrad(tGA,vec3(q.xy,id),qx.xy,qy.xy);A=a*w.y+b*w.x+c*w.z;
    vec2 na=textureGrad(tGN,vec3(q.xz,id),qx.xz,qy.xz).xy*2.-1.,nb=textureGrad(tGN,vec3(q.zy,id),qx.zy,qy.zy).xy*2.-1.,nc=textureGrad(tGN,vec3(q.xy,id),qx.xy,qy.xy).xy*2.-1.;G=vec3(na.x*w.y+nc.x*w.z,nb.y*w.x+nc.y*w.z,na.y*w.y+nb.x*w.x);}
  #endif
`;
const cache = new Map();
// kind: concrete, plaster (painted wall that peels), masonry and brick (uv in metres), laterite, paint (worn road paint), sheet (corrugated steel, uv in metres), wood
export function surf(kind, { color = 0xffffff, tile = 3, grime = .6, rust = .35, ...o } = {}) {
  const key = [kind, color, tile, grime, rust, JSON.stringify(o)].join(); if (cache.has(key)) return cache.get(key); const id = kind === 'laterite' ? L.laterite : L.concrete;
  const uvd = 'varying vec2 vM;', body = {
    concrete: 'vec3 k=A.rgb*diffuseColor.rgb*1.5;', laterite: 'vec3 k=A.rgb*diffuseColor.rgb;',
    plaster: 'float pe=smoothstep(.60,.66,b.g*.6+a.a*.32+A.a*.18);vec3 k=diffuseColor.rgb*(.74+.36*A.a+.16*a.g);k=mix(k,A.rgb*vec3(1.25,1.12,.98),pe*G0);mR=.9;',
    masonry: `vec2 u=vM/vec2(.62,.34);u.y+=(a.g-.5)*.12;float ro=floor(u.y);u.x+=mh(vec2(ro,3.))*7.;float cl=floor(u.x);float wj=mh(vec2(cl,ro))*.34;vec2 f=fract(u);float ex=min(f.x+wj*.0,1.-f.x)*.62,ey=min(f.y,1.-f.y)*.34,e=min(ex,ey)+(a.r-.5)*.022;float jo=smoothstep(.012,.034,e),h=mh(vec2(cl,ro)+.5);vec3 k=mix(vec3(.20,.178,.155),vec3(.40,.36,.31),h)*mix(vec3(1.),vec3(1.12,.86,.68),step(.8,mh(vec2(ro,cl))))*(.6+.75*A.a)*diffuseColor.rgb;k=mix(vec3(.17,.155,.135)*(.7+.5*a.r),k,jo);mR=.95;G+=vec3(dFdx(jo),0.,0.)*0.;mBump=min(e,.045)*.7+A.a*.012;`,
    brick: `vec2 u=vM/vec2(.24,.082);float ro=floor(u.y);u.x+=mod(ro,2.)*.5;vec2 f=fract(u),cl=floor(u);float e=min(min(f.x,1.-f.x)*.24,min(f.y,1.-f.y)*.082),jo=smoothstep(.003,.009,e+(a.r-.5)*.004),h=mh(cl);vec3 k=mix(vec3(.30,.095,.045),vec3(.46,.17,.08),h)*(.65+.6*a.g)*diffuseColor.rgb;k=mix(k,vec3(.10,.05,.035),step(.93,h)*.7);k=mix(vec3(.33,.30,.27)*(.7+.4*a.r),k,jo);mR=.92;mBump=min(e,.012)*1.2;`,
    paint: 'float wr=smoothstep(.30,.66,b.a*.55+a.r*.35+A.a*.35);vec3 k=diffuseColor.rgb*(.72+.35*A.a);if(wr<ign3(gl_FragCoord.xy)*.0+.42)discard;mR=.75;',
    sheet: `float cx=vM.x/.13,wv=cos(cx*6.2832);float sh=floor(vM.x/1.04),sy=floor(vM.y/2.6+mh(vec2(sh,1.))*.6);float h=mh(vec2(sh,sy));vec4 rs=texture2D(tDetail,vec2(vM.x*.11+h,vM.y*.035));float ru=smoothstep(.62-${(rust * .34).toFixed(3)},.80-${(rust * .30).toFixed(3)},rs.g*.62+a.a*.30+rs.b*.16);vec3 k=diffuseColor.rgb*(.82+.26*h)*(.86+.2*a.g);k=mix(k,mix(vec3(.17,.065,.028),vec3(.30,.13,.055),a.r),ru);k*=.74+.26*smoothstep(-1.,.4,wv);k*=1.-.5*line3(abs(fract(vM.y/2.6+mh(vec2(sh,1.))*.6)-.5)*2.6-1.285,.018);mR=mix(.42,.95,ru);mMet=mix(.55,0.,ru);mBump=wv*.011;float sc=length(fract(vec2(cx,vM.y/.65))-vec2(.5));k*=1.-.55*smoothstep(.09,.05,length((fract(vec2(vM.x/.52,vM.y/1.3))-.5)*vec2(.52,1.3))/.35);`,
    wood: `float pl=floor(vM.x/.14),h=mh(vec2(pl,2.)),e=min(fract(vM.x/.14),1.-fract(vM.x/.14))*.14;vec4 gr=texture2D(tDetail,vec2(vM.x*2.2+h*3.,vM.y*.16+h));vec3 k=diffuseColor.rgb*(.62+.35*h)*(.62+.75*gr.a)*(.8+.4*gr.r);k*=smoothstep(.0,.007,e)*.75+.25;mR=.85;mBump=min(e,.008)+gr.a*.002;`,
  }[kind];
  const m = patchMaterial(new THREE.MeshStandardMaterial({ color, roughness: .9, ...o }), { key: 'surf' + kind + tile + grime + rust, vertDecl: uvd, vert: 'vM=uv;', decl: `${uvd}${TRI}vec3 mG;float mBump,mMet,G0;float ign3(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}float line3(float d,float w){float f=fwidth(d);return smoothstep(w+f,w-f,abs(d));}`,
    color: `{ vec4 A;vec3 G;tri(${id}.,${tile.toFixed(2)},A,G);vec4 a=texture2D(tDetail,vWP.xz*.41+vWP.y*vec2(.37,.29)),b=texture2D(tDetail,vWP.xz*.043+vWP.y*vec2(.05,.031));mR=.93;mBump=0.;mMet=0.;G0=${grime.toFixed(2)};${body}
      // Rain has drawn dark streaks down the walls, and damp stains low parts
      float up=abs(vWN.y),st=texture2D(tDetail,vec2(dot(vWP.xz,vec2(.31,.27)),vWP.y*.022)).a;k*=1.-G0*.42*smoothstep(.50,.72,st)*(1.-up);k*=mix(1.,.72+.42*b.g,G0);k*=1.-uWet*.32*(up*.6+.4);diffuseColor.rgb=k;mG=G; }`,
    rough: 'roughnessFactor=mix(mR,mR*.45,uWet*smoothstep(.5,.9,vWN.y));',
    normal: `{ float dn=length(vWP-cameraPosition),fd=1.-smoothstep(25.,90.,dn);vec3 g=mG*.7*fd;normal=normalize(normal+mat3(viewMatrix)*(g-vWN*dot(g,vWN)));if(mBump!=0.){vec3 X=dFdx(-vViewPosition),Y=dFdy(-vViewPosition);vec2 dh=vec2(dFdx(mBump),dFdy(mBump))*fd;vec3 r1=cross(Y,normal),r2=cross(normal,X);float dt=dot(X,r1);normal=normalize(abs(dt)*normal-sign(dt)*(dh.x*r1+dh.y*r2));}}`,
    light: 'material.specularColor*=.7;' });
  tiered(m); if (kind === 'sheet') { const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor=mMet;'); }; } cache.set(key, m); return m;
}
// Boxes and planes whose picture coordinates are metres
export const boxM2 = (w, h, d) => { const g = new THREE.BoxGeometry(w, h, d), u = g.attributes.uv, S = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]]; for (let i = 0; i < 24; i++) { const s = S[i >> 2]; u.setXY(i, u.getX(i) * s[0], u.getY(i) * s[1]); } return g; };
export const flatM = (w, d) => { const g = new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), u = g.attributes.uv; for (let i = 0; i < 4; i++) u.setXY(i, u.getX(i) * w, u.getY(i) * d); return g; };
