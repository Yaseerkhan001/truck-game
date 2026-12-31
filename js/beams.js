// Real headlamp patterns. Spot lights whose decay is LOW or HIGH get a dipped or full beam shape instead of a round cone:
// the dipped beam has a sharp top edge that rises towards the kerb, on the left here.
import * as THREE from 'three';
export const LOW = 1.31, HIGH = 1.32;
const K = 'lights_pars_begin', A = 'light.color = spotLight.color * spotAttenuation;';
if (!THREE.ShaderChunk[K].includes('beamShape')) THREE.ShaderChunk[K] = THREE.ShaderChunk[K].replace('void getSpotLightInfo(', `float beamShape(vec3 d,vec3 f,float k){vec3 up=normalize((viewMatrix*vec4(0.,1.,0.,0.)).xyz),r=normalize(cross(f,up));up=cross(r,f);float z=max(dot(d,f),.05),v=dot(d,up)/z,h=dot(d,r)/z;
  if(k<1.315){float cut=-.013+min(.055,max(0.,-h-.01)*.27);float on=smoothstep(cut+.010,cut-.006,v);float hot=exp(-(h+.05)*(h+.05)*11.)*exp(-(v+.032)*(v+.032)*620.);float wide=exp(-h*h*2.6)*mix(.30,.75,smoothstep(-.34,-.05,v));return on*(1.9*hot+.55*wide)+.012;}
  return 2.6*exp(-h*h*34.-v*v*150.)+.45*exp(-h*h*5.-v*v*26.);}
void getSpotLightInfo(`).replace(A, A + '\nif(abs(spotLight.decay-1.315)<.01)light.color*=beamShape(-light.direction,-spotLight.direction,spotLight.decay);');
