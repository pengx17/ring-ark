import * as T from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { float } from 'three/tsl';
import { dressMats } from './tsl_props.js';
import { R, HW, W, PI, TAU, WATER, sin, cos, abs, max, min, hypot, sm, lerp, wrap, noise, rng, P, frame, patch, Builder, setColor, merge } from './common.js';
import { pavilion, pagoda, eastRoof } from './east.js';
import { facetRock } from './trees.js';
import { buildVillages, waterTown } from './village.js';
import { terrain, sites, bridges, decks, LIFT, MID, TP, TD, STEPS, TRAILS, waterLevel, riverLift, riverZ, riverW, pathZ, LOCKZ, DAMG, raftZ } from './terrain.js';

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
  const water = mk(new T.PlaneGeometry(6, 12.6).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: 0x123c4a, roughness: 0.35, metalness: 0 })); water.castShadow = false;
  const gm = new T.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.9 }), gH = hi - lo + 3.5, gate = () => { const p = [new T.BoxGeometry(6, gH, 0.4)]; for (let y = 1.2; y < gH; y += 2.6) p.push(new T.BoxGeometry(6, 0.45, 0.8).translate(0, y - gH / 2, 0)); for (const x of [-2.8, -1, 1, 2.8]) p.push(new T.BoxGeometry(0.3, gH, 0.66).translate(x, 0, 0)); return mergeGeometries(p); }, gU = mk(gate(), gm), gD = mk(gate(), gm); // (a frame of timbers, ribs every few metres)
  const L = { t, z: zl, lo, hi, level: lo, up: 1, dn: 0, base, water, gU, gD }, pD = new T.Vector3(0, 0, 7.2).applyMatrix4(base), zU = wrap(Math.atan2(pD.x, -pD.y) - t) > 0 ? -5.2 : 7.2, zD = 2 - zU; // zU: the gate the boat meets first
  L.set = (level, up, dn) => { L.level = level; L.up = up; L.dn = dn;
    water.matrix.copy(base).multiply(M.makeTranslation(0, level, 1)); water.matrixWorldNeedsUpdate = true;
    gU.matrix.copy(base).multiply(M.makeTranslation(0, lo - 3 + gH / 2 - up * (gH - 0.4), zU)); gU.matrixWorldNeedsUpdate = true;
    gD.matrix.copy(base).multiply(M.makeTranslation(0, lo - 3 + gH / 2 - dn * (gH - 0.4), zD)); gD.matrixWorldNeedsUpdate = true; };
  L.idle = () => L.set(abs(wrap(t - TD)) < 0.01 ? hi : lo, 1, 0); L.idle(); // gates are open when sunk into the sill
  return L;
}

export function buildWorld(scene, mats) {
  dressMats(mats);
  const locks = [];
  const B = new Builder(), r = rng(7), colliders = [], lamps = [], anim = [], smokes = [];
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
        if (!end) B.add('slab', new T.SphereGeometry(0.13, 8, 6).scale(1, 1.25, 1), x, y + ph + 0.2, u, { c: [1, 1, 0.97] });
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
    B.box('stone', 5, 1.8, 4.4, 0, 0.6, 0, { tile: 2.6 }).box('siding', 4.6, 2.6, 4, 0, 2.8, 0, { c: [0.9, 0.88, 0.85], tile: 2.4 });
    for (const s of [-1, 1]) B.box('shingle', 5.6, 0.1, 3.3, 0, 4.9, s * 1.25, { rx: s * 0.75, tile: 2 }).box('wood', 5.5, 0.07, 3.2, 0, 4.82, s * 1.25, { rx: s * 0.75, c: DARK });
    B.box('wood', 0.25, 0.25, 3.2, 0, 0.2 + axle - hh, -3.3, { c: DARK });
    for (const sx of [-1, 1]) B.tri('siding', [sx * 2.3, 4.1, -2], [sx * 2.3, 4.1, 2], [sx * 2.3, 5.95, 0], { c: [0.9, 0.88, 0.85], tile: 2.4 });
    addRect(t, hz, 2.8, 2.5, 0);
  }

  // (the wall outlets were removed with the solid wall: the side streams now simply rise in the mountains)

  // ---- the dam across the main river and the pump station that lifts water back into the reservoir
  {
    const RES = WATER + LIFT, zc = riverZ(TD), w = riverW(TD), top = RES + 1.3, LO = WATER + MID, bot = LO - 2.6, H = top - bot, G = DAMG, GH = H + 4.4;
    let L0 = w + 18, L1 = w + 18; for (let s = w + 3; s < w + 18; s++) if (terrain(TD - 0.012, zc - s) > top - 0.2) { L0 = s; break; } for (let s = w + 3; s < w + 18; s++) if (terrain(TD - 0.012, zc + s) > top - 0.2) { L1 = s; break; }
    const span = L0 + L1 + 8, mid = (L1 - L0) / 2, xs = mid;
    B.at(frame(TD, zc + mid, 0, PI / 2)); // local X runs across the river (toward -z), local +Z points downstream
    // The dam: a wall that spreads at its foot like a skirt, two great water-gate towers on either side of a spillway whose water lies on the curve and comes
    // down the last part in three steps, tall blind arches beside them, and along the top a roofed gallery with a many-tiered hall over the water: the
    // reach's landmark, known by its roofs from across the drum
    const zb = y => 2 + 9.5 * Math.pow(min(1, max(0, (top - y) / H)), 2.1), PALE = [0.84, 0.88, 0.94], FACE = [0.74, 0.79, 0.87], DEEP = [0.55, 0.6, 0.69], SILL = [0.92, 0.94, 0.97];
    const skirt = (u0, u1, off, y0, y1, c, back = -2, lean = 0, foot = off) => { const n = 20, pos = [], quad = (a, b, cc, d) => pos.push(...a, ...b, ...cc, ...a, ...cc, ...d); // (lean: how much narrower at the top on each side)
      for (let k = 0; k < n; k++) { const ya = lerp(y0, y1, k / n), yb = lerp(y0, y1, (k + 1) / n), za = zb(ya) + lerp(foot, off, Math.sqrt(k / n)), zc_ = zb(yb) + lerp(foot, off, Math.sqrt((k + 1) / n)), la = lean * k / n, lb = lean * (k + 1) / n;
        quad([u0 + la, ya, za], [u1 - la, ya, za], [u1 - lb, yb, zc_], [u0 + lb, yb, zc_]); quad([u1 - la, ya, za], [u1 - la, ya, back], [u1 - lb, yb, back], [u1 - lb, yb, zc_]); quad([u0 + la, ya, back], [u0 + la, ya, za], [u0 + lb, yb, zc_], [u0 + lb, yb, back]);
        quad([u1 - la, ya, back], [u0 + la, ya, back], [u0 + lb, yb, back], [u1 - lb, yb, back]); }
      quad([u0 + lean, y1, zb(y1) + off], [u1 - lean, y1, zb(y1) + off], [u1 - lean, y1, back], [u0 + lean, y1, back]);
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(pos.length / 3 * 2), 2)); g.computeVertexNormals(); B.add('slab', g, 0, 0, 0, { c }); };
    // a panel with a round-headed opening, w wide between its edges, its head's crown at yt
    const archPanel = (u0, u1, y0, y1, z0, z1, rib, c) => { const q = new T.Shape(), hw = (u1 - u0) / 2 - rib, cx = (u0 + u1) / 2, yc = y1 - 1.1 - hw; q.moveTo(u0, y0); q.lineTo(u0 + rib, y0); q.lineTo(u0 + rib, yc); q.absarc(cx, yc, hw, PI, 0, true); q.lineTo(u1 - rib, y0); q.lineTo(u1, y0); q.lineTo(u1, y1); q.lineTo(u0, y1); q.closePath();
      const g = new T.ExtrudeGeometry(q, { depth: z1 - z0, bevelEnabled: false, curveSegments: 14 }); g.translate(0, 0, z0); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); B.add('slab', g, 0, 0, 0, { c }); };
    const rail = (u0, u1, z) => { B.box('slab', u1 - u0, 1.0, 0.4, (u0 + u1) / 2, top + 0.5, z, { c: PALE }).box('slab', u1 - u0 + 0.1, 0.16, 0.6, (u0 + u1) / 2, top + 1.06, z, { c: SILL }); };
    const lamp_ = (x, y, z) => { B.box('lampGlow', 0.3, 0.42, 0.3, x, y, z); lamps.push({ p: new T.Vector3(x, y, z).applyMatrix4(B.base), t: TD }); };
    for (let u = -20; u <= 20; u += 8) { const cp = new T.Vector3(xs + u, 0, 15).applyMatrix4(B.base); keepOut.push({ t: Math.atan2(cp.x, -cp.y), z: cp.z, r: 8 }); } // (no tree before its foot)
    const GA = [[-span / 2, xs - G - 8.4], [xs + G + 8.8, span / 2]];
    for (const [ua, ub] of GA) { const ww = ub - ua; if (ww < 2) continue; const n = max(1, Math.round(ww / 4.2)), p = ww / n;
      skirt(ua, ub, -0.5, bot, top, DEEP); // the wall behind the arches
      for (let k = 0; k <= n; k++) { const u = ua + k * p; skirt(u - 0.65, u + 0.65, 0.5, bot, top - 1.6, FACE); }
      for (let k = 0; k < n; k++) archPanel(ua + k * p, ua + (k + 1) * p, top - 9, top - 1.4, 1.0, zb(top - 6) + 0.35, 0.72, FACE);
      B.box('slab', ww + 0.6, 0.5, 3.6, (ua + ub) / 2, top - 1.3, 1.6, { c: SILL }).box('slab', ww + 0.3, 0.45, 2.6, (ua + ub) / 2, top - 1.75, 1.7, { c: PALE }).box('slab', ww, 0.9, 4, (ua + ub) / 2, top - 0.5, 0, { c: PALE });
      skirt(ua, ub, 0.95, bot, LO + 3.2, PALE); // a plain plinth at the water
      rail(ua, ub, 1.85); rail(ua, ub, -1.85); }
    // the gallery along the top: red posts, a long tiled roof
    for (const [ua, ub] of GA) { const ww = ub - ua, um = (ua + ub) / 2; if (ww < 4) continue; const n = max(2, Math.round(ww / 2.6));
      for (let k = 0; k <= n; k++) for (const sz of [-1, 1]) { const u = ua + 0.5 + (ww - 1) * k / n; B.cyl('beam', 0.15, 0.17, 3.0, u, top + 1.5, sz * 1.62, { seg: 8, c: [0.95, 0.36, 0.26] }); }
      for (const sz of [-1, 1]) B.box('beam', ww, 0.24, 0.2, um, top + 2.9, sz * 1.62, { c: DARK });
      const rf = eastRoof(ww / 2 + 0.6, 2.7, ww / 2 - 1.4, 1.5, 0.35, 8); B.add('roof', rf.top, um, top + 3.05, 0, { c: [0.82, 0.86, 0.9] }); B.add('beam', rf.under, um, top + 2.92, 0, { c: [0.42, 0.36, 0.32] }); B.box('roof', ww - 2.6, 0.3, 0.34, um, top + 4.65, 0, { c: [0.6, 0.63, 0.68], tile: 0.8 });
      for (let k = 1; k < n; k += 2) lamp_(ua + 0.5 + (ww - 1) * k / n, top + 2.45, 1.62); }
    // a water gate's house on the towers' tops: open below for the walk and the boats, whitewashed above, two roofs
    const house = (x, z, w, d, y, up) => { B.push(x, y, z);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box('slab', 1.3, up, 1.5, sx * (w / 2 - 0.65), up / 2, sz * (d / 2 - 0.75), { c: PALE });
      for (const sz of [-1, 1]) B.box('slab', w, 1.0, 1.1, 0, up - 0.5, sz * (d / 2 - 0.75), { c: PALE }); B.box('slab', w + 0.9, 0.45, d + 0.9, 0, up + 0.2, 0, { c: SILL });
      const hw_ = w * 0.4, hd = d * 0.36, hh = 2.9, y0 = up + 0.4; B.box('lime', 2 * hw_, hh, 2 * hd, 0, y0 + hh / 2, 0, { c: [0.95, 0.93, 0.88], tile: 3 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.cyl('beam', 0.17, 0.19, hh, sx * (hw_ + 0.05), y0 + hh / 2, sz * (hd + 0.05), { seg: 8, c: [0.95, 0.36, 0.26] });
      for (const sz of [-1, 1]) for (let k = -1; k <= 1; k++) B.box(k ? 'winDark' : 'winLit', hw_ * 0.46, 1.5, 0.14, k * hw_ * 0.62, y0 + 1.5, sz * (hd + 0.03), { c: k ? [1, 1, 1] : [0.9, 0.6, 0.3] });
      for (const sx of [-1, 1]) B.box('winDark', 0.14, 1.5, hd * 0.9, sx * (hw_ + 0.03), y0 + 1.5, 0);
      const r1 = eastRoof(hw_ + 1.7, hd + 1.7, 0.5, 1.5, 0.75, 8); B.add('roof', r1.top, 0, y0 + hh, 0, { c: [0.8, 0.84, 0.88] }); B.add('beam', r1.under, 0, y0 + hh - 0.14, 0, { c: [0.42, 0.36, 0.32] });
      const h2 = 1.7, y2 = y0 + hh + 0.95; B.box('lime', hw_ * 1.15, h2, hd * 1.15, 0, y2 + h2 / 2, 0, { c: [0.95, 0.93, 0.88], tile: 3 }); for (const sz of [-1, 1]) B.box('winLit', hw_ * 0.5, 0.8, 0.12, 0, y2 + 0.95, sz * (hd * 0.575 + 0.04), { c: [0.9, 0.6, 0.3] });
      const r2 = eastRoof(hw_ * 0.58 + 1.5, hd * 0.58 + 1.5, 0.35, 2.1, 0.8, 8); B.add('roof', r2.top, 0, y2 + h2, 0, { c: [0.8, 0.84, 0.88] }); B.add('beam', r2.under, 0, y2 + h2 - 0.14, 0, { c: [0.42, 0.36, 0.32] }); B.cyl('roof', 0.08, 0.28, 1.3, 0, y2 + h2 + 2.5, 0, { seg: 8, c: [0.6, 0.63, 0.68] }); B.pop(); };
    // the left tower, solid, with one deep arch up its front; the lock is the right one
    { const ua = xs - G - 8.2, ub = xs - G - 0.5, um = (ua + ub) / 2; skirt(ua, ub, 1.3, bot, top, DEEP, -3, 0.5); for (const [a, b] of [[ua - 0.3, ua + 2.1], [ub - 2.1, ub + 0.3]]) skirt(a, b, 3.0, bot, top - 1.2, PALE, -3, 0.25);
      archPanel(ua + 0.5, ub - 0.5, top - 10, top - 1, 1.6, zb(top - 6) + 2.75, 1.68, PALE); B.box('slab', ub - ua + 1.2, 0.7, 9.2, um, top - 0.45, 0.9, { c: SILL }); skirt(ua - 0.7, ub + 0.7, 3.5, bot, LO + 3.2, FACE, -3);
      house(um, 0.9, ub - ua, 8.2, top, 4.3); }
    { const um = xs + G + 4.6; for (const sx of [-1, 1]) { const a = um + sx * 4.15; skirt(a - 0.75, a + 0.75, 3.0, bot, top - 0.2, PALE, -5.5, 0.1); } house(um, 0.9, 9.8, 8.2, top, 5.4); }
    // the spillway: the curve, the piers that part the water at the top, the steps at its foot
    const ST = [[LO + 6.6, 0], [LO + 4.4, 2.6], [LO + 2.2, 5.2], [LO - 2, 7.8]], zs = y => { let z = zb(max(y, ST[0][0])); for (const [yy, d] of ST) if (y < yy + 1e-3) z = zb(ST[0][0]) + d; return z; };
    skirt(xs - G, xs + G, -0.25, ST[0][0], RES - 0.5, DEEP); for (let k = 0; k < 3; k++) B.box('slab', 2 * G, ST[k][0] - bot, zb(ST[0][0]) + ST[k][1] + 2, xs, bot + (ST[k][0] - bot) / 2, (zb(ST[0][0]) + ST[k][1] - 2) / 2, { c: [0.62, 0.67, 0.75] });
    B.box('slab', 2 * G, ST[0][0] - bot, zb(ST[0][0]) + 2, xs, bot + (ST[0][0] - bot) / 2, (zb(ST[0][0]) - 2) / 2, { c: DEEP });
    { const path = [[RES + 0.02, -1.6], [RES - 0.05, 1.2]]; for (let k = 0; k <= 22; k++) { const y = lerp(RES - 0.3, ST[0][0] + 0.12, k / 22); path.push([y, zb(y) + 0.2]); }
      for (let k = 0; k < 3; k++) { const z0 = zb(ST[0][0]) + ST[k][1], y1 = k < 2 ? ST[k + 1][0] : LO; path.push([ST[k][0] + 0.15, z0 + 2.5], [ST[k][0] - 0.25, z0 + 2.95], [y1 + 0.2, z0 + 3.2]); }
      const L = [0]; for (let k = 1; k < path.length; k++) L.push(L[k - 1] + hypot(path[k][0] - path[k - 1][0], path[k][1] - path[k - 1][1]));
      const sheet = (u0, u1, dz, c) => { const m = 6, pos = [], uv = [], idx = []; path.forEach(([y, z], k) => { for (let q = 0; q <= m; q++) { pos.push(lerp(u0, u1, q / m), y, z + dz); uv.push(q / m, 1 - L[k] / 34); if (k < path.length - 1 && q < m) { const a = k * (m + 1) + q; idx.push(a + m + 1, a + 1, a, a + m + 1, a + m + 2, a + 1); } } });
        const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); B.add('fall', g, 0, 0, 0, { c }); };
      sheet(xs - G, xs + G, 0, [1, 1, 1]); sheet(xs - G + 0.4, xs + G - 0.4, 0.28, [0.6, 0.6, 0.6]); sheet(xs - G + 0.9, xs + G - 0.9, 0.55, [0.4, 0.4, 0.4]); }
    for (const u of [-G - 0.1, -G / 3, G / 3, G + 0.1]) { skirt(xs + u - 0.55, xs + u + 0.55, 1.3, top - 12, top - 0.2, PALE, -2.6, 0, -0.6); B.cyl('slab', 0.55, 0.55, 7.2, xs + u, top - 3.8, -2.6, { seg: 12, c: PALE }); }
    for (let k = 0; k < 6; k++) smokes.push({ p: new T.Vector3(xs + (k - 2.5) * 2.3, LO + 0.6, zs(LO) + 2.6).applyMatrix4(B.base), t: TD, mist: 0.5 });
    // the hall over the water
    { B.push(xs, top, 0); const W1 = 2 * G + 1.4, D1 = 6.4, C1 = 3.6, RED_ = [0.95, 0.36, 0.26], LIME = [0.95, 0.93, 0.88], UND = [0.42, 0.36, 0.32], TIL = [0.8, 0.84, 0.88];
      B.box('slab', W1 + 0.8, 0.5, D1 + 0.8, 0, -0.25, 0, { c: SILL });
      for (let k = 0; k <= 5; k++) for (const sz of [-1, 1]) { B.cyl('beam', 0.2, 0.22, C1, -W1 / 2 + 0.5 + (W1 - 1) * k / 5, C1 / 2, sz * (D1 / 2 - 0.3), { seg: 10, c: RED_ }); if (k < 5) { B.box('beam', (W1 - 1) / 5, 0.14, 0.14, -W1 / 2 + 0.5 + (W1 - 1) * (k + 0.5) / 5, 1.0, sz * (D1 / 2 - 0.3), { c: RED_ }).box('beam', (W1 - 1) / 5, 0.1, 0.1, -W1 / 2 + 0.5 + (W1 - 1) * (k + 0.5) / 5, 0.55, sz * (D1 / 2 - 0.3), { c: RED_ }); } }
      for (const sz of [-1, 1]) B.box('beam', W1, 0.36, 0.26, 0, C1 - 0.2, sz * (D1 / 2 - 0.3), { c: DARK });
      const tier = (y, A, D, h, over, rise, lift, n) => { if (h) { B.box('lime', 2 * A, h, 2 * D, 0, y + h / 2, 0, { c: LIME, tile: 3 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.cyl('beam', 0.18, 0.18, h, sx * A, y + h / 2, sz * D, { seg: 8, c: RED_ });
          for (const sz of [-1, 1]) { for (let k = 0; k < n; k++) B.box(k % 2 ? 'winDark' : 'winLit', 2 * A / n * 0.6, h * 0.5, 0.14, -A + 2 * A * (k + 0.5) / n, y + h * 0.52, sz * (D + 0.03), { c: k % 2 ? [1, 1, 1] : [0.9, 0.6, 0.3] }); B.box('beam', 2 * A + 0.3, 0.2, 0.24, 0, y + h - 0.1, sz * D, { c: DARK }).box('beam', 2 * A + 1.2, 0.12, 0.12, 0, y + 0.75, sz * (D + 0.75), { c: RED_ }); } for (const sx of [-1, 1]) B.box('winDark', 0.14, h * 0.5, D * 0.9, sx * (A + 0.03), y + h * 0.52, 0); B.box('slab', 2 * A + 1.7, 0.2, 2 * D + 1.7, 0, y + 0.05, 0, { c: SILL }); }
        const rf = eastRoof(A + over, D + over, max(0.4, A - D * 0.75), rise, lift, 10); B.add('roof', rf.top, 0, y + h, 0, { c: TIL }); B.add('beam', rf.under, 0, y + h - 0.16, 0, { c: UND }); return rf; };
      tier(C1, W1 / 2, D1 / 2, 0, 1.7, 1.7, 0.9); tier(C1 + 1.15, W1 * 0.37, D1 * 0.42, 3.4, 1.8, 1.7, 1.0, 5); tier(C1 + 5.8, W1 * 0.26, D1 * 0.35, 3.1, 1.8, 3.0, 1.1, 3);
      B.box('roof', W1 * 0.2, 0.36, 0.36, 0, C1 + 12.0, 0, { c: [0.6, 0.63, 0.68] }); B.cyl('roof', 0.06, 0.34, 2.2, 0, C1 + 13.1, 0, { seg: 8, c: [0.6, 0.63, 0.68] }); B.pop();
      for (const sx of [-1, 1]) lamp_(xs + sx * 3.2, top + 3.0, 2.9); }
    decks.push({ t: TD, hw: 1.55, z0: zc + mid - span / 2, z1: zc + mid + span / 2, h0: top, h1: top, arch: 0 });
    locks.push(lockAt(B, scene, mats, TD, zc - G - 4.6, LO, RES, top)); LOCKZ.push({ t: TD, z: zc - G - 4.6, dam: 1 }); B.at(frame(TD, zc + mid, 0, PI / 2));
    { // reservoir works: a boom of floats across the water before the dam, open where boats head for the lock
      const FLT = new T.CapsuleGeometry(0.2, 1.1, 3, 10).rotateX(PI / 2).scale(1, 0.85, 1), RPE = new T.CylinderGeometry(0.03, 0.03, 2.2, 5).rotateX(PI / 2);
      for (let k = 0, tb = TD - 0.07; k < 40; k++) { const z = riverZ(tb) - 40 + k * 2.2; if (terrain(tb, z) > RES - 0.6 || abs(z - (zc - G - 4.6)) < 7) continue; /* a gap for boats heading into the lock */ B.at(frame(tb, z, RES - 0.07, 0)); B.add('paint', FLT.clone(), 0, 0, 0, { c: k % 2 ? [0.52, 0.22, 0.11] : [0.62, 0.58, 0.5] }).add('paint', RPE.clone(), 0, 0.06, 0, { c: [0.14, 0.12, 0.1] }); } /* a boom: long floats lying along the line, strung on a rope, not balls bobbing on their own */
      B.at(frame(TD, zc + mid, 0, PI / 2)); }

    // pump station: intakes on the low side, three riser pipes over the crest that discharge under the reservoir surface
    const zp = riverZ(TP), wp = riverW(TP), sp2 = 2 * (wp + 13), botP = WATER - 2.6, ptop = RES + 5.5, PH = ptop - botP;
    B.at(frame(TP, zp, 0, PI / 2));
    for (const [xa, xb] of [[-sp2 / 2, -4.2], [4.2, sp2 / 2]]) B.box('slab', xb - xa, PH, 8, (xa + xb) / 2, botP + PH / 2, 0.5, { c: DEEP });
    B.box('slab', sp2 + 3, 1.2, 11.4, 0, ptop + 0.4, 0, { c: SILL }); for (const sz of [-1, 1]) B.box('slab', sp2 + 3, 1.0, 0.4, 0, ptop + 1.5, sz * 5.3, { c: PALE }).box('slab', sp2 + 3.1, 0.16, 0.6, 0, ptop + 2.06, sz * 5.3, { c: SILL });
    // the lift: on either side of the lock a tall arch, and in it four great water wheels one above the other, each raising the river a stage to the basin
    // of the next, till it runs out into the lake
    const A0 = 4.5, A1 = 17.2, AC = 10.9, WR = 4.75, stage = k => WATER + 3.7 + k * 10.05, wheelM = [];
    B.push(0, 0, 0, PI); // (from here +Z is toward the low river)
    for (const sx of [-1, 1]) { const ua = sx > 0 ? A0 : -A1, ub = sx > 0 ? A1 : -A0;
      archPanel(ua, ub, botP, ptop - 0.4, 3.2, 6.9, 1.1, PALE); B.box('slab', A1 - A0 + 0.8, 0.8, 4.4, sx * AC, ptop - 0.5, 4.9, { c: SILL }); B.box('slab', A1 - A0 + 1.2, 3.4 - botP + WATER - 1.6, 4.6, sx * AC, (botP + WATER + 1.8) / 2 - 0.4, 4.2, { c: FACE });
      B.box('slab', sp2 / 2 - A1, PH, 2.2, sx * (A1 + sp2 / 2) / 2, botP + PH / 2, 4.6, { c: FACE }); for (let y = WATER + 8; y < ptop - 3; y += 9) B.box('slab', sp2 / 2 - A1 + 0.1, 0.7, 2.8, sx * (A1 + sp2 / 2) / 2, y, 4.6, { c: SILL });
      for (let k = 0; k < 4; k++) { const y = stage(k);
        wheelM.push(new T.Matrix4().copy(B.base).multiply(new T.Matrix4().makeTranslation(sx * AC, y, 5.4)));
        B.cyl('beam', 0.28, 0.28, 4.6, sx * AC, y, 5.4, { rx: PI / 2, seg: 10, c: DARK });
        if (k) { const yb = y - WR - 0.15; B.box('slab', A1 - A0 - 2.1, 0.5, 3.6, sx * AC, yb - 0.25, 5.0, { c: SILL }).box('slab', A1 - A0 - 2.1, 0.7, 0.35, sx * AC, yb + 0.15, 6.65, { c: PALE });
          const f = new T.PlaneGeometry(1.3, 4.6, 2, 8), p = f.attributes.position; for (let q = 0; q < p.count; q++) { const dr = 2.3 - p.getY(q); p.setZ(q, 0.5 * Math.sqrt(max(0, dr))); } f.computeVertexNormals(); B.add('fall', f, sx * AC + sx * 4.0, yb - 2.1, 6.85); } }
      house(sx * (sp2 / 2 - 3.6), 0.6, 7.6, 8.6, ptop + 1.0, 3.6);
      // out into the lake
      B.box('slab', 5.2, 3.0, 2.4, sx * AC, RES + 1.6, -5.4, { c: PALE }); B.box('winDark', 3.2, 1.6, 0.2, sx * AC, RES + 1.9, -6.56);
      const f2 = new T.PlaneGeometry(3.0, 2.3, 3, 6), p2 = f2.attributes.position; for (let q = 0; q < p2.count; q++) { const dr = 1.15 - p2.getY(q); p2.setZ(q, -0.9 * Math.sqrt(max(0, dr))); } f2.computeVertexNormals(); B.add('fall', f2, sx * AC, RES + 0.9, -6.6); const pf = new T.SphereGeometry(1, 14, 8); pf.scale(3.0, 0.12, 2.2); B.add('fall', pf, sx * AC, RES + 0.04, -8.4, { c: [0.5, 0.5, 0.5] }); }
    for (const sx of [-1, 1]) B.box('slab', 1.4, PH, 3.6, sx * 4.7, botP + PH / 2, 5.6, { c: PALE });
    B.pop();
    { // the wheels: two rims, spokes, floats between; they turn slowly, one way and the other by turns
      const g = [], bx = (w, h, d, x, y, z, rz) => g.push(setColor(new T.BoxGeometry(w, h, d).rotateZ(rz).translate(x, y, z), [0.62, 0.42, 0.28])), n = 16; for (const z of [-0.85, 0.85]) { g.push(setColor(new T.TorusGeometry(WR - 0.25, 0.14, 6, 40).translate(0, 0, z), [0.5, 0.33, 0.22]), setColor(new T.TorusGeometry(WR * 0.62, 0.1, 6, 32).translate(0, 0, z), [0.5, 0.33, 0.22])); }
      for (let k = 0; k < n; k++) { const a = k / n * TAU; for (const z of [-0.85, 0.85]) bx(WR - 0.3, 0.16, 0.13, cos(a) * (WR - 0.3) / 2, sin(a) * (WR - 0.3) / 2, z, a); bx(0.95, 0.1, 1.75, cos(a) * (WR - 0.1), sin(a) * (WR - 0.1), 0, a + 0.35); }
      const wg = merge(g), im = new T.InstancedMesh(wg, mats.beam, wheelM.length), m = new T.Matrix4(); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
      anim.push(tm => { for (let k = 0; k < wheelM.length; k++) im.setMatrixAt(k, m.makeRotationZ(tm * 0.32 * (k % 2 ? -1 : 1) + k * 0.7).premultiply(wheelM[k])); im.instanceMatrix.needsUpdate = true; }); }
    { // the hall on the crest
      const hw = sp2 * 0.2, hy = ptop + 1, hh = 4.2, RED_ = [0.95, 0.36, 0.26]; B.box('lime', 2 * hw, hh, 6.4, 0, hy + hh / 2, 0, { c: [0.95, 0.93, 0.88], tile: 3 });
      for (let x = -hw + 1.6; x < hw - 1; x += 2.9) for (const sz of [-1, 1]) B.box('winLit', 1.3, 2.0, 0.14, x, hy + 2.3, sz * 3.22, { c: [0.9, 0.6, 0.3] }).box('beam', 1.6, 0.14, 0.18, x, hy + 1.22, sz * 3.26, { c: [0.45, 0.16, 0.12] });
      for (let k = 0; k <= 6; k++) for (const sz of [-1, 1]) B.cyl('beam', 0.18, 0.2, hh, -hw + 2 * hw * k / 6, hy + hh / 2, sz * 3.3, { seg: 8, c: RED_ }); for (const sz of [-1, 1]) B.box('beam', 2 * hw + 0.4, 0.3, 0.3, 0, hy + hh - 0.1, sz * 3.3, { c: DARK });
      const r1 = eastRoof(hw + 2, 5.2, hw - 2.6, 1.9, 0.9, 10); B.add('roof', r1.top, 0, hy + hh, 0, { c: [0.8, 0.84, 0.88] }); B.add('beam', r1.under, 0, hy + hh - 0.15, 0, { c: [0.42, 0.36, 0.32] });
      const h2 = 2.6, y2 = hy + hh + 1.25, a2 = hw * 0.58; B.box('lime', 2 * a2, h2, 3.8, 0, y2 + h2 / 2, 0, { c: [0.95, 0.93, 0.88], tile: 3 }); for (const sz of [-1, 1]) for (let k = -2; k <= 2; k++) B.box(k % 2 ? 'winDark' : 'winLit', a2 * 0.24, 1.2, 0.14, k * a2 * 0.38, y2 + 1.4, sz * 1.93, { c: k % 2 ? [1, 1, 1] : [0.9, 0.6, 0.3] });
      const r2 = eastRoof(a2 + 1.9, 3.8, a2 - 1.6, 2.2, 1.0, 10); B.add('roof', r2.top, 0, y2 + h2, 0, { c: [0.8, 0.84, 0.88] }); B.add('beam', r2.under, 0, y2 + h2 - 0.15, 0, { c: [0.42, 0.36, 0.32] }); B.box('roof', 2 * a2 - 3, 0.34, 0.36, 0, y2 + h2 + 2.3, 0, { c: [0.6, 0.63, 0.68] }); }
    decks.push({ t: TP, hw: 4.6, z0: zp - sp2 / 2 - 1.5, z1: zp + sp2 / 2 + 1.5, h0: ptop + 1.0, h1: ptop + 1.0, arch: 0 });
    locks.push(lockAt(B, scene, mats, TP - 6.5 / R, zp, WATER, RES, ptop - 0.2)); LOCKZ.push({ t: TP - 6.5 / R, z: zp });
  }

  // ---- five-storey pagoda on the largest island of the lake, a small pavilion on the second
  // mountain trails: stone steps where the track is steep, lanterns along it, a seat and lantern at each rest spot, a pavilion on each summit
  for (const tr of TRAILS) { const P_ = tr.pts;
    for (let n = 1; n < P_.length - 1; n++) { const [t0, z0] = P_[n - 1], [t1, z1] = P_[n + 1], h0 = terrain(t0, z0), h1 = terrain(t1, z1), dS = wrap(t1 - t0) * R, dZ = z1 - z0, L = hypot(dS, dZ), g = abs(h1 - h0) / max(L, 1e-3), yaw = Math.atan2(dS, dZ);
      if (g > 0.22 && n % 1 == 0) { B.at(frame(P_[n][0], P_[n][1], terrain(P_[n][0], P_[n][1]) - 0.12, yaw)); B.box('slab', 2.0, 0.3, 0.55, 0, 0, 0, { c: [0.74, 0.72, 0.66], tile: 1.5 }); }
      if (n % 26 == 13) { const sd = n % 52 == 13 ? 1 : -1, ox = cos(yaw) * 1.9 * sd, oz = -sin(yaw) * 1.9 * sd; lamp(B, lamps, P_[n][0] + ox / R, P_[n][1] + oz, yaw); colliders.push({ t: P_[n][0] + ox / R, z: P_[n][1] + oz, r: 0.2 }); } }
    for (const q of tr.rests) { B.at(frame(q[0], q[1], terrain(q[0], q[1]), 0)); B.box('slab', 1.8, 0.45, 0.5, 0, 0.22, 1.6, { c: [0.7, 0.68, 0.62] }).box('slab', 0.4, 0.4, 0.4, -0.6, 0.0, 1.6, { c: [0.6, 0.58, 0.54] }).box('slab', 0.4, 0.4, 0.4, 0.6, 0.0, 1.6, { c: [0.6, 0.58, 0.54] }); lamp(B, lamps, q[0] + 2 / R, q[1] - 1, 0); }
    const sm_ = tr.summit; B.at(frame(sm_[0], sm_[1], terrain(sm_[0], sm_[1]) - 0.1, Math.atan2(wrap(sm_[0] - P_[max(0, P_.length - 12)][0]) * R, sm_[1] - P_[max(0, P_.length - 12)][1])));
    B.box('slab', 9, 0.6, 9, 0, -0.2, 0, { c: [0.72, 0.7, 0.64], tile: 2.5 }); pavilion(B, r, 4, 4, 1, lamps); colliders.push({ t: sm_[0], z: sm_[1], r: 3.2 });
    B.at(new T.Matrix4()); fixed.push({ t: sm_[0], z: sm_[1], r: 8 }); }
  // landmarks seen from far off, one per reach, so there is always something on the skyline to walk toward
  const LANDMARKS = [];
  { const slopeAt = (t, z) => { const d = 3; return Math.atan(hypot((terrain(t + d / R, z) - terrain(t - d / R, z)) / (2 * d), (terrain(t, z + d) - terrain(t, z - d)) / (2 * d))) * 57.3; };
    const best = (t0, t1, zf, maxSl) => { let b = null; for (let t = t0; t < t1; t += 0.006) for (const z of zf(t)) { const h = terrain(t, z); if (slopeAt(t, z) > maxSl || h < waterLevel(t, z) + 1.5 || blocked(t, z, 9)) continue; if (!b || h > b.h) b = { t, z, h }; } return b; };
    const range = (a, b, st = 3) => { const o = []; for (let z = a; z <= b; z += st) o.push(z); return o; };
    const peak = best(0.05, 0.42, t => range(-HW + 22, riverZ(t) - riverW(t) - 24), 24); // a stone pagoda on a summit of the snowy range
    if (peak) { B.at(frame(peak.t, peak.z, peak.h - 0.8, 0.3)); pagoda(B, r, 7); fixed.push({ t: peak.t, z: peak.z, r: 10 }); colliders.push({ t: peak.t, z: peak.z, r: 9 }); LANDMARKS.push(['pagoda', peak]); }
    const marsh = best(2.3, 2.75, t => range(riverZ(t) - riverW(t) - 22, riverZ(t) - riverW(t) - 8, 2), 10); // a watchtower over the reeds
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
  { const t = 3.24, z = riverZ(3.24) - 14; B.at(frame(t, z, terrain(t, z) - 0.6, 0.4)); pagoda(B, r, 5); colliders.push({ t, z, r: 11 });
    const t2 = 3.34, z2 = riverZ(3.34) + 8; B.at(frame(t2, z2, terrain(t2, z2) - 0.5, 1.1)); pavilion(B, r, 4.4, 4.4, 1, lamps); colliders.push({ t: t2, z: z2, r: 6.5 }); }

  // ---- Jiangnan water town along the near shore of the lake: a row of whitewashed shop-houses on stone plinths behind the path, facing the water
  waterTown(scene, mats, { blocked, addRect, lamps, smokes });

  // ---- spray where the rapids step down through the gorge
  { const rr = rng(77); for (const [st] of STEPS) { const rz = riverZ(st), w = riverW(st); // rock sills: a broken line of boulders across each step
      for (let k = 0; k < 9; k++) { if (rr() < 0.3) continue; const z = rz + (k / 8 * 2 - 1) * (w + 0.5), sc = 0.6 + rr() * 0.9, g = facetRock(k * 7 + 3).clone(); g.setAttribute("uv", new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); g.scale(sc * 1.3, sc * 1.1, sc); B.at(frame(st + (rr() - 0.5) * 1.2 / R, z, WATER + riverLift(st - 0.012) - 0.05, rr() * TAU)); if (abs(z - raftZ(st)) > 2.1 + sc * 1.4) B.add('paint', g, 0, 0, 0); } /* (the middle of the stream left open for the raft) */ /* (vertex-coloured: a normal-mapped stone material needs real uvs) */
      B.at(new T.Matrix4()); } } // (no puffs of steam over the little weirs: they stood up as white posts)
  for (let i = 0; i < 5; i++) { const t = TD + 0.07 + i * 0.09, rz = riverZ(t); for (let k = -1; k <= 1; k++) smokes.push({ p: P(t + 0.008, rz + k * 2.2, WATER + riverLift(t + 0.02) + 0.5), t, mist: 0.45 }); }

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
      for (let i = 0; i < 2; i++) for (const sg of [-1, 1]) { const ang = (i - 0.5) * 0.5 + s.t; a0.set(rh * sin(ang), -rh * cos(ang), zh); a1.set(2.6 * sin(ang), -2.6 * cos(ang), zh + sg * 34); dir.subVectors(a1, a0); const len = dir.length(); mid.addVectors(a0, a1).multiplyScalar(0.5);
        const g = new T.CylinderGeometry(0.45, 0.45, len, 8); q.setFromUnitVectors(new T.Vector3(0, 1, 0), dir.normalize()); g.applyQuaternion(q); B.add('frameNS', g, mid.x, mid.y, mid.z); }
      for (const sg of [-1, 1]) B.cyl('frameNS', 3.6, 3.6, 3, 0, 0, zh + sg * 34, { seg: 16, rx: PI / 2 });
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
  B.cyl('frameNS', 2.4, 2.4, 2 * HW + 122, 0, 0, 3, { seg: 16, rx: PI / 2 });
  const ZF = HW + 52, RF = R + 10, RH = 26;
  B.add('frameNS', new T.TorusGeometry(RF, 6, 10, 220), 0, 0, ZF).add('frameNS', new T.TorusGeometry(RF - 9, 0.9, 6, 220), 0, 0, ZF).add('frameNS', new T.TorusGeometry(RH, 4.5, 10, 56), 0, 0, ZF).add('frameNS', new T.TorusGeometry(R * 0.52, 1.1, 6, 160), 0, 0, ZF);
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU;
    B.at(frame(a, ZF, R - (RF + RH) / 2)); B.box('frameNS', i % 2 ? 3 : 6.5, RF - RH, i % 2 ? 2.4 : 4.5, 0, 0, 0);
    B.at(frame(a + TAU / 16, (ZF + HW) / 2, -5)); B.box('frameNS', 3, 3, ZF - HW + 4, 0, 0, 0);
  }
  B.at(new T.Matrix4());
  const ZR = -HW - 34;
  B.add('frameNS', new T.TorusGeometry(WT - 20, 2.0, 8, 160), 0, 0, ZR).add('frameNS', new T.TorusGeometry(40, 1.4, 8, 64), 0, 0, ZR);
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + TAU / 16; B.at(frame(a, ZR, R - (WT - 20) / 2)); B.box('frameNS', 1.6, WT - 20, 1.4, 0, 0, 0); B.at(frame(a, (ZR - HW) / 2, R - (WT - 20))); B.box('frameNS', 1.2, 1.2, -ZR - HW + 2, 0, 0, 0); }
  B.at(new T.Matrix4());
  B.add('frameNS', new T.ConeGeometry(5, 26, 12).rotateX(-PI / 2), 0, 0, ZR - 30);

  { // armillary sun: a glowing core inside three slowly turning bronze rings
    const core = new T.Mesh(new T.SphereGeometry(7, 32, 20), new T.MeshBasicMaterial({ color: new T.Color(7, 4.6, 2.2), fog: false })); scene.add(core);
    const halo = new T.Mesh(new T.SphereGeometry(10, 24, 16), new T.MeshBasicMaterial({ color: new T.Color(1.2, 0.7, 0.3), transparent: true, opacity: 0.25, blending: T.AdditiveBlending, depthWrite: false, fog: false })); scene.add(halo);
    const rings = [[13, 0.55, 0.23, 0.4], [17.5, 0.7, -0.17, 1.2], [22, 0.85, 0.11, 2.3]].map(([rad, tube, sp, ph]) => { const g = new T.Group(); g.add(new T.Mesh(setColor(new T.TorusGeometry(rad, tube, 8, 72), [0, 0, 0]), mats.frame), new T.Mesh(setColor(new T.TorusGeometry(rad, tube * 0.45, 6, 72).rotateX(PI / 2), [0, 0, 0]), mats.frame)); scene.add(g); return { g, sp, ph }; });
    anim.push(tm => { for (const k of rings) k.g.rotation.set(k.ph + tm * k.sp, k.ph * 2 + tm * k.sp * 0.7, tm * k.sp * 0.4); });
  }
  const meshes = B.finish(scene, mats, ['glass', 'winLit', 'lampGlow', 'strip', 'nav', 'fall', 'frameNS', 'strut']);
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
      const q = rl() * 0.85, t = 2.5 + (rl() * 2 - 1) * 0.52, w = riverW(t), z = riverZ(t) + (rl() * 2 - 1) * (w - 0.6), wl = waterLevel(t, z), x = R * cos(t), y = R * sin(t);
      if (riverLift(t) > 0.05 && riverLift(t) < LIFT - 0.5) continue;
      const dep = wl - terrain(t, z), nz = noise(x * 0.09, y * 0.09, z * 0.09);
      if (dep < 0.35 || nz < (q >= 0.5 && q < 0.85 ? -0.1 : 0.12) || blocked(t, z, 0.5)) continue;
      if (dep < 1.6 && noise(x * 0.05 + 7, y * 0.05, z * 0.05) > 0) { // lotus stands in the shallows
        lotusL.push(frame(t, z, wl - 0.12 + rl() * 0.25, rl() * TAU, 0.8 + rl() * 0.8).clone()); if (rl() < 0.22) lotusF.push(frame(t + 0.4 / R, z + 0.3, wl, rl() * TAU, 0.9 + rl() * 0.5).clone());
      } else { const key = Math.round(t * R / 1.15) + ':' + Math.round(z / 1.15); if (padCells.has(key)) continue; padCells.add(key); pads.push(frame(t, z, wl + 0.052 + rl() * 0.012, rl() * TAU, 0.6 + rl() * 0.75).clone()); if (rl() < 0.1) lilies.push(frame(t, z, wl + 0.07, rl() * TAU, 0.8 + rl() * 0.5).clone()); }
    }
    const leafMat = patch(new T.MeshStandardMaterial({ map: vein, roughness: 0.55, side: T.DoubleSide }), { key: 'lilypad' }), flMat = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: T.DoubleSide }), { key: 'lotus', indirectK: () => float(1.3) });
    const mk = (g, mat, list, sh) => { if (!list.length) return; const im = new T.InstancedMesh(g, mat, list.length); list.forEach((mm, i) => im.setMatrixAt(i, mm)); im.receiveShadow = true; im.castShadow = !!sh; im.renderOrder = 3; scene.add(im); };
    mk(disc(0.42, 0.0, 0.22), leafMat, pads); mk(flower(9, 0.13, 0.035, 0.0), flMat, lilies); mk(leafUp, leafMat, lotusL, 1); mk(flower(12, 0.17, 0.06, 0.62), flMat, lotusF, 1);
  }
  fixed = colliders.filter(c => c.r).concat(keepOut); grid();
  return { colliders, lamps, anim, blocked, meshes, smokes, locks, LANDMARKS };
}
