import * as T from 'three';
import { R, HW, PI, TAU, WATER, sin, cos, abs, max, min, hypot, floor, sm, lerp, wrap, noise, fbm, rng, P, frame, patch, SWAY, TRANSLUCENT } from './common.js';
import { pineGeo, leafGeo, needleTex } from './trees.js';
import { terrain, grassMask, siteDist, waterLevel, TD, riverZ, riverW, pathZ } from './terrain.js';

const V = new T.Vector3();

function rockGeo(seed) {
  const g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position, r = rng(seed);
  const sx = 0.75 + r() * 0.75, sy = 0.45 + r() * 0.55, sz = 0.75 + r() * 0.75;
  for (let k = 0; k < p.count; k++) {
    V.fromBufferAttribute(p, k);
    const s = 1 + 0.32 * noise(V.x * 1.4 + seed, V.y * 1.4, V.z * 1.4);
    p.setXYZ(k, V.x * s * sx, V.y * s * sy, V.z * s * sz);
  }
  g.computeVertexNormals();
  return g;
}

// Graceful woodland grass / fern tuft (muted olive-russet Stranger palette)
function tuftGeo(seed) {
  const r = rng(seed), pos = [], nor = [], col = [], n = 6;
  for (let k = 0; k < n; k++) {
    const a = r() * TAU, d = r() * 0.28, ox = cos(a) * d, oz = sin(a) * d;
    const hh = 0.20 + r() * 0.24, w = 0.015 + r() * 0.012, b = r() * TAU;
    const lx = cos(b) * hh * 0.42, lz = sin(b) * hh * 0.42, px = -sin(b) * w, pz = cos(b) * w;
    const bl = [ox - px, 0, oz - pz], br = [ox + px, 0, oz + pz];
    const ml = [ox - px * 0.65 + lx * 0.4, hh * 0.56, oz - pz * 0.65 + lz * 0.4];
    const mr = [ox + px * 0.65 + lx * 0.4, hh * 0.56, oz + pz * 0.65 + lz * 0.4];
    const tp = [ox + lx, hh, oz + lz];
    const tris = [bl, br, mr, bl, mr, ml, ml, mr, tp], cs = [0, 0, 0.55, 0, 0.55, 0.55, 0.55, 0.55, 1];
    tris.forEach((p, i) => {
      pos.push(...p); nor.push(lx * 0.5, 1, lz * 0.5);
      const q = cs[i];
      col.push(lerp(0.05, 0.16, q), lerp(0.07, 0.17, q), lerp(0.03, 0.08, q));
    });
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}

// Tall copper-russet riverbank cattails & reeds (sleek dark silhouette like ign_lowlands_0.jpg!)
function reedGeo(seed) {
  const r = rng(seed), pos = [], nor = [], col = [];
  for (let k = 0; k < 7; k++) {
    const a = r() * TAU, d = r() * 0.34, ox = cos(a) * d, oz = sin(a) * d;
    const hh = 0.85 + r() * 0.72, w = 0.018 + r() * 0.01, b = r() * TAU;
    const lean = 0.25 + r() * 0.22, lx = cos(b) * hh * lean, lz = sin(b) * hh * lean;
    const px = -sin(b) * w, pz = cos(b) * w;
    const bl = [ox - px, 0, oz - pz], br = [ox + px, 0, oz + pz];
    const ml = [ox - px * 0.6 + lx * 0.35, hh * 0.55, oz - pz * 0.6 + lz * 0.35];
    const mr = [ox + px * 0.6 + lx * 0.35, hh * 0.55, oz + pz * 0.6 + lz * 0.35];
    const tp = [ox + lx, hh, oz + lz];
    const tris = [bl, br, mr, bl, mr, ml, ml, mr, tp], cs = [0, 0, 0.55, 0, 0.55, 0.55, 0.55, 0.55, 1];
    tris.forEach((p, i) => {
      pos.push(...p); nor.push(lx * 0.4, 1, lz * 0.4);
      const q = cs[i];
      col.push(lerp(0.08, 0.24, q), lerp(0.06, 0.14, q), lerp(0.03, 0.06, q));
    });
    if (k % 3 == 0) {
      const cx = ox + lx * 0.80, cy = hh * 0.80, cz = oz + lz * 0.80, cw = 0.022, ch = 0.14;
      const p0 = [cx - cw, cy, cz], p1 = [cx + cw, cy, cz], p2 = [cx + cw, cy + ch, cz], p3 = [cx - cw, cy + ch, cz];
      const q0 = [cx, cy, cz - cw], q1 = [cx, cy, cz + cw], q2 = [cx, cy + ch, cz + cw], q3 = [cx, cy + ch, cz - cw];
      for (const t of [p0, p1, p2, p0, p2, p3, q0, q1, q2, q0, q2, q3]) {
        pos.push(...t); nor.push(0, 1, 0); col.push(0.11, 0.06, 0.03);
      }
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3));
  g.setAttribute('color', new T.Float32BufferAttribute(col, 3));
  return g;
}

export function buildVeg(scene, tex, colliders, blocked) {
  const r = rng(42);
  const lt = tex.leafCluster, ntx = needleTex();
  const fol = { alphaTest: 0.38, alphaToCoverage: true, vertexColors: true, roughness: 0.82, side: T.DoubleSide };
  const leafMat = patch(new T.MeshStandardMaterial({ map: lt, ...fol }), { key: 'leaf', vert: SWAY('.0009'), light: TRANSLUCENT });
  const pineMat = patch(new T.MeshStandardMaterial({ map: ntx, ...fol }), { key: 'pine', vert: SWAY('.0008'), light: TRANSLUCENT });
  const barkMat = patch(new T.MeshStandardMaterial({ map: tex.bark_c, normalMap: tex.bark_n, roughness: 0.96, color: 0x62574a }), { key: 'bark', vert: SWAY('.0008') });
  const bushMat = patch(new T.MeshStandardMaterial({ map: lt, ...fol }), { key: 'bush', vert: SWAY('.005'), light: TRANSLUCENT });
  const rockMat = patch(new T.MeshStandardMaterial({ map: tex.rock_c, normalMap: tex.rock_n, roughness: 0.92, flatShading: true, color: 0x6e8488 }));

  const kinds = [pineGeo(1), pineGeo(2), pineGeo(3), leafGeo(11), leafGeo(12), leafGeo(13), leafGeo(14)].map(g => ({ ...g, list: [] }));
  const bushes = [leafGeo(21, 1), leafGeo(22, 1)].map(g => ({ ...g, list: [] }));
  const rocks = [rockGeo(1), rockGeo(2), rockGeo(3)].map(g => ({ leaf: g, list: [] }));
  const placed = [];
  const ok = (t, z, minD) => {
    for (const p of placed) if (abs(wrap(t - p[0])) * R < minD && abs(z - p[1]) < minD && hypot(wrap(t - p[0]) * R, z - p[1]) < minD) return false;
    return true;
  };

  let tries = 0;
  while (placed.length < 2700 && tries++ < 180000) {
    const t = r() * TAU, z = (r() * 2 - 1) * (HW - 2.5);
    const wl = waterLevel(t, z), h = terrain(t, z);
    if (h < wl + 0.35 || grassMask(t, z) < 0.25 || blocked(t, z, 3.0)) continue;
    const [s, sd] = siteDist(t, z);
    if (sd < s.r * (s.k == 'cinder_tower' ? 0.9 : 0.95)) continue;
    if (abs(z - pathZ(t)) < 3.0) continue;
    const x = R * cos(t), y = R * sin(t), f = fbm(x * 0.022 + 11, y * 0.022, z * 0.022, 3);
    const nearBank = abs(z - riverZ(t)) - riverW(t) < 12;
    const dens = max(0.35, sm(-0.08, 0.22, f) * 0.9);
    if (r() > dens) continue;
    // Along riverbanks: iconic gnarled autumn swamp trees! Higher slopes & ridges: lush dark coastal pines!
    const isPine = nearBank ? (r() < 0.28) : (r() < 0.72);
    if (!ok(t, z, isPine ? 3.2 : 5.4)) continue;
    placed.push([t, z]);
    const k = kinds[isPine ? floor(r() * 3) : 3 + floor(r() * 4)];
    const sc = (isPine ? 0.72 : 0.85) + r() * 0.62;
    k.list.push(frame(t, z, h - 0.35, r() * TAU, sc).clone());
    colliders.push({ t, z, r: k.rad * sc + 0.1 });
  }

  for (let i = 0; i < 2400; i++) {
    const t = r() * TAU, z = (r() * 2 - 1) * (HW - 2);
    if (grassMask(t, z) < 0.45 || abs(z - pathZ(t)) < 2.2 || blocked(t, z, 1.4)) continue;
    const [s, sd] = siteDist(t, z); if (sd < s.r * 0.6) continue;
    bushes[floor(r() * 2)].list.push(frame(t, z, terrain(t, z) - 0.15, r() * TAU, 0.65 + r() * 0.75).clone());
  }

  for (let i = 0; i < 1600; i++) {
    const t = r() * TAU, z = (r() * 2 - 1) * (HW - 2.5), h = terrain(t, z);
    const d = abs(z - riverZ(t)) - riverW(t), near = d > -2.5 && d < 3.5;
    if (!(near || r() < 0.04) || blocked(t, z, 1.8) || abs(z - pathZ(t)) < 2.2) continue;
    // Skip boulders on steep near-vertical cliff faces so none stick out sideways!
    const slZ = abs(terrain(t, z + 1.2) - terrain(t, z - 1.2)) / 2.4;
    if (slZ > 0.72) continue;
    const [s, sd] = siteDist(t, z); if (sd < s.r * 0.85) continue;
    const sc = 0.35 + r() * 1.15;
    rocks[floor(r() * 3)].list.push(frame(t, z, h - 0.25 * sc, r() * TAU, sc).clone());
    if (sc > 1.0) colliders.push({ t, z, r: sc * 0.75 });
  }
  for (let i = 0; i < 240; i++) {
    const t = TD + 0.02 + r() * 0.55, w = riverW(t), z = riverZ(t) + (r() * 2 - 1) * (w + 1.2), sc = 0.6 + r() * 1.4;
    rocks[floor(r() * 3)].list.push(frame(t, z, terrain(t, z) - 0.3 * sc, r() * TAU, sc).clone());
  }

  const inst = (g, m, list, shadow = true) => {
    if (!g || !list.length) return;
    const x = new T.InstancedMesh(g, m, list.length);
    list.forEach((mm, i) => x.setMatrixAt(i, mm));
    x.castShadow = shadow; x.receiveShadow = true; scene.add(x);
    return x;
  };
  for (const k of kinds) { inst(k.leaf, k.pine ? pineMat : leafMat, k.list); inst(k.trunk, barkMat, k.list); }
  for (const k of bushes) inst(k.leaf, bushMat, k.list);
  for (const k of rocks) inst(k.leaf, rockMat, k.list);

  // Fallen mossy logs & stumps
  {
    const logs = [], stumps = [];
    const lg = new T.CylinderGeometry(0.24, 0.32, 5.2, 8, 1), sg = new T.CylinderGeometry(0.36, 0.48, 0.65, 8, 1);
    lg.rotateZ(PI / 2); lg.translate(0, 0.2, 0); sg.translate(0, 0.25, 0);
    for (let i = 0; i < 1600; i++) {
      const t = r() * TAU, z = (r() * 2 - 1) * (HW - 3.5);
      if (grassMask(t, z) < 0.55 || abs(z - pathZ(t)) < 3 || blocked(t, z, 3)) continue;
      const [s, sd] = siteDist(t, z); if (sd < s.r) continue;
      if (r() < 0.45) logs.push(frame(t, z, terrain(t, z), r() * TAU, 0.7 + r() * 0.7).clone());
      else stumps.push(frame(t, z, terrain(t, z), r() * TAU, 0.7 + r() * 0.8).clone());
    }
    const stat = patch(new T.MeshStandardMaterial({ map: tex.bark_c, normalMap: tex.bark_n, roughness: 0.95, color: 0x5c5145 }), { macro: true });
    inst(lg, stat, logs); inst(sg, stat, stumps);
  }

  // Grass tufts & copper-russet riverbank cattail reeds in spatial sectors
  const NS = 140;
  const grassMat = patch(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }), {
    key: 'grass', light: TRANSLUCENT,
    vert: SWAY('.22') + `transformed *= 1. - smoothstep(48., 72., distance(cameraPosition, (modelMatrix * vec4(ip_, 1.)).xyz));`,
    frag: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n normal = normalize(vNormal);'); },
  });
  const tufts = [tuftGeo(1), tuftGeo(2)], reeds = [reedGeo(5), reedGeo(6)], sectors = [], c = new T.Color();
  for (let s = 0; s < NS; s++) {
    const tLists = tufts.map(() => []), rLists = reeds.map(() => []), sec = { t: (s + 0.5) / NS * TAU, meshes: [] };
    for (let i = 0; i < 6200; i++) {
      const t = (s + r()) / NS * TAU, z = (r() * 2 - 1) * (HW - 1.5), gm = grassMask(t, z);
      if (gm < 0.3 || r() > gm * 1.1 || blocked(t, z, 0.6)) continue;
      const x = R * cos(t), y = R * sin(t), n = fbm(x * 0.05, y * 0.05, z * 0.05, 2);
      const sc = 0.75 + r() * 0.75 + n * 0.4, b = 0.8 + 0.45 * r() + n * 0.4;
      const mm = frame(t, z, terrain(t, z) - 0.03, r() * TAU, max(0.4, sc)).clone();
      tLists[floor(r() * 2)].push([mm, [b * 1.08, b * 0.96, b * 0.72]]);
    }
    // Dense copper-brown cattails & reeds lining the sandy riverbanks!
    for (let i = 0; i < 520; i++) {
      const t = (s + r()) / NS * TAU;
      const z = riverZ(t) + (r() < 0.5 ? 1 : -1) * (riverW(t) + (r() * 4.5 - 1.6));
      const h = terrain(t, z), wl = waterLevel(t, z);
      if (abs(z) > HW - 2 || h < wl - 0.35 || h > wl + 1.25 || blocked(t, z, 1.0)) continue;
      const k = 0.8 + 0.45 * r();
      rLists[floor(r() * 2)].push([frame(t, z, h - 0.08, r() * TAU, 0.8 + r() * 0.65).clone(), [k * 1.15, k * 0.92, k * 0.68]]);
    }
    const mk = (g, list) => {
      if (!list.length) return;
      const x = new T.InstancedMesh(g, grassMat, list.length);
      list.forEach(([mm, cc], i) => { x.setMatrixAt(i, mm); x.setColorAt(i, c.setRGB(cc[0], cc[1], cc[2])); });
      x.receiveShadow = true; scene.add(x); sec.meshes.push(x);
    };
    tLists.forEach((l, i) => mk(tufts[i], l));
    rLists.forEach((l, i) => mk(reeds[i], l));
    sectors.push(sec);
  }

  return Object.assign(cam => {
    const p = cam.position, rr = hypot(p.x, p.y), out = rr > R + 8 || abs(p.z) > HW + 40, ct = Math.atan2(p.x, -p.y);
    for (const s of sectors) {
      const vis = !out && abs(wrap(s.t - ct)) * R < 76;
      for (const m of s.meshes) m.visible = vis;
    }
  }, { sectors });
}
