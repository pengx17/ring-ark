import * as T from 'three';
import { mix, vec3, vec4 } from 'three/tsl';
import { LOW, U, R, HW, PI, TAU, sin, cos, abs, max, min, hypot, floor, sm, lerp, wrap, noise, fbm, rng, P, frame, patch, TREESPOTS } from './common.js';
import { birchHooks, grassHooks, blobNodes } from './tsl_foliage.js';
import { cliffHooks } from './tsl_props.js';
import { buildCliffs } from './cliffs.js';
import { lpBamboo, branchTree, clumpCardMat, facetRock, cliffBlock, scaleCards, barkPaint } from './trees.js';
import { woodSkin } from './wood.js';
import { ginkgoForm } from './ginkgo.js';
import { KNOLLS, stamp, terrain, grassMask, siteDist, waterLevel, TD, pools, gorgeD, inGorge, rim, chZ, chW, G0, G1, biome, riverZ, riverW, pathZ, falls, fallC, trailDist, autumn, gorgeM, groundCol, raftZ, GINKGO } from './terrain.js';

// grass as in The Witness: a tuft of narrow curved blades whose normals all point straight up, so the grass takes exactly the light
// of the ground it grows from and melts into it; dark at the root, lighter at the tip
function witnessTuft(seed, rich = false) {
  const r = rng(seed * 13 + 5), pos = [], nor = [], col = [], bt = [], n = rich ? 10 : 8;
  const ts = [0, 0.36, 0.72, 1], ws = [1, 0.88, 0.48, 0];
  for (let k = 0; k < n; k++) {
    const outer = (k & 1) === 1;
    const a = (k + 0.15 + 0.7 * r()) / n * TAU;
    const d = outer ? 0.21 + 0.27 * r() : 0.04 + 0.17 * r();
    const ox = cos(a) * d, oz = sin(a) * d;
    const hh = outer ? 0.16 + 0.12 * r() : (rich ? 0.27 : 0.23) + 0.16 * r();
    const w = outer ? 0.024 + 0.013 * r() : 0.018 + 0.010 * r();
    const b = a + (r() - 0.5) * 1.15, fa = b + (r() - 0.5) * 0.55;
    const lean = outer ? 0.50 + 0.42 * r() : 0.34 + 0.36 * r();
    const px = -sin(fa) * w, pz = cos(fa) * w;
    // per-blade painterly value/warmth kicks in above the root so t=0 stays an exact 1.0x ground match
    const bv = outer ? 0.90 + 0.14 * r() : 0.96 + 0.16 * r();
    const bw = (r() - 0.45) * 0.10;
    const tr = bv * (1 + bw), tg = bv * (1 + bw * 0.35), tb = bv * (1 - bw * 1.1);
    const pt = t => [ox + cos(b) * hh * lean * Math.pow(t, 1.65), hh * (t - 0.28 * lean * t * t * t), oz + sin(b) * hh * lean * Math.pow(t, 1.65)];
    const pts = ts.map(pt);
    const pushV = (p, t) => {
      pos.push(p[0], p[1], p[2]); nor.push(0, 1, 0); bt.push(t);
      const u = sm(0, 0.65, t);
      col.push(0.1764 * lerp(1, tr, u), 0.2184 * lerp(1, tg, u), 0.021 * lerp(1, tb, u));
    };
    for (let s = 0; s < 2; s++) {
      const a0 = pts[s], a1 = pts[s + 1], w0 = ws[s], w1 = ws[s + 1];
      const L0 = [a0[0] - px * w0, a0[1], a0[2] - pz * w0], R0 = [a0[0] + px * w0, a0[1], a0[2] + pz * w0];
      const L1 = [a1[0] - px * w1, a1[1], a1[2] - pz * w1], R1 = [a1[0] + px * w1, a1[1], a1[2] + pz * w1];
      pushV(L0, ts[s]); pushV(R0, ts[s]); pushV(R1, ts[s + 1]);
      pushV(L0, ts[s]); pushV(R1, ts[s + 1]); pushV(L1, ts[s + 1]);
    }
    const a2 = pts[2], tp = pts[3], w2 = ws[2];
    const L2 = [a2[0] - px * w2, a2[1], a2[2] - pz * w2], R2 = [a2[0] + px * w2, a2[1], a2[2] + pz * w2];
    pushV(L2, ts[2]); pushV(R2, ts[2]); pushV(tp, 1);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  g.setAttribute('bt', new T.Float32BufferAttribute(bt, 1));
  return g;
}
// a wildflower: a few thin stems of the turf's own colour (the instance colour is the ground's), each with a five-petalled head, white or (seed 8) yellow
function flowerGeo(seed) {
  const r = rng(seed), pos = [], nor = [], col = [];
  for (let k = 0; k < 5; k++) {
    const a = r() * TAU, d = r() * 0.3, ox = cos(a) * d, oz = sin(a) * d, hh = 0.32 + r() * 0.2, w = 0.01, b = r() * TAU, lx = cos(b) * hh * 0.35, lz = sin(b) * hh * 0.35;
    const px = -sin(b) * w, pz = cos(b) * w;
    const bl = [ox - px, 0, oz - pz], br = [ox + px, 0, oz + pz], ml = [ox - px * 0.7 + lx * 0.35, hh * 0.55, oz - pz * 0.7 + lz * 0.35], mr = [ox + px * 0.7 + lx * 0.35, hh * 0.55, oz + pz * 0.7 + lz * 0.35], tp = [ox + lx, hh, oz + lz];
    const tris = [bl, br, mr, bl, mr, ml, ml, mr, tp], cs = [0, 0, 0.55, 0, 0.55, 0.55, 0.55, 0.55, 1];
    tris.forEach((p, i) => { pos.push(...p); nor.push(lx * 0.6, 1, lz * 0.6); const q = cs[i]; col.push(0.1764 * (1.0 + 0.08 * q), 0.2184 * (1.0 + 0.08 * q), 0.021 * (1.0 + 0.08 * q)); });
    const s = 0.035;
    for (let m = 0; m < 5; m++) {
      const a0 = m / 5 * TAU, a1 = (m + 1) / 5 * TAU;
      pos.push(tp[0], tp[1] + 0.01, tp[2], tp[0] + cos(a0) * s, tp[1], tp[2] + sin(a0) * s, tp[0] + cos(a1) * s, tp[1], tp[2] + sin(a1) * s);
      for (let q = 0; q < 3; q++) { nor.push(0, 1, 0); col.push(...(seed == 8 ? [1.0, 0.78, 0.2] : [1.0, 0.99, 0.94])); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}

export function buildVeg(scene, tex, colliders, blocked, initTh = 4.02) {
  const EXROCK = [], HEAP = [], LEANS = []; // (EXROCK: stones placed after the rocks were instanced: see inRock)
  // the marsh hill by the pump station: a wooded hill whose end toward the dam was quarried away (its sheer cut faces dressed as the towers'
  // walls, its slopes clothed in a wood); see the forest below and inMH (no strewn boulders, ledges or coarse facets on it)
  const MHILL = { t: 3.013, z: -60 }, inMH = (t, z) => !inGorge(t) && hypot(wrap(t - MHILL.t) * R, (z - MHILL.z) * 0.9) < 62;
  { const b0 = blocked; blocked = (t, z, r) => b0(t, z, r) || trailDist(t, z) < r + 1.4; } // nothing grows or lies on the mountain trails
  const r = rng(42);
  const styM = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), { key: 'sty', sway: [0.0011, 4], ...birchHooks() });
  const Gs = [[0.15, 0.26, 0.07], [0.12, 0.23, 0.08], [0.18, 0.28, 0.07], [0.11, 0.21, 0.09]]; // sage and olive greens, as the olive groves of The Witness, a shade darker and greyer than the grass
  // broadleaf woods of many forms (see branchTree): each stand's species picks one of these, and no two trees of a form are alike
  const BF = ['camphor', 'round', 'multi', 'young', 'young', 'lean', 'camphor', 'round'], bt = (sd, f, tn) => { const g = branchTree(sd, f, tn), l = LOW ? null : branchTree(sd, f, tn, true); return { ...g, loCards: l?.cards, trunkLo: l?.trunk, form: f, rawForm: f, tint: tn, seed: sd, list: [] }; }, nP = 6;
  const kinds = [...[1, 2, 3, 4].map(sd => bt(sd + 60, 'pine', [0.045 + 0.006 * (sd % 2), 0.165 - 0.01 * (sd % 3), 0.095])), bt(5, 'cloud', [0.07, 0.2, 0.12]), bt(6, 'cloud', [0.06, 0.18, 0.13]), ...BF.map((f, i) => bt(11 + i * 3, f, Gs[i % 4].map((v, j) => v * (i > 3 ? [0.92, 1.04, 1.12][j] : 1)))), bt(15, 'autumn', [0.86, 0.2, 0.015]), bt(16, 'maple', [0.68, 0.07, 0.02]), bt(17, 'autumn', [0.88, 0.34, 0.015]), ...[[51, 'wideaut', [0.55, 0.035, 0.02], 0], [53, 'maple', [0.5, 0.03, 0.03], 0], [55, 'tallaut', [0.72, 0.11, 0.012], 1], [57, 'round', [0.78, 0.14, 0.012], 1], [59, 'wideaut', [0.9, 0.27, 0.012], 2], [61, 'tallaut', [0.92, 0.46, 0.03], 3], [63, 'multi', [0.9, 0.52, 0.05], 3], [65, 'young', [0.94, 0.58, 0.06], 3]].map(([sd, f, tn, h]) => ({ ...bt(sd, f, tn), form: 'aut', hue: h })), /* (the maple reach: crimson, scarlet, orange and gold, tall, low and slender; hue: which stand) */ bt(19, 'old', [0.06, 0.25, 0.07]), bt(31, 'topiary', [0.06, 0.2, 0.05]), bt(33, 'topiary', [0.05, 0.18, 0.06]), bt(41, 'shrub', [0.035, 0.12, 0.06]), bt(43, 'shrub', [0.045, 0.13, 0.05]), bt(45, 'bloom', [0.42, 0.17, 0.22]), bt(47, 'bloom', [0.4, 0.38, 0.32])];
  // boulders cut into a few big flat planes, grey stone
  const styF = patch(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }), { key: 'styF' }), rocks = [1, 2, 3, 4, 5].map(sd => ({ leaf: facetRock(sd).scale(0.55, 0.55, 0.55), mat: styF, list: [] }));
  // shrubs: a few leafy masses on short stems, in the crowns' painted clumps, a deep blue-green, darker than the grass and the sage trees (The Witness darkens its bushes so the paths read)
  const shrub = (sd, tn, sx, sy = sx, sz = sx) => { const b = branchTree(sd, 'shrub', tn); b.trunk.scale(sx, sy, sz); scaleCards(b.cards, sx, sy, sz); return b; };
  const shrubs = [[21, [0.035, 0.12, 0.06]], [23, [0.04, 0.13, 0.05]], [24, [0.05, 0.14, 0.05]], [22, [0.03, 0.11, 0.065]], [25, [0.06, 0.13, 0.04]]].map(([sd, tn]) => shrub(sd, tn, 0.75)), bushes = shrubs.map(b => ({ leaf: b.trunk, mat: styM, list: [] }));
  shrubs.forEach((b, i) => bushes.push({ leaf: b.cards, mat: clumpCardMat(5), list: bushes[i].list }));
  // the autumn wood's floor: low rounded shrubs of small leaves, drawn like the crowns (long flat fern strips read as orange wedges)
  for (const [sd, tn] of [[26, [0.74, 0.18, 0.012]], [27, [0.6, 0.07, 0.015]], [28, [0.82, 0.36, 0.02]]]) { const b = shrub(sd, tn, 0.8, 0.75, 0.8), l = []; bushes.push({ leaf: b.trunk, mat: styM, list: l, fern: 1 }, { leaf: b.cards, mat: clumpCardMat(5), list: l, fern: 2 }); }
  const slopeDeg = (t, z, d = 1.5) => Math.atan(Math.hypot((terrain(t + d / R, z) - terrain(t - d / R, z)) / (2 * d), (terrain(t, z + d) - terrain(t, z - d)) / (2 * d))) * 57.3;
  const inFall = (t, z) => z < riverZ(t) && falls.some((f, i) => abs(wrap(t - f.t) * R - fallC(f, z)) < 6);
  const stp = (t, z, d = 1.2) => abs(terrain(t + d / R, z) - terrain(t - d / R, z)) + abs(terrain(t, z + d) - terrain(t, z - d));
  // seat a rock: lowest ground under its footprint, then bury a little, so no edge ever hangs in the air
  const seat = (t, z, sc) => { let g = terrain(t, z); for (let k = 0; k < 6; k++) { const a = k / 6 * TAU; g = min(g, terrain(t + cos(a) * sc * 0.8 / R, z + sin(a) * sc * 0.8)); } return g - 0.1 * sc; };
  const TILT = new T.Matrix4(), EUL = new T.Euler(), STR = new T.Matrix4();
  const placed = [], TYPEG = new Map();
  const PC = 8, PN = floor(TAU * R / PC), PS = TAU * R / PN, PZ = Math.ceil(2 * HW / PC) + 2, PGRID = Array.from({ length: PN * PZ }, () => []);
  const pCell = (t, z) => [floor((((t % TAU) + TAU) % TAU) * R / PS) % PN, max(0, min(PZ - 1, floor((z + HW) / PC) + 1))];
  const addPlaced = (t, z) => { const p = [t, z]; placed.push(p); const [ix, iz] = pCell(t, z); PGRID[ix * PZ + iz].push(p); };
  // the way from a new tree to its nearest neighbour already planted, turned about: a tree leans away from the one beside it, so two trunks never meet in a Λ or cross in an X
  const awayA = (t, z) => {
    const [ix, iz] = pCell(t, z); let bd = 7, ba = null;
    for (let di = -1; di <= 1; di++) { const gx = ((ix + di + PN) % PN) * PZ;
      for (let dj = -1; dj <= 1; dj++) { const jz = iz + dj; if (jz < 0 || jz >= PZ) continue;
        for (const p of PGRID[gx + jz]) { const du = wrap(t - p[0]) * R, dz = z - p[1], d = hypot(du, dz); if (d > 0.01 && d < bd) { bd = d; ba = Math.atan2(dz, du); } } } }
    return ba == null ? null : ba + (r() - 0.5) * 0.8;
  };
  const ok = (t, z, minD) => {
    const [ix, iz] = pCell(t, z), cr = Math.ceil(minD / PC);
    for (let di = -cr; di <= cr; di++) { const gx = ((ix + di + PN) % PN) * PZ;
      for (let dj = -cr; dj <= cr; dj++) { const jz = iz + dj; if (jz < 0 || jz >= PZ) continue;
        for (const p of PGRID[gx + jz]) if (abs(wrap(t - p[0])) * R < minD && abs(z - p[1]) < minD && hypot(wrap(t - p[0]) * R, z - p[1]) < minD) return false; } }
    return true;
  };
  let tries = 0;
  while (placed.length < (LOW ? 3000 : 9000) && tries++ < 600000) {
    const t = r() * TAU, z = (r() * 2 - 1) * (HW - 1.5);
    if (grassMask(t, z) < 0.3 || blocked(t, z, 4.2)) continue; if (trailDist(t, z) < 3.5) continue;
    if (biome(t, 'bamboo') > 0.2 && fbm(R * cos(t) * 0.03 + 40, R * sin(t) * 0.03, z * 0.03, 2) > 0.1 - 0.3 * biome(t, 'bamboo')) continue; // bamboo groves are pure stands: no broadleaf trees inside them
    const [s, sd] = siteDist(t, z); if (sd < s.r * (s.k == 'v' ? 1.0 : 1.05)) continue;
    if (abs(z - pathZ(t)) < 6.5) continue; // keep a clear corridor so branches never hang in the walker's face
    if (abs(z) > HW - 7 && r() < 0.85) continue; // not a row of trees along the glass end wall
    const x = R * cos(t), y = R * sin(t), f = fbm(x * 0.022 + 11, y * 0.022, z * 0.022, 3), h = terrain(t, z);
    const bB = biome(t, 'bamboo'), bMp = biome(t, 'maple'), bA = biome(t, 'alpine'), bMs = biome(t, 'marsh'), bF = biome(t, 'meadow');
    if (abs(wrap(t - falls[0].t) * R - fallC(falls[0], z)) < 15 && z > pools()[0].z - 8 && z < riverZ(t) || inGorge(t) && (gorgeD(t, z) < 9 || z > -82 && z < 52)) continue; // (the stair of bowls, the rapids, the cradle's way)
    if (hypot(wrap(t - GINKGO.t) * R, z - GINKGO.z) < 30) continue; // (nothing else grows on the ginkgo's island but grass and a few bushes)
    const aut = autumn(t, z), dens0 = (1 - 0.45 * bA * sm(30, 8, abs(z - pathZ(t)))) * max(0.012 + 0.06 * bMp, 0.85 * sm(-0.05, 0.22, f)) * sm(3, 9, abs(z - pathZ(t))) * (1 - 0.55 * bB) * (1 - 0.93 * bMs) * (1 - bF * sm(-HW + 2, -HW + 10, z));
    const dens = max(dens0, (0.16 + 0.5 * sm(-0.12, 0.18, fbm(x * 0.022 + 210, y * 0.022, z * 0.03, 2))) * sm(0.4, 0.8, aut)); // (thick stands and open glades by turns)
    // the strip between the path and the river is kept open (a few specimen trees only), so the walk always looks out over the water to the far bank
    { const rz_ = riverZ(t), pz_ = pathZ(t); const au_ = autumn(t, z) > 0.4; if (abs(z - rz_) < riverW(t) + (au_ ? 1.5 : 6) && r() > 0.03) continue; if (z > rz_ && z < pz_ + 3 && r() > 0.05) continue; if (!au_ && z < rz_ && z > rz_ - riverW(t) - 9 && r() > 0.45) continue; }
    if (r() > dens) continue;
    // forests are zoned, not mixed: conifers hold the alpine reach and the high slopes, broadleaf the valleys; the line between them wanders but each stand is pure
    // which tree grows where follows the ground: conifers on high, steep and rocky ground and in the alpine reach; broadleaf in the valleys
    const hw = h - waterLevel(t, z), sl = slopeDeg(t, z), dW = abs(z - riverZ(t)) - riverW(t);
    const pine = aut < 0.4 && (bA * 1.4 + sm(7, 14, hw) + sm(20, 30, sl) + 0.35 * fbm(x * 0.012 + 40, y * 0.012, z * 0.012, 2) + 0.08 * (r() - 0.5) > 0.75);
    const cliffPine = pine && sl > 30; // on crags and ledges only the cloud pine holds on (up to 42°: no big tree stands on a cliff)
    // stands, not confetti: age (tree size) and species follow slow noise, so neighbours are alike and the canopy reads as patches;
    // small glades open inside the woods, the trees at a wood's edge are younger, and now and then an old giant stands above the rest
    const age = 0.5 + 0.5 * fbm(x * 0.03 + 71, y * 0.03, z * 0.03, 2), edge = sm(-0.05, 0.35, f), giant = r() < 0.05;
    const scS = (pine ? 0.8 : 0.85) * (0.75 + 0.55 * age) * lerp(0.72, 1, edge) * (0.92 + 0.16 * r()) * (giant ? 1.5 : 1) * (aut > 0.25 ? 0.62 + 0.75 * Math.pow(r(), 1.4) : 1); // (the maple reach: saplings among full-grown trees)
    if (!pine && fbm(x * 0.06 + 300, y * 0.06, z * 0.06, 2) > 0.32) continue;
    if (!ok(t, z, pine ? 3.4 * scS : (aut > 0.25 ? 4.6 : 4.2) * scS)) continue; /* (4.2: crowns touch, limbs do not cross) */ /* (the autumn wood a little more open: no fence of trunks) */
    if (sl > (cliffPine ? 41 : 38) || h < waterLevel(t, z) + 0.4 || inFall(t, z)) continue;
    { const gk = floor(wrap(t) * R / 4) + ':' + floor(z / 4); let clash = false; for (let di = -1; di <= 1 && !clash; di++) for (let dj = -1; dj <= 1 && !clash; dj++) { const c = TYPEG.get((floor(wrap(t) * R / 4) + di) + ':' + (floor(z / 4) + dj)); if (c) for (const [tt, zz, pp] of c) if (pp != pine && hypot(wrap(t - tt) * R, z - zz) < 4) { clash = true; break; } } if (clash) continue; if (!TYPEG.has(gk)) TYPEG.set(gk, []); TYPEG.get(gk).push([t, z, pine]); } /* stands are pure: no conifer within 4 m of a broadleaf */
    if (aut > 0.4 && hw > 5 && r() < 0.42) continue; // (up the hill the maples stand wider apart)
    if (hw > 10 && sl < 16 && r() < (pine ? 0.55 : aut > 0.4 ? 0.25 : 0.8)) continue; // high flats stay mostly open: places to stand and look out
    if (h - waterLevel(t, z) > 6) { // on the hills trees grow only in a few compact groves on the lower slopes, never on tops or shelves' edges
      if (fbm(x * 0.03 + 123, y * 0.03, z * 0.03, 2) < (pine ? -0.05 : aut > 0.4 ? -0.28 : 0.12) || hw > (pine ? 26 : aut > 0.4 ? 30 : 16) || (!cliffPine && sl > (aut > 0.4 ? 36 : 30))) continue; // (the maple wood climbs its hill)
      if (!pine && aut < 0.4) { let top = true; for (let q = 0; q < 6; q++) { const a = q / 6 * TAU; if (terrain(t + cos(a) * 6 / R, z + sin(a) * 6) > h + 0.8) { top = false; break; } } if (top) continue; } }
    if (bA > 0.4 && hw > 17) continue; // tree line: the snowy tops stay bare // soil does not hold a big tree on a cliff, and trees do not stand in water
    if (pine && r() < 0.35) continue;
    addPlaced(t, z);
    const spN = Math.min(0.999, Math.max(0, 0.5 + 0.9 * fbm(x * 0.025 + 500, y * 0.025, z * 0.025, 2) + 0.12 * (r() - 0.5)));
    let k; { // the species and form follow the ground; neighbours alike (slow noise picks among the variants)
      const by = f => kinds.filter(q => q.form == f), pickF = f => { const a = by(f); return a.length ? a[floor(spN * a.length) % a.length] : null; };
      let f = 'round';
      const gv = fbm(x * 0.018 + 900, y * 0.018, z * 0.018, 2); // a grove: one kind of tree over tens of metres, its own colour (the maple reach is orange; a red maple only here and there)
      if (aut > 0.25) f = 'aut'; // (a stand of one colour over some tens of metres, running into the next, and within it trees of several shapes)
      else if (pine) f = cliffPine || (sl > 22 && r() < 0.5) ? 'cloud' : 'pine';
      else if (s.k == 'v' && sd < s.r * 2.3 && gv > 0.15) f = 'topiary'; // by the villages, some trees are clipped into pads
      else if (dW > -1 && dW < 7 && hw < 3 && Math.abs(Math.sin(t * 9133.1 + z * 71.7) * 43758.5) % 1 < 0.3 && !LEANS.some(p => hypot(wrap(t - p[0]) * R, z - p[1]) < 10) && LEANS.push([t, z])) f = 'lean'; // by the water, here and there a trunk leans out over it (never two side by side: a row of them read as felled posts)
      else if (dW > -1 && dW < 7 && hw < 3) f = gv > 0 ? 'camphor' : 'round';
      else if (edge < 0.25 && gv > 0.1) f = 'young'; // the wood's edge: young trees, where the grove is of birch
      else if (bF > 0.3 && abs(z - pathZ(t)) < 14) f = 'young'; // birches along paths and field edges
      else if (sl < 10 && hw < 6) f = gv > 0 ? 'camphor' : 'round'; // broad crowns on the valley floor
      else f = gv > 0 ? 'multi' : 'round'; // on the slopes, a grove of one or the other
      if (f == 'aut') { const c = min(3.99, max(0, 1.75 + 5.2 * fbm(x * 0.011 + 333, y * 0.011, z * 0.016, 2) + 0.03 * (hw - 6) + 0.5 * (r() - 0.5))), hue = floor(c), a = kinds.filter(q => q.hue === hue || (q.hue == null && (hue == 2 ? q.form == 'autumn' : hue == 0 ? q.form == 'maple' : 0))); k = a[floor(r() * a.length)]; }
      else k = pickF(f) || pickF('round'); }
    // trees lean a little, each its own way, more on slopes; the ground beneath is shaded litter
    { const lean = 0.015 + 0.035 * r() + 0.01 * min(3, stp(t, z)), /* (near upright, so neighbouring trunks never cross in an X) */ aw_ = awayA(t, z), yaw = k.form == 'lean' && k.leanA != null ? k.leanA - (riverZ(t) > z ? PI / 2 : -PI / 2) + (r() - 0.5) * 0.6 : aw_ != null && k.leanA != null ? k.leanA - aw_ + (r() - 0.5) * 0.6 : r() * TAU, /* (the lean the trunk is modelled with turned away from the neighbour too: no Λ) */ la = aw_ != null ? aw_ + yaw - PI / 2 : r() * TAU; /* (the tilt is applied in the tree's own turned frame: the world bearing away from the neighbour, carried into it) */ /* a leaning tree leans out over the water */ k.list.push(frame(t, z, h - 0.1, yaw, scS).multiply(TILT.makeRotationFromEuler(EUL.set(lean * cos(la), 0, lean * sin(la)))).multiply(STR.makeScale(0.86 + 0.28 * r(), 0.86 + 0.3 * r(), 0.86 + 0.28 * r())).clone()); } // and each is stretched its own way
    stamp(t, z, (pine ? 2.2 : 3.4) * scS, 0, pine ? 0.4 : 0.5); /* (no disc of bare earth round each trunk, only the shade it casts on the sky light) */
    colliders.push({ t, z, r: k.rad * scS + 0.1 });
  }
  { // a lone old tree on a rise in the meadow, seen from far off
    let b = null; for (let t = 1.2; t < 1.66; t += 0.005) for (let z = pathZ(t) + 16; z < HW - 24; z += 2.5) { const h = terrain(t, z); if (slopeDeg(t, z) > 14 || blocked(t, z, 12) || !ok(t, z, 9)) continue; if (!b || h > b.h) b = { t, z, h }; }
    if (b) { const k = kinds.find(q => q.form == 'old'), S = 2.1; k.list.push(frame(b.t, b.z, b.h - 0.2, 0.7, S).clone()); colliders.push({ t: b.t, z: b.z, r: k.rad * S + 0.2 }); stamp(b.t, b.z, 9, 0.5, 0.35); } }
  const atTemple = (t, z) => abs(wrap(t - 3.74)) < 0.075 && z > -22 && z < 6; // (the bare rock the hanging temple stands against)
  const walls = t => { const b = wrap(t - TD); return inGorge(t) || (b > -0.36 && b < 0.12) || gorgeM(t) > 0.5 || (b > 0.008 && b < 0.07); }; // (the gorge, and the river's last reach before the pump station: deep between rock)
  { // the gorge's tableland: pines in groves on its grass, a few birches, standing back from the edges
    const rg = rng(4242), got = [], bk = kinds.filter(q => q.form == 'round' || q.form == 'multi'), pk = kinds.filter(q => q.form == 'pine'), yk = kinds.filter(q => q.form == 'young'), ck = kinds.filter(q => q.form == 'cloud'); for (let i = 0; i < 6000 && got.length < 300; i++) { const t = 2.24 + 0.68 * rg(), z = -72 + 122 * rg(), h = terrain(t, z), hw = h - waterLevel(t, z), lowB = hw < 20; if (hw < 2.2 || hw > 2.2 && rim(t, z) < 1 || slopeDeg(t, z) > 24 || blocked(t, z, 3) || abs(z - pathZ(t)) < 6 || got.some(p => hypot(wrap(t - p[0]) * R, z - p[1]) < 4)) continue; const gv = fbm(R * cos(t) * 0.03 + 5, R * sin(t) * 0.03, z * 0.03, 2); if (gv < (lowB ? -0.05 : 0.06) && rg() > 0.06) continue; got.push([t, z]); const ls = lowB ? (rg() < 0.75 ? bk : yk) : gv > 0.22 ? yk : rg() < 0.12 ? ck : pk, k = ls[floor(rg() * ls.length)], sc = 0.62 + 0.4 * rg(); k.list.push(frame(t, z, h - 0.1, rg() * TAU, sc).clone()); colliders.push({ t, z, r: k.rad * sc + 0.1 }); } }
  const cliffMat = patch(new T.MeshStandardMaterial({ roughness: 0.95, vertexColors: true }), cliffHooks());
  const cliffLedges = buildCliffs(scene, cliffMat);
  const ledges = [1, 2, 3, 4].map(sd => ({ g: cliffBlock(sd), list: [] }));
  { // the gorge's walls: on steep ground, courses of tall blocks set level into the face, each standing a little proud of the slope
    // below it and sunk into the slope above (never a slab overhanging the air), side by side along the contours, so a cliff reads as
    // stepped beds of rock with a broken outline, as the Witness builds its cliffs from stone pieces; tinted to the bed they sit in
    let rr = rng(777); const D_ = 1.5, STEP = 3.1, NU = floor(TAU * R / STEP), Cw = new T.Color();
    const grad = (t, z) => { const gu = (terrain(t + D_ / R, z) - terrain(t - D_ / R, z)) / (2 * D_), gz = (terrain(t, z + D_) - terrain(t, z - D_)) / (2 * D_); return [gu, gz, hypot(gu, gz)]; }, TL = new T.Matrix4();
    for (let iu = 0; iu < NU; iu++) for (let z0 = -HW + 3; z0 < HW - 3; z0 += STEP) { rr = rng(777 + iu * 131 + Math.round((z0 + HW) / STEP) * 7919); /* (each place its own random stream: a change to one rule no longer reshuffles every block after it) */
      let t = 0, z = 0, g = [0, 0, 0]; for (let q = 0; q < 4; q++) { const tq = (iu + rr()) / NU * TAU, zq = z0 + rr() * STEP, gq = grad(tq, zq); if (gq[2] > g[2]) { t = tq; z = zq; g = gq; } } // the steepest of a few tries: a sheer wall has little ground to land on
      if (inGorge(t) || abs(z - riverZ(t)) - riverW(t) > 31 || rr() > 0.8 || atTemple(t, z)) continue; /* (the walls of the gorge only: the mountain above them is great split boulders, as elsewhere) */ if ((inMH(t, z) && !(g[2] > 1.1 && abs(z - riverZ(t)) < riverW(t) + 44)) || biome(t, 'bamboo') > 0.25 || !walls(t)) continue; // (the karst and the other cliffs out of the gorge are heaped boulders, below)
      const [gu, gz, tn] = g; if (tn < (inGorge(t) ? 2.2 : 0.62)) continue; /* (in the gorge its walls are rock all over, gentler ones too) */ const sl = Math.atan(tn) * 57.3, h = terrain(t, z); // (40°)
      const gentle = tn < 1.15; if (gentle && rr() > 0.2 || tn < 1.7 && rr() > 0.6) continue; /* (gentler slopes: a few great outcrops, not a litter of slabs) */
      if (h < waterLevel(t, z) + 1.2 || blocked(t, z, gentle ? 4 : 0.8) || /* (the big blocks stay off the gentle banks by the water: no lone slab in the grass at the shore) */ trailDist(t, z) < 3.5 || abs(z - pathZ(t)) < 4 || (sl < 52 && noise(t * R * 0.05, h * 0.3, z * 0.05) < -0.12)) continue; /* gentler rock: in beds along the contours, not strewn evenly */
      const du = -gu / tn, dz = -gz / tn; let foot = h; for (let d = 1; d <= 14; d += 1) { const hh = terrain(t + du * d / R, z + dz * d); if (hh > foot - 0.35 * 1) { break; } foot = hh; } // down the face to where it eases: a sheer wall is faced from its foot to its top
      // a low face is one block from its foot to its top; a tall one is built up in courses, each block six to ten metres, standing where the face has come down to it
      const T_ = min(tn, 3.4), v0 = 0.92 + 0.14 * rr(), gk = 1 - 0.18 * gorgeM(t); let topY = min(h + 0.75 * 1.9 * T_ - 0.15 + (rr() - 0.4) * 1.2, terrain(t - du * 2.6 / R, z - dz * 2.6) + 0.7), dd = 0; // (never a parapet standing over the ground behind it)
      for (let c = 0; c < 7; c++) { const bk = gentle ? 2.3 : 1, D = (1.6 + 1.3 * rr()) * bk, W = (5.6 + 6 * rr()) * (gentle ? 1.6 : 1), /* (long beds, overlapping into continuous ledges) */ full = tn > 1.6 ? topY - foot + 0.6 : 0, H = c == 0 && full < 10 ? max(D * T_ * 1.25 + 2.2 + rr(), full) : min(full, 7 + 6 * rr()); if (H < 2) break;
        if (c) while (dd < 14 && terrain(t + du * dd / R, z + dz * dd) > topY - 0.35 * H) dd += 0.25;
        const tc = t + du * (dd - D / 4) / R, zc = z + dz * (dd - D / 4); if (abs(zc - pathZ(tc)) > 3.4 + D / 2 && !(inGorge(t) && gorgeD(tc, zc) < 0.9 + D * 0.5)) {
          const M = frame(tc, zc, topY - H / 2, Math.atan2(du, dz) + (rr() - 0.5) * 0.35).clone().multiply(TL.makeRotationX((rr() - 0.3) * 0.22)).multiply(new T.Matrix4().makeScale(W / 2, H / 2, D / 2)); // each block a little askew: no level row of tops
          const hb = Math.abs(Math.sin(floor((topY - 2) / 3.2 + noise(t * 9, z * 0.05, 1)) * 12.9898) * 43758.5) % 1;
          Cw.setRGB(...(hb < 0.4 ? [0.72, 0.66, 0.56] : hb < 0.75 ? [0.76, 0.66, 0.52] : [0.8, 0.75, 0.64]).map(x => x * v0 * gk * 0.6)); /* the same warm grey as the rock of the slope they are set in (lighter blocks read as a pile of boxes) */ /* warm greys and ochres, as the rock of The Witness */
          ledges[floor(rr() * ledges.length)].list.push([M, Cw.clone()]); }
        if (full < 10) break; topY -= H * (0.72 + 0.2 * rr()); if (topY - foot < 1.5) break; } } }
  { // on the cliffs' ledges: shrubs spilling over, a few small pines
    const rl = rng(6161), b0 = bushes.filter(b => b.list === bushes[0].list), pk = kinds.filter(q => q.form == 'cloud' || q.form == 'young'); for (const [t, z, y, ti, ox, oz] of cliffLedges) { const v = rl(), w = rl(); if (fbm(t * R * 0.05, z * 0.05, y * 0.1, 2) < -0.05 && v > 0.1 || y < waterLevel(t, z) + 2.5 || blocked(t, z, 1.6)) continue; const tt = t - ox * 0.7 / R, zz = z - oz * 0.7;
      if (v < 0.34) for (const k of b0) k.list.push(frame(tt, zz, y - 0.4, w * TAU, 0.45 + 0.4 * rl()).clone()); else if (v < 0.4 && ti < 4) pk[floor(w * pk.length)].list.push(frame(tt, zz, y - 0.1, w * 40 % TAU, 0.2 + 0.14 * rl()).clone()); } }
  { // the slots: boulders shouldered out from the walls at every rapid, the middle left open for the raft
    const rs = rng(5150), span = (G1 - 0.02 - G0) / 8; for (let i = 0; i < 2; i++) for (let k = 0; k < 8; k++) for (let q = 0; q < 4; q++) { const t = G0 + (k + 0.28 + 0.5 * rs()) * span, sd = q % 2 ? 1 : -1, hw = chW(i, t), sc = 0.9 + 1.1 * rs(), z = chZ[i](t) + sd * (hw - 0.5 - 0.5 * rs() * sc), g = gorgeD(t, z); if (t < G0 + 0.06 || g < -2.2 || [0, 1].some(j => abs(z - chZ[j](t)) < 3 + sc)) continue; rocks[floor(rs() * 5)].list.push(frame(t, z, waterLevel(t, z) - 0.25 * sc, rs() * TAU, sc * 1.5).clone()); } }
  { // the two ends of the gorge: fallen rock about the cliffs' feet, and reefs standing in the water of the mouths, well off the rafts' ways
    const rs = rng(8128), got = []; for (let i = 0; i < 9000 && got.length < 230; i++) { const lakeEnd = rs() < 0.6, t = lakeEnd ? 2.68 + 0.27 * rs() : 2.2 + 0.2 * rs(), z = -66 + 116 * rs(), f = rim(t, z), h = terrain(t, z), wl = waterLevel(t, z); if (f > -0.6 || f < -7 || h < wl - 3.2 || [0, 1].some(j => abs(z - chZ[j](t)) < 6) || abs(z - pathZ(t)) < 5 || blocked(t, z, 2)) continue; const sc = 0.9 + 2.4 * rs() * rs() * sm(-7, -1, f), g = got.some(p => hypot(wrap(t - p[0]) * R, z - p[1]) < 1.2 + sc * 0.9); if (g) continue; got.push([t, z]); rocks[floor(rs() * 5)].list.push(frame(t, z, max(h, wl - 0.8) - 0.4 * sc, rs() * TAU, sc * 1.5).clone()); if (sc > 1) colliders.push({ t, z, r: sc }); }
    for (const [t, z, sc] of [[2.905, -2, 4.2], [2.915, 2.5, 2.6], [2.893, -5, 2.2], [2.94, -46, 3.4], [2.93, -43, 2], [2.925, 41, 3], [2.94, 37, 1.8], [2.955, 0, 1.5]]) rocks[floor(rs() * 5)].list.push(frame(t, z, max(terrain(t, z), waterLevel(t, z) - 1.2) - 0.1 * sc, rs() * TAU, sc * 1.5).clone()); }
  { // the stair of bowls: great stones against its flanks, bushes between; and boulders standing in the main river's rapids
    const rb = rng(771), f = falls[0]; for (const p of pools()) for (let q = 0; q < 3; q++) { const z = p.z + (rb() - 0.5) * 4, x = fallC(f, z) + (q == 2 ? -p.sd : p.sd) * (11 + 2.5 * rb()), t = f.t + x / R, sc = 0.9 + 1.7 * rb() * rb(); rocks[floor(rb() * 5)].list.push(frame(t, z, terrain(t, z) - 0.35 * sc, rb() * TAU, sc).clone());
      if (rb() < 0.5) { const z2 = p.z + (rb() - 0.5) * 4, t2 = f.t + (fallC(f, z2) + p.sd * (15 + 3 * rb())) / R; for (const k of bushes.filter(b => b.list === bushes[0].list).slice(0, 1)) k.list.push(frame(t2, z2, terrain(t2, z2) - 0.1, rb() * TAU, 0.7 + 0.6 * rb()).clone()); } }
  }
  { // the bare banks: here and there a group of stones that has come down to the water, one large and a few small about it, with a low bush behind
    const rb = rng(20261), got = [];
    for (let i = 0; i < 14000 && got.length < 320; i++) { const t = rb() * TAU, sd = rb() < 0.5 ? 1 : -1, z = riverZ(t) + sd * (riverW(t) - 0.6 + 4.6 * Math.pow(rb(), 1.6)), wl = waterLevel(t, z), h = terrain(t, z);
      if (abs(z) > HW - 3 || walls(t) || h < wl - 0.2 || h > wl + 2.6 || blocked(t, z, 1.2) || abs(z - pathZ(t)) < 3 || biome(t, 'marsh') > 0.4 || inFall(t, z) || got.some(p => hypot(wrap(t - p[0]) * R, z - p[1]) < 6.5)) continue;
      got.push([t, z]); const n = 3 + floor(3 * rb()), a0 = rb() * TAU;
      for (let q = 0; q < n; q++) { const a = a0 + q * 2.1 + rb(), d = q ? 0.8 + 1.4 * rb() : 0, tt = t + cos(a) * d * 1.5 / R, zz = z + sin(a) * d * 0.8, sc = q ? 0.26 + 0.34 * rb() : 0.6 + 0.5 * rb(); rocks[floor(rb() * 5)].list.push(frame(tt, zz, seat(tt, zz, sc) - 0.12 * sc, rb() * TAU, sc).clone()); }
      if (rb() < 0.55) { const zz = z + sd * (1.8 + rb()), tt = t + (rb() - 0.5) * 2 / R; if (!blocked(tt, zz, 1) && abs(zz - pathZ(tt)) > 3) for (const k of bushes.filter(b => b.list === bushes[0].list).slice(0, 1)) k.list.push(frame(tt, zz, terrain(tt, zz) - 0.1, rb() * TAU, 0.7 + 0.5 * rb()).clone()); } } }
  for (let i = 0; i < 1500; i++) { // fewer lone bushes on the open grass: a clean slope, shrubs in a few clumps
    const t = r() * TAU, z = (r() * 2 - 1) * (HW - 1);
    if (grassMask(t, z) < 0.5 || abs(z - pathZ(t)) < 2.2 || blocked(t, z, 1.2) || autumn(t, z) > 0.4) continue; if (biome(t, 'meadow') > 0.35 && r() < 0.85) continue; // (the open meadow keeps its shrubs to the groves' edges, below: no freckles on the turf)
    const [s, sd] = siteDist(t, z); if (sd < s.r * 0.55) continue;
    const x = R * cos(t), y = R * sin(t); if (fbm(x * 0.03 + 5, y * 0.03, z * 0.03, 3) < -0.05 && r() < 0.8) continue;
    { const bi = floor(r() * 5); bushes[bi].list.push(frame(t, z, terrain(t, z) - 0.1, r() * TAU, (0.7 + r() * 0.8) * (bi == 4 ? 0.35 : 1)).clone()); }
  }
  { const ferns = bushes.filter(b => b.fern == 1); for (let i = 0; i < 1800; i++) { // bracken and low shrubs in autumn colour across the wood's floor (a few clumps; the fallen leaves are painted on the ground)
      const t = 5.5 + (r() * 2 - 1) * 0.68, z = (r() * 2 - 1) * (HW - 2), a = autumn(t, z); if (a < 0.5 || r() > a || blocked(t, z, 1) || stp(t, z) > 1.2) continue;
      const h = terrain(t, z); if (h < waterLevel(t, z) + 0.3) continue; const fv = fbm(t * R * 0.03 + 31, z * 0.03, 5, 2), fk = ferns[(fv > 0.35 ? 1 : fv < -0.4 ? 2 : 0) % ferns.length]; /* (patches of one colour, mostly the orange) */ for (let q = 0, nq = 2 + floor(r() * 4); q < nq; q++) { const aq = r() * TAU, dq = q ? 0.9 + r() * 1.4 : 0, tq = t + cos(aq) * dq / R, zq = z + sin(aq) * dq; if (q && (autumn(tq, zq) < 0.5 || blocked(tq, zq, 0.6))) continue; fk.list.push(frame(tq, zq, terrain(tq, zq) - 0.03, r() * TAU, 0.75 + r() * 0.5).clone()); } } } /* in patches of a few clumps, as bracken spreads */
  for (let i = 0; i < 2200; i++) { r(); if ((r() * 2 - 1) * (HW - 1) < -18) r(); } // (no stones strewn on the grass, they line the banks, below; their draws kept, so all that is placed after stays where it is)
  for (let i = 0; i < 700; i++) { // stone banks: runs of boulders shoulder to shoulder along the water's edge, bedded at the waterline (as the
    // stream banks of The Witness are lined with rock), here and there along both banks; never one stone alone on the grass
    const t0 = r() * TAU, side = r() < 0.5 ? -1 : 1, n = 4 + floor(r() * 9); if (noise(t0 * R * 0.02, side * 3, 7) < -0.05) continue; let tt = t0;
    for (let j = 0; j < n; j++) { const sc = (0.9 + 0.7 * r()) * (r() < 0.15 ? 1.7 : 1), z = riverZ(tt) + side * (riverW(tt) - 0.4 + 0.9 * (r() - 0.5)), t = tt; tt += sc * (1.05 + 0.35 * r()) / R; /* shoulder to shoulder */
      if (inGorge(t) || blocked(t, z, 1) || abs(z - pathZ(t)) < 2.5 || stp(t, z) > 1.6 + sc * 0.5) continue; const [s_, sd_] = siteDist(t, z); if (sd_ < s_.r) continue;
      const wl = waterLevel(t, z); rocks[floor(r() * 5)].list.push(frame(t, z, max(wl - 0.45 * sc, terrain(t, z) - 0.45 * sc), r() * TAU, sc * 1.4).clone()); if (sc > 0.9) colliders.push({ t, z, r: sc * 0.8 }); } }
  for (let i = 0; i < 2400; i++) { // the path's verges: a few small flat stones in little groups, half sunk at its edges
    const t = r() * TAU, side = r() < 0.5 ? -1 : 1, z = pathZ(t) + side * (1.4 + 0.5 * r()); if (noise(t * R * 0.08, z * 0.08, 13) < -0.05 || blocked(t, z, 0.8)) continue; const [s_, sd_] = siteDist(t, z); if (sd_ < s_.r) continue;
    for (let q = 0; q < 1 + floor(r() * 3); q++) { const sc = 0.35 + 0.35 * r(), a = r() * TAU, d = q ? 0.35 + 0.4 * r() : 0, t2 = t + cos(a) * d / R, z2 = z + sin(a) * d; if (abs(z2 - pathZ(t2)) < 1.05) continue; rocks[floor(r() * 5)].list.push(frame(t2, z2, terrain(t2, z2) - 0.35 * sc, r() * TAU, sc).clone()); } }
  for (let i = 0; i < 260; i++) { // boulders in the rapids below the dam
    const t = TD + 0.02 + r() * 0.5, w = riverW(t), z = riverZ(t) + (r() * 2 - 1) * (w + 1), sc = 0.5 + r() * 1.3;
    const rl = rocks[floor(r() * 5)].list, ya = r() * TAU; if (abs(z - raftZ(t)) > 2.1 + sc * 1.4) rl.push(frame(t, z, seat(t, z, sc * 1.4), ya, sc * 1.4).clone()); // (the middle of the stream left open for the raft)
  }
  for (let i = 0; i < 1040; i++) r(); // (nor crags at the cliffs' feet: the cliffs have their own stone beds)
  for (let i = 0, n = 0; LOW && i < 60000 && n < 200; i++) { // (the light scene: a few pines on ledges and tops of the cliffs)
    const t = r() * TAU, z = (r() * 2 - 1) * (HW - 2), h = terrain(t, z), wl = waterLevel(t, z);
    if (h < wl + 7 || blocked(t, z, 3)) continue;
    const s = stp(t, z, 1.5); if (s < 1.6 || s > 9) continue;
    if (inFall(t, z) || (biome(t, 'alpine') > 0.4 && h - waterLevel(t, z) > 17)) continue;
    kinds[floor(r() * nP)].list.push(frame(t, z, h - 0.5, r() * TAU, 0.3 + r() * 0.25).clone()); n++;
  }
  const nearMeshes = [];
  // a far-off copy of a trunk: its points gathered on a coarse grid, what falls flat let go
  const coarse = (g, cell) => { const p = g.attributes.position, c = g.attributes.color, ix = g.index, n = ix ? ix.count : p.count, at = new Map(), pos = [], col = [], cnt = [], idx = [], id = i => { const k = [p.getX(i), p.getY(i) * 0.4, p.getZ(i)].map(v => Math.round(v / cell)).join(); let v = at.get(k); if (v == null) { at.set(k, v = cnt.length); cnt.push(0); pos.push(0, 0, 0); col.push(0, 0, 0); } cnt[v]++; pos[v * 3] += p.getX(i); pos[v * 3 + 1] += p.getY(i); pos[v * 3 + 2] += p.getZ(i); if (c) { col[v * 3] += c.getX(i); col[v * 3 + 1] += c.getY(i); col[v * 3 + 2] += c.getZ(i); } return v; }, seen = new Set();
    for (let i = 0; i < n; i += 3) { const t = [0, 1, 2].map(q => id(ix ? ix.getX(i + q) : i + q)); if (t[0] == t[1] || t[1] == t[2] || t[0] == t[2]) continue; const k = t.slice().sort((a, b) => a - b).join(); if (seen.has(k)) continue; seen.add(k); idx.push(...t); } for (let v = 0; v < cnt.length; v++) for (let q = 0; q < 3; q++) { pos[v * 3 + q] /= cnt[v]; col[v * 3 + q] /= cnt[v]; }
    const o = new T.BufferGeometry(); for (const k in g.attributes) if (k != 'position' && k != 'color' && k != 'normal') { const s = g.attributes[k], a = new Float32Array(cnt.length * s.itemSize); const done = new Uint8Array(cnt.length); for (let i = 0; i < p.count; i++) { const v = at.get([p.getX(i), p.getY(i) * 0.4, p.getZ(i)].map(x => Math.round(x / cell)).join()); if (v == null || done[v]) continue; done[v] = 1; for (let q = 0; q < s.itemSize; q++) a[v * s.itemSize + q] = s.getComponent(i, q); } o.setAttribute(k, new T.BufferAttribute(a, s.itemSize)); }
    o.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); o.setAttribute('color', new T.Float32BufferAttribute(col, 3)); o.setIndex(idx); o.computeVertexNormals(); return o; };
  const SHARED = new Map(), shared = g => { if (SHARED.has(g)) return SHARED.get(g); // (points that agree in everything, found by a table of numbers: three's own way makes a string of each)
    const A = Object.entries(g.attributes), n = g.attributes.position.count, cap = 1 << Math.ceil(Math.log2(n * 2)), head = new Int32Array(cap).fill(-1), next = new Int32Array(n), from = new Int32Array(n), idx = new Uint32Array(n); let m = 0; const P_ = g.attributes.position;
    const same = (i, j) => { for (const [, a] of A) for (let q = 0; q < a.itemSize; q++) if (abs(a.array[i * a.itemSize + q] - a.array[j * a.itemSize + q]) > 1e-4) return false; return true; };
    for (let i = 0; i < n; i++) { const h = (Math.imul(Math.round(P_.getX(i) * 4096), 73856093) ^ Math.imul(Math.round(P_.getY(i) * 4096), 19349663) ^ Math.imul(Math.round(P_.getZ(i) * 4096), 83492791)) & (cap - 1); let v = head[h]; while (v >= 0 && !same(from[v], i)) v = next[v]; if (v < 0) { v = m++; from[v] = i; next[v] = head[h]; head[h] = v; } idx[i] = v; }
    const o = new T.BufferGeometry(); for (const [k, a] of A) { const b = new a.array.constructor(m * a.itemSize); for (let v = 0; v < m; v++) for (let q = 0; q < a.itemSize; q++) b[v * a.itemSize + q] = a.array[from[v] * a.itemSize + q]; o.setAttribute(k, new T.BufferAttribute(b, a.itemSize, a.normalized)); } o.setIndex(new T.BufferAttribute(m < 65535 ? new Uint16Array(idx) : idx, 1)); SHARED.set(g, o); return o; };
  const inst = (g, m, list, shadow = true, near = 0, NB = 1, max = 1e9, NK = LOW ? (near ? 20 : 10) : 24) => { // (on a phone the plants' shapes are most of a frame: what is drawn near in full is cut short)
    if (!g || !list.length) return;
    if (!g.index && m != styF) { const u = g.userData; g = shared(g); g.userData = u; } // (points that are the same made one: a third of the work for each triangle)
    const bk = [...Array(NK * NB)].map(() => []); // one mesh per sector of the ring (and, for dense heavy plants, per band across it), so culling and the detail switch work
    for (const mm of list) { const e = mm.elements; bk[(((floor(Math.atan2(e[12], -e[13]) / TAU * NK) % NK) + NK) % NK) * NB + min(NB - 1, floor((e[14] + HW) / (2 * HW) * NB))].push(mm); }
    bk.forEach((b, k) => { if (!b.length) return; const x = new T.InstancedMesh(g, m, b.length); b.forEach((mm, i) => x.setMatrixAt(i, mm)); x.castShadow = shadow; x.receiveShadow = true; scene.add(x); if (near) { x.userData.nearMesh = 1; nearMeshes.push({ m: x, t: (floor(k / NB) + 0.5) / NK * TAU, z: -HW + (k % NB + 0.5) * 2 * HW / NB, hz: HW / NB, d: near, max, ha: NK == 24 ? 0 : TAU * R / NK / 2 }); } });
  };
  // two levels of detail per sector: full crowns near the walker, a few large cards beyond
  { // groves on the meadow's knolls and on the marsh hill, with their own random stream (rng 3131), so nothing else in the woods moves
    const rk = rng(3131), tops = [], spots = [], ledgeS = [];
    for (const [kt, kz, ka, , , krot] of KNOLLS) { // a grove on each knoll's shoulder (to one side of its top, never a cap of trees), shrubs round its edge
      const ga = krot + PI * (0.5 + rk()), gd = ka * (0.35 + 0.2 * rk()), gt = kt + cos(ga) * gd / R, gz = kz + sin(ga) * gd, gr = 7 + ka * 0.25, n = floor(6 + ka * 0.35);
      for (let q = 0; q < n * 3; q++) { const a = rk() * TAU, d = Math.sqrt(rk()) * gr * 1.3, tt = gt + cos(a) * d / R, zz = gz + sin(a) * d * 0.8, v = rk(); if (abs(zz - pathZ(tt)) < 7 || blocked(tt, zz, 2)) continue; const h = terrain(tt, zz); if (h - waterLevel(tt, zz) < 1.5) continue;
        spots.push([tt, zz, h, d > gr * 0.95 ? 0.72 + 0.28 * v : 0.36 + 0.3 * v]); } }
    for (let t = MHILL.t - 70 / R; t < MHILL.t + 50 / R; t += 3.4 / R) for (let z = MHILL.z - 40; z < MHILL.z + 50; z += 3.4) { // the marsh hill's wood: close on its slopes, thinning at its foot to a fringe of shrubs
      const tt = t + (rk() - 0.5) * 3.4 / R, zz = z + (rk() - 0.5) * 3.4, v = rk(); /* (a full cell of jitter: no rows) */ if (!inMH(tt, zz) || abs(zz - pathZ(tt)) < 7 || blocked(tt, zz, 2)) continue; if (hypot(wrap(tt - MHILL.t) * R, (zz - MHILL.z) * 0.9) > 52 + 10 * fbm(R * cos(tt) * 0.05, R * sin(tt) * 0.05, zz * 0.05, 2)) continue; /* (a ragged edge to the wood, not a line) */ const h = terrain(tt, zz), e = h - waterLevel(tt, zz); if (e < 2.2) continue;
      const g = Math.hypot(terrain(tt + 1.5 / R, zz) - terrain(tt - 1.5 / R, zz), terrain(tt, zz + 1.5) - terrain(tt, zz - 1.5)) / 3; if (g > 0.62) { if (e < 10) for (let q = 0; q < 2; q++) ledgeS.push(frame(tt + (rk() - 0.5) * 2.4 / R, zz + (rk() - 0.5) * 2.4, h - 0.7, rk() * TAU, 1.9 + 1.6 * rk()).clone()); continue; } // (the steep bank above the water hidden under a thicket of shrubs, as a river bank grows; no trees on it)
      const gv = fbm(R * cos(tt) * 0.035 + 17, R * sin(tt) * 0.035, zz * 0.035, 2); if (gv < -0.08 + 0.25 * sm(4, 2.2, e)) { if (gv > -0.2 && v < 0.35) spots.push([tt, zz, h, 0.72 + 0.28 * v]); continue; } /* (groves with glades between, shrubs at their edges) */
      spots.push([tt, zz, h, e < 5 ? 0.72 + 0.28 * v : (gv > 0.12 ? 0.35 : 0) + v * 0.35]); }
    { const tk = kinds.filter(q => q.form == 'round' || q.form == 'multi' || q.form == 'camphor'), got = []; for (const [t, z, h, v] of spots) { if (Math.hypot(terrain(t + 1.5 / R, z) - terrain(t - 1.5 / R, z), terrain(t, z + 1.5) - terrain(t, z - 1.5)) / 3 > 0.62) continue; /* (none on a slope steeper than 32°) */ if (got.some(([t2, z2]) => hypot(wrap(t - t2) * R, z - z2) < 4.4)) continue; got.push([t, z]);
        if (v < 0.7) tk[floor(v / 0.7 * tk.length) % tk.length].list.push(frame(t, z, h - 0.1, v * 97 % TAU, 0.75 + 0.35 * ((v * 13.7) % 1)).clone()); else tops.push(frame(t, z, h - 0.1, v * 53 % TAU, 1 + 0.8 * ((v * 7.3) % 1)).clone()); colliders.push({ t, z, r: 0.5 }); }
      for (const k of bushes.filter(b => b.list === bushes[0].list)) k.list.push(...tops, ...ledgeS); } }
  { const rs = rng(4711), got = []; for (const s of TREESPOTS) { const e = s.m.elements, tt = Math.atan2(e[12], -e[13]), zz = e[14]; if (got.some(([t2, z2]) => hypot(wrap(tt - t2) * R, zz - z2) < (/^(young|column)$/.test(s.form) ? 5.5 : 3.6)) || !ok(tt, zz, 3.2)) continue; got.push([tt, zz]); const ks = kinds.filter(q => q.form == s.form); if (ks.length) ks[floor(rs() * ks.length)].list.push(s.m); } } // the villages' own trees (none within 3.6 m of another, so no two trunks cross in an X)
  // (pines too: their far version is the same painted clumps, fewer)
  for (const k of bushes) inst(k.leaf, k.mat, k.list, true, LOW ? 80 : 120);
  for (const k of rocks) inst(k.leaf, k.mat, k.list, true, LOW ? 150 : 230);
  { const NK = LOW ? 8 : 24; for (const k of ledges) { const bk = [...Array(NK)].map(() => []); for (const it of k.list) { const e = it[0].elements; bk[(((floor(Math.atan2(e[12], -e[13]) / TAU * NK) % NK) + NK) % NK)].push(it); }
      bk.forEach(b => { if (!b.length) return; const x = new T.InstancedMesh(k.g, rocks[0].mat, b.length); b.forEach(([m, c], i) => { x.setMatrixAt(i, m); x.setColorAt(i, c); }); x.castShadow = x.receiveShadow = true; scene.add(x); }); } } // (the cliffs shape the far skyline too: never culled by distance)
  { // the karst hills of the bamboo reach as The Witness heaps its rock (w10): the whole flank of each hill a pile of big
    // rounded, faceted boulders of many sizes, packed shoulder to shoulder, each bedded along the slope it lies on and half sunk, so
    // nothing of the smooth hill shows between them but dark clefts; warm buff limestone; the level tops left to the trees
    const KG = [1, 2, 3, 4, 5].map(j => facetRock(j + 40, 14 + j % 4).scale(0.55, 0.55, 0.55)), tops = [], tops2 = []; // (split blocks: a few corners each, so big flat planes, hard edges; not the rounded river stones)
    const rk = rng(6161), lists = KG.map(() => []), hw = (t, z) => terrain(t, z) - waterLevel(t, z), SP = 2.7, pA = new T.Vector3(), pB = new T.Vector3(), pC = new T.Vector3(), n = new T.Vector3(), u = new T.Vector3(), qt = new T.Quaternion(), qf = new T.Quaternion(), qy = new T.Quaternion(), sv = new T.Vector3(), AZ_ = new T.Vector3(0, 0, 1), AY_ = new T.Vector3(0, 1, 0), ub = new T.Vector3();
    for (let t = 0; t < TAU; t += SP / R) for (let z = -HW + 3; z < HW - 3; z += SP) { const tt = t + (rk() - 0.5) * SP * 0.8 / R, zz = z + (rk() - 0.5) * SP * 0.8, r1 = rk(), r2 = rk(), r3 = rk(), r4 = rk();
      const KA_ = biome(tt, 'bamboo') > 0.28; const SOFTB = biome(tt, 'marsh') + biome(tt, 'meadow') > 0.25; if (atTemple(tt, zz)) continue; if (inGorge(tt) || !KA_ && walls(tt) && abs(zz - riverZ(tt)) - riverW(tt) < 33) continue; if (inMH(tt, zz)) continue; /* (the towers and the marsh hill have their own shells) */ /* (no boulders on the soft slopes of the marsh and the meadows) */ const e = hw(tt, zz); if (e < (KA_ ? 2.5 : 3.2)) continue; /* (the gorge keeps its walls of blocks) */
      const h0 = terrain(tt, zz), g = (hw(tt + 1.5 / R, zz) - hw(tt - 1.5 / R, zz)) / 3, gz = (hw(tt, zz + 1.5) - hw(tt, zz - 1.5)) / 3, sl = Math.hypot(g, gz);
      if (abs(zz - pathZ(tt)) < 4.5 || trailDist(tt, zz) < 3.5 || blocked(tt, zz, 1.5)) continue; /* (out of the karst only the steep faces: rock where a cliff is, grass where the slope holds it) */ // (the level tops and the walks stay clear)
      if (KA_ && sl < 0.3 && e > 5 && r1 < 0.55) (r2 < 0.5 ? tops : tops2).push(frame(tt, zz, terrain(tt, zz) - 0.1, r3 * TAU, 1.1 + 1.3 * r4).clone()); /* the karst's tops thick with shrubs, as w10's crests are with trees */
      if (sl < (KA_ ? 0.3 : SOFTB ? 1.15 : autumn(tt, zz) > 0.4 && e < 24 ? 1.0 : 0.74)) continue; /* (the maple hill: rock only where it is truly steep) */ /* (on the soft slopes of the marsh and meadows only the true cliffs, by the dam: no boulders strewn on grass) */
      const sc = (KA_ ? 5 + 5.5 * Math.pow(r1, 1.2) : 4 + 5 * Math.pow(r1, 1.3)) * (e < 6 ? 0.8 : 1), i = floor(r2 * KG.length);
      if (KA_ && e > 13 && ((r4 * 7.31) % 1) < 0.45) (((r4 * 3.17) % 1) < 0.5 ? tops : tops2).push(frame(tt, zz, h0 + 0.08 * sc, r3 * TAU, 1.5 + 1.4 * ((r1 * 3.7) % 1)).clone()); /* (and on the boulders of the upper flanks, shrubs in the clefts: the crest goes green, as w10's) */
      P(tt, zz, h0, pA); P(tt + 1.5 / R, zz, terrain(tt + 1.5 / R, zz), pB); P(tt, zz + 1.5, terrain(tt, zz + 1.5), pC); u.set(-pA.x, -pA.y, 0).normalize();
      n.crossVectors(pB.sub(pA), pC.sub(pA)).normalize(); if (n.dot(u) < 0) n.negate(); ub.copy(u).lerp(n, 0.65).normalize(); // (bedded mostly along the slope: a boulder leans on the face, it does not jut out of it)
      qf.setFromAxisAngle(AZ_, tt).multiply(qy.setFromAxisAngle(AY_, r3 * TAU)); qt.setFromUnitVectors(u, ub); qf.premultiply(qt);
      if (wrap(tt - 4.02) * R > -6 && wrap(tt - 4.02) * R < 34 && abs(zz - riverZ(tt)) < riverW(tt) + 4.2) continue; /* (none close by the place where the flight sets one down: the view is open) */ P(tt, zz, h0 - 0.24 * sc, sv); lists[i].push([new T.Matrix4().compose(sv, qf.clone(), new T.Vector3(sc, sc * (1.35 + 0.4 * r4), sc)), r4, biome(tt, 'alpine')]); colliders.push({ t: tt, z: zz, r: sc * 0.5 }); }
    const C_ = new T.Color();
    KG.forEach((kg, i) => { const L = lists[i]; if (!L.length) return; const x = new T.InstancedMesh(kg, rocks[0].mat, L.length); L.forEach(([m, v, al], j) => { const f = 0.9 + 0.2 * v; x.setMatrixAt(j, m); x.setColorAt(j, C_.setRGB(lerp(1.28, 0.62, al) * f, lerp(1.02, 0.66, al) * f, lerp(0.66, 0.74, al) * f)); }); /* (slate in the snowy range) */ x.castShadow = x.receiveShadow = true; scene.add(x); EXROCK.push(...L.map(([m]) => [m, i])); kg.computeBoundingBox(); HEAP.push(...L.map(([m]) => [m, kg.boundingBox])); }); for (const k of bushes.filter(b => b.list === bushes[0].list)) inst(k.leaf, k.mat, tops, true, 150); { const b = branchTree(27, 'shrub', [0.1, 0.19, 0.035]); b.trunk.scale(0.75, 0.75, 0.75); scaleCards(b.cards, 0.75); inst(b.trunk, styM, tops2, true, 150); inst(b.cards, clumpCardMat(5), tops2, true, 150); } /* (half the crest's shrubs a warm sunlit yellow-green, as w10's, half the deep green) */ // (a warm buff limestone, as w10, against the grey of the river stones)
    }
  { // the rock was heaped after the trees were set: a tree whose foot lies inside a boulder or a block of the cliff is not grown (its trunk came out
    // of the stone's side like a stake hung in the air)
    const V_ = new T.Vector3(), B_ = new T.Vector3(), solid = [...HEAP, ...ledges.flatMap(k => k.list.map(([m]) => [m, null]))].map(([m, bb]) => { const c = new T.Vector3().setFromMatrixPosition(m), sc = new T.Vector3().setFromMatrixScale(m); return { inv: m.clone().invert(), c, rr: (max(sc.x, sc.y, sc.z) * 1.8) ** 2, h: bb ? bb.getSize(new T.Vector3()).multiplyScalar(0.5) : null, o: bb ? bb.getCenter(new T.Vector3()) : null }; });
    const buried = m => { B_.setFromMatrixPosition(m); const l = hypot(B_.x, B_.y); for (const up of [0.7, 1.5]) for (const q of solid) { V_.set(B_.x * (1 - up / l), B_.y * (1 - up / l), B_.z); if (V_.distanceToSquared(q.c) > q.rr) continue; V_.applyMatrix4(q.inv); if (q.h) { V_.sub(q.o); if ((V_.x / q.h.x) ** 2 + (V_.y / q.h.y) ** 2 + (V_.z / q.h.z) ** 2 < 0.9) return true; } else if (max(abs(V_.x), abs(V_.y), abs(V_.z)) < 0.95) return true; } return false; };
    let n0 = 0, n1 = 0; for (const k of kinds) { n0 += k.list.length; k.list = k.list.filter(m => !buried(m)); n1 += k.list.length; } if (typeof window != 'undefined') window.__buried = [n0, n0 - n1]; }
  let hearts = null; const qs_ = new URLSearchParams(location.search), GKX = +(qs_.get('gkx') ?? 6), GKN = +(qs_.get('gkn') ?? 48), GKC = +(qs_.get('gkc') ?? 0.42);
  { // the great ginkgo: its wood one solid, its crown some eighty masses of gold leaves, each a whole crown of the clump cards
    const G_ = GINKGO, f = ginkgoForm(), M0 = frame(G_.t, G_.z, terrain(G_.t, G_.z) - 0.15, 0).clone(), bp = barkPaint(false), v5 = new T.Vector3();
    const wg = woodSkin(f.limbs, 77, { flute: 0.3, gnarl: 0.5, paint: (v, o) => bp(v5.set(v.x, v.y + 0.6, v.z), 0.35 + 0.65 * o).map((c, i) => c * [1.5, 1.4, 1.25][i]) }); wg.scale(f.K, f.K, f.K);
    const wm = new T.Mesh(wg, patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), { key: 'ginkgo', ...birchHooks() })); wm.applyMatrix4(M0); wm.castShadow = wm.receiveShadow = true; scene.add(wm);
    const vs = [[91, 'round', [0.9, 0.5, 0.03]], [93, 'camphor', [0.92, 0.56, 0.04]], [95, 'autumn', [0.86, 0.43, 0.02]]].map(([sd, fm, tn]) => [branchTree(sd, fm, tn).cards, branchTree(sd, fm, tn, true).cards].map(g => { g.computeBoundingBox(); const c = g.boundingBox.getCenter(new T.Vector3()), z = g.boundingBox.getSize(new T.Vector3()), k = 2 / max(z.x, z.z); g.translate(-c.x, -c.y, -c.z); const a = g.attributes.cen.array; for (let i = 0; i < a.length; i += 4) { a[i] -= c.x; a[i + 1] -= c.y; a[i + 2] -= c.z; } return scaleCards(g, k); }));
    const ls = vs.map(() => []), rg = rng(555), T1 = new T.Matrix4(), S1 = new T.Matrix4(), R1 = new T.Matrix4();
    const CR = f.crowns.map(({ p, s }) => ({ p, s, x: p.x * f.K, y: p.y * f.K, z: p.z * f.K, r: s * 5.4, on: true })); { // a mass that stands wholly within its neighbours is never seen: it is left out (they cost the GPU most of the tree)
      const D = [...Array(48)].map((_, i) => { const e = Math.asin((i + 0.5) / 24 - 1), a = i * 2.39996; return [cos(a) * cos(e), Math.sin(e) * 0.86, sin(a) * cos(e)]; }), cy = 1.9 * f.K; for (const c of CR.slice().sort((a, b) => hypot(a.x, a.y - cy, a.z) - hypot(b.x, b.y - cy, b.z))) { let out = 0; for (const [dx, dy, dz] of D) { const x = c.x + dx * c.r * 0.8, y = c.y + dy * c.r * 0.8, z = c.z + dz * c.r * 0.8; if (!CR.some(o => o !== c && o.on && ((x - o.x) ** 2 + ((y - o.y) / 0.86) ** 2 + (z - o.z) ** 2) < (o.r * 0.86) ** 2)) out++; } if (out < GKX) c.on = false; } if (typeof window != 'undefined') window.__gk = [CR.length, CR.filter(c => c.on).length, ...vs.map(([g]) => { g.computeBoundingBox(); return g.boundingBox.min.y.toFixed(2) + '..' + g.boundingBox.max.y.toFixed(2); })]; }
    for (const { p, s } of CR.filter(c => c.on)) { const k = s * 5.4; ls[floor(rg() * vs.length)].push(M0.clone().multiply(T1.makeTranslation(p.x * f.K, p.y * f.K, p.z * f.K)).multiply(R1.makeRotationY(rg() * TAU)).multiply(S1.makeScale(k, k * 0.86, k))); }
    if (GKC > 0) { // the heart of each mass, a plain ball of shaded leaves: it fills the crown's depths and lets the GPU skip all that lies behind it
      const g = new T.IcosahedronGeometry(GKC, 2); g.scale(1, +(qs_.get('gky') ?? 0.5), 1); g.translate(0, +(qs_.get('gkd') ?? -0.2), 0); const m = patch(new T.MeshStandardMaterial({ color: new T.Color(0.4, 0.2, 0.012), roughness: 1 }), { key: 'ginkgoHeart', tsl: { color: () => vec4(mix(vec3(0.4, 0.2, 0.012), vec3(0.42, 0.10, 0.19), U.uBloom), 1) } }), L = ls.flat(), x = new T.InstancedMesh(g, m, L.length); L.forEach((mm, i) => x.setMatrixAt(i, mm)); x.receiveShadow = true; x.renderOrder = -2; scene.add(x); hearts = x; }
    vs.forEach(([hi, lo], i) => { inst(hi, clumpCardMat(0), ls[i], true, GKN); inst(lo, clumpCardMat(4), ls[i], true, -GKN); }); }
  const NR = LOW ? 55 : 90;
  if (!LOW) {
    for (const k of kinds) { inst(k.trunk, styM, k.list, true, NR); inst(coarse(k.trunkLo, 0.3), styM, k.list, true, -NR, 1, 1e9); inst(k.cards, clumpCardMat(k.ntex || 0), k.list, true, NR); inst(k.loCards, clumpCardMat(4), k.list, true, -NR); }
  } else {
    const styNear = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), { key: 'sty', sway: [0.0011, 4], lod: [0, NR], ...birchHooks() });
    const styFar = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), { key: 'sty', sway: [0.0011, 4], lod: [NR, 200], ...birchHooks() });
    const farG = new Map();
    for (const k of kinds) {
      if (!k.list.length) continue;
      inst(k.trunk, styNear, k.list, true, NR, 1, 1e9, 16);
      inst(k.cards, clumpCardMat(k.ntex || 0, [0, NR]), k.list, true, NR, 1, 1e9, 16);
      const gk = k.rawForm;
      let grp = farG.get(gk);
      if (!grp) { const l = branchTree(k.seed, k.rawForm, [1, 1, 1], true); grp = { trunk: coarse(l.trunk, 0.3), cards: l.cards, items: [] }; farG.set(gk, grp); }
      for (const m of k.list) grp.items.push([m, k.tint]);
    }
    const C_ = new T.Color(), FNK = 4, fCardM = clumpCardMat(4, [NR, 1e9]);
    for (const grp of farG.values()) {
      const tk = [...Array(FNK)].map(() => []), ck = [...Array(FNK)].map(() => []);
      for (const [mm, tn] of grp.items) { const e = mm.elements, bi = (((floor(Math.atan2(e[12], -e[13]) / TAU * FNK) % FNK) + FNK) % FNK); tk[bi].push(mm); ck[bi].push([mm, tn]); }
      const tg = grp.trunk.index ? grp.trunk : shared(grp.trunk), cg = grp.cards.index ? grp.cards : shared(grp.cards);
      tk.forEach((b, bi) => { if (!b.length) return; const x = new T.InstancedMesh(tg, styFar, b.length); b.forEach((mm, i) => x.setMatrixAt(i, mm)); x.castShadow = false; x.receiveShadow = true; x.computeBoundingSphere(); x.userData.nearMesh = 1; scene.add(x); nearMeshes.push({ m: x, t: (bi + 0.5) / FNK * TAU, z: 0, hz: HW, d: -NR, max: 200, ha: TAU * R / FNK / 2, farOnly: 1 }); });
      ck.forEach((b, bi) => { if (!b.length) return; const x = new T.InstancedMesh(cg, fCardM, b.length); b.forEach(([mm, tn], i) => { x.setMatrixAt(i, mm); x.setColorAt(i, C_.setRGB(tn[0], tn[1], tn[2])); }); x.castShadow = false; x.receiveShadow = true; x.computeBoundingSphere(); scene.add(x); });
    }
  }
  if (LOW) { // on phones far trees have no shadow (the shadow map reaches some 85 m): beyond it each stands on a soft dark pool of its own
    // shade, a little toward the side away from the sun, so the wood sits on the ground instead of floating over smooth turf
    const L = [], sv = new T.Vector3(); for (const k of kinds) { if (k.form == 'shrub' || k.form == 'bloom') continue; for (const m of k.list) { sv.setFromMatrixScale(m); L.push([m, 2.6 * sv.x * (k.pine ? 0.8 : 1)]); } }
    const g = new T.CircleGeometry(1, 20); g.rotateX(-PI / 2); const im = new T.InstancedMesh(g, blobNodes(new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4, fog: false })), L.length);
    const M = new T.Matrix4(), pa = new T.Vector3(), pb = new T.Vector3(), pc = new T.Vector3(), nn = new T.Vector3(), ux = new T.Vector3(), uz = new T.Vector3(), up0 = new T.Vector3(); L.forEach(([m, r], i) => { pa.setFromMatrixPosition(m); const t = Math.atan2(pa.x, -pa.y), z = pa.z; // (each pool laid on the slope it lies on: a level disc on a hillside sank half into it)
      P(t + 1.5 / R, z, terrain(t + 1.5 / R, z), pb); P(t - 1.5 / R, z, terrain(t - 1.5 / R, z), pc); ux.subVectors(pb, pc); P(t, z + 1.5, terrain(t, z + 1.5), pb); P(t, z - 1.5, terrain(t, z - 1.5), pc); uz.subVectors(pb, pc); nn.crossVectors(uz, ux).normalize(); up0.set(-pa.x, -pa.y, 0).normalize(); if (nn.dot(up0) < 0) nn.negate();
      ux.normalize(); uz.crossVectors(ux, nn).normalize(); P(t, z, terrain(t, z) + 0.2, pa); M.makeBasis(ux.multiplyScalar(r), nn, uz.multiplyScalar(r)).setPosition(pa); im.setMatrixAt(i, M); }); im.frustumCulled = false; im.renderOrder = 1; scene.add(im); }
  { // bamboo groves along the path and around the villages
    const groves = [], gTZ = [];
    for (let i = 0; i < (LOW ? 6000 : 8000); i++) {
      const t = r() < 0.82 ? 4.52 + (r() * 2 - 1) * 0.6 : r() * TAU, z = (r() * 2 - 1) * (HW - 3), bB = biome(t, 'bamboo');
      if (grassMask(t, z) < 0.5 || blocked(t, z, 2.6) || abs(z - pathZ(t)) < 2.4 || (z > riverZ(t) - riverW(t) - 2 && z < pathZ(t) + 2.5) || r() < biome(t, 'meadow') + biome(t, 'alpine') + biome(t, 'marsh') * 0.7) continue;
      const [s, sd] = siteDist(t, z), x = R * cos(t), y = R * sin(t);
      if (sd < s.r * 0.6) continue;
      if (!(sd < s.r * 1.5 && r() < 0.5) && fbm(x * 0.03 + 40, y * 0.03, z * 0.03, 2) < 0.16 - 0.3 * bB) continue;
      const gv_ = fbm(x * 0.03 + 40, y * 0.03, z * 0.03, 2) - (0.16 - 0.3 * bB); if (slopeDeg(t, z) > 26 || r() < 0.25) continue; /* (not on rock faces; gaps let light in) */
      gTZ.push([t, z, gv_]); groves.push(frame(t, z, terrain(t, z) - 0.1, r() * TAU, (0.45 + 0.75 * sm(0, 0.3, gv_)) * (0.85 + 0.3 * r())).clone()); /* a grove rises from low culms at its edge to tall ones within, not a wall */
    }
    if (!LOW) {
      const bm = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: T.DoubleSide }), { key: 'lpbamboo', sway: [0.0022, 2] });
      [[1, 9], [2, 11], [3, 7]].forEach(([sd, nn], i) => { const L = groves.filter((m, j) => j % 3 == i), near = lpBamboo(sd, nn), far = lpBamboo(sd, nn, true); inst(near, bm, L, true, 22, 4); inst(near.userData.body, clumpCardMat(6), L, true, 22, 4); inst(far, bm, L, false, -22, 4, 1e9); inst(far.userData.body, clumpCardMat(6), L, false, -22, 4); });
    } else {
      const bmNear = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: T.FrontSide }), { key: 'lpbamboo', sway: [0.0022, 2], lod: [0, 20] });
      const bmFar = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, side: T.FrontSide }), { key: 'lpbamboo', sway: [0.0022, 2], lod: [20, 110] });
      const bcNear = clumpCardMat(6, [0, 20]), bcFar = clumpCardMat(6, [20, 1e9]);
      [[1, 9], [2, 10]].forEach(([sd, nn], i) => {
        const L = groves.filter((m, j) => j % 2 == i), near = lpBamboo(sd, nn), far = lpBamboo(sd, nn, true);
        inst(near, bmNear, L, false, 20, 4, 1e9, 20);
        inst(near.userData.body, bcNear, L, true, 20, 4, 1e9, 20);
        // farOnly avoids hiding the camera's own coarse NK=4 quadrant (ad=0 < 20); shader lod:[20,110] clips per-instance
        const fg = far.index ? far : shared(far), bnk = 4, bbk = [...Array(bnk)].map(() => []);
        for (const mm of L) { const e = mm.elements; bbk[(((floor(Math.atan2(e[12], -e[13]) / TAU * bnk) % bnk) + bnk) % bnk)].push(mm); }
        bbk.forEach((b, bi) => { if (!b.length) return; const x = new T.InstancedMesh(fg, bmFar, b.length); b.forEach((mm, j) => x.setMatrixAt(j, mm)); x.castShadow = false; x.receiveShadow = true; x.computeBoundingSphere(); x.userData.nearMesh = 1; scene.add(x); nearMeshes.push({ m: x, t: (bi + 0.5) / bnk * TAU, z: 0, hz: HW, d: -20, max: 110, ha: TAU * R / bnk / 2, farOnly: 1 }); });
        inst(far.userData.body, bcFar, L, false, 0, 1, 1e9, 4);
      });
    } // (the canopy's soft body, as the broadleaf crowns: it casts its shade into the grove)
    { // the foot of the grove (w07): at the grove's edge a few stones and a dark shrub, so it does not stand in bare turf like a fence
      const r = rng(5151), rk = rocks.map(() => []), sh = [];
      for (const [t, z, gv] of gTZ) { const edge = gv < 0.1;
        if (edge && r() < 0.3) { const a = r() * TAU, d = 2.4 + 1.2 * r(); for (let q = 0, nq = 2 + floor(r() * 2); q < nq; q++) { const a2 = a + (q - 1) * 0.45, sc = q ? 0.6 + 0.5 * r() : 1 + 0.6 * r(), t2 = t + cos(a2) * d / R, z2 = z + sin(a2) * d; if (abs(z2 - pathZ(t2)) < 2.2 || blocked(t2, z2, 0.8) || slopeDeg(t2, z2) > 30) continue; rk[floor(r() * 5)].push(frame(t2, z2, terrain(t2, z2) - 0.3 * sc, r() * TAU, sc * 1.3).clone()); colliders.push({ t: t2, z: z2, r: sc * 0.7 }); } } /* (a few stones together, half sunk: never one alone) */
        if (edge && r() < 0.2) { const a = r() * TAU, d = 2.6 + 1.2 * r(), t2 = t + cos(a) * d / R, z2 = z + sin(a) * d; if (grassMask(t2, z2) > 0.5 && abs(z2 - pathZ(t2)) > 2.4 && !blocked(t2, z2, 0.8)) sh.push(frame(t2, z2, terrain(t2, z2) - 0.1, r() * TAU, 0.6 + 0.4 * r()).clone()); } }
      rocks.forEach((k, i) => { inst(k.leaf, k.mat, rk[i], true, 230); EXROCK.push(...rk[i].map(m => [m, i])); });
      for (const k of bushes.filter(b => b.list === bushes[0].list)) inst(k.leaf, k.mat, sh, true, 120); }
  }
  { // fallen logs and stumps
    const logs = [], stumps = [], lg = new T.CylinderGeometry(0.24, 0.3, 5.5, 9, 1), sg = new T.LatheGeometry([[0.62, -0.25], [0.5, -0.05], [0.4, 0.1], [0.35, 0.3], [0.33, 0.52], [0.3, 0.56], [0, 0.6]].map(q => new T.Vector2(q[0], q[1])), 14);
    { const p = sg.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), k = 1 + (0.1 + 0.3 * max(0, 0.3 - y)) * sin(a * 5 + 1) + 0.06 * sin(a * 9); p.setXYZ(i, x * k, y + (y > 0.5 ? 0.04 * sin(a * 3) : 0), z * k); } sg.computeVertexNormals(); }
    lg.rotateZ(PI / 2); lg.translate(0, 0.2, 0); 
    for (const g of [lg, sg]) { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * 2.5); }
    for (let i = 0; i < 500; i++) { // (few: the open grass stays clean)
      const t = r() * TAU, z = (r() * 2 - 1) * (HW - 3);
      if (biome(t, 'meadow') > 0.2 || noise(R * cos(t) * 0.02, R * sin(t) * 0.02, z * 0.02) < 0.1) continue; // (only in the woods, never on the open meadow)
      if (grassMask(t, z) < 0.6 || abs(z - pathZ(t)) < 3 || blocked(t, z, 3)) continue;
      const [s, sd] = siteDist(t, z); if (sd < s.r * 1.1) continue;
      const x = R * cos(t), y = R * sin(t); if (fbm(x * 0.022 + 11, y * 0.022, z * 0.022, 3) < 0.02 && z > -10) continue;
      if (stp(t, z, 1.5) > 1.2) continue;
      if (r() < 0.45 && abs(z - pathZ(t)) > 9) { logs.push(frame(t, z, terrain(t, z) - 0.15, r() * TAU, 2 + r() * 1.6).clone()); } else stumps.push(frame(t, z, terrain(t, z), r() * TAU, 0.55 + r() * 0.5).clone());
    }
    const stat = patch(new T.MeshStandardMaterial({ map: tex.bark_c, normalMap: tex.bark_n, roughness: 0.95, color: 0x7a6c5e }), { macro: true });
    { const g = new T.CylinderGeometry(0.1, 0.13, 1, 7, 1).toNonIndexed(); g.rotateZ(PI / 2); g.translate(0, 0.1, 0); g.computeVertexNormals(); const c = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < c.length; i += 9) { const k = 0.8 + 0.3 * r(); for (let j = 0; j < 9; j += 3) c.set([0.3 * k, 0.21 * k, 0.14 * k], i + j); } g.setAttribute('color', new T.BufferAttribute(c, 3)); inst(g, styM, logs, true, 150); } inst(sg, stat, stumps, true, 150);
  }

  // distance outside rock footprints (< 0 inside a rock) so grass thins naturally toward stone feet
  const rockDist = (() => {
    const CS = 4, nx = Math.ceil(TAU * R / CS), nz = Math.ceil(2 * HW / CS) + 2, G_ = new Array(nx * nz);
    const fp = rocks.map(k => { const b = new T.Box3().setFromBufferAttribute(k.leaf.attributes.position); return max(b.max.x - b.min.x, b.max.z - b.min.z) / 2; });
    const put = (m, i) => {
      const e = m.elements, t = ((Math.atan2(e[12], -e[13]) % TAU) + TAU) % TAU, z = e[14];
      const rr = fp[i] * Math.hypot(e[0], e[1], e[2]) * 0.84;
      const ix = floor(t * R / CS) % nx, iz = floor((z + HW) / CS) + 1;
      if (iz < 0 || iz >= nz) return;
      (G_[ix * nz + iz] ??= []).push([t, z, rr]);
    };
    rocks.forEach((k, i) => k.list.forEach(m => put(m, i))); EXROCK.forEach(([m, i]) => put(m, i));
    return (t, z) => {
      t = ((t % TAU) + TAU) % TAU;
      const ix = floor(t * R / CS), iz = floor((z + HW) / CS) + 1;
      let md = 99;
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const cell = G_[((ix + a + nx) % nx) * nz + iz + b];
        if (!cell) continue;
        for (const [t2, z2, rr] of cell) {
          const d = hypot(wrap(t - t2) * R, z - z2) - rr;
          if (d < md) md = d;
        }
      }
      return md;
    };
  })();

  // slope-aligned basis so grass normals match the hillside and roots never float on slopes
  const _gp = new T.Vector3(), _gn = new T.Vector3(), _gux = new T.Vector3(), _guz = new T.Vector3(), _grx = new T.Vector3(), _grz = new T.Vector3();
  const slopeN = (t, z) => {
    const dt = 0.7 / R, dz = 0.7;
    const dht = (terrain(t + dt, z) - terrain(t - dt, z)) / 1.4;
    const dhz = (terrain(t, z + dz) - terrain(t, z - dz)) / 1.4;
    const st = sin(t), ct = cos(t);
    _gn.set(-st - dht * ct, ct - dht * st, -dhz).normalize();
    return _gn.x * -st + _gn.y * ct;
  };
  const grassFrame = (t, z, h, yaw, sxz, sy) => {
    const tx = cos(t), ty = sin(t);
    const proj = tx * _gn.x + ty * _gn.y;
    _gux.set(tx - _gn.x * proj, ty - _gn.y * proj, -_gn.z * proj).normalize();
    _guz.crossVectors(_gux, _gn);
    const cy = cos(yaw), syw = sin(yaw);
    _grx.set(_gux.x * cy + _guz.x * syw, _gux.y * cy + _guz.y * syw, _gux.z * cy + _guz.z * syw).multiplyScalar(sxz);
    _grz.set(-_gux.x * syw + _guz.x * cy, -_gux.y * syw + _guz.y * cy, -_gux.z * syw + _guz.z * cy).multiplyScalar(sxz);
    P(t, z, h, _gp);
    _gp.addScaledVector(_gn, -0.035);
    const m = new T.Matrix4().makeBasis(_grx, _gn.clone().multiplyScalar(sy), _grz);
    m.setPosition(_gp);
    return m;
  };

  // grass in sectors (opaque pointed blades for Early-Z; aoK kept 0 in grassHooks)
  const NS = LOW ? 60 : 150, /* (a phone has room for few buffers: fewer, larger sectors) */ grassMat = patch(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), {
    key: 'grass', noRim: 1,
    ...grassHooks({ k: 0.24, gk: 4.0, shrink: [24, 40] }) });
  const tufts = [witnessTuft(1), witnessTuft(2, true)], flowers = [flowerGeo(7), flowerGeo(8)], c = new T.Color();
  for (const g of [...tufts, ...flowers]) { g.computeBoundingSphere(); g.userData.keepCPU = 1; }
  const GB = LOW ? 3 : 6, gb = z => min(GB - 1, max(0, floor((z + HW) / (2 * HW) * GB)));
  const sectors = Array.from({ length: NS }, (_, s) => ({ t: (s + 0.5) / NS * TAU, meshes: [], built: false }));
  let builtCount = 0, hasFlower = false;
  const buildSector = s => {
    const sec = sectors[s]; if (sec.built) return;
    sec.built = true; builtCount++;
    const rs = rng(42421 + s * 7919);
    const lists = [...Array(GB)].map(() => tufts.map(() => [])), fl = [...Array(GB)].map(() => flowers.map(() => []));
    for (let i = 0; i < (LOW ? 8000 : 12200); i++) {
      const t = (s + rs()) / NS * TAU, z = (rs() * 2 - 1) * (HW - 0.5), gm = grassMask(t, z);
      if (gm < 0.20) continue;
      const x = R * cos(t), y = R * sin(t);
      const wob = 0.5 * noise(x * 0.24, y * 0.24, z * 0.24);
      const dPath = abs(z - pathZ(t)) + wob;
      if (dPath < 1.55) continue;
      const dTrail = trailDist(t, z) + wob * 0.65;
      if (dTrail < 1.15) continue;
      const dRock = rockDist(t, z) + wob * 0.35;
      if (dRock < 0.06 || blocked(t, z, 0.15)) continue;
      const upDot = slopeN(t, z);
      if (upDot < 0.74) continue;
      const ePath = sm(1.55, 2.95, dPath), eTrail = sm(1.15, 2.35, dTrail), eRock = sm(0.06, 0.95, dRock), eMask = sm(0.20, 0.72, gm), eSlope = sm(0.74, 0.88, upDot);
      const edge = min(ePath, eTrail, eRock, eMask, eSlope);
      const sw = fbm(x * 0.045, y * 0.045, z * 0.045, 2);
      if (edge < 0.03 || rs() > edge * (0.88 + 0.20 * sw)) continue;
      const h = terrain(t, z), yaw = rs() * TAU, sqE = Math.sqrt(edge);
      const eh = lerp(0.46, 1.0, sqE);
      const bF = biome(t, 'meadow'), au = autumn(t, z);
      const drift = sm(0.22, 0.34, noise(x * 0.03 + 9, y * 0.03, z * 0.03)) * (bF * 0.9 + 0.25) * (1 - sm(0.05, 0.15, au));
      if (edge > 0.35 && rs() < 0.34 * drift) {
        const fs = eh * (0.85 + 0.35 * rs());
        fl[gb(z)][noise(x * 0.012 + 3, y * 0.012, z * 0.012) > 0 ? 0 : 1].push([grassFrame(t, z, h, yaw, fs, fs), groundCol(t, z)]);
        continue;
      }
      if (rs() < 0.2 * biome(t, 'alpine')) continue;
      const isRich = rs() < 0.25 * edge;
      const ph = lerp(0.76, 1.24, sm(0.20, 0.80, sw)) * (0.88 + 0.24 * rs());
      const sy = eh * (isRich ? 1.26 + 0.28 * rs() : ph);
      const sxz = lerp(0.78, 1.18, sqE) * (isRich ? 0.98 + 0.22 * rs() : 0.90 + 0.26 * rs());
      const mm = grassFrame(t, z, h, yaw, sxz, sy);
      const ti = isRich ? 1 : 0;
      const gc = groundCol(t, z);
      if (au > 0.12) {
        if (rs() < au * 0.50) continue;
        const a = sm(0.12, 0.4, au), vv = 0.96 + 0.08 * rs();
        lists[gb(z)][ti].push([mm, [vv * gc[0] * lerp(1, 5.05, a), vv * gc[1] * lerp(1, 1.02, a), vv * gc[2] * lerp(1, 0.92, a)]]);
        continue;
      }
      const yb = sm(0.66, 0.3, abs(wrap(t - 4.52))) * 0.85, vv = 0.985 + 0.03 * rs();
      lists[gb(z)][ti].push([mm, [vv * gc[0] * (1 + 0.22 * yb), vv * gc[1] * (1 + 0.1 * yb), vv * gc[2] * (1 - 0.38 * yb)]]);
    }
    const mk = (g, list, bi, isFl) => {
      if (!list.length) return;
      if (isFl) hasFlower = true;
      const x = new T.InstancedMesh(g, grassMat, list.length);
      list.forEach(([mm, cc], i) => { x.setMatrixAt(i, mm); x.setColorAt(i, c.setRGB(cc[0], cc[1], cc[2])); });
      x.receiveShadow = true; x.visible = false; scene.add(x); sec.meshes.push({ m: x, zc: -HW + (bi + 0.5) * 2 * HW / GB, hz: HW / GB });
    };
    for (let bi = 0; bi < GB; bi++) { lists[bi].forEach((l, i) => mk(tufts[i], l, bi, false)); fl[bi].forEach((l, i) => mk(flowers[i], l, bi, true)); }
  };
  const warm = (t0, rad = 56) => { for (let s = 0; s < NS; s++) if (!sectors[s].built && abs(wrap(sectors[s].t - t0)) * R < rad) buildSector(s); };
  const warmAll = () => { for (let s = 0; s < NS; s++) buildSector(s); };
  warm(initTh, 56);
  if (!hasFlower) buildSector(floor(1.42 / TAU * NS) % NS); // ensure flower shader variant (!hasBt) compiles during startup compileAsync
  const homes = []; { const c = new T.Vector3(); for (const k of kinds) { if (k.form == 'shrub') continue; const g = k.cards || k.loCards; if (!g) continue; g.computeBoundingBox(); const b = g.boundingBox; for (const m of k.list) { b.getCenter(c).applyMatrix4(m); homes.push([c.x, c.y, c.z, (b.max.x - b.min.x) * 0.42 * m.getMaxScaleOnAxis()]); } } } // (where the petals come from: the middle of each crown)
  { const G_ = GINKGO, a = P(G_.t, G_.z, terrain(G_.t, G_.z) + 15); for (let k = 0; k < (LOW ? 60 : 220); k++) { const w = k * 2.39996, d = 11 * Math.sqrt((k % 55 + 0.5) / 55); homes.push([a.x + cos(G_.t) * cos(w) * d, a.y + sin(G_.t) * cos(w) * d, a.z + sin(w) * d, 3.4]); } }
  if (LOW) { for (const k of [...kinds, ...bushes, ...rocks, ...ledges]) k.list = []; HEAP.length = EXROCK.length = 0; } // (on a phone: the plants stand; the lists they were set out from are let go)
  const freezeQ = typeof location != 'undefined' && new URLSearchParams(location.search).has('freeze');
  return Object.assign(cam => {
    const p = cam.position, rr = hypot(p.x, p.y), out = rr > R + 8 || abs(p.z) > HW + 40, ct = Math.atan2(p.x, -p.y);
    if (builtCount < NS) {
      if (!out && R - rr < 98) {
        for (let s = 0; s < NS; s++) if (!sectors[s].built && abs(wrap(sectors[s].t - ct)) * R < 58) buildSector(s);
      }
      if (!freezeQ && builtCount < NS) {
        let best = -1, bd = 1e9; const tgt = out ? initTh : ct;
        for (let s = 0; s < NS; s++) if (!sectors[s].built) { const d = abs(wrap(sectors[s].t - tgt)); if (d < bd) { bd = d; best = s; } }
        if (best >= 0) buildSector(best);
      }
    }
    if (hearts) hearts.visible = R - hypot(p.x, p.y) > terrain(GINKGO.t, GINKGO.z) + 24; // (seen only from above: from beneath they would show among the boughs)
    let ch = false; for (const n of nearMeshes) { const ad = n.ha ? hypot(max(0, abs(wrap(n.t - ct)) * R - n.ha), max(0, abs(p.z - n.z) - n.hz)) : hypot(abs(wrap(n.t - ct)) * R, max(0, abs(p.z - n.z) - n.hz) * (n.hz < HW)) - 35, v = n.farOnly ? (!out && ad < n.max) : n.d > 0 ? !out && ad < n.d : (out || ad >= -n.d) && (n.max > 1e8 || !out && ad < n.max); if (v != n.m.visible) { n.m.visible = v; if (n.m.castShadow) ch = true; } }
    for (const s of sectors) { if (!s.built) continue; const da = abs(wrap(s.t - ct)) * R; for (const q of s.meshes) q.m.visible = !out && da < 44 && hypot(max(0, da - 5.5), max(0, abs(p.z - q.zc) - q.hz)) < 41; }
    return ch;
  }, { homes, sectors, nearMeshes, kinds, bushes, rocks, warm, warmAll });
}
