// How leaves, stems and grass are drawn: cut-out pictures, light that shines through leaves, wind, a soft change between levels of detail, and flat pictures of whole trees for the distance.
import * as THREE from 'three';
import { patchMaterial, U } from '../util.js';
import { LEAFY } from './cards.js';

// uEye: the eye that levels of detail are measured from. uR: near models end at x and fade over y metres; the finest ones end at z and fade over w
export const F = { tLeaf: { value: null }, tTilt: { value: null }, uEye: { value: new THREE.Vector3() }, uR: { value: new THREE.Vector4(170, 18, 55, 7) }, uSun: { value: new THREE.Vector3(0, 1, 0) }, tFar: { value: null }, tFarN: { value: null }, uKind: { value: [] } };
const WIND = `uniform vec2 uWind;uniform vec3 uEye;uniform vec4 uR;
  // Sway in world directions: the whole tree leans and swings, limbs and leaves move on their own
  vec3 sway(vec3 p,float h,float w,vec3 o){float s=min(length(uWind),18.),k=.35+s*.075,ph=o.x*.13+o.z*.17;vec2 d=uWind/max(s,.01);float g=sin(uTime*.9+ph)*.5+.5*sin(uTime*1.73+ph*1.7);vec3 m=vec3(0.);m.xz+=d*h*h*.00016*k*k*(1.6+g);
    m+=w*w*k*.075*vec3(sin(uTime*2.1+p.x*.9+ph*3.),sin(uTime*2.7+p.z*.8+p.x*.6)*.7,cos(uTime*1.9+p.z*.9+ph));m+=w*w*k*.014*sin(uTime*vec3(8.3,9.7,7.9)+p.zxy*4.1);return m;}`;
const LOOK = `varying vec3 vL;varying vec4 vD;float gT,gAO;uniform highp sampler2DArray tLeaf,tTilt;vec2 gTilt;
  float ign2(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
  vec3 tone(vec3 c,float t){return c*(t<.5?mix(vec3(1.55,1.02,.52),vec3(1.),t*2.):mix(vec3(1.),vec3(.74,1.04,.72),t*2.-1.));}`;
const CUT = `{ vec4 lf=texture(tLeaf,vL);float al=1.;if(vL.z<${LEAFY - .5}){vec2 sz=vec2(textureSize(tLeaf,0).xy),dx=dFdx(vL.xy)*sz,dy=dFdy(vL.xy)*sz;al=lf.a*(1.+max(0.,.5*log2(max(dot(dx,dx),dot(dy,dy))))*.10);}
  if(vD.z>0.||vD.w<1.){float ig=ign2(gl_FragCoord.xy);if(ig<vD.z||ig>=vD.w)discard;}
  #ifdef SOFT_EDGE
  if(vL.z<${LEAFY - .5}){al=clamp((al-.45)/max(fwidth(al),.02)+.5,0.,1.);if(al<.18)discard;}
  #else
  if(al<.45)discard;al=1.;
  #endif
  diffuseColor.a=al;`;
// Light through a leaf: the side away from the sun glows yellow-green
const THROUGH = `
void RE_Direct_Leaf(const in IncidentLight directLight,const in vec3 geometryPosition,const in vec3 geometryNormal,const in vec3 geometryViewDir,const in vec3 geometryClearcoatNormal,const in PhysicalMaterial material,inout ReflectedLight reflectedLight){
  RE_Direct_Physical(directLight,geometryPosition,geometryNormal,geometryViewDir,geometryClearcoatNormal,material,reflectedLight);
  float nl=dot(geometryNormal,directLight.direction),b=clamp(-nl*.75+.42,0.,1.)*gT,v=pow(clamp(dot(geometryViewDir,-directLight.direction),0.,1.),4.);
  reflectedLight.directDiffuse+=directLight.color*BRDF_Lambert(material.diffuseColor)*vec3(1.08,1.22,.45)*b*(.55+1.1*v)*gAO; }
#undef RE_Direct
#define RE_Direct RE_Direct_Leaf
`;
const lit = s => { s.fragmentShader = s.fragmentShader.replace('#include <lights_physical_pars_fragment>', '#include <lights_physical_pars_fragment>\n' + THROUGH).replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;').replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse*=mix(.25,1.,gAO);reflectedLight.indirectSpecular*=gAO*gAO;reflectedLight.directSpecular*=gAO;'); };
const share = s => Object.assign(s.uniforms, { uWind: U.uWind, uEye: F.uEye, uR: F.uR, tLeaf: F.tLeaf, tTilt: F.tTilt, uSunD: F.uSun });
const all = new Set(); // materials that follow the picture quality
export function softEdges(on) { F.soft = on; for (const m of all) { m.alphaToCoverage = on; if (on) m.defines.SOFT_EDGE = 1; else delete m.defines.SOFT_EDGE; m.needsUpdate = true; } }
const base = (o = {}) => { const m = new THREE.MeshStandardMaterial({ roughness: .62, envMapIntensity: .85, side: THREE.DoubleSide, ...o }); return m; };
const enlist = m => { m.defines = { ...m.defines }; all.add(m); if (F.soft) { m.alphaToCoverage = true; m.defines.SOFT_EDGE = 1; } return m; };

// Near plants, for a BatchedMesh whose parts carry aD
export function plantMaterial() {
  const m = patchMaterial(base(), { key: 'plant', vertDecl: `attribute vec4 aD;varying vec3 vL;varying vec4 vD;${WIND}`, decl: LOOK,
    // The alpha of the instance colour tells the level: 1 finest, below that the plain one
    vert: 'vL=vec3(uv,aD.x);{float d=distance(batchingMatrix[3].xz,uEye.xz),a=1.-smoothstep(uR.z-uR.w,uR.z,d),b=1.-smoothstep(uR.x-uR.y,uR.x,d);vD=vColor.a>.9?vec4(aD.y/255.,aD.w/255.,0.,min(a,b)):vec4(aD.y/255.,aD.w/255.,vColor.a>.4?a:0.,b);vColor.a=1.;if(vD.w<=vD.z)gl_Position=vec4(0.,0.,-9.,1.);}',
    color: `${CUT} diffuseColor.rgb=tone(lf.rgb,vD.y); vec4 tl=texture(tTilt,vL); bool leaf=vL.z<${LEAFY - .5}; gT=leaf?tl.b:0.; gAO=vD.x; gTilt=(tl.rg*2.-1.)*(leaf?.8:1.1); }`,
    rough: `roughnessFactor=gT>.5?.56:.92;`, normal: '{ vec3 q0=dFdx(-vViewPosition),q1=dFdy(-vViewPosition);vec2 s0=dFdx(vL.xy),s1=dFdy(vL.xy);vec3 T=normalize(q0*s1.y-q1*s0.y+1e-6),B=normalize(q1*s0.x-q0*s1.x+1e-6);normal=normalize(normal+T*gTilt.x+B*gTilt.y); }', light: 'material.specularColor*=gT>.5?.75:.4;' });
  const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); share(s); lit(s); s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec3 o=batchingMatrix[3].xyz;mat3 q=mat3(batchingMatrix);vec3 w=q*transformed;transformed+=sway(w+o,w.y,aD.z/255.,o)*q/dot(q[0],q[0]); }`); }; enlist(m); return m;
}
export function plantShadow() { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = s => { share(s); s.uniforms.uTime = U.uTime; s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nuniform float uTime;attribute vec4 aD;varying vec3 vL;${WIND}`).replace('#include <begin_vertex>', '#include <begin_vertex>\nvL=vec3(uv,aD.x);{ vec3 o=batchingMatrix[3].xyz;mat3 q=mat3(batchingMatrix);vec3 w=q*transformed;transformed+=sway(w+o,w.y,aD.z/255.,o)*q/dot(q[0],q[0]); }'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vL;uniform highp sampler2DArray tLeaf;').replace('#include <map_fragment>', `if(vL.z<${LEAFY - .5}&&texture(tLeaf,vL,-1.).a<.4)discard;`); }; m.customProgramCacheKey = () => 'plantshadow'; return m; }

// Grass and small plants: instanced tufts that take the tone of the ground they stand on. aT: picture, tone, size at the edge
export function grassMaterial() {
  const m = patchMaterial(base({ roughness: .8 }), { key: 'grass', vertDecl: `attribute vec4 aD;attribute vec4 aT;varying vec3 vL;varying vec4 vD;uniform sampler2D tDetail;uniform float uFar;${WIND}`, decl: LOOK,
    vert: 'float dg=distance(instanceMatrix[3].xz,uEye.xz);vD=vec4(gSh,gTo,0.,1.-smoothstep(uFar*.72,uFar,dg));vL=vec3(uv,gLy);if(vD.w<=0.)gl_Position=vec4(0.,0.,-9.,1.);',
    color: `${CUT} diffuseColor.rgb=tone(lf.rgb,vD.y); vec4 tl=texture(tTilt,vL); gT=tl.b*.45; gAO=vD.x; diffuseColor.rgb*=vec3(.74,.72,.80); gTilt=(tl.rg*2.-1.)*.5; }`, rough: '', normal: 'normal=normalize(normal+vec3(gTilt.x,0.,gTilt.y)*.5);', light: 'material.specularColor*=.4;' });
  const f = m.onBeforeCompile; m.uFar = { value: 80 }; m.onBeforeCompile = s => { f(s); share(s); lit(s); s.uniforms.uFar = m.uFar; s.vertexShader = s.vertexShader.replace('void main() {', 'float gSh,gTo,gLy;void main() {').replace('#include <begin_vertex>', `#include <begin_vertex>
    { vec2 g=instanceMatrix[3].xz;float a=textureLod(tDetail,g*.021+.3,2.).a,c=textureLod(tDetail,g*.0019,1.).g,e=textureLod(tDetail,g*.0063+.7,1.).g,dry=smoothstep(.40,.64,c*.50+e*.42+(a-.5)*.42);gLy=aT.x;gTo=aT.y;gSh=mix(.42,1.,clamp(position.y*1.7,0.,1.));
      if(aT.x>12.5&&aT.x<13.5){if(dry>aT.z)gLy=14.;else gTo-=dry*.3;}vec3 o=instanceMatrix[3].xyz;mat3 q=mat3(instanceMatrix);vec3 w=q*transformed;float k=clamp(position.y*1.6,0.,1.);float s=min(length(uWind),18.);vec2 d=uWind/max(s,.01);float gust=sin(uTime*1.6-dot(o.xz,d)*.22)*.5+.5;w.xz+=d*k*k*(.02+.013*s)*(gust*1.3+.35*sin(uTime*5.1+o.x*2.3+o.z*1.7));
      // Wheels and bodies press nothing here; the last metres of the field sink into the ground instead of popping
      w.y*=1.-smoothstep(uFar*.80,uFar,distance(g,uEye.xz))*.75;transformed=inverse(q)*w; }`); }; enlist(m); return m;
}

// Flat pictures of whole trees: 8 sides of each kind, colour and tilt, in one atlas of 16 by 16 squares
// A tree from an outside model, for its distant pictures
function outside(own) { const g = new THREE.Group(); for (const p of own.parts) g.add(new THREE.Mesh(p.geo, new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { map: { value: p.mat.map }, has: { value: p.mat.map ? 1 : 0 }, col: { value: p.mat.color }, cut: { value: p.mat.alphaTest || (p.mat.transparent ? .4 : 0) } }, vertexShader: 'out vec2 vU;out vec3 vN;void main(){vU=uv;vN=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'precision highp float;in vec2 vU;in vec3 vN;uniform sampler2D map;uniform float has,cut;uniform vec3 col;layout(location=0) out vec4 oC;layout(location=1) out vec4 oN;void main(){vec4 c=has>.5?texture(map,vU):vec4(1.);if(c.a<cut)discard;vec3 n=normalize(vN);oC=vec4(c.rgb*col,1.);oN=vec4(n.xy*.5+.5,.3,.85);}' }))); return g; }
export function bakeFar(renderer, kinds, cell = 128) {
  const N = 16, S = cell * N, rt = new THREE.WebGLRenderTarget(S, S, { count: 2, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: true }); rt.textures[0].colorSpace = THREE.SRGBColorSpace; rt.textures[1].colorSpace = THREE.NoColorSpace; for (const t of rt.textures) t.anisotropy = 2;
  const mat = new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, side: THREE.DoubleSide, uniforms: { tLeaf: F.tLeaf, tTilt: F.tTilt }, vertexShader: 'in vec4 aD;out vec3 vL;out vec3 vN;out vec3 vS;void main(){vL=vec3(uv,aD.x);vS=vec3(aD.y/255.,aD.w/255.,0.);vN=normalMatrix*normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
    fragmentShader: `precision highp float;precision highp sampler2DArray;in vec3 vL;in vec3 vN;in vec3 vS;uniform sampler2DArray tLeaf,tTilt;layout(location=0) out vec4 oC;layout(location=1) out vec4 oN;vec3 tone(vec3 c,float t){return c*(t<.5?mix(vec3(1.55,1.02,.52),vec3(1.),t*2.):mix(vec3(1.),vec3(.74,1.04,.72),t*2.-1.));}
      void main(){vec4 c=texture(tLeaf,vL);bool leaf=vL.z<${LEAFY - .5};if(leaf&&c.a*1.5<.45)discard;vec4 t=texture(tTilt,vL);vec3 n=normalize(vN);n.xy+=(t.rg*2.-1.)*.35;n=normalize(vec3(n.xy,max(n.z,.12)));oC=vec4(tone(c.rgb,vS.y),1.);oN=vec4(n.xy*.5+.5,leaf?t.b:0.,vS.x);}` });
  const sc = new THREE.Scene(), cam = new THREE.OrthographicCamera(-1, 1, 1, -1, .1, 200), keepC = renderer.getClearColor(new THREE.Color()), keepA = renderer.getClearAlpha(), auto = renderer.autoClear; renderer.setClearColor(new THREE.Color(.05, .075, .02), 0); renderer.setRenderTarget(rt); renderer.clear(); renderer.autoClear = false; rt.scissorTest = true;
  kinds.forEach((k, i) => { const m = k.own ? outside(k.own) : new THREE.Mesh(k.geo[0], mat), h = k.size / 2; sc.add(m); cam.left = -h; cam.right = h; cam.bottom = -k.foot; cam.top = k.size - k.foot; cam.updateProjectionMatrix(); for (let v = 0; v < 8; v++) { const q = i * 8 + v, x = (q % N) * cell, y = Math.floor(q / N) * cell, a = v / 8 * Math.PI * 2; cam.position.set(Math.sin(a) * 60, 0, Math.cos(a) * 60); cam.lookAt(0, 0, 0); cam.updateMatrixWorld(); rt.viewport.set(x, y, cell, cell); rt.scissor.set(x, y, cell, cell); renderer.setRenderTarget(rt); renderer.render(sc, cam); } sc.remove(m); });
  renderer.setRenderTarget(null); renderer.autoClear = auto; renderer.setClearColor(keepC, keepA); F.tFar.value = rt.textures[0]; F.tFarN.value = rt.textures[1]; F.uKind.value = Array.from({ length: 32 }, (_, i) => new THREE.Vector4(kinds[i]?.size ?? 1, kinds[i]?.foot ?? 0, kinds[i]?.near ?? 0, 0)); mat.dispose(); return rt;
}
const FARV = `attribute vec4 aP,aV;uniform vec4 uKind[32];uniform vec3 uEye;uniform vec4 uR;varying vec2 vQ;varying vec4 vD;varying vec3 vTint;
  // Turn the flat tree to the eye e and pick the side it shows. Returns the world position
  vec3 board(vec3 e,out vec3 S,out vec3 Fw){vec3 d=e-aP.xyz;d.y=0.;Fw=normalize(d+vec3(1e-4,0.,0.));S=vec3(Fw.z,0.,-Fw.x);vec4 k=uKind[int(aV.x)];float z=k.x*aP.w,a=(atan(Fw.x,Fw.z)-aV.y)/6.2831853*8.,q=mod(floor(a+.5),8.),c=aV.x*8.+q;vQ=(vec2(mod(c,16.),floor(c/16.))+clamp(uv,.012,.988))/16.;return aP.xyz+S*(uv.x-.5)*z+vec3(0.,uv.y*z-k.y*aP.w,0.);}`;
export function farMaterial() {
  const m = patchMaterial(base(), { key: 'fartree', vertDecl: `${FARV}uniform vec2 uWind;`, vert: `vWN=vec3(0.,.6,0.);`, decl: 'varying vec2 vQ;varying vec4 vD;varying vec3 vTint;float gT,gAO;vec3 gNN;uniform sampler2D tFar,tFarN;float ign2(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}',
    color: `{ if(vD.w<1.&&ign2(gl_FragCoord.xy)<1.-vD.w)discard; vec2 sz=vec2(textureSize(tFar,0)),dx=dFdx(vQ)*sz,dy=dFdy(vQ)*sz;float l=clamp(.5*log2(max(dot(dx,dx),dot(dy,dy))),0.,3.6);vec4 c=textureLod(tFar,vQ,l),n=textureLod(tFarN,vQ,l);float al=c.a*(1.+l*.22);
      #ifdef SOFT_EDGE
      al=clamp((al-.42)/max(fwidth(al),.05)+.5,0.,1.);if(al<.18)discard;
      #else
      if(al<.42)discard;al=1.;
      #endif
      diffuseColor=vec4(c.rgb/max(c.a,.35)*min(1.,c.a*1.4)*vTint,al);gT=n.b*.9;gAO=n.a;vec2 q=n.xy*2.-1.;gNN=vec3(q,sqrt(max(.05,1.-dot(q,q)))); }`,
    rough: 'roughnessFactor=.8;', normal: 'normal=normalize(mat3(viewMatrix)*(vSd*gNN.x+vec3(0.,1.,0.)*gNN.y+vFw*gNN.z));', light: 'material.specularColor*=.35;' });
  const f = m.onBeforeCompile; m.onBeforeCompile = s => { f(s); share(s); lit(s); Object.assign(s.uniforms, { uKind: F.uKind, tFar: F.tFar, tFarN: F.tFarN }); s.vertexShader = s.vertexShader.replace('varying vec2 vQ;', 'varying vec2 vQ;varying vec3 vSd,vFw;').replace('#include <beginnormal_vertex>', 'vec3 bS,bF;vec3 bP=board(uEye,bS,bF);vec3 objectNormal=bF;vSd=bS;vFw=bF;').replace('#include <begin_vertex>', `float bD=distance(aP.xz,uEye.xz),bL=uKind[int(aV.x)].z;vD=vec4(1.,.5,0.,smoothstep(uR.x-uR.y,uR.x,bD));if(aP.w<=0.||bD<uR.x-uR.y||(bL>0.&&bD>bL))bP=uEye;vTint=vec3(1.)+vec3(.16,.06,-.10)*(aV.z-.5)*2.;vTint*=.82+.36*aV.w;vec3 transformed=bP;`); s.fragmentShader = s.fragmentShader.replace('varying vec2 vQ;', 'varying vec2 vQ;varying vec3 vSd,vFw;'); }; enlist(m); return m;
}
export function farShadow() { const m = new THREE.MeshDepthMaterial({ side: THREE.DoubleSide }); m.onBeforeCompile = s => { share(s); Object.assign(s.uniforms, { uKind: F.uKind, tFar: F.tFar }); s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${FARV}uniform vec3 uSunD;`).replace('#include <begin_vertex>', 'vec3 bS,bF;vec3 bP=board(aP.xyz+uSunD*1000.,bS,bF);float bD=distance(aP.xz,uEye.xz);if(aP.w<=0.||bD<uR.x-uR.y||bD>900.||uKind[int(aV.x)].z>0.)bP=vec3(0.,-9999.,0.);vec3 transformed=bP;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vQ;uniform sampler2D tFar;').replace('#include <map_fragment>', 'if(textureLod(tFar,vQ,1.).a<.35)discard;'); }; m.customProgramCacheKey = () => 'farshadow'; return m; }
