// where one stands to see the figure: a ring of flowers laid in the turf
import * as T from 'three';
import { R, sin, cos, PI, rng, frame } from './common.js';

// small flowers low in the turf, in drifts, over the knoll before it
export function posies(B, ground, ok) {
  const r = rng(616), COL = [[0.72, 0.71, 0.66], [0.62, 0.36, 0.02], [0.50, 0.018, 0.014]]; let n = 0; const spots = Array.from({ length: 64 }, () => [5.86 + 0.17 * r(), 26 + 34 * r(), floorN(r() * 3)]);
  for (const [t0, z0, c] of spots) for (let k = 0; k < 9; k++) { const a = r() * 2 * PI, d = 1.9 * Math.sqrt(r()), t = t0 + cos(a) * d / 205, z = z0 + sin(a) * d; if (!ok(t, z)) continue;
    const s = 0.13 + 0.07 * r(), g = new T.SphereGeometry(s, 6, 3, 0, 2 * PI, 0, PI / 2); g.scale(1, 0.7, 1);
    B.at(frame(t, z, ground(t, z) + 0.07, r() * 6)); B.add('paint', g, 0, 0, 0, { c: COL[c] }); n++; }
  return n;
}
const floorN = Math.floor;
export function wreath(B, t0, z0, ground, yaw) { // (forward: -z turned by yaw)
  const r = rng(515), GREEN = [0.10, 0.24, 0.03], GREEN2 = [0.14, 0.30, 0.04], RED = [0.50, 0.018, 0.014], WHITE = [0.72, 0.71, 0.66], GOLD = [0.62, 0.36, 0.02];
  const flower = (x, z, c, h, s) => { const t = t0 + x / (R - 52), zz = z0 + z; B.at(frame(t, zz, ground(t, zz), r() * 6.28)); const tx = (r() - 0.5) * 0.16, put = (g, x_, y, z_, col) => B.add('paint', g, x_, y, z_, { c: col }), top = [0, h, 0];
    for (let k = 0; k < 3; k++) { const g = new T.SphereGeometry(1, 7, 4); g.scale(0.06, 0.02, 0.16); g.translate(0, 0, 0.16); g.rotateX(-0.12); g.rotateY(k * 2.1 + 0.6 * r()); put(g, 0, 0.03, 0, k % 2 ? GREEN2 : GREEN); } // (flowers laid in the turf, no stems: a few leaves under each)
    for (let p = 0; p < 5; p++) { const g = new T.SphereGeometry(1, 7, 4); g.scale(0.105 * s, 0.032 * s, 0.135 * s); g.translate(0, 0, 0.135 * s); g.rotateX(-0.30); g.rotateY(p / 5 * 2 * PI); g.rotateX(tx); put(g, ...top, c); }
    const g = new T.SphereGeometry(0.068 * s, 7, 5); g.scale(1, 0.75, 1); put(g, 0, h + 0.035, 0, c === GOLD ? RED : GOLD); };
  const N = 40, RR = 2.35; for (let k = 0; k < N; k++) { const a = (k + 0.25 * (r() - 0.5)) / N * 2 * PI, q = RR + (r() - 0.5) * 0.22; flower(sin(a) * q, cos(a) * q, k % 4 == 2 ? WHITE : RED, 0.07 + 0.03 * r(), 1.0 + 0.2 * r()); }
}
