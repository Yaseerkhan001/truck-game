// Far shadows: a second, coarse shadow map of the sun for everything beyond the sharp one around the truck. It is redrawn only when the
// truck has moved on or the sun has turned. Distant trees are flat pictures, so simple crowns stand in for them in this map.
import * as THREE from 'three';
import { news } from './stored.js';
const C = THREE.ShaderChunk, LINE = 'directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ]';
{ const s = C.lights_fragment_begin, a = s.indexOf(LINE), b = s.indexOf('\n', a); if (a > 0) { const near = s.slice(a, b), one = n => `getShadow( directionalShadowMap[ ${n} ], directionalLightShadows[ ${n} ].shadowMapSize, directionalLightShadows[ ${n} ].shadowIntensity, directionalLightShadows[ ${n} ].shadowBias, directionalLightShadows[ ${n} ].shadowRadius, vDirectionalShadowCoord[ ${n} ] )`;
  C.lights_fragment_begin = s.slice(0, a) + `#if NUM_DIR_LIGHT_SHADOWS > 1
		#if UNROLLED_LOOP_INDEX == 0
		if ( directLight.visible && receiveShadow ) { vec2 sE = abs( vDirectionalShadowCoord[ 0 ].xy - .5 ) * 2.; float sK = smoothstep( .84, .97, max( sE.x, sE.y ) ); float sN = sK < 1. ? ${one(0)} : 1.; float sF = sK > 0. ? ${one(1)} : 1.; directLight.color *= mix( sN, sF, sK ); }
		#endif
		#else
		${near}
		#endif` + s.slice(b); } }
// Lamps that are switched off, and surfaces outside the cone or reach of a lamp, skip the costly part of the light. The picture is the same
{ let s = C.lights_fragment_begin; const on = (pick, info) => { const a = s.indexOf(pick); if (a < 0) return; const b = s.indexOf('RE_Direct( directLight', a), e = s.indexOf(';', b) + 1, v = pick.slice(0, pick.indexOf(' ')); s = s.slice(0, a) + pick + ` if ( ${v}.color.g > 0. ) {` + s.slice(a + pick.length, b) + 'if ( directLight.visible ) ' + s.slice(b, e) + ' }' + s.slice(e); }; on('pointLight = pointLights[ i ];'); on('spotLight = spotLights[ i ];'); C.lights_fragment_begin = s; }
export class FarShade {
  constructor(scene) { const L = this.light = new THREE.DirectionalLight(0x000000, 0), s = L.shadow; s.mapSize.set(2048, 2048); s.bias = -.0012; s.normalBias = .6; s.camera.near = 10; s.camera.far = 1500; s.autoUpdate = false; this.R = 430; Object.assign(s.camera, { left: -this.R, right: this.R, top: this.R, bottom: -this.R }); s.camera.updateProjectionMatrix(); L.castShadow = false; this.dir = new THREE.Vector3(); this.at = new THREE.Vector3(1e9, 0, 0); this.age = 9; this.count = 0; scene.add(L, L.target); }
  // Fewer dots for slower devices: the picture is soft anyway
  size(n) { const s = this.light.shadow; if (s.mapSize.x === n) return; s.mapSize.set(n, n); s.map?.dispose(); s.map = null; this.at.x = 1e9; this.age = 9; }
  get on() { return this.light.castShadow; } set on(v) { if (this.light.castShadow !== v) { this.light.castShadow = v; this.at.x = 1e9; } }
  // dir: towards the sun. ahead: unit vector of the view
  update(dt, focus, dir, ahead, veg, force) { this.age += dt; if (this.fresh) { this.fresh = false; veg?.shade?.(false); } if (!this.on) return; const x = focus.x + ahead.x * 170, z = focus.z + ahead.z * 170; const fresh = news.far < this.R + 60; if (!force && (this.age < .7 || (!fresh && Math.hypot(x - this.at.x, z - this.at.z) < 38 && this.dir.dot(dir) > .99985))) return; news.far = 1e9; const L = this.light, q = this.R * 2 / L.shadow.mapSize.x * 4; this.age = 0; this.at.set(x, focus.y, z); this.dir.copy(dir); L.target.position.set(Math.round(x / q) * q, focus.y, Math.round(z / q) * q); L.position.copy(L.target.position).addScaledVector(dir, 750); L.shadow.needsUpdate = true; veg?.shade?.(true); this.fresh = true; this.count++; }
}
