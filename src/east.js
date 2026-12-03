import * as T from 'three';
import { ORBS, PI, TAU, sin, cos, abs, max, min, hypot, floor, lerp } from './common.js';

const RED = [0.95, 0.36, 0.26], DARKW = [0.42, 0.36, 0.32], TILE = [0.82, 0.86, 0.9];

// hipped roof with a concave fall and corners that sweep upward; returns the tiled top and a timber soffit
export function eastRoof(A, Bz, ridge, rise, lift, seg = 12) {
  const hy = (x, z) => { const dx = max(0, abs(x) - ridge) / (A - ridge), dz = abs(z) / Bz, d = max(dx, dz), c = d > 1e-4 ? min(dx, dz) / d : 0; return rise * Math.pow(1 - d, 1.4) + lift * Math.pow(c, 3) * Math.pow(d, 2.4); };
  const mk = flip => {
    const n = 2 * seg + 1, pos = [], uv = [], idx = [];
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const u = i / (n - 1) * 2 - 1, v = j / (n - 1) * 2 - 1, x = Math.sign(u) * Math.pow(abs(u), 0.8) * A, z = Math.sign(v) * Math.pow(abs(v), 0.8) * Bz;
      pos.push(x, hy(x, z), z); uv.push(x / 1.8, z / 1.8);
      if (i < n - 1 && j < n - 1) { const a = j * n + i, b = a + n; flip ? idx.push(a, a + 1, b, a + 1, b + 1, b) : idx.push(a, b, a + 1, a + 1, b, b + 1); }
    }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  return { top: mk(false), under: mk(true), hy };
}

function roofOn(B, y, A, Bz, ridge, rise, lift, c = TILE) {
  const rf = eastRoof(A, Bz, ridge, rise, lift);
  B.add('roof', rf.top, 0, y, 0, { c }); B.add('beam', rf.under, 0, y - 0.16, 0, { c: DARKW });
  if (ridge > 0.2) { B.box('roof', 2 * ridge + 0.5, 0.3, 0.34, 0, y + rise + 0.12, 0, { c: [0.6, 0.63, 0.68], tile: 0.8 }); for (const s of [-1, 1]) B.box('roof', 0.3, 0.55, 0.3, s * (ridge + 0.3), y + rise + 0.32, 0, { c: [0.6, 0.63, 0.68], rz: -s * 0.35, tile: 0.8 }); }
  else B.cyl('frame', 0.02, 0.22, 1.1, 0, y + rise + 0.5, 0, { seg: 8 });
  // hip ridges running out to the lifted corners
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (let k = 0; k < 4; k++) {
    const u0 = k / 4, u1 = (k + 1) / 4, x0 = sx * lerp(ridge, A, u0), z0 = sz * Bz * u0, x1 = sx * lerp(ridge, A, u1), z1 = sz * Bz * u1, y0 = rf.hy(x0, z0), y1 = rf.hy(x1, z1), len = hypot(x1 - x0, y1 - y0, z1 - z0);
    B.box('roof', 0.2, 0.2, len + 0.05, (x0 + x1) / 2, y + (y0 + y1) / 2 + 0.1, (z0 + z1) / 2, { ry: Math.atan2(x1 - x0, z1 - z0), rx: -Math.asin((y1 - y0) / len), c: [0.6, 0.63, 0.68], tile: 0.8 });
  }
  return rf;
}

function lattice(B, r, x, y, z, ry, w, h) {
  B.push(x, y, z, ry);
  if (r() < 0.6) { const k = 0.35 + r() * 0.8; B.box('winLit', w, h, 0.05, 0, 0, 0, { c: [k, k * 0.68, k * 0.34] }); } else B.box('winDark', w, h, 0.05, 0, 0, 0);
  for (let i = 0; i <= 4; i++) B.box('beam', 0.045, h, 0.07, -w / 2 + i * w / 4, 0, 0.03, { c: DARKW });
  for (let i = 0; i <= 3; i++) B.box('beam', w, 0.045, 0.07, 0, -h / 2 + i * h / 3, 0.03, { c: DARKW });
  B.pop();
}

// timber hall on a stone terrace: red columns, white infill, lattice windows, sweeping tiled roof; optional upper storey
export function pavilion(B, r, w, d, tiers, lamps) {
  const py = 0.9, ch = 3.1, cy = py + ch, nx = max(2, Math.round(w / 2.5)), nz = max(1, Math.round(d / 2.6));
  B.box('slab', w + 2, 3.38, d + 2, 0, py - 1.81, 0, { tile: 5, c: [0.8, 0.8, 0.78] }).box('slab', w + 2.16, 0.12, d + 2.16, 0, py - 0.06, 0, { tile: 5, c: [1, 1, 0.98] });
  for (let k = 0; k < 3; k++) B.box('slab', 2.6, 0.3, 0.42, 0, py - 0.15 - k * 0.3, d / 2 + 1.2 + k * 0.4, { tile: 5, c: [0.95, 0.95, 0.93] });
  for (const s of [-1, 1]) { const q = new T.Shape(); q.moveTo(0, -1.0); q.lineTo(1.3, -1.0); q.lineTo(1.3, -0.82); q.lineTo(0.12, 0.06); q.lineTo(0, 0.06); q.closePath(); const g = new T.ExtrudeGeometry(q, { depth: 0.3, bevelEnabled: false }); g.translate(0, 0, -0.15); g.rotateY(-PI / 2); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 5, uv.getY(i) / 5); B.add('slab', g, s * 1.45, py, d / 2 + 1.0, { c: [1, 1, 0.98] }); }
  const cols = [];
  for (let i = 0; i <= nx; i++) for (const sz of [-1, 1]) cols.push([-w / 2 + i * w / nx, sz * d / 2]);
  for (let j = 1; j < nz; j++) for (const sx of [-1, 1]) cols.push([sx * w / 2, -d / 2 + j * d / nz]);
  for (const [x, z] of cols) { B.cyl('beam', 0.17, 0.19, ch, x, py + ch / 2, z, { seg: 10, c: RED }); B.cyl('stone', 0.28, 0.32, 0.22, x, py + 0.11, z, { seg: 10 }); B.box('beam', 0.6, 0.2, 0.6, x, cy - 0.1, z, { c: DARKW }).box('beam', 0.9, 0.16, 0.26, x, cy + 0.08, z, { c: DARKW }).box('beam', 0.26, 0.16, 0.9, x, cy + 0.08, z, { c: DARKW }); }
  for (const s of [-1, 1]) B.box('beam', w + 0.5, 0.3, 0.24, 0, cy - 0.32, s * d / 2, { c: DARKW, grain: 1 }).box('beam', 0.24, 0.3, d + 0.5, s * w / 2, cy - 0.32, 0, { c: DARKW, grain: 1 }).box('beam', 0.16, 0.16, d + 0.3, s * w / 2, py + 0.95, 0, { c: RED });
  // infill walls set back from the colonnade
  const wi = 0.28, door = floor(nx / 2);
  B.box('lime', w - 2 * wi, ch - 0.5, d - 2 * wi, 0, py + (ch - 0.5) / 2, 0, { c: [0.9, 0.88, 0.82], tile: 3.5 });
  for (let i = 0; i < nx; i++) {
    const x = -w / 2 + (i + 0.5) * w / nx, bw = w / nx - 0.7;
    if (i == door) { for (const s of [-1, 1]) B.box('wood', bw / 2 - 0.03, 2.3, 0.08, x + s * bw / 4, py + 1.2, d / 2 - wi + 0.05, { c: [0.95, 0.42, 0.3], grain: 1, tile: 1.6 }); B.box('beam', bw + 0.3, 0.2, 0.16, x, py + 2.45, d / 2 - wi + 0.06, { c: DARKW }); }
    else { lattice(B, r, x, py + 1.75, d / 2 - wi + 0.03, 0, bw, 1.5); B.box('beam', w / nx, 0.16, 0.16, x, py + 0.95, d / 2, { c: RED }); }
    if (r() < 0.8) lattice(B, r, x, py + 1.75, -d / 2 + wi - 0.03, PI, bw, 1.5);
  }
  for (let j = 0; j < nz; j++) for (const s of [-1, 1]) if (r() < 0.8) lattice(B, r, s * (w / 2 - wi + 0.03), py + 1.75, -d / 2 + (j + 0.5) * d / nz, s * PI / 2, d / nz - 0.8, 1.5);
  // hanging lanterns by the door
  const dx = -w / 2 + (door + 0.5) * w / nx;
  for (const s of [-1, 1]) { const lx = dx + s * (w / nx / 2), lz = d / 2 + 0.55; B.box('beam', 0.04, 0.5, 0.04, lx, cy - 0.7, lz, { c: DARKW }); B.cyl('lampGlow', 0.17, 0.17, 0.42, lx, cy - 1.15, lz, { seg: 8, c: [1, 0.5, 0.3] }); B.cyl('beam', 0.19, 0.19, 0.05, lx, cy - 0.92, lz, { seg: 8, c: DARKW }); B.cyl('beam', 0.19, 0.19, 0.05, lx, cy - 1.38, lz, { seg: 8, c: DARKW }); if (s > 0 && lamps) lamps.push({ p: new T.Vector3(lx, cy - 1.15, lz + 0.3).applyMatrix4(B.base), t: Math.atan2(B.base.elements[12], -B.base.elements[13]) }); }
  const ov = 1.5, rise = d * 0.36 + 0.7;
  if (tiers < 2) roofOn(B, cy + 0.1, w / 2 + ov, d / 2 + ov, max(0.4, w / 2 - d / 2 * 0.7), rise, 0.85);
  else {
    roofOn(B, cy + 0.1, w / 2 + ov, d / 2 + ov, w / 2 - 0.6, rise * 0.55, 0.85);
    const w2 = w * 0.62, d2 = d * 0.6, y2 = cy + rise * 0.55 * (1 - d2 / d) + 0.25, h2 = 2.5; // sits on the lower roof, never pokes through its soffit
    B.box('lime', w2, h2, d2, 0, y2 + h2 / 2, 0, { c: [0.9, 0.88, 0.82], tile: 3.5 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.cyl('beam', 0.14, 0.14, h2, sx * w2 / 2, y2 + h2 / 2, sz * d2 / 2, { seg: 8, c: RED });
    for (const s of [-1, 1]) { B.box('beam', w2 + 0.4, 0.24, 0.2, 0, y2 + h2 - 0.1, s * d2 / 2, { c: DARKW }).box('beam', 0.2, 0.24, d2 + 0.4, s * w2 / 2, y2 + h2 - 0.1, 0, { c: DARKW }); lattice(B, r, 0, y2 + 1.35, s * (d2 / 2 + 0.03), s > 0 ? 0 : PI, w2 - 1, 1.1); lattice(B, r, s * (w2 / 2 + 0.03), y2 + 1.35, 0, s * PI / 2, d2 - 0.9, 1.1); }
    roofOn(B, y2 + h2 + 0.05, w2 / 2 + 1.25, d2 / 2 + 1.25, max(0.4, w2 / 2 - d2 / 2 * 0.7), d2 * 0.4 + 0.6, 0.8);
  }
}

export function octFlyingRoof(B, y, rIn, rOut, rise, hornOut, hornLift, isTop, snow) {
  const NA = 6, NR = 7, DARK_TILE = [0.42, 0.46, 0.52], RIDGE_C = [0.30, 0.33, 0.38], SNOW_C = [0.76, 0.80, 0.86];
  const pt = (s, u, v, yOff = 0) => {
    const a0 = s / 8 * TAU + PI / 8, a1 = (s + 1) / 8 * TAU + PI / 8;
    const dx = lerp(sin(a0), sin(a1), u), dz = lerp(cos(a0), cos(a1), u);
    const w = abs(2 * u - 1), rad = lerp(rIn, rOut, v) + hornOut * Math.pow(w, 2.6) * Math.pow(v, 2.0);
    const yy = rise * Math.pow(1 - v, 1.55) + hornLift * Math.pow(w, 3.0) * Math.pow(v, 2.4) + yOff;
    return [dx * rad, yy, dz * rad];
  };
  const mkShell = (v0, v1, yOff, flip) => {
    const pos = [], uv = [], idx = [];
    for (let s = 0; s < 8; s++) {
      const base = pos.length / 3;
      for (let j = 0; j <= NR; j++) {
        const v = lerp(v0, v1, j / NR);
        for (let i = 0; i <= NA; i++) {
          const u = i / NA, [px, py, pz] = pt(s, u, v, yOff);
          pos.push(px, py, pz); uv.push((s + u) * 1.8, v * 2.2);
          if (j < NR && i < NA) {
            const a = base + j * (NA + 1) + i, b = a + NA + 1;
            flip ? idx.push(a, a + 1, b, a + 1, b + 1, b) : idx.push(a, b, a + 1, a + 1, b, b + 1);
          }
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    return g;
  };
  B.add('roofD', mkShell(0, 1, 0, false), 0, y, 0, { c: DARK_TILE });
  B.add('beam', mkShell(0, 1, -0.14, true), 0, y, 0, { c: DARKW });
  if (snow) B.add('paint', mkShell(isTop ? 0.14 : 0.04, 0.80, 0.075, false), 0, y, 0, { c: SNOW_C });
  for (let s = 0; s < 8; s++) {
    for (let k = 0; k < 5; k++) {
      const p0 = pt(s, 0, k / 5, 0.09), p1 = pt(s, 0, (k + 1) / 5, 0.09);
      const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2], len = hypot(dx, dy, dz);
      B.box('roof', 0.16, 0.16, len + 0.06, (p0[0] + p1[0]) / 2, y + (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2,
        { ry: Math.atan2(dx, dz), rx: -Math.asin(dy / max(len, 1e-4)), c: RIDGE_C, tile: 0.8 });
    }
  }
}

function archedNiche(B, x, y, z, ry, w, h, isDoor, lit) {
  const CRIM = [0.58, 0.14, 0.10], REC = [0.12, 0.08, 0.06], AMBER = [0.82, 0.44, 0.12];
  const rArch = w * 0.5, rectH = max(0.25, h - rArch);
  B.push(x, y, z, ry);
  const bgMat = isDoor ? 'winDark' : (lit ? 'winLit' : 'wood');
  const bgCol = isDoor ? REC : (lit ? [0.95, 0.54, 0.18] : AMBER);
  B.box(bgMat, w, rectH, 0.10, 0, -rArch * 0.5, 0.03, { c: bgCol });
  B.cyl(bgMat, rArch, rArch, 0.10, 0, rectH * 0.5 - rArch * 0.5, 0.03, { seg: 10, rx: PI / 2, c: bgCol });
  const tF = isDoor ? 0.16 : 0.12, dF = 0.18;
  for (const sx of [-1, 1]) B.box('beam', tF, rectH + 0.04, dF, sx * (w * 0.5 + tF * 0.35), -rArch * 0.5, 0.06, { c: CRIM });
  B.box('beam', w + tF * 1.4, tF, dF + 0.03, 0, -h * 0.5 - tF * 0.2, 0.07, { c: CRIM });
  const nSeg = 5, cy = rectH * 0.5 - rArch * 0.5, rMid = rArch + tF * 0.35;
  for (let k = 0; k < nSeg; k++) {
    const a0 = k / nSeg * PI, a1 = (k + 1) / nSeg * PI, am = (a0 + a1) * 0.5;
    const segL = rMid * (a1 - a0) + 0.06;
    B.box('beam', segL, tF, dF, cos(am) * rMid, cy + sin(am) * rMid, 0.06, { rz: am - PI / 2, c: CRIM });
  }
  B.pop();
}

export function pagoda(B, r, tiers = 5) {
  const snow = tiers >= 7;
  const CRIM = [0.58, 0.14, 0.10], WALL = [0.91, 0.89, 0.83], BRZ = [0.36, 0.28, 0.18], BRZ_HI = [0.56, 0.44, 0.26];
  const STONE_A = [0.76, 0.77, 0.78], STONE_B = [0.85, 0.86, 0.87];
  // true 8-sided octagonal prism with flat-faceted normals (Builder.cyl rounds r > 0.6 m up to 24 sides)
  const octPrism = (mat, rt, rb, h, yy, c, tl = 3.5) => {
    const g = new T.CylinderGeometry(rt, rb, h, 8).toNonIndexed();
    g.rotateY(PI / 8); g.computeVertexNormals();
    const uv = g.attributes.uv, nr = g.attributes.normal, ps = g.attributes.position, cir = TAU * max(rt, rb) / tl;
    for (let i = 0; i < uv.count; i++) {
      if (abs(nr.getY(i)) > 0.9) uv.setXY(i, ps.getX(i) / tl, ps.getZ(i) / tl);
      else uv.setXY(i, uv.getX(i) * cir, uv.getY(i) * h / tl);
    }
    B.add(mat, g, 0, yy, 0, { c });
  };
  let y = 0;
  if (snow) {
    octPrism('slab', 5.85, 6.25, 9.0, -4.5, STONE_A, 4);
    for (let s = 0; s < 4; s++) {
      const rs = 5.90 - s * 0.42, hs = 0.42;
      octPrism('slab', rs, rs + 0.04, hs, y + hs * 0.5, s % 2 ? STONE_B : STONE_A, 4);
      y += hs;
    }
  } else {
    const STONE_C = [0.68, 0.69, 0.70];
    // stepped octagonal stacked-stone bastion (envelops the smooth cylindrical plinth beneath marsh watchtowers)
    const tiersB = [
      [5.90, 6.32, 3.0, -5.65, STONE_C, 6.08, -4.08],
      [5.44, 5.78, 2.4, -2.90, STONE_A, 5.60, -1.64],
      [4.96, 5.26, 1.8, -0.82, STONE_B, 5.14, 0.04],
    ];
    for (const [rt, rb, h, yy, col, rc, yc] of tiersB) {
      octPrism('slab', rt, rb, h, yy, col, 3.2);
      octPrism('slab', rc, rc + 0.05, 0.24, yc, STONE_B, 3.2);
      const rm = (rt + rb) * 0.5;
      for (let i = 0; i < 8; i++) {
        const a = i / 8 * TAU + PI / 8;
        B.box('slab', 0.44, h * 0.88, 0.44, sin(a) * (rm - 0.04), yy, cos(a) * (rm - 0.04), { ry: a, c: col == STONE_B ? STONE_A : STONE_B, tile: 3 });
      }
    }
    for (let s = 0; s < 3; s++) {
      const rs = 5.04 - s * 0.36, hs = 0.48;
      octPrism('slab', rs, rs + 0.04, hs, y + hs * 0.5, s % 2 ? STONE_B : STONE_A, 3.5);
      y += hs;
    }
  }

  let rad = snow ? 4.05 : 4.25;
  for (let k = 0; k < tiers; k++) {
    const h = k == 0 ? (snow ? 3.85 : 3.45) : max(2.15, (snow ? 3.08 : 2.95) - k * 0.135);
    const fr = rad * cos(PI / 8);
    octPrism('lime', rad, rad * 1.008, h, y + h * 0.5, WALL, 3.5);
    octPrism('beam', rad + 0.12, rad + 0.12, 0.22, y + 0.11, CRIM, 2);
    octPrism('beam', rad + 0.24, rad + 0.14, 0.30, y + h - 0.15, CRIM, 2);
    octPrism('beam', rad + 0.42, rad + 0.24, 0.24, y + h + 0.08, DARKW, 2);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + PI / 8, fa = i / 8 * TAU;
      B.cyl('beam', 0.16, 0.17, h + 0.06, sin(a) * (rad + 0.02), y + h * 0.5, cos(a) * (rad + 0.02), { seg: 6, c: CRIM });
      B.box('beam', 0.22, 0.22, 0.32, sin(fa) * (fr + 0.18), y + h - 0.02, cos(fa) * (fr + 0.18), { ry: fa, c: CRIM });
      if (k == 0) {
        if (i == 0 || i == 4) archedNiche(B, sin(fa) * (fr + 0.04), y + h * 0.40, cos(fa) * (fr + 0.04), fa, rad * 0.36, h * 0.68, true, false);
      } else {
        const nw = rad * 0.38, nh = h * 0.54;
        archedNiche(B, sin(fa) * (fr + 0.04), y + h * 0.47, cos(fa) * (fr + 0.04), fa, nw, nh, false, (i + k) % 2 == 0);
      }
    }
    const isTop = k == tiers - 1;
    const rIn = isTop ? 0.0 : rad * 0.84;
    const rOut = rad + (isTop ? 1.85 : 1.75);
    const rise = isTop ? rad * 0.82 + 0.75 : 1.38 - k * 0.04;
    const hornOut = isTop ? 0.78 : 0.72;
    const hornLift = isTop ? 0.92 : 0.82;
    octFlyingRoof(B, y + h + 0.14, rIn, rOut, rise, hornOut, hornLift, isTop, snow);
    if (isTop) {
      y += h + 0.14 + rise;
    } else {
      y += h + rise * 0.78;
      rad *= snow ? 0.918 : 0.885;
    }
  }

  const spH = snow ? 6.8 : 4.2, nRing = snow ? 7 : 4;
  octPrism('frame', 0.42, 0.76, 0.65, y + 0.22, BRZ, 2);
  octPrism('frame', 0.55, 0.36, 0.45, y + 0.72, BRZ_HI, 2);
  B.cyl('frame', 0.045, 0.24, spH, 0, y + 0.85 + spH * 0.5, 0, { seg: 8, c: BRZ });
  for (let k = 0; k < nRing; k++) {
    const u = k / max(1, nRing - 1), rr = lerp(0.56, 0.26, u), ry = y + 1.35 + k * (snow ? 0.48 : 0.44);
    B.cyl('frame', rr, rr * 1.06, 0.14, 0, ry, 0, { seg: 10, c: k % 2 ? BRZ_HI : BRZ });
  }
  const topY = y + 1.35 + nRing * (snow ? 0.48 : 0.44);
  B.add('frame', new T.SphereGeometry(0.24, 10, 8), 0, topY + 0.15, 0, { c: BRZ_HI }); ORBS.push({ p: new T.Vector3(0, topY + 0.15, 0).applyMatrix4(B.base), r: 0.24 });
}

// (the Jiangnan water-town shop-houses are built by waterTown() in src/village.js)
