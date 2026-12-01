import * as T from 'three';
import { R, HW, W, PI, TAU, WATER, sin, cos, abs, max, min, hypot, floor, tan, sm, lerp, wrap, noise, rng, P, frame, patch, Builder, setColor, merge, U } from './common.js';
import { pavilion, pagoda, eastRoof, jiangnan } from './east.js';
import { terrain, sites, bridges, decks, falls, fallC, LIFT, MID, TP, TD, STEPS, waterLevel, riverLift, riverZ, riverW, pathZ } from './terrain.js';

const DARK = [0.32, 0.25, 0.2], pick = (r, a) => a[floor(r() * a.length)];
const WALLS = [[0.84, 0.8, 0.73], [0.78, 0.74, 0.66], [0.8, 0.79, 0.76], [0.74, 0.7, 0.64], [0.76, 0.77, 0.74]];
const NORD = [[1.0, 0.3, 0.22], [1.0, 0.3, 0.22], [0.28, 0.26, 0.25], [0.28, 0.26, 0.25], [1.0, 0.72, 0.36], [0.8, 0.8, 0.8], [0.5, 0.56, 0.6]]; // falu red, tar black, ochre, bare grey, slate blue
const ROOFS = [[1, 0.98, 0.95], [0.9, 0.93, 0.98], [0.98, 0.92, 0.86], [0.86, 0.87, 0.9], [0.95, 0.95, 0.95]];
const SHUT = [[0.16, 0.24, 0.3], [0.2, 0.28, 0.2], [0.36, 0.17, 0.13], [0.42, 0.34, 0.22], [0.26, 0.26, 0.28]];

const WT = 0.24, FH = 2.6;
function opening(B, r, o, sh) { // on a wall whose outer face is z=0; x centre, y bottom
  const { x, y, w, h } = o, cy = y + h / 2;
  if (o.door) {
    const dc = pick(r, SHUT), dk = [dc[0] * 0.6, dc[1] * 0.6, dc[2] * 0.6];
    B.box('paint', w, h, 0.07, x, cy, -0.13, { c: dc });
    for (let k = 1; k < 4; k++) B.box('paint', 0.02, h, 0.02, x - w / 2 + k * w / 4, cy, -0.09, { c: dk });
    for (const yy of [0.35, h - 0.35]) B.box('metalDark', w * 0.7, 0.06, 0.02, x - w * 0.12, y + yy, -0.085);
    B.box('metalDark', 0.05, 0.14, 0.06, x + w * 0.36, y + h * 0.48, -0.07);
    B.box('wood', w + 0.4, 0.2, WT + 0.1, x, y + h + 0.1, -WT / 2 + 0.05, { c: DARK });
    for (const s of [-1, 1]) B.box('wood', 0.16, h, WT + 0.06, x + s * (w / 2 + 0.08), cy, -WT / 2 + 0.03, { c: DARK });
    const lx = x + w / 2 + 0.5;
    B.box('metalDark', 0.035, 0.035, 0.3, lx, y + h - 0.18, 0.15).box('metalDark', 0.2, 0.03, 0.2, lx, y + h - 0.24, 0.26).box('lampGlow', 0.14, 0.2, 0.14, lx, y + h - 0.36, 0.26).box('metalDark', 0.18, 0.03, 0.18, lx, y + h - 0.47, 0.26);
    return;
  }
  if (r() < 0.24) { const k = 0.3 + r() * 0.9, wt = r(); B.box('winLit', w, h, 0.04, x, cy, -WT + 0.04, { c: [k, k * (0.62 + 0.2 * wt), k * (0.3 + 0.3 * wt)] }); }
  else B.box('winDark', w, h, 0.04, x, cy, -WT + 0.04);
  const fc = [1.25, 1.22, 1.15];
  for (const s of [-1, 1]) B.box('wood', 0.07, h, 0.1, x + s * (w / 2 - 0.035), cy, -WT + 0.11, { c: fc }).box('wood', w, 0.07, 0.1, x, cy + s * (h / 2 - 0.035), -WT + 0.11, { c: fc });
  B.box('wood', 0.045, h, 0.06, x, cy, -WT + 0.1, { c: fc }).box('wood', w, 0.045, 0.06, x, y + h * 0.6, -WT + 0.1, { c: fc });
  B.box('stone', w + 0.3, 0.08, WT + 0.14, x, y - 0.04, -WT / 2 + 0.07, { c: [0.85, 0.85, 0.85] });
  B.box('wood', w + 0.34, 0.15, 0.09, x, y + h + 0.075, 0.025, { c: DARK });
  if (sh) for (const s of [-1, 1]) {
    const sx = x + s * (w * 0.75 + 0.07), ang = (r() - 0.5) * 0.06;
    B.box('paint', w * 0.5, h, 0.045, sx, cy, 0.035, { c: sh, rz: ang });
    for (let k = 0; k < 7; k++) B.box('paint', w * 0.4, 0.025, 0.02, sx, y + 0.12 + k * (h - 0.24) / 6, 0.065, { c: [sh[0] * 0.65, sh[1] * 0.65, sh[2] * 0.65], rz: ang });
    for (const yy of [0.2, h - 0.2]) B.box('metalDark', 0.12, 0.03, 0.02, sx - s * w * 0.2, y + yy, 0.07);
  }
  if (r() < 0.3) {
    B.box('wood', w + 0.1, 0.18, 0.22, x, y - 0.2, 0.13, { c: DARK });
    for (let k = 0; k < 3; k++) B.add('ivy', new T.PlaneGeometry(0.6, 0.5), x - 0.3 + k * 0.3, y + 0.05, 0.12 + k * 0.03, { c: [0.8, 0.95, 0.7], rz: (r() - 0.5) * 0.8, rx: -0.3 });
  }
}
function wall(B, r, len, ops, mat, c, sh, grime) {
  ops.sort((a, b) => a.x - b.x); let x0 = -len / 2;
  const tl = mat == 'stone' ? 2.6 : mat == 'wood' ? 2.4 : 3.5, GB = 0.75;
  const P = (w, h, x, y, g) => {
    if (w < 0.01 || h < 0.01) return;
    const y0 = y - h / 2, y1 = y + h / 2;
    if (g && y0 < GB - 0.01) { const m = min(y1, GB); B.box(mat, w, m - y0, WT, x, (m + y0) / 2, -WT / 2, { c, tile: tl, grime: 0.5 + 0.5 * (y0 / GB), gtop: 0.5 + 0.5 * (m / GB) }); if (y1 > GB + 0.01) B.box(mat, w, y1 - GB, WT, x, (y1 + GB) / 2, -WT / 2, { c, tile: tl }); }
    else B.box(mat, w, h, WT, x, y, -WT / 2, { c, tile: tl });
  };
  for (const o of ops) {
    const l = o.x - o.w / 2, top = o.y + o.h;
    P(l - x0, FH, (l + x0) / 2, FH / 2, grime); P(o.w, o.y, o.x, o.y / 2, grime); P(o.w, FH - top, o.x, (FH + top) / 2, 0);
    opening(B, r, o, sh); x0 = o.x + o.w / 2;
  }
  P(len / 2 - x0, FH, (len / 2 + x0) / 2, FH / 2, grime);
}
function ivy(B, r, len, hgt) {
  const x0 = (r() - 0.5) * len * 0.7, n = 9 + floor(r() * 9);
  for (let k = 0; k < n; k++) {
    const u = k / n, s = 1.0 + r() * 0.9, g = 0.6 + r() * 0.5;
    B.add('ivy', new T.PlaneGeometry(s, s), x0 + (r() - 0.5) * (1.8 - u), 0.3 + u * hgt * (0.5 + 0.4 * r()), 0.06 + (k % 4) * 0.025, { c: [0.5 * g, 0.62 * g, 0.42 * g], rz: (r() - 0.5) * 2.4, rx: (r() - 0.5) * 0.25 });
  }
}

function house(B, r, w, d, fl) {
  const y0 = 0.7, tint = pick(r, WALLS), roofC = pick(r, ROOFS), sh = r() < 0.8 ? pick(r, SHUT) : null, RM = r() < 0.5 ? 'turf' : r() < 0.3 ? 'shingle' : 'roof', WM = r() < 0.88 ? 'wood' : 'plaster', nord = pick(r, NORD), stoneG = fl > 1 && r() < 0.45, jet = fl > 1 ? 0.22 : 0;
  B.box('stone', w + 0.34, 1.5, d + 0.34, 0, -0.05, 0, { c: [0.82, 0.82, 0.8], tile: 2.6 });
  const n = max(2, floor(w / 2.3)), di = floor(r() * n);
  let ww = w, dd = d;
  for (let f = 0; f < fl; f++) {
    const j = f > 0 ? jet : 0, yb = y0 + f * FH, mat = f == 0 && stoneG ? 'stone' : WM, c = mat == 'stone' ? [0.95, 0.94, 0.92] : mat == 'wood' ? nord : tint;
    ww = w + 2 * j; dd = d + 2 * j;
    const sides = [[0, dd / 2, 0, ww, 'f'], [0, -dd / 2, PI, ww, 'b'], [ww / 2, 0, PI / 2, dd, 's'], [-ww / 2, 0, -PI / 2, dd, 's']];
    for (const [px, pz, ry, len, kind] of sides) {
      const ops = [], xs = i => -len / 2 + (i + 0.5) * len / n;
      if (kind == 'f') for (let i = 0; i < n; i++) ops.push(f == 0 && i == di ? { x: xs(i), y: 0, w: 1.05, h: 2.05, door: 1 } : { x: xs(i), y: 0.95, w: 0.9, h: 1.2 });
      else if (kind == 'b') { for (let i = 0; i < n; i++) if (r() < 0.8) ops.push({ x: xs(i), y: 0.95, w: 0.9, h: 1.2 }); }
      else if (r() < 0.75) ops.push({ x: (r() - 0.5) * len * 0.25, y: 0.95, w: 0.9, h: 1.2 });
      B.push(px, yb, pz, ry);
      wall(B, r, len, ops, mat, c, kind == 's' && r() < 0.5 ? null : sh, f == 0 ? 1 : 0);
      B.box('wood', len + 0.3, 0.22, 0.1, 0, 0.11, 0.03, { c: DARK }).box('wood', len + 0.3, 0.2, 0.1, 0, FH - 0.1, 0.03, { c: DARK });
      if (mat == 'plaster') {
        const nb = kind == 's' ? 2 : n;
        for (let k = 1; k < nb; k++) if (kind != 's' || !ops.length) B.box('wood', 0.15, FH - 0.4, 0.08, -len / 2 + k * len / nb, FH / 2, 0.03, { c: DARK });
        if (f > 0 || r() < 0.5) for (const s of [-1, 1]) B.box('wood', 0.12, 1.5, 0.07, s * (len / 2 - 0.5), FH - 0.75, 0.03, { c: DARK, rz: s * 0.62 });
      }
      if (f == 0 && r() < 0.4) ivy(B, r, len, FH * fl);
      B.pop();
    }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box('wood', 0.28, FH, 0.28, sx * ww / 2, yb + FH / 2, sz * dd / 2, { c: DARK });
    if (j) for (const s of [-1, 1]) for (let x = -ww / 2 + 0.3; x < ww / 2; x += 0.62) B.box('wood', 0.13, 0.17, 0.5, x, yb - 0.03, s * (d / 2 + 0.06), { c: DARK });
  }
  const top = y0 + fl * FH, pitch = 0.74 + r() * 0.12, ov = 0.6, rise = dd / 2 * tan(pitch), sl = (dd / 2 + ov) / cos(pitch), ey = top - ov * tan(pitch);
  for (const s of [-1, 1]) {
    const ry = top + (rise - ov * tan(pitch)) / 2, rz = s * (dd / 2 + ov) / 2, k = 0.85 + r() * 0.3;
    if (RM == 'turf') B.box('turf', ww + 2 * ov - 0.1, 0.26, sl, 0, ry + 0.27, rz, { rx: s * pitch, c: [0.62 * k, 0.7 * k, 0.5 * k], tile: 3 }).box('wood', ww + 2 * ov, 0.3, 0.12, 0, ey + 0.2, s * (dd / 2 + ov + 0.02), { c: DARK });
    else B.box(RM, ww + 2 * ov, 0.1, sl + 0.12, 0, ry + 0.2, rz, { rx: s * pitch, c: [roofC[0] * k, roofC[1] * k, roofC[2] * k], tile: 1.6 });
    B.box('wood', ww + 2 * ov - 0.06, 0.07, sl + 0.04, 0, ry + 0.11, rz, { rx: s * pitch, c: DARK });
    for (let x = -ww / 2 - ov + 0.25; x < ww / 2 + ov; x += 0.7) B.box('wood', 0.09, 0.13, sl * 0.98, x, ry + 0.01, rz, { rx: s * pitch, c: DARK });
    B.box('wood', ww + 2 * ov, 0.2, 0.05, 0, ey + 0.06, s * (dd / 2 + ov + 0.04), { c: DARK });
    B.cyl('metalDark', 0.07, 0.07, ww + 2 * ov + 0.1, 0, ey - 0.02, s * (dd / 2 + ov + 0.11), { seg: 6, rz: PI / 2 });
    for (const q of [-1, 1]) B.box('wood', 0.07, 0.24, sl + 0.1, q * (ww / 2 + ov + 0.02), ry + 0.12, rz, { rx: s * pitch, c: DARK });
    const x = s * ww / 2;
    B.tri(WM, [x, top, -dd / 2], [x, top, dd / 2], [x, top + rise, 0], { c: WM == 'wood' ? nord : tint, tile: WM == 'wood' ? 2.4 : 3.5 });
    B.box('wood', 0.1, rise, 0.16, x + s * 0.03, top + rise / 2, 0, { c: DARK }).box('wood', 0.1, 0.16, dd * 0.5, x + s * 0.03, top + rise * 0.5, 0, { c: DARK });
    for (const q of [-1, 1]) B.box('wood', 0.09, 0.14, rise * 0.75, x + s * 0.03, top + rise * 0.28, q * dd * 0.2, { c: DARK, rx: q * 0.75 });
    if (rise > 2.3) { B.box('winDark', 0.06, 0.6, 0.5, x + s * 0.02, top + rise * 0.72, 0); B.box('wood', 0.1, 0.07, 0.64, x + s * 0.04, top + rise * 0.72 - 0.33, 0, { c: DARK }); }
  }
  B.box(RM, ww + 2 * ov + 0.04, 0.2, 0.2, 0, top + rise + 0.2, 0, { rx: PI / 4, c: [roofC[0] * 0.7, roofC[1] * 0.7, roofC[2] * 0.7], tile: 0.8 });
  B.cyl('metalDark', 0.045, 0.045, ey - 0.25, ww / 2 + 0.12, (ey + 0.2) / 2, dd / 2 + ov + 0.11 - 0.45, { seg: 6 }).box('metalDark', 0.07, 0.07, 0.5, ww / 2 + 0.12, ey - 0.06, dd / 2 + ov - 0.12);
  const cx = (r() - 0.5) * ww * 0.5, cz = dd * 0.18, ch = rise + 1.4;
  B.box('stone', 0.8, ch, 0.8, cx, top + ch / 2 - 0.1, cz).box('stone', 1.0, 0.16, 1.0, cx, top + ch - 0.12, cz, { c: [0.7, 0.7, 0.7] }).box('stone', 0.92, 0.1, 0.92, cx, top + ch - 0.45, cz, { c: [0.75, 0.75, 0.75] });
  for (const q of [-1, 1]) B.cyl('roof', 0.11, 0.14, 0.4, cx + q * 0.2, top + ch + 0.15, cz, { seg: 8, c: [0.7, 0.42, 0.32] });
  const dx = -w / 2 + (di + 0.5) * w / n;
  B.box('stone', 1.9, 0.36, 0.7, dx, y0 - 0.2, d / 2 + 0.45).box('stone', 2.3, 0.2, 1.3, dx, y0 - 0.5, d / 2 + 0.7);
  if (!jet && r() < 0.6) { // porch roof
    B.box(RM, 2.4, 0.1, 1.5, dx, y0 + 2.75, d / 2 + 0.65, { rx: 0.35, c: roofC, tile: 1.6 }).box('wood', 2.3, 0.06, 1.45, dx, y0 + 2.69, d / 2 + 0.65, { rx: 0.35, c: DARK });
    for (const s of [-1, 1]) B.box('wood', 0.12, 2.5, 0.12, dx + s * 1.05, y0 + 1.2, d / 2 + 1.25, { c: DARK }).box('wood', 0.08, 0.9, 0.08, dx + s * 1.05, y0 + 2.2, d / 2 + 0.95, { c: DARK, rx: -0.8 });
  }
  let annex = 0;
  if (r() < 0.45) { // lean-to shed
    annex = r() < 0.5 ? 1 : -1; const aw = 2.4, ad = d * 0.7, ah = 2.1, ax = annex * (w / 2 + aw / 2);
    B.box('stone', aw + 0.1, 0.9, ad + 0.2, ax, 0.25, 0, { c: [0.8, 0.8, 0.8] }).box('wood', aw, ah, ad, ax, y0 + ah / 2, 0, { c: [0.62, 0.56, 0.5], tile: 1.2 });
    for (let z = -ad / 2 + 0.2; z < ad / 2; z += 0.42) B.box('wood', 0.03, ah, 0.03, ax + annex * (aw / 2 + 0.012), y0 + ah / 2, z, { c: DARK });
    B.box(RM, aw + 0.5, 0.1, ad + 0.6, ax + annex * 0.1, y0 + ah + 0.42, 0, { rz: -annex * 0.33, c: roofC, tile: 1.6 }).box('wood', aw + 0.4, 0.07, ad + 0.5, ax + annex * 0.1, y0 + ah + 0.34, 0, { rz: -annex * 0.33, c: DARK });
    B.box('paint', 0.9, 1.8, 0.06, ax, y0 + 0.9, ad / 2 + 0.03, { c: pick(r, SHUT) }).box('stone', 1.2, 0.3, 0.5, ax, y0 - 0.2, ad / 2 + 0.3);
  }
  // clutter
  const side = annex ? -annex : (r() < 0.5 ? 1 : -1), bx = side * (w / 2 + 0.55);
  if (r() < 0.7) for (let i = 0; i < 3; i++) { B.cyl('wood', 0.3, 0.3, 0.8, bx, y0 - 0.25 + 0.2, -d * 0.2 + i * 0.7, { seg: 10, c: [0.6, 0.5, 0.4], tile: 1 }); for (const yy of [0.1, 0.5]) B.cyl('metalDark', 0.31, 0.31, 0.05, bx, y0 - 0.25 - 0.1 + yy, -d * 0.2 + i * 0.7, { seg: 10, open: true }); }
  if (r() < 0.7) for (let i = 0; i < 5; i++) for (let j = 0; j < 4 - (i > 3); j++) B.cyl('bark', 0.12, 0.12, 0.9, bx - side * 0.05, 0.42 + j * 0.23, d * 0.12 + i * 0.25 + (j % 2) * 0.12, { seg: 6, rz: PI / 2 });
  if (r() < 0.5) { B.push(-side * (w / 2 + 0.25), 0.3, -d * 0.1, 0, 0, -side * 0.22); for (const s of [-1, 1]) B.box('wood', 0.06, 3.4, 0.05, 0, 1.7, s * 0.22, { c: [0.6, 0.52, 0.42] }); for (let k = 0; k < 9; k++) B.box('wood', 0.04, 0.04, 0.44, 0, 0.3 + k * 0.36, 0, { c: [0.6, 0.52, 0.42] }); B.pop(); }
  return { annex, chim: [cx, top + ch + 0.45, cz] };
}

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
  for (const a of [0, PI / 2, PI, -PI / 2]) { B.push(0, 2.3, 0, a); B.box('beam', 0.27, 0.018, 0.012, 0, 0.07, 0.132, { c: W }).box('beam', 0.27, 0.018, 0.012, 0, -0.1, 0.132, { c: W }).box('beam', 0.016, 0.38, 0.012, 0.045, 0, 0.132, { c: W }).box('beam', 0.016, 0.38, 0.012, -0.045, 0, 0.132, { c: W }); B.pop(); }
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
  for (const sx of [-1, 1]) B.box('ashlar', 1.2, H, 13, sx * 3.6, bot + H / 2, 1, { tile: 3, c: [0.74, 0.74, 0.76] }).box('ashlar', 1.5, 0.3, 13.2, sx * 3.6, crest + 0.55, 1, { tile: 3, c: [0.62, 0.62, 0.64] });
  for (const sx of [-1, 1]) for (const zz of [-5.2, 7.2]) B.box('metalDark', 0.5, H + 1.6, 0.5, sx * 3.1, bot + (H + 1.6) / 2, zz).box('metalDark', 0.3, 0.3, 6.6, 0, crest + 1.2, zz);
  B.at(new T.Matrix4());
  const M = new T.Matrix4(), mk = (g, m) => { const o = new T.Mesh(g, m); o.matrixAutoUpdate = false; o.castShadow = true; scene.add(o); return o; };
  const water = mk(new T.PlaneGeometry(6, 12.6).rotateX(-PI / 2), new T.MeshStandardMaterial({ color: 0x1f5d6e, roughness: 0.35, metalness: 0 })); water.castShadow = false;
  const gm = new T.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.9 }), gH = hi - lo + 3.5, gU = mk(new T.BoxGeometry(6, gH, 0.5), gm), gD = mk(new T.BoxGeometry(6, gH, 0.5), gm);
  const L = { t, z: zl, lo, hi, level: lo, up: 1, dn: 0, base, water, gU, gD }, pD = new T.Vector3(0, 0, 7.2).applyMatrix4(base), zU = wrap(Math.atan2(pD.x, -pD.y) - t) > 0 ? -5.2 : 7.2, zD = 2 - zU; // zU: the gate the boat meets first
  L.set = (level, up, dn) => { L.level = level; L.up = up; L.dn = dn;
    water.matrix.copy(base).multiply(M.makeTranslation(0, level, 1)); water.matrixWorldNeedsUpdate = true;
    gU.matrix.copy(base).multiply(M.makeTranslation(0, lo - 3 + gH / 2 - up * (gH - 0.4), zU)); gU.matrixWorldNeedsUpdate = true;
    gD.matrix.copy(base).multiply(M.makeTranslation(0, lo - 3 + gH / 2 - dn * (gH - 0.4), zD)); gD.matrixWorldNeedsUpdate = true; };
  L.idle = () => L.set(abs(wrap(t - TD)) < 0.01 ? hi : lo, 1, 0); L.idle(); // gates are open when sunk into the sill
  return L;
}

export function buildWorld(scene, mats) {
  const locks = [];
  const B = new Builder(), r = rng(7), colliders = [], lamps = [], anim = [], smokes = [], props = { barrel_03: [], ceramic_vase_03: [], chinese_tea_table: [], chinese_stool: [], brass_pot_01: [] };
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
  let fixed = [];
  // keep-out test used when scattering trees, rocks and props: buildings, towers, wells, lamps, bridges, the dam and the pump station
  const blocked = (t, z, rad) => {
    for (const c of rects) if (hypot(wrap(t - c.t) * R, z - c.z) < c.rr + rad) return true;
    for (const c of fixed) if (hypot(wrap(t - c.t) * R, z - c.z) < c.r + rad) return true;
    for (const d of decks) if (abs(wrap(t - d.t)) * R < d.hw + rad + 1 && z > d.z0 - rad - 1 && z < d.z1 + rad + 1) return true;
    return false;
  };

  // ---- villages
  sites.filter(s => s.k == 'v').forEach((s, vi) => {
    let n = 0, tries = 0; const hs = [];
    while (n < 9 && tries++ < 400) {
      const a = r() * TAU, d = s.r * (0.72 + 0.34 * r()), t = s.t + cos(a) * d / R, z = s.z + sin(a) * d;
      const w = 6.5 + r() * 4, dd = 5 + r() * 1.8;
      if (abs(z) > HW - 6 || abs(z - pathZ(t)) < dd / 2 + 3 || z - riverZ(t) < riverW(t) + 5.5 || terrain(t, z) < 0.2) continue;
      if (hs.some(h => hypot((h[0] - t) * R, h[1] - z) < 13)) continue;
      hs.push([t, z]); n++;
      const yaw = Math.atan2((s.t - t) * R, s.z - z) + (r() - 0.5) * 0.3;
      B.at(frame(t, z, terrain(t, z) - 0.15, yaw));
      pavilion(B, r, w, dd, r() < 0.4 ? 2 : 1, lamps);
      { const side = r() < 0.5 ? 1 : -1, pm = (x, zz, s, ry) => B.base.clone().multiply(new T.Matrix4().compose(new T.Vector3(x, 0.9, zz), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), ry), new T.Vector3(s, s, s)));
        if (r() < 0.7) { const tx = side * w / 4, tz = dd / 2 + 0.5; props.chinese_tea_table.push(pm(tx, tz, 0.5, r() * 6)); props.chinese_stool.push(pm(tx - 0.62, tz, 0.42, r() * 6)); props.chinese_stool.push(pm(tx + 0.62, tz + 0.1, 0.42, r() * 6)); if (r() < 0.6) props.brass_pot_01.push(B.base.clone().multiply(new T.Matrix4().compose(new T.Vector3(tx, 1.4, tz), new T.Quaternion(), new T.Vector3(0.22, 0.22, 0.22)))); }
        if (r() < 0.8) props.ceramic_vase_03.push(pm(-side * (w / 2 - 0.9), dd / 2 + 0.6, 0.75 + r() * 0.3, r() * 6)); if (r() < 0.5) props.ceramic_vase_03.push(pm(-side * (w / 2 - 1.5), dd / 2 + 0.7, 0.5 + r() * 0.2, r() * 6)); }
      addRect(t, z, w / 2 + 1.8, dd / 2 + 1.8, yaw);
    }
    // well
    const wt = s.t + 2.5 / R, wz = s.z + (pathZ(s.t) > s.z ? -3.5 : 3.5);
    B.at(frame(wt, wz, terrain(wt, wz)));
    { const lg = new T.LatheGeometry([[1.0, -0.3], [1.0, 0.66], [1.08, 0.66], [1.08, 0.84], [0.7, 0.84], [0.7, 0.66], [0.74, 0.66], [0.74, -0.3]].map(q => new T.Vector2(q[0], q[1])), 18); const uv = lg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.3, uv.getY(i) * 0.9); lg.computeVertexNormals(); B.add('slab', lg, 0, 0, 0, { c: [0.9, 0.9, 0.87] }); }
    B.cyl('winDark', 0.74, 0.74, 0.04, 0, 0.2, 0, { seg: 18 }).box('slab', 2.9, 0.1, 2.9, 0, 0.0, 0, { tile: 5, c: [0.8, 0.8, 0.78] });
    for (const sx of [-1, 1]) B.box('beam', 0.14, 2.5, 0.14, sx * 1.2, 1.25, 0, { c: [0.5, 0.42, 0.36], grain: 1 });
    B.cyl('beam', 0.09, 0.09, 2.6, 0, 1.75, 0, { seg: 8, rz: PI / 2, c: [0.55, 0.46, 0.38] }).box('beam', 0.05, 0.4, 0.05, 1.36, 1.6, 0, { c: [0.3, 0.28, 0.26] }).box('beam', 0.25, 0.05, 0.05, 1.46, 1.42, 0, { c: [0.3, 0.28, 0.26] });
    B.cyl('beam', 0.012, 0.012, 0.7, 0.1, 1.4, 0, { seg: 4, c: [0.75, 0.68, 0.5] }).cyl('wood', 0.17, 0.14, 0.3, 0.1, 0.98, 0, { seg: 10, c: [0.9, 0.75, 0.58], tile: 1 });
    for (const sz of [-1, 1]) B.box('roof', 3.0, 0.08, 1.05, 0, 2.72, sz * 0.4, { rx: sz * 0.6, c: [0.7, 0.72, 0.76], tile: 1.6 }); B.box('roof', 3.05, 0.12, 0.16, 0, 3.02, 0, { c: [0.5, 0.52, 0.56], tile: 0.8 });
    colliders.push({ t: wt, z: wz, r: 1.2 });
    // lamps + benches + stalls around plaza
    for (let i = 0; i < 5; i++) {
      const a = i / 5 * TAU + 0.4, d = s.r * 0.46, t = s.t + cos(a) * d / R, z = s.z + sin(a) * d;
      if (abs(z - pathZ(t)) < 1.6 || blocked(t, z, 0.5)) continue;
      lamp(B, lamps, t, z, Math.atan2((s.t - t) * R, s.z - z)); colliders.push({ t, z, r: 0.2 });
    }
    for (let i = 0; i < 3; i++) {
      const a = i / 3 * TAU + 1.3 + vi, d = s.r * 0.36, t = s.t + cos(a) * d / R, z = s.z + sin(a) * d, yaw = Math.atan2((s.t - t) * R, s.z - z);
      if (abs(z - pathZ(t)) < 2.2 || blocked(t, z, 1.5)) continue;
      B.at(frame(t, z, terrain(t, z), yaw));
      if (i == 0) { // market stall
        for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box('wood', 0.1, 2.3, 0.1, sx * 1.2, 1.15, sz * 0.7, { c: DARK });
        B.box('wood', 2.6, 0.08, 1.5, 0, 0.9, 0).box('shingle', 3.0, 0.07, 2.0, 0, 2.4, 0.05, { rx: 0.22, tile: 2 }).box('wood', 2.9, 0.05, 1.9, 0, 2.33, 0.05, { rx: 0.22, c: DARK });
        for (let k = 0; k < 4; k++) B.box('wood', 0.5, 0.3, 0.4, -0.9 + k * 0.6, 1.1, 0, { c: pick(r, [[0.8, 0.74, 0.66], [0.7, 0.66, 0.6], [0.6, 0.56, 0.5]]), tile: 1 });
        addRect(t, z, 1.4, 0.9, yaw);
      } else { // bench
        B.box('wood', 1.7, 0.07, 0.45, 0, 0.48, 0).box('wood', 1.7, 0.4, 0.06, 0, 0.85, -0.22, { rx: -0.15 });
        for (const sx of [-1, 1]) B.box('metalDark', 0.06, 0.48, 0.4, sx * 0.75, 0.24, 0);
        addRect(t, z, 0.9, 0.3, yaw);
      }
    }
  });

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
    const n = 900; let prev = null;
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
          const nb = 5, bw = len / nb, dl = hypot(bw, 0.68) + 0.14, da = Math.atan2(0.68, bw);
          for (let k = 0; k < nb; k++) for (const s of [-1, 1]) B.cyl('wood', 0.017, 0.02, dl, s * 0.022, 0.56 + ((k + 0.5) / nb - 0.5) * (h - prev.h), (k + 0.5 - nb / 2) * bw, { seg: 5, rx: PI / 2 - s * da - sl, c: s > 0 ? BM : BM2, tile: 1 });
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
    const ha = L * 0.4, yc = top(0) - TH - 0.45, f = min(max(yc - (wl + 0.15), 0.36 * ha), 0.95 * ha), Rc = (ha * ha + f * f) / (2 * f), cy = yc - Rc, ys = yc - f, phi0 = Math.asin(ha / Rc);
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

  // ---- hay, carts and a few stacked crates on the village edges
  sites.filter(s => s.k == 'v').forEach((s, vi) => {
    for (let i = 0; i < 5; i++) {
      const a = r() * TAU, d = s.r * (1.12 + 0.25 * r()), t = s.t + cos(a) * d / R, z = s.z + sin(a) * d;
      if (abs(z) > HW - 6 || abs(z - pathZ(t)) < 3 || z - riverZ(t) < riverW(t) + 4 || terrain(t, z) < 0.3 || blocked(t, z, 2)) continue;
      B.at(frame(t, z, terrain(t, z) - 0.1, r() * TAU));
      if (i < 3) { B.add('shingle', new T.ConeGeometry(1.5, 2.6, 12, 3), 0, 1.3, 0, { c: [1.15, 1.05, 0.75] }); B.cyl('shingle', 1.5, 1.6, 0.4, 0, 0.2, 0, { seg: 12, c: [1.1, 1, 0.7] }); colliders.push({ t, z, r: 1.7 }); }
      else { // cart
        B.box('wood', 2.4, 0.1, 1.3, 0, 0.75, 0).box('wood', 2.4, 0.5, 0.06, 0, 1.0, 0.65).box('wood', 2.4, 0.5, 0.06, 0, 1.0, -0.65).box('wood', 0.06, 0.5, 1.3, -1.2, 1.0, 0);
        for (const sz of [-1, 1]) { B.add('beam', new T.TorusGeometry(0.55, 0.06, 6, 16), 0.2, 0.55, sz * 0.78, { c: [0.6, 0.55, 0.5] }); for (let k = 0; k < 4; k++) B.box('wood', 1.05, 0.05, 0.04, 0.2, 0.55, sz * 0.78, { rz: k * PI / 4, c: DARK }); }
        B.box('wood', 1.8, 0.07, 0.07, 2.0, 0.6, 0.45, { rz: -0.16, c: DARK }).box('wood', 1.8, 0.07, 0.07, 2.0, 0.6, -0.45, { rz: -0.16, c: DARK });
        colliders.push({ t, z, r: 1.5 });
      }
    }
  });

  // ---- water wheel mill on the river
  {
    const t = 1.86, z = riverZ(t) + riverW(t) * 0.75, fm = frame(t, z, WATER + 1.5);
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
    B.box('wood', 0.25, 0.25, 3.2, 0, 0.9 + (WATER + 1.5 - hh), -3.3, { c: DARK });
    for (const sx of [-1, 1]) B.tri('siding', [sx * 2.3, 4.1, -2], [sx * 2.3, 4.1, 2], [sx * 2.3, 5.95, 0], { c: [0.9, 0.88, 0.85], tile: 2.4 });
    addRect(t, hz, 2.8, 2.5, 0);
  }

  // (the wall outlets were removed with the solid wall: the side streams now simply rise in the mountains)

  // ---- the dam across the main river and the pump station that lifts water back into the reservoir
  {
    const RES = WATER + LIFT, zc = riverZ(TD), w = riverW(TD), top = RES + 1.3, LO = WATER + MID, bot = LO - 2.6, H = top - bot, G = 5;
    let L0 = w + 18, L1 = w + 18; for (let s = w + 3; s < w + 18; s++) if (terrain(TD - 0.012, zc - s) > top - 0.2) { L0 = s; break; } for (let s = w + 3; s < w + 18; s++) if (terrain(TD - 0.012, zc + s) > top - 0.2) { L1 = s; break; }
    const span = L0 + L1 + 8, mid = (L1 - L0) / 2, xs = mid;
    B.at(frame(TD, zc + mid, 0, PI / 2)); // local X runs across the river (toward -z), local +Z points downstream
    for (const [xa, xb] of [[-span / 2, xs - G], [xs + G, xs + G + 1.2], [xs + G + 8, span / 2]]) {
      const ww = xb - xa, xm = (xa + xb) / 2;
      B.box('stone', ww, H, 4, xm, bot + H / 2, 0, { tile: 2.6 }).box('stone', ww, H * 0.62, 3, xm, bot + H * 0.31, 3.3, { tile: 2.6, c: [0.86, 0.86, 0.86] }).box('stone', ww, H * 0.3, 2.6, xm, bot + H * 0.15, 5.9, { tile: 2.6, c: [0.8, 0.8, 0.8] });
      for (const sz of [-1, 1]) B.box('stone', ww, 1.0, 0.45, xm, top + 0.5, sz * 1.78, { tile: 2.6, c: [0.9, 0.9, 0.9] }).box('stone', ww + 0.1, 0.14, 0.62, xm, top + 1.05, sz * 1.78, { tile: 2.6, c: [0.75, 0.75, 0.75] });
      for (let x = xa + 2.5; x < xb - 1; x += 5.2) B.box('stone', 1.6, H * 0.94, 4.2, x, bot + H * 0.47, 3.9, { rx: 0.22, tile: 2.6, c: [0.78, 0.78, 0.78] });
      for (let x = xa + 3; x < xb - 2; x += 8) { B.cyl('metalDark', 0.05, 0.07, 2.6, x, top + 2.3, 1.8, { seg: 6 }).box('metalDark', 0.3, 0.05, 0.3, x, top + 3.62, 1.8).box('lampGlow', 0.22, 0.3, 0.22, x, top + 3.44, 1.8); lamps.push({ p: new T.Vector3(x, top + 3.4, 1.8).applyMatrix4(B.base), t: TD }); }
    }
    B.box('stone', 2 * G, RES - 0.3 - bot, 4, xs, bot + (RES - 0.3 - bot) / 2, 0, { tile: 2.6, c: [0.8, 0.8, 0.82] });
    const sh = LIFT - MID + 0.5, sg = new T.PlaneGeometry(2 * G - 0.4, sh, 6, 16), sp = sg.attributes.position;
    for (let i = 0; i < sp.count; i++) { const dr = sh / 2 - sp.getY(i); sp.setZ(i, 2.05 + 1.6 * Math.sqrt(max(0, dr)) * 0.5); }
    sg.computeVertexNormals(); B.add('fall', sg.clone(), xs, LO + sh / 2 - 0.2, 0.45, { c: [0.6, 0.6, 0.6] }); B.add('fall', sg.clone(), xs + 0.6, LO + sh / 2 - 0.5, 0.9, { c: [0.4, 0.4, 0.4] }); B.add('fall', sg, xs, LO + sh / 2 - 0.2, 0);
    const fo = new T.SphereGeometry(1, 16, 10); fo.scale(G + 0.6, 0.9, 3); B.add('fall', fo, xs, LO + 0.1, 5.6, { c: [0.6, 0.6, 0.6] });
    for (let k = 0; k < 4; k++) smokes.push({ p: new T.Vector3(xs + (k - 1.5) * 1.8, LO + 0.6, 6).applyMatrix4(B.base), t: TD, mist: 0.5 });
    B.box('wood', 2 * G + 0.6, 0.16, 3.6, xs, top - 0.08, 0, { tile: 1.6 });
    for (const sz of [-1, 1]) { B.box('wood', 2 * G + 0.6, 0.3, 0.2, xs, top - 0.3, sz * 1.5, { c: DARK }).box('wood', 2 * G, 0.1, 0.1, xs, top + 1.0, sz * 1.7, { c: DARK }).box('wood', 2 * G, 0.07, 0.07, xs, top + 0.55, sz * 1.7, { c: DARK }); for (let x = -G; x <= G; x += 2.25) B.box('wood', 0.12, 1.1, 0.12, xs + x, top + 0.5, sz * 1.7, { c: DARK }); }
    for (const sx of [-1, 1]) { // gate houses stand on the downstream shoulder so the crest stays walkable
      const x = xs + sx * (G + 2.4);
      B.box('stone', 3.8, H * 0.62 + 6.4, 3.4, x, bot + (H * 0.62 + 6.4) / 2, 4.2, { tile: 2.6, c: [0.92, 0.92, 0.9] }).box('wood', 4.4, 0.25, 4, x, bot + H * 0.62 + 6.5, 4.2, { c: DARK });
      { const rf = eastRoof(3.6, 3.4, 0.6, 2.4, 0.8, 8); B.add('roof', rf.top, x, bot + H * 0.62 + 6.6, 4.2, { c: [0.82, 0.86, 0.9] }); B.add('beam', rf.under, x, bot + H * 0.62 + 6.45, 4.2, { c: [0.42, 0.36, 0.32] }); }
      B.box('winLit', 0.9, 1.3, 0.1, x, top + 2.6, 5.92, { c: [0.9, 0.6, 0.3] }).box('winDark', 0.9, 1.3, 0.1, x, top - 1.5, 5.92).box('winDark', 1.2, 2.1, 0.1, x, top + 1.05, 2.48);
      B.add('beam', new T.TorusGeometry(0.5, 0.06, 6, 20).rotateY(PI / 2), x - sx * 2.05, top + 1.1, 4.2, { c: [0.55, 0.5, 0.45] });
      for (let k = 0; k < 4; k++) B.box('beam', 0.05, 0.06, 0.95, x - sx * 2.05, top + 1.1, 4.2, { rx: k * PI / 4, c: [0.5, 0.45, 0.4] });
      B.box('metalDark', 0.25, LIFT - MID + 1, 0.25, x - sx * 2.45, LO + (LIFT - MID + 1) / 2, 2.4);
      const cp = new T.Vector3(x, 0, 4.2).applyMatrix4(B.base); addRect(Math.atan2(cp.x, -cp.y), cp.z, 2.0, 2.2, 0);
    }
    decks.push({ t: TD, hw: 1.55, z0: zc + mid - span / 2, z1: zc + mid + span / 2, h0: top, h1: top, arch: 0 });
    locks.push(lockAt(B, scene, mats, TD, zc - G - 4.6, LO, RES, top)); B.at(frame(TD, zc + mid, 0, PI / 2));

    // pump station: intakes on the low side, three riser pipes over the crest that discharge under the reservoir surface
    const zp = riverZ(TP), wp = riverW(TP), sp2 = 2 * (wp + 13), botP = WATER - 2.6, ptop = RES + 5.5, PH = ptop - botP;
    B.at(frame(TP, zp, 0, PI / 2));
    for (const [xa, xb] of [[-sp2 / 2, -4.2], [4.2, sp2 / 2]]) B.box('ashlar', xb - xa, PH, 9, (xa + xb) / 2, botP + PH / 2, 0, { tile: 6, c: [0.72, 0.74, 0.78] });
    B.box('ashlar', sp2 + 3, 1.2, 10.4, 0, ptop + 0.4, 0, { tile: 6, c: [0.6, 0.62, 0.66] });
    { // the pump hall on the crest: whitewashed walls with tall windows and a tiled hipped roof, so it reads as a building, not a second dam
      const hw = sp2 * 0.26, hy = ptop + 1, hh = 4.6; B.box('lime', 2 * hw, hh, 6.4, 0, hy + hh / 2, 0, { c: [0.92, 0.9, 0.85], tile: 3 }).box('beam', 2 * hw + 0.3, 0.35, 6.7, 0, hy + hh, 0, { c: [0.3, 0.2, 0.15] });
      for (let x = -hw + 1.6; x < hw - 1; x += 2.6) for (const sz of [-1, 1]) B.box('winDark', 1.1, 2.4, 0.1, x, hy + 2.5, sz * 3.22).box('beam', 1.3, 0.12, 0.14, x, hy + 1.25, sz * 3.24, { c: [0.45, 0.16, 0.12] });
      const rf = eastRoof(hw + 1.2, 4.2, hw - 1.5, 2.4, 0.7); B.add('roof', rf.top, 0, hy + hh + 0.15, 0, { c: [0.82, 0.86, 0.9] }); B.add('beam', rf.under, 0, hy + hh, 0, { c: [0.3, 0.22, 0.18] });
      for (const sx of [-1, 1]) B.cyl('metalDark', 0.35, 0.35, 3, sx * (hw - 2), hy + hh + 3.2, 0, { seg: 8 }); }
    for (let k = -2; k <= 2; k++) if (k) B.box('ashlar', 1.6, PH + 1.5, 10.2, k * sp2 / 4.6, botP + (PH + 1.5) / 2, 0, { tile: 6, c: [0.55, 0.56, 0.6] });
    for (let k = -1; k <= 1; k += 2) {
      const x = k * sp2 / 4.6 * 1.0 + sp2 / 9.2 * (k == 0 ? 0 : 0); const xo = (k) * sp2 / 4.6 + (k == 0 ? 0 : -Math.sign(k) * 0) ;
      B.box('winDark', sp2 / 6.2, 3.4, 0.3, xo + sp2 / 9.2, WATER + 1.2, -4.6).box('winDark', sp2 / 6.2, 3.4, 0.3, xo - sp2 / 9.2, WATER + 1.2, -4.6);
      for (let q = -3; q <= 3; q++) B.box('metalDark', 0.12, 3.6, 0.2, xo + q * 0.9, WATER + 1.2, -4.75);
      B.cyl('frame', 1.05, 1.05, ptop + 1.6 - (WATER - 1.5), xo, (ptop + 1.6 + WATER - 1.5) / 2, -5.9, { seg: 14 }).cyl('frame', 1.05, 1.05, 13.9, xo, ptop + 1.6, 0, { seg: 14, rx: PI / 2 }).cyl('frame', 1.05, 1.05, ptop + 1.6 - (RES - 1.5), xo, (ptop + 1.6 + RES - 1.5) / 2, 5.9, { seg: 14 });
      for (const zz of [-5.9, 5.9]) B.add('frame', new T.SphereGeometry(1.12, 14, 10), xo, ptop + 1.6, zz);
      for (const yy of [WATER + 2.5, (WATER + ptop) / 2, ptop - 1]) B.cyl('metalDark', 1.2, 1.2, 0.35, xo, yy, -5.9, { seg: 14 });
      B.box('metalDark', 3.2, 2.2, 2.6, xo, WATER + 0.6, -5.9);
      const pf = new T.SphereGeometry(1, 14, 8); pf.scale(3.4, 0.12, 3); B.add('fall', pf, xo, RES + 0.04, 6.6, { c: [0.5, 0.5, 0.5] });
      B.box('strip', 3, 0.12, 0.12, xo, ptop + 0.2, 5.25);
    }
    for (const sz of [-1, 1]) { B.box('metalDark', sp2 + 3, 0.08, 0.08, 0, ptop + 2.1, sz * 5, {}).box('metalDark', sp2 + 3, 0.06, 0.06, 0, ptop + 1.55, sz * 5, {}); for (let x = -sp2 / 2 - 1; x <= sp2 / 2 + 1; x += 3) B.box('metalDark', 0.08, 1.1, 0.08, x, ptop + 1.55, sz * 5); }
    for (const sx of [-1, 1]) { B.cyl('frame', 1.3, 1.3, PH + 6, sx * (sp2 / 2 - 2), botP + (PH + 6) / 2, -5.6, { seg: 14 }); B.box('nav', 0.4, 0.4, 0.4, sx * (sp2 / 2 - 2), ptop + 6.4, -5.6); }
    decks.push({ t: TP, hw: 4.6, z0: zp - sp2 / 2 - 1.5, z1: zp + sp2 / 2 + 1.5, h0: ptop + 1.0, h1: ptop + 1.0, arch: 0 });
    locks.push(lockAt(B, scene, mats, TP - 6.5 / R, zp, WATER, RES, ptop - 0.2));
  }

  // ---- five-storey pagoda on the largest island of the lake, a small pavilion on the second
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
      if (b) { const yaw = PI / 2 + Math.atan2(0, 1), ins = 7; B.at(frame(b.t, b.z - 3, b.h - 0.2, 0)); // facing the river (+z)
        B.box('beam', 14, 0.5, 11, 0, 0, ins - 4, { c: [0.32, 0.2, 0.14] });
        for (let x = -6; x <= 6; x += 3) for (let k = 0; k < 2; k++) { const zz = ins - 4 + 4.5 - k * 2.2, L = 9 + 3 * k; B.box('beam', 0.35, L, 0.35, x, -L / 2 * 0.9, zz - L * 0.22, { rx: -0.45, c: [0.45, 0.16, 0.12] }); }
        B.box('beam', 14.2, 0.18, 0.18, 0, 1.0, ins + 1.4, { c: [0.45, 0.16, 0.12] }); for (let x = -7; x <= 7; x += 1.4) B.box('beam', 0.12, 1, 0.12, x, 0.5, ins + 1.4, { c: [0.45, 0.16, 0.12] });
        B.push(0, 0.25, ins - 5.5, 0); pavilion(B, r, 8, 5, 2, lamps); B.pop();
        fixed.push({ t: b.t, z: b.z, r: 9 }); LANDMARKS.push(['cliff temple', b]); }
      B.at(new T.Matrix4()); }
    B.at(new T.Matrix4()); }
  // 天河, the sky river: a jet leaves a cistern high on the far end wall. In the turning drum it does not drop straight down: it keeps the slow
  // sideways speed it had near the axis, so it bends back against the spin in a long arc and lands in the lake a sixth of the way round the ring.
  // The arc is the straight inertial path seen from the turning ground: after travelling s, radius sqrt(r0^2+s^2), lag s/r0 - atan(s/r0).
  const TIANHE = (() => {
    // the jet keeps a steady speed along the axis too, so its distance from the end wall grows evenly with s; pick the cistern height,
    // wall and landing spot whose whole path stays clear of the hills
    const path = (r0, tL, zR, zL) => { const rS = R - (WATER + riverLift(tL)), sL = Math.sqrt(rS * rS - r0 * r0), tR = tL - (sL / r0 - Math.atan(sL / r0)); return { r0, sL, tL, tR, zR, zL, f: s => [tR + s / r0 - Math.atan(s / r0), lerp(zR, zL, s / sL), R - Math.hypot(r0, s)] }; };
    let best = null;
    const obstacle = (t, z) => max(terrain(t, z), WATER + riverLift(t)) + (abs(wrap(t - TP)) * R < 22 || abs(wrap(t - TD)) * R < 18 ? 24 : 0);
    for (const r0 of [70, 90, 110, 130, 150]) for (let tL = 3.2; tL < 3.42; tL += 0.04) for (let dz = -12; dz <= 12; dz += 4) for (let z0 = -80; z0 <= 80; z0 += 10) {
      const c = path(r0, tL, z0, riverZ(tL) + dz); let m = 1e9; for (let i = 0; i < 100; i++) { const [t, z, h] = c.f(c.sL * i / 100 * 0.96); m = min(m, h - obstacle(t, z)); if (best && m < best.m) break; }
      if (!best || m > best.m) best = { ...c, m }; }
    if (location.search.includes('tcheck')) console.log('TIANHE', JSON.stringify({ r0: best.r0, tL: best.tL, zR: best.zR, zL: +best.zL.toFixed(1), clear: +best.m.toFixed(1) }));
    const { r0, sL, tL, tR, zR, zL } = best, wl = WATER + riverLift(tL);
    const at = (s, o = new T.Vector3()) => { const [t, z, h] = best.f(s); return P(t, z, h, o); };
    const N = 160, pos = [], uv = [], col = [], idx = [], c = new T.Vector3(), tg = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), p0 = new T.Vector3(), p1 = new T.Vector3();
    for (const k of [0, 1]) { const base = pos.length / 3;
      for (let i = 0; i <= N; i++) { const u = i / N, sv = sL * u; at(sv, c); at(min(sL, sv + 1), p1); at(max(0, sv - 1), p0); tg.subVectors(p1, p0).normalize();
        a.set(0, 0, 1).addScaledVector(tg, -tg.z).normalize(); b.crossVectors(tg, a).normalize(); const d = k ? b : a, w = 4 + 13 * Math.pow(u, 1.3), al = (1.5 - 0.7 * u) * sm(0, 0.015, u) * (1 - sm(0.94, 1, u) * 0.6);
        for (const e of [-1, 1]) { pos.push(c.x + d.x * w * 0.5 * e, c.y + d.y * w * 0.5 * e, c.z + d.z * w * 0.5 * e); uv.push(e > 0 ? 1 : 0, -sv / 22); col.push(al, al, al); }
        if (i < N) { const q = base + i * 2; idx.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    B.at(new T.Matrix4()); B.add('fall', g, 0, 0, 0);
    // the cistern hangs from the axle on a hollow bronze mast that carries the water out from the hub; the jet leaves from a nozzle underneath
    B.at(frame(tR, zR, R - r0, 0)); B.cyl('metal', 1.3, 1.6, r0 - 2, 0, (r0 - 2) / 2 + 3, 0, { seg: 12 });
    for (let y = 10; y < r0 - 4; y += 12) B.add('metalDark', new T.TorusGeometry(1.75, 0.25, 6, 14).rotateX(PI / 2), 0, y, 0);
    for (const q of [0, 1, 2, 3]) { const a = q / 4 * TAU; B.box('metal', 0.5, 14, 0.5, cos(a) * 3.2, 9, sin(a) * 3.2, { rx: sin(a) * 0.22, rz: -cos(a) * 0.22 }); }
    B.cyl('metal', 7, 5.5, 6, 0, 0, 0, { seg: 16 }).cyl('metalDark', 7.4, 7.4, 0.6, 0, 3, 0, { seg: 16 }).cyl('metal', 1.6, 2.6, 3.2, 0, -4, 0, { seg: 12 }).cyl('metalDark', 2.8, 2.8, 0.4, 0, -2.6, 0, { seg: 12 });
    for (let i = 0; i < 10; i++) { const q = i / 10 * TAU; B.box('lampGlow', 0.45, 0.6, 0.45, cos(q) * 7.1, 3.6, sin(q) * 7.1); }
    // the plunge: a churning disc of foam on the lake and a column of spray
    B.at(frame(tL, zL, wl + 0.06, 0)); { const f = new T.SphereGeometry(1, 18, 8); f.scale(15, 0.35, 12); B.add('fall', f, 0, 0, 0, { c: [0.75, 0.75, 0.75] }); }
    B.at(new T.Matrix4());
    for (let k = 0; k < 10; k++) { const q = k / 10 * TAU; smokes.push({ p: P(tL + cos(q) * 7 / R, zL + sin(q) * 6, wl + 0.8), t: tL, mist: 1 }); }
    // a bow in the spray when the sun is behind the viewer
    const bow = new T.Mesh(new T.PlaneGeometry(64, 64), new T.ShaderMaterial({ uniforms: { uSun: U.uSun, uCamDay: U.uCamDay, uC: { value: P(tL, zL, wl + 6) } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform vec3 uSun, uC; uniform float uCamDay; varying vec2 vUv;
        vec3 hue(float h){ return clamp(abs(mod(h * 6. + vec3(0., 4., 2.), 6.) - 3.) - 1., 0., 1.); }
        void main(){ float r = length(vUv - .5) * 2., b = (r - .74) / .14; if (b < 0. || b > 1. || vUv.y < .5) discard;
          float k = sin(b * 3.1416) * smoothstep(.5, .62, vUv.y) * uCamDay * smoothstep(.0, .4, -dot(normalize(uC - cameraPosition), uSun)) * .13;
          gl_FragColor = vec4(hue(.82 * (1. - b)) * k, 1.); }` }));
    bow.position.copy(P(tL, zL, wl + 4)); bow.frustumCulled = false; bow.onBeforeRender = (r_, s_, cam) => { bow.quaternion.copy(cam.quaternion); bow.updateMatrixWorld(); }; scene.add(bow);
    return { t: tL, z: zL, tR, zR };
  })();
  { const t = 3.24, z = riverZ(3.24) - 14; B.at(frame(t, z, terrain(t, z) - 0.6, 0.4)); pagoda(B, r, 5); colliders.push({ t, z, r: 11 });
    const t2 = 3.34, z2 = riverZ(3.34) + 8; B.at(frame(t2, z2, terrain(t2, z2) - 0.5, 1.1)); pavilion(B, r, 4.4, 4.4, 1, lamps); colliders.push({ t: t2, z: z2, r: 6.5 }); }

  // ---- Jiangnan water town along the near shore of the lake: a row of whitewashed houses behind the path, facing the water
  for (let i = 0; i < 15; i++) {
    const t = 3.095 + i * 0.0245, w = 5.5 + r() * 3.5, d = 4.6 + r() * 1.2, z = pathZ(t) + 4.2 + d / 2 + r() * 1.5; if (z > HW - 8 || blocked(t, z, 1) || sites.some(q => hypot(wrap(t - q.t) * R, z - q.z) < q.r + w / 2 + 3)) continue;
    const yaw = PI + (r() - 0.5) * 0.12;
    B.at(frame(t, z, terrain(t, z) - 0.2, yaw)); jiangnan(B, r, w, d, lamps); addRect(t, z, w / 2 + 0.6, d / 2 + 0.8, yaw);
  }

  // ---- spray where the rapids step down through the gorge
  { const rr = rng(77); for (const [st, d] of STEPS) { const rz = riverZ(st), w = riverW(st); // rock sills: a broken line of boulders across each step, mist where the water spills over
      for (let k = 0; k < 9; k++) { if (rr() < 0.3) continue; const z = rz + (k / 8 * 2 - 1) * (w + 0.5), sc = 0.6 + rr() * 0.9, g = new T.IcosahedronGeometry(1, 0); g.scale(sc * 1.3, sc * 0.7, sc); B.at(frame(st + (rr() - 0.5) * 1.2 / R, z, WATER + riverLift(st + 0.008) + 0.1, rr() * TAU)); B.add('stone', g, 0, 0, 0, { c: [0.75, 0.72, 0.66] }); }
      B.at(new T.Matrix4()); for (let k = -1; k <= 1; k++) smokes.push({ p: P(st + 0.01, rz + k * w * 0.5, WATER + riverLift(st + 0.02) + 0.4), t: st, mist: 0.3 * d }); } }
  for (let i = 0; i < 5; i++) { const t = TD + 0.07 + i * 0.09, rz = riverZ(t); for (let k = -1; k <= 1; k++) smokes.push({ p: P(t + 0.008, rz + k * 2.2, WATER + riverLift(t + 0.02) + 0.5), t, mist: 0.45 }); }

  // ---- spoke stations
  for (const s of sites.filter(s => s.k == 's')) {
    const fm = frame(s.t, s.z, s.h - 0.2, 0, 1.6); B.at(fm);
    const L = (R - s.h - (abs(s.z) < 26 ? 23 : 2.6)) / 1.6;
    B.cyl('slab', 7.2, 7.4, 0.9, 0, 0.25, 0, { seg: 8, tile: 5, c: [0.8, 0.8, 0.78] }).cyl('slab', 6.4, 6.5, 0.3, 0, 0.8, 0, { seg: 8, tile: 5 });
    B.cyl('metal', 2.3, 2.3, L, 0, L / 2 + 0.8, 0, { seg: 20, tile: 4, c: [0.85, 0.87, 0.9] });
    B.cyl('metal', 3.1, 3.4, 4.2, 0, 2.9, 0, { seg: 8, tile: 4, c: [0.7, 0.72, 0.76] });
    B.cyl('metalDark', 5.6, 5.6, 0.3, 0, 5.1, 0, { seg: 8 });
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; B.box('strip', 1.6, 0.05, 0.18, cos(a) * 4.6, 4.93, sin(a) * 4.6, { ry: PI / 2 - a }); }
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU + PI / 8;
      B.cyl('metalDark', 0.14, 0.14, 4.2, cos(a) * 5.2, 2.9, sin(a) * 5.2, { seg: 6 });
      if (i % 2 == 0) { B.push(cos(a) * 3.28, 0, sin(a) * 3.28, PI / 2 - a); B.box('winLit', 1.5, 2.3, 0.08, 0, 2.2, 0).box('metalDark', 1.8, 0.15, 0.2, 0, 3.42, 0); B.pop(); }
    }
    for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 4; B.box('metalDark', 0.22, L - 4, 0.22, cos(a) * 3.3, L / 2 + 3, sin(a) * 3.3); }
    for (let y = 9; y < L; y += 8) {
      B.add('metalDark', new T.TorusGeometry(3.35, 0.1, 5, 20).rotateX(PI / 2), 0, y, 0);
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU; B.box('strip', 0.12, 0.7, 0.05, cos(a) * 2.34, y + 1.5, sin(a) * 2.34, { ry: PI / 2 - a }); }
      for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + PI / 2, b = PI / 4; B.box('metalDark', 0.07, 9.2, 0.07, cos(a + b) * 2.36 + 0, y - 4, sin(a + b) * 2.36, { ry: -a - b, rz: ((y / 8) | 0) % 2 ? 0.52 : -0.52 }); }
    }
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
    B.band('glass', R - 3.2, zf, 0.5, zf, {});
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
    const rings = [[13, 0.55, 0.23, 0.4], [17.5, 0.7, -0.17, 1.2], [22, 0.85, 0.11, 2.3]].map(([rad, tube, sp, ph]) => { const g = new T.Group(); g.add(new T.Mesh(new T.TorusGeometry(rad, tube, 8, 72), mats.frame), new T.Mesh(new T.TorusGeometry(rad, tube * 0.45, 6, 72).rotateX(PI / 2), mats.frame)); scene.add(g); return { g, sp, ph }; });
    anim.push(tm => { for (const k of rings) k.g.rotation.set(k.ph + tm * k.sp, k.ph * 2 + tm * k.sp * 0.7, tm * k.sp * 0.4); });
  }
  const meshes = B.finish(scene, mats, ['glass', 'winLit', 'lampGlow', 'strip', 'beacon', 'nav', 'fall', 'frameNS', 'strut']);
  { // water lilies (flat notched pads, small star flowers) and lotus (cupped leaves and many-petalled flowers held above the water)
    const rl = rng(88), V = new T.Vector3();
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
      const q = rl() * 0.85, t = q < 0.5 ? 3.1 + rl() * 0.38 : 2.5 + (rl() * 2 - 1) * 0.52, w = riverW(t), z = riverZ(t) + (rl() * 2 - 1) * (w - 0.6), wl = waterLevel(t, z), x = R * cos(t), y = R * sin(t);
      if (riverLift(t) > 0.05 && riverLift(t) < LIFT - 0.5) continue;
      const dep = wl - terrain(t, z), nz = noise(x * 0.09, y * 0.09, z * 0.09);
      if (dep < 0.35 || nz < (q >= 0.5 && q < 0.85 ? -0.1 : 0.12) || blocked(t, z, 0.5)) continue;
      if (dep < 1.6 && noise(x * 0.05 + 7, y * 0.05, z * 0.05) > 0) { // lotus stands in the shallows
        lotusL.push(frame(t, z, wl - 0.12 + rl() * 0.25, rl() * TAU, 0.8 + rl() * 0.8).clone()); if (rl() < 0.22) lotusF.push(frame(t + 0.4 / R, z + 0.3, wl, rl() * TAU, 0.9 + rl() * 0.5).clone());
      } else { const key = Math.round(t * R / 1.15) + ':' + Math.round(z / 1.15); if (padCells.has(key)) continue; padCells.add(key); pads.push(frame(t, z, wl + 0.052 + rl() * 0.012, rl() * TAU, 0.6 + rl() * 0.75).clone()); if (rl() < 0.1) lilies.push(frame(t, z, wl + 0.07, rl() * TAU, 0.8 + rl() * 0.5).clone()); }
    }
    const leafMat = patch(new T.MeshStandardMaterial({ map: vein, roughness: 0.55, side: T.DoubleSide }), { key: 'lilypad' }), flMat = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, side: T.DoubleSide }), { key: 'lotus', light: 'reflectedLight.indirectDiffuse *= 1.3;' });
    const mk = (g, mat, list, sh) => { if (!list.length) return; const im = new T.InstancedMesh(g, mat, list.length); list.forEach((mm, i) => im.setMatrixAt(i, mm)); im.receiveShadow = true; im.castShadow = !!sh; im.renderOrder = 3; scene.add(im); };
    mk(disc(0.42, 0.0, 0.22), leafMat, pads); mk(flower(9, 0.13, 0.035, 0.0), flMat, lilies); mk(leafUp, leafMat, lotusL, 1); mk(flower(12, 0.17, 0.06, 0.62), flMat, lotusF, 1);
  }
  fixed = colliders.filter(c => c.r);
  return { colliders, lamps, anim, blocked, meshes, smokes, props, locks, LANDMARKS, TIANHE };
}
