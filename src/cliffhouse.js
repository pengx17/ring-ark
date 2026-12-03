import * as T from 'three';
import { R, PI, LOW, sin, cos, abs, max, min, hypot, lerp, frame } from './common.js';
import { eastRoof } from './east.js';
import { chZ, rims, TIERS, benchTop, waterLevel, terrain, decks } from './terrain.js';

const CHESTNUT = [1.95, 2.65, 3.10];
const CHESTNUT_DK = [1.44, 1.92, 2.24];
const DECK_C = [3.95, 3.15, 2.40];
const FLOOR = [3.9, 3.0, 2.15]; // (under a roof the blue of the sky does not reach the boards: warmer than the open decks)
const PANEL_C = [1.75, 1.42, 1.24];
const RED = [1.72, 1.36, 1.85];
const TILE = [0.86, 0.89, 0.94];
const UNDER = [2.9, 3.5, 3.7]; // (boards, lit from below by the sunlit land)
const RIDGE = [0.60, 0.63, 0.68];
const PAPER = [0.50, 0.385, 0.25]; // (oiled paper, the light of the room behind it: a black pane reads as a hole)
const DOOR_C = [2.3, 1.75, 1.45];
const LANTERN_C = [0.54, 0.22, 0.15];

function isInsideRock(t, z, h) {
  if (terrain(t, z) > h + 1.2) return true;
  const rv = rims(t, z);
  for (let kb = 0; kb < 4; kb++) {
    if (!kb && rv.bank) continue;
    const bt = benchTop(kb, t, z);
    const dn = bt - h;
    if (dn < 1.2) continue;
    const req = dn > 32 ? 1.6 : dn > 24 ? 2.1 : dn > 16 ? 2.7 : dn > 9 ? 3.3 : 4.0;
    if (rv[kb] >= req) return true;
  }
  return false;
}

function findRockFaceZ(slot, side, t, h) {
  const zc = chZ[slot](t);
  for (let d = 1.5; d < 38; d += 0.14) {
    const z = zc + side * d;
    if (isInsideRock(t, z, h)) return z - side * 1.4;
  }
  return null;
}

function findBenchEdgeZ(slot, side, t, k) {
  const zc = chZ[slot](t);
  for (let d = 1.5; d < 36; d += 0.14) {
    const z = zc + side * d;
    if (rims(t, z)[k] >= TIERS[0][0]) return z;
  }
  return null;
}

function findLakeEdge(z, k) {
  for (let t = 2.88; t >= 2.60; t -= 0.0012) {
    if (rims(t, z)[k] >= TIERS[0][0]) return t;
  }
  return null;
}

function findLakeRockFaceT(z, h) {
  for (let t = 2.88; t >= 2.62; t -= 0.0008) {
    if (terrain(t, z) > h + 0.5 || isInsideRock(t, z, h)) return t + 1.2 / R;
  }
  return null;
}

function addRoof(B, y, A, Bz, ridge, rise, lift, seg = 8, low = 0) { // (low: a storey stands on it, its ridge hidden in there)
  const rf = eastRoof(A, Bz, ridge, rise, lift, seg);
  B.add('roof', rf.top, 0, y, 0, { c: TILE });
  B.add('beam', rf.under, 0, y - 0.18, 0, { c: UNDER });
  if (low) { /* no ridge */ } else if (ridge > 0.25) {
    B.box('roof', 2 * ridge + 0.55, 0.32, 0.36, 0, y + rise + 0.12, 0, { c: RIDGE, tile: 0.8 });
    for (const s of [-1, 1]) {
      B.box('roof', 0.30, 0.60, 0.30, s * (ridge + 0.26), y + rise + 0.32, 0, { c: RIDGE, rz: -s * 0.34, tile: 0.8 });
    }
  } else {
    B.cyl('roof', 0.05, 0.26, 1.25, 0, y + rise + 0.58, 0, { seg: 8, c: RIDGE });
  }
  const nSeg = 4;
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      for (let q = 0; q < nSeg; q++) {
        const u0 = lerp(0.02, 0.96, q / nSeg), u1 = lerp(0.02, 0.96, (q + 1) / nSeg);
        const x0 = sx * lerp(ridge, A, u0), z0 = sz * Bz * u0;
        const x1 = sx * lerp(ridge, A, u1), z1 = sz * Bz * u1;
        const y0 = rf.hy(x0, z0), y1 = rf.hy(x1, z1);
        const len = hypot(x1 - x0, y1 - y0, z1 - z0);
        B.box('roof', 0.20, 0.20, len + 0.03, (x0 + x1) / 2, y + (y0 + y1) / 2 + 0.08, (z0 + z1) / 2, {
          ry: Math.atan2(x1 - x0, z1 - z0), rx: -Math.asin((y1 - y0) / len), c: RIDGE, tile: 0.8,
        });
      }
    }
  }
  return rf;
}

function addLattice(B, x, y, z, ry, w, h) {
  B.push(x, y, z, ry);
  B.box('cloth', w, h, 0.08, 0, 0, 0, { c: PAPER });
  B.box('beam', w + 0.14, 0.09, 0.12, 0, h / 2, 0.03, { c: CHESTNUT });
  B.box('beam', w + 0.14, 0.09, 0.12, 0, -h / 2, 0.03, { c: CHESTNUT });
  for (const s of [-1, 1]) B.box('beam', 0.09, h, 0.12, s * w / 2, 0, 0.03, { c: CHESTNUT });
  if (!LOW) {
    const nx = max(2, Math.round(w / 0.72)), ny = max(2, Math.round(h / 0.72));
    for (let i = 1; i < nx; i++) B.box('beam', 0.06, h, 0.10, -w / 2 + i * w / nx, 0, 0.03, { c: CHESTNUT });
    for (let j = 1; j < ny; j++) B.box('beam', w, 0.06, 0.10, 0, -h / 2 + j * h / ny, 0.03, { c: CHESTNUT });
  }
  B.pop();
}

function addRailing(B, x0, z0, x1, z1, y, h = 1.05) {
  const dx = x1 - x0, dz = z1 - z0, len = hypot(dx, dz);
  if (len < 0.3) return;
  B.push((x0 + x1) / 2, y, (z0 + z1) / 2, Math.atan2(dx, dz));
  B.box('beam', 0.14, 0.12, len + 0.10, 0, h, 0, { c: RED, grain: 1 });
  B.box('beam', 0.10, 0.09, len + 0.04, 0, h * 0.52, 0, { c: RED, grain: 1 });
  B.box('beam', 0.13, 0.13, len + 0.04, 0, 0.13, 0, { c: CHESTNUT, grain: 1 });
  for (const s of [-1, 1]) {
    B.box('beam', 0.16, h + 0.14, 0.16, 0, (h + 0.14) / 2, s * len / 2, { c: RED });
    B.box('beam', 0.22, 0.10, 0.22, 0, h + 0.16, s * len / 2, { c: CHESTNUT });
  }
  if (!LOW) {
    const n = max(2, Math.round(len / 0.58));
    for (let i = 1; i < n; i++) {
      const zz = -len / 2 + i * len / n;
      B.box('beam', 0.06, h - 0.18, 0.06, 0, 0.13 + (h - 0.18) / 2, zz, { c: RED });
    }
  }
  B.pop();
}

function addLantern(B, x, y, z, sc = 1.0) {
  B.box('beam', 0.04 * sc, 0.48 * sc, 0.04 * sc, x, y - 0.24 * sc, z, { c: CHESTNUT_DK });
  B.cyl('beam', 0.20 * sc, 0.20 * sc, 0.06 * sc, x, y - 0.49 * sc, z, { seg: 6, c: CHESTNUT_DK });
  B.cyl('cloth', 0.22 * sc, 0.19 * sc, 0.48 * sc, x, y - 0.75 * sc, z, { seg: 6, c: LANTERN_C });
  B.cyl('beam', 0.18 * sc, 0.18 * sc, 0.06 * sc, x, y - 1.01 * sc, z, { seg: 6, c: CHESTNUT_DK });
}

function addDougong(B, x, y, z, sc = 1.0) {
  B.box('beam', 0.66 * sc, 0.22 * sc, 0.66 * sc, x, y - 0.11 * sc, z, { c: CHESTNUT });
  B.box('beam', 1.15 * sc, 0.20 * sc, 0.30 * sc, x, y + 0.10 * sc, z, { c: CHESTNUT });
  B.box('beam', 0.30 * sc, 0.20 * sc, 1.15 * sc, x, y + 0.10 * sc, z, { c: CHESTNUT });
}

function addStrut(B, x, y0, z0, y1, z1, thick = 0.36) {
  const dy = y1 - y0, dz = z1 - z0, len = hypot(dy, dz);
  if (len < 0.4) return;
  B.box('beam', thick, len, thick, x, (y0 + y1) / 2, (z0 + z1) / 2, {
    rx: Math.atan2(dz, dy), c: CHESTNUT_DK, grain: 1,
  });
}

function traceStrutFoot(toTZ, lx, y0, z0, hDeck, wl, rakeZ, rakeY, maxDrop) {
  const limit = max(-maxDrop, -(hDeck - (wl + 5.6)));
  let y = y0, z = z0;
  for (let s = 0.25; s <= 18.0; s += 0.25) {
    y = y0 + rakeY * s;
    z = z0 + rakeZ * s;
    if (y <= limit) { y = limit; break; }
    const [tw, zw] = toTZ(lx, z);
    if (isInsideRock(tw, zw, hDeck + y)) {
      return [max(limit, y + rakeY * 1.4), z + rakeZ * 1.4];
    }
  }
  for (let d = 0; d <= 4.0; d += 0.25) {
    const zz = z - d;
    const [tw, zw] = toTZ(lx, zz);
    if (isInsideRock(tw, zw, hDeck + limit)) return [limit, zz - 1.6];
  }
  return null; // (no rock there: no strut, rather than one ending in the air)
}

function addContourStair(B, slot, side, tStart, hStart, hEnd, dirT, bridgeTs) {
  const dh = hEnd - hStart;
  if (dh < 1.5 || dh > 13.5) return;
  const run = max(5.0, dh * 1.35);
  const tEnd = tStart + dirT * run / R;
  if (tEnd < 2.46 || tEnd > 2.71) return;
  for (const bt of bridgeTs) {
    if (min(tStart, tEnd) - 4.0 / R < bt && max(tStart, tEnd) + 4.0 / R > bt) return;
  }
  const segs = max(5, Math.round(run / 1.7));
  const pts = [];
  for (let k = 0; k <= segs; k++) {
    const u = k / segs;
    const t = lerp(tStart, tEnd, u);
    const h = lerp(hStart, hEnd, u);
    const zf = findRockFaceZ(slot, side, t, h - 0.4);
    if (zf == null) return;
    pts.push({ t, z: zf - side * 0.65, h });
  }
  for (let k = 0; k < segs; k++) {
    const a = pts[k], b = pts[k + 1];
    const dx = (b.t - a.t) * (R - a.h), dz = b.z - a.z, dy = b.h - a.h;
    const hLen = hypot(dx, dz), len = hypot(hLen, dy);
    if (len < 0.2) continue;
    const tm = (a.t + b.t) / 2, zm = (a.z + b.z) / 2, hm = (a.h + b.h) / 2;
    const yaw = Math.atan2(dx, dz), sl = Math.atan2(dy, hLen);
    B.at(frame(tm, zm, hm, yaw));
    B.push(0, 0, 0, 0, -sl);
    B.box('wood', 1.65, 0.18, len + 0.16, 0, -0.09, 0, { c: DECK_C, tile: 1.5, grain: 1 });
    const railX = dirT * side < 0 ? 0.76 : -0.76;
    B.box('beam', 0.10, 0.10, len + 0.12, railX, 0.96, 0, { c: RED, grain: 1 });
    B.box('beam', 0.08, 0.08, len + 0.10, railX, 0.50, 0, { c: RED, grain: 1 });
    B.box('beam', 0.11, 1.02, 0.11, railX, 0.48, 0, { c: RED });
    B.pop();
    if (k % 2 === 0) {
      const inX = -railX;
      B.box('beam', 0.20, 3.2, 0.20, inX * 0.4, -1.5, 0, { rz: inX > 0 ? -0.68 : 0.68, c: CHESTNUT_DK, grain: 1 });
    }
    decks.push({
      t: tm,
      hw: abs(b.t - a.t) * R / 2 + 0.6,
      z0: min(a.z, b.z) - 0.9,
      z1: max(a.z, b.z) + 0.9,
      h0: hm,
      h1: hm,
      arch: 0,
      wall: 1,
    });
  }
}

function addCliffHouse(B, ctx, spec, bridgeTs) {
  const {
    mode = 'slot',
    slot = 1,
    side = 1,
    t: tIn,
    z: zIn,
    benchK = 1,
    hOff = null,
    w = 12.0,
    d = 6.2,
    overhang = 3.5,
    tiers = 2,
    yawBias = 0,
    stairDirT = 0,
  } = spec;

  let tBase = tIn, zBase = zIn, ox = 0, oz = -side, hDeck = 0, topH = 0, wl = 0;
  if (mode === 'slot') {
    wl = waterLevel(tIn, chZ[slot](tIn));
    const zbTop = findBenchEdgeZ(slot, side, tIn, benchK);
    if (zbTop == null) return null;
    topH = max(benchTop(benchK, tIn, zbTop + side * 2.0), terrain(tIn, zbTop + side * 2.0)) + 0.24;
    hDeck = hOff != null ? min(topH, wl + hOff) : topH;
    zBase = hOff != null ? findRockFaceZ(slot, side, tIn, hDeck) : zbTop;
    if (zBase == null) return null;
    const dt = 3.8 / R;
    const probe = tt => (hOff != null ? findRockFaceZ(slot, side, tt, hDeck) : findBenchEdgeZ(slot, side, tt, benchK));
    const zA = probe(tIn - dt) ?? zBase;
    const zB = probe(tIn + dt) ?? zBase;
    const tx = 2 * 3.8, tz = zB - zA, tLen = hypot(tx, tz);
    ox = -tz / tLen; oz = tx / tLen;
    if (oz * (-side) < 0) { ox = -ox; oz = -oz; }
  } else {
    wl = waterLevel(2.80, zIn);
    if (hOff != null) {
      hDeck = wl + hOff;
      tBase = findLakeRockFaceT(zIn, hDeck);
      if (tBase == null) return null;
      const dz = 3.6;
      const tA = findLakeRockFaceT(zIn - dz, hDeck) ?? tBase;
      const tB = findLakeRockFaceT(zIn + dz, hDeck) ?? tBase;
      const tx = (tB - tA) * R, tz = 2 * dz, tLen = hypot(tx, tz);
      ox = tz / tLen; oz = -tx / tLen;
      if (ox < 0) { ox = -ox; oz = -oz; }
      topH = max(benchTop(benchK, tBase - ox * 3.0 / R, zBase - oz * 3.0), terrain(tBase - ox * 3.0 / R, zBase - oz * 3.0));
    } else {
      tBase = findLakeEdge(zIn, benchK);
      if (tBase == null) return null;
      const dz = 3.6;
      const tA = findLakeEdge(zIn - dz, benchK) ?? tBase;
      const tB = findLakeEdge(zIn + dz, benchK) ?? tBase;
      const tx = (tB - tA) * R, tz = 2 * dz, tLen = hypot(tx, tz);
      ox = tz / tLen; oz = -tx / tLen;
      if (ox < 0) { ox = -ox; oz = -oz; }
      wl = waterLevel(tBase, zBase);
      topH = max(
        benchTop(benchK, tBase - ox * 1.8 / R, zBase - oz * 1.8),
        terrain(tBase - ox * 1.2 / R, zBase - oz * 1.2),
        terrain(tBase - ox * 3.0 / R, zBase - oz * 3.0),
      ) + 0.30;
      hDeck = topH;
    }
  }

  const hAbove = hDeck - wl;
  if (hAbove < 9.5 || hAbove > 30) return null;

  const yaw = Math.atan2(ox, oz) + yawBias;
  const shift = overhang - d / 2;
  const tCenter = tBase + ox * shift / (R - hDeck); // (the drum is narrower up here than at the river's foot, where R is measured)
  const zCenter = zBase + oz * shift;
  const cs = cos(yaw), sn = sin(yaw);
  const toTZ = (lx, lz) => [tCenter + (lx * cs + lz * sn) / (R - hDeck), zCenter + (-lx * sn + lz * cs)];

  const onBenchTop = hOff == null || topH - hDeck < 1.2;
  if (onBenchTop) {
    let maxTerr = hDeck;
    for (const lx of [-w * 0.42, 0, w * 0.42]) {
      for (const lz of [-d * 0.45, 0, d * 0.35]) {
        const [tt, zz] = toTZ(lx, lz);
        maxTerr = max(maxTerr, terrain(tt, zz) + 0.24);
      }
    }
    hDeck = min(maxTerr, hDeck + 1.2);
  }

  B.at(frame(tCenter, zCenter, hDeck, yaw));

  const sc = tiers >= 3 ? 1.18 : 1.0;
  const frontZ = d / 2;
  const backZ = -d / 2;
  const bays = max(2, Math.round(w / 3.6));
  const coreW = w - 1.1;
  const colXs = [];
  for (let i = 0; i <= bays; i++) colXs.push(-coreW / 2 + i * coreW / bays);

  const deckBack = hOff != null ? backZ - 2.4 : backZ - 0.8;
  B.box('wood', w + 1.4, 0.28, frontZ - deckBack + 0.5, 0, -0.14, (frontZ + deckBack) / 2, { c: DECK_C, tile: 1.6, grain: 1 });
  B.box('beam', w + 1.6, 0.44, 0.44, 0, -0.46, frontZ + 0.06, { c: CHESTNUT, grain: 1 });
  B.box('beam', w + 1.5, 0.40, 0.40, 0, -0.46, frontZ - 1.85, { c: CHESTNUT_DK, grain: 1 });
  B.box('beam', w + 1.4, 0.36, 0.36, 0, -0.46, backZ + 0.45, { c: CHESTNUT_DK, grain: 1 });

  let tieY = 0, tieZ = 0, tieN = 0, tieX0 = 99, tieX1 = -99;
  const maxDrop = min(hAbove - 5.8, tiers >= 3 ? 10.5 : 8.2);
  for (const x of colXs) {
    let joistBack = deckBack - 1.2;
    for (let dd = 0; dd <= 8.0; dd += 0.4) {
      const [tw, zw] = toTZ(x, backZ - dd);
      if (isInsideRock(tw, zw, hDeck - 0.45)) { joistBack = min(joistBack, backZ - dd - 1.0); break; }
    }
    const joistLen = (frontZ + 0.4) - joistBack;
    B.box('beam', 0.42, 0.48, joistLen, x, -0.48, (frontZ + 0.4 + joistBack) / 2, { c: CHESTNUT, grain: 1 });

    const f1 = traceStrutFoot(toTZ, x, -0.42, frontZ - 0.26, hDeck, wl, -0.58, -0.81, maxDrop);
    const f2 = traceStrutFoot(toTZ, x, -0.42, frontZ - 2.05, hDeck, wl, -0.66, -0.75, maxDrop * 0.62);
    if (f2) addStrut(B, x, -0.42, frontZ - 2.05, f2[0], f2[1], 0.30 * sc);
    B.box('beam', 0.34, 0.54, 1.15, x, -0.78, frontZ - 0.42, { c: CHESTNUT });
    if (!f1) continue;
    addStrut(B, x, -0.42, frontZ - 0.26, f1[0], f1[1], 0.38 * sc);
    tieY += lerp(-0.42, f1[0], 0.50);
    tieZ += lerp(frontZ - 0.26, f1[1], 0.50);
    tieX0 = min(tieX0, x); tieX1 = max(tieX1, x);
    tieN++;
  }
  if (tieN > 1) B.box('beam', tieX1 - tieX0 + 0.8, 0.30, 0.30, (tieX0 + tieX1) / 2, tieY / tieN, tieZ / tieN, { c: CHESTNUT, grain: 1 });

  const h1 = tiers >= 3 ? 4.8 : 4.35;
  const gallery = tiers >= 3 ? 1.75 : 1.55;
  const hallFront = frontZ - gallery;
  const hallBack = backZ + 0.25;
  const hallD = hallFront - hallBack;
  const hallW = coreW - 0.5;

  B.box('wood', hallW, h1 - 0.24, hallD, 0, (h1 - 0.24) / 2, (hallFront + hallBack) / 2, { c: PANEL_C, tile: 1.9 });
  for (const x of colXs) {
    for (const pz of [frontZ - 0.18, hallBack - 0.12]) {
      B.cyl('beam', 0.22 * sc, 0.24 * sc, h1, x, h1 / 2, pz, { seg: 8, c: RED });
      B.cyl('slab', 0.34 * sc, 0.39 * sc, 0.22, x, 0.11, pz, { seg: 8, c: [0.98, 0.84, 0.64] });
      addDougong(B, x, h1 - 0.05, pz, sc);
    }
    B.cyl('beam', 0.19 * sc, 0.21 * sc, h1, x, h1 / 2, hallFront + 0.05, { seg: 8, c: CHESTNUT });
  }
  for (const sx of [-1, 1]) {
    B.box('beam', 0.30, 0.36, d + 0.6, sx * (coreW / 2), h1 - 0.34, 0, { c: CHESTNUT, grain: 1 });
  }
  for (const pz of [frontZ - 0.18, hallBack - 0.12]) {
    B.box('beam', coreW + 1.0, 0.38, 0.32, 0, h1 - 0.34, pz, { c: CHESTNUT, grain: 1 });
    B.box('beam', coreW + 0.6, 0.24, 0.22, 0, h1 - 0.82, pz, { c: RED, grain: 1 });
  }

  const midBay = Math.floor(bays / 2);
  for (let i = 0; i < bays; i++) {
    const bx = (colXs[i] + colXs[i + 1]) / 2;
    const bw = (colXs[i + 1] - colXs[i]) - 0.85;
    if (i === midBay) {
      const sides = onBenchTop ? [[hallFront + 0.03, 1], [hallBack - 0.03, -1]] : [[hallFront + 0.03, 1]];
      for (const [wz, sign] of sides) {
        B.box('wood', bw * 0.84, 2.95, 0.10, bx, 1.52, wz, { c: DOOR_C, tile: 1.2 });
        for (const s of [-1, 1]) B.box('beam', 0.14, 3.04, 0.16, bx + s * (bw * 0.44), 1.52, wz + sign * 0.04, { c: RED });
        B.box('beam', bw + 0.28, 0.26, 0.20, bx, 3.10, wz + sign * 0.06, { c: CHESTNUT });
      }
      B.box('beam', bw * 0.72, 0.58, 0.12, bx, h1 - 0.62, frontZ - 0.12, { c: CHESTNUT_DK });
    } else {
      addLattice(B, bx, h1 * 0.54, hallFront + 0.04, 0, bw, 1.92);
      if (onBenchTop) addLattice(B, bx, h1 * 0.54, hallBack - 0.04, PI, bw, 1.92);
      B.box('beam', bw + 0.22, 0.19, 0.17, bx, h1 * 0.27, hallFront + 0.06, { c: CHESTNUT });
    }
    if (i === 0 || i === bays - 1) {
      addLantern(B, bx, h1 - 0.36, frontZ + 0.55, sc);
    }
  }
  for (const sx of [-1, 1]) {
    addLattice(B, sx * (hallW / 2 + 0.04), h1 * 0.54, (hallFront + hallBack) / 2, sx * PI / 2, max(1.4, hallD - 1.1), 1.85);
  }

  addRailing(B, -w / 2 - 0.34, frontZ + 0.18, w / 2 + 0.34, frontZ + 0.18, 0, 1.06);
  for (const sx of [-1, 1]) {
    addRailing(B, sx * (w / 2 + 0.34), backZ + 0.2, sx * (w / 2 + 0.34), frontZ + 0.18, 0, 1.06);
  }

  const ov1 = 1.35 * sc, ov2 = 1.4; // (the sun leans half a metre in for each metre down: deeper eaves left the galleries without any)
  const rise1 = d * 0.44 + 1.05;
  const roofSeg = tiers >= 3 ? 10 : 8;

  if (tiers < 2) {
    addRoof(B, h1 + 0.14, coreW / 2 + ov1, d / 2 + ov1, max(0.6, coreW / 2 - d / 2 * 0.6), rise1, 0.78, roofSeg);
  } else {
    const w2 = coreW * 0.74, d2 = d * 0.72, h2 = tiers >= 3 ? 3.9 : 3.55;
    const skirt = (A, Bz, w_, d_) => { const k = d_ / 2 / Bz; return max(0.3, (w_ / 2 - A * k) / (1 - k)); };
    const rg1 = skirt(coreW / 2 + ov1, d / 2 + ov1, w2, d2);
    const rf1 = addRoof(B, h1 + 0.14, coreW / 2 + ov1, d / 2 + ov1, rg1, rise1 * 0.68, 0.78, roofSeg, 1);
    const y2 = h1 + 0.14 + rf1.hy(0, d2 / 2 + 0.2) + 0.14;
    const z2 = !onBenchTop && tiers >= 3 ? 0.42 : 0.20;
    B.box('wood', w2 + 1.25, 0.24, d2 + 1.2, 0, y2 - 0.10, z2, { c: DECK_C, tile: 1.6, grain: 1 });
    B.box('wood', w2 - 0.56, h2 - 0.22, d2 - 0.56, 0, y2 + (h2 - 0.22) / 2, z2, { c: PANEL_C, tile: 1.9 });

    const uXs = [-w2 / 2, 0, w2 / 2];
    for (const x of uXs) {
      for (const sz of [-1, 1]) {
        B.cyl('beam', 0.18 * sc, 0.20 * sc, h2, x, y2 + h2 / 2, z2 + sz * d2 / 2, { seg: 8, c: RED });
        addDougong(B, x, y2 + h2 - 0.05, z2 + sz * d2 / 2, sc * 0.9);
      }
    }
    for (const sz of [-1, 1]) B.box('beam', w2 + 0.7, 0.30, 0.28, 0, y2 + h2 - 0.28, z2 + sz * d2 / 2, { c: CHESTNUT, grain: 1 });
    for (const sx of [-1, 1]) {
      B.box('beam', 0.28, 0.30, d2 + 0.7, sx * w2 / 2, y2 + h2 - 0.28, z2, { c: CHESTNUT, grain: 1 });
      addLattice(B, sx * ((w2 - 0.56) / 2 + 0.04), y2 + h2 * 0.52, z2, sx * PI / 2, max(1.2, d2 - 1.3), 1.62);
    }
    for (let i = 0; i < 2; i++) {
      const bx = (uXs[i] + uXs[i + 1]) / 2;
      addLattice(B, bx, y2 + h2 * 0.52, z2 + (d2 - 0.56) / 2 + 0.04, 0, w2 / 2 - 0.85, 1.62);
      if (onBenchTop || tiers >= 3) addLattice(B, bx, y2 + h2 * 0.52, z2 - (d2 - 0.56) / 2 - 0.04, PI, w2 / 2 - 0.85, 1.62);
    }
    for (const sz of [-1, 1]) addRailing(B, -w2 / 2 - 0.48, z2 + sz * (d2 / 2 + 0.44), w2 / 2 + 0.48, z2 + sz * (d2 / 2 + 0.44), y2, 0.96);
    for (const sx of [-1, 1]) {
      addRailing(B, sx * (w2 / 2 + 0.48), z2 - d2 / 2 - 0.44, sx * (w2 / 2 + 0.48), z2 + d2 / 2 + 0.44, y2, 0.96);
      addLantern(B, sx * (w2 * 0.30), y2 + h2 - 0.32, z2 + d2 / 2 + 0.62, sc * 0.92);
    }

    const rise2 = d2 * 0.50 + 1.05;
    if (tiers < 3) {
      B.push(0, 0, z2, 0);
      addRoof(B, y2 + h2 + 0.12, w2 / 2 + ov2, d2 / 2 + ov2, max(0.6, w2 / 2 - d2 / 2 * 0.62), rise2, 0.84, roofSeg);
      B.pop();
    } else {
      B.push(0, 0, z2, 0);
      const w3 = w2 * 0.72, d3 = d2 * 0.72, h3 = 3.35;
      const rf2 = addRoof(B, y2 + h2 + 0.12, w2 / 2 + ov2, d2 / 2 + ov2, skirt(w2 / 2 + ov2, d2 / 2 + ov2, w3, d3), rise2 * 0.68, 0.84, roofSeg, 1);
      B.pop();

      const y3 = y2 + h2 + 0.12 + rf2.hy(0, d3 / 2 + 0.2) + 0.14;
      const z3 = z2 + (!onBenchTop ? 0.22 : 0.06);
      B.box('wood', w3 + 1.15, 0.22, d3 + 1.1, 0, y3 - 0.09, z3, { c: DECK_C, tile: 1.6, grain: 1 });
      B.box('wood', w3 - 0.50, h3 - 0.20, d3 - 0.50, 0, y3 + (h3 - 0.20) / 2, z3, { c: PANEL_C, tile: 1.9 });

      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          B.cyl('beam', 0.16 * sc, 0.18 * sc, h3, sx * w3 / 2, y3 + h3 / 2, z3 + sz * d3 / 2, { seg: 8, c: RED });
          addDougong(B, sx * w3 / 2, y3 + h3 - 0.05, z3 + sz * d3 / 2, sc * 0.82);
        }
        B.box('beam', 0.24, 0.26, d3 + 0.6, sx * w3 / 2, y3 + h3 - 0.24, z3, { c: CHESTNUT, grain: 1 });
        addLattice(B, sx * ((w3 - 0.50) / 2 + 0.04), y3 + h3 * 0.52, z3, sx * PI / 2, max(1.1, d3 - 1.1), 1.48);
        addRailing(B, sx * (w3 / 2 + 0.42), z3 - d3 / 2 - 0.38, sx * (w3 / 2 + 0.42), z3 + d3 / 2 + 0.38, y3, 0.90);
      }
      for (const sz of [-1, 1]) {
        B.box('beam', w3 + 0.6, 0.26, 0.24, 0, y3 + h3 - 0.24, z3 + sz * d3 / 2, { c: CHESTNUT, grain: 1 });
        addLattice(B, 0, y3 + h3 * 0.52, z3 + sz * ((d3 - 0.50) / 2 + 0.04), sz > 0 ? 0 : PI, max(1.2, w3 - 1.25), 1.48);
        addRailing(B, -w3 / 2 - 0.42, z3 + sz * (d3 / 2 + 0.38), w3 / 2 + 0.42, z3 + sz * (d3 / 2 + 0.38), y3, 0.90);
      }
      B.push(0, 0, z3, 0);
      addRoof(B, y3 + h3 + 0.10, w3 / 2 + 1.45, d3 / 2 + 1.45, max(0.5, w3 / 2 - d3 / 2 * 0.62), d3 * 0.58 + 1.35, 0.92, roofSeg);
      B.pop();
    }
  }

  if (onBenchTop) {
    B.box('wood', 3.4, 0.24, 2.4, 0, -0.02, backZ - 1.1, { c: DECK_C, tile: 1.6, grain: 1 });
    B.box('slab', 3.8, 0.46, 0.95, 0, -0.22, backZ - 2.45, { c: [0.84, 0.82, 0.76], tile: 3 });
    for (const sx of [-1, 1]) addRailing(B, sx * 1.62, backZ - 2.2, sx * 1.62, backZ + 0.15, 0.04, 0.94);
  }

  const nStrips = 4;
  for (let i = 0; i < nStrips; i++) {
    const lx0 = -w / 2 + i * w / nStrips, lx1 = lx0 + w / nStrips;
    const bz = onBenchTop ? backZ - 2.4 : backZ - 0.4;
    const pts = [toTZ(lx0, bz), toTZ(lx1, bz), toTZ(lx0, frontZ + 0.25), toTZ(lx1, frontZ + 0.25)];
    const t0 = min(...pts.map(p => p[0])), t1 = max(...pts.map(p => p[0]));
    const z0 = min(...pts.map(p => p[1])), z1 = max(...pts.map(p => p[1]));
    decks.push({ t: (t0 + t1) / 2, hw: (t1 - t0) * R / 2 + 0.35, z0, z1, h0: hDeck, h1: hDeck, arch: 0, wall: 1 });
  }
  const [wt, wz] = toTZ(0, (hallFront + hallBack) / 2);
  const K = R / (R - hDeck), cw = hallW / 2 * lerp(1, K, abs(cs)), cd = hallD / 2 * lerp(1, K, abs(sn)); // (collisions are measured at R)
  ctx.colliders.push({ t: wt, z: wz, hw: cw, hd: cd, yaw, rr: hypot(cw, cd) });
  for (const x of colXs) {
    const [ct, cz] = toTZ(x, frontZ - 0.18);
    ctx.colliders.push({ t: ct, z: cz, r: 0.40 });
  }
  ctx.keepOut.push({ t: tCenter, z: zCenter, r: max(w, d) * 0.72 + 2.8 });

  if (!onBenchTop && mode === 'slot' && stairDirT) {
    const tStairStart = tCenter + stairDirT * (w / 2 + 0.3) / R;
    addContourStair(B, slot, side, tStairStart, hDeck, topH, stairDirT, bridgeTs);
  }

  return { t: tCenter, z: zCenter, h: hDeck, yaw, wl, hAbove };
}

function addCorridorBridge(B, ctx, rb) {
  const clear = (z0, z1) => { let q = -1e9; for (let z = z0; z <= z1; z += 0.4) for (let x = -2.4; x <= 2.4; x += 0.8) { const t = rb.t + x / R; q = max(q, terrain(t, z)); const rv = rims(t, z); for (let k = 0; k < 4; k++) if ((k || !rv.bank) && rv[k] >= -0.4) q = max(q, benchTop(k, t, z)); } return q + 0.3; };
  const h0 = clear(rb.za - 2.2, rb.za + 4), h1 = clear(rb.zb - 4, rb.zb + 2.2);
  rb = { ...rb, h0: max(rb.h0, min(h0, rb.h0 + 1.6)), h1: max(rb.h1, min(h1, rb.h1 + 1.6)) };
  const span = rb.zb - rb.za;
  const zm = (rb.za + rb.zb) / 2;
  const hm = (rb.h0 + rb.h1) / 2;
  const dh = rb.h1 - rb.h0;
  const slope = Math.atan2(dh, span);
  const bw = 3.6;
  const ch = 3.5;
  const arch = 0.55;
  const wl = waterLevel(rb.t, zm);

  B.at(frame(rb.t, zm, hm, 0));
  B.push(0, 0, 0, 0, -slope);

  const deckLen = span + 3.4;
  B.box('beam', bw + 0.5, 0.2, deckLen, 0, -0.2, 0, { c: CHESTNUT_DK, grain: 1 });
  { const n = Math.round(deckLen / (LOW ? 1.1 : 0.55)); for (let k = 0; k < n; k++) { const q = 0.86 + 0.14 * sin(k * 2.7) * sin(k * 1.3); B.box('wood', bw + 0.6, 0.12, deckLen / n - 0.05, 0, -0.06, (k + 0.5 - n / 2) * deckLen / n, { c: FLOOR.map(v => v * q), tile: 1.6 }); } }
  for (const sx of [-1, 1]) {
    B.box('beam', 0.36, 0.46, deckLen - 0.4, sx * (bw / 2 - 0.1), -0.44, 0, { c: CHESTNUT, grain: 1 });
    B.box('beam', 0.28, 0.34, deckLen + 0.2, sx * (bw / 2 - 0.1), ch - 0.26, 0, { c: CHESTNUT, grain: 1 });
    B.box('beam', 0.20, 0.22, deckLen, sx * (bw / 2 - 0.1), ch - 0.66, 0, { c: RED, grain: 1 });
  }

  const nBays = max(4, Math.round(span / 3.4));
  for (let i = 0; i <= nBays; i++) {
    const zz = lerp(-span / 2 - 0.6, span / 2 + 0.6, i / nBays);
    B.box('beam', bw + 0.9, 0.32, 0.32, 0, -0.50, zz, { c: CHESTNUT_DK, grain: 1 });
    B.box('beam', bw + 0.6, 0.28, 0.28, 0, ch - 0.24, zz, { c: CHESTNUT, grain: 1 });
    for (const sx of [-1, 1]) {
      B.cyl('beam', 0.17, 0.19, ch, sx * (bw / 2 - 0.1), ch / 2, zz, { seg: 8, c: RED });
      addDougong(B, sx * (bw / 2 - 0.1), ch - 0.04, zz, 0.85);
    }
    if (i > 0 && i < nBays && i % 2 === 1) {
      addLantern(B, 0, ch - 0.26, zz, 0.95);
    }
  }
  for (const sx of [-1, 1]) {
    addRailing(B, sx * (bw / 2 + 0.12), -span / 2 - 0.6, sx * (bw / 2 + 0.12), span / 2 + 0.6, 0, 1.02);
  }

  const drop = min(8.2, max(4.2, hm - (wl + 6.5)));
  for (const sz of [-1, 1]) {
    const hFoot = (sz < 0 ? rb.h0 : rb.h1) - drop;
    let zEnd = sz * (span / 2 + 2.4);
    for (let d = 0; d <= 10.0; d += 0.3) {
      const zTest = zm + sz * (span / 2 + d);
      if (isInsideRock(rb.t, zTest, hFoot)) { zEnd = sz * (span / 2 + d + 1.6); break; }
    }
    const zMid1 = sz * (span * 0.22);
    const zMid2 = sz * (span * 0.36);
    for (const sx of [-1, 1]) {
      addStrut(B, sx * (bw / 2 - 0.18), -0.45, zMid1, -drop, zEnd, 0.36);
      addStrut(B, sx * (bw / 2 - 0.18), -0.45, zMid2, -drop * 0.56, zEnd, 0.28);
    }
    B.box('beam', bw + 0.4, 0.28, 0.28, 0, -drop * 0.55, lerp(zMid1, zEnd, 0.55), { c: CHESTNUT, grain: 1 });
  }

  B.push(0, ch + 0.10, 0, PI / 2);
  addRoof(B, 0, span / 2 + 2.0, bw / 2 + 0.72, span / 2 + 0.3, 1.5 + arch, 0.45, 8);
  B.pop();

  if (!LOW) { const rise = 1.5 + arch, Bz = bw / 2 + 0.72, n = Math.round(span / 1.7); // rafters, following the roof's sag in two lengths
    for (let k = 0; k <= n; k++) for (const sx of [-1, 1]) for (const [d0, d1] of [[0.04, 0.5], [0.5, 0.97]]) { const y0 = rise * Math.pow(1 - d0, 1.4), y1 = rise * Math.pow(1 - d1, 1.4), x0 = sx * Bz * d0, x1 = sx * Bz * d1, l = hypot(x1 - x0, y1 - y0);
      B.box('beam', l + 0.04, 0.1, 0.12, (x0 + x1) / 2, ch + 0.1 - 0.24 + (y0 + y1) / 2, lerp(-span / 2, span / 2, k / n), { rz: Math.atan2(y1 - y0, x1 - x0), c: CHESTNUT_DK, grain: 1 }); } }
  B.push(0, ch + 1.5, 0, 0);
  { const rise = 1.5 + arch, Bz = bw / 2 + 0.72, und = x => 0.1 + rise * Math.pow(1 - x / Bz, 1.4) - 1.5 - 0.16; // (its floor follows the slope of the roof below)
    for (let k = 0; k < 5; k++) { const x0 = k * 0.34, x1 = x0 + 0.34, y0 = und(x0); for (const sx of [-1, 1]) B.box('wood', 0.34, 1.55 - y0, 3.8, sx * (x0 + x1) / 2, (1.55 + y0) / 2, 0, { c: PANEL_C, tile: 1.8 }); } }
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.cyl('beam', 0.14, 0.15, 1.65, sx * 1.75, 0.82, sz * 1.95, { seg: 6, c: RED });
  addRoof(B, 1.62, 3.2, 3.4, 0.5, 1.90, 0.72, 8);
  B.pop();

  B.pop();

  for (const sz of [-1, 1]) { // steps down to the turf at either end
    const ze = sz < 0 ? rb.za - 1.7 : rb.zb + 1.7, hEnd = sz < 0 ? lerp(rb.h0, rb.h1, -1.7 / span) : lerp(rb.h0, rb.h1, 1 + 1.7 / span);
    for (let k = 0, h = hEnd - 0.27; k < 7; k++, h -= 0.27) {
      const z = ze + sz * (k + 0.5) * 0.48, g = terrain(rb.t, z);
      if (h < g + 0.04) break;
      B.at(frame(rb.t, z, h, 0));
      B.box('slab', bw + 0.3, max(0.3, h - g + 0.25), 0.52, 0, -max(0.3, h - g + 0.25) / 2, 0, { c: k % 2 ? [0.98, 0.8, 0.56] : [1.04, 0.86, 0.6], tile: 3 });
      decks.push({ t: rb.t, hw: (bw / 2 + 0.15) * R / (R - hm), z0: z - 0.26, z1: z + 0.26, h0: h, h1: h, arch: 0 });
    }
  }
  decks.push({ t: rb.t, hw: (bw / 2 - 0.1) * R / (R - hm), z0: rb.za - 1.5, z1: rb.zb + 1.5, h0: rb.h0, h1: rb.h1, arch: 0, wall: 1 });
  for (const sz of [-1, 1]) {
    for (const sx of [-1, 1]) {
      ctx.colliders.push({ t: rb.t + sx * (bw / 2) / (R - hm), z: sz < 0 ? rb.za : rb.zb, r: 0.45 });
    }
  }
  ctx.keepOut.push({ t: rb.t, z: rb.za, r: 4.5 }, { t: rb.t, z: rb.zb, r: 4.5 });
}

export function buildCliffHouses(B, ctx) {
  const placed = [], bridges = [];
  const bridgeTsBySlot = [[], []];

  if (ctx.ROPES && ctx.ROPES.length) {
    for (const r of ctx.ROPES) if (r.i === 0 || r.i === 1) bridgeTsBySlot[r.i].push(r.t);
    for (const [slot, targetT] of [[1, 2.55], [0, 2.60]]) {
      let bestIdx = -1, bestD = 1e9;
      for (let i = 0; i < ctx.ROPES.length; i++) {
        const r = ctx.ROPES[i];
        if (r.i !== slot) continue;
        const dd = abs(r.t - targetT);
        if (dd < bestD) { bestD = dd; bestIdx = i; }
      }
      if (bestIdx >= 0) {
        const rb = ctx.ROPES.splice(bestIdx, 1)[0];
        bridges.push(rb);
        addCorridorBridge(B, ctx, rb);
      }
    }
  }

  const specs = [
    { mode: 'slot', slot: 1, side: 1, t: 2.482, benchK: 3, hOff: 11.2, w: 11.6, d: 6.0, overhang: 3.4, tiers: 2 },
    { mode: 'slot', slot: 1, side: -1, t: 2.508, benchK: 3, hOff: 12.0, w: 11.4, d: 6.0, overhang: 3.3, tiers: 2 },
    { mode: 'slot', slot: 1, side: 1, t: 2.605, benchK: 2, hOff: 11.4, w: 12.2, d: 6.2, overhang: 3.5, tiers: 2, stairDirT: -1 },
    { mode: 'slot', slot: 1, side: 1, t: 2.695, benchK: 2, hOff: 17.4, w: 11.6, d: 6.0, overhang: 3.4, tiers: 2, stairDirT: 1 },

    { mode: 'lake', slot: 1, side: 1, z: 35.5, benchK: 1, w: 13.4, d: 7.4, overhang: 4.2, tiers: 3, yawBias: 0.14 },
    { mode: 'lake', slot: 1, side: 1, z: 27.5, benchK: 2, w: 11.2, d: 6.2, overhang: 3.6, tiers: 2, yawBias: 0.10 },

    { mode: 'lake', slot: 0, side: 1, z: -8.0, benchK: 2, w: 12.2, d: 6.4, overhang: 3.6, tiers: 2, yawBias: 0.0 },

    { mode: 'lake', slot: 0, side: -1, z: -40.5, benchK: 2, hOff: 14.8, w: 13.0, d: 6.8, overhang: 4.5, tiers: 3, yawBias: -0.10 },
    { mode: 'lake', slot: 0, side: -1, z: -37.5, benchK: 2, w: 11.2, d: 6.2, overhang: 3.7, tiers: 2, yawBias: -0.08 },

    { mode: 'slot', slot: 0, side: -1, t: 2.512, benchK: 3, hOff: 12.0, w: 11.8, d: 6.0, overhang: 3.4, tiers: 2 },
    { mode: 'slot', slot: 0, side: 1, t: 2.555, benchK: 3, hOff: 16.5, w: 11.4, d: 6.0, overhang: 3.3, tiers: 2 },
    { mode: 'slot', slot: 0, side: -1, t: 2.658, benchK: 2, hOff: 12.6, w: 12.0, d: 6.2, overhang: 3.5, tiers: 2, stairDirT: -1 },
  ];

  for (const s of specs) {
    const p = addCliffHouse(B, ctx, s, bridgeTsBySlot[s.slot] || []);
    if (p) placed.push(p);
  }
  if (location.search.includes('dbg')) globalThis.__houses = { placed, bridges };
  B.at(new T.Matrix4());
  return placed;
}
