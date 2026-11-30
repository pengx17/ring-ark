import * as T from 'three';
import { PI, TAU, sin, cos, abs, max, min, hypot, floor, sm, lerp, clamp, noise, rng, AX, colorize, merge } from './common.js';

const V = new T.Vector3(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), M = new T.Matrix4(), ONE = new T.Vector3(1, 1, 1);
const AY_ = new T.Vector3(0, 1, 0), AZ_ = new T.Vector3(0, 0, 1);

function mkTex(c) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }

// Lush autumn-ochre / golden-olive weeping foliage cluster (Echoes of the Eye swamp/riverbank trees!)
export function leafTex(tex) {
  const src = tex.leaf_c.image, op = tex.leaf_o.image, sw = src.width, sh = src.height, cw = Math.round(sw * 0.47);
  const a = document.createElement('canvas'); a.width = cw; a.height = sh;
  const ax = a.getContext('2d', { willReadFrequently: true });
  ax.drawImage(op, 0, 0, cw, sh, 0, 0, cw, sh); const od = ax.getImageData(0, 0, cw, sh).data;
  ax.clearRect(0, 0, cw, sh); ax.drawImage(src, 0, 0, cw, sh, 0, 0, cw, sh);
  const im = ax.getImageData(0, 0, cw, sh), d = im.data;
  // Shift raw bright-green leaf photos into moody Stranger autumn-ochre / bronze-olive tones
  for (let i = 0; i < d.length; i += 4) {
    const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
    const lum = (0.3 * r0 + 0.59 * g0 + 0.11 * b0) / 255;
    d[i] = min(255, (lum * 195 + r0 * 0.35));
    d[i + 1] = min(255, (lum * 155 + g0 * 0.25));
    d[i + 2] = min(255, (lum * 76 + b0 * 0.18));
    d[i + 3] = od[i];
  }
  ax.putImageData(im, 0, 0);

  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), r = rng(77);
  const stamp = (px, py, ang, s, br) => {
    x.save(); x.translate(px, py); x.rotate(ang); x.scale(s * (r() < 0.5 ? -1 : 1), s);
    x.filter = `brightness(${br})`; x.drawImage(a, -cw * 0.55, -sh * 0.92); x.restore();
  };
  x.strokeStyle = 'rgb(52,44,34)'; x.lineCap = 'round';
  const fan = (px, py, ang, len, depth) => {
    const ex = px + sin(ang) * len, ey = py - cos(ang) * len;
    x.lineWidth = 2 + depth * 2; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
    if (depth > 0) for (let k = 0; k < 5; k++) {
      const u = 0.25 + 0.72 * k / 4, s = k % 2 ? 1 : -1;
      fan(lerp(px, ex, u), lerp(py, ey, u), ang + s * (0.45 + r() * 0.45), len * 0.56, depth - 1);
    }
    for (let k = 0; k < (depth ? 3 : 4); k++) {
      const u = 0.35 + 0.65 * k / 3;
      stamp(lerp(px, ex, u), lerp(py, ey, u), ang + (r() - 0.5) * 1.1, 0.12 + r() * 0.08, 0.72 + r() * 0.48);
    }
  };
  fan(256, 505, 0, 260, 2); fan(256, 505, -0.7, 225, 1); fan(256, 505, 0.7, 225, 1);
  // Subtle draping Spanish-moss / lichen wisps hanging from bottom
  x.strokeStyle = 'rgba(138,144,108,.62)';
  for (let i = 0; i < 24; i++) {
    const mx = 75 + r() * 362, my = 140 + r() * 220, ml = 50 + r() * 110;
    x.lineWidth = 1.6 + r() * 1.6;
    x.beginPath(); x.moveTo(mx, my); x.quadraticCurveTo(mx + (r() - 0.5) * 16, my + ml * 0.5, mx + (r() - 0.5) * 10, my + ml); x.stroke();
  }
  return mkTex(c);
}

// Rich, full-bodied Pacific Northwest coastal fir / pine bough texture (thick silhouette, soft layered needles, NOT thin sticks!)
export function needleTex() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), r = rng(104);
  x.lineCap = 'round';
  const frond = (px, py, ang, len, depth) => {
    const ex = px + sin(ang) * len, ey = py - cos(ang) * len;
    if (depth > 0) {
      const st = floor(len / (depth > 1 ? 26 : 18));
      for (let i = 1; i <= st; i++) {
        const u = i / (st + 1), s = i % 2 ? 1 : -1;
        frond(lerp(px, ex, u), lerp(py, ey, u), ang + s * (0.62 + r() * 0.28), (depth > 1 ? 185 : 64) * (1 - u * 0.72) * (0.85 + 0.3 * r()) + 12, depth - 1);
      }
    }
    // Dense overlapping pine needle clusters (thicker, fuller volume so trees never look skeletal!)
    const steps = floor(len / 3.2), nl = depth > 1 ? 20 : 22;
    for (let i = 0; i <= steps; i++) {
      const u = i / max(1, steps), qx = lerp(px, ex, u), qy = lerp(py, ey, u);
      for (const s of [-1, 1]) {
        const sh = 0.55 + 0.45 * u + (r() - 0.5) * 0.25;
        const na = ang + s * (0.45 + r() * 0.65), l = nl * (0.7 + 0.55 * r());
        const R_ = floor(clamp(32 * sh, 12, 95)), G_ = floor(clamp(76 * sh, 28, 138)), B_ = floor(clamp(62 * sh, 24, 115));
        x.strokeStyle = `rgb(${R_},${G_},${B_})`;
        x.lineWidth = 3.2 + r() * 1.4;
        x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + sin(na) * l, qy - cos(na) * l); x.stroke();
      }
    }
    x.strokeStyle = 'rgb(44,36,28)'; x.lineWidth = 1.6 + depth * 1.8;
    x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
  };
  frond(256, 506, 0, 488, 2);
  frond(256, 470, -0.52, 260, 1);
  frond(256, 470, 0.52, 260, 1);
  return mkTex(c);
}

function card(len, wid, droop, segs = 3) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const v = i / segs, x = len * v, y = -droop * v * v, w = wid * (0.55 + 0.55 * sin(PI * min(1, v * 1.1 + 0.12)));
    pos.push(x, y, -w / 2, x, y, w / 2); uv.push(0, v, 1, v);
    if (i < segs) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}

function softNormals(g, cx, cy, cz, up) {
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) - cx, y = p.getY(i) - cy + up, z = p.getZ(i) - cz, l = hypot(x, y, z) || 1;
    n.setXYZ(i, x / l, y / l, z / l);
  }
}

// Lush full-bodied Pacific Northwest coastal conifer (wide drooping tiered skirts, dark moody silhouette)
export function pineGeo(seed) {
  const r = rng(seed), H = 14 + r() * 9, parts = [], n = 15, hue = r();
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), y = lerp(H * 0.14, H * 0.94, f);
    const len = lerp(4.2 + r() * 0.8, 0.85, Math.pow(f, 0.72));
    const k = Math.round(lerp(8, 5, f)), a0 = r() * TAU;
    for (let j = 0; j < k; j++) {
      const a = a0 + j / k * TAU + (r() - 0.5) * 0.35;
      const L = len * (0.82 + 0.36 * r()), tilt = lerp(-0.36, 0.25, f) + (r() - 0.5) * 0.16, yy = y + (r() - 0.5) * 0.45;
      // Wide main bough card + angled cross-curtain so it has rich 3D volume from every camera angle
      for (let c = 0; c < 2; c++) {
        const g = card(L, L * (c ? 0.62 : 1.18), L * lerp(0.32, 0.08, f) * (c ? 1.25 : 1), 2);
        M.compose(V.set(0, yy, 0), Q.setFromAxisAngle(AY_, a).multiply(Q2.setFromAxisAngle(AZ_, tilt)).multiply(Q2.setFromAxisAngle(AX, c ? PI * 0.44 : (r() - 0.5) * 0.32)), ONE);
        g.applyMatrix4(M); parts.push(g);
      }
    }
  }
  for (let j = 0; j < 3; j++) {
    const g = card(2.6, 1.5, 0, 2);
    M.compose(V.set(0, H - 1.8, 0), Q.setFromAxisAngle(AY_, j * PI / 3).multiply(Q2.setFromAxisAngle(AZ_, PI / 2)), ONE);
    g.applyMatrix4(M); parts.push(g);
  }
  const g = merge(parts), p = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), l = hypot(x * 0.45, 1, z * 0.45) || 1;
    nr.setXYZ(i, x * 0.45 / l, 1 / l, z * 0.45 / l);
  }
  colorize(g, (v, c) => {
    const q = sm(0.2, 3.8, hypot(v.x, v.z)) * 0.58 + 0.42 * sm(0, H, v.y) + 0.08 * noise(v.x, v.y, v.z);
    c.setRGB(lerp(0.24, 0.56 + 0.08 * hue, q), lerp(0.32, 0.72, q), lerp(0.32, 0.62 - 0.08 * hue, q));
  });
  const tr = new T.CylinderGeometry(0.06, 0.46, H, 7, 2);
  tr.translate(0, H / 2 - 0.3, 0);
  const uv = tr.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * H / 2);
  return { leaf: g, trunk: tr, rad: 0.48, pine: 1 };
}

// Gnarled Stranger autumn swamp/cypress tree (flared buttress roots, twisted forks, rich russet-ochre crown)
export function leafGeo(seed, bush) {
  const r = rng(seed);
  const H = bush ? 0.15 : 4.2 + r() * 2.8;
  const cr = bush ? 0.85 + r() * 0.35 : 3.2 + r() * 1.4;
  const parts = [], cy = H + cr * (bush ? 0.5 : 0.78), n = bush ? 9 : 28, hue = r();
  const dirs = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r() * 0.45, yy = lerp(bush ? 0.05 : -0.28, 1, (i + 0.5) / n), rr = Math.sqrt(max(0, 1 - yy * yy));
    const d = new T.Vector3(cos(a) * rr, yy, sin(a) * rr).normalize(); dirs.push(d);
    const L = cr * (0.76 + 0.38 * r()), o = d.clone().multiplyScalar(cr * (0.15 + 0.35 * r()));
    o.y = o.y * 0.72 + cy;
    Q.setFromUnitVectors(AX, d);
    for (let k = 0; k < 2; k++) {
      const g = card(L, L * 1.05, L * 0.22 * (0.5 + r() * 0.7));
      M.compose(o, Q2.copy(Q).multiply(new T.Quaternion().setFromAxisAngle(AX, k * PI / 2 + r() * 0.5)), ONE);
      g.applyMatrix4(M); parts.push(g);
    }
  }
  const g = merge(parts); softNormals(g, 0, cy, 0, cr * 0.45);
  // Rich moody burnt-ochre / copper-amber / olive-bronze Stranger foliage (not bright cream-yellow!)
  const dark = [0.22, 0.18, 0.10], light = [0.68 + 0.14 * hue, 0.50 + 0.10 * (1 - hue), 0.20];
  colorize(g, (v, c) => {
    const q = sm(0.15, 1.05, hypot(v.x, (v.y - cy) * 1.15, v.z) / cr) * 0.58 + 0.42 * sm(-0.55, 1, (v.y - cy) / cr) + 0.1 * noise(v.x * 1.4, v.y * 1.4, v.z * 1.4);
    c.setRGB(lerp(dark[0], light[0], q), lerp(dark[1], light[1], q), lerp(dark[2], light[2], q));
  });
  if (bush) return { leaf: g, rad: 0 };

  // Gnarled buttressed trunk + arched spreading roots (just like ign_lowlands_0.jpg!)
  const tp = [], th = H + cr * 0.45, tr = new T.CylinderGeometry(0.16, 0.58, th, 9, 5);
  {
    const p = tr.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k) / th + 0.5;
      const flare = 1 + 1.15 * Math.pow(1 - y, 3.6);
      const px = p.getX(k), pz = p.getZ(k), ang = Math.atan2(pz, px);
      const flute = 1 + 0.24 * Math.cos(ang * 4 + seed) * Math.pow(1 - y, 2);
      p.setX(k, px * flare * flute + 0.38 * sin(y * 2.5 + seed));
      p.setZ(k, pz * flare * flute + 0.24 * cos(y * 2.1 + seed * 1.7));
    }
  }
  tr.computeVertexNormals(); tr.translate(0, th / 2 - 0.35, 0); tp.push(tr);
  // Spreading gnarled branches
  for (let i = 0; i < 6; i++) {
    const d = dirs[floor(r() * dirs.length)].clone(); d.y = abs(d.y) * 0.7 + 0.32; d.normalize();
    const len = cr * (0.78 + 0.35 * r()), b = new T.CylinderGeometry(0.04, 0.16, len, 6, 1);
    b.translate(0, len / 2, 0);
    M.compose(V.set(0, H * (0.65 + 0.3 * r()), 0), Q.setFromUnitVectors(AY_, d), ONE);
    b.applyMatrix4(M); tp.push(b);
  }
  // 3 exposed arched roots at base
  for (let i = 0; i < 3; i++) {
    const a = i * TAU / 3 + r() * 0.8, rt = new T.CylinderGeometry(0.08, 0.16, 1.9, 5, 1);
    rt.translate(0, 0.9, 0);
    M.compose(V.set(cos(a) * 0.95, -0.25, sin(a) * 0.95), Q.setFromAxisAngle(AY_, -a).multiply(Q2.setFromAxisAngle(AZ_, 0.65)), ONE);
    rt.applyMatrix4(M); tp.push(rt);
  }
  return { leaf: g, trunk: merge(tp), rad: 0.55 };
}
