import * as T from 'three';
import { LOW, liftTex, R, HW, W, PI, TAU, WATER, sin, cos, abs, max, min, hypot, floor, sm, lerp, clamp, wrap, memo, noise, fbm, P, patch, letGo } from './common.js';
import { terrainTSL, waterTSL } from './tsl_terrain.js';

const NT = 1920, NZ = 208, UN = 542;
// biomes around the ring: weight 0..1 for each, blending over ~25 m at the borders
// order along the ring: lake -> dam and gorge -> village -> bamboo -> maple -> snowy peaks -> high meadow -> marsh -> back into the lake
const BIO = { bamboo: [4.52, 0.46], maple: [5.5, 0.5], alpine: [0.22, 0.6], meadow: [1.36, 0.48], marsh: [1.98, 0.28] };
const BIOM = Object.fromEntries(Object.entries(BIO).map(([k, [c, hw]]) => [k, memo(t => sm(hw + 0.17, hw - 0.17, abs(wrap(t - c))))]));
export const biome = (t, k) => BIOM[k](t);
const rawZ = t => 30 * sin(2 * t - 0.317) + 12 * sin(5 * t - 0.79) + 9 * sin(9 * t - 1.43) + 5 * sin(16 * t - 1.6);
const lin = t => lerp(2, -8, sm(3.28, 3.46, t)); // (the river's line through the dam: all but straight for the length of the basin below it)
export const riverZ = memo(t => { const tt = ((t % TAU) + TAU) % TAU; return lerp(rawZ(t), lin(tt), sm(2.0, 2.24, tt) * (1 - sm(3.76, 4.06, tt))); }); // wide meanders; phases chosen so the lake sits mid-valley
const lake = memo(t => sm(2.84, 2.9, t) * (1 - sm(3.47, 3.515, t)));
const fjw = memo(t => sm(3.1, 3.21, t)), fjp = memo(t => sm(3.1, 3.2, t) * (1 - sm(TD - 0.05, TD + 0.0, t))); // (the lake's last reach, a fjord: narrower, between cliffs)
const basin = memo(t => sm(3.45, 3.505, t) * (1 - sm(3.7, 3.79, t))); // (the broad pool below the dam)
// the round pool the dam's water gathers in, rimmed with pale stone, and the river that goes out of it, of one width for a long way
export const VIEW = { t: 6.08, z: 53 }; // (where one stands to see it)
export const POOL = { t: 3.69, z: -8, r: 23, w: 9.5, end: 5.265, h: 5 };
const poolW = t => { const d = (t - POOL.t) * (R - POOL.h); return abs(d) < POOL.r ? Math.sqrt(POOL.r * POOL.r - d * d) : 0; };
export const poolD = (t, z) => hypot(wrap(t - POOL.t) * (R - POOL.h), z - POOL.z);
const jz = t => { const tt = ((t % TAU) + TAU) % TAU; return sm(3.53, 3.6, tt) * (1 - sm(3.97, 4.03, tt)); }; // the stepped colour pools below the dam
const evenW = (w, t) => { const tt = ((t % TAU) + TAU) % TAU; if (tt >= G0 - 0.06 && tt < 3.63) return lerp(w, POOL.w + 2 * biome(tt, 'marsh'), tt < 3 ? 1 - sm(G0 - 0.06, G0, tt) : 0); return lerp(w, max(poolW(tt) + 1, POOL.w + 2 * biome(tt, 'marsh')), tt < 3 ? 1 : sm(3.63, POOL.t - 0.01, tt)); }; // (below the pool the river keeps one width, all the way round to the gorge)
export const riverW = memo(t => evenW(max(4.8, 8 + 1.5 * sin(7 * t) + 0.8 * sin(17 * t) + (1.6 * sin(11 * t + 1) + 1.1 * sin(29 * t + 2)) - 1.5 * chute(t)) + (46 + 5 * sin(23 * t) + 3 * sin(41 * t + 1)) * lake(t) * (1 - 0.2 * fjw(t)) + 6 * biome(t, 'marsh') + 6 * biome(t, 'bamboo') + 20 * basin(t) + (-1.2 * gorgeM(t)), t));
export const gorgeM = memo(t => { const tt = ((t % TAU) + TAU) % TAU; return sm(TD + 0.03, TD + 0.06, tt) * (1 - sm(TD + 0.44, TD + 0.5, tt)); });
const pathZ0 = t => min(HW - 10, 15 * sm(3.6, 3.68, t) * (1 - sm(3.86, 3.98, t)) + riverZ(t) + max(riverW(t), riverW(t - 0.035) * (1 - fjp(t))) + lerp(14 + 6 * lake(t) + 3.5 * sin(3 * t + 1) + 1.5 * sin(9 * t) + 1 * sin(23 * t), 4.2, fjp(t)));
export const pathZ = memo(t => lerp(pathZ0(t), 58, sm(1.98, 2.24, t) * (1 - sm(2.88, 3.0, t)))); // (round the gorge's tableland by its near foot)
// the autumn wood: in the maple reach the far bank, away from the path, is one block of colour (orange and red crowns over a floor of
// fallen leaves and bracken), the way a region of a painted landscape holds one hue; the path side stays green meadow
export const GINKGO = { t: 1.43, z: -17, top: 5.4, land: 1 }; // the island of the great ginkgo in the lake (top: its height over the water); the ground beneath lies gold with its leaves
export const autumn = (t, z) => abs(wrap(t - GINKGO.t)) < 0.12 && z < riverZ(t) - riverW(t) ? 0.95 * sm(25, 13, hypot(wrap(t - GINKGO.t) * R, z - GINKGO.z) + 2.5 * sin(z * 0.5 + t * 90)) : biome(t, 'maple') * sm(riverZ(t) - riverW(t) + 2.5, riverZ(t) - riverW(t) - 0.5, z + 2 * sin(t * 37 + z * 0.13));

// flattened sites: villages (v) and spoke stations (s)
export const sites = [
  { t: 0.42, r: 15, k: 'v' }, { t: 1.72, r: 14, k: 'v' }, { t: 2.95, r: 15, k: 'v' }, { t: 4.2, r: 14, k: 'v' }, { t: 5.42, r: 15, k: 'v' }, { t: 2.0, r: 13, k: 'v' }, { t: 4.84, r: 14, k: 'v' }, { t: 3.69, r: 13, k: 'v' }, { t: 6.0, r: 13, k: 'v' },
  { t: 0.35, r: 13, k: 's' }, { t: 0.35 + TAU / 3, r: 13, k: 's' }, { t: 0.35 + 2 * TAU / 3, r: 13, k: 's' }, // the three spoke towers stand in the plane of the sun, 120° apart, and meet at its hoop
];
export const bridges = [0.05, 1.38, 2.06, 5.56, 5.8].map(t => ({ t }));
export const falls = [0.78, 1.58, 1.88, 3.95, 5.05].map(t => ({ t }));
export const fallC = (f, z) => 5 * sin(z * 0.13 + f.t * 7) * sm(-HW, -HW + 14, z);
export const LIFT = 46, MID = 8, TD = 3.5; // the dam at TD drops the lake into a gorge
// From below the dam the river climbs, all the way round, so gently that no one sees it, till at G0 it stands a little over the lake; there it enters the gorge, a
// tableland cut by four deep slots, and comes down through them in rapids into the lake at G1. So it runs round and round, and nothing lifts it
export const G0 = 2.26, G1 = 2.86, GH = 54;
export const ramp01 = x => { const e = 0.15, m = 1 / (1 - e); x = clamp(x, 0, 1); return x < e ? m * x * x / (2 * e) : x > 1 - e ? 1 - m * (1 - x) ** 2 / (2 * e) : m * (x - e / 2); };

const norm = t => ((t % TAU) + TAU) % TAU;
// water surface height along the river: lake level between pump and dam, then a staircase of rapids through the gorge
// the river's water level all round the ring: the lake (highest) behind the dam, a big drop at the dam, rapids down the gorge,
// then calm reaches broken by low rock sills, each dropping a little, down to the marsh; the pump station lifts it back into the lake
export const STEPS = [[4.45, 1], [5.36, 1], [6.2, 1], [0.65, 1], [1.15, 0.8], [1.75, 1.2]]; const GORGE = 6, FJ = 12;
export const riverLift = memo(riverLift0);
function riverLift0(t) {
  const tt = norm(t);
  if (tt >= G0 && tt < TD) { const q = (tt - G0) / (G1 - 0.02 - G0) * 8, k = floor(q); return q >= 8 ? LIFT : GH - (GH - LIFT) * (k + lerp(q - k, sm(0.34, 0.66, q - k), 0.9)) / 8; }
  const s = norm(tt - TD); let v = lerp(LIFT, MID, sm(0, 0.005, s)); /* (within the dam's own thickness) */
  for (let i = 0; i < 5; i++) { const c = 0.3 + i * 0.045; v -= (MID - GORGE) / 5 * sm(c - 0.005, c + 0.005, s); }
  for (const [c, d] of STEPS) { const sc = norm(c - TD); v -= d * sm(sc - 0.015, sc + 0.015, s); }
  v += GH * ramp01((s - 0.75) / (norm(G0 - TD) - 0.75));
  return v;
}
const chute = memo(t => min(1, abs(riverLift(t + 0.008) - riverLift(t - 0.008)) * 1.5));
// the land rises and falls gently; where it stands above the river, the banks become cliffs
export const DAMZ = -8, sag = z => min(26, 13 * ((z - DAMZ) / 46) ** 2); // (metres downstream of TD at which the dam stands, z off its middle)
export const stepArc = (t, z) => {
  let a = 0;
  for (const [c] of STEPS) {
    const dt = wrap(t - c);
    if (abs(dt) < 0.052) {
      const e = 1 - sm(0.018, 0.052, abs(dt));
      const u = clamp((z - riverZ(c)) / max(riverW(c), 5), -1.3, 1.3);
      a += (1.9 * (0.45 - u * u) + 1.0 * sin(u * 2.3 + c * 3.1) + 0.45 * cos(u * 4.2 - c * 1.7)) * e;
    }
  }
  return a;
};
const warp = (t, z) => { const d = wrap(t - TD); return d > -0.02 && d < 0.16 ? t - min(sag(z) / R, max(0, d + 0.02)) * (1 - sm(0.12, 0.16, d)) : t - stepArc(t, z) / R; };
export const riverLvl = (t, z) => riverLift(warp(t, z));
const meanLift = memo(tt => { let sr = 0; for (let k = -4; k <= 4; k++) sr += riverLift(tt + k * 0.03); return sr / 9; });
function lift(t, z) {
  const tt = norm(t), rv = riverLvl(tt, z); const sr = meanLift(tt);
  const plateau = tt > 2.9 && tt < TD + 0.92 ? LIFT * (1 - sm(TD + 0.03, TD + 0.9, tt)) : 0;
  const fjord = LIFT * sm(TD - 0.1, TD + 0.04, tt) * (1 - sm(TD + 0.3, TD + 0.72, tt)) + FJ * sm(TD + 0.04, TD + 0.27, tt) * (1 - sm(TD + 0.28, TD + 0.56, tt)), land = max(sr, plateau, fjord); // below the dam the tableland stays at the reservoir's level, and a little on stands above it, while the river cuts down through it: a fjord
  if (abs(land - rv) < 0.01) return land;
  const w = riverW(t), d = abs(z - riverZ(t)) + 1.6 * noise(R * cos(t) * 0.16, R * sin(t) * 0.16, z * 0.16);
  // up from the bank: where the land stands high over the river its side is a mountain's, not a kerb's. In the gorge the far wall climbs in four great
  // steps, cliff and ledge, drawing back as it goes, so the height can be read and the light comes down into it; the near one, under the path, in two
  const H = abs(land - rv), near = z > riverZ(t), g = gorgeM(t), wob = H > 8 ? noise(R * cos(t) * 0.035 + 17, R * sin(t) * 0.035, z * 0.03) : 0, bs = basin(tt), run = (near ? 4.6 + min(4.4, 0.16 * H) + 6 * bs : 4.6 + max(0, H - 5) * lerp(0.95, lerp(0.72, 0.5, bs), g) * (1 + 0.35 * wob));
  const u = clamp((d - w - 1.2) / run, 0, 1), k = near ? 2 : 4, v = u * k, i = min(k - 1, floor(v)), f = v - i, S = (i + 0.1 * f + 0.9 * sm(0.1 + 0.1 * wob, 0.52 + 0.16 * wob, f)) / k;
  return lerp(rv, land, lerp(sm(0, 1, u), S, g * sm(8, 18, H)));
}
export const waterLevel = (t, z) => WATER + riverLvl(t, z);
// the raft's course: down the middle of the river, and over to the ship locks beside the dam and the pump station (LOCKZ, filled as they are built).
// At the dam it turns aside early, through the gap in the line of floats, and lies straight from well before the first gate till well past the last
export const SPLASH = []; // (where the dam's jets come down, {t, z}; filled as it is built)
export const LOCKZ = [], LOCKDZ = DAMZ - 21; // (where the lock stands, at the basin's far edge)
const lane = d => sm(-0.185, -0.045, d) * (1 - sm(0.07, 0.24, d));
// the gorge's four slots: the river forks, and forks again, and each goes its own way to the lake. [t, z] along each
const CHN = [[[2.2, 0], [2.27, -2], [2.35, -13], [2.46, -31], [2.58, -38], [2.7, -27], [2.8, -25], [2.92, -22]], [[2.2, 0], [2.27, 0], [2.35, 7], [2.45, 21], [2.57, 25], [2.69, 13], [2.8, 15], [2.92, 20]]];
export const chZ = CHN.map(c => memo(t => { const n = c.length - 1; let k = 0; while (k < n - 1 && t > c[k + 1][0]) k++; const [t0, z0] = c[k], [t1, z1] = c[k + 1], a = c[max(0, k - 1)], b = c[min(n, k + 2)], dt = t1 - t0, u = clamp((t - t0) / dt, 0, 1), m0 = (z1 - a[1]) / (t1 - a[0] || 1) * dt, m1 = (b[1] - z0) / (b[0] - t0 || 1) * dt; return (2 * u ** 3 - 3 * u * u + 1) * z0 + (u ** 3 - 2 * u * u + u) * m0 + (3 * u * u - 2 * u ** 3) * z1 + (u ** 3 - u * u) * m1; }));
export const chW = (i, t) => 6.6 + 1.3 * sin(t * 25 + i * 2.6) + 0.8 * sin(t * 57 + i) + 5 * (1 - sm(2.24, 2.33, t)) + (i ? 8 : 10) * sm(i ? 2.76 : 2.71, i ? 2.9 : 2.87, t);
// metres from the nearest slot's edge (negative: over its water)
export const gorgeD = (t, z) => { let d = 1e9; for (let i = 0; i < 2; i++) { const sl = (chZ[i](t + 0.004) - chZ[i](t - 0.004)) / (0.008 * R); d = min(d, abs(z - chZ[i](t)) / Math.sqrt(1 + sl * sl) - chW(i, t)); } return d; };
export const inGorge = t => t > 2.2 && t < 2.94;
// the tableland's rim: [metres in from the nearest slot's edge, metres in from its outer edge, how far its top swells]. The rock's face is cliffs.js's; the
// ground itself rises behind it, RIM0 to RIM1 in from the edge
export const RIM0 = 3.2, RIM1 = 4.3;
export const BENCH = [0.13, 0.36, 0.66, 1], UPS = [0, 12, 26, 43], DNS = [0, 15, 31, 50], NRS = [0, 5, 11, 18], FRS = [0, 6, 13, 20]; // (the tableland comes down to its edges by benches: how high each stands, and how far in from the edge it begins, upstream, down by the lake, on the near side and the far)
const rimOf = (t, z) => { const x = R * cos(t), y = R * sin(t), n1 = fbm(x * 0.02 + 7, y * 0.02, z * 0.02, 2), n2 = fbm(x * 0.06 + 19, y * 0.06, z * 0.05, 2), n3 = noise(x * 0.17 + 3, y * 0.17, z * 0.17 + 5), e = [], sheer = 1 - sm(2.29, 2.33, t) * (1 - sm(2.56, 2.6, t)), lk = -13 * Math.exp(-(((z + 4) / 16) ** 2)); /* (the point between the two mouths stands well back) */
  for (let k = 0; k < 4; k++) { const a = fbm(x * 0.024 + 31 * k + 3, y * 0.024, z * 0.024 + 9 * k, 2), b = fbm(x * 0.024 + 3, y * 0.024 + 17 * k + 40, z * 0.024, 2), w = 3 * n2 + 1.4 * n3; e.push(max(11 - hypot((t - 0.35 - TAU / 3) * R, z) + w * 0.5, min((t - G0 - 0.01) * R - UPS[k] + 24 * a + w, (G1 + 0.012 - t) * R - DNS[k] + 34 * b + lk + w, 50.5 - NRS[k] * sheer + (3 + 8 * a * sheer) * min(1, n1 + a) + 2 * n2 - z, z + 75 - FRS[k] + 9 * b + w))); } /* (the spoke tower stands on the highest of it) */
  return [gorgeD(t, z) + 1.1 * n2 + 0.9 * n3, e, n1]; };
const benchH = (k, t, z, n1) => { const top = WATER + 86 + 5 * n1 + 5 * sm(-42, -64, z) + 3 * n1, Lm = WATER + lerp(GH, LIFT, clamp((t - G0) / (G1 - G0), 0, 1)); return Lm + BENCH[k] * (top - Lm); };
export const benchTop = (k, t, z) => benchH(k, t, z, fbm(R * cos(t) * 0.02 + 7, R * sin(t) * 0.02, z * 0.02, 2));
export const rims = (t, z) => { const r = rimOf(t, z), o = r[1].map(e => min(r[0], e)); o.bank = r[1][0] < r[0]; return o; }; // (.bank: here the edge is the outer one, whose lowest bench is a bank, not a face)
export const rim = (t, z) => { const r = rimOf(t, z); return min(r[0], r[1][0]); };
export const TIERS = [[2.5, 0.6], [1.8, 5.8], [1.15, 12.8], [0.55, 20.8], [0, 30]]; // (the face's beds, top down: how far in from the edge each stands, how far below the top it begins)
export const raftLane = { i: 1 }; // (which of the two a raft goes down)
export const raftZ = t => { let z = (t > 2.2 && t < 3.0 ? lerp(riverZ(t), chZ[raftLane.i](min(t, 2.9)), sm(2.2, 2.25, t) * (1 - sm(2.89, 3.0, t))) : riverZ(t)) + (GINKGO.land ? 0 : 15) * Math.exp(-(((t - GINKGO.t) / 0.12) ** 2)); /* (round the ginkgo's island) */ for (const l of LOCKZ) { const d = wrap(t - l.t); z = lerp(z, l.z, l.dam ? lane(wrap(t - TD)) : sm(-0.045, -0.016, d) * (1 - sm(0.016, 0.045, d))); } return z; };
export const decks = []; // {t, hw, z0, z1, h0, h1, arch}

// the meadow's long slope away from the path, its rise wandering along the contour; returns its height
function meadowSlope(t, z) {
  const s = t * R, pz = pathZ(t), a = max(0, abs(z - pz) - 5), wob = 2.6 * sin(s * 0.035 + (z > pz ? 1 : 4)) + 1.2 * sin(s * 0.09 + 2), r = a + wob * min(1, a / 6), st = 4.6, k = floor(r / st), f = r / st - k;
  return (k + f) * 0.4;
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
// the first side stream comes down its last forty metres through a stair of bowls, each lapping over the next, left and right by turns
let POOLS = null;
export function pools() { if (POOLS) return POOLS; const f = falls[0], z0 = riverZ(f.t) - riverW(f.t), N = 12, zt = z0 - 45, top = tribAt(f, zt - 3) ?? 20, bot = WATER + riverLift(f.t) + 1.5;
  POOLS = []; for (let k = 0; k < N; k++) { const z = lerp(zt, z0 - 3.2, k / (N - 1)), sd = k % 2 ? 1 : -1, big = [1, 0.8, 1.1, 0.9, 1.15, 0.78][k % 6]; POOLS.push({ z, sd, t: f.t + (fallC(f, z) + sd * (3.1 + 0.9 * sin(k * 2.3))) / R, lv: lerp(top - 0.6, bot, k / (N - 1)), rx: 6.5 * big, rz: 4.5 * (0.9 + 0.15 * big), s: k * 1.31 }); }
  POOLS.forEach((p, k) => { const q = POOLS[k + 1] || { t: p.t - p.sd * 3 / R, z: p.z + 5, lv: bot - 1.6 }; p.lip = Math.atan2((q.z - p.z) / p.rz, wrap(q.t - p.t) * R / p.rx) + p.sd * 0.12; p.lw = 0.36 + 0.06 * sin(k * 1.7); p.drop = p.lv - q.lv; }); return POOLS; }
export const poolR = (p, a) => 1 + 0.09 * sin(2 * a + p.s) + 0.06 * sin(3 * a + 2.1 * p.s);
function layPools() { const f = falls[0], Pq = pools(), n_ = Pq.length, zA = Pq[0].z, zB = Pq[n_ - 1].z, i0 = floor((f.t - 34 / R) / TAU * NT), i1 = Math.ceil((f.t + 34 / R) / TAU * NT);
  for (let i = i0; i <= i1; i++) for (let j = 0; j <= NZ; j++) { const t = i / NT * TAU, z = -HW + j / NZ * W, a = i * N1 + j; if (z < zA - 9 || z > zB + 7) continue;
    const x = abs(wrap(t - f.t) * R - fallC(f, z) + 0.9 * noise(z * 0.2, t * 60, 3)), k = clamp((z - zA) / (zB - zA), 0, 1) * (n_ - 1), ki = min(n_ - 2, floor(k)), L = lerp(Pq[ki].lv, Pq[ki + 1].lv, k - ki) - (z > zB ? (z - zB) * 0.5 : 0), e = sm(zA - 8.5, zA - 5, z) * (1 - sm(zB + 3, zB + 6, z)), inner = 1 - sm(9.5, 12.5, x);
    HF[a] = lerp(HF[a], lerp(lerp(L + 0.9 + 0.05 * max(0, x - 13), HF[a], sm(16, 30, x)), L - 2.9, inner), e); } }
export const tribSpan = f => { const T_ = tribs()[falls.indexOf(f)]; return [T_.zEnd, T_.z0]; };
// the walking path is graded: its height along the ring is the natural ground smoothed and held to a walkable gradient,
// and the land within a few metres of it is blended onto that grade
let PATHH = null; const NPH = 2400;
function pathGrade(t) {
  if (!PATHH) { PATHH = new Float32Array(NPH); PATHH.fill(NaN); const raw = new Float32Array(NPH), ds = TAU * R / NPH, mx = Math.tan(24 / 57.3) * ds;
    for (let i = 0; i < NPH; i++) { const tt = i / NPH * TAU; raw[i] = rawH(tt, pathZ(tt), false, true); }
    for (const s of sites) if (s.k == 'v') { const ic = floor(norm(s.t) / TAU * NPH), hc = raw[ic]; for (let q = -floor(1.4 * s.r / ds); q <= 1.4 * s.r / ds; q++) { const j = (ic + q + NPH) % NPH; raw[j] = lerp(hc, raw[j], sm(0.75 * s.r, 1.4 * s.r, abs(q) * ds)); } } // (level through a village's square, climbing on either side of it)
    const sm_ = raw.map((_, i) => { let a = 0; for (let k = -8; k <= 8; k++) a += raw[(i + k + NPH) % NPH]; return a / 17; });
    for (let pass = 0; pass < 3; pass++) { for (let i = 0; i < NPH; i++) { const j = (i + 1) % NPH; if (sm_[j] - sm_[i] > mx) sm_[j] = sm_[i] + mx; } for (let i = NPH - 1; i >= 0; i--) { const j = (i + 1) % NPH; if (sm_[i] - sm_[j] > mx) sm_[i] = sm_[j] + mx; } } // (each way in its own sweep: in one the fall down a long slope was carried back a single step a pass)
    for (let i = 0; i < NPH; i++) { const tt = i / NPH * TAU, z = pathZ(tt); PATHH[i] = max(sm_[i], waterLevel(tt, z) + 0.6); } }
  const u = (((t / TAU) % 1) + 1) % 1 * NPH, i = floor(u), f = u - i; return lerp(PATHH[i % NPH], PATHH[(i + 1) % NPH], f);
}
// the meadow's knolls: laid out by hand, as a level designer lays out hills (big, middling, small; each stretched along the slope and
// steeper on its downhill side), so the long meadow slope is broken into rises that hide what lies beyond and swales between them
export const KNOLLS = [[1.30, -42, 30, 20, 6.5, 0.4], [1.47, -60, 22, 15, 4.5, -0.3], [1.57, -26, 15, 11, 3.2, 0.7], [1.2, -66, 18, 13, 3.6, 0.1]];
function meadowKnolls(t, z) { let h = 0; for (const [kt, kz, a, b, H, rot] of KNOLLS) { const du = wrap(t - kt) * R, dz = z - kz, u = du * cos(rot) + dz * sin(rot), v = -du * sin(rot) + dz * cos(rot), q = Math.hypot(u / a, v / (v > 0 ? b * 1.25 : b)); if (q < 1) h += H * Math.pow(Math.cos(q * PI / 2), 2); } return h; }
// the figure's end. Seen from its round stone the river goes out of sight behind a knoll, whose crest dips there in a half round, so that the line has a round end.
// capH: how high the ground may stand at (t, z) and leave all of that in sight
export const CAP = { t: 5.185, r: 9.9, b: 0.9, f: 2.15, eye: 52.4 }; // (f: how much longer than wide it is laid on the ground, to look round from there)
let CE = null; const capE = () => { if (!CE) { const r = R - CAP.eye, e = 0.06, s = (riverZ(CAP.t + e) - riverZ(CAP.t - e)) / (2 * e * (R - 14)), l = Math.sqrt(1 + s * s); CE = { x: r * sin(VIEW.t), y: -r * cos(VIEW.t), z: 52.46, c: 1 / l, s: s / l, zc: riverZ(CAP.t) }; } return CE; };
// where the line of sight through (t, z, h) comes down to the river's level: [metres past the end's middle down the river, metres across it]
let KNOLL0 = null;
export const capAt = (t, z, h) => { const E = capE(), r = R - h, dx = r * sin(t) - E.x, dy = -r * cos(t) - E.y, dz = z - E.z, a = dx * dx + dy * dy, b = E.x * dx + E.y * dy, rw = R - 13.2, u = (-b + Math.sqrt(max(0, b * b - a * (E.x * E.x + E.y * E.y - rw * rw)))) / a, A = wrap(Math.atan2(E.x + dx * u, -(E.y + dy * u)) - CAP.t) * (R - 14), B = E.z + dz * u - E.zc - CAP.b; return [A * E.c + B * E.s, B * E.c - A * E.s]; };
// (round 0: a plain level crest across the line's end; 1: with the round dip in it)
export const capH = (t, z, round = 1) => { let lo = 30, hi = 76; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2, [A, B] = capAt(t, z, m); if (A < 0 || round && A * A / (CAP.f * CAP.f) + B * B < CAP.r * CAP.r) hi = m; else lo = m; } return hi; };
const VIEWH = 50.72; // (how high the ground is laid where one stands)
export const viewD = (t, z) => hypot(wrap(t - VIEW.t) * (R - VIEWH), z - VIEW.z);
function rawH(t, z, noTrib, noGrade) {
  const x = R * cos(t), y = R * sin(t);
  let h = 1.3 * fbm(x * 0.02, y * 0.02, z * 0.02, 4) + 0.22 * noise(x * 0.11, y * 0.11, z * 0.11);
  const rz = riverZ(t), w = riverW(t), d = abs(z - rz), clear = sm(w, w + 10, d);
  h = h * (0.25 + 0.75 * clear) + 0.55;
  // river terraces: the valley floor rises from the river in steps, each an old flood plain cut by the river as it sank; the path keeps to the first one,
  // the far bank has its own; low rolling mounds sit on the higher steps
  { const tt = ((t % TAU) + TAU) % TAU, gorge = sm(TD - 0.02, TD + 0.03, tt) * (1 - sm(TD + 0.48, TD + 0.56, tt)), wT = (1 - lake(t)) * (1 - 0.8 * biome(t, 'marsh')) * (1 - biome(t, 'meadow')) * (1 - gorge);
    if (wT > 0.01) { const pz = pathZ(t), n1 = fbm(x * 0.013 + 51, y * 0.013, z * 0.013, 2), n2 = fbm(x * 0.017 - 33, y * 0.017, z * 0.017, 2), rs = (a, b) => sm(a - 0.9, a + 0.9, b);
      let st = 0; if (z > rz) st = 1.4 * rs(pz - 6.5 + 1.5 * n1, z) + (2.2 + 1.2 * n2) * rs(pz + 8 + 5 * n2, z) + (2.5 + 1.5 * n1) * rs(pz + 22 + 7 * n1, z);
      else st = (1.6 + 0.8 * n1) * rs(w + 5 + 4 * n2, d) + (2.4 + 1.4 * n2) * rs(w + 17 + 6 * n1, d) + (3 + 1.5 * n1) * rs(w + 31 + 7 * n2, d);
      const mound = 3.2 * max(0, fbm(x * 0.028 + 9, y * 0.028, z * 0.028, 3) - 0.05) * sm(4, 12, abs(z - pz)) * sm(w + 8, w + 18, d);
      h += (st + mound) * wT * sm(w + 1, w + 3, d); } }
  // fjord walls: rock rising straight from the far bank, and a lower wall beyond the path on the near side
  const ridge = 1 - abs(fbm(x * 0.022 + 7, y * 0.022, z * 0.022, 5)) * 2.0, crag = fbm(x * 0.09 + 3, y * 0.09, z * 0.09, 3);
  const m = sm(rz - w - 4, max(-HW + 4, rz - w - 62), z); // the low-poly ranges rise over the whole far bank, so their slopes can be climbed
  const bA = biome(t, 'alpine'), bM = biome(t, 'marsh'), bF = biome(t, 'meadow'), open = 1 - 0.8 * max(bM, bF), back = sm(-HW + 16, -HW + 2, z);
  // mountains: warped ridged noise gives ridgelines, spurs and gullies with believable slopes instead of slabs
  const wx = x + 16 * fbm(x * 0.012 + 3, y * 0.012, z * 0.012, 2), wy = y + 16 * fbm(x * 0.012 - 8, y * 0.012, z * 0.012, 2), wz = z + 16 * fbm(x * 0.012, y * 0.012 + 5, z * 0.012, 2);
  const rg = ridged(wx * 0.011, wy * 0.011, wz * 0.011), rg2 = ridged(wx * 0.019 + 40, wy * 0.019, wz * 0.019);
  h += Math.pow(m, 1.25) * (7 + 50 * rg + 3 * crag) * clear * lerp(open, 1, back) * (1 + 0.35 * bA);
  h = lerp(h, min(h, 0.55 + 0.25 * crag), bM * (1 - back) * sm(w + 26, w + 4, d));
  const pzE = pathZ(t), bB = biome(t, 'bamboo');
  if (bB > 0.001) { // Li River: a flat plain with separate round-topped karst hills, on both banks
    const k3 = fbm(x * 0.021 + 77, y * 0.021, z * 0.021, 3), dome = Math.pow(sm(0.1, 0.3, k3), 0.8) * (30 + 26 * max(0, ridge));
    let bk = 1; for (const b of bridges) bk = min(bk, sm(10, 28, hypot(wrap(t - b.t) * R, (z - rz) * 0.6))); // a bridge lands on open ground, never into a cleft between towers
    h = lerp(h, 0.9 + 0.5 * crag + dome * bk * clear * max(sm(pzE + 9, pzE + 24, z), sm(rz - w - 6, rz - w - 18, z)), bB); // hills stand beyond the far bank and behind the path, never between the walker and the water
  }
  if (bF > 0.001) {
    h = lerp(h, 0.75 + (meadowSlope(t, z) + 0.35 * fbm(x * 0.04 + 61, y * 0.04, z * 0.04, 2)), bF * clear * sm(HW - 22, HW - 34, abs(z))); // (the meadow rises from the river in one long, softly rolling slope: stepped terraces, striped plot by plot, read as a running track)
    h += bF * clear * meadowKnolls(t, z); // (the meadow's skeleton: a few soft knolls of different sizes, the Witness' and Zelda's way of hiding and showing)
  }
  // the sunward side stays low so light reaches the valley floor
  const pz = pathZ(t), m2 = sm(pz + 8, pz + 50, z);
  h += Math.pow(m2, 1.3) * (2 + 20 * rg2) * (1 - 0.6 * max(bM, bF)) + 1.3 * sm(HW - 7, HW, z);
  // alpine: the near side rises too, closing the valley in
  h += bA * sm(pz + 8, pz + 40, z) * (4 + 26 * rg2);
  if (lake(t) < 0.05) { // a real channel: the deep line swings to the outside of each bend, which is cut steep; the inside of the bend shoals into a gravel bar
    const kap = (riverZ(t + 0.004) - 2 * rz + riverZ(t - 0.004)) / Math.pow(0.004 * R, 2), sgn = Math.sign(kap) || 1, bend = sm(0.002, 0.012, abs(kap)), o = -sgn * bend * w * 0.42;
    const q = z - rz - o, outer = Math.sign(q) == -sgn, hw = outer ? w + 1.6 - abs(o) : min(w + 3.2, w + 1.6 + abs(o)), u = abs(q) / (hw * (1 + 0.16 * noise(x * 0.07 + (q > 0 ? 11 : 37), y * 0.07, z * 0.02) + 0.06 * noise(x * 0.25, y * 0.25 + 5, 3))), D = 4.2 - 1.2 * biome(t, 'marsh'); // ragged banks: each side wanders on its own
    const prof = 1 - Math.pow(min(1, u), lerp(2.4, outer ? 3.2 : 1.8, bend));
    h -= D * max(0, prof) * (u < 1 ? 1 : 0); if (!outer && bend > 0.4 && u > 0.7 && u < 1.1) h = max(h, WATER - 0.45 + 0.6 * sm(0.7, 1.0, u)); }
  else h -= (3.5 + 4.5 * lake(t) - 1.2 * biome(t, 'marsh')) * (1 - sm(w * 0.3, w + 2.2, d));
  // the reservoir: a drowned valley. The valley sides run down into the water at an even grade, roughened so the shoreline follows
  // their contours, reaching up side valleys and leaving spurs and islands, instead of being a smooth-edged pond
  { const lk = lake(t); if (lk > 0.01) { const rough = 6 * fbm(x * 0.028 + 17, y * 0.028, z * 0.028, 3) + 2 * noise(x * 0.09 + 3, y * 0.09, z * 0.09);
    const hs = WATER - 0.6 + 0.62 * (d - w) + 1.6 * rough; h = lerp(h, min(h, max(hs, WATER - 10)), lk * sm(w + 40, w + 22, d)); } } // steep valley sides plunge into deep water
  // playable heights: summits are cut off into broad, gently rolling tops (higher on the snowy range), so high ground is somewhere to stand
  { const cap = 22 + 14 * fbm(x * 0.008 + 91, y * 0.008, z * 0.008, 2) + 70 * bA; if (h > cap) h = cap + (h - cap) * 0.22; } // the snowy range keeps its peaks
  { const tt = ((t % TAU) + TAU) % TAU, far = z < rz, fj = sm(3.13, 3.23, tt) * (far ? 1 - sm(TD + 0.1, TD + 0.28, tt) : 1 - sm(TD - 0.02, TD + 0.02, tt)); // the fjord's walls: rock straight up out of the water, in a few great steps, bitten into by clefts; on the near side the walk keeps to its foot
    if (fj > 0.001) { const u0 = far ? z - (riverZ(t) - riverW(t)) : pathZ(t) + 3.2 - z, cl = fbm(x * 0.045 + 3, y * 0.045, z * 0.015, 3), u = -u0 - (far ? 0.8 + 15 * sm(TD, TD + 0.035, tt) : 0) + 3.4 * cl, H = (far ? 60 : 54) * (0.84 + 0.36 * fbm(x * 0.016 + 61, y * 0.016, 3, 2) + 0.12 * ridge), run = 13;
      if (u > 0) { const v = min(1, u / run) * 3, i = min(2, floor(v)), f = v - i, S = min(1, (i + 0.1 * f + 0.9 * sm(0.05, 0.5, f)) / 3); h = max(h, lerp(h, max(h, 2) * 0.35 + H * S, fj)); } } }
  if (z < rz && !noTrib) for (const f of falls) { const ds = abs(wrap(t - f.t) * R - fallC(f, z)); if (ds > (f === falls[0] ? 24 : 17)) continue;
    const lv = tribAt(f, z); if (lv == null) continue; const la = lift(t, z), wd = (1.7 + 1.3 * sm(rz - w - 12, rz - w, z)) * (f === falls[0] ? 2.6 : 1), bed = lv - 1.0 - la, bank = max(h, lv + 0.45 + 0.18 * max(0, ds - wd) - la);
    const cv = lerp(bed, lerp(bank, h, sm(wd + 6, wd + 14, ds)), sm(wd - 0.4, wd + 1.2, ds)); h = z > rz - w - 1.5 ? min(h, cv) : cv; } // at the mouth the stream may only deepen the river, never fill it
  { const u0 = wrap(t - GINKGO.t) * R, v0 = z - GINKGO.z, d = hypot(u0, v0); if (d < 52) { const a = Math.atan2(v0, u0), rr = 23.5 + 2.6 * sin(a * 2 + 0.7) + 1.6 * sin(a * 3 + 2) + 1.0 * sin(a * 5 + 1), q = d / rr; // the great ginkgo's island: a mound of earth, its shore wandering, a beach before the deep water
      if (GINKGO.land) { if (q < 1.15) h += 4.2 * Math.pow(1 - min(1, q / 1.15) ** 2, 1.4) * sm(w + 1, w + 9, abs(z - rz)); } else h = max(h, WATER + (q < 1 ? GINKGO.top * Math.pow(1 - q * q, 0.9) : -0.3 * (d - rr) - 0.6 * max(0, d - rr - 3))); } }
  for (const [it, iz, ir, ih] of [[3.08, 31, 6, 3.6]]) { const dd = hypot(wrap(t - it) * R, z - iz - riverZ(it)); if (dd < ir) h = lerp(h, WATER + 0.35 * ih, 1 - sm(ir * 0.5, ir, dd)); }
  // the ranges stand free of the end walls: they fall away to low ground before the glass instead of being sliced by it
  { const wf = sm(HW - 1.5, HW - 30, abs(z)), base = 1.4 + 1.6 * crag, tw = ((t % TAU) + TAU) % TAU, fk = sm(3.13, 3.23, tw) * (1 - sm(TD + 0.1, TD + 0.28, tw)), wq = lerp(wf, sm(HW - 1.5, HW - 24, abs(z)), fk); if (h > base) h = lerp(base, h, wq * wq * (3 - 2 * wq)); } // (the fjord's walls stand nearer the glass)
  { const d = wrap(t - TD); if (d > -0.28 && d < 0.35) { const c = lerp(riverZ(t), LOCKDZ, lane(d)), k = sm(5.6, 3.6, d > 0.03 && z > c && z < riverZ(t) ? 0 : abs(z - c)); if (k > 0) h = min(h, lerp(h, WATER + riverLvl(t, z) - 2.4 - lift(t, z), k)); } } // (the boats' way to the dam's lock and out of it, dredged; below, a slot through the rock)
  { const e = wrap(t - TD) * R - sag(LOCKDZ) - 1; if (e > -5.6 && e < 11 && abs(z - LOCKDZ) < 3.7) return min(h + lift(t, z), WATER + MID - 3); } // (the dam's lock chamber, dug down to the basin's bed)
  { const e = wrap(t - TD) * R - sag(z), a = abs(z - DAMZ); if (abs(e) < 16 && a > 24) { const k = sm(15, 5, abs(e + 1)) * sm(24, 34, a) * sm(5.5, 9, abs(z - lerp(riverZ(t), LOCKDZ, lane(wrap(t - TD))))), top = WATER + LIFT + 3.3 - lift(t, z); if (k > 0 && h > WATER + LIFT - 6 - lift(t, z)) h = lerp(h, max(h, top), k); } } // (the ground at the dam's two ends stands up to its road)
  if (inGorge(t)) { // the gorge: a tableland of rock with grass on it, sheer on every side, and the slots cut through it to the river
    const L = WATER + riverLift(t), [d, e, n1] = rimOf(t, z), base = h + lift(t, z);
    let q = base; for (let k = 0; k < 4; k++) { const f = k ? sm(RIM0, RIM1, e[k]) : sm(-1, 11, e[0]); if (f > 0) q = max(q, lerp(q, benchH(k, t, z, n1), f)); } /* (the lowest a green bank, the others sheer) */ const on = sm(2.22, 2.25, t) * (1 - sm(2.89, 2.93, t));
    if (d < RIM1 && on > 0) { const c = d < RIM0 ? L - 1.5 - 0.9 * clamp(-d / 3, 0, 1) : lerp(L - 1.5, q, sm(RIM0, RIM1, d)); q = lerp(q, min(q, c), on); }
    h = q - lift(t, z); }
  { const d = poolD(t, z), dt = wrap(t - POOL.t); if (d < POOL.r + 30) { const wl = waterLevel(POOL.t, POOL.z), g = h + lift(t, z), ch = abs(z - riverZ(t)); if (d < POOL.r + 0.6) return min(g, wl - 3);
      const side = sm(-0.05, 0.01, dt), out = dt > 0.06 ? sm(POOL.w + 1, POOL.w + 3, ch) : 1; // (its bank keeps to its rim and opens like a bowl, so the whole round of it is seen from across the drum)
      if (side > 0) { const rise = wl + 0.5 + 1.7 * max(0, d - POOL.r - 3.4), q = min(max(g, d < POOL.r + 5 ? wl + 0.5 : -1e9), max(rise, dt > 0.06 && ch < POOL.w + 3 ? g : -1e9)); h = lerp(g, lerp(q, g, sm(POOL.r + 22, POOL.r + 30, d)), side * out) - lift(t, z); } } }
  { const k = sm(3.97, 4.0, t) * (1 - sm(4.13, 4.18, t)), d = z - rz - w; if (k > 0 && d > 0) { const g = h + lift(t, z), c = WATER + riverLvl(t, z) + 0.4 + 1.05 * max(0, d - 2.5); if (g > c) h = lerp(g, c, k) - lift(t, z); } } // (where the flight sets one down the bank stands back, so the view is open)
  if (!noGrade) { const dp = abs(z - pathZ(t)); if (dp < 13) return lerp(pathGrade(t), h + lift(t, z), sm(3, lerp(13, 5, fjp(t)), dp)) - 0.13 * (1 - sm(0.7, 1.9, dp)); } /* (the path is worn a hand's depth into the ground) */ // a wide, gentle bank either side of the path, never a narrow step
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
  for (const b of bridges) { const t = b.t == 0.05 ? 0.04 : b.t; starts.push({ t, z: riverZ(t) - riverW(t) - (b.t == 0.05 ? 7 : 4.5), side: -1 }); }
  starts.push({ t: 6.18, z: pathZ(6.18) + 3, side: 1, to: [VIEW.t, VIEW.z] }); // (the way up to the place from which the pool and the river are one figure)
  for (let k = 0; k < 8; k++) { const t = (k + 0.5) / 8 * TAU; if (sites.some(s => abs(wrap(t - s.t)) * R < 30) || inGorge(t) || abs(wrap(t - TD)) * R < 40) continue; starts.push({ t, z: pathZ(t) + 3, side: 1 }); }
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
    if (st.to) { best = key(Math.round(st.to[0] / TAU * ni), Math.round((st.to[1] + HW) / W * NZ / S)); bestH = 1e9; if (!isFinite(dist[best])) continue; }
    if (bestH - h0 < 8 || dist[best] < 40) continue;
    // walk back, resample at 0.8 m, smooth, grade
    let pts = []; for (let k = best; k >= 0; k = prev[k]) pts.push([(ilo + floor(k / nj)) * S / NT * TAU, -HW + (k % nj) * S / NZ * W]); pts.reverse();
    for (let pass = 0; pass < 4; pass++) pts = pts.map((p, n) => n == 0 || n == pts.length - 1 ? p : [(pts[n - 1][0] + 2 * p[0] + pts[n + 1][0]) / 4, (pts[n - 1][1] + 2 * p[1] + pts[n + 1][1]) / 4]);
    const res = [pts[0]]; for (let n = 1; n < pts.length; n++) { const [t0, z0] = res[res.length - 1], [t1, z1] = pts[n], L = hypot((t1 - t0) * R, z1 - z0), m = floor(L / 0.8); for (let q = 1; q <= m; q++) res.push([t0 + (t1 - t0) * q / m, z0 + (z1 - z0) * q / m]); }
    const hs = res.map(([t, z]) => sample(HF, t, z)), mx = Math.tan(29 / 57.3) * 0.8;
    for (let pass = 0; pass < 40; pass++) for (let n = 1; n < hs.length; n++) { if (hs[n] - hs[n - 1] > mx) hs[n] = hs[n - 1] + mx; if (hs[n - 1] - hs[n] > mx) hs[n - 1] = hs[n] + mx; }
    for (let n = hs.length - 2; n >= 0; n--) if (hs[n] - hs[n + 1] > mx) hs[n] = hs[n + 1] + mx;
    { let cut = 0; for (let n = 0; n < res.length; n++) cut = max(cut, sample(HF, res[n][0], res[n][1]) - hs[n]); if (cut > (st.to ? 6 : 4)) continue; } // a footpath follows the ground; one that would need a slot cut through a ridge is not a path
    const tr = { pts: res.map((p, n) => [p[0], p[1], hs[n]]), summit: [...res[res.length - 1], hs[hs.length - 1]], rests: [], side: st.side, view: !!st.to };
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
const _SD = [null, 0];
export function siteDist(t, z) {
  let best = null, bd = 1e9;
  for (const s of sites) { const d = hypot(wrap(t - s.t) * R, z - s.z); if (d - s.r < bd) { bd = d - s.r; best = s; } }
  _SD[0] = best; _SD[1] = bd + best.r; return _SD;
}
function terrainH(t, z) {
  let h = rawH(t, z);
  for (const s of sites) {
    const d = hypot(wrap(t - s.t) * R, z - s.z);
    if (d < s.r * 1.25 && !inGorge(s.t)) h = lerp(h, s.h, (1 - sm(s.r * 0.7, s.r * 1.25, d)) * sm(riverW(t) + 1, riverW(t) + 5, abs(z - riverZ(t))) * (s.k == 'v' ? max(1 - sm(s.r * 0.45, s.r * 0.9, d), sm(2.5, 6, abs(z - pathZ(t)))) : 1)); // the path keeps its grade through a village's edge // a village levels its ground but never fills the riverbed
  }
  return h;
}

const N1 = NZ + 1;
const HF = new Float32Array((NT + 1) * N1), GM = new Float32Array((NT + 1) * N1); // height, grass mask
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
  if (inGorge(t)) { const fs = rims(t, z); for (let k = 3; k >= 0; k--) { const f = fs[k]; if (f >= RIM1 || !k && fs.bank) break; if (f <= 0) continue; const T_ = max(terrain(t + 4 / R, z), terrain(t - 4 / R, z), terrain(t, z + 4), terrain(t, z - 4)); if (T_ - g > 5) for (const [o, dn] of TIERS) if (f > o) { g = max(g, T_ - dn); break; } break; } } // (on the beds of its cliffs, or up against them)
  for (const d of decks) {
    if (abs(wrap(t - d.t)) * R < d.hw && z > d.z0 && z < d.z1) {
      const u = (z - d.z0) / (d.z1 - d.z0);
      g = max(g, lerp(d.h0, d.h1, u) + d.arch * (1 - (2 * u - 1) ** 2) - (d.rope ? 0.4 * sin(PI * u) : 0)); // (a rope bridge gives under the foot)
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
const turfTone = t => { const bF = biome(t, 'meadow'), bA = biome(t, 'alpine'), bM = biome(t, 'marsh'), bZ = biome(t, 'maple'), o = [1, 1, 1];
  for (const [w, k] of [[bF, [1.08, 1.04, 0.78]], [bA, [0.86, 0.95, 1.7]], [bM, [0.8, 0.94, 1.55]], [bZ, [1.08, 0.97, 0.8]]]) for (let c = 0; c < 3; c++) o[c] *= lerp(1, k[c], w); return o; };
// ground under a tree or rock: bare litter instead of lawn, darkened toward the trunk, and no grass tufts growing through it
export function stamp(t, z, rad, dirt = 0.7, dark = 0.45) {
  const ci = ((t / TAU) % 1 + 1) % 1 * NT, cj = (z + HW) / W * NZ, ri = Math.ceil(rad / (TAU * R / NT)), rj = Math.ceil(rad / (W / NZ));
  for (let di = -ri; di <= ri; di++) for (let dj = -rj; dj <= rj; dj++) {
    const i = ((Math.round(ci) + di) % NT + NT) % NT, j = Math.round(cj) + dj; if (j < 0 || j > NZ) continue;
    const d = hypot((Math.round(ci) + di - ci) * TAU * R / NT, (j - cj) * W / NZ) / rad; if (d >= 1) continue;
    const k = (1 - d) * (1 - d) * (3 - 2 * (1 - d));
    for (const ii of i == 0 ? [0, NT] : [i]) { const a = ii * N1 + j; SP[a * 3] = max(SP[a * 3], min(1 - SP[a * 3 + 1] - SP[a * 3 + 2], dirt * k)); const s = 1 - dark * k * 0.4; COL[a * 3] *= s; COL[a * 3 + 1] *= s; COL[a * 3 + 2] *= s; SKY[a] *= 1 - 0.7 * k * min(1, dark / 0.45); GM[a] *= 1 - 0.9 * k; } /* under a crown the ground sees little sky: it takes the shade in its sky light, not in its colour */
  }
}
export function buildTerrain(scene, tex) {
  { const d = liftTex.image.data; for (let i = 0; i < 2048; i++) d[i] = T.DataUtils.toHalfFloat(riverLift((i + 0.5) / 2048 * TAU)); liftTex.needsUpdate = true; }
  for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) HF[i * N1 + j] = terrainH((i % NT) / NT * TAU, -HW + j / NZ * W);
  // climbable massing, after the way Minecraft builds hills out of blocks: high ground is broken into irregular cells (a jittered
  // Voronoi pattern ~9 m across, smaller in the stone forest), each levelled to a whole step of 2.6 m, so every hill is a stack of
  // flat shelves; neighbouring shelves meet in a rock riser whose width grows with the height difference, so small steps are
  // short ledges and big ones are steep ramps rather than sheer walls
  const TIER = (() => { const O = Float32Array.from(HF), L = TAU * R, cellsByC = new Map(), cs = new Array(25), ds_ = new Float64Array(25);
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
    const cell = (cm, C, N, cx, cz) => { cx = ((cx % N) + N) % N; const key = cx * 512 + (cz + 256); let c = cm.get(key); if (c) return c;
      const sx = (cx + 0.5 + 0.75 * (hash(cx, cz, C) - 0.5)) * (L / N), zc = (cz + 0.5 + 0.75 * (hash(cz, cx, C + 3) - 0.5)) * C - HW, tc = sx / R, oc = sampleO(tc, clamp(zc, -HW + 1, HW - 1));
      // in the stone forest some cells are lifted into flat-topped mesas, stepped like the rest so they can be climbed
      const rz_ = riverZ(tc), mz = biome(tc, 'maple') * sm(riverW(tc) + 10, riverW(tc) + 22, abs(zc - rz_)) * sm(10, 18, abs(zc - pathZ(tc))) * sm(HW - 6, HW - 16, abs(zc));
      const mesa = mz > 0.3 && hash(cx, cz, 21) < 0.42 ? (2 + floor(hash(cx, cz, 22) * 5)) * st : 0;
      const id = cx * 7919 + cz;
      c = { sx, z: zc, h: Math.round(oc / st) * st + mesa + 0.25 * (hash(cx, cz, 9) - 0.5), kk: hash(id, 3, 5) < 0.3 ? 7 : 3.4 }; cm.set(key, c); return c; };
    return (t, z) => { const C = lerp(8, 6.5, biome(t, 'maple')), N = Math.round(L / C), Cs = L / N, s = ((t / TAU) % 1 + 1) % 1 * L, cx = floor(s / Cs), cz = floor((z + HW) / C);
      let cm = cellsByC.get(C); if (!cm) { cm = new Map(); cellsByC.set(C, cm); }
      // every nearby shelf contributes with a weight that falls off with how much farther it is than the nearest one; the weights are
      // continuous everywhere (unlike picking the two nearest, which jumps where the second-nearest changes), so there are no seams.
      // Shelves flagged as ramps have a soft fall-off and slope gently into their neighbours; the rest meet them in short cliffs
      let d1 = 1e9, idx_ = 0;
      for (let a = -2; a <= 2; a++) for (let b = -2; b <= 2; b++) { const c = cell(cm, C, N, cx + a, cz + b); let ds = s - c.sx; if (ds > L / 2) ds -= L; if (ds < -L / 2) ds += L; const d = hypot(ds, z - c.z); cs[idx_] = c; ds_[idx_++] = d; if (d < d1) d1 = d; }
      let sw = 0, sh = 0; for (let k = 0; k < 25; k++) { const c = cs[k], w = Math.exp(-(ds_[k] - d1) / c.kk); sw += w; sh += w * c.h; }
      return sh / sw; }; })();
  for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) {
    const t = (i % NT) / NT * TAU, z = -HW + j / NZ * W, a = i * N1 + j, h = HF[a], [s, sd] = siteDist(t, z);
    let m = sm(1.5, 5, h - waterLevel(t, z)) * sm(5, 11, abs(z - pathZ(t))) * sm(s.r * 1.1, s.r * 1.7, sd) * (inGorge(t) ? 0 : 1) * sm(12, 30, abs(wrap(t - TD)) * R) * (1 - sm(TD - 0.02, TD + 0.05, t) * (1 - sm(TD + 0.5, TD + 0.62, t)));
    for (const b of bridges) m *= sm(10, 22, abs(wrap(t - b.t)) * R);
    m *= 1 - max(biome(t, 'meadow'), biome(t, 'marsh'));
    if (z < riverZ(t)) for (const f of falls) { const [zs] = tribSpan(f); if (z > zs - 4) m *= sm(4, 14, abs(wrap(t - f.t) * R - fallC(f, z))); } // stream gullies keep their full detail
    if (m <= 0) continue;
    const wT = sm(2.5, 6, h - waterLevel(t, z)) * sm(7, 14, abs(z - pathZ(t))) * (1 - gorgeM(t) * sm(riverW(t) + 30, riverW(t) + 6, abs(z - riverZ(t)))) * (1 - biome(t, 'bamboo')); // the karst towers of the bamboo reach keep their own rounded, wooded shapes
    HF[a] = lerp(h, TIER(t, z), m * wT);
  }
  { // the snowy range's open tops and slopes: drifts of snow lie smooth, with no flutes or ribs across them (walks, yards, rock faces and banks left alone)
    const on = new Float32Array((NT + 1) * N1); for (let i = 0; i < NT; i++) { const t = i / NT * TAU, bA = biome(t, 'alpine'); if (bA < 0.05) continue; for (let j = 2; j < NZ - 1; j++) { const z = -HW + j / NZ * W, a = i * N1 + j, hw = HF[a] - waterLevel(t, z), [s_, sd_] = siteDist(t, z); on[a] = sm(0.05, 0.35, bA) * sm(10, 17, hw) * sm(7, 13, abs(z - pathZ(t))) * sm(s_.r * 1.1, s_.r * 1.6, sd_) * (falls.some(f => abs(wrap(t - f.t)) * R < 20 && z < riverZ(t)) ? 0 : 1); } }
    for (let pass = 0; pass < 7; pass++) { const O = Float32Array.from(HF), at = (i, j) => O[((i + NT) % NT) * N1 + j]; for (let i = 0; i < NT; i++) for (let j = 2; j < NZ - 1; j++) { const a = i * N1 + j, k = on[a]; if (k <= 0) continue; HF[a] = lerp(O[a], (at(i - 1, j) + at(i + 1, j) + at(i, j - 1) + at(i, j + 1)) * 0.15 + (at(i - 1, j - 1) + at(i + 1, j + 1) + at(i - 1, j + 1) + at(i + 1, j - 1)) * 0.1, k); } }
    for (let j = 0; j <= NZ; j++) HF[NT * N1 + j] = HF[j]; }
  carveTrails(); layPools();
  // rock faces in big planes, as The Witness cuts its cliffs: steep ground away from paths, trails, water and works is laid on a coarse
  // lattice (8 cells, ~7 m) split along the same diagonal as the fine mesh, so each facet is exactly flat; a vertex is moved only when
  // every coarse cell round it is faceted, so the faceted ground meets the smooth ground along whole cell edges (no saw-teeth), and the
  // facets keep their own flat normals (set after the mesh is built: FACETN)
  FACETN = null; { const S = 8, NCI = NT / S, NCJ = NZ / S, O = Float32Array.from(HF), cm = new Uint8Array(NCI * NCJ), at = (i, j) => O[((i % NT + NT) % NT) * N1 + j];
    for (let ci = 0; ci < NCI; ci++) for (let cj = 0; cj < NCJ; cj++) { const i0 = ci * S, j0 = cj * S, h00 = at(i0, j0), h10 = at(i0 + S, j0), h01 = at(i0, j0 + S), h11 = at(i0 + S, j0 + S), L = S * W / NZ;
      const sl = max(abs(h10 - h00), abs(h01 - h00), abs(h11 - h10), abs(h11 - h01), abs(h11 - h00) / 1.41) / L, t = (i0 + S / 2) / NT * TAU, z = -HW + (j0 + S / 2) / NZ * W, hm = (h00 + h10 + h01 + h11) / 4, [s_, sd_] = siteDist(t, z);
      if (sl < 0.5 || inGorge(t) || (wrap(t - TD) > -0.1 && wrap(t - TD) < 0.4 && z > LOCKDZ - 12 && z < riverZ(t) + riverW(t)) || hypot(wrap(t - 3.013) * R, (z + 60) * 0.9) < 66 || hm < waterLevel(t, z) + 2.5 || abs(z - pathZ(t)) < 10 || trailDist(t, z) < 6 || sd_ < s_.r * 1.4 ||  abs(wrap(t - TD)) * R < 30 || abs(z) > HW - 6) continue;
      if (bridges.some(b => abs(wrap(t - b.t)) * R < 20) || (z < riverZ(t) && falls.some(f => abs(wrap(t - f.t)) * R < 16))) continue;
      cm[ci * NCJ + cj] = 1; }
    const isF = (ci, cj) => cj >= 0 && cj < NCJ && cm[(((ci % NCI) + NCI) % NCI) * NCJ + cj] == 1;
    FACETN = new Int32Array((NT + 1) * N1).fill(-1);
    for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) { const ci = floor(min(i, NT - 1) / S), cj = floor(min(j, NZ - 1) / S), iE = i % S == 0, jE = j % S == 0 && j > 0;
      if (!isF(ci, cj) || (iE && !isF(ci - 1, cj)) || (jE && !isF(ci, cj - 1)) || (iE && jE && !isF(ci - 1, cj - 1))) continue;
      const i0 = ci * S, j0 = cj * S, u = (i - i0) / S, v = (j - j0) / S, h00 = at(i0, j0), h10 = at(i0 + S, j0), h01 = at(i0, j0 + S), h11 = at(i0 + S, j0 + S), A = u + v <= 1;
      HF[i * N1 + j] = A ? h00 + (h10 - h00) * u + (h01 - h00) * v : h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v); FACETN[i * N1 + j] = (ci * NCJ + cj) * 2 + (A ? 0 : 1); } FACETN.S = S; FACETN.NCJ = NCJ; }
  { // the knoll's crest, laid level across the figure's end and eased; then the round dip cut into it (the fine patch of ground there has it exactly: see below). And the
    // ground made level where one stands
    const wz = j => -HW + j / NZ * W, i0 = floor(5.76 / TAU * NT), i1 = Math.ceil(5.985 / TAU * NT), C = new Map(), K = new Map();
    for (let i = i0; i <= i1; i++) for (let j = 0; j <= NZ; j++) { const t = i / NT * TAU, z = wz(j); if (z < 14 || z > 70) continue; const a = i * N1 + j, g = HF[a], B = capAt(t, z, max(g, 50))[1], k = sm(64, 34, abs(B)) * sm(5.765, 5.83, t) * (1 - sm(5.905, 5.98, t)); if (k <= 0) continue; C.set(a, capH(t, z, 0) - 0.12); K.set(a, k); }
    for (const [a, c] of C) { const g = HF[a]; HF[a] = min(g + (min(g + 8, c) - g) * K.get(a), g > c ? lerp(g, c, sm(0, 0.35, K.get(a))) : 1e9); }
    for (let pass = 0; pass < 10; pass++) { const O = Float32Array.from(HF); for (const [a, c] of C) { const m = (O[a - 1] + O[a + 1] + O[a - N1] + O[a + N1]) / 4; HF[a] = min(lerp(O[a], m, 0.7 * min(1, K.get(a) * 2)), lerp(O[a] + 9, c, min(1, K.get(a) * 3))); if (FACETN) FACETN[a] = -1; } }
    KNOLL0 = { i0: 1e9, i1: -1, j0: 1e9, j1: -1, H: Float32Array.from(HF) };
    for (const a of C.keys()) { const i = floor(a / N1), j = a % N1, t = i / NT * TAU, z = wz(j), c = capH(t, z); if (HF[a] > c - 0.6) { const q = KNOLL0; q.i0 = min(q.i0, i - 2); q.i1 = max(q.i1, i + 2); q.j0 = min(q.j0, j - 2); q.j1 = max(q.j1, j + 2); } if (HF[a] > c) HF[a] = c; }
    for (let i = floor(6.03 / TAU * NT); i < 6.14 / TAU * NT; i++) for (let j = 0; j <= NZ; j++) { const t = i / NT * TAU, z = wz(j), d = viewD(t, z); if (d < 7) { const a = i * N1 + j; HF[a] = lerp(HF[a], VIEWH, 1 - sm(3.3, 7, d)); if (FACETN) FACETN[a] = -1; } } }
  { // baked sky visibility: from each vertex look out along 8 directions for the highest horizon (the floor of the drum rises away
    // from any point by d^2/2R, which counts too); valleys, the feet of slopes and gullies see less sky and take less sky light
    const dI = TAU * R / NT, dJ = W / NZ, steps = [1, 2, 4, 7, 12, 20, 32], dirs = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
    for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) { const a = i * N1 + j, h = HF[a]; let occ = 0;
      for (const [di, dj] of dirs) { let mx = 0; for (const st of steps) { const jj = j + dj * st; if (jj < 0 || jj > NZ) break; const ii = (((i + di * st) % NT) + NT) % NT, d = hypot(di * st * dI, dj * st * dJ), e = (HF[ii * N1 + jj] - h + d * d / (2 * R)) / d; if (e > mx) mx = e; }
        occ += mx / Math.sqrt(1 + mx * mx); }
      SKY[a] = 1 - occ / dirs.length * 1.15; } }
  const NV = (NT + 1) * N1, pos = new Float32Array(NV * 3), uv = new Float32Array(NV * 2), col = new Float32Array(NV * 3), idx = new Uint32Array(NT * NZ * 6);
  let ip = 0; const v = new T.Vector3(), dt = TAU / NT * R, dz = W / NZ;
  for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) {
    const t = (i % NT) / NT * TAU, tt = i / NT * TAU, z = -HW + j / NZ * W, a = i * N1 + j, h = HF[a];
    P(tt, z, h, v); pos[a * 3] = v.x; pos[a * 3 + 1] = v.y; pos[a * 3 + 2] = v.z; uv[a * 2] = i / NT * UN; uv[a * 2 + 1] = z / 3.016;
    const hx = HF[((i + 1) % NT) * N1 + j] - HF[((i + NT - 1) % NT) * N1 + j], hz = HF[i * N1 + min(NZ, j + 1)] - HF[i * N1 + max(0, j - 1)];
    const slope = hypot(hx / (2 * dt), hz / (2 * dz));
    const x = R * cos(t), y = R * sin(t), n1 = noise(x * 0.3, y * 0.3, z * 0.3), n2 = fbm(x * 0.04 + 3, y * 0.04, z * 0.04, 3);
    const [s, sd] = siteDist(t, z);
    let pave = s.k == 's' ? 1 - sm(3.4, 4.0, sd + 0.3 * n1) : 1 - sm(s.r * (s.k == 'v' ? 0.42 : 0.8), s.r * (s.k == 'v' ? 0.5 : 0.9), sd + n1); // (the spoke towers stand in the grass on their own small plinth, no paved square round them)
    let dirt = 1 - sm(1.0, 2.3, abs(z - pathZ(t)) + 0.6 * n1);
    if (TRD) dirt = max(dirt, 1 - sm(1.0, 1.9, TRD[a] + 0.4 * n1));
    for (const b of bridges) { const ds = abs(wrap(t - b.t)) * R; if (ds < 3 && z > riverZ(t) - riverW(t) - 9 && z < pathZ(t)) dirt = max(dirt, 1 - sm(0.8, 1.8, ds + 0.4 * n1)); }
    if (s.k == 'v') dirt = max(dirt, (1 - sm(s.r * 0.6, s.r * 0.95, sd + 2 * n1)) * 0.75);
    const wl = waterLevel(t, z);
    dirt = max(dirt, (1 - sm(wl + 0.05, wl + 0.4, h + 0.1 * n1)) * (1 - sm(0.75, 1.1, slope))); /* grass runs nearly to the water, as on the banks of The Witness */ /* (a cliff goes straight into the water: no strip of earth, which on a steep face only shows as a row of yellow teeth) */
    let rock = sm(1.15, 1.6, slope + 0.15 * n1) * (1 - biome(t, 'bamboo') * 0.3); // (the marsh and lake reach: grass on its slopes, bare rock only on true cliffs; as the fragment's mar_) // Li River hills stay clothed in green, with bare limestone only in patches
    const yard = t > 6 && t < 6.16 ? 1 - sm(3.5, 4.8, viewD(t, z) + 0.5 * n1) : 0; dirt *= 1 - yard; rock *= 1 - yard; // (turf where one stands to see the figure)
    dirt *= 1 - pave; rock *= 1 - pave; rock *= 1 - dirt * (h < wl + 0.6 ? 0.3 : 1);
    const lkR = lake(t); // the reservoir's drawdown band: bare pale rock a couple of metres up from the waterline, as round any working reservoir
    if (lkR > 0.3) { const band = (1 - sm(wl + 1.1, wl + 1.6, h + 0.25 * n1)) * sm(wl - 0.6, wl - 0.1, h) * sm(0.12, 0.3, slope); dirt *= 1 - band; rock = max(rock, band); }
    const sum = pave + dirt + rock; if (sum > 1) { pave /= sum; dirt /= sum; rock /= sum; }
    SP[a * 3] = dirt; SP[a * 3 + 1] = rock; SP[a * 3 + 2] = pave; AUT[a] = autumn(t, z) * sm(wl + 0.02, wl + 0.35, h) * sm(18, 11, h - wl) * sm(1.5, 1.0, slope); /* only the valley floor and the lower slopes, where the maples stand */ /* the wood's floor, not the mountain tops (steep faces turn to rock in the shader anyway) */
    GM[a] = h < wl + 0.3 ? 0 : max(0, 1 - 1.6 * (pave + dirt + rock)) * (sm(wl + 0.3, wl + 1.0, h) * 0.6 + 0.4) * (yard ? sm(2.7, 3.1, viewD(t, z)) : 1) * (1 - (1 - yard) * sm(0.8, 0.45, abs(wrap(t - 0.22))) * sm(15, 19, h - (wl - WATER))); /* (no grass on the snow of the snowy range) */ /* grass thins towards the water, not cut off a step short of it */
    const b = 0.86 + 0.5 * n2 + 0.06 * n1, wet = 1 - 0.45 * (1 - sm(wl - 0.2, wl + 0.5, h));
    { const hh = h - lift(t, z), bA = biome(t, 'alpine'), bF = biome(t, 'meadow'), bB = biome(t, 'bamboo'), bMp = biome(t, 'maple'), bMs = biome(t, 'marsh');
      const sn = bA * sm(30, 40, hh + 9 * n2 + 3 * n1) * (1 - sm(1.2, 1.9, slope)) * (1 - yard);
      if (sn > 0.5) { col[a * 3] = 1.9; col[a * 3 + 1] = 1.95; col[a * 3 + 2] = 2.05; }
      else { const tv = jz(t) * (1 - sm(0.2, 2.2, h - wl));
        col[a * 3] = b * wet * (0.9 + 0.2 * bF - 0.1 * bB + 0.06 * bMp - 0.08 * bMs - 0.1 * bA) * (1 + 0.75 * tv);
        col[a * 3 + 1] = b * wet * (0.98 + 0.12 * bF - 0.04 * bB - 0.02 * bMp - 0.12 * bMs - 0.08 * bA) * (1 + 0.6 * tv);
        col[a * 3 + 2] = b * wet * (0.88 - 0.2 * bF - 0.08 * bB - 0.08 * bMp - 0.25 * bMs + 0.06 * bA) * (1 + 0.3 * tv); } }
    if (i < NT && j < NZ && !(KNOLL0 && i >= KNOLL0.i0 && i < KNOLL0.i1 && j >= KNOLL0.j0 && j < KNOLL0.j1)) { const c = a + N1; idx[ip++] = a; idx[ip++] = a + 1; idx[ip++] = c; idx[ip++] = a + 1; idx[ip++] = c + 1; idx[ip++] = c; }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.BufferAttribute(uv, 2));
  COL = col; for (let i = 0; i <= NT; i++) { const tn = turfTone((i % NT) / NT * TAU); for (let j = 0; j <= NZ; j++) { const a = (i * N1 + j) * 3; COL[a] *= tn[0]; COL[a + 1] *= tn[1]; COL[a + 2] *= tn[2]; } }
  g.setAttribute('color', new T.BufferAttribute(COL.slice(), 3)); // (a copy: the one the land is drawn with is let go once it is sent; the grass, laid later, still asks for these)
  g.setAttribute('splat', new T.BufferAttribute(SP, 3)); g.setAttribute('aut', new T.BufferAttribute(AUT, 1)); g.setAttribute('skyv', new T.BufferAttribute(SKY, 1));
  g.setIndex(new T.BufferAttribute(idx, 1)); g.computeVertexNormals();
  const nr = g.attributes.normal;
  if (FACETN) { const ps = g.attributes.position, S = FACETN.S, NCJ = FACETN.NCJ, pA = new T.Vector3(), pB = new T.Vector3(), pC = new T.Vector3(), n = new T.Vector3(), cache = new Map(), vi = (i, j) => min(i, NT) * N1 + j;
    for (let a = 0; a < FACETN.length; a++) { const f = FACETN[a]; if (f < 0) continue; let q = cache.get(f);
      if (!q) { const c = f >> 1, ci = floor(c / NCJ), cj = c % NCJ, i0 = ci * S, j0 = cj * S, k = f & 1 ? [vi(i0 + S, j0 + S), vi(i0, j0 + S), vi(i0 + S, j0)] : [vi(i0, j0), vi(i0 + S, j0), vi(i0, j0 + S)];
        pA.fromBufferAttribute(ps, k[0]); pB.fromBufferAttribute(ps, k[1]); pC.fromBufferAttribute(ps, k[2]); q = n.crossVectors(pB.sub(pA), pC.sub(pA)).normalize().clone(); cache.set(f, q); }
      const sg = q.x * nr.getX(a) + q.y * nr.getY(a) + q.z * nr.getZ(a) < 0 ? -1 : 1; nr.setXYZ(a, q.x * sg, q.y * sg, q.z * sg); } FACETN = null; }
  for (let j = 0; j <= NZ; j++) {
    const a = j, b = NT * N1 + j, x = nr.getX(a) + nr.getX(b), y = nr.getY(a) + nr.getY(b), z = nr.getZ(a) + nr.getZ(b), l = hypot(x, y, z);
    nr.setXYZ(a, x / l, y / l, z / l); nr.setXYZ(b, x / l, y / l, z / l);
  }
  { // hills and cliffs are cut into big flat planes about 5 m across (the faceted rock of The Witness): steep ground takes the
    // normal of the coarse triangle it lies in, so it shades plane by plane and grass and rock part along the planes; only normals
    // change, the surface itself stays as it is (moving it onto the coarse lattice once left rows of saw-teeth where it met smooth ground)
    const S = 6, fn = [0, 0, 0];
    const triN = (iA, jA, iB, jB, iC, jC) => {
      const qA = (min(NT, iA) * N1 + min(NZ, jA)) * 3, qB = (min(NT, iB) * N1 + min(NZ, jB)) * 3, qC = (min(NT, iC) * N1 + min(NZ, jC)) * 3;
      const ax = pos[qA], ay = pos[qA + 1], az = pos[qA + 2];
      const ux = pos[qB] - ax, uy = pos[qB + 1] - ay, uz = pos[qB + 2] - az;
      const vx = pos[qC] - ax, vy = pos[qC + 1] - ay, vz = pos[qC + 2] - az;
      let x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
      const l = hypot(x, y, z); if (l < 1e-6) { fn[0] = NaN; return; }
      x /= l; y /= l; z /= l; if (x * -ax + y * -ay < 0) { x = -x; y = -y; z = -z; }
      fn[0] = x; fn[1] = y; fn[2] = z;
    };
    for (let i = 0; i <= NT; i++) for (let j = 0; j <= NZ; j++) { const a = i * N1 + j, px = pos[a * 3], py = pos[a * 3 + 1], rl = hypot(px, py), up = (nr.getX(a) * -px + nr.getY(a) * -py) / rl; if (up > 0.95) continue;
      const t = (i % NT) / NT * TAU, z = -HW + j / NZ * W, h = HF[a], [s_, sd_] = siteDist(t, z);
      const w = sm(0.95, 0.82, up) * sm(1.2, 3, h - waterLevel(t, z)) * sm(2, 4, abs(z - pathZ(t))) * sm(s_.r * 1.05, s_.r * 1.4, sd_) * (TRD ? sm(1.5, 4, TRD[a]) : 1); if (w <= 0) continue;
      const ci = floor(i / S), cj = floor(j / S), u = (i - ci * S) / S, v = (j - cj * S) / S, i0 = ci * S, i1 = ci * S + S, j0 = cj * S, j1 = cj * S + S;
      if ((ci * 7 + cj * 13) % 2) { if (u + v < 1) triN(i0, j0, i1, j0, i0, j1); else triN(i1, j1, i0, j1, i1, j0); }
      else { if (u > v) triN(i0, j0, i1, j0, i1, j1); else triN(i0, j0, i1, j1, i0, j1); }
      if (fn[0] !== fn[0]) continue; const x = lerp(nr.getX(a), fn[0], w), y = lerp(nr.getY(a), fn[1], w), zz = lerp(nr.getZ(a), fn[2], w), l = hypot(x, y, zz); if (l > 1e-4) nr.setXYZ(a, x / l, y / l, zz / l); } } /* (a degenerate cell at the edge of the land keeps its smooth normal) */
  const mat = patch(new T.MeshStandardMaterial({ roughness: 0.92, vertexColors: true, shadowSide: T.DoubleSide }), { key: 'terrain', noRim: 1, sky: true, tsl: terrainTSL }); // (the ground's paint: tsl_terrain.js; no photo maps, no bump maps, only its true facets)
  // split into sectors that share the vertex buffers, so only the part of the ring in view is drawn
  const NC = LOW ? 16 : 32, per = NT / NC, group = new T.Group(), c = new T.Vector3();
  // Keep COL alive on CPU for groundCol() in lazy buildSector() after GPU upload strips static buffers
  group.userData.colKeep = COL;
  for (let k = 0; k < NC; k++) {
    const cg = new T.BufferGeometry(); for (const n in g.attributes) cg.setAttribute(n, g.attributes[n]);
    cg.setIndex(new T.BufferAttribute(idx.slice(k * per * NZ * 6, (k + 1) * per * NZ * 6), 1));
    P((k + 0.5) / NC * TAU, 0, 18, c); cg.boundingSphere = new T.Sphere(c.clone(), 125);
    const mesh = new T.Mesh(cg, mat); mesh.receiveShadow = true; mesh.castShadow = true; group.add(mesh);
    if (LOW) {
      const fg = new T.BufferGeometry(), fi = new Uint32Array((per >> 1) * (NZ >> 1) * 6); let fp = 0;
      for (const n in g.attributes) fg.setAttribute(n, g.attributes[n]); fg.boundingSphere = cg.boundingSphere;
      for (let i = k * per; i < (k + 1) * per; i += 2) for (let j = 0; j < NZ; j += 2) { const a = i * N1 + j, b = a + 2 * N1; fi[fp++] = a; fi[fp++] = a + 2; fi[fp++] = b; fi[fp++] = a + 2; fi[fp++] = b + 2; fi[fp++] = b; }
      fg.setIndex(new T.BufferAttribute(fi, 1)); const far = new T.Mesh(fg, mat); far.receiveShadow = true; far.visible = false; group.add(far); (group.userData.lod ||= []).push({ near: mesh, far, c: cg.boundingSphere.center }); }
  }
  if (KNOLL0) { // the crest where the figure ends, in cells a quarter the size, so that its dip is truly round
    const q = KNOLL0, S = 4, ni = (q.i1 - q.i0) * S, nj = (q.j1 - q.j0) * S, n = (ni + 1) * (nj + 1), A = {}, ix = [], v = new T.Vector3(), nm = ['uv', 'color', 'splat', 'aut', 'skyv']; for (const k of nm) A[k] = new Float32Array(n * g.attributes[k].itemSize); const ps = new Float32Array(n * 3);
    for (let i = 0; i <= ni; i++) for (let j = 0; j <= nj; j++) { const a = i * (nj + 1) + j, I = min(q.i1 - 1, q.i0 + floor(i / S)), J = min(q.j1 - 1, q.j0 + floor(j / S)), u = i / S - (I - q.i0), w = j / S - (J - q.j0), c = [I * N1 + J, I * N1 + J + 1, (I + 1) * N1 + J, (I + 1) * N1 + J + 1], W4 = [(1 - u) * (1 - w), (1 - u) * w, u * (1 - w), u * w], bl = (arr, m, o) => c.reduce((x, k, e) => x + arr[k * m + o] * W4[e], 0);
      const t = (q.i0 + i / S) / NT * TAU, z = -HW + (q.j0 + j / S) / NZ * W, rim = min(i, j, ni - i, nj - j) == 0; let h = bl(q.H, 1, 0); if (!rim) h = min(h, capH(t, z)); P(t, z, h, v); ps[a * 3] = v.x; ps[a * 3 + 1] = v.y; ps[a * 3 + 2] = v.z;
      for (const k of nm) { const at = k == 'color' ? COL : g.attributes[k].array, m = g.attributes[k].itemSize; for (let o = 0; o < m; o++) A[k][a * m + o] = bl(at, m, o); } A.splat[a * 3 + 1] *= 0.15;
      if (i < ni && j < nj) { const d = a + nj + 1; ix.push(a, a + 1, d, a + 1, d + 1, d); } }
    const kg = new T.BufferGeometry(); kg.setAttribute('position', new T.BufferAttribute(ps, 3)); for (const k of nm) kg.setAttribute(k, new T.BufferAttribute(A[k], g.attributes[k].itemSize)); kg.setIndex(ix); kg.computeVertexNormals();
    const km = new T.Mesh(kg, mat); km.receiveShadow = km.castShadow = true; group.add(km); KNOLL0 = null; }
  if (LOW) letGo(idx);
  { // end faces of the soil bed: from the land surface down to the top of the drum's bronze lip (3.2 m), so the ground never shows as a shell
    // through the glazed end walls. Not lower: the lip lies in the same plane, and the two drawn over each other flickered from afar
    const pos = [], idx = [], col = [], v = new T.Vector3(), n = NT / 4, LIP = 3.2;
    for (const sz of [-1, 1]) { const b0 = pos.length / 3;
      for (let i = 0; i <= n; i++) { const t = i / n * TAU, h = Math.max(LIP, terrain(t, sz * HW)); for (const [hh, c] of [[h, [0.3, 0.22, 0.14]], [Math.max(LIP, h - 2.5), [0.22, 0.16, 0.1]], [LIP, [0.12, 0.09, 0.07]]]) { P(t, sz * HW, hh, v); pos.push(v.x, v.y, v.z); col.push(...c); }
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
  const n = NT / 2, m = 56, pos = [], uv = [], col = [], dep = [], flow = [], idx = [], v = new T.Vector3();
  const push = (t, z, u, w, fl, lvO) => {
    const lv = lvO ?? WATER + min(lift(t, z), riverLvl(norm(t), z)); // (never the bank's rise: by the pump station the mesh's outer edge reached the tableland's lift and stood up into the hill)
    P(t, z, lv, v); pos.push(v.x, v.y, v.z); uv.push(u, w);
    const d = lv - terrain(t, z);
    dep.push(d); flow.push(fl);
    const ab2 = 1 - Math.exp(-max(d, 0) * 0.45);
    const jq = jz(t);
    col.push(lerp(0.07, 0.004, ab2) * (1 - 0.5 * jq), lerp(0.3, 0.05, ab2) * (1 + 0.5 * jq), lerp(0.24, 0.06, ab2) * (1 + 2.2 * jq), d < -0.02 ? 0 : sm(-0.02, 0.9, d) * lerp(0.3, 0.96, ab2));
  };
  for (let i = 0; i <= n; i++) for (let j = 0; j <= m; j++) {
    const t = i / n * TAU, w0 = riverW(t), w = w0 + 3.5 + 20 * lake(t) + 22 * basin(t), q = j / m * 2 - 1; // over the reservoir the water sheet runs wide and the hillsides decide where the shore is
    const zq_ = riverZ(t) + q * w, tq = t + min(14, sag(zq_)) / R * sm(TD - 0.14, TD - 0.03, t) * (1 - sm(TD + 0.05, TD + 0.26, t)) + stepArc(t, zq_) / R; // (by the dam the rows of the sheet follow its arc, so the drop falls between two of them)
    push(tq, zq_, i / n * 272, q * w / 6, (0.25 + 1.5 / w0 + min(3.2, abs(riverLift(t + 0.006) - riverLift(t - 0.006)) * 3.2) + 1.5 * gorgeM(t) + 0.9 * basin(t) + 0.45 * fjw(t) * lake(t)) * (1 - 0.75 * q * q));
    const dD = wrap(t - TD) * R, zq = riverZ(t) + q * w; // (over the dam's lock chamber the sheet is cut in its shader, to the chamber's walls: skipping whole cells left
    // triangles of the lake standing in the chamber above a raft let down)
    if (i < n && j < m && !((i + 1) / n * TAU > G0 - 0.02 && t < G1 + 0.012) /* (the gorge's slots have their own) */ && !(t <= TD + 0.004 && (i + 1) / n * TAU > TD) /* (no sheet across the dam's drop) */) { const a = i * (m + 1) + j, c = a + m + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); }
  }
  for (const f of falls) {
    const [zs, z0] = tribSpan(f), z1 = f === falls[0] ? pools()[0].z - 3.4 : riverZ(f.t) - riverW(f.t) * 0.5, base = pos.length / 3, nz = Math.ceil((z1 - zs) / 0.5), mm = 6;
    for (let i = 0; i <= nz; i++) for (let j = 0; j <= mm; j++) {
      const z = zs + 0.25 + (z1 - zs - 0.25) * i / nz, q = j / mm * 2 - 1, wd = (1.7 + 1.3 * sm(z0 - 12, z0, z)) * (f === falls[0] ? 2.6 : 1), off = fallC(f, z) + q * (wd + 0.3), lv = tribAt(f, z) ?? WATER + riverLift(f.t), drop = abs((tribAt(f, z - 1) ?? lv) - (tribAt(f, z + 1) ?? lv)) / 2;
      push(f.t + off / R, z, z / 6, off / 6, (0.5 + min(2.6, drop * 2.4)) * (1 - 0.4 * q * q), lv + 0.12 * min(1, drop));
      if (i < nz && j < mm) { const a = base + i * (mm + 1) + j, c = a + mm + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); }
    }
  }
  { const ds = TAU / n, t0 = floor((G0 - 0.02) / ds) * ds - 0.06 / R, t1 = Math.ceil((G1 + 0.012) / ds) * ds + 0.06 / R /* (a hand's breadth over the river's own last rows: short of them, a thin crack ran across the water) */, nt = Math.ceil((t1 - t0) * R / 0.9), za = -68, nz = 120, base = pos.length / 3, st = (t1 - t0) / nt, D = new Float32Array((nt + 1) * (nz + 1)); // the slots' water
    for (let i = 0; i <= nt; i++) for (let j = 0; j <= nz; j++) { const t = t0 + i * st, z = za + j; D[i * (nz + 1) + j] = gorgeD(t, z); const fl = min(2.2, abs(riverLift(t + 0.006) - riverLift(t - 0.006)) * 3), on = sm(G0 - 0.02, G0 + 0.03, t) * (1 - sm(G1 - 0.05, G1 + 0.01, t)); push(t, z, t * 43, z / 6, (0.8 + 0.8 * on + fl) * (1 - 0.3 * clamp((D[i * (nz + 1) + j] + 4) / 5, 0, 1))); }
    for (let i = 0; i < nt; i++) for (let j = 0; j < nz; j++) { const a = i * (nz + 1) + j, c = a + nz + 1; if (min(D[a], D[a + 1], D[c], D[c + 1]) < 6.5 || max(dep[base + a], dep[base + a + 1], dep[base + c], dep[base + c + 1]) > -0.4) idx.push(base + a, base + a + 1, base + c, base + a + 1, base + c + 1, base + c); } }
  for (const p of pools()) { const base = pos.length / 3, nr = 5, na = 40; // the bowls' water
    for (let i = 0; i <= nr; i++) for (let k = 0; k <= na; k++) { const an = k / na * TAU, q = i / nr * 1.03 * poolR(p, an), xx = cos(an) * p.rx * q, zz = sin(an) * p.rz * q; push(p.t + xx / R, p.z + zz, (p.z + zz) / 6, xx / 6, 0.3 + 0.4 * Math.exp(-2 * (1 - i / nr)), p.lv);
      if (i < nr && k < na) { const a = base + i * (na + 1) + k, c = a + na + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); } } }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 4));
  g.setAttribute('aDepth', new T.Float32BufferAttribute(dep, 1));
  g.setAttribute('aFlow', new T.Float32BufferAttribute(flow, 1));
  g.setIndex(idx); g.computeVertexNormals();
  const stepDefs = STEPS.map(([c, d]) => [c, riverZ(c), riverW(c), d]);
  const mat = patch(new T.MeshStandardMaterial({ transparent: true, roughness: 0.04, metalness: 0, side: T.DoubleSide, depthWrite: false }), { key: 'water', noMist: true, tsl: waterTSL(tex, foam, stepDefs) }); // (its paint, foam and mirror: tsl_terrain.js)
  const mesh = new T.Mesh(g, mat); mesh.receiveShadow = true; mesh.renderOrder = 2; scene.add(mesh);
  return mesh;
}
