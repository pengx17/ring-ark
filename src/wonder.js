import * as T from 'three';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';
import { R, PI, TAU, sin, cos, max, min, hypot, floor, sm, lerp, noise, rng, P, frame, patch, Builder, merge, setColor, U, crease } from './common.js';
import { Fn, vec3, vec4, uv, abs as tAbs, clamp, dot, length, mod, normalize, sin as tSin, smoothstep, cameraPosition } from 'three/tsl';
import { pavilion } from './east.js';
import { softPine } from './trees.js';
import { pools } from './terrain.js';

// 浮山, the floating mountain. Near the axis the spin barely holds anything down, so an island of rock hangs there, chained to the axle.
// Its top faces the axis and is grassed; its rock underside tapers toward the land far below. Water spilling off the rim leaves with
// only the slow sideways speed of the island's small orbit, so in the turning drum it does not fall straight: it trails off against
// the spin in long curving veils, thinning into spray and a rainbow well before it could reach the ground.
export function buildWonder(scene, mats, lamps, smokes) {
  const T0 = 0.6, Z0 = -48, RI = 44, M = frame(T0, Z0, R - RI, 0).clone().multiply(new T.Matrix4().makeScale(1.45, 1.45, 1.45)); // island top lies RI metres from the axis
  const r = rng(7171), Q = new T.Vector3();
  const rockM = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, fog: false }), { key: 'wonder' }); // a hero object near the axis: kept clear of the distance haze

  // the island body: a density field turned into a surface, flat-shaded; local +y points to the axis
  const N = 52, S = 70, top = (x, z) => 1.6 * noise(x * 0.06 + 3, 1, z * 0.06) + 5 * sm(14, 2, hypot(x - 4, z + 3)) + 2.5 * sm(9, 1, hypot(x + 9, z - 6));
  const prof = y => { const u = min(1, max(0, -y / 44)), st = floor(-y / 5.5), stp = 1 - 0.07 * ((-y / 5.5) - st); return 26 * Math.pow(1 - u, 0.85) * (y < -3 ? stp : 1); }; // an inverted cone of rock beds, each stepping in
  const spikes = [...Array(7)].map((_, k) => { const a = k / 7 * TAU + r(), d = 4 + r() * 10; return [cos(a) * d, sin(a) * d, 10 + r() * 16, 3 + r() * 3.5]; });
  const dens = (x, y, z) => { const a = Math.atan2(z, x), lobe = 1 + 0.12 * sin(a * 3 + 1) + 0.08 * sin(a * 7) + 0.18 * noise(x * 0.07, y * 0.07, z * 0.07);
    let d = min(prof(y) * lobe - hypot(x, z * 1.08), top(x, z) - y);
    for (const [sx, sz, len, rad] of spikes) { const y0 = -30 - 0.4 * hypot(sx, sz), u = (y0 - y) / len, ds = min(rad * (1 - u) - hypot(x - sx, z - sz), y - (y0 - len), y0 + 12 - y); d = max(d, ds); }
    return d; };
  const mc = new MarchingCubes(N, rockM, false, false, 80000);
  for (let k = 0; k < N; k++) for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) mc.field[i + j * N + k * N * N] = dens((i / N * 2 - 1) * S / 2, (j / N * 2 - 1) * S / 2 - S / 2 + 12, (k / N * 2 - 1) * S / 2);
  mc.isolation = 0; mc.update();
  const n = mc.count, src = mc.geometry.attributes.position.array, pos = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { pos[i * 3] = src[i * 3] * S / 2; pos[i * 3 + 1] = src[i * 3 + 1] * S / 2 - S / 2 + 12; pos[i * 3 + 2] = src[i * 3 + 2] * S / 2; }
  const g0_ = new T.BufferGeometry(); g0_.setAttribute('position', new T.BufferAttribute(pos, 3)); g0_.computeVertexNormals(); const g = crease(g0_, 40);
  { const nn = g.attributes.normal, c = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 3) { const y = (pos[i * 3 + 1] + pos[i * 3 + 4] + pos[i * 3 + 7]) / 3, ny = (nn.getY(i) + nn.getY(i + 1) + nn.getY(i + 2)) / 3, v = 0.9 + 0.2 * r(), bed = Math.abs(sin(floor((y + 0.6 * noise(pos[i * 3] * 0.05, 2, 0)) / 4.5) * 12.9898) * 43758.5) % 1;
      let col = bed < 0.45 ? [0.36, 0.27, 0.19] : bed < 0.8 ? [0.29, 0.25, 0.22] : [0.45, 0.35, 0.24]; col = col.map(q => q * v * (ny < -0.3 ? 0.75 : 1));
      if (ny > 0.55 && y > -4) col = [0.16 * v, 0.38 * v, 0.1 * v]; else if (ny > 0.3) col = [0.2 * v, 0.33 * v, 0.13 * v];
      for (let k = 0; k < 3; k++) c.set(col, (i + k) * 3); }
    g.setAttribute('color', new T.BufferAttribute(c, 3)); }
  const body = new T.Mesh(g, rockM); body.matrixAutoUpdate = false; body.matrix.copy(M); body.castShadow = true; body.receiveShadow = true; scene.add(body);

  // on top: a pavilion on the high knoll, pines on the rim, a small pond feeding the falls
  const B = new Builder(); B.at(M);
  B.push(4, top(4, -3) - 0.2, -3, 0.5); pavilion(B, r, 6, 5, 2, lamps); B.pop();
  B.add('slab', new T.CylinderGeometry(1.6, 1.6, 0.4, 10), -9, top(-9, 6) + 0.2, 6, { c: [0.7, 0.68, 0.62] });
  const fb = B.finish(scene, mats); for (const k in fb) { fb[k].castShadow = true; }
  { const kinds = [1, 2, 3].map(sd => softPine(sd + 40, [0.065, 0.2, 0.13])), pm = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), { key: 'wpine' });
    const lists = kinds.map(() => []);
    for (let i = 0; i < 70; i++) { const a = r() * TAU, rr = 6 + r() * 15, x = cos(a) * rr, z = sin(a) * rr; if (hypot(x - 4, z + 3) < 7 || prof(0) * 0.95 < hypot(x, z * 1.08)) continue; lists[floor(r() * 3)].push(M.clone().multiply(new T.Matrix4().compose(Q.set(x, top(x, z) - 0.3, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), r() * TAU), new T.Vector3().setScalar(0.35 + r() * 0.35)))); }
    kinds.forEach((k, j) => { for (const part of [k.leaf, k.trunk]) { const im = new T.InstancedMesh(part, pm, lists[j].length); lists[j].forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; im.frustumCulled = false; scene.add(im); } }); }

  // chains to the axle: four strands of bronze links from the rim, two fore and two aft along the axle
  { const links = [], linkG = new T.TorusGeometry(0.55, 0.16, 5, 10), A = new T.Vector3(), Bv = new T.Vector3(), d = new T.Vector3(), q = new T.Quaternion(), up = new T.Vector3(0, 0, 1);
    for (const [x, z, za] of [[13, 11, 22], [-13, 11, 22], [13, -11, -22], [-13, -11, -22]]) {
      A.set(x, top(x, z) - 0.5, z); Bv.set(0, (RI - 2.6) / 1.45, za / 1.45); d.subVectors(Bv, A); const L = d.length(), nL = floor(L / 0.95); d.normalize(); q.setFromUnitVectors(up, d);
      for (let i = 0; i < nL; i++) { const u = (i + 0.5) / nL, sag = sin(u * PI) * 2.2; const g2 = linkG.clone(); g2.rotateY(PI / 2); if (i % 2) g2.rotateZ(PI / 2); g2.applyQuaternion(q); g2.translate(A.x + d.x * L * u, A.y + d.y * L * u - sag, A.z + d.z * L * u); links.push(g2); } }
    const cg = merge(links.map(l => { l.deleteAttribute('uv'); return l; })); cg.applyMatrix4(M); setColor(cg, [0, 0, 0]); /* (black iron) */ const cm = new T.Mesh(cg, mats.frame); cm.castShadow = true; scene.add(cm); }

  // the falls: three veils leave the rim and trail off against the spin, widening and thinning into spray
  // and one that does reach the land: torn to spray by the turning air it comes down all but straight, into the topmost bowl of the stair on the mountainside
  { const p = pools()[0], a = new T.Vector3(9, -2, -20).applyMatrix4(M), e = P(p.t, p.z, p.lv + 0.2, new T.Vector3()), tA = Math.atan2(a.x, -a.y), rA = hypot(a.x, a.y), tE = Math.atan2(e.x, -e.y), rE = hypot(e.x, e.y), n = 46, at = (u, o) => { const r_ = lerp(rA, rE, u), k = u * u * (3 - 2 * u); return P(lerp(tA, tE, k), lerp(a.z, e.z, k), R - r_, o); }, c = new T.Vector3(), d = new T.Vector3(), s1 = new T.Vector3(), s2 = new T.Vector3();
    for (let q = 0; q < 5; q++) { const ps = [], uv = [], cl = [], id = [], an = q / 5 * PI; for (let k = 0; k <= n; k++) { const u = k / n; at(u, c); at(min(1, u + 0.02), d); if (u > 0.97) at(u - 0.02, d), d.sub(c).negate(); else d.sub(c); d.normalize(); s1.set(0, 0, 1).addScaledVector(d, -d.z).normalize(); s2.crossVectors(d, s1); const w = lerp(1.1, 3.4, Math.pow(u, 0.7)) * (1 + 0.15 * sin(u * 40 + q * 2)), al = (0.9 - 0.55 * sm(0.12, 0.5, u) + 0.2 * sm(0.8, 1, u)) * (q < 3 ? 1 : 0.6);
        for (const sg of [-1, 1]) { ps.push(c.x + (s1.x * cos(an) + s2.x * sin(an)) * w * sg, c.y + (s1.y * cos(an) + s2.y * sin(an)) * w * sg, c.z + (s1.z * cos(an) + s2.z * sin(an)) * w * sg); uv.push(sg < 0 ? 0 : 1, 1 - u * 6); cl.push(al, al, al); } if (k < n) { const b = k * 2; id.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); } }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(ps, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(cl, 3)); g.setIndex(id); g.computeVertexNormals(); const m = new T.Mesh(g, mats.fall); m.renderOrder = 1; m.frustumCulled = false; scene.add(m); }
    for (let k = 0; k < 3; k++) smokes.push({ p: P(p.t + (k - 1) * 2.2 / R, p.z + (k % 2) * 1.5, p.lv + 0.6, new T.Vector3()), t: p.t, mist: 0.45 }); }
  { const fallMat = mats.fall, rim = [[-18, 6], [-14, -14], [9, 19]], parts = [], p0 = new T.Vector3(), c = new T.Vector3(), tg = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), pa = new T.Vector3(), pb = new T.Vector3();
    for (const [x, z] of rim) {
      p0.set(x, -1.5, z).applyMatrix4(M); const r0 = hypot(p0.x, p0.y), t0 = Math.atan2(p0.x, -p0.y), z0 = p0.z, sMax = Math.sqrt(118 * 118 - r0 * r0);
      const at = (s, o) => P(t0 + s / r0 - Math.atan(s / r0), z0 + s * 0.04, R - hypot(r0, s), o);
      for (const k of [0, 1]) { const NS = 90, pos = [], uv = [], col = [], idx = [];
        for (let i = 0; i <= NS; i++) { const u = i / NS, s = sMax * u; at(s, c); at(min(sMax, s + 1), pb); at(max(0, s - 1), pa); tg.subVectors(pb, pa).normalize(); a.set(0, 0, 1).addScaledVector(tg, -tg.z).normalize(); b.crossVectors(tg, a).normalize();
          const dv = k ? b : a, w = 2.4 + 22 * Math.pow(u, 1.5), al = 1.3 * sm(0, 0.03, u) * (1 - sm(0.35, 1, u));
          for (const e of [-1, 1]) { pos.push(c.x + dv.x * w * 0.5 * e, c.y + dv.y * w * 0.5 * e, c.z + dv.z * w * 0.5 * e); uv.push(e > 0 ? 1 : 0, -s / 18); col.push(al, al, al); }
          if (i < NS) { const q2 = i * 2; idx.push(q2, q2 + 1, q2 + 2, q2 + 1, q2 + 3, q2 + 2); } }
        const fg = new T.BufferGeometry(); fg.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); fg.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); fg.setAttribute('color', new T.Float32BufferAttribute(col, 3)); fg.setIndex(idx); fg.computeVertexNormals(); parts.push(fg); }
      const mid = at(sMax * 0.62, new T.Vector3()); smokes.push({ p: mid, t: Math.atan2(mid.x, -mid.y), mist: 1 }); }
    const fm = new T.Mesh(merge(parts), fallMat); fm.frustumCulled = false; scene.add(fm); }

  // a bow in the spray when the sun is behind the viewer
  { const bc = P(T0 + 0.55, Z0, R - 85), bm = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending });
    bm.colorNode = Fn(() => { const q = uv(), b = length(q.sub(0.5)).mul(2).sub(0.74).div(0.14).toVar(); b.lessThan(0).or(b.greaterThan(1)).or(q.y.lessThan(0.5)).discard();
      const k = tSin(b.mul(3.1416)).mul(smoothstep(0.5, 0.62, q.y)).mul(U.uCamDay).mul(smoothstep(0, 0.4, dot(normalize(vec3(bc.x, bc.y, bc.z).sub(cameraPosition)), U.uSun).negate())).mul(0.12);
      return vec4(clamp(tAbs(mod(b.oneMinus().mul(0.82 * 6).add(vec3(0, 4, 2)), 6).sub(3)).sub(1), 0, 1).mul(k), 1); })(); // (the hue runs round the band)
    bm.aoK = 0; const bow = new T.Mesh(new T.PlaneGeometry(70, 70), bm);
    bow.position.copy(bc); bow.frustumCulled = false; bow.onBeforeRender = (r_, s_, cam) => { bow.quaternion.copy(cam.quaternion); bow.updateMatrixWorld(); }; scene.add(bow); }

  return { t: T0, z: Z0, ri: RI };
}
