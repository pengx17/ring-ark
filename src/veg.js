import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';
import * as T from 'three';
import { LOW, STY, BAND, R, HW, PI, TAU, WATER, sin, cos, abs, max, min, hypot, floor, sm, lerp, wrap, noise, fbm, rng, P, frame, patch, SWAY, TRANSLUCENT, colorize, merge, SMOOTH } from './common.js';
import { pineGeo, leafGeo, ezGeo, styTree, styRock, lpPine, lpRock, lpBamboo, bambooLeafMat, softTree, softPine, softRock, branchTree, leafCardMat, facetRock, fernClump, fernMat, hullTree, clumpTex, leafTex, needleTex } from './trees.js';
import { stamp, terrain, grassMask, siteDist, waterLevel, TD, biome, riverZ, riverW, pathZ, falls, fallC, trailDist, autumn } from './terrain.js';

const V = new T.Vector3();

function rockGeo(seed) {
  const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position, r = rng(seed), sx = 0.7 + r() * 0.7, sy = 0.45 + r() * 0.4, sz = 0.7 + r() * 0.7;
  for (let k = 0; k < p.count; k++) { V.fromBufferAttribute(p, k); const s = 1 + 0.35 * noise(V.x * 1.3 + seed, V.y * 1.3, V.z * 1.3); p.setXYZ(k, V.x * s * sx, V.y * s * sy, V.z * s * sz); }
  g.computeVertexNormals();
  return g;
}
function tuftGeo(seed, flower) {
  const r = rng(seed), pos = [], nor = [], col = [], n = flower ? 3 : STY >= 1 ? 5 : 7;
  for (let k = 0; k < n; k++) {
    const a = r() * TAU, d = r() * 0.3, ox = cos(a) * d, oz = sin(a) * d, hh = flower ? 0.32 + r() * 0.2 : 0.22 + r() * 0.36, w = flower ? 0.01 : STY >= 1 ? 0.05 + r() * 0.035 : 0.016 + r() * 0.014, b = r() * TAU, lx = cos(b) * hh * 0.35, lz = sin(b) * hh * 0.35;
    const px = -sin(b) * w, pz = cos(b) * w;
    const bl = [ox - px, 0, oz - pz], br = [ox + px, 0, oz + pz], ml = [ox - px * 0.7 + lx * 0.35, hh * 0.55, oz - pz * 0.7 + lz * 0.35], mr = [ox + px * 0.7 + lx * 0.35, hh * 0.55, oz + pz * 0.7 + lz * 0.35], tp = [ox + lx, hh, oz + lz];
    const tris = [bl, br, mr, bl, mr, ml, ml, mr, tp], cs = [0, 0, 0.55, 0, 0.55, 0.55, 0.55, 0.55, 1];
    tris.forEach((p, i) => { pos.push(...p); nor.push(lx * 0.6, 1, lz * 0.6); const q = cs[i]; if (STY >= 1) col.push(lerp(0.1, 0.14, q), lerp(0.24, 0.31, q), lerp(0.045, 0.06, q)); else col.push(lerp(0.035, 0.12, q), lerp(0.075, 0.21, q), lerp(0.03, 0.075, q)); });
    if (flower) {
      const s = 0.038, c = [tp[0], tp[1], tp[2]];
      for (let m = 0; m < 5; m++) {
        const a0 = m / 5 * TAU, a1 = (m + 1) / 5 * TAU;
        pos.push(c[0], c[1] + 0.01, c[2], c[0] + cos(a0) * s, c[1], c[2] + sin(a0) * s, c[0] + cos(a1) * s, c[1], c[2] + sin(a1) * s);
        for (let q = 0; q < 3; q++) { nor.push(0, 1, 0); col.push(1.5, 1.5, 1.5); }
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}

export function buildVeg(scene, tex, colliders, blocked, MD) {
  { const b0 = blocked; blocked = (t, z, r) => b0(t, z, r) || trailDist(t, z) < r + 1.4; } // nothing grows or lies on the mountain trails
  const r = rng(42), M = new T.Matrix4();
  const lt = tex.leafCluster, ntx = needleTex();
  const fol = { alphaTest: 0.42, alphaToCoverage: true, vertexColors: true, roughness: 0.78, side: T.DoubleSide };
  const leafMat = patch(new T.MeshStandardMaterial({ map: lt, ...fol }), { key: 'leaf', vert: SWAY('.0011'), light: TRANSLUCENT });
  const pineMat = patch(new T.MeshStandardMaterial({ map: ntx, ...fol }), { key: 'leaf', vert: SWAY('.0011'), light: TRANSLUCENT });
  const barkMat = patch(new T.MeshStandardMaterial({ map: tex.bark_c, normalMap: tex.bark_n, roughness: 0.95, color: 0x8a7a6a }), { key: 'bark', vert: SWAY('.0011') });
  const bushMat = patch(new T.MeshStandardMaterial({ map: lt, ...fol }), { key: 'bush', vert: SWAY('.006'), light: TRANSLUCENT });
  const rockMat = patch(new T.MeshStandardMaterial({ map: tex.rock_c, roughness: 0.95, flatShading: true, color: 0xb5b0a8 }));

  const styM = patch(new T.MeshStandardMaterial({ vertexColors: true, flatShading: !SMOOTH, roughness: 0.92 }), { key: 'sty', vert: SWAY('.0011') }), styS = patch(new T.MeshStandardMaterial({ vertexColors: true, flatShading: !SMOOTH, roughness: 0.95 }), { key: 'styS' });
  let kinds;
  const pLeaf = patch(new T.MeshStandardMaterial({ map: STY == 2 ? clumpTex() : null, alphaTest: 0.5, alphaToCoverage: true, vertexColors: true, roughness: 1 }), { key: 'pleaf', vert: SWAY('.0011'), diffuse: STY == 2 ? 'diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, vMapUv, 10.).rgb, .7);' : '' }), pCore = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { key: 'pcore', vert: SWAY('.0011') });
  let nP = 3, nG = 4;
  if (STY == 2) { const Gs = [[0.2, 0.42, 0.1], [0.15, 0.36, 0.09], [0.27, 0.46, 0.1], [0.13, 0.33, 0.14]];
    nP = 6; nG = 8;
    kinds = [...[[14, 6, 8], [17, 7, 9], [11, 5.2, 7], [19, 6.4, 10], [13, 7.4, 7], [9, 4.8, 6]].map(([H, W, n], i) => hullTree(1 + i, H, W, n, [0.07 - 0.01 * (i % 2), 0.24 - 0.015 * (i % 3), 0.15], 'pine')),
      ...[[9, 6.5, 6], [11, 7.5, 6], [8, 6, 6], [10, 7, 6], [13, 5.2, 5], [7.5, 8.5, 8], [12, 9, 9], [6.5, 5, 4]].map(([H, W, n], i) => hullTree(11 + i * 7, H, W, n, Gs[i % 4].map((v, j) => v * (i > 3 ? [0.9, 1.06, 1.2][j] : 1)))), hullTree(15, 9, 6.5, 6, [0.7, 0.2, 0.06]), hullTree(16, 8, 6, 6, [0.58, 0.1, 0.06]), hullTree(17, 10, 7, 6, [0.8, 0.5, 0.06])].map(g => ({ ...g, sty: 1, mat: pLeaf, bmat: pCore, list: [] })); }
  else if (STY) { const Gs = [[0.16, 0.36, 0.08], [0.12, 0.3, 0.07], [0.22, 0.4, 0.08], [0.1, 0.28, 0.12]];
    const ROUND = typeof location == 'undefined' || !location.search.includes('round=0'), lodK = (f, ...a) => { const g = f(...a, false), l = f(...a, true); return { ...g, lo: l.leaf, trunkLo: l.trunk, lod: 1 }; };
    // broadleaf woods of many forms (see branchTree): each stand's species picks one of these, and no two trees of a form are alike
    const BF = ['camphor', 'round', 'multi', 'column', 'young', 'lean', 'camphor', 'round'], bt = (sd, f, tn) => ({ ...lodK(branchTree, sd, f, tn), form: f });
    nP = 6; nG = 8; kinds = (ROUND ? [...[1, 2, 3, 4].map(sd => lodK(softPine, sd, [0.06 + 0.008 * (sd % 2), 0.2 - 0.01 * (sd % 3), 0.13])), bt(5, 'cloud', [0.07, 0.2, 0.12]), bt(6, 'cloud', [0.06, 0.18, 0.13]), ...BF.map((f, i) => bt(11 + i * 3, f, Gs[i % 4].map((v, j) => v * (i > 3 ? [0.92, 1.04, 1.12][j] : 1)))), bt(15, 'round', [0.86, 0.2, 0.015]), bt(16, 'maple', [0.68, 0.07, 0.02]), bt(17, 'lean', [0.88, 0.34, 0.015]), bt(19, 'old', [0.13, 0.32, 0.09])]
    : [...[1, 2, 3, 4, 5, 6].map(sd => lpPine(sd, [0.06 + 0.008 * (sd % 2), 0.2 - 0.01 * (sd % 3), 0.13])), ...[11, 12, 13, 14, 15, 16, 17, 18].map((sd, i) => styTree(sd + 30 * (i > 3), 'leaf', Gs[i % 4])), styTree(15, 'leaf', [0.62, 0.16, 0.05]), styTree(16, 'leaf', [0.5, 0.08, 0.05]), styTree(17, 'leaf', [0.7, 0.42, 0.05])]).map(g => ({ ...g, mat: styM, bmat: styM, list: [] })); }
  else {
  const ezMat = {}; for (const n of ['oak', 'ash', 'aspen', 'pine']) ezMat[n] = patch(new T.MeshStandardMaterial({ map: tex['ez' + n + '_c'], ...fol, alphaTest: n == 'pine' ? 0.3 : 0.45 }), { key: 'leaf', vert: SWAY('.0011'), light: TRANSLUCENT });
  const G = [0.8, 0.95, 0.62]; kinds = [['Pine Medium', 1, 15, [0.75, 0.95, 0.78]], ['Pine Large', 2, 18, [0.75, 0.95, 0.78]], ['Pine Small', 3, 11, [0.8, 1, 0.8]],
    ['Oak Medium', 11, 11, G], ['Oak Large', 12, 14, [0.72, 0.9, 0.58]], ['Ash Medium', 13, 12, [0.85, 1, 0.66]], ['Ash Large', 14, 15, [0.78, 0.96, 0.6]],
    ['Aspen Medium', 15, 12, [1.5, 0.55, 0.3]], ['Oak Medium', 16, 10, [1.45, 0.42, 0.26]], ['Aspen Large', 17, 14, [1.6, 1.25, 0.35]]].map(([ps, sd, hh, tint]) => { const g = ezGeo(ps, sd, hh, tint); return { ...g, mat: ezMat[g.tex], pine: g.tex == 'pine', list: [] }; });
  }
  const bushes = [leafGeo(21, 1), MD.fern_02, MD.fern_02, MD.shrub_03, MD.shrub_sorrel_01].map(g => ({ leaf: g.leaf || g.geo, mat: g.mat, list: [] }));
  const rocks = [MD.rock_07, MD.rock_09, MD.rock_moss_set_01, MD.rock_moss_set_02, MD.stone_01].map((g, j) => g ? { leaf: g.geo, mat: g.mat, list: [] } : { leaf: lpRock(j + 1).scale(0.55, 0.55, 0.55), mat: styS, list: [] });
  if (STY == 2) { rocks.forEach((k, j) => { k.leaf = styRock(j + 1); k.leaf.scale(0.55, 0.55, 0.55); k.mat = styS; }); [[0, 21, [0.2, 0.42, 0.1]], [3, 22, [0.14, 0.34, 0.12]]].forEach(([bi, sd, tn]) => { const b = hullTree(sd, 1.4, 2.2, 4, tn, 'bush'); bushes[bi].leaf = b.leaf; bushes[bi].mat = pLeaf; bushes.push({ leaf: b.core, mat: pCore, list: bushes[bi].list }); }); }
  else if (STY) { const RND = !location.search.includes('round=0'), styF = patch(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }), { key: 'styF' }); rocks.forEach((k, j) => { k.leaf = RND ? facetRock(j + 1) : lpRock(j + 1); k.leaf.scale(0.55, 0.55, 0.55); k.mat = RND ? styF : styS; }); // boulders are cut into a few big flat planes, grey stone
    const bush = (sd, tn) => { if (!RND) return styTree(sd, 'bush', tn).leaf; const t = softTree(sd, tn, true); const g = t.leaf.clone(); g.translate(0, -5.6, 0); g.scale(0.32, 0.32, 0.32); return g; }; // a bush: a small rounded crown sitting on the ground
    bushes[0].leaf = bush(21, [0.14, 0.33, 0.09]); bushes[0].mat = styM; bushes[3].leaf = bush(22, [0.1, 0.28, 0.1]); bushes[3].mat = styM;
    if (RND) [[1, 23, [0.12, 0.3, 0.08]], [2, 24, [0.18, 0.36, 0.1]], [4, 25, [0.2, 0.33, 0.08]]].forEach(([bi, sd, tn]) => { bushes[bi].leaf = bush(sd, tn); bushes[bi].mat = styM; });
    if (RND) [[0, 21, [0.14, 0.33, 0.09]], [1, 23, [0.12, 0.3, 0.08]], [2, 24, [0.18, 0.36, 0.1]], [3, 22, [0.1, 0.28, 0.1]], [4, 25, [0.2, 0.33, 0.08]]].forEach(([bi, sd, tn]) => { const b = branchTree(sd, 'bush', tn); bushes[bi].leaf = merge([b.leaf, b.trunk]); bushes[bi].mat = styM; bushes.push({ leaf: b.cards, mat: leafCardMat(), list: bushes[bi].list }); });
    if (RND) [[26, [0.7, 0.16, 0.012]], [27, [0.55, 0.08, 0.015]], [28, [0.78, 0.3, 0.02]]].forEach(([sd, tn]) => bushes.push({ leaf: fernClump(sd, tn), mat: fernMat(), list: [], fern: 1 })); } // bushes: a few leafy masses on short stems, like the trees // (the scanned ferns and sorrel are crumpled photo cards: they read as a scatter of jagged polygons beside the rounded plants)
  const slopeDeg = (t, z, d = 1.5) => Math.atan(Math.hypot((terrain(t + d / R, z) - terrain(t - d / R, z)) / (2 * d), (terrain(t, z + d) - terrain(t, z - d)) / (2 * d))) * 57.3;
  const inFall = (t, z) => z < riverZ(t) && falls.some(f => abs(wrap(t - f.t) * R - fallC(f, z)) < 6);
  const stp = (t, z, d = 1.2) => abs(terrain(t + d / R, z) - terrain(t - d / R, z)) + abs(terrain(t, z + d) - terrain(t, z - d));
  // seat a rock: lowest ground under its footprint, then bury a little, so no edge ever hangs in the air
  const seat = (t, z, sc) => { let g = terrain(t, z); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; g = min(g, terrain(t + cos(a) * sc * 0.8 / R, z + sin(a) * sc * 0.8)); } return g - 0.1 * sc; };
  const TILT = new T.Matrix4(), EUL = new T.Euler(), STR = new T.Matrix4();
  const placed = [];
  if (typeof location != 'undefined' && location.search.includes('lineup')) { const t0 = +new URLSearchParams(location.search).get('th') || 1.45; [...kinds.filter(k => !k.pine), ...kinds.filter(k => k.pine)].forEach((k, i) => { const t = t0 + ((i % 5) - 2) * 9 / R, z = pathZ(t0) + 14 + floor(i / 5) * 11; k.list.push(frame(t, z, terrain(t, z) - 0.1, 0, 1).clone()); }); } // (a row of every tree form, to look them over)
  const ok = (t, z, minD) => { for (const p of placed) if (abs(wrap(t - p[0])) * R < minD && abs(z - p[1]) < minD && hypot(wrap(t - p[0]) * R, z - p[1]) < minD) return false; return true; };
  let tries = 0;
  // the gate mountain: one great peak behind the path in the stone forest, pierced right through by an arched cave; nothing else grows on its footprint
  const Q_ = new URLSearchParams(typeof location != 'undefined' ? location.search : ''), qn_ = (k, d) => Q_.has(k) ? parseFloat(Q_.get(k)) : d;
  const WM = { t: 5.5, z: min(HW - 36, pathZ(5.5) + 50) }; WM.dist = (t, z) => hypot(wrap(t - WM.t) * R * 0.85, (z - WM.z) * 1.15);
  while (placed.length < (LOW ? 3000 : 9000) && tries++ < 600000) {
    const t = r() * TAU, z = (r() * 2 - 1) * (HW - 1.5);
    if (grassMask(t, z) < 0.3 || blocked(t, z, 4.2)) continue; if (trailDist(t, z) < 3.5) continue;
    if (STY == 1 && Q_.has('gate') && WM.dist(t, z) < 46) continue;
    if (STY == 1 && biome(t, 'bamboo') > 0.2 && fbm(R * cos(t) * 0.03 + 40, R * sin(t) * 0.03, z * 0.03, 2) > 0.1 - 0.3 * biome(t, 'bamboo')) continue; // bamboo groves are pure stands: no broadleaf trees inside them
    const [s, sd] = siteDist(t, z); if (sd < s.r * (s.k == 'v' ? 1.0 : 1.05)) continue;
    if (abs(z - pathZ(t)) < 6.5) continue; // keep a clear corridor so branches never hang in the walker's face
    if (STY == 1 && abs(z) > HW - 7 && r() < 0.85) continue; // not a row of trees along the glass end wall
    const x = R * cos(t), y = R * sin(t), f = fbm(x * 0.022 + 11, y * 0.022, z * 0.022, 3), m = sm(-4, -HW + 6, z), h = terrain(t, z);
    const bB = biome(t, 'bamboo'), bMp = biome(t, 'maple'), bA = biome(t, 'alpine'), bMs = biome(t, 'marsh'), bF = biome(t, 'meadow');
    const aut = autumn(t, z), dens0 = (1 - 0.45 * bA * sm(30, 8, abs(z - pathZ(t)))) * (STY == 1 ? max(0.04 + 0.06 * bMp, 0.8 * sm(-0.05, 0.3, f)) : max(STY >= 1 ? 0.12 + 0.1 * bMp : 0.5 + 0.2 * bMp, sm(-0.25, 0.05, f))) * sm(3, 9, abs(z - pathZ(t))) * (1 - 0.55 * bB) * (1 - 0.93 * bMs) * (1 - bF * sm(-HW + 2, -HW + 10, z));
    const dens = max(dens0, 0.55 * sm(0.4, 0.8, aut));
    // the strip between the path and the river is kept open (a few specimen trees only), so the walk always looks out over the water to the far bank
    { const rz_ = riverZ(t), pz_ = pathZ(t); const au_ = autumn(t, z) > 0.4; if (STY == 1 && abs(z - rz_) < riverW(t) + (au_ ? 1.5 : 6) && r() > 0.03) continue; if (z > rz_ && z < pz_ + 3 && r() > 0.05) continue; if (!au_ && z < rz_ && z > rz_ - riverW(t) - 9 && r() > 0.35) continue; }
    if (r() > dens) continue;
    // forests are zoned, not mixed: conifers hold the alpine reach and the high slopes, broadleaf the valleys; the line between them wanders but each stand is pure
    const pine = aut < 0.4 && max(bA * 2.4 - 1.2, (h - 17) / 6) + 0.5 * (fbm(x * 0.012 + 40, y * 0.012, z * 0.012, 2)) + 0.1 * (r() - 0.5) > 0;
    // stands, not confetti: age (tree size) and species follow slow noise, so neighbours are alike and the canopy reads as patches;
    // small glades open inside the woods, the trees at a wood's edge are younger, and now and then an old giant stands above the rest
    const age = STY == 1 ? 0.5 + 0.5 * fbm(x * 0.03 + 71, y * 0.03, z * 0.03, 2) : 0, edge = STY == 1 ? sm(-0.05, 0.35, f) : 1, giant = STY == 1 && r() < 0.05;
    const scS = STY == 1 ? (pine ? 0.8 : 0.85) * (0.75 + 0.55 * age) * lerp(0.72, 1, edge) * (0.92 + 0.16 * r()) * (giant ? 1.5 : 1) : 0;
    if (STY == 1 && !pine && fbm(x * 0.06 + 300, y * 0.06, z * 0.06, 2) > 0.32) continue;
    if (!ok(t, z, pine ? (STY == 1 ? 3.4 * scS : 2.6) : STY == 1 ? 3.6 * scS : 5.2)) continue;
    if (slopeDeg(t, z) > 40 || h < waterLevel(t, z) + 0.4 || inFall(t, z)) continue;
    if (STY == 1 && h - waterLevel(t, z) > 10 && slopeDeg(t, z) < 16 && r() < 0.8) continue; // high flats stay open: places to stand and look out
    if (STY == 1 && h - waterLevel(t, z) > 6) { // on the hills trees grow only in a few compact groves on the lower slopes, never on tops or shelves' edges
      if (fbm(x * 0.03 + 123, y * 0.03, z * 0.03, 2) < 0.12 || h - waterLevel(t, z) > 16 || slopeDeg(t, z) > 30) continue;
      { let top = true; for (let q = 0; q < 6; q++) { const a = q / 6 * TAU; if (terrain(t + cos(a) * 6 / R, z + sin(a) * 6) > h + 0.8) { top = false; break; } } if (top) continue; } }
    if (STY == 1 && bA > 0.4 && h > 17) continue; // tree line: the snowy tops stay bare // soil does not hold a big tree on a cliff, and trees do not stand in water
    if (STY == 1 && pine && r() < 0.35) continue;
    placed.push([t, z]);
    const spN = STY == 1 ? Math.min(0.999, Math.max(0, 0.5 + 0.9 * fbm(x * 0.025 + 500, y * 0.025, z * 0.025, 2) + 0.12 * (r() - 0.5))) : r();
    const k = kinds[pine ? floor((STY == 1 ? spN : r()) * nP) : r() < (STY >= 1 ? (aut > 0.25 ? 1 : 0.25 * sm(0.3, 0.7, bMp)) : 0.05 + 0.2 * bMp) ? nP + nG + floor(r() * 3) : nP + (STY == 1 ? (edge < 0.45 && r() < 0.5 ? 4 : r() < 0.55 ? floor(spN * nG) : floor(r() * nG)) : floor(spN * nG))], sc = STY == 1 ? scS : (pine ? 0.7 : 0.8) + r() * 0.6;
    // trees lean a little, each its own way, more on slopes; the ground beneath is shaded litter
    { const lean = 0.03 + 0.07 * r() + 0.02 * min(3, stp(t, z)), la = r() * TAU; k.list.push(frame(t, z, h - 0.1, r() * TAU, sc).multiply(TILT.makeRotationFromEuler(EUL.set(lean * cos(la), 0, lean * sin(la)))).multiply(STR.makeScale(0.86 + 0.28 * r(), 0.86 + 0.3 * r(), 0.86 + 0.28 * r())).clone()); } // and each is stretched its own way
    stamp(t, z, (pine ? 2.2 : 3.4) * sc, 0.75, pine ? 0.4 : 0.5);
    colliders.push({ t, z, r: k.rad * sc + 0.1 });
  }
  { // a lone old tree on a rise in the meadow, seen from far off
    let b = null; for (let t = 1.2; t < 1.66; t += 0.005) for (let z = pathZ(t) + 16; z < HW - 24; z += 2.5) { const h = terrain(t, z); if (slopeDeg(t, z) > 14 || blocked(t, z, 12) || placed.some(p => hypot(wrap(t - p[0]) * R, z - p[1]) < 9)) continue; if (!b || h > b.h) b = { t, z, h }; }
    if (b && STY) { const k = kinds.find(q => q.form == 'old') || kinds[nP + 1], S = k.form == 'old' ? 2.1 : 3.4; k.list.push(frame(b.t, b.z, b.h - 0.2, 0.7, S).clone()); colliders.push({ t: b.t, z: b.z, r: k.rad * S + 0.2 }); stamp(b.t, b.z, 9, 0.5, 0.35); } }
  for (let i = 0; i < 3200; i++) {
    const t = r() * TAU, z = (r() * 2 - 1) * (HW - 1);
    if (grassMask(t, z) < 0.5 || abs(z - pathZ(t)) < 2.2 || blocked(t, z, 1.2) || autumn(t, z) > 0.4) continue;
    const [s, sd] = siteDist(t, z); if (sd < s.r * 0.55) continue;
    const x = R * cos(t), y = R * sin(t); if (fbm(x * 0.03 + 5, y * 0.03, z * 0.03, 3) < -0.05 && r() < 0.8) continue;
    { const bi = floor(r() * 5); bushes[bi].list.push(frame(t, z, terrain(t, z) - 0.1, r() * TAU, (0.7 + r() * 0.8) * (bi == 4 ? 0.35 : 1)).clone()); }
  }
  { const ferns = bushes.filter(b => b.fern); if (ferns.length) for (let i = 0; i < 16000; i++) { // bracken and low shrubs in autumn colour across the wood's floor
      const t = 5.5 + (r() * 2 - 1) * 0.68, z = (r() * 2 - 1) * (HW - 2), a = autumn(t, z); if (a < 0.5 || r() > a || blocked(t, z, 1) || stp(t, z) > 1.2) continue;
      const h = terrain(t, z); if (h < waterLevel(t, z) + 0.3) continue; const fk = ferns[floor(r() * ferns.length)]; for (let q = 0, nq = 2 + floor(r() * 4); q < nq; q++) { const aq = r() * TAU, dq = q ? 0.9 + r() * 1.4 : 0, tq = t + cos(aq) * dq / R, zq = z + sin(aq) * dq; if (q && (autumn(tq, zq) < 0.5 || blocked(tq, zq, 0.6))) continue; fk.list.push(frame(tq, zq, terrain(tq, zq) - 0.03, r() * TAU, 0.75 + r() * 0.5).clone()); } } } /* in patches of a few clumps, as bracken spreads */
  for (let i = 0; i < 2200; i++) {
    const t = r() * TAU, z = (r() * 2 - 1) * (HW - 1), h = terrain(t, z), d = abs(z - riverZ(t)) - riverW(t);
    const near = d > -2 && d < 3, mt = z < -18 && r() < 0.5;
    if (!(near || mt || r() < 0.06) || blocked(t, z, 1.5) || abs(z - pathZ(t)) < 2) continue;
    const [s, sd] = siteDist(t, z); if (sd < s.r) continue;
    const sc = (mt ? 0.6 + r() * 2.2 : 0.3 + r() * 0.9); if (stp(t, z) > 1.1 + sc * 0.5) continue;
    rocks[floor(r() * 5)].list.push(frame(t, z, seat(t, z, sc * 1.25), r() * TAU, sc * 1.25).clone());
    if (sc > 1) colliders.push({ t, z, r: sc * 0.8 });
  }
  if (STY == 1) for (let i = 0; i < 900; i++) { // grey boulders set into the water's edge along the maple reach, a few big ones, some in small groups
    const t = 5.5 + (r() * 2 - 1) * 0.7; if (r() > biome(t, 'maple')) continue; const side = r() < 0.5 ? -1 : 1, w = riverW(t), z = riverZ(t) + side * (w - 0.5 + r() * 1.2);
    if (blocked(t, z, 1.2) || abs(z - pathZ(t)) < 3) continue; const sc = 0.7 + r() * r() * 1.4; if (stp(t, z) > 1.6 + sc * 0.5) continue; const wl = waterLevel(t, z);
    for (let q = 0; q < 1 + floor(r() * 3); q++) { const s2 = q ? sc * (0.35 + 0.3 * r()) : sc, a2 = r() * TAU, d2 = q ? sc * (0.9 + 0.5 * r()) : 0, t2 = t + cos(a2) * d2 / R, z2 = z + sin(a2) * d2; rocks[floor(r() * 5)].list.push(frame(t2, z2, max(wl - 0.4 * s2, terrain(t2, z2) - 0.4 * s2), r() * TAU, s2 * 1.4).clone()); }
    if (sc > 0.9) colliders.push({ t, z, r: sc * 0.8 }); } /* a main stone and one or two small ones beside it, bedded at the waterline */
  for (let i = 0; i < 260; i++) { // boulders in the rapids below the dam
    const t = TD + 0.02 + r() * 0.5, w = riverW(t), z = riverZ(t) + (r() * 2 - 1) * (w + 1), sc = 0.5 + r() * 1.3;
    rocks[floor(r() * 5)].list.push(frame(t, z, seat(t, z, sc * 1.4), r() * TAU, sc * 1.4).clone());
  }
  for (let i = 0; i < 520; i++) { // crags at the foot of the far-bank cliffs and along the lake
    const t = r() * TAU, w = riverW(t), z = riverZ(t) - w - 2 - r() * 26; if (z < -HW + 3 || blocked(t, z, 3)) continue;
    if (stp(t, z, 2) > 3) continue;
    if (STY == 1 && r() < 0.6) continue; const sc = STY == 1 ? 1.2 + r() * 1.4 : 1.8 + r() * 2.6, k = r() < 0.4 ? 4 : 2 + floor(r() * 2);
    rocks[k].list.push(frame(t, z, seat(t, z, sc), r() * TAU, sc).clone());
  }
  const steep = (t, z, d = 1.2) => abs(terrain(t + d / R, z) - terrain(t - d / R, z)) + abs(terrain(t, z + d) - terrain(t, z - d));
  { // Zhangjiajie: free-standing sandstone columns, real geometry with strata and ledges, pines on their tops
    // after photographs of the Wulingyuan pillars: squarish in plan, cut by vertical joints, built of horizontal beds that step
    // in and out as ledges, pale cream-ochre rock with dark weathering streaks, broken irregular summits, green on every ledge
    const mkCol = seed => { const rr = rng(seed * 13 + 1), NA = STY >= 1 ? 10 : 12, pos = [], col = [], uv = [], idx = [], rings = [];
      const joints = [...Array(STY >= 1 ? 4 : 3)].map(() => rr() * TAU), sq = 0.25 + rr() * 0.3, ph = rr() * TAU;
      const plan = a => { const c = cos(a + ph), s = sin(a + ph), se = Math.pow(Math.pow(abs(c), 5) + Math.pow(abs(s) * (1 + sq), 5), -1 / 5); let k = se; for (const jn of joints) { const d = abs(wrap(a - jn)); k *= 1 - (STY >= 1 ? 0.3 : 0.22) * sm(STY >= 1 ? 0.3 : 0.22, 0, d); } return k * (1 + 0.1 * noise(c * 2 + seed, 3, s * 2)); };
      let y = 0, k = 0, ox = 0, oz = 0; const slabs = [];
      while (y < 1) { const hh = STY >= 1 ? (0.09 + rr() * 0.16) * (y > 0.8 ? 0.45 : 1) : (0.012 + rr() * rr() * 0.07) * (y > 0.8 ? 0.6 : 1), top = y > 0.84, m = (1 - 0.3 * y) * (STY >= 1 ? 0.95 + 0.08 * rr() : 0.86 + 0.22 * rr()) * (top ? max(0.25, 1 - (y - 0.84) * 4.5 * (0.6 + rr() * 0.8)) : 1) * (y < 0.06 ? 1.25 : 1);
        if (top) { ox += (rr() - 0.5) * 0.3; oz += (rr() - 0.5) * 0.3; } else if (STY >= 1 && slabs.length) { const dm = slabs[slabs.length - 1].m - m; ox += cos(ph) * dm * 0.9; oz += sin(ph) * dm * 0.9; } slabs.push({ y0: y, y1: min(1, y + hh), m, ox, oz, tone: STY >= 1 ? 0.94 + 0.1 * rr() : 0.82 + 0.3 * rr() }); y += hh; }
      const ring = (yy, m, ox, oz, tone, ledge) => { const base = pos.length / 3; for (let i = 0; i <= NA; i++) { const a = i / NA * TAU, pr = plan(a) * m; pos.push(cos(a) * pr + ox, yy, sin(a) * pr + oz); uv.push(i / NA * 3, yy * 6);
          const streak = sm(0.42, 0.7, noise(cos(a) * 2.2 + seed, yy * 0.8, sin(a) * 2.2) * 0.5 + 0.5 + 0.25 * noise(a * 6, yy * 3, seed));
          let c = STY >= 1 ? [2.05 * tone, 2.0 * tone, 1.88 * tone] : [2.5 * tone, 2.2 * tone, 1.65 * tone]; c = c.map((q, n) => lerp(q, STY >= 1 ? [1.25, 1.05, 0.85][n] : [0.8, 0.8, 0.82][n], streak * (STY >= 1 ? 0.55 : 0.8))); if (ledge) c = c.map((q, n) => lerp(q, [0.42, 0.62, 0.3][n], STY >= 1 ? 0.2 : 0.75)); col.push(...c); } return base; };
      for (const s of slabs) { const a0 = ring(s.y0, s.m, s.ox, s.oz, s.tone, true), a1 = ring(s.y1, s.m * (0.97 + 0.05 * rr()), s.ox, s.oz, s.tone, false); for (let i = 0; i < NA; i++) idx.push(a0 + i, a1 + i, a0 + i + 1, a0 + i + 1, a1 + i, a1 + i + 1); rings.push([a0, a1, s]); }
      for (let q = 0; q < rings.length - 1; q++) { const a1 = rings[q][1], b0 = rings[q + 1][0]; for (let i = 0; i < NA; i++) idx.push(a1 + i, b0 + i, a1 + i + 1, a1 + i + 1, b0 + i, b0 + i + 1); } // ledges between beds
      { const last = rings[rings.length - 1], c0 = pos.length / 3; pos.push(last[2].ox, 1.0, last[2].oz); uv.push(0.5, 6); col.push(0.42, 0.62, 0.3); for (let i = 0; i < NA; i++) idx.push(last[1] + i, c0, last[1] + i + 1); }
      let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g = g.toNonIndexed(); g.computeVertexNormals();
      g.userData.ledges = slabs.filter((s, q) => q > 2 && q < slabs.length - 1 && slabs[q + 1].m < s.m * 0.93).map(s => [s.y1, s.m, s.ox, s.oz]); return g; };
    // low-poly sandstone pillar: a stack of blocky convex chunks, each a little narrower and shifted, with flakes split off the sides; faces are flat-coloured, tops mossy
    const lpCol = seed => { const rr = rng(seed * 29 + 3), parts = [], ledges = []; let y = 0, ox = 0, oz = 0, m = 1;
      while (y < 0.97) { const hh = min(1 - y, 0.22 + rr() * 0.2), pts = [], k = 6 + floor(rr() * 2), a0 = rr() * TAU, m1 = m * (0.9 + 0.07 * rr());
        for (const [yy, mm] of [[y, m], [y + hh, m1]]) for (let j = 0; j < k; j++) { const a = a0 + j / k * TAU + (rr() - 0.3) * 0.25, q = mm * (0.88 + 0.16 * rr()); pts.push(new T.Vector3(ox + cos(a) * q, (yy + (rr() - 0.5) * 0.02) * 7, oz + sin(a) * q)); }
        parts.push(new ConvexGeometry(pts));
        if (rr() < 0.15 && y < 0.6) { const a = rr() * TAU, d = m * 0.7, fp = []; for (let j = 0; j < 8; j++) fp.push(new T.Vector3(ox + cos(a) * d + (rr() - 0.5) * m * 0.7, (y + rr() * hh * 1.4) * 7, oz + sin(a) * d + (rr() - 0.5) * m * 0.7)); parts.push(new ConvexGeometry(fp)); }
        if (y > 0.2 && m1 < m * 0.9) ledges.push([y + hh, m1, ox, oz]);
        y += hh; m = m1 * (y > 0.75 ? 0.9 : 1); ox += (rr() - 0.5) * 0.18 * m; oz += (rr() - 0.5) * 0.18 * m; }
      const g = facetCol(merge(parts.map(p => { p.deleteAttribute('uv'); return p.index ? p.toNonIndexed() : p; })), rr); g.userData.ledges = ledges; return g; };
    const facetCol = (g, rr) => { g.computeVertexNormals(); const p = g.attributes.position, nn = g.attributes.normal, c = new Float32Array(p.count * 3);
      for (let i = 0; i < p.count; i += 3) { const ny = nn.getY(i), u = rr(), tone = 0.9 + 0.2 * rr(), streak = u < 0.18;
        let col = streak ? [0.2, 0.17, 0.14] : [0.5 * tone, 0.36 * tone, 0.22 * tone]; if (ny > 0.7) col = [0.12, 0.22, 0.08];
        for (let k = 0; k < 3; k++) c.set(col, (i + k) * 3); }
      g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
    const cols = (STY == 1 ? [lpCol(1), lpCol(5), lpCol(9), lpCol(13)] : [mkCol(1), mkCol(5), mkCol(9)]).map(g => ({ g, list: [] })), M4 = new T.Matrix4(), S4 = new T.Matrix4();
    const colMat = patch(new T.MeshStandardMaterial({ map: STY == 1 ? null : tex.rock_c, normalMap: STY == 1 ? null : tex.rock_n, roughness: 0.95, vertexColors: true, color: STY == 1 ? new T.Color(1, 1, 1) : STY >= 1 ? new T.Color(1.5, 1.42, 1.28) : new T.Color(1.5, 1.5, 1.5) }), { macro: STY != 1, key: 'column', diffuse: STY == 1 ? '' : `if (uPaint > .5) { float hg_ = 260. - length(vWp.xy), sA_ = atan(vWp.x, -vWp.y) * 260.;
        float ck_ = abs(vn_(vec3(sA_ * .55, hg_ * .03, vWp.z * .55)) - .5), ck2_ = abs(vn_(vec3(sA_ * 1.6, hg_ * .08, vWp.z * 1.6) + 7.) - .5);
        float bed_ = abs(fract(hg_ * .22 + vn_(vWp * .15) * 1.5) - .5);
        diffuseColor.rgb *= (1. - .45 * smoothstep(.035, .0, ck_)) * (1. - .25 * smoothstep(.025, .0, ck2_)) * (1. - .12 * smoothstep(.06, .0, bed_)) * (.9 + .2 * step(.5, vn_(vec3(sA_ * .2, hg_ * .02, vWp.z * .2)))); }`, frag: () => {}  });
    let n = 0;
    for (let i = 0; i < 6000 && n < (STY == 1 ? 0 : 420); i++) { // the low-poly look builds the stone forest into the ground as stepped mesas instead
      const tc = 5.5 + (r() * 2 - 1) * 0.62, zc = (r() * 2 - 1) * (HW - 14), bz = biome(tc, 'maple'); if (r() > bz) continue;
      for (let k = 0, kk = 2 + floor(r() * 5); k < kk; k++) {
        const t = tc + (r() - 0.5) * 13 / R, z = zc + (r() - 0.5) * 13, d = abs(z - riverZ(t)) - riverW(t);
        if (STY == 1 && Q_.has('gate') && WM.dist(t, z) < 54) continue;
        if (d < 3.5 || abs(z - pathZ(t)) < 8 || blocked(t, z, 5) || abs(z) > HW - 12) continue;
        if (STY == 1 && colliders.some(c => c.top && hypot(wrap(t - c.t) * R, z - c.z) < 15)) continue; // pillars stand apart
        const [s, sd] = siteDist(t, z); if (sd < s.r * 1.2) continue;
        const rad = 2.2 + r() * 3.6, hgt = (18 + r() * 26 + 16 * sm(8, 45, d)) * (0.8 + 0.3 * rad / 5), g0 = terrain(t, z), cv = cols[floor(r() * cols.length)], cyaw = r() * TAU;
        for (const [ly, lm, lox, loz] of cv.g.userData.ledges) if (r() < (STY == 1 ? 0.12 : 0.6)) { const a = r() * TAU, lr = lm * 0.92, lx = (cos(a) * lr + lox) * rad, lz = (sin(a) * lr + loz) * rad, cy = cos(cyaw), sy = sin(cyaw); const wx = lx * cy + lz * sy, wz = -lx * sy + lz * cy; (r() < 0.5 ? kinds[floor(r() * nP)] : bushes[0]).list.push(frame(t + wx / R, z + wz, g0 - 1.5 + ly * hgt - 0.2, r() * TAU, 0.16 + r() * 0.2).clone()); }
        cv.list.push(M4.copy(frame(t, z, g0 - 1.5, cyaw, 1)).multiply(S4.makeScale(rad, hgt / (STY == 1 ? 7 : 1), rad)).clone());
        colliders.push({ t, z, r: rad * 1.1, top: g0 - 1.5 + hgt }); n++;
        for (let q = 0, qq = STY == 1 ? floor(r() * 2.2) : 1 + floor(rad * 0.9); q < qq; q++) { const a = r() * TAU, rr = r() * rad * 0.45; kinds[floor(r() * nP)].list.push(frame(t + cos(a) * rr / R, z + sin(a) * rr, g0 - 1.5 + hgt * 0.985 - 0.3, r() * TAU, 0.3 + r() * 0.3).clone()); }
      }
    }
    if (STY == 1 && Q_.has('gate')) { // the gate mountain (prototype, off until a wonder is chosen): a density field (a tapering peak with ribs, minus an arched cave right through it and a notch for the stair)
      // turned into a surface by marching cubes, then flat-shaded in rock beds like the cliffs; the cave looks out through the end wall to space
      const N = 56, S = 150, H = 128, yf = 24, yh = 50, hwC = 15, mc = new MarchingCubes(N, colMat, false, false, 60000), tmp = new T.Vector3();
      let g0 = 1e9; for (let a = 0; a < 24; a++) { const q = a / 24 * TAU; g0 = min(g0, terrain(WM.t + cos(q) * 34 / R, WM.z + sin(q) * 24)); } g0 -= 2;
      const dens = (x, y, z) => { // metres; positive inside
        const u = max(0, y) / H, ang = Math.atan2(z, x), rib = 1 + 0.1 * sin(ang * 5 + y * 0.06) + 0.06 * sin(ang * 11 - y * 0.11), nz = noise(x * 0.035 + 7, y * 0.035, z * 0.035) * 0.22 + noise(x * 0.09, y * 0.09 + 3, z * 0.09) * 0.08;
        const rx = lerp(50, 13, Math.pow(u, 1.15)) * (1 + 0.35 * sm(14, 0, y)) * rib * (1 + nz), rz = lerp(27, 11, Math.pow(u, 1.1)) * (1 + 0.3 * sm(14, 0, y)) * rib * (1 + nz);
        let d = (1 - hypot(x / rx, z / rz)) * min(rx, rz); d = min(d, H + 10 * noise(x * 0.05, 9, z * 0.05) - y);
        const hw = hwC * (1 + 0.12 * noise(y * 0.08, z * 0.08, 5)), dist = y < yh ? abs(x) : hypot(x, (y - yh) * 1.05), hole = min(hw - dist, (y - yf) * 2) + 1.2 * noise(x * 0.2, y * 0.2, z * 0.2); d = min(d, -hole);
        const sx = abs(x - 2), stair = min(3.2 - sx, yf + 3 - y + (z + 6) * 0.9); return min(d, -stair); // a cut for the stair up the front face
      };
      for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const x = (i / N * 2 - 1) * S / 2, y = (j / N * 2 - 1) * S / 2 + S / 2 - 8, z = (k / N * 2 - 1) * S / 2; mc.field[i + j * N + k * N * N] = dens(x, y, z); }
      mc.isolation = 0; mc.update();
      const n = mc.count, src = mc.geometry.attributes.position.array, pos = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { pos[i * 3] = src[i * 3] * S / 2; pos[i * 3 + 1] = src[i * 3 + 1] * S / 2 + S / 2 - 8; pos[i * 3 + 2] = src[i * 3 + 2] * S / 2; }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(pos, 3)); g.computeVertexNormals();
      { const nn = g.attributes.normal, c = new Float32Array(n * 3), rr = rng(4242);
        for (let i = 0; i < n; i += 3) { const y = (pos[i * 3 + 1] + pos[i * 3 + 4] + pos[i * 3 + 7]) / 3, ny = (nn.getY(i) + nn.getY(i + 1) + nn.getY(i + 2)) / 3, bed = floor(y / 7 + 0.4 * noise(pos[i * 3] * 0.03, 1, pos[i * 3 + 2] * 0.03)), hb = Math.abs(sin(bed * 12.9898) * 43758.5) % 1, f = (y / 7) % 1, tone = 0.93 + 0.12 * rr();
          let col = hb < 0.4 ? [0.46, 0.38, 0.29] : hb < 0.8 ? [0.53, 0.44, 0.32] : [0.4, 0.36, 0.31]; col = col.map(q => q * tone * (f < 0.1 ? 0.72 : 1));
          if (ny > 0.62) col = [0.15, 0.27, 0.1]; else if (ny > 0.4) col = col.map((q, m) => lerp(q, [0.2, 0.3, 0.13][m], 0.45));
          for (let k = 0; k < 3; k++) c.set(col, (i + k) * 3); }
        g.setAttribute('color', new T.BufferAttribute(c, 3)); }
      const M = frame(WM.t, WM.z, g0, PI).clone(), im = new T.InstancedMesh(g, colMat, 1); im.setMatrixAt(0, M); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im); // PI: the cave mouth and the stair face the path
      // pines on the ledges and the summit, a small temple on top
      { const nn = g.attributes.normal; let c = 0; for (let i = 0; i < n && c < 140; i += 3 * 7) { if (nn.getY(i) < 0.8) continue; tmp.set(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]).applyMatrix4(M); const rr2 = hypot(tmp.x, tmp.y), t = Math.atan2(tmp.x, -tmp.y), z = tmp.z; kinds[floor(r() * nP)].list.push(frame(t, z, R - rr2 - 0.3, r() * TAU, 0.4 + r() * 0.5).clone()); c++; } }
      colliders.push({ t: WM.t, z: WM.z, r: 26, top: g0 + H });
      WM.top = g0 + H; WM.g0 = g0; WM.M = M; window.__wm = WM;
      // the stair: steep flights straight up the cut to the cave floor, red rails either side
      { const sg = []; const z0 = 36, z1 = 24 - 3, steps = 70; for (let i = 0; i < steps; i++) { const u = i / steps, y = u * (yf + 1.5), z = lerp(z0, z1, u); const b = new T.BoxGeometry(5.4, 0.32, (z0 - z1) / steps + 0.25); b.translate(2, y + 0.16, z); sg.push(b); }
        for (const sx of [-1, 1]) { const L = hypot(z0 - z1, yf + 1.5), b = new T.BoxGeometry(0.18, 0.18, L); b.rotateX(Math.atan2(yf + 1.5, z0 - z1)); b.translate(2 + sx * 2.8, (yf + 1.5) / 2 + 1, (z0 + z1) / 2); sg.push(b);
          for (let i = 0; i <= 14; i++) { const u = i / 14, p = new T.BoxGeometry(0.16, 1.1, 0.16); p.translate(2 + sx * 2.8, u * (yf + 1.5) + 0.55, lerp(z0, z1, u)); sg.push(p); } }
        const sm_ = merge(sg.map(q => { q.deleteAttribute('uv'); return q.toNonIndexed(); })); { const p = sm_.attributes.position, c = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) c.set(abs(abs(p.getX(i) - 2) - 2.8) < 0.3 ? [0.55, 0.12, 0.08] : [0.62, 0.6, 0.56], i * 3); sm_.setAttribute('color', new T.BufferAttribute(c, 3)); }
        const sim = new T.InstancedMesh(sm_, styM, 1); sim.setMatrixAt(0, M); sim.castShadow = true; sim.receiveShadow = true; sim.frustumCulled = false; scene.add(sim); }
    }
    for (const c of cols) if (c.list.length) { const im = new T.InstancedMesh(c.g, colMat, c.list.length); c.list.forEach((mm, i) => im.setMatrixAt(i, mm)); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.userData.refl = 1; scene.add(im); }
  }
  { // pines clinging to ledges and tops of the cliffs and pillars
    let n = 0;
    for (let i = 0; i < 60000 && n < (LOW ? 200 : STY == 1 ? 0 : 1500); i++) { // the low-poly hills are terraced: no lone pines stuck on ledges and tops
      const t = r() * TAU, z = (r() * 2 - 1) * (HW - 2), h = terrain(t, z), wl = waterLevel(t, z);
      if (h < wl + 7 || blocked(t, z, 3)) continue;
      const s = stp(t, z, 1.5); if (s < 1.6 || s > 9) continue;
      if (inFall(t, z) || (STY == 1 && biome(t, 'alpine') > 0.4 && h > 17)) continue;
      kinds[floor(r() * nP)].list.push(frame(t, z, h - 0.5, r() * TAU, 0.3 + r() * 0.25).clone()); n++;
    }
  }
  const nearMeshes = [];
  const inst = (g, m, list, shadow = true, near = 0, NB = 1) => {
    if (!g || !list.length) return;
    const NK = 24, bk = [...Array(NK * NB)].map(() => []); // one mesh per sector of the ring (and, for dense heavy plants, per band across it), so culling and the detail switch work
    for (const mm of list) { const e = mm.elements; bk[(((floor(Math.atan2(e[12], -e[13]) / TAU * NK) % NK) + NK) % NK) * NB + min(NB - 1, floor((e[14] + HW) / (2 * HW) * NB))].push(mm); }
    bk.forEach((b, k) => { if (!b.length) return; const x = new T.InstancedMesh(g, m, b.length); b.forEach((mm, i) => x.setMatrixAt(i, mm)); x.castShadow = shadow; x.receiveShadow = true; scene.add(x); if (near) nearMeshes.push({ m: x, t: (floor(k / NB) + 0.5) / NK * TAU, z: -HW + (k % NB + 0.5) * 2 * HW / NB, hz: HW / NB, d: near }); });
  };
  // two levels of detail per sector: full crowns near the walker, a few large cards beyond
  if (typeof location != 'undefined' && location.search.includes('treetris')) { const tc = g => g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0; console.log('TREETRIS ' + kinds.map(k => (k.form || (k.pine ? 'pine' : 'x')) + ':' + [k.leaf, k.cards, k.trunk, k.lo, k.trunkLo].map(tc).join('/') + 'x' + k.list.length).join(' ')); }
  for (const k of kinds) { const D = LOW ? 34 : 55; if (k.sty && k.lod) { const D_ = k.pine && !k.leaf.userData.soft ? 400 : 90; if (k.cards) { inst(k.trunk, k.bmat, k.list, true, D_); inst(k.trunkLo, k.bmat, k.list, false, -D_); inst(k.cards, leafCardMat(), k.list, true, D_); } else inst(k.trunk, k.bmat, k.list, true, 0); inst(k.leaf, k.mat, k.list, true, D_); inst(k.lo, k.mat, k.list, false, -D_); continue; } if (k.sty) { inst(k.trunk, k.bmat, k.list, true, 0); inst(k.leaf, k.mat, k.list, true, 0); if (k.core) inst(k.core, k.bmat, k.list, true, 0); continue; } inst(k.leaf, k.mat, k.list, !LOW, D); inst(k.lo, k.mat, k.list, false, -D); inst(k.trunk, barkMat, k.list, true, D); inst(k.trunkLo, barkMat, k.list, false, -D); }
  for (const k of bushes) inst(k.leaf, k.mat || bushMat, k.list, true, 120);
  for (const k of rocks) inst(k.leaf, k.mat, k.list, true, 230);
  { // bamboo groves along the path and around the villages
    const culm = [], leaves = [], rb = rng(5), V3 = new T.Vector3();
    for (let i = 0; i < 7; i++) {
      const a = rb() * TAU, d = rb() * 0.8, hh = 6.5 + rb() * 3.5, lean = 0.05 + rb() * 0.12, la = rb() * TAU;
      const g = new T.CylinderGeometry(0.035, 0.06, hh, 5, 2, true); g.translate(0, hh / 2, 0);
      { const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k), q = (y / hh) ** 2; p.setX(k, p.getX(k) + cos(a) * d + cos(la) * lean * hh * q); p.setZ(k, p.getZ(k) + sin(a) * d + sin(la) * lean * hh * q); } }
      g.computeVertexNormals(); culm.push(g);
      for (let k = 0; k < (LOW ? 6 : 9); k++) {
        const y = hh * (0.42 + 0.58 * k / 10), q = (y / hh) ** 2, s = 0.75 + rb() * 0.7, pg = new T.PlaneGeometry(s, s * 1.2); pg.translate(0, s * 0.5, 0);
        pg.rotateX(0.9 + rb() * 0.5); pg.rotateY(rb() * TAU); pg.translate(cos(a) * d + cos(la) * lean * hh * q, y, sin(a) * d + sin(la) * lean * hh * q); leaves.push(pg);
      }
    }
    const cg = merge(culm), lg = merge(leaves);
    colorize(lg, (vv, cc) => { const q = 0.8 + 0.45 * noise(vv.x * 2.3, vv.y * 0.9, vv.z * 2.3); cc.setRGB(0.4 * q * q, 0.58 * q * q, 0.27 * q * q); });
    { const nr = lg.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, nr.getX(i) * 0.5, 0.75 + nr.getY(i) * 0.25, nr.getZ(i) * 0.5); }
    const culmMat = patch(new T.MeshStandardMaterial({ color: 0x55703a, roughness: 0.55 }), { key: 'bamboo', vert: SWAY('.0022') });
    const leafB = patch(new T.MeshStandardMaterial({ map: lt, ...fol }), { key: 'bambooleaf', vert: SWAY('.0022'), light: TRANSLUCENT });
    const groves = [];
    for (let i = 0; i < (LOW ? 6000 : STY == 1 ? 8000 : 26000); i++) {
      const t = r() < 0.82 ? 4.52 + (r() * 2 - 1) * 0.6 : r() * TAU, z = (r() * 2 - 1) * (HW - 3), bB = biome(t, 'bamboo');
      if (grassMask(t, z) < 0.5 || blocked(t, z, 2.6) || abs(z - pathZ(t)) < 2.4 || (z > riverZ(t) - riverW(t) - 2 && z < pathZ(t) + 2.5) || r() < biome(t, 'meadow') + biome(t, 'alpine') + biome(t, 'marsh') * 0.7) continue;
      const [s, sd] = siteDist(t, z), x = R * cos(t), y = R * sin(t);
      if (sd < s.r * 0.6) continue;
      if (!(sd < s.r * 1.5 && r() < 0.5) && fbm(x * 0.03 + 40, y * 0.03, z * 0.03, 2) < 0.16 - 0.3 * bB) continue;
      groves.push(frame(t, z, terrain(t, z) - 0.1, r() * TAU, 0.8 + r() * 0.5).clone());
    }
    const bLeaf = STY == 1 ? bambooLeafMat() : patch(new T.MeshStandardMaterial({ alphaTest: 0.5, alphaToCoverage: true, vertexColors: true, side: T.DoubleSide, roughness: 0.85 }), { key: 'bamleaf', vert: SWAY('.0022', '2.') });
    if (STY == 1) { const bm = patch(new T.MeshStandardMaterial({ vertexColors: true, flatShading: !SMOOTH, roughness: 0.9, side: T.DoubleSide }), { key: 'lpbamboo', vert: SWAY('.0022', '2.') });
      const kinds_ = [[1, 9], [2, 11], [3, 7]], lists = kinds_.map(() => []); groves.forEach((m, i) => lists[i % 3].push(m)); kinds_.forEach(([sd, nn], i) => { const near = lpBamboo(sd, nn), far = lpBamboo(sd, nn, true); inst(near, bm, lists[i], !LOW, 22, 4); inst(near.userData.leaves, bLeaf, lists[i], false, 22, 4); inst(far, bm, lists[i], false, -22, 4); inst(far.userData.leaves, bLeaf, lists[i], false, -22, 4); }); } // full clumps near, a stalk-and-crown version beyond 80 m
    else { inst(cg, culmMat, groves, !LOW, LOW ? 150 : 260); inst(lg, leafB, groves, false, LOW ? 150 : 260); }
  }
  { // fallen logs and stumps
    const logs = [], stumps = [], lg = new T.CylinderGeometry(0.24, 0.3, 5.5, 9, 1), sg = new T.LatheGeometry([[0.62, -0.25], [0.5, -0.05], [0.4, 0.1], [0.35, 0.3], [0.33, 0.52], [0.3, 0.56], [0, 0.6]].map(q => new T.Vector2(q[0], q[1])), 14);
    { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + (0.1 + 0.3 * max(0, 0.3 - y)) * sin(a * 5 + 1) + 0.06 * sin(a * 9); p.setXYZ(i, x * k, y + (y > 0.5 ? 0.04 * sin(a * 3) : 0), z * k); } sg.computeVertexNormals(); }
    lg.rotateZ(PI / 2); lg.translate(0, 0.2, 0); 
    for (const g of [lg, sg]) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 2.5); }
    for (let i = 0; i < 2600; i++) {
      const t = r() * TAU, z = (r() * 2 - 1) * (HW - 3);
      if (grassMask(t, z) < 0.6 || abs(z - pathZ(t)) < 3 || blocked(t, z, 3)) continue;
      const [s, sd] = siteDist(t, z); if (sd < s.r * 1.1) continue;
      const x = R * cos(t), y = R * sin(t); if (fbm(x * 0.022 + 11, y * 0.022, z * 0.022, 3) < 0.02 && z > -10) continue;
      if (steep(t, z, 1.5) > 1.2) continue;
      if (r() < 0.45 && abs(z - pathZ(t)) > 9) { logs.push(frame(t, z, terrain(t, z) - 0.15, r() * TAU, 2 + r() * 1.6).clone()); } else stumps.push(frame(t, z, terrain(t, z), r() * TAU, 0.55 + r() * 0.5).clone());
    }
    const stat = patch(new T.MeshStandardMaterial({ map: tex.bark_c, normalMap: tex.bark_n, roughness: 0.95, color: 0x7a6c5e }), { macro: true });
    if (MD.dead_tree_trunk && STY != 1) inst(MD.dead_tree_trunk.geo, MD.dead_tree_trunk.mat, logs, true, 150);
    else { const g = new T.CylinderGeometry(0.1, 0.13, 1, 7, 1).toNonIndexed(); g.rotateZ(PI / 2); g.translate(0, 0.1, 0); g.computeVertexNormals(); const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 9) { const k = 0.8 + 0.3 * r(); for (let j = 0; j < 9; j += 3) c.set([0.3 * k, 0.21 * k, 0.14 * k], i + j); } g.setAttribute('color', new T.BufferAttribute(c, 3)); inst(g, styM, logs, true, 150); } inst(sg, stat, stumps, true, 150);
  }

  // grass in sectors
  const NS = 150, grassMat = patch(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), {
    key: 'grass', light: TRANSLUCENT, vpars: 'varying float vH_;\n', fpars: 'varying float vH_;\n',
    diffuse: 'if (uPaint > .5) { diffuseColor.rgb *= mix(.8, 1.02, vH_) * (1. + .2 * vG_ * vH_); }',
    vert: 'vH_ = clamp(position.y / .5, 0., 1.);\n' + SWAY('.32', '5.') + `transformed *= 1. - smoothstep(34., 50., distance(cameraPosition, (modelMatrix * vec4(ip_, 1.)).xyz));`,
    frag: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(vNormal);'); },
  });
  const tufts = [tuftGeo(1), tuftGeo(2), tuftGeo(3)], flowers = [tuftGeo(7, 1), tuftGeo(8, 1)], sectors = [], c = new T.Color();
  const fcols = [[1, 1, 1], [1, 0.85, 0.2], [0.75, 0.45, 1], [1, 0.4, 0.45], [0.5, 0.7, 1]];
  for (let s = 0; s < NS; s++) {
    const lists = tufts.map(() => []), fl = flowers.map(() => []), sec = { t: (s + 0.5) / NS * TAU, meshes: [] };
    const GK = qn_('grassk', STY == 1 ? 0 : 1); // the rounded look draws no blade tufts at all: they are what reads as a field of little triangles // fewer tufts in the painted look: the ground colour carries the grass, tufts only add a little texture
    for (let i = 0; i < (LOW ? 4500 : 17000) * GK; i++) {
      const t = (s + r()) / NS * TAU, z = (r() * 2 - 1) * (HW - 0.5), gm = grassMask(t, z);
      if (gm < 0.25 || r() > gm * 1.2) continue;
      const x = R * cos(t), y = R * sin(t), n = fbm(x * 0.05, y * 0.05, z * 0.05, 2), sc = 0.7 + r() * 0.8 + n * 0.6, b = 0.8 + 0.5 * r() + n * 0.5;
      const mm = frame(t, z, terrain(t, z) - 0.03, r() * TAU, max(0.4, sc)).clone();
      const bF = biome(t, 'meadow');
      if (r() < 0.008 + 0.02 * bF * sm(-0.15, 0.2, noise(x * 0.035 + 9, y * 0.035, z * 0.035)) && noise(x * 0.07 + 9, y * 0.07, z * 0.07) > 0.05 - bF) { const fc = fcols[floor((noise(x * 0.02, y * 0.02, z * 0.02 + 4) * 0.5 + 0.5 + r() * 0.25) * 5) % 5]; fl[floor(r() * 2)].push([mm, [fc[0] * 0.45, fc[1] * 0.45, fc[2] * 0.45]]); }
      else { const bMp = biome(t, 'maple'), bA = biome(t, 'alpine'), bMs = biome(t, 'marsh'), bB = biome(t, 'bamboo'); if (r() < 0.2 * bA) continue;
        if (STY >= 1) { const v = 0.85 + 0.3 * r() + 0.25 * n; lists[floor(r() * 3)].push([mm, [v * (0.82 + 0.12 * bMp - 0.1 * bB + 0.1 * bA), v * (1 + 0.06 * bF - 0.05 * bA), v * (0.8 + 0.2 * bA + 0.1 * bB)]]); continue; }
        lists[floor(r() * 3)].push([mm, [b * (1 + 0.5 * max(0, -n)) * (1 + 0.5 * bF + 0.05 * bMp + 0.45 * bMs - 0.25 * bB - 0.2 * bA), b * (1 + 0.1 * bF - 0.05 * bMp + 0.05 * bMs - 0.2 * bB - 0.1 * bA), b * (0.8 - 0.25 * bF - 0.3 * bMs + 0.15 * bA)]]); }
    }
    for (let i = 0, nR = STY == 1 ? 0 : 520 + 2600 * biome(sec.t, 'marsh'); i < nR; i++) { // reeds along the banks, dense beds in the marsh
      const t = (s + r()) / NS * TAU, z = riverZ(t) + (r() < 0.5 ? 1 : -1) * (riverW(t) + (r() * 3.2 - 1.2)), h = terrain(t, z);
      const wl = waterLevel(t, z); if (abs(z) > HW - 1 || h < wl - 0.35 || h > wl + 0.7) continue;
      const k = 0.75 + 0.4 * r(); lists[floor(r() * 3)].push([frame(t, z, h - 0.05, r() * TAU, 2.6 + r() * 1.8).clone(), [k * 0.95, k * 0.9, k * 0.5]]);
    }
    const mk = (g, list) => {
      if (!list.length) return;
      const x = new T.InstancedMesh(g, grassMat, list.length);
      list.forEach(([mm, cc], i) => { x.setMatrixAt(i, mm); x.setColorAt(i, c.setRGB(cc[0], cc[1], cc[2])); });
      x.receiveShadow = true; scene.add(x); sec.meshes.push(x);
    };
    lists.forEach((l, i) => mk(tufts[i], l)); fl.forEach((l, i) => mk(flowers[i], l));
    sectors.push(sec);
  }
  return Object.assign(cam => {
    const p = cam.position, rr = hypot(p.x, p.y), out = rr > R + 8 || abs(p.z) > HW + 40, ct = Math.atan2(p.x, -p.y);
    for (const n of nearMeshes) { const ad = hypot(abs(wrap(n.t - ct)) * R, max(0, abs(p.z - n.z) - n.hz) * (n.hz < HW)) - 35; n.m.visible = n.d > 0 ? !out && ad < n.d : out || ad >= -n.d; }
    for (const s of sectors) { const vis = !out && abs(wrap(s.t - ct)) * R < 54; for (const m of s.meshes) m.visible = vis; }
  }, { sectors, nearMeshes, kinds, bushes, rocks });
}
