// the gorge's rope bridges: plank treads on two sagging cables, hand ropes and a net of hangers between stout posts. They sway a little in the wind and give
// under whoever walks on them (main.js sets WALK: which bridge, how far along, how much of the weight is on it)
import * as T from 'three';
import { uniform, attribute, positionLocal, positionGeometry, vec3, sin, exp, float, normalize, step, abs as nabs } from 'three/tsl';
import { R, PI, P, rng, frame, hypot, floor, U, patch } from './common.js';
import { terrain } from './terrain.js';

export const ROPES = [], SAG = 0.085; // {t, za, zb, h0, h1}; how far it hangs, of its length
export const WALK = uniform(new T.Vector3(-9, 0.5, 0)); // which, where along it (0 to 1), how much

export function buildRopes(scene) {
  if (!ROPES.length) return; const pos = [], nor = [], col = [], br = [], A = new T.Vector3(), rr = rng(6006);
  ROPES.forEach((b, bi) => {
    const l = b.zb - b.za, M = new T.Matrix4(), add = (g, c, inB = true, m = null) => { if (m) g.applyMatrix4(m); g = g.index ? g.toNonIndexed() : g; const p = g.attributes.position, n = g.attributes.normal; for (let i = 0; i < p.count; i++) { const z = p.getZ(i), u = z / l; A.set(p.getX(i), p.getY(i), z); P(b.t + A.x / R, b.za + z, A.y, A); pos.push(A.x, A.y, A.z); const nx = n.getX(i), ny = n.getY(i), c_ = Math.cos(b.t), s_ = Math.sin(b.t); nor.push(nx * c_ - ny * s_, nx * s_ + ny * c_, n.getZ(i)); col.push(...c); br.push(bi, inB ? Math.min(1, Math.max(0, u)) : 0, l); } };
    const at = u => b.h0 + (b.h1 - b.h0) * u - SAG * l * 4 * u * (1 - u), atH = u => at(u) + 1.12 - 0.22 * 4 * u * (1 - u), atM = u => at(u) + 0.52 - 0.08 * 4 * u * (1 - u), ROPE = [0.2, 0.15, 0.09], WOOD = [[0.2, 0.135, 0.08], [0.175, 0.118, 0.07], [0.23, 0.16, 0.1]], POST = [0.13, 0.085, 0.052];
    const slope = u => Math.atan2((at(u + 0.01) - at(u - 0.01)), 0.02 * l), n = floor(l / 0.46);
    for (let k = 0; k < n; k++) { const u = (k + 0.5) / n, g = new T.BoxGeometry(1.5 + 0.16 * (rr() - 0.5), 0.07, 0.33); M.makeRotationFromEuler(new T.Euler(-slope(u), 0.05 * (rr() - 0.5), 0.05 * (rr() - 0.5))).setPosition(0.05 * (rr() - 0.5), at(u) - 0.035, u * l); add(g, WOOD[floor(rr() * 3)], true, M); }
    const tube = (x, f, r, c) => { const pts = []; for (let k = 0; k <= 24; k++) pts.push(new T.Vector3(x, f(k / 24), k / 24 * l)); add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 40, r, 5), c); };
    for (const s of [-1, 1]) { tube(s * 0.66, u => at(u) - 0.1, 0.055, ROPE); tube(s * 0.84, atH, 0.05, ROPE); tube(s * 0.8, atM, 0.03, ROPE);
      const m = floor(l / 0.95); for (let k = 1; k < m; k++) { const u = k / m, y0 = at(u) - 0.1, y1 = atH(u), g = new T.CylinderGeometry(0.022, 0.022, y1 - y0, 5); M.makeRotationZ(-s * 0.16).setPosition(s * 0.75, (y0 + y1) / 2, u * l); add(g, ROPE, true, M); }
      for (const e of [0, 1]) { const y = e ? b.h1 : b.h0, zz = e ? l + 0.12 : -0.12, g = new T.CylinderGeometry(0.13, 0.17, 2.5, 8); M.makeTranslation(s * 0.92, y + 0.35, zz); add(g, POST, false, M); add(new T.CylinderGeometry(0.19, 0.19, 0.3, 8), ROPE, false, M.clone().makeTranslation(s * 0.92, y + 1.12, zz)); add(new T.CylinderGeometry(0.16, 0.2, 0.14, 8), POST, false, M.clone().makeTranslation(s * 0.92, y + 1.64, zz));
        const gz = (e ? 1 : -1) * 2.6, gy = terrain(b.t + s * 0.92 / R, b.za + zz + gz) - y + 0.1, pts = [new T.Vector3(s * 0.92, y + 1.12, zz), new T.Vector3(s * 1.1, y + gy, zz + gz)]; add(new T.TubeGeometry(new T.LineCurve3(...pts), 1, 0.05, 5), ROPE, false); const st = new T.CylinderGeometry(0.09, 0.12, 0.8, 6); add(st, POST, false, M.clone().makeTranslation(s * 1.1, y + gy + 0.1, zz + gz)); } }
    for (const e of [0, 1]) { const g = new T.BoxGeometry(2.1, 0.22, 0.5); add(g, POST, false, M.clone().makeTranslation(0, (e ? b.h1 : b.h0) - 0.1, e ? l + 0.2 : -0.2)); }
  });
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setAttribute('aBr', new T.Float32BufferAttribute(br, 3));
  const move = () => { const a = attribute('aBr', 'vec3'), p = positionGeometry, u = a.y, k = sin(u.mul(PI)), ph = a.x.mul(2.4), up = normalize(vec3(p.x.negate(), p.y.negate(), 0)), sd = vec3(up.y, up.x.negate(), 0), on = step(nabs(a.x.sub(WALK.x)), 0.5).mul(WALK.z), q = u.sub(WALK.y).mul(a.z).div(2.6), near = exp(q.mul(q).negate()),
    dip = k.mul(near.mul(0.3).add(0.1)).mul(on), sw = sin(U.uTime.mul(0.8).add(ph)).mul(0.1).add(sin(U.uTime.mul(1.9).add(ph).add(u.mul(5))).mul(0.03)).mul(k), bob = sin(U.uTime.mul(1.35).add(ph).add(u.mul(7))).mul(0.035).mul(k);
    return positionLocal.add(up.mul(bob.sub(dip))).add(sd.mul(sw)); };
  const x = new T.Mesh(g, patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95 }), { key: 'ropeBridge', tsl: { position: move } })); x.material.castShadowPositionNode = positionLocal; x.castShadow = x.receiveShadow = true; x.frustumCulled = false; scene.add(x);
}
