import * as T from 'three';
import { R, HW, W, PI, TAU, WATER, sin, cos, abs, max, min, exp, hypot, floor, sm, lerp, clamp, wrap, noise, fbm, ridged, P, patch } from './common.js';

export const NT = 2560, NZ = 176, UN = 520;

// Iconic Stranger ring layout (continuous river flowing in +t direction):
//  0.00 - 1.05 : River Lowlands (entry airlock, wide calm river, sandy banks, stilt lodges)
//  1.05 - 2.35 : Cinder Isles (wide basin split around rocky island with towering Island Tower + stilt walkways)
//  2.35 - 3.95 : Hidden Gorge (narrow sheer basalt canyon with cliffside lodges + high suspension bridges)
//  3.95 - 4.18 : Aqueduct Water-Lift (raises river up +14m into the Reservoir)
//  4.18 - 5.24 : Great Reservoir (huge deep turquoise basin with Submerged Bell Vault)
//  5.24        : Massive Curved Hydro-Dam (14m drop into rushing canyon rapids 5.24 - 5.88)

export const TP = 4.06, TD = 5.24, LIFT = 14.5, MID = 5.5;
const norm = t => ((t % TAU) + TAU) % TAU;

const isReservoir = t => sm(4.09, 4.24, norm(t)) * (1 - sm(5.06, 5.23, norm(t)));
const isCinder = t => sm(1.12, 1.38, norm(t)) * (1 - sm(2.02, 2.32, norm(t)));
const isGorge = t => sm(2.42, 2.68, norm(t)) * (1 - sm(3.62, 3.94, norm(t)));

export const riverZ = t => {
  const tt = norm(t);
  const base = 10 * sin(2 * tt + 0.4) + 5.5 * sin(5 * tt + 1.1) + 2.2 * sin(9 * tt);
  // Straighten river gently into center for Reservoir and Cinder Isles basin
  return base * (1 - 0.85 * isReservoir(tt)) * (1 - 0.65 * isCinder(tt));
};

export const riverW = t => {
  const tt = norm(t);
  let w = 9.5 + 2.0 * sin(6 * tt + 0.3) + 1.1 * sin(13 * tt);
  w += 15.5 * isCinder(tt);
  w -= 3.2 * isGorge(tt);
  w += 25.0 * isReservoir(tt);
  return max(5.8, w);
};

export const pathZ = t => {
  const tt = norm(t);
  const rz = riverZ(tt), rw = riverW(tt);
  return min(HW - 9, rz + rw + 5.5 + 1.8 * sin(7 * tt));
};

export function riverLift(t) {
  const tt = norm(t);
  if (tt < TP - 0.02 || tt > TD + 0.62) return 0;
  if (tt < TD) return LIFT * sm(TP - 0.01, TP + 0.01, tt);
  let v = MID;
  for (let i = 0; i < 5; i++) {
    const c = TD + 0.09 + i * 0.105;
    v -= (MID / 5) * sm(c - 0.02, c + 0.02, tt);
  }
  return lerp(LIFT, v, sm(TD, TD + 0.012, tt));
}

export function lift(t, z) {
  const tt = norm(t);
  if (tt < TP - 0.36 || tt > TD + 0.90) return 0;
  const land = LIFT * sm(TP - 0.34, TP - 0.03, tt) * (1 - sm(TD + 0.04, TD + 0.86, tt));
  const rv = riverLift(tt);
  if (abs(land - rv) < 0.01) return land;
  const w = riverW(tt), d = abs(z - riverZ(tt)) + 1.8 * noise(R * cos(tt) * 0.14, R * sin(tt) * 0.14, z * 0.14);
  return lerp(rv, land, sm(w + 1.0, w + 6.5, d));
}

export const waterLevel = (t, z) => WATER + riverLift(t);

// Handcrafted scenic settlements & landmarks
export const sites = [
  { t: 0.34, r: 16, k: 'lowlands' },
  { t: 0.78, r: 14, k: 'lowlands' },
  { t: 1.68, r: 12, k: 'cinder_tower' },
  { t: 3.12, r: 13, k: 'gorge_ruin' },
  { t: 4.55, r: 14, k: 'res_shore' },
  { t: 5.95, r: 14, k: 'lowlands' },
];

export const bridges = [
  { t: 0.56, hi: 2.2 },
  { t: 1.38, hi: 5.5 },
  { t: 2.02, hi: 6.2 },
  { t: 2.86, hi: 11.5 },
  { t: 3.44, hi: 12.0 },
  { t: 5.76, hi: 6.5 },
];

export const falls = [
  { t: 0.96 }, { t: 2.52 }, { t: 3.68 }, { t: 4.82 },
];
export const fallC = (f, z) => 4.2 * sin(z * 0.14 + f.t * 5) * sm(-HW, -HW + 14, z);
export const decks = [];

function rawH(t, z) {
  const tt = norm(t), x = R * cos(tt), y = R * sin(tt);
  const rz = riverZ(tt), w = riverW(tt), d = abs(z - rz);
  const clear = sm(w * 0.88, w + 8.5, d);
  const gorge = isGorge(tt), res = isReservoir(tt), cinder = isCinder(tt);

  // Base rolling mossy bank & forest floor
  let h = 0.85 + 1.4 * fbm(x * 0.022, y * 0.022, z * 0.022, 4) + 0.3 * noise(x * 0.10, y * 0.10, z * 0.10);
  h = h * (0.28 + 0.72 * clear);

  // Chiseled basaltic fjord cliffs on BOTH sides (dramatic stepped rock strata like Echoes of the Eye!)
  const rdg1 = ridged(x * 0.022 + 5.1, y * 0.022 + 1.3, z * 0.022, 4);
  const rdg2 = ridged(x * 0.055 - 2.7, y * 0.055 + 4.1, z * 0.055, 3);
  const crag = fbm(x * 0.09, y * 0.09, z * 0.09, 3);

  // -Z steep towering cliff wall
  const edgeNeg = max(-HW, rz - w - lerp(12, 3.5, gorge));
  const mNeg = sm(edgeNeg + 10, max(-HW, edgeNeg - 26), z);
  const cliffNegH = (16 + 34 * rdg1 + 8 * rdg2 + 16 * gorge) * Math.pow(mNeg, 0.72);
  // Subtle geological strata terracing
  const terracedNeg = cliffNegH - 1.1 * sin(cliffNegH * 0.75) * mNeg;
  h += (terracedNeg + mNeg * 4.5 * crag) * clear;

  // +Z dramatic cliff wall (high in Hidden Gorge & near outer collar, lower terraced shelf in Lowlands/Cinder)
  const edgePos = min(HW, rz + w + lerp(16, 4.5, gorge));
  const mPos = sm(edgePos - 4, min(HW, edgePos + 24), z);
  const cliffPosH = (lerp(11, 32, gorge) + lerp(18, 28, gorge) * rdg1 + 6 * rdg2) * Math.pow(mPos, 0.78);
  const terracedPos = cliffPosH - 0.9 * sin(cliffPosH * 0.7) * mPos;
  h += (terracedPos + mPos * 3.5 * crag) * clear;

  // Outer retaining rim rise right up to both circular end-wall collars so terrain meets the metal collar cleanly
  const rim = sm(HW - 11, HW, abs(z));
  h += rim * (8.5 + 7.5 * rdg1);

  // Carve river channel (deeper in Reservoir and Cinder Isles)
  const depth = 3.8 + 3.2 * res + 1.2 * cinder;
  h -= depth * (1 - sm(w * 0.35, w + 2.4, d));

  // Cinder Isles central rocky Island for the Island Tower (t=1.68, z=0) + two flanking islets
  const islets = [
    [1.68, -1.0, 12.5, 6.2],
    [1.46, 8.0, 6.5, 3.2],
    [1.92, -8.5, 7.2, 3.6],
    // Reservoir small rocky crags near shore
    [4.42, -16, 8.5, 4.8],
    [5.02, 17, 7.5, 4.2],
  ];
  for (const [it, iz, ir, ih] of islets) {
    const dd = hypot(wrap(tt - it) * R, z - iz);
    if (dd < ir) h += ih * (1 - sm(ir * 0.22, ir, dd));
  }

  // Carve side waterfall gullies on the -Z cliff
  if (z < rz - w * 0.5) {
    for (const f of falls) {
      const ds = abs(wrap(tt - f.t) * R - fallC(f, z));
      if (ds < 32) h = lerp(WATER - 0.8, h, sm(1.6, 5.8 + 0.45 * max(h, 0), ds));
    }
  }

  return h + lift(tt, z);
}

for (const s of sites) {
  if (s.k == 'cinder_tower') { s.z = -1.0; s.h = 3.2; }
  else if (s.k == 'gorge_ruin') { s.z = riverZ(s.t) + riverW(s.t) + 12; s.h = max(rawH(s.t, s.z), 8.5); }
  else { s.z = min(pathZ(s.t), HW - 15); s.h = max(rawH(s.t, s.z), 1.0); }
}

export function siteDist(t, z) {
  let best = null, bd = 1e9;
  for (const s of sites) {
    const d = hypot(wrap(t - s.t) * R, z - s.z);
    if (d - s.r < bd) { bd = d - s.r; best = s; }
  }
  return [best, bd + best.r];
}

function terrainH(t, z) {
  let h = rawH(t, z);
  for (const s of sites) {
    if (s.k == 'cinder_tower') continue;
    const d = hypot(wrap(t - s.t) * R, z - s.z);
    if (d < s.r * 1.2) h = lerp(h, s.h, 1 - sm(s.r * 0.65, s.r * 1.2, d));
  }
  return h;
}

const N1 = NZ + 1;
export const HF = new Float32Array((NT + 1) * N1), GM = new Float32Array((NT + 1) * N1);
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
    P(tt, z, h, v); pos.push(v.x, v.y, v.z); uv.push(i / NT * UN, z / 3.2);
    const hx = HF[((i + 1) % NT) * N1 + j] - HF[((i + NT - 1) % NT) * N1 + j];
    const hz = HF[i * N1 + min(NZ, j + 1)] - HF[i * N1 + max(0, j - 1)];
    const slope = hypot(hx / (2 * dt), hz / (2 * dz));
    const x = R * cos(t), y = R * sin(t);
    const n1 = noise(x * 0.25, y * 0.25, z * 0.25), n2 = fbm(x * 0.04 + 3, y * 0.04, z * 0.04, 3);
    const [s, sd] = siteDist(t, z);
    const wl = waterLevel(t, z);

    let pave = s.k == 'lowlands' ? 1 - sm(s.r * 0.34, s.r * 0.44, sd + n1) : 0;
    // Warm ochre sandy beaches & riverbanks (signature Echoes of the Eye contrast against teal river!)
    let dirt = 1 - sm(wl + 0.15, wl + 1.55, h + 0.35 * n1);
    dirt = max(dirt, (1 - sm(0.9, 2.2, abs(z - pathZ(t)) + 0.5 * n1)) * (1 - sm(0.55, 0.85, slope)));
    // Basalt / slate cliffs on steep slopes & upper walls
    let rock = max(sm(0.42, 0.78, slope + 0.12 * n1), sm(11, 19, h - lift(t, z) + 3 * n2));
    dirt *= 1 - pave; rock *= 1 - pave; rock *= 1 - dirt * (h < wl + 0.9 ? 0.25 : 0.9);
    const sum = pave + dirt + rock;
    if (sum > 1) { pave /= sum; dirt /= sum; rock /= sum; }
    SP[a * 3] = dirt; SP[a * 3 + 1] = rock; SP[a * 3 + 2] = pave;
    GM[a] = h < wl + 0.45 ? 0 : max(0, 1 - 1.5 * (pave + dirt + rock));

    // Echoes of the Eye palette: cool slate-teal rocks, damp warm ochre banks, muted olive-moss floor
    const b = 0.86 + 0.36 * n2 + 0.06 * n1;
    const wet = 1 - 0.38 * (1 - sm(wl - 0.2, wl + 0.7, h));
    const coolRock = sm(0.35, 0.85, rock);
    const cr = lerp(0.92, 0.66, coolRock) * b * wet;
    const cg = lerp(0.90, 0.84, coolRock) * b * wet;
    const cb = lerp(0.76, 0.92, coolRock) * b * wet;
    col.push(cr, cg, cb);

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
    const a = j, b = NT * N1 + j, x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = hypot(x, y, z) || 1;
    nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l);
  }
  const mat = patch(new T.MeshStandardMaterial({ map: tex.grass_c, normalMap: tex.grass_n, roughness: 0.94, vertexColors: true, shadowSide: T.DoubleSide }), {
    key: 'terrain',
    macro: '.84 + .32 * mc_',
    diffuse: `{
      float hg_ = ${R.toFixed(1)} - length(vWp.xy);
      float uw_ = smoothstep(${(WATER + 0.1).toFixed(2)}, ${(WATER - 0.6).toFixed(2)}, hg_);
      float ca_ = pow(max(.5 + .5 * sin(vn_(vWp * 1.2 + uTime * .22) * 12.566), 1e-4), 6.);
      diffuseColor.rgb *= 1. + uw_ * ca_ * 0.9 * uSunPower * insideF(vWp);
    }`,
    uniforms: { tC1: { value: tex.dirt_c }, tC2: { value: tex.rock_c }, tC3: { value: tex.pave_c }, tN1: { value: tex.dirt_n }, tN2: { value: tex.rock_n }, tN3: { value: tex.pave_n } },
    vpars: 'attribute vec3 splat; varying vec3 vSplat;\n', vert: 'vSplat = splat;',
    fpars: 'uniform sampler2D tC1, tC2, tC3, tN1, tN2, tN3; varying vec3 vSplat;\n',
    fdefs: `
      vec4 gBw;
      vec4 splatC(vec2 uv){
        // Mossy muted woodland floor
        vec4 c0 = mix(texture2D(map, uv), texture2D(map, uv * .26 + .37), .45) * vec4(.66, .72, .52, 1.);
        // Warm sandy-ochre Stranger riverbank
        vec4 c1 = texture2D(tC1, uv) * vec4(.96, .84, .64, 1.);
        // Cool sculpted teal-slate basalt cliff
        vec4 c2 = mix(texture2D(tC2, uv * .45), texture2D(tC2, uv * .11), .45) * vec4(.64, .82, .88, 1.);
        // Weathered timber/stone plaza
        vec4 c3 = texture2D(tC3, uv) * vec4(.78, .76, .72, 1.);
        float w0 = max(0., 1. - vSplat.x - vSplat.y - vSplat.z); vec3 L = vec3(.3, .6, .1);
        vec4 m = vec4(w0 + dot(c0.rgb, L) * .32, vSplat.x + dot(c1.rgb, L) * .32, vSplat.y + dot(c2.rgb, L) * .32, vSplat.z + dot(c3.rgb, L) * .32) * step(.004, vec4(w0, vSplat));
        float mx = max(max(m.x, m.y), max(m.z, m.w)) - .14;
        gBw = max(m - mx, 0.); gBw /= max(gBw.x + gBw.y + gBw.z + gBw.w, 1e-4);
        return c0 * gBw.x + c1 * gBw.y + c2 * gBw.z + c3 * gBw.w;
      }
      vec4 splatN(vec2 uv){
        return texture2D(normalMap, uv) * gBw.x + texture2D(tN1, uv) * gBw.y + texture2D(tN2, uv * .45) * gBw.z + texture2D(tN3, uv) * gBw.w;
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

export function foamTex() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), im = x.createImageData(n, n), d = im.data;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = i / n * TAU, b = j / n * TAU, X = cos(a) * 1.1, Y = sin(a) * 1.1, Z = cos(b) * 4.5, W2 = sin(b) * 4.5;
    const f = fbm(X + W2 * 0.31, Y + Z * 0.27, Z * 0.6 + W2 * 0.5 + X, 5) + 0.35 * fbm(X * 4 + 3, Y * 4 + W2, Z * 2, 3);
    const v = sm(0.0, 0.28, f) * 255, k = (j * n + i) * 4; d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
  return t;
}

export function buildWater(scene, tex, foam) {
  const n = NT / 2, m = 42, pos = [], uv = [], col = [], dep = [], flow = [], idx = [], v = new T.Vector3();
  const push = (t, z, u, w, fl) => {
    const lv = WATER + lift(t, z);
    P(t, z, lv, v); pos.push(v.x, v.y, v.z); uv.push(u, w);
    const d = lv - terrain(t, z), ab = 1 - Math.exp(-max(d, 0) * 0.65);
    dep.push(d); flow.push(fl);
    // Iconic Outer Wilds Stranger deep glacial teal / turquoise water palette!
    col.push(
      lerp(0.08, 0.015, ab),
      lerp(0.32, 0.135, ab),
      lerp(0.35, 0.185, ab),
      d < -0.02 ? 0 : sm(-0.02, 0.75, d) * lerp(0.55, 0.94, ab)
    );
  };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const t = i / n * TAU, w0 = riverW(t), w = w0 + 4.0, q = j / m * 2 - 1;
    const slopeDrop = abs(riverLift(t + 0.008) - riverLift(t - 0.008)) * 3.8;
    const inRapids = (riverLift(t) > 0.05 && riverLift(t) < LIFT - 0.5) ? 1.15 : 0;
    const fl = (0.35 + 1.8 / w0 + min(3.4, slopeDrop) + inRapids) * (1 - 0.68 * q * q);
    push(t, riverZ(t) + q * w, i / n * 240, q * w / 6, fl);
    if (i < n && j < m) { const a = i * (m + 1) + j, c = a + m + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  for (const f of falls) {
    const base = pos.length / 3, z1 = riverZ(f.t), nz = Math.ceil((z1 + HW) / 0.9), mm = 10;
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= mm; j++) {
      const z = -HW + 0.3 + (z1 + HW - 0.3) * i / nz, q = j / mm * 2 - 1, off = fallC(f, z) + q * 5.8;
      push(f.t + off / R, z, z / 6, off / 6, 1.4 * (1 - 0.6 * q * q) * (1 + 1.1 * sm(-HW + 14, -HW, z)));
      if (i < nz && j < mm) { const a = base + i * (mm + 1) + j, c = a + mm + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 4));
  g.setAttribute('aDepth', new T.Float32BufferAttribute(dep, 1));
  g.setAttribute('aFlow', new T.Float32BufferAttribute(flow, 1));
  g.setIndex(idx); g.computeVertexNormals();

  const mat = patch(new T.MeshStandardMaterial({
    vertexColors: true, transparent: true, roughness: 0.08, metalness: 0.05,
    normalMap: tex.water1_n, normalScale: new T.Vector2(0.45, 0.45), depthWrite: false, envMapIntensity: 0.85
  }), {
    key: 'water', noMist: true,
    uniforms: { tN2: { value: tex.water2_n }, tFoam: { value: foam } },
    vpars: 'attribute float aDepth, aFlow; varying float vDp, vFl;\n', vert: 'vDp = aDepth; vFl = aFlow;',
    fpars: 'varying float vDp, vFl; uniform sampler2D tN2, tFoam;\n',
    fdefs: `
      vec4 flowS(sampler2D s, vec2 uv, float sc, float sp){
        float p0 = fract(uTime * .14 * sp), p1 = fract(uTime * .14 * sp + .5);
        vec2 fl = vec2(vFl * 2.5, 0.);
        return mix(texture2D(s, uv * sc - fl * p0), texture2D(s, uv * sc + vec2(.37, .61) - fl * p1), abs(2. * p0 - 1.));
      }
      vec4 waterN(vec2 uv){ return flowS(normalMap, uv, .48, 1.) * .52 + flowS(tN2, uv, 1.5, 1.35) * .48; }`,
    diffuse: `{
      float edge_ = 1. - smoothstep(.0, .42, vDp);
      float st_ = flowS(tFoam, vMapUvW, .95, 1.15).r * .62 + flowS(tFoam, vMapUvW, 2.5, 1.6).r * .38;
      // Subtle current streaks + crisp white rapids foam
      float streak_ = smoothstep(.56, .82, st_) * smoothstep(.35, 1.2, vFl) * .28;
      float rapid_ = smoothstep(.95, 2.3, vFl) * smoothstep(.36, .68, st_) * .88;
      float shore_ = edge_ * smoothstep(.24, .58, st_ + edge_ * .32) * .78;
      float foam_ = clamp(shore_ + rapid_ + streak_, 0., 1.) * step(-.02, vDp);
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.78, .92, .90), foam_ * .92);
      diffuseColor.a = max(diffuseColor.a, foam_ * .95);
    }`,
    light: `{
      float fr_ = .04 + .96 * pow(max(1. - max(dot(normal, geometryViewDir), 0.), 1e-4), 4.5);
      vec3 rw_ = normalize((vec4(reflect(-geometryViewDir, normal), 0.) * viewMatrix).xyz + vec3(1e-4));
      vec3 toS_ = normalize(uSunPos - vWp + vec3(1e-4));
      vec3 envC_ = mix(vec3(.02, .06, .08), vec3(.22, .44, .48), uSunPower);
      envC_ += vec3(1.0, .92, .74) * (pow(max(dot(rw_, toS_), 1e-4), 160.) * 2.4 + pow(max(dot(rw_, toS_), 1e-4), 18.) * .20) * uSunPower;
      reflectedLight.indirectSpecular += envC_ * fr_ * .85;
      diffuseColor.a = mix(diffuseColor.a, 1., fr_ * .88) * step(.004, diffuseColor.a);
    }`,
    frag: s => {
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vMapUvW;\nvoid main() {\n vMapUvW = uv;');
      s.fragmentShader = ('varying vec2 vMapUvW;\n' + s.fragmentShader)
        .replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'waterN( vNormalMapUv )'));
    },
  });
  const mesh = new T.Mesh(g, mat); mesh.receiveShadow = true; mesh.renderOrder = 2; scene.add(mesh);
  return mesh;
}
