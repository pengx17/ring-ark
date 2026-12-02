import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';
import * as T from 'three';
import { LOW, STY, BAND, R, HW, PI, TAU, WATER, sin, cos, abs, max, min, hypot, floor, sm, lerp, wrap, noise, fbm, rng, P, frame, patch, SWAY, TRANSLUCENT, colorize, merge, SMOOTH, TREESPOTS, U } from './common.js';
import { pineGeo, leafGeo, ezGeo, styTree, styRock, lpPine, lpRock, lpBamboo, bambooSprig, bambooLeafMat, softTree, softPine, softRock, branchTree, crownPaintMat, leafCardMat, clumpCardMat, needleCardMat, facetRock, cliffBlock, scaleCards, BIRCH_MARKS, fernClump, fernMat, hullTree, clumpTex, leafTex, needleTex } from './trees.js';
import { impostorWoods } from './impostor.js';
import { karstTowers, KNOLLS } from './terrain.js';
const ktR_ = (k, a) => { const u = ((a / (2 * Math.PI)) % 1 + 1) % 1 * 16, i = Math.floor(u), f = u - i, p = k.r[i % 16], q = k.r[(i + 1) % 16]; return p + (q - p) * f * f * (3 - 2 * f); };
import { stamp, terrain, grassMask, siteDist, waterLevel, TD, biome, riverZ, riverW, pathZ, falls, fallC, trailDist, autumn, gorgeM, groundCol } from './terrain.js';

const V = new T.Vector3();

function rockGeo(seed) {
  const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position, r = rng(seed), sx = 0.7 + r() * 0.7, sy = 0.45 + r() * 0.4, sz = 0.7 + r() * 0.7;
  for (let k = 0; k < p.count; k++) { V.fromBufferAttribute(p, k); const s = 1 + 0.35 * noise(V.x * 1.3 + seed, V.y * 1.3, V.z * 1.3); p.setXYZ(k, V.x * s * sx, V.y * s * sy, V.z * s * sz); }
  g.computeVertexNormals();
  return g;
}
// grass as in The Witness: a tuft of narrow curved blades whose normals all point straight up, so the grass takes exactly the light
// of the ground it grows from and melts into it; dark at the root, lighter at the tip
function witnessTuft(seed) {
  const r = rng(seed * 13 + 5), pos = [], nor = [], col = [], bt = [], n = 20, NSEG = 3; // fine, short blades that bend over: a soft carpet, not a stand of paper wedges
  for (let k = 0; k < n; k++) { const a = r() * TAU, d = Math.sqrt(r()) * 0.42, ox = cos(a) * d, oz = sin(a) * d, hh = 0.1 + 0.14 * r(), w = 0.006 + 0.005 * r(), /* short fine blades */ b = r() * TAU, lean = 0.04 + 0.1 * r() /* standing nearly upright, as the turf of The Witness: a close pile of short vertical strokes, not long combed hay */, px = -sin(b) * w, pz = cos(b) * w;
    const P = t => [ox + cos(b) * hh * lean * 1.3 * t * t, hh * t * (1 - 0.18 * lean * t * t), oz + sin(b) * hh * lean * 1.3 * t * t], W = t => 1 - 0.9 * Math.pow(t, 2.2); /* a strap that keeps its width and tapers only near the tip, arching over */
    for (let s = 0; s < NSEG; s++) { const t0 = s / NSEG, t1 = (s + 1) / NSEG, a0 = P(t0), a1 = P(t1), w0 = W(t0), w1 = W(t1), L0 = [a0[0] - px * w0, a0[1], a0[2] - pz * w0], R0 = [a0[0] + px * w0, a0[1], a0[2] + pz * w0], L1 = [a1[0] - px * w1, a1[1], a1[2] - pz * w1], R1 = [a1[0] + px * w1, a1[1], a1[2] + pz * w1];
      const q = [[L0, t0], [R0, t0], [R1, t1], [L0, t0], [R1, t1], [L1, t1]]; for (const [p, t] of q) { pos.push(...p); nor.push(0, 1, 0); bt.push(t); const k = 0.9 + 0.12 * t; col.push(0.1764 * k, 0.2184 * k, 0.021 * k); /* the ground's own colour (gB * 2.1 in the terrain shader); the instance colour adds the ground's tint at the spot */ /* the ground's own olive, a shade lighter at the tip */ /* (measured against The Witness' turf: a deeper olive, almost no blue) */ /* (a gentle root-to-tip shading only: a strong one made the turf look lighter from above and darker from the side, like a sheen that moved with the eye) */ /* dark at the root, in its own shade, warm and light at the tip */ } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('bt', new T.Float32BufferAttribute(bt, 1)); return g;
}
function tuftGeo(seed, flower) {
  if (STY == 1 && !flower) return witnessTuft(seed);
  const r = rng(seed), pos = [], nor = [], col = [], n = flower ? (STY == 1 ? 5 : 3) : STY >= 1 ? 5 : 7;
  for (let k = 0; k < n; k++) {
    const a = r() * TAU, d = r() * 0.3, ox = cos(a) * d, oz = sin(a) * d, hh = flower ? 0.32 + r() * 0.2 : 0.22 + r() * 0.36, w = flower ? 0.01 : STY >= 1 ? 0.05 + r() * 0.035 : 0.016 + r() * 0.014, b = r() * TAU, lx = cos(b) * hh * 0.35, lz = sin(b) * hh * 0.35;
    const px = -sin(b) * w, pz = cos(b) * w;
    const bl = [ox - px, 0, oz - pz], br = [ox + px, 0, oz + pz], ml = [ox - px * 0.7 + lx * 0.35, hh * 0.55, oz - pz * 0.7 + lz * 0.35], mr = [ox + px * 0.7 + lx * 0.35, hh * 0.55, oz + pz * 0.7 + lz * 0.35], tp = [ox + lx, hh, oz + lz];
    const tris = [bl, br, mr, bl, mr, ml, ml, mr, tp], cs = [0, 0, 0.55, 0, 0.55, 0.55, 0.55, 0.55, 1];
    tris.forEach((p, i) => { pos.push(...p); nor.push(lx * 0.6, 1, lz * 0.6); const q = cs[i]; if (STY == 1) col.push(0.1764 * (0.9 + 0.12 * q), 0.2184 * (0.9 + 0.12 * q), 0.021 * (0.9 + 0.12 * q)); else if (STY >= 1) col.push(lerp(0.1, 0.14, q), lerp(0.24, 0.31, q), lerp(0.045, 0.06, q)); /* (sty 1: stems of the turf's own colour: the instance colour is the ground's) */ else col.push(lerp(0.035, 0.12, q), lerp(0.075, 0.21, q), lerp(0.03, 0.075, q)); });
    if (flower) {
      const s = STY == 1 ? 0.035 : 0.038, c = [tp[0], tp[1], tp[2]];
      for (let m = 0; m < 5; m++) {
        const a0 = m / 5 * TAU, a1 = (m + 1) / 5 * TAU;
        pos.push(c[0], c[1] + 0.01, c[2], c[0] + cos(a0) * s, c[1], c[2] + sin(a0) * s, c[0] + cos(a1) * s, c[1], c[2] + sin(a1) * s);
        for (let q = 0; q < 3; q++) { nor.push(0, 1, 0); col.push(...(STY == 1 ? (seed == 8 ? [1.0, 0.78, 0.2] : [1.0, 0.99, 0.94]) : [1.5, 1.5, 1.5])); } /* (sty 1: the petals' colour in the geometry: white, or yellow for the second kind) */
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}

export function buildVeg(scene, tex, colliders, blocked, MD, renderer) {
  const GEOLEAF = typeof location != "undefined" && /[?&]geoleaf=1/.test(location.search) && !LOW; // the nearest trees in leaves of real geometry (no texture)
  const KMASS = typeof location != 'undefined' && /[?&]kmass=1/.test(location.search), KPILE = STY == 1 && !(typeof location != 'undefined' && /[?&]kpile=0/.test(location.search)); // (the karst as sculpted masses of stone, see below)
  const EXROCK = [], LEANS = [];
  // the marsh hill by the pump station: a wooded hill whose end toward the dam was quarried away (its sheer cut faces dressed as the towers'
  // walls, its slopes clothed in a wood); see the forest below and inMH (no strewn boulders, ledges or coarse facets on it)
  const MARSHH = STY == 1 && !/[?&]mhill=0/.test(location.search), MHILL = { t: 3.013, z: -60, rmax: 46, r: Array(16).fill(40), H: 37, sd: 99, steep: true }, inMH = (t, z) => MARSHH && hypot(wrap(t - MHILL.t) * R, (z - MHILL.z) * 0.9) < 62; // (stones placed after the rocks were instanced: see inRock)
  { const b0 = blocked; blocked = (t, z, r) => b0(t, z, r) || trailDist(t, z) < r + 1.4; } // nothing grows or lies on the mountain trails
  const r = rng(42), M = new T.Matrix4();
  const lt = tex.leafCluster, ntx = needleTex();
  const fol = { alphaTest: 0.42, alphaToCoverage: true, vertexColors: true, roughness: 0.78, side: T.DoubleSide };
  const leafMat = patch(new T.MeshStandardMaterial({ map: lt, ...fol }), { key: 'leaf', vert: SWAY('.0011'), light: TRANSLUCENT });
  const pineMat = patch(new T.MeshStandardMaterial({ map: ntx, ...fol }), { key: 'leaf', vert: SWAY('.0011'), light: TRANSLUCENT });
  const barkMat = patch(new T.MeshStandardMaterial({ map: tex.bark_c, normalMap: tex.bark_n, roughness: 0.95, color: 0x8a7a6a }), { key: 'bark', vert: SWAY('.0011') });
  const bushMat = patch(new T.MeshStandardMaterial({ map: lt, ...fol }), { key: 'bush', vert: SWAY('.006'), light: TRANSLUCENT });
  const rockMat = patch(new T.MeshStandardMaterial({ map: tex.rock_c, roughness: 0.95, flatShading: true, color: 0xb5b0a8 }));

  const styM = patch(new T.MeshStandardMaterial({ vertexColors: true, flatShading: !SMOOTH, roughness: 0.92 }), { key: 'sty', vert: SWAY('.0011'), diffuse: BIRCH_MARKS }), styS = patch(new T.MeshStandardMaterial({ vertexColors: true, flatShading: !SMOOTH, roughness: 0.95 }), { key: 'styS' });
  let kinds;
  const pLeaf = patch(new T.MeshStandardMaterial({ map: STY == 2 ? clumpTex() : null, alphaTest: 0.5, alphaToCoverage: true, vertexColors: true, roughness: 1 }), { key: 'pleaf', vert: SWAY('.0011'), diffuse: STY == 2 ? 'diffuseColor.rgb = mix(diffuseColor.rgb, texture2D(map, vMapUv, 10.).rgb, .7);' : '' }), pCore = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1 }), { key: 'pcore', vert: SWAY('.0011') });
  let nP = 3, nG = 4;
  if (STY == 2) { const Gs = [[0.2, 0.42, 0.1], [0.15, 0.36, 0.09], [0.27, 0.46, 0.1], [0.13, 0.33, 0.14]];
    nP = 6; nG = 8;
    kinds = [...[[14, 6, 8], [17, 7, 9], [11, 5.2, 7], [19, 6.4, 10], [13, 7.4, 7], [9, 4.8, 6]].map(([H, W, n], i) => hullTree(1 + i, H, W, n, [0.07 - 0.01 * (i % 2), 0.24 - 0.015 * (i % 3), 0.15], 'pine')),
      ...[[9, 6.5, 6], [11, 7.5, 6], [8, 6, 6], [10, 7, 6], [13, 5.2, 5], [7.5, 8.5, 8], [12, 9, 9], [6.5, 5, 4]].map(([H, W, n], i) => hullTree(11 + i * 7, H, W, n, Gs[i % 4].map((v, j) => v * (i > 3 ? [0.9, 1.06, 1.2][j] : 1)))), hullTree(15, 9, 6.5, 6, [0.7, 0.2, 0.06]), hullTree(16, 8, 6, 6, [0.58, 0.1, 0.06]), hullTree(17, 10, 7, 6, [0.8, 0.5, 0.06])].map(g => ({ ...g, sty: 1, mat: pLeaf, bmat: pCore, list: [] })); }
  else if (STY) { const Gs = [[0.15, 0.26, 0.07], [0.12, 0.23, 0.08], [0.18, 0.28, 0.07], [0.11, 0.21, 0.09]]; /* sage and olive, as the olive groves of The Witness */ // sage and olive greens, as the Witness' trees // olive greens, a shade darker and greyer than the grass
    const ROUND = typeof location == 'undefined' || !location.search.includes('round=0'), lodK = (f, ...a) => { const g = f(...a, false), l = f(...a, true), h = GEOLEAF && !['pine', 'cloud'].includes(a[1]) ? f(...a, false, [1, 1, 1], true) : null; return { ...g, lo: l.leaf, loCards: l.cards, trunkLo: l.trunk, hiCards: h && h.cards, lod: 1 }; }; // (hiCards: the same crowns in leaves of real geometry, for the nearest trees)
    // broadleaf woods of many forms (see branchTree): each stand's species picks one of these, and no two trees of a form are alike
    const BF = ['camphor', 'round', 'multi', 'young', 'young', 'lean', 'camphor', 'round'], /* (no 'column': a pole hung with balls, which the user rejected) */ bt = (sd, f, tn) => ({ ...lodK(branchTree, sd, f, tn), form: f });
    nP = 6; nG = 8; kinds = (ROUND ? [...[1, 2, 3, 4].map(sd => bt(sd + 60, 'pine', [0.045 + 0.006 * (sd % 2), 0.165 - 0.01 * (sd % 3), 0.095])), bt(5, 'cloud', [0.07, 0.2, 0.12]), bt(6, 'cloud', [0.06, 0.18, 0.13]), ...BF.map((f, i) => bt(11 + i * 3, f, Gs[i % 4].map((v, j) => v * (i > 3 ? [0.92, 1.04, 1.12][j] : 1)))), bt(15, 'autumn', [0.86, 0.2, 0.015]), bt(16, 'maple', [0.68, 0.07, 0.02]), bt(17, 'autumn', [0.88, 0.34, 0.015]), bt(19, 'old', [0.06, 0.25, 0.07]), bt(31, 'topiary', [0.06, 0.2, 0.05]), bt(33, 'topiary', [0.05, 0.18, 0.06]), bt(41, 'shrub', [0.035, 0.12, 0.06]), bt(43, 'shrub', [0.045, 0.13, 0.05]), bt(45, 'bloom', [0.42, 0.17, 0.22]), bt(47, 'bloom', [0.4, 0.38, 0.32])]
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
    if (RND) [[0, 21, [0.035, 0.12, 0.06]], [1, 23, [0.04, 0.13, 0.05]], [2, 24, [0.05, 0.14, 0.05]], [3, 22, [0.03, 0.11, 0.065]], [4, 25, [0.06, 0.13, 0.04]]] /* a deep blue-green, darker than the sage trees (The Witness darkens its bushes) */.forEach(([bi, sd, tn]) => { const b = branchTree(sd, 'shrub', tn); b.trunk.scale(0.75, 0.75, 0.75); scaleCards(b.cards, 0.75); bushes[bi].leaf = b.trunk; bushes[bi].mat = styM; bushes.push({ leaf: b.cards, mat: clumpCardMat(5), list: bushes[bi].list }); }); // shrubs in the crowns' painted clumps, a shade darker than the grass (the Witness darkens its bushes so the paths read)
    if (RND) [[26, [0.74, 0.18, 0.012]], [27, [0.6, 0.07, 0.015]], [28, [0.82, 0.36, 0.02]]].forEach(([sd, tn]) => { const b = branchTree(sd, 'shrub', tn); b.trunk.scale(0.8, 0.75, 0.8); scaleCards(b.cards, 0.8, 0.75, 0.8); /* a low rounded bush, not a mat of leaves pressed flat on the ground */ const l = []; bushes.push({ leaf: b.trunk, mat: styM, list: l, fern: 1 }, { leaf: b.cards, mat: clumpCardMat(5), list: l, fern: 2 }); }); } // the wood's floor: low shrubs of small leaves, drawn like the crowns (long flat fern strips read as orange wedges) // bushes: a few leafy masses on short stems, like the trees // (the scanned ferns and sorrel are crumpled photo cards: they read as a scatter of jagged polygons beside the rounded plants)
  const slopeDeg = (t, z, d = 1.5) => Math.atan(Math.hypot((terrain(t + d / R, z) - terrain(t - d / R, z)) / (2 * d), (terrain(t, z + d) - terrain(t, z - d)) / (2 * d))) * 57.3;
  const inFall = (t, z) => z < riverZ(t) && falls.some(f => abs(wrap(t - f.t) * R - fallC(f, z)) < 6);
  const stp = (t, z, d = 1.2) => abs(terrain(t + d / R, z) - terrain(t - d / R, z)) + abs(terrain(t, z + d) - terrain(t, z - d));
  // seat a rock: lowest ground under its footprint, then bury a little, so no edge ever hangs in the air
  const seat = (t, z, sc) => { let g = terrain(t, z); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; g = min(g, terrain(t + cos(a) * sc * 0.8 / R, z + sin(a) * sc * 0.8)); } return g - 0.1 * sc; };
  const TILT = new T.Matrix4(), EUL = new T.Euler(), STR = new T.Matrix4();
  const placed = [], TYPEG = new Map();
  if (typeof location != 'undefined' && location.search.includes('lineup')) { const t0 = +new URLSearchParams(location.search).get('th') || 1.45; (location.search.includes('lineup=pine') ? kinds.filter(k => k.pine) : [...kinds.filter(k => !k.pine), ...kinds.filter(k => k.pine)]).forEach((k, i) => { const t = t0 + ((i % 5) - 2) * 9 / R, z = pathZ(t0) + 14 + floor(i / 5) * 11; k.list.push(frame(t, z, terrain(t, z) - 0.1, 0, 1).clone()); }); } // (a row of every tree form, to look them over)
  // the way from a new tree to its nearest neighbour already planted, turned about: a tree leans away from the one beside it, so two trunks never meet in a Λ or cross in an X
  const awayA = (t, z) => { let bd = 7, ba = null; for (const p of placed) { const du = wrap(t - p[0]) * R, dz = z - p[1], d = hypot(du, dz); if (d > 0.01 && d < bd) { bd = d; ba = Math.atan2(dz, du); } } return ba == null ? null : ba + (r() - 0.5) * 0.8; };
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
    const aut = autumn(t, z), dens0 = (1 - 0.45 * bA * sm(30, 8, abs(z - pathZ(t)))) * (STY == 1 ? max(0.012 + 0.06 * bMp, 0.85 * sm(-0.05, 0.22, f)) : max(STY >= 1 ? 0.12 + 0.1 * bMp : 0.5 + 0.2 * bMp, sm(-0.25, 0.05, f))) * sm(3, 9, abs(z - pathZ(t))) * (1 - 0.55 * bB) * (1 - 0.93 * bMs) * (1 - bF * sm(-HW + 2, -HW + 10, z));
    const dens = max(dens0, 0.55 * sm(0.4, 0.8, aut));
    // the strip between the path and the river is kept open (a few specimen trees only), so the walk always looks out over the water to the far bank
    { const rz_ = riverZ(t), pz_ = pathZ(t); const au_ = autumn(t, z) > 0.4; if (STY == 1 && abs(z - rz_) < riverW(t) + (au_ ? 1.5 : 6) && r() > 0.03) continue; if (z > rz_ && z < pz_ + 3 && r() > 0.05) continue; if (!au_ && z < rz_ && z > rz_ - riverW(t) - 9 && r() > 0.45) continue; }
    if (r() > dens) continue;
    // forests are zoned, not mixed: conifers hold the alpine reach and the high slopes, broadleaf the valleys; the line between them wanders but each stand is pure
    // which tree grows where follows the ground: conifers on high, steep and rocky ground and in the alpine reach; broadleaf in the valleys
    const hw = h - waterLevel(t, z), sl = slopeDeg(t, z), dW = abs(z - riverZ(t)) - riverW(t);
    const pine = aut < 0.4 && (STY == 1 ? bA * 1.4 + sm(7, 14, hw) + sm(20, 30, sl) + 0.35 * fbm(x * 0.012 + 40, y * 0.012, z * 0.012, 2) + 0.08 * (r() - 0.5) > 0.75 : max(bA * 2.4 - 1.2, (h - 17) / 6) + 0.5 * (fbm(x * 0.012 + 40, y * 0.012, z * 0.012, 2)) + 0.1 * (r() - 0.5) > 0);
    const cliffPine = STY == 1 && pine && sl > 30; // on crags and ledges only the cloud pine holds on (up to 42°: no big tree stands on a cliff)
    // stands, not confetti: age (tree size) and species follow slow noise, so neighbours are alike and the canopy reads as patches;
    // small glades open inside the woods, the trees at a wood's edge are younger, and now and then an old giant stands above the rest
    const age = STY == 1 ? 0.5 + 0.5 * fbm(x * 0.03 + 71, y * 0.03, z * 0.03, 2) : 0, edge = STY == 1 ? sm(-0.05, 0.35, f) : 1, giant = STY == 1 && r() < 0.05;
    const scS = STY == 1 ? (pine ? 0.8 : 0.85) * (0.75 + 0.55 * age) * lerp(0.72, 1, edge) * (0.92 + 0.16 * r()) * (giant ? 1.5 : 1) : 0;
    if (STY == 1 && !pine && fbm(x * 0.06 + 300, y * 0.06, z * 0.06, 2) > 0.32) continue;
    if (!ok(t, z, pine ? (STY == 1 ? 3.4 * scS : 2.6) : STY == 1 ? (aut > 0.25 ? 4.6 : 4.2) * scS : 5.2)) continue; /* (4.2: crowns touch, limbs do not cross) */ /* (the autumn wood a little more open: no fence of trunks) */
    if ((sl > (cliffPine ? 41 : 38)) || h < waterLevel(t, z) + 0.4 || inFall(t, z)) continue;
    if (STY == 1) { const gk = floor(wrap(t) * R / 4) + ':' + floor(z / 4); let clash = false; for (let di = -1; di <= 1 && !clash; di++) for (let dj = -1; dj <= 1 && !clash; dj++) { const c = TYPEG.get((floor(wrap(t) * R / 4) + di) + ':' + (floor(z / 4) + dj)); if (c) for (const [tt, zz, pp] of c) if (pp != pine && hypot(wrap(t - tt) * R, z - zz) < 4) { clash = true; break; } } if (clash) continue; if (!TYPEG.has(gk)) TYPEG.set(gk, []); TYPEG.get(gk).push([t, z, pine]); } /* stands are pure: no conifer within 4 m of a broadleaf */
    if (STY == 1 && hw > 10 && sl < 16 && r() < (pine ? 0.55 : 0.8)) continue; // high flats stay mostly open: places to stand and look out
    if (STY == 1 && h - waterLevel(t, z) > 6) { // on the hills trees grow only in a few compact groves on the lower slopes, never on tops or shelves' edges
      if (fbm(x * 0.03 + 123, y * 0.03, z * 0.03, 2) < (pine ? -0.05 : 0.12) || hw > (pine ? 26 : 16) || (!cliffPine && sl > 30)) continue;
      if (!pine) { let top = true; for (let q = 0; q < 6; q++) { const a = q / 6 * TAU; if (terrain(t + cos(a) * 6 / R, z + sin(a) * 6) > h + 0.8) { top = false; break; } } if (top) continue; } }
    if (STY == 1 && bA > 0.4 && h > 17) continue; // tree line: the snowy tops stay bare // soil does not hold a big tree on a cliff, and trees do not stand in water
    if (STY == 1 && pine && r() < 0.35) continue;
    placed.push([t, z]);
    const spN = STY == 1 ? Math.min(0.999, Math.max(0, 0.5 + 0.9 * fbm(x * 0.025 + 500, y * 0.025, z * 0.025, 2) + 0.12 * (r() - 0.5))) : r();
    let k; if (STY == 1) { // the species and form follow the ground; neighbours alike (slow noise picks among the variants)
      const by = f => kinds.filter(q => q.form == f), pickF = f => { const a = by(f); return a.length ? a[floor(spN * a.length) % a.length] : null; };
      let f = 'round';
      const gv = fbm(x * 0.018 + 900, y * 0.018, z * 0.018, 2); // a grove: one kind of tree over tens of metres, its own colour (the maple reach is orange; a red maple only here and there)
      if (aut > 0.25) f = gv > 0.38 ? 'maple' : 'autumn';
      else if (pine) f = cliffPine || (sl > 22 && r() < 0.5) ? 'cloud' : 'pine';
      else if (s.k == 'v' && sd < s.r * 2.3 && gv > 0.15) f = 'topiary'; // by the villages, some trees are clipped into pads
      else if (dW > -1 && dW < 7 && hw < 3 && Math.abs(Math.sin(t * 9133.1 + z * 71.7) * 43758.5) % 1 < 0.3 && !LEANS.some(p => hypot(wrap(t - p[0]) * R, z - p[1]) < 10) && LEANS.push([t, z])) f = 'lean'; // by the water, here and there a trunk leans out over it (never two side by side: a row of them read as felled posts)
      else if (dW > -1 && dW < 7 && hw < 3) f = gv > 0 ? 'camphor' : 'round';
      else if (edge < 0.25 && gv > 0.1) f = 'young'; // the wood's edge: young trees, where the grove is of birch
      else if (bF > 0.3 && abs(z - pathZ(t)) < 14) f = 'young'; // birches along paths and field edges
      else if (sl < 10 && hw < 6) f = gv > 0 ? 'camphor' : 'round'; // broad crowns on the valley floor
      else f = gv > 0 ? 'multi' : 'round'; // on the slopes, a grove of one or the other
      k = (f == 'autumn' || f == 'maple' ? (aut > 0.25 ? pickF(f) : null) : pickF(f)) || pickF('round'); }
    else k = kinds[pine ? floor(r() * nP) : r() < 0.05 + 0.2 * bMp ? nP + nG + floor(r() * 3) : nP + floor(spN * nG)];
    const sc = STY == 1 ? scS : (pine ? 0.7 : 0.8) + r() * 0.6;
    // trees lean a little, each its own way, more on slopes; the ground beneath is shaded litter
    { const lean = STY == 1 ? 0.015 + 0.035 * r() + 0.01 * min(3, stp(t, z)) : 0.03 + 0.07 * r() + 0.02 * min(3, stp(t, z)), /* (sty 1: near upright, so neighbouring trunks never cross in an X) */ aw_ = STY == 1 ? awayA(t, z) : null, yaw = STY == 1 && k.form == 'lean' && k.leanA != null ? k.leanA - (riverZ(t) > z ? PI / 2 : -PI / 2) + (r() - 0.5) * 0.6 : STY == 1 && aw_ != null && k.leanA != null ? k.leanA - aw_ + (r() - 0.5) * 0.6 : r() * TAU, /* (the lean the trunk is modelled with turned away from the neighbour too: no Λ) */ la = aw_ != null ? aw_ + yaw - PI / 2 : r() * TAU; /* (the tilt is applied in the tree's own turned frame: the world bearing away from the neighbour, carried into it) */ /* a leaning tree leans out over the water */ k.list.push(frame(t, z, h - 0.1, yaw, sc).multiply(TILT.makeRotationFromEuler(EUL.set(lean * cos(la), 0, lean * sin(la)))).multiply(STR.makeScale(0.86 + 0.28 * r(), 0.86 + 0.3 * r(), 0.86 + 0.28 * r())).clone()); } // and each is stretched its own way
    stamp(t, z, (pine ? 2.2 : 3.4) * sc, STY == 1 ? 0 : 0.75, pine ? 0.4 : 0.5); /* (STY 1: no disc of bare earth round each trunk, only the shade it casts on the sky light) */
    colliders.push({ t, z, r: k.rad * sc + 0.1 });
  }
  { // a lone old tree on a rise in the meadow, seen from far off
    let b = null; for (let t = 1.2; t < 1.66; t += 0.005) for (let z = pathZ(t) + 16; z < HW - 24; z += 2.5) { const h = terrain(t, z); if (slopeDeg(t, z) > 14 || blocked(t, z, 12) || placed.some(p => hypot(wrap(t - p[0]) * R, z - p[1]) < 9)) continue; if (!b || h > b.h) b = { t, z, h }; }
    if (b && STY) { const k = kinds.find(q => q.form == 'old') || kinds[nP + 1], S = k.form == 'old' ? 2.1 : 3.4; k.list.push(frame(b.t, b.z, b.h - 0.2, 0.7, S).clone()); colliders.push({ t: b.t, z: b.z, r: k.rad * S + 0.2 }); stamp(b.t, b.z, 9, 0.5, 0.35); } }
  const ledges = [1, 2, 3, 4].map(sd => ({ g: cliffBlock(sd), list: [] }));
  if (STY == 1) { // cliffs: on steep ground, courses of tall blocks set level into the face, each standing a little proud of the slope
    // below it and sunk into the slope above (never a slab overhanging the air), side by side along the contours, so a cliff reads as
    // stepped beds of rock with a broken outline, as the Witness builds its cliffs from stone pieces; tinted to the bed they sit in
    const CDB = typeof location != 'undefined' && location.search.includes('cliffdbg') ? { n: 0, flat: 0, water: 0, blocked: 0, trail: 0, path: 0, ok: 0 } : null; setTimeout(() => CDB && console.log('CLIFFDBG ' + JSON.stringify(CDB)), 0);
    const CHUNK = !(typeof location != 'undefined' && location.search.includes('chunk=0')); // (cliffs out of the gorge: big blunt blocks heaped up the face, each its own warm grey; not level beds banded by height, which read as a layer cake)
    let rr = rng(777); const D_ = 1.5, STEP = 3.1, NU = floor(TAU * R / STEP), Cw = new T.Color();
    const grad = (t, z) => { const gu = (terrain(t + D_ / R, z) - terrain(t - D_ / R, z)) / (2 * D_), gz = (terrain(t, z + D_) - terrain(t, z - D_)) / (2 * D_); return [gu, gz, hypot(gu, gz)]; }, TL = new T.Matrix4();
    for (let iu = 0; iu < NU; iu++) for (let z0 = -HW + 3; z0 < HW - 3; z0 += STEP) { rr = rng(777 + iu * 131 + Math.round((z0 + HW) / STEP) * 7919); /* (each place its own random stream: a change to one rule no longer reshuffles every block after it) */
      let t = 0, z = 0, g = [0, 0, 0]; for (let q = 0; q < 4; q++) { const tq = (iu + rr()) / NU * TAU, zq = z0 + rr() * STEP, gq = grad(tq, zq); if (gq[2] > g[2]) { t = tq; z = zq; g = gq; } } // the steepest of a few tries: a sheer wall has little ground to land on
      if (inMH(t, z)) continue; const KA = biome(t, 'bamboo') > 0.25, BG = KA || (CHUNK && gorgeM(t) < 0.5); if ((KA && KMASS) || (BG && KPILE)) continue; /* (the karst and the other cliffs out of the gorge are heaped boulders, below) */ /* (the karst is carved in the terrain itself: no blocks laid on it) */  if (BG && !KA && (iu + floor((z0 + HW) / STEP)) % 3 == 0) continue; /* (the karst takes a block at every place: its face all rock, heaped and fused) */ /* (the karst's blocks are big: every other place is enough) */ // the karst hills of the bamboo reach: their bare faces are tall limestone columns side by side, cut by vertical fissures (not level beds)
      const [gu, gz, tn] = g, GD = CDB && gorgeM(t) > 0.5 && z > riverZ(t); if (GD) CDB.n++; if (tn < (gorgeM(t) > 0.5 ? 0.62 : KA ? (terrain(t, z) - waterLevel(t, z) > 13 ? 0.4 : 0.8) : BG ? 0.74 : 0.84)) /* (karst: its rounded summits rock too, no bald dome) */ { if (GD) CDB.flat++; continue; } /* (in the gorge its walls are rock all over, gentler ones too) */ const sl = Math.atan(tn) * 57.3, h = terrain(t, z); // (40°)
      if (GD) { if (h < waterLevel(t, z) + 1.2) CDB.water++; else if (blocked(t, z, 2.5)) CDB.blocked++; else if (trailDist(t, z) < 3.5) CDB.trail++; else if (abs(z - pathZ(t)) < 4) CDB.path++; else CDB.ok++; }
      if (h < waterLevel(t, z) + (BG ? 3.2 : 1.2) || blocked(t, z, 2.5) || /* (the big blocks stay off the gentle banks by the water: no lone slab in the grass at the shore) */ trailDist(t, z) < 3.5 || abs(z - pathZ(t)) < 4 || (!KA && sl < 52 && noise(t * R * 0.05, h * 0.3, z * 0.05) < -0.12)) continue; /* (the karst is rock all over: no beds left out) */ /* gentler rock: in beds along the contours, not strewn evenly */
      const du = -gu / tn, dz = -gz / tn; let foot = h; for (let d = 1; d <= 14; d += 1) { const hh = terrain(t + du * d / R, z + dz * d); if (hh > foot - 0.35 * 1) { break; } foot = hh; } // down the face to where it eases: a sheer wall is faced from its foot to its top
      const T_ = min(tn, 3.4), D = BG ? 4 + 2.5 * rr() : 1.4 + 1.0 * rr(), W = KA ? 4.5 + 3.5 * rr() + (rr() < 0.22 ? 3.5 + 2 * rr() : 0) : BG ? 6 + 4.5 * rr() : 4.2 + 4.5 * rr(), /* (long beds, overlapping into continuous ledges) */ top = BG ? h + 1 + (rr() - 0.3) * 2.2 : h + 0.75 * D * T_ - 0.15 + (rr() - 0.4) * 1.2, H = BG ? (KA ? 5 + 5 * rr() : 3.5 + 3.5 * rr()) + D * T_ * 0.5 : max(D * T_ * 1.25 + 2.2 + rr(), tn > 1.6 ? top - foot + 0.6 : 0), off = -D / 4; /* (the karst: big blunt blocks, about as tall as they are wide, heaped up the face and fused into one rugged mass with grass on their tops, as the stone of w07; not a palisade of tall columns) */
      const M = frame(t + du * off / R, z + dz * off, top - H / 2, Math.atan2(du, dz) + (rr() - 0.5) * (BG ? 0.6 : 0.35)).clone().multiply(TL.makeRotationX((rr() - 0.3) * 0.22)).multiply(BG ? new T.Matrix4().makeRotationZ((rr() - 0.5) * (KA ? 0.5 : 0.25)).multiply(new T.Matrix4().makeRotationX(KA ? (rr() - 0.5) * 0.4 : 0)) : new T.Matrix4()) /* (karst blocks heeled every way: no level table-top on the hill) */.multiply(new T.Matrix4().makeScale(W / 2, H / 2, D / 2)); // each block a little askew: no level row of tops
      const hb = BG ? rr() : Math.abs(Math.sin(floor(h / 3.2 + noise(t * 9, z * 0.05, 1)) * 12.9898) * 43758.5) % 1, v = 0.92 + 0.14 * rr(), gk = 1 - 0.18 * gorgeM(t);
      Cw.setRGB(...(BG ? [0.9 * (0.94 + 0.12 * rr()), 0.8, 0.62] : hb < 0.4 ? [0.72, 0.66, 0.56] : hb < 0.75 ? [0.76, 0.66, 0.52] : [0.8, 0.75, 0.64]).map(x => x * v * gk * (BG ? 0.6 : 0.6))); /* (karst: a warm sandy limestone in the sun, as the cliffs of w10, not a cold concrete grey) */ /* the same warm grey as the rock of the slope they are set in (lighter blocks read as a pile of boxes) */ /* warm greys and ochres, as the rock of The Witness */
      ledges[floor(rr() * ledges.length)].list.push([M, Cw.clone()]); if (KA && rr() < 0.3) bushes[floor(rr() * 2) * 3].list.push(frame(t + du * off / R, z + dz * off, top + 0.15, rr() * TAU, 0.7 + 0.6 * rr()).clone()); } } // (shrubs hold on in the karst's clefts and on its block tops, as in w10)
  for (let i = 0; i < 1500; i++) { // fewer lone bushes on the open grass: a clean slope, shrubs in a few clumps
    const t = r() * TAU, z = (r() * 2 - 1) * (HW - 1);
    if (grassMask(t, z) < 0.5 || abs(z - pathZ(t)) < 2.2 || blocked(t, z, 1.2) || autumn(t, z) > 0.4) continue; if (STY == 1 && biome(t, 'meadow') > 0.35 && r() < 0.85) continue; // (the open meadow keeps its shrubs to the groves' edges, below: no freckles on the turf)
    const [s, sd] = siteDist(t, z); if (sd < s.r * 0.55) continue;
    const x = R * cos(t), y = R * sin(t); if (fbm(x * 0.03 + 5, y * 0.03, z * 0.03, 3) < -0.05 && r() < 0.8) continue;
    { const bi = floor(r() * 5); bushes[bi].list.push(frame(t, z, terrain(t, z) - 0.1, r() * TAU, (0.7 + r() * 0.8) * (bi == 4 ? 0.35 : 1)).clone()); }
  }
  { const ferns = bushes.filter(b => b.fern == 1); if (ferns.length) for (let i = 0; i < (STY == 1 ? 1800 : 9000); i++) { // bracken and low shrubs in autumn colour across the wood's floor (sty 1: a few clumps; the fallen leaves are painted on the ground)
      const t = 5.5 + (r() * 2 - 1) * 0.68, z = (r() * 2 - 1) * (HW - 2), a = autumn(t, z); if (a < 0.5 || r() > a || blocked(t, z, 1) || stp(t, z) > 1.2) continue;
      const h = terrain(t, z); if (h < waterLevel(t, z) + 0.3) continue; const fv = fbm(t * R * 0.03 + 31, z * 0.03, 5, 2), fk = ferns[STY == 1 ? (fv > 0.35 ? 1 : fv < -0.4 ? 2 : 0) % ferns.length : floor(r() * ferns.length)]; /* (patches of one colour, mostly the orange) */ for (let q = 0, nq = 2 + floor(r() * 4); q < nq; q++) { const aq = r() * TAU, dq = q ? 0.9 + r() * 1.4 : 0, tq = t + cos(aq) * dq / R, zq = z + sin(aq) * dq; if (q && (autumn(tq, zq) < 0.5 || blocked(tq, zq, 0.6))) continue; fk.list.push(frame(tq, zq, terrain(tq, zq) - 0.03, r() * TAU, 0.75 + r() * 0.5).clone()); } } } /* in patches of a few clumps, as bracken spreads */
  for (let i = 0; i < 2200; i++) {
    const t = r() * TAU, z = (r() * 2 - 1) * (HW - 1), h = terrain(t, z), d = abs(z - riverZ(t)) - riverW(t);
    const near = d > -2 && d < 3, mt = z < -18 && r() < 0.5;
    if (STY == 1 || !(near || mt || r() < 0.015) || blocked(t, z, 1.5) || abs(z - pathZ(t)) < 2) continue; /* (sty 1: no stones strewn on the grass; they line the banks, below) */
    const [s, sd] = siteDist(t, z); if (sd < s.r) continue;
    const sc = (mt ? 0.6 + r() * 2.2 : 0.3 + r() * 0.9); if (stp(t, z) > 1.1 + sc * 0.5) continue;
    rocks[floor(r() * 5)].list.push(frame(t, z, seat(t, z, sc * 1.25), r() * TAU, sc * 1.25).clone());
    if (sc > 1) colliders.push({ t, z, r: sc * 0.8 });
  }
  if (STY == 1) for (let i = 0; i < 700; i++) { // stone banks: runs of boulders shoulder to shoulder along the water's edge, bedded at the waterline (as the
    // stream banks of The Witness are lined with rock), here and there along both banks; never one stone alone on the grass
    const t0 = r() * TAU, side = r() < 0.5 ? -1 : 1, n = 4 + floor(r() * 9); if (noise(t0 * R * 0.02, side * 3, 7) < -0.05) continue; let tt = t0;
    for (let j = 0; j < n; j++) { const sc = (0.9 + 0.7 * r()) * (r() < 0.15 ? 1.7 : 1), z = riverZ(tt) + side * (riverW(tt) - 0.4 + 0.9 * (r() - 0.5)), t = tt; tt += sc * (1.05 + 0.35 * r()) / R; /* shoulder to shoulder */
      if (blocked(t, z, 1) || abs(z - pathZ(t)) < 2.5 || stp(t, z) > 1.6 + sc * 0.5) continue; const [s_, sd_] = siteDist(t, z); if (sd_ < s_.r) continue;
      const wl = waterLevel(t, z); rocks[floor(r() * 5)].list.push(frame(t, z, max(wl - 0.45 * sc, terrain(t, z) - 0.45 * sc), r() * TAU, sc * 1.4).clone()); if (sc > 0.9) colliders.push({ t, z, r: sc * 0.8 }); } }
  if (STY == 1) for (let i = 0; i < 2400; i++) { // the path's verges: a few small flat stones in little groups, half sunk at its edges
    const t = r() * TAU, side = r() < 0.5 ? -1 : 1, z = pathZ(t) + side * (1.4 + 0.5 * r()); if (noise(t * R * 0.08, z * 0.08, 13) < -0.05 || blocked(t, z, 0.8)) continue; const [s_, sd_] = siteDist(t, z); if (sd_ < s_.r) continue;
    for (let q = 0; q < 1 + floor(r() * 3); q++) { const sc = 0.35 + 0.35 * r(), a = r() * TAU, d = q ? 0.35 + 0.4 * r() : 0, t2 = t + cos(a) * d / R, z2 = z + sin(a) * d; if (abs(z2 - pathZ(t2)) < 1.05) continue; rocks[floor(r() * 5)].list.push(frame(t2, z2, terrain(t2, z2) - 0.35 * sc, r() * TAU, sc).clone()); } }
  for (let i = 0; i < 260; i++) { // boulders in the rapids below the dam
    const t = TD + 0.02 + r() * 0.5, w = riverW(t), z = riverZ(t) + (r() * 2 - 1) * (w + 1), sc = 0.5 + r() * 1.3;
    rocks[floor(r() * 5)].list.push(frame(t, z, seat(t, z, sc * 1.4), r() * TAU, sc * 1.4).clone());
  }
  for (let i = 0; i < 520; i++) { // crags at the foot of the far-bank cliffs and along the lake
    const t = r() * TAU, w = riverW(t), z = riverZ(t) - w - 2 - r() * 26; if (z < -HW + 3 || blocked(t, z, 3)) continue;
    if (stp(t, z, 2) > 3) continue;
    if (STY == 1) continue; const sc = 1.8 + r() * 2.6, k = r() < 0.4 ? 4 : 2 + floor(r() * 2); /* (sty 1: the cliffs have their own stone beds) */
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
  const inst = (g, m, list, shadow = true, near = 0, NB = 1, NK = 24) => {
    if (!g || !list.length) return;
    const bk = [...Array(NK * NB)].map(() => []); // one mesh per sector of the ring (and, for dense heavy plants, per band across it), so culling and the detail switch work
    for (const mm of list) { const e = mm.elements; bk[(((floor(Math.atan2(e[12], -e[13]) / TAU * NK) % NK) + NK) % NK) * NB + min(NB - 1, floor((e[14] + HW) / (2 * HW) * NB))].push(mm); }
    bk.forEach((b, k) => { if (!b.length) return; const x = new T.InstancedMesh(g, m, b.length); b.forEach((mm, i) => x.setMatrixAt(i, mm)); x.castShadow = shadow; x.receiveShadow = !m.userData.noRecv; scene.add(x); if (near) nearMeshes.push({ m: x, t: (floor(k / NB) + 0.5) / NK * TAU, z: -HW + (k % NB + 0.5) * 2 * HW / NB, hz: HW / NB, d: near, ha: NK == 24 ? 0 : TAU * R / NK / 2 }); });
  };
  // two levels of detail per sector: full crowns near the walker, a few large cards beyond
  if (typeof location != 'undefined' && location.search.includes('treetris')) { const tc = g => g ? (g.index ? g.index.count : g.attributes.position.count) / 3 : 0; console.log('TREETRIS ' + kinds.map(k => (k.form || (k.pine ? 'pine' : 'x')) + ':' + [k.leaf, k.cards, k.trunk, k.lo, k.trunkLo].map(tc).join('/') + 'x' + k.list.length).join(' ')); }
  const KTOW_ = STY == 1 && /[?&]ktow=1/.test(location.search); // (the karst towers: tried 12-02, the user kept the heaped boulders; ?ktow=1)
  if (STY == 1) { // the karst towers dressed (see karstTowers): each wall clad in one sculpted shell of sandstone in level beds, a few metres
    // each, every bed set back a little from the one below so a ledge runs round the tower at each, and every bed cut into broad flat
    // facets some seven metres wide; its own random stream (rng 3131), so nothing else in the woods moves
    let MHN = 0; const rk = rng(3131), pos = [], col = [], nor = [], Pv = new T.Vector3(), tops = [], foot = [], spots = [], ledgeS = [];
    const sand = [0.32, 0.255, 0.155], ledgeG = [0.11, 0.16, 0.035];
    for (const k of [...(KTOW_ && /[?&]kshell=1/.test(location.search) ? karstTowers() : []), ...(MARSHH && /[?&]mshell=1/.test(location.search) ? [MHILL] : [])]) { // (the towers' rock is the terrain itself, cut in big facets: a shell of beds read as stacked boxes; ?kshell=1) // (the marsh hill stays a wooded hill: no stone shell, ?mshell=1)
      const N = max(10, Math.round(TAU * k.rmax / 10)), a0 = rk() * TAU, angs = [...Array(N)].map((_, i) => a0 + (i + (rk() - 0.5) * 0.8) / N * TAU); /* (facets of very unequal width) */
      // along each bearing, the profile of the ground out from the tower's centre
      const prof = angs.map(a => { const pr = []; for (let s = 0; s <= k.rmax * 1.5; s += 0.5) pr.push(terrain(k.t + cos(a) * s / R, k.z + sin(a) * s)); return pr; });
      const peak = Math.max(...prof.map(p => p[0])), wallE = prof.map(pr => { let j = 0; while (j < pr.length - 1 && pr[j] > pr[0] * 0.18 + 0.82 * min(pr[0], pr[pr.length - 1]) * 0 + (pr[0] - pr[pr.length - 1]) * 0.0 + max(pr[pr.length - 1] + 1.5, pr[0] * 0.15)) j++; return j; }); // (along each bearing, where the wall has come down to its foot)
      const rAt = (i, y) => { const pr = prof[i]; let o = -1; for (let j = 0; j <= wallE[i]; j++) if (pr[j] >= y) o = j; return o < 0 ? -1 : o * 0.5; }; // the outermost reach, within the wall, of ground at least this high
      const footY = prof.map((pr, i) => pr[min(pr.length - 1, wallE[i] + 2)]), y0 = Math.min(...footY) - 0.5, beds = [y0]; let y = y0 + 2.5 + 2 * rk(); while (y < peak - 1.2) { beds.push(y); y += 3.2 + 6.5 * Math.pow(rk(), 1.4); } /* (beds of uneven thickness, thin courses between thick ones) */ beds.push(peak + 3);
      const nb = beds.length - 1, ext = [...Array(nb)].map(() => 0.4 + 1.6 * rk()), tint = [...Array(nb)].map(() => 0.82 + 0.3 * rk()), col_ = angs.map(() => rk() < 0.4 ? -1.2 - 2.0 * rk() : 1.2 * rk()), dipA = rk() * TAU, dipK = (0.12 + 0.22 * rk()) * k.rmax; /* (the beds dip one way across the tower, and wander: never level rings stacked like drums) */
      const BY = angs.map((a, i) => beds.map((yb, j) => j == 0 || j == beds.length - 1 ? yb : yb + dipK * cos(a - dipA) + (rk() - 0.5) * 2.2)); /* (here and there a whole column of the wall set back: the vertical clefts of a limestone tower) */
      // the shell's corner points: bearing i, bed j; each bed stands out from the ground at its own foot, so the beds step back going up
      const RR = angs.map((a, i) => BY[i].slice(0, nb).map((yb, j) => { const r0 = rAt(i, yb + 0.05); return r0 < 0 ? -1 : (r0 + 0.6 + max(0.3, ext[j] + col_[i] + 1.6 + (rk() < 0.18 ? 2.2 * rk() : 0))) / cos(PI / N) + 0.4 + (rk() - 0.5) * 2.4; })); /* (and here and there a bed bulges out of the wall) */ /* (the column's set-back never takes a face inside the rock it covers: at least 0.9 m out) */ /* (/cos: the flat face between two bearings sags inward at its middle) */
      const inMax = (i, r) => { const pr = prof[i]; let m = -1e9; for (let j = 0; j <= min(pr.length - 1, max(0, Math.round(r / 0.5))); j++) m = max(m, pr[j]); return m; }; // (the highest ground within: the top a bed's crown meets)
      const TP_ = angs.map(() => beds.map(() => 0.15 + 1.3 * rk())); // (each bed leans back a little, by its own amount at each corner: its facets tilt every way and catch the light differently)
      const at = (i, rr, yy) => { const a = angs[(i + N) % N]; return P(k.t + cos(a) * rr / R, k.z + sin(a) * rr, yy, Pv).clone(); };
      const qa_ = new T.Vector3(), qb_ = new T.Vector3(), qn_ = new T.Vector3(), qc_ = new T.Vector3(); // (each face turned to look out of the tower, or up for a ledge, whichever way its corners came)
      const quad = (p0, p1, p2, p3, c, up) => { qn_.crossVectors(qa_.subVectors(p1, p0), qb_.subVectors(p2, p0)); qc_.copy(p0).add(p2).multiplyScalar(0.5); const ref = up ? qa_.set(-qc_.x, -qc_.y, 0) : qa_.copy(qc_).sub(P(k.t, k.z, qc_.length() > 0 ? R - Math.hypot(qc_.x, qc_.y) : 0, qb_)).setZ(qc_.z - k.z); if (qn_.dot(ref) < 0) { const tmp = p1; p1 = p3; p3 = tmp; } { qa_.subVectors(p2, p0); qb_.subVectors(p3, p1); qn_.crossVectors(qa_, qb_).normalize(); if (qn_.dot(ref) < 0) qn_.negate(); for (let q = 0; q < 6; q++) nor.push(qn_.x, qn_.y, qn_.z); } /* (one normal for the whole quad, from its diagonals: a facet is one plane of light, never folded paper creased along a diagonal) */ pos.push(p0.x, p0.y, p0.z, p1.x, p1.y, p1.z, p2.x, p2.y, p2.z, p0.x, p0.y, p0.z, p2.x, p2.y, p2.z, p3.x, p3.y, p3.z); for (let q = 0; q < 6; q++) col.push(...c); };
      for (let i = 0; i < N; i++) { const i2 = (i + 1) % N;
        for (let j = 0; j < nb; j++) { const ra = RR[i][j], rb = RR[i2][j]; if (ra < 0 || rb < 0) continue;
          const gA = prof[i][min(prof[i].length - 1, Math.round(ra / 0.5) + 1)], gB = prof[i2][min(prof[i2].length - 1, Math.round(rb / 0.5) + 1)]; // the ground just outside
          const ybA = j ? BY[i][j] : footY[i] - 1.2, ybB = j ? BY[i2][j] : footY[i2] - 1.2, topA = min(BY[i][j + 1], inMax(i, ra - 1.4) - 0.15), topB = min(BY[i2][j + 1], inMax(i2, rb - 1.4) - 0.15); // (a bed's top meets the ground just within it: no parapet)
          if (topA <= ybA + 0.2 && topB <= ybB + 0.2) continue; if (k.steep) { const rt = rAt(i, topA), h_ = topA - ybA; if (rt < 0 || ra - rt > 1.4 * h_ + 1.5) continue; MHN++; } /* (on the marsh hill only its quarried, sheer faces are stone; its slopes stay wooded turf) */ const f = tint[j] * (0.86 + 0.24 * rk());
          const raT = max(ra - TP_[i][j], (RR[i][j + 1] ?? -1) > 0 ? RR[i][j + 1] + 0.2 : ra - TP_[i][j]), rbT = max(rb - TP_[i2][j], (RR[i2][j + 1] ?? -1) > 0 ? RR[i2][j + 1] + 0.2 : rb - TP_[i2][j]);
          quad(at(i, ra, ybA), at(i2, rb, ybB), at(i2, rbT, max(ybB, topB)), at(i, raT, max(ybA, topA)), sand.map(v => v * f)); // the face of the bed
          const ra2 = j + 1 < nb ? RR[i][j + 1] : -1, rb2 = j + 1 < nb ? RR[i2][j + 1] : -1;
          if (ra2 > 0 && rb2 > 0) quad(at(i, raT, max(ybA, topA)), at(i2, rbT, max(ybB, topB)), at(i2, rb2, max(ybB, topB)), at(i, ra2, max(ybA, topA)), rk() < 0.7 ? ledgeG.map(v => v * (0.9 + 0.2 * rk())) : sand.map(v => v * f * 1.05), true); // the ledge on top of it, mostly grassed
          if (ra2 > 0 && ra - ra2 > 0.9 && rk() < 0.22) { const a = angs[i] + (angs[i2] - angs[i] + (i2 ? 0 : TAU)) * rk(), rm = (raT + ra2) / 2; ledgeS.push(frame(k.t + cos(a) * rm / R, k.z + sin(a) * rm, max(ybA, topA) - 0.05, rk() * TAU, 0.55 + 0.5 * rk()).clone()); } // (a shrub holds on here and there on a wide ledge)
          else if (topA < BY[i][j + 1] - 0.3) { const ri = max(0, raT - 1.6), rj = max(0, rbT - 1.6); quad(at(i, raT, max(ybA, topA)), at(i2, rbT, max(ybB, topB)), at(i2, rj, max(ybB, topB) + 0.1), at(i, ri, max(ybA, topA) + 0.1), ledgeG, true); } } // (the rim where the top's grass comes to the edge)
        // the foot: a few fallen blocks; the top: a grove
        if (rk() < 0.55) { const a = angs[i], rf = (RR[i][0] > 0 ? RR[i][0] : k.r[0]) + 0.8 + 2.4 * rk(); foot.push([k.t + cos(a) * rf / R, k.z + sin(a) * rf, 0.5 + 0.9 * rk()]); } }
      if (!k.steep) for (let q = 0; q < 140; q++) { const a = rk() * TAU, s = Math.sqrt(rk()) * 0.7, rr = s * k.r[floor(((a / TAU) % 1 + 1) % 1 * 16) % 16], tt = k.t + cos(a) * rr / R, zz = k.z + sin(a) * rr, hh = terrain(tt, zz); if (hh < peak - 0.18 * k.H) continue; spots.push([tt, zz, hh, rk()]); }
      colliders.push({ t: k.t, z: k.z, r: k.r.reduce((p, q) => p + q, 0) / 16 * 0.85 }); }
    for (const [kt, kz, ka, kb, kH, krot] of KNOLLS) { // a grove on each knoll's shoulder (to one side of its top, never a cap of trees), shrubs round its edge
      const ga = krot + PI * (0.5 + rk()), gd = ka * (0.35 + 0.2 * rk()), gt = kt + cos(ga) * gd / R, gz = kz + sin(ga) * gd, gr = 7 + ka * 0.25, n = floor(6 + ka * 0.35);
      for (let q = 0; q < n * 3; q++) { const a = rk() * TAU, d = Math.sqrt(rk()) * gr * 1.3, tt = gt + cos(a) * d / R, zz = gz + sin(a) * d * 0.8, v = rk(); if (abs(zz - pathZ(tt)) < 7 || blocked(tt, zz, 2)) continue; const h = terrain(tt, zz); if (h - waterLevel(tt, zz) < 1.5) continue;
        spots.push([tt, zz, h, d > gr * 0.95 ? 0.72 + 0.28 * v : 0.36 + 0.3 * v]); } }
    if (KTOW_ && !/[?&]kshell=1/.test(location.search)) for (const k of karstTowers()) for (let q = 0; q < 90 + k.rmax * 4; q++) { // the towers' flanks: shrubs and small trees cling all the way up, thick, so a tower is a green pillar with grey rock showing through
      const a = rk() * TAU, rr = (0.55 + 0.5 * rk()) * ktR_(k, a), tt = k.t + cos(a) * rr / R, zz = k.z + sin(a) * rr, h = terrain(tt, zz), e = h - waterLevel(tt, zz), v = rk(); if (e < 3 || abs(zz - pathZ(tt)) < 5) continue;
      const g = Math.hypot(terrain(tt + 1 / R, zz) - terrain(tt - 1 / R, zz), terrain(tt, zz + 1) - terrain(tt, zz - 1)) / 2; if (g < 0.62) continue; ledgeS.push(frame(tt, zz, h - 0.4, rk() * TAU, 0.9 + 1.3 * v).clone()); }
    if (MARSHH) for (let t = MHILL.t - 70 / R; t < MHILL.t + 50 / R; t += 3.4 / R) for (let z = MHILL.z - 40; z < MHILL.z + 50; z += 3.4) { // the marsh hill's wood: close on its slopes, thinning at its foot to a fringe of shrubs
      const tt = t + (rk() - 0.5) * 3.4 / R, zz = z + (rk() - 0.5) * 3.4, v = rk(); /* (a full cell of jitter: no rows) */ if (!inMH(tt, zz) || abs(zz - pathZ(tt)) < 7 || blocked(tt, zz, 2)) continue; if (hypot(wrap(tt - MHILL.t) * R, (zz - MHILL.z) * 0.9) > 52 + 10 * fbm(R * cos(tt) * 0.05, R * sin(tt) * 0.05, zz * 0.05, 2)) continue; /* (a ragged edge to the wood, not a line) */ const h = terrain(tt, zz), e = h - waterLevel(tt, zz); if (e < 2.2) continue;
      const g = Math.hypot(terrain(tt + 1.5 / R, zz) - terrain(tt - 1.5 / R, zz), terrain(tt, zz + 1.5) - terrain(tt, zz - 1.5)) / 3; if (g > 0.62) { if (e < 10) for (let q = 0; q < 2; q++) ledgeS.push(frame(tt + (rk() - 0.5) * 2.4 / R, zz + (rk() - 0.5) * 2.4, h - 0.7, rk() * TAU, 1.9 + 1.6 * rk()).clone()); continue; } // (the steep bank above the water hidden under a thicket of shrubs, as a river bank grows; no trees on it)
      const gv = fbm(R * cos(tt) * 0.035 + 17, R * sin(tt) * 0.035, zz * 0.035, 2); if (gv < -0.08 + 0.25 * sm(4, 2.2, e)) { if (gv > -0.2 && v < 0.35) spots.push([tt, zz, h, 0.72 + 0.28 * v]); continue; } /* (groves with glades between, shrubs at their edges) */
      spots.push([tt, zz, h, e < 5 ? 0.72 + 0.28 * v : (gv > 0.12 ? 0.35 : 0) + v * 0.35]); }
    if (typeof location != 'undefined' && location.search.includes('kmassdbg')) console.log('KTOW ' + (KTOW_ ? karstTowers().length : 0) + ' towers, marsh faces ' + MHN + ', shell tris ' + pos.length / 9 + ', H ' + karstTowers().map(k => k.H.toFixed(0)).join(','));
    if (pos.length) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); const m = new T.Mesh(g, patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { key: 'kshell' })); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m); }
    // the foot's fallen blocks, half sunk; the tops wooded close, as the karst of the Li River: trees with a ring of shrubs at the rim
    { const KG2 = [1, 2, 3].map(j => facetRock(j + 60, 14).scale(0.55, 0.55, 0.55)), L = KG2.map(() => []); for (const [t, z, sc] of foot) { const s3 = sc * 3; L[floor(rk() * 3)].push(frame(t, z, terrain(t, z) - 0.3 * s3, rk() * TAU, s3).clone()); colliders.push({ t, z, r: s3 * 0.6 }); }
      const C_ = new T.Color(); KG2.forEach((g, i) => { if (!L[i].length) return; const x = new T.InstancedMesh(g, rocks[0].mat, L[i].length); L[i].forEach((m, j) => { x.setMatrixAt(j, m); x.setColorAt(j, C_.setRGB(1.25, 1.02, 0.7)); }); x.castShadow = x.receiveShadow = true; scene.add(x); }); }
    { const tk = kinds.filter(q => q.form == 'round' || q.form == 'multi' || q.form == 'camphor'), got = []; for (const [t, z, h, v] of spots) { if (Math.hypot(terrain(t + 1.5 / R, z) - terrain(t - 1.5 / R, z), terrain(t, z + 1.5) - terrain(t, z - 1.5)) / 3 > 0.62) continue; /* (none on a slope steeper than 32°: the rim of a tower is left to the shrubs on its ledges) */ if (got.some(([t2, z2]) => hypot(wrap(t - t2) * R, z - z2) < 4.4)) continue; got.push([t, z]); if (!tk.length) break;
        if (v < 0.7) tk[floor(v / 0.7 * tk.length) % tk.length].list.push(frame(t, z, h - 0.1, v * 97 % TAU, 0.75 + 0.35 * ((v * 13.7) % 1)).clone()); else tops.push(frame(t, z, h - 0.1, v * 53 % TAU, 1 + 0.8 * ((v * 7.3) % 1)).clone()); colliders.push({ t, z, r: 0.5 }); }
      for (const k of bushes.filter(b => b.list === bushes[0].list)) k.list.push(...tops, ...ledgeS); } }
  { const rs = rng(4711), got = []; for (const s of TREESPOTS) { const e = s.m.elements, tt = Math.atan2(e[12], -e[13]), zz = e[14]; if (STY == 1 && (got.some(([t2, z2]) => hypot(wrap(tt - t2) * R, zz - z2) < (/^(young|column)$/.test(s.form) ? 5.5 : 3.6)) || !ok(tt, zz, 3.2))) continue; got.push([tt, zz]); const ks = kinds.filter(q => q.form == s.form); if (ks.length) ks[floor(rs() * ks.length)].list.push(s.m); } } // the villages' own trees (sty 1: none within 3.6 m of another, so no two trunks cross in an X)
  for (const k of kinds) if (k.painted && k.leaf) k.mat = crownPaintMat(); // painted crown masses (branchTree)
  const IMP = renderer && STY == 1 && /[?&]imp=1/.test(location.search) /* (off since 12-02: the user found the far impostors plainly fake once the haze was gone; ?imp=1) */, impK = [], IMPD = +(new URLSearchParams(location.search).get('impd2') || 65); /* (the impostors take over at 65 m: they hold up there, and the cards' cost ends sooner) */ // the far broadleaf trees as octahedral impostors (impostor.js); ?imp=0: the old far cards
  for (const k of kinds) { const D = LOW ? 34 : 55; if (k.sty && k.lod) { const D_ = 90; /* (pines too: their far version is the same painted clumps, fewer) */ if (k.cards) { const im = IMP && k.anime && !k.pine && k.list.length > 0 && !/^(young|column)$/.test(k.form), DI = im ? IMPD : D_; /* (birches keep their cards: a thin white bole is too few texels across in an impostor's view) */ inst(k.trunk, k.bmat, k.list, true, DI); if (!im) inst(k.trunkLo, k.bmat, k.list, false, -D_); const cm = k.needle ? needleCardMat() : k.anime ? clumpCardMat(k.hiCards ? 3 : k.ntex || 0) : leafCardMat(); inst(k.cards, cm, k.list, true, DI); if (im) impK.push({ ...k, cardMat: cm }); else if (k.anime) inst(k.loCards, clumpCardMat(4), k.list, false, -D_); if (k.hiCards) inst(k.hiCards, clumpCardMat(2), k.list, true, 24, 8, 128); if (!k.anime) inst(k.loCards, cm, k.list, false, -D_); } else inst(k.trunk, k.bmat, k.list, true, 0); inst(k.leaf, k.mat, k.list, true, D_); inst(k.lo, k.mat, k.list, false, -D_); continue; } if (k.sty) { inst(k.trunk, k.bmat, k.list, true, 0); inst(k.leaf, k.mat, k.list, true, 0); if (k.core) inst(k.core, k.bmat, k.list, true, 0); continue; } inst(k.leaf, k.mat, k.list, !LOW, D); inst(k.lo, k.mat, k.list, false, -D); inst(k.trunk, barkMat, k.list, true, D); inst(k.trunkLo, barkMat, k.list, false, -D); }
  if (impK.length) impostorWoods(renderer, scene, impK, nearMeshes, IMPD);
  if (STY == 1 && !/[?&]blob=0/.test(location.search)) { // far trees have no shadow (the shadow map reaches some 85 m): beyond it each stands on a soft dark pool of its own
    // shade, a little toward the side away from the sun, so the wood sits on the ground instead of floating over smooth turf
    const L = [], sv = new T.Vector3(); for (const k of kinds) { if (k.form == 'shrub' || k.form == 'bloom') continue; for (const m of k.list) { sv.setFromMatrixScale(m); L.push([m, 2.6 * sv.x * (k.pine ? 0.8 : 1)]); } }
    const g = new T.CircleGeometry(1, 20); g.rotateX(-PI / 2); const im = new T.InstancedMesh(g, new T.ShaderMaterial({ uniforms: { uSun: U.uSun }, transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4,
      vertexShader: 'uniform vec3 uSun; varying float vR, vF, vD; void main(){ vR = length(position.xz); vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.); vec3 up = normalize(vec3(-w.xy, 0.)), nn = normalize((modelMatrix * instanceMatrix * vec4(0., 1., 0., 0.)).xyz); vD = smoothstep(-.05, .3, dot(up, uSun)); vec3 s = uSun - nn * dot(uSun, nn); w.xyz -= s * 1.2 * length((instanceMatrix * vec4(1., 0., 0., 0.)).xyz); /* (away from the sun, along the ground) */ vF = smoothstep(70., 100., distance(w.xyz, cameraPosition)); gl_Position = projectionMatrix * viewMatrix * w; }',
      fragmentShader: 'varying float vR, vF, vD; void main(){ float a = pow(1. - clamp(vR, 0., 1.), 1.4) * .55 * vF * vD; if (a < .004) discard; gl_FragColor = vec4(.04, .06, .03, a); }' }), L.length);
    const M = new T.Matrix4(), pa = new T.Vector3(), pb = new T.Vector3(), pc = new T.Vector3(), nn = new T.Vector3(), ux = new T.Vector3(), uz = new T.Vector3(), up0 = new T.Vector3(); L.forEach(([m, r], i) => { pa.setFromMatrixPosition(m); const t = Math.atan2(pa.x, -pa.y), z = pa.z; // (each pool laid on the slope it lies on: a level disc on a hillside sank half into it)
      P(t + 1.5 / R, z, terrain(t + 1.5 / R, z), pb); P(t - 1.5 / R, z, terrain(t - 1.5 / R, z), pc); ux.subVectors(pb, pc); P(t, z + 1.5, terrain(t, z + 1.5), pb); P(t, z - 1.5, terrain(t, z - 1.5), pc); uz.subVectors(pb, pc); nn.crossVectors(uz, ux).normalize(); up0.set(-pa.x, -pa.y, 0).normalize(); if (nn.dot(up0) < 0) nn.negate();
      ux.normalize(); uz.crossVectors(ux, nn).normalize(); P(t, z, terrain(t, z) + 0.2, pa); M.makeBasis(ux.multiplyScalar(r), nn, uz.multiplyScalar(r)).setPosition(pa); im.setMatrixAt(i, M); }); im.frustumCulled = false; im.renderOrder = 1; scene.add(im); }
  for (const k of bushes) inst(k.leaf, k.mat || bushMat, k.list, true, 120);
  for (const k of rocks) inst(k.leaf, k.mat, k.list, true, 230);
  { const NK = 24; for (const k of ledges) { const bk = [...Array(NK)].map(() => []); for (const it of k.list) { const e = it[0].elements; bk[(((floor(Math.atan2(e[12], -e[13]) / TAU * NK) % NK) + NK) % NK)].push(it); }
      bk.forEach(b => { if (!b.length) return; const x = new T.InstancedMesh(k.g, rocks[0].mat, b.length); b.forEach(([m, c], i) => { x.setMatrixAt(i, m); x.setColorAt(i, c); }); x.castShadow = x.receiveShadow = true; scene.add(x); }); } } // (the cliffs shape the far skyline too: never culled by distance)
  if (STY == 1 && KMASS) { // the karst hills of the bamboo reach, sculpted: each hill clad in a few great faceted masses of limestone,
    // each a convex lump some twenty metres across that wraps its stretch of the hill and sinks into the ground at its foot; side by side
    // they meet in creases and steps, so the hill reads as one carved body of stone in big flat planes (the rock of The Witness, w10),
    // with grass on the planes that face the sky; no smooth hill skin between stones, no stones stuck on a bun
    const rk = rng(9091), CS = 15, pts = new Map(), up = new T.Vector3(), Q = new T.Vector3(), nA = new T.Vector3(), nB = new T.Vector3(), F = new T.Vector3(), out = [];
    const hw = (t, z) => terrain(t, z) - waterLevel(t, z);
    for (let t = 4.52 - 0.62; t < 4.52 + 0.62; t += 2.2 / R) for (let z = -HW + 4; z < HW - 4; z += 2.2) { if (biome(t, 'bamboo') < 0.3) continue; const h = hw(t, z); if (h < 6) continue;
      const g = (hw(t + 2 / R, z) - hw(t - 2 / R, z)) / 4, gz = (hw(t, z + 2) - hw(t, z - 2)) / 4; if (Math.hypot(g, gz) < 0.18 && h < 12) continue; // (the hills, not the raised plain)
      const key = floor(t * R / CS) + ',' + floor(z / CS); (pts.get(key) ?? pts.set(key, []).get(key)).push([t, z]); }
    const geos = [];
    for (const [key, list] of pts) { if (list.length < 8) continue; const [ki, kj] = key.split(',').map(Number), cs = [];
      // the cell's own samples and a margin round it, so neighbouring masses overlap and meet in creases, not in gaps
      for (let t = (ki - 0.35) * CS / R; t < (ki + 1.35) * CS / R; t += 3.1 / R) for (let z = (kj - 0.35) * CS; z < (kj + 1.35) * CS; z += 3.1) { if (biome(t, 'bamboo') < 0.25) continue; const h = terrain(t, z), e = hw(t, z); if (e < 2) continue; cs.push([t + (rk() - 0.5) * 1.6 / R, z + (rk() - 0.5) * 1.6, h, e]); }
      if (cs.length < 6) continue; const V = [], own = 3.5 * rk() - 0.8; /* (each mass stands proud of the hill by its own amount: they overlap in steps, not as one smooth hull) */
      for (const [t, z, h, e] of cs) { const lift = e > 4 ? own + 0.5 + 2.2 * rk() : -0.6; V.push(P(t, z, h + lift, new T.Vector3())); } // (proud of the hill by a metre or two, so the planes stand clear of the ground between their corners; the low rim sunk into the soil)
      // fewer corners: every other one dropped at random, so the planes come out big
      const VV = V.filter((_, i) => i % 3 == 0 || rk() < 0.25); if (VV.length < 5) continue;
      let g = new ConvexGeometry(VV); g.deleteAttribute('uv'); g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals();
      const p = g.attributes.position, c = new Float32Array(p.count * 3), tone = rk();
      for (let i = 0; i < p.count; i += 3) { Q.fromBufferAttribute(p, i).add(nA.fromBufferAttribute(p, i + 1)).add(nB.fromBufferAttribute(p, i + 2)).multiplyScalar(1 / 3); up.set(-Q.x, -Q.y, 0).normalize();
        nA.fromBufferAttribute(p, i + 1).sub(F.fromBufferAttribute(p, i)); nB.fromBufferAttribute(p, i + 2).sub(F); F.crossVectors(nA, nB).normalize(); const ny = F.dot(up);
        const grass = ny > 0.72, k = grass ? 0.9 + 0.15 * rk() : (0.8 + 0.24 * sm(-0.3, 0.8, ny)) * (0.88 + 0.22 * tone);
        const col = grass ? [0.12 * k, 0.17 * k, 0.035 * k] : [0.3 * k, 0.272 * k, 0.215 * k]; for (let q = 0; q < 3; q++) c.set(col, (i + q) * 3); }
      g.setAttribute('color', new T.BufferAttribute(c, 3)); geos.push(g); }
    if (geos.length) { const m = new T.Mesh(merge(geos), rocks[0].mat); m.castShadow = m.receiveShadow = true; m.frustumCulled = false; scene.add(m);
      if (typeof location != 'undefined' && location.search.includes('kmassdbg')) console.log('KMASS ' + geos.length + ' masses, ' + m.geometry.attributes.position.count / 3 + ' tris'); } }
  if (KPILE) { // the karst hills of the bamboo reach as The Witness heaps its rock (w10): the whole flank of each hill a pile of big
    // rounded, faceted boulders of many sizes, packed shoulder to shoulder, each bedded along the slope it lies on and half sunk, so
    // nothing of the smooth hill shows between them but dark clefts; warm buff limestone; the level tops left to the trees
    const KG = [1, 2, 3, 4, 5].map(j => facetRock(j + 40, 14 + j % 4).scale(0.55, 0.55, 0.55)), tops = [], tops2 = []; // (split blocks: a few corners each, so big flat planes, hard edges; not the rounded river stones)
    const rk = rng(6161), lists = KG.map(() => []), hw = (t, z) => terrain(t, z) - waterLevel(t, z), SP = 2.7, pA = new T.Vector3(), pB = new T.Vector3(), pC = new T.Vector3(), n = new T.Vector3(), u = new T.Vector3(), qt = new T.Quaternion(), qf = new T.Quaternion(), qy = new T.Quaternion(), sv = new T.Vector3(), AZ_ = new T.Vector3(0, 0, 1), AY_ = new T.Vector3(0, 1, 0), ub = new T.Vector3();
    for (let t = 0; t < TAU; t += SP / R) for (let z = -HW + 3; z < HW - 3; z += SP) { const tt = t + (rk() - 0.5) * SP * 0.8 / R, zz = z + (rk() - 0.5) * SP * 0.8, r1 = rk(), r2 = rk(), r3 = rk(), r4 = rk();
      const KA_ = biome(tt, 'bamboo') > 0.28; const SOFTB = biome(tt, 'marsh') + biome(tt, 'meadow') > 0.25; if (!KA_ && gorgeM(tt) > 0.5) continue; if (KA_ && KTOW_) continue; if (inMH(tt, zz)) continue; /* (the towers and the marsh hill have their own shells) */ /* (no boulders on the soft slopes of the marsh and the meadows) */ const e = hw(tt, zz); if (e < (KA_ ? 2.5 : 3.2)) continue; /* (the gorge keeps its walls of blocks) */
      const h0 = terrain(tt, zz), g = (hw(tt + 1.5 / R, zz) - hw(tt - 1.5 / R, zz)) / 3, gz = (hw(tt, zz + 1.5) - hw(tt, zz - 1.5)) / 3, sl = Math.hypot(g, gz);
      if (abs(zz - pathZ(tt)) < 4.5 || trailDist(tt, zz) < 3.5 || blocked(tt, zz, 1.5)) continue; /* (out of the karst only the steep faces: rock where a cliff is, grass where the slope holds it) */ // (the level tops and the walks stay clear)
      if (KA_ && sl < 0.3 && e > 5 && r1 < 0.55) (r2 < 0.5 ? tops : tops2).push(frame(tt, zz, terrain(tt, zz) - 0.1, r3 * TAU, 1.1 + 1.3 * r4).clone()); /* the karst's tops thick with shrubs, as w10's crests are with trees */
      if (sl < (KA_ ? 0.3 : SOFTB ? 1.15 : 0.74)) continue; /* (on the soft slopes of the marsh and meadows only the true cliffs, by the dam: no boulders strewn on grass) */
      const sc = (KA_ ? 5 + 5.5 * Math.pow(r1, 1.2) : 4 + 5 * Math.pow(r1, 1.3)) * (e < 6 ? 0.8 : 1), i = floor(r2 * KG.length);
      if (KA_ && e > 13 && ((r4 * 7.31) % 1) < 0.45) (((r4 * 3.17) % 1) < 0.5 ? tops : tops2).push(frame(tt, zz, h0 + 0.08 * sc, r3 * TAU, 1.5 + 1.4 * ((r1 * 3.7) % 1)).clone()); /* (and on the boulders of the upper flanks, shrubs in the clefts: the crest goes green, as w10's) */
      P(tt, zz, h0, pA); P(tt + 1.5 / R, zz, terrain(tt + 1.5 / R, zz), pB); P(tt, zz + 1.5, terrain(tt, zz + 1.5), pC); u.set(-pA.x, -pA.y, 0).normalize();
      n.crossVectors(pB.sub(pA), pC.sub(pA)).normalize(); if (n.dot(u) < 0) n.negate(); ub.copy(u).lerp(n, 0.65).normalize(); // (bedded mostly along the slope: a boulder leans on the face, it does not jut out of it)
      qf.setFromAxisAngle(AZ_, tt).multiply(qy.setFromAxisAngle(AY_, r3 * TAU)); qt.setFromUnitVectors(u, ub); qf.premultiply(qt);
      P(tt, zz, h0 - 0.24 * sc, sv); lists[i].push([new T.Matrix4().compose(sv, qf.clone(), new T.Vector3(sc, sc * (1.35 + 0.4 * r4), sc)), r4, biome(tt, 'alpine')]); colliders.push({ t: tt, z: zz, r: sc * 0.5 }); }
    const C_ = new T.Color(); let nb = 0;
    KG.forEach((kg, i) => { const L = lists[i]; if (!L.length) return; nb += L.length; const x = new T.InstancedMesh(kg, rocks[0].mat, L.length); L.forEach(([m, v, al], j) => { const f = 0.9 + 0.2 * v; x.setMatrixAt(j, m); x.setColorAt(j, C_.setRGB(lerp(1.28, 0.62, al) * f, lerp(1.02, 0.66, al) * f, lerp(0.66, 0.74, al) * f)); }); /* (slate in the snowy range) */ x.castShadow = x.receiveShadow = true; scene.add(x); EXROCK.push(...L.map(([m]) => [m, i])); }); for (const k of bushes.filter(b => b.list === bushes[0].list)) inst(k.leaf, k.mat || bushMat, tops, true, 150); { const b = branchTree(27, 'shrub', [0.1, 0.19, 0.035]); b.trunk.scale(0.75, 0.75, 0.75); scaleCards(b.cards, 0.75); inst(b.trunk, styM, tops2, true, 150); inst(b.cards, clumpCardMat(5), tops2, true, 150); } /* (half the crest's shrubs a warm sunlit yellow-green, as w10's, half the deep green) */ // (a warm buff limestone, as w10, against the grey of the river stones)
    if (typeof location != 'undefined' && location.search.includes('kmassdbg')) console.log('KPILE ' + nb + ' boulders'); }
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
    const groves = [], gTZ = [];
    for (let i = 0; i < (LOW ? 6000 : STY == 1 ? 8000 : 26000); i++) {
      const t = r() < 0.82 ? 4.52 + (r() * 2 - 1) * 0.6 : r() * TAU, z = (r() * 2 - 1) * (HW - 3), bB = biome(t, 'bamboo');
      if (grassMask(t, z) < 0.5 || blocked(t, z, 2.6) || abs(z - pathZ(t)) < 2.4 || (z > riverZ(t) - riverW(t) - 2 && z < pathZ(t) + 2.5) || r() < biome(t, 'meadow') + biome(t, 'alpine') + biome(t, 'marsh') * 0.7) continue;
      const [s, sd] = siteDist(t, z), x = R * cos(t), y = R * sin(t);
      if (sd < s.r * 0.6) continue;
      if (!(sd < s.r * 1.5 && r() < 0.5) && fbm(x * 0.03 + 40, y * 0.03, z * 0.03, 2) < 0.16 - 0.3 * bB) continue;
      const gv_ = fbm(x * 0.03 + 40, y * 0.03, z * 0.03, 2) - (0.16 - 0.3 * bB); if (STY == 1 && (slopeDeg(t, z) > 26 || r() < 0.25)) continue; /* (not on rock faces; gaps let light in) */
      gTZ.push([t, z, gv_]); groves.push(frame(t, z, terrain(t, z) - 0.1, r() * TAU, STY == 1 ? (0.45 + 0.75 * sm(0, 0.3, gv_)) * (0.85 + 0.3 * r()) : 0.8 + r() * 0.5).clone()); /* a grove rises from low culms at its edge to tall ones within, not a wall */
    }
    const bLeaf = STY == 1 ? bambooLeafMat() : patch(new T.MeshStandardMaterial({ alphaTest: 0.5, alphaToCoverage: true, vertexColors: true, side: T.DoubleSide, roughness: 0.85 }), { key: 'bamleaf', vert: SWAY('.0022', '2.') });
    if (STY == 1) { const bm = patch(new T.MeshStandardMaterial({ vertexColors: true, flatShading: !SMOOTH, roughness: 0.45, side: T.DoubleSide }), { key: 'lpbamboo', vert: SWAY('.0022', '2.') });
      const kinds_ = [[1, 9], [2, 11], [3, 7]], lists = kinds_.map(() => []); groves.forEach((m, i) => lists[i % 3].push(m)); kinds_.forEach(([sd, nn], i) => { const near = lpBamboo(sd, nn), far = lpBamboo(sd, nn, true); inst(near, bm, lists[i], !LOW, 22, 4); inst(near.userData.leaves, bLeaf, lists[i], true, 22, 4); /* (the canopy casts its shade into the grove) */ inst(near.userData.body, clumpCardMat(6), lists[i], true, 22, 4); inst(far, bm, lists[i], false, -22, 4); inst(far.userData.leaves, bLeaf, lists[i], false, -22, 4); inst(far.userData.body, clumpCardMat(6), lists[i], false, -22, 4); /* (the canopy's soft body, as the broadleaf crowns) */ });
      { // the foot of the grove (w07): young sprigs of bamboo round the clumps, and at the grove's edge a few stones and a dark shrub, so it does not stand in bare turf like a fence
        const SPRIG = /[?&]sprig=1/.test(location.search), r = rng(5151), sp = [bambooSprig(5)], /* (the young sprigs off: card plants in the velvet turf read as plastic) */ spl = sp.map(() => []), rk = rocks.map(() => []), sh = [];
        for (const [t, z, gv] of gTZ) { const edge = gv < 0.1;
          for (let q = 0, nq = SPRIG ? (edge ? 2 + floor(r() * 2) : r() < 0.3 ? 1 : 0) : 0; q < nq; q++) { const a = r() * TAU, d = 1.6 + 2.2 * r(), t2 = t + cos(a) * d / R, z2 = z + sin(a) * d; if (grassMask(t2, z2) < 0.5 || abs(z2 - pathZ(t2)) < 1.9 || blocked(t2, z2, 0.2)) continue; spl[0].push(frame(t2, z2, terrain(t2, z2) - 0.03, r() * TAU, 0.8 + 0.5 * r()).clone()); }
          if (edge && r() < 0.3) { const a = r() * TAU, d = 2.4 + 1.2 * r(); for (let q = 0, nq = 2 + floor(r() * 2); q < nq; q++) { const a2 = a + (q - 1) * 0.45, sc = q ? 0.6 + 0.5 * r() : 1 + 0.6 * r(), t2 = t + cos(a2) * d / R, z2 = z + sin(a2) * d; if (abs(z2 - pathZ(t2)) < 2.2 || blocked(t2, z2, 0.8) || slopeDeg(t2, z2) > 30) continue; rk[floor(r() * 5)].push(frame(t2, z2, terrain(t2, z2) - 0.3 * sc, r() * TAU, sc * 1.3).clone()); colliders.push({ t: t2, z: z2, r: sc * 0.7 }); } } /* (a few stones together, half sunk: never one alone) */
          if (edge && r() < 0.2) { const a = r() * TAU, d = 2.6 + 1.2 * r(), t2 = t + cos(a) * d / R, z2 = z + sin(a) * d; if (grassMask(t2, z2) > 0.5 && abs(z2 - pathZ(t2)) > 2.4 && !blocked(t2, z2, 0.8)) sh.push(frame(t2, z2, terrain(t2, z2) - 0.1, r() * TAU, 0.6 + 0.4 * r()).clone()); } }
        sp.forEach((g, i) => { inst(g, bm, spl[i], false, 50); inst(g.userData.leaves, bLeaf, spl[i], false, 50); }); /* (one kind, one mesh a sector: a few draws) */
        rocks.forEach((k, i) => { inst(k.leaf, k.mat, rk[i], true, 230); EXROCK.push(...rk[i].map(m => [m, i])); });
        for (const k of bushes.filter(b => b.list === bushes[0].list)) inst(k.leaf, k.mat || bushMat, sh, true, 120); } } // full clumps near, a stalk-and-crown version beyond 80 m
    else { inst(cg, culmMat, groves, !LOW, LOW ? 150 : 260); inst(lg, leafB, groves, false, LOW ? 150 : 260); }
  }
  { // fallen logs and stumps
    const logs = [], stumps = [], lg = new T.CylinderGeometry(0.24, 0.3, 5.5, 9, 1), sg = new T.LatheGeometry([[0.62, -0.25], [0.5, -0.05], [0.4, 0.1], [0.35, 0.3], [0.33, 0.52], [0.3, 0.56], [0, 0.6]].map(q => new T.Vector2(q[0], q[1])), 14);
    { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + (0.1 + 0.3 * max(0, 0.3 - y)) * sin(a * 5 + 1) + 0.06 * sin(a * 9); p.setXYZ(i, x * k, y + (y > 0.5 ? 0.04 * sin(a * 3) : 0), z * k); } sg.computeVertexNormals(); }
    lg.rotateZ(PI / 2); lg.translate(0, 0.2, 0); 
    for (const g of [lg, sg]) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 2.5); }
    for (let i = 0; i < (STY == 1 ? 500 : 2600); i++) { // (sty 1: few: the open grass stays clean)
      const t = r() * TAU, z = (r() * 2 - 1) * (HW - 3);
      if (STY == 1 && (biome(t, 'meadow') > 0.2 || noise(R * cos(t) * 0.02, R * sin(t) * 0.02, z * 0.02) < 0.1)) continue; // (only in the woods, never on the open meadow)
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

  // where the stones lie: no grass grows up through them (sty 1), nor the uncut tufts round them on their tops
  const inRock = (() => { if (STY != 1) return () => false; const CS = 3, nx = Math.ceil(TAU * R / CS), nz = Math.ceil(2 * HW / CS) + 2, G_ = new Array(nx * nz), fp = rocks.map(k => { const b = new T.Box3().setFromBufferAttribute(k.leaf.attributes.position); return max(b.max.x - b.min.x, b.max.z - b.min.z) / 2; });
    const put = (m, i) => { const e = m.elements, t = ((Math.atan2(e[12], -e[13]) % TAU) + TAU) % TAU, z = e[14], rr = fp[i] * Math.hypot(e[0], e[1], e[2]) * 0.8, ix = floor(t * R / CS) % nx, iz = floor((z + HW) / CS) + 1; if (iz < 0 || iz >= nz) return; (G_[ix * nz + iz] ??= []).push([t, z, rr]); };
    rocks.forEach((k, i) => k.list.forEach(m => put(m, i))); EXROCK.forEach(([m, i]) => put(m, i));
    return (t, z) => { t = ((t % TAU) + TAU) % TAU; const ix = floor(t * R / CS), iz = floor((z + HW) / CS) + 1; for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { const c = G_[((ix + a + nx) % nx) * nz + iz + b]; if (c) for (const [t2, z2, rr] of c) if (hypot(wrap(t - t2) * R, z - z2) < rr) return true; } return false; }; })();
  // grass in sectors
  const NS = 150, grassMat = patch(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide, alphaToCoverage: true, alphaTest: 0.04 }), {
    key: 'grass', noRim: 1, light: '', vpars: /* (matte from every side: no rim sheen, no view-dependent glow through the blades, which read as a gloss that changed with the angle) */ 'varying float vH_, vT_; attribute float bt;\n', fpars: 'varying float vH_, vT_;\n',
    diffuse: 'if (uPaint > .5) { diffuseColor.rgb *= mix(.8, 1.02, vH_) * (1. + .2 * vG_ * vH_); }' + (STY == 1 ? ' { float b1g_ = vn_(vWp * .22), b2g_ = vn_(vWp * .9 + 5.); vec3 gg_ = mix(vec3(.068, .09, .008), vec3(.084, .104, .01), smoothstep(.4, .6, b1g_ * .85 + b2g_ * .15)); gg_ = mix(gg_, vec3(.058, .084, .012), smoothstep(.6, .7, vn_(vWp * .07 + 21.))); diffuseColor.rgb *= gg_ / vec3(.084, .104, .01); }' : '') /* TURFPATCH: the blades take the same swaths of light and dark as the ground they grow from */ + ' diffuseColor.a *= 1. - .6 * smoothstep(.75, 1., vT_);', // (only the very tips soften: a solid turf with a soft top, not transparent wisps)
    vert: 'vH_ = clamp(position.y / .5, 0., 1.); vT_ = bt;\n' + SWAY('.32', '5.') + `transformed *= 1. - smoothstep(26., 40., distance(cameraPosition, (modelMatrix * vec4(ip_, 1.)).xyz));`,
    frag: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(vNormal);'); },
  });
  const tufts = [tuftGeo(1), tuftGeo(2), tuftGeo(3)], flowers = [tuftGeo(7, 1), tuftGeo(8, 1)], sectors = [], c = new T.Color();
  const fcols = [[1, 1, 1], [1, 0.85, 0.2], [0.75, 0.45, 1], [1, 0.4, 0.45], [0.5, 0.7, 1]];
  const FRINGE = []; if (STY == 1) { const rf = rng(919), add = (t, z, k) => { if (grassMask(t, z) < 0.35 || autumn(t, z) > 0.15 || blocked(t, z, 0.15) || inRock(t, z)) return; const si = floor(((wrap(t) / TAU) % 1 + 1) % 1 * NS) % NS; (FRINGE[si] ??= []).push([t, z, k]); };
    for (const c of colliders) { const cr = c.rr || c.r; if (!(cr > 0.05 && cr < 3.5)) continue; const n = 3 + floor(cr * 7); for (let q = 0; q < n; q++) { const a = rf() * TAU, d = cr * (0.85 + 0.35 * rf()) + 0.08; add(c.t + cos(a) * d / R, c.z + sin(a) * d, 1.7 + 0.9 * rf()); } }
    for (let i = 0; i < 26000; i++) { const t = rf() * TAU, sd = rf() < 0.5 ? -1 : 1, z = pathZ(t) + sd * (1.7 + 0.5 * rf()); if (noise(R * cos(t) * 0.09, R * sin(t) * 0.09, z * 0.09) < 0.12) continue; add(t, z, 1.3 + 0.5 * rf()); } } /* (set back from the path's edge: no blades sticking out into it) */
  for (let s = 0; s < NS; s++) {
    const GB = 6, gb = z => min(GB - 1, max(0, floor((z + HW) / (2 * HW) * GB))), lists = [...Array(GB)].map(() => tufts.map(() => [])), fl = [...Array(GB)].map(() => flowers.map(() => [])), sec = { t: (s + 0.5) / NS * TAU, meshes: [] }; // (each sector in bands across the drum, so only the grass near the walker is drawn)
    const GK = qn_('grassk', STY == 1 ? 0.8 : 1); // grass tufts that take the ground's light (see witnessTuft)
    for (let i = 0; i < (LOW ? 4500 : 17000) * GK; i++) {
      const t = (s + r()) / NS * TAU, z = (r() * 2 - 1) * (HW - 0.5), gm = grassMask(t, z);
      if (gm < 0.25 || r() > gm * 1.2) continue;
      if (STY == 1 && (abs(z - pathZ(t)) < 2.05 || trailDist(t, z) < 1.6 || inRock(t, z))) continue; // (the blades stop short of the path: none lean out over its edge)
      const x = R * cos(t), y = R * sin(t), n = fbm(x * 0.05, y * 0.05, z * 0.05, 2), sc = 0.7 + r() * 0.8 + n * 0.6, b = 0.8 + 0.5 * r() + n * 0.5;
      const mm = frame(t, z, terrain(t, z) - 0.03, r() * TAU, STY == 1 ? (r() < 0.08 ? 1.5 + 0.5 * r() : 0.8 + 0.4 * r()) : max(0.4, sc)).clone(); // (sty 1: an even pile, and here and there a taller tuft) // (sty 1: the grass lies one way over a stretch of ground, turning slowly across the field, as if combed by the wind: order, not a scatter)
      const bF = biome(t, 'meadow');
      const drift = STY == 1 ? sm(0.22, 0.34, noise(x * 0.03 + 9, y * 0.03, z * 0.03)) * (bF * 0.9 + 0.25) * (1 - sm(0.05, 0.15, autumn(t, z))) : 0; // (sty 1: wildflowers in drifts, each drift one colour, white or yellow; none in the autumn wood)
      if (STY == 1 ? r() < 0.4 * drift : r() < 0.008 + 0.02 * bF * sm(-0.15, 0.2, noise(x * 0.035 + 9, y * 0.035, z * 0.035)) && noise(x * 0.07 + 9, y * 0.07, z * 0.07) > 0.05 - bF) { if (STY == 1) { const gc = groundCol(t, z); fl[gb(z)][noise(x * 0.012 + 3, y * 0.012, z * 0.012) > 0 ? 0 : 1].push([mm, gc]); } else { const fc = fcols[floor((noise(x * 0.02, y * 0.02, z * 0.02 + 4) * 0.5 + 0.5 + r() * 0.25) * 5) % 5]; fl[gb(z)][floor(r() * 2)].push([mm, [fc[0] * 0.45, fc[1] * 0.45, fc[2] * 0.45]]); } }
      else { const bMp = biome(t, 'maple'), bA = biome(t, 'alpine'), bMs = biome(t, 'marsh'), bB = biome(t, 'bamboo'); if (r() < 0.2 * bA) continue;
        if (STY >= 1) { const v = 0.92 + 0.14 * r() + 0.1 * n, au = autumn(t, z); if (STY == 1 && au > 0.15) { if (r() < au * 0.6) continue; const a = sm(0.15, 0.5, au); lists[gb(z)][floor(r() * 3)].push([mm, [v * lerp(1, 3.1, a), v * lerp(1, 0.62, a), v * lerp(1, 0.16, a)]]); continue; } /* in the autumn wood the grass turns to a sparse, russet stubble */ const yb = sm(0.66, 0.3, abs(wrap(t - 4.52))) * 0.85, gc = groundCol(t, z), vv = 0.95 + 0.1 * r(); /* the turf takes the ground's own colour where it grows (each reach its own green, see turfTone), barely set off from it: seen at a glance it is the ground */ lists[gb(z)][floor(r() * 3)].push([mm, [vv * gc[0] * (1 + 0.22 * yb), vv * gc[1] * (1 + 0.1 * yb), vv * gc[2] * (1 - 0.38 * yb)]]); continue; } // the ground's own tint: yellow-green in the bamboo reach, orange in the autumn wood
        lists[gb(z)][floor(r() * 3)].push([mm, [b * (1 + 0.5 * max(0, -n)) * (1 + 0.5 * bF + 0.05 * bMp + 0.45 * bMs - 0.25 * bB - 0.2 * bA), b * (1 + 0.1 * bF - 0.05 * bMp + 0.05 * bMs - 0.2 * bB - 0.1 * bA), b * (0.8 - 0.25 * bF - 0.3 * bMs + 0.15 * bA)]]); }
    }
    for (let i = 0, nR = STY == 1 ? 0 : 520 + 2600 * biome(sec.t, 'marsh'); i < nR; i++) { // reeds along the banks, dense beds in the marsh
      const t = (s + r()) / NS * TAU, z = riverZ(t) + (r() < 0.5 ? 1 : -1) * (riverW(t) + (r() * 3.2 - 1.2)), h = terrain(t, z);
      const wl = waterLevel(t, z); if (abs(z) > HW - 1 || h < wl - 0.35 || h > wl + 0.7) continue;
      const k = 0.75 + 0.4 * r(); lists[gb(z)][floor(r() * 3)].push([frame(t, z, h - 0.05, r() * TAU, 2.6 + r() * 1.8).clone(), [k * 0.95, k * 0.9, k * 0.5]]);
    }
    if (STY == 1) { // the uncut grass: taller tufts round what stands in the turf (trunks, stones, posts, lamps) and here and there along
      // the path's edge, where nothing trims it; the open turf between stays a short, even pile
      const near = FRINGE[s] || []; for (const [t, z, k] of near) { const gc = groundCol(t, z); lists[gb(z)][floor(r() * 3)].push([frame(t, z, terrain(t, z) - 0.03, r() * TAU, k).clone(), [gc[0] * 0.95, gc[1] * 0.97, gc[2]]]); } }
    const mk = (g, list, bi) => {
      if (!list.length) return;
      const x = new T.InstancedMesh(g, grassMat, list.length);
      list.forEach(([mm, cc], i) => { x.setMatrixAt(i, mm); x.setColorAt(i, c.setRGB(cc[0], cc[1], cc[2])); });
      x.receiveShadow = true; x.userData.noAO = 1; scene.add(x); sec.meshes.push({ m: x, zc: -HW + (bi + 0.5) * 2 * HW / GB, hz: HW / GB });
    };
    for (let bi = 0; bi < GB; bi++) { lists[bi].forEach((l, i) => mk(tufts[i], l, bi)); fl[bi].forEach((l, i) => mk(flowers[i], l, bi)); }
    sectors.push(sec);
  }
  return Object.assign(cam => {
    const p = cam.position, rr = hypot(p.x, p.y), out = rr > R + 8 || abs(p.z) > HW + 40, ct = Math.atan2(p.x, -p.y);
    let ch = false; for (const n of nearMeshes) { const ad = n.ha ? hypot(max(0, abs(wrap(n.t - ct)) * R - n.ha), max(0, abs(p.z - n.z) - n.hz)) : hypot(abs(wrap(n.t - ct)) * R, max(0, abs(p.z - n.z) - n.hz) * (n.hz < HW)) - 35, v = n.d > 0 ? !out && ad < n.d : out || ad >= -n.d; if (v != n.m.visible) { n.m.visible = v; ch = true; } } /* a detail switch changes what casts shadows: reported to the caller */
    for (const s of sectors) { const da = abs(wrap(s.t - ct)) * R; for (const q of s.meshes) q.m.visible = !out && da < 44 && hypot(max(0, da - 5.5), max(0, abs(p.z - q.zc) - q.hz)) < 41; } /* (the grass has shrunk away by 40 m) */
    return ch;
  }, { sectors, nearMeshes, kinds, bushes, rocks });
}
