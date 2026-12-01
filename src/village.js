// Villages: whitewashed Hui-style houses with stepped horse-head gables, timber-galleried houses and low cottages.
// Each house stands in its own yard on a dry-stone terrace that steps with the slope, and the yards are dressed with the
// clutter of daily life by simple rules: jars and pots by the door, firewood along a wall, laundry or drying trays in the yard,
// corn and chillies under the eaves, a coop or a vegetable bed in a side yard, a fruit tree in a corner.
import * as T from 'three';
import { R, HW, PI, TAU, LOW, sin, cos, abs, max, min, hypot, floor, lerp, wrap, rng, frame, Builder, TREESPOTS, STY } from './common.js';
const STY1 = STY == 1;
import { terrain, waterLevel, riverZ, riverW, pathZ, sites, bridges, TP, TD } from './terrain.js';
import { lpBamboo } from './trees.js';

const pick = (r, a) => a[floor(r() * a.length)];
// the paint look samples every surface texture at its coarsest mip, so a material shows its texture's mean colour times the vertex colour:
// colours below are the albedo a part should read as (sRGB), with that mean divided out
const AVG = { lime: [0.518, 0.524, 0.494], beam: [0.132, 0.059, 0.03], wood: [0.08, 0.06, 0.041], slab: [0.231, 0.244, 0.234] };
const C = (m, hex, k = 1) => { const c = new T.Color(hex), a = AVG[m] || [1, 1, 1]; return [c.r / a[0] * k, c.g / a[1] * k, c.b / a[2] * k]; };
const vary = (c, r, k = 0.08) => { const f = 1 + (r() - 0.5) * 2 * k; return [c[0] * f, c[1] * f, c[2] * f]; };
const flat = g => { if (g.index) g = g.toNonIndexed(); g.computeVertexNormals(); return g; };
const lathe = (pts, seg) => new T.LatheGeometry(pts.map(p => new T.Vector2(p[0], p[1])), max(seg, 16)); // smooth-shaded and round, not a faceted prism
// a smooth ellipsoid: subdivided by its size and shaded with the true ellipsoid normal, so crowns and jars read as round, not as facets
const blob = (rad, sx = 1, sy = 1, sz = 1, det = null) => { const e = rad * max(sx, sy, sz), g = new T.IcosahedronGeometry(rad, det ?? (e < 0.3 ? 1 : e < 1 ? 2 : 3)); g.scale(sx, sy, sz);
  const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const x = p.getX(i) / (sx * sx), y = p.getY(i) / (sy * sy), z = p.getZ(i) / (sz * sz), l = hypot(x, y, z) || 1; n.setXYZ(i, x / l, y / l, z / l); } return g; };
// a block whose front (+z) face is bevelled inward: laid in courses it reads as dressed rubble
const stoneG = (w, h, d, b) => { const g = new T.BoxGeometry(w, h, d), p = g.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) > 0) { p.setX(i, p.getX(i) * max(0.3, 1 - 2 * b / w)); p.setY(i, p.getY(i) * max(0.3, 1 - 2 * b / h)); } g.computeVertexNormals(); return g; };
// an irregular flat stone: a low prism whose rim is pushed in and out
const flag = (r, rx, rz, th, n = 6, top = 1) => { // (sides and top face only: the underside is never seen)
  const a0 = r() * TAU, ring = [], p1 = r() * TAU, p2 = r() * TAU, j1 = 0.08 + 0.08 * r(), j2 = 0.05 + 0.05 * r(); n = max(n, 16); // rounded cobbles, not polygons
  for (let i = 0; i < n; i++) { const a = a0 + i / n * TAU, k = 0.92 + j1 * sin(2 * a + p1) + j2 * sin(3 * a + p2); ring.push([sin(a) * k * rx, cos(a) * k * rz]); }
  const v = [], y0 = -th / 2, y1 = th / 2, c = [0, y1, 0];
  for (let i = 0; i < n; i++) { const [x0, z0] = ring[i], [x1, z1] = ring[(i + 1) % n], p = [x0, y0, z0], q = [x1, y0, z1], s = [x1 * top, y1, z1 * top], e = [x0 * top, y1, z0 * top]; v.push(...p, ...q, ...s, ...p, ...s, ...e, ...c, ...e, ...s); }
  return geo(v); };
// a flagstone: a slab whose edges are bevelled off, so each stone catches a highlight along its top edge and a joint shades between
const slabG = (w, h, d, bv = 0.035) => { const g = new T.CylinderGeometry(Math.SQRT1_2 - bv * 2.2, Math.SQRT1_2, h, 4, 1); g.rotateY(PI / 4); g.scale(w, 1, d); const n = g.toNonIndexed(); n.computeVertexNormals(); return n; };
// a tuft of grass blades
const tuftG = (r, h) => blob(h * 0.42, 1, 0.6, 1, 0); // a low rounded clump of grass (blades read as a scatter of spikes)
const tuftG_ = (r, h) => { const a = []; for (let k = 0; k < 5; k++) { const b = k / 5 * TAU + r(), w = 0.05, lx = cos(b) * h * 0.4, lz = sin(b) * h * 0.4, px = -sin(b) * w, pz = cos(b) * w; a.push(-px, 0, -pz, px, 0, pz, lx, h * (0.7 + r() * 0.5), lz); } return geo(a); };
const geo = a => { // triangles from a flat position list; each face gets a planar uv projected along its dominant axis
  const g = new T.BufferGeometry(), uv = [], e = (i, k) => a[i * 3 + k];
  for (let t = 0; t < a.length / 9; t++) { const i = t * 3, ux = e(i + 1, 0) - e(i, 0), uy = e(i + 1, 1) - e(i, 1), uz = e(i + 1, 2) - e(i, 2), vx = e(i + 2, 0) - e(i, 0), vy = e(i + 2, 1) - e(i, 1), vz = e(i + 2, 2) - e(i, 2);
    const nx = abs(uy * vz - uz * vy), ny = abs(uz * vx - ux * vz), nz = abs(ux * vy - uy * vx);
    for (let k = 0; k < 3; k++) { const x = e(i + k, 0), y = e(i + k, 1), z = e(i + k, 2); uv.push(...(ny >= nx && ny >= nz ? [x / 1.6, z / 1.6] : nx >= nz ? [z / 1.6, y / 1.6] : [x / 1.6, y / 1.6])); } }
  g.setAttribute('position', new T.Float32BufferAttribute(a, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.computeVertexNormals(); return g; };

const K = {
  wall: ['#ddd5c6', '#d6cebd', '#e0d9cc', '#d2c9b7'], skirt: '#b5ad9e', base: '#86827a', band: '#6f7378',
  tim: ['#6e4a30', '#7a5236', '#674530'], timD: '#47301f', door: ['#4b3020', '#55361f', '#3f2a1d', '#5a2f22'],
  stone: ['#77746d', '#87837a', '#6b6862', '#7f776b', '#73746a', '#908b80'], moss: '#6b7158', mortar: '#47433e', cope: '#8f8b82',
  red: '#7a2f27', soil: '#6a4732', leaf: ['#5d8a3a', '#6f9a42', '#4f7a34', '#7da64c'], cab: ['#8fbf5a', '#a6cc6c', '#79ac4c', '#b8d67c'],
  jar: ['#7a4a2c', '#8a5a36', '#6e4a34', '#5e4a3a'], pot: ['#a85a38', '#9b5236', '#b86d45'], bam: '#bfa266', bamG: '#7fa04a',
  corn: '#efbd2e', pep: ['#c0281c', '#a8201a', '#d0402a'], logE: ['#c9a57a', '#b8936a', '#d4b48a'], log: '#6a4c35',
  cloth: ['#34506e', '#ece8de', '#b8392c', '#6e8fb0', '#d9c9a0', '#4f6b4a', '#2f3b52', '#c98f5a'],
  fruit: ['#e8782a', '#f0a020'], flower: ['#e68ba0', '#f2efe6', '#d9475a', '#f0c84a'], straw: '#b8994f', yard: '#9a8a6c', flag: ['#6e6a62', '#7a756c', '#65615a', '#77706a'],
};
const NOSHADOW = ['winLit', 'lampGlow'];

// ---------- roofs
// gable roof over a w×d body whose eaves sit at y=0: tiles in rows (a ribbed top that catches the light in stripes), a slight sag, eave corners kicked up
function roofGeo(w, d, o) {
  const { rise, ov, ovx, lift = 0.3, sag = 0.1 } = o, X = w / 2 + ovx, Z = d / 2 + ov, hd = d / 2, rib = !LOW;
  const Y = (x, z) => { const v = min(1, abs(z) / Z); return rise * (1 - abs(z) / hd) - sag * sin(PI * min(1, abs(z) / hd)) + 0.1 * max(0, (v - 0.8) / 0.2) ** 2 + lift * max(0, (abs(x) / X - 0.5) / 0.5) ** 2.2 * v * v; };
  const top = [], und = [], edge = [], tri = (a, p, q, s) => a.push(...p, ...q, ...s);
  const quad = (a, p00, p10, p01, p11, up) => { if (up) { tri(a, p00, p01, p10); tri(a, p10, p01, p11); } else { tri(a, p00, p10, p01); tri(a, p10, p11, p01); } };
  const nx = rib ? 2 * max(4, Math.round(X / 0.19)) : max(4, Math.round(X)), nv = 6, nu = max(2, Math.round(X / 1.1));
  for (const s of [-1, 1]) {
    const Pt = (i, j, n, dy, rb) => { const x = -X + 2 * X * i / n, z = s * Z * j / nv; return [x, Y(x, z) + dy + (rb && i % 2 ? 0.055 : 0), z]; };
    for (let i = 0; i < nx; i++) for (let j = 0; j < nv; j++) quad(top, Pt(i, j, nx, 0, rib), Pt(i + 1, j, nx, 0, rib), Pt(i, j + 1, nx, 0, rib), Pt(i + 1, j + 1, nx, 0, rib), s > 0);
    for (let i = 0; i < nu; i++) for (let j = 0; j < nv; j++) quad(und, Pt(i, j, nu, -0.12), Pt(i + 1, j, nu, -0.12), Pt(i, j + 1, nu, -0.12), Pt(i + 1, j + 1, nu, -0.12), s < 0);
    for (let i = 0; i < nu; i++) { const a = Pt(i, nv, nu, 0.04), b = Pt(i + 1, nv, nu, 0.04), c = Pt(i, nv, nu, -0.2), e = Pt(i + 1, nv, nu, -0.2); quad(edge, a, b, c, e, true); quad(edge, a, b, c, e, false); }
    for (const i of [0, nu]) for (let j = 0; j < nv; j++) { const a = Pt(i, j, nu, 0.04), b = Pt(i, j + 1, nu, 0.04), c = Pt(i, j, nu, -0.2), e = Pt(i, j + 1, nu, -0.2); quad(edge, a, b, c, e, true); quad(edge, a, b, c, e, false); }
  }
  return { top: geo(top.concat(edge)), under: geo(und), Y, X, Z };
}
function roof(B, w, d, o) {
  const g = roofGeo(w, d, o), X = g.X, ry = g.Y(0, 0);
  B.add('roof', g.top, 0, 0, 0, {}); B.add('beam', g.under, 0, 0, 0, { c: C('beam', '#3e2a1c') });
  B.box('roof', 2 * X + 0.1, 0.26, 0.36, 0, ry + 0.1, 0).box('roof', 2 * X - 0.3, 0.12, 0.2, 0, ry + 0.28, 0);
  for (const sx of [-1, 1]) B.box('roof', 0.6, 0.22, 0.32, sx * (X - 0.12), ry + 0.27, 0, { rz: sx * 0.45 }).box('roof', 0.32, 0.16, 0.26, sx * (X + 0.14), ry + 0.46, 0, { rz: sx * 1.0 });
  return g;
}
// gable infill under a roof line, both faces
function gable(B, m, c, Yf, x, hd, y0) {
  const n = 8, a = [];
  for (let k = 0; k < n; k++) { const z0 = -hd + 2 * hd * k / n, z1 = -hd + 2 * hd * (k + 1) / n, p = [x, y0, z0], q = [x, y0, z1], s = [x, y0 + Yf(x, z1) - 0.08, z1], e = [x, y0 + Yf(x, z0) - 0.08, z0]; a.push(...p, ...q, ...s, ...p, ...s, ...e, ...p, ...s, ...q, ...p, ...e, ...s); }
  B.add(m, geo(a), 0, 0, 0, { c });
}

// ---------- walls, doors, windows
// a wall in the x-y plane, outer face at z=0, body toward -z: openings are cut right through, so doors and windows sit in real reveals
function holed(B, m, c, len, h, th, ops) {
  const xs = [-len / 2, len / 2]; for (const o of ops) xs.push(o.x - o.w / 2, o.x + o.w / 2);
  xs.sort((a, b) => a - b);
  for (let i = 0; i + 1 < xs.length; i++) {
    const x0 = max(-len / 2, xs[i]), x1 = min(len / 2, xs[i + 1]); if (x1 - x0 < 0.01) continue;
    const xm = (x0 + x1) / 2, cut = ops.filter(o => abs(o.x - xm) < o.w / 2).map(o => [o.y, o.y + o.h]).sort((a, b) => a[0] - b[0]);
    let y = 0; for (const [a, b] of [...cut, [h, h]]) { if (a - y > 0.01) B.box(m, x1 - x0, a - y, th, xm, (a + y) / 2, -th / 2, { c, tile: 3.5 }); y = max(y, b); }
  }
}
function win(B, r, x, y, ww, wh, dep, o = {}) {
  if (r() < (o.lit ?? 0.35)) { const k = 0.4 + r() * 0.7; B.box('winLit', ww, wh, 0.04, x, y + wh / 2, -dep + 0.03, { c: [k, k * 0.66, k * 0.33] }); } else B.box('winDark', ww, wh, 0.04, x, y + wh / 2, -dep + 0.03);
  const lc = o.lc || C('beam', K.timD), nv = max(2, Math.round(ww / 0.21)), nh = max(2, Math.round(wh / 0.21));
  if (!LOW) { for (let i = 1; i < nv; i++) B.box('beam', 0.035, wh, 0.04, x - ww / 2 + i * ww / nv, y + wh / 2, -dep + 0.07, { c: lc }); for (let i = 1; i < nh; i++) B.box('beam', ww, 0.035, 0.04, x, y + i * wh / nh, -dep + 0.07, { c: lc }); }
  B.box('slab', ww + 0.22, 0.08, dep + 0.12, x, y - 0.04, -dep / 2 + 0.06, { c: C('slab', '#aaa59a'), tile: 2.6 });
  if (o.frame) { const fc = o.fc || C('slab', '#b2ada2'); for (const s of [-1, 1]) B.box('slab', 0.1, wh + 0.16, 0.05, x + s * (ww / 2 + 0.05), y + wh / 2, 0.02, { c: fc }); B.box('slab', ww + 0.3, 0.1, 0.05, x, y + wh + 0.05, 0.02, { c: fc }); }
  if (o.hood) B.box('roof', ww + 0.5, 0.06, 0.42, x, y + wh + 0.28, 0.2, { rx: 0.5 }).box('roof', ww + 0.55, 0.12, 0.14, x, y + wh + 0.4, 0.04);
}
function door(B, r, x, dw, dh, dep, fr) {
  const dc = C('beam', pick(r, K.door)), dk = [dc[0] * 0.7, dc[1] * 0.7, dc[2] * 0.7], red = C('paint', K.red);
  for (const s of [-1, 1]) { const lx = x + s * dw / 4;
    B.box('beam', dw / 2 - 0.02, dh, 0.07, lx, dh / 2, -dep + 0.05, { c: dc });
    for (const q of [-0.12, 0.12]) B.box('beam', 0.03, dh - 0.12, 0.02, lx + q, dh / 2, -dep + 0.09, { c: dk });
    B.box('paint', 0.26, 0.26, 0.012, lx, dh * 0.62, -dep + 0.1, { c: red, rz: PI / 4 }).box('metalDark', 0.05, 0.12, 0.05, x + s * 0.09, dh * 0.47, -dep + 0.1); }
  if (!fr) { const fc = C('slab', '#aaa59a'); for (const s of [-1, 1]) B.box('slab', 0.2, dh + 0.2, dep + 0.14, x + s * (dw / 2 + 0.1), (dh + 0.2) / 2, -dep / 2 + 0.07, { c: fc, tile: 2.6 }); B.box('slab', dw + 0.62, 0.26, dep + 0.16, x, dh + 0.13, -dep / 2 + 0.08, { c: fc, tile: 2.6 }); }
  else { for (const s of [-1, 1]) B.box('beam', 0.16, dh + 0.16, dep + 0.08, x + s * (dw / 2 + 0.08), (dh + 0.16) / 2, -dep / 2 + 0.04, { c: fr }); B.box('beam', dw + 0.5, 0.2, dep + 0.1, x, dh + 0.1, -dep / 2 + 0.05, { c: fr }); }
  B.box('slab', dw + 0.3, 0.14, dep + 0.34, x, 0.0, -dep / 2 + 0.17, { c: C('slab', '#a19c91'), tile: 2.6 });
  if (r() < 0.85) { for (const s of [-1, 1]) B.box('paint', 0.24, 1.45, 0.012, x + s * (dw / 2 + 0.42), 1.05, 0.012, { c: red }); B.box('paint', dw + 0.2, 0.22, 0.012, x, dh + 0.42, 0.012, { c: red }); } // spring couplets and the banner over the door
}
// a small tiled canopy over a doorway on two timber brackets
function hood(B, x, y, wd) {
  for (const s of [-1, 1]) B.box('beam', 0.1, 0.1, 0.55, x + s * (wd / 2 - 0.2), y - 0.1, 0.27, { c: C('beam', K.timD) });
  B.box('roof', wd, 0.08, 0.8, x, y + 0.1, 0.37, { rx: 0.42 }).box('roof', wd + 0.1, 0.2, 0.22, x, y + 0.28, 0.06);
  for (const s of [-1, 1]) B.box('roof', 0.32, 0.12, 0.2, x + s * (wd / 2 + 0.05), y + 0.38, 0.06, { rz: s * 0.6 });
}
const LANT = [[0, -0.2], [0.12, -0.19], [0.19, -0.1], [0.21, 0], [0.19, 0.1], [0.12, 0.19], [0, 0.2]];
function lantern(B, x, y, z) { // red paper lantern hung by a cord from y; returns its centre in world space
  B.box('paint', 0.015, 0.25, 0.015, x, y - 0.12, z, { c: C('paint', '#2a1c12') });
  B.add('lampGlow', lathe(LANT, 8), x, y - 0.45, z, { c: [1, 0.26, 0.16] });
  for (const q of [-1, 1]) B.cyl('paint', 0.09, 0.09, 0.05, x, y - 0.45 + q * 0.21, z, { seg: 6, c: C('paint', '#2b1d14') });
  B.box('paint', 0.03, 0.22, 0.03, x, y - 0.8, z, { c: C('paint', '#d9a83a') });
  return new T.Vector3(x, y - 0.45, z).applyMatrix4(B.base);
}
// horse-head walls: the gable ends rise above the roof in steps, each capped with black tile and an upturned tip
function horseHeads(B, w, d, H, Yf, wallC) {
  const hd = d / 2, zs = [0, 0.21 * d, 0.37 * d, hd + 0.42];
  for (const sx of [-1, 1]) { const x = sx * (w / 2 - 0.07);
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) {
      const z0 = zs[k], z1 = zs[k + 1], top = H + Yf(x, z0) + 0.5, len = z1 - z0, zm = s * (z0 + z1) / 2, bot = H - 0.7;
      B.box('lime', 0.4, top - bot, len, x, (top + bot) / 2, zm, { c: wallC, tile: 3.5 });
      B.box('roof', 0.72, 0.1, len + 0.3, x, top + 0.05, zm + s * 0.1).box('roof', 0.24, 0.14, len + 0.36, x, top + 0.15, zm + s * 0.12);
      B.box('roof', 0.22, 0.12, 0.52, x, top + 0.26, s * (z1 + 0.3), { rx: -s * 0.6 });
    } }
}

// ---------- houses
// local frame: ground at y=0, facade toward +z, door near x=0. type: 'hui' two-storey whitewashed with horse-head gables,
// 'gal' lime ground floor under a timber upper storey with a gallery, 'cot' single storey, 'shop' Hui house with a timber shopfront
export function house(B, r, o) {
  const { w, d, type } = o, mir = o.mir || 1, Y0 = 0.45, FT = 0.32, fz = d / 2;
  const tall = type == 'hui' || type == 'shop', gal = type == 'gal', cot = type == 'cot', shop = type == 'shop';
  const H1 = 3.3, H = shop ? 6.2 : tall ? 5.7 + r() * 0.9 : gal ? 5.9 : 3.5, band = type == 'hui' && r() < 0.4;
  const wallC = C('lime', pick(r, K.wall)), tim = C('beam', pick(r, K.tim)), timD = C('beam', K.timD), stC = C('slab', K.base);
  const out = { fz, hang: [], H, type, lamps: [] };
  B.box('slab', w + 0.16, 0.6, d + 0.16, 0, Y0 - 0.3, 0, { c: stC, tile: 2.6 }); // stone footing course
  const Hc = gal ? H1 : H;
  B.box('lime', w, Hc - Y0, d - FT, 0, (Hc + Y0) / 2, -FT / 2, { c: wallC, tile: 3.5 }); // the body, behind a front wall built round its openings
  const dw = cot ? 1.1 : 1.3, dh = cot ? 2.1 : 2.35, dx = tall ? 0 : mir * min(w * 0.22, w / 2 - 1.7);
  out.dx = dx; out.dw = dw;
  const ops = [], gw = [];
  if (shop) ops.push({ x: 0, y: 0, w: w - 0.7, h: H1 - Y0 - 0.2 });
  else {
    ops.push({ x: dx, y: 0, w: dw, h: dh });
    if (tall) { for (const s of [-1, 1]) gw.push(s * (dw / 2 + 1.25)); }
    else for (let x = -w / 2 + 0.95; x <= w / 2 - 0.95; x += 0.05) if (abs(x - dx) > dw / 2 + 0.95 && gw.every(q => abs(q - x) > 2.0)) gw.push(x);
    for (const x of gw) if (abs(x) + 0.45 < w / 2 - 0.35) ops.push({ x, y: 1.0, w: 0.9, h: 1.0, win: 1 });
  }
  const ux = tall ? (band ? [] : w > 8 ? [-w * 0.32, 0, w * 0.32] : [-w * 0.25, w * 0.25]) : [];
  for (const x of ux) ops.push({ x, y: H - 2.7, w: 0.72, h: 0.85, up: 1 });
  if (band) ops.push({ x: 0, y: H - 3.05, w: min(w * 0.55, 3.9), h: 1.35, band: 1 });
  const fm = cot && r() < 0.45 ? 'beam' : 'lime', fc = fm == 'beam' ? tim : wallC;
  B.push(0, Y0, fz);
  holed(B, fm, fc, w, Hc - Y0, FT, ops);
  for (const q of ops) {
    if (q.win) win(B, r, q.x, q.y, q.w, q.h, FT, { frame: fm == 'lime' && tall });
    else if (q.up) win(B, r, q.x, q.y, q.w, q.h, FT, { frame: 1, hood: 1 });
    else if (q.band) { // a timber-framed upper window band: posts, a sill rail and lattice casements
      const n = max(2, Math.round(q.w / 1.2)), bw = q.w / n; B.box('beam', q.w + 0.1, 0.16, FT + 0.1, q.x, q.y + 0.08, -FT / 2 + 0.05, { c: tim }).box('beam', q.w + 0.1, 0.14, FT + 0.06, q.x, q.y + q.h - 0.07, -FT / 2 + 0.03, { c: tim });
      for (let i = 0; i <= n; i++) B.box('beam', 0.12, q.h, 0.14, q.x - q.w / 2 + i * bw, q.y + q.h / 2, -FT + 0.12, { c: tim });
      for (let i = 0; i < n; i++) win(B, r, q.x - q.w / 2 + (i + 0.5) * bw, q.y + 0.16, bw - 0.12, q.h - 0.3, FT - 0.06, { lit: 0.45 });
      B.box('beam', q.w, 0.4, 0.05, q.x, q.y + 0.36, 0.0, { c: timD }); }
  }
  if (shop) { // timber shopfront set into the opening: posts, low boards, lattice above, a double door in the middle bay
    const sw = w - 0.7, sh = H1 - Y0 - 0.2, n = max(2, Math.round(sw / 1.7)), bw = sw / n, di = floor(n / 2), dep = FT;
    B.box('beam', sw, 0.22, 0.2, 0, sh - 0.11, -dep + 0.12, { c: tim });
    for (let i = 0; i <= n; i++) B.box('beam', 0.15, sh, 0.18, -sw / 2 + i * bw, sh / 2, -dep + 0.1, { c: tim });
    for (let i = 0; i < n; i++) { const x = -sw / 2 + (i + 0.5) * bw, pw = bw - 0.15;
      if (i == di) { door(B, r, x, pw, sh - 0.22, dep - 0.05, tim); out.dx = x; out.dw = pw; }
      else { B.box('wood', pw, 0.95, 0.05, x, 0.5, -dep + 0.05, { c: C('wood', '#8a6446') }); win(B, r, x, 1.0, pw, sh - 1.25, dep - 0.02, { lit: 0.5 }); } }
  } else door(B, r, dx, dw, dh, FT, cot ? tim : null);
  if (!cot && !shop) { hood(B, dx, dh + 0.62, dw + 1.3); for (const s of [-1, 1]) out.lamps.push(lantern(B, dx + s * (dw / 2 + 0.55), dh + 0.62, 0.62)); }
  else if (cot) out.lamps.push(lantern(B, dx + mir * (dw / 2 + 0.45), Hc - Y0 - 0.05, 0.5));
  if (tall) B.box('cloth', w + 0.02, 0.3, 0.02, 0, H - Y0 - 0.34, 0.005, { c: C('cloth', K.band) }); // the painted band under the eaves
  B.pop();
  // a weathered grey skirting round the foot of the lime walls; timber corner posts and wall plates on the framed houses
  if (!STY1) { const sk = C('lime', K.skirt), y = Y0 + 0.42; // (sty 1: no hard grey band: the lime walls darken softly towards their foot instead, see Builder.box)
    for (const s of [-1, 1]) B.box('lime', 0.02, 0.84, d + 0.02, s * (w / 2 + 0.01), y, 0, { c: sk });
    B.box('lime', w + 0.02, 0.84, 0.02, 0, y, -d / 2 - 0.01, { c: sk });
    if (fm == 'lime' && !shop) for (const s of [-1, 1]) { const x0 = out.dx + s * (out.dw / 2 + 0.2), x1 = s * (w / 2 + 0.01), l = abs(x1 - x0); if (l > 0.1) B.box('lime', l, 0.84, 0.02, (x0 + x1) / 2, y, fz + 0.01, { c: sk }); } }
  if (!tall) { const pc = C('beam', K.timD), ph = Hc - Y0;
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box('beam', 0.22, ph, 0.22, sx * (w / 2 - 0.06), Y0 + ph / 2, sz * (d / 2 - 0.06), { c: pc });
    for (const sz of [-1, 1]) B.box('beam', w + 0.3, 0.22, 0.24, 0, Hc - 0.11, sz * (d / 2 - 0.02), { c: pc }); }
  // steps from the yard up to the threshold
  B.box('slab', dw + 0.8, 0.3, 0.34, out.dx, 0.15, fz + 0.2, { c: C('slab', '#a8a397'), tile: 2.6 }).box('slab', dw + 1.1, 0.15, 0.34, out.dx, 0.075, fz + 0.52, { c: C('slab', '#a19c91'), tile: 2.6 });
  // back and side walls: small windows, high up on the tall houses
  B.push(0, Y0, -d / 2, PI);
  const bw = tall ? (w > 7.5 ? [-w * 0.22, w * 0.22] : [0]) : [(r() - 0.5) * w * 0.4];
  for (const x of bw) if (r() < 0.85) win(B, r, x, tall ? 3.6 : 1.3, 0.6, 0.7, 0, { frame: 1, hood: tall });
  B.pop();
  for (const s of [-1, 1]) if (r() < 0.6) { B.push(s * w / 2, Y0, 0, s * PI / 2); win(B, r, (r() - 0.5) * d * 0.3, tall ? 3.7 : gal ? H1 - Y0 + 0.9 : 1.3, 0.55, 0.65, 0, { frame: 1, lc: gal ? timD : undefined }); B.pop(); }
  // upper storey of the galleried house: timber walls set back behind a gallery on posts
  if (gal) {
    const UH = H - H1, bz = fz - 0.95, gz = fz + 0.42;
    B.box('beam', w + 0.24, 0.24, d + 0.24, 0, H1 + 0.02, 0, { c: timD });
    B.box('beam', w, UH, bz + d / 2, 0, H1 + UH / 2, (bz - d / 2) / 2, { c: tim });
    for (let x = -w / 2 + 0.55; x < w / 2 - 0.2; x += 0.55) B.box('beam', 0.04, UH - 0.15, 0.03, x, H1 + UH / 2, bz + 0.015, { c: timD });
    const n = max(2, Math.round(w / 2.3));
    B.push(0, H1 + 0.12, bz);
    for (let i = 0; i < n; i++) { const x = -w / 2 + (i + 0.5) * w / n; if (i == floor(n / 2)) { B.box('beam', 0.9, 1.95, 0.05, x, 0.98, 0.03, { c: C('beam', pick(r, K.door)) }); win(B, r, x, 1.05, 0.7, 0.75, -0.05, { lit: 0.3 }); } else win(B, r, x, 0.75, 1.1, 1.0, -0.05, { lit: 0.45 }); }
    B.pop();
    B.box('beam', w + 0.1, 0.12, gz - bz + 0.1, 0, H1 + 0.18, (gz + bz) / 2, { c: tim });
    for (let x = -w / 2 + 0.3; x < w / 2; x += 0.9) B.box('beam', 0.12, 0.14, 0.7, x, H1 - 0.05, fz + 0.15, { c: timD });
    const np = max(2, Math.round(w / 2.2)), ptop = H - 0.2;
    for (let i = 0; i <= np; i++) B.cyl('beam', 0.08, 0.08, ptop - H1, -w / 2 + 0.1 + i * (w - 0.2) / np, (ptop + H1) / 2, gz - 0.08, { seg: 6, c: timD });
    B.box('beam', w + 0.1, 0.16, 0.14, 0, ptop, gz - 0.08, { c: timD });
    B.box('beam', w, 0.07, 0.09, 0, H1 + 1.15, gz - 0.06, { c: timD }).box('beam', w, 0.06, 0.07, 0, H1 + 0.42, gz - 0.06, { c: timD });
    if (!LOW) for (let x = -w / 2 + 0.14; x < w / 2; x += 0.24) B.box('beam', 0.035, 0.72, 0.035, x, H1 + 0.78, gz - 0.06, { c: tim });
    out.rail = { y: H1 + 1.15, z: gz - 0.06 };
    for (const x of [-w * 0.35, -w * 0.12, w * 0.12, w * 0.35]) if (abs(x - out.dx) > 0.9) out.hang.push([x, H1 - 0.06, fz + 0.22]);
  } else if (cot) { for (const x of [-w * 0.38, -w * 0.18, w * 0.18, w * 0.38]) if (abs(x - out.dx) > 0.9) out.hang.push([x, H - 0.05, fz + 0.28]); }
  else for (const x of [-w * 0.42, w * 0.42]) out.hang.push([x, 3.1, fz + 0.2]);
  // roof
  const ro = tall ? { rise: d / 2 * 0.5, ov: shop ? 0.75 : 0.5, ovx: 0.02, lift: 0, sag: 0.06 } : gal ? { rise: d / 2 * 0.56, ov: 1.3, ovx: 0.6, lift: 0.4, sag: 0.1 } : { rise: d / 2 * 0.62, ov: 0.85, ovx: 0.5, lift: 0.32, sag: 0.08 };
  B.push(0, H, 0); const rg = roof(B, w, d, ro); B.pop();
  if (gal) { const bz = fz - 0.95, y = rg.Y(0, bz); B.box('beam', w, y + 0.05, 0.08, 0, H + y / 2 - 0.02, bz, { c: timD }); } // close the attic over the set-back upper wall
  if (!tall && !LOW) { const a = Math.atan(ro.rise / (d / 2)), dc = C('beam', K.timD); for (const s of [-1, 1]) for (let x = -w / 2 - ro.ovx + 0.3; x < w / 2 + ro.ovx - 0.2; x += 0.55) { const zm = s * (d / 2 + ro.ov * 0.45); B.box('beam', 0.08, 0.1, ro.ov + 0.3, x, H + rg.Y(x, zm) - 0.2, zm, { rx: s * a, c: dc }); } }
  if (cot) for (const s of [-1, 1]) { B.push(s * (w / 2 + 0.01), H, 0, s * PI / 2); win(B, r, 0, ro.rise * 0.28, 0.55, 0.32, 0, { lit: 0.15 }); B.pop(); }
  if (tall) horseHeads(B, w, d, H, rg.Y, wallC);
  else { const gm = gal && r() < 0.5 ? 'beam' : 'lime'; for (const s of [-1, 1]) gable(B, gm, gm == 'beam' ? tim : wallC, rg.Y, s * w / 2, d / 2, H); }
  // kitchen chimney on the back slope
  if (o.chim) { const cx = -mir * (w / 2 - 1.1), cz = -d * 0.2, yb = H + rg.Y(cx, cz) - 0.2, ch = 1.25; B.box('lime', 0.55, ch + 0.2, 0.55, cx, yb + (ch + 0.2) / 2, cz, { c: wallC }); B.box('roof', 0.8, 0.08, 0.8, cx, yb + ch + 0.24, cz).box('roof', 0.3, 0.14, 0.82, cx, yb + ch + 0.34, cz); out.chim = new T.Vector3(cx, yb + ch + 0.5, cz).applyMatrix4(B.base); }
  // lean-to kitchen against one end
  if (o.annex) { const s = o.annex, aw = 2.1, ad = d * 0.72, ah = 2.7, ax = s * (w / 2 + aw / 2), az = -d / 2 + ad / 2;
    B.box('slab', aw + 0.12, 0.6, ad + 0.12, ax, Y0 - 0.3, az, { c: stC }); B.box('lime', aw, ah - Y0, ad, ax, (ah + Y0) / 2, az, { c: wallC });
    B.box('roof', aw + 0.55, 0.09, ad + 0.6, ax + s * 0.12, ah + 0.36, az, { rz: -s * 0.3 }).box('beam', aw + 0.45, 0.06, ad + 0.5, ax + s * 0.12, ah + 0.28, az, { rz: -s * 0.3, c: timD });
    B.box('beam', 0.85, 1.8, 0.06, ax, Y0 + 0.9, az + ad / 2 + 0.03, { c: tim });
    if (!o.chim) { const cx = ax + s * 0.3, cz = az - ad * 0.25; B.box('lime', 0.5, 1.6, 0.5, cx, ah + 0.6, cz, { c: wallC }).box('roof', 0.72, 0.08, 0.72, cx, ah + 1.44, cz); out.chim = new T.Vector3(cx, ah + 1.6, cz).applyMatrix4(B.base); } }
  return out;
}

// ---------- terraces
// dry-stone facing on one side of a platform: courses of bevelled stones from the ground up to the coping, laid only where the side stands proud of the slope
function rubble(B, r, ex, ez, ry, len, gl, top = null) { // top(a): the wall's top along the side when it is not level (a stair's flank)
  const ax = cos(ry), az = -sin(ry), nx = sin(ry), nz = cos(ry), n = max(2, Math.ceil(len / 0.5)), g = []; let lo = 0;
  for (let i = 0; i <= n; i++) { const a = -len / 2 + len * i / n; g.push(gl(ex + ax * a + nx * 0.25, ez + az * a + nz * 0.25)); lo = min(lo, g[i]); }
  if (lo > -0.1) return;
  const gAt = a => { const u = (a + len / 2) / len * n, i = min(n - 1, max(0, floor(u))); return lerp(g[i], g[i + 1], u - i); };
  B.push(ex, 0, ez, ry);
  if (!top) for (let a = -len / 2; a < len / 2 - 0.05;) { const l = min(len / 2 - a, 0.55 + r() * 0.5), am = a + l / 2; if (gAt(am) < -0.08) B.add('slab', stoneG(l - 0.03, 0.16, 0.5, 0.04), am, -0.02, -0.17, { c: vary(C('slab', K.cope), r, 0.06), ry: (r() - 0.5) * 0.04 }); a += l; }
  let y = top ? top(-len / 2) : -0.1; if (top) y = max(y, top(len / 2));
  for (let row = 0; y > lo - 0.05 && row < 16; row++) {
    const ch = 0.26 + r() * 0.2, yc = y - ch / 2;
    for (let a = -len / 2 - r() * 0.3; a < len / 2;) { const l = 0.36 + r() * 0.62, a0 = max(a, -len / 2), a1 = min(a + l, len / 2), am = (a0 + a1) / 2; a += l;
      if (a1 - a0 < 0.15 || y < gAt(am) + 0.03 || (top && y > top(am) + 0.04)) continue;
      const mossy = r() < 0.08 + 0.35 * max(0, 1 - (y - gAt(am)) / 0.8), hz = ch / 2 * (0.85 + r() * 0.35);
      B.add('slab', flag(r, (a1 - a0) / 2 + 0.03, hz + 0.02, 0.3, 5 + floor(r() * 3), 0.8), am, yc + (r() - 0.5) * 0.06, -0.13 + r() * 0.05, { rx: PI / 2, c: vary(C('slab', mossy ? K.moss : pick(r, K.stone)), r, 0.08) });
    }
    y -= ch;
  }
  // the foot of the wall: grass tufts, and a shrub where it stands tall
  for (let a = -len / 2 + r(); a < len / 2; a += 0.7 + r() * 1.4) { const g0 = gAt(a); if (g0 > -0.15) continue;
    if (!STY1) B.add('cloth', tuftG(r, 0.35 + r() * 0.3), a, g0 - 0.03, 0.12 + r() * 0.25, { c: vary(C('cloth', '#5f8f34'), r, 0.15) }); // (sty 1: the woods' grass grows there)
    if (g0 < -0.6 && r() < 0.35) { plant(B, r() < 0.45 ? 'bloom' : 'shrub', a, g0 - 0.05, 0.6, r() * TAU, 0.45 + r() * 0.2); /* some in flower by the houses */ if (r() < 0.4) { const fc = C('paint', pick(r, K.flower)); for (let q = 0; q < 4; q++) B.add('paint', blob(0.05, 1, 1, 1, 0), a + (r() - 0.5) * 0.5, g0 + 0.35 + r() * 0.15, 0.45 + (r() - 0.5) * 0.4, { c: fc }); } } }
  B.pop();
}
// a level platform held up by dry-stone walls; returns the ground height under a platform-local point, relative to its top
function terrace(B, r, t, z, hp, yaw, W, D, o = {}) {
  const ca = cos(yaw), sa = sin(yaw), gl = (lx, lz) => terrain(t + (lx * ca + lz * sa) / R, z - lx * sa + lz * ca) - hp;
  let gmin = 0; for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) gmin = min(gmin, gl((i / 6 - 0.5) * W, (j / 6 - 0.5) * D));
  B.at(frame(t, z, hp, yaw));
  const yb = gmin - 0.35, yt = -0.06;
  B.box('slab', W - 0.1, yt - yb, D - 0.1, 0, (yt + yb) / 2, 0, { c: C('slab', K.mortar) });
  B.box(o.soil ? 'cloth' : 'slab', W - 0.08, 0.1, D - 0.08, 0, o.soil ? -0.09 : -0.05, 0, { c: o.soil ? C('cloth', K.soil) : vary(C('slab', K.yard), r, 0.05), tile: 3 });
  if (!o.soil) for (const [ex, ez, ax, az, len] of [[0, -D / 2 + 0.3, 1, 0, W], [-W / 2 + 0.3, 0, 0, 1, D], [W / 2 - 0.3, 0, 0, 1, D]]) for (let a = -len / 2 + 0.4; a < len / 2 - 0.4; a += 0.5 + r() * 1.2) if (!STY1) B.add('cloth', tuftG(r, 0.25 + r() * 0.25), ex + ax * a, 0, ez + az * a, { c: vary(C('cloth', '#6a9a3c'), r, 0.15) });
  for (const [ex, ez, ry, len] of [[0, D / 2, 0, W], [0, -D / 2, PI, W], [W / 2, 0, PI / 2, D], [-W / 2, 0, -PI / 2, D]]) rubble(B, r, ex, ez, ry, len, gl);
  return gl;
}
// stone steps down from a yard edge (+z) to the ground: straight out for a small drop, otherwise a flight along the terrace wall
function stairs(B, r, W, zF, x0, gl) {
  const df = -gl(x0, zF + 0.6); if (df < 0.22) return null;
  const sc = C('slab', '#8a857b');
  const flight = (n, at) => { for (let k = 0; k < n; k++) { const [x, z, sw, sd] = at(k), top = -(k + 1) * df / (n + 1), bot = gl(x, z) - 0.3; // a dark rubble riser block under each lighter stone tread
    if (top - 0.12 > bot) B.box('slab', sw - 0.04, top - 0.12 - bot, sd - 0.04, x, (top - 0.12 + bot) / 2, z, { c: C('slab', K.mortar) });
    B.add('slab', stoneG(sw + 0.04, 0.13, sd + 0.04, 0.03), x, top - 0.065, z, { c: vary(sc, r, 0.06) }); } };
  const n = Math.ceil(df / 0.19);
  if (df < 0.8) { flight(n, k => [x0, zF + 0.17 + k * 0.32, 1.5, 0.34]); return { x: x0, z: zF + n * 0.16, hw: 0.8, hd: n * 0.16 + 0.1 }; }
  const run = n * 0.3; let dir = x0 > 0 ? -1 : 1, xt = x0 + dir * 0.8;
  if (abs(xt + dir * run) > W / 2 - 0.2) { dir = -dir; xt = x0 + dir * 0.8; }
  if (abs(xt + dir * run) > W / 2 + 1.5) { flight(n, k => [x0, zF + 0.17 + k * 0.32, 1.4, 0.34]); return { x: x0, z: zF + n * 0.16, hw: 0.75, hd: n * 0.16 + 0.1 }; }
  flight(n, k => [xt + dir * (k + 0.5) * 0.3, zF + 0.58, 0.32, 1.1]);
  rubble(B, r, xt + dir * run / 2, zF + 1.1, 0, run, gl, a => -(min(n - 1, floor(abs(xt + dir * run / 2 + a - xt) / 0.3)) + 1) * df / (n + 1) - 0.12); // the flank of the flight is laid in rubble like the terrace
  return { x: xt + dir * run / 2, z: zF + 0.58, hw: run / 2 + 0.1, hd: 0.6 };
}

// ---------- props
const JAR = [[0, 0], [0.19, 0], [0.27, 0.08], [0.33, 0.28], [0.32, 0.46], [0.24, 0.62], [0.19, 0.67], [0.21, 0.7], [0.19, 0.72], [0, 0.72]];
const POT = [[0, 0], [0.12, 0], [0.16, 0.2], [0.19, 0.22], [0.19, 0.26], [0, 0.26]];
const BASK = [[0, 0], [0.16, 0], [0.22, 0.2], [0.25, 0.32], [0.23, 0.32], [0.2, 0.2], [0, 0.03]];
const STACK = [[0, 0], [0.85, 0], [1.0, 0.5], [1.0, 1.2], [0.85, 1.7], [0.5, 2.15], [0.18, 2.45], [0, 2.55]];
function jar(B, r, x, y, z, s) {
  B.add('paint', lathe(JAR.map(p => [p[0] * s, p[1] * s]), 9), x, y, z, { c: vary(C('paint', pick(r, K.jar)), r, 0.1), ry: r() * TAU });
  if (r() < 0.45) B.cyl('beam', 0.24 * s, 0.24 * s, 0.04, x, y + 0.73 * s, z, { seg: 9, c: C('beam', '#7a5a3c') });
}
function pot(B, r, x, y, z, s) {
  B.add('paint', lathe(POT.map(p => [p[0] * s, p[1] * s]), 7), x, y, z, { c: vary(C('paint', pick(r, K.pot)), r, 0.08) });
  const k = r(), lc = vary(C('cloth', pick(r, K.leaf)), r, 0.1);
  if (STY1) { plant(B, k < 0.5 ? 'shrub' : 'bloom', x, y + 0.32 * s, z, r() * TAU, 0.2 * s); return; } // (a little shrub of the woods' kind in each pot: no balls of green)
  if (k < 0.4) B.add('cloth', blob(0.24 * s, 1, 0.8, 1), x, y + 0.42 * s, z, { c: lc });
  else if (k < 0.75) { B.add('cloth', blob(0.2 * s, 1, 0.8, 1), x, y + 0.38 * s, z, { c: lc }); const fc = C('paint', pick(r, K.flower)); for (let q = 0; q < 5; q++) { const a = r() * TAU; B.add('paint', blob(0.055 * s, 1, 1, 1, 0), x + cos(a) * 0.15 * s, y + (0.45 + r() * 0.1) * s, z + sin(a) * 0.15 * s, { c: fc }); } }
  else for (let q = 0; q < 3; q++) { const a = q / 3 * TAU; B.add('cloth', blob(0.15 * s, 1, 1.1, 1), x + cos(a) * 0.09 * s, y + (0.42 + 0.06 * q) * s, z + sin(a) * 0.09 * s, { c: vary(lc, r, 0.08) }); }
}
function basket(B, r, x, y, z, s) {
  B.add('paint', lathe(BASK.map(p => [p[0] * s, p[1] * s]), 8), x, y, z, { c: vary(C('paint', K.bam), r, 0.1) });
  if (r() < 0.6) { const c = C('paint', pick(r, ['#e8782a', '#8fbf5a', '#d9c9a0', '#c0281c'])); for (let q = 0; q < 4; q++) B.add('paint', blob(0.08 * s, 1, 1, 1, 0), x + (r() - 0.5) * 0.18 * s, y + 0.28 * s, z + (r() - 0.5) * 0.18 * s, { c }); }
}
function bench(B, x, y, z, ry, len = 1.4) {
  B.push(x, y, z, ry); const c = C('beam', '#7a5638');
  B.box('beam', len, 0.07, 0.34, 0, 0.45, 0, { c }); for (const s of [-1, 1]) B.box('beam', 0.07, 0.42, 0.3, s * (len / 2 - 0.15), 0.21, 0, { c });
  B.pop();
}
function firewood(B, r, x, y, z, len, h, dep, ry) { // cut ends face +z
  B.push(x, y, z, ry);
  // a stack of real split logs, each its own bark and its pale cut end (a box with circles painted on read as a printed sticker)
  B.box('beam', len - 0.1, h - 0.12, dep * 0.6, 0, h / 2, -dep * 0.15, { c: [0.12, 0.09, 0.07] }); // the dark gaps between the logs
  const n = max(2, Math.round(len / 0.19)), m = max(2, Math.round(h / 0.17));
  for (let j = 0; j < m; j++) for (let i = 0; i < n - (j % 2); i++) { const rr = 0.07 + r() * 0.025, px = -len / 2 + (i + 0.5 + (j % 2) * 0.5) * len / n, py = (j + 0.5) * h / m, pz = (r() - 0.5) * 0.06;
    B.cyl('beam', rr, rr, dep, px, py, pz, { seg: 7, rx: PI / 2, open: true, c: vary(C('beam', K.log), r, 0.12) }); B.add('paint', new T.CircleGeometry(rr * 0.97, 7), px, py, pz + dep / 2 + 0.002, { c: vary(C('paint', pick(r, K.logE)), r, 0.08), rz: r() }); }
  B.box('wood', len + 0.3, 0.04, dep + 0.3, 0, h + 0.08, 0.05, { c: C('wood', '#6b5440'), rx: 0.12 });
  B.pop();
}
function laundry(B, r, x, y, z, len, ry) {
  B.push(x, y, z, ry); const bc = C('paint', K.bam);
  for (const s of [-1, 1]) B.cyl('paint', 0.035, 0.04, 2.15, s * len / 2, 1.07, 0, { seg: 5, c: bc });
  B.cyl('paint', 0.025, 0.025, len + 0.3, 0, 2.08, 0, { seg: 5, rz: PI / 2, c: bc });
  for (let u = -len / 2 + 0.2; u < len / 2 - 0.4;) { const cw = 0.35 + r() * 0.45, chh = 0.45 + r() * 0.5; if (u + cw > len / 2 - 0.1) break; B.box('cloth', cw, chh, 0.02, u + cw / 2, 2.06 - chh / 2, 0, { c: C('cloth', pick(r, K.cloth)), rz: (r() - 0.5) * 0.05, ry: (r() - 0.5) * 0.2 }); u += cw + 0.08 + r() * 0.25; }
  B.pop();
}
function rack(B, r, x, y, z, ry) { // trestle with round bamboo trays of chillies, grain or beans set out to dry
  B.push(x, y, z, ry); const bc = C('paint', K.bam);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.cyl('paint', 0.025, 0.03, 0.9, sx * 0.85, 0.45, sz * 0.38, { seg: 4, c: bc });
  for (const sz of [-1, 1]) B.cyl('paint', 0.025, 0.025, 1.9, 0, 0.86, sz * 0.38, { seg: 4, rz: PI / 2, c: bc });
  for (const xx of [-0.45, 0.45]) { B.cyl('paint', 0.44, 0.4, 0.07, xx, 0.92, 0, { seg: 10, c: C('paint', '#b39a62') }); B.cyl('paint', 0.38, 0.38, 0.03, xx, 0.96, 0, { seg: 10, c: C('paint', pick(r, ['#b8281c', '#c8941e', '#8a5a2a', '#d8c27a', '#b8281c'])) }); }
  B.pop();
}
function coop(B, r, x, y, z, ry) {
  B.push(x, y, z, ry); const wc = C('beam', '#7d5a3c'), dk = C('beam', '#4a3424');
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box('beam', 0.07, 0.35, 0.07, sx * 0.6, 0.17, sz * 0.36, { c: dk });
  B.box('beam', 1.3, 0.75, 0.8, 0, 0.72, 0, { c: wc }).box('winDark', 0.9, 0.45, 0.02, -0.1, 0.72, 0.41);
  for (let k = 0; k < 6; k++) B.box('beam', 0.03, 0.5, 0.03, -0.52 + k * 0.17, 0.72, 0.43, { c: dk });
  for (const s of [-1, 1]) B.box('roof', 1.55, 0.06, 0.62, 0, 1.22, s * 0.25, { rx: s * 0.42 });
  B.box('roof', 1.6, 0.1, 0.12, 0, 1.36, 0).box('beam', 0.28, 0.03, 0.62, 0.42, 0.26, 0.66, { rx: 0.55, c: wc });
  B.pop();
}
function bed(B, r, x, y, z, bw, bd, ry, kind0) { // a vegetable bed: ridged rows of cabbage, greens or beans on a trellis
  B.push(x, y, z, ry);
  B.box('cloth', bw, 0.2, bd, 0, 0.02, 0, { c: vary(C('cloth', K.soil), r, 0.05) });
  const nr = max(1, floor(bd / 0.62)), kind = kind0 ?? floor(r() * 3), bc = C('paint', STY1 ? '#8a7a58' : K.bam);
  for (let j = 0; j < nr; j++) { const zz = -bd / 2 + (j + 0.5) * bd / nr, k = (kind + (j > nr / 2 ? 1 : 0)) % 3;
    B.box('cloth', bw - 0.1, 0.07, 0.3, 0, 0.14, zz, { c: C('cloth', '#57392a') });
    for (let xx = -bw / 2 + 0.25, i = 0; xx < bw / 2 - 0.15; xx += 0.42, i++) {
      if (k == 0) { B.add('cloth', blob(0.21, 1, 0.62, 1), xx, 0.22, zz, { c: vary(C('cloth', pick(r, K.cab)), r, 0.1), ry: r() * 3 }); B.add('cloth', blob(0.11, 1, 0.9, 1, 0), xx, 0.29, zz, { c: C('cloth', '#c9dc8e') }); }
      else if (k == 1) { for (let q = 0; q < 3; q++) B.add('cloth', new T.ConeGeometry(0.05, 0.34, 4), xx + (q - 1) * 0.08, 0.32, zz + (r() - 0.5) * 0.1, { c: C('cloth', pick(r, K.leaf)), rx: (r() - 0.5) * 0.5, rz: (r() - 0.5) * 0.5 }); }
      else if (i % 2 == 0) { for (const s of [-1, 1]) B.box('paint', 0.025, 1.7, 0.025, xx, 0.95, zz + s * 0.2, { rx: -s * 0.22, c: bc }); if (STY1) plant(B, 'shrub', xx, 0.18, zz, r() * TAU, 0.17 + 0.06 * r()); /* (sty 1: a low matte clump of bean leaves at the foot of the canes, the canes themselves bare above: no green discs or balls strung on them) */ for (let q = 0; q < 7; q++) { if (STY1) continue; /* (sty 1: soft clumps of bean leaves, not cut-out leaf cards that speckle the wall behind) */ else B.add('ivy', new T.PlaneGeometry(0.45, 0.4), xx + (r() - 0.5) * 0.25, 0.35 + q * 0.19, zz + (r() - 0.5) * 0.3, { c: vary([0.55, 0.8, 0.4], r, 0.1), ry: r() * 3, rx: (r() - 0.5) * 0.6 }); } }
    } }
  B.pop();
}
function fence(B, r, x0, z0, x1, z1, y = 0) { // bamboo fence: posts, two rails and crossed braces
  const L = hypot(x1 - x0, z1 - z0); if (L < 0.5) return;
  const n = max(1, Math.round(L / (STY1 ? 1.4 : 0.9))), bl = L / n, bc = C('paint', STY1 ? '#7d6c50' : K.bam), /* (sty 1: weathered grey-brown bamboo, posts and rails only: no bright yellow tubes crossed in X) */ da = Math.atan2(0.6, bl), dl = hypot(bl, 0.6);
  B.push(x0, y, z0, Math.atan2(x1 - x0, z1 - z0));
  for (let k = 0; k <= n; k++) B.cyl('paint', STY1 ? 0.045 : 0.03, STY1 ? 0.05 : 0.035, 1.05, 0, 0.5, k * bl, { seg: STY1 ? 6 : 4, c: vary(bc, r, 0.1) });
  for (const yy of [0.3, 0.88]) B.cyl('paint', STY1 ? 0.03 : 0.02, STY1 ? 0.03 : 0.02, L, 0, yy, L / 2, { seg: STY1 ? 5 : 4, rx: PI / 2, c: bc });
  if (!LOW && !STY1) for (let k = 0; k < n; k++) for (const s of [-1, 1]) B.cyl('paint', 0.012, 0.012, dl, 0, 0.59, (k + 0.5) * bl, { seg: 3, rx: PI / 2 - s * da, c: bc });
  B.pop();
}
// a tree the woods draw (see TREESPOTS): the village only says where, which kind, how big
function plant(B, form, x, y, z, ry, s) { B.push(x, y, z, ry); TREESPOTS.push({ form, m: B.base.clone().multiply(new T.Matrix4().makeScale(s, s, s)) }); B.pop(); }
function fruitTree(B, r, x, y, z, s, fruit) {
  plant(B, 'round', x, y, z, r() * TAU, 0.4 * s); return; // (drawn as one of the woods' round trees, in the same painted clumps)
  const bk = C('beam', '#5e4634'), cs = [];
  B.push(x, y, z, r() * TAU);
  B.cyl('beam', 0.08 * s, 0.14 * s, 1.6 * s, 0, 0.75 * s, 0, { seg: 6, c: bk });
  for (let k = 0; k < 2; k++) { const a = k * PI + r(); B.push(0, 1.3 * s, 0, -a); B.cyl('beam', 0.05 * s, 0.08 * s, 0.9 * s, sin(0.7) * 0.45 * s, cos(0.7) * 0.45 * s, 0, { seg: 5, rz: -0.7, c: bk }); B.pop(); }
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + r(), dd = k ? 0.6 * s : 0, cx = cos(a) * dd, cz = sin(a) * dd, cy = (1.95 + (k ? 0 : 0.55) + r() * 0.3) * s, rad = (0.6 + r() * 0.25) * s;
    B.add('cloth', blob(rad, 1, 0.85, 1), cx, cy, cz, { c: vary(C('cloth', pick(r, K.leaf)), r, 0.1) }); cs.push([cx, cy, cz, rad]); }
  if (fruit) { const fc = C('paint', fruit); for (let k = 0; k < 16; k++) { const [cx, cy, cz, rad] = pick(r, cs), a = r() * TAU, b = r() * 1.1 - 0.4; B.add('paint', blob(0.075 * s, 1, 0.9, 1, 0), cx + cos(a) * cos(b) * rad, cy + sin(b) * rad * 0.85, cz + sin(a) * cos(b) * rad, { c: fc }); } }
  B.pop();
}
const BAMBOO = [];
function bamboo(B, r, n) { // the same low-poly clumps as the groves, a few variants shared by every village
  if (!BAMBOO.length) for (let k = 0; k < 3; k++) BAMBOO.push(lpBamboo(70 + k, 4 + k * 2, false, 0.58)); // a courtyard clump: shorter, leafy lower down
  const k = floor(r() * 3), ry = r() * TAU; B.add('paint', BAMBOO[k].clone(), 0, -0.1, 0, { ry }); if (BAMBOO[k].userData.leaves) B.add('bamleaf', BAMBOO[k].userData.leaves.clone(), 0, -0.1, 0, { ry }); if (BAMBOO[k].userData.body) { const bg = BAMBOO[k].userData.body.clone(), M_ = new T.Matrix4().compose(new T.Vector3(0, -0.1, 0), new T.Quaternion().setFromEuler(new T.Euler(0, ry, 0, 'YXZ')), new T.Vector3(1, 1, 1)).premultiply(B.base), ce = bg.attributes.cen, v_ = new T.Vector3(); for (let i = 0; i < ce.count; i++) { v_.set(ce.getX(i), ce.getY(i), ce.getZ(i)).applyMatrix4(M_); ce.setXYZ(i, v_.x, v_.y, v_.z); } B.add('bamcard', bg, 0, -0.1, 0, { ry }); } /* (the tufts' centres moved with them: the soft canopy's shading reads them) */
  // the clump grows from a raised bed of dark earth kept in by a ring of rough stones, not out of the paving
  { const soil = new T.CylinderGeometry(1.55, 1.7, 0.3, 14); B.add('paint', soil, 0, 0.0, 0, { c: [0.2, 0.15, 0.1] });
    for (let q = 0; q < 13; q++) { const a = q / 13 * TAU + r() * 0.2; B.push(cos(a) * 1.72, 0.05, sin(a) * 1.72, -a); B.add('slab', slabG(0.32 + r() * 0.1, 0.26 + r() * 0.08, 0.5 + r() * 0.12, 0.05), 0, 0, 0, { c: vary(C('slab', pick(r, K.flag)), r, 0.08) }); B.pop(); } }
}
function oldTree(B, r) { // the village tree: a broad camphor with a red ribbon round its trunk and a ring of stone seats
  const red = C('paint', K.red); plant(B, 'old', 0, -0.1, 0, r() * TAU, 0.8); /* the tree itself is one of the woods' old trees */
  B.cyl('paint', 0.62, 0.66, 0.16, 0, 1.5, 0, { seg: 9, c: red }); for (const q of [-0.12, 0.12]) B.box('paint', 0.07, 0.6, 0.02, 0.66, 1.2, q, { c: red, rz: 0.1 });
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; B.push(cos(a) * 2.5, 0, sin(a) * 2.5, -a - PI / 2); B.box('slab', 1.6, 0.45, 0.4, 0, 0.2, 0, { c: vary(C('slab', '#87827a'), r, 0.05), tile: 2.6 }); B.pop(); }
  return;
  const bk = C('beam', '#5b4636'), cs = [];
  B.cyl('beam', 0.36, 0.62, 3.4, 0, 1.6, 0, { seg: 7, c: bk });
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + r(); B.push(cos(a) * 0.5, 0.12, sin(a) * 0.5, -a); B.box('beam', 0.9, 0.35, 0.3, 0.2, 0, 0, { c: bk, rz: -0.45 }); B.pop(); }
  for (let k = 0; k < 3; k++) { const a = k / 3 * TAU + r() * 0.8, L = 2.6 + r(); B.push(0, 3.0, 0, -a); B.cyl('beam', 0.14, 0.26, L, sin(0.8) * L / 2, cos(0.8) * L / 2, 0, { seg: 6, rz: -0.8, c: bk }); B.pop(); cs.push([cos(a) * sin(0.8) * L, 3.0 + cos(0.8) * L, sin(a) * sin(0.8) * L]); }
  for (const [x, y, z] of cs) for (let q = 0; q < 3; q++) B.add('cloth', blob(1.5 + r() * 0.7, 1, 0.75, 1), x + (r() - 0.5) * 1.6, y + 0.6 + r() * 0.8, z + (r() - 0.5) * 1.6, { c: vary(C('cloth', pick(r, ['#4a7a34', '#557f38', '#3f6c30'])), r, 0.08) });
  B.add('cloth', blob(2.3, 1, 0.7, 1), 0, 6.6, 0, { c: C('cloth', '#4f7d36') });
  B.cyl('paint', 0.47, 0.51, 0.16, 0, 1.5, 0, { seg: 7, c: red }); for (const q of [-0.12, 0.12]) B.box('paint', 0.07, 0.6, 0.02, 0.5, 1.2, q, { c: red, rz: 0.1 });
  for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; B.push(cos(a) * 1.75, 0, sin(a) * 1.75, -a - PI / 2); B.box('slab', 1.38, 0.45, 0.4, 0, 0.2, 0, { c: vary(C('slab', '#87827a'), r, 0.05), tile: 2.6 }); B.pop(); }
}
function well(B, r) {
  for (let k = 0; k < 14; k++) for (let c = 0; c < 2; c++) { const a = (k + c * 0.5) / 14 * TAU; B.push(cos(a) * 0.62, 0.15 + c * 0.32, sin(a) * 0.62, PI / 2 - a); B.add('slab', stoneG(0.3, 0.3, 0.3, 0.04), 0, 0, 0, { c: vary(C('slab', pick(r, K.stone)), r, 0.08) }); B.pop(); }
  for (let k = 0; k < 14; k++) { const a = k / 14 * TAU; B.push(cos(a) * 0.62, 0.72, sin(a) * 0.62, -a - PI / 2); B.box('slab', 0.3, 0.12, 0.38, 0, 0, 0, { c: C('slab', '#8f8a80') }); B.pop(); }
  B.cyl('winDark', 0.48, 0.48, 0.02, 0, 0.42, 0, { seg: 10 });
  const wc = C('beam', '#6a4a32');
  for (const sx of [-1, 1]) B.box('beam', 0.12, 1.95, 0.12, sx * 0.85, 0.95, 0, { rz: sx * 0.07, c: wc });
  B.cyl('beam', 0.08, 0.08, 1.9, 0, 1.75, 0, { seg: 7, rz: PI / 2, c: wc }).cyl('paint', 0.11, 0.11, 0.35, 0, 1.75, 0, { seg: 7, rz: PI / 2, c: C('paint', '#c9b38a') });
  B.box('beam', 0.05, 0.4, 0.05, 1.02, 1.6, 0, { c: wc }).box('beam', 0.25, 0.05, 0.05, 1.12, 1.42, 0, { c: wc });
  B.box('paint', 0.015, 0.55, 0.015, 0, 1.45, 0.1, { c: C('paint', '#c9b38a') });
  B.add('beam', lathe([[0, 0], [0.13, 0], [0.16, 0.24], [0.15, 0.24], [0.12, 0.03], [0, 0.03]], 8), 0, 0.92, 0.1, { c: C('beam', '#7a5a3c') });
  for (let k = 0; k < 9; k++) { const a = k / 9 * TAU + r() * 0.2, d = 1.25 + r() * 0.15; B.add('slab', flag(r, 0.34, 0.3, 0.08), cos(a) * d, 0.0, sin(a) * d, { ry: -a, c: vary(C('slab', pick(r, K.flag)), r, 0.08) }); }
}
function shrine(B, r) { // a roadside shrine to the earth god: a whitewashed niche under a little tiled roof, incense and offerings
  const red = C('paint', K.red);
  B.box('slab', 1.5, 0.5, 1.2, 0, 0.25, 0, { c: C('slab', '#9d988e'), tile: 2.6 }).box('lime', 1.1, 1.0, 0.85, 0, 1.0, -0.05, { c: C('lime', '#efe9dc') });
  B.box('winDark', 0.6, 0.62, 0.05, 0, 0.98, 0.39).box('paint', 0.66, 0.12, 0.02, 0, 1.36, 0.4, { c: red });
  for (const s of [-1, 1]) B.box('paint', 0.1, 0.6, 0.02, s * 0.43, 0.98, 0.4, { c: red });
  B.add('paint', blob(0.12, 1, 1.3, 1, 0), 0, 0.82, 0.3, { c: C('paint', '#c9a34a') });
  B.cyl('metalDark', 0.12, 0.09, 0.14, 0, 0.57, 0.46, { seg: 8 }); for (let q = 0; q < 3; q++) B.box('paint', 0.012, 0.3, 0.012, (q - 1) * 0.04, 0.75, 0.46, { c: red, rz: (q - 1) * 0.12 });
  for (let q = 0; q < 3; q++) B.add('paint', blob(0.06, 1, 1, 1, 0), 0.3 + q * 0.07, 0.56, 0.42, { c: C('paint', '#e8782a') });
  B.push(0, 1.5, -0.05); const rg = roof(B, 1.1, 0.85, { rise: 0.32, ov: 0.3, ovx: 0.25, lift: 0.18, sag: 0.03 }); for (const s of [-1, 1]) gable(B, 'lime', C('lime', '#efe9dc'), rg.Y, s * 0.55, 0.425, 0); B.pop();
}
function strawStack(B, r, s) {
  B.cyl('beam', 0.04, 0.05, 3.3 * s, 0, 1.65 * s, 0, { seg: 5, c: C('beam', '#6a5038') });
  if (!STY1) { B.add('cloth', lathe(STACK.map(p => [p[0] * s * (0.9 + 0.2 * r()), p[1] * s]), 9), 0, 0, 0, { c: vary(C('cloth', K.straw), r, 0.08) }); B.add('cloth', lathe([[0, 0], [0.34 * s, 0], [0, 0.5 * s]], 7), 0, 2.38 * s, 0, { c: C('cloth', '#8a7a52') }); return; }
  // (sty 1) a rice-straw stack as it is built: tiers of sheaves round the pole, each tier's skirt hanging out over the one below and
  // ending in ragged straw, the lower tiers older and greyer; not a smooth beehive
  for (const [rb, y0, h, tn] of [[1, 0, 0.8, 0.86], [0.94, 0.55, 0.75, 0.9], [0.84, 1.08, 0.7, 0.95], [0.66, 1.56, 0.6, 1], [0.42, 1.98, 0.5, 1.04]]) {
    const g = new T.CylinderGeometry(rb * 0.7 * s, rb * (1.05 + 0.06 * r()) * s, h * s, 16, 1, true).toNonIndexed(), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) if (p.getY(i) < 0) { const a = Math.atan2(p.getZ(i), p.getX(i)), k = 1 + 0.07 * Math.sin(a * 7 + y0 * 9) + 0.04 * Math.sin(a * 13 + y0 * 3); p.setXYZ(i, p.getX(i) * k, p.getY(i) - (0.04 + 0.05 * (0.5 + 0.5 * Math.sin(a * 11 + y0 * 5))) * s, p.getZ(i) * k); } // the straw ends, ragged
    g.computeVertexNormals(); B.add('cloth', g, 0, (y0 + h / 2) * s, 0, { c: vary(C('cloth', '#a48b55', tn), r, 0.05) }); }
  B.add('cloth', lathe([[0, 0], [0.3 * s, 0], [0, 0.42 * s]], 9), 0, 2.4 * s, 0, { c: C('cloth', '#7d6a42') });
}
function cart(B, r) { // a two-wheeled handcart
  const wc = C('beam', '#8a6a4a'), dk = C('beam', '#4a3424');
  B.box('beam', 1.0, 0.06, 1.8, 0, 0.62, 0, { c: wc }); for (const s of [-1, 1]) B.box('beam', 0.05, 0.24, 1.8, s * 0.5, 0.76, 0, { c: wc }); B.box('beam', 1.0, 0.24, 0.05, 0, 0.76, -0.9, { c: wc });
  for (const s of [-1, 1]) { B.cyl('beam', 0.36, 0.36, 0.07, s * 0.58, 0.36, 0.1, { seg: 12, rz: PI / 2, c: dk }); B.cyl('beam', 0.1, 0.1, 0.12, s * 0.58, 0.36, 0.1, { seg: 6, rz: PI / 2, c: wc }); B.box('beam', 0.06, 0.06, 1.5, s * 0.38, 0.45, 1.55, { rx: -0.22, c: dk }); }
  if (r() < 0.6) for (let q = 0; q < 3; q++) B.add('cloth', blob(0.28, 1.1, 0.7, 1.4), (q - 1) * 0.3, 0.88, (r() - 0.5) * 0.6, { c: C('cloth', '#cbb894'), ry: r() * 3 });
  else for (let q = 0; q < 8; q++) B.cyl('beam', 0.07, 0.07, 1.6, -0.35 + (q % 4) * 0.23, 0.72 + floor(q / 4) * 0.13, 0, { seg: 6, rx: PI / 2, c: C('beam', K.log) });
}
function yardWall(B, r, x0, x1, z, gx, gw, wallC) { // a whitewashed yard wall with tile coping and a gateway under a small tiled roof
  for (const [a, b] of [[x0, gx - gw / 2], [gx + gw / 2, x1]]) { const len = b - a, xm = (a + b) / 2; if (len < 0.3) continue;
    B.box('slab', len + 0.04, 0.35, 0.36, xm, 0.17, z, { c: C('slab', K.base) }).box('lime', len, 1.3, 0.3, xm, 0.98, z, { c: wallC });
    B.box('roof', len + 0.1, 0.08, 0.62, xm, 1.66, z).box('roof', len + 0.1, 0.14, 0.18, xm, 1.75, z);
    if (len > 2.6 && r() < 0.6) { const wx = xm + (r() - 0.5) * (len - 1.6); B.push(wx, 0.7, z + 0.15); win(B, r, 0, 0, 0.7, 0.6, 0.3, { lit: 0, lc: C('beam', K.timD) }); B.pop(); } }
  for (const s of [-1, 1]) B.box('lime', 0.42, 2.1, 0.42, gx + s * (gw / 2 + 0.21), 1.05, z, { c: wallC });
  B.box('beam', gw + 0.3, 0.2, 0.4, gx, 2.05, z, { c: C('beam', K.timD) });
  for (const s of [-1, 1]) B.box('roof', gw + 1.3, 0.08, 0.62, gx, 2.3, z + s * 0.24, { rx: s * 0.45 });
  B.box('roof', gw + 1.35, 0.16, 0.18, gx, 2.46, z);
  for (const s of [-1, 1]) B.box('roof', 0.3, 0.12, 0.18, gx + s * (gw / 2 + 0.72), 2.56, z, { rz: s * 0.6 });
}

// ---------- a compound: terrace, house, and the yard dressed by rules
function compound(B, r, L, ctx) {
  const { W, D } = L, hw = L.house.w / 2, hd = L.house.d / 2, xh = -W / 2 + L.sl + hw, zh = -D / 2 + L.bm + hd, fzw = zh + hd, zF = D / 2;
  const gl = terrace(B, r, L.t, L.z, L.hp, L.yaw, W, D);
  B.push(xh, 0, zh); const h = house(B, r, { ...L.house, chim: L.chim }); if (STY1) B.box('slab', L.house.w + 0.3, 3, L.house.d + 0.3, 0, -1.56, 0, { c: C('slab', K.mortar) }); /* (a footing of stone under the whole house, down into the ground: where the yard's edge falls short of a wing, the wall stands on stone, never on air) */ B.pop();
  for (const p of h.lamps.slice(0, 1)) ctx.lamps.push({ p, t: Math.atan2(p.x, -p.y), w: 0.6 });
  if (h.chim && L.smoke) ctx.smokes.push({ p: h.chim, t: L.t });
  const dX = xh + h.dx, used = [];
  const free = (x, z, rad) => abs(x) < W / 2 - rad - 0.05 && abs(z) < D / 2 - rad - 0.05 && !(abs(x - xh) < hw + 0.15 + (L.house.annex && Math.sign(x - xh) == L.house.annex ? 2.1 : 0) && abs(z - zh) < hd + 0.15) && !used.some(q => hypot(q[0] - x, q[1] - z) < q[2] + rad) && !(abs(x - dX) < 0.85 + rad && z > fzw - 0.2);
  const take = (x, z, rad) => used.push([x, z, rad]);
  const room = s => s > 0 ? W / 2 - (xh + hw) - (L.house.annex == 1 ? 2.1 : 0) : xh - hw + W / 2 - (L.house.annex == -1 ? 2.1 : 0);
  // the way in: steps down to the ground in front, flagstones to the door, a yard wall with a gateway on some
  const st = stairs(B, r, W, zF, dX, gl);
  const sx = st ? st.x : dX;
  if (st) { const ca = cos(L.yaw), sa = sin(L.yaw); ctx.addRect(L.t + (st.x * ca + st.z * sa) / R, L.z - st.x * sa + st.z * ca, st.hw, st.hd, L.yaw); }
  if (!LOW) for (let k = 0, n = Math.ceil((zF - fzw - 0.9) / 0.62); k < n; k++) { const u = (k + 0.5) / n, x = lerp(dX, sx, u * u), z = lerp(fzw + 0.95, zF - 0.3, u); B.add('slab', flag(r, 0.32 + r() * 0.08, 0.27 + r() * 0.06, 0.08), x, 0.0, z, { ry: r() * 3, c: vary(C('slab', pick(r, K.flag)), r, 0.08) }); }
  for (let k = 0; k < 4; k++) take(lerp(dX, sx, k / 3), lerp(fzw + 0.9, zF - 0.3, k / 3), 0.7);
  const drop = -gl(dX, zF + 0.6), js = r() < 0.5 ? 1 : -1;
  if (L.wall) yardWall(B, r, -W / 2 + 0.2, W / 2 - 0.2, zF - 0.25, sx, 1.3, C('lime', pick(r, K.wall)));
  else if (drop < 0.45 && r() < 0.6) { fence(B, r, -W / 2 + 0.15, zF - 0.15, sx - 0.8, zF - 0.15); fence(B, r, sx + 0.8, zF - 0.15, W / 2 - 0.15, zF - 0.15); }
  else if (drop > 0.45) for (let x = -W / 2 + 0.5 + r(); x < W / 2 - 0.4; x += 1.4 + r() * 2.2) if (abs(x - sx) > 1.0) pot(B, r, x, 0.08, zF - 0.22, 0.85 + r() * 0.4);
  // by the door: a big water jar on one side, pots of flowers on the other, a bench against the wall
  if (r() < 0.85) { const x = dX + js * (h.dw / 2 + 1.0), z = fzw + 0.5; if (free(x, z, 0.4)) { jar(B, r, x, 0, z, 1.1 + r() * 0.35); take(x, z, 0.45); const x2 = x + js * 0.72; if (r() < 0.5 && free(x2, z, 0.32)) { jar(B, r, x2, 0, z - 0.05, 0.7 + r() * 0.2); take(x2, z, 0.35); } } }
  for (let k = 0, n = 1 + floor(r() * 3); k < n; k++) { const x = dX - js * (h.dw / 2 + 0.75 + k * 0.42), z = fzw + 0.32 + (k % 2) * 0.14; if (free(x, z, 0.2)) { pot(B, r, x, 0, z, 0.9 + r() * 0.5); take(x, z, 0.22); } }
  if (r() < 0.5) { const x = xh - js * (hw - 1.0), z = fzw + 0.32; if (free(x, z, 0.5)) { bench(B, x, 0, z, 0); take(x, z, 0.8); } }
  // firewood: along an end wall when there is room, else against the front wall at one end
  if (r() < 0.8) { const s = room(1) > room(-1) ? 1 : -1;
    if (room(s) > 0.9 && !(L.house.annex == s)) { const len = min(L.house.d - 1.2, 2.8); firewood(B, r, xh + s * (hw + 0.35), 0, zh - 0.2, len, 1.0 + r() * 0.4, 0.5, s * PI / 2); take(xh + s * (hw + 0.4), zh - 0.2, len / 2 + 0.2); }
    else { const x = xh - js * (hw - 0.95), z = fzw + 0.32; if (free(x, z, 0.6)) { firewood(B, r, x, 0, z, 1.4, 0.9, 0.45, 0); take(x, z, 0.75); } } }
  // the yard: laundry on a line, or trays set out to dry
  const yz = fzw + 0.95 + (zF - fzw - 0.95) * 0.5;
  if (zF - fzw > 2.3) {
    const s = -js, len = 2.2 + r() * 1.2, x = dX + s * (1.3 + len / 2);
    if (r() < 0.6 && free(x - len / 2, yz, 0.25) && free(x + len / 2, yz, 0.25) && free(x, yz, 0.25)) { laundry(B, r, x, 0, yz, len, 0); take(x - len / 2, yz, 0.4); take(x, yz, 0.5); take(x + len / 2, yz, 0.4); }
    else { const x2 = dX + s * 2.0; if (r() < 0.6 && free(x2, yz, 1.0)) { rack(B, r, x2, 0, yz, (r() - 0.5) * 0.4); take(x2, yz, 1.05); } }
  }
  // a side yard: a vegetable bed or a coop
  for (const s of [-1, 1]) { const m = room(s), x = xh + s * (hw + m / 2 + 0.05);
    if (m > 2.0 && r() < 0.65) { const bd = min(2 * hd - 0.4, 4.2); if (free(x, zh + 0.2, 0.2)) { bed(B, r, x, 0, zh + 0.2, m - 0.7, bd, 0); take(x, zh + 0.2, max(m - 0.7, bd) / 2); } }
    else if (m > 1.6 && r() < 0.45) { const z = zh - hd + 0.8; if (free(x, z, 0.7)) { coop(B, r, x, 0, z, s * PI / 2); take(x, z, 0.8); } } }
  // a fruit tree in the front corner with the most room
  if (r() < 0.5) { const s = room(1) > room(-1) ? 1 : -1, x = s * (W / 2 - 1.0), z = zF - 1.0; if (free(x, z, 0.8)) { fruitTree(B, r, x, 0, z, 0.9 + r() * 0.3, r() < 0.65 ? pick(r, K.fruit) : null); take(x, z, 0.9); } }
  // baskets and a broom by the walls
  for (let k = 0; k < 2; k++) { const x = xh + (r() - 0.5) * (2 * hw - 1), z = fzw + 0.32; if (r() < 0.5 && free(x, z, 0.28)) { basket(B, r, x, 0, z, 1 + r() * 0.4); take(x, z, 0.3); } }
  if (r() < 0.35) { const x = dX + js * (h.dw / 2 + 0.35); B.cyl('paint', 0.015, 0.015, 1.3, x, 0.75, fzw + 0.62, { seg: 4, rx: -0.25, c: C('paint', K.bam) }); B.add('paint', new T.ConeGeometry(0.13, 0.42, 5), x, 0.2, fzw + 0.78, { rx: -0.25, c: C('paint', '#b39a5a') }); }
  // corn and chillies hung under the eaves
  if (!LOW) for (const [x, y, z] of h.hang) if (r() < 0.55) (r() < 0.5 ? hangCorn : hangPepper)(B, r, xh + x, y, zh + z);
  if (h.rail && r() < 0.6) for (let k = 0, n = 1 + floor(r() * 2); k < n; k++) B.box('cloth', 0.7 + r() * 0.5, 0.55, 0.03, xh + (r() - 0.5) * (2 * hw - 1.4), h.rail.y - 0.25, zh + h.rail.z + 0.03, { c: C('cloth', pick(r, K.cloth)) }); // quilts airing over the gallery rail
  ctx.addRect(L.t, L.z, W / 2, D / 2, L.yaw);
  return h;
}
function hangPepper(B, r, x, y, z) {
  if (STY1) return; // (strings of chillies read as flying red darts)
  B.box('paint', 0.012, 0.95, 0.012, x, y - 0.47, z, { c: C('paint', '#7a6a50') });
  for (let k = 0; k < 11; k++) { const a = k * 2.4; B.add('paint', new T.ConeGeometry(0.032, 0.15, 4), x + cos(a) * 0.045, y - 0.18 - k * 0.07, z + sin(a) * 0.045, { c: C('paint', pick(r, K.pep)), rx: PI + sin(a) * 0.5, rz: -cos(a) * 0.5 }); }
}
function hangCorn(B, r, x, y, z) {
  B.box('paint', 0.015, 0.3, 0.015, x, y - 0.15, z, { c: C('paint', '#7a6a50') });
  for (let k = 0; k < 5; k++) { const a = k / 5 * TAU + r(); B.add('paint', blob(1, 0.055, 0.16, 0.055, 0), x + cos(a) * 0.075, y - 0.5 - r() * 0.12, z + sin(a) * 0.075, { c: vary(C('paint', K.corn), r, 0.08), rx: sin(a) * 0.3, rz: -cos(a) * 0.3 }); B.add('cloth', new T.ConeGeometry(0.045, 0.24, 4), x + cos(a) * 0.04, y - 0.3, z + sin(a) * 0.04, { c: C('cloth', '#d8c89a'), rx: sin(a) * 0.4, rz: -cos(a) * 0.4 }); }
}

// ---------- layout
// separating-axis test of two rectangles in the unrolled ring plane (u = arc length, z)
function overlap(a, b) {
  const ax = [[cos(a.yaw), -sin(a.yaw)], [sin(a.yaw), cos(a.yaw)], [cos(b.yaw), -sin(b.yaw)], [sin(b.yaw), cos(b.yaw)]], du = b.u - a.u, dz = b.z - a.z;
  const ext = (q, x, y) => q.hw * abs(cos(q.yaw) * x - sin(q.yaw) * y) + q.hd * abs(sin(q.yaw) * x + cos(q.yaw) * y);
  for (const [x, y] of ax) if (abs(du * x + dz * y) > ext(a, x, y) + ext(b, x, y)) return false;
  return true;
}
// can a W×D lot stand here: dry, clear of the river, the path, the walls, bridges and the big works; returns its platform height
export const WHY = { on: 0, v: '' }; const why = k => { if (WHY.on) { k = WHY.v + k; WHY[k] = (WHY[k] || 0) + 1; } return null; };
// back: depth from the back edge where the slope may stand above the platform (a house dug into the hill, up to bury metres)
function fits(t, z, yaw, W, D, o = {}) {
  const { maxDrop = 2.8, works = true, back = 0, bury = 1.3 } = o, ca = cos(yaw), sa = sin(yaw); let gmax = -1e9, gmin = 1e9, gall = -1e9;
  for (let i = 0; i <= 6; i++) for (let j = 0; j <= 6; j++) {
    const lx = (i / 6 - 0.5) * W, lz = (j / 6 - 0.5) * D, tt = t + (lx * ca + lz * sa) / R, zz = z - lx * sa + lz * ca;
    if (abs(zz) > HW - 5) return why('wall'); if (abs(zz - riverZ(tt)) < riverW(tt) + 2.5) return why('river'); if (abs(zz - pathZ(tt)) < 2.5) return why('path');
    const g = terrain(tt, zz); if (g < waterLevel(tt, zz) + 1.0) return why('wet');
    if (lz > -D / 2 + back - 0.01) gmax = max(gmax, g); gall = max(gall, g); gmin = min(gmin, g);
  }
  const ext = max(W, D) / 2;
  for (const b of bridges) { const rz = riverZ(b.t), bw = riverW(b.t); if (abs(wrap(t - b.t)) * R < 6 + ext && z > rz - bw - 11 - ext && z < rz + bw + 11 + ext) return why('bridge'); }
  if (works) for (const tq of [TP, TD]) if (abs(wrap(t - tq)) * R < 22 + ext) return why('works');
  for (const q of sites) if (q.k == 's' && hypot(wrap(t - q.t) * R, z - q.z) < q.r + 7 + ext) return why('spoke');
  const hp = gmax + 0.12; if (hp - gmin > maxDrop) return why('steep'); if (gall - hp > bury) return why('bury');
  return { hp, drop: hp - gmin };
}
const TYPES = { hui: [6.6, 2.4, 6.0, 1.4], gal: [7.0, 2.6, 6.2, 0.9], cot: [5.6, 2.2, 4.8, 1.0] };

export function buildVillages(scene, mats, ctx) {
  const stats = [];
  sites.filter(s => s.k == 'v').forEach((s, vi) => {
    const B = new Builder(), rp = rng(1000 + vi * 77), r = rng(5000 + vi * 31), occ = [], L = s.r * 1.85; WHY.v = s.t + ':';
    const at = (u, side, f) => { const t0 = s.t + u / R, sl = (pathZ(t0 + 0.5 / R) - pathZ(t0 - 0.5 / R)), n = hypot(1, sl); return { t: t0 - side * sl * f / n / R, z: pathZ(t0) + side * f / n, yaw: (side > 0 ? PI : 0) - Math.atan(sl) }; };
    const reserve = (c, hw, hd) => occ.push({ u: wrap(c.t - s.t) * R, z: c.z, hw, hd, yaw: c.yaw });
    const clear = (c, hw, hd) => !occ.some(o => overlap(o, { u: wrap(c.t - s.t) * R, z: c.z, hw, hd, yaw: c.yaw }));
    const flatAt = (c, rad) => { let a = 1e9, b = -1e9; for (let k = 0; k < 9; k++) { const q = k / 8 * TAU, tt = c.t + (k ? cos(q) * rad / R : 0), zz = c.z + (k ? sin(q) * rad : 0), g = terrain(tt, zz); if (g < waterLevel(tt, zz) + 0.8 || abs(zz) > HW - 4 || abs(zz - riverZ(tt)) < riverW(tt) + 3) return null; a = min(a, g); b = max(b, g); } return b - a < 0.7 ? a : null; };
    // the heart of the village: an old tree with stone seats, a well, two lamps; a shrine where the path comes in
    { const sides = rp() < 0.5 ? [1, -1] : [-1, 1]; let used = 0;
      for (const side of sides) { const c = at(-4 - rp() * 2, side, 5.0), g = flatAt(c, 2.4); if (g != null && clear(c, 2.6, 2.6)) { B.at(frame(c.t, c.z, g - 0.05, rp() * TAU)); oldTree(B, r); reserve(c, 2.8, 2.8); ctx.colliders.push({ t: c.t, z: c.z, r: 2.0 }); used = side; break; } }
      for (const side of used ? [-used, used] : sides) { const c = at(3.5 + rp() * 2.5, side, 3.6), g = flatAt(c, 1.4); if (g != null && clear(c, 1.6, 1.6)) { B.at(frame(c.t, c.z, g - 0.03, c.yaw)); well(B, r); reserve(c, 1.6, 1.6); ctx.colliders.push({ t: c.t, z: c.z, r: 1.2 }); break; } }
      for (const u of [-L - 1.5, L + 1.5]) { const c = at(u, 1, 2.9), g = flatAt(c, 0.9); if (g != null && clear(c, 1, 1)) { B.at(frame(c.t, c.z, g - 0.1, c.yaw)); shrine(B, r); reserve(c, 1, 1); ctx.colliders.push({ t: c.t, z: c.z, r: 0.9 }); break; } }
      for (const [u, side] of [[-8, -1], [8, 1], [0.5, used ? -used : 1]]) { const c = at(u, side, 2.25), g = flatAt(c, 0.3); if (g != null && clear(c, 0.4, 0.4)) { ctx.lamp(B, c.t, c.z, c.yaw); reserve(c, 0.4, 0.4); ctx.colliders.push({ t: c.t, z: c.z, r: 0.2 }); } } }
    // lots: rows of yards along both sides of the path, the next row up behind a lane; houses face the path
    const lots = [];
    for (const side of [1, -1]) {
      let f = 3.1 + rp() * 0.5;
      for (let row = 0; row < 3; row++) {
        let u = -L + rp() * 2, maxD = 0, placed = 0;
        while (u < L && lots.length < 13) {
          let ok = null;
          for (let tr = 0; tr < (row ? 3 : 7) && !ok; tr++) {
            const fs = row ? 0 : [0, 0, 0, 2.5, 2.5, 5, 5][tr];
            const q = tr % 3 == 2 ? 0 : rp(), type = side < 0 ? (q < 0.5 ? 'cot' : q < 0.8 ? 'gal' : 'hui') : row ? (q < 0.55 ? 'hui' : q < 0.85 ? 'gal' : 'cot') : (q < 0.4 ? 'hui' : q < 0.7 ? 'gal' : 'cot');
            const tp = tr % 3 == 2 ? 'cot' : type, [w0, dw, d0, dd] = TYPES[tp], k = tr % 3 ? 0.4 : 1, w = w0 + rp() * dw * k, d = d0 + rp() * dd * k, annex = (tp == 'cot' && rp() < 0.55) || (tp == 'hui' && rp() < 0.35) ? (rp() < 0.5 ? 1 : -1) : 0;
            const yd = (row ? 2.0 + rp() * 0.9 : side < 0 ? 1.8 + rp() * 1.2 : 2.8 + rp() * 1.5) * (tr % 3 ? 0.7 : 1), bm = 0.9 + rp() * 0.4, sl = 0.5 + rp() * 1.7 + (annex < 0 ? 2.2 : 0), sr = 0.5 + rp() * 1.7 + (annex > 0 ? 2.2 : 0), W = w + sl + sr, D = yd + d + bm;
            const c = at(u + W / 2, side, f + fs + D / 2);
            const fit = clear(c, W / 2 + 0.6, D / 2 + 0.4) && fits(c.t, c.z, c.yaw, W, D, { back: bm + d * 0.45, bury: 1.6, maxDrop: row ? 2.8 : 3.3 });
            if (fit) ok = { ...c, W, D, yd, bm, sl, sr, hp: fit.hp, drop: fit.drop, side, row, fs, wall: side > 0 && row == 0 && fit.drop < 0.6 && rp() < 0.35, house: { type: tp, w, d, annex, mir: rp() < 0.5 ? 1 : -1 } };
          }
          if (ok) { lots.push(ok); reserve(ok, ok.W / 2 + 0.6, ok.D / 2 + 0.4); maxD = max(maxD, ok.D + ok.fs); placed++; u += ok.W + 1.4 + rp() * 2.4; }
          else u += 1.3;
        }
        if (!placed) break;
        f += maxD + 2.4 + rp() * 1.2;
      }
    }
    // a couple of kitchens are cooking
    lots.forEach((l, i) => { l.chim = l.house.type != 'cot' || !l.house.annex ? rp() < 0.55 : false; });
    { let n = 0; for (const l of [...lots].sort(() => rp() - 0.5)) if (n < 2 && (l.chim || l.house.annex)) { l.smoke = 1; n++; } }
    for (const l of lots) compound(B, r, l, ctx);
    // vegetable plots on small terraces at the edges
    for (let k = 0, n = 0; k < 80 && n < 5; k++) {
      const side = rp() < 0.6 ? 1 : -1, u = (rp() * 2 - 1) * (L + 6), f = 3.0 + rp() * 16, W = 3.6 + rp() * 3.2, D = 2.6 + rp() * 2.0, c = at(u, side, f + D / 2);
      if (!clear(c, W / 2 + 0.4, D / 2 + 0.4)) continue;
      const fit = fits(c.t, c.z, c.yaw, W, D, { maxDrop: 1.5 }); if (!fit) continue;
      const gl = terrace(B, r, c.t, c.z, fit.hp - 0.06, c.yaw, W, D, { soil: 1 });
      bed(B, r, 0, -0.18, 0, W - 0.5, D - 0.5, 0);
      if (rp() < 0.6) { fence(B, r, -W / 2 + 0.1, -D / 2 + 0.1, W / 2 - 0.1, -D / 2 + 0.1); if (rp() < 0.6) fence(B, r, -W / 2 + 0.1, -D / 2 + 0.1, -W / 2 + 0.1, D / 2 - 0.1); }
      if (rp() < 0.4) { B.push(W / 2 - 0.4, 0, D / 2 - 0.4); basket(B, r, 0, -0.1, 0, 1.1); B.pop(); }
      reserve(c, W / 2 + 0.4, D / 2 + 0.4); ctx.addRect(c.t, c.z, W / 2, D / 2, c.yaw); n++;
    }
    // bamboo groves and fruit trees around the houses
    for (let k = 0, n = 0, m = 0; k < 120 && (n < 5 || m < 4); k++) {
      const side = rp() < 0.7 ? 1 : -1, u = (rp() * 2 - 1) * (L + 8), f = 4 + rp() * 26, c = at(u, side, f), bam = n < 5 && (m >= 4 || rp() < 0.55);
      if (!clear(c, bam ? 1.4 : 1.1, bam ? 1.4 : 1.1)) continue;
      const g = flatAt(c, bam ? 1.2 : 0.8); if (g == null) continue;
      B.at(frame(c.t, c.z, g, rp() * TAU)); if (bam) { bamboo(B, r, 7 + floor(rp() * 6)); n++; } else { fruitTree(B, r, 0, -0.05, 0, 1.1 + rp() * 0.3, rp() < 0.6 ? pick(r, K.fruit) : null); m++; }
      reserve(c, 1.4, 1.4); ctx.colliders.push({ t: c.t, z: c.z, r: bam ? 1.1 : 0.5 });
    }
    // the edges: straw stacks round their poles, a handcart, a woodpile
    for (let k = 0, n = 0; k < 60 && n < 5; k++) {
      const side = rp() < 0.5 ? 1 : -1, u = (rp() < 0.5 ? -1 : 1) * (L * 0.5 + rp() * (L * 0.7 + 6)), f = 3.0 + rp() * 6, c = at(u, side, f);
      if (!clear(c, 1.5, 1.5)) continue; const g = flatAt(c, 1.2); if (g == null) continue;
      B.at(frame(c.t, c.z, g - 0.05, rp() * TAU));
      if (n % 3 != 1) { strawStack(B, r, 0.9 + rp() * 0.25); if (rp() < 0.6) { B.push(1.9, 0, 0.6); strawStack(B, r, 0.7 + rp() * 0.2); B.pop(); } }
      else if (rp() < 0.5) cart(B, r); else firewood(B, r, 0, 0, 0, 2.2, 1.1, 0.9, 0);
      reserve(c, 1.6, 1.6); ctx.colliders.push({ t: c.t, z: c.z, r: 1.3 }); n++;
    }
    // the street: irregular flagstones laid edge to edge along the path through the village
    // (bluestone slabs, 青石板: courses across the street, each of a few slabs of their own widths, laid edge to edge with thin seams)
    if (!LOW) for (let u = -L * 0.85; u < L * 0.85;) { const cl = 0.5 + rp() * 0.28; for (let x = -1.3; x < 1.25;) { const w = min(1.3 - x, 0.42 + rp() * 0.5), c = at(u + cl / 2, 1, x + w / 2), g = terrain(c.t, c.z); x += w;
        if (abs(terrain(c.t + 0.4 / R, c.z) - g) > 0.1 || abs(terrain(c.t, c.z + 0.4) - g) > 0.1 || g < waterLevel(c.t, c.z) + 0.3) continue;
        B.at(frame(c.t, c.z, g + 0.03 + rp() * 0.015, c.yaw + (rp() - 0.5) * 0.03)); B.add('slab', slabG(cl - 0.025, 0.12, w - 0.025, 0.022), 0, -0.06, 0, { c: vary(C('slab', pick(r, K.flag)), r, 0.06) }); }
      { const c = at(u + cl / 2, 1, 0), g = terrain(c.t, c.z); if (g > waterLevel(c.t, c.z) + 0.3) { B.at(frame(c.t, c.z, g + 0.005, c.yaw)); B.box('slab', cl + 0.02, 0.06, 2.62, 0, -0.02, 0, { c: [0.3, 0.28, 0.25], tile: 2 }); } } // the bed of dark grit the slabs are set in: it shows as thin dark joints
      u += cl; }
    let tris = 0; const per = {}; for (const k in B.parts) for (const g of B.parts[k]) { const n = (g.index ? g.index.count : g.attributes.position.count) / 3; tris += n; per[k] = (per[k] || 0) + n; }
    stats.push({ t: s.t, houses: lots.length, tris: Math.round(tris), per, lots: lots.map(l => [+l.t.toFixed(4), +l.z.toFixed(1), +l.hp.toFixed(1), l.side, l.row, l.house.type]) });
    B.finish(scene, mats, NOSHADOW);
  });
  if (typeof location != 'undefined' && /[?&]vstat/.test(location.search)) console.log('VSTAT ' + JSON.stringify(stats));
  return stats;
}

// Jiangnan water town: a continuous row of whitewashed shop-houses behind the lake path, each on a stone plinth, facing the water
export function waterTown(scene, mats, ctx) {
  const B = new Builder(), r = rng(515), red = C('paint', K.red);
  for (let i = 0; i < 15; i++) {
    const t = 3.095 + i * 0.0245, w = 5.4 + r() * 0.9, d = 5.4 + r() * 1.2, W = w + 0.35, D = d + 2.2, f = 3.0 + r() * 0.9;
    const sl = (pathZ(t + 0.5 / R) - pathZ(t - 0.5 / R)), z = pathZ(t) + f + D / 2, yaw = PI - Math.atan(sl) + (r() - 0.5) * 0.06;
    if (z > HW - 8 || ctx.blocked(t, z, 1) || sites.some(q => hypot(wrap(t - q.t) * R, z - q.z) < q.r + w / 2 + 3)) continue;
    const fit = fits(t, z, yaw, W, D, { maxDrop: 3.2, works: false }); if (!fit) continue;
    const gl = terrace(B, r, t, z, fit.hp, yaw, W, D), zh = -D / 2 + 0.25 + d / 2;
    B.push(0, 0, zh); const h = house(B, r, { type: 'shop', w, d, chim: r() < 0.4 }); B.pop();
    for (const p of h.lamps.slice(0, 1)) ctx.lamps.push({ p, t, w: 0.6 });
    const fz = zh + d / 2, dX = h.dx;
    stairs(B, r, W, D / 2, dX, gl);
    // a lantern by the door, jars and pots on the apron, a bamboo pole of washing out of an upper window
    { const p = lantern(B, dX + h.dw / 2 + 0.4, 2.95, fz + 0.55); if (!h.lamps.length) ctx.lamps.push({ p, t, w: 0.6 }); }
    for (const s of [-1, 1]) { const x = dX + s * (h.dw / 2 + 0.9 + r() * 0.6); if (abs(x) > W / 2 - 0.4) continue; const k = r(); if (k < 0.4) jar(B, r, x, 0, fz + 0.75, 0.9 + r() * 0.4); else if (k < 0.75) pot(B, r, x, 0, fz + 0.7, 1 + r() * 0.4); else bench(B, x, 0, fz + 0.65, 0, 1.2); }
    if (r() < 0.45) { const x = (r() - 0.5) * w * 0.6, y = 4.6; B.cyl('paint', 0.025, 0.025, 2.6, x, y, fz + 1.2, { seg: 5, rx: PI / 2 - 0.12, c: C('paint', K.bam) }); for (let k = 0; k < 3; k++) B.box('cloth', 0.45 + r() * 0.3, 0.6 + r() * 0.3, 0.02, x, y - 0.35, fz + 0.5 + k * 0.7, { ry: PI / 2, c: C('cloth', pick(r, K.cloth)) }); }
    if (!LOW && r() < 0.5) (r() < 0.5 ? hangCorn : hangPepper)(B, r, dX - h.dw / 2 - 0.5, 3.0, fz + 0.15);
    if (h.chim && r() < 0.5) ctx.smokes.push({ p: h.chim, t });
    ctx.addRect(t, z, W / 2, D / 2, yaw);
  }
  B.finish(scene, mats, NOSHADOW);
}
