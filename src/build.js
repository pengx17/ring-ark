import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { float } from 'three/tsl';
import { dressMats } from './tsl_props.js';
import { ORBS, crease, R, HW, W, PI, TAU, WATER, sin, cos, abs, max, min, hypot, sm, lerp, wrap, noise, rng, P, frame, patch, Builder, setColor, merge } from './common.js';
import { pavilion, pagoda, eastRoof } from './east.js';
import { buildCliffHouses } from './cliffhouse.js';
import { ROPES, SAG } from './ropes.js';
import { buildSun } from './sun.js';
import { facetRock } from './trees.js';
import { ginkgoForm } from './ginkgo.js';
import { buildVillages, waterTown } from './village.js';
import { WAY } from './stroke.js';
import { buildBeetle } from './beetle.js';
import { wreath, posies } from './wreath.js';
import { trailDist, VIEW, capAt, POOL, terrain, sites, bridges, decks, LIFT, MID, TD, STEPS, stepArc, TRAILS, waterLevel, riverLift, riverZ, riverW, pathZ, LOCKZ, LOCKDZ, DAMZ, SPLASH, sag, GINKGO, raftZ, pools, poolR, falls, fallC, G0, G1, chZ, chW, gorgeD, inGorge, rim, TIERS } from './terrain.js';

const DARK = [0.32, 0.25, 0.2];
// (village houses are built in src/village.js)

// garden lantern post: stone plinth, chamfered timber post, lattice lantern under a small hipped tile roof
const lampRoof = eastRoof(0.36, 0.36, 0, 0.2, 0.07, 3);
function lamp(B, lamps, t, z, yaw) {
  const h = terrain(t, z), W = [0.5, 0.42, 0.36];
  B.at(frame(t, z, h - 0.05, yaw));
  B.box('slab', 0.44, 0.22, 0.44, 0, 0.11, 0, { tile: 5 }).box('slab', 0.32, 0.12, 0.32, 0, 0.28, 0, { tile: 5, c: [1, 1, 0.98] });
  B.box('beam', 0.12, 1.75, 0.12, 0, 1.2, 0, { c: W, grain: 1, tile: 1.4 });
  B.box('beam', 0.34, 0.05, 0.34, 0, 2.08, 0, { c: W }).box('beam', 0.2, 0.06, 0.2, 0, 2.03, 0, { c: W });
  for (const a of [0, PI / 2, PI, -PI / 2]) { B.push(0, 1.92, 0, a); B.box('beam', 0.035, 0.035, 0.2, 0, 0, 0.1, { rx: -0.8, c: W }); B.pop(); }
  B.box('lampGlow', 0.25, 0.38, 0.25, 0, 2.3, 0);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box('beam', 0.03, 0.4, 0.03, sx * 0.135, 2.3, sz * 0.135, { c: W });
  for (const a of [0, PI / 2, PI, -PI / 2]) { B.push(0, 2.3, 0, a); B.box('beam', 0.27, 0.026, 0.02, 0, 0.07, 0.136, { c: W }).box('beam', 0.27, 0.026, 0.02, 0, -0.1, 0.136, { c: W }).box('beam', 0.026, 0.38, 0.02, 0.045, 0, 0.136, { c: W }).box('beam', 0.026, 0.38, 0.02, -0.045, 0, 0.136, { c: W }); B.pop(); }
  B.box('beam', 0.33, 0.04, 0.33, 0, 2.51, 0, { c: W });
  B.add('roof', lampRoof.top.clone(), 0, 2.53, 0, { c: [0.7, 0.72, 0.76] }); B.add('beam', lampRoof.under.clone(), 0, 2.52, 0, { c: W });
  B.add('roof', new T.SphereGeometry(0.045, 8, 6), 0, 2.77, 0, { c: [0.6, 0.62, 0.66] });
  const p = new T.Vector3(0, 2.3, 0).applyMatrix4(B.base);
  lamps.push({ p, t, g: P(t, z, h + 0.12) });
}

// ship lock: a walled chamber with a gate at each end; its water and gates are separate meshes so a passing boat can be raised or lowered
function lockAt(B, scene, mats, t, zl, lo, hi, crest) {
  const base = frame(t, zl, 0, PI / 2).clone(), bot = lo - 3, H = crest + 0.4 - bot;
  B.at(base);
  for (const sx of [-1, 1]) B.box('slab', 1.2, H, 13, sx * 3.6, bot + H / 2, 1, { tile: 3, c: [0.74, 0.74, 0.76] }).box('slab', 1.5, 0.3, 13.2, sx * 3.6, crest + 0.55, 1, { tile: 3, c: [0.62, 0.62, 0.64] });
  for (const sx of [-1, 1]) for (const zz of [-5.2, 7.2]) B.box('metalDark', 0.5, H + 1.6, 0.5, sx * 3.1, bot + (H + 1.6) / 2, zz).box('metalDark', 0.3, 0.3, 6.6, 0, crest + 1.2, zz);
  B.at(new T.Matrix4());
  const M = new T.Matrix4(), mk = (g, m) => { const o = new T.Mesh(g, m); o.matrixAutoUpdate = false; o.castShadow = true; scene.add(o); return o; };
  // the chamber's water: a patch drawn as the river's own sheet is (its shader reads world positions, so the patch is laid out in world space and
  // moved by rewriting its vertices); flow -1 marks it, so the river's sheet, cut away over the chamber, keeps it (tsl_terrain.js, waterTSL)
  const NX = 6, NZ = 12, wv = new T.Vector3(), wl = [], wg = new T.BufferGeometry(), wuv = [], wc = [], wid = [];
  for (let i = 0; i <= NZ; i++) for (let j = 0; j <= NX; j++) { const x = -3 + 6 * j / NX, zz = 1 - 6.3 + 12.6 * i / NZ; wl.push(x, zz); wv.set(x, lo, zz).applyMatrix4(base); const a0 = Math.atan2(wv.x, -wv.y), tt = a0 < 0 ? a0 + TAU : a0; wuv.push(tt / TAU * 272, (wv.z - riverZ(tt)) / 6); wc.push(0.015, 0.09, 0.09, 0.85); if (i < NZ && j < NX) { const a = i * (NX + 1) + j, c = a + NX + 1; wid.push(a, c, a + 1, a + 1, c, c + 1); } }
  wg.setAttribute('position', new T.Float32BufferAttribute(new Float32Array(wl.length / 2 * 3), 3)); wg.setAttribute('uv', new T.Float32BufferAttribute(wuv, 2)); wg.setAttribute('color', new T.Float32BufferAttribute(wc, 4));
  wg.setAttribute('aDepth', new T.Float32BufferAttribute(new Float32Array(wl.length / 2).fill(4), 1)); wg.setAttribute('aFlow', new T.Float32BufferAttribute(new Float32Array(wl.length / 2).fill(-1), 1)); wg.setIndex(wid);
  const sheet = level => { const pa = wg.attributes.position; for (let k = 0; k < wl.length / 2; k++) { wv.set(wl[2 * k], level, wl[2 * k + 1]).applyMatrix4(base); pa.setXYZ(k, wv.x, wv.y, wv.z); } pa.needsUpdate = true; wg.computeVertexNormals(); };
  sheet(lo); const water = new T.Mesh(wg, mats.waterSheet); water.frustumCulled = false; water.receiveShadow = true; water.userData.waterOver = true; scene.add(water);
  const gm = new T.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.9 }), gH = hi - lo + 3.5, gate = () => { const p = [new T.BoxGeometry(6, gH, 0.4)]; for (let y = 1.2; y < gH; y += 2.6) p.push(new T.BoxGeometry(6, 0.45, 0.8).translate(0, y - gH / 2, 0)); for (const x of [-2.8, -1, 1, 2.8]) p.push(new T.BoxGeometry(0.3, gH, 0.66).translate(x, 0, 0)); return mergeGeometries(p); }, gU = mk(gate(), gm), gD = mk(gate(), gm); // (a frame of timbers, ribs every few metres)
  const L = { t, z: zl, lo, hi, level: lo, up: 1, dn: 0, base, water, gU, gD }, pD = new T.Vector3(0, 0, 7.2).applyMatrix4(base), zU = wrap(Math.atan2(pD.x, -pD.y) - t) > 0 ? -5.2 : 7.2, zD = 2 - zU; // zU: the gate the boat meets first
  L.set = (level, up, dn) => { L.level = level; L.up = up; L.dn = dn;
    if (level != L.drawn) { sheet(level); L.drawn = level; }
    gU.matrix.copy(base).multiply(M.makeTranslation(0, lo - 3 + gH / 2 - up * (gH - 0.4), zU)); gU.matrixWorldNeedsUpdate = true;
    gD.matrix.copy(base).multiply(M.makeTranslation(0, lo - 3 + gH / 2 - dn * (gH - 0.4), zD)); gD.matrixWorldNeedsUpdate = true; };
  L.idle = () => L.set(abs(wrap(t - TD)) < 0.1 ? hi : lo, 1, 0); L.idle(); // gates are open when sunk into the sill
  return L;
}

export function buildWorld(scene, mats) {
  dressMats(mats);
  const locks = [];
  let beetle = null; const B = new Builder(), r = rng(7), colliders = [], lamps = [], anim = [], smokes = [];
  { // material routing: structural timber gets its own grain-aligned beam material, painted parts become tinted planks
    const box0 = B.box.bind(B), cyl0 = B.cyl.bind(B), rr = rng(31);
    const route = (mat, o) => {
      if (mat == 'wood' && o.c === DARK) { const k = 0.5 + 0.22 * rr(); return ['beam', { ...o, c: [k, k * 0.9, k * 0.82], grain: 1, tile: 1.4 }]; }
      if (mat == 'paint') return ['wood', { ...o, c: [min(1, o.c[0] * 2.3 + 0.12), min(1, o.c[1] * 2.3 + 0.12), min(1, o.c[2] * 2.3 + 0.12)], grain: 1, tile: 1.6 }];
      return [mat, o];
    };
    B.box = (mat, w, h, d, x, y, z, o = {}) => { const [m2, o2] = route(mat, o); return box0(m2, w, h, d, x, y, z, o2); };
    B.cyl = (mat, a, b, h, x, y, z, o = {}) => { const [m2, o2] = route(mat, o); return cyl0(m2, a, b, h, x, y, z, o2); };
  }
  const rects = [];
  const addRect = (t, z, hw, hd, yaw) => { const c = { t, z, hw, hd, yaw, rr: hypot(hw, hd) }; colliders.push(c); rects.push(c); };
  let fixed = []; const keepOut = [];
  // keep-out test used when scattering trees and rocks: buildings, towers, wells, lamps, bridges, the dam and the pump station
  let BG = null; const BC = 6, BN = Math.ceil(TAU * R / BC), BZ = Math.ceil(W / BC) + 1; // (once all is built: what stands within 6 m of each 6 m square, so a question is asked of a handful of things and not of every lamp in the land)
  const grid = () => { BG = Array.from({ length: BN * BZ }, () => []); const put = (f, t, hs, z0, z1) => { const s0 = (((t / TAU) % 1) + 1) % 1 * TAU * R; for (let i = Math.floor((s0 - hs) / BC) - 1; i <= Math.floor((s0 + hs) / BC) + 1; i++) for (let j = max(0, Math.floor((z0 + HW) / BC)); j <= min(BZ - 1, Math.floor((z1 + HW) / BC)); j++) BG[(((i % BN) + BN) % BN) * BZ + j].push(f); };
    for (const c of rects) put([0, c.t, c.z, c.rr], c.t, c.rr + BC + 1, c.z - c.rr - BC, c.z + c.rr + BC); for (const c of fixed) put([0, c.t, c.z, c.r], c.t, c.r + BC + 1, c.z - c.r - BC, c.z + c.r + BC); for (const d of decks) put([1, d.t, d.hw, d.z0, d.z1], d.t, d.hw + BC + 2, d.z0 - BC - 1, d.z1 + BC + 1); };
  const blocked = (t, z, rad) => {
    if (hypot(wrap(t - VIEW.t) * R, z - VIEW.z) < 9) return true; // (nor rocks about the round stone)
    if (t > 5.82 && t < 6.01 && z > 26 && z < 70 && abs(capAt(t, z, max(50, terrain(t, z)))[1]) < 46) return true; // (nothing on the crest where the figure ends)
    if (t > 5.14 && t < 5.37 && z < riverZ(t) && z > riverZ(t) - riverW(t) - 13) return true; // (nor trees over the river's edge there)
    if (BG && rad <= BC && abs(z) < HW) { const s0 = (((t / TAU) % 1) + 1) % 1 * TAU * R; for (const c of BG[min(BN - 1, Math.floor(s0 / BC)) * BZ + Math.floor((z + HW) / BC)]) if (c[0] ? abs(wrap(t - c[1])) * R < c[2] + rad + 1 && z > c[3] - rad - 1 && z < c[4] + rad + 1 : hypot(wrap(t - c[1]) * R, z - c[2]) < c[3] + rad) return true; return false; }
    for (const c of rects) if (hypot(wrap(t - c.t) * R, z - c.z) < c.rr + rad) return true;
    for (const c of fixed) if (hypot(wrap(t - c.t) * R, z - c.z) < c.r + rad) return true;
    for (const d of decks) if (abs(wrap(t - d.t)) * R < d.hw + rad + 1 && z > d.z0 - rad - 1 && z < d.z1 + rad + 1) return true;
    return false;
  };

  // ---- villages (src/village.js): yards on dry-stone terraces stepping with the slope, Hui-style houses, timber galleries and cottages,
  // dressed for daily life; each village is its own set of meshes so it can be culled when out of view
  buildVillages(scene, mats, { addRect, colliders, lamps, smokes, lamp: (VB, t, z, yaw) => lamp(VB, lamps, t, z, yaw) });

  // ---- path lamps and fences
  for (let i = 0; i < 130; i++) {
    if (i % 4 == 3) continue;
    const t = i / 130 * TAU + 0.03, side = i % 2 ? 1 : -1, z = pathZ(t) + side * 2.1;
    if (sites.some(s => hypot(wrap(t - s.t) * R, z - s.z) < s.r * 0.6) || abs(z) > HW - 3) continue;
    if (bridges.some(b => abs(wrap(t - b.t)) * R < 5 && abs(z - riverZ(b.t)) < riverW(b.t) + 9.5)) continue;
    if (terrain(t, z) < waterLevel(t, z) + 0.4) continue;
    lamp(B, lamps, t, z, side > 0 ? PI : 0); colliders.push({ t, z, r: 0.2 });
  }
  {
    const n = 520; let prev = null;
    for (let i = 0; i <= n; i++) {
      const t = i / n * TAU, z = pathZ(t) - 2.6, x = R * cos(t), y = R * sin(t);
      const on = noise(x * 0.025, y * 0.025, 3.3) > 0.02 && !sites.some(s => hypot(wrap(t - s.t) * R, z - s.z) < s.r * 1.05) && !bridges.some(b => abs(wrap(t - b.t)) * R < 3);
      const h = terrain(t, z);
      if (on) {
        const BM = [1.5, 1.35, 0.8], BM2 = [1.15, 1.2, 0.7];
        B.at(frame(t, z, h)); B.cyl('wood', 0.045, 0.05, 1.2, 0, 0.5, 0, { seg: 7, c: BM2, tile: 1 }); for (const y of [0.42, 0.86, 1.06]) B.cyl('wood', 0.054, 0.054, 0.025, 0, y, 0, { seg: 7, c: [0.5, 0.5, 0.3] });
        if (prev) {
          const ds = (t - prev.t) * R, dz = z - prev.z, len = hypot(ds, dz), mt = (t + prev.t) / 2, mz = (z + prev.z) / 2, mh = (h + prev.h) / 2, sl = Math.atan2(h - prev.h, len);
          B.at(frame(mt, mz, mh, Math.atan2(ds, dz)));
          for (const y of [0.9, 0.22]) B.cyl('wood', 0.028, 0.028, len + 0.2, 0.05, y, 0, { seg: 6, rx: PI / 2 - sl, c: BM, tile: 1 });
          // (plain post-and-rail: crossed braces read as a row of saw-teeth from afar)
        }
        prev = { t, z, h };
      } else prev = null;
    }
  }

  { // the rim of the round pool below the dam: pale stone, its top a hand over the water, open where the boats come in and where the river goes out
    const wl = waterLevel(POOL.t, POOL.z), n = 120, K = R - POOL.h, c = [1.02, 1, 0.95], pt = (a, r) => [POOL.t + Math.cos(a) * r / K, POOL.z + sin(a) * r]; B.at(new T.Matrix4());
    for (let i = 0; i < n; i++) { const a = (i + 0.5) / n * TAU, [t, z] = pt(a, POOL.r + 0.8); if (abs(z - raftZ(t)) < (t > POOL.t ? POOL.w + 0.4 : 5)) continue; B.at(frame(t, z, 0, Math.atan2(-Math.cos(a), -sin(a)))); B.box('slab', (POOL.r + 1.6) * TAU / n + 0.03, 4, 1.6, 0, wl + 0.42 - 2, 0, { c }); }
  }
  // ---- bridges and dock
  const deck = (t, z0, z1, hw, h0, h1, arch, rail) => {
    decks.push({ t, hw: hw + 0.1, z0, z1, h0, h1, arch });
    const n = Math.ceil((z1 - z0) / 1.4), yy = u => lerp(h0, h1, u) + arch * (1 - (2 * u - 1) ** 2);
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n, um = (u0 + u1) / 2, z = lerp(z0, z1, um), len = (z1 - z0) / n, sl = Math.atan2(yy(u1) - yy(u0), len);
      B.at(frame(t, z, yy(um)));
      for (let k = 0; k < 4; k++) B.box('wood', hw * 2, 0.08, len / 4 - 0.02, 0, -0.04, (k - 1.5) * len / 4, { rx: -sl, c: [0.85 + 0.15 * r(), 0.8, 0.7], tile: 1.5 });
      if (rail) { for (const s of [-1, 1]) B.box('roof', hw + 0.75, 0.09, len + 0.06, s * (hw + 0.55) / 2 * 0.92, 3.05, 0, { rx: -sl, rz: -s * 0.5, c: [0.82, 0.86, 0.9], tile: 1.8 }); B.box('beam', 0.18, 0.18, len + 0.06, 0, 3.42, 0, { rx: -sl, c: [0.42, 0.36, 0.32] }).box('beam', hw * 2, 0.12, 0.12, 0, 2.7, -len / 2, { c: [0.42, 0.36, 0.32] }); }
      for (const sx of [-1, 1]) {
        B.box('wood', 0.16, 0.2, len + 0.05, sx * (hw - 0.1), -0.2, 0, { rx: -sl, c: DARK });
        if (rail) B.box('wood', 0.08, 0.1, len + 0.05, sx * (hw - 0.06), 1.0, 0, { rx: -sl, c: DARK }).box('wood', 0.05, 0.07, len + 0.05, sx * (hw - 0.06), 0.55, 0, { rx: -sl, c: DARK });
        if (i % 2 == 0) {
          if (rail) B.box('wood', 0.12, 1.25, 0.12, sx * (hw - 0.06), 0.45, -len / 2, { c: DARK }).cyl('beam', 0.09, 0.09, 2.7, sx * (hw - 0.06), 1.35, -len / 2, { seg: 8, c: [0.95, 0.36, 0.26] });
          const bed = terrain(t, z - len / 2), top = yy(u0);
          if (bed < top - 0.5 && (top - bed < 4.5 || abs(z - len / 2 - riverZ(t)) > riverW(t) + 2.5)) B.cyl('bark', 0.13, 0.15, top - bed + 0.6, sx * (hw - 0.1), -(top - bed) / 2 - 0.3 + (top - yy(um)), -len / 2, { seg: 7 });
        }
      }
    }
  };
  for (const b of bridges) {
    // stone arch bridge: solid masonry with one to three arches, a humped deck and low parapets with posts and lanterns
    const rz = riverZ(b.t), w = riverW(b.t), z0 = rz - w - 6.8, z1 = rz + w + 6.8, L = z1 - z0, hw = 1.7, wl = waterLevel(b.t, rz);
    // open-spandrel segmental arch after the Anji (Zhaozhou) bridge: one long flat arch, a thin deck riding on its crown, two small arches on each haunch
    const e0 = terrain(b.t, z0) + 0.1, e1 = terrain(b.t, z1) + 0.1, rise = 0.9 + L * 0.03, yb = wl - 1.8, TH = 0.7;
    const top = u => lerp(e0, e1, u / L + 0.5) + rise * (1 - (2 * u / L) ** 2), sh = new T.Shape();
    const ha = L * 0.4, yc = top(0) - TH - 0.45, f = min(max(yc - (wl + 0.15), 0.36 * ha), 0.95 * ha), Rc = (ha * ha + f * f) / (2 * f), cy = yc - Rc, phi0 = Math.asin(ha / Rc);
    const arcY = (x, e = 0) => cy + Math.sqrt(max(0, (Rc + e) ** 2 - x * x));
    sh.moveTo(-L / 2, yb); for (let i = 0; i <= 32; i++) { const u = -L / 2 + L * i / 32; sh.lineTo(u, top(u)); } sh.lineTo(L / 2, yb);
    sh.lineTo(ha, yb); for (let i = 0; i <= 32; i++) { const ph = lerp(phi0, -phi0, i / 32); sh.lineTo(Rc * sin(ph), cy + Rc * cos(ph)); } sh.lineTo(-ha, yb); sh.closePath();
    const vents = [];
    for (const e of [-1, 1]) { let xo = ha * 0.97; for (const wv of [min(3.0, ha * 0.3), min(2.2, ha * 0.22)]) { const x1 = xo - 0.45, x0 = x1 - wv, xm = (x0 + x1) / 2, base = arcY(x0, TH + 0.2) + 0.12, crown = min(top(x0), top(x1)) - 0.62, h = crown - base; xo = x0;
        if (h < wv * 0.5 + 0.25) continue; const hp = new T.Path(), cyv = crown - wv / 2, X = e * xm; hp.moveTo(X - wv / 2, base); hp.lineTo(X + wv / 2, base); hp.lineTo(X + wv / 2, cyv); hp.absarc(X, cyv, wv / 2, 0, PI, false); hp.lineTo(X - wv / 2, base); sh.holes.push(hp); vents.push([X, base, h, wv]); } }
    const eg = new T.ExtrudeGeometry(sh, { depth: 2 * hw, bevelEnabled: false, curveSegments: 10 }); eg.translate(0, 0, -hw); eg.rotateY(-PI / 2);
    { const uv = eg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.17, uv.getY(i) * 0.17); }
    { const ps = eg.attributes.position, col = new Float32Array(ps.count * 3); for (let i = 0; i < ps.count; i++) { const y = ps.getY(i), dd = sm(wl - 0.3, wl + 2.2, y), st = 0.92 + 0.08 * noise(ps.getZ(i) * 0.6, y * 0.25, b.t * 9), k = lerp(0.55, 0.92, dd) * st; col[i * 3] = k * lerp(0.9, 1, dd); col[i * 3 + 1] = k * lerp(1.02, 1, dd); col[i * 3 + 2] = k * lerp(0.86, 0.96, dd); } eg.setAttribute('color', new T.BufferAttribute(col, 3)); }
    B.at(frame(b.t, (z0 + z1) / 2, 0)); B.add('slab', eg, 0, 0, 0, {});
    // each small arch gets its own ring of thin stones
    for (const [x, base, h, w] of vents) { const q = new T.Shape(), ri = w / 2, ro = w / 2 + 0.26, cyv = base + h - w / 2; q.moveTo(x + ro, cyv); q.absarc(x, cyv, ro, 0, PI, false); q.lineTo(x - ri, cyv); q.absarc(x, cyv, ri, PI, 0, true); q.closePath();
      const g = new T.ExtrudeGeometry(q, { depth: 2 * hw + 0.12, bevelEnabled: false, curveSegments: 10 }); g.translate(0, 0, -hw - 0.06); g.rotateY(-PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) { const dx = uv.getX(i) - x, dy = uv.getY(i) - cyv; uv.setXY(i, hypot(dx, dy) / 2.5, Math.atan2(dy, dx) * ri / 2.5); } B.add('slab', g, 0, 0, 0, { c: [1.04, 1.04, 1.0] }); }
    // a strip swept along the deck profile between two height offsets: parapet panels, coping and string course follow the curve without joints
    const ribbon = (o0, o1, xc, th, c, u0 = -L / 2, u1 = L / 2) => { const q = new T.Shape(), n = 40; for (let i = 0; i <= n; i++) { const u = lerp(u0, u1, i / n); i ? q.lineTo(u, top(u) + o0) : q.moveTo(u, top(u) + o0); } for (let i = n; i >= 0; i--) { const u = lerp(u0, u1, i / n); q.lineTo(u, top(u) + o1); } q.closePath();
      const g = new T.ExtrudeGeometry(q, { depth: th, bevelEnabled: false }); g.translate(0, 0, -xc - th / 2); g.rotateY(-PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 5, uv.getY(i) / 5); B.add('slab', g, 0, 0, 0, { c }); };
    for (const sx of [-1, 1]) { ribbon(-0.26, 0.02, sx * (hw + 0.07), 0.3, [1, 1, 0.97]); ribbon(-0.36, -0.26, sx * (hw + 0.03), 0.2, [0.9, 0.9, 0.87]); ribbon(0, 0.72, sx * (hw - 0.17), 0.2, [0.86, 0.86, 0.83]); ribbon(0.72, 0.86, sx * (hw - 0.17), 0.34, [1.02, 1.02, 0.99]); }
    // main ring: long thin stones laid side by side along the arc, a keystone, and a slim protecting course riding on its back
    { const ph1 = min(phi0, Math.acos(min(1, max(-1, (wl - 0.5 - cy) / Rc)))), nV = 2 * Math.round(ph1 * Rc / 0.95) + 1;
      for (let i = 0; i < nV; i++) { const p1 = lerp(-ph1, ph1, i / nV), p2 = lerp(-ph1, ph1, (i + 1) / nV), w = new T.Shape(), key = i == (nV - 1) / 2, th = key ? TH + 0.16 : TH, pr = key ? 0.14 : 0.05 + 0.03 * (i % 2), kk = key ? 1.12 : 0.98 + 0.08 * r();
        for (let j = 0; j <= 2; j++) { const ph = lerp(p1, p2, j / 2); j ? w.lineTo((Rc + th) * sin(ph), cy + (Rc + th) * cos(ph)) : w.moveTo((Rc + th) * sin(ph), cy + (Rc + th) * cos(ph)); } for (let j = 2; j >= 0; j--) { const ph = lerp(p1, p2, j / 2); w.lineTo(Rc * sin(ph), cy + Rc * cos(ph)); } w.closePath();
        const g = new T.ExtrudeGeometry(w, { depth: 2 * hw + 2 * pr, bevelEnabled: false }); g.translate(0, 0, -hw - pr); g.rotateY(-PI / 2); const uv = g.attributes.uv; for (let q = 0; q < uv.count; q++) { const dx = uv.getX(q), dy = uv.getY(q) - cy; uv.setXY(q, hypot(dx, dy) / 3 + i * 0.37, Math.atan2(dx, dy) * Rc / 3); } B.add('slab', g, 0, 0, 0, { c: [kk, kk, kk * 0.97] }); }
      const q = new T.Shape(); for (let j = 0; j <= 40; j++) { const ph = lerp(-ph1, ph1, j / 40); j ? q.lineTo((Rc + TH + 0.2) * sin(ph), cy + (Rc + TH + 0.2) * cos(ph)) : q.moveTo((Rc + TH + 0.2) * sin(ph), cy + (Rc + TH + 0.2) * cos(ph)); } for (let j = 40; j >= 0; j--) { const ph = lerp(-ph1, ph1, j / 40); q.lineTo((Rc + TH) * sin(ph), cy + (Rc + TH) * cos(ph)); } q.closePath();
      const g = new T.ExtrudeGeometry(q, { depth: 2 * hw + 0.34, bevelEnabled: false }); g.translate(0, 0, -hw - 0.17); g.rotateY(-PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 5, uv.getY(i) / 5); B.add('slab', g, 0, 0, 0, { c: [0.9, 0.9, 0.87] }); }
    // stone treads climbing the hump, flat landing on the crown
    { const nS = Math.round(L / 0.42), run = L / nS; for (let i = 0; i < nS; i++) { const u0 = -L / 2 + i * run, u1 = u0 + run, y = max(top(u0), top(u1)); B.box('slab', 2 * hw - 0.74, 0.3, run + 0.02, 0, y - 0.1, (u0 + u1) / 2, { tile: 5, c: [0.9 + 0.1 * r(), 0.92, 0.9] }); } }
    // posts with bud finials, stone lanterns on the four end posts
    const nP = max(4, 2 * Math.round(L / 6)); for (let i = 0; i <= nP; i++) { const u = -L / 2 + 0.25 + (L - 0.5) * i / nP, end = i == 0 || i == nP, ph = end ? 1.45 : 1.12;
      for (const sx of [-1, 1]) { const x = sx * (hw - 0.17), y = top(u) - 0.1; B.box('slab', 0.3, ph + 0.1, 0.3, x, y + ph / 2, u, { tile: 5, c: [0.9, 0.9, 0.87] }).box('slab', 0.38, 0.07, 0.38, x, y + ph + 0.03, u, { tile: 5, c: [1.02, 1.02, 0.99] });
        if (!end) { B.add('slab', new T.SphereGeometry(0.15, 14, 10), x, y + ph + 0.2, u, { c: [1, 1, 0.97] }); ORBS.push({ p: new T.Vector3(x, y + ph + 0.2, u).applyMatrix4(B.base), r: 0.15 }); }
        else { B.box('lampGlow', 0.24, 0.28, 0.24, x, y + ph + 0.2, u, { c: [1, 0.6, 0.35] }); for (const ax of [-1, 1]) for (const az of [-1, 1]) B.box('slab', 0.05, 0.3, 0.05, x + ax * 0.12, y + ph + 0.2, u + az * 0.12, { tile: 5 }); B.add('roof', lampRoof.top.clone().scale(0.72, 0.9, 0.72), x, y + ph + 0.36, u, { c: [0.7, 0.72, 0.76] }); B.add('slab', lampRoof.under.clone().scale(0.72, 0.9, 0.72), x, y + ph + 0.35, u, {});
          if (sx > 0) lamps.push({ p: new T.Vector3(0, y + ph + 0.9, u).applyMatrix4(B.base), t: b.t, w: 0.4 }); } } }
    decks.push({ t: b.t, hw: hw - 0.25, z0, z1, h0: e0, h1: e1, arch: rise });
  }
  {
    const t = 3.28, sh = riverZ(t) + riverW(t) + 1.2, LKW = waterLevel(t, 0);
    deck(t, sh - 11, sh + 1.5, 1.1, LKW + 0.55, LKW + 0.55, 0, false);
    deck(t + 3.6 / R, sh - 11, sh - 8.6, 2.6, LKW + 0.55, LKW + 0.55, 0, false);
  }

  // ---- hay, carts and a few stacked crates on the village edges: now built with each village (straw stacks, handcarts, woodpiles in src/village.js)

  // ---- water wheel mill on the river
  {
    const t = 1.86, z = riverZ(t) + riverW(t) * 0.75, axle = waterLevel(t, z) + 1.6, fm = frame(t, z, axle); // (its paddles dip some 70 cm into the stream)
    const BW = new Builder(); BW.box = BW.box.bind(BW);
    BW.add('beam', new T.TorusGeometry(2.3, 0.1, 6, 28), 0, 0, 0.55, { c: [0.6, 0.52, 0.45] }).add('beam', new T.TorusGeometry(2.3, 0.1, 6, 28), 0, 0, -0.55, { c: [0.6, 0.52, 0.45] });
    for (let k = 0; k < 12; k++) { const a = k / 12 * TAU; BW.box('wood', 0.7, 0.05, 1.2, cos(a) * 2.3, sin(a) * 2.3, 0, { rz: a }); if (k % 2 == 0) for (const sz of [-0.55, 0.55]) BW.box('beam', 4.6, 0.09, 0.07, 0, 0, sz, { rz: a, c: [0.55, 0.5, 0.44], grain: 1 }); }
    BW.cyl('beam', 0.14, 0.14, 2.6, 0, 0, 0.5, { seg: 8, rx: PI / 2, c: [0.5, 0.45, 0.4] });
    const out = BW.finish(scene, mats), rot = new T.Matrix4();
    for (const k in out) out[k].matrixAutoUpdate = false;
    anim.push(tm => { rot.makeRotationZ(-tm * 0.5); for (const k in out) out[k].matrix.multiplyMatrices(fm, rot); });
    const hz = riverZ(t) + riverW(t) + 3.6, hh = terrain(t, hz);
    B.at(frame(t, hz, hh - 0.2));
    // the mill: a footing of stones, lime-washed walls between timber posts, a planked gable, windows and a door, a tiled roof over deep eaves
    B.box('stone', 5, 1.8, 4.4, 0, 0.6, 0, { tile: 2.6 }).box('lime', 4.5, 2.6, 3.9, 0, 2.8, 0, { c: [0.95, 0.93, 0.88] });
    for (const sx of [-1, 0, 1]) for (const sz of [-1, 1]) B.box('beam', 0.2, 2.7, 0.2, sx * 2.25, 2.8, sz * 1.95, { c: DARK }); for (const sz of [-1, 1]) B.box('beam', 4.8, 0.2, 0.18, 0, 4.1, sz * 1.97, { c: DARK }).box('beam', 4.6, 0.14, 0.12, 0, 2.5, sz * 1.97, { c: DARK }); for (const sx of [-1, 1]) B.box('beam', 0.18, 0.2, 4.1, sx * 2.27, 4.1, 0, { c: DARK }).box('beam', 0.2, 2.7, 0.2, sx * 2.27, 2.8, 0, { c: DARK });
    const win = (x, z, ry) => { B.push(x, 3.3, z, ry); B.box('winDark', 0.8, 0.9, 0.08, 0, 0, 0).box('beam', 1.0, 0.12, 0.14, 0, 0.5, 0, { c: DARK }).box('beam', 1.06, 0.12, 0.2, 0, -0.5, 0.03, { c: DARK }); for (const s of [-1, 1]) B.box('beam', 0.1, 1.0, 0.14, s * 0.45, 0, 0, { c: DARK }).box('wood', 0.42, 0.9, 0.06, s * 0.76, 0, 0.06, { ry: s * 0.25, c: [0.5, 0.2, 0.12] }); B.pop(); };
    win(1.1, -1.98, PI); win(-1.1, 1.98, 0); for (const sx of [-1, 1]) { win(sx * 2.28, -0.95, sx * PI / 2); win(sx * 2.28, 0.95, sx * PI / 2); } B.box('wood', 1.0, 2.0, 0.1, 1.1, 2.5, 1.99, { c: [0.45, 0.16, 0.1] }).box('slab', 1.5, 0.3, 0.8, 1.1, 1.4, 2.35);
    for (const s of [-1, 1]) B.box('roof', 5.9, 0.16, 3.5, 0, 4.98, s * 1.36, { rx: s * 0.72 }).box('wood', 5.7, 0.08, 3.4, 0, 4.86, s * 1.36, { rx: s * 0.72, c: DARK }); B.box('roof', 6.0, 0.26, 0.4, 0, 6.14, 0);
    B.box('wood', 0.25, 0.25, 3.2, 0, 0.2 + axle - hh, -3.3, { c: DARK });
    for (const sx of [-1, 1]) B.tri('wood', [sx * 2.28, 4.15, -2], [sx * 2.28, 4.15, 2], [sx * 2.28, 6.0, 0], { c: [0.62, 0.46, 0.32], tile: 1.2 });
    addRect(t, hz, 2.8, 2.5, 0);
  }

  // (the wall outlets were removed with the solid wall: the side streams now simply rise in the mountains)

  // ---- the dam across the main river and the pump station that lifts water back into the reservoir: plain pale concrete, whose size is told only by small
  // things: a thin railing, a row of lamp posts, a service door
  {
    const RES = WATER + LIFT, LO = WATER + MID, top = RES + 3.6, bot = LO - 4, H = top - bot, CON = [0.84, 0.83, 0.8], TP_ = [0.9, 0.89, 0.86], hash = (a, b) => Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1, PC = [0.34, 0.325, 0.295], PT = [0.37, 0.355, 0.325], tone = (a, b) => PC.map(c => c * (0.95 + 0.1 * hash(a, b))); // (the shell's own tone, a little uneven from pour to pour)
    const mesh = (mat, pos, nor, col) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); if (col) g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); if (nor) g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); else g.computeVertexNormals(); B.add(mat, g); };
    const railing = (pts) => { for (let k = 0; k < pts.length; k++) { const [a, b] = [pts[k], pts[k + 1]]; B.at(new T.Matrix4()); B.at(frame(a.t, a.z, a.h, 0)); B.box('metalDark', 0.07, 1.05, 0.07, 0, 0.52, 0); if (!b) break; const dx = wrap(b.t - a.t) * R, dz = b.z - a.z, l = hypot(dx, dz); B.at(frame(a.t + dx / 2 / R, (a.z + b.z) / 2, a.h, Math.atan2(dx, dz))); for (const y of [0.55, 1.03]) B.box('metalDark', 0.05, 0.05, l, 0, y, 0); } };
    const post = (t, z, h) => { B.at(frame(t, z, h, 0)); B.cyl('metalDark', 0.05, 0.07, 3.2, 0, 1.6, 0, { seg: 6 }).box('metalDark', 0.36, 0.06, 0.36, 0, 3.3, 0).box('lampGlow', 0.26, 0.2, 0.26, 0, 3.16, 0); lamps.push({ p: new T.Vector3(0, 3.1, 0).applyMatrix4(B.base), t }); };
    // a block with a round-headed passage through it, standing at local z0..z1; the passage hw wide each way, its crown at yt
    const portal = (hwB, hw, y0, y1, yt, z0, z1, c) => { const q = new T.Shape(); q.moveTo(-hwB, y0); q.lineTo(-hw, y0); q.lineTo(-hw, yt - hw); q.absarc(0, yt - hw, hw, PI, 0, true); q.lineTo(hw, y0); q.lineTo(hwB, y0); q.lineTo(hwB, y1); q.lineTo(-hwB, y1); q.closePath(); const g = new T.ExtrudeGeometry(q, { depth: z1 - z0, bevelEnabled: false, curveSegments: 18 }); g.translate(0, 0, z0); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); B.add('tower', g, 0, 0, 0, { c }); };
    // the arch: one shell bowed toward the lake, leaning out a little at its crest, let into the rock at both ends
    const zA = DAMZ - 64, zB = DAMZ + 54, face = v => 2.4 + 2.4 * Math.pow(1 - v, 1.8) + 2.6 * v * v * v, p3 = (z, off, y, o = new T.Vector3()) => P(TD + (sag(z) + off) / R, z, y, o), up3 = -2.3;
    B.at(new T.Matrix4());
    // the overflow: fifteen of the shell's columns are cut down to a sill under the lake's level, and the water goes over it in four bays between piers
    const NCd = Math.round((zB - zA) / 2.5), NRd = 18, OC0 = 21, OC1 = 36, oz0 = lerp(zA, zB, OC0 / NCd), oz1 = lerp(zA, zB, OC1 / NCd), sill = top - 2 / NRd * H;
    { const pos = [], nor = [], col = [], nc = NCd, nr = NRd, V = [0, 1, 2, 3].map(() => new T.Vector3()), N = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), E = 0.4;
      const at = (z, v, o) => p3(z, face(v), top - v * H, o), nrm = (z, v) => { at(z + E, v, a); at(z - E, v, b); const dz = a.clone().sub(b); at(z, min(1, v + 0.01), a); at(z, max(0, v - 0.01), b); return N.crossVectors(dz, a.sub(b)).normalize(); };
      for (let c = 0; c < nc; c++) for (let r_ = 0; r_ < nr; r_++) { const z0 = lerp(zA, zB, c / nc), z1 = lerp(zA, zB, (c + 1) / nc), v0 = r_ / nr, v1 = (r_ + 1) / nr; if (c >= OC0 && c < OC1 && r_ < 2) continue; if (z1 > LOCKDZ - 3.4 && z0 < LOCKDZ + 3.4 && v1 * H > 5) continue; /* (the lock's chamber goes through) */ const tn = tone(Math.floor(c / 4), Math.floor(r_ / 2) + 0.5 * (Math.floor(c / 4) % 2)); const q = [[z0, v0], [z1, v0], [z1, v1], [z0, v0], [z1, v1], [z0, v1]]; for (const [z, v] of q) { at(z, v, V[0]); nrm(z, v); pos.push(V[0].x, V[0].y, V[0].z); nor.push(N.x, N.y, N.z); col.push(...tn); } }
      // (which way the face looks: downstream)
      { const d = new T.Vector3(cos(TD), sin(TD), 0); if (new T.Vector3(nor[0], nor[1], nor[2]).dot(d) < 0) { for (let k = 0; k < nor.length; k++) nor[k] *= -1; } const A = new T.Vector3().fromArray(pos, 0), B2 = new T.Vector3().fromArray(pos, 3), C2 = new T.Vector3().fromArray(pos, 6); if (B2.sub(A).cross(C2.sub(A)).dot(d) < 0) for (let k = 0; k < pos.length; k += 9) for (let e = 0; e < 3; e++) { const x = pos[k + 3 + e]; pos[k + 3 + e] = pos[k + 6 + e]; pos[k + 6 + e] = x; const y = nor[k + 3 + e]; nor[k + 3 + e] = nor[k + 6 + e]; nor[k + 6 + e] = y; } }
      mesh('tower', pos, nor, col);
      // the lake side, the road, its edges
      const strip = (o0, y0, o1, y1, c, k0 = 0, k1 = nc) => { const ps = []; for (let k = k0; k < k1; k++) { const z0 = lerp(zA, zB, k / nc), z1 = lerp(zA, zB, (k + 1) / nc); if (y0 < top - 3 && z1 > LOCKDZ - 3.4 && z0 < LOCKDZ + 3.4) continue; const A = p3(z0, o0, y0), B2 = p3(z1, o0, y0), C2 = p3(z1, o1, y1), D = p3(z0, o1, y1); for (const v of [A, C2, B2, A, D, C2]) ps.push(v.x, v.y, v.z); } const cl = []; for (let k = 0; k < ps.length / 3; k++) cl.push(...c); mesh('paint', ps, null, cl); };
      strip(up3, top - 14, up3, top, PC, 0, OC0); strip(up3, top - 14, up3, top, PC, OC1, nc); strip(up3, top - 14, up3, sill, PC, OC0, OC1); strip(up3, sill, face(2 / NRd), sill, PC, OC0, OC1); strip(4.7, top - 1.0, -2.3, top - 0.9, PC, OC0, OC1); strip(-2.8, top, 5.4, top, PT); strip(5.4, top, 5.4, top - 0.55, PT); strip(5.4, top - 0.55, 4.7, top - 1.0, PC); strip(-2.8, top - 0.55, -2.8, top, PT); strip(-2.3, top - 0.9, -2.8, top - 0.55, PC);
      const edge = off => { const o = []; for (let z = zA + 4; z <= zB - 2; z += 2.2) o.push({ t: TD + (sag(z) + off) / R, z, h: top }); return o; }; railing(edge(5.2)); railing(edge(-2.6));
      for (let z = zA + 8; z < zB - 4; z += 13) post(TD + (sag(z) + 4.8) / R, z, top);
      for (let z = zA; z < zB; z += 2.5) decks.push({ t: TD + (sag(z + 1.25) + 1.3) / R, hw: 4.0, z0: z, z1: z + 2.5, h0: top, h1: top, arch: 0 }); }
    // a service door with its little balcony
    for (const [z, v] of [[DAMZ + 34, 0.34], [DAMZ + 41, 0.62]]) { const y = top - v * H; B.at(frame(TD + (sag(z) + face(v)) / R, z, 0, PI / 2 + Math.atan(2 * 13 * (z - DAMZ) / 46 / 46))); B.box('winDark', 1.0, 2.1, 0.5, 0, y + 1.05, 0.05).box('metalDark', 2.6, 0.12, 1.3, 0, y, 0.7); for (const yy of [0.55, 1.0]) B.box('metalDark', 2.6, 0.05, 0.05, 0, y + yy, 1.3); for (const x of [-1.25, 0, 1.25]) B.box('metalDark', 0.05, 1.0, 0.05, x, y + 0.5, 1.3); }
    { // the piers that part the overflow into four bays, round-nosed toward the lake, and the water: one thick curtain over the sill, a swell to each bay at
      // its head, thrown clear of the face and down into the basin; a bank of boiling water along its foot
      const BAYS = 4, at = k => lerp(oz0, oz1, k / BAYS), yawAt = z => PI / 2 + Math.atan(2 * 13 * (z - DAMZ) / 46 / 46);
      for (let k = 0; k <= BAYS; k++) { const z = at(k) + (k == 0 ? 0.3 : k == BAYS ? -0.3 : 0), w = k == 0 || k == BAYS ? 2.2 : 1.5; B.at(frame(TD + sag(z) / R, z, 0, yawAt(z))); const h = top - 0.9 - (sill - 2.2), yc = sill - 2.2 + h / 2; B.box('tower', w, h, 10.2, 0, yc, 1.0, { c: PT }); B.cyl('tower', w / 2, w / 2, h, 0, yc, -4.1, { seg: 16, c: PT }); B.box('tower', w + 0.36, 0.5, 11, 0, top - 1.05, 0.9, { c: PC }); for (const sx of [-1, 1]) B.box('metalDark', 0.06, h - 2.2, 0.34, sx * (w / 2 + 0.01), yc + 0.8, 2.2); }
      const reach = 8.6, y1 = RES - 0.5, drop = y1 - (LO - 0.04), prof = []; // [off, y]: the sill's smooth back, the lip, the fall
      for (let k = 0; k <= 6; k++) { const u = k / 6; prof.push([lerp(-3.4, 4.9, u), RES + 0.04 - 0.62 * u * u]); } for (let k = 1; k <= 30; k++) { const u = k / 30, d = drop * u; prof.push([4.9 + 0.5 * u + reach * Math.sqrt(u * (0.16 + 0.84 * u)) * 0.96, y1 - 0.08 - d * (0.1 * u + 0.9 * u * u)]); }
      const Ls = [0]; for (let k = 1; k < prof.length; k++) Ls.push(Ls[k - 1] + hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1])); const L6 = Ls[6], LT_ = Ls[Ls.length - 1] - L6, m = 72, ps = [], uv = [], id = [], v = new T.Vector3(), cl = [];
      prof.forEach(([o, y], i) => { const f = max(0, (Ls[i] - L6) / LT_); for (let q = 0; q <= m; q++) { const x = q / m, bx = (x * BAYS) % 1, b_ = min(1, q == m ? 1 : bx), swell = sin(PI * (q == m ? 0 : b_)), edge = min(1, min(x, 1 - x) * 18), rd = Math.sqrt(1 - (1 - edge) ** 2), spread = 1.2 + 1.6 * f, z = lerp(oz0 + 1.1 - spread + 1.2, oz1 - 1.1 + spread - 1.2, x), rip = (0.16 * sin(x * 61 + 1.3) + 0.1 * sin(x * 113)) * min(1, f * 4), thick = (0.25 + 1.0 * Math.pow(swell, 0.6) * (1 - 0.55 * f) + 0.5 * f) * min(1, i / 6) * rd; p3(z, o + (i > 5 ? thick + rip - (1 - rd) * (0.6 + 1.4 * f) : 0), y + (i <= 6 ? 0.1 * swell * i / 6 : 0), v); ps.push(v.x, v.y, v.z); uv.push(x, 1 - f); cl.push(1, 1, 1); if (i < prof.length - 1 && q < m) { const e = i * (m + 1) + q; id.push(e, e + 1, e + m + 1, e + 1, e + m + 2, e + m + 1); } } });
      B.at(new T.Matrix4()); { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(ps, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); g.setIndex(id); g.computeVertexNormals(); B.add('fall', g); }
      const foot = prof[prof.length - 1][0] + 0.9, hs = (a, b) => Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1;
      for (let k = 0; k < 30; k++) { const u = (k + 0.5 * hs(k, 1)) / 29, z = lerp(oz0 - 0.6, oz1 + 0.6, u), row = k % 3, rad = (row == 1 ? 1.45 : 1.05) + 0.65 * hs(k, 2), off = foot + (row - 1) * 1.25 + 0.65 * hs(k, 3); B.at(frame(TD + (sag(z) + off) / R, z, LO - 0.22, hs(k, 4) * 6)); const g = new T.IcosahedronGeometry(rad, 2); g.scale(1.15, 0.56 + 0.18 * hs(k, 5), 1); B.add('fall', g, 0, 0.06 + 0.22 * hs(k, 6), 0, { c: [0.8, 0.8, 0.8] }); }
      for (const u of [0.16, 0.5, 0.84]) { const z = lerp(oz0, oz1, u), q = p3(z, foot + 0.6, LO); SPLASH.push({ t: Math.atan2(q.x, -q.y), z: q.z }); }
      for (let k = 0; k < 8; k++) { const z = lerp(oz0, oz1, (k + 0.5) / 8); smokes.push({ p: p3(z, foot + 0.4 + (k % 2) * 0.6, LO + 0.5), t: TD, mist: 0.24 }); } }
    for (let z = DAMZ - 24; z <= DAMZ + 18; z += 7) keepOut.push({ t: TD + (sag(z) + 10) / R, z, r: 7 });
    // the boats' lock, hidden in a plain block at the basin's far edge: only a round-headed mouth shows
    { const LT = TD + (sag(LOCKDZ) + 1) / R; B.at(frame(LT, LOCKDZ, 0, PI / 2)); for (const sx of [-1, 1]) B.box('tower', 2.4, top - bot, 17, sx * 5.3, bot + (top - bot) / 2, 1.4, { c: PC }); portal(6.5, 3.1, bot, top - 3, LO + 8.6, 8.4, 11.4, PC);
      const lk = lockAt(B, scene, mats, LT, LOCKDZ, LO, RES, RES + 2.0); lk.dam = 1; locks.push(lk); LOCKZ.push({ t: LT, z: LOCKDZ, dam: 1 }); keepOut.push({ t: LT, z: LOCKDZ, r: 8 }); 
      for (let k = 1; k < 5; k++) { const t = LT + k * 11 / R; keepOut.push({ t, z: raftZ(t), r: 4.5 }); } }
    { // seven falls off the fjord's far wall, tumbling from step to step
      for (const [tc, w] of [[3.205, 2.2], [3.262, 1.4], [3.281, 3.4], [3.335, 1.7], [3.352, 2.6], [3.41, 1.5], [3.44, 3.0]]) { const prof = []; let zt = riverZ(tc) - riverW(tc) - 1; const hAt = z => Math.max(terrain(tc - 0.8 / R, z), terrain(tc, z), terrain(tc + 0.8 / R, z)); let crest = -9, zc = zt; for (let z = zt; z > zt - 26; z -= 0.5) { const h = hAt(z); if (h > crest) { crest = h; zc = z; } } for (let z = zc + 1; z < zt + 6; z += 0.5) if (hAt(z) > 0.9 * (crest - RES) + RES) zc = z; if (crest < RES + 18) continue;
        let y = hAt(zc) + 0.25, zp = zc - 2.5; prof.push([zp, hAt(zp) + 0.25]); for (let z = zc; z < zt + 9 && y > RES + 0.05; z += 0.4) { const g = hAt(z) + 0.55; y = Math.max(g, prof.length > 1 ? prof[prof.length - 1][1] - 2.6 : y); y = Math.min(y, prof[prof.length - 1][1] - 0.02); prof.push([z, Math.max(y, RES + 0.04)]); }
        const L = [0]; for (let k = 1; k < prof.length; k++) L.push(L[k - 1] + hypot(prof[k][0] - prof[k - 1][0], prof[k][1] - prof[k - 1][1])); const T_ = L[L.length - 1];
        for (const [dz, ww, c] of [[0, 1, 1], [0.35, 0.8, 0.7], [0.7, 1.15, 0.4]]) { const m = 5, ps = [], uv = [], id = [], pv = new T.Vector3(); prof.forEach(([z, yy], k) => { const wk = w * ww * (0.7 + 0.5 * L[k] / T_ + 0.14 * sin(L[k] * 0.7 + tc * 90)); for (let q = 0; q <= m; q++) { const s_ = q / m * 2 - 1; P(tc + (s_ * wk + 0.5 * sin(L[k] * 0.31 + tc * 50)) / R, z + dz, yy + 0.12 * dz, pv); ps.push(pv.x, pv.y, pv.z); uv.push(q / m, 1 - L[k] / 40); if (k < prof.length - 1 && q < m) { const a = k * (m + 1) + q; id.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); } } });
          const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(ps, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(id); g.computeVertexNormals(); B.at(new T.Matrix4()); B.add('fall', g, 0, 0, 0, { c: [c, c, c] }); }
        const ze = prof[prof.length - 1][0]; for (let k = 0; k < 2; k++) smokes.push({ p: P(tc + (k - 0.5) * w / R, ze + 0.5, RES + 0.6, new T.Vector3()), t: tc, mist: 0.35 }); for (let z = zc; z < ze; z += 4) keepOut.push({ t: tc, z, r: w + 1.2 }); } }
    { // the fjord's other two ways, besides the walk at its foot: a plank road let into the far wall half way up, from the dam's crest out to the open lake, and a
      // stair up the near wall to its top, with a pavilion to look out from, and down to the crest again
      const lamp2 = (t, z, h) => { B.at(frame(t, z, h, 0)); B.box('beam', 0.1, 1.9, 0.1, 0, 0.95, 0, { c: DARK }).box('lampGlow', 0.24, 0.32, 0.24, 0, 1.98, 0).box('beam', 0.36, 0.06, 0.36, 0, 2.18, 0, { c: DARK }); lamps.push({ p: new T.Vector3(0, 1.9, 0).applyMatrix4(B.base), t }); };
      const faceOff = (t, z, h, side) => { let T_ = 0; for (let q = 3; q < 9; q += 1.5) T_ = Math.max(T_, terrain(t, z + side * q)); const dn = T_ - h; for (let k = TIERS.length - 1; k > 0; k--) if (dn > TIERS[k][1] + 1) return TIERS[k][0] + 0.35; return TIERS[0][0]; };
      const plank = (side, t0, t1, hF, W_, z0F) => { const n = Math.round(abs(t1 - t0) * R / 1.6), pt = []; for (let k = 0; k <= n; k++) { const t = lerp(t0, t1, k / n), h = hF(k / n), zs = z0F ? z0F(t) : side < 0 ? riverZ(t) - riverW(t) + 2 : pathZ(t) + 1.5; let z = zs; let ok = false; for (let q = 0; q < (z0F && W_ < 2.05 ? 40 : 70); q++) { if (inGorge(t) && z0F ? rim(t, z) > faceOff(t, z, h, side) + 0.2 : terrain(t, z) > h - 0.3) { ok = true; break; } z += side * 0.4; } pt.push({ t, h, z: z - side * 0.2, ok }); }
        for (let p = 0; p < 4; p++) for (let k = 1; k < n; k++) pt[k].z = side < 0 ? Math.max(pt[k].z, (pt[k - 1].z + pt[k + 1].z) / 2) : Math.min(pt[k].z, (pt[k - 1].z + pt[k + 1].z) / 2); // (bridging the clefts, never into the rock)
        for (let k = 0; k < n; k++) { const a = pt[k], b = pt[k + 1]; if (!a.ok || !b.ok || abs(a.z - b.z) > 3) continue; const za = a.z - side * W_ / 2, zb = b.z - side * W_ / 2, dx = wrap(b.t - a.t) * R, dz = zb - za, l = hypot(dx, dz), dh = b.h - a.h, tm = a.t + dx / 2 / R; B.at(frame(tm, (za + zb) / 2, (a.h + b.h) / 2, Math.atan2(dx, dz))); B.push(0, 0, 0, 0, -Math.atan2(dh, l)); const st = abs(dh) > 0.28 * l;
          if (st) for (let q = 0; q < 3; q++) B.box('wood', W_, 0.12, l / 3 + 0.12, 0, -0.06, (q - 1) * l / 3, { c: q % 2 ? [0.78, 0.58, 0.4] : [0.7, 0.51, 0.35] }); else B.box('wood', W_, 0.14, l + 0.14, 0, -0.07, 0, { tile: 1.4, c: k % 2 ? [0.78, 0.58, 0.4] : [0.7, 0.51, 0.35] });
          const o = (dx >= 0 ? 1 : -1) * side * (W_ / 2 - 0.08); B.box('beam', 0.1, 0.1, l + 0.1, o, 0.95, 0, { c: DARK }).box('beam', 0.07, 0.07, l + 0.1, o, 0.5, 0, { c: DARK }).box('beam', 0.12, 1.0, 0.12, o, 0.45, 0, { c: DARK }); B.pop();
          if (k % 2 == 0) for (const s_ of [0]) { B.push(0, 0, 0, 0); B.box('beam', 0.16, 3.2, 0.16, -o * 0.1, -1.2, 0, { rz: (dx >= 0 ? -1 : 1) * side * 0.75, c: DARK }); B.pop(); }
          decks.push({ t: tm, hw: abs(dx) / 2 + 0.25, z0: min(za, zb) - W_ / 2, z1: max(za, zb) + W_ / 2, h0: (a.h + b.h) / 2, h1: (a.h + b.h) / 2, arch: 0, wall: 1 }); if (k % 4 == 1) keepOut.push({ t: a.t, z: a.z, r: 2.2 }); if (k % 7 == 3) lamp2(a.t, za - side * (W_ / 2 - 0.3), a.h); } return pt; };
      const ease = (u, a, b) => sm(a, b, u);
      // the gorge: a stair up its near cliff from the walk, plank roads along two of the slots, and bridges from one block of the tableland to the next
      plank(-1, 2.3, 2.535, u => lerp(terrain(2.3, pathZ(2.3) - 5.5) + 0.15, terrain(2.535, 44) + 0.1, min(1, u / 0.97)), 2.1, t => pathZ(t) - 2);
      const topAt = (i, sd, t) => Math.max(...[6, 7, 8].map(q => terrain(t, chZ[i](t) + sd * (chW(i, t) + q)))) + 0.1, wl = t => waterLevel(t, chZ[0](t));
      plank(-1, 2.43, 2.815, u => lerp(topAt(1, -1, 2.43), wl(2.8) + 1.3, min(1, u / 0.93)), 1.7, t => chZ[1](t)); // (from the tops down to the lake)
      for (const [tc, i] of [[2.46, 1], [2.55, 1], [2.64, 1], [2.48, 0], [2.6, 0]]) { let best = null; for (let t = tc - 0.04; t <= tc + 0.04; t += 0.004) { const zc = chZ[i](t), hw = chW(i, t) + 8; let za = zc - hw, zb = zc + hw; const h0 = terrain(t, za), h1 = terrain(t, zb); if (min(h0, h1) < wl(t) + 12) continue; while (terrain(t, za + 0.4) > h0 - 2 && za < zc) za += 0.4; while (terrain(t, zb - 0.4) > h1 - 2 && zb > zc) zb -= 0.4; const sc = abs(h0 - h1) + 0.15 * (zb - za) + 20 * abs(t - tc); if (abs(h0 - h1) < 5 && zb - za < 46 && !ROPES.some(o => abs(o.t - t) * R < 14 && (o.i == i)) && (!best || sc < best.sc)) best = { sc, i, t, za: za - 0.6, zb: zb + 0.6, h0: terrain(t, za - 0.8) + 0.08, h1: terrain(t, zb + 0.8) + 0.08 }; } if (best) ROPES.push(best); } // (slung where the two rims stand level and near)
      buildCliffHouses(B, { colliders, keepOut, ROPES }); beetle = buildBeetle(scene, mats, B, { colliders, keepOut, smokes });
      for (const r_ of ROPES) { decks.push({ t: r_.t, hw: 0.8, z0: r_.za, z1: r_.zb, h0: r_.h0, h1: r_.h1, arch: -SAG * (r_.zb - r_.za), rope: 1 }); lamp2(r_.t + 1.9 / R, r_.za - 0.6, terrain(r_.t + 1.9 / R, r_.za - 0.6)); keepOut.push({ t: r_.t, z: r_.za, r: 3 }, { t: r_.t, z: r_.zb, r: 3 }); }
      for (let i = 0; i < 2; i++) for (let k = 0; k < 7; k++) { const t = 2.36 + i * 0.02 + k * 0.062, sd = (k + i) % 2 ? 1 : -1; if (t > 2.8) continue; let z = chZ[i](t) + sd * 2; while (rim(t, z) < 0.1 && abs(z - chZ[i](t)) < 16) z += sd * 0.2; if (abs(z - chZ[i](t)) > 15) continue; const h = waterLevel(t, z) + 4.2; // lanterns on brackets out of the slots' walls, for the rafts below
        B.at(frame(t, z - sd * 0.5, h, 0)); B.box('beam', 0.12, 0.12, 1.8, 0, 0, 0, { c: DARK }).box('beam', 0.09, 0.09, 0.8, 0, -0.35, sd * 0.3, { rx: sd * 0.8, c: DARK }).box('beam', 0.04, 0.4, 0.04, 0, -0.22, -sd * 0.75, { c: DARK }).box('beam', 0.4, 0.06, 0.4, 0, -0.42, -sd * 0.75, { c: DARK }).box('lampGlow', 0.28, 0.4, 0.28, 0, -0.66, -sd * 0.75); lamps.push({ p: new T.Vector3(0, -0.9, -sd * 0.75).applyMatrix4(B.base), t }); }
      B.at(new T.Matrix4()); }
    { // a boom of floats across the water before the dam, open where boats head for the lock
      const FLT = new T.CapsuleGeometry(0.2, 1.1, 3, 10).rotateX(PI / 2).scale(1, 0.85, 1), RPE = new T.CylinderGeometry(0.03, 0.03, 2.2, 5).rotateX(PI / 2);
      for (let k = 0, tb = TD - 0.085; k < 44; k++) { const z = riverZ(tb) - 48 + k * 2.2; if (terrain(tb, z) > RES - 0.6 || abs(z - raftZ(tb)) < 7) continue; B.at(frame(tb, z, RES - 0.07, 0)); B.add('paint', FLT.clone(), 0, 0, 0, { c: k % 2 ? [0.52, 0.22, 0.11] : [0.62, 0.58, 0.5] }).add('paint', RPE.clone(), 0, 0.06, 0, { c: [0.14, 0.12, 0.1] }); } }
    B.at(new T.Matrix4());
  }

  { // the stair of bowls on the first side stream: thick rims of warm stone, each with a low place where the water slides over into the next, on the other side;
    // a stair of flat stones climbs the bank beside it
    const TOPC = [0.47, 0.4, 0.28], OUTA = [0.385, 0.315, 0.21], OUTB = [0.33, 0.27, 0.18], INN = [0.4, 0.34, 0.24], FLO = [0.46, 0.43, 0.34], hs = (a, b) => Math.abs(Math.sin(a * 12.9898 + b * 78.233) * 43758.5453) % 1, Pq = pools();
    Pq.forEach((p, kk) => { B.at(frame(p.t, p.z, p.lv, 0)); const n = 72, pos = [], col = [], quad = (a, b, c, d, k) => { for (const v of [a, b, c, a, c, d]) { pos.push(...v); col.push(...k); } }, dA = a => Math.atan2(sin(a - p.lip), cos(a - p.lip)), gap = a => 1 - sm(p.lw, p.lw + 0.16, abs(dA(a)));
      const at = (a, out, y) => { const r_ = poolR(p, a), x = cos(a) * p.rx * r_, z = sin(a) * p.rz * r_, l = hypot(x, z); return [x * (1 + out / l), y, z * (1 + out / l)]; }, top = a => lerp(0.4 + 0.12 * sin(5 * a + p.s) + 0.08 * sin(9 * a), -0.05, gap(a)), wd = a => 0.95 + 0.3 * sin(3 * a + p.s) + 0.15 * sin(7 * a), dn = -(p.drop + 2.6);
      for (let k = 0; k < n; k++) { const a = k / n * TAU, b = (k + 1) / n * TAU, ya = top(a), yb = top(b), wa = wd(a), wb = wd(b), jf = x => 0.2 + 0.16 * sin(7 * x + p.s * 3) + 0.08 * sin(17 * x + kk), ja = jf(a), jb = jf(b), my = -0.95, sk = x => 0.5 + 0.32 * sin(11 * x + p.s * 5) + 0.18 * sin(29 * x + kk * 2), oc = (x, d) => OUTB.map((c, q) => lerp(c, OUTA[q], sk(x)) * d); // (worn smooth, with long soft streaks down it, as stone that water has built)
        for (let q = 0; q < 3; q++) { const f0 = q / 3, f1 = (q + 1) / 3, fl = f => -1.2 + 0.35 * f * f, pp = (ang, f) => { const e = at(ang, 0, fl(f)); return [e[0] * f, e[1], e[2] * f]; }; quad(pp(b, f1), pp(a, f1), pp(a, f0), pp(b, f0), FLO.map(x => x * (0.93 + 0.12 * hs(k + q * 50, kk)))); }
        quad(at(b, 0, -0.85), at(b, 0, yb), at(a, 0, ya), at(a, 0, -0.85), INN); quad(at(a, 0, ya), at(b, 0, yb), at(b, wb, yb - 0.05), at(a, wa, ya - 0.05), TOPC);
        quad(at(a, wa, ya - 0.05), at(b, wb, yb - 0.05), at(b, wb + 0.18 + jb, my), at(a, wa + 0.18 + ja, my), oc(a, 0.94)); quad(at(a, wa + 0.18 + ja, my), at(b, wb + 0.18 + jb, my), at(b, wb + 0.2 + 1.3 * jb, dn), at(a, wa + 0.2 + 1.3 * ja, dn), oc(a, 0.8)); }
      // (whichever way the quads were wound, outward is up and out)
      { const A = new T.Vector3(...at(0, 0, 0)), q0 = at(0, 0, top(0)), q1 = at(TAU / n, 0, top(TAU / n)), q2 = at(TAU / n, 1, top(TAU / n)); const nn = new T.Vector3(q1[0] - q0[0], q1[1] - q0[1], q1[2] - q0[2]).cross(new T.Vector3(q2[0] - q0[0], q2[1] - q0[1], q2[2] - q0[2])); if (nn.y < 0) for (let k = 0; k < pos.length; k += 9) for (let e = 0; e < 3; e++) { const x = pos[k + 3 + e]; pos[k + 3 + e] = pos[k + 6 + e]; pos[k + 6 + e] = x; } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); B.add('paint', crease(g, 40));
      for (const [dd, c, w2] of [[0, 1, 0.04], [0.2, 0.6, -0.03]]) { const m = 12, rows = [[-0.4, 0.02], [0.35, 0.03], [0.95, 0.02]], ps = [], uv = [], id = []; for (let k = 1; k <= 7; k++) rows.push([1.3 + 0.55 * Math.sqrt(k / 7), -0.02 - (p.drop + 0.08) * (k / 7) ** 1.3]);
        rows.forEach(([o, y], i) => { for (let k = 0; k <= m; k++) { const a = p.lip + (p.lw + 0.08 + w2) * (k / m * 2 - 1); ps.push(...at(a, o + dd + (i > 2 ? 0.12 * sin(a * 21) : 0), y + 0.03)); uv.push(k / m, 1 - (i < 3 ? i * 0.04 : 0.1 + (i - 2) / 7 * p.drop / 9)); if (i < rows.length - 1 && k < m) { const b = i * (m + 1) + k; id.push(b, b + 1, b + m + 1, b + 1, b + m + 2, b + m + 1); } } });
        const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.Float32BufferAttribute(ps, 3)); fg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); fg.setIndex(id); fg.computeVertexNormals(); B.add('fall', fg, 0, 0, 0, { c: [c, c, c] }); }
      // a flat-topped ledge of rock fills the corner outside, between this bowl and the next on its side; a round stone or two on it
      { const ox = p.sd * (p.rx * 0.62 + 3.8), oz = p.rz * 0.95, g2 = facetRock(kk % 5 + 1).clone(); g2.rotateY(kk * 1.9); g2.computeBoundingBox(); const bb = g2.boundingBox.getSize(new T.Vector3()); g2.scale(6.4 / bb.x, 3.6 / bb.y, 5.4 / bb.z); g2.deleteAttribute('color'); if (!g2.attributes.uv) g2.setAttribute('uv', new T.BufferAttribute(new Float32Array(g2.attributes.position.count * 2), 2)); B.add('tower', g2, ox, -1.9, oz, { c: kk % 3 ? OUTA : [0.42, 0.35, 0.24] }); }
      keepOut.push({ t: p.t, z: p.z, r: p.rx + 1.5 }); });
    { const f = falls[0], zA = Pq[0].z - 6, zB = Pq[Pq.length - 1].z + 4; let n = 0; for (let z = zB; z > zA; z -= n % 9 == 0 ? 1.8 : 0.7) { const x = fallC(f, z) - 14.6 + 1.7 * sin(z * 0.28), t = f.t + x / R, yaw = Math.atan(1.7 * 0.28 * cos(z * 0.28)); B.at(frame(t, z, terrain(t, z) + 0.02, yaw));
      if (n % 9 == 0) B.cyl('slab', 1.5, 1.65, 0.4, 0, 0, -0.5, { seg: 9, c: [0.93, 0.86, 0.72] }); else B.box('slab', 2.3 + 0.25 * sin(n * 1.7), 0.4, 0.84, 0.12 * sin(n * 2.3), 0, 0, { c: n % 3 ? [0.9, 0.82, 0.67] : [0.84, 0.76, 0.62] }); if (n % 18 == 9) lamp(B, lamps, t - 2.1 / R, z, 0); if (n % 3 == 0) keepOut.push({ t, z, r: 1.9 }); n++; } }
    B.at(new T.Matrix4()); }
  // ---- the great ginkgo's island in the lake, a small pavilion on another
  // mountain trails: stone steps where the track is steep, lanterns along it, a seat and lantern at each rest spot, a pavilion on each summit
  // a flat stone with a worn, uneven outline
  const flag = (w, d, h, sd) => { const q = new T.Shape(), n = 9, hs = k => Math.abs(Math.sin((k + 1) * 12.9898 + sd * 78.233) * 43758.5453) % 1; for (let k = 0; k <= n; k++) { const a = (k % n) / n * TAU + 0.25 * (hs(k % n) - 0.5), r_ = 0.5 * (0.88 + 0.16 * hs(k % n + 20)), c = cos(a), s_ = sin(a), sq = 1 / Math.pow(Math.pow(abs(c), 3.2) + Math.pow(abs(s_), 3.2), 1 / 3.2), x = c * sq * r_ * w, y = s_ * sq * r_ * d; k ? q.lineTo(x, y) : q.moveTo(x, y); } const g = new T.ExtrudeGeometry(q, { depth: h - 0.08, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.045, bevelSegments: 1, curveSegments: 1 }); g.rotateX(-PI / 2); g.translate(0, -h + 0.04, 0); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return g; };
  const FLAGC = [[0.78, 0.74, 0.66], [0.72, 0.69, 0.63], [0.82, 0.77, 0.67], [0.7, 0.66, 0.58]];
  for (const tr of TRAILS) { const P_ = tr.pts;
    for (let n = 1; n < P_.length - (tr.view ? 5 : 1); n++) { const [t0, z0] = P_[n - 1], [t1, z1] = P_[n + 1], h0 = terrain(t0, z0), h1 = terrain(t1, z1), dS = wrap(t1 - t0) * R, dZ = z1 - z0, L = hypot(dS, dZ), g = abs(h1 - h0) / max(L, 1e-3), yaw = Math.atan2(dS, dZ);
      const hs = k => Math.abs(Math.sin((n + 1) * 91.17 + k * 37.7) * 24634.6345) % 1, ch = FLAGC[Math.floor(hs(9) * 4)], hh = terrain(P_[n][0], P_[n][1]);
      if (g > 0.2) { B.at(frame(P_[n][0], P_[n][1], hh + 0.1, yaw + 0.16 * (hs(1) - 0.5))); B.add('slab', flag(2.1 + 0.5 * hs(2), 1.12 + 0.12 * hs(3), 0.42, n), 0.22 * (hs(4) - 0.5), 0, 0, { c: ch }); } // a flight of broad flat stones
      else if (n % 2 == 0) { for (const sx of hs(5) < 0.4 ? [0] : [-1, 1]) { const w = sx ? 0.85 + 0.3 * hs(6 + sx) : 1.5 + 0.4 * hs(7), ox = sx * (0.52 + 0.1 * hs(8 + sx)); B.at(frame(P_[n][0], P_[n][1], hh + 0.05, yaw + 0.5 * (hs(10 + sx) - 0.5))); B.add('slab', flag(w, 0.8 + 0.35 * hs(11 + sx), 0.2, n * 3 + sx), ox, 0, 0.25 * (hs(12 + sx) - 0.5), { c: ch }); } } // stepping stones where it is level
      if (n > 6 && n < P_.length - 7 && n % 5 == 0) { const [ta, za] = P_[n - 5], [tb, zb] = P_[n + 5], d1 = Math.atan2(wrap(P_[n][0] - ta) * R, P_[n][1] - za), d2 = Math.atan2(wrap(tb - P_[n][0]) * R, zb - P_[n][1]), dt_ = wrap(d2 - d1); if (abs(dt_) > 0.5) { const sd = dt_ > 0 ? -1 : 1, ox = cos(yaw) * 2.2 * sd, oz = -sin(yaw) * 2.2 * sd, tt = P_[n][0] + ox / R, zz = P_[n][1] + oz; B.at(frame(tt, zz, terrain(tt, zz) - 0.35, hs(13) * 6)); const g_ = new T.IcosahedronGeometry(0.85 + 0.35 * hs(14), 1); g_.scale(1.2, 0.85, 0.95); g_.setAttribute('uv', new T.BufferAttribute(new Float32Array(g_.attributes.position.count * 2), 2)); B.add('slab', g_, 0, 0.35, 0, { c: FLAGC[3] }); colliders.push({ t: tt, z: zz, r: 0.9 }); } } // a round stone on the outside of every bend
      if (n % 26 == 13 && !(tr.view && n > P_.length - 22)) { const sd = n % 52 == 13 ? 1 : -1, ox = cos(yaw) * 1.9 * sd, oz = -sin(yaw) * 1.9 * sd; lamp(B, lamps, P_[n][0] + ox / R, P_[n][1] + oz, yaw); colliders.push({ t: P_[n][0] + ox / R, z: P_[n][1] + oz, r: 0.2 }); } }
    for (const q of tr.rests) { B.at(frame(q[0], q[1], terrain(q[0], q[1]), 0)); B.box('slab', 1.8, 0.45, 0.5, 0, 0.22, 1.6, { c: [0.7, 0.68, 0.62] }).box('slab', 0.4, 0.4, 0.4, -0.6, 0.0, 1.6, { c: [0.6, 0.58, 0.54] }).box('slab', 0.4, 0.4, 0.4, 0.6, 0.0, 1.6, { c: [0.6, 0.58, 0.54] }); lamp(B, lamps, q[0] + 2 / R, q[1] - 1, 0); }
    const sm_ = tr.summit; B.at(frame(sm_[0], sm_[1], terrain(sm_[0], sm_[1]) - 0.1, Math.atan2(wrap(sm_[0] - P_[max(0, P_.length - 12)][0]) * R, sm_[1] - P_[max(0, P_.length - 12)][1])));
    if (tr.view) { wreath(B, sm_[0], sm_[1], terrain, 1.35); posies(B, terrain, (t, z) => trailDist(t, z) > 2.2 && abs(terrain(t + 0.004, z) - terrain(t - 0.004, z)) < 1.6); }
    else { B.box('slab', 9, 0.6, 9, 0, -0.2, 0, { c: [0.72, 0.7, 0.64], tile: 2.5 }); pavilion(B, r, 4, 4, 1, lamps); colliders.push({ t: sm_[0], z: sm_[1], r: 3.2 }); }
    B.at(new T.Matrix4()); fixed.push({ t: sm_[0], z: sm_[1], r: 8 }); }
  // landmarks seen from far off, one per reach, so there is always something on the skyline to walk toward
  const LANDMARKS = [];
  { const slopeAt = (t, z) => { const d = 3; return Math.atan(hypot((terrain(t + d / R, z) - terrain(t - d / R, z)) / (2 * d), (terrain(t, z + d) - terrain(t, z - d)) / (2 * d))) * 57.3; };
    const best = (t0, t1, zf, maxSl) => { let b = null; for (let t = t0; t < t1; t += 0.006) for (const z of zf(t)) { const h = terrain(t, z); if (slopeAt(t, z) > maxSl || h < waterLevel(t, z) + 1.5 || blocked(t, z, 9)) continue; if (!b || h > b.h) b = { t, z, h }; } return b; };
    const range = (a, b, st = 3) => { const o = []; for (let z = a; z <= b; z += st) o.push(z); return o; };
    const peak = best(0.05, 0.42, t => range(-HW + 22, riverZ(t) - riverW(t) - 24), 24); // a stone pagoda on a summit of the snowy range
    if (peak) { B.at(frame(peak.t, peak.z, peak.h - 0.8, 0.3)); pagoda(B, r, 7); fixed.push({ t: peak.t, z: peak.z, r: 10 }); colliders.push({ t: peak.t, z: peak.z, r: 9 }); LANDMARKS.push(['pagoda', peak]); }
    const marsh = best(2.0, 2.45, t => range(riverZ(t) - riverW(t) - 22, riverZ(t) - riverW(t) - 8, 2), 10); // a watchtower over the reeds
    if (marsh) { B.at(frame(marsh.t, marsh.z, marsh.h - 0.6, 0.9)); B.cyl('stone', 4.2, 4.8, 7, 0, 2.5, 0, { seg: 8, tile: 3, c: [0.78, 0.76, 0.72] }); B.at(frame(marsh.t, marsh.z, marsh.h + 5.4, 0.9)); pagoda(B, r, 3); fixed.push({ t: marsh.t, z: marsh.z, r: 10 }); colliders.push({ t: marsh.t, z: marsh.z, r: 8.5 }); LANDMARKS.push(['tower', marsh]); }
    // a temple hung on the gorge wall: a deep timber platform on long struts out over the cliff, lit at night
    { let b = null; for (let t = TD + 0.1; t < TD + 0.45; t += 0.004) { const rz = riverZ(t), w = riverW(t); for (let z = rz - w - 8; z > rz - w - 30; z -= 1) { const h = terrain(t, z), sl = slopeAt(t, z); if (sl < 45 || h < 14 || blocked(t, z, 10)) continue; const sc = h + 0.6 * sl; if (!b || sc > b.sc) b = { t, z, h, sc }; } }
      if (b) { const ins = 7; B.at(frame(b.t, b.z - 3, b.h - 0.2, 0)); // facing the river (+z)
        B.box('beam', 14, 0.5, 11, 0, 0, ins - 4, { c: [0.32, 0.2, 0.14] });
        for (let x = -6; x <= 6; x += 3) for (let k = 0; k < 2; k++) { const zz = ins - 4 + 4.5 - k * 2.2, L = 9 + 3 * k; B.box('beam', 0.35, L, 0.35, x, -L / 2 * 0.9, zz - L * 0.22, { rx: -0.45, c: [0.45, 0.16, 0.12] }); }
        B.box('beam', 14.2, 0.18, 0.18, 0, 1.0, ins + 1.4, { c: [0.45, 0.16, 0.12] }); for (let x = -7; x <= 7; x += 1.4) B.box('beam', 0.12, 1, 0.12, x, 0.5, ins + 1.4, { c: [0.45, 0.16, 0.12] });
        B.push(0, 0.25, ins - 5.5, 0); pavilion(B, r, 8, 5, 2, lamps); B.pop();
        fixed.push({ t: b.t, z: b.z, r: 9 }); LANDMARKS.push(['cliff temple', b]); }
      B.at(new T.Matrix4()); }
    B.at(new T.Matrix4()); }
  {
  { // the island of the great ginkgo, a mound of earth: a small landing, a few flat stones up through the grass, lanterns hung in the boughs (the tree: ginkgo.js, veg.js)
    const G_ = GINKGO, wl = waterLevel(G_.t, G_.z);
    { let zs = G_.z + 12; while (zs < G_.z + 34 && terrain(G_.t, zs) > wl + 0.25) zs += 0.25; B.at(frame(G_.t, zs, wl, 0)); B.box('wood', 2.6, 0.14, 6.4, 0, 0.5, 1.6, { tile: 1.6 }); for (const sx of [-1, 1]) for (const zz of [-0.8, 1.8, 4.5]) B.cyl('beam', 0.11, 0.13, 3.4, sx * 1.25, -0.5, zz, { seg: 8, c: DARK });
      for (let k = 0; k < 9; k++) { const z = zs - 1.4 - k * 1.25, t = G_.t + (0.5 * sin(k * 0.9) + (k % 2 ? 0.2 : -0.2)) / R; B.at(frame(t, z, terrain(t, z) - 0.02, 0.5 * sin(k * 2.1))); B.box('slab', 1.25 + 0.25 * sin(k * 1.7), 0.22, 0.85, 0, 0, 0, { c: [0.78, 0.76, 0.7] }); }
      lamp(B, lamps, G_.t + 2.0 / R, zs - 1.2, 0); }
    const f = ginkgoForm(); B.at(frame(G_.t, G_.z, terrain(G_.t, G_.z) - 0.15, 0));
    f.hang.forEach((p, k) => { const L = 2.2 + 3.6 * ((k * 0.618) % 1), x = p.x * f.K, y = p.y * f.K, z = p.z * f.K, s_ = 0.8 + 0.5 * ((k * 0.377) % 1); B.cyl('beam', 0.03, 0.03, L, x, y - L / 2, z, { seg: 5, c: DARK }); B.cyl('lampGlow', 0.42 * s_, 0.34 * s_, 1.15 * s_, x, y - L - 0.5 * s_, z, { seg: 8, c: [1, 0.55, 0.28] }).cyl('beam', 0.3 * s_, 0.4 * s_, 0.14, x, y - L + 0.1, z, { seg: 8, c: DARK }); if (k % 9 == 0) lamps.push({ p: new T.Vector3(x, y - L, z).applyMatrix4(B.base), t: G_.t, w: 1.6 }); });
    colliders.push({ t: G_.t, z: G_.z, r: 5.4 }); fixed.push({ t: G_.t, z: G_.z, r: 15 }); B.at(new T.Matrix4()); }
    const t2 = 3.08, z2 = riverZ(3.08) + 31; B.at(frame(t2, z2, terrain(t2, z2) - 0.5, 1.1)); pavilion(B, r, 4.4, 4.4, 1, lamps); colliders.push({ t: t2, z: z2, r: 6.5 }); }

  // ---- Jiangnan water town along the near shore of the lake: a row of whitewashed shop-houses on stone plinths behind the path, facing the water
  waterTown(scene, mats, { blocked, addRect, lamps, smokes });

  // ---- spray where the rapids step down through the gorge
  { const rr = rng(77); for (const [st] of STEPS) { const rz = riverZ(st), w = riverW(st); // rock sills: a broken line of boulders across each step
      for (let k = 0; k < 9; k++) { if (rr() < 0.3) continue; const z = rz + (k / 8 * 2 - 1) * (w + 0.5), sc = 0.6 + rr() * 0.9, g = facetRock(k * 7 + 3).clone(); g.setAttribute("uv", new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.scale(sc * 1.3, sc * 1.1, sc); B.at(frame(st + (stepArc(st, z) + (rr() - 0.5) * 1.2) / R, z, WATER + riverLift(st - 0.017) - 0.05, rr() * TAU)); if (abs(z - raftZ(st)) > 2.1 + sc * 1.4) B.add('paint', g, 0, 0, 0); } /* (the middle of the stream left open for the raft) */ /* (vertex-coloured: a normal-mapped stone material needs real uvs) */
      B.at(new T.Matrix4()); } } // (no puffs of steam over the little weirs: they stood up as white posts)
  { const span = (G1 - 0.02 - G0) / 8; for (let k = 0; k < 8; k++) for (let i = 0; i < 2; i++) { const t = G0 + (k + 0.72) * span; if (k == 0 && i) continue; for (const sd of [-1, 1]) { const z = chZ[i](t) + sd * chW(i, t) * 0.62; smokes.push({ p: P(t, z, waterLevel(t, z) + 0.3, new T.Vector3()), t, mist: 0.36 }); } } } // (spray at the foot of every rapid in the gorge's two ways)

  // ---- spoke stations
  for (const s of sites.filter(s => s.k == 's')) {
    const fm = frame(s.t, s.z, s.h - 0.2, 0, 1.6); B.at(fm);
    const L = (R - s.h - (abs(s.z) < 26 ? 26.1 : 2.6)) / 1.6; // near the sun the top stops 25 m from the axis, on the hoop
    B.cyl('slab', 3.3, 3.6, 0.5, 0, -0.05, 0, { seg: 8, tile: 5, c: [0.5, 0.47, 0.41] }).cyl('slab', 2.7, 2.8, 0.3, 0, 0.3, 0, { seg: 8, tile: 5, c: [0.6, 0.56, 0.49] }); // (a plinth of warm grey stone, not a white concrete disc glaring through the trees)
    B.cyl('tower', 0.8, 0.8, L, 0, L / 2 + 0.8, 0, { seg: 20, tile: 4, c: [0.5, 0.42, 0.31] }); // (a slender bronze shaft in the painted light, so the air softens it with distance like the land behind it)
    B.cyl('tower', 1.6, 2.1, 2.6, 0, 1.6, 0, { seg: 16, tile: 4, c: [0.46, 0.39, 0.29] }); // (a plain bronze foot flaring into the plinth, no industrial drum with lit windows, rails and strips)
    for (let y = 24; y < L; y += 24) B.add('tower', new T.TorusGeometry(0.95, 0.1, 6, 24).rotateX(PI / 2), 0, y, 0, { c: [0.7, 0.58, 0.4] });
    if (abs(s.z) < 26) { // near the sun the tower cannot reach the axle through the turning rings: it lands on a fixed bronze hoop round the sun, which is braced to the axle beyond it
      B.at(new T.Matrix4()); const zh = s.z, rh = 24.4; if (!buildWorld.hoop) { buildWorld.hoop = 1; B.add('frameNS', new T.TorusGeometry(rh, 1.1, 8, 96), 0, 0, zh); }
      const a0 = new T.Vector3(), a1 = new T.Vector3(), mid = new T.Vector3(), dir = new T.Vector3(), q = new T.Quaternion();
      for (let i = 0; i < 2; i++) for (const sg of [-1, 1]) { const ang = (i - 0.5) * 0.5 + s.t; a0.set(rh * sin(ang), -rh * cos(ang), zh); a1.set((sg > 0 ? 4.2 : 2.6) * sin(ang), -(sg > 0 ? 4.2 : 2.6) * cos(ang), zh + sg * 34); dir.subVectors(a1, a0); const len = dir.length(); mid.addVectors(a0, a1).multiplyScalar(0.5);
        const g = new T.CylinderGeometry(0.45, 0.45, len, 8); q.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()); g.applyQuaternion(q); B.add('frameNS', g, mid.x, mid.y, mid.z); }
      if (zh > -1 && !buildWorld.collar) { buildWorld.collar = 1; B.cyl('frameNS', 3.6, 3.6, 3, 0, 0, zh - 34, { seg: 16, rx: PI / 2 }); B.add('frameNS', new T.TorusGeometry(4.2, 0.55, 8, 48), 0, 0, zh + 34); } // (the front one an open ring, held by its braces)
      B.at(fm); }
    if (abs(s.z) >= 26) { B.at(new T.Matrix4()); B.cyl('frameNS', 4.4, 4.4, 9, 0, 0, s.z, { seg: 16, rx: PI / 2 }).cyl('frameNS', 5.2, 5.2, 1.2, 0, 0, s.z + 3.6, { seg: 16, rx: PI / 2 }).cyl('frameNS', 5.2, 5.2, 1.2, 0, 0, s.z - 3.6, { seg: 16, rx: PI / 2 }); B.at(fm); }
    colliders.push({ t: s.t, z: s.z, r: 5.8 });
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.3, t = s.t + cos(a) * 12.8 / R, z = s.z + sin(a) * 12.8; lamp(B, lamps, t, z, Math.atan2((s.t - t) * R, s.z - z)); B.at(fm); colliders.push({ t, z, r: 0.2 }); }
  }

  // ---- bronze-and-glass wheel (world space): opaque bronze drum under the land, glazed end walls and vault, spoked front wheel
  B.at(new T.Matrix4());
  const WH = 64, WT = R - WH, HS = [3.2, 18, 33, 48, WH];
  B.band('hull', R + 4, -HW - 1.2, R + 4, HW + 1.2, { tile: 8, flip: 1 });
  for (const z of [-HW - 1.2, -HW / 2, 0, HW / 2, HW + 1.2]) B.add('frameNS', new T.TorusGeometry(R + 4, 1.3, 6, 240), 0, 0, z);
  for (let i = 0; i < 48; i++) { B.at(frame(i / 48 * TAU, 0, -4.6)); B.box('frameNS', 1.2, 1.2, W + 2.4, 0, 0, 0); }
  B.at(new T.Matrix4());
  for (const s of [-1, 1]) {
    const zf = s * (HW + 0.6), fl = s < 0 ? 1 : 0;
    B.band('hull', R + 4, s * HW, R - 3.2, s * HW, { tile: 6, flip: fl }).band('hull', R - 3.2, s * HW, R - 3.2, s * (HW + 1.2), { flip: fl }).band('hull', R - 3.2, s * (HW + 1.2), R + 4, s * (HW + 1.2), { tile: 8, flip: fl });
    // the end wall is a full glazed disc from the rim to the axis: the habitat is one closed drum, not a tube
    B.band('glass', R - 3.2, zf - s * 0.02, 0.5, zf - s * 0.02, {}); // (a hair inside the rim plane, where the light counts as the drum's: insideF ends exactly at zf)
    for (const h of HS) B.add('strut', new T.TorusGeometry(R - h, h == WH ? 0.8 : 0.32, 6, 240), 0, 0, zf);
    for (const rr of [165, 132, 98, 64, 34, 14]) B.add('strut', new T.TorusGeometry(rr, rr == 14 ? 1.3 : rr % 3 == 0 ? 0.7 : 0.45, 6, 160), 0, 0, zf);
    for (let i = 0; i < 48; i++) { B.at(frame(i / 48 * TAU, zf, R - (WT + (i % 3 ? 64 : 14)) / 2)); B.box('strut', i % 3 ? 0.4 : 0.9, WT - (i % 3 ? 64 : 14), i % 3 ? 0.5 : 1.2, 0, 0, i % 3 ? 0 : s * 0.3); }
    B.at(new T.Matrix4());
    for (let i = 0; i < 144; i++) {
      const t = i / 144 * TAU;
      B.at(frame(t, zf, 0)); B.box('strut', i % 3 ? 0.35 : 0.8, WH - 3, i % 3 ? 0.5 : 1.3, 0, 3 + (WH - 3) / 2, i % 3 ? 0 : s * 0.4);
      if (i % 2 == 0) for (let l = 0; l < 4; l++) { // lattice diagonals between the ring beams
        const h0 = HS[l], h1 = HS[l + 1], hm = (h0 + h1) / 2, arc = (R - hm) * TAU / 72, L = hypot(arc, h1 - h0), dir = (i / 2 + l) % 2 ? 1 : -1;
        B.at(frame(t + TAU / 144, zf, hm)); B.box('strut', 0.22, L, 0.3, 0, 0, 0, { rz: dir * Math.atan2(arc, h1 - h0) });
      }
    }
    B.at(new T.Matrix4());
  }
  // axle and the spoked front wheel; a smaller wheel and finial astern
  B.cyl('frameNS', 2.4, 2.4, 121, 0, 0, -85.5, { seg: 16, rx: PI / 2 }); B.cyl('frameNS', 3.3, 3.3, 1.6, 0, 0, -26, { seg: 16, rx: PI / 2 }); // (the axle comes from astern and ends short of the sun, which hangs free: the way in through the front wheel stands open)
  const ZF = HW + 52, RF = R + 10, RH = 26;
  B.add('wheel', new T.TorusGeometry(RF, 6, 12, 260), 0, 0, ZF).add('wheel', new T.TorusGeometry(RF - 9, 0.9, 6, 220), 0, 0, ZF).add('wheel', new T.TorusGeometry(RH, 4.5, 12, 72), 0, 0, ZF).add('wheel', new T.TorusGeometry(R * 0.52, 1.1, 6, 160), 0, 0, ZF);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU;
    B.at(frame(a, ZF, R - (RF + RH) / 2)); B.box('wheel', i % 2 ? 3 : 6.5, RF - RH, i % 2 ? 2.4 : 4.5, 0, 0, 0);
    B.at(frame(a + TAU / 16, (ZF + HW) / 2, -5)); B.box('frameNS', 3, 3, ZF - HW + 4, 0, 0, 0);
  }
  B.at(new T.Matrix4());
  { // a narrow channel let into the wheel's face, one figure: the hub, one spoke, and the rim all but closed, its end rounded. What lies in it is worked out in the shader (tsl.js, inlay)
    const zI = ZF + 6.1; B.add('inlay', new T.RingGeometry(WAY.hub - 6.2, WAY.hub + 6.2, 96, 1), 0, 0, zI).add('inlay', new T.RingGeometry(WAY.r - 5.6, WAY.r + 5.6, 360, 1), 0, 0, zI - 0.05);
    B.box('inlay', 11.2, WAY.r - WAY.hub - 6, 4.4, 0, -(WAY.r + WAY.hub) / 2, zI - 2.25); }
  const ZR = -HW - 34;
  B.add('frameNS', new T.TorusGeometry(WT - 20, 2.0, 8, 160), 0, 0, ZR).add('frameNS', new T.TorusGeometry(40, 1.4, 8, 64), 0, 0, ZR);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + TAU / 16; B.at(frame(a, ZR, R - (WT - 20) / 2)); B.box('frameNS', 1.6, WT - 20, 1.4, 0, 0, 0); B.at(frame(a, (ZR - HW) / 2, R - (WT - 20))); B.box('frameNS', 1.2, 1.2, -ZR - HW + 2, 0, 0, 0); }
  B.at(new T.Matrix4());
  B.add('frameNS', new T.ConeGeometry(5, 26, 12).rotateX(-PI / 2), 0, 0, ZR - 30);

  buildSun(scene, anim);
  const meshes = B.finish(scene, mats, ['glass', 'winLit', 'lampGlow', 'strip', 'nav', 'fall', 'frameNS', 'strut', 'inlay', 'wheel']);
  { // water lilies (flat notched pads, small star flowers) and lotus (cupped leaves and many-petalled flowers held above the water)
    const rl = rng(88);
    const vein = (() => { const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), g = x.createRadialGradient(128, 128, 4, 128, 128, 128);
      g.addColorStop(0, '#9fc27a'); g.addColorStop(0.15, '#5f9447'); g.addColorStop(0.8, '#3f7436'); g.addColorStop(1, '#2f5a2c'); x.fillStyle = g; x.fillRect(0, 0, n, n);
      x.strokeStyle = 'rgba(170,205,130,.22)'; for (let k = 0; k < 22; k++) { const a = k / 22 * TAU; x.lineWidth = k % 2 ? 1 : 1.8; x.beginPath(); x.moveTo(128, 128); x.lineTo(128 + cos(a) * 126, 128 + sin(a) * 126); x.stroke(); }
      const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; })();
    const disc = (rad, cup, notch) => { // radial fan with uv from the centre; cup lifts the rim, notch cuts a wedge
      const seg = 26, rings = 2, pos = [], uv = [], idx = [], a0 = notch, a1 = TAU - notch;
      for (let k = 0; k <= rings; k++) for (let s = 0; s <= seg; s++) { const u = k / rings, a = lerp(a0, a1, s / seg), rr = rad * u * (1 + 0.04 * sin(a * 3 + 1)); pos.push(cos(a) * rr, cup * u * u + 0.02 * sin(a * 5) * u, sin(a) * rr); uv.push(0.5 + cos(a) * u * 0.5, 0.5 + sin(a) * u * 0.5); if (k < rings && s < seg) { const p = k * (seg + 1) + s, q = p + seg + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g; };
    const petal = (len, wid, curl) => { const nu = 5, nv = 2, pos = [], col = [], idx = [];
      for (let i = 0; i <= nu; i++) for (let jv = 0; jv <= nv; jv++) { const u = i / nu, v = jv / nv * 2 - 1, w = wid * Math.pow(sin(PI * min(1, u * 0.92 + 0.06)), 0.7) * (1 - 0.25 * u); pos.push(v * w, len * u * (1 - curl * 0.25 * u) + 0.0, len * curl * u * u + 0.35 * w * v * v); const k = Math.pow(u, 1.3); col.push(lerp(1.0, 0.98, k), lerp(0.93, 0.42, k), lerp(0.9, 0.62, k)); if (i < nu && jv < nv) { const p = i * (nv + 1) + jv, q = p + nv + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g; };
    const flower = (np, len, wid, stem) => { const parts = [];
      for (const [n, tilt, sc, off] of [[np, 1.15, 1, 0], [np, 0.75, 0.92, 0.5], [Math.ceil(np * 0.7), 0.38, 0.8, 0.25], [5, 0.12, 0.6, 0.6]]) for (let k = 0; k < n; k++) { const g = petal(len * sc, wid * sc, 0.5); g.computeVertexNormals(); g.rotateX(tilt); g.rotateY((k + off) / n * TAU); g.translate(0, stem, 0); parts.push(g); }
      const core = new T.CylinderGeometry(len * 0.2, len * 0.13, len * 0.22, 10); core.translate(0, stem + len * 0.12, 0); setColor(core, [1.0, 0.82, 0.25]); core.deleteAttribute('uv'); parts.push(core);
      if (stem > 0.05) { const st = new T.CylinderGeometry(0.012, 0.016, stem, 5); st.translate(0, stem / 2, 0); setColor(st, [0.3, 0.5, 0.22]); st.deleteAttribute('uv'); parts.push(st); }
      return merge(parts); };
    const leafUp = (() => { const g = disc(0.55, 0.16, 0), st = new T.CylinderGeometry(0.014, 0.02, 0.5, 5); g.translate(0, 0.5, 0); st.translate(0, 0.25, 0); { const uv = st.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.97, 0.5); } return merge([g, st]); })();
    const pads = [], lilies = [], lotusL = [], lotusF = []; const padCells = new Set();
    for (let i = 0; i < 20000 && pads.length + lotusL.length < 1300; i++) {
      const q = rl() * 0.85, t = 1.99 + (rl() * 2 - 1) * 0.24, w = riverW(t), z = riverZ(t) + (rl() * 2 - 1) * (w - 0.6), wl = waterLevel(t, z), x = R * cos(t), y = R * sin(t);
      if (riverLift(t) > 0.05 && riverLift(t) < LIFT - 0.5) continue;
      const dep = wl - terrain(t, z), nz = noise(x * 0.09, y * 0.09, z * 0.09);
      if (dep < 0.35 || nz < (q >= 0.5 && q < 0.85 ? -0.1 : 0.12) || blocked(t, z, 0.5)) continue;
      if (abs(z - raftZ(t)) < 3.4) continue; /* (the raft's way kept open) */ if (dep < 1.6 && noise(x * 0.05 + 7, y * 0.05, z * 0.05) > 0) { // lotus stands in the shallows
        lotusL.push(frame(t, z, wl - 0.12 + rl() * 0.25, rl() * TAU, 0.8 + rl() * 0.8).clone()); if (rl() < 0.22) lotusF.push(frame(t + 0.4 / R, z + 0.3, wl, rl() * TAU, 0.9 + rl() * 0.5).clone());
      } else { const key = Math.round(t * R / 1.15) + ':' + Math.round(z / 1.15); if (padCells.has(key)) continue; padCells.add(key); pads.push(frame(t, z, wl + 0.052 + rl() * 0.012, rl() * TAU, 0.6 + rl() * 0.75).clone()); if (rl() < 0.1) lilies.push(frame(t, z, wl + 0.07, rl() * TAU, 0.8 + rl() * 0.5).clone()); }
    }
    const leafMat = patch(new T.MeshStandardMaterial({ map: vein, roughness: 0.55, side: T.DoubleSide }), { key: 'lilypad' }), flMat = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: T.DoubleSide }), { key: 'lotus', indirectK: () => float(1.3) });
    const mk = (g, mat, list, sh) => { if (!list.length) return; const im = new T.InstancedMesh(g, mat, list.length); list.forEach((mm, i) => im.setMatrixAt(i, mm)); im.receiveShadow = true; im.castShadow = !!sh; im.renderOrder = 3; scene.add(im); };
    mk(disc(0.42, 0.0, 0.22), leafMat, pads); mk(flower(9, 0.13, 0.035, 0.0), flMat, lilies); mk(leafUp, leafMat, lotusL, 1); mk(flower(12, 0.17, 0.06, 0.62), flMat, lotusF, 1);
  }
  fixed = colliders.filter(c => c.r).concat(keepOut); grid();
  return { beetle, colliders, lamps, anim, blocked, meshes, smokes, locks, LANDMARKS };
}
