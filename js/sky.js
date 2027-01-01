// Sky dome, sun and moon, clouds, stars, weather, rain and image based lighting.
import * as THREE from 'three';
import { FIRST } from './render.js';
import { loadHDRI } from './hdri.js';
import { U, lerp, clamp, smooth, damp, noise } from './util.js';
const FL = new THREE.Color(.78, .86, 1);

// sun height, zenith, horizon, sun colour, sun power
const KEYS = [
  [-.3, [.007, .012, .03], [.02, .028, .052], [.5, .62, 1], .34],
  [-.12, [.012, .022, .06], [.06, .065, .1], [.5, .62, 1], .26],
  [-.02, [.045, .085, .2], [.36, .22, .19], [1, .42, .2], .05],
  [.05, [.085, .165, .35], [.72, .46, .31], [1, .5, .22], 1.9],
  [.2, [.10, .23, .52], [.66, .64, .6], [1, .78, .55], 4.4],
  [.5, [.085, .22, .56], [.45, .61, .8], [1, .92, .78], 5.6],
  [1, [.075, .2, .54], [.43, .6, .81], [1, .95, .86], 5.8],
];
export { WEATHER } from './weather.js';
import { WEATHER, Weather } from './weather.js';
import { FarShade } from './shade.js';
const mixA = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.hour = 9; this.day = 1; this.air = new Weather(); this.w = this.air.w; this.envAge = 1e9;
    this.u = { uZen: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunC: { value: new THREE.Color() }, uCover: { value: .3 }, uGrey: { value: 0 }, uStars: { value: 0 }, uDisc: { value: 1 }, tDay: { value: null }, tEve: { value: null }, uHd: { value: new THREE.Vector4() }, uHe: { value: new THREE.Vector4() }, uAz: { value: 0 }, uGs: { value: .5 }, uFlash: { value: new THREE.Vector3() }, uMoon: { value: new THREE.Vector3(0, 1, 0) }, uPhase: { value: .5 }, uWd: { value: new THREE.Vector2() }, uTime: U.uTime, tDetail: U.tDetail };
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false, uniforms: this.u,
      vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
      fragmentShader: `varying vec3 vD;uniform vec3 uZen,uHor,uSun,uSunC;uniform float uCover,uGrey,uStars,uDisc,uTime;uniform sampler2D tDetail,tDay,tEve;uniform vec4 uHd,uHe;uniform float uAz,uGs,uPhase;uniform vec3 uFlash,uMoon;uniform vec2 uWd;
      // HDRI lookup, turned and stretched so its sun sits where the game's sun is. x = sun u, y = sun height, z = exposure, w = mix
      vec3 hdr(sampler2D t,vec4 h,vec3 d,float az){vec2 n=(vec2(texture2D(tDetail,d.xz/(d.y+.35)*.9).a,texture2D(tDetail,d.xz/(d.y+.35)*.9+.5).a)-.5)*.055*smoothstep(.03,.3,d.y);float e=asin(clamp(d.y,0.,1.))+n.y;float w=e<uGs?e*h.y/uGs:h.y+(e-uGs)*(1.5708-h.y)/(1.5708-uGs);return texture2D(t,vec2(h.x+az+n.x*.6,clamp(1.-w/1.5708,.004,.996))).rgb*h.z;}
      float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
      float dens(vec2 p){float n=texture2D(tDetail,p*.09).g*.62+texture2D(tDetail,p*.31+.2).g*.27+texture2D(tDetail,p*1.1).a*.13;return n;}
      void main(){vec3 d=normalize(vD);float y=max(d.y,0.);float s=max(dot(d,uSun),0.);
        vec3 c=mix(uHor,uZen,1.-pow(1.-y,3.2)); c=mix(c,uHor,exp(-y*9.));
        c+=uSunC*(pow(s,6.)*.10+pow(s,60.)*.22+pow(s,900.)*1.6)*(1.-uGrey*.85)*uDisc;
        float hw=uHd.w+uHe.w;if(hw>.002){float az=(atan(d.z,d.x)-uAz)/6.28318;vec3 h=vec3(0.);if(uHd.w>.002)h+=hdr(tDay,uHd,d,az)*uHd.w;if(uHe.w>.002)h+=hdr(tEve,uHe,d,az)*uHe.w;h/=hw;h=mix(uHor,h,smoothstep(.0,.10,d.y)*.92+.08);c=mix(c,h,hw);}
        if(uStars>.01){vec3 q=d*190.;vec3 g=floor(q);float r=h3(g);float st=step(.9965,r)*smoothstep(.45,.0,length(fract(q)-.5));c+=st*uStars*(.4+.8*fract(r*917.))*(1.-uCover);}
        if(d.y>.004){vec2 p=d.xz/(d.y+.22)*.8+uWd;float t=mix(.68,.30,uCover);float n=dens(p);
          float a=smoothstep(t,t+.2,n);float l=clamp((n-dens(p+uSun.xz*.09))*4.5+.5,0.,1.);
          vec3 lit=mix(uHor*.75,uSunC*.42+uHor*.62,l*(1.-uGrey*.8)); lit=mix(lit,uHor*(.62+.5*(1.-n)),uGrey); lit+=uSunC*pow(s,8.)*.35*(1.-a*.6)*(1.-uGrey);
          c=mix(c,lit,a*smoothstep(.0,.16,d.y)*.94*(1.-uHd.w)*(1.-uHe.w*.45));}
        // The moon with its phase, and lightning inside the clouds
        float md=dot(d,uMoon);if(md>.9995&&uStars>.01){vec3 mx=normalize(cross(vec3(0.,1.,0.),uMoon)),my=cross(uMoon,mx);vec2 q=vec2(dot(d,mx),dot(d,my))/.0205;float r2=dot(q,q);if(r2<1.){float z=sqrt(1.-r2),pa=uPhase*6.28318;float lt=smoothstep(-.06,.12,q.x*sin(pa)-z*cos(pa));c+=vec3(1.,.96,.86)*(.03+lt*(1.5-.5*texture2D(tDetail,q*.17+.3).g*1.4))*uStars*(1.-uGrey)*(1.-uCover*.55);}}
        if(uFlash.x>.004){float az2=max(0.,dot(normalize(d.xz+1e-4),uFlash.yz));c+=vec3(.62,.72,1.)*uFlash.x*(.18+1.5*pow(az2,6.)*exp(-y*2.4)*(.4+dens(d.xz/(d.y+.3))));}
        c+=uSunC*smoothstep(.99985,.9999,s)*22.*(1.-uHd.w*.6)*(1.-uGrey)*uDisc;
        gl_FragColor=vec4(min(c,vec3(30.)),1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    });
    const geo = new THREE.SphereGeometry(1, 48, 32);
    this.dome = new THREE.Mesh(geo, mat); this.dome.frustumCulled = false; this.dome.renderOrder = FIRST.sky; /* last of the solid things: only where nothing hides it */ scene.add(this.dome);
    // Small scene used only to light everything from the sky
    this.envScene = new THREE.Scene(); const d2 = new THREE.Mesh(geo, mat); d2.scale.setScalar(50); d2.frustumCulled = false; this.envScene.add(d2);
    this.ground = new THREE.Mesh(new THREE.CircleGeometry(40, 32).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial()); this.ground.position.y = -1.2; this.envScene.add(this.ground);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.sun = new THREE.DirectionalLight(0xffffff, 4); this.sun.castShadow = true; this.sun.userData.store = true; scene.add(this.sun, this.sun.target); this.bounce = new THREE.HemisphereLight(0x000000, 0xffffff, 0); scene.add(this.bounce); this.far = new FarShade(scene);
    const sh = this.sun.shadow; sh.mapSize.set(2048, 2048); sh.bias = -.0004; sh.normalBias = .06; sh.camera.near = 10; sh.camera.far = 700; this.setShadowSize(75);
    scene.environmentIntensity = .85; scene.fog = new THREE.FogExp2(0xffffff, .0002); this.makeRain(scene);
  }
  get weather() { return this.air.auto ? 'auto' : this.air.kind; } set weather(k) { this.air.set(k); } get wet() { return this.air.wet; } set wet(v) { this.air.wet = v; }
  async load() { const h = this.h = await loadHDRI(); this.u.tDay.value = h.day.tex; this.u.tEve.value = h.sunset.tex; this.envAge = 1e9; this.sig = null; }
  setShadowSize(r) { this.shadowR = r; Object.assign(this.sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r }); this.sun.shadow.camera.updateProjectionMatrix(); }
  makeRain(scene) {
    const n = 5000, p = new Float32Array(n * 6), e = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) { const x = Math.random() * 40, y = Math.random() * 22, z = Math.random() * 40; p.set([x, y, z, x, y, z], i * 6); e[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aE', new THREE.BufferAttribute(e, 1));
    this.rainU = { uC: { value: new THREE.Vector3() }, uV: { value: new THREE.Vector3() }, uCol: { value: new THREE.Color() }, uA: { value: 0 }, uTime: U.uTime, uIn: { value: 0 }, uSn: { value: 0 }, uDen: { value: 1 }, uW: { value: new THREE.Vector2() }, uDr: { value: new THREE.Vector2() } };
    this.rain = new THREE.LineSegments(g, new THREE.ShaderMaterial({
      uniforms: this.rainU, transparent: true, depthWrite: false,
      vertexShader: 'attribute float aE;uniform vec3 uC,uV;uniform vec2 uW,uDr;uniform float uTime,uIn,uSn,uDen;varying float vA;void main(){vec3 b=vec3(40.,22.,40.);vec3 p=position;float id=fract(position.x*13.7+position.z*7.3);p.y-=uTime*mix(17.,1.7,uSn);p.xz+=uDr;if(uSn>.5)p.xz+=vec2(sin(uTime*1.7+id*40.),cos(uTime*1.3+id*31.))*.5;p=mod(p-uC,b)-b*.5+uC;vec3 dir=vec3(uW.x,-mix(17.,1.7,uSn),uW.y)-uV;p+=dir*aE*mix(.028*(.7+.5*id),.016,uSn);if(id>uDen)p.y-=500.;float d=length(p-cameraPosition);vA=smoothstep(uIn>.5?3.4:.8,uIn>.5?5.:2.5,d)*(1.-aE*.6);gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);}',
      fragmentShader: 'uniform vec3 uCol;uniform float uA;varying float vA;void main(){gl_FragColor=vec4(uCol,uA*vA);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}',
    }));
    this.rain.frustumCulled = false; this.rain.visible = false; scene.add(this.rain);
  }
  update(dt, focus, camera, vel, inCab, snap) {
    const A0 = this.air; if (snap) A0.snap(); A0.update(dt, this.hour, this.near); const fogNow = A0.fog, wnd = A0.wind, W0 = U.uWind.value, wk = 1 - Math.exp(-dt * 2.2); W0.x += (wnd.x - W0.x) * wk; W0.y += (wnd.z - W0.y) * wk;
    U.uWet.value = A0.wet; U.uRain.value = this.w.rain * A0.local.rain; U.uPool.value = A0.pool; U.uSnow.value = A0.white;
    const a = (this.hour - 6) / 12 * Math.PI, e = Math.sin(a) * .86, sun = this.u.uSun.value.set(Math.cos(a) * .85, e, .38).normalize(), sy = sun.y;
    let i = 1; while (i < KEYS.length - 1 && KEYS[i][0] < sy) i++;
    const A = KEYS[i - 1], B = KEYS[i], t = clamp((sy - A[0]) / (B[0] - A[0]), 0, 1), g = this.w.grey;
    let zen = mixA(A[1], B[1], t), hor = mixA(A[2], B[2], t), sc = mixA(A[3], B[3], t), pw = lerp(A[4], B[4], t);
    const lum = (hor[0] * .3 + hor[1] * .5 + hor[2] * .2) * .8, gr = [lum * .95, lum, lum * 1.06];
    zen = mixA(zen, gr.map(v => v * .8), g); hor = mixA(hor, gr, g);
    if (this.w.dust > .01) { const du = [lum * 1.25, lum * .92, lum * .58]; zen = mixA(zen, du, this.w.dust * .8); hor = mixA(hor, du, this.w.dust * .92); }
    const wE = this.h ? smooth(-.1, .0, sy) * (1 - smooth(.2, .4, sy)) * (1 - g) : 0, wD = this.h ? smooth(.2, .4, sy) * (1 - g) : 0;
    if (this.h) { const D = this.h.day, S = this.h.sunset, ex = .55 + .45 * smooth(-.04, .1, sy); this.u.uHd.value.set(D.u, D.el, 1, wD); this.u.uHe.value.set(S.u, S.el, ex, wE); this.u.uAz.value = Math.atan2(sun.z, sun.x); this.u.uGs.value = Math.max(.05, Math.asin(sy)); const m = [.72, .47, .36].map(v => v * ex); hor = mixA(mixA(hor, D.hor, wD * .75), m, wE * .7); }
    this.u.uZen.value.setRGB(...zen); this.u.uHor.value.setRGB(...hor);
    const day = smooth(-.03, .08, sy); this.day = day; U.uNight.value = 1 - smooth(-.02, .16, sy) * (1 - g * .35);
    this.u.uSunC.value.setRGB(...sc).multiplyScalar(smooth(-.14, .04, sy)); this.u.uDisc.value = smooth(-.06, .0, sy);
    this.u.uCover.value = this.w.cover; this.u.uGrey.value = g; this.u.uStars.value = 1 - smooth(-.2, -.05, sy);
    const L = this.sun; L.color.setRGB(...sc); const veil = 1 - .5 * smooth(.42, .62, this.w.cover) * (1 - g) * smooth(-.15, .25, noise(A0.t / 26, 3.3) + noise(A0.t / 9, 8.1) * .4); L.intensity = pw * (1 - g * .9) * veil + A0.flash * 2.4; if (sy <= -.02) L.intensity *= .45 + .65 * (.5 - .5 * Math.cos(this.phase * 6.2832)); L.color.lerp(FL, clamp(A0.flash * 1.5, 0, 1)); { /* sunlight that comes back up from the road and the soil */ const B = this.bounce, C = L.color; B.groundColor.setRGB(C.r, C.g * .86, C.b * .68); B.intensity = L.intensity * Math.max(0, sy) * .22; } this.scene.environmentIntensity = .95 * (1 + .4 * smooth(-.08, .02, sy) * (1 - smooth(.10, .30, sy)) * (1 - g)) * (1 + A0.flash * (1.2 + 5 * (1 - this.day))); this.u.uFlash.value.set(A0.flash, A0.bolt ? Math.cos(A0.bolt.a) : 1, A0.bolt ? Math.sin(A0.bolt.a) : 0);
    this.phase = ((this.day0 ?? 1) + this.hour / 24) / 29.53 % 1; const ma = a + Math.PI * (1 + .16 * (this.phase * 2 - 1)), mo = this.u.uMoon.value.set(Math.cos(ma) * .8, Math.max(.16, Math.sin(ma) * .8), -.42).normalize(); this.u.uPhase.value = this.phase; this.u.uWd.value.x += dt * (.0008 + wnd.x * .00022); this.u.uWd.value.y += dt * wnd.z * .00022; const dir = sy > -.02 ? sun : (this._m ??= new THREE.Vector3()).copy(mo); if (sy > -.02) { this._d = (this._d ?? new THREE.Vector3()).copy(sun); this._d.y = Math.max(this._d.y, .06); this._d.normalize(); }
    // Steady shadows: the light turns in small steps, and the picture it takes moves by whole texels along its own axes, so edges do not crawl while the truck drives
    const want = sy > -.02 ? this._d : dir, use = this._u ??= new THREE.Vector3().copy(want); if (snap || use.dot(want) < .9999985) use.copy(want);
    { const t = this.shadowR * 2 / L.shadow.mapSize.x, rx = this._r ??= new THREE.Vector3(), up = this._p ??= new THREE.Vector3(); rx.set(use.z, 0, -use.x).normalize(); up.crossVectors(use, rx); const fo = this.hold?.(focus) ?? focus, a = Math.round(fo.dot(rx) / t) * t, b = Math.round(fo.dot(up) / t) * t, c = Math.round(fo.dot(use) / 4) * 4; L.target.position.set(0, 0, 0).addScaledVector(rx, a).addScaledVector(up, b).addScaledVector(use, c); L.position.copy(L.target.position).addScaledVector(use, 330); }
     { const e = camera.matrixWorld.elements, l = Math.hypot(e[8], e[10]) || 1; this.far.update(dt, focus, use, this._a = { x: -e[8] / l, z: -e[10] / l }, this.veg, snap); }
    this.scene.fog.color.setRGB(...hor); this.scene.fog.density = fogNow * (.8 + (1 - day) * .4);
    this.dome.position.copy(camera.position);
    const sn = this.w.snow, r = Math.max(this.w.rain, sn) * A0.local.rain; this.rain.visible = r > .05; { const q = this.rainU; q.uSn.value = sn > this.w.rain ? 1 : 0; q.uDen.value = clamp(.12 + r * .95, 0, 1) * (this.drops ?? 1); q.uW.value.set(wnd.x, wnd.z).multiplyScalar(.8); q.uDr.value.x = (q.uDr.value.x + q.uW.value.x * dt) % 40; q.uDr.value.y = (q.uDr.value.y + q.uW.value.y * dt) % 40; } if (this.rain.visible) { this.rainU.uC.value.copy(camera.position); this.rainU.uV.value.copy(vel).multiplyScalar(.75); this.rainU.uCol.value.setRGB(...hor.map(v => v * 1.5 + .06)); this.rainU.uA.value = (.2 + r * .16) * (sn > this.w.rain ? 2.4 : 1); this.rainU.uIn.value = inCab ? 1 : 0; }
    this.envAge += dt; const sig = this.hour * 4 + g * 6;
    if (snap || (Math.abs(sig - (this.sig ?? 99)) > .5 && this.envAge > 1.5)) { this.sig = sig; this.envAge = 0; this.ground.material.color.setRGB(...hor.map((v, q) => v * [.22, .24, .16][q] + zen[q] * .1)); const old = this.rt; this.rt = this.pmrem.fromScene(this.envScene, 0, .1, 100); this.scene.environment = this.rt.texture; old?.dispose(); }
  }
}
