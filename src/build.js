import * as T from 'three';
import { R, HW, W, Z_SUN, PI, TAU, WATER, sin, cos, abs, max, min, hypot, floor, tan, sm, lerp, wrap, rng, P, frame, Builder } from './common.js';
import { terrain, sites, bridges, decks, falls, fallC, LIFT, MID, TP, TD, waterLevel, riverLift, riverZ, riverW, pathZ } from './terrain.js';

const DARK = [0.22, 0.20, 0.18], TEAL = [0.24, 0.52, 0.48], RUST = [0.58, 0.27, 0.20], BRONZE = [0.46, 0.43, 0.36];
const pick = (r, a) => a[floor(r() * a.length)];

// Owlk / Stranger carved arched wooden railing segment (like ign_cinder_1.jpg & ign_gorge_0.jpg)
function owlkRail(B, len, x, y, z, ry = 0) {
  B.push(x, y, z, ry);
  B.box('beam', len, 0.12, 0.12, 0, 1.02, 0, { c: DARK, grain: 1 });
  B.box('beam', len, 0.09, 0.09, 0, 0.52, 0, { c: DARK, grain: 1 });
  const n = max(2, Math.round(len / 1.8));
  for (let i = 0; i <= n; i++) {
    const px = -len / 2 + i * len / n;
    B.box('beam', 0.14, 1.16, 0.14, px, 0.56, 0, { c: DARK });
    B.box('owlk', 0.18, 0.16, 0.18, px, 1.18, 0, { c: TEAL });
  }
  B.pop();
}

// Hanging cylindrical Stranger lantern (warm amber OR eerie cyan-green fire!)
function hangLantern(B, lamps, x, y, z, t, green = false) {
  B.box('metalDark', 0.04, 0.42, 0.04, x, y + 0.32, z);
  B.cyl('metalDark', 0.22, 0.26, 0.08, x, y + 0.14, z, { seg: 8 });
  B.cyl(green ? 'greenFire' : 'lantern', 0.15, 0.14, 0.38, x, y - 0.06, z, { seg: 8 });
  B.cyl('metalDark', 0.18, 0.12, 0.09, x, y - 0.28, z, { seg: 8 });
  const p = new T.Vector3(x, y - 0.05, z).applyMatrix4(B.base);
  lamps.push({ p, t, green: !!green });
}

// Signature Stranger / Owlk stilt timber lodge (vertical carved planks, horned gable finials, arched stilt braces!)
function owlkLodge(B, r, lamps, tRef, w, d, fl, stiltH, hasPorch = true) {
  const FH = 3.0, y0 = max(0.8, stiltH);
  // Tall wooden stilt pilings + arched knee braces down into water / slope
  const nx = max(2, Math.round(w / 2.6)), nz = max(2, Math.round(d / 2.6));
  for (let i = 0; i <= nx; i++) for (let j = 0; j <= nz; j++) {
    if (i > 0 && i < nx && j > 0 && j < nz) continue;
    const px = -w / 2 + i * w / nx, pz = -d / 2 + j * d / nz;
    B.box('beam', 0.28, y0 + 8.5, 0.28, px, (y0 - 8.5) / 2, pz, { c: DARK });
    if (y0 > 2.2 && (i == 0 || i == nx)) {
      B.box('beam', 0.18, 1.4, 0.18, px, y0 - 0.7, pz + (j == 0 ? 0.55 : -0.55), { rx: j == 0 ? -0.65 : 0.65, c: DARK });
    }
  }
  // Cross-bracing on tall water stilts (like Cinder Isles in ign_cinder_0.jpg)
  if (y0 > 2.4) {
    for (const s of [-1, 1]) {
      B.box('beam', w + 0.3, 0.22, 0.22, 0, y0 - 0.25, s * d / 2, { c: DARK });
      B.box('beam', 0.22, 0.22, d + 0.3, s * w / 2, y0 - 0.25, 0, { c: DARK });
      B.box('beam', w * 0.9, 0.14, 0.14, 0, y0 * 0.45, s * d / 2, { rz: 0.32, c: DARK });
      B.box('beam', w * 0.9, 0.14, 0.14, 0, y0 * 0.45, s * d / 2, { rz: -0.32, c: DARK });
    }
  }
  // Timber platform deck
  const pw = w + (hasPorch ? 1.8 : 0.6), pd = d + (hasPorch ? 2.8 : 0.6);
  B.box('wood', pw, 0.26, pd, 0, y0, hasPorch ? 0.8 : 0, { c: [0.52, 0.46, 0.38], tile: 2.2 });

  // Multi-story carved Owlk timber body
  const bodyCol = pick(r, [[0.85, 0.85, 0.82], [0.76, 0.82, 0.78], [0.9, 0.82, 0.76]]);
  const topY = y0 + fl * FH;
  for (let f = 0; f < fl; f++) {
    const yb = y0 + f * FH, fw = w - f * 0.35, fd = d - f * 0.25;
    B.box('owlk', fw, FH, fd, 0, yb + FH / 2, 0, { c: bodyCol, tile: 3.4, grime: f == 0 ? 0.65 : 0.85 });
    // Vertical corner pilasters & teal/rust horizontal fascia trim
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
      B.box('beam', 0.32, FH + 0.15, 0.32, sx * fw / 2, yb + FH / 2, sz * fd / 2, { c: DARK });
    }
    B.box('owlk', fw + 0.35, 0.24, fd + 0.35, 0, yb + FH - 0.1, 0, { c: TEAL });
    // Arched/tall recessed windows with subtle warm interior glow
    const nw = max(2, floor(fw / 2.6));
    for (let i = 0; i < nw; i++) {
      const wx = -fw / 2 + (i + 0.5) * fw / nw;
      const isDoor = f == 0 && i == floor(nw / 2);
      if (isDoor) {
        B.box('winDark', 1.25, 2.25, 0.16, wx, yb + 1.15, fd / 2 + 0.04);
        B.box('beam', 1.55, 0.24, 0.26, wx, yb + 2.35, fd / 2 + 0.08, { c: RUST });
        for (const s of [-1, 1]) B.box('beam', 0.18, 2.35, 0.22, wx + s * 0.68, yb + 1.18, fd / 2 + 0.08, { c: DARK });
        hangLantern(B, lamps, wx, yb + 2.2, fd / 2 + 0.42, tRef, false);
      } else {
        const lit = r() < 0.42;
        B.box(lit ? 'lantern' : 'winDark', 0.78, 1.35, 0.14, wx, yb + 1.55, fd / 2 + 0.04, { c: lit ? [1.0, 0.82, 0.56] : [1, 1, 1] });
        B.box('beam', 0.96, 0.16, 0.22, wx, yb + 2.28, fd / 2 + 0.08, { c: DARK });
        B.box('beam', 0.96, 0.14, 0.22, wx, yb + 0.85, fd / 2 + 0.08, { c: DARK });
      }
      if (r() < 0.55) {
        const lit2 = r() < 0.35;
        B.box(lit2 ? 'lantern' : 'winDark', 0.78, 1.3, 0.14, wx, yb + 1.55, -fd / 2 - 0.04, { c: lit2 ? [1.0, 0.82, 0.56] : [1, 1, 1] });
      }
    }
  }

  // Steep pitched stepped shingle roof with protruding dark timber ridge & SIGNATURE HORNED GABLE FINIALS (ign_lowlands_1.jpg!)
  const rw = w - (fl - 1) * 0.35, rd = d - (fl - 1) * 0.25;
  const pitch = 0.92 + r() * 0.12, ov = 0.75, rise = (rw / 2) * tan(pitch), sl = (rw / 2 + ov) / cos(pitch);
  for (const s of [-1, 1]) {
    B.box('shingle', sl + 0.15, 0.18, rd + 1.6, s * (rw / 2 + ov) / 2, topY + (rise - ov * tan(pitch)) / 2 + 0.15, 0, { rz: -s * pitch, c: [0.42, 0.45, 0.44], tile: 1.6 });
    // Front & back timber gables
    B.tri('owlk', [-rw / 2, topY, s * rd / 2], [rw / 2, topY, s * rd / 2], [0, topY + rise, s * rd / 2], { c: bodyCol, tile: 3.4 });
    // Iconic horned / owl-ear finial crest atop each gable peak!
    const fz = s * (rd / 2 + 0.35);
    B.box('beam', 0.32, 2.0, 0.24, 0, topY + rise + 0.85, fz, { c: RUST });
    for (const hs of [-1, 1]) {
      B.box('beam', 0.22, 1.45, 0.20, hs * 0.48, topY + rise + 1.55, fz, { rz: -hs * 0.26, c: DARK });
      B.box('owlk', 0.18, 0.55, 0.22, hs * 0.65, topY + rise + 2.25, fz, { rz: hs * 0.22, c: TEAL });
    }
  }
  // Glowing peak beacon lantern under front horned crest!
  hangLantern(B, lamps, 0, topY + rise + 0.72, rd / 2 + 0.65, tRef, r() < 0.22);
  B.box('beam', 0.26, 0.32, rd + 2.2, 0, topY + rise + 0.16, 0, { c: DARK });

  if (hasPorch) {
    owlkRail(B, pw * 0.36, -pw * 0.31, y0 + 0.12, pd / 2 + 0.72, 0);
    owlkRail(B, pw * 0.36, pw * 0.31, y0 + 0.12, pd / 2 + 0.72, 0);
    // Steps down from veranda
    for (let st = 0; st < 4; st++) B.box('wood', 1.8, 0.16, 0.45, 0, y0 - 0.25 * (st + 1), pd / 2 + 0.95 + st * 0.42, { c: [0.46, 0.42, 0.36] });
  }
}

export function buildWorld(scene, mats) {
  const B = new Builder(), r = rng(17), colliders = [], lamps = [], anim = [], smokes = [];
  const rects = [];
  const addRect = (t, z, hw, hd, yaw) => { const c = { t, z, hw, hd, yaw, rr: hypot(hw, hd) }; colliders.push(c); rects.push(c); };
  const blocked = (t, z, rad) => { for (const c of rects) if (hypot(wrap(t - c.t) * R, z - c.z) < c.rr + rad) return true; return false; };

  // =========================================================================
  // 1. RIVER LOWLANDS: ENTRY AIRLOCK, WOODEN PIER & STILT VILLAGE (t ~ 0.12 - 0.90)
  // =========================================================================
  {
    // Spawn wooden raft dock right at t = 0.28 overlooking the serene teal river & curving ring overhead!
    const tDock = 0.28, zShore = riverZ(tDock) + riverW(tDock) + 1.5, wl = waterLevel(tDock, zShore);
    const zWater = riverZ(tDock) + riverW(tDock) - 6.2;
    decks.push({ t: tDock, hw: 3.4, z0: zWater, z1: zShore + 4.5, h0: wl + 0.95, h1: wl + 0.95, arch: 0 });
    const dLen = (zShore + 4.5) - zWater, zMid = (zWater + zShore + 4.5) / 2;
    // Block vegetation strictly on the wooden pier footprint (never creating a bald lawn beside it!)
    rects.push({ t: tDock, z: zMid, hw: 3.3, hd: dLen / 2 + 0.35, yaw: 0, rr: hypot(3.3, dLen / 2 + 0.35) });
    B.at(frame(tDock, zMid, wl + 0.95, 0));
    B.box('wood', 6.4, 0.24, dLen, 0, -0.12, 0, { c: [0.56, 0.48, 0.38], tile: 2 });
    for (const sx of [-2.8, 0, 2.8]) for (let zz = -dLen / 2 + 0.6; zz <= dLen / 2; zz += 2.6) {
      B.cyl('beam', 0.16, 0.19, 4.6, sx, -2.4, zz, { seg: 7, c: DARK });
    }
    owlkRail(B, dLen - 3.6, -3.05, 0, 1.8, PI / 2);
    owlkRail(B, dLen - 3.6, 3.05, 0, 1.8, PI / 2);
    // Warm horned lantern posts flanking the mid-pier (behind the front viewing edge so view is 100% unobstructed!)
    for (const sx of [-2.95, 2.95]) {
      B.box('beam', 0.24, 3.4, 0.24, sx, 1.7, -dLen / 2 + 3.0, { c: DARK });
      B.box('beam', 0.18, 0.16, 0.85, sx, 3.2, -dLen / 2 + 2.7, { c: RUST });
      hangLantern(B, lamps, sx, 2.86, -dLen / 2 + 2.4, tDock, false);
    }

    // Iconic Stranger Airlock Entry Portal carved into +Z cliff wall just behind spawn (t = 0.20)
    const tAir = 0.20, zAir = min(HW - 8, riverZ(tAir) + riverW(tAir) + 18), hAir = terrain(tAir, zAir);
    B.at(frame(tAir, zAir, hAir, PI));
    B.box('metalDark', 12, 10, 6, 0, 5, -2.5, { c: BRONZE, tile: 4 });
    B.box('winDark', 4.6, 6.2, 0.5, 0, 3.2, 0.55);
    for (const sx of [-2.6, 2.6]) {
      B.box('bronze', 0.85, 7.6, 1.2, sx, 3.8, 0.7, { c: BRONZE });
      B.box('strip', 0.18, 5.2, 0.15, sx * 0.82, 2.8, 1.35);
    }
    B.box('bronze', 6.4, 1.2, 1.4, 0, 7.2, 0.7, { c: BRONZE });
    // Glowing white floor light-strips along stepped dark entry ramp (ign_stranger_0.jpg!)
    B.box('metalDark', 5.2, 0.4, 7.0, 0, 0.2, 4.0);
    for (const sx of [-1.7, 1.7]) B.box('strip', 0.14, 0.08, 6.8, sx, 0.45, 4.0);
    addRect(tAir, zAir, 6.5, 4.0, PI);

    // River Lowlands Stilt Houses along both banks!
    const lowHouses = [
      { t: 0.36, side: -1, off: 1.5, w: 6.4, d: 5.2, fl: 2 },
      { t: 0.42, side: 1, off: 3.0, w: 7.2, d: 5.6, fl: 2 },
      { t: 0.48, side: -1, off: 2.2, w: 5.8, d: 4.8, fl: 1 },
      { t: 0.64, side: 1, off: 1.8, w: 7.8, d: 6.0, fl: 2 }, // Projector Lodge!
      { t: 0.72, side: -1, off: 1.0, w: 6.0, d: 5.0, fl: 1 },
      { t: 0.82, side: 1, off: 3.5, w: 6.5, d: 5.2, fl: 2 },
      { t: 5.88, side: 1, off: 2.8, w: 6.2, d: 5.0, fl: 1 },
      { t: 6.02, side: -1, off: 1.6, w: 6.8, d: 5.4, fl: 2 },
    ];
    for (const h of lowHouses) {
      const rz = riverZ(h.t), rw = riverW(h.t), z = rz + h.side * (rw + h.off);
      const gh = terrain(h.t, z), wl_ = waterLevel(h.t, z);
      const stilt = max(1.4, wl_ + 1.8 - gh);
      const yaw = h.side > 0 ? PI : 0;
      B.at(frame(h.t, z, gh, yaw));
      owlkLodge(B, r, lamps, h.t, h.w, h.d, h.fl, stilt, true);
      addRect(h.t, z, h.w / 2 + 1.2, h.d / 2 + 1.4, yaw);
    }
  }

  // =========================================================================
  // 2. CINDER ISLES: ICONIC ISLAND TOWER + IN-WATER STILT TOWN + SUSPENDED CATWALKS (t ~ 1.35 - 2.15)
  // =========================================================================
  {
    // THE ISLAND TOWER (ign_cinder_1.jpg) standing proudly on the central mid-river rocky island!
    const tT = 1.68, zT = -1.0, hT = terrain(tT, zT);
    B.at(frame(tT, zT, hT - 0.5, 0));
    // Heavy stone/timber flared base
    B.cyl('stone', 5.6, 6.8, 3.6, 0, 1.8, 0, { seg: 10, tile: 2.8, c: [0.55, 0.62, 0.62] });
    // Towering 30m octagonal carved timber & verdigris tower shaft
    B.cyl('owlk', 4.6, 5.2, 26, 0, 16.5, 0, { seg: 8, tile: 4.5, c: [0.76, 0.84, 0.80] });
    // Vertical dark timber ribs & bronze bands
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8;
      B.box('beam', 0.42, 27.5, 0.55, cos(a) * 4.95, 16.5, sin(a) * 4.95, { ry: -a, c: DARK });
    }
    for (const yy of [7.5, 15.0, 22.5, 29.0]) {
      B.add('bronze', new T.TorusGeometry(5.1 - (yy - 7) * 0.02, 0.28, 6, 24).rotateX(PI / 2), 0, yy, 0, { c: BRONZE });
    }
    // Iconic circular branch-traceried emerald-green glowing windows on 4 faces!
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2;
      for (const wy of [11.2, 19.2, 26.2]) {
        B.push(cos(a) * 4.95, wy, sin(a) * 4.95, PI / 2 - a);
        B.cyl('towerWin', 1.45, 1.45, 0.24, 0, 0, 0, { seg: 16, rx: PI / 2 });
        B.add('metalDark', new T.TorusGeometry(1.52, 0.16, 6, 18), 0, 0, 0.08);
        B.pop();
      }
      lamps.push({ p: new T.Vector3(cos(a) * 6.2, 19.2, sin(a) * 6.2).applyMatrix4(B.base), t: tT, green: true, big: true });
    }
    // High peaked crown lantern spire with emerald fire core
    B.cyl('shingle', 0.6, 5.8, 7.5, 0, 33.2, 0, { seg: 8, c: [0.36, 0.42, 0.40] });
    B.cyl('greenFire', 1.2, 1.2, 3.2, 0, 30.8, 0, { seg: 10 });
    for (let i = 0; i < 4; i++) {
      const a = i * PI / 2;
      B.box('beam', 0.26, 3.6, 0.26, cos(a) * 1.9, 38.2, sin(a) * 1.9, { rz: -cos(a) * 0.2, rx: sin(a) * 0.2, c: RUST });
    }
    lamps.push({ p: new T.Vector3(0, 31.2, 0).applyMatrix4(B.base), t: tT, green: true, big: true });
    colliders.push({ t: tT, z: zT, r: 6.2 });

    // Multi-story IN-WATER stilt houses around Cinder Isles (just like ign_cinder_0.jpg!)
    const cinderHouses = [
      { t: 1.44, z: -14.5, w: 6.6, d: 5.4, fl: 2 },
      { t: 1.54, z: 14.5, w: 7.4, d: 5.6, fl: 2 },
      { t: 1.62, z: -17.0, w: 6.2, d: 5.2, fl: 2 },
      { t: 1.78, z: 15.5, w: 6.8, d: 5.4, fl: 2 },
      { t: 1.86, z: -14.0, w: 7.0, d: 5.4, fl: 2 },
      { t: 1.96, z: 12.0, w: 6.0, d: 4.8, fl: 1 },
    ];
    for (const ch of cinderHouses) {
      const gh = terrain(ch.t, ch.z), wl_ = waterLevel(ch.t, ch.z);
      const stilt = max(5.2, wl_ + 5.8 - gh);
      const yaw = ch.z > 0 ? PI : 0;
      B.at(frame(ch.t, ch.z, gh, yaw));
      owlkLodge(B, r, lamps, ch.t, ch.w, ch.d, ch.fl, stilt, true);
      addRect(ch.t, ch.z, ch.w / 2 + 1.0, ch.d / 2 + 1.0, yaw);
    }

    // High suspended catwalk connecting the Island Tower to the +Z stilt shore (ign_cinder_1.jpg!)
    const zShoreC = riverZ(tT) + riverW(tT) + 2.5, deckY = hT + 5.6;
    decks.push({ t: tT, hw: 1.6, z0: zT + 5.0, z1: zShoreC, h0: deckY, h1: deckY, arch: 0.6 });
    const cwLen = zShoreC - (zT + 5.0);
    B.at(frame(tT, (zT + 5.0 + zShoreC) / 2, deckY, 0));
    B.box('wood', 2.8, 0.22, cwLen, 0, -0.1, 0, { c: [0.52, 0.45, 0.36], tile: 1.8 });
    owlkRail(B, cwLen, -1.32, 0, 0, PI / 2);
    owlkRail(B, cwLen, 1.32, 0, 0, PI / 2);
    for (let zz = -cwLen / 2 + 3; zz < cwLen / 2 - 2; zz += 6.5) {
      for (const sx of [-1.2, 1.2]) B.box('beam', 0.26, 11.5, 0.26, sx, -5.8, zz, { c: DARK });
    }
  }

  // =========================================================================
  // 3. HIDDEN GORGE: CLIFFSIDE CANTILEVERED LODGES & RUINED TEMPLE (t ~ 2.55 - 3.65)
  // =========================================================================
  {
    const gorgeHouses = [
      { t: 2.66, side: 1, off: 5.5, w: 6.4, d: 5.0, fl: 2 },
      { t: 2.78, side: -1, off: 5.0, w: 6.8, d: 5.2, fl: 2 },
      { t: 2.98, side: 1, off: 5.2, w: 7.2, d: 5.4, fl: 2 },
      { t: 3.24, side: -1, off: 5.5, w: 6.6, d: 5.0, fl: 2 },
      { t: 3.38, side: 1, off: 5.8, w: 6.2, d: 4.8, fl: 2 },
      { t: 3.56, side: -1, off: 6.0, w: 7.0, d: 5.2, fl: 2 },
    ];
    for (const gh_ of gorgeHouses) {
      const z = riverZ(gh_.t) + gh_.side * (riverW(gh_.t) + gh_.off);
      const h = terrain(gh_.t, z), yaw = gh_.side > 0 ? PI : 0;
      B.at(frame(gh_.t, z, h, yaw));
      owlkLodge(B, r, lamps, gh_.t, gh_.w, gh_.d, gh_.fl, 4.2, true);
      addRect(gh_.t, z, gh_.w / 2 + 1, gh_.d / 2 + 1, yaw);
    }

    // Charred / Ruined Temple Overlook (ign_gorge_0.jpg) at t = 3.12
    const sr = sites.find(s => s.k == 'gorge_ruin');
    B.at(frame(sr.t, sr.z, terrain(sr.t, sr.z) - 0.2, PI * 0.92));
    B.box('stone', 9.2, 2.2, 8.2, 0, 1.0, 0, { tile: 2.6, c: [0.46, 0.52, 0.52] });
    // Broken charred timber arch & jagged rafters
    for (const sx of [-3.6, -1.6, 1.6, 3.6]) B.box('beam', 0.45, 5.2 + (abs(sx) < 2 ? 1.8 : 0), 0.45, sx, 4.2, 3.2, { c: [0.16, 0.15, 0.14] });
    B.box('beam', 8.2, 0.55, 0.55, 0, 6.2, 3.2, { c: [0.18, 0.17, 0.16] });
    for (let k = -3; k <= 3; k++) B.box('beam', 0.22, 4.2, 0.22, k * 1.1, 6.4, -0.5, { rx: 0.72, rz: (k % 2 ? 0.08 : -0.06), c: [0.18, 0.17, 0.15] });
    // Glowing emerald artifact brazier inside the charred ruin!
    B.cyl('metalDark', 0.85, 1.1, 0.75, 0, 2.4, 0, { seg: 8 });
    B.cyl('greenFire', 0.55, 0.32, 1.35, 0, 3.3, 0, { seg: 8 });
    lamps.push({ p: new T.Vector3(0, 3.8, 0).applyMatrix4(B.base), t: sr.t, green: true, big: true });
    addRect(sr.t, sr.z, 4.8, 4.2, PI * 0.92);
  }

  // =========================================================================
  // 4. ARCHED CARVED WOODEN BRIDGES ACROSS ALL SECTORS
  // =========================================================================
  const buildBridge = (t, z0, z1, hw, h0, h1, arch) => {
    decks.push({ t, hw: hw + 0.15, z0, z1, h0, h1, arch });
    const n = Math.ceil((z1 - z0) / 1.8), yy = u => lerp(h0, h1, u) + arch * (1 - (2 * u - 1) ** 2);
    for (let i = 0; i < n; i++) {
      const u0 = i / n, u1 = (i + 1) / n, um = (u0 + u1) / 2, z = lerp(z0, z1, um), len = (z1 - z0) / n;
      const sl = Math.atan2(yy(u1) - yy(u0), len);
      B.at(frame(t, z, yy(um)));
      B.box('wood', hw * 2, 0.16, len + 0.04, 0, -0.08, 0, { rx: -sl, c: [0.54, 0.46, 0.36], tile: 1.8 });
      for (const sx of [-1, 1]) {
        B.box('beam', 0.22, 0.34, len + 0.08, sx * (hw - 0.12), -0.26, 0, { rx: -sl, c: DARK });
        B.box('beam', 0.12, 0.12, len + 0.08, sx * (hw - 0.08), 1.04, 0, { rx: -sl, c: DARK });
        B.box('beam', 0.08, 0.09, len + 0.08, sx * (hw - 0.08), 0.56, 0, { rx: -sl, c: DARK });
        if (i % 2 == 0) {
          B.box('beam', 0.16, 1.32, 0.16, sx * (hw - 0.08), 0.56, -len / 2, { c: DARK });
          if (i % 6 == 0) hangLantern(B, lamps, sx * (hw + 0.16), 1.5, -len / 2, t, false);
          const bed = terrain(t, z - len / 2), top = yy(u0);
          if (bed < top - 0.6 && (top - bed < 14 || abs(z - len / 2 - riverZ(t)) > riverW(t) + 1.5)) {
            B.box('beam', 0.28, top - bed + 1.2, 0.28, sx * (hw - 0.15), -(top - bed) / 2 - 0.5, -len / 2, { c: DARK });
          }
        }
      }
    }
  };
  for (const b of bridges) {
    const rz = riverZ(b.t), w = riverW(b.t), z0 = rz - w - 7.5, z1 = rz + w + 7.5;
    const h0 = max(terrain(b.t, z0), waterLevel(b.t, z0) + b.hi);
    const h1 = max(terrain(b.t, z1), waterLevel(b.t, z1) + b.hi);
    buildBridge(b.t, z0, z1, 1.55, h0 + 0.15, h1 + 0.15, 1.2);
  }

  // =========================================================================
  // 5. GREAT RESERVOIR, SUBMERGED BELL VAULT, MASSIVE CURVED DAM & AQUEDUCT (t ~ 4.06 - 5.24)
  // =========================================================================
  {
    const RES = WATER + LIFT, zc = riverZ(TD), w = riverW(TD), top = RES + 2.2, LO = WATER + MID, bot = LO - 3.2, H = top - bot;
    const span = min(W - 4, 2 * (w + 18)), segs = 22, bow = 7.5;
    // TRUE SWEEPING CURVED CONCAVE HYDRO-DAM (ign_res_0.jpg!)
    for (let i = 0; i < segs; i++) {
      const u0 = i / segs * 2 - 1, u1 = (i + 1) / segs * 2 - 1, um = (u0 + u1) / 2;
      const za = zc + u0 * span / 2, zb = zc + u1 * span / 2, zm = (za + zb) / 2;
      const da = bow * (1 - u0 * u0), db = bow * (1 - u1 * u1), dm = (da + db) / 2;
      const segW = hypot(zb - za, db - da) + 0.45;
      const ang = Math.atan2(db - da, zb - za);
      const isSpill = abs(um) < 0.11;
      B.at(frame(TD + dm / R, zm, 0, PI / 2 - ang));
      if (isSpill) {
        // Lowered spillway weir crest
        const sh_ = RES - 0.6 - bot;
        B.box('stone', segW, sh_, 4.2, 0, bot + sh_ / 2, 0, { tile: 3.5, c: [0.46, 0.50, 0.50] });
      } else {
        B.box('stone', segW, H, 4.4, 0, bot + H / 2, 0, { tile: 3.5, c: [0.48, 0.52, 0.50] });
        B.box('stone', segW, H * 0.55, 3.2, 0, bot + H * 0.275, 2.8, { tile: 3.5, c: [0.40, 0.44, 0.44] });
        // Heavy vertical Owlk bronze/timber buttress ribs on downstream dam face (ign_res_0.jpg!)
        if (i % 2 == 0) {
          B.box('beam', 0.9, H + 1.2, 2.2, 0, bot + H / 2 + 0.2, 2.4, { rx: 0.12, c: DARK });
          B.box('bronze', 1.15, 0.55, 2.4, 0, top - 0.4, 1.4, { c: BRONZE });
        }
      }
      // Walkable curved wooden dam crest deck + railings
      B.box('wood', segW + 0.2, 0.24, 4.4, 0, top, 0, { c: [0.56, 0.48, 0.38], tile: 1.8 });
      for (const sz of [-1, 1]) {
        B.box('beam', segW + 0.2, 0.14, 0.14, 0, top + 1.1, sz * 2.05, { c: DARK });
        B.box('beam', segW + 0.2, 0.1, 0.1, 0, top + 0.58, sz * 2.05, { c: DARK });
        B.box('beam', 0.18, 1.25, 0.18, 0, top + 0.62, sz * 2.05, { c: DARK });
      }
      if (i % 3 == 1 && !isSpill) hangLantern(B, lamps, 0, top + 2.4, 2.05, TD, false);
    }
    decks.push({ t: TD + bow * 0.7 / R, hw: 4.5, z0: zc - span / 2, z1: zc + span / 2, h0: top + 0.12, h1: top + 0.12, arch: 0 });

    // Iconic Tall Timber Sluice Gantry / Crane Frame straddling the central Dam spillway (ign_res_0.jpg center!)
    B.at(frame(TD + bow / R, zc, 0, PI / 2));
    for (const sx of [-5.8, -2.6, 2.6, 5.8]) B.box('beam', 0.42, 11.5, 0.42, sx, top + 5.7, 0, { c: DARK });
    B.box('beam', 13.5, 0.55, 0.55, 0, top + 10.6, 0, { c: DARK });
    B.box('beam', 12.0, 0.42, 0.42, 0, top + 7.2, 0, { c: RUST });
    for (const sx of [-4.2, 4.2]) B.box('beam', 0.26, 4.6, 0.26, sx, top + 8.8, 0, { rz: sx > 0 ? 0.52 : -0.52, c: DARK });
    hangLantern(B, lamps, 0, top + 9.2, 0.5, TD, true);
    // Dramatic whitewater spillway cascade plunging 9m into foaming gorge rapids!
    const sh = LIFT - MID + 1.0, sg = new T.PlaneGeometry(8.5, sh, 8, 18), sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) {
      const dr = sh / 2 - sp.getY(i);
      sp.setZ(i, 2.1 + 1.8 * Math.sqrt(max(0, dr)) * 0.55);
    }
    sg.computeVertexNormals();
    B.add('fall', sg, 0, LO + sh / 2 - 0.4, 0);
    const fo = new T.SphereGeometry(1, 16, 10); fo.scale(6.2, 1.2, 3.8);
    B.add('fall', fo, 0, LO + 0.15, 5.8, { c: [0.85, 0.94, 0.92] });
    for (let k = 0; k < 6; k++) smokes.push({ p: new T.Vector3((k - 2.5) * 1.8, LO + 0.9, 6.2).applyMatrix4(B.base), t: TD, mist: 0.75 });

    // THE SUBMERGED STRUCTURE / BELL VAULT standing in the deep Reservoir behind the Dam (t = 4.74, ign_res_0.jpg right!)
    const tBell = 4.74, zBell = 0, bH = 26;
    B.at(frame(tBell, zBell, RES - 6.0, 0.2));
    // 4 towering dark iron/bronze crane pylons rising straight from the reservoir floor
    for (const sx of [-7.5, 7.5]) for (const sz of [-7.5, 7.5]) {
      B.box('metalDark', 1.15, bH + 6, 1.15, sx, (bH + 6) / 2, sz, { c: BRONZE });
      B.box('bronze', 1.5, 0.65, 1.5, sx, 6.4, sz, { c: TEAL });
    }
    // Overhead heavy gantry trusses
    for (const s of [-7.5, 7.5]) {
      B.box('metalDark', 16.5, 1.2, 1.0, 0, bH + 5.2, s, { c: BRONZE });
      B.box('metalDark', 1.0, 1.2, 16.5, s, bH + 5.2, 0, { c: BRONZE });
    }
    B.box('bronze', 16.5, 1.0, 2.2, 0, bH + 5.4, 0, { c: BRONZE });
    // Heavy vertical chains suspending the ornate vaulted diving bell right above/in the glowing emerald water!
    for (const sx of [-3.6, 3.6]) for (const sz of [-3.6, 3.6]) {
      B.cyl('metalDark', 0.24, 0.24, 15, sx, bH - 2.0, sz, { seg: 6 });
    }
    B.cyl('bronze', 4.6, 5.8, 9.5, 0, 9.2, 0, { seg: 8, c: [0.34, 0.38, 0.36] });
    B.cyl('metalDark', 1.2, 4.8, 3.6, 0, 15.6, 0, { seg: 8, c: BRONZE });
    // Glowing eerie emerald-green fire sanctuary visible around the bell base & rings!
    B.cyl('greenFire', 4.9, 5.2, 1.4, 0, 6.6, 0, { seg: 16 });
    B.add('greenFire', new T.TorusGeometry(5.6, 0.25, 8, 24).rotateX(PI / 2), 0, 11.2, 0);
    lamps.push({ p: new T.Vector3(0, 8.0, 0).applyMatrix4(B.base), t: tBell, green: true, big: true });
    colliders.push({ t: tBell, z: zBell, r: 8.5 });

    // Reservoir shore stilt boathouses (ign_res_0.jpg bottom-left!)
    for (const rh of [{ t: 4.46, z: 33, w: 6.8, d: 5.2 }, { t: 4.62, z: 34, w: 6.2, d: 4.8 }, { t: 4.90, z: -33, w: 7.0, d: 5.4 }, { t: 5.06, z: 31, w: 6.4, d: 5.0 }]) {
      const gh = terrain(rh.t, rh.z), stilt = max(2.2, RES + 1.8 - gh);
      B.at(frame(rh.t, rh.z, gh, rh.z > 0 ? PI : 0));
      owlkLodge(B, r, lamps, rh.t, rh.w, rh.d, 1, stilt, true);
      addRect(rh.t, rh.z, rh.w / 2 + 1, rh.d / 2 + 1, 0);
    }

    // Monumental Owlk Aqueduct / Water-Lift Sluice at t = TP (4.06) lifting river into Reservoir
    const zp = riverZ(TP), wp = riverW(TP), sp2 = min(W - 6, 2 * (wp + 14)), botP = WATER - 2.6, ptop = RES + 4.8, PH = ptop - botP;
    B.at(frame(TP, zp, 0, PI / 2));
    B.box('bronze', sp2, PH, 8.5, 0, botP + PH / 2, 0, { tile: 6, c: [0.42, 0.44, 0.42] });
    B.box('metalDark', sp2 + 2.4, 1.2, 9.8, 0, ptop + 0.4, 0, { tile: 6, c: BRONZE });
    for (let k = -1; k <= 1; k++) {
      const xo = k * (sp2 * 0.28);
      B.box('metalDark', 4.6, 3.0, 2.8, xo, RES + 2.6, 5.4, { c: BRONZE });
      const pg = new T.PlaneGeometry(3.8, 3.6, 4, 8), pp = pg.attributes.position;
      for (let i = 0; i < pp.count; i++) { const dr = 1.8 - pp.getY(i); pp.setZ(i, 6.5 + 0.9 * Math.sqrt(max(0, dr))); }
      pg.computeVertexNormals(); B.add('fall', pg, xo, RES + 1.0, 0);
      B.box('greenFire', 2.8, 0.16, 0.16, xo, RES + 4.2, 6.85);
    }
    decks.push({ t: TP, hw: 4.5, z0: zp - sp2 / 2, z1: zp + sp2 / 2, h0: ptop + 1.0, h1: ptop + 1.0, arch: 0 });
  }

  // Side cliff waterfalls feeding the river
  for (const f of falls) {
    const FH = 30, t = f.t + fallC(f, -HW + 2) / R, LV = WATER;
    B.at(frame(t, -HW + 0.5, 0));
    B.box('bronze', 7.5, 5.5, 3.2, 0, FH + 1.5, 1.5, { tile: 5, c: BRONZE });
    const g = new T.PlaneGeometry(4.4, FH + 1.2, 6, 26), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const dr = (FH + 1.2) / 2 - p.getY(i), x = p.getX(i);
      p.setZ(i, 3.2 + 1.4 * Math.sqrt(max(0, dr)) * 0.35);
      p.setX(i, x * (1 + dr * 0.01));
    }
    g.computeVertexNormals(); B.add('fall', g, 0, (FH + 1.2) / 2 + LV, 0);
    for (let k = 0; k < 3; k++) smokes.push({ p: new T.Vector3((k - 1) * 1.4, LV + 0.8, 5.2).applyMatrix4(B.base), t, mist: 0.65 });
  }
  // Rapids mist puffs below the Dam
  for (let i = 0; i < 5; i++) {
    const t = TD + 0.09 + i * 0.105, rz = riverZ(t);
    for (let k = -1; k <= 1; k++) smokes.push({ p: P(t + 0.01, rz + k * 2.4, WATER + riverLift(t + 0.02) + 0.6), t, mist: 0.55 });
  }

  // =========================================================================
  // 6. SEALED RING-DRUM MEGASTRUCTURE, END-WALL COLLARS, RADIAL SPOKES & SOLAR SAILS!
  //    (100% enclosed O'Neill cylinder — NO ugly greenhouse roof blocking the overhead river!)
  // =========================================================================
  B.at(new T.Matrix4());
  // Outer structural bronze collar rings on BOTH end-walls (z = -HW and z = +HW)
  for (const s of [-1, 1]) {
    const zz = s * HW;
    // Heavy circular bronze collar framing the geodesic sky-screen (just like ign_res_0.jpg left/right!)
    B.band('bronze', R + 5, zz, R - 26, zz, { c: [0.46, 0.44, 0.38], tile: 8, flip: s < 0 });
    B.add('metalDark', new T.TorusGeometry(R - 26, 2.2, 8, 180), 0, 0, zz - s * 1.0);
    B.add('bronze', new T.TorusGeometry(R - 14, 1.4, 7, 180), 0, 0, zz - s * 0.8, { c: BRONZE });
    // 8 Monumental tapered radial structural spokes converging from outer ring to central axial hub!
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + PI / 8;
      const rMid = (R - 22 + 18) / 2, len = R - 22 - 18;
      B.push(cos(a) * rMid, sin(a) * rMid, zz - s * 1.2, 0, 0, a);
      B.box('bronze', len, 5.2, 2.8, 0, 0, 0, { c: [0.40, 0.38, 0.34], tile: 8 });
      B.box('metalDark', len, 1.4, 3.6, 0, 0, 0, { c: BRONZE });
      B.pop();
    }
    // Axial hub framing ring (on +Z it frames the 18m glowing entry portal!)
    B.add('bronze', new T.TorusGeometry(18.5, 2.0, 10, 48), 0, 0, zz, { c: BRONZE });
    if (s > 0) {
      // Glowing axial docking aperture light ring (for the cinematic entrance!)
      B.add('strip', new T.TorusGeometry(17.2, 0.45, 8, 48), 0, 0, zz + 0.6);
      B.add('greenFire', new T.TorusGeometry(19.8, 0.32, 8, 48), 0, 0, zz + 1.8);
    }
  }

  // Sleek axial spine conduit on the -Z side connecting the -Z hub to the Central Artificial Sun (leaving +Z entry clear!)
  B.cyl('bronze', 4.2, 6.2, HW + Z_SUN - 14, 0, 0, (-HW + Z_SUN - 14) / 2, { seg: 20, rx: PI / 2, tile: 6, c: BRONZE });
  for (let zz = -HW + 8; zz < Z_SUN - 16; zz += 12) B.add('metalDark', new T.TorusGeometry(5.6, 0.55, 6, 24), 0, 0, zz);

  // Outer Drum Armored Hull (sleek dark bronze/charcoal ribbed megastructure when viewed from Deep Space!)
  B.band('hull', R + 5, -HW - 4, R + 5, HW + 4, { c: [0.36, 0.38, 0.36], tile: 10, flip: 1 });
  for (const zz of [-HW - 4, -HW * 0.5, 0, HW * 0.5, HW + 4]) {
    B.add('metalDark', new T.TorusGeometry(R + 6.5, 2.4, 8, 180), 0, 0, zz);
  }
  for (let i = 0; i < 32; i++) {
    const t = i / 32 * TAU;
    B.at(frame(t, 0, -9.5));
    B.box('bronze', 6.5, 5.5, W + 10, 0, 0, 0, { c: [0.34, 0.36, 0.34], tile: 8 });
    if (i % 4 == 0) B.box('greenFire', 1.4, 0.6, W * 0.72, 0, -2.9, 0);
  }

  // 6 MASSIVE DEPLOYED DARK-EMERALD SOLAR SAIL WINGS extending 205m from the outer Stranger drum!
  B.at(new T.Matrix4());
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6 + 0.26;
    B.push(cos(a) * (R + 6), sin(a) * (R + 6), -HW * 0.25, 0, 0, a);
    B.box('bronze', 205, 3.2, 2.4, 102, 0, 0, { c: [0.30, 0.28, 0.24] });
    B.box('bronze', 195, 1.8, 1.8, 98, 25, 0, { rz: 0.24, c: [0.28, 0.26, 0.22] });
    B.box('bronze', 195, 1.8, 1.8, 98, -25, 0, { rz: -0.24, c: [0.28, 0.26, 0.22] });
    B.box('sail', 185, 48, 0.4, 105, 0, 0, { c: [0.10, 0.36, 0.28] });
    for (let k = 1; k <= 6; k++) B.box('metalDark', 1.2, 50, 1.6, k * 30, 0, 0);
    B.pop();
  }

  const meshes = B.finish(scene, mats, ['lantern', 'greenFire', 'towerWin', 'strip', 'fall', 'sail']);
  return { colliders, lamps, anim, blocked, meshes, smokes };
}
