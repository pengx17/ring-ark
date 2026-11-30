import * as T from 'three';
import { PI, TAU, sin, cos, abs, max, min, hypot, floor, tan, sm, lerp } from './common.js';

const RED = [0.95, 0.36, 0.26], DARKW = [0.42, 0.36, 0.32], TILE = [0.82, 0.86, 0.9], pick = (r, a) => a[floor(r() * a.length)];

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

// octagonal tower of stacked storeys, each with flared eaves, a gallery and lit lattice windows
export function pagoda(B, r, tiers = 5) {
  B.cyl('slab', 8.2, 8.4, 5.6, 0, -1.5, 0, { seg: 8, tile: 5 }).cyl('slab', 6.6, 6.7, 0.6, 0, 1.6, 0, { seg: 8, tile: 5 });
  let y = 1.9, rad = 5.2;
  for (let k = 0; k < tiers; k++) {
    const h = 3.5 - k * 0.12;
    B.cyl('lime', rad, rad, h, 0, y + h / 2, 0, { seg: 8, c: [0.9, 0.88, 0.82], tile: 3.5 });
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + PI / 8, fa = i / 8 * TAU, fr = rad * cos(PI / 8);
      B.cyl('beam', 0.2, 0.2, h, sin(a) * rad, y + h / 2, cos(a) * rad, { seg: 8, c: RED });
      if (i % 2 == (k % 2)) lattice(B, r, sin(fa) * (fr + 0.04), y + h * 0.55, cos(fa) * (fr + 0.04), fa, rad * 0.55, h * 0.45);
      B.box('beam', rad * 0.8, 0.07, 0.07, sin(fa) * (fr + 1.0), y + 0.95, cos(fa) * (fr + 1.0), { ry: fa, c: RED });
    }
    B.cyl('wood', rad + 1.1, rad + 1.1, 0.14, 0, y + 0.05, 0, { seg: 8, tile: 1.6 }).cyl('beam', rad + 0.3, rad + 0.1, 0.3, 0, y + h - 0.15, 0, { seg: 8, c: DARKW });
    const er = rad + 2.3, pts = []; for (let q = 0; q <= 8; q++) { const u = q / 8; pts.push(new T.Vector2(lerp(er, rad * 0.78, u), 1.9 * Math.pow(u, 1.5) + 0.45 * Math.pow(1 - u, 4))); }
    const lg = new T.LatheGeometry(pts, 8); lg.rotateY(PI / 8); { const uv = lg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 14, uv.getY(i) * 2); } lg.computeVertexNormals();
    B.add('roofD', lg, 0, y + h, 0, { c: TILE });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU + PI / 8, lr = er - 0.25; B.box('beam', 0.03, 0.45, 0.03, sin(a) * lr, y + h + 0.1, cos(a) * lr, { c: DARKW }); B.cyl('lampGlow', 0.15, 0.15, 0.36, sin(a) * lr, y + h - 0.3, cos(a) * lr, { seg: 6, c: [1, 0.55, 0.3] }); }
    y += h + 1.25; rad *= 0.86;
  }
  B.cyl('frame', 0.12, 0.5, 3.2, 0, y + 1.6, 0, { seg: 8 }); for (let k = 0; k < 4; k++) B.add('frame', new T.SphereGeometry(0.5 - k * 0.09, 10, 8), 0, y + 0.9 + k * 0.75, 0);
}

// Jiangnan waterside house: whitewashed walls, timber shopfront, deep tiled eaves on rafters, stepped horse-head gables
export function jiangnan(B, r, w, d, lamps) {
  const y0 = 0.6, H = 5.0, pitch = 0.5, rise = d / 2 * tan(pitch), ov = 0.75, sl = (d / 2 + ov) / cos(pitch), WHT = [1.12, 1.11, 1.07], BLK = [0.34, 0.35, 0.38], TIM = [0.85, 0.66, 0.52];
  const yr = z => y0 + H + rise * (1 - abs(z) / (d / 2));
  B.box('slab', w + 0.5, 1.6, d + 0.5, 0, -0.1, 0, { tile: 5, c: [0.8, 0.8, 0.8] }).box('slab', w + 0.7, 0.1, d + 1.5, 0, y0 + 0.05, 0.4, { tile: 5 });
  B.box('lime', w, H, d, 0, y0 + H / 2, 0, { c: WHT, tile: 3.5, grime: 0.84 });
  for (const s of [-1, 1]) {
    B.push(0, y0 + H + rise, 0, 0, s * pitch);
    B.box('roof', w + 0.1, 0.12, sl, 0, 0.05, s * sl / 2, { c: BLK, tile: 1.6 }).box('roof', w + 0.1, 0.1, 0.16, 0, 0.08, s * (sl - 0.06), { c: [0.26, 0.27, 0.3], tile: 0.8 });
    for (let x = -w / 2 + 0.35; x < w / 2 - 0.2; x += 0.55) B.box('beam', 0.08, 0.1, ov + 0.5, x, -0.07, s * (sl - (ov + 0.5) / 2 - 0.03), { c: TIM, grain: 1 });
    B.pop();
    B.box('beam', w, 0.16, 0.14, 0, y0 + H - 0.1, s * (d / 2 + 0.07), { c: TIM, grain: 1 });
    // horse-head wall: steps climbing to the ridge, each capped with black tile and an upturned tip
    for (const sx of [-1, 1]) { const gx = sx * (w / 2 + 0.02);
      for (let k = 0; k < 3; k++) { const z0 = [0, 0.2, 0.37][k] * d, z1 = k < 2 ? [0.2, 0.37][k] * d : d / 2 + ov + 0.1, top = yr(z0) + 0.5, zm = s * (z0 + z1) / 2, len = z1 - z0, bot = y0 - 0.3;
        B.box('lime', 0.36, top - bot, len, gx, (top + bot) / 2, zm, { c: WHT, tile: 3.5, grime: 0.84 });
        B.box('roof', 0.62, 0.1, len + 0.34, gx, top + 0.05, zm + s * 0.12, { c: BLK, tile: 0.8 }).box('roof', 0.2, 0.12, len + 0.4, gx, top + 0.14, zm + s * 0.14, { c: [0.26, 0.27, 0.3], tile: 0.8 });
        B.box('roof', 0.2, 0.1, 0.42, gx, top + 0.24, s * (z1 + 0.28), { rx: -s * 0.55, c: [0.26, 0.27, 0.3], tile: 0.8 });
      }
    }
  }
  B.box('roof', w + 0.1, 0.26, 0.24, 0, y0 + H + rise + 0.16, 0, { c: [0.26, 0.27, 0.3], tile: 0.8 });
  const n = max(2, Math.round(w / 2.3)), bw = (w - 0.8) / n, door = floor(n / 2), fz = d / 2;
  // front: timber shopfront below, lattice band above
  B.box('beam', w - 0.5, 0.2, 0.2, 0, y0 + 2.62, fz + 0.06, { c: TIM, grain: 1 }).box('beam', w - 0.5, 0.14, 0.2, 0, y0 + 0.07, fz + 0.06, { c: TIM, grain: 1 });
  for (let i = 0; i <= n; i++) B.box('beam', 0.16, 2.6, 0.2, -w / 2 + 0.4 + i * bw, y0 + 1.3, fz + 0.06, { c: TIM, grain: 1 });
  for (let i = 0; i < n; i++) {
    const x = -w / 2 + 0.4 + (i + 0.5) * bw, pw = bw - 0.16;
    if (i == door) { for (const s of [-1, 1]) { B.box('wood', pw / 2 - 0.02, 2.3, 0.06, x + s * pw / 4, y0 + 1.29, fz + 0.03, { c: [1.25, 0.8, 0.58], grain: 1, tile: 1.6 }); B.box('beam', pw / 2 - 0.2, 0.9, 0.03, x + s * pw / 4, y0 + 1.75, fz + 0.07, { c: [0.7, 0.54, 0.44] }); } B.box('slab', pw + 0.5, 0.2, 0.7, x, y0 - 0.1, fz + 0.6, { tile: 5 }); }
    else { B.box('wood', pw, 0.95, 0.06, x, y0 + 0.6, fz + 0.03, { c: [1.25, 0.84, 0.62], grain: 1, tile: 1.6 }); lattice(B, r, x, y0 + 1.8, fz + 0.02, 0, pw, 1.4); }
    lattice(B, r, x, y0 + 3.75, fz + 0.03, 0, pw - 0.3, 1.2); B.box('beam', pw - 0.1, 0.1, 0.16, x, y0 + 3.1, fz + 0.06, { c: TIM }).box('beam', pw - 0.1, 0.1, 0.16, x, y0 + 4.4, fz + 0.06, { c: TIM });
    // back: small high windows under tile hoods
    for (const f of [0, 1]) if (r() < 0.7) { const y = y0 + 1.9 + f * 2.2; if (r() < 0.5) { const k = 0.4 + r() * 0.7; B.box('winLit', 0.6, 0.8, 0.06, x, y, -fz - 0.02, { c: [k, k * 0.68, k * 0.34] }); } else B.box('winDark', 0.6, 0.8, 0.06, x, y, -fz - 0.02);
      B.box('beam', 0.05, 0.8, 0.08, x, y, -fz - 0.04, { c: DARKW }).box('beam', 0.6, 0.05, 0.08, x, y, -fz - 0.04, { c: DARKW }).box('roof', 1.0, 0.07, 0.42, x, y + 0.62, -fz - 0.16, { rx: -0.5, c: BLK, tile: 0.8 }); }
  }
  const lx = -w / 2 + 0.4 + (door + 0.5) * bw + bw / 2, lz = fz + 0.5; B.box('beam', 0.04, 0.5, 0.04, lx, y0 + H - 0.75, lz, { c: DARKW }); B.cyl('lampGlow', 0.16, 0.16, 0.4, lx, y0 + H - 1.2, lz, { seg: 8, c: [1, 0.4, 0.25] }); B.cyl('beam', 0.18, 0.18, 0.05, lx, y0 + H - 0.98, lz, { seg: 8, c: DARKW }); B.cyl('beam', 0.18, 0.18, 0.05, lx, y0 + H - 1.42, lz, { seg: 8, c: DARKW });
  if (lamps) lamps.push({ p: new T.Vector3(lx, y0 + H - 1.2, lz + 0.3).applyMatrix4(B.base), t: Math.atan2(B.base.elements[12], -B.base.elements[13]) });
}
