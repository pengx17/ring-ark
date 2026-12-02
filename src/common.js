import * as T from 'three';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

// soft shadows without noise: three's PCF turns a few taps by a per-pixel noise (meant for a TAA we do not run), which leaves a fine
// sieve over every shadowed surface and streaks on culms. A fixed 3x3 grid of hardware-filtered taps with Gaussian weights instead,
// as The Witness did when it threw out its stochastic sampling
T.ShaderChunk.shadowmap_pars_fragment = T.ShaderChunk.shadowmap_pars_fragment.replace(/float phi = interleavedGradientNoise\( gl_FragCoord\.xy \) \* PI2;\s*shadow = \([\s\S]*?\) \* 0\.2;/,
  'vec2 d_ = radius * .5; shadow = 0.;\n for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) shadow += (i == 0 ? 2. : 1.) * (j == 0 ? 2. : 1.) * texture( shadowMap, vec3( shadowCoord.xy + vec2(float(i), float(j)) * d_, shadowCoord.z ) );\n shadow /= 16.;');

export const R = 260, W = 176, HW = W / 2, EYE = 1.7, PI = Math.PI, TAU = 2 * PI, WATER = -0.9, ALPHA = 58 * PI / 180;
export const LOW = typeof location != 'undefined' && (/[?&]low=1/.test(location.search) || (!/[?&]low=0/.test(location.search) && typeof matchMedia != 'undefined' && matchMedia('(pointer: coarse)').matches)); // phones and tablets get a lighter scene
export const STY = typeof location != 'undefined' ? parseFloat(new URLSearchParams(location.search).get('sty') || '1') : 1;
// smooth shading with creases (curved surfaces, edges kept only where faces meet at a real angle); ?smooth=0 for the faceted look
export const SMOOTH = STY == 1 && (typeof location == 'undefined' || new URLSearchParams(location.search).get('smooth') != '0');
export const { sin, cos, abs, max, min, sqrt, floor, exp, atan2, hypot, tan } = Math;

export function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export const sm = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => min(b, max(a, x));
export const wrap = a => a - TAU * Math.round(a / TAU);

const perm = new Uint8Array(512);
{
  const r = rng(1234), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h == 12 || h == 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
export function noise(x, y, z) {
  const X = floor(x) & 255, Y = floor(y) & 255, Z = floor(z) & 255;
  x -= floor(x); y -= floor(y); z -= floor(z);
  const u = fade(x), v = fade(y), w = fade(z);
  const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z, B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
  return lerp(
    lerp(lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u), lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u), lerp(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}
export function fbm(x, y, z, oct = 4) {
  let a = 0.5, s = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; }
  return s;
}

export const P = (t, z, h, o = new T.Vector3()) => o.set((R - h) * sin(t), -(R - h) * cos(t), z);
const _q = new T.Quaternion(), _q2 = new T.Quaternion(), _v = new T.Vector3(), _s = new T.Vector3();
export const AX = new T.Vector3(1, 0, 0), AY = new T.Vector3(0, 1, 0), AZ = new T.Vector3(0, 0, 1);
export function frame(t, z, h, yaw = 0, s = 1, o = new T.Matrix4()) {
  P(t, z, h, _v);
  _q.setFromAxisAngle(AZ, t).multiply(_q2.setFromAxisAngle(AY, yaw));
  return o.compose(_v, _q, _s.set(s, s, s));
}

export const U = {
  uLook: { value: 0 },
  uPaint: { value: 0 },
  uSun: { value: new T.Vector3(1, 0, 0) },
  uSunT: { value: 0 }, uTube: { value: 0 }, uFogK: { value: 0 }, // (uFogK: the haze inside the drum, 0 by default since 12-02; main.js sets 1 under water) // (the axial light tube: each place takes the sun as the camera's place does, turned with it round the axis; see sunL_)
  uTime: { value: 0 },
  uAlp: { value: 0 },
  uCamDay: { value: 1 },
  uFogDay: { value: new T.Color(0.52, 0.6, 0.6) },
  uFogNight: { value: new T.Color(0.012, 0.02, 0.035) },
};

const FPARS = `
varying vec3 vWp; varying float vG_;
uniform vec3 uSun; uniform float uTime, uAlp, uLook, uPaint; uniform vec3 uFogDay, uFogNight; uniform float uCamDay;
uniform float uSunT, uTube, uFogK;
// the light of the axial tube: the sun as it stands at the camera's place (uSun), turned about the axis to this place, so every
// point of the ring has the same hour and the land across the drum is lit as the land underfoot (an O'Neill tube light)
vec3 sunL_(vec3 p){ float a = (atan(p.x, -p.y) - uSunT) * uTube, c = cos(a), s = sin(a); return vec3(c * uSun.x - s * uSun.y, s * uSun.x + c * uSun.y, uSun.z); }
vec3 gSun_; // (set once at the top of main: see patch)
#define uSun gSun_
#define TEXL(s_, uv_) texture2D(s_, uv_, uLook * 2.6 + uPaint * 10.)
float sunE(vec3 p){ return dot(normalize(-p.xy + vec2(1e-4)), uSun.xy); }
float dayF(vec3 p){ return smoothstep(-.08, .3, sunE(p)); }
float h3_(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn_(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3_(i), h3_(i + vec3(1,0,0)), f.x), mix(h3_(i + vec3(0,1,0)), h3_(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3_(i + vec3(0,0,1)), h3_(i + vec3(1,0,1)), f.x), mix(h3_(i + vec3(0,1,1)), h3_(i + vec3(1,1,1)), f.x), f.y), f.z); }
float insideF(vec3 p){ return step(length(p.xy), ${(R + 1.5).toFixed(1)}) * step(abs(p.z), ${(HW + 0.6).toFixed(1)}); }
`;
const LIGHT = o => `#include <lights_fragment_end>
{
  float e_ = sunE(vWp), in_ = insideF(vWp), dk_ = mix(1., smoothstep(-.08, .3, e_), in_);
  vec3 upV_ = normalize((viewMatrix * vec4(-vWp.xy, 0., 0.)).xyz); float hm_ = .5 + .5 * dot(normal, upV_);
  reflectedLight.indirectDiffuse *= mix(vec3(1.), mix(mix(vec3(.4, .44, .36), vec3(.74, .68, .5), dk_), vec3(1.08, 1.12, 1.24), hm_), in_);
  reflectedLight.indirectDiffuse *= mix(.16 + .08 * (1. - uFogK), 1., dk_) * mix(mix(vec3(.42, .6, 1.), vec3(.56, .66, .88), 1. - uFogK), vec3(1.), dk_) * mix(.7, 1., in_); // (without the haze the far side in its dusk is seen bare: a little more light there, a less violet blue, so it is a soft dark, not ink with glowing paths)
  reflectedLight.indirectSpecular *= mix(.2, 1., dk_);
  reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(.74, .92, 1.3) * mix(1., .82, dk_), uLook * in_);
  reflectedLight.directDiffuse *= mix(vec3(1.), vec3(1.16, 1.03, .84), uLook * in_);
  if (uPaint > 0. && in_ > .5) { // paint look: two flat tones with a ragged edge, shade is the surface colour washed blue, cloud shadows drift over the land
    vec3 l_ = normalize((viewMatrix * vec4(uSun, 0.)).xyz); float nl_ = dot(normal, l_), rg_ = 0.; // (no ragged noise on the terminator, nor mottling of the surfaces: the Witness' war on noise)
    float cl_ = 1. - .08 * smoothstep(.45, .75, vn_(vWp * .03 + vec3(uTime * .012, 0., uTime * .004)));
    reflectedLight.directDiffuse *= mix(1., mix(mix(smoothstep(-.12, .32, nl_ - .06 + rg_) * .62, smoothstep(-.05, .95, nl_) * .7, .5), mix(smoothstep(-.02, .16, nl_) * .95, smoothstep(0., 1., nl_) * 1.08, .5), ${LK}) * cl_ / max(nl_, .05), uPaint); // a soft, wrapped terminator, not a hard cel edge (LK: the sunlit planes full strength and the terminator crisper, so a lit face and a shaded one stand two stops apart, as on a clear day in The Witness)
    reflectedLight.directDiffuse *= mix(vec3(1.), vec3(1.08, .96, .78), uPaint);
    vec3 nf_ = mix(.65, 1., dk_) * mix(mix(vec3(.42, .6, 1.), vec3(.56, .66, .88), 1. - uFogK), vec3(1.), dk_);
    { vec3 hemi_ = mix(vec3(.62, .58, .38) * .62, vec3(.5, .6, .92) * 1.04, hm_); /* (the shade is the sky's: cool, a little violet, never grey) */ float sv_ = ${o.sky ? 'vSky_' : '1.'}; // sky light from above, a warm bounce from the land below, dimmed where little sky is seen (baked)
      reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, diffuseColor.rgb * hemi_ * nf_ * (.28 + .72 * sv_) * mix(1., .72, ${LK} * dk_), uPaint); } // (LK: by day less sky fill in the shade, so the shade is a clear cool dark, not an overcast grey)
    { float rim_ = pow(1. - max(dot(normal, geometryViewDir), 0.), 3.) * smoothstep(-.35, .25, nl_); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(1., .88, .66) * rim_ * ${o.noRim ? '0.' : '.3'} * dk_ * uPaint; } /* (noRim: grass and ground stay matte from every side) */
    reflectedLight.directSpecular *= 1. - .85 * uPaint; reflectedLight.indirectSpecular *= 1. - .8 * uPaint; }
  ${o.light || ''}
}`;
const QA_ = typeof location != 'undefined' ? new URLSearchParams(location.search) : new Map(), LK = (+(QA_.get('lk') ?? 1)).toFixed(2), AIRLIT = (+(QA_.get('airlit') ?? 0)).toFixed(2), AWN = (+(QA_.get('awn') || 120)).toFixed(1), AWF = (+(QA_.get('awf') || 480)).toFixed(1), AWK = (+(QA_.get('awk') || (QA_.get('tube') === '1' ? 0.4 : 0.55))).toFixed(3);
const FOG = o => `
#ifdef USE_FOG
  float ff_ = 1. - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
  float hgm_ = ${R.toFixed(1)} - length(vWp.xy);
  float mb_ = 0.; if (abs(hgm_ - 30.) < 23.) mb_ = (.34 + .5 * uAlp) * smoothstep(10. + 6. * uAlp, 2., abs(hgm_ - 30. - 6. * vn_(vWp * .02 + uTime * .01))) * vn_(vWp * .035 + vec3(uTime * .02, 0., 0.)); // (the noise only inside the mist band's reach)
  float mist_ = (1. - exp(-vFogDepth * .007)) * (smoothstep(9., -1.5, hgm_) * .42 + mb_) * insideF(vWp);
  ff_ = 1. - (1. - ff_) * (1. - mist_ * ${o.noMist === 0 ? '0.' : o.noMist ? '.25' : '1.'});
  ff_ = min(ff_, mix(.62, .22, uPaint)) * mix(1., uFogK, insideF(vWp)); // (fog=0, the default since 12-02: no haze inside the drum at all, the far side seen clear, at the user's word)
  { float lay_ = uPaint * insideF(vWp) * smoothstep(80., 300., vFogDepth) * smoothstep(-.1, .4, sunE(vWp)); ff_ = max(ff_, lay_ * .42 * (1. - uPaint)); } // distant land across the drum stays readable through the haze instead of whiting out
  float fd_ = mix(smoothstep(-.3, .45, sunE(vWp)), uCamDay, .35); float sg_ = pow(max(dot(normalize(vWp - cameraPosition), uSun), 0.), 3.);
  vec3 fgc_ = mix(mix(uFogDay, mix(vec3(.5, .62, .78), vec3(.3, .46, .66), uPaint), smoothstep(120., 520., vFogDepth) * mix(.6, .9, uPaint)), vec3(.42, .56, .7), uPaint * smoothstep(60., 260., vFogDepth));
  { float ap_ = uLook * insideF(vWp) * (1. - exp(-vFogDepth * .0013)) * uFogK; vec3 air_ = mix(vec3(.02, .035, .07), mix(vec3(.6, .74, .92), uFogDay, .35), fd_); float l_ = dot(gl_FragColor.rgb, vec3(.3, .6, .1));
    gl_FragColor.rgb = mix(mix(gl_FragColor.rgb, vec3(l_), ap_ * .2), mix(air_, air_ * vec3(.62, .8, 1.), uPaint), ap_ * mix(.45, .28, uPaint)); }
  { float lay_ = uPaint * insideF(vWp) * smoothstep(90., 480., vFogDepth) * .4 * uFogK; vec3 c_ = gl_FragColor.rgb; float l_ = dot(c_, vec3(.3, .6, .1)); c_ = mix(vec3(l_), c_, 1.25); gl_FragColor.rgb = mix(gl_FragColor.rgb, c_ * mix(vec3(.6, .66, .8), vec3(.86, .95, 1.1), fd_) + mix(vec3(.0, .01, .03), vec3(.04, .08, .14), fd_), lay_); } // far land: a little bluer and lighter but more saturated, so regions keep their colour // distance layers: far land turns cooler and bluer without going pale
  { // watercolour distance: the painted look washes everything toward a pale, cool air with distance, flattening detail into soft
    // tone (the way The Witness grows more painterly far off); strongest by day, a dark veil at night
    // the land across the drum stands where a sky would: from some 120 m it begins to melt into a calm pale air, so the far side reads as a quiet
    // backdrop of big soft shapes (the Witness has its sky there), not a wall of detail competing with what is near
    float aw_ = uPaint * insideF(vWp) * smoothstep(${AWN}, ${AWF}, vFogDepth) * uFogK; vec3 hz_ = mix(uFogNight * 1.5, mix(vec3(.76, .78, .9), uFogDay * 1.15, .2), mix(fd_, uCamDay, ${AIRLIT} * smoothstep(${AWN}, ${AWF}, vFogDepth))); /* a pale, faintly violet air; and the air between here and the land across is lit as the air here is, so the far side under its own dusk is seen through a bright veil (as far hills through a sunlit valley), not as a murky dark band */ float l2_ = dot(gl_FragColor.rgb, vec3(.3, .6, .1));
    gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(mix(gl_FragColor.rgb, vec3(l2_), .35), hz_, ${AWK}), aw_); }
  gl_FragColor.rgb = mix(gl_FragColor.rgb, mix(uFogNight, fgc_ * .8 + vec3(.5, .3, .12) * sg_ * (1. - smoothstep(.25, .7, sunE(vWp))), fd_), ff_);
#endif`;
const NIGHT = `float nk_ = max(.004, 1. - smoothstep(.02, .22, sunE(vWp)));`;

export function patch(m, o = {}) {
  if (o.noRecv) m.userData.noRecv = 1; // (meshes of this material take no shadow from the shadow map)
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = 'varying vec3 vWp; varying float vG_; uniform float uTime; uniform float uPaint; uniform vec3 uSun;\n' + (o.sky ? 'attribute float skyv; varying float vSky_;\n' : '') + (o.vpars || '') + s.vertexShader.replace('#include <begin_vertex>',
      `#include <begin_vertex>
      ${o.sky ? 'vSky_ = skyv;' : ''}
      ${o.vert || ''}
      vec4 wp_ = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        wp_ = instanceMatrix * wp_;
      #endif
      vWp = (modelMatrix * wp_).xyz;`);
    let f = FPARS + (o.sky ? 'varying float vSky_;\n' : '') + (o.fpars || '') + s.fragmentShader;
    if (o.fdefs) f = f.replace('void main() {', o.fdefs + '\nvoid main() {');
    f = f.replace('#include <lights_fragment_begin>', 'vec3 sunK_ = mix(vec3(1.), mix(vec3(1., .52, .24), vec3(1.), smoothstep(.02, .62, sunE(vWp))) * smoothstep(-.05, .05, sunE(vWp)), insideF(vWp));\n' + T.ShaderChunk.lights_fragment_begin.replace('getDirectionalLightInfo( directionalLight, directLight );', '#if UNROLLED_LOOP_INDEX == 0\n if (uTube > .5) directionalLight.direction = normalize((viewMatrix * vec4(uSun, 0.)).xyz);\n#endif\n getDirectionalLightInfo( directionalLight, directLight ); directLight.color *= sunK_;')).replace('#include <lights_fragment_end>', LIGHT(o)).replace('#include <fog_fragment>', (o.nightAll ? NIGHT + 'gl_FragColor.rgb *= nk_;' : '') + FOG(o));
    if (o.diffuse) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + o.diffuse);
    if (o.macro) { const mcU = o.macro === true || /mc_/.test(o.macro); f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + (mcU ? ' float mc_ = vn_(vWp * .4) * .6 + vn_(vWp * 1.9) * .4;' : '') + ' diffuseColor.rgb *= ' + (o.macro === true ? '.78 + .44 * mc_' : o.macro) + ';'); if (mcU) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * (.82 + .36 * mc_), 0., 1.);'); } // (no noise when the macro tint does not use it)
    if (o.night) f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + NIGHT + 'totalEmissiveRadiance *= nk_;\n#ifdef USE_COLOR\n totalEmissiveRadiance *= vColor.rgb;\n#endif\n');
    s.fragmentShader = f;
    if (o.frag) o.frag(s);
    f = s.fragmentShader.replace('void main() {', 'void main() {\n gSun_ = sunL_(vWp);');
    f = f.replace('#include <map_fragment>', m.alphaTest > 0 || o.key == 'planet' ? '#include <map_fragment>' : T.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'TEXL( map, vMapUv )')).replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale * (1. - .55 * uLook) * (1. - .75 * uPaint);'));
    if (o.real || o.key == 'planet') f = f.replace('uniform float uTime, uAlp, uLook, uPaint;', 'uniform float uTime, uAlp, uLook; const float uPaint = 0.;');
    s.fragmentShader = f;
  };
  m.customProgramCacheKey = () => (o.key || 'base') + (o.night ? 'n' : '') + (o.nightAll ? 'N' : '') + (o.macro ? 'M' + o.macro : '') + (o.real ? 'R' : '');
  return m;
}

// leaf cards fade out as they turn edge-on to the eye (as the foliage shader of The Witness does), so a card never shows as a streak
// or a wedge; the true face normal comes from screen derivatives, since the shading normal is borrowed from the crown
export const EDGEFADE = '{ vec3 fn_ = cross(dFdx(vViewPosition), dFdy(vViewPosition)); float ed_ = abs(dot(normalize(fn_), normalize(vViewPosition))); diffuseColor.a *= smoothstep(.12, .42, ed_); }';
export const TRANSLUCENT = `
  { vec3 lDirV_ = normalize((viewMatrix * vec4(uSun, 0.)).xyz);
    float back_ = pow(clamp(dot(-normalize(vViewPosition), lDirV_ + normal * .35), 0., 1.), 3.);
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.6, .7, .2) * back_ * .35 * dk_ * smoothstep(-.02, .2, e_); }`;

export const SWAY = (k, gk = '4.') => `
  #ifdef USE_INSTANCING
    vec3 ip_ = instanceMatrix[3].xyz;
  #else
    vec3 ip_ = vec3(0.);
  #endif
  float ph_ = dot(ip_, vec3(.31, .17, .23));
  float sw_ = transformed.y * transformed.y * ${k};
  transformed.x += (sin(uTime * 1.3 + ph_) + .4 * sin(uTime * 3.1 + ph_ * 2.3)) * sw_ * (1. - .6 * uPaint);
  transformed.z += cos(uTime * 1.1 + ph_ * 1.7) * sw_ * .7 * (1. - .6 * uPaint);
  // gusts: bands of wind roll along the ring, every plant in a band leans the same way at once
  { vec3 gw_ = (modelMatrix * vec4(ip_, 1.)).xyz; float th_ = atan(gw_.x, -gw_.y), s_ = th_ * ${R.toFixed(1)};
    float gn_ = sin(s_ * .045 + gw_.z * .02 - uTime * 1.25) * .5 + .5, gm_ = sin(s_ * .011 - gw_.z * .013 - uTime * .21) * .5 + .5;
    vG_ = pow(gn_, 3.) * (.35 + .65 * gm_) * uPaint;
    #ifdef USE_INSTANCING
      vec3 wl_ = normalize(transpose(mat3(instanceMatrix)) * vec3(cos(th_), sin(th_), 0.));
    #else
      vec3 wl_ = vec3(1., 0., 0.);
    #endif
    transformed.xz += wl_.xz * sw_ * vG_ * ${gk};
    transformed.y -= sw_ * vG_ * ${gk} * .25; }`;

export function setColor(g, c) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; }
  g.setAttribute('color', new T.BufferAttribute(a, 3));
  return g;
}
export function colorize(g, fn) {
  const p = g.attributes.position, a = new Float32Array(p.count * 3), v = new T.Vector3(), c = new T.Color();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); fn(v, c, i); a[i * 3] = c.r; a[i * 3 + 1] = c.g; a[i * 3 + 2] = c.b; }
  g.setAttribute('color', new T.BufferAttribute(a, 3));
  return g;
}
export const crease = (g, deg = 48) => SMOOTH ? toCreasedNormals(g, deg / 57.3) : g;
export function merge(list) {
  const out = list.map(g => {
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    return g;
  });
  return mergeGeometries(out, false);
}

// trees that the villages plant (a corner fruit tree, the old tree, shrubs at a wall's foot), handed to the woods (veg.js) to be drawn
// as their own kinds: { form, m }
export const TREESPOTS = [];
const WHITE = [1, 1, 1];
export class Builder {
  constructor() { this.parts = {}; this.stack = [new T.Matrix4()]; this.r = rng(99); }
  get base() { return this.stack[this.stack.length - 1]; }
  at(m) { this.stack = [m.clone()]; return this; }
  push(x, y, z, ry = 0, rx = 0, rz = 0) {
    const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(1, 1, 1));
    this.stack.push(this.base.clone().multiply(m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  add(mat, g, x = 0, y = 0, z = 0, o = {}) {
    const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), new T.Vector3(1, 1, 1));
    g.applyMatrix4(m.premultiply(this.base));
    if (!g.attributes.color) setColor(g, o.c || WHITE);
    (this.parts[mat] ??= []).push(g);
    return this;
  }
  box(mat, w, h, d, x, y, z, o = {}) {
    // (sty 1: the larger pieces, walls, plinths, steps, posts, get a small rounded bevel that catches a line of light along each edge;
    // no box in The Witness has a knife-sharp corner)
    const mn = min(w, h, d), BEV = STY == 1 && !o.sharp && (o.bevel || /^(slab|stone|ashlar)$/.test(mat)) && mn > 0.12 && max(w, h, d) > 0.45; // (only the stonework: plinths, steps, kerbs, posts; walls built of pieces and timbers keep their sharp joins)
    if (BEV) { const g = new RoundedBoxGeometry(w, h, d, 1, min(0.045, mn * 0.18)); g.deleteAttribute('uv'); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return this.add(mat, g, x, y, z, o); }
    if (STY == 1 && mat == 'lime' && h > 1.2 && !o.grime) { // a lime-washed wall: damp and splashed a little darker along its foot, a touch shaded under the eaves, never a dead-flat white
      const g = new T.BoxGeometry(w, h, d, 1, 12, 1), p = g.attributes.position, a = new Float32Array(p.count * 3), cc = o.c || WHITE;
      for (let i = 0; i < p.count; i++) { const yn = p.getY(i) / h + 0.5, wm = 1 - sm(0, 0.5, yn), k = (1 - 0.17 * wm * wm) * (1 - 0.07 * sm(0.75, 1, yn)); a[i * 3] = cc[0] * k; a[i * 3 + 1] = cc[1] * k * (1 - 0.02 * wm); a[i * 3 + 2] = cc[2] * k * (1 - 0.06 * wm); } // (a long soft ramp, no line where it stops)
      g.setAttribute('color', new T.BufferAttribute(a, 3)); return this.add(mat, g, x, y, z, o); }
    const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv, tl = o.tile || 2, ou = this.r(), ov = this.r();
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k, U_ = uv.getX(i) * dims[f][0] / tl + ou, V_ = uv.getY(i) * dims[f][1] / tl + ov; if (o.grain && dims[f][1] > dims[f][0]) uv.setXY(i, V_, U_); else uv.setXY(i, U_, V_); }
    if (o.grime) { const p = g.attributes.position, a = new Float32Array(p.count * 3), cc = o.c || WHITE; for (let i = 0; i < p.count; i++) { const k = p.getY(i) < 0 ? o.grime : (o.gtop || 1); a[i * 3] = cc[0] * k; a[i * 3 + 1] = cc[1] * k * 0.97; a[i * 3 + 2] = cc[2] * k * 0.9; } g.setAttribute('color', new T.BufferAttribute(a, 3)); }
    return this.add(mat, g, x, y, z, o);
  }
  cyl(mat, rt, rb, h, x, y, z, o = {}) {
    const g = new T.CylinderGeometry(rt, rb, h, max(o.seg || 10, Math.ceil(min(24, max(rt, rb) * 40))), 1, !!o.open), uv = g.attributes.uv, tl = o.tile || 2; // thick ones get enough sides to read as round
    const cir = TAU * max(rt, rb) / tl;
    const nr = g.attributes.normal, ps = g.attributes.position;
    for (let i = 0; i < uv.count; i++) { if (abs(nr.getY(i)) > 0.9) uv.setXY(i, ps.getX(i) / tl, ps.getZ(i) / tl); else uv.setXY(i, uv.getX(i) * cir, uv.getY(i) * h / tl); }
    return this.add(mat, g, x, y, z, o);
  }
  tri(mat, a, b, c, o = {}) {
    const g = new T.BufferGeometry(), tl = o.tile || 2;
    g.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3));
    const u = p => [(p[0] + p[2]) / tl, p[1] / tl];
    g.setAttribute('uv', new T.Float32BufferAttribute([...u(a), ...u(b), ...u(c), ...u(a), ...u(c), ...u(b)], 2));
    g.computeVertexNormals();
    return this.add(mat, g, 0, 0, 0, o);
  }
  // band of revolution around Z between (r0,z0) and (r1,z1), world space
  band(mat, r0, z0, r1, z1, o = {}) {
    const n = o.seg || 400, tl = o.tile || 4, pos = [], uv = [], idx = [], len = hypot(r1 - r0, z1 - z0);
    const t0 = o.t0 || 0, t1 = o.t1 ?? TAU, un = Math.round((t1 - t0) * max(r0, r1) / tl) || 1;
    for (let i = 0; i <= n; i++) {
      const t = t0 + (t1 - t0) * i / n;
      pos.push(r0 * sin(t), -r0 * cos(t), z0, r1 * sin(t), -r1 * cos(t), z1);
      uv.push(i / n * un, 0, i / n * un, len / tl);
      if (i < n) { const a = i * 2; o.flip ? idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) : idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const save = this.stack; this.stack = [new T.Matrix4()];
    this.add(mat, g, 0, 0, 0, o); this.stack = save;
    return this;
  }
  finish(scene, mats, noShadow = []) {
    const out = {};
    for (const k in this.parts) {
      const mesh = new T.Mesh(merge(this.parts[k]), mats[k]);
      mesh.castShadow = !noShadow.includes(k); mesh.receiveShadow = true;
      scene.add(mesh); out[k] = mesh;
    }
    return out;
  }
}

// paint look: light falls in two flat tones with a crisp edge between them
export const BAND = `{ vec3 l_ = normalize((viewMatrix * vec4(uSun, 0.)).xyz); float nl_ = dot(normal, l_); reflectedLight.directDiffuse *= smoothstep(-.04, .08, nl_ - .12) * .62 / max(nl_, .05); }`;
