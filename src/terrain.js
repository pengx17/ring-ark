import * as T from 'three';
import { R, HW, W, PI, TAU, WATER, sin, cos, abs, max, min, exp, hypot, floor, sm, lerp, clamp, wrap, noise, fbm, P, patch, STY, SMOOTH, rng } from './common.js';

export const NT = 1920, NZ = 208, UN = 542;
const SSRMISS_ = typeof location != 'undefined' && /[?&]ssrmiss=1/.test(location.search) ? 1 : 0; // (a reflected ray that leaves the frame takes what it was heading for, as the photographic water does: no blank hole in the mirror under an arch)
const WASH = +(typeof location != 'undefined' && new URLSearchParams(location.search).get('wash') || 0); const KTOW = STY == 1 && typeof location != 'undefined' && /[?&]ktow=1/.test(location.search); const TERR = typeof location != 'undefined' && /[?&]terr=1/.test(location.search); const KCOL = STY == 1 && typeof location != 'undefined' && /[?&]kcol=1/.test(location.search); const KARST2 = typeof location != 'undefined' && /[?&]karst=1/.test(location.search); const KTIER = typeof location != 'undefined' && /[?&]ktier=1/.test(location.search); // (the bamboo reach's karst carved into tiers of rock and ledge)
// biomes around the ring: weight 0..1 for each, blending over ~25 m at the borders
// order along the ring: lake -> dam and gorge -> village -> bamboo -> maple -> snowy peaks -> high meadow -> marsh -> back into the lake
const BIO = { bamboo: [4.52, 0.46], maple: [5.5, 0.5], alpine: [0.22, 0.6], meadow: [1.42, 0.56], marsh: [2.5, 0.52] };
export const biome = (t, k) => { const [c, hw] = BIO[k]; return sm(hw + 0.17, hw - 0.17, abs(wrap(t - c))); };
export const riverZ = t => 30 * sin(2 * t - 0.317) + 12 * sin(5 * t - 0.79) + 9 * sin(9 * t - 1.43) + 5 * sin(16 * t - 1.6); // wide meanders; phases chosen so the lake sits mid-valley
const lake = t => STY == 1 ? sm(3.08, 3.15, t) * (1 - sm(3.41, 3.485, t)) : sm(3.08, 3.2, t) * (1 - sm(3.36, 3.485, t));
export const jz = t => { const tt = ((t % TAU) + TAU) % TAU; return sm(3.53, 3.6, tt) * (1 - sm(3.97, 4.03, tt)); }; // the stepped colour pools below the dam
export const riverW = t => max(4.8, 8 + 1.5 * sin(7 * t) + 0.8 * sin(17 * t) + (STY == 1 ? 1.6 * sin(11 * t + 1) + 1.1 * sin(29 * t + 2) : 0) - 1.5 * chute(t)) + (STY == 1 ? 46 + 5 * sin(23 * t) + 3 * sin(41 * t + 1) : 31) * lake(t) + 6 * biome(t, 'marsh') + 6 * biome(t, 'bamboo') + 9 * Math.exp(-Math.pow((((t - TD) % TAU + TAU + PI) % TAU - PI) / 0.06, 2)) + (STY == 1 ? -1.2 * gorgeM(t) : 7 * jz(t));
export const gorgeM = t => { const tt = ((t % TAU) + TAU) % TAU; return sm(TD + 0.03, TD + 0.06, tt) * (1 - sm(TD + 0.44, TD + 0.5, tt)); };
export const pathZ = t => min(HW - 10, riverZ(t) + riverW(t) + 14 + (STY == 1 ? 12 * lake(t) : 0) + 3.5 * sin(3 * t + 1) + 1.5 * sin(9 * t) + 1 * sin(23 * t));
// the autumn wood: in the maple reach the far bank, away from the path, is one block of colour (orange and red crowns over a floor of
// fallen leaves and bracken), the way a region of a painted landscape holds one hue; the path side stays green meadow
export const autumn = (t, z) => STY == 1 ? biome(t, 'maple') * sm(riverZ(t) - riverW(t) + 2.5, riverZ(t) - riverW(t) - 0.5, z + 2 * sin(t * 37 + z * 0.13)) : 0;

// flattened sites: villages (v) and spoke stations (s)
export const sites = [
  { t: 0.42, r: 15, k: 'v' }, { t: 1.72, r: 14, k: 'v' }, { t: 2.86, r: 15, k: 'v' }, { t: 4.2, r: 14, k: 'v' }, { t: 5.42, r: 15, k: 'v' }, { t: 2.27, r: 13, k: 'v' }, { t: 4.84, r: 14, k: 'v' }, { t: 3.69, r: 13, k: 'v' }, { t: 6.0, r: 13, k: 'v' },
  { t: 0.35, r: 13, k: 's' }, { t: 0.35 + TAU / 3, r: 13, k: 's' }, { t: 0.35 + 2 * TAU / 3, r: 13, k: 's' }, // the three spoke towers stand in the plane of the sun, 120° apart, and meet at its hoop
];
export const bridges = [0.05, 1.38, 2.3, 3.75, 4.8, 5.8].map(t => ({ t }));
export const falls = [0.78, 1.5, 2.55, 3.95, 5.05].map(t => ({ t }));
export const fallC = (f, z) => 5 * sin(z * 0.13 + f.t * 7) * sm(-HW, -HW + 14, z);
export const LIFT = 16, MID = 10, TP = 3.06, TD = 3.5; // pump station at TP lifts the river into the lake; the dam at TD drops it into a gorge
const norm = t => ((t % TAU) + TAU) % TAU;
// water surface height along the river: lake level between pump and dam, then a staircase of rapids through the gorge
// the river's water level all round the ring: the lake (highest) behind the dam, a big drop at the dam, rapids down the gorge,
// then calm reaches broken by low rock sills, each dropping a little, down to the marsh; the pump station lifts it back into the lake
export const STEPS = [[4.45, 1], [5.25, 1], [6.2, 1], [0.65, 1], [1.15, 0.8], [1.95, 0.8], [2.6, 0.4]], GORGE = 6;
export function riverLift(t) {
  const tt = norm(t);
  if (tt >= TP - 0.006 && tt < TD) return LIFT * sm(TP - 0.006, TP + 0.006, tt);
  const s = norm(tt - TD); let v = lerp(LIFT, MID, sm(0, 0.01, s));
  for (let i = 0; i < 5; i++) { const c = 0.07 + i * 0.09; v -= (MID - GORGE) / 5 * sm(c - 0.005, c + 0.005, s); }
  for (const [c, d] of STEPS) { const sc = norm(c - TD); v -= d * sm(sc - 0.006, sc + 0.006, s); }
  return v;
}
export const chute = t => min(1, abs(riverLift(t + 0.008) - riverLift(t - 0.008)) * 1.5);
// the land rises and falls gently; where it stands above the river, the banks become cliffs
export function lift(t, z) {
  const tt = norm(t), rv = riverLift(tt); let sr = 0; for (let k = -4; k <= 4; k++) sr += riverLift(tt + k * 0.03); sr /= 9;
  const plateau = tt > TP - 0.34 && tt < TD + 0.82 ? LIFT * sm(TP - 0.32, TP - 0.02, tt) * (1 - sm(TD + 0.03, TD + 0.8, tt)) : 0;
  const fjord = STY == 1 ? LIFT * sm(TD - 0.1, TD + 0.04, tt) * (1 - sm(TD + 0.3, TD + 0.6, tt)) : 0, land = max(sr, plateau, fjord); // below the dam the tableland stays at the reservoir's level while the river cuts down through it: never higher than the dam it lies behind
  if (abs(land - rv) < 0.01) return land;
  const w = riverW(t), d = abs(z - riverZ(t)) + 1.6 * noise(R * cos(t) * 0.16, R * sin(t) * 0.16, z * 0.16);
  return lerp(rv, land, sm(w + 1.2, w + 5.8, d));
}
export const REFL = { tex: { value: null }, vp: { value: new T.Matrix4() }, k: { value: 0 }, ssr: { value: 0 }, sc: { value: null }, sd: { value: null }, res: { value: new T.Vector2(1, 1) }, svp: { value: new T.Matrix4() }, nf: { value: new T.Vector3(0.35, 15000, 1) }, p0: { value: new T.Vector3() }, n: { value: new T.Vector3() } };
export const waterLevel = (t, z) => WATER + riverLift(t);
export const decks = []; // {t, hw, z0, z1, h0, h1, arch}

// paddy plots: irregular quadrilateral cells; returns [per-plot random value, 1 on the bund between plots]
// rice terraces: the slope away from the path is cut into level steps that follow the contour; each step is one paddy,
// split along its length into plots by low bunds; returns [plot random value, 1 on a bund, terrace index, terrace height]
export function terrace(t, z) {
  const s = t * R, pz = pathZ(t), a = max(0, abs(z - pz) - 5), wob = 2.6 * sin(s * 0.035 + (z > pz ? 1 : 4)) + 1.2 * sin(s * 0.09 + 2), r = a + wob * min(1, a / 6), st = 4.6, k = floor(r / st), f = r / st - k;
  const u = s / (22 + 8 * Math.abs(sin(k * 7.1))) + k * 0.37, iu = floor(u), hsh = Math.abs(sin(iu * 127.1 + k * 311.7 + (z > pz ? 5 : 0)) * 43758.5453) % 1;
  const bund = f > 0.66 || f < 0.04 || min(u - iu, 1 - u + iu) * 22 < 0.4 ? 1 : 0;
  return [hsh, bund, k, (k + sm(0.42, 1, f)) * 0.4, (k + f) * 0.4]; // the riser is a broad grassy bank over half of each step (a narrow one, a row of ridges a vertex or two wide, read as print lines)
}
function paddy(t, z) {
  const s = t * R, u = s / 11 + 0.35 * sin(z * 0.11) + 0.2 * sin(z * 0.31), v = z / 7.5 + 0.3 * sin(s * 0.09) + 0.2 * sin(s * 0.23), iu = floor(u), iv = floor(v), fu = u - iu, fv = v - iv;
  const hsh = Math.abs(sin(iu * 127.1 + iv * 311.7) * 43758.5453) % 1, bund = min(fu, 1 - fu) * 11 < 0.55 || min(fv, 1 - fv) * 7.5 < 0.55 ? 1 : 0;
  return [hsh, bund];
}
function ridged(x, y, z) { let s = 0, a = 0.5, f = 1, w = 1; for (let i = 0; i < 5; i++) { let n = 1 - abs(noise(x * f, y * f, z * f)); n *= n * w; w = clamp(n * 2.2, 0, 1); s += n * a; f *= 2.07; a *= 0.5; } return s; }
// side streams: each rises at a spring high on the far-bank range and runs down to the river; its surface only ever drops toward the river,
// held level in pools and falling in short drops, with its bed cut below the ground it crosses
let TRIB = null;
function tribs() {
  if (TRIB) return TRIB;
  TRIB = falls.map(f => { const z0 = riverZ(f.t) - riverW(f.t) + 0.5, wl = WATER + riverLift(f.t), raw = []; let lev = wl, gmax = -99, zEnd = z0;
    for (let z = z0; z > -HW + 3; z -= 0.5) { const g = rawH(f.t + fallC(f, z) / R, z, true); if (g > gmax) { gmax = g; zEnd = z; } if (g < gmax - 4) break; lev = max(lev, g - 1.3); raw.push(lev); }
    const n = max(1, floor((z0 - zEnd) / 0.5)), q = []; for (let i = 0; i < n; i++) { let a = 0, c = 0; for (let k = -4; k <= 4; k++) { const j = min(n - 1, max(0, i + k)); a += raw[j]; c++; } q.push(a / c); } for (let i = 1; i < n; i++) q[i] = max(q[i], q[i - 1]); // a cascade: the surface follows the smoothed slope down, never stepping back up
    return { f, z0, zEnd: z0 - n * 0.5, q, wl }; });
  return TRIB;
}
export function tribAt(f, z) { const T_ = tribs()[falls.indexOf(f)]; if (z > T_.z0) return T_.wl; const i = floor((T_.z0 - z) / 0.5); return i >= T_.q.length ? null : T_.q[i]; }
export const tribSpan = f => { const T_ = tribs()[falls.indexOf(f)]; return [T_.zEnd, T_.z0]; };
// the walking path is graded: its height along the ring is the natural ground smoothed and held to a walkable gradient,
// and the land within a few metres of it is blended onto that grade
let PATHH = null; const NPH = 2400;
function pathGrade(t) {
  if (!PATHH) { PATHH = new Float32Array(NPH); PATHH.fill(NaN); const raw = new Float32Array(NPH), ds = TAU * R / NPH, mx = Math.tan(24 / 57.3) * ds;
    for (let i = 0; i < NPH; i++) { const tt = i / NPH * TAU; raw[i] = rawH(tt, pathZ(tt), false, true); }
    const sm_ = raw.map((_, i) => { let a = 0; for (let k = -8; k <= 8; k++) a += raw[(i + k + NPH) % NPH]; return a / 17; });
    for (let pass = 0; pass < 60; pass++) for (let i = 0; i < NPH; i++) { const j = (i + 1) % NPH; if (sm_[j] - sm_[i] > mx) sm_[j] = sm_[i] + mx; if (sm_[i] - sm_[j] > mx) sm_[i] = sm_[j] + mx; }
    for (let i = 0; i < NPH; i++) { const tt = i / NPH * TAU, z = pathZ(tt); PATHH[i] = max(sm_[i], waterLevel(tt, z) + 0.6); } }
  const u = (((t / TAU) % 1) + 1) % 1 * NPH, i = floor(u), f = u - i; return lerp(PATHH[i % NPH], PATHH[(i + 1) % NPH], f);
}
// (sty 1) the karst of the bamboo reach as a skeleton of towers, after the world building of real games (the hills laid out as
// shapes, then dressed), not a noise field: the old dome noise only says where the hills were; each peak of it becomes one tower
// with an irregular footprint (its radius read off the old hill along 16 bearings), a sheer wall a few metres wide all round, a
// broad, gently rounded top, and a skirt of fallen ground at its foot. Towers that touch meet in saddles (the higher wins).
// the meadow's knolls: laid out by hand, as a level designer lays out hills (big, middling, small; each stretched along the slope and
// steeper on its downhill side), so the long meadow slope is broken into rises that hide what lies beyond and swales between them
export const KNOLLS = [[1.30, -42, 30, 20, 6.5, 0.4], [1.47, -60, 22, 15, 4.5, -0.3], [1.57, -26, 15, 11, 3.2, 0.7], [1.2, -66, 18, 13, 3.6, 0.1]];
export function meadowKnolls(t, z) { let h = 0; for (const [kt, kz, a, b, H, rot] of KNOLLS) { const du = wrap(t - kt) * R, dz = z - kz, u = du * cos(rot) + dz * sin(rot), v = -du * sin(rot) + dz * cos(rot), q = Math.hypot(u / a, v / (v > 0 ? b * 1.25 : b)); if (q < 1) h += H * Math.pow(Math.cos(q * PI / 2), 2); } return h; }
let KT_ = null;
export function karstTowers() {
  if (KT_) return KT_; KT_ = [];
  const domeAt = (t, z) => { const x = R * cos(t), y = R * sin(t), k3 = fbm(x * 0.021 + 77, y * 0.021, z * 0.021, 3), ridge = 1 - abs(fbm(x * 0.022 + 7, y * 0.022, z * 0.022, 5)) * 2, rz = riverZ(t), w = riverW(t), pz = pathZ(t);
    let bk = 1; for (const b of bridges) bk = min(bk, sm(10, 28, hypot(wrap(t - b.t) * R, (z - rz) * 0.6)));
    return Math.pow(sm(0.1, 0.3, k3), 0.8) * (30 + 26 * max(0, ridge)) * bk * sm(w, w + 10, abs(z - rz)) * max(sm(pz + 9, pz + 24, z), sm(rz - w - 6, rz - w - 18, z)) * sm(0.35, 0.6, biome(t, 'bamboo')); };
  const cand = []; for (let t = 4.52 - 0.66; t < 4.52 + 0.66; t += 3 / R) for (let z = -HW + 8; z < HW - 8; z += 3) { const d = domeAt(t, z); if (d > 9) cand.push([t, z, d]); }
  cand.sort((p, q) => q[2] - p[2]);
  for (const [t, z, d] of cand) { if (KT_.some(k => hypot(wrap(t - k.t) * R, z - k.z) < 24)) continue;
    const rd = []; for (let i = 0; i < 16; i++) { const a = i / 16 * TAU; let s = 4; for (; s < 34; s += 1.5) { const tt = t + cos(a) * s / R, zz = z + sin(a) * s; if (domeAt(tt, zz) < 0.42 * d || abs(zz) > HW - 6) break; } rd.push(s); }
    const sm3 = rd.map((v, i) => (rd[(i + 15) % 16] + 2 * v + rd[(i + 1) % 16]) / 4), rm = sm3.reduce((p, q) => p + q, 0) / 16; if (rm < 7) continue;
    const sd = KT_.length, hsh = q => Math.abs(Math.sin(sd * 91.7 + q * 47.3) * 43758.5453) % 1, wi = [...Array(16)].map((_, i) => hsh(i)), wsm = wi.map((v, i) => (wi[(i + 15) % 16] + 2 * v + wi[(i + 1) % 16]) / 4); // (each tower its own: on some sides a sheer wall, on others a steep stepped slope; a top that tilts)
    KT_.push({ t, z, H: 10 + 0.42 * d, r: sm3.map(v => min(max(v * 0.92, 7), rm * 1.5)), rmax: Math.max(...sm3), sd, win: wsm.map(v => 0.42 + 0.42 * v), tA: hsh(40) * TAU, tK: 0.08 + 0.18 * hsh(41) }); }
  return KT_;
}
const ktI = (arr, a) => { const u = ((a / TAU) % 1 + 1) % 1 * 16, i = floor(u), f = u - i, p = arr[i % 16], q = arr[(i + 1) % 16]; return p + (q - p) * f * f * (3 - 2 * f); }, ktR = (k, a) => ktI(k.r, a);
export function karstField(t, z) {
  let best = 0; for (const k of karstTowers()) { const du = wrap(t - k.t) * R, dz = z - k.z, d = hypot(du, dz); if (d > k.rmax * 1.4) continue;
    const an = Math.atan2(dz, du), dn = d / ktR(k, an), x = R * cos(t), y = R * sin(t), wn = ktI(k.win, an), Ht = k.H * (1 + k.tK * cos(an - k.tA) * min(1, dn / wn));
    const cap = Ht * (1 - 0.2 * Math.pow(min(1, dn / wn), 2)) + 1.4 * fbm(x * 0.07 + k.sd * 7, y * 0.07, z * 0.07, 2), foot = k.H * 0.07 * (1 - sm(0.96, 1.35, dn));
    const u = min(1, max(0, (dn - wn) / (0.965 - wn))), wall = (wn < 0.6 ? 0.55 * u + 0.45 * sm(0.45, 1, u) : sm(0, 1, u)); // (a narrow wall is sheer; a wide one falls in a steep, uneven slope)
    best = max(best, lerp(cap, foot, wall)); }
  return best;
}
function rawH(t, z, noTrib, noGrade) {
  const x = R * cos(t), y = R * sin(t);
  let h = 1.3 * fbm(x * 0.02, y * 0.02, z * 0.02, 4) + 0.22 * noise(x * 0.11, y * 0.11, z * 0.11);
  const rz = riverZ(t), w = riverW(t), d = abs(z - rz), clear = sm(w, w + 10, d);
  h = h * (0.25 + 0.75 * clear) + 0.55;
  // river terraces: the valley floor rises from the river in steps, each an old flood plain cut by the river as it sank; the path keeps to the first one,
  // the far bank has its own; low rolling mounds sit on the higher steps
  if (STY == 1) { const tt = ((t % TAU) + TAU) % TAU, gorge = sm(TD - 0.02, TD + 0.03, tt) * (1 - sm(TD + 0.48, TD + 0.56, tt)), wT = (1 - lake(t)) * (1 - 0.8 * biome(t, 'marsh')) * (1 - biome(t, 'meadow')) * (1 - gorge);
    if (wT > 0.01) { const pz = pathZ(t), n1 = fbm(x * 0.013 + 51, y * 0.013, z * 0.013, 2), n2 = fbm(x * 0.017 - 33, y * 0.017, z * 0.017, 2), rs = (a, b) => sm(a - 0.9, a + 0.9, b);
      let st = 0; if (z > rz) st = 1.4 * rs(pz - 6.5 + 1.5 * n1, z) + (2.2 + 1.2 * n2) * rs(pz + 8 + 5 * n2, z) + (2.5 + 1.5 * n1) * rs(pz + 22 + 7 * n1, z);
      else st = (1.6 + 0.8 * n1) * rs(w + 5 + 4 * n2, d) + (2.4 + 1.4 * n2) * rs(w + 17 + 6 * n1, d) + (3 + 1.5 * n1) * rs(w + 31 + 7 * n2, d);
      const mound = 3.2 * max(0, fbm(x * 0.028 + 9, y * 0.028, z * 0.028, 3) - 0.05) * sm(4, 12, abs(z - pz)) * sm(w + 8, w + 18, d);
      h += (st + mound) * wT * sm(w + 1, w + 3, d); } }
  // fjord walls: rock rising straight from the far bank, and a lower wall beyond the path on the near side
  const ridge = 1 - abs(fbm(x * 0.022 + 7, y * 0.022, z * 0.022, 5)) * 2.0, crag = fbm(x * 0.09 + 3, y * 0.09, z * 0.09, 3);
  const m = STY == 1 ? sm(rz - w - 4, max(-HW + 4, rz - w - 62), z) : sm(rz - w - 5, max(-HW, rz - w - 34), z); // the low-poly ranges rise over the whole far bank, so their slopes can be climbed
  // karst: steep-sided towers with rounded, wooded tops, crowding the far bank
  const tw = fbm(x * 0.026 + 20, y * 0.026, z * 0.026, 3), tw2 = fbm(x * 0.05 - 9, y * 0.05, z * 0.05, 3);
  const bA = biome(t, 'alpine'), bM = biome(t, 'marsh'), bF = biome(t, 'meadow'), open = 1 - 0.8 * max(bM, bF), back = sm(-HW + 16, -HW + 2, z);
  const sp = fbm(x * 0.075 + 31, y * 0.075, z * 0.075, 2); // thin spires standing off the main towers
  // mountains: warped ridged noise gives ridgelines, spurs and gullies with believable slopes instead of slabs
  const wx = x + 16 * fbm(x * 0.012 + 3, y * 0.012, z * 0.012, 2), wy = y + 16 * fbm(x * 0.012 - 8, y * 0.012, z * 0.012, 2), wz = z + 16 * fbm(x * 0.012, y * 0.012 + 5, z * 0.012, 2);
  const rg = ridged(wx * 0.011, wy * 0.011, wz * 0.011), rg2 = ridged(wx * 0.019 + 40, wy * 0.019, wz * 0.019);
  h += Math.pow(m, 1.25) * (7 + 50 * rg + 3 * crag) * clear * lerp(open, 1, back) * (1 + 0.35 * bA);
  h = lerp(h, min(h, 0.55 + 0.25 * crag), bM * (1 - back) * sm(w + 26, w + 4, d));
  const pzE = pathZ(t), offPath = sm(3, 9, abs(z - pzE)), bB = biome(t, 'bamboo'), bZ = biome(t, 'maple');
  if (bB > 0.001) { // Li River: a flat plain with separate round-topped karst hills, on both banks
    const k3 = fbm(x * 0.021 + 77, y * 0.021, z * 0.021, 3), dome0 = Math.pow(sm(0.1, 0.3, k3), 0.8) * (30 + 26 * max(0, ridge));
    // (sty 1) the towers carved into tiers: a sheer riser of bare rock, then a ledge where grass and bamboo hold on, tier over tier, each
    // ledge wandering in height and width, so the hill is one carved mass of rock and green (The Witness' mountain), not a smooth bun
    let dome = dome0;
    // (sty 1) the karst carved as one mass of rock: the hill is cut into great columns side by side, each some ten metres across with
    // a level top at the height the hill has there, so it stands as stacked blocks of limestone with sheer faces between them and grass
    // on their tops (one sculpted body, as the cliffs of The Witness), never a smooth bun with stones stuck on it
    if (KCOL && dome0 > 0.2) { const C_ = 10.5, s_ = t * R, ix = Math.floor(s_ / C_), iz = Math.floor(z / C_); let d1 = 1e9, bs = 0, bz = 0, bh = 0;
      for (let a_ = -1; a_ <= 1; a_++) for (let b_ = -1; b_ <= 1; b_++) { const cx = ix + a_, cz = iz + b_, h1 = Math.abs(Math.sin(cx * 127.1 + cz * 311.7) * 43758.5453) % 1, h2 = Math.abs(Math.sin(cx * 269.5 + cz * 183.3) * 43758.5453) % 1, ss = (cx + 0.15 + 0.7 * h1) * C_, zz = (cz + 0.15 + 0.7 * h2) * C_, dd = hypot(s_ - ss, (z - zz) * 1.15);
        if (dd < d1) { d1 = dd; bs = ss; bz = zz; bh = Math.abs(Math.sin(cx * 419.2 + cz * 371.9) * 43758.5453) % 1; } }
      const ts = bs / R, xs = R * cos(ts), ys = R * sin(ts), k3s = fbm(xs * 0.021 + 77, ys * 0.021, bz * 0.021, 3), rds = 1 - abs(fbm(xs * 0.022 + 7, ys * 0.022, bz * 0.022, 5)) * 2, ds = Math.pow(sm(0.1, 0.3, k3s), 0.8) * (30 + 26 * max(0, rds));
      const col = ds * (0.86 + 0.22 * bh) + 0.6 * (dome0 - ds) * 0.15; /* (a column's top level, a little proud of or below its neighbours) */
      dome = lerp(dome0, col, sm(1.5, 5, min(dome0, ds) + 2)); }
    if (STY == 1 && KARST2 && KTIER) { const st = 5.5 + 2.5 * fbm(x * 0.03 + 11, y * 0.03, z * 0.03, 2), q = dome0 / st + 0.45 * fbm(x * 0.045 - 5, y * 0.045, z * 0.045, 2), fq = q - Math.floor(q);
      dome = lerp(dome0, max(0, (Math.floor(q) + sm(0.7, 0.96, fq) - 0.45 * fbm(x * 0.045 - 5, y * 0.045, z * 0.045, 2)) * st), sm(2, 7, dome0)); }
    let bk = 1; if (STY == 1) for (const b of bridges) bk = min(bk, sm(10, 28, hypot(wrap(t - b.t) * R, (z - rz) * 0.6))); // a bridge lands on open ground, never into a cleft between towers
    h = lerp(h, 0.9 + 0.5 * crag + (KTOW ? karstField(t, z) : dome * bk * clear * max(sm(pzE + 9, pzE + 24, z), sm(rz - w - 6, rz - w - 18, z))), bB); // hills stand beyond the far bank and behind the path, never between the walker and the water
  }
  if (bF > 0.001) { // paddy fields: the valley floor levelled into a patchwork of plots, each at its own slightly different height
    const mk = clear * sm(2.5, 6, abs(z - pzE)) * sm(HW - 30, HW - 44, abs(z)), pc = paddy(t, z);
    if (STY == 1) { const tr = terrace(t, z); h = lerp(h, 0.75 + (TERR ? tr[3] + 0.12 * tr[1] : tr[4] + 0.35 * fbm(x * 0.04 + 61, y * 0.04, z * 0.04, 2)), bF * clear * sm(HW - 22, HW - 34, abs(z))); } if (STY == 1 && !TERR) h += bF * clear * meadowKnolls(t, z); // (the meadow's skeleton: a few soft knolls of different sizes, the Witness' and Zelda's way of hiding and showing) // (the meadow rises from the river in one long, softly rolling slope: the stepped terraces, striped plot by plot, read as a running track)
    else h = lerp(h, 0.75 + 0.22 * pc[0] + 0.16 * pc[1], bF * mk);
  }
  // the sunward side stays low so light reaches the valley floor
  const pz = pathZ(t), m2 = sm(pz + 8, pz + 50, z);
  h += Math.pow(m2, 1.3) * (2 + 20 * rg2) * (1 - 0.6 * max(bM, bF)) + 1.3 * sm(HW - 7, HW, z);
  // marsh: ponds and side channels break up the flat ground; alpine: the near side rises too, closing the valley in
  { const pond = fbm(x * 0.045 + 60, y * 0.045, z * 0.045, 3); if (bM > 0.01 && STY != 1) h -= bM * 2.4 * sm(0.04, 0.16, pond) * sm(pz + 2.5, pz + 5, abs(z - pz) + pz) * sm(HW - 6, HW - 16, abs(z)); }
  h += bA * sm(pz + 8, pz + 40, z) * (4 + 26 * rg2);
  if (STY == 1 && lake(t) < 0.05) { // a real channel: the deep line swings to the outside of each bend, which is cut steep; the inside of the bend shoals into a gravel bar
    const kap = (riverZ(t + 0.004) - 2 * rz + riverZ(t - 0.004)) / Math.pow(0.004 * R, 2), sgn = Math.sign(kap) || 1, bend = sm(0.002, 0.012, abs(kap)), o = -sgn * bend * w * 0.42;
    const q = z - rz - o, outer = Math.sign(q) == -sgn, hw = outer ? w + 1.6 - abs(o) : min(w + 3.2, w + 1.6 + abs(o)), u = abs(q) / (hw * (1 + 0.16 * noise(x * 0.07 + (q > 0 ? 11 : 37), y * 0.07, z * 0.02) + 0.06 * noise(x * 0.25, y * 0.25 + 5, 3))), D = 4.2 - 1.2 * biome(t, 'marsh'); // ragged banks: each side wanders on its own
    const prof = outer ? 1 - Math.pow(min(1, u), 3.2) : 1 - Math.pow(min(1, u), 1.8);
    h -= D * max(0, prof) * (u < 1 ? 1 : 0) + (u >= 1 ? 0 : 0); if (!outer && bend > 0.4 && u > 0.7 && u < 1.1) h = max(h, WATER - 0.45 + 0.6 * sm(0.7, 1.0, u)); }
  else h -= (3.5 + 4.5 * lake(t) - 1.2 * biome(t, 'marsh')) * (1 - sm(w * 0.3, w + 2.2, d));
  // the reservoir: a drowned valley. The valley sides run down into the water at an even grade, roughened so the shoreline follows
  // their contours, reaching up side valleys and leaving spurs and islands, instead of being a smooth-edged pond
  if (STY == 1) { const lk = lake(t); if (lk > 0.01) { const rough = 6 * fbm(x * 0.028 + 17, y * 0.028, z * 0.028, 3) + 2 * noise(x * 0.09 + 3, y * 0.09, z * 0.09);
    const hs = WATER - 0.6 + 0.62 * (d - w) + 1.6 * rough; h = lerp(h, min(h, max(hs, WATER - 10)), lk * sm(w + 40, w + 22, d)); } } // steep valley sides plunge into deep water
  // playable heights: summits are cut off into broad, gently rolling tops (higher on the snowy range), so high ground is somewhere to stand
  if (STY == 1 && !(KTOW && bB > 0.2 && karstField(t, z) > 0.5)) { const cap = 22 + 14 * fbm(x * 0.008 + 91, y * 0.008, z * 0.008, 2) + 70 * bA; if (h > cap) h = cap + (h - cap) * 0.22; } // (the karst towers keep their sheer height) // the snowy range keeps its peaks
  if (z < rz && !noTrib) for (const f of falls) { const ds = abs(wrap(t - f.t) * R - fallC(f, z)); if (ds > (f === falls[0] ? 24 : 17)) continue;
    const lv = tribAt(f, z); if (lv == null) continue; const la = lift(t, z), wd = (1.7 + 1.3 * sm(rz - w - 12, rz - w, z)) * (f === falls[0] ? 2.6 : 1), bed = lv - 1.0 - la, bank = max(h, lv + 0.45 + 0.18 * max(0, ds - wd) - la);
    const cv = lerp(bed, lerp(bank, h, sm(wd + 6, wd + 14, ds)), sm(wd - 0.4, wd + 1.2, ds)); h = z > rz - w - 1.5 ? min(h, cv) : cv; } // at the mouth the stream may only deepen the river, never fill it
  for (const [it, iz, ir, ih] of [[3.24, -14, 9, 4.6], [3.34, 8, 6, 3.6], [3.2, 12, 4.5, 2.9]]) { const dd = hypot(wrap(t - it) * R, z - iz - riverZ(it)); if (dd < ir) h = lerp(h, WATER + 0.35 * ih, 1 - sm(ir * 0.5, ir, dd)); }
  // the ranges stand free of the end walls: they fall away to low ground before the glass instead of being sliced by it
  { const wf = sm(HW - 1.5, HW - 30, abs(z)), base = 1.4 + 1.6 * crag; if (h > base) h = lerp(base, h, wf * wf * (3 - 2 * wf)); }
  { const ds = wrap(t - TP) * R + 6.5, dz = z - riverZ(TP); if (abs(ds) < 7.8 && abs(dz) < 3.4) return min(h + lift(t, z), WATER - 3); } // the pump station's lock chamber is dug down to the low river's bed
  if (STY == 1 && !noGrade) { const dp = abs(z - pathZ(t)); if (dp < 13) return lerp(pathGrade(t), h + lift(t, z), sm(3, 13, dp)) - 0.13 * (1 - sm(0.7, 1.9, dp)); } /* (the path is worn a hand's depth into the ground) */ // a wide, gentle bank either side of the path, never a narrow step
  return h + lift(t, z);
}
for (const s of sites) { s.z = s.k == 'v' ? min(max(pathZ(s.t), riverZ(s.t) + riverW(s.t) + 16), HW - 17) : 0; s.h = max(rawH(s.t, s.z), waterLevel(s.t, s.z) + 1.4); }
// mountain trails: from each bridge's far end and from points along the walking path, a route is found up to the highest ground
// within reach (Dijkstra on a 1.7 m grid; cost grows sharply with gradient, so routes zig-zag up the terraces and use the ramps).
// The route is smoothed, held to a walkable grade, and cut into the terrain as a 2.4 m dirt track; summits and rest spots on the
// way are levelled into platforms. TRAILS keeps the routes for the steps, lanterns, pavilions and the checker.
export const TRAILS = []; let TRD = null;
export const trailDist = (t, z) => TRD ? sample(TRD, t, z) : 99;
function carveTrails() {
  const S = 2, ni = NT / S, nj = floor(NZ / S) + 1, ds = TAU * R / NT * S, dzc = W / NZ * S, H = (i, j) => HF[((((i * S) % NT) + NT) % NT) * N1 + min(NZ, j * S)];
  const wl = (i, j) => waterLevel(((i * S) % NT) / NT * TAU, -HW + j * S / NZ * W);
  const starts = [];
  for (const b of bridges) starts.push({ t: b.t, z: riverZ(b.t) - riverW(b.t) - 4.5, side: -1 });
  for (let k = 0; k < 8; k++) { const t = (k + 0.5) / 8 * TAU; if (sites.some(s => abs(wrap(t - s.t)) * R < 30) || abs(wrap(t - TP)) * R < 30 || abs(wrap(t - TD)) * R < 40) continue; starts.push({ t, z: pathZ(t) + 3, side: 1 }); }
  TRD = new Float32Array((NT + 1) * N1).fill(99); const TH = new Float32Array((NT + 1) * N1);
  for (const st of starts) {
    const i0 = Math.round(st.t / TAU * ni), j0 = Math.round((st.z + HW) / W * NZ / S), span = 70, ilo = i0 - span, w = 2 * span + 1, N = w * nj;
    const dist = new Float32Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1), key = (i, j) => (i - ilo) * nj + j;
    // binary heap
    const hk = [], hv = []; const push = (k, v) => { hk.push(k); hv.push(v); let c = hk.length - 1; while (c > 0) { const p = (c - 1) >> 1; if (hv[p] <= hv[c]) break; [hk[p], hk[c]] = [hk[c], hk[p]]; [hv[p], hv[c]] = [hv[c], hv[p]]; c = p; } };
    const pop = () => { const k = hk[0], v = hv[0], lk = hk.pop(), lv = hv.pop(); if (hk.length) { hk[0] = lk; hv[0] = lv; let c = 0; for (;;) { const l = 2 * c + 1, r = l + 1; let m = c; if (l < hk.length && hv[l] < hv[m]) m = l; if (r < hk.length && hv[r] < hv[m]) m = r; if (m == c) break; [hk[m], hk[c]] = [hk[c], hk[m]]; [hv[m], hv[c]] = [hv[c], hv[m]]; c = m; } } return [k, v]; };
    const k0 = key(i0, j0); dist[k0] = 0; push(k0, 0);
    let best = k0, bestH = H(i0, j0), h0 = bestH;
    while (hk.length) { const [k, d] = pop(); if (d > dist[k]) continue; const i = ilo + floor(k / nj), j = k % nj, h = H(i, j);
      if (h > bestH && d < 900) { bestH = h; best = k; }
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) { if (!a && !b) continue; const i2 = i + a, j2 = j + b; if (i2 < ilo || i2 >= ilo + w || j2 < 3 || j2 > nj - 4) continue;
        const z2 = -HW + j2 * S / NZ * W; if (st.side < 0 ? z2 > riverZ(((i2 * S) % NT) / NT * TAU) - riverW(((i2 * S) % NT) / NT * TAU) - 3 : z2 < pathZ(((i2 * S) % NT) / NT * TAU) + 2) continue;
        const h2 = H(i2, j2); if (h2 < wl(i2, j2) + 0.4) continue;
        const L = hypot(a * ds, b * dzc), g = abs(h2 - h) / L, c = L * (1 + 6 * g * g + (g > 0.62 ? 40 * (g - 0.62) : 0)), k2 = key(i2, j2);
        if (d + c < dist[k2]) { dist[k2] = d + c; prev[k2] = k; push(k2, d + c); } } }
    if (bestH - h0 < 8 || dist[best] < 40) continue;
    // walk back, resample at 0.8 m, smooth, grade
    let pts = []; for (let k = best; k >= 0; k = prev[k]) pts.push([(ilo + floor(k / nj)) * S / NT * TAU, -HW + (k % nj) * S / NZ * W]); pts.reverse();
    for (let pass = 0; pass < 4; pass++) pts = pts.map((p, n) => n == 0 || n == pts.length - 1 ? p : [(pts[n - 1][0] + 2 * p[0] + pts[n + 1][0]) / 4, (pts[n - 1][1] + 2 * p[1] + pts[n + 1][1]) / 4]);
    const res = [pts[0]]; for (let n = 1; n < pts.length; n++) { const [t0, z0] = res[res.length - 1], [t1, z1] = pts[n], L = hypot((t1 - t0) * R, z1 - z0), m = floor(L / 0.8); for (let q = 1; q <= m; q++) res.push([t0 + (t1 - t0) * q / m, z0 + (z1 - z0) * q / m]); }
    const hs = res.map(([t, z]) => sample(HF, t, z)), mx = Math.tan(29 / 57.3) * 0.8;
    for (let pass = 0; pass < 40; pass++) for (let n = 1; n < hs.length; n++) { if (hs[n] - hs[n - 1] > mx) hs[n] = hs[n - 1] + mx; if (hs[n - 1] - hs[n] > mx) hs[n - 1] = hs[n] + mx; }
    for (let n = hs.length - 2; n >= 0; n--) if (hs[n] - hs[n + 1] > mx) hs[n] = hs[n + 1] + mx;
    { let cut = 0; for (let n = 0; n < res.length; n++) cut = max(cut, sample(HF, res[n][0], res[n][1]) - hs[n]); if (cut > 4) continue; } // a footpath follows the ground; one that would need a slot cut through a ridge is not a path
    const tr = { pts: res.map((p, n) => [p[0], p[1], hs[n]]), summit: [...res[res.length - 1], hs[hs.length - 1]], rests: [], side: st.side };
    for (let n = 75; n < res.length - 40; n += 75) tr.rests.push([...res[n], hs[n]]);
    TRAILS.push(tr);
    const stamp_ = (t, z, h, rad, edge) => { const ci = t / TAU * NT, cj = (z + HW) / W * NZ, ri = Math.ceil((rad + edge) / (TAU * R / NT)), rj = Math.ceil((rad + edge) / (W / NZ));
      for (let di = -ri; di <= ri; di++) for (let dj = -rj; dj <= rj; dj++) { const i = ((Math.round(ci) + di) % NT + NT) % NT, j = Math.round(cj) + dj; if (j < 0 || j > NZ) continue;
        const d = hypot((Math.round(ci) + di - ci) * TAU * R / NT, (j - cj) * W / NZ); for (const ii of i == 0 ? [0, NT] : [i]) { const a = ii * N1 + j; if (d < TRD[a]) { TRD[a] = d; TH[a] = h; } } } };
    tr.pts.forEach(([t, z, h]) => stamp_(t, z, h, 1.3, 2.2));
    stamp_(tr.summit[0], tr.summit[1], tr.summit[2], 7, 3); for (const r_ of tr.rests) stamp_(r_[0], r_[1], r_[2], 3.2, 2);
    for (const p of [tr.summit, ...tr.rests]) { p.rad = p === tr.summit ? 7 : 3.2; }
  }
  for (let a = 0; a < TRD.length; a++) if (TRD[a] < 4.5) { const t = floor(a / N1) / NT * TAU, z = -HW + (a % N1) / NZ * W; let r_ = 1.3; for (const tr of TRAILS) { if (hypot(wrap(t - tr.summit[0]) * R, z - tr.summit[1]) < 10) r_ = 7; for (const q of tr.rests) if (hypot(wrap(t - q[0]) * R, z - q[1]) < 5.5) r_ = max(r_, 3.2); }
    HF[a] = max(lerp(TH[a], HF[a], sm(0, 2.4, TRD[a] - r_)), HF[a] - 1.2); } // never a slot deeper than a step: where the grade would cut deeper the path keeps to the ground and climbs by stone steps
}
export function siteDist(t, z) { // returns [site, dist]
  let best = null, bd = 1e9;
  for (const s of sites) { const d = hypot(wrap(t - s.t) * R, z - s.z); if (d - s.r < bd) { bd = d - s.r; best = s; } }
  return [best, bd + best.r];
}
function terrainH(t, z) {
  let h = rawH(t, z);
  for (const s of sites) {
    const d = hypot(wrap(t - s.t) * R, z - s.z);
    if (d < s.r * 1.25) h = lerp(h, s.h, (1 - sm(s.r * 0.7, s.r * 1.25, d)) * sm(riverW(t) + 1, riverW(t) + 5, abs(z - riverZ(t))) * (STY == 1 && s.k == 'v' ? max(1 - sm(s.r * 0.45, s.r * 0.9, d), sm(2.5, 6, abs(z - pathZ(t)))) : 1)); // the path keeps its grade through a village's edge // a village levels its ground but never fills the riverbed
  }
  return h;
}

const N1 = NZ + 1;
export const HF = new Float32Array((NT + 1) * N1), GM = new Float32Array((NT + 1) * N1); // height, grass mask
const SP = new Float32Array((NT + 1) * N1 * 3), AUT = new Float32Array((NT + 1) * N1), SKY = new Float32Array((NT + 1) * N1);
function sample(a, t, z) {
  let u = ((t / TAU) % 1 + 1) % 1 * NT, v = clamp((z + HW) / W * NZ, 0, NZ - 1e-4);
  const i = floor(u), j = floor(v); u -= i; v -= j;
  const a0 = i * N1 + j, a1 = (i + 1) * N1 + j;
  return lerp(lerp(a[a0], a[a0 + 1], v), lerp(a[a1], a[a1 + 1], v), u);
}
export const terrain = (t, z) => sample(HF, t, z);
let FACETN = null;
export const grassMask = (t, z) => sample(GM, t, z);
export function ground(t, z) {
  let g = terrain(t, z);
  for (const d of decks) {
    if (abs(wrap(t - d.t)) * R < d.hw && z > d.z0 && z < d.z1) {
      const u = (z - d.z0) / (d.z1 - d.z0);
      g = max(g, lerp(d.h0, d.h1, u) + d.arch * (1 - (2 * u - 1) ** 2));
    }
  }
  return g;
}

let COL = null;
// the ground's painted tint at a point (its vertex colour), so the grass growing there takes exactly the ground's colour
export function groundCol(t, z) { if (!COL) return [1, 1, 1]; let u = ((t / TAU) % 1 + 1) % 1 * NT, v = clamp((z + HW) / W * NZ, 0, NZ - 1e-4); const i = floor(u), j = floor(v); u -= i; v -= j;
  const a0 = (i * N1 + j) * 3, a1 = ((i + 1) * N1 + j) * 3, o = [0, 0, 0]; for (let c = 0; c < 3; c++) o[c] = lerp(lerp(COL[a0 + c], COL[a0 + 3 + c], v), lerp(COL[a1 + c], COL[a1 + 3 + c], v), u); return o; }
// each reach its own turf: a golden meadow, the cool grey-green of the alpine pastures, the blue-green of the marsh, a warmer green
// under the maples, deep green by the lake (the bamboo reach and the autumn wood are tinted in the shader and by the leaf litter)
export const turfTone = t => { const bF = biome(t, 'meadow'), bA = biome(t, 'alpine'), bM = biome(t, 'marsh'), bZ = biome(t, 'maple'), o = [1, 1, 1];
  for (const [w, k] of [[bF, [1.08, 1.04, 0.78]], [bA, [0.86, 0.95, 1.7]], [bM, [0.8, 0.94, 1.55]], [bZ, [1.08, 0.97, 0.8]]]) for (let c = 0; c < 3; c++) o[c] *= lerp(1, k[c], w); return o; };
// ground under a tree or rock: bare litter instead of lawn, darkened toward the trunk, and no grass tufts growing through it
export function stamp(t, z, rad, dirt = 0.7, dark = 0.45) {
  const ci = ((t / TAU) % 1 + 1) % 1 * NT, cj = (z + HW) / W * NZ, ri = Math.ceil(rad / (TAU * R / NT)), rj = Math.ceil(rad / (W / NZ));
  for (let di = -ri; di <= ri; di++) for (let dj = -rj; dj <= rj; dj++) {
    const i = ((Math.round(ci) + di) % NT + NT) % NT, j = Math.round(cj) + dj; if (j < 0 || j > NZ) continue;
    const d = hypot((Math.round(ci) + di - ci) * TAU * R / NT, (j - cj) * W / NZ) / rad; if (d >= 1) continue;
    const k = (1 - d) * (1 - d) * (3 - 2 * (1 - d));
    for (const ii of i == 0 ? [0, NT] : [i]) { const a = ii * N1 + j; SP[a * 3] = max(SP[a * 3], min(1 - SP[a * 3 + 1] - SP[a * 3 + 2], dirt * k)); const s = 1 - dark * k * (STY == 1 ? 0.4 : 1); COL[a * 3] *= s; COL[a * 3 + 1] *= s; COL[a * 3 + 2] *= s; SKY[a] *= 1 - 0.7 * k * min(1, dark / 0.45); GM[a] *= 1 - 0.9 * k; } /* under a crown the ground sees little sky: it takes the shade in its sky light, not in its colour */
  }
}
// a painted grass texture (as the ground of The Witness is painted): a tileable sheet of short tapered blade strokes, mostly upright,
// in four close tones (grey: the ground colour tints it); its mipmaps melt the strokes into an even wash with distance
let GSTEX = null;
function grassStrokeTex() {
  if (GSTEX) return GSTEX; const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), r = rng(9191);
  x.fillStyle = 'rgb(214,214,214)'; x.fillRect(0, 0, n, n); x.lineCap = 'round';
  for (let i = 0; i < 3600; i++) { const px = r() * n, py = r() * n, L = 18 + 34 * r(), a = -Math.PI / 2 + (r() - 0.5) * 0.9, w = 2 + 3.5 * r(), v = floor([176, 200, 226, 250][floor(r() * 4)] + 6 * r()), bend = (r() - 0.5) * 0.5;
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { const x0 = px + ox, y0 = py + oy; if (x0 < -60 || x0 > n + 60 || y0 < -60 || y0 > n + 60) continue;
      x.strokeStyle = `rgb(${v},${v},${v})`; x.lineWidth = w; x.beginPath(); x.moveTo(x0, y0); x.quadraticCurveTo(x0 + Math.cos(a + bend) * L * 0.5, y0 + Math.sin(a + bend) * L * 0.5, x0 + Math.cos(a) * L, y0 + Math.sin(a) * L); x.stroke(); } }
  GSTEX = new T.CanvasTexture(c); GSTEX.wrapS = GSTEX.wrapT = T.RepeatWrapping; GSTEX.colorSpace = T.NoColorSpace; GSTEX.anisotropy = 8; GSTEX.needsUpdate = true; return GSTEX; }
export function buildTerrain(scene, tex) {
  for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) HF[i * N1 + j] = terrainH((i % NT) / NT * TAU, -HW + j / NZ * W);
  // low-poly hills: away from water, paths, villages and bridges the surface is laid onto a coarse triangulated lattice, so slopes read as big flat facets
  // climbable massing, after the way Minecraft builds hills out of blocks: high ground is broken into irregular cells (a jittered
  // Voronoi pattern ~9 m across, smaller in the stone forest), each levelled to a whole step of 2.6 m, so every hill is a stack of
  // flat shelves; neighbouring shelves meet in a rock riser whose width grows with the height difference, so small steps are
  // short ledges and big ones are steep ramps rather than sheer walls
  const TIER = (() => { if (STY != 1) return null; const O = Float32Array.from(HF), L = TAU * R, cells = {};
    { // slope limit for the shelves: no ground may stand more than tan(36°) per metre above any neighbour, so the stepped hills keep
      // a climbable overall grade (one or two shelves per cell) instead of stacking into a wall; peaks are lowered, never raised
      // the allowed grade varies from place to place (28°-50°), otherwise every peak is planed into the same perfect cone
      const dI = TAU * R / NT, dJ = W / NZ, at = (i, j) => (((i % NT) + NT) % NT) * N1 + j, KG = new Float32Array((NT + 1) * N1);
      for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) { const t = i / NT * TAU, z = -HW + j / NZ * W, x = R * cos(t), y = R * sin(t); KG[i * N1 + j] = Math.tan((39 + 14 * fbm(x * 0.03 + 5, y * 0.03, z * 0.03, 2) + 6 * noise(x * 0.09, y * 0.09 + 2, z * 0.09)) / 57.3); }
      const mI = dI, mJ = dJ, mD = hypot(dI, dJ);
      for (let pass = 0; pass < 6; pass++) for (const dir of [1, -1]) for (let ii = 0; ii < NT; ii++) { const i = dir > 0 ? ii : NT - 1 - ii; for (let jj = 0; jj <= NZ; jj++) { const j = dir > 0 ? jj : NZ - jj, a = at(i, j); let h = O[a];
        const kg = KG[a]; h = min(h, O[at(i - dir, j)] + mI * kg); if (j - dir >= 0 && j - dir <= NZ) { h = min(h, O[at(i, j - dir)] + mJ * kg, O[at(i - dir, j - dir)] + mD * kg); } if (j + dir >= 0 && j + dir <= NZ) h = min(h, O[at(i - dir, j + dir)] + mD * kg); O[a] = h; } }
      for (let j = 0; j <= NZ; j++) O[NT * N1 + j] = O[j]; }
    const sampleO = (t, z) => { let u = ((t / TAU) % 1 + 1) % 1 * NT, v = clamp((z + HW) / W * NZ, 0, NZ - 1e-4); const i = floor(u), j = floor(v); u -= i; v -= j; const a0 = i * N1 + j, a1 = ((i + 1) % (NT + 1)) * N1 + j; return lerp(lerp(O[a0], O[a0 + 1], v), lerp(O[a1], O[a1 + 1], v), u); };
    const hash = (x, y, k) => Math.abs(sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453) % 1, st = 3.2;
    const cell = (C, N, cx, cz) => { cx = ((cx % N) + N) % N; const key = C + ':' + cx + ':' + cz; let c = cells[key]; if (c) return c;
      const sx = (cx + 0.5 + 0.75 * (hash(cx, cz, C) - 0.5)) * (L / N), zc = (cz + 0.5 + 0.75 * (hash(cz, cx, C + 3) - 0.5)) * C - HW, tc = sx / R, oc = sampleO(tc, clamp(zc, -HW + 1, HW - 1));
      // in the stone forest some cells are lifted into flat-topped mesas, stepped like the rest so they can be climbed
      const rz_ = riverZ(tc), mz = biome(tc, 'maple') * sm(riverW(tc) + 10, riverW(tc) + 22, abs(zc - rz_)) * sm(10, 18, abs(zc - pathZ(tc))) * sm(HW - 6, HW - 16, abs(zc));
      const mesa = mz > 0.3 && hash(cx, cz, 21) < 0.42 ? (2 + floor(hash(cx, cz, 22) * 5)) * st : 0;
      c = cells[key] = { sx, z: zc, h: Math.round(oc / st) * st + mesa + 0.25 * (hash(cx, cz, 9) - 0.5), id: cx * 7919 + cz }; return c; };
    return (t, z) => { const C = lerp(8, 6.5, biome(t, 'maple')), N = Math.round(L / C), Cs = L / N, s = ((t / TAU) % 1 + 1) % 1 * L, cx = floor(s / Cs), cz = floor((z + HW) / C);
      // every nearby shelf contributes with a weight that falls off with how much farther it is than the nearest one; the weights are
      // continuous everywhere (unlike picking the two nearest, which jumps where the second-nearest changes), so there are no seams.
      // Shelves flagged as ramps have a soft fall-off and slope gently into their neighbours; the rest meet them in short cliffs
      const cs = [], ds_ = []; let d1 = 1e9;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const c = cell(C, N, cx + a, cz + b); let ds = s - c.sx; if (ds > L / 2) ds -= L; if (ds < -L / 2) ds += L; const d = hypot(ds, z - c.z); cs.push(c); ds_.push(d); if (d < d1) d1 = d; }
      let sw = 0, sh = 0; for (let k = 0; k < cs.length; k++) { const c = cs[k], kk = hash(c.id, 3, 5) < 0.3 ? 7 : 3.4, w = Math.exp(-(ds_[k] - d1) / kk); sw += w; sh += w * c.h; }
      return sh / sw; }; })();
  if (STY == 1) { const S = 6, O = Float32Array.from(HF), g = (ci, cj) => O[((ci * S) % NT) * N1 + min(NZ, cj * S)];
    for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) {
      const t = (i % NT) / NT * TAU, z = -HW + j / NZ * W, a = i * N1 + j, h = O[a], [s, sd] = siteDist(t, z);
      let m = sm(1.5, 5, h - waterLevel(t, z)) * sm(5, 11, abs(z - pathZ(t))) * sm(s.r * 1.1, s.r * 1.7, sd) * sm(12, 30, abs(wrap(t - TP)) * R) * sm(12, 30, abs(wrap(t - TD)) * R) * (1 - sm(TD - 0.02, TD + 0.05, t) * (1 - sm(TD + 0.5, TD + 0.62, t)));
      for (const b of bridges) m *= sm(10, 22, abs(wrap(t - b.t)) * R);
      m *= 1 - max(biome(t, 'meadow'), biome(t, 'marsh'));
      if (z < riverZ(t)) for (const f of falls) { const [zs] = tribSpan(f); if (z > zs - 4) m *= sm(4, 14, abs(wrap(t - f.t) * R - fallC(f, z))); } // stream gullies keep their full detail
      if (m <= 0) continue;
      const ci = floor(i / S), cj = floor(j / S), u = (i - ci * S) / S, v = (j - cj * S) / S, h00 = g(ci, cj), h10 = g(ci + 1, cj), h01 = g(ci, cj + 1), h11 = g(ci + 1, cj + 1);
      let hc; if ((ci * 7 + cj * 13) % 2) hc = u + v < 1 ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
      else hc = u > v ? h00 + (h10 - h00) * u + (h11 - h10) * v : h00 + (h01 - h00) * v + (h11 - h01) * u;
      const wT = sm(2.5, 6, h - waterLevel(t, z)) * sm(7, 14, abs(z - pathZ(t))) * (1 - gorgeM(t) * sm(riverW(t) + 30, riverW(t) + 6, abs(z - riverZ(t)))) * (1 - biome(t, 'bamboo')); // the karst towers of the bamboo reach keep their own rounded, wooded shapes
      HF[a] = lerp(h, TIER(t, z), m * wT); // (the coarse triangle lattice is gone: where it met the smooth ground it left rows of saw-teeth)
    } }
  if (STY == 1) carveTrails();
  // rock faces in big planes, as The Witness cuts its cliffs: steep ground away from paths, trails, water and works is laid on a coarse
  // lattice (8 cells, ~7 m) split along the same diagonal as the fine mesh, so each facet is exactly flat; a vertex is moved only when
  // every coarse cell round it is faceted, so the faceted ground meets the smooth ground along whole cell edges (no saw-teeth), and the
  // facets keep their own flat normals (set after the mesh is built: FACETN)
  FACETN = null; if (STY == 1 && !(typeof location != 'undefined' && /[?&]facet=0/.test(location.search))) { const S = 8, NCI = NT / S, NCJ = NZ / S, O = Float32Array.from(HF), cm = new Uint8Array(NCI * NCJ), at = (i, j) => O[((i % NT + NT) % NT) * N1 + j];
    for (let ci = 0; ci < NCI; ci++) for (let cj = 0; cj < NCJ; cj++) { const i0 = ci * S, j0 = cj * S, h00 = at(i0, j0), h10 = at(i0 + S, j0), h01 = at(i0, j0 + S), h11 = at(i0 + S, j0 + S), L = S * W / NZ;
      const sl = max(abs(h10 - h00), abs(h01 - h00), abs(h11 - h10), abs(h11 - h01), abs(h11 - h00) / 1.41) / L, t = (i0 + S / 2) / NT * TAU, z = -HW + (j0 + S / 2) / NZ * W, hm = (h00 + h10 + h01 + h11) / 4, [s_, sd_] = siteDist(t, z);
      if (sl < 0.5 || ((KTIER || KCOL) && biome(t, 'bamboo') > 0.2) || (STY == 1 && hypot(wrap(t - 3.013) * R, (z + 60) * 0.9) < 66) || hm < waterLevel(t, z) + 2.5 || abs(z - pathZ(t)) < 10 || trailDist(t, z) < 6 || sd_ < s_.r * 1.4 || abs(wrap(t - TP)) * R < 30 || abs(wrap(t - TD)) * R < 30 || abs(z) > HW - 6) continue;
      if (bridges.some(b => abs(wrap(t - b.t)) * R < 20) || (z < riverZ(t) && falls.some(f => abs(wrap(t - f.t)) * R < 16))) continue;
      cm[ci * NCJ + cj] = 1; }
    const isF = (ci, cj) => cj >= 0 && cj < NCJ && cm[(((ci % NCI) + NCI) % NCI) * NCJ + cj] == 1;
    FACETN = new Int32Array((NT + 1) * N1).fill(-1);
    for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) { const ci = floor(min(i, NT - 1) / S), cj = floor(min(j, NZ - 1) / S), cis = i % S == 0 ? [ci, ci - 1] : [ci], cjs = j % S == 0 && j > 0 ? [cj, cj - 1] : [cj];
      let all = true; for (const a_ of cis) for (const b_ of cjs) if (!isF(a_, b_)) all = false; if (!all) continue;
      const i0 = ci * S, j0 = cj * S, u = (i - i0) / S, v = (j - j0) / S, h00 = at(i0, j0), h10 = at(i0 + S, j0), h01 = at(i0, j0 + S), h11 = at(i0 + S, j0 + S), A = u + v <= 1;
      HF[i * N1 + j] = A ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v); FACETN[i * N1 + j] = (ci * NCJ + cj) * 2 + (A ? 0 : 1); } FACETN.S = S; FACETN.NCJ = NCJ; }
  { // baked sky visibility: from each vertex look out along 8 directions for the highest horizon (the floor of the drum rises away
    // from any point by d^2/2R, which counts too); valleys, the feet of slopes and gullies see less sky and take less sky light
    const dI = TAU * R / NT, dJ = W / NZ, steps = [1, 2, 4, 7, 12, 20, 32], dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) { const a = i * N1 + j, h = HF[a]; let occ = 0;
      for (const [di, dj] of dirs) { let mx = 0; for (const st of steps) { const jj = j + dj * st; if (jj < 0 || jj > NZ) break; const ii = (((i + di * st) % NT) + NT) % NT, d = hypot(di * st * dI, dj * st * dJ), e = (HF[ii * N1 + jj] - h + d * d / (2 * R)) / d; if (e > mx) mx = e; }
        occ += mx / Math.sqrt(1 + mx * mx); }
      SKY[a] = 1 - occ / dirs.length * 1.15; } }
    if (typeof location != 'undefined' && location.search.includes('skystat')) { const v = Array.from(SKY).sort((p, q) => p - q); console.log('SKYSTAT ' + [0.01, 0.05, 0.25, 0.5, 0.75, 0.95].map(q => v[floor(q * v.length)].toFixed(2)).join(' ')); }
  const pos = [], uv = [], col = [], idx = [], v = new T.Vector3(), dt = TAU / NT * R, dz = W / NZ;
  for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) {
    const t = (i % NT) / NT * TAU, tt = i / NT * TAU, z = -HW + j / NZ * W, a = i * N1 + j, h = HF[a];
    P(tt, z, h, v); pos.push(v.x, v.y, v.z); uv.push(i / NT * UN, z / 3.016);
    const hx = HF[((i + 1) % NT) * N1 + j] - HF[((i + NT - 1) % NT) * N1 + j], hz = HF[i * N1 + min(NZ, j + 1)] - HF[i * N1 + max(0, j - 1)];
    const slope = hypot(hx / (2 * dt), hz / (2 * dz));
    const x = R * cos(t), y = R * sin(t), n1 = noise(x * 0.3, y * 0.3, z * 0.3), n2 = fbm(x * 0.04 + 3, y * 0.04, z * 0.04, 3);
    const [s, sd] = siteDist(t, z);
    let pave = STY == 1 && s.k == 's' ? 1 - sm(3.4, 4.0, sd + 0.3 * n1) : 1 - sm(s.r * (s.k == 'v' ? 0.42 : 0.8), s.r * (s.k == 'v' ? 0.5 : 0.9), sd + n1); // (sty 1: the spoke towers stand in the grass on their own small plinth, no paved square round them)
    let dirt = 1 - sm(1.0, 2.3, abs(z - pathZ(t)) + 0.6 * n1);
    if (TRD) dirt = max(dirt, 1 - sm(1.0, 1.9, TRD[a] + 0.4 * n1));
    for (const b of bridges) { const ds = abs(wrap(t - b.t)) * R; if (ds < 3 && z > riverZ(t) - riverW(t) - 9 && z < pathZ(t)) dirt = max(dirt, 1 - sm(0.8, 1.8, ds + 0.4 * n1)); }
    if (s.k == 'v') dirt = max(dirt, (1 - sm(s.r * 0.6, s.r * 0.95, sd + 2 * n1)) * 0.75);
    const wl = waterLevel(t, z);
    dirt = max(dirt, (1 - sm(wl + 0.05, wl + (STY == 1 ? 0.4 : 0.55), h + 0.1 * n1)) * (STY == 1 ? 1 - sm(0.75, 1.1, slope) : 1)); /* grass runs nearly to the water, as on the banks of The Witness */ /* (a cliff goes straight into the water: no strip of earth, which on a steep face only shows as a row of yellow teeth) */
    let rock = sm(STY == 1 ? 1.15 : 0.6, STY == 1 ? 1.6 : 1.0, slope + 0.15 * n1) * (1 - biome(t, 'bamboo') * (STY == 1 ? 0.3 : 0.55 + 0.4 * sm(-0.1, 0.25, n2))); if (STY == 1) rock *= 1 - sm(0.78, 0.5, abs(wrap(t - 3))) * (1 - sm(8, 12, slope) * (1 - sm(52, 40, hypot(wrap(t - 3.013) * R, (z + 60) * 0.9)))); // (the marsh and lake reach: grass on its slopes, bare rock only on true cliffs; as the fragment's mar_) // Li River hills stay clothed in green, with bare limestone only in patches
    dirt *= 1 - pave; rock *= 1 - pave; rock *= 1 - dirt * (h < wl + 0.6 ? 0.3 : 1);
    const lkR = STY == 1 ? lake(t) : 0; // the reservoir's drawdown band: bare pale rock a couple of metres up from the waterline, as round any working reservoir
    if (lkR > 0.3) { const band = (1 - sm(wl + 1.1, wl + 1.6, h + 0.25 * n1)) * sm(wl - 0.6, wl - 0.1, h) * sm(0.12, 0.3, slope); dirt *= 1 - band; rock = max(rock, band); }
    const sum = pave + dirt + rock; if (sum > 1) { pave /= sum; dirt /= sum; rock /= sum; }
    SP[a * 3] = dirt; SP[a * 3 + 1] = rock; SP[a * 3 + 2] = pave; AUT[a] = autumn(t, z) * sm(wl + 0.02, wl + 0.35, h) * sm(18, 11, h - wl) * sm(1.5, 1.0, slope); /* only the valley floor and the lower slopes, where the maples stand */ /* the wood's floor, not the mountain tops (steep faces turn to rock in the shader anyway) */
    GM[a] = h < wl + (STY == 1 ? 0.3 : 0.3) ? 0 : max(0, 1 - 1.6 * (pave + dirt + rock)) * (STY == 1 ? sm(wl + 0.3, wl + 1.0, h) * 0.6 + 0.4 : 1); /* grass thins towards the water, not cut off a step short of it */
    const b = 0.86 + 0.5 * n2 + 0.06 * n1, wet = 1 - 0.45 * (1 - sm(wl - 0.2, wl + 0.5, h));
    const hh = h - lift(t, z), sn = sm(25, 31, hh + 5 * n2 + 2 * n1) * (1 - sm(0.9, 1.5, slope));
    { const hh = h - lift(t, z), bA = biome(t, 'alpine'), bF = biome(t, 'meadow'), bB = biome(t, 'bamboo'), bMp = biome(t, 'maple'), bMs = biome(t, 'marsh');
      const sn = bA * sm(30, 40, hh + 9 * n2 + 3 * n1) * (1 - sm(1.2, 1.9, slope));
      if (sn > 0.5) col.push(1.9, 1.95, 2.05);
      else if (STY == 1 && TERR && bF > 0.3 && abs(z - pathZ(t)) > 5.5 && abs(z - riverZ(t)) > riverW(t) + 8 && abs(z) < HW - 28) { const tr = terrace(t, z), k = 0.9 + 0.2 * tr[0]; // terraces: young rice greens, some plots flooded and holding the light, pale earth bunds
        GM[a] = tr[1] > 0.5 ? 0.7 : 0; if (tr[1] > 0.5) col.push(0.62, 0.95, 0.4); else if (tr[0] < 0.16) col.push(0.95, 1.12, 1.2); else if (tr[0] < 0.45) col.push(0.85 * k, 1.22 * k, 0.4 * k); else if (tr[0] < 0.8) col.push(1.05 * k, 1.3 * k, 0.48 * k); else col.push(1.2 * k, 1.25 * k, 0.5 * k); }
      else if (STY != 1 && bF > 0.3 && abs(z - pathZ(t)) > 6.5 && abs(z - riverZ(t)) > riverW(t) + 10.5 && abs(z) < HW - 40) { const pc = paddy(t, z), k = 0.8 + 0.4 * pc[0]; // plots of young rice in differing greens, a few flooded, earth bunds between
        if (pc[1] > 0.5) col.push(0.55, 0.47, 0.34); else if (pc[0] < 0.16) col.push(0.3, 0.42, 0.44); else col.push(0.95 * k, 1.25 * k, 0.5 * k); }
      else { const tv = jz(t) * (1 - sm(0.2, 2.2, h - wl)); // pale travertine rims around the colour pools
        col.push(b * wet * (0.9 + 0.2 * bF - 0.1 * bB + 0.06 * bMp - 0.08 * bMs - 0.1 * bA) * (1 + 0.75 * tv), b * wet * (0.98 + 0.12 * bF - 0.04 * bB - 0.02 * bMp - 0.12 * bMs - 0.08 * bA) * (1 + 0.6 * tv), b * wet * (0.88 - 0.2 * bF - 0.08 * bB - 0.08 * bMp - 0.25 * bMs + 0.06 * bA) * (1 + 0.3 * tv)); } }
    if (i < NT && j < NZ) { const c = a + N1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  COL = new Float32Array(col); if (STY == 1 && WASH > 0) for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) { // watercolour washes: broad soft patches of warmer and cooler, lighter and deeper green laid over the land, some tens of metres across, so a slope reads as painted in washes and not as one flat colour (the grass takes them too: groundCol)
    const t = (i % NT) / NT * TAU, z = -HW + j / NZ * W, x = R * cos(t), y = R * sin(t), a = (i * N1 + j) * 3, w1 = fbm(x * 0.022 + 5, y * 0.022, z * 0.022, 3), w2 = fbm(x * 0.05 - 17, y * 0.05, z * 0.05, 2), k = WASH;
    const warm = sm(-0.25, 0.35, w1), lt = 1 + k * (0.14 * w2 + 0.06 * (warm - 0.5)); COL[a] *= lt * (1 + k * 0.12 * (warm - 0.5)); COL[a + 1] *= lt; COL[a + 2] *= lt * (1 - k * 0.22 * (warm - 0.5)); }
  COL = new Float32Array(col); if (STY == 1) for (let i = 0; i <= NT; i++) { const tn = turfTone((i % NT) / NT * TAU); for (let j = 0; j <= NZ; j++) { const a = (i * N1 + j) * 3; COL[a] *= tn[0]; COL[a + 1] *= tn[1]; COL[a + 2] *= tn[2]; } }
  g.setAttribute('color', new T.BufferAttribute(COL, 3));
  g.setAttribute('splat', new T.BufferAttribute(SP, 3)); g.setAttribute('aut', new T.BufferAttribute(AUT, 1)); g.setAttribute('skyv', new T.BufferAttribute(SKY, 1));
  g.setIndex(idx); g.computeVertexNormals();
  const nr = g.attributes.normal;
  if (FACETN) { const ps = g.attributes.position, S = FACETN.S, NCJ = FACETN.NCJ, pA = new T.Vector3(), pB = new T.Vector3(), pC = new T.Vector3(), n = new T.Vector3(), cache = new Map(), vi = (i, j) => min(i, NT) * N1 + j;
    for (let a = 0; a < FACETN.length; a++) { const f = FACETN[a]; if (f < 0) continue; let q = cache.get(f);
      if (!q) { const c = f >> 1, ci = floor(c / NCJ), cj = c % NCJ, i0 = ci * S, j0 = cj * S, k = f & 1 ? [vi(i0 + S, j0 + S), vi(i0, j0 + S), vi(i0 + S, j0)] : [vi(i0, j0), vi(i0 + S, j0), vi(i0, j0 + S)];
        pA.fromBufferAttribute(ps, k[0]); pB.fromBufferAttribute(ps, k[1]); pC.fromBufferAttribute(ps, k[2]); q = n.crossVectors(pB.sub(pA), pC.sub(pA)).normalize().clone(); cache.set(f, q); }
      const sg = q.x * nr.getX(a) + q.y * nr.getY(a) + q.z * nr.getZ(a) < 0 ? -1 : 1; nr.setXYZ(a, q.x * sg, q.y * sg, q.z * sg); } } // each facet one flat plane of light
  for (let j = 0; j <= NZ; j++) {
    const a = j, b = NT * N1 + j, x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = hypot(x, y, z);
    nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l);
  }
  if (STY == 1) { // hills and cliffs are cut into big flat planes about 5 m across (the faceted rock of The Witness): steep ground takes the
    // normal of the coarse triangle it lies in, so it shades plane by plane and grass and rock part along the planes; only normals
    // change, the surface itself stays as it is (moving it onto the coarse lattice once left rows of saw-teeth where it met smooth ground)
    const S = 6, Pp = (i, j) => { const q = (min(NT, i) * N1 + min(NZ, j)) * 3; return [pos[q], pos[q + 1], pos[q + 2]]; }, fn = [0, 0, 0];
    const triN = (A, B, C) => { const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = C[0] - A[0], vy = C[1] - A[1], vz = C[2] - A[2]; let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; const l = hypot(x, y, z); if (l < 1e-6) { fn[0] = NaN; return; } x /= l; y /= l; z /= l; if (x * -A[0] + y * -A[1] < 0) { x = -x; y = -y; z = -z; } fn[0] = x; fn[1] = y; fn[2] = z; };
    for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) { const a = i * N1 + j, px = pos[a * 3], py = pos[a * 3 + 1], rl = hypot(px, py), up = (nr.getX(a) * -px + nr.getY(a) * -py) / rl; if (up > 0.95) continue;
      const t = (i % NT) / NT * TAU, z = -HW + j / NZ * W, h = HF[a], [s_, sd_] = siteDist(t, z);
      const w = sm(0.95, 0.82, up) * sm(1.2, 3, h - waterLevel(t, z)) * sm(2, 4, abs(z - pathZ(t))) * sm(s_.r * 1.05, s_.r * 1.4, sd_) * (TRD ? sm(1.5, 4, TRD[a]) : 1); if (w <= 0) continue;
      const ci = floor(i / S), cj = floor(j / S), u = (i - ci * S) / S, v = (j - cj * S) / S, i0 = ci * S, i1 = ci * S + S, j0 = cj * S, j1 = cj * S + S;
      if ((ci * 7 + cj * 13) % 2) { if (u + v < 1) triN(Pp(i0, j0), Pp(i1, j0), Pp(i0, j1)); else triN(Pp(i1, j1), Pp(i0, j1), Pp(i1, j0)); }
      else { if (u > v) triN(Pp(i0, j0), Pp(i1, j0), Pp(i1, j1)); else triN(Pp(i0, j0), Pp(i1, j1), Pp(i0, j1)); }
      if (fn[0] !== fn[0]) continue; const x = lerp(nr.getX(a), fn[0], w), y = lerp(nr.getY(a), fn[1], w), zz = lerp(nr.getZ(a), fn[2], w), l = hypot(x, y, zz); if (l > 1e-4) nr.setXYZ(a, x / l, y / l, zz / l); } } /* (a degenerate cell at the edge of the land keeps its smooth normal) */
  const mat = patch(new T.MeshStandardMaterial({ map: tex.grass_c, normalMap: tex.grass_n, roughness: 0.92, vertexColors: true, shadowSide: T.DoubleSide }), {
    key: 'terrain', noRim: 1, sky: true, macro: '1.; { float sn_ = smoothstep(1.5, 1.85, vColor.g); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.42, .44, .47), sn_); }',
    diffuse: `{ float hg_ = ${R.toFixed(1)} - length(vWp.xy); float uw_ = smoothstep(${(WATER + 0.05).toFixed(2)}, ${(WATER - 0.5).toFixed(2)}, hg_); float ca_ = pow(.5 + .5 * sin(vn_(vWp * 1.3 + uTime * .22) * 12.566), 6.) + .5 * pow(.5 + .5 * sin(vn_(vWp * 2.1 - uTime * .17) * 12.566), 6.); diffuseColor.rgb *= 1. + uw_ * ca_ * 1.3 * dayF(vWp) * insideF(vWp); }`,
    uniforms: { tGS: { value: grassStrokeTex() }, tC1: { value: tex.dirt_c }, tC2: { value: tex.rock_c }, tC3: { value: tex.slab_c }, tN1: { value: tex.dirt_n }, tN2: { value: tex.rock_n }, tN3: { value: tex.slab_n } },
    vpars: 'attribute vec3 splat; attribute float aut; varying vec3 vSplat, vWn; varying float vAut;\n', vert: 'vSplat = splat; vWn = normal; vAut = aut;',
    fpars: 'uniform sampler2D tC1, tC2, tC3, tN1, tN2, tN3; varying vec3 vSplat, vWn; varying float vAut; uniform sampler2D tGS;\n#define FLATT ' + (typeof location != 'undefined' && location.search.includes('flatt') ? '1.' : '0.') + '\n#define SMOOTHT ' + (SMOOTH ? '1.' : '0.') + '\n',
    fdefs: `
      vec4 gBw;
      // cliff rock is projected sideways (two vertical planes blended by the wall's facing) so it never stretches,
      // with tall dark weathering streaks and pale ledges like granite peaks in ink painting
      vec4 cliffRock(){
        float rr = length(vWp.xy), hg = ${R.toFixed(1)} - rr, s = atan(vWp.x, -vWp.y) * ${R.toFixed(1)};
        vec3 n = normalize(vWn); vec2 et = vec2(-vWp.y, vWp.x) / rr;
        float wt = abs(dot(n.xy, et)) + 1e-3, wz = abs(n.z) + 1e-3;
        vec3 a = TEXL(tC2, vec2(vWp.z, hg * .6) * .16).rgb * .6 + texture2D(tC2, vec2(vWp.z, hg * .6) * .045, uPaint * 2.5).rgb * .4;
        vec3 b = TEXL(tC2, vec2(s, hg * .6) * .16).rgb * .6 + texture2D(tC2, vec2(s, hg * .6) * .045, uPaint * 2.5).rgb * .4;
        vec3 c = (a * wt + b * wz) / (wt + wz);
        float l = dot(c, vec3(.3, .6, .1));
        float streak = vn_(vec3(s * .55, hg * .035, vWp.z * .55)) * .6 + vn_(vec3(s * 1.7, hg * .09, vWp.z * 1.7)) * .4;
        float ledge = smoothstep(.55, .9, vn_(vec3(s * .12, hg * .5, vWp.z * .12)));
        c = mix(vec3(l), c, .35) * vec3(1.06, 1., .92) * (.55 + .9 * smoothstep(.25, .75, streak)) * (1. + .3 * ledge);
        return vec4(c * 1.85, 1.);
      }
      // the cliff's bump detail uses the same sideways projection as its colour, so rock faces keep their relief instead of smearing
      vec4 cliffN(){ float rr = length(vWp.xy), hg = ${R.toFixed(1)} - rr, s = atan(vWp.x, -vWp.y) * ${R.toFixed(1)}; vec3 n = normalize(vWn); vec2 et = vec2(-vWp.y, vWp.x) / rr;
        float wt = abs(dot(n.xy, et)) + 1e-3, wz = abs(n.z) + 1e-3;
        vec4 a = texture2D(tN2, vec2(vWp.z, hg * .6) * .16), b = texture2D(tN2, vec2(s, hg * .6) * .16);
        vec4 m = (a * wt + b * wz) / (wt + wz); m.xy = (m.xy - .5) * 1.8 * (1. - .7 * uPaint) + .5; return m; }
      // painted strokes splatted one per cell of size S: tapered dabs turned to a direction that drifts slowly over the land
      void strokes(vec2 sp, float S, float fade, inout float lgt, inout float drk, inout float wm){
        if (fade <= 0.) return; vec2 cs = floor(sp / S);
        for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 c = cs + vec2(float(i), float(j)), h = fract(sin(vec2(dot(c, vec2(127.1, 311.7)), dot(c, vec2(269.5, 183.3))) + S) * 43758.5453);
          vec2 ce = (c + .2 + .6 * h) * S, d = sp - ce; float th = 6.2832 * vn_(vec3(ce * .03, 1.)) + (h.x - .5) * .7, ct = cos(th), st = sin(th); d = vec2(ct * d.x + st * d.y, -st * d.x + ct * d.y) / S;
          float L = .64 + .45 * h.y, W = .08 + .055 * h.x, u = d.x / L, m = (1. - smoothstep(.8, 1., length(vec2(u, d.y / (W * max(.05, 1. - .7 * u * u)))))) * fade, k = fract(h.x * 7.31 + h.y * 3.17);
          if (k < .3) lgt = max(lgt, m); else if (k < .55) drk = max(drk, m); else if (k < .7) wm = max(wm, m); } }
      vec4 splatC(vec2 uv){
        vec4 c0, c1, c2, c3; // (the photo textures only for the old look: the painted look never samples them)
        if (uPaint < .5) { c0 = mix(TEXL(map, uv), TEXL(map, uv * .28 + .37), .45) * vec4(.9, 1.08, .86, 1.);
          c1 = texture2D(tC1, uv) * vec4(.78, .74, .68, 1.); c2 = cliffRock(); c3 = texture2D(tC3, uv * vec2(.6, 1.2), uLook * 1.2) * (.9 + .2 * texture2D(tC2, uv * .07).g); }
        float w0 = max(0., 1. - vSplat.x - vSplat.y - vSplat.z); vec3 L = vec3(.3, .6, .1);
        vec4 pn_ = vec4(0.);
        if (uPaint > .5) {
          float b1 = vn_(vWp * .22), b2 = vn_(vWp * .9 + 5.), b3 = vn_(vWp * 2.6 + 9.);
          float rr = length(vWp.xy), hg = ${R.toFixed(1)} - rr, sA = atan(vWp.x, -vWp.y) * ${R.toFixed(1)};
          vec3 gA = vec3(.068, .09, .008), gB = vec3(.084, .104, .01), gC = vec3(.058, .084, .012); /* the warm olive of The Witness' turf, in soft lighter and darker swaths (the grass repeats these: veg.js TURFPATCH) */ /* olive, as the Witness' turf: not a lime green */
          vec3 g = mix(gA, gB, smoothstep(.4, .6, b1 * .85 + b2 * .15)); g = mix(g, gC, smoothstep(.6, .7, vn_(vWp * .07 + 21.)));
          // painted grass: short strokes of a lighter and a darker green laid in patches, so the ground reads as grass, not a flat sheet
          // fine strokes of grass a hand's width across, warped so they never line up with anything, gentle, and gone beyond ~30 m
          // hand-painted strokes (as on the ground of The Witness): long strokes about 1.5 m by a hand's width, their direction drifting
          // slowly across the land, in a lighter warm and a darker cool shade over the base; drawn crisp near by, merging into one wash far
          // off (each stroke fades as it shrinks under two pixels across, so the pattern never shimmers or moires into stripes)
          // strokes are splatted, one per ~1.1 m cell: each a tapered dab ~1.5 m long and a hand wide, turned to a direction that drifts
          // slowly over the land (rotating local coordinates, so no swirls), each in one of three shades or left out
          vec2 sp_ = vec2(sA, vWp.z); float lgt_ = 0., drk_ = 0., wm_ = 0.;
           // broad dabs of lighter, darker and warmer green, laid over
          // the painted grass sheet, at two scales and two turns (blended by slow noise, so no tiling shows); mipmapping melts it far off
          // (no painted strokes: the ground is a plain wash of colour; its life comes from the light, as in The Witness)
          { float dB_ = abs(mod(atan(vWp.x, -vWp.y) - 4.52 + 3.14159, 6.28318) - 3.14159); g = mix(g, g * vec3(1.22, 1.1, .62), smoothstep(.66, .3, dB_) * .85); } /* the bamboo reach: a sunny yellow-green */
          // the autumn wood's floor: fallen leaves in a few oranges, with darker bracken strokes
          float lf_ = vn_(vWp * .3 + 50.); /* broad patches, then the same painted strokes in oranges and gold */
          vec3 lit_ = mix(vec3(.33, .07, .007), vec3(.41, .12, .01), smoothstep(.3, .7, lf_)); lit_ = mix(lit_, vec3(.48, .2, .012), lgt_ * 0.); lit_ = mix(lit_, vec3(.24, .05, .008), drk_ * .7); lit_ = mix(lit_, vec3(.5, .28, .02), wm_ * .5 * (1. - lgt_));
          g = mix(g, lit_, smoothstep(.12, .4, vAut)); /* (no noise at the edge of the leaf litter: green patches inside the autumn wood broke its one colour) */
          c0 = vec4(g * 2.1, 1.);
          c1 = vec4(mix(mix(vec3(.245, .222, .182), vec3(.285, .258, .208), smoothstep(.2, .8, vn_(vWp * .06 + 9.))) * (.8 + .28 * smoothstep(.3, .7, vn_(vWp * .35 + 4.)) + .08 * smoothstep(.35, .65, vn_(vWp * 1.1 + 8.))), /* a trodden grey-buff earth, not a yellow band: soft hollows and worn patches a metre or two across, the only texture the light needs */ lit_ * 1.7, smoothstep(.15, .6, vAut)), 1.); /* (only a slow drift of tone over tens of metres: no patches) */ /* under the autumn wood, bare ground is leaf litter too */
          float st = hg * .14 + (vn_(vec3(sA * .03, 0., vWp.z * .03)) - .5) * 1.2, bd = floor(st), hb = fract(sin(bd * 12.9898) * 43758.5);
          // rock strata: horizontal beds of a few metres, each its own shade of grey, ochre or buff, a dark seam under each bed
          vec3 rk = mix(mix(vec3(.25, .25, .25), vec3(.36, .29, .2), smoothstep(.3, .7, hb)), vec3(.42, .39, .33), step(.78, hb));
          rk *= 1. - .35 * (1. - smoothstep(.0, .09, fract(st))) - .12 * smoothstep(.85, 1., fract(st));
          c2 = vec4(rk, 1.);
          c3 = vec4(mix(vec3(.47, .44, .38), vec3(.5, .465, .4), smoothstep(.2, .8, vn_(vWp * .05 + 21.))), 1.);
          { vec2 q_ = vec2(atan(vWp.x, -vWp.y) * 260., vWp.z) / vec2(1.15, .8); q_.x += floor(q_.y) * .5; vec2 id_ = floor(q_), f_ = fract(q_); float hs_ = fract(sin(dot(id_, vec2(12.99, 78.23))) * 43758.5), e_ = min(min(f_.x, 1. - f_.x) * 1.15, min(f_.y, 1. - f_.y) * .8);
            c3.rgb *= (.95 + .1 * hs_) * mix(.7, 1., smoothstep(.012, .03, e_)); } /* the yards are paved: courses of flagstones, each its own shade, with thin dark joints */
          pn_ = vec4(b2, vn_(vWp * .9 + 31.), vn_(vWp * .9 + 47.), vn_(vWp * .9 + 63.)) * .55;
        }
        float lk_ = .35 * (1. - .5 * uLook) * (1. - .6 * uPaint); vec4 m = vec4(w0 + dot(c0.rgb, L) * lk_, vSplat.x + dot(c1.rgb, L) * lk_, vSplat.y + dot(c2.rgb, L) * lk_, vSplat.z + dot(c3.rgb, L) * lk_); if (uPaint > .5) m = vec4(w0, vSplat) + pn_; m *= step(.004, vec4(w0, vSplat));
        float mx = max(max(m.x, m.y), max(m.z, m.w)) - mix(.14, .025, uPaint);
        gBw = max(m - mx, 0.); gBw /= max(gBw.x + gBw.y + gBw.z + gBw.w, 1e-4);
        #ifdef USE_COLOR
        if (uPaint > .5) { vec3 vn3_ = max(vColor.rgb, vec3(.2)); float vl_ = dot(vColor.rgb, vec3(.3333)); c1.rgb *= vl_ / vn3_; c3.rgb *= vl_ / vn3_; } // (the earth of the paths and the paving keep their own colour: the meadow's yellow tint in the vertex colour is the grass's, not theirs)
        #endif
        vec4 out_ = c0 * gBw.x + c1 * gBw.y + c2 * gBw.z + c3 * gBw.w;
        if (uPaint > .5) { float u_ = mod(atan(vWp.x, -vWp.y) / ${TAU.toFixed(6)}, 1.) * ${(1920/6).toFixed(1)}, v_ = (vWp.z + ${HW.toFixed(1)}) / ${W.toFixed(1)} * ${(208/6).toFixed(1)};
          vec2 ce_ = floor(vec2(u_, v_)), f_ = fract(vec2(u_, v_)); float par_ = mod(ce_.x * 7. + ce_.y * 13., 2.), tri_ = par_ > .5 ? step(1., f_.x + f_.y) : step(f_.y, f_.x);
          float hs_ = SMOOTHT > .5 ? vn_(vWp * .12 + 7.) : fract(sin(dot(ce_ + tri_ * vec2(.37, .71), vec2(12.9898, 78.233))) * 43758.5453); // smooth look: no per-triangle tint float fl_ = 1. - smoothstep(.93, .99, dot(normalize(vWn), vec3(normalize(-vWp.xy), 0.))); out_.rgb *= 1. + (hs_ - .5) * .4 * fl_ * smoothstep(.55, .8, dot(normalize(vWn), vec3(normalize(-vWp.xy), 0.))); // facet tint only on gentle ground
          #ifdef USE_COLOR
          { vec3 upW_ = vec3(normalize(-vWp.xy), 0.); float up_ = dot(normalize(vWn), upW_) + (vn_(vWp * .35) - .5) * .06; // material follows the smooth slope, so grass/rock/snow edges are curves, not saw-teeth of single triangles
            float hgS_ = ${R.toFixed(1)} - length(vWp.xy), thS_ = atan(vWp.x, -vWp.y), dA_ = abs(mod(thS_ - .22 + 3.14159, 6.28318) - 3.14159), alp_ = smoothstep(.8, .45, dA_);
            float dB_ = abs(mod(thS_ - 4.52 + 3.14159, 6.28318) - 3.14159), bam_ = smoothstep(.66, .3, dB_); // the karst towers by the bamboo are clothed in green, with rock only on the sheerest faces
            float mar_ = smoothstep(.78, .5, abs(mod(thS_ - 3. + 3.14159, 6.28318) - 3.14159)); /* (the marsh: its slopes stay grass, rock only on true cliffs) */ float rockF_ = max(1. - smoothstep(.7 - .5 * bam_ - .7 * mar_ , .76 - .5 * bam_ - .7 * mar_, up_), bam_ * smoothstep(5., 7., hgS_) * (1. - smoothstep(.93, .965, up_))) * (gBw.x + gBw.z), /* (the karst's flanks under their boulders a dark cleft-stone, so no lit hill skin shows between them) */ snowLine_ = mix(1e3, 21. + 6. * (hs_ - .5) + 6. * vn_(vWp * .03) + 5. * (vn_(vWp * .21 + 13.) - .5), alp_), /* (a ragged edge: no smooth cream contour) */ snow_ = smoothstep(snowLine_ - .8, snowLine_ + .8, hgS_) * smoothstep(.3, .38, up_ + .25 * step(snowLine_ + 14., hgS_)) * (gBw.x + gBw.z); // snow lies on every face it can hold on above the snow line, and caps the summits
            // slate in the snowy range, warm grey elsewhere; linear values, so they read as mid-dark rock after the light
            // rock faces are banded by height, like the 3.2 m terraces they are the risers of, so steep faces read as strata, not as vertical streaks
            float bdF_ = hgS_ / (3.2 + 2.4 * vn_(vWp * .02 + 3.)) + 1.2 * vn_(vWp * .04), bdH_ = fract(sin(floor(bdF_) * 12.9898) * 43758.5); // beds of uneven thickness that wander, so slopes never read as a striped cone
            float fh_ = .5; // (a tone per plane taken from the interpolated normal striped the seams: plain stone)
            vec3 rkT_ = mix(mix(vec3(.2, .188, .17), vec3(.15, .132, .1), bam_), vec3(.11, .12, .14), alp_) * (.84 + .3 * fh_); /* (the karst: a warm mid grey, each facet a shade of its own) */ /* (the karst face behind its blocks a dark warm stone: the gaps between them read as clefts, not a smooth blue-grey wall) */
            out_.rgb = mix(out_.rgb, rkT_ / max(vColor.rgb, vec3(.2)), rockF_);
            out_.rgb = mix(out_.rgb, vec3(.7, .74, .8) * (.94 + .06 * hs_) / max(vColor.rgb, vec3(.2)), snow_); /* (snow a soft blue-white, below paper white: it no longer glares as a flat sheet from across the drum) */ }
          #endif
          }
        if (uPaint > .5) { float pe_ = smoothstep(.18, .45, vSplat.x) * (1. - smoothstep(.62, .92, vSplat.x)); out_.rgb *= 1. - .3 * pe_; } // the path's edge: a band of darker, damp, trodden earth where it meets the grass
        return out_;
      }
      vec4 splatN(vec2 uv){
        if (uPaint > .5) return vec4(.5, .5, 1., 1.);
        return texture2D(normalMap, uv) * gBw.x + texture2D(tN1, uv) * gBw.y + cliffN() * gBw.z + texture2D(tN3, uv * vec2(.6, 1.2)) * gBw.w;
      }`,
    frag: s => {
      s.fragmentShader = s.fragmentShader
        .replace('#include <map_fragment>', T.ShaderChunk.map_fragment.replace('texture2D( map, vMapUv )', 'splatC( vMapUv )'))
        .replace('#include <normal_fragment_maps>', (STY == 1 ? '' : T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'splatN( vNormalMapUv )')) /* (sty 1: no bump maps on the land, only its true facets) */ + '\n if (uPaint > .5 && FLATT > .5) { vec3 fn_ = cross(dFdx(vViewPosition), dFdy(vViewPosition)); if (dot(fn_, fn_) > 1e-14) normal = normalize(fn_); }\n');
    },
  });
  // split into sectors that share the vertex buffers, so only the part of the ring in view is drawn
  const NC = 32, per = NT / NC, group = new T.Group(), c = new T.Vector3();
  for (let k = 0; k < NC; k++) {
    const cg = new T.BufferGeometry(); for (const n in g.attributes) cg.setAttribute(n, g.attributes[n]);
    cg.setIndex(new T.BufferAttribute(new Uint32Array(idx.slice(k * per * NZ * 6, (k + 1) * per * NZ * 6)), 1));
    P((k + 0.5) / NC * TAU, 0, 18, c); cg.boundingSphere = new T.Sphere(c.clone(), 125);
    const mesh = new T.Mesh(cg, mat); mesh.receiveShadow = true; mesh.castShadow = true; group.add(mesh);
  }
  { // end faces of the soil bed: from the land surface down to the drum floor, so the ground never shows as a shell through the glazed end walls
    const pos = [], idx = [], col = [], v = new T.Vector3(), n = NT / 4;
    for (const sz of [-1, 1]) { const b0 = pos.length / 3;
      for (let i = 0; i <= n; i++) { const t = i / n * TAU, h = terrain(t, sz * HW); for (const [hh, c] of [[h, [0.3, 0.22, 0.14]], [h - 2.5, [0.22, 0.16, 0.1]], [-4.5, [0.12, 0.09, 0.07]]]) { P(t, sz * HW, hh, v); pos.push(v.x, v.y, v.z); col.push(...c); }
        if (i < n) for (let k = 0; k < 2; k++) { const a = b0 + i * 3 + k, b = a + 3; sz > 0 ? idx.push(a, a + 1, b, b, a + 1, b + 1) : idx.push(a, b, a + 1, b, b + 1, a + 1); } } }
    const eg = new T.BufferGeometry(); eg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); eg.setAttribute('color', new T.Float32BufferAttribute(col, 3)); eg.setIndex(idx); eg.computeVertexNormals();
    const em = new T.Mesh(eg, patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 1, side: T.DoubleSide }), { key: 'soilEnd' })); em.receiveShadow = true; group.add(em);
  }
  scene.add(group);
  return group;
}

// streaky foam: fbm stretched along u, tileable
export function foamTex() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), im = x.createImageData(n, n), d = im.data;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = i / n * TAU, b = j / n * TAU, X = cos(a) * 0.9, Y = sin(a) * 0.9, Z = cos(b) * 5, W2 = sin(b) * 5;
    const f = fbm(X + W2 * 0.31, Y + Z * 0.27, Z * 0.6 + W2 * 0.5 + X, 5) + 0.35 * fbm(X * 4 + 3, Y * 4 + W2, Z * 2, 3);
    const v = sm(0.02, 0.32, f) * 255, k = (j * n + i) * 4; d[k] = d[k + 1] = d[k + 2] = v; d[k + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8;
  return t;
}

export function buildWater(scene, tex, foam) {
  const n = NT / 2, m = 40, pos = [], uv = [], col = [], dep = [], flow = [], idx = [], v = new T.Vector3();
  const push = (t, z, u, w, fl, lvO) => {
    const lv = lvO ?? WATER + min(lift(t, z), riverLift(norm(t))); // (never the bank's rise: by the pump station the mesh's outer edge reached the tableland's lift and stood up into the hill)
    P(t, z, lv, v); pos.push(v.x, v.y, v.z); uv.push(u, w);
    const d = lv - terrain(t, z), ab = 1 - Math.exp(-max(d, 0) * 0.9);
    dep.push(d); flow.push(fl);
    const ab2 = 1 - Math.exp(-max(d, 0) * 0.45);
    const jq = jz(t);
    col.push(lerp(0.07, 0.004, ab2) * (1 - 0.5 * jq), lerp(0.3, 0.05, ab2) * (1 + 0.5 * jq), lerp(0.24, 0.06, ab2) * (1 + 2.2 * jq), d < -0.02 ? 0 : sm(-0.02, 0.9, d) * lerp(0.3, 0.96, ab2));
  };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const t = i / n * TAU, w0 = riverW(t), w = w0 + 3.5 + (STY == 1 ? 20 * lake(t) : 0), q = j / m * 2 - 1; // over the reservoir the water sheet runs wide and the hillsides decide where the shore is
    push(t, riverZ(t) + q * w, i / n * 272, q * w / 6, (0.25 + 1.5 / w0 + min(3.2, abs(riverLift(t + 0.006) - riverLift(t - 0.006)) * 3.2) + (STY == 1 ? 1.5 * gorgeM(t) : riverLift(t) > 0.05 && riverLift(t) < LIFT - 0.5 ? 0.9 : 0)) * (1 - 0.75 * q * q));
    const dP = abs(wrap(t - TP)) * R, dD = wrap(t - TD) * R, zq = riverZ(t) + q * w; // no river surface inside the pump wall, nor inside the dam's lock chamber (it has its own water)
    if (i < n && j < m && !(dP < 4.5) && !(wrap(t - TP) * R > -13 && wrap(t - TP) * R < 1 && abs(zq - riverZ(TP)) < 3.6) && !(dD > -6 && dD < 8 && abs(zq - riverZ(TD) + 9.6) < 3.6)) { const a = i * (m + 1) + j, c = a + m + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  for (const f of falls) {
    const [zs, z0] = tribSpan(f), z1 = riverZ(f.t) - riverW(f.t) * 0.5, base = pos.length / 3, nz = Math.ceil((z1 - zs) / 0.5), mm = 6;
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= mm; j++) {
      const z = zs + 0.25 + (z1 - zs - 0.25) * i / nz, q = j / mm * 2 - 1, wd = (1.7 + 1.3 * sm(z0 - 12, z0, z)) * (f === falls[0] ? 2.6 : 1), off = fallC(f, z) + q * (wd + 0.3), lv = tribAt(f, z) ?? WATER + riverLift(f.t), drop = abs((tribAt(f, z - 1) ?? lv) - (tribAt(f, z + 1) ?? lv)) / 2;
      push(f.t + off / R, z, z / 6, off / 6, (0.5 + min(2.6, drop * 2.4)) * (1 - 0.4 * q * q), lv + 0.12 * min(1, drop));
      if (i < nz && j < mm) { const a = base + i * (mm + 1) + j, c = a + mm + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 4));
  g.setAttribute('aDepth', new T.Float32BufferAttribute(dep, 1));
  g.setAttribute('aFlow', new T.Float32BufferAttribute(flow, 1));
  g.setIndex(idx); g.computeVertexNormals();
  const mat = patch(new T.MeshStandardMaterial({ vertexColors: true, transparent: true, roughness: 0.04, metalness: 0, side: T.DoubleSide, normalMap: tex.water1_n, normalScale: new T.Vector2(0.55, 0.55), depthWrite: false, envMapIntensity: 0.2 }), {
    key: 'water', noMist: true,
    uniforms: { tN2: { value: tex.water2_n }, tFoam: { value: foam }, uRefl: REFL.tex, uRefVP: REFL.vp, uReflK: REFL.k, uRefP0: REFL.p0, uRefN: REFL.n, uSsr: REFL.ssr, tScene: REFL.sc, tDepth: REFL.sd, uRes: REFL.res, uSVP: REFL.svp, uNF: REFL.nf },
    vpars: 'attribute float aDepth, aFlow; varying float vDp, vFl;\n', vert: 'vDp = aDepth; vFl = aFlow; { float tb_ = clamp(aFlow - .7, 0., 2.6), la_ = atan(position.x, -position.y) * 260.; transformed += normalize(vec3(-position.xy, 0.)) * (.028 * sin(la_ * .45 + position.z * .6 + uTime * 1.1) + .02 * sin(position.z * .9 - la_ * .3 + uTime * .8)) * smoothstep(.2, 1.2, aDepth); transformed += normalize(vec3(-position.xy, 0.)) * tb_ * (.09 * sin(la_ * .9 - uTime * 4.6) + .06 * sin(la_ * 1.7 + position.z * 1.3 - uTime * 6.8) + .05 * sin(position.z * 2.1 + la_ * .5 + uTime * 3.7)); }',
    fpars: 'varying float vDp, vFl; uniform sampler2D tN2, tFoam, uRefl; uniform mat4 uRefVP; uniform float uReflK, uSsr; uniform vec3 uRefP0, uRefN, uNF; uniform sampler2D tScene, tDepth; uniform vec2 uRes; uniform mat4 uSVP;\n',
    fdefs: `
      // two-phase advection along the stream (u), so the surface really travels instead of sliding in place
      vec4 flowS(sampler2D s, vec2 uv, float sc, float sp){
        float p0 = fract(uTime * .11 * sp), p1 = fract(uTime * .11 * sp + .5); vec2 fl = vec2(vFl * 2.4, 0.);
        return mix(texture2D(s, uv * sc - fl * p0), texture2D(s, uv * sc + vec2(.37, .61) - fl * p1), abs(2. * p0 - 1.));
      }
      // depth buffer value -> view distance (uNF.z = 1 when the buffer is reversed)
      float linZ(float d){ return uNF.z > .5 ? uNF.x * uNF.y / (uNF.x + d * (uNF.y - uNF.x)) : uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
      // screen-space reflection: march the mirrored view ray through the frame that is already drawn; rgb = colour, a = confidence
      float gDbg = 0., gHz_ = 0., gT_ = 0.; vec2 gUv_ = vec2(0.);
      // screen-space reflection: walk the mirrored view ray across the finished frame in even screen steps; rgb = colour, a = confidence
#define SSRMISS ${SSRMISS_}.
#define SSRD ${typeof location != 'undefined' && /[?&]ssrd=1/.test(location.search) ? 1 : 0}.
      vec4 ssr(vec3 ro, vec3 rd, float jit){
        vec4 h0 = uSVP * vec4(ro, 1.); float tm = 420.; vec4 h1 = uSVP * vec4(ro + rd * tm, 1.);
        if (h1.w < .2) { tm *= (h0.w - .2) / max(h0.w - h1.w, 1e-3); h1 = uSVP * vec4(ro + rd * tm, 1.); }
        float k0 = 1. / h0.w, k1 = 1. / h1.w; vec2 p0 = h0.xy * k0, p1 = h1.xy * k1, dp = p1 - p0;
        // stop where the ray leaves the screen
        float se = 1.; if (abs(dp.x) > 1e-5) se = min(se, ((dp.x > 0. ? 1. : -1.) - p0.x) / dp.x); if (abs(dp.y) > 1e-5) se = min(se, ((dp.y > 0. ? 1. : -1.) - p0.y) / dp.y);
        const int N = 64; float ds = se / float(N), sPrev = 0., zPrev = h0.w, sHit = -1., s = ds * (.3 + .7 * jit);
        bool bh = false; // (the ray is already behind something it passed)
        for (int i = 0; i < N; i++) {
          float zr = 1. / mix(k0, k1, s), zs = linZ(texture2D(tDepth, (p0 + dp * s) * .5 + .5).r);
          if (zs < zr - .04 - .002 * zr) { if (!bh) {
              // where the ray first went behind the drawn surface, found by halving the step, and the hit judged there: whether a ray
              // counts as hitting no longer depends on where its coarse steps happened to land, so neighbouring pixels agree and the
              // edges of the mirrored banks and arches come out clean instead of in stairs and combs
              float a = sPrev, b = s; for (int j = 0; j < 7; j++) { float m = .5 * (a + b), zm = 1. / mix(k0, k1, m); if (linZ(texture2D(tDepth, (p0 + dp * m) * .5 + .5).r) < zm - .04 - .002 * zm) b = m; else a = m; }
              float zb = 1. / mix(k0, k1, b), za = 1. / mix(k0, k1, a), zsb = linZ(texture2D(tDepth, (p0 + dp * b) * .5 + .5).r);
              if (zb - zsb < abs(zr - zPrev) + mix(1.2, .25, uPaint) + mix(.04, .006, uPaint) * zb) { sHit = b; sPrev = a; break; } } /* (the thickness allowed is the depth one coarse step covers, as before the search: the halved interval's own is near nothing, and rays grazing a thin edge flickered between hit and miss) */
            bh = true; }
          else bh = false;
          sPrev = s; zPrev = zr; s += ds;
        }
        vec2 uv;
        if (sHit > 0.) { float a = sPrev, b = sHit; for (int i = 0; i < 9; i++) { float m = .5 * (a + b); if (linZ(texture2D(tDepth, (p0 + dp * m) * .5 + .5).r) < 1. / mix(k0, k1, m)) b = m; else a = m; } uv = (p0 + dp * b) * .5 + .5; gT_ = tm * k1 * b / mix(k0, k1, b); }
        else { if (uPaint > .5 && SSRMISS < .5) return vec4(0.); float sx = se * .96; uv = (p0 + dp * sx) * .5 + .5; if (linZ(texture2D(tDepth, uv).r) < 1. / mix(k0, k1, sx) - 5.) return vec4(0.); gUv_ = uv; gHz_ = linZ(texture2D(tDepth, uv).r); gT_ = tm * k1 * sx / mix(k0, k1, sx); return vec4(min(texture2D(tScene, uv).rgb, vec3(24.)), (se < .999 ? .75 : 1.) * mix(1., .8, uPaint)); } // ran out of screen or distance: take the background it was heading for
        gDbg = sHit > 0. ? 1. : 2.; gUv_ = uv; gHz_ = linZ(texture2D(tDepth, uv).r);
        float ef = smoothstep(0., .06, uv.x) * smoothstep(1., .94, uv.x) * smoothstep(0., .04, uv.y) * smoothstep(1., .9, uv.y);
        return vec4(min(texture2D(tScene, uv).rgb, vec3(24.)), ef);
      }
      vec4 gWp_ = vec4(0.); float gFoam_ = 0., pRefl_ = 0., gBand_ = 0.; vec3 pRc_ = vec3(0.);
      vec4 waterN(vec2 uv){ return mix(flowS(normalMap, uv, .55, 1.) * .5 + flowS(tN2, uv, 1.7, 1.35) * .5, vec4(.5, .5, 1., 1.), .65 * uPaint); }`,
    diffuse: `if (uSsr > .5) { float sd_ = texture2D(tDepth, gl_FragCoord.xy / uRes).r; if (uNF.z > .5 ? gl_FragCoord.z < sd_ : gl_FragCoord.z > sd_) discard; }
    { float edge_ = 1. - smoothstep(.0, .32, vDp);
      float st_ = flowS(tFoam, vMapUvW, 1.1, 1.2).r * .6 + flowS(tFoam, vMapUvW, 2.9, 1.6).r * .4;
      float foam_ = clamp(edge_ * smoothstep(.2, .55, st_ + edge_ * .35) + smoothstep(.7, 2.2, vFl) * smoothstep(.3, .68, st_ * .65 + .5 * vn_(vWp * 1.3 + vec3(uTime * .9, uTime * .7, uTime * 1.3))), 0., 1.) * step(-.02, vDp);
      if (uPaint > .5) { float rg_ = (vn_(vWp * .7 + vec3(uTime * .05)) - .5) * .5 + (vn_(vWp * 2.3) - .5) * .15, d_ = vDp + rg_ * (.3 + .5 * vDp);
        // depth reads as colour in painted bands: a pale shelf where the bed shows, then teal, blue, and a deep navy over the drowned valley floor;
        // each band edge is ragged, and the deepest band only exists where the water really is deep (the reservoir), so depth is legible from the bank
        vec3 wc_ = mix(vec3(.26, .46, .44), vec3(.1, .31, .36), smoothstep(.4, .47, d_)); wc_ = mix(wc_, vec3(.05, .19, .28), smoothstep(1.4, 1.52, d_));
        wc_ = mix(wc_, vec3(.035, .15, .32), smoothstep(3.4, 3.6, d_ + rg_ * 2.)); wc_ = mix(wc_, vec3(.018, .075, .19), smoothstep(6.8, 7.1, d_ + rg_ * 3.)); wc_ = mix(wc_, vec3(.5, .74, .8), smoothstep(1.1, 2.4, vFl) * .35);
        float a0_ = diffuseColor.a; diffuseColor.rgb = wc_; diffuseColor.a = mix(.42, .97, smoothstep(.15, 3.2, d_)) * step(.004, a0_);
        float brk_ = step(.42, vn_(vWp * .22 + 13.)), calm_ = 1. - smoothstep(.55, 1.1, vFl);
        float ring_ = step(vDp + rg_ * .2, .07) * mix(1., brk_ * .0, calm_) + step(abs(fract(vDp * 2.4 - uTime * .1 + rg_ * .8) - .5), .06) * step(vDp, .55) * step(.6, vn_(vWp * .5 + vec3(0., uTime * .2, 0.))) * (1. - .7 * calm_);
        // calm reaches: long pale streaks drawn out along the current, drifting downstream, instead of speckle
        float sk_ = vn_(vec3(vMapUvW.x * .9 - uTime * .12, vMapUvW.y * 5.5, 3.)) * .7 + vn_(vec3(vMapUvW.x * 2.3 - uTime * .2, vMapUvW.y * 11., 9.)) * .3;
        wc_ = mix(wc_, wc_ * 1.18 + .03, smoothstep(.6, .7, sk_) * calm_ * .8);
        if (uSsr > .5) { // where anything stands in the water (piers, hulls, rocks, walls) the water piles up white against it, with a ripple ring pulsing out
          float gap_ = linZ(texture2D(tDepth, gl_FragCoord.xy / uRes).r) - linZ(gl_FragCoord.z), wob_ = vn_(vWp * 1.7 + vec3(uTime * .6, 0., uTime * .4));
          ring_ += (step(gap_ + rg_ * .3, mix(.32 + .18 * wob_, .05 + .04 * wob_, calm_)) + .7 * (1. - .8 * calm_) * step(abs(gap_ - (.75 + .35 * fract(uTime * .35 + wob_))), .07) * step(.5, vn_(vWp * 3. + uTime))) * step(.1, vDp) * step(gap_ * 2. + .15, vDp); } /* (still water only laps a thin line round what stands in it: a wide white collar is for the rapids) */ // only round things standing in the water: the sloping bed itself is never nearer than its own depth
        float str_ = smoothstep(.74, .77, st_) * mix(.15, .55, smoothstep(.3, 1., vFl)) * (1. - calm_) + smoothstep(.7, 2.2, vFl) * smoothstep(.5, .56, st_) + smoothstep(1.3, 2.6, vFl) * smoothstep(.3, .42, st_ + .1 * sin(vMapUvW.x * 9. + uTime * 6.));
        foam_ = clamp(ring_ + str_, 0., 1.) * step(-.02, vDp); gFoam_ = foam_; gWp_ = vec4(mix(wc_, vec3(.86, .92, .9), foam_ * .92), max(diffuseColor.a, foam_ * .95)); }
      diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .86, .86), foam_ * .9); diffuseColor.a = max(diffuseColor.a, foam_ * .92); }`,
    light: `{ float fr_ = .025 + .975 * pow(1. - max(dot(normal, geometryViewDir), 0.), 5.);
      vec3 rw_ = normalize((vec4(reflect(-geometryViewDir, normal), 0.) * viewMatrix).xyz); float hh_ = max(dot(rw_, vec3(normalize(-vWp.xy), 0.)), 0.);
      vec3 skyR_ = mix(vec3(.012, .018, .035), mix(vec3(.5, .64, .84), vec3(.14, .28, .6), smoothstep(0., .55, hh_)), dk_);
      skyR_ += vec3(1., .8, .55) * (pow(max(dot(rw_, uSun), 0.), 260.) * 9. * (1. - uPaint) + pow(max(dot(rw_, uSun), 0.), 24.) * .35 * (1. - .85 * uPaint)) * smoothstep(0., .1, e_); // painted look: no pinpoint sun glints to sparkle
      { vec4 rq_ = uRefVP * vec4(vWp, 1.); float la_ = atan(vWp.x, -vWp.y) * 260.;
        // painted look: the mirrored bank is torn into horizontal bands by small ripples, as on a garden pond
        // the ripples run across the line of sight (their crests sit at a set distance from the eye), so on screen they are horizontal bands,
        // drawn closer together with distance; each crest stretches the image up or down and wobbles a little along its length
        // the shift is set in screen pixels and kept to a fraction of a band's height on screen, so the image wavers instead of tearing into steps
        float dd_ = length(vWp - cameraPosition), ph_ = dd_ * 2.4 + 3. * vn_(vWp * .06 + vec3(0., 0., uTime * .04)) - uTime * 1.5, bw_ = 6.2832 / max(fwidth(ph_), 1e-3);
        vec2 uv0_ = rq_.xy / max(rq_.w, 1e-3) * .5 + .5, px_ = vec2(length(vec2(dFdx(uv0_.x), dFdy(uv0_.x))), length(vec2(dFdx(uv0_.y), dFdy(uv0_.y))));
        float amp_ = min(5., .22 * bw_) * smoothstep(5., 12., bw_) * smoothstep(1.5, 6., dd_);
        vec2 rip_ = vec2(.35 * sin(la_ * .3 + vWp.z * .25 + uTime * .7), sin(ph_) * .75 + sin(ph_ * 2.1 + 1.7) * .25) * amp_ * px_;
        vec2 ruv_ = uv0_ + normal.xy * vec2(.02, .05) * (1. - uPaint) + rip_ * uPaint;
        float rk_ = uReflK * smoothstep(4.5, .4, abs(dot(vWp - uRefP0, uRefN))) * smoothstep(mix(140., 240., uPaint), mix(45., 90., uPaint), length(vWp - cameraPosition)) * (1. - smoothstep(.6, 1.5, vFl)) * step(.01, rq_.w) * smoothstep(0., .03, ruv_.x) * smoothstep(1., .97, ruv_.x) * smoothstep(0., .03, ruv_.y) * smoothstep(1., .97, ruv_.y);
        pRc_ = min(texture2D(uRefl, clamp(ruv_, .002, .998)).rgb, vec3(24.)); pRefl_ = rk_ * uPaint;
        skyR_ = mix(skyR_, pRc_ * 1.15, rk_ * (1. - uPaint)); }
      if (uSsr > .5 && uPaint < .5) { vec3 vW_ = normalize(vWp - cameraPosition), upW_ = vec3(normalize(-vWp.xy), 0.), nW_ = normalize((vec4(normal, 0.) * viewMatrix).xyz);
        vec3 nS_ = normalize(mix(upW_, nW_, .22)); if (dot(vW_, upW_) < -.01) { vec4 s_ = ssr(vWp + upW_ * .03, reflect(vW_, nS_), fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715)))));
          skyR_ = mix(skyR_, s_.rgb * 1.1, s_.a * (1. - smoothstep(.9, 2., vFl))); if (uSsr > 1.5) { gl_FragColor = vec4(s_.rgb * s_.a, 1.); return; } } }
      if (uSsr > .5 && uPaint > .5) { vec3 vW_ = normalize(vWp - cameraPosition), upW_ = vec3(normalize(-vWp.xy), 0.);
        // painted look: the bank is mirrored by marching the reflected ray through the finished frame, about the water's own (curved)
        // normal, so it lines up wherever the water is. Ripples run across the line of sight; their wavelength is picked per pixel from a
        // ripples are smooth noise laid on the water itself (arc length round the ring, distance along the axis), never anything tied to
        // the camera. Its scale is picked per pixel from a ladder of octaves so a ripple spans some 8 px across its narrowest screen
        // extent; seen at a glance the noise is squashed along the line of sight, so it tears the mirrored bank into short, uneven
        // horizontal strokes, as on the pond in the reference, and up close it is a gentle wobble
        float dd_ = length(vWp - cameraPosition), la2_ = atan(vWp.x, -vWp.y) * 260., near_ = smoothstep(1.5, 6., dd_);
        float lv_ = max(0., log2(max(max(fwidth(la2_), fwidth(vWp.z)), 1e-4) * 8. / .22)), l0_ = floor(lv_), fl_ = lv_ - l0_, k0_ = 1. / (.22 * exp2(l0_)), k1_ = k0_ * .5;
        float wn_ = smoothstep(.3, .75, vn_(vec3(la2_ * .035, vWp.z * .035, uTime * .05)) * .7 + vn_(vWp * .11 + 7.) * .3); /* calm patches and rippled ones, as wind catches the surface */
        vec2 wq_ = vec2(la2_ * .93 + vWp.z * .37, vWp.z * .93 - la2_ * .37); /* a little off the ring's axes */
        vec3 a0_ = vec3(wq_ * k0_, uTime * .55), a1_ = vec3(wq_ * k1_ + 17.3, uTime * .4);
        float sx_ = ((vn_(a0_) - .5) * (1. - fl_) + (vn_(a1_) - .5) * fl_) * 2. * wn_ * near_, sy_ = ((vn_(a0_ + 41.7) - .5) * (1. - fl_) + (vn_(a1_ + 41.7) - .5) * fl_) * 2. * wn_ * near_;
        gBand_ = ((vn_(a0_ + 83.1) - .5) * (1. - fl_) + (vn_(a1_ + 83.1) - .5) * fl_) * 2. * wn_ * near_; /* the tilt of the ripple: its eye-facing faces a little lighter, the far ones darker */
        if (dot(vW_, upW_) < -.01) { vec3 rd_ = reflect(vW_, upW_); vec4 s_ = ssr(vWp + upW_ * .03, rd_, .5);
          vec3 hw_ = vWp + rd_ * gT_; s_.a *= smoothstep(.62, .38, dot(rd_, upW_)) * smoothstep(210., 130., gHz_) * smoothstep(45., 28., length(vWp.xy) - length(hw_.xy)) * smoothstep(-.05, .5, length(vWp.xy) - length(hw_.xy)) /* (heights on the drum measured from its axis: on the tangent plane the floor curving up some d²/2R ahead read a river bed below the water as well above it) */ /* (a ray that would meet the scene below the water's surface, the bed of the river beyond an arch, which the depth holds as the water is drawn after it, sees the water there, not the bed: no grey disc in the arch's reflection) */ * smoothstep(${HW.toFixed(1)}, ${(HW - 3).toFixed(1)}, abs(hw_.z)); /* steep rays, far hits, anything high above the water or on the glass end walls would bring in the land overhead and the dome */
          if (s_.a > .001) { vec2 px_ = 1. / uRes, u0_ = gUv_ + px_ * vec2(.7 * sx_, .5 * sy_); /* (only the faintest shiver: a wider one tore the edges of the mirrored banks into combs) */ /* a nearly still mirror with a faint shiver, as the water of The Witness */ vec3 c_ = vec3(0.); float wt_ = 0.;
            // a short vertical soften (2.4 px) that only takes texels at about the depth of the hit, so nothing nearer is dragged into it
            for (int i = 0; i < 5; i++) { vec2 u_ = clamp(u0_ + vec2(0., px_.y) * (float(i) - 2.) * .6, .001, .999); float w_ = exp(-abs(linZ(texture2D(tDepth, u_).r) - gHz_) / (1. + .08 * gHz_)) * (i == 2 ? 1.5 : 1.); c_ += texture2D(tScene, u_).rgb * w_; wt_ += w_; }
            pRc_ = mix(vec3(.12, .19, .19) * mix(.1, 1., dk_), min(c_ / wt_, vec3(3.)), s_.a); pRefl_ = mix(.45 * near_, smoothstep(0., 2., dd_), s_.a); } /* (where a hit fades out it fades into the haze below, never through bare water: no hard ring round a far reflection) */
          else { pRc_ = vec3(.12, .19, .19) * mix(.1, 1., dk_); pRefl_ = .45 * near_; } /* nothing in the frame: the haze of the far land */
          pRc_ *= 1. + .16 * gBand_; } }
      if (uSsr > .5) { fr_ = clamp(fr_ * 1.7 + .1, 0., 1.); float bd_ = 1. - .5 * fr_ * (1. - uPaint); reflectedLight.directDiffuse *= bd_; reflectedLight.indirectDiffuse *= bd_; }
      fr_ *= 1. - .6 * uPaint;
      if (uPaint > .5) { diffuseColor = gWp_; float sh_ = clamp(dot(reflectedLight.directDiffuse, vec3(4.)) / max(dot(diffuseColor.rgb, vec3(1.)), .05), 0., 1.); reflectedLight.directDiffuse = vec3(0.); reflectedLight.indirectDiffuse = diffuseColor.rgb * mix(.1, 1., dk_) * mix(.62, 1., sh_);
        // the mirrored scene covers most of a calm surface (more at a glancing view), a little darker and greener than the bank itself;
        // the shallow rim, where the bed shows through, and the foam keep their own colour
        float rA_ = pRefl_ * (.14 + .78 * pow(1. - max(dot(normal, geometryViewDir), 0.), 2.5)) * (1. - gFoam_) * smoothstep(.0, .12, vDp); // looking straight down, mostly the water's own colour
        reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, pRc_ * vec3(.86, .85, .8), rA_); diffuseColor.a = max(diffuseColor.a, rA_ * .95); fr_ *= 1. - rA_; }
      reflectedLight.indirectSpecular += skyR_ * fr_ * .8; diffuseColor.a = mix(diffuseColor.a, 1., fr_ * .95) * step(.004, diffuseColor.a); }`,
    frag: s => {
      s.vertexShader = s.vertexShader.replace('void main() {', 'varying vec2 vMapUvW;\nvoid main() {\n vMapUvW = uv;');
      s.fragmentShader = ('varying vec2 vMapUvW;\n' + s.fragmentShader).replace('#include <normal_fragment_maps>', T.ShaderChunk.normal_fragment_maps.replaceAll('texture2D( normalMap, vNormalMapUv )', 'waterN( vNormalMapUv )'));
    },
  });
  const mesh = new T.Mesh(g, mat); mesh.receiveShadow = true; mesh.renderOrder = 2; scene.add(mesh);
  return mesh;
}
