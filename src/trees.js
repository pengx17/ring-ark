import * as T from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { LOW, PI, TAU, sin, cos, max, min, hypot, floor, sm, lerp, noise, rng, merge, crease, patch } from './common.js';
import { clumpHooks } from './tsl_foliage.js';
import { woodSkin } from './wood.js';

// bamboo clump: jointed culms leaning out from the clump, a pale ring at every node, under a soft canopy (userData.body, drawn with clumpCardMat)
export function lpBamboo(seed, n = 9, lo = false, hs = 1) {
  // after the bamboo groves of painted landscapes: a wall of tall straight culms, yellow-green to yellow, bare for the lower half;
  // the foliage is a soft mass at the top of the clump, so the canopy reads as one soft green cloud over a rhythm of verticals. The far
  // version draws the same clump coarser
  const r = rng(seed * 37 + 11), parts = [], V3 = new T.Vector3();
  const tint = (g, c) => { g = g.index ? g.toNonIndexed() : g; if (g.attributes.uv) g.deleteAttribute('uv'); const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set(c, i); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
  const nc = n + 2, tops = [], culms = [];
  for (let k = 0; k < nc; k++) {
    const yg = r() < 0.15, a = r() * TAU, d = Math.sqrt(r()) * 2.1 * Math.sqrt(hs), h = (yg ? 7.5 + r() * 2.5 : 10.5 + r() * 4) * hs * (1 - 0.12 * sm(0.6, 1.9, d)), lean = 0.006 + 0.012 * r() * sm(0.2, 1.4, d), bow = (0.02 + 0.03 * r()) * sm(0.5, 2.0, d), /* (the outer culms bow outward as they rise, so the grove fans open under its canopy) */ rad = (yg ? 0.05 + 0.02 * r() : 0.08 + 0.05 * r()), /* (straight culms: a clean rhythm of verticals, as the bamboo of The Witness) */ /* culms of every age: young thin ones lower down, the outer ones leaning out (a clump fans open), not a palisade of equal posts */ yel = r(), g0 = 0.9 + 0.2 * r(), sr = r();
    const yk = sm(0.55, 0.8, yel) * (lo ? 0.55 : 1), /* (far off the golden culms only warm the green a little: a fine even screen of verticals, not a scatter of yellow and green sticks) */ col = [lerp(0.16, 0.72, yk) * g0, lerp(0.42, 0.6, yk) * g0, lerp(0.03, 0.07, yk) * g0], /* vivid bamboo green, and here and there a golden culm, as in The Witness */ inner = 0.36 + 0.64 * min(1, d / 1.3); /* jade green culms, a few old ones golden (The Witness' bamboo), and the ones within the clump in its shade */
    const at = y => { const o = d + lean * y + bow * y * y / 6; return V3.set(cos(a) * o, y, sin(a) * o).clone(); }, seg = lo ? h / 5 : 1.3 + 0.3 * sr /* (far: enough joints that a bowed culm stays a smooth curve, not a kinked stick) */; let y = 0;
    while (y < h * 0.97 - 1e-3) { const y1 = min(h * 0.97, y + seg), p0 = at(y), p1 = at(y1), tpr = q => (1 - 0.3 * q / h) * (1 - 0.45 * sm(h * 0.8, h, q)), /* (a gentle taper ending inside the canopy: no needle tips showing below it) */ L_ = p1.distanceTo(p0), c = new T.CylinderGeometry(rad * tpr(y1) * (lo ? 1.45 : 1), rad * tpr(y) * (lo ? 1.45 : 1), L_, lo ? 6 : 10, 1, true); /* (far: a little stouter, so a culm a pixel or two wide does not break up into a dotted, flickering line) */ /* (the culm tapers away to a whip at its top: no cut-off pipe in the air) */
      c.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), p1.clone().sub(p0).normalize())); c.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2); c.userData.cy = (p0.y + p1.y) / 2;
      { const k0 = (0.62 + 0.38 * sm(0, h * 0.7, y)) * inner; parts.push(tint(c, [col[0] * k0, col[1] * k0, col[2] * k0])); }
      if (!lo && y1 < h * 0.7) { const nr = rad * 1.05 * tpr(y1), nd = new T.CylinderGeometry(nr, nr, 0.07, 10, 1, true); nd.translate(p1.x, p1.y, p1.z); { const k0 = 1.12 * inner; /* (a node is a faint pale ring (w07), not a black band cutting the culm) */ parts.push(tint(nd, [col[0] * k0, col[1] * k0, col[2] * k0])); } }
      y = y1; }
    tops.push(at(h)); culms.push({ a, d, h, lean, bow, inner }); }
  const H = tops.reduce((m, p) => max(m, p.y), 0), lv = 0.9 + 0.2 * r();
  // the body of the canopy, drawn as the broadleaf crowns are (clumpCardMat, tufts of fine blades on a soft volume): a flattened,
  // arching pillow laid over the top quarter of the clump, warm yellow-green above and deep olive below
  const bd = { pos: [], nor: [], uv: [], col: [], cen: [], idx: [] };
  const Ra = 2.1 * Math.sqrt(hs) + (hs >= 1 ? 2.0 : 1.0), Hc = H * 0.1 + 0.5, bc = new T.Vector3(0, H - Hc * 0.35, 0), Nn = new T.Vector3(), Sx = new T.Vector3(), Ux = new T.Vector3(), Cc = new T.Vector3(), Bc = new T.Vector3(), Q_ = new T.Vector3();
  const tuft = (rc, dk) => { for (let q = 0, nk = lo ? 3 : 4; q < nk; q++) { const z2 = (1 - 2 * (q + 0.5) / nk) * 0.7, a2 = r() * TAU, s2 = Math.sqrt(max(0, 1 - z2 * z2)); Q_.set(s2 * cos(a2), z2, s2 * sin(a2)); Bc.copy(Cc).addScaledVector(Q_, rc * 0.45);
      Sx.set(Q_.z, 0, -Q_.x); if (Sx.lengthSq() < 1e-4) Sx.set(1, 0, 0); Sx.normalize(); Ux.crossVectors(Q_, Sx); const sz = rc * 1.25, rot = r() * TAU, cR = cos(rot) * sz, sR = sin(rot) * sz, b0 = bd.pos.length / 3;
      for (const [aa, bb, u_, v_] of [[-1, 1, 0, 1], [1, 1, 1, 1], [1, -1, 1, 0], [-1, -1, 0, 0]]) { const px = Bc.x + (Sx.x * cR + Ux.x * sR) * aa + (Ux.x * cR - Sx.x * sR) * bb, py = Bc.y + ((Sx.y * cR + Ux.y * sR) * aa + (Ux.y * cR - Sx.y * sR) * bb) * (lo ? 0.55 : 0.7), pz = Bc.z + (Sx.z * cR + Ux.z * sR) * aa + (Ux.z * cR - Sx.z * sR) * bb;
        const en = V3.set((px - bc.x) / (Ra * Ra), (py - bc.y) / (Hc * Hc) + 0.4 / Hc, (pz - bc.z) / (Ra * Ra)).normalize(), k = (0.55 + 0.45 * sm(bc.y - Hc * 1.6, bc.y + Hc, py)) * lv * dk;
        bd.pos.push(px, py, pz); bd.nor.push(en.x, en.y, en.z); bd.uv.push(u_, v_); bd.cen.push(Cc.x, Cc.y, Cc.z, rc); bd.col.push(0.12 * k, 0.26 * k, 0.012 * k); }
      bd.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); } };
  { const nb = Math.round((lo ? 0.5 : 1) * 4 * PI * Math.pow((2 * Math.pow(Ra * Ra, 0.8) + Math.pow(Ra * Hc, 0.8)) / 3, 1 / 0.8) / 5.2), ph = r() * TAU;
    for (let i = 0; i < nb; i++) { const zz = 1 - 1.55 * (i + 0.5) / nb, az = ph + i * 2.39996 + (r() - 0.5) * 0.4, sq = Math.sqrt(max(0, 1 - zz * zz)), rc = (1.2 + 0.4 * r()) * min(1, 0.55 + 0.45 * hs) * (lo ? 1.35 : 1); Nn.set(sq * cos(az), zz, sq * sin(az)); /* (the top and the flanks: none under the belly, where the culms show) */
      Cc.set(bc.x + Nn.x * Ra * (0.78 + 0.12 * r()), bc.y + Nn.y * Hc * (0.8 + 0.12 * r()) - 0.25 * (1 - zz) * (1 - zz), bc.z + Nn.z * Ra * (0.78 + 0.12 * r())); tuft(rc, 1); }
    // the soft lower edge: a small tuft or two hanging from the top of each outer culm, below the body's rim (the fringe of narrow leaves
    // a bamboo grove shows at its edge, in the same soft tufts: no cut-out leaf cards)
    for (const cu of culms) if (cu.d > 0.85 * Math.sqrt(hs)) for (let q = 0, nq = lo ? 1 : 1 + (r() < 0.5 ? 1 : 0); q < nq; q++) { const y = H - Hc * (1.1 + 0.9 * r()) - q * 0.8, o = cu.d + cu.lean * y + cu.bow * y * y / 6 + 0.3 + 0.6 * r(), a = cu.a + (r() - 0.5) * 0.5;
      if (y > cu.h) continue; Cc.set(cos(a) * o, y, sin(a) * o); tuft((0.55 + 0.3 * r()) * min(1, 0.6 + 0.4 * hs) * (lo ? 1.3 : 1), 0.86); }
    for (const cu of culms) if (!lo || cu.h < bc.y - Hc * 0.6) { const o = cu.d + cu.lean * cu.h + cu.bow * cu.h * cu.h / 6; Cc.set(cos(cu.a) * o, cu.h - 0.35, sin(cu.a) * o); tuft((0.6 + 0.3 * r()) * min(1, 0.6 + 0.4 * hs) * (lo ? 1.3 : 1), 0.8); } } // (a shorter culm ends in its own tuft of leaves: no bare tip in the air under the canopy)
  const g = crease(merge(parts.map(q => { q.computeVertexNormals(); return q; })), 60);
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); // a uv channel so it merges with the textured builder parts
  const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(bd.pos, 3)); bg.setAttribute('normal', new T.Float32BufferAttribute(bd.nor, 3)); bg.setAttribute('uv', new T.Float32BufferAttribute(bd.uv, 2)); bg.setAttribute('color', new T.Float32BufferAttribute(bd.col, 3)); bg.setAttribute('cen', new T.Float32BufferAttribute(bd.cen, 4)); bg.setIndex(bd.idx); g.userData.body = bg.toNonIndexed();
  return g;
}

// smooth-shaded forms with painted vertex gradients
const paintV = (g, fn) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), v = new T.Vector3(); for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); c.set(fn(v), k * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
const done = g => { g.computeVertexNormals(); return g.toNonIndexed(); };
export function softPine(seed, tint, lo = false) {
  const r = rng(seed * 43 + 9), H = 9 + r() * 6, n = lo ? 4 : 6 + floor(r() * 3), seg = lo ? 8 : 14, tiers = [], hue = 0.94 + 0.12 * r();
  for (let i = 0; i < n; i++) { const u = i / (n - 1), rad = H * 0.3 * Math.pow(0.2 + 0.8 * (1 - Math.pow(u, 2.2)), 0.85) * (0.92 + 0.16 * r()), /* an ogive, not a straight cone: the crown rounds off towards the top */ y0 = lerp(H * 0.18, H * 0.86, u), h = lerp(H * 0.34, H * 0.22, u) * (i == n - 1 ? 1.4 : 1);
    const top_ = i == n - 1, prof = (top_ ? [[0.08, -h * 0.05], [rad * 0.7, -h * 0.02], [rad, h * 0.08], [rad * 0.92, h * 0.28], [rad * 0.68, h * 0.55], [rad * 0.4, h * 0.8], [rad * 0.16, h * 0.95], [0.02, h]] : [[0.08, -h * 0.05], [rad * 0.7, -h * 0.02], [rad, h * 0.06], [rad * 0.93, h * 0.22], [rad * 0.7, h * 0.48], [rad * 0.38, h * 0.76], [rad * 0.12, h * 0.94], [0.02, h]]).map(([x, y]) => new T.Vector2(x, y)); // convex tiers with a blunt, rounded tip: a soft cone, not a spike
    let g = new T.LatheGeometry(prof, seg); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); const p = g.attributes.position, ph = r() * TAU;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), a = Math.atan2(z, x), rr = hypot(x, z), w = 1 + 0.12 * sin(a * 5 + ph) * sm(0, rad, rr) + 0.05 * noise(x + seed, y, z); p.setXYZ(k, x * w, y - 0.12 * h * sm(rad * 0.6, rad, rr) * (0.5 + 0.5 * sin(a * 5 + ph)), z * w); }
    g.translate((r() - 0.5) * 0.2, y0, (r() - 0.5) * 0.2);
    tiers.push(done(paintV(g, v => { const k = (0.6 + 0.35 * sm(y0 - h * 0.05, y0 + h, v.y) + 0.12 * sm(H * 0.3, H, v.y)) * (0.96 + 0.08 * noise(v.x + seed, v.y, v.z)); return [tint[0] * k * hue, tint[1] * k, tint[2] * k * hue]; }))); }
  const tg = new T.CylinderGeometry(0.07, 0.3, H * 0.9, lo ? 5 : 7, 2); tg.deleteAttribute('uv'); tg.translate(0, H * 0.45 - 0.4, 0);
  const trunk = done(paintV(tg, v => [0.18, 0.12, 0.08]));
  return { leaf: merge(tiers), trunk, trunkLo: trunk, rad: 0.35, pine: true, sty: 1 };
}
// branching trees: a bent, leaning trunk forks into limbs, the limbs fork again, and the foliage hangs at the ends of the limbs in
// separate soft masses with sky and branches showing between them. One generator, many forms; every random draw is made the same
// way for the near and the far version, so both grow the same tree
const FORMS = {
  //          trunk len, lean, bend | forks per level, spread (rad from the parent's line), length ratio | clump radius, flatness, levels
  camphor: { tl: [3.0, 3.8], lean: 0.12, bend: 0.12, forks: [3, 2], ang: [0.75, 0.55], lk: [1.05, 0.62], up: 0.12, cr: [2.1, 2.7], fl: 0.66, lv: 2, tr: 0.55, sub: 3, fill: 1 },
  round:   { tl: [2.6, 3.4], lean: 0.1, bend: 0.14, forks: [3, 2], ang: [0.5, 0.5], lk: [0.95, 0.6], up: 0.25, cr: [1.8, 2.3], fl: 0.8, lv: 2, tr: 0.45, sub: 2, fill: 1 },
  multi:   { tl: [1.0, 1.5], lean: 0.08, bend: 0.14, forks: [3, 2, 2], ang: [0.38, 0.55, 0.5], lk: [7.5, 0.38, 0.55], up: 0.2, cr: [1.6, 2.0], fl: 0.74, lv: 3, tr: 0.5, sub: 2, fill: 1 },
  young:   { tl: [2.0, 2.6], lean: 0.1, bend: 0.1, forks: [3, 2], ang: [0.6, 0.55], lk: [0.85, 0.65], up: 0.25, cr: [1.0, 1.3], fl: 0.8, lv: 2, tr: 0.22, sub: 2 },
  lean:    { tl: [2.6, 3.4], lean: 0.3, bend: 0.24, forks: [2, 3], ang: [0.6, 0.6], lk: [0.75, 0.55], up: 0.3, cr: [1.6, 2.1], fl: 0.64, lv: 2, tr: 0.36, sub: 3, fill: 1 }, // (leaning out over the water at some 17°, not a felled post)
  old:     { tl: [4.6, 5.2], lean: 0.08, bend: 0.22, forks: [5, 3], ang: [0.72, 0.6], lk: [0.78, 0.6], up: 0.2, cr: [2.4, 2.9], fl: 0.66, lv: 2, tr: 0.8, sub: 3, roots: 1, fill: 1 },
  maple:   { tl: [2.2, 3.0], lean: 0.35, bend: 0.22, forks: [3, 3], ang: [0.75, 0.65], lk: [1.3, 0.55], up: 0.08, cr: [1.5, 1.95], fl: 0.56, lv: 2, tr: 0.38, sub: 3, pads: 1 },
  topiary: { tl: [2.4, 3.0], lean: 0.1, bend: 0.2, forks: [3, 2], ang: [0.6, 0.55], lk: [1.0, 0.65], up: 0.2, cr: [1.6, 2.0], fl: 0.7, lv: 2, tr: 0.4, sub: 1, topi: 1 }, // a pruned garden tree: solid clipped pads
  shrub:   { tl: [0.12, 0.2], lean: 0.1, bend: 0.1, forks: [6], ang: [1.2], lk: [4.6], up: 0.04, cr: [0.6, 0.8], fl: 0.62, lv: 1, tr: 0.08, sub: 2, shrub: 1 }, // a shrub is not a small tree: many stems from the ground, a low dense mound of small dark leaves // a garden shrub: a few stems, a low mound of clumps
  bloom:   { tl: [0.12, 0.2], lean: 0.1, bend: 0.1, forks: [6], ang: [1.2], lk: [4.6], up: 0.04, cr: [0.6, 0.8], fl: 0.62, lv: 1, tr: 0.08, sub: 2, shrub: 1 }, // a flowering shrub (azalea, hydrangea): the shrub's mound, in bloom
  autumn:  { tl: [3.8, 4.8], lean: 0.1, bend: 0.16, forks: [3, 3], ang: [0.5, 0.55], lk: [0.95, 0.6], up: 0.3, cr: [1.75, 2.2], fl: 0.95, lv: 2, tr: 0.38, sub: 3, fill: 1 },
  tallaut: { tl: [6.2, 7.6], lean: 0.08, bend: 0.14, forks: [3, 2, 2], ang: [0.34, 0.42, 0.5], lk: [0.62, 0.62, 0.55], up: 0.45, cr: [1.5, 1.95], fl: 1.0, lv: 3, tr: 0.36, sub: 3, fill: 1 }, // a tall one, standing over the wood
  wideaut: { tl: [2.0, 2.6], lean: 0.2, bend: 0.2, forks: [4, 3], ang: [0.95, 0.7], lk: [1.75, 0.55], up: 0.1, cr: [1.7, 2.2], fl: 0.6, lv: 2, tr: 0.42, sub: 3, fill: 1 }, // a low spreading one
  cloud:   { tl: [7, 9.5], lean: 0.2, bend: 0.4, u0: 0.56, side: 5, ang: [1.3], lk: [0.36], up: 0.06, cr: [1.6, 2.2], fl: 0.42, lv: 1, tr: 0.42, sub: 3, pads: 1 },
};
function btube(pts, r0, r1, sides, flare = 0, wob = 0, cap = false, collar = 0, clen = 1) {
  const n = pts.length, pos = [], idx = [], N = new T.Vector3(), B = new T.Vector3(), tg = new T.Vector3(), q = new T.Vector3();
  let nrm = null, acc = 0; // (collar: a branch starts as wide as the wood it grows from and narrows to its own girth over clen, so it flows out of its parent)
  for (let i = 0; i < n; i++) {
    tg.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
    if (!nrm) { nrm = Math.abs(tg.y) < 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0); nrm.sub(q.copy(tg).multiplyScalar(nrm.dot(tg))).normalize(); }
    else { nrm.sub(q.copy(tg).multiplyScalar(nrm.dot(tg))).normalize(); } // carried along the curve, so the tube does not twist
    B.crossVectors(tg, nrm); if (i) acc += pts[i].distanceTo(pts[i - 1]); const u = i / (n - 1), rr = lerp(r0, r1, u) * (1 + flare * Math.exp(-Math.max(0, pts[i].y) * 2.2)) * (1 + collar * Math.exp(-acc / clen)); // the root collar swells where the trunk meets the ground
    for (let s = 0; s < sides; s++) { const a = s / sides * TAU, w = wob ? 1 + wob * (0.6 * sin(a * 2 + i * 0.9 + pts[0].x * 7) + 0.4 * sin(a * 3 - i * 1.3 + pts[0].z * 5)) : 1; N.copy(nrm).multiplyScalar(cos(a)).addScaledVector(B, sin(a)); pos.push(pts[i].x + N.x * rr * w, pts[i].y + N.y * rr * w, pts[i].z + N.z * rr * w); } // (wob: a gnarled, fluted trunk)
    if (i < n - 1) for (let s = 0; s < sides; s++) { const a = i * sides + s, b = i * sides + (s + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides); }
  }
  if (cap) { const e = pts[n - 1], rr = r1 * 0.7, c0 = n * sides, b0 = (n - 1) * sides; tg.copy(pts[n - 1]).sub(pts[n - 2]).normalize(); pos.push(e.x + tg.x * rr, e.y + tg.y * rr, e.z + tg.z * rr); for (let s = 0; s < sides; s++) idx.push(b0 + s, b0 + (s + 1) % sides, c0); } // a domed end: a fork never shows a hollow stump
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
// the clump card. Broadleaf (kind 0): a loose cluster of single leaves, each a plain pointed oval in one flat tone, dense in the middle,
// thinning out to a scatter at the rim with sky between them (as the crowns of The Witness: you see leaves, never a disc). Pine
// (kind 1): a spray of needles fanning out from the middle, a spiky outline
const CLTEX = [], CLMAT = [], SOFT = 1.6; // (SOFT: how far the leaves' edges are blurred)
function clumpCardTex(kind = 0) {
  if (CLTEX[kind]) return CLTEX[kind]; const n = kind == 4 ? 256 : 512, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), r = rng(4242 + kind * 17);
  x.fillStyle = x.strokeStyle = 'rgb(246,246,246)';
  if (kind == 5) for (let i = 0; i < 900; i++) { const u = Math.pow(r(), 0.5), a = r() * TAU, d = u * n * 0.42, L = n * (0.011 + 0.008 * r()), W = L * (0.7 + 0.2 * r()); if (u > 0.8 && r() < (u - 0.8) * 4) continue; x.save(); x.translate(n / 2 + cos(a) * d, n / 2 + sin(a) * d); x.rotate(r() * TAU); x.beginPath(); x.ellipse(0, 0, W, L, 0, 0, TAU); x.fill(); x.restore(); } // a shrub: a dense mat of tiny round leaves, an even close edge (box, holly), unlike the loose tufts of a crown
  else if (kind == 4) { x.beginPath(); x.arc(n / 2, n / 2, n * 0.4, 0, TAU); x.fill(); }
  else if (kind == 6) for (let i = 0; i < 520; i++) { const u = Math.pow(r(), 0.6), a = r() * TAU, d = u * n * 0.4, L = n * (0.04 + 0.025 * r()), W = L * (0.13 + 0.05 * r()); /* bamboo: a soft tuft of fine narrow blades, full in the middle and feathering out at the rim, drooping and pointing outward */
    if (u > 0.6 && r() < (u - 0.6) * 1.8) continue; x.save(); x.translate(n / 2 + cos(a) * d, n / 2 + sin(a) * d); x.rotate(lerp(a, Math.PI / 2, 0.35) + (r() - 0.5) * 0.9); x.beginPath(); x.moveTo(-L * 0.2, 0); x.quadraticCurveTo(L * 0.2, -W, L, 0); x.quadraticCurveTo(L * 0.2, W, -L * 0.2, 0); x.fill(); x.restore(); } // the far crowns: a plain soft ball of colour, no leaves (far off The Witness paints masses, not foliage)
  else if (kind == 0) for (let i = 0; i < 420; i++) { const u = Math.pow(r(), 0.6), a = r() * TAU, d = u * n * 0.4, L = n * (0.02 + 0.016 * r()), W = L * (0.55 + 0.2 * r());
    if (u > 0.62 && r() < (u - 0.62) * 1.8) continue; // a soft tuft: many small rounded leaves, full in the middle and thinning to a fine fuzz at the rim (the olive crowns of The Witness), no sharp spikes
    x.save(); x.translate(n / 2 + cos(a) * d, n / 2 + sin(a) * d); x.rotate(a + Math.PI / 2 + (r() - 0.5) * 1.6); x.beginPath(); x.moveTo(0, -L); x.quadraticCurveTo(W * 1.25, -L * 0.1, 0, L); x.quadraticCurveTo(-W * 1.25, -L * 0.1, 0, -L); x.fill(); x.restore(); }
  else { x.lineCap = 'round'; for (let i = 0; i < 70; i++) { const a = r() * TAU, d0 = n * 0.04 * r(), L = n * (0.24 + 0.16 * r()); x.lineWidth = (2.2 + 1.6 * r()) * n / 256; x.beginPath(); x.moveTo(n / 2 + cos(a) * d0, n / 2 + sin(a) * d0); x.lineTo(n / 2 + cos(a) * (d0 + L), n / 2 + sin(a) * (d0 + L)); x.stroke(); }
    x.beginPath(); x.arc(n / 2, n / 2, n * 0.17, 0, TAU); x.fill(); } // a dense heart, needles radiating out of it
  // soft-edged leaves: the coverage fades over a few pixels, so a crown is soft against the sky. (Blurred here, not by the canvas: Safari's canvas has no blur, and
  // there every leaf kept a hard edge that the mip maps filled with black. One flat colour everywhere, so nothing dark can bleed in)
  const sg = n / 256 * (kind == 4 ? 7 : kind == 0 || kind == 6 ? SOFT * 1.4 : SOFT), rad = Math.ceil(sg * 3), gk = new Float32Array(2 * rad + 1); let gs = 0; for (let q = -rad; q <= rad; q++) gs += gk[q + rad] = Math.exp(-q * q / (2 * sg * sg));
  const src = x.getImageData(0, 0, n, n).data, A0 = new Float32Array(n * n), A1 = new Float32Array(n * n), out = new Uint8Array(n * n * 4);
  for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { let a = 0; for (let q = -rad; q <= rad; q++) { const w = u + q; if (w >= 0 && w < n) a += gk[q + rad] * src[(v * n + w) * 4 + 3]; } A0[v * n + u] = a / gs; }
  for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { let a = 0; for (let q = -rad; q <= rad; q++) { const w = v + q; if (w >= 0 && w < n) a += gk[q + rad] * A0[w * n + u]; } A1[v * n + u] = a / gs; }
  for (let v = 0; v < n; v++) for (let u = 0; u < n; u++) { const o = ((n - 1 - v) * n + u) * 4; out[o] = out[o + 1] = out[o + 2] = 246; out[o + 3] = Math.round(A1[v * n + u]); }
  const t = CLTEX[kind] = new T.DataTexture(out, n, n); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t; }
export function clumpCardMat(kind = 0) {
  // the normal is the clump sphere's, worked out per pixel (the offset from the clump's centre is linear across a card, so it interpolates
  // exactly): every clump shades as one smooth ball, with no seams where its cards overlap
  return CLMAT[kind] ??= patch(new T.MeshStandardMaterial({ map: clumpCardTex(kind == 7 ? 6 : kind), alphaTest: kind == 4 ? 0.3 : 0.08, alphaToCoverage: true, vertexColors: true, side: LOW ? T.FrontSide : T.DoubleSide, /* (a phone draws only the cards that face it: half as many, and the crown looks the same) */ roughness: 0.95 }), { key: 'clcard' + kind, translucent: 1.05, /* (strong: looking up into a crown against the sun, the leaves glow: never an ink-black lump) */
    sway: kind != 7 && [0.0011, 4], /* (kind 7: kind 6 on merged world-space geometry, which must not sway) */
    ...clumpHooks() }); } // (the cards' look, their normals, light and shadow: tsl_foliage.js)
// a pine: a straight tapering trunk and tiers of drooping limbs, each limb clothed in flat sprays of needles that lie along it,
// longest at the bottom tier and short at the top, so the tree reads as a layered cone with gaps between the tiers
function needlePine(seed, tint, lo = false) {
  const r = rng(seed * 89 + 13), H = 10 + 4 * r(), R0 = 0.32 + 0.08 * r(), bark = [], cd = { pos: [], nor: [], uv: [], col: [], idx: [], cen: [] }, la = r() * TAU, lean = 0.03 * r();
  const tAt = y => new T.Vector3(cos(la) * lean * y, y, sin(la) * lean * y);
  { const pts = []; for (let i = 0; i <= 8; i++) pts.push(tAt(-0.4 + (H + 0.4) * i / 8)); bark.push(btube(pts, R0, 0.04, lo ? 5 : 7, 0.6)); }
  const cC = new T.Vector3(0, H * 0.48, 0), cA = new T.Vector3(H * 0.3, H * 0.55, H * 0.3), N = new T.Vector3(), S = new T.Vector3(), D = new T.Vector3(), P = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  // a clump of needles drawn as the broadleaf crowns are (see clumpCardMat): a few cards on a squat ball, the ball's centre and radius
  // carried along for the shader's sphere normal and its one shadow lookup
  const Nn = new T.Vector3(), Sx = new T.Vector3(), Ux = new T.Vector3(), Bc = new T.Vector3();
  const clumpAt = (x, y, z, r_, k) => { const nk = lo ? 3 : 4, ph = r() * TAU;
    for (let q = 0; q < nk; q++) { const zz = (1 - 2 * (q + 0.5) / nk) * 0.7, az = ph + q * 2.39996, sq = Math.sqrt(max(0, 1 - zz * zz)); Nn.set(sq * cos(az), zz, sq * sin(az)); Bc.set(x, y, z).addScaledVector(Nn, r_ * 0.45);
      Sx.set(Nn.z, 0, -Nn.x); if (Sx.lengthSq() < 1e-4) Sx.set(1, 0, 0); Sx.normalize(); Ux.crossVectors(Nn, Sx); const sz = r_ * 1.25, rot = r() * TAU, cR = cos(rot) * sz, sR = sin(rot) * sz, b0 = cd.pos.length / 3;
      for (const [aa, bb, u, v] of [[-1, 1, 0, 1], [1, 1, 1, 1], [1, -1, 1, 0], [-1, -1, 0, 0]]) { P.set(Bc.x + (Sx.x * cR + Ux.x * sR) * aa + (Ux.x * cR - Sx.x * sR) * bb, Bc.y + ((Sx.y * cR + Ux.y * sR) * aa + (Ux.y * cR - Sx.y * sR) * bb) * 0.45, Bc.z + (Sx.z * cR + Ux.z * sR) * aa + (Ux.z * cR - Sx.z * sR) * bb);
        N.set((P.x - cC.x) / (cA.x * cA.x), (P.y - cC.y) / (cA.y * cA.y) + 0.5 / cA.y, (P.z - cC.z) / (cA.z * cA.z)).normalize(); cd.pos.push(P.x, P.y, P.z); cd.nor.push(N.x, N.y, N.z); cd.uv.push(u, v); cd.cen.push(x, y, z, r_);
        const kk = k * (0.62 + 0.42 * sm(-0.2, H, P.y)); cd.col.push(tint[0] * kk, tint[1] * kk, tint[2] * kk); }
      cd.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); } };
  const nt = lo ? 5 : 7;
  for (let i = 0; i < nt; i++) { const u = lerp(0.2, 0.93, i / (nt - 1)), y0 = H * u, Rt = H * 0.32 * Math.pow(1 - u, 0.85) + 0.55, m = lo ? 5 : 6 + floor(r() * 3), a0 = r() * TAU;
    for (let j = 0; j < m; j++) { const a = a0 + j / m * TAU + (r() - 0.5) * 0.5, L = Rt * (0.85 + 0.3 * r()), droop = 0.28 + 0.15 * r(), base = tAt(y0);
      D.set(cos(a), -droop, sin(a)).normalize(); S.crossVectors(D, up).normalize();
      if (!lo) bark.push(btube([base, base.clone().addScaledVector(D, L * 0.5), base.clone().addScaledVector(D, L).add(new T.Vector3(0, -L * 0.12, 0))], R0 * (1 - u) * 0.5 + 0.035, 0.02, 4));
      for (const [s, f] of lo ? [[0.7, 0.5]] : [[0.5, 0.4], [0.9, 0.32]]) { const c = base.clone().addScaledVector(D, L * s).add(new T.Vector3(0, -L * 0.12 * s * s + 0.08, 0)), rr_ = Math.min(1.25, max(0.32, L * f)) * (0.9 + 0.2 * r()); clumpAt(c.x, c.y, c.z, rr_, (0.9 + 0.2 * r()) * (j % 2 ? 0.94 : 1)); } } } // each limb carries two flattened clumps of needles: tiers of painted puffs, widest at the foot
  { const top = tAt(H); clumpAt(top.x, top.y - 0.4, top.z, 0.55, 1.05); clumpAt(top.x, top.y - 1.2, top.z, 0.75, 1.0); }
  const cards = new T.BufferGeometry(); cards.setAttribute('position', new T.Float32BufferAttribute(cd.pos, 3)); cards.setAttribute('normal', new T.Float32BufferAttribute(cd.nor, 3)); cards.setAttribute('uv', new T.Float32BufferAttribute(cd.uv, 2)); cards.setAttribute('color', new T.Float32BufferAttribute(cd.col, 3)); cards.setAttribute('cen', new T.Float32BufferAttribute(cd.cen, 4)); cards.setIndex(cd.idx);
  const trunk = merge(bark.map(g => done(paintV(g, v => { const k = 0.7 + 0.3 * sm(-0.4, 4, v.y); return [0.13 * k, 0.085 * k, 0.055 * k]; }))));
  return { leaf: null, cards, trunk, trunkLo: trunk, rad: R0 * 1.2, pine: true, needle: false, anime: true, ntex: 1, leanA: la, sty: 1 };
}
// bark: a deep, quiet brown, cooler and darker towards the foot, darker still in the hollows; broad streaks a little warmer or greyer run
// up it, so it is never one flat colour (the trunks of The Witness stay dark in full sun, and the crowns shine against them)
export const barkPaint = birch => (v, open) => { const u = sm(-0.4, 5, v.y), n = noise(v.x * 2.2 + 3, v.y * 0.3, v.z * 2.2), k = (0.75 + 0.25 * u) * (0.35 + 0.65 * open) * (1 + 0.4 * n);
  if (birch) { const f = sm(-0.4, 0.6, v.y), o = 0.7 + 0.3 * open; return [lerp(0.1, 0.62, f) * o, lerp(0.09, 0.6, f) * o, lerp(0.08, 0.55, f) * o]; } /* (the black marks are drawn per pixel: birchMarks in tsl_foliage.js) */
  return [(0.072 + 0.014 * n) * k, (0.057 + 0.005 * n) * k, (0.048 - 0.003 * n) * k]; };
export function branchTree(seed, form, tint, lo = false) {
  if (form == 'pine') return needlePine(seed, tint, lo);
  const F = FORMS[form], r = rng(seed * 61 + 17), up = new T.Vector3(0, 1, 0), bark = [], wood = [], clumps = [], BIRCH = form == 'young'; /* BIRCH: pale bark with dark marks, as the Witness' birch woods */
  const side = lo ? 5 : 8, rnd = (a, b) => a + (b - a) * r();
  const perp = d => { const a = Math.abs(d.y) < 0.9 ? up : new T.Vector3(1, 0, 0); return new T.Vector3().crossVectors(d, a).normalize(); };
  // a limb: a polyline that bends a little at every step and tends up (or, for the cloud pine's limbs, out level)
  const limb = (p, dir, len, r0, r1, flare = 0, pdir = null, pr = 0) => { const n = Math.max(lo ? 3 : 5, Math.ceil(len / (lo ? 1.4 : 0.5))), pts = [p.clone()], d = dir.clone(), ax = perp(d).applyAxisAngle(d, r() * TAU), bendK = F.bend * (0.6 + 0.8 * r()), dd = new T.Vector3(), PD = !lo && pdir;
    for (let i = 1; i <= n; i++) { d.applyAxisAngle(ax, bendK / n * 2.2 * (r() < 0.5 ? 1 : 0.6)); d.y += F.up / n; d.normalize(); const st = PD ? dd.copy(pdir).lerp(d, sm(0, 0.45, i / n)).normalize() : d; /* (a branch leaves along its parent and swings out to its own way: a fork, not a stick pushed into a pipe) */ const q0 = pts[pts.length - 1], sub = flare && i <= 2 && !lo ? 3 : 1; for (let k = 1; k <= sub; k++) pts.push(q0.clone().addScaledVector(st, len / n * k / sub)); }
    if (!lo && pts.length > 2) { const cv = new T.CatmullRomCurve3(pts.slice()), m = Math.round(pts.length * (r0 > 0.2 ? 1.5 : 1.1)), sm_ = []; for (let i = 0; i <= m; i++) sm_.push(cv.getPoint(i / m)); pts.splice(0, pts.length, ...sm_); } // limbs flow in curves, not bent pipes
    const nn = pts.length - 1;
    wood.push({ pts, r0, r1, flare: flare * (F.roots ? 0.3 : 0.5) /* (the roots spread the foot) */, cap: r1 > 0.05, sides: r0 > 0.22 ? (form == 'old' ? 28 : 20) : r0 > 0.1 ? 12 : 6, k: max(0.05, (pr || r0) * 0.7) });
    bark.push(btube(pts, r0, r1, lo ? side : r0 > 0.22 ? 8 : r0 > 0.1 ? 6 : 4, flare, r0 > 0.12 ? (form == 'old' ? 0.2 : 0.06) : 0, r1 > 0.05, PD && pr > r0 ? pr / r0 - 1 : 0, max(0.25, pr * 3))); return { end: pts[nn], dir: d, pts }; };
  const clump = (c, rad) => { clumps.push([c.clone(), rad, r()]); r(); r(); r(); r(); }; // (four more draws of an older crown, kept: every tree grows as it did)
  // the trunk
  const tl = rnd(...F.tl) * ({ camphor: 1.05, round: 1.15, multi: 1.1, lean: 1.1, young: 2.1, autumn: 0.95 }[form] || 1), la = r() * TAU, /* (clear boles under a high crown, as in the Witness' woods) */ lean = F.lean * (0.6 + 0.6 * r()), d0 = new T.Vector3(sin(lean) * cos(la), cos(lean), sin(lean) * sin(la)).normalize(), R0 = F.tr * (0.68 + 0.64 * r()) /* (trunks of many girths) */ * (BIRCH ? 1.5 : form == 'old' ? 1.15 : form == 'cloud' ? 0.95 : 1.05) /* (stout trunks: the trees of The Witness stand on thick, characterful boles) */;
  const trunk = limb(new T.Vector3(0, -0.4, 0), d0, tl + 0.4, R0, R0 * (F.side ? 0.25 : 0.68), F.roots ? 1.1 : form == 'young' ? 0.35 : 0.75);
  // surface roots: a few run out from the collar and dive into the soil, so the tree grips the ground instead of standing in it like a post
  { const nr = form == 'young' ? 3 : F.roots ? 6 : 3 + floor(r() * 3), a0 = r() * TAU; for (let k = 0; k < nr; k++) { const a = a0 + k / nr * TAU + (r() - 0.5) * 0.7, L = R0 * (F.roots ? 2.4 : 2.0) * (0.75 + 0.5 * r()), h0 = R0 * (F.roots ? 0.7 : 0.55), c = cos(a), sn = sin(a), bend = (r() - 0.5) * 0.9; if (lo) continue;
    const rt = (u, y) => { const aa = a + bend * u; return new T.Vector3(cos(aa) * L * u, y, sin(aa) * L * u); }; const rp = [new T.Vector3(c * R0 * 0.55, h0, sn * R0 * 0.55), rt(0.3, h0 * 0.4), rt(0.6, 0.06), rt(1, -0.25)], rr0 = R0 * (form == 'young' ? 0.75 : 0.5), rr1 = R0 * (form == 'young' ? 0.2 : 0.1); bark.push(btube(rp, rr0, rr1, 5)); { const big = !!F.roots, y0 = R0 * (big ? 1.5 : 1.0), LL = L * (big ? 1.05 : 1.1), rq = (u, y) => { const aa = a + bend * u * u; return new T.Vector3(cos(aa) * LL * u, y, sin(aa) * LL * u); }; /* a rib up the bole that leans out into the root: the foot spreads in buttresses, and each root thins into the soil, its tip well below it */
      wood.push({ pts: new T.CatmullRomCurve3([rq(0.08, y0), rq(0.2, y0 * 0.5), rq(0.38, R0 * 0.3), rq(0.58, R0 * 0.02), rq(0.8, -R0 * 0.2), rq(1, -R0 * 0.55)]).getPoints(10), r0: rr0 * (big ? 0.8 : 0.72), r1: rr1 * 0.9, sides: 10, k: R0 * 0.4 }); } } } /* each root sweeps sideways as it runs out and sinks */
  if (F.side) { // a leader with side limbs along it (cloud pines)
    for (let k = 0; k < F.side; k++) { const u = lerp(F.u0, 0.92, k / (F.side - 1)) + (r() - 0.5) * 0.03, pi = Math.min(trunk.pts.length - 1, Math.round(u * (trunk.pts.length - 1))), p = trunk.pts[pi], a = k * 2.4 + r() * 0.8;
      const dir = d0.clone().applyAxisAngle(perp(d0).applyAxisAngle(d0, a), F.ang[0] * (0.8 + 0.3 * r())), L = tl * F.lk[0] * (1.15 - 0.6 * u) * (0.8 + 0.4 * r());
      if (dir.y < 0.08) { dir.y = 0.08; dir.normalize(); } const b = limb(p, dir, L, R0 * (1 - u) * 0.55 + 0.04, 0.04); if (b.end.y < Math.max(1.2, tl * 0.42)) { bark.pop(); wood.pop(); continue; } /* a limb that bent down low is not grown at all: a cloud pine's lower bole stays bare */ clump(b.end, rnd(...F.cr) * (1.1 - 0.35 * u));} /* (conifers taper: the tufts shrink up the tree) */
    clump(trunk.end, rnd(...F.cr) * 0.9); }
  else { // repeated forking
    // a fork as a tree grows one: a leader carries on near the parent's line, the side limbs are thinner and leave it a little
    // below its end, each from its own height, and no child is thicker than the parent where it leaves (sum of squares), so a fork
    // flows on instead of three pipes of the trunk's girth bursting from one point
    const grow = (p, dir, len, rr, lv, pp) => { if (lv >= F.lv) { clump(p, rnd(...F.cr)); return; }
      const nf = F.forks[lv] + (r() < 0.3 ? 1 : 0) - (r() < 0.2 ? 1 : 0), a0 = r() * TAU, ax0 = perp(dir);
      for (let k = 0; k < max(1, nf); k++) { const az = a0 + k / max(1, nf) * TAU + (r() - 0.5) * 0.8, ax = ax0.clone().applyAxisAngle(dir, az), lead = k == 0 && (form == 'young' || form == 'lean'), /* (a leader only in the narrow, excurrent forms: the spreading ones divide into a few great limbs) */ nd = dir.clone().applyAxisAngle(ax, F.ang[lv] * (0.75 + 0.5 * r()) * (lead ? 0.4 : 1));
        if (form == 'multi' && lv == 0) nd.y = Math.max(nd.y, 0.8); nd.normalize();
        const end = lead || k == 0, at = !end && pp && pp.length > 4 ? pp[Math.round((pp.length - 1) * (0.72 + 0.2 * r()))] : p, r0 = rr * (lead ? 1 : k == 0 ? 0.82 : lv == 0 ? 0.7 : 0.6); /* (one limb always carries on from the parent's end, so no bare stub stands above the side limbs) */ /* (the leader takes up the parent's girth where it ends, so no flat stump shows at the fork) */
        const L = len * F.lk[lv] * (0.75 + 0.5 * r()) * (lead ? 1.1 : 1), b = limb(at, nd, L, r0, r0 * (lv + 1 >= F.lv ? 0.22 : 0.6), 0, dir, rr * (at === p ? 1 : 0.8)); /* (a limb that carries on from the parent's end starts at the parent's full girth there and narrows to its own: no ring of a step at the fork) */ /* (the outermost limbs taper away to twigs: no cut stub shows past the leaves) */
        if (F.fill && lv == F.lv - 1) clump(b.pts[Math.floor(b.pts.length * 0.45)].clone().add(new T.Vector3(0, 0.3, 0)), rnd(...F.cr) * 0.85); // more foliage along the outer limbs: one continuous crown, not balls on sticks
        if (F.pads && lv == F.lv - 1) { const mid = b.pts[Math.floor(b.pts.length / 2)]; clump(mid.clone().add(new T.Vector3(0, 0.25, 0)), rnd(...F.cr) * 0.75); } // layered pads along the outer limbs
        grow(b.end, b.dir, L, r0 * 0.6, lv + 1, b.pts); } };
    grow(trunk.end, trunk.dir, form == 'multi' ? 0.55 : tl, R0 * 0.68, 0, trunk.pts); }
  // the whole crown as one soft volume (the way Witness-style trees take their normals from a proxy blob round the crown): every
  // leaf card and far mass is lit by the normal of this ellipsoid, leaning outward and up, so the tree shades as one form
  const cMin = new T.Vector3(1e9, 1e9, 1e9), cMax = new T.Vector3(-1e9, -1e9, -1e9); for (const [c, rad] of clumps) { const fy = rad * F.fl; cMin.min(new T.Vector3(c.x - rad, c.y - fy * 0.6, c.z - rad)); cMax.max(new T.Vector3(c.x + rad, c.y + fy * 1.6, c.z + rad)); }
  const cC = cMin.clone().add(cMax).multiplyScalar(0.5), cA = cMax.clone().sub(cMin).multiplyScalar(0.5).max(new T.Vector3(0.5, 0.5, 0.5));
  const crownN = (x, y, z, o) => o.set((x - cC.x) / (cA.x * cA.x), (y - cC.y) / (cA.y * cA.y) + 0.35 / cA.y, (z - cC.z) / (cA.z * cA.z)).normalize();
  const cd = { pos: [], nor: [], uv: [], col: [], idx: [], cen: [] }, rc = rng(seed * 97 + 5), Q_ = new T.Vector3();
  for (let i = clumps.length * (lo ? 2 : 2 + (F.topi ? 1 : F.sub)); i > 0; i--) rc(); // (one draw for each lobe of an older crown, kept: every tree grows as it did)
  // natural crowns, as the painted backgrounds of animated films (and The Witness) draw them: the foliage is never drawn leaf by leaf;
  // each mass is a cluster of clumps, every clump a ball of flat painted colour lit on its own (bright on top, dark beneath, a soft
  // terminator) with a leafy, scalloped outline. A clump is a few cards standing on its sphere, with that sphere's normals
  { const B = new T.Vector3(), TP = F.topi || F.shrub ? 1 : 0, /* a clipped tree: the same clumps, packed tight into smooth pads */ Nn = new T.Vector3(), Sx = new T.Vector3(), Ux = new T.Vector3();
    const sub = []; clumps.forEach(([c, rad, a]) => { const fl = F.fl * (0.85 + 0.3 * a), cy = c.y + rad * fl * 0.25, n = lo ? 3 : (TP ? 6 : 7) + floor(rad * 3), ph = rc() * TAU; /* many smallish clumps, loosely packed: the crown reads as clumps with sky between them, not a few balls */
      sub.push([c.x, cy + rad * fl * 0.15, c.z, rad * (lo ? 0.62 : 0.5)]);
      for (let q = 0; q < n; q++) { const zz = (0.85 - 1.45 * (q + 0.5) / n) * (F.pads ? 0.45 : 1), az = ph + q * 2.39996, sq = Math.sqrt(max(0, 1 - zz * zz)), d = rad * (lo ? 0.5 : TP ? 0.45 : 0.62 + 0.14 * rc()) * (F.pads ? 1.12 : 1); /* (pads: the clumps spread in a flat layer) */
        sub.push([c.x + sq * cos(az) * d, cy + zz * d * fl, c.z + sq * sin(az) * d, rad * (lo ? 0.42 + 0.14 * rc() : TP ? 0.46 + 0.06 * rc() : 0.3 + 0.12 * rc())]); } });
    for (const [x, y, z, r_] of sub) { const depth = sm(0.2, 1.05, hypot((x - cC.x) / cA.x, (y - cC.y) / cA.y, (z - cC.z) / cA.z)), dk = (0.72 + 0.28 * depth) * (0.96 + 0.08 * rc()), nk = lo ? (LOW ? 3 : 4) : 5, ph = rc() * TAU; /* (five cards a clump: as full a ball, a third less overdraw) */
      for (let q = 0; q < nk; q++) { const zz = 1 - 2 * (q + 0.5) / nk, az = ph + q * 2.39996, sq = Math.sqrt(max(0, 1 - zz * zz)); Nn.set(sq * cos(az), zz, sq * sin(az));
        B.set(x, y, z).addScaledVector(Nn, r_ * 0.55); Sx.set(Nn.z, 0, -Nn.x); if (Sx.lengthSq() < 1e-4) Sx.set(1, 0, 0); Sx.normalize(); Ux.crossVectors(Nn, Sx); const sz = r_ * 1.25, rot = rc() * TAU, cR = cos(rot) * sz, sR = sin(rot) * sz, b0 = cd.pos.length / 3;
        for (const [aa, bb, u, v] of [[-1, 1, 0, 1], [1, 1, 1, 1], [1, -1, 1, 0], [-1, -1, 0, 0]]) { const px = B.x + (Sx.x * cR + Ux.x * sR) * aa + (Ux.x * cR - Sx.x * sR) * bb, py = B.y + (Sx.y * cR + Ux.y * sR) * aa + (Ux.y * cR - Sx.y * sR) * bb, pz = B.z + (Sx.z * cR + Ux.z * sR) * aa + (Ux.z * cR - Sx.z * sR) * bb;
          crownN(px, py, pz, Q_); /* the crown's normal: the whole crown has one terminator, each clump bulging from it (the shader adds the clump's own ball) */ cd.pos.push(px, py, pz); cd.nor.push(Q_.x, Q_.y, Q_.z); cd.uv.push(u, v); cd.cen.push(x, y, z, r_);
          const k = dk * (0.9 + 0.2 * sm(cC.y - cA.y, cC.y + cA.y, py)); cd.col.push(tint[0] * k, tint[1] * k, tint[2] * k); }
        cd.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); } } }
  const cards = new T.BufferGeometry(); cards.setAttribute('position', new T.Float32BufferAttribute(cd.pos, 3)); cards.setAttribute('normal', new T.Float32BufferAttribute(cd.nor, 3)); cards.setAttribute('uv', new T.Float32BufferAttribute(cd.uv, 2)); cards.setAttribute('color', new T.Float32BufferAttribute(cd.col, 3)); cards.setAttribute('cen', new T.Float32BufferAttribute(cd.cen, 4)); cards.setIndex(cd.idx);
  if (!lo && form == 'old') { const rk = rng(seed * 17 + 3); for (let k = 0; k < 5; k++) { const p = trunk.pts[Math.round((trunk.pts.length - 1) * (0.2 + 0.65 * rk()))], a = rk() * TAU, rb = R0 * (0.22 + 0.16 * rk()), o = R0 * (0.44 + 0.1 * rk()); /* burls: healed wounds swell the bole */
    wood.push({ pts: [new T.Vector3(p.x + cos(a) * o, p.y - rb * 0.4, p.z + sin(a) * o), new T.Vector3(p.x + cos(a) * o * 1.03, p.y + rb * 0.4, p.z + sin(a) * o * 1.03)], r0: rb, r1: rb * 0.82, sides: 12, k: R0 * 0.5, cap: 1 }); } }
  const trunkG = !lo && !F.shrub ? woodSkin(wood, seed, { flute: BIRCH ? 0.05 : form == 'old' ? 0.3 : 0.25, gnarl: form == 'old' ? 0.6 : 0.3, paint: barkPaint(BIRCH) }) : merge(bark.map(g => done(paintV(g, v => barkPaint(BIRCH)(v, 0.85))))); // (far off: plain tubes in the same bark, so a trunk keeps its colour as one walks up to it)
  { const S = form == 'young' ? 1.15 : 1.3; cards.scale(S, S, S); trunkG.scale(S, S, S); const ce = cards.attributes.cen; for (let k = 0; k < ce.array.length; k++) ce.array[k] *= S; } /* (the clump centres and radii scale with the cards) */ // big trees, as in The Witness
  return { cards, trunk: trunkG, rad: Math.max(0.25, R0 * 1.1), pine: form == 'cloud', leanA: la, ntex: form == 'cloud' ? 1 : F.shrub ? 5 : 0 };
}

// a boulder cut into a few big flat planes: points spread evenly over a squat ellipsoid (so no needle-sharp corner), the top a
// little flattened; warm grey stone, its upper faces lit, its sides a shade darker
// a block of a cliff's bed: a tall, roughly cut box ([-1, 1] on each axis), its edges chamfered off at uneven widths and its top a
// little narrower, so stacked side by side up a slope they read as courses of rock; painted a neutral grey (each instance is tinted)
export function cliffBlock(seed) {
  const r = rng(seed * 71 + 3), pts = [];
  const sx_ = (r() - 0.5) * 0.22, sz_ = -0.1 - 0.16 * r(); // (a gentle fall only: thick, blunt beds, not crystal spikes) // the top slopes: down toward the front and to one side, so the blocks' tops never line up level
  for (const X of [-1, 1]) for (const Y of [-1, 1]) for (const Z of [-1, 1]) { const tp = Y > 0 ? 0.84 + 0.1 * r() : 1, k = 0.22 + 0.16 * r(), hx = X * tp * (0.94 + 0.12 * r()), hy = Y > 0 ? 0.92 + 0.08 * r() + sx_ * X + sz_ * (Z + 1) * 0.5 : -1, hz = Z * tp * (0.9 + 0.2 * r());
    for (const [ex, ey, ez] of [[k, 0, 0], [0, k * 0.8, 0], [0, 0, k * 1.4]]) pts.push(new T.Vector3(hx - X * ex, hy - Y * ey, hz - Z * ez)); }
  let g = new ConvexGeometry(pts); g.deleteAttribute('uv'); g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals();
  const P = g.attributes.position, c = new Float32Array(P.count * 3), A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), N = new T.Vector3();
  for (let i = 0; i < P.count; i += 3) { A.fromBufferAttribute(P, i); B.fromBufferAttribute(P, i + 1); C.fromBufferAttribute(P, i + 2); N.crossVectors(B.sub(A), C.sub(A)).normalize();
    const h = Math.abs(Math.sin(Math.round(N.x * 5) * 12.99 + Math.round(N.y * 5) * 78.23 + Math.round(N.z * 5) * 37.71 + seed) * 43758.5) % 1, w = h < 0.3 ? [1.06, 1.01, 0.9] : h > 0.72 ? [0.94, 0.98, 1.05] : [1, 1, 1], k = 0.5 * (0.88 + 0.2 * sm(-0.3, 0.9, N.y));
    for (let q = 0; q < 3; q++) c.set([k * w[0], k * w[1], k * w[2]], (i + q) * 3); }
  g.setAttribute('color', new T.BufferAttribute(c, 3)); return g;
}
// scale clump cards with their clump centres and radii (the shader's ball and shadow lookups read them)
export function scaleCards(g, sx, sy = sx, sz = sx) { g.scale(sx, sy, sz); const ce = g.attributes.cen; if (ce) { const a = ce.array, k = Math.cbrt(sx * sy * sz); for (let i = 0; i < a.length; i += 4) { a[i] *= sx; a[i + 1] *= sy; a[i + 2] *= sz; a[i + 3] *= k; } ce.needsUpdate = true; } return g; }
export function facetRock(seed, np = 0) {
  // a boulder as The Witness draws them: a long, rounded stone (a squat, egg-like mass, wider one way than the other) cut into a few
  // dozen facets of uneven size, so it reads as worn rock, not a box; warm light grey, each facet only a shade off its neighbours
  const r = rng(seed * 59 + 7), pts = [], n = np || 22 + floor(r() * 10), sx = 1.2 + 0.45 * r(), sy = 0.68 + 0.22 * r(), sz = 0.9 + 0.25 * r(), l1 = r() * TAU, tone = r(); /* (np: a few corners only, for a split block of big flat planes) */
  for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u), q = 0.9 + 0.14 * r() + 0.08 * sin(a * 2 + l1);
    pts.push(new T.Vector3(cos(a) * s * q * sx, Math.max(-0.25, u) * q * sy * (u > 0 ? 1 : 0.7), sin(a) * s * q * sz)); }
  let g = new ConvexGeometry(pts); g.deleteAttribute('uv'); g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals();
  const P = g.attributes.position, c = new Float32Array(P.count * 3), A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), N = new T.Vector3();
  for (let i = 0; i < P.count; i += 3) { A.fromBufferAttribute(P, i); B.fromBufferAttribute(P, i + 1); C.fromBufferAttribute(P, i + 2); N.crossVectors(B.sub(A), C.sub(A)).normalize();
    const k = 0.8 + 0.22 * sm(-0.4, 0.9, N.y); // (no random per-triangle tint: each plane's light alone sets it apart)
    for (let q = 0; q < 3; q++) c.set([(0.235 + 0.02 * tone) * k, (0.214 + 0.015 * tone) * k, (0.176 + 0.01 * tone) * k], (i + q) * 3); } /* (a warm grey, of a piece with the buff limestone of the cliffs) */ /* a mid grey, as w07's stones: in the sun their tops are a warm light grey, not white */
  g.setAttribute('color', new T.BufferAttribute(c, 3)); g.translate(0, -0.08, 0); return g;
}
