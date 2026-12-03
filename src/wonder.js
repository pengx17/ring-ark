import * as T from 'three';
import { MarchingCubes } from 'three/examples/jsm/objects/MarchingCubes.js';
import { R, PI, TAU, sin, cos, abs, max, min, hypot, floor, sm, lerp, clamp, noise, rng, P, frame, patch, Builder, merge, setColor, U, crease } from './common.js';
import { Fn, float, vec2, vec3, vec4, mix, uv, abs as tAbs, clamp as tClamp, dot, fract, length, mod, normalize, sin as tSin, smoothstep, cameraPosition, positionLocal, normalGeometry, diffuseColor } from 'three/tsl';
import { vn } from './tsl.js';
import { pavilion, octFlyingRoof } from './east.js';
import { softPine, branchTree, cliffBlock, facetRock, clumpCardMat } from './trees.js';
import { birchHooks } from './tsl_foliage.js';
import { pools } from './terrain.js';

const CRIM = [0.76, 0.22, 0.16], DARKW = [0.36, 0.29, 0.23], STONE = [0.84, 0.83, 0.79], STONE_HI = [0.94, 0.93, 0.90];

function makeWonderRockMat() {
  const m = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.94, fog: false }), {
    key: 'wonder',
    tsl: {
      setup(n) {
        n.setupDiffuseColor = function (b) {
          T.MeshStandardNodeMaterial.prototype.setupDiffuseColor.call(this, b);
          const vc = diffuseColor.rgb;
          const p = positionLocal, nL = normalize(normalGeometry);
          const ny = nL.y;
          const isTopGrass = smoothstep(0.02, 0.10, vc.g.sub(vc.r));

          const warp = vn(p.mul(0.085)).sub(0.5).mul(3.4).add(vn(p.mul(0.24).add(4.1)).sub(0.5).mul(0.95));
          const yS = p.y.add(warp);
          const b1 = vn(vec3(float(1.7), yS.mul(0.32), float(2.3)));
          const b2 = vn(vec3(p.x.mul(0.06), yS.mul(0.75).add(7.2), p.z.mul(0.06)));
          const macro = vn(p.mul(0.07).add(11.3));

          const bedCream = vec3(0.45, 0.37, 0.25);
          const bedOchre = vec3(0.31, 0.23, 0.14);
          const bedSlate = vec3(0.16, 0.155, 0.145);
          const bedUmber = vec3(0.12, 0.095, 0.075);
          let rock = mix(bedOchre, bedCream, smoothstep(0.48, 0.76, b1)).toVar();
          rock.assign(mix(rock, bedSlate, smoothstep(0.16, 0.42, b1).oneMinus().mul(0.84)));
          rock.assign(mix(rock, bedUmber, smoothstep(0.58, 0.84, b2).mul(0.66)));
          rock.mulAssign(macro.mul(0.24).add(0.88));

          const seamF = tAbs(fract(yS.mul(0.28)).sub(0.5));
          const hCrack = smoothstep(0.0, 0.068, seamF).oneMinus();
          const vField = tAbs(vn(vec3(p.x.mul(0.17), p.y.mul(0.045), p.z.mul(0.17)).add(3.5)).sub(0.5));
          const vCrack = smoothstep(0.0, 0.040, vField).oneMinus().mul(smoothstep(0.38, 0.74, vn(p.mul(0.11).add(19.0))));
          const crack = tClamp(hCrack.mul(0.84).add(vCrack.mul(0.88)), 0.0, 1.0);
          rock.mulAssign(float(1.0).sub(crack.mul(0.56)));

          const underF = smoothstep(-0.45, 0.05, ny).oneMinus();
          rock.mulAssign(mix(vec3(1.0), vec3(0.70, 0.75, 0.84), underF.mul(0.72)));

          const seamMoss = hCrack.mul(smoothstep(0.12, 0.52, ny)).mul(smoothstep(0.38, 0.74, vn(p.mul(0.16).add(8.4))));
          const ledgeMoss = smoothstep(0.34, 0.72, ny).mul(smoothstep(-16.0, 4.0, p.y)).mul(smoothstep(0.26, 0.64, vn(p.mul(0.15).add(2.2))));
          const mossMask = tClamp(seamMoss.mul(0.82).add(ledgeMoss.mul(0.92)), 0.0, 0.90);
          const mossCol = mix(vec3(0.055, 0.145, 0.048), vec3(0.105, 0.215, 0.065), vn(p.mul(0.22).add(5.1)));
          rock.assign(mix(rock, mossCol, mossMask));

          const turfCol = mix(vec3(0.17, 0.36, 0.08), vec3(0.28, 0.46, 0.12), vn(p.mul(0.18).add(13.7)));
          const outCol = mix(rock, turfCol, isTopGrass);
          diffuseColor.assign(vec4(outCol, 1.0));
        };
      },
    },
  });
  return m;
}

function paintRock(g, mossY, tint = 1.0) {
  const gN = g.index ? g.toNonIndexed() : g;
  if (gN.attributes.uv) gN.deleteAttribute('uv');
  gN.computeVertexNormals();
  const gc = crease(gN, 36);
  const p = gc.attributes.position, nn = gc.attributes.normal, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 3) {
    const my = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) / 3;
    const ny = (nn.getY(i) + nn.getY(i + 1) + nn.getY(i + 2)) / 3;
    let col = [0.40 * tint, 0.34 * tint, 0.25 * tint];
    if (ny > 0.58 && my >= mossY) col = [0.18, 0.38, 0.10];
    for (let k = 0; k < 3; k++) c.set(col, (i + k) * 3);
  }
  gc.setAttribute('color', new T.BufferAttribute(c, 3));
  return gc;
}

function addKarstSpire(rockParts, { seed, cx, cz, yTop, yBot, rx, rz, sides = 10, tiers = 10, ribs = 6, mossY = yTop - 2.4, leanX = 0, leanZ = 0, plat = 0.94, botK = 0.24 }) {
  const rr = rng(seed), H = yTop - yBot, ph1 = rr() * TAU, ph2 = rr() * TAU;
  const angPert = [...Array(sides)].map(() => (rr() - 0.5) * 0.16);
  const radPert = [...Array(sides)].map((_, k) => {
    const a = k / sides * TAU;
    return 0.88 + 0.22 * rr() + 0.12 * sin(a * 3 + ph1) + 0.08 * cos(a * 5 + ph2);
  });
  for (let t = 0; t < tiers; t++) {
    const u0 = t / tiers, u1 = (t + 1) / tiers;
    const y0 = lerp(yBot, yTop, u0), y1 = lerp(yBot, yTop, u1);
    const prof = u => {
      const base = lerp(botK, 1.0, Math.pow(clamp(u / 0.88, 0, 1), 0.72));
      const shelf = 1.0 + 0.13 * sin(u * PI * 3.5 + seed * 0.7);
      const cap = u > 0.90 ? lerp(1.0, plat, sm(0.90, 1.0, u)) : 1.0;
      return max(botK * 0.85, base * shelf * cap);
    };
    const ledge = t < tiers - 1 ? (t % 2 === 0 ? 1.08 : 0.94) : 1.02;
    const s0 = prof(u0) * ledge, s1 = prof(u1) * (t === tiers - 1 ? 1.02 : ledge * 1.06);
    const ox0 = cx + leanX * (1 - u0) * (1 - u0), oz0 = cz + leanZ * (1 - u0) * (1 - u0);
    const ox1 = cx + leanX * (1 - u1) * (1 - u1), oz1 = cz + leanZ * (1 - u1) * (1 - u1);
    const pos = [], idx = [];
    for (let k = 0; k < sides; k++) {
      const a = k / sides * TAU + angPert[k];
      const j0 = 0.93 + 0.14 * noise(cos(a) * 2 + seed, t * 1.7, sin(a) * 2);
      const j1 = 0.93 + 0.14 * noise(cos(a) * 2 + seed, (t + 1) * 1.7, sin(a) * 2);
      const rp = radPert[k];
      pos.push(ox0 + cos(a) * rx * s0 * rp * j0, y0, oz0 + sin(a) * rz * s0 * rp * j0);
      pos.push(ox1 + cos(a) * rx * s1 * rp * j1, y1, oz1 + sin(a) * rz * s1 * rp * j1);
    }
    for (let k = 0; k < sides; k++) {
      const a0 = k * 2, a1 = a0 + 1, b0 = ((k + 1) % sides) * 2, b1 = b0 + 1;
      idx.push(a0, a1, b0, a1, b1, b0);
    }
    const cTop = pos.length / 3; pos.push(ox1, y1 + (t === tiers - 1 ? 0.04 : 0.02), oz1);
    const cBot = pos.length / 3; pos.push(ox0, y0 - (t === 0 ? 0.85 : 0.04), oz0);
    for (let k = 0; k < sides; k++) {
      const a1 = k * 2 + 1, b1 = ((k + 1) % sides) * 2 + 1;
      idx.push(cTop, b1, a1);
      const a0 = k * 2, b0 = ((k + 1) % sides) * 2;
      idx.push(cBot, a0, b0);
    }
    const sg = new T.BufferGeometry();
    sg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    sg.setIndex(idx);
    rockParts.push(paintRock(sg, mossY));
  }
  for (let k = 0; k < ribs; k++) {
    const a = k / ribs * TAU + rr() * 0.55;
    const uMid = 0.26 + 0.52 * rr();
    const rh = H * (0.20 + 0.18 * rr());
    const rw = (rx + rz) * 0.5 * (0.24 + 0.14 * rr());
    const rd = rw * (0.82 + 0.35 * rr());
    const rRad = lerp(botK, 0.90, Math.pow(clamp(uMid, 0.12, 0.94), 0.72));
    const bx = cx + cos(a) * rx * rRad + leanX * (1 - uMid) * (1 - uMid);
    const bz = cz + sin(a) * rz * rRad + leanZ * (1 - uMid) * (1 - uMid);
    const by = lerp(yBot + rh * 0.38, yTop - rh * 0.42, uMid);
    const cb = cliffBlock(seed * 13 + k * 5 + 1);
    cb.scale(rw, rh * 0.46, rd); cb.rotateY(-a + (rr() - 0.5) * 0.4); cb.translate(bx, by, bz);
    rockParts.push(paintRock(cb, by + rh * 0.15, 0.96));
  }
}

function addLedgeShrubs(scene, M, anchors) {
  const cardM = clumpCardMat(0);
  const pos = [], nor = [], uvs = [], col = [], cen = [], idx = [];
  const lobes = [
    [0.0, 0.15, 0.0, 1.38, 1.00],
    [-1.18, 0.02, 0.46, 1.06, 0.90],
    [1.15, -0.06, -0.34, 1.04, 0.88],
    [0.24, 0.56, 0.42, 0.96, 1.08],
    [-0.64, -0.44, 0.82, 0.88, 0.74],
    [0.72, -0.58, 0.62, 0.82, 0.70],
    [-0.18, -1.08, 0.78, 0.68, 0.58],
  ];
  for (const [lx, ly, lz, rad, lit] of lobes) {
    const tR = 0.044 * lit, tG = 0.145 * lit, tB = 0.046 * lit;
    for (const ang of [0, PI * 0.34, PI * 0.67]) {
      const b0 = pos.length / 3, ca = cos(ang) * rad, sa = sin(ang) * rad;
      for (const [sx, sy, uu, vv] of [[-1, 1, 0, 1], [1, 1, 1, 1], [1, -1, 1, 0], [-1, -1, 0, 0]]) {
        pos.push(lx + ca * sx, ly + rad * 0.92 * sy, lz + sa * sx);
        nor.push(ca * 0.38, 0.74, sa * 0.38);
        uvs.push(uu, vv);
        cen.push(lx, ly, lz, rad * 1.06);
        col.push(tR, tG, tB);
      }
      idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2);
    }
  }
  const vg = new T.BufferGeometry();
  vg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  vg.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  vg.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  vg.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  vg.setAttribute('cen', new T.Float32BufferAttribute(cen, 4));
  vg.setIndex(idx);
  const vgN = vg.toNonIndexed();

  const im = new T.InstancedMesh(vgN, cardM, anchors.length);
  const pv = new T.Vector3(), q = new T.Quaternion(), sc = new T.Vector3(), axY = new T.Vector3(0, 1, 0);
  anchors.forEach(([x, y, z, sH, sW, yaw], i) => {
    q.setFromAxisAngle(axY, yaw);
    im.setMatrixAt(i, M.clone().multiply(new T.Matrix4().compose(pv.set(x, y, z), q, sc.set(sW, sH, sW))));
  });
  im.castShadow = false; im.receiveShadow = true; im.frustumCulled = false;
  scene.add(im);
}

function addIslandTrees(scene, M, placements) {
  const kinds = [
    branchTree(11, 'pine', [0.085, 0.23, 0.125]),
    branchTree(29, 'pine', [0.115, 0.27, 0.140]),
    branchTree(19, 'lean', [0.16, 0.36, 0.095]),
    branchTree(43, 'round', [0.22, 0.42, 0.105]),
  ];
  const trunkM = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, fog: false }), { key: 'wtrunk', ...birchHooks() });
  const lists = kinds.map(() => []);
  const posV = new T.Vector3(), qY = new T.Quaternion(), qT = new T.Quaternion(), scV = new T.Vector3(), axY = new T.Vector3(0, 1, 0), axZ = new T.Vector3(0, 0, 1);
  for (const [x, y, z, s, yw, tilt, ti] of placements) {
    qY.setFromAxisAngle(axY, yw); qT.setFromAxisAngle(axZ, tilt); qY.multiply(qT);
    lists[ti % kinds.length].push(M.clone().multiply(new T.Matrix4().compose(posV.set(x, y - 0.65, z), qY, scV.setScalar(s))));
  }
  kinds.forEach((tr, j) => {
    if (!lists[j].length) return;
    const cardM = clumpCardMat(tr.ntex ?? 0);
    for (const [geo, mat] of [[tr.cards, cardM], [tr.trunk, trunkM]]) {
      const im = new T.InstancedMesh(geo, mat, lists[j].length);
      lists[j].forEach((m, i) => im.setMatrixAt(i, m));
      im.castShadow = true; im.receiveShadow = true; im.frustumCulled = false; scene.add(im);
    }
  });
}

function archBridge(B, ax, ay, az, bx, by, bz, rise, w, railH = 0.88) {
  const dx = bx - ax, dz = bz - az, yaw = Math.atan2(dx, dz), ns = 12;
  const pt = u => [lerp(ax, bx, u), lerp(ay, by, u) + 4 * rise * u * (1 - u), lerp(az, bz, u)];
  for (let i = 0; i < ns; i++) {
    const u0 = i / ns, u1 = (i + 1) / ns, p0 = pt(u0), p1 = pt(u1);
    const sx = p1[0] - p0[0], sy = p1[1] - p0[1], sz = p1[2] - p0[2], segL = hypot(sx, sy, sz);
    const rx = -Math.asin(clamp(sy / max(segL, 1e-4), -1, 1));
    B.push((p0[0] + p1[0]) * 0.5, (p0[1] + p1[1]) * 0.5, (p0[2] + p1[2]) * 0.5, yaw);
    B.box('wood', w, 0.18, segL + 0.08, 0, 0, 0, { rx, c: [0.68, 0.54, 0.40], grain: 1 });
    for (const s of [-1, 1]) {
      B.box('beam', 0.16, 0.30, segL + 0.08, s * (w * 0.46), -0.18, 0, { rx, c: DARKW });
      B.box('beam', 0.10, 0.10, segL + 0.06, s * (w * 0.46), railH, 0, { rx, c: CRIM });
      B.box('beam', 0.07, 0.07, segL + 0.06, s * (w * 0.46), railH * 0.48, 0, { rx, c: DARKW });
    }
    B.pop();
    const r0 = [lerp(ax, bx, u0), lerp(ay, by, u0) + 4 * (rise + 0.9) * u0 * (1 - u0) - 1.35, lerp(az, bz, u0)];
    const r1 = [lerp(ax, bx, u1), lerp(ay, by, u1) + 4 * (rise + 0.9) * u1 * (1 - u1) - 1.35, lerp(az, bz, u1)];
    const rdx = r1[0] - r0[0], rdy = r1[1] - r0[1], rdz = r1[2] - r0[2], rL = hypot(rdx, rdy, rdz);
    B.push((r0[0] + r1[0]) * 0.5, (r0[1] + r1[1]) * 0.5, (r0[2] + r1[2]) * 0.5, yaw);
    for (const s of [-1, 1]) B.box('beam', 0.18, 0.24, rL + 0.08, s * (w * 0.42), 0, 0, { rx: -Math.asin(clamp(rdy / max(rL, 1e-4), -1, 1)), c: CRIM });
    B.pop();
    if (i % 2 === 0 || i === ns - 1) {
      const pu = i === ns - 1 ? 1 : u0, pp = pt(pu);
      const strutH = max(0.35, pp[1] - (lerp(ay, by, pu) + 4 * (rise + 0.9) * pu * (1 - pu) - 1.35));
      B.push(pp[0], pp[1], pp[2], yaw);
      for (const s of [-1, 1]) {
        B.box('beam', 0.11, railH + 0.16, 0.11, s * (w * 0.46), railH * 0.5, 0, { c: CRIM });
        if (pu > 0.05 && pu < 0.95) B.box('beam', 0.11, strutH, 0.11, s * (w * 0.42), -strutH * 0.5, 0, { c: DARKW });
      }
      B.pop();
    }
  }
  for (const [ex, ey, ez] of [[ax, ay, az], [bx, by, bz]]) {
    B.push(ex, ey, ez, yaw);
    B.box('slab', w + 0.9, 3.8, 1.5, 0, -1.9, 0, { tile: 3.5, c: STONE });
    for (const s of [-1, 1]) {
      B.box('slab', 0.34, 1.25, 0.34, s * (w * 0.5 + 0.12), 0.62, 0, { c: STONE_HI });
      B.cyl('lampGlow', 0.14, 0.14, 0.26, s * (w * 0.5 + 0.12), 1.38, 0, { seg: 8, c: [1, 0.58, 0.32] });
    }
    B.pop();
  }
}

function octBelvedere(B, x, y, z, scale = 1.0) {
  B.push(x, y, z, 0.25);
  const octP = (mat, rt, rb, h, yy, c) => {
    const g = new T.CylinderGeometry(rt * scale, rb * scale, h * scale, 8).toNonIndexed();
    g.rotateY(PI / 8); g.computeVertexNormals();
    const u = g.attributes.uv; for (let i = 0; i < u.count; i++) u.setXY(i, u.getX(i) * 3, u.getY(i) * 2);
    B.add(mat, g, 0, yy * scale, 0, { c });
  };
  octP('slab', 4.3, 4.7, 3.6, -1.4, STONE);
  octP('slab', 4.45, 4.45, 0.22, 0.42, STONE_HI);
  octP('slab', 3.65, 3.85, 0.36, 0.68, STONE_HI);
  const ch = 3.25 * scale, y0 = 0.86 * scale, rc = 2.85 * scale;
  for (let i = 0; i < 8; i++) {
    const a = i / 8 * TAU + PI / 8, a2 = (i + 1) / 8 * TAU + PI / 8;
    const px = sin(a) * rc, pz = cos(a) * rc;
    B.cyl('beam', 0.15 * scale, 0.17 * scale, ch, px, y0 + ch * 0.5, pz, { seg: 8, c: CRIM });
    B.cyl('stone', 0.24 * scale, 0.28 * scale, 0.20 * scale, px, y0 + 0.10 * scale, pz, { seg: 8 });
    const mx = (px + sin(a2) * rc) * 0.5, mz = (pz + cos(a2) * rc) * 0.5, sideL = hypot(px - sin(a2) * rc, pz - cos(a2) * rc);
    const ry = Math.atan2(sin(a2) - sin(a), cos(a2) - cos(a));
    B.box('beam', 0.14 * scale, 0.24 * scale, sideL + 0.12 * scale, mx, y0 + ch - 0.16 * scale, mz, { ry, c: DARKW });
    if (i !== 2) {
      B.box('beam', 0.10 * scale, 0.12 * scale, sideL, mx, y0 + 0.82 * scale, mz, { ry, c: CRIM });
      B.box('beam', 0.08 * scale, 0.68 * scale, sideL * 0.88, mx, y0 + 0.42 * scale, mz, { ry, c: DARKW });
    }
  }
  B.cyl('lampGlow', 0.26 * scale, 0.26 * scale, 0.55 * scale, 0, y0 + ch - 0.95 * scale, 0, { seg: 8, c: [1, 0.58, 0.30] });
  octFlyingRoof(B, y0 + ch + 0.08 * scale, 1.55 * scale, 4.55 * scale, 1.55 * scale, 0.68 * scale, 0.82 * scale, false, false);
  octP('lime', 1.85, 1.85, 1.55, 0.86 + 3.25 + 1.55, [0.92, 0.90, 0.84]);
  octFlyingRoof(B, y0 + ch + 2.30 * scale, 0.0, 3.15 * scale, 2.05 * scale, 0.58 * scale, 0.72 * scale, true, false);
  B.cyl('frame', 0.05 * scale, 0.22 * scale, 1.9 * scale, 0, y0 + ch + 5.15 * scale, 0, { seg: 8, c: [0.54, 0.44, 0.28] });
  B.add('frame', new T.SphereGeometry(0.22 * scale, 10, 8), 0, y0 + ch + 6.15 * scale, 0, { c: [0.68, 0.55, 0.34] });
  B.pop();
}

function addWaterfallAndBow(scene, mats, smokes, T0, Z0, M, mainOrigin, veilRims) {
  { const p = pools()[0], a = mainOrigin.clone().applyMatrix4(M), e = P(p.t, p.z, p.lv + 0.2, new T.Vector3());
    const tA = Math.atan2(a.x, -a.y), rA = hypot(a.x, a.y), tE = Math.atan2(e.x, -e.y), rE = hypot(e.x, e.y), n = 46;
    const at = (u, o) => { const r_ = lerp(rA, rE, u), k = u * u * (3 - 2 * u); return P(lerp(tA, tE, k), lerp(a.z, e.z, k), R - r_, o); };
    const c = new T.Vector3(), d = new T.Vector3(), s1 = new T.Vector3(), s2 = new T.Vector3();
    for (let q = 0; q < 5; q++) {
      const ps = [], uvs = [], cl = [], id = [], an = q / 5 * PI;
      for (let k = 0; k <= n; k++) {
        const u = k / n; at(u, c); at(min(1, u + 0.02), d);
        if (u > 0.97) { at(u - 0.02, d); d.sub(c).negate(); } else d.sub(c);
        d.normalize(); s1.set(0, 0, 1).addScaledVector(d, -d.z).normalize(); s2.crossVectors(d, s1);
        const w = lerp(1.3, 3.6, Math.pow(u, 0.72)) * (1 + 0.14 * sin(u * 40 + q * 2));
        const al = (0.92 - 0.52 * sm(0.12, 0.5, u) + 0.22 * sm(0.8, 1, u)) * (q < 3 ? 1 : 0.62);
        for (const sg of [-1, 1]) {
          ps.push(c.x + (s1.x * cos(an) + s2.x * sin(an)) * w * sg, c.y + (s1.y * cos(an) + s2.y * sin(an)) * w * sg, c.z + (s1.z * cos(an) + s2.z * sin(an)) * w * sg);
          uvs.push(sg < 0 ? 0 : 1, 1 - u * 6); cl.push(al, al, al);
        }
        if (k < n) { const b = k * 2; id.push(b, b + 1, b + 2, b + 1, b + 3, b + 2); }
      }
      const g = new T.BufferGeometry();
      g.setAttribute('position', new T.Float32BufferAttribute(ps, 3));
      g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
      g.setAttribute('color', new T.Float32BufferAttribute(cl, 3));
      g.setIndex(id); g.computeVertexNormals();
      const m = new T.Mesh(g, mats.fall); m.renderOrder = 1; m.frustumCulled = false; scene.add(m);
    }
    for (let k = 0; k < 3; k++) smokes.push({ p: P(p.t + (k - 1) * 2.2 / R, p.z + (k % 2) * 1.5, p.lv + 0.6, new T.Vector3()), t: p.t, mist: 0.45 });
  }
  { const fallMat = mats.fall, parts = [], p0 = new T.Vector3(), c = new T.Vector3(), tg = new T.Vector3(), a = new T.Vector3(), b = new T.Vector3(), pa = new T.Vector3(), pb = new T.Vector3();
    for (const [x, y, z] of veilRims) {
      p0.set(x, y, z).applyMatrix4(M);
      const r0 = hypot(p0.x, p0.y), t0 = Math.atan2(p0.x, -p0.y), z0 = p0.z, sMax = Math.sqrt(118 * 118 - r0 * r0);
      const at = (s, o) => P(t0 + s / r0 - Math.atan(s / r0), z0 + s * 0.04, R - hypot(r0, s), o);
      for (const k of [0, 1]) {
        const NS = 90, pos = [], uvs = [], col = [], idx = [];
        for (let i = 0; i <= NS; i++) {
          const u = i / NS, s = sMax * u;
          at(s, c); at(min(sMax, s + 1), pb); at(max(0, s - 1), pa);
          tg.subVectors(pb, pa).normalize(); a.set(0, 0, 1).addScaledVector(tg, -tg.z).normalize(); b.crossVectors(tg, a).normalize();
          const dv = k ? b : a, w = 2.0 + 20 * Math.pow(u, 1.55), al = 1.15 * sm(0, 0.03, u) * (1 - sm(0.32, 1, u));
          for (const e of [-1, 1]) { pos.push(c.x + dv.x * w * 0.5 * e, c.y + dv.y * w * 0.5 * e, c.z + dv.z * w * 0.5 * e); uvs.push(e > 0 ? 1 : 0, -s / 18); col.push(al, al, al); }
          if (i < NS) { const q2 = i * 2; idx.push(q2, q2 + 1, q2 + 2, q2 + 1, q2 + 3, q2 + 2); }
        }
        const fg = new T.BufferGeometry();
        fg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
        fg.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
        fg.setAttribute('color', new T.Float32BufferAttribute(col, 3));
        fg.setIndex(idx); fg.computeVertexNormals(); parts.push(fg);
      }
      const mid = at(sMax * 0.62, new T.Vector3()); smokes.push({ p: mid, t: Math.atan2(mid.x, -mid.y), mist: 1 });
    }
    if (parts.length) { const fm = new T.Mesh(merge(parts), fallMat); fm.frustumCulled = false; scene.add(fm); }
  }
  { const bc = P(T0 + 0.55, Z0, R - 85), bm = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: T.AdditiveBlending });
    bm.colorNode = Fn(() => {
      const q = uv(), b = length(q.sub(0.5)).mul(2).sub(0.74).div(0.14).toVar();
      b.lessThan(0).or(b.greaterThan(1)).or(q.y.lessThan(0.5)).discard();
      const k = tSin(b.mul(3.1416)).mul(smoothstep(0.5, 0.62, q.y)).mul(U.uCamDay).mul(smoothstep(0, 0.4, dot(normalize(vec3(bc.x, bc.y, bc.z).sub(cameraPosition)), U.uSun).negate())).mul(0.12);
      return vec4(tClamp(tAbs(mod(b.oneMinus().mul(0.82 * 6).add(vec3(0, 4, 2)), 6).sub(3)).sub(1), 0, 1).mul(k), 1);
    })();
    bm.aoK = 0; const bow = new T.Mesh(new T.PlaneGeometry(70, 70), bm);
    bow.position.copy(bc); bow.frustumCulled = false; bow.onBeforeRender = (r_, s_, cam) => { bow.quaternion.copy(cam.quaternion); bow.updateMatrixWorld(); }; scene.add(bow);
  }
}

function makeJadePondMat(ringInner = 0.0) {
  const pm = new T.MeshBasicNodeMaterial({ transparent: true, fog: false, side: T.DoubleSide });
  pm.colorNode = Fn(() => {
    const q = uv(), d = length(q.sub(0.5)).mul(2.0);
    const rip = tSin(q.x.mul(22.0).sub(U.uTime.mul(1.8))).mul(tSin(q.y.mul(24.0).add(U.uTime.mul(1.5)))).mul(0.055);
    const core = mix(vec3(0.04, 0.34, 0.40), vec3(0.18, 0.58, 0.56), smoothstep(0.15, 0.88, d.add(rip)));
    const lip = smoothstep(0.82, 0.98, d.add(rip.mul(0.6))).mul(0.52);
    const spill = smoothstep(0.60, 0.92, q.x.mul(0.55).add(q.y.oneMinus().mul(0.75))).mul(0.32);
    const innerLip = ringInner > 0 ? smoothstep(ringInner, ringInner + 0.14, d).oneMinus().mul(0.45) : float(0);
    const col = mix(core, vec3(0.92, 0.98, 0.99), tClamp(lip.add(spill).add(innerLip), 0, 0.85)).mul(U.uCamDay.mul(0.88).add(0.12));
    const outerA = smoothstep(0.86, 1.0, d).oneMinus();
    const innerA = ringInner > 0 ? smoothstep(ringInner - 0.04, ringInner + 0.04, d) : float(1);
    return vec4(col, outerA.mul(innerA).mul(0.95));
  })();
  return pm;
}

function buildKarstSanctuary(scene, mats, lamps, smokes, T0, Z0, RI, M) {
  const r = rng(9217);
  const rockM = makeWonderRockMat();
  const cableM = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.44, metalness: 0.46, fog: false }), { key: 'wcable' });
  const rockParts = [];

  addKarstSpire(rockParts, { seed: 101, cx: -0.5, cz: -1.5, yTop: 5.2, yBot: -36, rx: 13.8, rz: 12.8, sides: 11, tiers: 10, ribs: 8, mossY: 3.0, leanX: 1.2, leanZ: -1.6, plat: 0.96, botK: 0.28 });
  addKarstSpire(rockParts, { seed: 109, cx: -2.2, cz: -10.8, yTop: 15.8, yBot: -22, rx: 6.0, rz: 5.2, sides: 9, tiers: 11, ribs: 7, mossY: 11.2, leanX: -0.8, leanZ: -1.2, plat: 0.56, botK: 0.30 });
  addKarstSpire(rockParts, { seed: 113, cx: -6.2, cz: -13.2, yTop: 10.2, yBot: -24, rx: 4.5, rz: 4.0, sides: 8, tiers: 8, ribs: 4, mossY: 7.4, leanX: -1.0, leanZ: -0.8, plat: 0.72, botK: 0.28 });
  addKarstSpire(rockParts, { seed: 117, cx: 5.2, cz: -10.2, yTop: 3.05, yBot: -28, rx: 8.2, rz: 7.8, sides: 10, tiers: 8, ribs: 5, mossY: 3.6, leanX: 0.8, leanZ: -1.2, plat: 0.96, botK: 0.28 });
  addKarstSpire(rockParts, { seed: 131, cx: -7.2, cz: -3.5, yTop: -5.5, yBot: -31, rx: 4.8, rz: 4.2, sides: 8, tiers: 7, ribs: 3, mossY: 99, leanX: -0.8, leanZ: -0.6, plat: 0.90, botK: 0.26 });
  addKarstSpire(rockParts, { seed: 137, cx: 7.4, cz: 2.0, yTop: -6.5, yBot: -29, rx: 4.5, rz: 4.0, sides: 8, tiers: 7, ribs: 3, mossY: 99, leanX: 0.9, leanZ: 0.5, plat: 0.90, botK: 0.26 });
  addKarstSpire(rockParts, { seed: 203, cx: -18.2, cz: 4.0, yTop: 10.6, yBot: -30, rx: 7.4, rz: 7.0, sides: 10, tiers: 9, ribs: 6, mossY: 8.2, leanX: -1.4, leanZ: 1.0, plat: 0.94, botK: 0.26 });
  addKarstSpire(rockParts, { seed: 307, cx: 17.4, cz: 5.2, yTop: 8.2, yBot: -28, rx: 8.4, rz: 7.6, sides: 10, tiers: 9, ribs: 6, mossY: 6.0, leanX: 1.2, leanZ: 0.8, plat: 0.94, botK: 0.26 });
  addKarstSpire(rockParts, { seed: 401, cx: -25.6, cz: -12.4, yTop: 4.2, yBot: -24, rx: 5.0, rz: 4.6, sides: 8, tiers: 7, ribs: 4, mossY: 2.4, leanX: -1.2, leanZ: -0.8, plat: 0.84, botK: 0.26 });
  addKarstSpire(rockParts, { seed: 503, cx: 22.8, cz: -15.0, yTop: 1.4, yBot: -21, rx: 4.5, rz: 4.2, sides: 8, tiers: 7, ribs: 4, mossY: 0.0, leanX: 1.0, leanZ: -0.9, plat: 0.84, botK: 0.26 });

  for (const [bx, by, bz, sx, sy, sz, sd, mY] of [
    [1.6, 3.7, -14.8, 2.2, 1.4, 1.8, 601, 3.8], [11.4, 3.8, -12.8, 2.4, 1.6, 2.0, 602, 3.8],
    [11.8, 4.0, -7.8, 2.0, 1.5, 2.2, 603, 4.0], [3.8, 3.5, -16.4, 1.8, 1.2, 1.6, 604, 3.6],
    [10.2, 3.2, -15.6, 1.9, 1.3, 1.7, 605, 3.3], [-10.5, -24.0, -7.5, 2.4, 2.2, 2.0, 606, 99],
    [11.8, -21.0, -5.5, 2.2, 2.0, 1.9, 607, 99], [-4.5, -34.0, 5.5, 2.0, 2.0, 1.8, 608, 99],
  ]) {
    const fr = facetRock(sd, 16); fr.scale(sx, sy, sz); fr.translate(bx, by, bz); rockParts.push(paintRock(fr, mY, 0.96));
  }

  const body = new T.Mesh(merge(rockParts), rockM);
  body.matrixAutoUpdate = false; body.matrix.copy(M); body.castShadow = true; body.receiveShadow = true; scene.add(body);

  { const shrubs = [], vr = rng(3141);
    const rings = [
      [-0.5, -1.5, 13.2, 12.2, 4.4, -7.0, 14],
      [-18.2, 4.0, 7.0, 6.6, 9.6, -2.0, 9],
      [17.4, 5.2, 7.8, 7.2, 7.4, -2.0, 9],
      [-2.2, -10.8, 5.6, 5.0, 13.2, 2.0, 6],
      [-25.6, -12.4, 4.6, 4.2, 3.4, -3.5, 5],
      [22.8, -15.0, 4.2, 3.8, 0.8, -4.0, 5],
    ];
    for (const [cx, cz, rx, rz, yHi, yLo, cnt] of rings) {
      for (let i = 0; i < cnt; i++) {
        const a = (i + vr() * 0.65) / cnt * TAU, u = vr(), y = lerp(yHi, yLo, u * u);
        const radK = lerp(0.98, 0.78, u);
        shrubs.push([cx + cos(a) * rx * radK, y, cz + sin(a) * rz * radK, 0.72 + vr() * 0.65, 0.95 + vr() * 0.75, -a + PI * 0.5 + (vr() - 0.5) * 0.7]);
      }
    }
    addLedgeShrubs(scene, M, shrubs);
  }

  { const pR = 6.6, seg = 32, pos = [5.2, 3.38, -10.2], uvs = [0.5, 0.5], idx = [];
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * TAU;
      const rad = pR * (0.86 + 0.16 * sin(a * 2 + 0.7) + 0.08 * cos(a * 3 - 0.5) + 0.24 * sm(0.5, 1.0, cos(a + 1.05)));
      pos.push(5.2 + cos(a) * rad, 3.38, -10.2 + sin(a) * rad * 0.94);
      uvs.push(0.5 + 0.5 * cos(a), 0.5 + 0.5 * sin(a));
      if (i < seg) idx.push(0, i + 2, i + 1);
    }
    const pg = new T.BufferGeometry();
    pg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    pg.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    pg.setIndex(idx); pg.computeVertexNormals();
    const pond = new T.Mesh(pg, makeJadePondMat(0)); pond.matrixAutoUpdate = false; pond.matrix.copy(M); pond.renderOrder = 1; scene.add(pond);
  }

  const B = new Builder(); B.at(M);
  B.push(-1.2, 5.1, 1.4, 0.28); pavilion(B, r, 6.2, 4.8, 2, lamps); B.pop();
  octBelvedere(B, -18.2, 10.5, 4.0);
  B.push(17.4, 8.1, 5.2, -0.72); pavilion(B, r, 5.2, 4.4, 1, lamps); B.pop();
  B.push(14.2, 7.7, 3.0, -0.72);
  B.box('wood', 3.4, 0.18, 2.4, 0, 0, 0, { c: [0.66, 0.52, 0.38] });
  for (const sx of [-1.3, 0, 1.3]) B.box('beam', 0.16, 2.8, 0.16, sx, -1.35, -0.5, { rx: 0.48, c: DARKW });
  B.pop();

  archBridge(B, -7.2, 5.8, 2.4, -14.0, 10.2, 3.8, 1.75, 1.65);
  archBridge(B, 6.2, 5.1, 2.6, 12.8, 7.9, 4.4, 1.5, 1.75);
  archBridge(B, 0.2, 4.5, -4.6, 8.8, 4.2, -8.2, 1.45, 1.35, 0.72);

  B.push(0.6, 4.1, -4.4, 0.45);
  B.box('slab', 4.2, 2.6, 3.4, 0, -1.3, 0, { tile: 3.5, c: STONE });
  B.box('slab', 4.35, 0.16, 3.55, 0, 0.08, 0, { tile: 3.5, c: STONE_HI });
  B.pop();

  const fb = B.finish(scene, mats); for (const k in fb) { fb[k].castShadow = true; fb[k].receiveShadow = true; }

  { const yAx = RI / 1.45, rAx = 2.4 / 1.45, metalParts = [];
    const up = new T.Vector3(0, 1, 0), va = new T.Vector3(), vb = new T.Vector3(), dv = new T.Vector3(), q = new T.Quaternion();
    const pushM = (g, col) => { const gn = g.index ? g.toNonIndexed() : g; if (gn.attributes.uv) gn.deleteAttribute('uv'); gn.computeVertexNormals(); setColor(gn, col); metalParts.push(gn); };
    const COLLAR_C = [0.20, 0.17, 0.13], RING_C = [0.29, 0.24, 0.18], CABLE_C = [0.33, 0.29, 0.24], PIER_C = [0.18, 0.15, 0.12];

    for (const zc of [-11.2, 0.0, 11.2]) {
      const sl = new T.CylinderGeometry(rAx + 0.48, rAx + 0.48, 1.75, 16); sl.rotateX(PI / 2); sl.translate(0, yAx, zc); pushM(sl, COLLAR_C);
      const rg = new T.TorusGeometry(rAx + 1.24, 0.24, 8, 24); rg.translate(0, yAx, zc); pushM(rg, RING_C);
      for (let k = 0; k < 6; k++) { const a = k / 6 * TAU, fin = new T.BoxGeometry(0.20, 0.98, 0.46); fin.rotateZ(a - PI / 2); fin.translate(cos(a) * (rAx + 0.80), yAx + sin(a) * (rAx + 0.80), zc); pushM(fin, COLLAR_C); }
    }
    for (const aDeg of [-135, -45, 45, 135]) {
      const a = aDeg * PI / 180, bar = new T.CylinderGeometry(0.11, 0.11, 22.4, 7);
      bar.rotateX(PI / 2); bar.translate(cos(a) * (rAx + 1.24), yAx + sin(a) * (rAx + 1.24), 0); pushM(bar, COLLAR_C);
    }
    const stays = [
      [11.2, -125, -17.6, 9.6, 5.8, 0.095], [11.2, -102, -5.8, 5.1, 6.2, 0.105], [11.2, -78, 5.2, 4.9, 6.0, 0.105], [11.2, -55, 17.2, 7.6, 6.8, 0.095],
      [0.0, -135, -19.6, 9.4, 2.2, 0.095], [0.0, -108, -5.0, 13.4, -9.4, 0.105], [0.0, -72, 1.4, 13.6, -9.8, 0.105], [0.0, -45, 19.2, 7.3, 3.0, 0.095],
      [-11.2, -140, -25.2, 3.6, -12.0, 0.08], [-11.2, -104, -2.8, 14.2, -12.6, 0.105], [-11.2, -74, 9.6, 3.4, -12.2, 0.095], [-11.2, -40, 22.6, 1.0, -14.6, 0.08],
    ];
    for (const [zc, deg, ax, ay, az, rad] of stays) {
      const a = deg * PI / 180;
      vb.set(cos(a) * (rAx + 1.24), yAx + sin(a) * (rAx + 1.24), zc); va.set(ax, ay, az);
      dv.subVectors(vb, va); const L = dv.length(); dv.normalize(); q.setFromUnitVectors(up, dv);
      const cab = new T.CylinderGeometry(rad, rad, L, 7); cab.applyQuaternion(q); cab.translate((va.x + vb.x) * 0.5, (va.y + vb.y) * 0.5, (va.z + vb.z) * 0.5); pushM(cab, CABLE_C);
      const tb = new T.CylinderGeometry(rad * 2.1, rad * 2.1, 1.6, 8); tb.applyQuaternion(q); tb.translate(va.x + dv.x * 1.4, va.y + dv.y * 1.4, va.z + dv.z * 1.4); pushM(tb, RING_C);
      const pier = new T.CylinderGeometry(0.42, 0.70, 1.8, 8); pier.translate(ax, ay - 0.55, az); pushM(pier, PIER_C);
    }
    const rig = new T.Mesh(merge(metalParts), cableM); rig.matrixAutoUpdate = false; rig.matrix.copy(M); rig.castShadow = true; scene.add(rig);
  }

  addIslandTrees(scene, M, [
    [-9.2, 5.1, 4.4, 0.68, 0.8, 0.10, 0], [-7.0, 5.1, 7.6, 0.52, 1.4, 0.12, 2], [-10.8, 4.9, -1.2, 0.74, 2.2, 0.14, 1],
    [-6.6, 5.0, -4.6, 0.62, 2.5, 0.08, 3], [6.4, 5.0, 4.6, 0.66, -0.7, 0.10, 0], [8.8, 4.9, 1.6, 0.58, -1.2, 0.12, 2],
    [8.2, 4.7, -2.6, 0.72, -1.6, 0.10, 1], [-1.8, 5.1, 8.4, 0.48, 0.4, 0.08, 3], [3.2, 5.1, 7.8, 0.60, -0.3, 0.08, 0],
    [-4.2, 14.8, -11.2, 0.64, 1.4, 0.14, 0], [0.4, 15.2, -10.0, 0.54, -0.9, 0.10, 1], [-1.8, 15.6, -12.4, 0.42, 2.1, 0.08, 0],
    [-6.2, 9.9, -13.2, 0.66, 2.4, 0.14, 1], [-8.2, 9.6, -11.6, 0.48, 1.8, 0.12, 2],
    [-15.2, 10.4, 7.0, 0.58, 0.5, 0.14, 2], [-21.4, 10.2, 2.0, 0.76, 2.5, 0.16, 0], [-22.4, 10.1, 6.4, 0.54, 1.6, 0.14, 1],
    [-17.4, 10.2, 9.0, 0.46, 0.9, 0.16, 3], [-18.8, 10.3, -1.2, 0.62, 3.0, 0.14, 0],
    [20.4, 8.0, 8.6, 0.72, -0.4, 0.14, 1], [22.0, 7.9, 2.6, 0.78, -1.9, 0.16, 0], [14.4, 8.0, 8.4, 0.52, -0.2, 0.12, 2],
    [17.8, 8.0, 10.2, 0.48, -0.8, 0.14, 3], [21.2, 7.8, -0.4, 0.58, -2.4, 0.14, 1],
    [1.6, 3.1, -13.6, 0.54, 2.8, 0.14, 2], [10.8, 3.1, -10.8, 0.60, -2.2, 0.14, 0], [10.2, 3.1, -6.2, 0.44, -1.5, 0.10, 3],
    [-25.6, 4.1, -12.0, 0.74, 2.1, 0.16, 0], [-23.6, 3.9, -14.2, 0.50, 3.0, 0.14, 2], [-27.4, 3.8, -10.8, 0.44, 1.5, 0.16, 1],
    [22.8, 1.3, -14.6, 0.68, -2.5, 0.16, 1], [21.2, 1.2, -16.8, 0.46, -2.9, 0.14, 2],
  ]);

  addWaterfallAndBow(scene, mats, smokes, T0, Z0, M, new T.Vector3(8.2, 2.9, -15.6), [[-25.2, 2.2, -12.8], [-19.4, 7.6, 5.2]]);
  return { t: T0, z: Z0, ri: RI };
}

function buildAxialArchipelago(scene, mats, lamps, smokes, T0, Z0, RI, M) {
  const r = rng(8311);
  const rockM = makeWonderRockMat();
  const bronzeM = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.56, fog: false }), { key: 'warmil' });
  const rockParts = [];

  addKarstSpire(rockParts, { seed: 701, cx: 0.0, cz: -2.5, yTop: 2.55, yBot: -28, rx: 12.2, rz: 11.8, sides: 12, tiers: 9, ribs: 7, mossY: 3.4, leanX: 0.4, leanZ: -0.8, plat: 0.96, botK: 0.30 });
  addKarstSpire(rockParts, { seed: 711, cx: -20.4, cz: 4.8, yTop: 10.4, yBot: -24, rx: 6.8, rz: 6.2, sides: 9, tiers: 9, ribs: 6, mossY: 8.2, leanX: -1.1, leanZ: 0.8, plat: 0.90, botK: 0.28 });
  addKarstSpire(rockParts, { seed: 723, cx: 20.4, cz: 3.8, yTop: 8.2, yBot: -23, rx: 7.2, rz: 6.8, sides: 10, tiers: 8, ribs: 6, mossY: 6.0, leanX: 1.0, leanZ: 0.7, plat: 0.92, botK: 0.28 });
  addKarstSpire(rockParts, { seed: 737, cx: -17.6, cz: -15.4, yTop: 5.8, yBot: -21, rx: 6.2, rz: 5.8, sides: 9, tiers: 8, ribs: 5, mossY: 3.8, leanX: -0.9, leanZ: -0.8, plat: 0.90, botK: 0.28 });
  addKarstSpire(rockParts, { seed: 749, cx: 18.2, cz: -15.0, yTop: 6.6, yBot: -21, rx: 6.0, rz: 5.6, sides: 9, tiers: 8, ribs: 5, mossY: 4.6, leanX: 0.9, leanZ: -0.8, plat: 0.90, botK: 0.28 });
  addKarstSpire(rockParts, { seed: 761, cx: 0.0, cz: 15.8, yTop: 4.6, yBot: -18, rx: 5.6, rz: 5.2, sides: 8, tiers: 7, ribs: 4, mossY: 2.8, leanX: 0.0, leanZ: 0.6, plat: 0.92, botK: 0.28 });

  for (const [bx, by, bz, sx, sy, sz, sd, mY] of [
    [-6.6, 3.0, -10.8, 2.0, 1.2, 1.7, 801, 3.1], [9.4, 3.0, -9.6, 2.1, 1.3, 1.8, 802, 3.1],
    [1.8, 2.9, -13.2, 1.8, 1.1, 1.6, 803, 3.0], [8.8, 2.8, -12.6, 1.9, 1.2, 1.6, 804, 2.9],
    [-8.5, -21.0, -3.5, 2.0, 2.0, 1.8, 805, 99], [9.2, -19.5, 1.5, 1.9, 1.9, 1.7, 806, 99],
  ]) {
    const fr = facetRock(sd, 16); fr.scale(sx, sy, sz); fr.translate(bx, by, bz); rockParts.push(paintRock(fr, mY, 0.96));
  }

  const body = new T.Mesh(merge(rockParts), rockM);
  body.matrixAutoUpdate = false; body.matrix.copy(M); body.castShadow = true; body.receiveShadow = true; scene.add(body);

  { const shrubs = [], vr = rng(7741);
    for (const [cx, cz, rx, rz, yHi, yLo, cnt] of [
      [0.0, -2.5, 11.8, 11.4, 2.0, -6.0, 12],
      [-20.4, 4.8, 6.4, 6.0, 9.4, -2.0, 8],
      [20.4, 3.8, 6.8, 6.4, 7.2, -2.5, 8],
      [-17.6, -15.4, 5.8, 5.4, 5.0, -3.0, 6],
      [18.2, -15.0, 5.6, 5.2, 5.8, -3.0, 6],
      [0.0, 15.8, 5.2, 4.8, 3.8, -3.0, 5],
    ]) {
      for (let i = 0; i < cnt; i++) {
        const a = (i + vr() * 0.65) / cnt * TAU, u = vr(), y = lerp(yHi, yLo, u * u);
        const radK = lerp(0.98, 0.78, u);
        shrubs.push([cx + cos(a) * rx * radK, y, cz + sin(a) * rz * radK, 0.68 + vr() * 0.62, 0.90 + vr() * 0.72, -a + PI * 0.5 + (vr() - 0.5) * 0.7]);
      }
    }
    addLedgeShrubs(scene, M, shrubs);
  }

  { const pR = 10.2, seg = 36, pos = [0.0, 2.86, -2.5], uvs = [0.5, 0.5], idx = [];
    for (let i = 0; i <= seg; i++) {
      const a = i / seg * TAU;
      const rad = pR * (0.94 + 0.08 * sin(a * 3 + 0.5) + 0.14 * sm(0.6, 1.0, cos(a + 1.05)));
      pos.push(cos(a) * rad, 2.86, -2.5 + sin(a) * rad);
      uvs.push(0.5 + 0.5 * cos(a), 0.5 + 0.5 * sin(a));
      if (i < seg) idx.push(0, i + 2, i + 1);
    }
    const pg = new T.BufferGeometry();
    pg.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    pg.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    pg.setIndex(idx); pg.computeVertexNormals();
    const moat = new T.Mesh(pg, makeJadePondMat(0.46)); moat.matrixAutoUpdate = false; moat.matrix.copy(M); moat.renderOrder = 1; scene.add(moat);
  }

  const B = new Builder(); B.at(M);
  B.push(0.0, 2.6, -2.5, 0);
  B.cyl('slab', 5.6, 6.1, 1.6, 0, -0.3, 0, { seg: 24, tile: 4, c: STONE });
  B.cyl('slab', 5.3, 5.4, 0.24, 0, 0.55, 0, { seg: 24, tile: 4, c: STONE_HI });
  B.pop();
  octBelvedere(B, 0.0, 3.25, -2.5, 1.15);

  B.push(20.4, 8.1, 3.8, -0.95); pavilion(B, r, 4.6, 3.8, 1, lamps); B.pop();

  archBridge(B, -5.2, 3.4, -0.8, -17.2, 8.8, 4.0, 1.6, 1.55);
  archBridge(B, 5.2, 3.4, -1.0, 16.6, 7.6, 3.0, 1.5, 1.55);
  archBridge(B, -4.4, 3.4, -6.2, -15.2, 5.5, -13.6, 1.35, 1.45, 0.76);
  archBridge(B, 4.4, 3.4, -6.2, 15.8, 6.4, -13.4, 1.4, 1.45, 0.76);
  archBridge(B, 0.0, 3.4, 2.8, 0.0, 4.5, 13.0, 1.25, 1.65, 0.80);

  B.add('lampGlow', new T.SphereGeometry(0.95, 14, 12), 0.0, 12.0, 15.8, { c: [1.0, 0.72, 0.34] });

  const fb = B.finish(scene, mats); for (const k in fb) { fb[k].castShadow = true; fb[k].receiveShadow = true; }

  { const yAx = RI / 1.45, rAx = 2.4 / 1.45, metalParts = [];
    const up = new T.Vector3(0, 1, 0), va = new T.Vector3(), vb = new T.Vector3(), dv = new T.Vector3(), q = new T.Quaternion();
    const pushM = (g, col) => { const gn = g.index ? g.toNonIndexed() : g; if (gn.attributes.uv) gn.deleteAttribute('uv'); gn.computeVertexNormals(); setColor(gn, col); metalParts.push(gn); };
    const BRZ_DK = [0.20, 0.15, 0.09], BRZ_MID = [0.34, 0.25, 0.14], BRZ_HI = [0.52, 0.39, 0.20], CAB = [0.30, 0.26, 0.20];

    for (const [rad, tube, yy, col] of [[14.4, 0.30, 2.3, BRZ_MID], [15.1, 0.14, 2.55, BRZ_HI], [22.8, 0.38, 2.1, BRZ_DK], [23.6, 0.16, 2.45, BRZ_HI]]) {
      const hoop = new T.TorusGeometry(rad, tube, 8, 64); hoop.rotateX(PI / 2); hoop.translate(0, yy, -2.5); pushM(hoop, col);
    }
    for (let k = 0; k < 8; k++) {
      const a = k / 8 * TAU + PI / 8;
      const sp = new T.CylinderGeometry(0.14, 0.14, 8.4, 7);
      sp.rotateZ(PI / 2); sp.rotateY(-a); sp.translate(cos(a) * 18.6, 2.2, -2.5 + sin(a) * 18.6); pushM(sp, BRZ_DK);
    }
    const axC = [0.0, 12.0, 15.8];
    for (const [rad, tb, rx, ry, rz, col] of [
      [5.8, 0.34, 0.0, 0.0, 0.0, BRZ_MID], [5.1, 0.28, 0.62, 0.48, 0.22, BRZ_HI],
      [4.3, 0.24, -0.58, 0.92, -0.35, BRZ_HI], [5.8, 0.22, PI / 2, 0.0, 0.0, BRZ_DK],
    ]) {
      const rg = new T.TorusGeometry(rad, tb, 8, 48); rg.rotateX(rx); rg.rotateY(ry); rg.rotateZ(rz); rg.translate(...axC); pushM(rg, col);
    }
    const basePed = new T.CylinderGeometry(1.4, 2.2, 2.8, 12); basePed.translate(0, 5.6, 15.8); pushM(basePed, BRZ_DK);
    const armAxis = new T.CylinderGeometry(0.14, 0.14, 13.6, 8); armAxis.rotateZ(0.32); armAxis.translate(...axC); pushM(armAxis, BRZ_HI);

    for (const zc of [-11.5, 11.5]) {
      const sl = new T.CylinderGeometry(rAx + 0.48, rAx + 0.48, 1.75, 16); sl.rotateX(PI / 2); sl.translate(0, yAx, zc); pushM(sl, BRZ_DK);
      const rg = new T.TorusGeometry(rAx + 1.24, 0.24, 8, 24); rg.translate(0, yAx, zc); pushM(rg, BRZ_HI);
    }
    for (const [zc, deg, ax, ay, az] of [
      [11.5, -130, -21.0, 2.3, 6.2], [11.5, -50, 21.0, 2.3, 6.2], [11.5, -108, -5.2, 12.2, 15.8], [11.5, -72, 5.2, 12.2, 15.8],
      [-11.5, -135, -19.2, 2.3, -15.2], [-11.5, -45, 19.2, 2.3, -15.2], [-11.5, -104, -10.4, 2.3, -12.6], [-11.5, -76, 10.4, 2.3, -12.6],
    ]) {
      const a = deg * PI / 180;
      vb.set(cos(a) * (rAx + 1.24), yAx + sin(a) * (rAx + 1.24), zc); va.set(ax, ay, az);
      dv.subVectors(vb, va); const L = dv.length(); dv.normalize(); q.setFromUnitVectors(up, dv);
      const cab = new T.CylinderGeometry(0.10, 0.10, L, 7); cab.applyQuaternion(q); cab.translate((va.x + vb.x) * 0.5, (va.y + vb.y) * 0.5, (va.z + vb.z) * 0.5); pushM(cab, CAB);
      const tb = new T.CylinderGeometry(0.22, 0.22, 1.5, 8); tb.applyQuaternion(q); tb.translate(va.x + dv.x * 1.4, va.y + dv.y * 1.4, va.z + dv.z * 1.4); pushM(tb, BRZ_HI);
    }

    const rig = new T.Mesh(merge(metalParts), bronzeM); rig.matrixAutoUpdate = false; rig.matrix.copy(M); rig.castShadow = true; scene.add(rig);
  }

  addIslandTrees(scene, M, [
    [-20.4, 10.2, 4.6, 0.76, 1.2, 0.14, 0], [-18.2, 10.0, 7.6, 0.56, 0.3, 0.14, 2], [-23.4, 9.9, 2.4, 0.62, 2.5, 0.16, 1],
    [-20.8, 10.1, 1.0, 0.48, 2.9, 0.12, 3], [-22.6, 9.8, 7.2, 0.44, 0.8, 0.14, 0],
    [22.4, 8.0, 7.2, 0.70, -0.5, 0.14, 1], [23.2, 7.9, 1.6, 0.66, -2.0, 0.16, 0], [18.0, 8.0, 7.6, 0.52, 0.2, 0.12, 2],
    [21.4, 7.9, -0.8, 0.48, -2.5, 0.14, 3],
    [-17.4, 5.6, -15.0, 0.74, 2.2, 0.14, 0], [-20.4, 5.4, -13.6, 0.56, 2.8, 0.14, 2], [-16.2, 5.5, -18.4, 0.52, 1.7, 0.14, 1],
    [-19.8, 5.4, -17.6, 0.44, 2.4, 0.12, 3],
    [18.2, 6.5, -14.8, 0.72, -2.2, 0.14, 1], [16.4, 6.2, -17.8, 0.56, -2.8, 0.14, 2], [21.0, 6.3, -13.6, 0.52, -1.6, 0.14, 0],
    [20.4, 6.2, -17.2, 0.44, -2.4, 0.12, 3],
    [-2.8, 4.5, 17.8, 0.54, 1.0, 0.12, 2], [2.8, 4.5, 17.8, 0.54, -1.0, 0.12, 1], [-3.8, 4.4, 14.2, 0.42, 1.8, 0.10, 0],
    [3.8, 4.4, 14.2, 0.42, -1.8, 0.10, 3],
  ]);

  addWaterfallAndBow(scene, mats, smokes, T0, Z0, M, new T.Vector3(5.8, 2.5, -12.6), [[-18.2, 4.2, -16.8], [-21.4, 7.6, 5.2]]);
  return { t: T0, z: Z0, ri: RI };
}

export function buildWonder(scene, mats, lamps, smokes) {
  const T0 = 0.6, Z0 = -48, RI = 44, M = frame(T0, Z0, R - RI, 0).clone().multiply(new T.Matrix4().makeScale(1.45, 1.45, 1.45));
  const isle = typeof location != 'undefined' ? new URLSearchParams(location.search).get('isle') ?? '1' : '1'; // (1: the karst sanctuary, chosen; ?isle=0 the first island, ?isle=2 the archipelago)
  if (isle === '1') return buildKarstSanctuary(scene, mats, lamps, smokes, T0, Z0, RI, M);
  if (isle === '2') return buildAxialArchipelago(scene, mats, lamps, smokes, T0, Z0, RI, M);

  const r = rng(7171), Q = new T.Vector3();
  const rockM = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, fog: false }), { key: 'wonder' });

  const N = 52, S = 70, top = (x, z) => 1.6 * noise(x * 0.06 + 3, 1, z * 0.06) + 5 * sm(14, 2, hypot(x - 4, z + 3)) + 2.5 * sm(9, 1, hypot(x + 9, z - 6));
  const prof = y => { const u = min(1, max(0, -y / 44)), st = floor(-y / 5.5), stp = 1 - 0.07 * ((-y / 5.5) - st); return 26 * Math.pow(1 - u, 0.85) * (y < -3 ? stp : 1); };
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

  const B = new Builder(); B.at(M);
  B.push(4, top(4, -3) - 0.2, -3, 0.5); pavilion(B, r, 6, 5, 2, lamps); B.pop();
  B.add('slab', new T.CylinderGeometry(1.6, 1.6, 0.4, 10), -9, top(-9, 6) + 0.2, 6, { c: [0.7, 0.68, 0.62] });
  const fb = B.finish(scene, mats); for (const k in fb) { fb[k].castShadow = true; }
  { const kinds = [1, 2, 3].map(sd => softPine(sd + 40, [0.065, 0.2, 0.13])), pm = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), { key: 'wpine' });
    const lists = kinds.map(() => []);
    for (let i = 0; i < 70; i++) { const a = r() * TAU, rr = 6 + r() * 15, x = cos(a) * rr, z = sin(a) * rr; if (hypot(x - 4, z + 3) < 7 || prof(0) * 0.95 < hypot(x, z * 1.08)) continue; lists[floor(r() * 3)].push(M.clone().multiply(new T.Matrix4().compose(Q.set(x, top(x, z) - 0.3, z), new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 1, 0), r() * TAU), new T.Vector3().setScalar(0.35 + r() * 0.35)))); }
    kinds.forEach((k, j) => { for (const part of [k.leaf, k.trunk]) { const im = new T.InstancedMesh(part, pm, lists[j].length); lists[j].forEach((m, i) => im.setMatrixAt(i, m)); im.castShadow = true; im.frustumCulled = false; scene.add(im); } }); }

  { const links = [], linkG = new T.TorusGeometry(0.55, 0.16, 5, 10), A = new T.Vector3(), Bv = new T.Vector3(), d = new T.Vector3(), q = new T.Quaternion(), up = new T.Vector3(0, 0, 1);
    for (const [x, z, za] of [[13, 11, 22], [-13, 11, 22], [13, -11, -22], [-13, -11, -22]]) {
      A.set(x, top(x, z) - 0.5, z); Bv.set(0, (RI - 2.6) / 1.45, za / 1.45); d.subVectors(Bv, A); const L = d.length(), nL = floor(L / 0.95); d.normalize(); q.setFromUnitVectors(up, d);
      for (let i = 0; i < nL; i++) { const u = (i + 0.5) / nL, sag = sin(u * PI) * 2.2; const g2 = linkG.clone(); g2.rotateY(PI / 2); if (i % 2) g2.rotateZ(PI / 2); g2.applyQuaternion(q); g2.translate(A.x + d.x * L * u, A.y + d.y * L * u - sag, A.z + d.z * L * u); links.push(g2); } }
    const cg = merge(links.map(l => { l.deleteAttribute('uv'); return l; })); cg.applyMatrix4(M); setColor(cg, [0, 0, 0]); const cm = new T.Mesh(cg, mats.frame); cm.castShadow = true; scene.add(cm); }

  addWaterfallAndBow(scene, mats, smokes, T0, Z0, M, new T.Vector3(9, -2, -20), [[-18, -1.5, 6], [-14, -1.5, -14], [9, -1.5, 19]]);
  return { t: T0, z: Z0, ri: RI };
}
