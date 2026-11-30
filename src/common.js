import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const R = 235, W = 108, HW = W / 2, EYE = 1.72, PI = Math.PI, TAU = 2 * PI, WATER = -0.9, Z_SUN = -4;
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
export function ridged(x, y, z, oct = 4) {
  let a = 0.5, s = 0, w = 1;
  for (let i = 0; i < oct; i++) {
    let n = 1 - abs(noise(x, y, z));
    n = n * n * w; w = clamp(n * 1.8, 0.2, 1);
    s += n * a; x *= 2.07; y *= 2.07; z *= 2.07; a *= 0.5;
  }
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
  uSun: { value: new T.Vector3(0.4, 0.7, 0.5).normalize() },
  uSunPos: { value: new T.Vector3(0, 0, Z_SUN) },
  uTime: { value: 0 },
  uSunPower: { value: 1.0 },
  uCamIn: { value: 1.0 },
  // Luminous jade-celadon mountain mist (matching v2_b_int.jpg & v2_b_ext.jpg!)
  uFogDay: { value: new T.Color(0.28, 0.50, 0.48) },
  uFogNight: { value: new T.Color(0.02, 0.055, 0.075) },
};

const FPARS = `
varying vec3 vWp;
varying vec3 vWn;
uniform vec3 uSun, uSunPos;
uniform float uTime, uSunPower, uCamIn;
uniform vec3 uFogDay, uFogNight;
float h3_(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
float vn_(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
  return mix(mix(mix(h3_(i), h3_(i + vec3(1,0,0)), f.x), mix(h3_(i + vec3(0,1,0)), h3_(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h3_(i + vec3(0,0,1)), h3_(i + vec3(1,0,1)), f.x), mix(h3_(i + vec3(0,1,1)), h3_(i + vec3(1,1,1)), f.x), f.y), f.z); }
float insideF(vec3 p){ return step(length(p.xy), ${(R + 2.5).toFixed(1)}) * step(abs(p.z), ${(HW + 1.5).toFixed(1)}); }
`;

const LIGHT = o => `#include <lights_fragment_end>
{
  float in_ = insideF(vWp);
  float dk_ = mix(1., uSunPower, in_);
  vec3 upW_ = normalize(vec3(-vWp.xy, 0.) + vec3(1e-4, 0., 0.));
  vec3 upV_ = normalize((viewMatrix * vec4(upW_, 0.)).xyz + vec3(1e-4));
  float hm_ = .5 + .5 * dot(normal, upV_);
  vec3 hemiC_ = mix(vec3(.18, .36, .36), vec3(.78, .92, .84), hm_);
  reflectedLight.indirectDiffuse *= mix(vec3(.32, .34, .36), hemiC_ * mix(.22, 1.05, dk_), in_);
  reflectedLight.indirectSpecular *= mix(.42, mix(.18, 1.0, dk_), in_);

  // Radial central-Armillary-Sun illumination for both the overhead opposite ring AND viewing the luminous ringworld from deep space through the transparent glass!
  float camD_ = length(vWp - cameraPosition);
  float radBlend_ = in_ * max(smoothstep(95., 185., camD_), 1. - uCamIn);
  vec3 toSunW_ = normalize(uSunPos - vWp + vec3(1e-4));
  vec3 nW_ = normalize(vWn + vec3(0., 1e-4, 0.));
  float ndlR_ = max(0., dot(nW_, toSunW_));
  float wrapR_ = max(0., (dot(nW_, toSunW_) + .32) / 1.32);
  vec3 sunWarm_ = mix(vec3(.65, .86, .84), vec3(1.18, 1.08, .88), uSunPower);
  float radBoost_ = mix(1.55, 1.25, uCamIn);
  reflectedLight.directDiffuse = mix(
    reflectedLight.directDiffuse,
    diffuseColor.rgb * sunWarm_ * (ndlR_ * 1.25 + wrapR_ * .42) * uSunPower * radBoost_,
    radBlend_
  );
  ${o.light || ''}
}`;

const FOG = o => `
#ifdef USE_FOG
  float inFrag_ = insideF(vWp);
  float dist_ = vFogDepth;
  float hgm_ = ${(R).toFixed(1)} - length(vWp.xy);
  // Soft shan-shui ink-wash celadon mist inside the ring (keeps exterior space view crystal-clear!)
  float baseF_ = 1. - exp(-fogDensity * fogDensity * dist_ * dist_);
  float valleyMist_ = (1. - exp(-dist_ * .005)) * smoothstep(28., -2., hgm_) * .32 * inFrag_;
  float highVeil_ = (1. - exp(-max(0., dist_ - 135.) * .0022)) * .48 * inFrag_;
  float swirl_ = .82 + .36 * vn_(vWp * .018 + vec3(uTime * .012, 0., uTime * .008));
  float ff_ = 1. - (1. - baseF_) * (1. - clamp((valleyMist_ + highVeil_) * swirl_, 0., .72) * ${o.noMist ? '.3' : '1.'});
  vec3 fogBase_ = mix(uFogNight, uFogDay, uSunPower);
  vec3 viewD_ = normalize(vWp - cameraPosition + vec3(1e-4));
  vec3 sunDirC_ = normalize(uSunPos - cameraPosition + vec3(1e-4));
  float sg_ = pow(max(dot(viewD_, sunDirC_), 1e-4), 5.) * uSunPower * uCamIn;
  vec3 fogCol_ = fogBase_ + vec3(.48, .44, .28) * sg_ * .7;
  // Subtle interior misty glow even when viewed from outside through the transparent glass!
  float extGlow_ = (1. - uCamIn) * inFrag_ * smoothstep(140., 460., dist_) * .24;
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogCol_, clamp(ff_ * inFrag_ * uCamIn + extGlow_, 0., .82));
#endif`;

const NIGHT = `float nk_ = mix(1.15, .72, smoothstep(.2, .95, uSunPower));`;

export function patch(m, o = {}) {
  m.onBeforeCompile = s => {
    Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = 'varying vec3 vWp;\nvarying vec3 vWn;\nuniform float uTime;\nuniform vec3 uSun;\n' + (o.vpars || '') + s.vertexShader
      .replace('#include <begin_vertex>',
        `#include <begin_vertex>
        ${o.vert || ''}
        vec4 wp_ = vec4(transformed, 1.);
        vec3 wn_ = objectNormal;
        #ifdef USE_INSTANCING
          wp_ = instanceMatrix * wp_;
          wn_ = mat3(instanceMatrix) * wn_;
        #endif
        vWp = (modelMatrix * wp_).xyz;
        vWn = normalize(mat3(modelMatrix) * wn_ + vec3(0., 1e-4, 0.));`);
    let f = FPARS + (o.fpars || '') + s.fragmentShader;
    if (o.fdefs) f = f.replace('void main() {', o.fdefs + '\nvoid main() {');
    f = f
      .replace('#include <lights_fragment_end>', LIGHT(o))
      .replace('#include <fog_fragment>', (o.nightAll ? NIGHT + 'gl_FragColor.rgb *= nk_;' : '') + FOG(o));
    if (o.diffuse) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + o.diffuse);
    if (o.macro) {
      f = f
        .replace('#include <map_fragment>', '#include <map_fragment>\n float mc_ = vn_(vWp * .35) * .6 + vn_(vWp * 1.6) * .4; diffuseColor.rgb *= ' + (o.macro === true ? '.82 + .36 * mc_' : o.macro) + ';')
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = clamp(roughnessFactor * (.84 + .32 * mc_), 0., 1.);');
    }
    if (o.night) {
      f = f.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n' + NIGHT + 'totalEmissiveRadiance *= nk_;\n#ifdef USE_COLOR\n totalEmissiveRadiance *= vColor.rgb;\n#endif\n');
    }
    s.fragmentShader = f;
    if (o.frag) o.frag(s);
  };
  m.customProgramCacheKey = () => (o.key || 'base') + (o.night ? 'n' : '') + (o.nightAll ? 'N' : '') + (o.macro ? 'M' + o.macro : '') + (o.noMist ? 'X' : '');
  return m;
}

export const TRANSLUCENT = `
  { vec3 lDirV_ = normalize((viewMatrix * vec4(normalize(uSunPos - vWp + vec3(1e-4)), 0.)).xyz + vec3(1e-4));
    float back_ = pow(clamp(dot(-normalize(vViewPosition + vec3(1e-4)), lDirV_ + normal * .35), 1e-4, 1.), 2.8);
    reflectedLight.directDiffuse += diffuseColor.rgb * vec3(.52, .78, .44) * back_ * .85 * dk_; }`;

export const SWAY = k => `
  #ifdef USE_INSTANCING
    vec3 ip_ = instanceMatrix[3].xyz;
  #else
    vec3 ip_ = vec3(0.);
  #endif
  float ph_ = dot(ip_, vec3(.31, .17, .23));
  float sw_ = transformed.y * transformed.y * ${k};
  transformed.x += (sin(uTime * 1.15 + ph_) + .35 * sin(uTime * 2.7 + ph_ * 2.1)) * sw_;
  transformed.z += cos(uTime * .95 + ph_ * 1.6) * sw_ * .65;`;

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
export function merge(list) {
  const out = list.map(g => {
    if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color'].includes(k)) g.deleteAttribute(k);
    return g;
  });
  return mergeGeometries(out, false);
}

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
    const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv, tl = o.tile || 2, ou = this.r(), ov = this.r();
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) {
      const i = f * 4 + k, U_ = uv.getX(i) * dims[f][0] / tl + ou, V_ = uv.getY(i) * dims[f][1] / tl + ov;
      if (o.grain && dims[f][1] > dims[f][0]) uv.setXY(i, V_, U_); else uv.setXY(i, U_, V_);
    }
    if (o.grime) {
      const p = g.attributes.position, a = new Float32Array(p.count * 3), cc = o.c || WHITE;
      for (let i = 0; i < p.count; i++) {
        const k = p.getY(i) < 0 ? o.grime : (o.gtop || 1);
        a[i * 3] = cc[0] * k; a[i * 3 + 1] = cc[1] * k * 0.96; a[i * 3 + 2] = cc[2] * k * 0.92;
      }
      g.setAttribute('color', new T.BufferAttribute(a, 3));
    }
    return this.add(mat, g, x, y, z, o);
  }
  cyl(mat, rt, rb, h, x, y, z, o = {}) {
    const g = new T.CylinderGeometry(rt, rb, h, o.seg || 10, 1, !!o.open), uv = g.attributes.uv, tl = o.tile || 2;
    const cir = TAU * max(rt, rb) / tl, nr = g.attributes.normal, ps = g.attributes.position;
    for (let i = 0; i < uv.count; i++) {
      if (abs(nr.getY(i)) > 0.9) uv.setXY(i, ps.getX(i) / tl, ps.getZ(i) / tl);
      else uv.setXY(i, uv.getX(i) * cir, uv.getY(i) * h / tl);
    }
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
  band(mat, r0, z0, r1, z1, o = {}) {
    const n = o.seg || 360, tl = o.tile || 4, pos = [], uv = [], idx = [], len = hypot(r1 - r0, z1 - z0);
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
      if (!mats[k]) continue;
      const mesh = new T.Mesh(merge(this.parts[k]), mats[k]);
      mesh.castShadow = !noShadow.includes(k); mesh.receiveShadow = true;
      scene.add(mesh); out[k] = mesh;
    }
    return out;
  }
}
