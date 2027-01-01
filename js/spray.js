// GPU particles thrown up by the tyres: a soft mist plus fast droplets. Each particle is written once; the shader moves it.
import * as THREE from 'three';
import { U, clamp } from './util.js';
export class Spray {
  constructor(scene, world, uH) {
    this.w = world; this.N = 3200; this.i = 0; this.dirty = [1e9, -1]; const g = this.g = new THREE.BufferGeometry(), A = n => { const a = new THREE.BufferAttribute(new Float32Array(this.N * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.p = A(3); this.v = A(4); this.t = A(3); g.setAttribute('position', this.p); g.setAttribute('aV', this.v); g.setAttribute('aT', this.t); this.t.array.fill(-99); this.u = { uTime: U.uTime, uH, uCol: { value: new THREE.Color() }, uGlow: { value: 0 } };
    const m = this.m = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false,
      vertexShader: `attribute vec4 aV;attribute vec3 aT;uniform float uTime,uH;varying float vA,vK;void main(){float a=(uTime-aT.x)/aV.w;vK=aT.z;if(a<0.||a>=1.){gl_Position=vec4(2.,2.,2.,1.);gl_PointSize=0.;vA=0.;return;}float s=a*aV.w;vec3 p=position;
        if(aT.z>.5)p+=aV.xyz*s-vec3(0.,4.9*s*s,0.);else{float k=(1.-exp(-2.2*s))/2.2;p+=aV.xyz*k+vec3(.25*s,.12*s,.1*s);}
        vec4 q=viewMatrix*vec4(p,1.);gl_Position=projectionMatrix*q;float z=max(-q.z,.3);gl_PointSize=min(aT.y*(aT.z>.5?1.:.55+a*2.6)*uH/z,320.);vA=(aT.z>.5?.62*(1.-a):.17*smoothstep(0.,.1,a)*(1.-a)*(1.-a))*smoothstep(.8,3.5,z);}`,
      fragmentShader: `uniform vec3 uCol;varying float vA,vK;void main(){vec2 c=gl_PointCoord-.5;float r=length(vK>.5?c*vec2(2.6,1.):c)*2.;gl_FragColor=vec4(uCol*(vK>.5?1.7:1.),max(0.,1.-r*r)*vA);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }` })); m.frustumCulled = false; m.renderOrder = 3; scene.add(m); this.q = new Map(); this.rate = 0;
  }
  emit(x, y, z, vx, vy, vz, life, size, kind) { const i = this.i; this.i = (i + 1) % this.N; this.p.setXYZ(i, x, y, z); this.v.setXYZW(i, vx, vy, vz, life); this.t.setXYZ(i, U.uTime.value - Math.random() * .016, size, kind); this.n++; }
  tyre(key, dt, x, z, yaw, v, amount, side) { // rate and throw both rise with speed
    const s = Math.abs(v), k = clamp(s / 22, 0, 1.3); if (s < 1.2) return; let n = (this.q.get(key) ?? Math.random()) + dt * amount * (this.k ?? 1) * (6 + 95 * k ** 1.5); const S = Math.sin(yaw), C = Math.cos(yaw), y = this.w.ground(x, z);
    while (n > 1) { n--; const r = Math.random, drop = r() < .42, back = v * (drop ? .1 + r() * .45 : .55), out = side * (.4 + r() * 1.6) * (.4 + k) + (r() - .5) * .8, up = (drop ? 1 + r() * 3.4 : .5 + r() * 1.5) * (.35 + k); this.emit(x + (r() - .5) * .3 - S * .45, y + .1 + r() * .22, z + (r() - .5) * .3 - C * .45, S * back + C * out, up, C * back - S * out, drop ? .45 + r() * .4 : .7 + r() * .9 * (.5 + k), drop ? .035 + r() * .04 : .45 + r() * .45, drop ? 1 : 0); } this.q.set(key, n);
  }
  update(dt, truck, traffic, cam, col, night) {
    this.n = 0; const t = truck, fd = Math.abs(t.v) > .8 && !!this.w.ford?.(t.x, t.z), wet = fd ? 1 : this.w.wet(), from = this.i; if (fd || wet > .12 && truck.offroad < .6) {
      const s = Math.sin(t.yaw), c = Math.cos(t.yaw); let k = 0; for (const [f, o] of t.spec.tyres.filter(q => !q[3] || t.lift < .5)) this.tyre(k++, dt, t.x + s * f + c * o, t.z + c * f - s * o, t.yaw, t.v, wet, Math.sign(o));
      if (t.trailerOn) { const [hx, hz] = t.hitch(), S = Math.sin(t.tyaw), C = Math.cos(t.tyaw); for (const f of t.T.axles) for (const o of [.93, -.93]) this.tyre(k++, dt, hx + S * f + C * o, hz + C * f - S * o, t.tyaw, t.v, wet, Math.sign(o)); }
      for (const q of traffic.list) if (q.x != null && Math.hypot(q.x - cam.x, q.z - cam.z) < 85) { const S = Math.sin(q.yaw), C = Math.cos(q.yaw), one = q.d.wid < 1, big = q.d.len > 7 ? .8 : .45; for (const w of q.d.w) for (const o of one ? [0] : [-1, 1]) this.tyre(q.d.g.uuid + w.position.z + o, dt, q.x + S * w.position.z + C * o * q.d.wid * .42, q.z + C * w.position.z - S * o * q.d.wid * .42, q.yaw, q.v, wet * big, o); }
    }
    this.u.uCol.value.copy(col).multiplyScalar(1.05).addScalar(.012 + night * .02); if (this.n) for (const a of [this.p, this.v, this.t]) { const end = from + this.n; if (this.n >= this.N) a.addUpdateRange(0, this.N * a.itemSize); else if (end <= this.N) a.addUpdateRange(from * a.itemSize, this.n * a.itemSize); else { a.addUpdateRange(from * a.itemSize, (this.N - from) * a.itemSize); a.addUpdateRange(0, (end - this.N) * a.itemSize); } a.needsUpdate = true; }
    this.rate = this.n / Math.max(dt, 1e-3); if (this.q.size > 400) this.q.clear();
  }
}
