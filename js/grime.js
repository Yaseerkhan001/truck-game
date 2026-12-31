// Road dust and splash dirt for painted bodies: thick near the road, thin on flat tops, in streaks on the sides, darker when wet.
import { U } from './util.js';
export const GRIME = { value: .30 };
// low: dirt near the road, top: dust on upper faces. The material keeps its own shader patches
export function grimy(m, { low = 1, top = .3, key = '' } = {}) {
  if (m.userData.grimy) return m; m.userData.grimy = true; const was = m.onBeforeCompile, k0 = m.customProgramCacheKey;
  m.onBeforeCompile = function (s, r) {
    was?.call(this, s, r); Object.assign(s.uniforms, { uGrime: GRIME, tGrime: U.tDetail, uGrWet: U.uWet }); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP,vGN;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvGP=position;vGN=normal;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vGP,vGN;uniform float uGrime,uGrWet;uniform sampler2D tGrime;float gGr=0.;')
      .replace('#include <map_fragment>', `#include <map_fragment>\n{vec3 an=abs(vGN);vec2 q=an.y>.7?vGP.xz:an.x>an.z?vGP.zy:vGP.xy;vec4 a=texture2D(tGrime,q*.37),b=texture2D(tGrime,q*vec2(2.6,.42)+.3);float lo=smoothstep(1.75,.25,vGP.y),up=max(0.,vGN.y);gGr=clamp(uGrime*(${low.toFixed(2)}*(lo*lo*(1.2+1.3*a.g)+smoothstep(.52,.80,b.g*.6+a.r*.4)*.34*(1.-an.y))+up*${top.toFixed(2)}*(.35+1.3*a.g)+.05),0.,.88)*(1.-.3*uGrWet);diffuseColor.rgb=mix(diffuseColor.rgb,mix(vec3(.31,.235,.165),vec3(.085,.062,.045),uGrWet),gGr);}`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor=mix(roughnessFactor,.9-.4*uGrWet,gGr);').replace('#include <metalnessmap_fragment>', '#include <metalnessmap_fragment>\nmetalnessFactor*=1.-gGr;').replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\n#ifdef USE_CLEARCOAT\nmaterial.clearcoat*=1.-gGr*.9;\n#endif').replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.directSpecular=min(reflectedLight.directSpecular,vec3(2.));');
  }; m.customProgramCacheKey = () => 'gr' + key + low + top + (k0 ? k0.call(m) : ''); return m;
}
