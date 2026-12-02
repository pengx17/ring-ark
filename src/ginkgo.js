// The old ginkgo on the island in the lake, the greatest tree of the land: some fifty metres high, its crown as broad, gold all the year. Its form is
// made here once: the limbs and roots (joined into one solid by wood.js), where the masses of leaves stand, where the lanterns hang
import * as T from 'three';
import { TAU, sin, cos, abs, max, min, rng, lerp } from './common.js';

const K = 8; // (the wood is grown at an eighth and enlarged, so its flutes and bark are those of the other trees')
export function ginkgoForm() {
  const r = rng(20251), V = (x, y, z) => new T.Vector3(x, y, z), curve = (pts, n) => new T.CatmullRomCurve3(pts).getPoints(n), limbs = [], crowns = [], hang = [];
  // the bole: short, broad, a little twisted, dividing low
  const bole = curve([V(0, -0.5, 0), V(0.02, 0.4, 0), V(-0.06, 1.05, 0.05), V(0.04, 1.7, -0.02), V(0.1, 2.35, 0.03)], 26); limbs.push({ pts: bole, r0: 0.62, r1: 0.36, flare: 0.28, sides: 30, k: 0.4, cap: 1 });
  const boleAt = y => bole.reduce((b, p) => abs(p.y - y) < abs(b.y - y) ? p : b, bole[0]);
  const side = (from, dir, len, r0, rise, droop, n = 12) => { // a limb that leaves its parent, swings out and lifts at its end
    const d = dir.clone().normalize(), q = V(-d.z, 0, d.x), w = (r() - 0.5) * 0.5; return curve([from.clone(), from.clone().addScaledVector(d, len * 0.28).add(V(0, rise * len * 0.16, 0)), from.clone().addScaledVector(d, len * 0.6).addScaledVector(q, w * len * 0.22).add(V(0, rise * len * 0.3 - droop * len * 0.12, 0)), from.clone().addScaledVector(d, len).addScaledVector(q, w * len * 0.3).add(V(0, rise * len * 0.5 - droop * len * 0.12, 0))], n); };
  const mains = []; const NM = 8;
  for (let k = 0; k < NM; k++) { const a = k / NM * TAU + (r() - 0.5) * 0.35, y = 1.15 + 0.16 * (k % 3) + 0.12 * r(), b = boleAt(y), L = 2.75 + 0.55 * r(), r0 = 0.25 - 0.02 * (k % 3); // the great boughs, all but level
    const p = side(V(b.x, y - 0.12, b.z), V(cos(a), 0.34 + 0.12 * r(), sin(a)), L, r0, 0.45, 0.9, 22); limbs.push({ pts: p, r0, r1: 0.045, sides: 18, k: 0.2 }); mains.push({ p, r0, a, L, low: 1 }); }
  for (let k = 0; k < 6; k++) { const a = k / 6 * TAU + 0.4 + (r() - 0.5) * 0.4, b = boleAt(1.95), L = 2.1 + 0.5 * r(), r0 = 0.22; // the upper ones, rising
    const p = side(V(b.x, 1.9 + 0.1 * (k % 2), b.z), V(cos(a) * 0.8, 0.95 + 0.2 * r(), sin(a) * 0.8), L, r0, 0.35, 0.2, 18); limbs.push({ pts: p, r0, r1: 0.045, sides: 14, k: 0.18 }); mains.push({ p, r0, a, L }); }
  { const p = side(bole[bole.length - 1], V(0.12, 1, 0.05), 2.0, 0.3, 0.1, 0, 18); limbs.push({ pts: p, r0: 0.34, r1: 0.05, sides: 16, k: 0.22 }); mains.push({ p, r0: 0.3, a: 0, L: 2, lead: 1 }); }
  const mass = (p, s) => crowns.push({ p: p.clone(), s });
  for (const m of mains) { const n = m.p.length - 1;
    for (const [u, sg] of m.lead ? [[0.45, 1], [0.6, -1], [0.75, 1]] : [[0.4, 1], [0.55, -1], [0.7, 1], [0.84, -1]]) { const i = Math.round(u * n), p = m.p[i], t = m.p[min(n, i + 1)].clone().sub(m.p[i - 1]).normalize(), d = t.clone().applyAxisAngle(V(0, 1, 0), sg * (0.65 + 0.35 * r())).add(V(0, 0.22 + 0.2 * r(), 0)).normalize(), L = (1.15 + 0.45 * r()) * (1.15 - 0.4 * u) * (m.lead ? 0.8 : 1), q = side(p, d, L, 0.1, 0.45, 0.2, 9); limbs.push({ pts: q, r0: lerp(m.r0, 0.06, u) * 0.62, r1: 0.02, sides: 8, k: 0.06 });
      mass(q[q.length - 1].clone().add(V(0, 0.18, 0)), 0.95 + 0.3 * r()); if (r() < 0.6) mass(q[Math.round(q.length * 0.5)].clone().add(V(0, 0.34, 0)), 0.75 + 0.2 * r());
      if (m.low) for (const f of [0.45, 0.8]) if (r() < 0.75) hang.push(q[Math.round(f * (q.length - 1))].clone()); }
    mass(m.p[n].clone().add(V(0, 0.15, 0)), 1.0 + 0.25 * r()); mass(m.p[Math.round(n * 0.72)].clone().add(V(0, 0.42, 0)), 0.9 + 0.25 * r());
    if (m.low) for (const f of [0.35, 0.6, 0.85]) hang.push(m.p[Math.round(f * n)].clone()); }
  for (let k = 0; k < 9; k++) { const a = k * 2.4, d = 0.5 + 0.9 * Math.sqrt(k / 9); mass(V(cos(a) * d, 4.55 - 0.35 * d, sin(a) * d), 1.0 + 0.25 * r()); } // (the dome's top closed over)
  for (let k = 0; k < 66; k++) { const e = Math.asin(0.04 + 0.9 * (k + 0.5) / 66), a = k * 2.39996, q = 1 + 0.16 * (r() - 0.5), ce = cos(e); mass(V(cos(a) * ce * 3.2 * q, 1.95 + sin(e) * 3.05 * q, sin(a) * ce * 3.2 * q), 0.95 + 0.35 * r()); } // (one broad dome, its outline broken)
  // the roots: thick as trees, running out over the mound and down into it
  for (let k = 0; k < 13; k++) { const a = k / 13 * TAU + (r() - 0.5) * 0.3, L = 1.25 + 0.95 * r(), w = (r() - 0.5) * 0.8, at = (u, y) => V(cos(a + w * u * u) * L * u, y, sin(a + w * u * u) * L * u), g = u => -5.4 * Math.pow(L * u * K / 24, 2) / K;
    limbs.push({ pts: curve([at(0.12, 0.62), at(0.22, 0.3), at(0.4, 0.1), at(0.62, 0.05 + g(0.62)), at(0.82, 0.0 + g(0.82)), at(1, -0.14 + g(1))], 22), r0: 0.24 + 0.08 * r(), r1: 0.06, sides: 12, k: 0.22 }); }
  return { limbs, crowns, hang, K };
}
