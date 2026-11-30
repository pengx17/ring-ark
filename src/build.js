import * as T from 'three';
import { R, HW, W, Z_SUN, PI, TAU, WATER, sin, cos, abs, max, min, hypot, floor, tan, sm, lerp, wrap, rng, P, frame, Builder } from './common.js';
import { terrain, sites, bridges, decks, falls, fallC, LIFT, MID, TP, TD, waterLevel, riverLift, riverZ, riverW, pathZ } from './terrain.js';

const CEDAR = [0.28, 0.21, 0.16], VERM = [0.58, 0.20, 0.14], BRONZE = [0.64, 0.52, 0.34], GOLD = [0.88, 0.72, 0.42], TILE = [0.52, 0.58, 0.60];

// Sweeping curved-eave Chinese tiled roof (飞檐翘角: concave catenary slope + upturned flying corners!)
function flyingRoofGeo(w, d, h, flare = 0.55) {
  const seg = 6, pos = [], uv = [], idx = [];
  const pt = (u, v) => {
    // u,v in [-1, 1]; rDist = max(|u|, |v|) goes 0 (ridge/apex) -> 1 (outer eaves)
    const ax = abs(u), az = abs(v), r = max(ax, az);
    const corner = pow2(min(ax, az));
    // Concave traditional Chinese roof curve + upturned flying corner eaves!
    const y = h * Math.pow(max(0, 1 - r), 1.55) + flare * corner * Math.pow(max(0, r), 2.2);
    return [u * w / 2, y, v * d / 2];
  };
  const pow2 = x => x * x;
  for (let j = 0; j <= seg; j++) for (let i = 0; i <= seg; i++) {
    const u = i / seg * 2 - 1, v = j / seg * 2 - 1;
    const [px, py, pz] = pt(u, v);
    pos.push(px, py, pz);
    uv.push(i / seg * max(2, w / 2.2), j / seg * max(2, d / 2.2));
    if (i < seg && j < seg) {
      const a = j * (seg + 1) + i, b = a + 1, c = a + seg + 1, dd = c + 1;
      idx.push(a, c, b, b, c, dd);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

// Traditional carved timber balustrade railing
function timberRail(B, len, x, y, z, ry = 0) {
  B.push(x, y, z, ry);
  B.box('beam', len, 0.12, 0.12, 0, 0.98, 0, { c: CEDAR, grain: 1 });
  B.box('beam', len, 0.08, 0.08, 0, 0.48, 0, { c: VERM, grain: 1 });
  const n = max(2, Math.round(len / 1.7));
  for (let i = 0; i <= n; i++) {
    const px = -len / 2 + i * len / n;
    B.box('beam', 0.14, 1.12, 0.14, px, 0.54, 0, { c: CEDAR });
    B.box('bronze', 0.17, 0.12, 0.17, px, 1.14, 0, { c: GOLD });
  }
  B.pop();
}

// Warm glowing Eastern amber palace lantern (暖黄宫灯)
function palaceLantern(B, lamps, x, y, z, t, big = false) {
  const s = big ? 1.35 : 1.0;
  B.box('metalDark', 0.04, 0.36 * s, 0.04, x, y + 0.28 * s, z);
  B.cyl('beam', 0.22 * s, 0.26 * s, 0.08 * s, x, y + 0.12 * s, z, { seg: 8, c: CEDAR });
  B.cyl('lantern', 0.18 * s, 0.16 * s, 0.38 * s, x, y - 0.08 * s, z, { seg: 8 });
  B.cyl('beam', 0.16 * s, 0.10 * s, 0.08 * s, x, y - 0.30 * s, z, { seg: 8, c: VERM });
  const p = new T.Vector3(x, y - 0.06 * s, z).applyMatrix4(B.base);
  lamps.push({ p, t, big });
}

// Eastern cliffside & waterside stilt pavilion (悬崖/水岸飞檐阁楼 — v2_b_int.jpg!)
function easternPavilion(B, r, lamps, tRef, w, d, fl, stiltH) {
  const FH = 3.1, y0 = max(1.0, stiltH);
  // Sturdy cedar stilt pilings reaching firmly into water or cliff face
  const nx = max(2, Math.round(w / 2.6)), nz = max(2, Math.round(d / 2.6));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    if (i > 0 && i < nx && j > 0 && j < nz) continue;
    const px = -w / 2 + i * w / nx, pz = -d / 2 + j * d / nz;
    B.box('beam', 0.28, y0 + 10, 0.28, px, (y0 - 10) / 2, pz, { c: CEDAR });
  }
  if (y0 > 2.2) {
    for (const s of [-1, 1]) {
      B.box('beam', w + 0.4, 0.24, 0.24, 0, y0 - 0.25, s * d / 2, { c: CEDAR });
      B.box('beam', w * 0.85, 0.14, 0.14, 0, y0 * 0.5, s * d / 2, { rz: 0.28, c: CEDAR });
      B.box('beam', w * 0.85, 0.14, 0.14, 0, y0 * 0.5, s * d / 2, { rz: -0.28, c: CEDAR });
    }
  }
  // Wrap-around timber veranda deck + railings
  const pw = w + 2.2, pd = d + 2.6;
  B.box('wood', pw, 0.26, pd, 0, y0, 0.4, { c: [0.56, 0.44, 0.34], tile: 2.2 });
  timberRail(B, pw * 0.36, -pw * 0.31, y0 + 0.12, pd / 2 + 0.32, 0);
  timberRail(B, pw * 0.36, pw * 0.31, y0 + 0.12, pd / 2 + 0.32, 0);

  for (let f = 0; f < fl; f++) {
    const yb = y0 + f * FH, fw = w - f * 0.65, fd = d - f * 0.55;
    B.box('eastern', fw, FH, fd, 0, yb + FH / 2, 0, { c: [0.92, 0.88, 0.82], tile: 3.2, grime: f == 0 ? 0.72 : 0.88 });
    // Vermilion-accented corner columns & eaves brackets (斗拱意向)
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      B.cyl('beam', 0.18, 0.20, FH + 0.15, sx * (fw / 2 + 0.08), yb + FH / 2, sz * (fd / 2 + 0.08), { seg: 8, c: VERM });
    }
    // Warm glowing lattice paper windows across front & sides
    const nw = max(2, floor(fw / 2.2));
    for (let i = 0; i < nw; i++) {
      const wx = -fw / 2 + (i + 0.5) * fw / nw;
      B.box('lantern', 1.15, 1.45, 0.14, wx, yb + 1.55, fd / 2 + 0.04, { c: [1.0, 0.84, 0.56] });
      if (r() < 0.7) B.box('lantern', 1.15, 1.4, 0.14, wx, yb + 1.55, -fd / 2 - 0.04, { c: [1.0, 0.82, 0.52] });
    }
    // Sweeping upturned tiled eave roof for EVERY story (multi-eave Eastern pavilion silhouette!)
    const rw = fw + 3.2, rd = fd + 3.2, rh = f == fl - 1 ? 2.4 : 1.35;
    B.add('tileRoof', flyingRoofGeo(rw, rd, rh, 0.72), 0, yb + FH - 0.15, 0, { c: TILE });
    if (f == fl - 1) {
      // Ornamental ridge beam & upturned chiwen finials
      B.box('tileRoof', max(1.6, fw * 0.45), 0.34, 0.28, 0, yb + FH + rh - 0.05, 0, { c: [0.36, 0.40, 0.42] });
      for (const sx of [-1, 1]) B.box('bronze', 0.28, 0.65, 0.24, sx * max(0.9, fw * 0.24), yb + FH + rh + 0.22, 0, { rz: -sx * 0.25, c: GOLD });
    }
    // Warm amber palace lanterns hanging under front upturned eaves!
    if (f == 0 || f == fl - 1) {
      for (const sx of [-1, 1]) palaceLantern(B, lamps, sx * (fw / 2 + 1.05), yb + FH - 0.35, fd / 2 + 1.05, tRef, false);
    }
  }
}

// 5-Tiered Eastern Wooden Island Pagoda (五层飞檐古塔 — hero centerpiece of v2_b_int.jpg!)
function buildPagoda(B, lamps, tT, zT) {
  const hT = terrain(tT, zT);
  B.at(frame(tT, zT, hT - 0.6, 0.18));
  // Tiered stone plinth & steps
  B.cyl('stone', 6.8, 7.8, 3.2, 0, 1.6, 0, { seg: 8, tile: 2.6, c: [0.68, 0.72, 0.70] });
  B.cyl('stone', 5.8, 6.2, 1.4, 0, 3.8, 0, { seg: 8, tile: 2.6, c: [0.74, 0.76, 0.74] });

  let y = 4.4;
  const tiers = 5;
  for (let i = 0; i < tiers; i++) {
    const f = i / (tiers - 1);
    const w = lerp(8.6, 4.6, f), h = lerp(4.6, 3.4, f), eaveW = w + lerp(4.8, 3.2, f);
    // Core octagonal/square timber chamber + vermilion corner columns
    B.box('eastern', w, h, w, 0, y + h / 2, 0, { c: [0.90, 0.85, 0.78], tile: 3.0 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      B.cyl('beam', 0.22, 0.24, h + 0.15, sx * (w / 2 + 0.12), y + h / 2, sz * (w / 2 + 0.12), { seg: 8, c: VERM });
    }
    // Glowing warm lattice windows on all 4 faces of every tier!
    for (let s = 0; s < 4; s++) {
      B.push(0, y + h * 0.52, 0, s * PI / 2);
      B.box('lantern', w * 0.42, h * 0.52, 0.16, 0, 0, w / 2 + 0.04, { c: [1.0, 0.86, 0.56] });
      B.pop();
    }
    // Encircling balcony railing
    for (let s = 0; s < 4; s++) {
      B.push(0, y + 0.05, 0, s * PI / 2);
      timberRail(B, w + 1.2, 0, 0, w / 2 + 0.65, 0);
      B.pop();
    }
    // Sweeping upturned flying-eave tiled roof for this tier!
    const rh = i == tiers - 1 ? 3.2 : 1.75;
    B.add('tileRoof', flyingRoofGeo(eaveW, eaveW, rh, 1.05), 0, y + h - 0.15, 0, { c: TILE });
    if (i == 0 || i == 2 || i == tiers - 1) {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
        if ((sx + sz) === 0 && i == 2) continue;
        palaceLantern(B, lamps, sx * (eaveW * 0.44), y + h - 0.25, sz * (eaveW * 0.44), tT, i == 0);
      }
    }
    y += h + (i == tiers - 1 ? rh : 0.85);
  }
  // Gilded bronze pagoda spire finial (鎏金塔刹)
  B.cyl('bronze', 0.12, 0.72, 6.2, 0, y + 2.8, 0, { seg: 10, c: GOLD });
  for (let k = 0; k < 4; k++) B.add('bronze', new T.TorusGeometry(0.65 - k * 0.12, 0.09, 6, 16).rotateX(PI / 2), 0, y + 1.2 + k * 0.9, 0, { c: GOLD });
  B.add('lantern', new T.SphereGeometry(0.45, 10, 8), 0, y + 6.1, 0, { c: [1.0, 0.9, 0.6] });
  lamps.push({ p: new T.Vector3(0, y + 6.2, 0).applyMatrix4(B.base), t: tT, big: true });
}

// Sculpted curved tapered rear bronze crown fin (matches the 7 dramatic flared curved blades in v2_b_ext.jpg!)
function crownFinGeo(len, baseW, thick) {
  const seg = 9, pos = [], uv = [], idx = [];
  for (let i = 0; i <= seg; i++) {
    const u = i / seg; // 0 = collar root, 1 = sharp tip
    const z = -u * len;
    // Bold sweeping outward radial flare + sharp sculpted lotus-blade taper!
    const yOut = 48 * Math.pow(max(0, u), 1.32);
    const hw = (baseW / 2) * Math.pow(max(0, 1 - u), 1.25) + 0.4;
    const ht = (thick / 2) * (1 - 0.78 * u);
    pos.push(-hw, yOut + ht, z, hw, yOut + ht, z, hw, yOut - ht, z, -hw, yOut - ht, z);
    uv.push(0, u * 4, 1, u * 4, 1, u * 4, 0, u * 4);
    if (i < seg) {
      const a = i * 4, b = (i + 1) * 4;
      for (let k = 0; k < 4; k++) {
        const k1 = (k + 1) % 4;
        idx.push(a + k, b + k, a + k1, a + k1, b + k, b + k1);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

export function buildWorld(scene, mats) {
  const B = new Builder(), r = rng(17), colliders = [], lamps = [], anim = [], smokes = [], rects = [];
  const addRect = (t, z, hw, hd, yaw) => { const c = { t, z, hw, hd, yaw, rr: hypot(hw, hd) }; colliders.push(c); rects.push(c); };
  const blocked = (t, z, rad) => { for (const c of rects) if (hypot(wrap(t - c.t) * R, z - c.z) < c.rr + rad) return true; return false; };

  // =========================================================================
  // 1. WATERSIDE VILLAGE, VIEWING PIER & STILT PAVILIONS (t ~ 0.15 - 0.95)
  // =========================================================================
  {
    // Foreground Weathered Stone-and-Timber Pier (t = 0.28)
    const tDock = 0.28, zShore = riverZ(tDock) + riverW(tDock) + 1.5, wl = waterLevel(tDock, zShore);
    const zWater = riverZ(tDock) + riverW(tDock) - 6.2;
    decks.push({ t: tDock, hw: 3.4, z0: zWater, z1: zShore + 4.5, h0: wl + 0.95, h1: wl + 0.95, arch: 0 });
    const dLen = (zShore + 4.5) - zWater, zMid = (zWater + zShore + 4.5) / 2;
    rects.push({ t: tDock, z: zMid, hw: 3.3, hd: dLen / 2 + 0.35, yaw: 0, rr: hypot(3.3, dLen / 2 + 0.35) });
    B.at(frame(tDock, zMid, wl + 0.95, 0));
    B.box('stone', 6.4, 0.32, dLen, 0, -0.16, 0, { c: [0.64, 0.62, 0.58], tile: 2.2 });
    for (const sx of [-2.8, 0, 2.8]) for (let zz = -dLen / 2 + 0.6; zz <= dLen / 2; zz += 2.6) {
      B.cyl('beam', 0.18, 0.22, 4.6, sx, -2.4, zz, { seg: 7, c: CEDAR });
    }
    timberRail(B, dLen - 3.6, -3.05, 0, 1.8, PI / 2);
    timberRail(B, dLen - 3.6, 3.05, 0, 1.8, PI / 2);
    // Low stone corner bollards + warm lantern posts set back from the clear viewing tip
    for (const sx of [-2.9, 2.9]) {
      B.box('stone', 0.42, 0.95, 0.42, sx, 0.45, -dLen / 2 + 0.45, { c: [0.58, 0.58, 0.55] });
      B.box('beam', 0.22, 3.2, 0.22, sx, 1.6, -dLen / 2 + 3.2, { c: VERM });
      B.box('beam', 0.16, 0.16, 0.85, sx, 3.0, -dLen / 2 + 2.9, { c: CEDAR });
      palaceLantern(B, lamps, sx, 2.68, -dLen / 2 + 2.6, tDock, false);
    }

    const lowPavs = [
      { t: 0.36, side: -1, off: 1.5, w: 6.8, d: 5.4, fl: 2 },
      { t: 0.42, side: 1, off: 3.0, w: 7.4, d: 5.8, fl: 2 },
      { t: 0.48, side: -1, off: 2.2, w: 6.0, d: 4.8, fl: 1 },
      { t: 0.64, side: 1, off: 2.0, w: 8.0, d: 6.2, fl: 2 },
      { t: 0.74, side: -1, off: 1.2, w: 6.4, d: 5.0, fl: 2 },
      { t: 0.84, side: 1, off: 3.4, w: 6.6, d: 5.2, fl: 1 },
      { t: 5.88, side: 1, off: 2.8, w: 6.4, d: 5.0, fl: 1 },
      { t: 6.02, side: -1, off: 1.8, w: 7.0, d: 5.4, fl: 2 },
    ];
    for (const h of lowPavs) {
      const rz = riverZ(h.t), rw = riverW(h.t), z = rz + h.side * (rw + h.off);
      const gh = terrain(h.t, z), wl_ = waterLevel(h.t, z);
      const stilt = max(1.5, wl_ + 1.9 - gh), yaw = h.side > 0 ? PI : 0;
      B.at(frame(h.t, z, gh, yaw));
      easternPavilion(B, r, lamps, h.t, h.w, h.d, h.fl, stilt);
      addRect(h.t, z, h.w / 2 + 1.4, h.d / 2 + 1.4, yaw);
    }
  }

  // =========================================================================
  // 2. PAGODA ISLAND BASIN: 5-TIER WOODEN PAGODA + WATERSIDE STILT PAVILIONS (t ~ 1.35 - 2.15)
  // =========================================================================
  {
    const tT = 1.68, zT = -1.0;
    buildPagoda(B, lamps, tT, zT);
    colliders.push({ t: tT, z: zT, r: 7.2 });

    const islePavs = [
      { t: 1.44, z: -14.5, w: 6.6, d: 5.4, fl: 2 },
      { t: 1.54, z: 14.5, w: 7.4, d: 5.6, fl: 2 },
      { t: 1.62, z: -17.0, w: 6.4, d: 5.2, fl: 2 },
      { t: 1.78, z: 15.5, w: 6.8, d: 5.4, fl: 2 },
      { t: 1.88, z: -14.0, w: 7.0, d: 5.4, fl: 2 },
      { t: 1.98, z: 12.2, w: 6.2, d: 4.8, fl: 1 },
    ];
    for (const ch of islePavs) {
      const gh = terrain(ch.t, ch.z), wl_ = waterLevel(ch.t, ch.z);
      const stilt = max(4.8, wl_ + 5.2 - gh), yaw = ch.z > 0 ? PI : 0;
      B.at(frame(ch.t, ch.z, gh, yaw));
      easternPavilion(B, r, lamps, ch.t, ch.w, ch.d, ch.fl, stilt);
      addRect(ch.t, ch.z, ch.w / 2 + 1.2, ch.d / 2 + 1.2, yaw);
    }
  }

  // =========================================================================
  // 3. MISTY SHAN-SHUI KARST GORGE: CLIFF-CLINGING PAVILIONS & HILLTOP TEMPLE (t ~ 2.55 - 3.65)
  // =========================================================================
  {
    const gorgePavs = [
      { t: 2.66, side: 1, off: 5.4, w: 6.4, d: 5.0, fl: 2 },
      { t: 2.78, side: -1, off: 5.0, w: 6.8, d: 5.2, fl: 2 },
      { t: 2.98, side: 1, off: 5.2, w: 7.2, d: 5.4, fl: 2 },
      { t: 3.24, side: -1, off: 5.4, w: 6.6, d: 5.0, fl: 2 },
      { t: 3.38, side: 1, off: 5.6, w: 6.4, d: 4.8, fl: 2 },
      { t: 3.56, side: -1, off: 5.8, w: 7.0, d: 5.2, fl: 2 },
    ];
    for (const gh_ of gorgePavs) {
      const z = riverZ(gh_.t) + gh_.side * (riverW(gh_.t) + gh_.off);
      const h = terrain(gh_.t, z), yaw = gh_.side > 0 ? PI : 0;
      B.at(frame(gh_.t, z, h, yaw));
      easternPavilion(B, r, lamps, gh_.t, gh_.w, gh_.d, gh_.fl, 4.4);
      addRect(gh_.t, z, gh_.w / 2 + 1.2, gh_.d / 2 + 1.2, yaw);
    }
    // High Cliffside Lantern Temple Overlook at t = 3.12
    const sr = sites.find(s => s.k == 'gorge_temple');
    B.at(frame(sr.t, sr.z, terrain(sr.t, sr.z) - 0.3, PI * 0.92));
    easternPavilion(B, r, lamps, sr.t, 8.2, 6.8, 2, 2.2);
    addRect(sr.t, sr.z, 5.2, 4.5, PI * 0.92);
  }

  // =========================================================================
  // 4. ARCHED COVERED CORRIDOR BRIDGES (拱形风雨廊桥 — v2_b_int.jpg!)
  // =========================================================================
  const buildBridge = (t, z0, z1, hw, h0, h1, arch, covered) => {
    decks.push({ t, hw: hw + 0.15, z0, z1, h0, h1, arch });
    const n = Math.ceil((z1 - z0) / 2.2), yy = u => lerp(h0, h1, u) + arch * (1 - (2 * u - 1) ** 2);
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n, um = (u0 + u1) / 2, z = lerp(z0, z1, um), len = (z1 - z0) / n;
      const sl = Math.atan2(yy(u1) - yy(u0), len);
      B.at(frame(t, z, yy(um)));
      B.box('wood', hw * 2, 0.22, len + 0.06, 0, -0.11, 0, { rx: -sl, c: [0.54, 0.44, 0.34], tile: 1.8 });
      // Stone arch rib beneath deck
      B.box('stone', hw * 1.85, 0.65, len + 0.08, 0, -0.52, 0, { rx: -sl, c: [0.62, 0.64, 0.62], tile: 2.2 });
      for (const sx of [-1, 1]) {
        B.box('beam', 0.14, 0.14, len + 0.08, sx * (hw - 0.08), 1.02, 0, { rx: -sl, c: CEDAR });
        B.box('beam', 0.10, 0.10, len + 0.08, sx * (hw - 0.08), 0.54, 0, { rx: -sl, c: VERM });
        if (i % 2 == 0) {
          B.cyl('beam', 0.12, 0.13, covered ? 3.2 : 1.25, sx * (hw - 0.08), covered ? 1.55 : 0.56, 0, { seg: 6, c: VERM });
          if (covered && i % 4 == 0) palaceLantern(B, lamps, sx * (hw + 0.18), 2.55, 0, t, false);
          const bed = terrain(t, z), top = yy(um);
          if (bed < top - 0.6 && (top - bed < 12 || abs(z - riverZ(t)) > riverW(t) + 1.5)) {
            B.box('stone', 0.42, top - bed + 1.0, 0.42, sx * (hw - 0.15), -(top - bed) / 2 - 0.4, 0, { c: [0.55, 0.58, 0.56] });
          }
        }
      }
      // Curved tiled corridor roof over covered bridges (风雨廊桥瓦顶!)
      if (covered) {
        for (const sx of [-1, 1]) {
          B.box('tileRoof', hw + 1.1, 0.16, len + 0.14, sx * (hw * 0.5 + 0.35), 3.35, 0, { rx: -sl, rz: -sx * 0.48, c: TILE, tile: 1.6 });
        }
        B.box('tileRoof', 0.32, 0.24, len + 0.16, 0, 3.92, 0, { rx: -sl, c: [0.36, 0.42, 0.44] });
      }
    }
    // Upturned bridge-gate pavilion crowns at both ends of covered bridges
    if (covered) {
      for (const [ez, eh] of [[z0 + 1.2, h0], [z1 - 1.2, h1]]) {
        B.at(frame(t, ez, eh));
        B.add('tileRoof', flyingRoofGeo(hw * 2 + 2.8, 3.6, 1.8, 0.65), 0, 3.1, 0, { c: TILE });
      }
    }
  };
  for (const b of bridges) {
    const rz = riverZ(b.t), w = riverW(b.t), z0 = rz - w - 7.0, z1 = rz + w + 7.0;
    const h0 = max(terrain(b.t, z0), waterLevel(b.t, z0) + b.hi);
    const h1 = max(terrain(b.t, z1), waterLevel(b.t, z1) + b.hi);
    buildBridge(b.t, z0, z1, 1.65, h0 + 0.15, h1 + 0.15, 2.2, b.covered);
  }

  // =========================================================================
  // 5. JADE RESERVOIR, STONE-TIMBER VIEWING DOCK & SWEEPING CURVED HYDRO-DAM (t ~ 4.06 - 5.24, v2_b_int.jpg!)
  // =========================================================================
  {
    const RES = WATER + LIFT, zc = riverZ(TD), w = riverW(TD), top = RES + 4.4, LO = WATER + MID, bot = LO - 3.2, H = top - bot;
    const span = min(W - 4, 2 * (w + 18)), segs = 22, bow = 9.5;

    // Sweeping Concave Curved Stone-and-Timber Dam (matches v2_b_int.jpg center!)
    for (let i = 0; i < segs; i++) {
      const u0 = i / segs * 2 - 1, u1 = (i + 1) / segs * 2 - 1, um = (u0 + u1) / 2;
      const za = zc + u0 * span / 2, zb = zc + u1 * span / 2, zm = (za + zb) / 2;
      const da = bow * (1 - u0 * u0), db = bow * (1 - u1 * u1), dm = (da + db) / 2;
      const segW = hypot(zb - za, db - da) + 0.45;
      const ang = Math.atan2(db - da, zb - za);
      const isSpill = abs(um) < 0.11;
      // Pronounced upturned crest wings toward the cliff abutments (just like v2_b_int.jpg!)
      const wingLift = 3.6 * Math.pow(abs(um), 2.1);
      B.at(frame(TD + dm / R, zm, 0, PI / 2 - ang));
      if (isSpill) {
        const sh_ = RES - 0.6 - bot;
        B.box('stone', segW, sh_, 4.2, 0, bot + sh_ / 2, 0, { tile: 3.2, c: [0.58, 0.62, 0.60] });
      } else {
        B.box('stone', segW, H + wingLift, 4.6, 0, bot + (H + wingLift) / 2, 0, { tile: 3.2, c: [0.58, 0.62, 0.60] });
        B.box('stone', segW, (H + wingLift) * 0.58, 3.4, 0, bot + (H + wingLift) * 0.29, 2.8, { tile: 3.2, c: [0.50, 0.54, 0.54] });
        if (i % 2 == 0) {
          B.box('beam', 1.05, H + wingLift + 1.8, 2.6, 0, bot + (H + wingLift) / 2 + 0.3, -2.5, { rx: -0.09, c: CEDAR });
          B.box('beam', 0.95, H + wingLift + 1.6, 2.4, 0, bot + (H + wingLift) / 2 + 0.3, 2.4, { rx: 0.11, c: CEDAR });
          B.box('bronze', 1.25, 0.55, 5.2, 0, top + wingLift - 0.35, 0, { c: BRONZE });
        }
      }
      B.box('wood', segW + 0.2, 0.34, 5.2, 0, top + wingLift, 0, { c: [0.64, 0.50, 0.36], tile: 1.8 });
      for (const sz of [-1, 1]) {
        B.box('beam', segW + 0.2, 0.16, 0.16, 0, top + wingLift + 1.15, sz * 2.3, { c: CEDAR });
        B.box('beam', 0.20, 1.30, 0.20, 0, top + wingLift + 0.65, sz * 2.3, { c: CEDAR });
      }
      if (i % 4 == 1 && !isSpill) palaceLantern(B, lamps, 0, top + wingLift + 2.3, 2.3, TD, false);
    }
    decks.push({ t: TD + bow * 0.7 / R, hw: 4.5, z0: zc - span / 2, z1: zc + span / 2, h0: top + 0.15, h1: top + 0.15, arch: 0 });

    // Central Timber Sluice Gantry Crane over the Dam Spillway (v2_b_int.jpg center!)
    B.at(frame(TD + bow / R, zc, 0, PI / 2));
    for (const sx of [-5.6, -2.5, 2.5, 5.6]) B.box('beam', 0.42, 11.2, 0.42, sx, top + 5.6, 0, { c: CEDAR });
    B.box('beam', 13.4, 0.52, 0.52, 0, top + 10.4, 0, { c: CEDAR });
    B.box('beam', 11.8, 0.40, 0.40, 0, top + 7.0, 0, { c: VERM });
    for (const sx of [-4.0, 4.0]) B.box('beam', 0.26, 4.4, 0.26, sx, top + 8.6, 0, { rz: sx > 0 ? 0.52 : -0.52, c: CEDAR });
    palaceLantern(B, lamps, 0, top + 9.0, 0.5, TD, true);

    const sh = LIFT - MID + 1.0, sg = new T.PlaneGeometry(8.5, sh, 8, 18), sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) { const dr = sh / 2 - sp.getY(i); sp.setZ(i, 2.1 + 1.8 * Math.sqrt(max(0, dr)) * 0.55); }
    sg.computeVertexNormals(); B.add('fall', sg, 0, LO + sh / 2 - 0.4, 0);
    const fo = new T.SphereGeometry(1, 16, 10); fo.scale(6.2, 1.2, 3.8);
    B.add('fall', fo, 0, LO + 0.15, 5.8, { c: [0.88, 0.96, 0.94] });
    for (let k = 0; k < 6; k++) smokes.push({ p: new T.Vector3((k - 2.5) * 1.8, LO + 0.9, 6.2).applyMatrix4(B.base), t: TD, mist: 0.75 });

    // Foreground Weathered Stone Viewing Pier on the Reservoir facing the Dam (exact v2_b_int.jpg foreground!)
    const tResPier = 4.86, zResPier = -2.0;
    B.at(frame(tResPier, zResPier, RES + 1.2, PI / 2));
    B.box('stone', 8.2, 0.65, 11.0, 0, -0.32, 0, { c: [0.58, 0.60, 0.58], tile: 2.0 });
    for (const sx of [-3.6, 3.6]) for (const sz of [-4.6, 0, 4.8]) {
      B.box('beam', 0.42, 7.5, 0.42, sx, -3.8, sz, { c: CEDAR });
      if (sz > 4.0) B.box('stone', 0.55, 1.45, 0.55, sx, 0.7, sz, { c: [0.54, 0.56, 0.54] });
    }
    B.box('beam', 7.6, 0.24, 0.28, 0, 0.12, 5.4, { c: CEDAR });

    // Reservoir shore stilt boathouses & pavilions (v2_b_int.jpg bottom-left & right!)
    for (const rh of [
      { t: 4.50, z: 32, w: 7.0, d: 5.4, fl: 2 },
      { t: 4.72, z: -32, w: 7.4, d: 5.6, fl: 2 },
      { t: 4.94, z: 31, w: 6.6, d: 5.2, fl: 2 },
      { t: 5.06, z: -29, w: 6.8, d: 5.2, fl: 1 },
    ]) {
      const gh = terrain(rh.t, rh.z), stilt = max(2.2, RES + 1.8 - gh);
      B.at(frame(rh.t, rh.z, gh, rh.z > 0 ? PI : 0));
      easternPavilion(B, r, lamps, rh.t, rh.w, rh.d, rh.fl, stilt);
      addRect(rh.t, rh.z, rh.w / 2 + 1.2, rh.d / 2 + 1.2, 0);
    }

    // Tall Water-Sluice Timber Crane Frame on the +Z Reservoir bank (v2_b_int.jpg right!)
    B.at(frame(5.04, 21, RES - 5.0, 0.1));
    for (const sx of [-5.2, 5.2]) for (const sz of [-3.2, 3.2]) B.box('beam', 0.48, 22, 0.48, sx, 11, sz, { c: CEDAR });
    B.box('beam', 12.6, 0.65, 0.65, 0, 20.5, 3.2, { c: CEDAR }).box('beam', 12.6, 0.65, 0.65, 0, 20.5, -3.2, { c: CEDAR });
    B.box('beam', 0.55, 0.55, 7.6, -5.2, 20.5, 0, { c: CEDAR }).box('beam', 0.55, 0.55, 7.6, 5.2, 20.5, 0, { c: CEDAR });

    // Stone Aqueduct Water-Lift Sluice at t = TP (4.06)
    const zp = riverZ(TP), wp = riverW(TP), sp2 = min(W - 6, 2 * (wp + 14)), botP = WATER - 2.6, ptop = RES + 4.8, PH = ptop - botP;
    B.at(frame(TP, zp, 0, PI / 2));
    B.box('stone', sp2, PH, 8.2, 0, botP + PH / 2, 0, { tile: 4.5, c: [0.56, 0.60, 0.58] });
    B.box('bronze', sp2 + 2.4, 1.1, 9.6, 0, ptop + 0.4, 0, { tile: 6, c: BRONZE });
    for (let k = -1; k <= 1; k++) {
      const xo = k * (sp2 * 0.28);
      B.box('beam', 4.6, 3.0, 2.8, xo, RES + 2.6, 5.2, { c: CEDAR });
      const pg = new T.PlaneGeometry(3.8, 3.6, 4, 8), pp = pg.attributes.position;
      for (let i = 0; i < pp.count; i++) { const dr = 1.8 - pp.getY(i); pp.setZ(i, 6.4 + 0.9 * Math.sqrt(max(0, dr))); }
      pg.computeVertexNormals(); B.add('fall', pg, xo, RES + 1.0, 0);
    }
    decks.push({ t: TP, hw: 4.5, z0: zp - sp2 / 2, z1: zp + sp2 / 2, h0: ptop + 1.0, h1: ptop + 1.0, arch: 0 });
  }

  // Side shan-shui cliff waterfalls & rapids mist
  for (const f of falls) {
    const FH = 30, t = f.t + fallC(f, -HW + 2) / R, LV = WATER;
    B.at(frame(t, -HW + 0.5, 0));
    B.box('stone', 6.8, 4.5, 2.8, 0, FH + 1.5, 1.4, { tile: 4, c: [0.58, 0.62, 0.60] });
    const g = new T.PlaneGeometry(4.4, FH + 1.2, 6, 26), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const dr = (FH + 1.2) / 2 - p.getY(i), x = p.getX(i);
      p.setZ(i, 3.0 + 1.4 * Math.sqrt(max(0, dr)) * 0.35); p.setX(i, x * (1 + dr * 0.01));
    }
    g.computeVertexNormals(); B.add('fall', g, 0, (FH + 1.2) / 2 + LV, 0);
    for (let k = 0; k < 3; k++) smokes.push({ p: new T.Vector3((k - 1) * 1.4, LV + 0.8, 5.2).applyMatrix4(B.base), t, mist: 0.65 });
  }
  for (let i = 0; i < 5; i++) {
    const t = TD + 0.09 + i * 0.105, rz = riverZ(t);
    for (let k = -1; k <= 1; k++) smokes.push({ p: P(t + 0.01, rz + k * 2.4, WATER + riverLift(t + 0.02) + 0.6), t, mist: 0.55 });
  }

  // =========================================================================
  // 6. THE BRONZE GLASS RING-WHEEL MEGASTRUCTURE (EXACT `v2_b_ext.jpg` & `mod_vs_1.png` SILHOUETTE!)
  //   - Front: Standing 5-Spoked Bronze Outer Wheel Ring at z = +HW + 78 with open circular hub!
  //   - Middle: Short, wide transparent crystal-glass habitat drum framed by ornate bronze collars & 5 longitudinal tie-beams!
  //   - Rear: 7 Sculpted Curved Flared Bronze Crown Fins sweeping backward from z = -HW!
  //   - STRICTLY NO ISS SOLAR PANELS!
  // =========================================================================
  B.at(new T.Matrix4());
  const Z_FRONT = HW + 78;

  // A. Main Habitat Glass Drum Bronze Collars (front +HW, middle 0, rear -HW)
  for (const s of [-1, 1]) {
    const zz = s * HW;
    B.add('bronze', new T.TorusGeometry(R + 4.5, 4.2, 10, 160), 0, 0, zz, { c: BRONZE });
    B.add('bronze', new T.TorusGeometry(R - 10, 2.2, 8, 160), 0, 0, zz, { c: GOLD });
    // Inner structural rim collar holding the terrain banks cleanly
    B.band('bronze', R + 5, zz, R - 14, zz, { c: [0.48, 0.40, 0.28], tile: 8, flip: s < 0 });
  }
  B.add('bronze', new T.TorusGeometry(R + 5.8, 2.8, 8, 160), 0, 0, 0, { c: BRONZE });
  // Open axial glass portal ring on +HW & -HW
  B.add('bronze', new T.TorusGeometry(24.5, 2.2, 10, 48), 0, 0, HW + 0.6, { c: GOLD });
  B.add('bronze', new T.TorusGeometry(16.5, 2.0, 10, 48), 0, 0, -HW - 0.6, { c: BRONZE });

  // B. STANDING FRONT FIVE-SPOKED BRONZE WHEEL RING (z = +HW + 78 — signature Stranger/v2_b_ext silhouette!)
  B.add('bronze', new T.TorusGeometry(R + 6.5, 5.2, 10, 160), 0, 0, Z_FRONT, { c: BRONZE });
  B.add('bronze', new T.TorusGeometry(R - 1.5, 2.0, 8, 160), 0, 0, Z_FRONT, { c: GOLD });
  // Open central circular hub ring (r = 38 — wide open for the cinematic camera glide!)
  B.add('bronze', new T.TorusGeometry(39.0, 4.2, 10, 48), 0, 0, Z_FRONT, { c: BRONZE });
  B.add('bronze', new T.TorusGeometry(33.5, 1.8, 8, 48), 0, 0, Z_FRONT, { c: GOLD });
  for (let i = 0; i < 5; i++) {
    const a = i * TAU / 5 + 0.16;
    const r0 = 40, r1 = R + 5, rMid = (r0 + r1) / 2, len = r1 - r0;
    // Wide sculpted bronze spoke connecting open central hub to outer wheel ring
    B.push(cos(a) * rMid, sin(a) * rMid, Z_FRONT, 0, 0, a);
    B.box('bronze', len, 13.5, 5.6, 0, 0, 0, { c: BRONZE, tile: 10 });
    B.box('bronze', len - 8, 4.2, 7.2, 0, 0, 0, { c: GOLD, tile: 8 });
    B.pop();
    // Sturdy longitudinal tie-beam linking the standing 5-spoke front wheel back across the glass drum to the rear collar!
    B.push(cos(a) * (R + 6.5), sin(a) * (R + 6.5), (Z_FRONT - HW) / 2, 0, 0, a);
    B.box('bronze', 7.5, 9.0, Z_FRONT + HW + 4, 0, 0, 0, { c: BRONZE, tile: 10 });
    B.pop();
  }

  // C. REAR SCULPTED FLARED BRONZE CROWN FINS (7 sweeping curved lotus-blades behind z = -HW — exact v2_b_ext.jpg right!)
  for (let i = 0; i < 7; i++) {
    const a = i * TAU / 7 + 0.18;
    B.push(cos(a) * (R + 2), sin(a) * (R + 2), -HW - 1.5, 0, 0, a - PI / 2);
    B.add('bronze', crownFinGeo(84, 34, 7.5), 0, 0, 0, { c: BRONZE });
    B.pop();
  }

  const meshes = B.finish(scene, mats, ['lantern', 'fall']);
  return { colliders, lamps, anim, blocked, meshes, smokes };
}
