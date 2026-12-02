// The wood of a tree as one continuous form. Limbs and roots grow as tapered curves (trees.js); here they are joined into one solid, the
// smooth union of all of them, so a limb comes out of the trunk with a swelling and a root spreads out of its foot, with no collar where
// one pipe is pushed into another. Broad, uneven flutes run up the trunk and on into the limbs, and the girth is never even. Each limb
// is still drawn as its own tube of long quads, but every vertex is moved out to the solid's surface and takes the solid's normal: where
// two tubes meet they lie on the same surface and shade alike, so no seam shows
import * as T from 'three';
import { TAU, sin, cos, abs, max, min, hypot, floor, sm, lerp, noise, rng } from './common.js';

// limbs: [{ pts: [Vector3…], r0, r1, flare, sides, k }] (r0, r1: girth at its ends; flare: how much the foot swells; sides: of its tube); the first is the trunk
export function woodSkin(limbs, seed, { flute = 0.1, gnarl = 0, paint }) {
  const r = rng(seed * 131 + 7), L = [], V = new T.Vector3(), G = new T.Vector3(), C = new T.Vector3(), Nn = new T.Vector3(), Bn = new T.Vector3();
  // each limb as segments, with the girth and a frame carried along it
  for (const m of limbs) { const n = m.pts.length, seg = [], tg = new T.Vector3(), q = new T.Vector3(); let nrm = null, acc = 0; const ph = [r() * TAU, r() * TAU, r() * TAU], bx = new T.Box3(), len = m.pts.reduce((s, p, i) => i ? s + p.distanceTo(m.pts[i - 1]) : 0, 0);
    for (let i = 0; i < n; i++) { const p = m.pts[i]; if (i) acc += p.distanceTo(m.pts[i - 1]);
      tg.copy(m.pts[min(n - 1, i + 1)]).sub(m.pts[max(0, i - 1)]).normalize();
      if (!nrm) { nrm = abs(tg.y) < 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0); nrm.sub(q.copy(tg).multiplyScalar(nrm.dot(tg))).normalize(); } else nrm.sub(q.copy(tg).multiplyScalar(nrm.dot(tg))).normalize();
      const rr = lerp(m.r0, m.r1, i / (n - 1)) * (1 + (m.flare || 0) * Math.exp(-max(0, p.y) * 2.2)) * (1 + 0.09 * sin(acc * 1.7 / max(0.3, m.r0 * 2.2) + ph[2]) * sm(0.08, 0.25, m.r0)); /* (uneven girth) */
      seg.push({ x: p.x, y: p.y, z: p.z, r: rr, s: acc, n: nrm.clone(), b: new T.Vector3().crossVectors(tg, nrm) }); bx.expandByPoint(p); }
    L.push({ seg, ph, k: m.k, sides: m.sides, len, A: flute * sm(0.07, 0.2, m.r0), bx: bx.expandByScalar(max(m.r0, m.r1) * 2.4 + m.k), m }); }
  // one limb's distance: to the nearest point of its axis, less the girth there, fluted round the axis
  const limbD = (l, x, y, z) => { let bd = 1e9, bi = 0, bt = 0; const S = l.seg;
    for (let i = 0; i < S.length - 1; i++) { const a = S[i], b = S[i + 1], dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, t = min(1, max(0, ((x - a.x) * dx + (y - a.y) * dy + (z - a.z) * dz) / (dx * dx + dy * dy + dz * dz + 1e-9))), ex = x - a.x - dx * t, ey = y - a.y - dy * t, ez = z - a.z - dz * t, d = Math.sqrt(ex * ex + ey * ey + ez * ez) - lerp(a.r, b.r, t); if (d < bd) { bd = d; bi = i; bt = t; } }
    if (!l.A) return bd; const a = S[bi], b = S[bi + 1], px = x - lerp(a.x, b.x, bt), py = y - lerp(a.y, b.y, bt), pz = z - lerp(a.z, b.z, bt), u = px * a.n.x + py * a.n.y + pz * a.n.z, v = px * a.b.x + py * a.b.y + pz * a.b.z, an = Math.atan2(v, u), s = lerp(a.s, b.s, bt), rr = lerp(a.r, b.r, bt);
    // flutes: five or so uneven ribs, turning slowly as they climb, deeper in some places than others; they fade into the far end
    const f = 0.6 * sin(an * 3 + l.ph[0] + s * 0.28) + 0.55 * (1 - 2 * abs(sin(an * 2.5 + l.ph[1] - s * 0.2))) + (gnarl ? gnarl * noise(x * 1.7 + seed, y * 0.9, z * 1.7) : 0);
    return bd - rr * l.A * f * (1 - 0.6 * sm(0.75, 1, s / l.len)); };
  const solid = (x, y, z) => { let d = 1e9; for (const l of L) { const b = l.bx; if (x < b.min.x || y < b.min.y || z < b.min.z || x > b.max.x || y > b.max.y || z > b.max.z) continue; const e = limbD(l, x, y, z); if (d > 1e8) { d = e; continue; } const k = l.k, h = max(k - abs(d - e), 0) / k; d = min(d, e) - h * h * k * 0.25; } return d; };
  const grad = (x, y, z, e, o) => o.set(solid(x + e, y, z) - solid(x - e, y, z), solid(x, y + e, z) - solid(x, y - e, z), solid(x, y, z + e) - solid(x, y, z - e)).normalize();
  const pos = [], nor = [], col = [], idx = [];
  for (const l of L) { const S = l.seg, n = S.length, sides = l.sides, base = pos.length / 3;
    for (let i = 0; i < n; i++) { const a = S[i]; for (let q = 0; q < sides; q++) { const an = q / sides * TAU; Nn.copy(a.n).multiplyScalar(cos(an)).addScaledVector(a.b, sin(an));
      // out from the axis to the surface; a vertex deep in other wood stops short and stays hidden inside
      let t = a.r * 0.55, hit = false; for (let w = 0; w < 10; w++) { const d = solid(a.x + Nn.x * t, a.y + Nn.y * t, a.z + Nn.z * t); if (abs(d) < a.r * 0.004) { hit = true; break; } t -= d * 0.85; if (t > a.r * 1.9) { t = a.r * 1.9; break; } if (t < a.r * 0.2) { t = a.r * 0.2; break; } }
      const x = a.x + Nn.x * t, y = a.y + Nn.y * t, z = a.z + Nn.z * t; grad(x, y, z, a.r * 0.12, G); if (!isFinite(G.x)) G.copy(Nn); pos.push(x, y, z); nor.push(G.x, G.y, G.z); C.set(x, y, z);
      // the hollow between two ribs and the crook of a fork hold the dark
      const hol = solid(x + G.x * a.r * 0.35, y + G.y * a.r * 0.35, z + G.z * a.r * 0.35) / (a.r * 0.35); const c = paint(C, sm(0.3, 1.1, hol)); col.push(c[0], c[1], c[2]); }
      if (i < n - 1) for (let q = 0; q < sides; q++) { const b = base + i * sides + q, c = base + i * sides + (q + 1) % sides; idx.push(b, c, b + sides, c, c + sides, b + sides); } }
    if (l.m.cap) { const a = S[n - 1], p = S[n - 2], c0 = pos.length / 3, b0 = base + (n - 1) * sides; V.set(a.x - p.x, a.y - p.y, a.z - p.z).normalize(); pos.push(a.x + V.x * a.r * 0.7, a.y + V.y * a.r * 0.7, a.z + V.z * a.r * 0.7); nor.push(V.x, V.y, V.z); const c = paint(C.set(a.x, a.y, a.z), 1); col.push(c[0], c[1], c[2]); for (let q = 0; q < sides; q++) idx.push(b0 + q, b0 + (q + 1) % sides, c0); } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); return g.toNonIndexed();
}
