// Working mirrors. For each glass the scene is drawn once more from the place where the driver's eye appears behind that glass,
// so what shows depends on the seat, the head, the glass angle and its curve. Nothing is a stored picture.
import * as THREE from 'three';
import { U, clamp, wrapAngle } from '../util.js';
const RANK = (a, b) => b.rank - a.rank;

// Width of each picture in pixels, pictures drawn per frame, how far they reach, edge smoothing
const QUAL = [{ w: 112, per: .34, far: 240, aa: 0 }, { w: 128, per: .5, far: 350, aa: 2 }, { w: 192, per: 1, far: 700, aa: 2 }, { w: 288, per: 2, far: 1400, aa: 4 }, { w: 432, per: 9, far: 4000, aa: 4 }];
const RAY = Array.from({ length: 16 }, () => new THREE.Vector3()), RIM = RAY.map(() => new THREE.Vector3()), V = new THREE.Vector3(), W = new THREE.Vector3(), E = new THREE.Vector3(), C = new THREE.Vector3(), N = new THREE.Vector3(), R3 = new THREE.Vector3(), Q = new THREE.Quaternion(), QI = new THREE.Quaternion(), M = new THREE.Matrix4(), EU = new THREE.Euler(0, 0, 0, 'YXZ');

// Curved glass: a cap of a sphere, bulging towards the driver (local -z)
export function glassGeo(w, h, R, round = .02) {
  const nx = 12, ny = 12, pos = [], idx = []; for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { let x = (i / nx - .5) * w, y = (j / ny - .5) * h; const cx = w / 2 - round, cy = h / 2 - round, ax = Math.abs(x) - cx, ay = Math.abs(y) - cy; if (ax > 0 && ay > 0) { const d = Math.hypot(ax, ay); if (d > round) { x = Math.sign(x) * (cx + ax / d * round); y = Math.sign(y) * (cy + ay / d * round); } } pos.push(x, y, R - Math.sqrt(R * R - x * x - y * y)); }
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const a = j * (nx + 1) + i, b = a + 1, c = a + nx + 1, d = c + 1; idx.push(a, c, b, b, c, d); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// Looks up the drawn picture along the ray that really leaves the curved glass at this pixel
const FS = `uniform sampler2D tM;uniform vec4 uF;uniform vec3 uE,uV,uG;uniform mat3 uB;uniform vec2 uS;uniform float uR,uCam,uDim,uRain,uHud,uLit,uAsp;varying vec3 vP;varying vec2 vUv;
  float h1(vec2 p){return fract(sin(dot(p,vec2(41.3,289.1)))*43758.5453);}
  void main(){vec2 uv;float edge=1.,al=1.;vec3 P=vP;
    if(uHud>.5){vec2 q=abs(vUv-.5)*vec2(uAsp,1.),b=vec2(uAsp,1.)*.5;float r=.055,d=length(max(q-b+r,0.))-r;al=1.-smoothstep(-.006,.0,d);edge=smoothstep(-.012,-.02,d);P=vec3((.5-vUv.x)*uG.x,(vUv.y-.5)*uG.y,0.);P.z=uR-sqrt(max(uR*uR-dot(P.xy,P.xy),0.));}
    if(uCam>.5)uv=vec2(1.-vUv.x,vUv.y);
    else{vec3 n=(P-vec3(0.,0.,uR))/uR,d=normalize(P-uE);
      if(uRain>.05){vec2 g=P.xy*95.,id=floor(g);float h=h1(id);vec2 f=fract(g)-.5-(vec2(h1(id+3.),h1(id+7.))-.5)*.5;float rr=.16+.22*h1(id+1.);float k=step(h,uRain*.34)*smoothstep(rr,rr*.6,length(f));n=normalize(n+vec3(f*k*1.6,0.));}
      vec3 r=reflect(d,n),q=(P+r*8.-uV)*uB;vec2 t=q.xy/max(-q.z,.001);uv=(t-uF.xz)/(uF.yw-uF.xz);}
    vec3 c=texture2D(tM,clamp(uv,vec2(.002),vec2(.998))*uS).rgb*uDim;
    if(uHud<.5&&uCam<.5){vec2 m=smoothstep(vec2(.5),vec2(.47),abs(P.xy/uG.xy));c*=.45+.55*m.x*m.y;}
    c=mix(vec3(.006),c,edge*uLit);gl_FragColor=vec4(c,al);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`;
const material = hud => new THREE.ShaderMaterial({ transparent: hud, depthTest: !hud, depthWrite: !hud, side: 2, uniforms: { tM: { value: null }, uF: { value: new THREE.Vector4(-1, 1, -1, 1) }, uE: { value: new THREE.Vector3(0, 0, -1) }, uV: { value: new THREE.Vector3() }, uB: { value: new THREE.Matrix3() }, uG: { value: new THREE.Vector3(1, 1, 1) }, uS: { value: new THREE.Vector2(1, 1) }, uR: { value: 1 }, uCam: { value: 0 }, uDim: { value: .9 }, uRain: U.uRain, uHud: { value: hud ? 1 : 0 }, uLit: { value: 0 }, uAsp: { value: 1 } }, vertexShader: 'varying vec3 vP;varying vec2 vUv;void main(){vP=position;vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: FS });

export class MirrorManager {
  // o: { renderer, scene, cams, prefs, uH (point size uniform), begin(level, eye), end() }: the last two make the scene lighter for these small pictures
  constructor(o) { Object.assign(this, o); this.cam = new THREE.PerspectiveCamera(); this.credit = 0; this.scale = this.rate = 1; this.q = 1; this.drawn = 0; this.count = 0; this.hud = new THREE.Scene(); this.ortho = new THREE.OrthographicCamera(0, 1, 1, 0, -1, 1); this.quad = new THREE.PlaneGeometry(1, 1); this.boxes = {}; this.eye0 = new THREE.Vector3(); this.on = []; }
  // Make the live material for each glass of a truck. Pictures are only made once a glass is first seen
  attach(rig) { this.rig = rig; for (const f of rig.faces) { if (!f.mat) { f.mat = material(false); const u = f.mat.uniforms; u.uR.value = f.R ?? 1; u.uCam.value = f.lens ? 1 : 0; u.uDim.value = f.lens ? 1 : .9; u.uG.value.set(f.w, f.h, 1); f.age = 9; f.v = new THREE.Vector3(); f.e = new THREE.Vector3(); f.fr = new THREE.Vector4(-1, 1, -1, 1); f.q = new THREE.Quaternion(); f.b = new THREE.Matrix3(); } } this.aim(); }
  release(rig) { for (const f of rig?.faces ?? []) { f.rt?.dispose(); f.rt = null; f.ready = false; f.mat && (f.mat.uniforms.uLit.value = 0); } }
  get level() { return this.q; }
  // With automatic quality the pictures shrink, then come half as often, when the game runs slowly. Returns whether there was anything to save
  ease(d) { if (d > 0) { if (this.rate < 1) this.rate = Math.min(1, this.rate + .25); else this.scale = Math.min(1, this.scale + .1); return true; } if (!this.on.length) return false; if (this.scale > .61) this.scale = Math.max(.6, this.scale - .2); else if (this.rate > .5) this.rate = .5; else return false; return true; }
  quality(q, often = 1) { this.q = q; this.often = often; this.scale = this.rate = 1; for (const f of this.rig?.faces ?? []) f.age = 9; }
  size(f) { const L = QUAL[this.level], big = f.wide ? .8 : 1, w = Math.round(L.w * big), h = Math.round(w * f.h / f.w); if (f.rt && f.rt.width === w && f.rt.height === h && f.rt.samples === L.aa) return; f.rt?.dispose(); f.rt = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, samples: L.aa, generateMipmaps: false }); f.age = 9; f.mat.uniforms.tM.value = f.rt.texture; }

  // Turn every glass so that the driver sees back along the truck, then add the player's own adjustment.
  // fit: eye position the glasses were set for. It stays when the seat moves, until the player sets the mirrors again
  aim(refit) {
    const rig = this.rig, T = this.prefs.truck(rig.id); if (refit) { const e = this.cams.cams.cabin.seatEye(V); T.fit = [e.x, e.y, e.z].map(v => +v.toFixed(3)); if (refit === 'all') for (const k in T.glass) T.glass[k] = [0, 0]; }
    const S = rig.spec.cabin; E.set(...(T.fit ?? S.eye)); if (Math.sign(E.x) !== Math.sign(S.eye[0])) E.x *= -1; rig.cab.updateWorldMatrix(true, true); M.copy(rig.cab.matrixWorld).invert();
    for (const f of rig.faces) { const g = T.glass[f.key] ?? [0, 0]; if (f.lens) { f.pivot.rotation.set(-f.out[1] + g[1], f.side * -f.out[0] + g[0], 0, 'YXZ'); continue; } f.pivot.getWorldPosition(C).applyMatrix4(M); if (f.at) N.set(...f.at).sub(C).normalize(); else N.set(f.side * Math.sin(f.out[0]) * Math.cos(f.out[1]), -Math.sin(f.out[1]), -Math.cos(f.out[0]) * Math.cos(f.out[1])); N.add(V.copy(E).sub(C).normalize()).normalize(); f.pivot.parent.getWorldQuaternion(Q); rig.cab.getWorldQuaternion(QI).invert(); QI.multiply(Q).invert(); N.applyQuaternion(QI); f.pivot.rotation.set(Math.asin(clamp(N.y, -1, 1)) + g[1], Math.atan2(-N.x, -N.z) + g[0], 0, 'YXZ'); }
  }
  // Camera behind the glass for an eye at E (world space). Returns false when the eye cannot see the glass front
  place(f, eye) {
    const c = this.cam, p = f.pivot; p.updateWorldMatrix(true, false); if (f.lens) { p.matrixWorld.decompose(c.position, c.quaternion, V); const t = Math.tan(f.fov / 2 * Math.PI / 180), a = f.w / f.h; f.fr.set(-t * a, t * a, -t, t); c.near = .12; }
    else {
      f.e.copy(eye); p.worldToLocal(f.e); const d = -f.e.z; if (d < .05) return false; const F = f.R / 2, m = F / (d + F); f.v.set(f.e.x * m, f.e.y * m, d * m); const w = f.w / 2, h = f.h / 2;
      // Follow the rays that leave the rim of the glass, look along their middle and open the picture just far enough for all of them
      N.set(0, 0, 0); for (let i = 0; i < 16; i++) { const s = i / 4, k = Math.floor(s), u = (s - k) * 2 - 1, x = [u, 1, -u, -1][k] * w, y = [-1, u, 1, -u][k] * h, z = f.R - Math.sqrt(f.R * f.R - x * x - y * y), D = RAY[i], g = RIM[i].set(x, y, z).sub(f.v); W.set(x, y, z).sub(f.e).normalize(); V.set(x, y, z - f.R).divideScalar(f.R); W.addScaledVector(V, -2 * W.dot(V)); D.copy(W).multiplyScalar(8).add(g).normalize(); N.add(D); }
      N.normalize(); R3.set(0, 1, 0).cross(V.copy(N).negate()).normalize(); W.crossVectors(V, R3); M.makeBasis(R3, W, V); f.q.setFromRotationMatrix(M); f.b.set(R3.x, W.x, V.x, R3.y, W.y, V.y, R3.z, W.z, V.z);
      let l = 1e9, r = -1e9, b = 1e9, t = -1e9, near = 1e9; for (let i = 0; i < 16; i++) { const D = RAY[i], z = Math.max(D.dot(N), .05), a = D.dot(R3) / z, e = D.dot(W) / z; l = Math.min(l, a); r = Math.max(r, a); b = Math.min(b, e); t = Math.max(t, e); near = Math.min(near, RIM[i].dot(N)); }
      f.fr.set(Math.max(l, -6), Math.min(r, 6), Math.max(b, -6), Math.min(t, 6)); p.matrixWorld.decompose(c.position, c.quaternion, V); c.quaternion.multiply(f.q); c.position.copy(f.v); p.localToWorld(c.position); c.near = Math.max(.05, near);
    }
    const n = c.near, x = f.fr; c.far = QUAL[this.level].far; c.projectionMatrix.makePerspective(x.x * n, x.y * n, x.w * n, x.z * n, n, c.far, THREE.WebGLCoordinateSystem); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); c.updateMatrixWorld(true); return true;
  }
  // Which glasses can be seen from this camera, and how large they are in the picture
  // The pictures so far are of another place: draw them all again next time
  fresh() { for (const f of this.rig?.faces ?? []) (f.from ??= new THREE.Vector3()).setScalar(1e7); }
  look(cam, inside) {
    const L = this.on; L.length = 0; const hud = this.prefs.all.mirHud, reach = inside ? 9 : 7.5; for (const f of this.rig.faces) {
      f.hud = !!hud && !f.extra; f.see = 0; const s = f.screen ?? f.pivot; s.getWorldPosition(C); const d = C.distanceTo(cam.position); if (d < reach && f.shown !== false) { V.copy(C).applyMatrix4(cam.matrixWorldInverse); const r = Math.max(f.w, f.h) * .7, z = -V.z; if (z > .02) { const px = cam.projectionMatrix.elements[0], py = cam.projectionMatrix.elements[5]; if (Math.abs(V.x) * px < z + r * px && Math.abs(V.y) * py < z + r * py) f.see = r * py / z; } if (f.see && !f.screen) { W.copy(cam.position); s.worldToLocal(W); if (W.z > -.04) f.see = 0; } }
      if (f.see || f.hud) L.push(f); f.useSeat = f.hud && !inside; }
    return L;
  }
  // How often pictures are needed now, and on which side. Reversing and a bent trailer need fresh ones, above all on the side where the trailer shows; standing still with nothing moving around needs few
  need() {
    const N1 = this.want ??= { k: 1, side: 0, boost: 1, left: 1, right: 1, rev: false }, t = this.cams.truck, rev = t.gear < 0 || t.v < -.25, art = t.trailerOn ? wrapAngle(t.tyaw - t.yaw) : 0, near = this.near?.(); N1.rev = rev; N1.side = Math.abs(art) > .10 ? -Math.sign(art) : Math.abs(t.steer) > .06 ? Math.sign(t.steer) : 0; N1.boost = rev ? 2 : 1.5; N1.left = near?.left ? 1.35 : 1; N1.right = near?.right ? 1.35 : 1;
    N1.k = rev ? [2, 2, 1.5, 1, 1][this.level] /* from High on every glass is fresh already */ : Math.abs(t.v) < .05 && !near?.moving && this.level < 4 && !this.prefs.all.mirHud ? .5 : 1; return N1;
  }
  // Draw the glasses that need it most. Older and larger pictures go first
  draw(cam, dt, inside) {
    const r = this.renderer, rig = this.rig; rig.cab.updateWorldMatrix(true, true); const L = this.look(cam, inside), G = QUAL[this.level]; this.drawn = 0; for (const f of rig.faces) { f.age += 1; f.mat.uniforms.uE.value.copy(cam.position); if (!f.screen) f.pivot.worldToLocal(f.mat.uniforms.uE.value); }
    if (!L.length) { this.credit = 0; return 0; } const need = this.need(), per = G.per * (this.often ?? 1) * need.k; this.credit = Math.min(this.credit + Math.min(per, L.length) * this.rate * Math.min(1, dt * 60), Math.max(1, Math.ceil(per))); /* never more often than 60 times a second */ let n = Math.floor(this.credit), old = 0, far = 0; for (const f of L) { if (f.from && f.from.distanceToSquared(cam.position) > 3600) far++; else if (f.age > 90) old++; } /* a picture from another place, or from before the driver looked away, is replaced at once */ if (n < 1 && !old && !far) return 0; this.credit = Math.max(0, this.credit - n); n = Math.max(n, far + Math.min(old, 2)); if (far) for (const f of L) if (f.from?.distanceToSquared(cam.position) > 3600) f.age = 1e4;
    for (const f of L) f.rank = f.age * (f.hud ? 1.5 : .25 + f.see) * f.weight * (f.side === need.side ? need.boost : 1) * (f.side > 0 ? need.left : need.right) * (need.rev && f.wide ? .7 : 1); L.sort(RANK); n = Math.min(n, L.length); const H1 = r.domElement.height;
    const auto = r.shadowMap.autoUpdate, refl = U.uReflOn.value, uh = this.uH.value, s = this.scale; r.shadowMap.autoUpdate = false; U.uReflOn.value = 0; this.begin(this.level, cam.position); rig.mirrorPass(true, this.level);
    for (let i = 0; i < n; i++) { const f = L[i]; this.size(f); if (f.useSeat) { this.cams.cams.cabin.seatEye(this.eye0); this.eye0.applyMatrix4(rig.cab.matrixWorld); } if (!this.place(f, f.useSeat ? this.eye0 : cam.position)) continue; const rt = f.rt, seen = f.hud || !f.see ? 1 : clamp(Math.ceil(f.w / Math.max(f.w, f.h) / .7 * f.see * H1 / rt.width * 1.5 * 8) / 8, .5, 1) /* a glass that is small on the screen needs no more dots than it shows */, q = s * seen, w = Math.max(8, Math.round(rt.width * q)), h = Math.max(8, Math.round(rt.height * q)); rt.viewport.set(0, 0, w, h); rt.scissor.set(0, 0, w, h); rt.scissorTest = q < 1; this.uH.value = h * this.cam.projectionMatrix.elements[5] / 1.8; r.setRenderTarget(rt); r.render(this.scene, this.cam); const u = f.mat.uniforms; u.uF.value.copy(f.fr); u.uB.value.copy(f.b); u.uV.value.copy(f.v); u.uS.value.set(w / rt.width, h / rt.height); u.uLit.value = 1; if (!f.ready) { f.ready = true; f.face.material = f.mat; } f.seat = f.useSeat; f.age = 0; (f.from ??= new THREE.Vector3()).copy(cam.position); this.drawn++; this.count++; }
    r.setRenderTarget(null); rig.mirrorPass(false); this.end(); r.shadowMap.autoUpdate = auto; U.uReflOn.value = refl; this.uH.value = uh; return this.drawn;
  }
  // The same pictures at the edges of the screen. extra: more pictures, [{ key, tex, x, y, w, h, flip }], in pixels from the top left
  overlay(W1, H1, extra = []) {
    this.side = 0; const r = this.renderer, list = [...extra]; if (this.prefs.all.mirHud) { const L = this.lay, k = (L?.k ?? clamp(H1 / 900, .5, 1.3) * Math.min(1, W1 / 900 + .15)) * this.prefs.all.mirSize, w = 150 * k, m = 14; this.side = w + m; for (const s of [1, -1]) { let yy = (s > 0 ? L?.l : L?.r) ?? 124; for (const f of this.rig.faces) if (f.side === s && f.hud && f.ready && f.rt && !(L?.main && f.wide)) { const h = w * f.h / f.w; list.push({ key: 'm' + f.key, f, x: s > 0 ? m : W1 - m - w, y: yy, w, h }); yy += h + 6; } } }
    for (const k in this.boxes) this.boxes[k].visible = false; if (!list.length) return 0; const o = this.ortho; o.right = W1; o.top = H1; o.updateProjectionMatrix();
    for (const q of list) { const b = this.boxes[q.key] ??= (() => { const b = new THREE.Mesh(this.quad, material(true)); b.frustumCulled = false; this.hud.add(b); return b; })(), u = b.material.uniforms; b.visible = true; b.position.set(q.x + q.w / 2, H1 - q.y - q.h / 2, 0); b.scale.set(q.w, q.h, 1); u.uAsp.value = q.w / q.h; u.uLit.value = 1;
      if (q.f) { const f = q.f, s = f.mat.uniforms; u.tM.value = f.rt.texture; u.uF.value.copy(s.uF.value); u.uV.value.copy(s.uV.value); u.uB.value.copy(s.uB.value); u.uS.value.copy(s.uS.value); u.uG.value.copy(s.uG.value); u.uR.value = f.R ?? 1; u.uCam.value = f.lens ? 1 : 0; u.uE.value.copy(f.e); u.uDim.value = f.lens ? 1 : .92; } else { u.tM.value = q.tex; u.uCam.value = 1; u.uS.value.set(1, 1); u.uDim.value = 1; } }
    const ac = r.autoClear; r.autoClear = false; r.setRenderTarget(null); r.render(this.hud, o); r.autoClear = ac; return list.length;
  }
  dispose() { this.release(this.rig); for (const k in this.boxes) this.boxes[k].material.dispose(); }
}
