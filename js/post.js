// Picture pipeline: scene -> ambient occlusion -> volumetric fog -> depth of field -> motion blur -> bloom -> tone mapping and colour grade.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { U } from './util.js';

const VS = 'varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}';
const COMMON = `varying vec2 vUv;uniform sampler2D tDepth;uniform mat4 uIP;uniform mat4 uCW;uniform vec2 uPx;
  vec3 vpos(vec2 uv){float d=texture2D(tDepth,uv).r;vec4 p=uIP*vec4(vec3(uv,d)*2.-1.,1.);return p.xyz/p.w;}
  float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}`;
export const MAXL = 10;

export class Post {
  constructor(renderer) {
    this.r = renderer; const HF = { type: THREE.HalfFloatType, depthBuffer: false }, T = o => new THREE.WebGLRenderTarget(4, 4, { ...HF, ...o });
    this.scene = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(4, 4, THREE.UnsignedIntType) });
    this.ao = T(); this.ao2 = T(); this.vol = T(); this.vol2 = T(); this.a = T(); this.b = T(); this.dof = T();
    this.shared = { tDepth: { value: this.scene.depthTexture }, uIP: { value: new THREE.Matrix4() }, uCW: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() } };
    const mk = (fs, uniforms = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: COMMON + fs, uniforms: { ...this.shared, ...uniforms }, depthTest: false, depthWrite: false, toneMapped: false }));
    this.qAO = mk(`uniform float uScale;void main(){vec3 p=vpos(vUv);if(-p.z>160.){gl_FragColor=vec4(1.,-p.z,0.,1.);return;}
      vec3 l=p-vpos(vUv-vec2(uPx.x,0.)),r=vpos(vUv+vec2(uPx.x,0.))-p,d=p-vpos(vUv-vec2(0.,uPx.y)),u=vpos(vUv+vec2(0.,uPx.y))-p;
      vec3 n=normalize(cross(abs(l.z)<abs(r.z)?l:r,abs(d.z)<abs(u.z)?d:u));
      float R=clamp(.27*-p.z,.14,1.25),rad=min(R*uScale/-p.z,.16),a0=ign(gl_FragCoord.xy)*6.283,s=0.;
      for(int i=0;i<14;i++){float k=(float(i)+.5)/14.;float a=a0+float(i)*2.4;vec2 o=vec2(cos(a),sin(a))*rad*k;o.x*=uPx.x/uPx.y;vec3 v=vpos(vUv+o)-p;float vv=dot(v,v);s+=max(0.,dot(v,n)-min(.02,R*.03)-.0012*-p.z)/(vv+min(.03,R*R*.06))*max(0.,1.-vv/(R*R*1.6))*sqrt(vv);}
      gl_FragColor=vec4(mix(clamp(1.-s*2.6/14.*1.9,0.,1.),1.,smoothstep(70.,160.,-p.z)),-p.z,0.,1.);}`, { uScale: { value: 1 } });
    this.qAB = mk(`uniform sampler2D tA;void main(){vec4 c=texture2D(tA,vUv);float s=0.,w=0.;for(int x=-2;x<=2;x++)for(int y=-2;y<=2;y++){vec4 q=texture2D(tA,vUv+vec2(x,y)*uPx);float k=exp(-abs(q.g-c.g)*4./(1.+c.g*.12));s+=q.r*k;w+=k;}gl_FragColor=vec4(s/w,c.g,0.,1.);}`, { tA: { value: null } });
    // Light in mist: march each ray and gather lamps that the drifting fog scatters back
    this.vu = { uN: { value: 0 }, uLP: { value: Array.from({ length: MAXL }, () => new THREE.Vector4()) }, uLD: { value: Array.from({ length: MAXL }, () => new THREE.Vector4()) }, uLC: { value: Array.from({ length: MAXL }, () => new THREE.Vector4()) }, uDen: { value: 0 }, uAmb: { value: new THREE.Color() }, uBank: { value: 0 }, uTime: U.uTime, tDetail: U.tDetail, uGround: { value: 0 }, uGain: { value: 1 } };
    this.qV = mk(`uniform int uN;uniform vec4 uLP[${MAXL}],uLD[${MAXL}],uLC[${MAXL}];uniform float uDen,uTime,uBank,uGround,uGain;uniform vec3 uAmb;uniform sampler2D tDetail;
      void main(){vec3 v=vpos(vUv);vec3 ro=uCW[3].xyz,w=(uCW*vec4(v,1.)).xyz-ro;float L=length(w);vec3 rd=w/L;float far=min(L,110.);float j=ign(gl_FragCoord.xy);vec3 s=vec3(0.);float bank=0.,pt=0.;
        for(int i=0;i<18;i++){float k=(float(i)+j)/18.;float t=far*mix(k,k*k,.45);float dt=t-pt;pt=t;vec3 p=ro+rd*t;
          float n=textureLod(tDetail,p.xz*.013+vec2(uTime*.011,p.y*.03),0.).g*.65+textureLod(tDetail,p.xz*.047+vec2(p.y*.06-uTime*.02,uTime*.013),0.).g*.35;float den=uDen*smoothstep(.22,.74,n)*1.7*exp(-max(0.,p.y-uGround)*.055);bank+=den*dt;
          for(int q=0;q<uN;q++){vec3 d=p-uLP[q].xyz;float r2=dot(d,d),r=sqrt(r2);float c=dot(d,uLD[q].xyz)/max(r,.001);float cone=smoothstep(uLD[q].w,mix(uLD[q].w,1.,.95),c);s+=uLC[q].rgb*cone*exp(-r/uLP[q].w)*smoothstep(.0,6.,r)/(2.6+r2*.012)*den*dt*exp(-t*.012);}}
        float b=(1.-exp(-bank*.03))*uBank;s=s*uGain/(1.+dot(s,vec3(.33))*uGain*1.5);gl_FragColor=vec4(s,b);}`, this.vu);
    this.qVB = mk(`uniform sampler2D tA;uniform vec2 uDir;void main(){float z=vpos(vUv).z;vec4 s=vec4(0.);float w=0.;for(int i=-3;i<=3;i++){vec2 o=uDir*float(i)*uPx;float k=exp(-float(i*i)*.16)*exp(-abs(vpos(vUv+o).z-z)*.25);s+=texture2D(tA,vUv+o)*k;w+=k;}gl_FragColor=s/w;}`, { tA: { value: null }, uDir: { value: new THREE.Vector2() } });
    this.qC = mk(`uniform sampler2D tS,tAO,tV;uniform float uAO,uHz,uVol;uniform vec3 uAmb,uHzC,uHzS,uHzD;void main(){vec4 c=texture2D(tS,vUv);vec3 vp=vpos(vUv);float z=-vp.z,ao=0.,aw=0.;if(uAO>0.)for(int i=0;i<4;i++){vec4 q=texture2D(tAO,vUv+(vec2(i%2,i/2)-.5)*uPx*2.2);float k=1./(.004+abs(q.g-z)/z);ao+=q.r*k;aw+=k;}ao=aw>0.?ao/aw:1.;float lum=dot(c.rgb,vec3(.3,.6,.1));c.rgb*=mix(1.,ao,uAO*(1.-smoothstep(1.2,3.,lum)));
      // Air between here and the hills: thicker low down, blue light scattered in, brighter towards the sun
      if(uHz>0.&&z>60.&&texture2D(tDepth,vUv).r<1.){vec3 w=mat3(uCW)*vp;float L=length(w),H=460.,y0=uCW[3].y,t=abs(w.y)>2.?(exp(-y0/H)-exp(-(y0+w.y)/H))*H/w.y:exp(-y0/H);float od=max(L-60.,0.)*t*uHz;vec3 ex=exp(-od*vec3(.70,.94,1.30));float mu=max(dot(w/L,uHzD),0.);c.rgb=c.rgb*ex+(uHzC+uHzS*(pow(mu,5.)*.22+pow(mu,40.)*.3))*(1.-ex);}
      if(uVol>0.){vec4 v=vec4(0.);float vw=0.;for(int i=0;i<9;i++){vec2 o=(vec2(i%3,i/3)-1.)*uPx*2.5;float k=1./(.02+abs(-vpos(vUv+o).z-z)/z);v+=texture2D(tV,vUv+o)*k;vw+=k;}v*=smoothstep(1.6,6.,z)/vw;c.rgb=mix(c.rgb,uAmb,v.a)+v.rgb;}gl_FragColor=vec4(max(c.rgb,0.),1.);}`, { tS: { value: this.scene.texture }, tAO: { value: this.ao2.texture }, tV: { value: this.vol.texture }, uAO: { value: 1 }, uVol: { value: 0 }, uAmb: this.vu.uAmb, ...(this.hu = { uHz: { value: 0 }, uHzC: { value: new THREE.Color() }, uHzS: { value: new THREE.Color() }, uHzD: { value: new THREE.Vector3(0, 1, 0) } }) });
    const coc = 'uniform float uF,uR,uK;float coc(float z){return uK*(z>uF?clamp((z-uF-uR)/(z+4.)*1.35,0.,1.):clamp((uF-uR-z)/uF*1.2,0.,1.));}'; this.du = { tS: { value: null }, uF: { value: 10 }, uR: { value: 7 }, uK: { value: 1 }, tB: { value: null } };
    this.qD = mk(`${coc}uniform sampler2D tS;void main(){float z=-vpos(vUv).z,c0=coc(z);float a0=ign(gl_FragCoord.xy)*6.283;vec3 s=min(texture2D(tS,vUv).rgb,vec3(12.))*.001;float w=.001;for(int i=0;i<36;i++){float k=sqrt((float(i)+.5)/36.),a=a0+float(i)*2.39996;vec2 uv=vUv+vec2(cos(a)*uPx.x/uPx.y,sin(a))*k*.021;float c=coc(-vpos(uv).z);float q=smoothstep(k-.25,k+.05,c);vec3 h=min(texture2D(tS,uv).rgb,vec3(12.));q*=1.+dot(h,vec3(.25))*.6;s+=h*q;w+=q;}gl_FragColor=vec4(s/w,1.);}`, this.du);
    this.qDC = mk(`${coc}uniform sampler2D tS,tB;void main(){float c=coc(-vpos(vUv).z);gl_FragColor=vec4(mix(texture2D(tS,vUv).rgb,texture2D(tB,vUv).rgb,smoothstep(.04,.3,c)),1.);}`, this.du);
    // Motion blur: each pixel is followed back to where it was one frame ago. Truck and trailer move as solid bodies of their own, so
    // whatever rides along with the camera stays sharp and only real movement across the picture is blurred
    const mats = n => Array.from({ length: n }, () => new THREE.Matrix4()); this.mu = { tS: { value: null }, uPV: { value: new THREE.Matrix4() }, uIn: { value: mats(2) }, uWas: { value: mats(2) }, uLo: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uHi: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uNB: { value: 0 }, uAmt: { value: 0 } };
    this.qM = mk(`uniform sampler2D tS;uniform mat4 uPV,uIn[2],uWas[2];uniform vec3 uLo[2],uHi[2];uniform int uNB;uniform float uAmt;
      void main(){vec3 v=vpos(vUv);vec4 w=uCW*vec4(v,1.);for(int i=0;i<2;i++)if(i<uNB){vec3 p=(uIn[i]*w).xyz;if(all(greaterThan(p,uLo[i]))&&all(lessThan(p,uHi[i]))){w=uWas[i]*vec4(p,1.);break;}}
        vec4 q=uPV*w;vec2 d=q.w>.01?(vUv-(q.xy/q.w*.5+.5))*uAmt:vec2(0.);float l=length(d);d*=min(1.,.045/max(l,1e-6));if(l<.0012){gl_FragColor=texture2D(tS,vUv);return;}
        float j=ign(gl_FragCoord.xy)-.5;vec3 s=vec3(0.);for(int i=0;i<10;i++)s+=min(texture2D(tS,clamp(vUv+d*((float(i)+.5+j)/10.-.5),0.,1.)).rgb,vec3(20.));gl_FragColor=vec4(s/10.,1.);}`, this.mu); this.blur = 0; this.cut = true; this.bodies = []; this.lastPV = new THREE.Matrix4(); this.lastB = mats(2);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), .16, .5, 1.5);
    this.gu = { tS: { value: null }, uCold: { value: 0 }, uWarm: { value: 0 }, uGold: { value: 0 }, uDh: { value: new THREE.Vector3() }, uPhase: { value: 0 }, uSharp: { value: .3 } };
    this.qF = mk(`uniform sampler2D tS;uniform float uCold,uWarm,uGold,uPhase;uniform vec3 uDh;uniform float uSharp;
      void main(){vec3 c=texture2D(tS,vUv).rgb;if(uSharp>.01){vec3 a=texture2D(tS,vUv+vec2(uPx.x,0.)).rgb+texture2D(tS,vUv-vec2(uPx.x,0.)).rgb+texture2D(tS,vUv+vec2(0.,uPx.y)).rgb+texture2D(tS,vUv-vec2(0.,uPx.y)).rgb;vec3 d=c-a*.25;float m=max(max(c.r,c.g),c.b);c=max(c+clamp(d,-.12*m,.12*m)*uSharp*1.6,0.);}vec3 v=vpos(vUv);float z=-v.z;vec3 w=(uCW*vec4(v,1.)).xyz;float dh=z>900.?0.:(1.-smoothstep(20.,64.,distance(w.xz,uDh.xz)))*uWarm;float cold=uCold*(1.-dh);
        float l=dot(c,vec3(.2126,.7152,.0722));c=mix(c,mix(vec3(l),c,.78)*vec3(.72,.98,1.5),cold);c+=vec3(.0012,.0035,.0085)*cold;
        c=mix(c,c*vec3(1.42,1.03,.60)*1.12+vec3(.006,.0028,.0004)*uWarm,dh);c=mix(c,c*vec3(1.13,1.,.86),uGold*(1.-dh));
        gl_FragColor=vec4(c,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        vec3 g=clamp(gl_FragColor.rgb,0.,1.);g=mix(g,g*g*(3.-2.*g),.26);float L=dot(g,vec3(.3,.59,.11));
        g+=mix(vec3(-.006,.004,.016),vec3(.014,.005,-.014),smoothstep(.1,.75,L))*(1.-cold);g=mix(vec3(L),g,1.07);
        vec2 q=vUv-.5;g*=1.-dot(q,q)*.34;g+=(ign(gl_FragCoord.xy+uPhase)-.5)/255.;gl_FragColor=vec4(g,1.);}`, this.gu);
    this.qF.material.toneMapped = true; this.on = { vol: false, dof: false }; this.mk = 1;
  }
  // All effects as one scene, to make their programs ahead
  stage() { const s = new THREE.Scene(); for (const k of ['qAO', 'qAB', 'qV', 'qVB', 'qC', 'qD', 'qDC', 'qM']) s.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this[k].material)); return s; }
  // Light beams in mist with fewer dots, for a while
  mist(k) { if (k === this.mk) return; this.mk = k; if (this.W) for (const t of [this.vol, this.vol2]) t.setSize(Math.max(1, Math.ceil(this.W / 2.5 * k)), Math.max(1, Math.ceil(this.H / 2.5 * k))); this.cl = 0; }
  setSize(w, h, pr) { const W = Math.max(2, Math.floor(w * pr)), H = Math.max(2, Math.floor(h * pr)); this.W = W; this.H = H; this.scene.setSize(W, H); this.a.setSize(W, H); this.b.setSize(W, H); for (const t of [this.ao, this.ao2, this.dof]) t.setSize(W >> 1, H >> 1); for (const t of [this.vol, this.vol2]) t.setSize(Math.ceil(W / 2.5 * this.mk), Math.ceil(H / 2.5 * this.mk)); this.bloom.setSize(W, H); }
  // Smooth edges: samples for each dot of the picture
  edges(n) { if (this.scene.samples === n) return; this.scene.samples = n; this.scene.dispose(); }
  pass(q, out) { this.r.setRenderTarget(out); this.shared.uPx.value.set(1 / (out?.width ?? this.W), 1 / (out?.height ?? this.H)); q.render(this.r); }
  render(scene, cam, dt) {
    const r = this.r, S = this.shared; r.setRenderTarget(this.scene); this.perf?.open('world'); r.render(scene, cam); this.perf?.close(); S.uIP.value.copy(cam.projectionMatrixInverse); S.uCW.value.copy(cam.matrixWorld);
    if (this.noAO !== this.wasAO) { this.wasAO = this.noAO; this.qC.material.uniforms.uAO.value = this.noAO ? 0 : this.aoK ??= this.qC.material.uniforms.uAO.value; } if (!this.noAO) { this.qAO.material.uniforms.uScale.value = cam.projectionMatrix.elements[5] * .5; this.pass(this.qAO, this.ao); this.qAB.material.uniforms.tA.value = this.ao.texture; this.pass(this.qAB, this.ao2); }
    if (this.on.vol) { this.pass(this.qV, this.vol); const u = this.qVB.material.uniforms; u.tA.value = this.vol.texture; u.uDir.value.set(1, 0); this.pass(this.qVB, this.vol2); u.tA.value = this.vol2.texture; u.uDir.value.set(0, 1); this.pass(this.qVB, this.vol); this.cl = 0; } else if (!this.cl) { const c = r.getClearAlpha(); r.setRenderTarget(this.vol); r.setClearAlpha(0); r.clear(); r.setClearAlpha(c); this.cl = 1; }
    this.qC.material.uniforms.uVol.value = this.on.vol ? 1 : 0; this.pass(this.qC, this.a); let cur = this.a; if (this.on.dof) { this.du.tS.value = cur.texture; this.pass(this.qD, this.dof); this.du.tB.value = this.dof.texture; this.pass(this.qDC, this.b); cur = this.b; }
    // The blur covers the time a film camera's shutter is open, so it does not depend on the frame rate
    const B = this.bodies, m = this.mu; if (this.blur > .02 && !this.cut && dt > 0) { m.uAmt.value = this.blur * Math.min(1.4, 1 / 48 / dt); m.uPV.value.copy(this.lastPV); m.uNB.value = B.length; B.forEach((b, i) => { m.uIn.value[i].copy(b.m).invert(); m.uWas.value[i].copy(this.lastB[i]); m.uLo.value[i].set(...b.lo); m.uHi.value[i].set(...b.hi); }); m.tS.value = cur.texture; const to = cur === this.a ? this.b : this.a; this.pass(this.qM, to); cur = to; }
    this.lastPV.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); B.forEach((b, i) => this.lastB[i].copy(b.m)); this.cut = false;
    if (this.bloom.strength > 0) this.bloom.render(r, null, cur, dt, false); this.gu.tS.value = cur.texture; this.gu.uPhase.value = (this.gu.uPhase.value + 5.6) % 97; this.pass(this.qF, null);
  }
}
