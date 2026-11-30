import * as T from 'three';
import { PI, TAU, sin, cos, abs, max, min, hypot, floor, sm, lerp, clamp, noise, rng, AX, colorize, merge } from './common.js';

const V = new T.Vector3(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), M = new T.Matrix4(), ONE = new T.Vector3(1, 1, 1);
const AY_ = new T.Vector3(0, 1, 0), AZ_ = new T.Vector3(0, 0, 1);

function mkTex(c) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }

// Lush Shan-Shui emerald-jade & warm-olive broadleaf foliage cluster (v2_b_int.jpg!)
export function leafTex(tex) {
  const src = tex.leaf_c.image, op = tex.leaf_o.image, sw = src.width, sh = src.height, cw = Math.round(sw * 0.47);
  const a = document.createElement('canvas'); a.width = cw; a.height = sh;
  const ax = a.getContext('2d', { willReadFrequently: true });
  ax.drawImage(op, 0, 0, cw, sh, 0, 0, cw, sh); const od = ax.getImageData(0, 0, cw, sh).data;
  ax.clearRect(0, 0, cw, sh); ax.drawImage(src, 0, 0, cw, sh, 0, 0, cw, sh);
  const im = ax.getImageData(0, 0, cw, sh), d = im.data;
  // Rich jade-emerald & sunlit celadon shan-shui leaf palette
  for (let i = 0; i < d.length; i += 4) {
    const r0 = d[i], g0 = d[i + 1], b0 = d[i + 2];
    const lum = (0.3 * r0 + 0.59 * g0 + 0.11 * b0) / 255;
    d[i] = min(255, lum * 96 + r0 * 0.35);
    d[i] = clamp(d[i], 18, 175);
    d[i + 1] = min(255, lum * 158 + g0 * 0.42);
    d[i + 2] = min(255, lum * 106 + b0 * 0.30);
    d[i + 3] = od[i];
  }
  ax.putImageData(im, 0, 0);

  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), r = rng(77);
  const stamp = (px, py, ang, s, br) => {
    x.save(); x.translate(px, py); x.rotate(ang); x.scale(s * (r() < 0.5 ? -1 : 1), s);
    x.filter = `brightness(${br})`; x.drawImage(a, -cw * 0.55, -sh * 0.92); x.restore();
  };
  x.strokeStyle = 'rgb(44,38,30)'; x.lineCap = 'round';
  const fan = (px, py, ang, len, depth) => {
    const ex = px + sin(ang) * len, ey = py - cos(ang) * len;
    x.lineWidth = 2 + depth * 2; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
    if (depth > 0) for (let k = 0; k < 5; k++) {
      const u = 0.25 + 0.72 * k / 4, s = k % 2 ? 1 : -1;
      fan(lerp(px, ex, u), lerp(py, ey, u), ang + s * (0.45 + r() * 0.45), len * 0.56, depth - 1);
    }
    for (let k = 0; k < (depth ? 3 : 4); k++) {
      const u = 0.35 + 0.65 * k / 3;
      stamp(lerp(px, ex, u), lerp(py, ey, u), ang + (r() - 0.5) * 1.1, 0.13 + r() * 0.08, 0.72 + r() * 0.48);
    }
  };
  fan(256, 505, 0, 260, 2); fan(256, 505, -0.7, 225, 1); fan(256, 505, 0.7, 225, 1);
  return mkTex(c);
}

// Lush layered Shan-Shui pine bough frond texture (dense dark-jade & emerald needle pads!)
export function needleTex() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), r = rng(104);
  x.lineCap = 'round';
  const frond = (px, py, ang, len, depth) => {
    const ex = px + sin(ang) * len, ey = py - cos(ang) * len;
    if (depth > 0) {
      const st = floor(len / (depth > 1 ? 24 : 16));
      for (let i = 1; i <= st; i++) {
        const u = i / (st + 1), s = i % 2 ? 1 : -1;
        frond(lerp(px, ex, u), lerp(py, ey, u), ang + s * (0.64 + r() * 0.26), (depth > 1 ? 190 : 66) * (1 - u * 0.7) * (0.85 + 0.3 * r()) + 12, depth - 1);
      }
    }
    const steps = floor(len / 3.0), nl = depth > 1 ? 21 : 23;
    for (let i = 0; i <= steps; i++) {
      const u = i / max(1, steps), qx = lerp(px, ex, u), qy = lerp(py, ey, u);
      for (const s of [-1, 1]) {
        const sh = 0.55 + 0.45 * u + (r() - 0.5) * 0.25;
        const na = ang + s * (0.45 + r() * 0.65), l = nl * (0.72 + 0.52 * r());
        const R_ = floor(clamp(28 * sh, 12, 85)), G_ = floor(clamp(92 * sh, 34, 158)), B_ = floor(clamp(68 * sh, 26, 120));
        x.strokeStyle = `rgb(${R_},${G_},${B_})`;
        x.lineWidth = 3.4 + r() * 1.4;
        x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + sin(na) * l, qy - cos(na) * l); x.stroke();
      }
    }
    x.strokeStyle = 'rgb(48,38,28)'; x.lineWidth = 1.6 + depth * 1.8;
    x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
  };
  frond(256, 506, 0, 488, 2); frond(256, 470, -0.52, 265, 1); frond(256, 470, 0.52, 265, 1);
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

// Expressive Gnarled Shan-Shui Mountain Pine (苍松: curved leaning trunk + layered cloud-like horizontal emerald bough pads!)
export function pineGeo(seed) {
  const r = rng(seed), H = 11 + r() * 7.5, parts = [], n = 10, hue = r();
  const bendX = (r() - 0.5) * 2.2, bendZ = (r() - 0.5) * 1.8;
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), y = lerp(H * 0.34, H * 0.96, f);
    const ox = bendX * Math.pow(f, 1.4), oz = bendZ * Math.pow(f, 1.4);
    // Broad flat-spreading shan-shui pine cloud tiers (wider & flatter than spiky Christmas cones!)
    const len = lerp(4.8 + r() * 1.0, 1.8, Math.pow(f, 0.8));
    const k = Math.round(lerp(7, 5, f)), a0 = r() * TAU;
    for (let j = 0; j < k; j++) {
      const a = a0 + j / k * TAU + (r() - 0.5) * 0.42;
      const L = len * (0.8 + 0.38 * r()), tilt = lerp(-0.14, 0.12, f) + (r() - 0.5) * 0.12, yy = y + (r() - 0.5) * 0.4;
      for (let c = 0; c < 2; c++) {
        const g = card(L, L * (c ? 0.55 : 1.25), L * lerp(0.16, 0.04, f), 2);
        M.compose(V.set(ox, yy, oz), Q.setFromAxisAngle(AY_, a).multiply(Q2.setFromAxisAngle(AZ_, tilt)).multiply(Q2.setFromAxisAngle(AX, c ? PI * 0.42 : (r() - 0.5) * 0.25)), ONE);
        g.applyMatrix4(M); parts.push(g);
      }
    }
  }
  const g = merge(parts), p = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), l = hypot(x * 0.45, 1, z * 0.45) || 1;
    nr.setXYZ(i, x * 0.45 / l, 1 / l, z * 0.45 / l);
  }
  colorize(g, (v, c) => {
    const q = sm(0.2, 4.2, hypot(v.x, v.z)) * 0.55 + 0.45 * sm(0, H, v.y) + 0.08 * noise(v.x, v.y, v.z);
    c.setRGB(lerp(0.22, 0.52 + 0.08 * hue, q), lerp(0.38, 0.84, q), lerp(0.32, 0.64 - 0.08 * hue, q));
  });
  // Crooked expressive dark trunk matching the bend
  const tr = new T.CylinderGeometry(0.10, 0.44, H, 7, 5);
  {
    const tp = tr.attributes.position;
    for (let k = 0; k < tp.count; k++) {
      const f = clamp(tp.getY(k) / H + 0.5, 0, 1);
      tp.setX(k, tp.getX(k) + bendX * Math.pow(f, 1.4) + 0.25 * sin(f * 3.5 + seed));
      tp.setZ(k, tp.getZ(k) + bendZ * Math.pow(f, 1.4) + 0.18 * cos(f * 3.0 + seed));
    }
    tr.computeVertexNormals();
  }
  tr.translate(0, H / 2 - 0.3, 0);
  const uv = tr.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * H / 2);
  return { leaf: g, trunk: tr, rad: 0.48, pine: 1 };
}

// Lush Shan-Shui riverbank broadleaf / willow-style tree (emerald-jade + warm sunlit celadon canopy!)
export function leafGeo(seed, bush) {
  const r = rng(seed);
  const H = bush ? 0.15 : 4.0 + r() * 2.6;
  const cr = bush ? 0.85 + r() * 0.35 : 3.2 + r() * 1.4;
  const parts = [], cy = H + cr * (bush ? 0.5 : 0.78), n = bush ? 9 : 26, hue = r();
  const dirs = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r() * 0.45, yy = lerp(bush ? 0.05 : -0.25, 1, (i + 0.5) / n), rr = Math.sqrt(max(0, 1 - yy * yy));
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
  const dark = [0.16, 0.32, 0.22], light = [0.48 + 0.22 * hue, 0.82 + 0.10 * (1 - hue), 0.46];
  colorize(g, (v, c) => {
    const q = sm(0.15, 1.05, hypot(v.x, (v.y - cy) * 1.15, v.z) / cr) * 0.58 + 0.42 * sm(-0.55, 1, (v.y - cy) / cr) + 0.1 * noise(v.x * 1.4, v.y * 1.4, v.z * 1.4);
    c.setRGB(lerp(dark[0], light[0], q), lerp(dark[1], light[1], q), lerp(dark[2], light[2], q));
  });
  if (bush) return { leaf: g, rad: 0 };

  const tp = [], th = H + cr * 0.45, tr = new T.CylinderGeometry(0.16, 0.52, th, 8, 5);
  {
    const p = tr.attributes.position;
    for (let k = 0; k < p.count; k++) {
      const y = clamp(p.getY(k) / th + 0.5, 0, 1);
      const flare = 1 + 0.9 * Math.pow(max(0, 1 - y), 3.6);
      p.setX(k, p.getX(k) * flare + 0.34 * sin(y * 2.5 + seed));
      p.setZ(k, p.getZ(k) * flare + 0.22 * cos(y * 2.1 + seed * 1.7));
    }
  }
  tr.computeVertexNormals(); tr.translate(0, th / 2 - 0.35, 0); tp.push(tr);
  for (let i = 0; i < 6; i++) {
    const d = dirs[floor(r() * dirs.length)].clone(); d.y = abs(d.y) * 0.7 + 0.32; d.normalize();
    const len = cr * (0.78 + 0.35 * r()), b = new T.CylinderGeometry(0.04, 0.15, len, 6, 1);
    b.translate(0, len / 2, 0);
    M.compose(V.set(0, H * (0.65 + 0.3 * r()), 0), Q.setFromUnitVectors(AY_, d), ONE);
    b.applyMatrix4(M); tp.push(b);
  }
  return { leaf: g, trunk: merge(tp), rad: 0.52 };
}
