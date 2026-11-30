import * as T from 'three';
import { R, HW, W, PI, TAU, WATER, sin, cos, abs, max, min, exp, hypot, floor, sm, lerp, clamp, wrap, noise, fbm, P, patch } from './common.js';

export const NT = 2560, NZ = 176, UN = 542;
export const riverZ = t => 13 * sin(2 * t) + 6 * sin(5 * t + 1.3) + 2 * sin(11 * t);
const lake = t => exp(-((wrap(t - PI) / 0.16) ** 2));
export const riverW = t => 4.6 + 1.3 * sin(7 * t) + 0.8 * sin(17 * t) + 15 * lake(t);
export const pathZ = t => min(HW - 12, riverZ(t) + riverW(t) + 7 + 2 * sin(9 * t) + 1.5 * sin(23 * t));

// flattened sites: villages (v) and spoke stations (s)
export const sites = [
  { t: 0.42, r: 15, k: 'v' }, { t: 1.72, r: 14, k: 'v' }, { t: 2.86, r: 15, k: 'v' }, { t: 4.2, r: 14, k: 'v' }, { t: 5.42, r: 15, k: 'v' }, { t: 2.27, r: 13, k: 'v' }, { t: 4.84, r: 14, k: 'v' }, { t: 3.6, r: 13, k: 'v' }, { t: 6.0, r: 13, k: 'v' },
  { t: 1.05, r: 13, k: 's' }, { t: 1.05 + TAU / 3, r: 13, k: 's' }, { t: 1.05 + 2 * TAU / 3, r: 13, k: 's' },
];
export const bridges = [0.05, 1.38, 2.3, 3.75, 4.8, 5.8].map(t => ({ t }));
export const falls = [0.78, 1.5, 2.55, 3.95, 5.05].map(t => ({ t }));
export const fallC = (f, z) => 5 * sin(z * 0.13 + f.t * 7) * sm(-HW, -HW + 14, z);
export const decks = []; // {t, hw, z0, z1, h0, h1, arch}

function rawH(t, z) {
  const x = R * cos(t), y = R * sin(t);
  let h = 1.3 * fbm(x * 0.02, y * 0.02, z * 0.02, 4) + 0.22 * noise(x * 0.11, y * 0.11, z * 0.11);
  const rz = riverZ(t), w = riverW(t), d = abs(z - rz), clear = sm(w, w + 10, d);
  h = h * (0.25 + 0.75 * clear) + 0.55;
  const m = sm(-5, -HW, z), ridge = 1 - abs(fbm(x * 0.028 + 7, y * 0.028, z * 0.028, 4)) * 2.2;
  h += Math.pow(m, 1.5) * (6 + 26 * max(0, ridge)) * clear;
  h += 1.3 * sm(HW - 7, HW, z);
  h -= 3.5 * (1 - sm(w * 0.3, w + 2.2, d));
  if (z < rz) for (const f of falls) { const ds = abs(wrap(t - f.t) * R - fallC(f, z)); if (ds < 30) h = lerp(WATER - 1.1, h, sm(1.4, 5.5 + 0.55 * max(h, 0), ds)); }
  return h;
}
for (const s of sites) { s.z = s.k == 'v' ? min(pathZ(s.t), HW - 17) : pathZ(s.t); s.h = max(rawH(s.t, s.z), 0.7); }
export function siteDist(t, z) { // returns [site, dist]
  let best = null, bd = 1e9;
  for (const s of sites) { const d = hypot(wrap(t - s.t) * R, z - s.z); if (d - s.r < bd) { bd = d - s.r; best = s; } }
  return [best, bd + best.r];
}
function terrainH(t, z) {
  let h = rawH(t, z);
  for (const s of sites) {
    const d = hypot(wrap(t - s.t) * R, z - s.z);
    if (d < s.r * 1.25) h = lerp(h, s.h, 1 - sm(s.r * 0.7, s.r * 1.25, d));
  }
  return h;
}

const N1 = NZ + 1;
export const HF = new Float32Array((NT + 1) * N1), GM = new Float32Array((NT + 1) * N1); // height, grass mask
const SP = new Float32Array((NT + 1) * N1 * 3);
function sample(a, t, z) {
  let u = ((t / TAU) % 1 + 1) % 1 * NT, v = clamp((z + HW) / W * NZ, 0, NZ - 1e-4);
  const i = floor(u), j = floor(v); u -= i; v -= j;
  const a0 = i * N1 + j, a1 = (i + 1) * N1 + j;
  return lerp(lerp(a[a0], a[a0 + 1], v), lerp(a[a1], a[a1 + 1], v), u);
}
export const terrain = (t, z) => sample(HF, t, z);
export const grassMask = (t, z) => sample(GM, t, z);
export function ground(t, z) {
  let g = terrain(t, z);
  for (const d of decks) {
    if (abs(wrap(t - d.t)) * R < d.hw && z > d.z0 && z < d.z1) {
      const u = (z - d.z0) / (d.z1 - d.z0);
      g = max(g, lerp(d.h0, d.h1, u) + d.arch * (1 - (2 * u - 1) ** 2));
    }
  }
  return g;
}

export function buildTerrain(scene, tex) {
  for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) HF[i * N1 + j] = terrainH((i % NT) / NT * TAU, -HW + j / NZ * W);
  const pos = [], uv = [], col = [], idx = [], v = new T.Vector3(), dt = TAU / NT * R, dz = W / NZ;
  for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) {
    const t = (i % NT) / NT * TAU, tt = i / NT * TAU, z = -HW + j / NZ * W, a = i * N1 + j, h = HF[a];
    P(tt, z, h, v); pos.push(v.x, v.y, v.z); uv.push(i / NT * UN, z / 3.016);
    const hx = HF[((i + 1) % NT) * N1 + j] - HF[((i + NT - 1) % NT) * N1 + j], hz = HF[i * N1 + min(NZ, j + 1)] - HF[i * N1 + max(0, j - 1)];
    const slope = hypot(hx / (2 * dt), hz / (2 * dz));
    const x = R * cos(t), y = R * sin(t), n1 = noise(x * 0.3, y * 0.3, z * 0.3), n2 = fbm(x * 0.04 + 3, y * 0.04, z * 0.04, 3);
    const [s, sd] = siteDist(t, z);
    let pave = 1 - sm(s.r * (s.k == 'v' ? 0.42 : 0.8), s.r * (s.k == 'v' ? 0.5 : 0.9), sd + n1);
    let dirt = 1 - sm(1.0, 2.3, abs(z - pathZ(t)) + 0.6 * n1);
    for (const b of bridges) { const ds = abs(wrap(t - b.t)) * R; if (ds < 3 && z > riverZ(t) - riverW(t) - 9 && z < pathZ(t)) dirt = max(dirt, 1 - sm(0.8, 1.8, ds + 0.4 * n1)); }
    if (s.k == 'v') dirt = max(dirt, (1 - sm(s.r * 0.6, s.r * 0.95, sd + 2 * n1)) * 0.75);
    dirt = max(dirt, 1 - sm(WATER + 0.05, WATER + 0.55, h + 0.15 * n1));
    let rock = max(sm(0.55, 1.0, slope + 0.15 * n1), sm(13, 20, h + 3 * n2));
    dirt *= 1 - pave; rock *= 1 - pave; rock *= 1 - dirt * (h < WATER + 0.6 ? 0.3 : 1);
    const sum = pave + dirt + rock; if (sum > 1) { pave /= sum; dirt /= sum; rock /= sum; }
    SP[a * 3] = dirt; SP[a * 3 + 1] = rock; SP[a * 3 + 2] = pave;
    GM[a] = h < WATER + 0.3 ? 0 : max(0, 1 - 1.6 * (pave + dirt + rock));
    const b = 0.86 + 0.5 * n2 + 0.06 * n1, wet = 1 - 0.45 * (1 - sm(WATER - 0.2, WATER + 0.5, h));
    col.push(b * wet * 0.98, b * wet * (1.0 + 0.05 * n2), b * wet * 0.95);
    if (i < NT && j < NZ) { const c = a + N1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('splat', new T.BufferAttribute(SP, 3));
  g.setIndex(idx); g.computeVertexNormals();
  const nr = g.attributes.normal;
  for (let j = 0; j <= NZ; j++) {
    const a = j, b = NT * N1 + j, x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = hypot(x, y, z);
    nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l);
  }
  const mat = patch(new T.MeshStandardMaterial({ map: tex.grass_c, normalMap: tex.grass_n, roughness: 0.92, vertexColors: true, shadowSide: T.DoubleSide }), {
    key: 'terrain', macro: '.86 + .28 * mc_',
    diffuse: `{ float hg_ = ${R.toFixed(1)} - length(vWp.xy); float uw_ = smoothstep(${(WATER + 0.05).toFixed(2)}, ${(WATER - 0.5).toFixed(2)}, hg_); float ca_ = pow(.5 + .5 * sin(vn_(vWp * 1.3 + uTime * .22) * 12.566), 6.) + .5 * pow(.5 + .5 * sin(vn_(vWp * 2.1 - uTime * .17) * 12.566), 6.); diffuseColor.rgb *= 1. + uw_ * ca_ * 1.3 * dayF(vWp) * insideF(vWp); }`,
    uniforms: { tC1: { value: tex.dirt_c }, tC2: { value: tex.rock_c }, tC3: { value: tex.pave_c }, tN1: { value: tex.dirt_n }, tN2: { value: tex.rock_n }, tN3: { value: tex.pave_n } },
    vpars: 'attribute vec3 splat; varying vec3 vSplat;\n', vert: 'vSplat = splat;',
    fpars: 'uniform sampler2D tC1, tC2, tC3, tN1, tN2, tN3; varying vec3 vSplat;\n',
    fdefs: `
      vec4 gBw;
      vec4 splatC(vec2 uv){
        vec4 c0 = mix(texture2D(map, uv), texture2D(map, uv * .28 + .37), .45) * vec4(.95, 1., .9, 1.);
        vec4 c1 = texture2D(tC1, uv) * vec4(.78, .74, .68, 1.), c2 = mix(texture2D(tC2, uv * .5), texture2D(tC2, uv * .12), .4) * 1.2, c3 = texture2D(tC3, uv) * (.9 + .2 * texture2D(tC2, uv * .07).g);
        float w0 = max(0., 1. - vSplat.x - vSplat.y - vSplat.z); vec3 L = vec3(.3, .6, .1);
        vec4 m = vec4(w0 + dot(c0.rgb, L) * .35, vSplat.x + dot(c1.rgb, L) * .35, vSplat.y + dot(c2.rgb, L) * .35, vSplat.z + dot(c3.rgb, L) * .35) * step(.004, vec4(w0, vSplat));
        float mx = max(max(m.x, m.y), max(m.z, m.w)) - .14;
        gBw = max(m - mx, 0.); gBw /= max(gBw.x + gBw.y + gBw.z + gBw.w, 1e-4);
        return c0 * gBw.x + c1 * gBw.y + c2 * gBw.z + c3 * gBw.w;
      }
      vec4 splatN(vec2 uv){
        return texture2D(normalMap, uv) * gBw.x + texture2D(tN1, uv) * gBw.y + texture2D(tN2, uv * .5) * gBw.z + texture2D(tN3, uv) * gBw.w;
      }`,
    frag: s => {
      s.fragmentShader = s.fragmentShader
        .replace('#include <map_fragment>', T.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'splatC( vMapUv )'))
        .replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'splatN( vNormalMapUv )'));
    },
  });
  const mesh = new T.Mesh(g, mat); mesh.receiveShadow = true; mesh.castShadow = true; scene.add(mesh);
  return mesh;
}

function waterNormal() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), im = x.createImageData(n, n), hgt = new Float32Array(n * n), waves = [];
  let seed = 5; const r = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  for (let k = 0; k < 28; k++) { const fx = Math.round((r() * 2 - 1) * 9), fy = Math.round((r() * 2 - 1) * 9); waves.push([fx, fy, r() * TAU, 1 / (1 + hypot(fx, fy))]); }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { let h = 0; for (const [fx, fy, p, a] of waves) h += a * sin(TAU * (fx * i + fy * j) / n + p); hgt[j * n + i] = h; }
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const dx = hgt[j * n + (i + 1) % n] - hgt[j * n + (i + n - 1) % n], dy = hgt[((j + 1) % n) * n + i] - hgt[((j + n - 1) % n) * n + i];
    const l = hypot(dx * 1.5, dy * 1.5, 1), o = (j * n + i) * 4;
    im.data[o] = 127.5 - 127.5 * dx * 1.5 / l; im.data[o + 1] = 127.5 - 127.5 * dy * 1.5 / l; im.data[o + 2] = 127.5 + 127.5 / l; im.data[o + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
  return t;
}

export function buildWater(scene) {
  const n = NT / 2, m = 28, pos = [], uv = [], col = [], dep = [], idx = [], v = new T.Vector3();
  const push = (t, z, u, w) => {
    P(t, z, WATER, v); pos.push(v.x, v.y, v.z); uv.push(u, w);
    const d = WATER - terrain(t, z), ab = 1 - Math.exp(-max(d, 0) * 1.15);
    dep.push(d);
    col.push(lerp(0.1, 0.012, ab), lerp(0.17, 0.035, ab), lerp(0.15, 0.05, ab), d < -0.02 ? 0 : sm(-0.02, 0.4, d) * lerp(0.5, 0.94, ab));
  };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const t = i / n * TAU, w = riverW(t) + 3.5;
    push(t, riverZ(t) + (j / m * 2 - 1) * w, i / n * 272, (j / m * 2 - 1) * w / 6);
    if (i < n && j < m) { const a = i * (m + 1) + j, c = a + m + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  for (const f of falls) { // tributaries running from the wall outlets down the gorges
    const base = pos.length / 3, z1 = riverZ(f.t), nz = Math.ceil((z1 + HW) / 0.8), mm = 10;
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= mm; j++) {
      const z = -HW + 0.3 + (z1 + HW - 0.3) * i / nz, off = fallC(f, z) + (j / mm * 2 - 1) * 6.5;
      push(f.t + off / R, z, z / 6, off / 6);
      if (i < nz && j < mm) { const a = base + i * (mm + 1) + j, c = a + mm + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 4));
  g.setAttribute('aDepth', new T.Float32BufferAttribute(dep, 1));
  g.setIndex(idx); g.computeVertexNormals();
  const mat = patch(new T.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.05, metalness: 0, normalMap: waterNormal(), normalScale: new T.Vector2(0.3, 0.3), depthWrite: false, envMapIntensity: 0.7 }), {
    key: 'water',
    vpars: 'attribute float aDepth; varying float vDp;\n', vert: 'vDp = aDepth;', fpars: 'varying float vDp;\n',
    diffuse: `{ float fm_ = 1. - smoothstep(.0, .3, vDp); float fn_ = vn_(vWp * 2.3 + vec3(uTime * .3, uTime * .22, uTime * .17)) * .6 + vn_(vWp * 6.1 - uTime * .4) * .4;
      float foam_ = fm_ * smoothstep(.42, .66, fn_ + fm_ * .22) * step(-.02, vDp);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .84, .84), foam_ * .85); diffuseColor.a = max(diffuseColor.a, foam_ * .9); }`,
    light: `{ float fr_ = .03 + .97 * pow(1. - max(dot(normal, geometryViewDir), 0.), 5.);
      vec3 rw_ = normalize((vec4(reflect(-geometryViewDir, normal), 0.) * viewMatrix).xyz); float hh_ = max(dot(rw_, vec3(normalize(-vWp.xy), 0.)), 0.);
      vec3 skyR_ = mix(vec3(.012, .018, .035), mix(vec3(.55, .68, .86), vec3(.18, .32, .62), smoothstep(0., .6, hh_)), dk_);
      skyR_ += vec3(1., .8, .55) * pow(max(dot(rw_, uSun), 0.), 180.) * 6. * smoothstep(0., .1, e_);
      reflectedLight.indirectSpecular += skyR_ * fr_ * .75; diffuseColor.a = mix(diffuseColor.a, 1., fr_ * .92) * step(.004, diffuseColor.a); }`,
    frag: s => {
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )',
        '(texture2D(normalMap, vNormalMapUv + vec2(uTime * .035, uTime * .012)) * .4 + texture2D(normalMap, vNormalMapUv * 1.9 + vec2(uTime * .06, -uTime * .02)) * .3 + texture2D(normalMap, vNormalMapUv * 4.8 + vec2(-uTime * .05, uTime * .07)) * .3)'));
    },
  });
  const mesh = new T.Mesh(g, mat); mesh.receiveShadow = true; mesh.renderOrder = 2; scene.add(mesh);
  return mesh;
}
