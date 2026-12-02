import * as T from 'three';
import { R, PI, ALPHA, sin, cos, abs, max, sm, lerp, rng, P, wrap, frame, patch, merge, setColor, crease, U, AX, min, floor } from './common.js';
import { float, vec3, vec4, uniform, texture, uv, clamp, cross, dot, fract, mix, mod, normalize, pow, sin as tSin, smoothstep, cameraPosition, cameraViewMatrix, vertexStage } from 'three/tsl';
import { pointQuads, inst, disc, sstep } from './tsl_props.js';
import { waterLevel, riverZ, riverW, terrain } from './terrain.js';

export const makeBoatGeo = () => {
    // a wupeng boat of the water towns: a long slender hull of dark oiled planks, its sheer sweeping up at bow and stern, a pale
    // gunwale rail, deck boards; amidships three black arched awnings of woven bamboo, the middle one taller, each banded with
    // pale lashings; a long sculling oar trailing from the stern and a lantern on a stake at the bow
    const NS = 28, Lh = 2.9, NR = 13, pos = [], col = [], idx = [], HULL = [0.07, 0.05, 0.035], RAIL = [0.3, 0.22, 0.13], DECK = [0.32, 0.24, 0.15];
    for (let i = 0; i <= NS; i++) { const u = i / NS * 2 - 1, au = abs(u), w = 0.62 * Math.pow(max(0, 1 - Math.pow(au, 2.6)), 0.6) + 0.03, gy = 0.32 + 0.42 * Math.pow(au, 3), z = u * Lh, dp = 0.4 * (1 - 0.55 * u * u);
      const ring = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * PI; ring.push([-cos(a) * w, gy - sin(a) * dp * (0.75 + 0.25 * sin(a))]); } // the rounded bilge, port gunwale to starboard gunwale
      ring.push([w * 0.88, gy - 0.07], [0, gy - 0.12], [-w * 0.88, gy - 0.07], [-w, gy]); // the deck, sitting just below the gunwale
      ring.forEach(([x, y], k) => { pos.push(x, y, z); col.push(...(k > 8 ? DECK : k == 0 || k == 8 ? RAIL : HULL)); });
      if (i < NS) for (let k = 0; k < NR; k++) { const a = i * NR + k, b = i * NR + (k + 1) % NR, c = a + NR, d = b + NR; idx.push(a, c, b, b, c, d); } }
    let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g = crease(g.toNonIndexed(), 40);
    const parts = [g], add = (geo, c) => { let n = geo.toNonIndexed(); n.deleteAttribute('uv'); n = crease(n, 50); setColor(n, c); parts.push(n); };
    for (const [zz, len, rad] of [[-1.05, 0.95, 0.6], [-0.05, 1.05, 0.68], [0.95, 0.9, 0.6]]) { // the awnings
      const aw = new T.CylinderGeometry(rad, rad, len, 18, 1, true, 0, PI); aw.rotateZ(PI / 2); aw.rotateY(PI / 2); aw.translate(0, 0.3, zz); add(aw, [0.045, 0.04, 0.035]);
      for (const e of [-0.46, 0.46]) { const b = new T.TorusGeometry(rad + 0.01, 0.014, 4, 18, PI); b.translate(0, 0.3, zz + e * len); add(b, [0.2, 0.15, 0.09]); } }
    for (const zz of [-2.2, 2.0]) { const th = new T.BoxGeometry(0.9, 0.04, 0.35); th.translate(0, 0.27 + (abs(zz) > 2 ? 0.08 : 0), zz); add(th, DECK); }
    { const oar = new T.CylinderGeometry(0.03, 0.035, 3.2, 6); oar.rotateX(PI / 2 - 0.35); oar.translate(0.25, 0.55, -3.6); add(oar, [0.36, 0.26, 0.15]); const bl = new T.BoxGeometry(0.16, 0.025, 0.7); bl.rotateX(-0.35); bl.translate(0.25, 0.02, -5.0); add(bl, [0.36, 0.26, 0.15]); }
    { // a paper lantern hung from the bow post by a short arm (as on the raft): no bare glowing ball
      const post = new T.CylinderGeometry(0.02, 0.025, 1.0, 6); post.translate(0, 1.08, 2.45); add(post, [0.2, 0.15, 0.1]);
      const arm = new T.CylinderGeometry(0.014, 0.018, 0.4, 6); arm.rotateX(PI / 2 - 0.25); arm.translate(0, 1.6, 2.63); add(arm, [0.2, 0.15, 0.1]);
      const str = new T.CylinderGeometry(0.004, 0.004, 0.14, 3); str.translate(0, 1.56, 2.82); add(str, [0.07, 0.05, 0.04]);
      const body = new T.SphereGeometry(0.11, 14, 10); body.scale(1, 1.2, 1); body.translate(0, 1.37, 2.82); add(body, [1.15, 0.3, 0.1]);
      for (const dy of [0.125, -0.125]) { const cp = new T.CylinderGeometry(0.05, 0.055, 0.03, 10); cp.translate(0, 1.37 + dy, 2.82); add(cp, [0.07, 0.05, 0.04]); }
      const ts = new T.CylinderGeometry(0.011, 0.022, 0.09, 6); ts.translate(0, 1.19, 2.82); add(ts, [0.8, 0.16, 0.06]); }
    return merge(parts);
};
  // the walker's own craft: a bamboo raft of ten thick culms lashed side by side, the bow bent up, a punt pole along one side and a
  // lantern on a stake at the bow for the night
export const makeRaftGeo = () => {
    const parts = [], add = (g, c) => { let n = g.index ? g.toNonIndexed() : g; if (n.attributes.uv) n.deleteAttribute('uv'); n = crease(n, 50); setColor(n, c); parts.push(n); }, rr = rng(31);
    const NC = 10, rad = 0.095, L = 6.4, bow = z => 0.42 * Math.pow(sm(1.7, L / 2, z), 1.6);
    for (let k = 0; k < NC; k++) { const x = (k - (NC - 1) / 2) * rad * 2.02, ln = L * (0.97 + 0.05 * rr()), z0 = -L / 2 + (rr() - 0.5) * 0.12, pts = [];
      for (let i = 0; i <= 16; i++) { const z = z0 + ln * i / 16; pts.push(new T.Vector3(x, 0.1 + bow(z), z)); }
      const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, rad * (0.92 + 0.14 * rr()), 10, false), kk = 0.8 + 0.25 * rr(); add(g, [0.42 * kk, 0.4 * kk, 0.2 * kk]);
      for (let n = 0; n < 7; n++) { const z = z0 + 0.5 + n * 0.95 + rr() * 0.2; if (z > L / 2 - 0.1) break; const nd = new T.TorusGeometry(rad * 1.02, 0.018, 4, 10); nd.translate(x, 0.1 + bow(z), z); add(nd, [0.3 * kk, 0.27 * kk, 0.13 * kk]); } }
    for (const z of [-2.5, -0.9, 0.7, 2.1]) { const w = NC * rad * 2.02 + 0.06, b = new T.CylinderGeometry(0.045, 0.045, w, 8); b.rotateZ(PI / 2); b.translate(0, 0.1 + bow(z) + rad * 0.95, z); add(b, [0.24, 0.17, 0.1]); }
    { const p = new T.CylinderGeometry(0.035, 0.04, 5.6, 8); p.rotateX(PI / 2); p.rotateY(0.06); p.translate(0.62, 0.24, -0.3); add(p, [0.55, 0.46, 0.26]); }
    { // a paper lantern hung from a bamboo stake by a short arm (a bare glowing ball on a stick read as a lollipop)
      const y0 = 0.1 + bow(2.4), z0 = 2.4, BAM = [0.42, 0.36, 0.17], DK = [0.07, 0.05, 0.04];
      const st = new T.CylinderGeometry(0.022, 0.03, 1.25, 8); st.translate(0, y0 + 0.62, z0); add(st, BAM);
      const arm = new T.CylinderGeometry(0.016, 0.02, 0.46, 6); arm.rotateX(PI / 2 - 0.25); arm.translate(0, y0 + 1.27, z0 + 0.21); add(arm, BAM);
      const str = new T.CylinderGeometry(0.004, 0.004, 0.16, 3); str.translate(0, y0 + 1.25, z0 + 0.42); add(str, DK);
      const body = new T.SphereGeometry(0.12, 14, 10); body.scale(1, 1.2, 1); body.translate(0, y0 + 1.04, z0 + 0.42); add(body, [1.15, 0.3, 0.1]);
      for (const dy of [0.135, -0.135]) { const cp = new T.CylinderGeometry(0.055, 0.06, 0.035, 10); cp.translate(0, y0 + 1.04 + dy, z0 + 0.42); add(cp, DK); }
      const ts = new T.CylinderGeometry(0.012, 0.025, 0.1, 6); ts.translate(0, y0 + 0.84, z0 + 0.42); add(ts, [0.8, 0.16, 0.06]); }
    return merge(parts);
};

// birds, fireflies and chimney smoke
export function buildLife(scene, smokes) {
  const r = rng(404);
  // ---- birds: two wing meshes per bird, flapped about the body axis
  const NB = 90, wing = s => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0.16, 0, 0, -0.2, 0, 0, -0.06, 0, s * 0.62, 0.16, 0, 0, -0.06, 0, s * 0.62, 0.05, 0.02, s * 0.3], 3)); g.computeVertexNormals(); return g; };
  const bm = patch(new T.MeshLambertMaterial({ color: 0x1c1c20, side: T.DoubleSide }));
  const wl = new T.InstancedMesh(wing(1), bm, NB), wr = new T.InstancedMesh(wing(-1), bm, NB);
  wl.frustumCulled = wr.frustumCulled = false; scene.add(wl, wr);
  const birds = [...Array(NB)].map((_, i) => { const f = i % 6; return { f, t0: f * 1.05 + r() * 0.12, z0: (r() - 0.5) * 30 + (f % 2 ? 14 : -12), h0: 26 + f * 5 + r() * 9, ph: r() * 9, sp: 0.03 + 0.004 * f, a: 0.5 + r() }; });
  const m = new T.Matrix4(), rot = new T.Matrix4(), mm = new T.Matrix4(), BP_ = new T.Vector3();
  const uPx = uniform(1), uH = uniform(900), rnd = (n, k) => { const a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * k; return inst(a, 3); };
  const around = (p, k) => mod(p.sub(cameraPosition).add(k / 2), k).sub(k / 2).add(cameraPosition), depth = p => cameraViewMatrix.mul(vec4(p, 1)).z.negate(); // (a box of points that goes with the camera, each wrapping round to the far side)
  // ---- fireflies
  const fl = (() => { const q = rnd(500, 44), t = U.uTime, ph = fract(q.mul(0.731)).mul(6.283);
    const p = around(q.add(vec3(tSin(t.mul(0.5).add(ph.x)), tSin(t.mul(0.37).add(ph.y)), tSin(t.mul(0.43).add(ph.z))).mul(1.6)), 44), d = depth(p);
    const vA = vertexStage(sstep(22, 14, d).mul(smoothstep(0.5, 2, d)).mul(pow(tSin(t.mul(1.7).add(ph.x.mul(3))).mul(0.5).add(0.5), 3)));
    return pointQuads(500, { at: p, px: clamp(float(60).div(d), 1.5, 7).mul(uPx), color: vec4(vec3(0.75, 1, 0.3).mul(3).mul(sstep(0.5, 0, disc())).mul(vA).mul(sstep(0.4, 0.05, U.uCamDay)), 1), blending: T.AdditiveBlending }); })();
  scene.add(fl);
  // ---- chimney smoke
  const NP = 14, n = smokes.length * NP, pos = new Float32Array(n * 3), up = new Float32Array(n * 3), ph = new Float32Array(n), kd = new Float32Array(n);
  smokes.forEach((s, i) => { const u = s.p.clone().set(-sin(s.t), cos(s.t), 0); for (let k = 0; k < NP; k++) { const j = i * NP + k; pos.set([s.p.x, s.p.y, s.p.z], j * 3); up.set([u.x, u.y, u.z], j * 3); ph[j] = k / NP + r() * 0.05 + i * 0.37; kd[j] = s.mist || 0; } });
  const sc = document.createElement('canvas'); sc.width = sc.height = 64; { const x = sc.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const smoke = (() => { const aUp = inst(up, 3), aPh = inst(ph, 1), aK = inst(kd, 1), a = fract(U.uTime.mul(mix(0.07, 0.16, aK)).add(aPh)), K = aK.oneMinus(), side = normalize(cross(aUp, vec3(0, 0, 1)));
    const p = inst(pos, 3).add(aUp.mul(a.mul(mix(9, 5, aK)))).add(side.mul(a.mul(a).mul(5).mul(K).add(tSin(a.mul(9).add(aPh.mul(40))).mul(mix(0.35, 1.6, aK))))).add(vec3(0, 0, 1).mul(a.mul(mix(1.5, 5, aK)))), d = depth(p);
    const vA = vertexStage(smoothstep(0, 0.08, a).mul(a.oneMinus().pow(2)).mul(smoothstep(2, 11, d)).mul(mix(1, 0.6, aK)));
    const vL = vertexStage(mix(0.025, 1, smoothstep(-0.08, 0.3, dot(aUp, U.uSun))));
    return pointQuads(n, { at: p, px: uPx.mul(uH).mul(a.mul(2.4).add(0.5)).mul(aK.mul(2.2).add(1)).div(d.max(1)).min(511), /* (WebGL's points stopped at 511 px of themselves; unbounded, a puff near the eye veiled half the frame and cost the gorge 5 ms) */ color: vec4(mix(vec3(0.55, 0.56, 0.58), vec3(0.95, 0.97, 1), vertexStage(aK)).mul(vL), texture(new T.CanvasTexture(sc), uv()).a.mul(vA).mul(0.8)) }); })();
  smoke.renderOrder = 4; if (n) scene.add(smoke);
  // awning boats drifting on the lake and the Li River reach
  // awning boat: a solid lofted hull (gunwale, bilge, keel, with a deck closing it), ends swept up, arched mat cover on hoops, bow lantern
  const boatGeo = makeBoatGeo(), raftGeo = makeRaftGeo();
  const NBT = 9, boats = new T.InstancedMesh(boatGeo, patch(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })), NBT); boats.frustumCulled = false; scene.add(boats);
  // three boats on the reservoir, each keeping to its own stretch of water clear of the islands, so they never bunch up; the rest drift on the river reaches
  const LAKE = [[3.165, -16, 5], [3.29, 20, 6], [3.37, -10, 5]], RIVT = [4.18, 4.62, 4.9, 5.5, 1.7, 0.45];
  const fleet = [...Array(NBT)].map((_, i) => i < 3 ? { lake: 1, t0: LAKE[i][0], z0: LAKE[i][1] * 2, rad: LAKE[i][2], sp: (i % 2 ? 1 : -1) * 0.35, ph: i * 1.7 } : { t0: RIVT[i - 3], sp: i % 2 ? 1 : -1, ph: i * 2.1, k: 0 });
  // how far to one side of the stream's middle a boat may go and still float, its whole length over water deep enough (worked out once along each reach)
  const room = (t, side) => { let o = 0; for (let q = 0.4; q < 9; q += 0.2) { let ok = true; for (const ds of [-3.6, 0, 3.6]) { const tt = t + ds / R, zz = riverZ(t) + (riverZ(tt) - riverZ(t)) + side * (q + 0.9); if (terrain(tt, zz) > waterLevel(tt, zz) - 0.4) ok = false; } if (!ok) break; o = q; } return o; };
  for (const f of fleet) if (!f.lake) { f.room = []; for (let j = 0; j <= 40; j++) { const t = f.t0 + 0.11 * (j / 20 - 1); f.room.push([room(t, -1), room(t, 1)]); } }
  const roomAt = (f, t, side) => { const x = min(39.999, max(0, ((t - f.t0) / 0.11 + 1) * 20)), j = floor(x), k = side < 0 ? 0 : 1; return f.room[j][k] + (f.room[j + 1][k] - f.room[j][k]) * (x - j); };
  // it turns where the stream is widest at either end of its reach; where that is too narrow for its length it does not turn there but drifts back as it lies
  for (const f of fleet) if (!f.lake) { const best = (a, b) => { let bt = f.t0, bw = -1; for (let q = 0; q <= 30; q++) { const t = f.t0 + a + (b - a) * q / 30, w = min(roomAt(f, t, -1), roomAt(f, t, 1)); if (w > bw) { bw = w; bt = t; } } return [bt, bw]; }, [ta, wa] = best(-0.1, -0.035), [tb, wb] = best(0.035, 0.1); f.tm0 = (ta + tb) / 2; f.amp = (tb - ta) / 2; f.turns = min(wa, wb) > 3.7; }
  // a boat's place: the lake's go round in slow ovals, the river's up one side of the stream and down the other, turning at the ends as they drift
  const placeBoat = (f, tm, me, o) => {
    if (f.lake) { const a = f.ph + tm * f.sp / f.rad * 0.9; o.t = f.t0 + cos(a) * f.rad / R; o.z = riverZ(f.t0) + f.z0 * 0.5 + sin(a) * f.rad * 0.7; return o; }
    const a = tm * 0.012 * f.sp + f.ph, s = sin(a), c = cos(a); o.t = f.tm0 + f.amp * s; const side = c >= 0 ? 1 : -1, w = min(2, roomAt(f, o.t, side) * 0.55); let off = f.turns ? side * w * min(1, abs(c) * 4) : min(2.2, roomAt(f, o.t, 1) * 0.6) * 0.7;
    // meeting the visitor's raft, which keeps to the middle, it goes over to the side with more water and lets it by; where the stream is too narrow it waits there close by the bank
    if (me) { const dS = abs(wrap(o.t - me.t)) * R, k = sm(40, 16, dS); if (k > 0) { const l = roomAt(f, o.t, -1), rr = roomAt(f, o.t, 1), sd = f.sd || (f.sd = off >= 0 ? (rr > 2.2 || rr >= l ? 1 : -1) : (l > 2.2 || l >= rr ? -1 : 1)), far = sd * min(3.4, sd < 0 ? l : rr); off += (far - off) * k; } else f.sd = 0; }
    o.z = riverZ(o.t) + off; return o; };
  const b0 = {}, b1 = {};
  return {
    boatGeo, raftGeo, boatMat: boats.material, fleet, placeBoat,
    resize(px, h) { uPx.value = px; uH.value = h * px * 0.9; },
    update(tm, phi, me, cp) {
      for (let i = 0; i < NB; i++) {
        const b = birds[i], t = b.t0 + tm * b.sp + 0.03 * sin(tm * 0.21 + b.ph), z = b.z0 + 9 * sin(tm * 0.13 + b.ph), h = max(b.h0 + 4 * sin(tm * 0.17 + b.ph * 2), terrain(t, z) + 9, terrain(t + 8 / R, z) + 7, terrain(t - 8 / R, z) + 7); // (over the hills, not through them)
        const day = sm(0.05, 0.3, sin(ALPHA) * sin(phi - t)), s = 1.5 * day * (cp ? sm(12, 40, P(t, z, h, BP_).distanceTo(cp)) : 1); // (a bird that passes close to the eye shrinks away rather than sweep across the view as a black wedge)
        frame(t, z, h, 0.3 * cos(tm * 0.13 + b.ph), s, m);
        const fa = sin(tm * (7 + b.a) + b.ph) * 0.7 + 0.15;
        wl.setMatrixAt(i, mm.multiplyMatrices(m, rot.makeRotationAxis(AX, -fa))); wr.setMatrixAt(i, mm.multiplyMatrices(m, rot.makeRotationAxis(AX, fa)));
      }
      wl.instanceMatrix.needsUpdate = wr.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NBT; i++) {
        const f = fleet[i]; placeBoat(f, tm - 0.6, me, b0); placeBoat(f, tm, me, b1); const { t, z } = b1; // it points the way it goes, turning as a boat turns; meeting the raft it lies along the stream
        { const ds = wrap(b1.t - b0.t) * R, dz = b1.z - b0.z, along = Math.atan2(R * 0.02, riverZ(t + 0.01) - riverZ(t - 0.01)), way = f.turns === false ? along : Math.hypot(ds, dz) > 1e-4 ? Math.atan2(ds, dz) : f.yaw ?? along; f.yaw ??= way; let d = wrap(way - f.yaw); const dtm = min(0.1, max(0, tm - (f.tm ?? tm))); f.tm = tm; if (dtm == 0) f.yaw = way; else f.yaw += max(-0.25 * dtm, min(0.25 * dtm, d * dtm)); }
        const yaw = f.yaw;
        frame(t, z, waterLevel(t, z) - 0.06 + 0.025 * sin(tm * 1.3 + i), yaw, 1.15, m); boats.setMatrixAt(i, m);
      }
      boats.instanceMatrix.needsUpdate = true;
    },
  };
}
