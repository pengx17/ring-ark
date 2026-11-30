import * as T from 'three';
import { LOW, PI, TAU, sin, cos, abs, max, min, hypot, floor, sm, lerp, noise, rng, AX, colorize, merge } from './common.js';

const V = new T.Vector3(), Q = new T.Quaternion(), Q2 = new T.Quaternion(), M = new T.Matrix4(), ONE = new T.Vector3(1, 1, 1);

function mkTex(c) { const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }

// leaf clusters stamped from a photographed twig (ambientCG LeafSet005, CC0): colour + opacity -> RGBA, many copies fanned from the base
export function leafTex(tex) {
  const src = tex.leaf_c.image, op = tex.leaf_o.image, sw = src.width, sh = src.height, cw = Math.round(sw * 0.47);
  const a = document.createElement('canvas'); a.width = cw; a.height = sh; const ax = a.getContext('2d', { willReadFrequently: true });
  ax.drawImage(op, 0, 0, cw, sh, 0, 0, cw, sh); const od = ax.getImageData(0, 0, cw, sh).data;
  ax.clearRect(0, 0, cw, sh); ax.drawImage(src, 0, 0, cw, sh, 0, 0, cw, sh); const im = ax.getImageData(0, 0, cw, sh), d = im.data;
  for (let i = 0; i < d.length; i += 4) d[i + 3] = od[i];
  ax.putImageData(im, 0, 0);
  const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), r = rng(77);
  const stamp = (px, py, ang, s) => { x.save(); x.translate(px, py); x.rotate(ang); x.scale(s * (r() < 0.5 ? -1 : 1), s); x.globalAlpha = 1; x.filter = `brightness(${0.7 + r() * 0.5})`; x.drawImage(a, -cw * 0.62, -sh * 0.97); x.restore(); };
  x.strokeStyle = 'rgb(70,58,44)'; x.lineCap = 'round';
  const fan = (px, py, ang, len, depth) => {
    const ex = px + Math.sin(ang) * len, ey = py - Math.cos(ang) * len;
    x.lineWidth = 3 + depth * 3; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
    if (depth > 0) for (let k = 0; k < 5; k++) { const u = 0.3 + 0.7 * k / 4, s = k % 2 ? 1 : -1; fan(lerp(px, ex, u), lerp(py, ey, u), ang + s * (0.5 + r() * 0.5), len * 0.5, depth - 1); }
    for (let k = 0; k < (depth ? 2 : 3); k++) stamp(lerp(px, ex, 0.5 + 0.5 * k / 2), lerp(py, ey, 0.5 + 0.5 * k / 2), ang + (r() - 0.5) * 1.2, 0.2 + r() * 0.1);
  };
  fan(512, 1015, 0, 520, 2); fan(512, 1015, -0.75, 430, 1); fan(512, 1015, 0.75, 430, 1);
  return mkTex(c);
}

// a spruce bough: stem, side twigs and sub-twigs, each lined with fine needles
export function needleTex() {
  const n = 1024, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), r = rng(78);
  x.lineCap = 'round';
  const twig = (px, py, a, len, depth) => {
    const ex = px + Math.sin(a) * len, ey = py - Math.cos(a) * len;
    if (depth > 0) { const st = Math.floor(len / (depth > 1 ? 44 : 30)); for (let i = 1; i <= st; i++) { const u = i / (st + 1), s = i % 2 ? 1 : -1; twig(lerp(px, ex, u), lerp(py, ey, u), a + s * (0.78 + r() * 0.3), (depth > 1 ? 330 : 95) * (1 - u * 0.82) * (0.8 + 0.4 * r()) + 14, depth - 1); } }
    const ns = Math.floor(len / 2.1), nl = depth > 1 ? 13 : 16;
    for (let i = 0; i <= ns; i++) {
      const u = i / ns, qx = lerp(px, ex, u), qy = lerp(py, ey, u);
      for (const s of [-1, 1]) { const g = 55 + r() * 120, na = a + s * (0.55 + r() * 0.75), l = nl * (0.6 + 0.6 * r()); x.strokeStyle = `rgb(${Math.floor(g * 0.6)},${Math.floor(g)},${Math.floor(g * 0.66)})`; x.lineWidth = 1.5; x.beginPath(); x.moveTo(qx, qy); x.lineTo(qx + Math.sin(na) * l, qy - Math.cos(na) * l); x.stroke(); }
    }
    x.strokeStyle = 'rgb(62,50,38)'; x.lineWidth = 1.2 + depth * 2.2; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
  };
  twig(512, 1018, 0, 990, 2);
  return mkTex(c);
}

// bent card along +X, base at origin, uv.y runs base->tip
function card(len, wid, droop, segs = 2) {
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
  for (let i = 0; i < p.count; i++) { const x = p.getX(i) - cx, y = p.getY(i) - cy + up, z = p.getZ(i) - cz, l = hypot(x, y, z) || 1; const k = 0.38; n.setXYZ(i, x / l * (1 - k) + n.getX(i) * k, y / l * (1 - k) + n.getY(i) * k, z / l * (1 - k) + n.getZ(i) * k); }
}

// surface roots spreading from the foot of the trunk and diving into the ground
function roots(rad, n, seed) {
  const r = rng(seed * 7 + 3), out = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * TAU + r() * 0.7, len = rad * (2.2 + r() * 2.2), g = new T.CylinderGeometry(rad * 0.1, rad * 0.42, len, 5, 3); g.translate(0, len / 2, 0);
    const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const u = p.getY(k) / len; p.setX(k, p.getX(k) + 0.12 * len * sin(u * 3 + seed + i)); }
    g.rotateZ(-1.95 - r() * 0.22); g.rotateY(a); g.translate(0, rad * 0.55, 0); // angled down and outward so the tips are buried
    g.computeVertexNormals(); out.push(g);
  }
  return out;
}
export function pineGeo(seed, lo) {
  // Norway spruce: narrow cone, branches droop then lift at the tip, each bough crossed by a hanging curtain
  const r = rng(seed), H = 13 + r() * 8, parts = [], n = lo ? 7 : LOW ? 12 : 17, hue = r();
  for (let i = 0; i < n; i++) {
    const f = i / (n - 1), len = lerp(3.4 + r() * 0.6, 0.6, Math.pow(f, 0.75)), y = lerp(H * 0.14, H * 0.94, f), k = Math.round(lerp(lo ? 6 : 11, lo ? 4 : 6, f)), a0 = r() * TAU;
    for (let j = 0; j < k; j++) {
      const a = a0 + j / k * TAU + (r() - 0.5) * 0.4, L = len * (0.8 + 0.4 * r()), tilt = lerp(-0.42, 0.3, f) + (r() - 0.5) * 0.2, yy = y + (r() - 0.5) * 0.5;
      for (let c = 0; c < (lo ? 1 : 2); c++) {
        const g = card(L, L * (c ? 0.75 : 1.35) * (lo ? 2.0 : 1), L * lerp(0.3, 0.08, f) * (c ? 1.4 : 1), lo ? 1 : 2);
        M.compose(V.set(0, yy, 0), Q.setFromAxisAngle(AY_, a).multiply(Q2.setFromAxisAngle(AZ_, tilt)).multiply(Q2.setFromAxisAngle(AX, c ? PI / 2 : (r() - 0.5) * 0.4)), ONE);
        g.applyMatrix4(M); parts.push(g);
      }
    }
  }
  for (let j = 0; j < 3; j++) { const g = card(2.4, 1.2, 0, 2); M.compose(V.set(0, H - 1.7, 0), Q.setFromAxisAngle(AY_, j * PI / 3).multiply(Q2.setFromAxisAngle(AZ_, PI / 2)), ONE); g.applyMatrix4(M); parts.push(g); }
  { // a soft inner cone of foliage so the crown reads as a solid mass, not a pole with fins
    const core = new T.ConeGeometry(lo ? 1.9 : 1.25, H * 0.84, lo ? 6 : 9, lo ? 1 : 4, true); core.translate(0, H * 0.56, 0); const uv = core.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 3, 0.25 + uv.getY(i) * 0.6); parts.push(core); }
  const g = merge(parts), p = g.attributes.position, nr = g.attributes.normal;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), l = hypot(x * 0.5, 1, z * 0.5); nr.setXYZ(i, x * 0.5 / l, 1 / l, z * 0.5 / l); }
  colorize(g, (v, c) => {
    const q = sm(0.2, 3.4, hypot(v.x, v.z)) * 0.65 + 0.35 * sm(0, H, v.y) + 0.08 * noise(v.x, v.y, v.z);
    c.setRGB(lerp(0.2, 0.5 + 0.08 * hue, q), lerp(0.26, 0.66, q), lerp(0.24, 0.54 - 0.08 * hue, q));
  });
  const tr0 = new T.CylinderGeometry(0.05, 0.38, H, 7, 6); { const p = tr0.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k) / H + 0.5, fl = 1 + 1.3 * Math.pow(1 - y, 9); p.setX(k, p.getX(k) * fl); p.setZ(k, p.getZ(k) * fl); } tr0.computeVertexNormals(); } tr0.translate(0, H / 2 - 0.6, 0);
  const tr = merge([tr0, ...roots(0.5, 5, seed)]);
  const uv = tr.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * H / 2);
  return { leaf: g, trunk: tr, trunkLo: new T.CylinderGeometry(0.05, 0.42, H, 5, 1).translate(0, H / 2 - 0.6, 0), rad: 0.42, pine: 1 };
}
const AY_ = new T.Vector3(0, 1, 0), AZ_ = new T.Vector3(0, 0, 1);

export function leafGeo(seed, bush, red, lo) {
  const r = rng(seed), H = bush ? 0.15 : 3.6 + r() * 2.2, cr = bush ? 0.75 + r() * 0.35 : 2.4 + r() * 1.1, parts = [], cy = H + cr * (bush ? 0.55 : 0.75), n = bush ? 9 : lo ? 11 : LOW ? 26 : 48, hue = r();
  const dirs = [];
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + r() * 0.5, yy = lerp(bush ? 0.05 : -0.35, 1, (i + 0.5) / n), rr = Math.sqrt(max(0, 1 - yy * yy));
    const d = new T.Vector3(cos(a) * rr, yy, sin(a) * rr).normalize(); dirs.push(d);
    const L = cr * (0.9 + 0.45 * r()) * (lo ? 1.8 : 1), o = d.clone().multiplyScalar(cr * (0.12 + 0.3 * r())); o.y = o.y * 0.8 + cy;
    Q.setFromUnitVectors(AX, d);
    for (let k = 0; k < 2; k++) {
      const g = card(L, L * 0.95, L * 0.12 * (r() - 0.2), lo ? 1 : 2);
      M.compose(o, Q2.copy(Q).multiply(new T.Quaternion().setFromAxisAngle(AX, k * PI / 2 + r() * 0.6)), ONE);
      g.applyMatrix4(M); parts.push(g);
    }
  }
  const g = merge(parts); softNormals(g, 0, cy, 0, cr * 0.35);
  const dark = red == 2 ? [0.6, 0.36, 0.08] : red ? [0.5, 0.13, 0.08] : [0.17, 0.24, 0.15], light = red == 2 ? [1.7, 1.2, 0.3] : red ? [1.7, 0.5, 0.24] : [0.56 + 0.14 * hue, 0.72, 0.44];
  colorize(g, (v, c) => {
    const q = sm(0.15, 1.05, hypot(v.x, (v.y - cy) * 1.1, v.z) / cr) * 0.6 + 0.4 * sm(-0.6, 1, (v.y - cy) / cr) + 0.1 * noise(v.x * 1.5, v.y * 1.5, v.z * 1.5);
    c.setRGB(lerp(dark[0], light[0], q), lerp(dark[1], light[1], q), lerp(dark[2], light[2], q));
  });
  if (bush) return { leaf: g, rad: 0 };
  const tp = [], th = H + cr * 0.55, tr = new T.CylinderGeometry(0.05, 0.36, th, 8, 4);
  { const p = tr.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k) / th + 0.5; p.setX(k, p.getX(k) * (1 + 0.6 * (1 - y) ** 4) + 0.22 * sin(y * 2.2 + seed)); p.setZ(k, p.getZ(k) * (1 + 0.6 * (1 - y) ** 4) + 0.12 * sin(y * 3.1 + seed * 2)); } }
  tr.computeVertexNormals(); tr.translate(0, th / 2 - 0.55, 0); tp.push(tr, ...roots(0.48, 6, seed));
  const AYv = new T.Vector3(0, 1, 0);
  // limbs leave the trunk where it is thick enough to carry them, sweep outward and up into the crown, taper, and fork once
  const limb = (pts, r0, r1, seg) => { const cv = new T.CatmullRomCurve3(pts), tg = new T.TubeGeometry(cv, seg, 1, 6, false), p = tg.attributes.position, c = new T.Vector3();
    for (let i = 0; i <= seg; i++) { cv.getPointAt(i / seg, c); const rr = lerp(r0, r1, Math.pow(i / seg, 0.8)); for (let k = 0; k <= 6; k++) { const q = i * 7 + k; p.setXYZ(q, c.x + (p.getX(q) - c.x) * rr, c.y + (p.getY(q) - c.y) * rr, c.z + (p.getZ(q) - c.z) * rr); } }
    { const uv = tg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getY(i), uv.getX(i) * cv.getLength() / 2.2); }
    tg.computeVertexNormals(); return tg; };
  const nL = lo ? 4 : 6;
  for (let i = 0; i < nL; i++) {
    const a = i / nL * TAU + r() * 0.9, hb = H * (0.76 + 0.28 * i / nL + 0.06 * r()), yN = (hb + 0.55) / th, rt = lerp(0.36, 0.05, min(1, yN));
    const o = new T.Vector3(0.22 * sin(yN * 2.2 + seed), hb, 0.12 * sin(yN * 3.1 + seed * 2)), out = new T.Vector3(cos(a), 0, sin(a)), side = new T.Vector3(-sin(a), 0, cos(a));
    const len = cr * (0.58 + 0.24 * r()), up = 0.55 + 0.45 * r(), bend = (r() - 0.5) * 0.5, pts = [];
    for (let k = 0; k <= 4; k++) { const u = k / 4; pts.push(o.clone().addScaledVector(out, len * u * (1 - 0.18 * u)).addScaledVector(side, len * bend * u * u + 0.12 * len * sin(u * 5 + i) * u).add(new T.Vector3(0, len * (up * u * u + 0.12 * u) + 0.06 * len * sin(u * 4 + seed + i), 0))); }
    tp.push(limb(pts, rt * 0.62, 0.028, lo ? 4 : 7));
    if (!lo) for (const fk of [0.45, 0.7]) { const j = fk * 4, k0 = floor(j), f = j - k0, st = pts[k0].clone().lerp(pts[min(4, k0 + 1)], f), sgn = r() < 0.5 ? 1 : -1, l2 = len * (0.42 - 0.2 * fk + 0.15 * r());
      const q = [st, st.clone().addScaledVector(out, l2 * 0.3).addScaledVector(side, sgn * l2 * 0.3).add(new T.Vector3(0, l2 * 0.2, 0)), st.clone().addScaledVector(out, l2 * 0.5).addScaledVector(side, sgn * l2 * 0.65).add(new T.Vector3(0, l2 * 0.6, 0))];
      tp.push(limb(q, rt * 0.62 * (1 - fk) * 0.8 + 0.02, 0.018, 4)); }
  }
  return { leaf: g, trunk: merge(tp), trunkLo: new T.CylinderGeometry(0.13, 0.4, th, 5, 1).translate(0, th / 2 - 0.55, 0), rad: 0.4 };
}
