import * as T from 'three';
import { PI, TAU, sin, cos, abs, max, min, hypot, floor, sm, lerp, noise, rng, AX, colorize, merge } from './common.js';

const V = new T.Vector3(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), M = new T.Matrix4(), ONE = new T.Vector3(1, 1, 1);

function mkTex(c) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }

// leafy twig cluster, base at bottom centre, lots of see-through
export function leafTex() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), r = rng(77);
  const leaf = (px, py, a, l) => {
    const s = 150 + r() * 105;
    x.save(); x.translate(px, py); x.rotate(a);
    x.fillStyle = `rgb(${floor(s * 0.86)},${floor(s)},${floor(s * 0.7)})`;
    x.beginPath(); x.moveTo(0, 0); x.quadraticCurveTo(l * 0.45, -l * 0.42, l, 0); x.quadraticCurveTo(l * 0.45, l * 0.42, 0, 0); x.fill();
    x.strokeStyle = 'rgba(0,0,0,.22)'; x.lineWidth = 1.2; x.beginPath(); x.moveTo(0, 0); x.lineTo(l, 0); x.stroke();
    x.restore();
  };
  const twig = (px, py, a, len, depth) => {
    const ex = px + cos(a) * len, ey = py + sin(a) * len;
    x.strokeStyle = 'rgb(92,80,62)'; x.lineWidth = 2 + depth * 2; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
    const steps = floor(len / 17);
    for (let i = 1; i <= steps; i++) {
      const u = i / steps, qx = lerp(px, ex, u), qy = lerp(py, ey, u), side = i % 2 ? 1 : -1;
      if (u > 0.22) leaf(qx, qy, a + side * (0.75 + r() * 0.4), 30 + r() * 20);
      if (depth > 0 && (i == floor(steps * 0.35) || i == floor(steps * 0.62))) twig(qx, qy, a + side * (0.5 + r() * 0.3), len * 0.55, depth - 1);
    }
    leaf(ex, ey, a, 38);
  };
  twig(256, 508, -PI / 2, 300, 2); twig(256, 508, -PI / 2 - 0.62, 250, 1); twig(256, 508, -PI / 2 + 0.6, 260, 1);
  return mkTex(c);
}

// conifer bough: central stem, feathered needles, side sprigs
export function needleTex() {
  const w = 256, h = 512, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'), r = rng(78);
  const sprig = (px, py, a, len, wd) => {
    const ex = px + cos(a) * len, ey = py + sin(a) * len, st = floor(len / 2.2);
    for (let i = 0; i <= st; i++) {
      const u = i / st, qx = lerp(px, ex, u), qy = lerp(py, ey, u), nl = wd * (1 - 0.75 * u) * (0.7 + 0.6 * r());
      for (const s of [-1, 1]) {
        const g = 120 + r() * 135; x.strokeStyle = `rgb(${floor(g * 0.8)},${floor(g)},${floor(g * 0.82)})`; x.lineWidth = 1.6;
        const na = a + s * (0.9 + r() * 0.35); x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + cos(na) * nl, qy + sin(na) * nl); x.stroke();
      }
    }
    x.strokeStyle = 'rgb(70,58,44)'; x.lineWidth = 2.5; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
  };
  sprig(128, 508, -PI / 2, 490, 30);
  for (let i = 0; i < 9; i++) { const y = 470 - i * 48, l = 105 * (y / 500) + 22; for (const s of [-1, 1]) sprig(128, y, -PI / 2 + s * (0.85 + r() * 0.2), l, 20); }
  return mkTex(c);
}

// bent card along +X, base at origin, uv.y runs base->tip
function card(len, wid, droop, segs = 3) {
  const pos = [], uv = [], idx = [];
  for (let i = 0; i <= segs; i++) {
    const v = i / segs, x = len * v, y = -droop * v * v, w = wid * (0.5 + 0.5 * sin(PI * min(1, v * 1.15 + 0.12)));
    pos.push(x, y, -w / 2, x, y, w / 2); uv.push(0, v, 1, v);
    if (i < segs) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
function softNormals(g, cx, cy, cz, up) {
  const p = g.attributes.position, n = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) - cx, y = p.getY(i) - cy + up, z = p.getZ(i) - cz, l = hypot(x, y, z) || 1; n.setXYZ(i, x / l, y / l, z / l); }
}

export function pineGeo(seed) {
  const r = rng(seed), H = 11 + r() * 6, parts = [], n = 13, hue = r();
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), len = lerp(3.3 + r() * 0.5, 0.7, Math.pow(f, 0.8)), y = lerp(H * 0.16, H * 0.93, f), k = Math.round(lerp(10, 6, f)), a0 = r() * TAU;
    for (let j = 0; j < k; j++) {
      const a = a0 + j / k * TAU + (r() - 0.5) * 0.35, L = len * (0.82 + 0.36 * r()), tilt = lerp(-0.32, 0.38, f) + (r() - 0.5) * 0.2;
      const g = card(L, L * 0.95, L * lerp(0.3, 0.1, f));
      M.compose(V.set(0, y + (r() - 0.5) * 0.35, 0), Q.setFromAxisAngle(AY_, a).multiply(Q2.setFromAxisAngle(AZ_, tilt)).multiply(Q2.setFromAxisAngle(AX, (r() - 0.5) * 0.5)), ONE);
      g.applyMatrix4(M); parts.push(g);
    }
  }
  for (let j = 0; j < 3; j++) { const g = card(2.2, 1.3, 0); M.compose(V.set(0, H - 1.5, 0), Q.setFromAxisAngle(AY_, j * PI / 3).multiply(Q2.setFromAxisAngle(AZ_, PI / 2)), ONE); g.applyMatrix4(M); parts.push(g); }
  const core = new T.ConeGeometry(1.5, H * 0.82, 7, 1, true); core.translate(0, H * 0.58, 0);
  { const uv = core.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 0.9 + 0.05); }
  parts.push(core);
  const g = merge(parts), p = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), l = hypot(x * 0.55, 1, z * 0.55); nr.setXYZ(i, x * 0.55 / l, 1 / l, z * 0.55 / l); }
  colorize(g, (v, c) => {
    const q = sm(0.3, 3.2, hypot(v.x, v.z)) * 0.7 + 0.3 * sm(0, H, v.y) + 0.08 * noise(v.x, v.y, v.z);
    c.setRGB(lerp(0.035, 0.115 + 0.03 * hue, q), lerp(0.07, 0.2, q), lerp(0.055, 0.125 - 0.03 * hue, q));
  });
  const tr = new T.CylinderGeometry(0.06, 0.36, H, 7, 1); tr.translate(0, H / 2 - 0.3, 0);
  const uv = tr.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * H / 2);
  return { leaf: g, trunk: tr, rad: 0.42, pine: 1 };
}
const AY_ = new T.Vector3(0, 1, 0), AZ_ = new T.Vector3(0, 0, 1);

export function leafGeo(seed, bush) {
  const r = rng(seed), H = bush ? 0.15 : 3.6 + r() * 2.2, cr = bush ? 0.75 + r() * 0.35 : 2.4 + r() * 1.1, parts = [], cy = H + cr * (bush ? 0.55 : 0.75), n = bush ? 9 : 30, hue = r();
  const dirs = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r() * 0.5, yy = lerp(bush ? 0.05 : -0.35, 1, (i + 0.5) / n), rr = Math.sqrt(max(0, 1 - yy * yy));
    const d = new T.Vector3(cos(a) * rr, yy, sin(a) * rr).normalize(); dirs.push(d);
    const L = cr * (0.72 + 0.4 * r()), o = d.clone().multiplyScalar(cr * (0.12 + 0.3 * r())); o.y = o.y * 0.8 + cy;
    Q.setFromUnitVectors(AX, d);
    for (let k = 0; k < 2; k++) {
      const g = card(L, L * 0.95, L * 0.12 * (r() - 0.2));
      M.compose(o, Q2.copy(Q).multiply(new T.Quaternion().setFromAxisAngle(AX, k * PI / 2 + r() * 0.6)), ONE);
      g.applyMatrix4(M); parts.push(g);
    }
  }
  const g = merge(parts); softNormals(g, 0, cy, 0, cr * 0.35);
  const dark = [0.04 + 0.02 * hue, 0.075, 0.035], light = [0.17 + 0.09 * hue, 0.27 + 0.02 * hue, 0.085];
  colorize(g, (v, c) => {
    const q = sm(0.15, 1.05, hypot(v.x, (v.y - cy) * 1.1, v.z) / cr) * 0.6 + 0.4 * sm(-0.6, 1, (v.y - cy) / cr) + 0.1 * noise(v.x * 1.5, v.y * 1.5, v.z * 1.5);
    c.setRGB(lerp(dark[0], light[0], q), lerp(dark[1], light[1], q), lerp(dark[2], light[2], q));
  });
  if (bush) return { leaf: g, rad: 0 };
  const tp = [], th = H + cr * 0.55, tr = new T.CylinderGeometry(0.13, 0.36, th, 8, 4);
  { const p = tr.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k) / th + 0.5; p.setX(k, p.getX(k) * (1 + 0.6 * (1 - y) ** 4) + 0.22 * sin(y * 2.2 + seed)); p.setZ(k, p.getZ(k) * (1 + 0.6 * (1 - y) ** 4) + 0.12 * sin(y * 3.1 + seed * 2)); } }
  tr.computeVertexNormals(); tr.translate(0, th / 2 - 0.25, 0); tp.push(tr);
  const AYv = new T.Vector3(0, 1, 0);
  for (let i = 0; i < 7; i++) {
    const d = dirs[floor(r() * dirs.length)].clone(); d.y = abs(d.y) * 0.8 + 0.35; d.normalize();
    const len = cr * (0.7 + 0.3 * r()), b = new T.CylinderGeometry(0.03, 0.1, len, 5, 1); b.translate(0, len / 2, 0);
    M.compose(V.set(0, H * (0.7 + 0.3 * r()), 0), Q.setFromUnitVectors(AYv, d), ONE); b.applyMatrix4(M); tp.push(b);
  }
  return { leaf: g, trunk: merge(tp), rad: 0.4 };
}
