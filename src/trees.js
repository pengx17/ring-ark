import * as T from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Tree } from '../node_modules/@dgreenheck/ez-tree/src/lib/tree.js';
import { TreePreset } from '../node_modules/@dgreenheck/ez-tree/src/lib/presets/index.js';
import { LOW, PI, TAU, sin, cos, abs, max, min, hypot, floor, sm, lerp, noise, rng, AX, colorize, merge, crease, SMOOTH, patch, SWAY, TRANSLUCENT } from './common.js';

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

// trees grown with EZ-Tree (MIT, Daniel Greenheck): recursive branching with taper, twist and gnarl, leaves as crossed textured quads on the twigs
export function ezGeo(preset, seed, height, tint = [1, 1, 1], o = {}) {
  const t = new Tree(); t.options.copy(JSON.parse(JSON.stringify(TreePreset[preset]))); t.options.seed = seed; Object.assign(t.options.leaves, o.leaves || {}); t.generate();
  const br = t.branchesMesh.geometry, lf = t.leavesMesh.geometry; br.computeBoundingBox(); lf.computeBoundingBox();
  const top = Math.max(br.boundingBox.max.y, lf.boundingBox.max.y), s = height / top; br.scale(s, s, s); lf.scale(s, s, s);
  { const uv = br.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * height / 2.2); }
  lf.computeBoundingBox(); const bb = lf.boundingBox, c = bb.getCenter(new T.Vector3()), rad = bb.getSize(new T.Vector3()).length() / 2, r = rng(seed * 3 + 1);
  // foliage shading: normals lean toward the crown's outward direction so the canopy reads as one lit volume, inner leaves are darker
  const p = lf.attributes.position, n = lf.attributes.normal, col = new Float32Array(p.count * 3), v = new T.Vector3(), m = new T.Vector3();
  for (let q = 0; q < p.count; q += 4) { m.set(0, 0, 0); for (let k = 0; k < 4; k++) m.add(v.fromBufferAttribute(p, q + k)); m.multiplyScalar(0.25);
    const out = m.clone().sub(c); out.y = out.y * 0.8 + rad * 0.25; const d = Math.min(1, out.length() / rad); out.normalize();
    const sh = (0.42 + 0.58 * d * d) * (0.86 + 0.28 * r()), hue = r();
    for (let k = 0; k < 4; k++) { v.fromBufferAttribute(n, q + k).multiplyScalar(0.3).addScaledVector(out, 0.7).normalize(); n.setXYZ(q + k, v.x, v.y, v.z);
      col[(q + k) * 3] = tint[0] * sh * (0.94 + 0.12 * hue); col[(q + k) * 3 + 1] = tint[1] * sh; col[(q + k) * 3 + 2] = tint[2] * sh * (1.04 - 0.1 * hue); } }
  lf.setAttribute('color', new T.BufferAttribute(col, 3));
  // far level: one quad in five, enlarged about its own centre so the crown keeps its mass
  const nq = p.count / 4, keep = []; for (let q = 0; q < nq; q++) if (q % 5 == 0) keep.push(q);
  const lp = new Float32Array(keep.length * 12), ln = new Float32Array(keep.length * 12), lc = new Float32Array(keep.length * 12), lu = new Float32Array(keep.length * 8), li = [];
  keep.forEach((q, j) => { m.set(0, 0, 0); for (let k = 0; k < 4; k++) m.add(v.fromBufferAttribute(p, q * 4 + k)); m.multiplyScalar(0.25);
    for (let k = 0; k < 4; k++) { const a = q * 4 + k, b = j * 4 + k; v.fromBufferAttribute(p, a).sub(m).multiplyScalar(2.1).add(m); lp.set([v.x, v.y, v.z], b * 3); ln.set([n.getX(a), n.getY(a), n.getZ(a)], b * 3); lc.set([col[a * 3], col[a * 3 + 1], col[a * 3 + 2]], b * 3); lu.set([lf.attributes.uv.getX(a), lf.attributes.uv.getY(a)], b * 2); }
    li.push(j * 4, j * 4 + 1, j * 4 + 2, j * 4, j * 4 + 2, j * 4 + 3); });
  const lo = new T.BufferGeometry(); lo.setAttribute('position', new T.BufferAttribute(lp, 3)); lo.setAttribute('normal', new T.BufferAttribute(ln, 3)); lo.setAttribute('color', new T.BufferAttribute(lc, 3)); lo.setAttribute('uv', new T.BufferAttribute(lu, 2)); lo.setIndex(li);
  const r0 = t.options.branch.radius[0] * s;
  return { leaf: lf, lo, trunk: merge([br, ...roots(r0 * 1.15, 5, seed)]), trunkLo: new T.CylinderGeometry(r0 * 0.3, r0, height * 0.8, 5, 1).translate(0, height * 0.4, 0), rad: Math.max(0.3, r0), tex: t.options.leaves.type };
}

// stylised trees: crowns are a few faceted lumps, pines are stacked cones; shape and colour carry them, there are no leaf textures
const facet = (g, fn) => { const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); const p = n.attributes.position, c = new Float32Array(p.count * 3), a = new T.Vector3(), col = [0, 0, 0];
  for (let i = 0; i < p.count; i += 3) { a.set(0, 0, 0); for (let k = 0; k < 3; k++) a.x += p.getX(i + k) / 3, a.y += p.getY(i + k) / 3, a.z += p.getZ(i + k) / 3; fn(a, col, n.attributes.normal.getY(i)); for (let k = 0; k < 3; k++) c.set(col, (i + k) * 3); }
  n.setAttribute('color', new T.BufferAttribute(c, 3)); n.deleteAttribute('uv'); return crease(n); };
export function styTree(seed, kind, tint) {
  const r = rng(seed * 11 + 5), parts = [], H = kind == 'pine' ? 9 + r() * 4 : 4.8 + r() * 2.2;
  if (kind == 'pine') { const n = 4 + floor(r() * 2); for (let i = 0; i < n; i++) { const u = i / n, rad = lerp(2.6, 0.9, u) * (0.9 + 0.2 * r()), h = H * 0.42 * lerp(1, 0.75, u), g = new T.ConeGeometry(rad, h, 7, 1); g.rotateY(r() * TAU); g.rotateZ((r() - 0.5) * 0.12); g.translate((r() - 0.5) * 0.3, H * (0.3 + 0.62 * u) + h / 2 - 0.6, (r() - 0.5) * 0.3); parts.push(g); } }
  else { const n = kind == 'bush' ? 3 : 9 + floor(r() * 4), R0 = kind == 'bush' ? 0.9 : 2.9; for (let i = 0; i < n; i++) { const a = i / n * TAU * 2.3 + r(), d = i ? R0 * (0.45 + 0.4 * r()) : 0, rad = kind == 'bush' ? R0 * (i ? 0.62 + 0.3 * r() : 1) : R0 * (i ? 0.42 + 0.2 * r() : 0.8), g = new T.IcosahedronGeometry(rad, 1), p = g.attributes.position;
      for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), q = 1 + 0.16 * sin(x * 2.3 + seed) * cos(z * 2.1 + y * 1.7 + i); p.setXYZ(k, x * q, y * 0.78 * q, z * q); }
      g.translate(cos(a) * d, (kind == 'bush' ? 0.6 : H) + (i ? (r() - 0.35) * R0 * 0.7 : R0 * 0.25), sin(a) * d); parts.push(g); } }
  const top = kind == 'bush' ? 1.6 : H + 3, hue = r();
  const loParts = kind == 'leaf' ? parts.filter((g, i) => i < 4).map(g => { g.computeBoundingSphere(); const b = g.boundingSphere, q = new T.IcosahedronGeometry(b.radius * 0.92, 0); q.translate(b.center.x, b.center.y, b.center.z); return q; }) : null;
  const lcol = (c, col, ny) => { const k = (0.62 + 0.3 * sm(-0.6, 0.9, ny) + 0.16 * sm(top * 0.45, top, c.y)) * (0.93 + 0.14 * r()); col[0] = tint[0] * k * (0.95 + 0.1 * hue); col[1] = tint[1] * k; col[2] = tint[2] * k; };
  const leaf = facet(merge(parts.map(g => { g.deleteAttribute('uv'); return g.toNonIndexed(); })), lcol), lo = loParts ? facet(merge(loParts.map(g => { g.deleteAttribute('uv'); return g.toNonIndexed(); })), lcol) : leaf;
  if (kind == 'bush') return { leaf, rad: 0 };
  const tg = new T.CylinderGeometry(kind == 'pine' ? 0.1 : 0.2, kind == 'pine' ? 0.34 : 0.42, H + 0.6, 6, 3), tp = tg.attributes.position;
  for (let k = 0; k < tp.count; k++) { const y = tp.getY(k) / (H + 0.6) + 0.5, fl = 1 + 0.9 * (1 - y) ** 6, b = kind == 'pine' ? 0 : 0.25 * sin(y * 2.4 + seed); tp.setXYZ(k, tp.getX(k) * fl + b, tp.getY(k), tp.getZ(k) * fl + 0.6 * b * cos(seed)); }
  tg.translate(0, (H + 0.6) / 2 - 0.5, 0); const tparts = [tg];
  if (kind != 'pine') for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + r() * 2, len = 2 + r(), g = new T.CylinderGeometry(0.06, 0.15, len, 5, 1); g.translate(0, len / 2, 0); g.rotateZ(-0.8 - 0.3 * r()); g.rotateY(a); g.translate(0.2 * sin(2 + seed) , H * (0.62 + 0.1 * i), 0); tparts.push(g); }
  const trunk = facet(merge(tparts.map(g => { g.deleteAttribute('uv'); return g.toNonIndexed(); })), (c, col) => { const k = 0.8 + 0.3 * r(); col[0] = 0.2 * k; col[1] = 0.12 * k; col[2] = 0.07 * k; });
  return { leaf, lo, trunk, trunkLo: trunk, rad: 0.4, pine: kind == 'pine', sty: 1, lod: kind == 'leaf' };
}
// low-poly pine: drooping star-shaped skirts, each a ring of sharp tips with notches between them, overlapping down the stem
// lo: the far version, fewer and deeper skirts that overlap, so it stays a solid cone instead of discs on a stick
function pineSkirts(r, H, lo) {
  const pos = [], n = lo ? 6 : 8 + floor(r() * 4), base = H * 0.14, top = H * 1.02, lean = (r() - 0.5) * 0.25;
  for (let i = 0; i < n; i++) {
    const u = i / (n - 1), rad = lerp(H * 0.31, H * 0.07, Math.pow(u, 0.85)) * (0.9 + 0.2 * r()), yT = lerp(base, top - H * 0.08, u), droop = rad * (lo ? 0.95 : 0.55 + 0.25 * r()), k = lo ? 5 : 5 + floor(r() * 3), a0 = r() * TAU;
    const cx = lean * u * H * 0.06 + (r() - 0.5) * 0.15, cz = (r() - 0.5) * 0.15, apex = [cx, yT + (i == n - 1 ? H * 0.12 : rad * (lo ? 0.7 : 0.35)), cz], under = [cx, yT - droop * 0.55, cz], ring = [];
    for (let j = 0; j < 2 * k; j++) { const tip = j % 2 == 0, a = a0 + j / (2 * k) * TAU + (r() - 0.5) * 0.25, rr = rad * (tip ? 0.9 + 0.12 * r() : 0.76 + 0.08 * r()); ring.push([cx + cos(a) * rr, yT - (tip ? droop : droop * 0.45) + (r() - 0.5) * 0.15, cz + sin(a) * rr]); }
    for (let j = 0; j < ring.length; j++) { const p0 = ring[j], p1 = ring[(j + 1) % ring.length]; pos.push(...apex, ...p1, ...p0, ...under, ...p0, ...p1); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); return g;
}
export function lpPine(seed, tint) {
  const r = rng(seed * 23 + 7), H = 9 + r() * 6, hue = r();
  const r2 = rng(seed * 23 + 7); r2(); r2();
  const pc = (c, col, ny) => { const k = (0.6 + 0.3 * sm(-0.3, 0.8, ny) + 0.08 * sm(H * 0.4, H, c.y)) * (0.96 + 0.08 * r()); col[0] = tint[0] * k * (0.92 + 0.16 * hue); col[1] = tint[1] * k; col[2] = tint[2] * k * (0.95 + 0.1 * hue); };
  const leaf = facet(pineSkirts(r, H), pc), lo = facet(pineSkirts(r2, H, true), pc);
  const tg = new T.CylinderGeometry(0.07, 0.32, H * 0.9, 5, 1); tg.translate(0, H * 0.45 - 0.4, 0);
  const trunk = facet(tg, (c, col) => { const k = 0.85 + 0.25 * r(); col[0] = 0.19 * k; col[1] = 0.12 * k; col[2] = 0.08 * k; });
  return { leaf, lo, trunk, trunkLo: trunk, rad: 0.35, pine: true, sty: 1, lod: 1 };
}
// low-poly rock: the hull of a few scattered points, so it is made of a handful of large flat faces; tops catch moss
export function lpRock(seed, flat = 0.6) {
  const r = rng(seed * 31 + 3), pts = [], n = 9 + floor(r() * 6), sx = 0.8 + 0.5 * r(), sz = 0.7 + 0.5 * r();
  for (let i = 0; i < n; i++) { const a = r() * TAU, z = r() * 2 - 1, s = Math.sqrt(1 - z * z), q = 0.75 + 0.35 * r(); pts.push(new T.Vector3(cos(a) * s * q * sx, max(-0.3, z * q * flat), sin(a) * s * q * sz)); }
  const g = new ConvexGeometry(pts), tone = r();
  return facet(g, (c, col, ny) => { const k = (0.55 + 0.4 * sm(-0.4, 0.7, ny)) * (0.9 + 0.2 * r()), moss = sm(0.6, 0.85, ny); col[0] = lerp(0.42 + 0.06 * tone, 0.2, moss) * k; col[1] = lerp(0.4 + 0.03 * tone, 0.36, moss) * k; col[2] = lerp(0.37, 0.1, moss) * k; });
}
export function styRock(seed) { const r = rng(seed * 5 + 2), g = new T.IcosahedronGeometry(1, 1), p = g.attributes.position;
  for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), q = 0.8 + 0.4 * noise(x * 1.3 + seed, y * 1.3, z * 1.3) + 0.25 * noise(x * 3 + seed, y * 3, z * 3); p.setXYZ(k, x * q * 1.15, max(-0.35, y * q * 0.7), z * q); }
  return facet(g, (c, col, ny) => { const k = (0.5 + 0.34 * sm(-0.5, 0.9, ny)) * (0.92 + 0.16 * r()), moss = sm(0.55, 0.9, ny) * (r() < 0.6 ? 1 : 0); col[0] = lerp(0.3, 0.14, moss) * k; col[1] = lerp(0.32, 0.3, moss) * k; col[2] = lerp(0.36, 0.08, moss) * k; }); }

// painted trees, after the recipe in raea-films/swamp-side-mayor (Apache-2.0): the crown is a smooth union of ellipsoids; leaf cards lie on
// its surface and take their normals from it, so the canopy shades as one soft volume while the cards' cut-outs make the silhouette leafy;
// a core of shrunken ellipsoids keeps the sky from showing through
export function clumpTex() { const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), r = rng(404);
  for (let i = 0; i < 150; i++) { const a = r() * TAU, d = Math.sqrt(r()) * n * 0.4, px = n / 2 + cos(a) * d, py = n / 2 + sin(a) * d, L = n * (0.085 + 0.05 * r()), g = floor(205 + 50 * r() - 40 * (1 - d / (n * 0.4)));
    x.save(); x.translate(px, py); x.rotate(a + (r() - 0.5) * 1.6); x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); x.moveTo(0, -L); x.quadraticCurveTo(L * 0.62, -L * 0.1, 0, L); x.quadraticCurveTo(-L * 0.62, -L * 0.1, 0, -L); x.fill(); x.restore(); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
class Hull { constructor(e, k) { this.e = e; this.k = k; }
  f(p) { let d = null; for (const [c, r] of this.e) { const qx = p.x - c.x, qy = p.y - c.y, qz = p.z - c.z, k0 = hypot(qx / r.x, qy / r.y, qz / r.z), k1 = max(hypot(qx / r.x ** 2, qy / r.y ** 2, qz / r.z ** 2), 1e-6), dd = k0 * (k0 - 1) / k1;
      if (d === null) d = dd; else { const h = max(this.k - abs(d - dd), 0) / this.k; d = min(d, dd) - h * h * this.k * 0.25; } } return d; }
  n(p, o = new T.Vector3()) { const e = 0.04, q = p.clone(), g = a => { q.copy(p); q[a] += e; const u = this.f(q); q[a] -= 2 * e; return u - this.f(q); }; o.set(g('x'), g('y'), g('z')); return o.lengthSq() > 1e-18 ? o.normalize() : o.set(0, 1, 0); }
  onto(p) { const n = new T.Vector3(); for (let i = 0; i < 8; i++) p.addScaledVector(this.n(p, n), -this.f(p)); return p; }
  sample(r) { const w = this.e.map(([, q]) => q.x * q.y + q.y * q.z + q.x * q.z), tot = w.reduce((a, b) => a + b, 0); let u = r() * tot, i = 0; while (i < w.length - 1 && u > w[i]) u -= w[i++];
    const [c, q] = this.e[i], z = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - z * z); return this.onto(new T.Vector3(c.x + s * cos(a) * q.x, c.y + z * q.y, c.z + s * sin(a) * q.z)); } }
const tube = (pts, r0, r1, seg) => { const cv = new T.CatmullRomCurve3(pts), tg = new T.TubeGeometry(cv, seg, 1, 6, false), p = tg.attributes.position, c = new T.Vector3();
  for (let i = 0; i <= seg; i++) { cv.getPointAt(i / seg, c); const rr = lerp(r0, r1, Math.pow(i / seg, 0.8)); for (let k = 0; k <= 6; k++) { const q = i * 7 + k; p.setXYZ(q, c.x + (p.getX(q) - c.x) * rr, c.y + (p.getY(q) - c.y) * rr, c.z + (p.getZ(q) - c.z) * rr); } }
  tg.computeVertexNormals(); return tg; };
export function hullTree(seed, H, W, n, tint, kind) {
  const r = rng(seed * 17 + 50), V = (x, y, z) => new T.Vector3(x, y, z), ells = [], pine = kind == 'pine', bush = kind == 'bush';
  const crown = V(0, H * (pine ? 0.5 : 0.68), 0);
  if (pine) { const nt = n; for (let i = 0; i < nt; i++) { const u = i / (nt - 1), rad = W * 0.5 * lerp(1, 0.2, Math.pow(u, 0.85)) * (0.8 + 0.35 * r()), y = H * lerp(0.2, 0.92, u), th = H * 0.72 / (nt - 1) * 0.6, nl = u > 0.75 ? 1 : 4, a0 = r() * TAU;
      for (let j = 0; j < nl; j++) { const a = a0 + j / nl * TAU + (r() - 0.5) * 0.9, o = nl > 1 ? rad * (0.34 + 0.2 * r()) : 0, q2 = nl > 1 ? rad * (0.56 + 0.16 * r()) : rad; ells.push([V(cos(a) * o, y - o * 0.45 + (r() - 0.5) * H * 0.02, sin(a) * o), V(q2, th, q2)]); } }
    ells.push([V(0, H * 0.97, 0), V(W * 0.05, H * 0.055, W * 0.05)]); }
  else { ells.push([crown, V(W * 0.5, H * 0.3, W * 0.5)]); for (let i = 0; i < n; i++) { const a = r() * TAU, rr = W * (0.15 + 0.23 * r()), q = W * (0.22 + 0.1 * r()); ells.push([V(crown.x + cos(a) * rr, crown.y + H * (-0.12 + 0.32 * r()), crown.z + sin(a) * rr), V(q, q * 0.8, q)]); } }
  const hull = new Hull(ells, W * (pine ? 0.07 : 0.18)), s0 = max(0.5, W * (pine ? 0.14 : 0.17)), area = ells.reduce((a, [, q]) => a + q.x * q.y + q.y * q.z + q.x * q.z, 0) * 4.2, N = floor(area / (s0 * s0) * 1.4);
  const pos = [], nor = [], uv = [], col = [], idx = [], nn = V(), f = V(), t1 = V(), t2 = V(), side = V(), up = V(), q = V(), hn = V();
  for (let i = 0; i < N; i++) { const p = hull.sample(r); hull.n(p, nn); const s = s0 * (0.8 + 0.45 * r()), depth = r() * s * 0.4;
    f.copy(nn).add(q.set(r() - 0.5, r() - 0.5, r() - 0.5).multiplyScalar(0.9)).normalize(); t1.set(f.y, -f.x, 0); if (t1.lengthSq() < 1e-4) t1.set(1, 0, 0); t1.normalize(); t2.crossVectors(f, t1);
    const roll = r() * TAU; side.copy(t1).multiplyScalar(cos(roll)).addScaledVector(t2, sin(roll)).multiplyScalar(s / 2); up.crossVectors(f, side).normalize().multiplyScalar(s / 2); p.addScaledVector(nn, -depth);
    const b = pos.length / 3, sh = 0.95 + 0.1 * r();
    for (const [a, c, u, v] of [[-1, 1, 0, 1], [1, 1, 1, 1], [1, -1, 1, 0], [-1, -1, 0, 0]]) { q.copy(p).addScaledVector(side, a).addScaledVector(up, c); hull.n(q, hn); pos.push(q.x, q.y, q.z); nor.push(hn.x, hn.y, hn.z); uv.push(u, v); col.push(tint[0] * sh, tint[1] * sh, tint[2] * sh); }
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3, b, b + 2, b + 1, b, b + 3, b + 2); }
  const leaf = new T.BufferGeometry(); leaf.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); leaf.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); leaf.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); leaf.setAttribute('color', new T.Float32BufferAttribute(col, 3)); leaf.setIndex(idx);
  const cores = ells.map(([c, e]) => { const g = new T.IcosahedronGeometry(1, 2), gp = g.attributes.position, gn = g.attributes.normal, cc = new Float32Array(gp.count * 3), sx = max(0.2, e.x - s0 * 0.5), sy = max(0.2, e.y - s0 * 0.5), sz = max(0.2, e.z - s0 * 0.5);
    for (let k = 0; k < gp.count; k++) { q.set(c.x + gp.getX(k) * sx, c.y + gp.getY(k) * sy, c.z + gp.getZ(k) * sz); gp.setXYZ(k, q.x, q.y, q.z); hull.n(q, hn); gn.setXYZ(k, hn.x, hn.y, hn.z); cc.set([tint[0] * 0.84, tint[1] * 0.84, tint[2] * 0.84], k * 3); }
    g.setAttribute('color', new T.BufferAttribute(cc, 3)); g.deleteAttribute('uv'); return g; });
  const core = merge(cores);
  if (bush) return { leaf, core, rad: 0, hull: 1 };
  const tp = [V(0, -0.3, 0), V(0.12 * sin(seed), H * 0.3, 0.1 * cos(seed)), V(crown.x, crown.y - H * 0.1, crown.z)], r0 = H * 0.036 + 0.1, parts = [tube(tp, r0, pine ? 0.05 : r0 * 0.5, 6)];
  if (pine) parts[0] = tube([V(0, -0.3, 0), V(0, H * 0.5, 0), V(0, H * 0.95, 0)], r0 * 0.8, 0.04, 6);
  else for (const [c] of ells.slice(1)) parts.push(tube([tp[2].clone().lerp(tp[1], 0.35), tp[2].clone().lerp(c, 0.5).add(V(0, H * 0.05, 0)), c.clone()], r0 * 0.36, 0.04, 4));
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + r(), l = r0 * (1.5 + 1.2 * r()); parts.push(tube([V(0, r0 * 1.2, 0), V(cos(a) * l * 0.5, r0 * 0.5, sin(a) * l * 0.5), V(cos(a) * l, -0.25, sin(a) * l)], r0 * 0.5, 0.05, 3)); }
  const trunk = merge(parts.map(g => { g.deleteAttribute('uv'); return g; })); { const p = trunk.attributes.position, c = new Float32Array(p.count * 3); for (let k = 0; k < p.count; k++) { const u = 0.5 + 0.5 * sin(p.getX(k) * 9 + p.getY(k) * 3) * sin(p.getZ(k) * 7 - p.getY(k) * 2), m = 1 - 0.35 * u; c.set(pine ? [0.15 * m, 0.1 * m, 0.075 * m] : [0.2 * m, 0.125 * m, 0.075 * m], k * 3); } trunk.setAttribute('color', new T.BufferAttribute(c, 3)); }
  return { leaf, core, lo: leaf, trunk, trunkLo: trunk, rad: max(0.3, r0), pine, hull: 1 };
}

// low-poly bamboo clump: jointed culms leaning out from the clump, a pale ring at every node, and sprays of narrow drooping
// blades on short twigs up the top half; flat-shaded, vertex-coloured, one geometry
// bamboo, after the concept art: tall straight culms with pale node rings, and the foliage as a few big layered fronds per culm, each a
// long feather with a saw-toothed edge that arches out and droops at the tip, so the canopy reads as soft layered sheets, not leaf litter
let BAMTEX = null;
// a leafy bamboo branch, as in the photographs: a thin twig with sprays of small, narrow, pointed leaves fanning out and down from it.
// Grey values only (the vertex colour tints it); the leaves behind are darker than those in front, so a card has depth of its own
export function bambooLeafTex() {
  if (BAMTEX) return BAMTEX; const w = 512, hh = 256, c = document.createElement('canvas'); c.width = w; c.height = hh; const x = c.getContext('2d'), r = rng(808);
  const leaf = (px, py, ang, len, wid, g) => { x.save(); x.translate(px, py); x.rotate(ang); x.beginPath(); x.moveTo(0, 0);
    x.bezierCurveTo(len * 0.22, -wid, len * 0.62, -wid * 0.75, len, 0); x.bezierCurveTo(len * 0.62, wid * 0.55, len * 0.22, wid * 0.8, 0, 0); x.closePath();
    const v = Math.round(255 * g); x.fillStyle = `rgb(${v},${v},${v})`; x.fill();
    x.strokeStyle = `rgba(${Math.round(v * 0.7)},${Math.round(v * 0.7)},${Math.round(v * 0.7)},.8)`; x.lineWidth = 1.3; x.beginPath(); x.moveTo(len * 0.04, 0); x.lineTo(len * 0.85, wid * 0.05); x.stroke(); x.restore(); };
  const tw = u => [u * w * 0.96, hh * (0.42 + 0.14 * u * u)]; // the twig droops a little towards its tip
  x.strokeStyle = 'rgb(120,120,110)'; x.lineWidth = 3; x.beginPath(); for (let i = 0; i <= 20; i++) { const [px, py] = tw(i / 20 * 0.9); i ? x.lineTo(px, py) : x.moveTo(px, py); } x.stroke();
  for (const layer of [0, 1, 2]) for (let k = 0; k < 11; k++) { const u = 0.06 + k * 0.085 + (r() - 0.5) * 0.04, [px, py] = tw(u), nl = 4 + floor(r() * 3), base = Math.atan2(hh * 0.28 * u, w), up = k % 2 ? -1 : 1;
    for (let q = 0; q < nl; q++) { const sp = up * ((q / max(1, nl - 1)) * 1.3 + 0.15) + (r() - 0.5) * 0.3 + 0.25, len = (0.2 + 0.08 * r()) * w * (1 - 0.3 * u), wid = len * (0.15 + 0.04 * r());
      leaf(px, py, base + sp, len, wid, [0.45 + 0.15 * r(), 0.66 + 0.16 * r(), 0.84 + 0.16 * r()][layer]); } }
  BAMTEX = new T.CanvasTexture(c); BAMTEX.colorSpace = T.SRGBColorSpace; BAMTEX.anisotropy = 8; return BAMTEX; }
// both faces of a frond take the same upward-leaning normal, so a plume seen from below is not a dark blade; the underside only turns
// a little warmer and glows where the sun shines through it
// (merged, world-space geometry such as the village clumps must not sway: the sway grows with the vertex height above the origin,
// which there is the height above the ring's axis, hundreds of metres, and flings the fronds off their culms)
const BAMMAT = {};
export function bambooLeafMat(still = false) {
  return BAMMAT[still] ??= patch(new T.MeshStandardMaterial({ map: bambooLeafTex(), alphaTest: 0.5, alphaToCoverage: true, vertexColors: true, side: T.DoubleSide, roughness: 0.85 }), { key: still ? 'bamleafS' : 'bamleaf', vert: still ? '' : SWAY('.0022', '2.'), light: TRANSLUCENT,
    diffuse: 'if (!gl_FrontFacing) diffuseColor.rgb *= vec3(.92, .97, .8); { vec2 dx_ = dFdx(vMapUv) * vec2(512., 256.), dy_ = dFdy(vMapUv) * vec2(512., 256.); diffuseColor.a *= 1. + .35 * max(0., .5 * log2(max(dot(dx_, dx_), dot(dy_, dy_)))); }', // the mip chain averages thin leaves into faint alpha: lift it with distance so the foliage does not thin out
    frag: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif'); } }); }
export function lpBamboo(seed, n = 9, lo = false) {
  const r = rng(seed * 37 + 11), parts = [], V = new T.Vector3(), up = new T.Vector3(0, 1, 0), fr = { pos: [], nor: [], uv: [], col: [], idx: [] };
  const tint = (g, c) => { g = g.index ? g.toNonIndexed() : g; if (g.attributes.uv) g.deleteAttribute('uv'); const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set(c, i); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
  const nc = n + 2; // the far version draws the very same culms and fronds (every random draw is made in both), only coarser, so the switch does not pop
  for (let k = 0; k < nc; k++) {
    const a = r() * TAU, d = Math.sqrt(r()) * 1.3, h = 9 + r() * 5, lean = 0.1 + 0.22 * r() * sm(0.1, 1.0, d), la = a + (r() - 0.5) * 0.6, rad = 0.08 + 0.04 * r(), g0 = 0.9 + 0.2 * r(); // outer culms arch out further: a fountain
    const at = y => { const q = (y / h) ** 2.2, yy = y - lean * 0.9 * h * (y / h) ** 5; return V.set(cos(a) * d + cos(la) * lean * h * q, yy, sin(a) * d + sin(la) * lean * h * q).clone(); }; // the culm arches out and its tip bows over under the weight of leaves
    const sr = r(), seg = lo ? h / 2 : 1.15 + 0.25 * sr; let y = 0;
    while (y < h - 1e-3) { const y1 = min(h, y + seg), p0 = at(y), p1 = at(y1), c = new T.CylinderGeometry(rad * (1 - 0.35 * y1 / h), rad * (1 - 0.35 * y / h), p1.distanceTo(p0), lo ? 4 : 6, 1, true);
      c.applyQuaternion(new T.Quaternion().setFromUnitVectors(up, p1.clone().sub(p0).normalize())); c.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2);
      { const k0 = (0.45 + 0.55 * sm(0, h * 0.85, y)) * (0.75 + 0.25 * min(1, d / 1.2)); parts.push(tint(c, [0.33 * g0 * k0, 0.46 * g0 * k0, 0.24 * g0 * k0])); }
      if (!lo && y1 < h - 0.5) { const nr = rad * 1.18 * (1 - 0.35 * y1 / h), nd = new T.CylinderGeometry(nr, nr, 0.09, 6, 1, true); nd.translate(p1.x, p1.y, p1.z); { const k0 = 0.5 + 0.5 * sm(0, h * 0.85, y1); parts.push(tint(nd, [0.45 * g0 * k0, 0.55 * g0 * k0, 0.34 * g0 * k0])); } }
      y = y1; }
    // foliage, after photographs of clumping bamboo along the Li River: the upper half of every culm carries leafy branches at its nodes,
    // short and lifted near the tip, longer and hanging lower down, so each culm is a long drooping plume of small leaves and the clump
    // a fountain. Each branch is a pair of crossed leaf cards; their normals are taken from the clump's rounded mass, not the cards,
    // so the clump shades as one soft volume (lit top, darker inside and beneath) instead of as a scatter of planes
    const NB = 16;
    for (let b = 0; b <= NB; b++) { const tip = b == NB, u = tip ? 1 : lerp(0.44, 0.95, b / (NB - 1)) + (r() - 0.5) * 0.03, side = b % 2 ? 1 : -1, ba = tip ? la : la + side * (0.5 + 1.1 * r()), bp = r(), bl = r(), lv = 0.88 + 0.24 * r();
      const base = at(h * min(u, 1)), L = (tip ? 2 : lerp(2.6, 1.3, (u - 0.44) / 0.51)) * (0.85 + 0.3 * bl), Wd = L * 0.8, dp = tip ? 0.7 : lerp(0.65, 0.1, (u - 0.44) / 0.51) + (bp - 0.5) * 0.3;
      const out = new T.Vector3(cos(ba), 0, sin(ba)), dir = out.clone().multiplyScalar(cos(dp)).add(new T.Vector3(0, -sin(dp), 0)), sideV = new T.Vector3(-out.z, 0, out.x), upV = new T.Vector3().crossVectors(sideV, dir).normalize();
      for (const [ax, keep] of [[upV, true], [sideV, !lo]]) { if (!keep) continue; const NS = lo ? 1 : 2, b0 = fr.pos.length / 3;
        for (let s2 = 0; s2 <= NS; s2++) { const t = s2 / NS;
          for (const e of [-1, 1]) { const p = base.clone().addScaledVector(dir, L * t).addScaledVector(ax, e * Wd * 0.5 * (0.35 + 0.65 * t)).add(new T.Vector3(0, -0.35 * L * t * t, 0));
            fr.pos.push(p.x, p.y, p.z); fr.uv.push(t, (e + 1) / 2);
            const hx = p.x, hz = p.z, rr_ = hypot(hx, hz), nn = new T.Vector3(hx, 0, hz).multiplyScalar(1 / max(rr_, 1e-3)).multiplyScalar(min(1, rr_ / 2.2)).add(new T.Vector3(0, 1.1 - 0.6 * (1 - sm(h * 0.4, h, p.y)), 0)).normalize(); fr.nor.push(nn.x, nn.y, nn.z);
            const kk = lv * (0.48 + 0.52 * sm(h * 0.4, h * 1.05, p.y)) * (0.6 + 0.4 * min(1, rr_ / 2.6)) * (0.82 + 0.18 * t); /* sunlit crown and outer plumes, shadowed inside and beneath, as in the photographs */ fr.col.push(0.26 * kk, 0.5 * kk, 0.15 * kk); }
          if (s2 < NS) { const a0 = b0 + s2 * 2; fr.idx.push(a0, a0 + 2, a0 + 1, a0 + 1, a0 + 2, a0 + 3); } } } }
  }
  const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(fr.pos, 3)); lg.setAttribute('normal', new T.Float32BufferAttribute(fr.nor, 3)); lg.setAttribute('uv', new T.Float32BufferAttribute(fr.uv, 2)); lg.setAttribute('color', new T.Float32BufferAttribute(fr.col, 3)); lg.setIndex(fr.idx);
  const g = crease(merge(parts.map(q => { q.computeVertexNormals(); return q; })), 60); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); // a uv channel so it merges with the textured builder parts
  g.userData.leaves = lg.toNonIndexed(); return g;
}

// rounded models (the "soft" look): smooth-shaded, subdivided forms with painted vertex gradients instead of facets
const softBlob = (r, det, wob, seed) => { let g = new T.IcosahedronGeometry(1, det); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g);
  const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), q = 1 + wob * noise(x * 1.7 + seed, y * 1.7, z * 1.7) + wob * 0.4 * noise(x * 4 + seed, y * 4, z * 4); p.setXYZ(k, x * q * r, y * q * r, z * q * r); }
  return g; };
const paintV = (g, fn) => { const p = g.attributes.position, c = new Float32Array(p.count * 3), v = new T.Vector3(); for (let k = 0; k < p.count; k++) { v.fromBufferAttribute(p, k); c.set(fn(v), k * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); return g; };
const done = g => { g.computeVertexNormals(); return g.toNonIndexed(); };
export function softTree(seed, tint, lo = false) {
  const r = rng(seed * 41 + 3), H = 4.6 + r() * 2.2, W = 2.3 + r() * 0.9, n = lo ? 4 : 6 + floor(r() * 3), lobes = [], cy = H + W * 0.35;
  lobes.push([0, cy, 0, W]); for (let i = 1; i < n; i++) { const a = i / n * TAU * 1.7 + r(), d = W * (0.45 + 0.3 * r()); lobes.push([cos(a) * d, cy + W * (r() - 0.45) * 0.7, sin(a) * d, W * (0.55 + 0.25 * r())]); }
  const top = cy + W, hue = 0.94 + 0.12 * r();
  const leaf = merge(lobes.map(([x, y, z, rad], i) => { const g = softBlob(rad, lo ? 1 : 2, 0.12, seed + i); g.scale(1, 0.86, 1); g.translate(x, y, z);
    return done(paintV(g, v => { const k = (0.55 + 0.5 * sm(cy - W, top, v.y)) * (0.95 + 0.1 * noise(v.x * 0.6 + seed, v.y * 0.6, v.z * 0.6)); return [tint[0] * k * hue, tint[1] * k, tint[2] * k]; })); }));
  const parts = []; { let t = new T.CylinderGeometry(0.16, 0.3, cy, lo ? 5 : 8, 4); t.deleteAttribute('uv'); t.translate(0, cy / 2 - 0.3, 0); const p = t.attributes.position; for (let k = 0; k < p.count; k++) { const y = p.getY(k) / cy; p.setX(k, p.getX(k) * (1 + 0.6 * (1 - y) ** 6) + 0.18 * sin(y * 2.5 + seed)); p.setZ(k, p.getZ(k) * (1 + 0.6 * (1 - y) ** 6)); } parts.push(t);
    if (!lo) for (let i = 0; i < 3; i++) { const a = i / 3 * TAU + r(), L = W * 0.8, b = new T.CylinderGeometry(0.05, 0.11, L, 6, 1); b.deleteAttribute('uv'); b.translate(0, L / 2, 0); b.rotateZ(-0.9); b.rotateY(a); b.translate(0, cy - W * 0.55, 0); parts.push(b); } }
  const trunk = merge(parts.map(g => done(paintV(g, v => { const k = 0.8 + 0.25 * sm(0, cy, v.y); return [0.24 * k, 0.15 * k, 0.09 * k]; }))));
  return { leaf, trunk, trunkLo: trunk, rad: 0.35, pine: false, sty: 1 };
}
export function softPine(seed, tint, lo = false) {
  const r = rng(seed * 43 + 9), H = 9 + r() * 6, n = lo ? 4 : 6 + floor(r() * 3), seg = lo ? 8 : 14, tiers = [], hue = 0.94 + 0.12 * r();
  for (let i = 0; i < n; i++) { const u = i / (n - 1), rad = H * 0.3 * Math.pow(0.2 + 0.8 * (1 - Math.pow(u, 2.2)), 0.85) * (0.92 + 0.16 * r()), /* an ogive, not a straight cone: the crown rounds off towards the top */ y0 = lerp(H * 0.18, H * 0.86, u), h = lerp(H * 0.34, H * 0.22, u) * (i == n - 1 ? 1.4 : 1);
    const top_ = i == n - 1, prof = (top_ ? [[0.08, -h * 0.05], [rad * 0.7, -h * 0.02], [rad, h * 0.08], [rad * 0.92, h * 0.28], [rad * 0.68, h * 0.55], [rad * 0.4, h * 0.8], [rad * 0.16, h * 0.95], [0.02, h]] : [[0.08, -h * 0.05], [rad * 0.7, -h * 0.02], [rad, h * 0.06], [rad * 0.93, h * 0.22], [rad * 0.7, h * 0.48], [rad * 0.38, h * 0.76], [rad * 0.12, h * 0.94], [0.02, h]]).map(([x, y]) => new T.Vector2(x, y)); // convex tiers with a blunt, rounded tip: a soft cone, not a spike
    let g = new T.LatheGeometry(prof, seg); g.deleteAttribute('uv'); g.deleteAttribute('normal'); g = mergeVertices(g, 1e-3); const p = g.attributes.position, ph = r() * TAU;
    for (let k = 0; k < p.count; k++) { const x = p.getX(k), y = p.getY(k), z = p.getZ(k), a = Math.atan2(z, x), rr = hypot(x, z), w = 1 + 0.12 * sin(a * 5 + ph) * sm(0, rad, rr) + 0.05 * noise(x + seed, y, z); p.setXYZ(k, x * w, y - 0.12 * h * sm(rad * 0.6, rad, rr) * (0.5 + 0.5 * sin(a * 5 + ph)), z * w); }
    g.translate((r() - 0.5) * 0.2, y0, (r() - 0.5) * 0.2);
    tiers.push(done(paintV(g, v => { const k = (0.6 + 0.35 * sm(y0 - h * 0.05, y0 + h, v.y) + 0.12 * sm(H * 0.3, H, v.y)) * (0.96 + 0.08 * noise(v.x + seed, v.y, v.z)); return [tint[0] * k * hue, tint[1] * k, tint[2] * k * hue]; }))); }
  const tg = new T.CylinderGeometry(0.07, 0.3, H * 0.9, lo ? 5 : 7, 2); tg.deleteAttribute('uv'); tg.translate(0, H * 0.45 - 0.4, 0);
  const trunk = done(paintV(tg, v => [0.18, 0.12, 0.08]));
  return { leaf: merge(tiers), trunk, trunkLo: trunk, rad: 0.35, pine: true, sty: 1 };
}
export function softRock(seed) { const r = rng(seed * 53 + 1), g = softBlob(1, 2, 0.28, seed * 3.1); g.scale(1.1 + 0.4 * r(), 0.62 + 0.2 * r(), 0.9 + 0.3 * r());
  const p = g.attributes.position; for (let k = 0; k < p.count; k++) if (p.getY(k) < -0.25) p.setY(k, -0.25 + (p.getY(k) + 0.25) * 0.2);
  return done(paintV(g, v => { const up = sm(0.1, 0.55, v.y), k = 0.85 + 0.25 * noise(v.x * 2 + seed, v.y * 2, v.z * 2); return [lerp(0.46, 0.22, up) * k, lerp(0.44, 0.38, up) * k, lerp(0.4, 0.14, up) * k]; })); }

// branching trees: a bent, leaning trunk forks into limbs, the limbs fork again, and the foliage hangs at the ends of the limbs in
// separate soft masses with sky and branches showing between them. One generator, many forms; every random draw is made the same
// way for the near and the far version, so both grow the same tree
const FORMS = {
  //          trunk len, lean, bend | forks per level, spread (rad from the parent's line), length ratio | clump radius, flatness, levels
  camphor: { tl: [2.6, 3.4], lean: 0.12, bend: 0.12, forks: [3, 2], ang: [0.75, 0.55], lk: [1.05, 0.6], up: 0.12, cr: [2.0, 2.6], fl: 0.64, lv: 2, tr: 0.55, sub: 3 },
  round:   { tl: [2.2, 3.0], lean: 0.1, bend: 0.14, forks: [3, 2], ang: [0.5, 0.5], lk: [0.95, 0.6], up: 0.25, cr: [1.7, 2.2], fl: 0.78, lv: 2, tr: 0.45, sub: 2 },
  multi:   { tl: [1.0, 1.5], lean: 0.08, bend: 0.14, forks: [3, 2, 2], ang: [0.38, 0.55, 0.5], lk: [7.5, 0.38, 0.55], up: 0.2, cr: [1.5, 1.9], fl: 0.72, lv: 3, tr: 0.5, sub: 2, stem: 0.6 },
  column:  { tl: [9, 12], lean: 0.05, bend: 0.08, side: 7, ang: [1.0], lk: [0.15], up: 0.45, cr: [1.2, 1.5], fl: 0.9, lv: 1, tr: 0.36, sub: 2 },
  young:   { tl: [2.0, 2.6], lean: 0.1, bend: 0.1, forks: [3, 2], ang: [0.6, 0.55], lk: [0.85, 0.65], up: 0.25, cr: [1.0, 1.3], fl: 0.8, lv: 2, tr: 0.22, sub: 2 },
  lean:    { tl: [3.4, 4.4], lean: 0.55, bend: 0.24, forks: [2, 3], ang: [0.6, 0.6], lk: [0.75, 0.55], up: 0.3, cr: [1.5, 2.0], fl: 0.62, lv: 2, tr: 0.45, sub: 3 },
  old:     { tl: [3.0, 3.6], lean: 0.1, bend: 0.28, forks: [4, 2], ang: [0.85, 0.6], lk: [1.2, 0.65], up: 0.1, cr: [2.2, 2.9], fl: 0.62, lv: 2, tr: 0.8, sub: 3, roots: 1 },
  maple:   { tl: [1.6, 2.4], lean: 0.42, bend: 0.22, forks: [3, 2], ang: [0.8, 0.7], lk: [1.4, 0.55], up: 0.05, cr: [1.35, 1.8], fl: 0.52, lv: 2, tr: 0.38, sub: 3, pads: 1 },
  bush:    { tl: [0.15, 0.25], lean: 0.15, bend: 0.1, forks: [4], ang: [1.15], lk: [4.2], up: 0.15, cr: [0.6, 0.85], fl: 0.72, lv: 1, tr: 0.06, sub: 2 },
  cloud:   { tl: [7, 9.5], lean: 0.2, bend: 0.55, side: 5, ang: [1.3], lk: [0.36], up: 0.06, cr: [1.6, 2.2], fl: 0.42, lv: 1, tr: 0.42, sub: 3, pads: 1, top: 1 },
};
function btube(pts, r0, r1, sides, flare = 0) {
  const n = pts.length, pos = [], idx = [], N = new T.Vector3(), B = new T.Vector3(), tg = new T.Vector3(), q = new T.Vector3();
  let nrm = null;
  for (let i = 0; i < n; i++) {
    tg.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
    if (!nrm) { nrm = Math.abs(tg.y) < 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0); nrm.sub(q.copy(tg).multiplyScalar(nrm.dot(tg))).normalize(); }
    else { nrm.sub(q.copy(tg).multiplyScalar(nrm.dot(tg))).normalize(); } // carried along the curve, so the tube does not twist
    B.crossVectors(tg, nrm); const u = i / (n - 1), rr = lerp(r0, r1, u) * (1 + flare * Math.exp(-Math.max(0, pts[i].y) * 2.2)); // the root collar swells where the trunk meets the ground
    for (let s = 0; s < sides; s++) { const a = s / sides * TAU; N.copy(nrm).multiplyScalar(cos(a)).addScaledVector(B, sin(a)); pos.push(pts[i].x + N.x * rr, pts[i].y + N.y * rr, pts[i].z + N.z * rr); }
    if (i < n - 1) for (let s = 0; s < sides; s++) { const a = i * sides + s, b = i * sides + (s + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides); }
  }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
// a cluster of small rounded-oval leaves for the crown cards: grey values (the vertex colour tints it), the leaves behind darker, an
// irregular lobed outline
let LCTEX = null, LCMAT = null;
export function leafCardTex() {
  if (LCTEX) return LCTEX; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), r = rng(515);
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 34; i++) { const a = r() * TAU, d = Math.sqrt(r()) * n * (0.33 - 0.03 * layer), px = n / 2 + cos(a) * d * 1.05, py = n / 2 + sin(a) * d * 0.95, L = n * (0.085 + 0.035 * r()), g = floor([196, 216, 236][layer] + 18 * r());
    x.save(); x.translate(px, py); x.rotate(PI + 0.5 * cos(a) + (r() - 0.5) * 1.3); /* leaves hang the same general way, as on a twig, not in a rosette */ x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); x.moveTo(0, -L); x.bezierCurveTo(L * 0.62, -L * 0.55, L * 0.55, L * 0.6, 0, L); x.bezierCurveTo(-L * 0.55, L * 0.6, -L * 0.62, -L * 0.55, 0, -L); x.fill();
    x.strokeStyle = `rgba(${floor(g * 0.8)},${floor(g * 0.8)},${floor(g * 0.8)},.4)`; x.lineWidth = 1; x.beginPath(); x.moveTo(0, -L * 0.8); x.lineTo(0, L * 0.8); x.stroke(); x.restore(); }
  LCTEX = new T.CanvasTexture(c); LCTEX.colorSpace = T.SRGBColorSpace; LCTEX.anisotropy = 4; return LCTEX; }
export function leafCardMat() {
  return LCMAT ??= patch(new T.MeshStandardMaterial({ map: leafCardTex(), alphaTest: 0.5, alphaToCoverage: true, vertexColors: true, side: T.DoubleSide, roughness: 0.9 }), { key: 'lcard', vert: SWAY('.0011'), light: TRANSLUCENT,
    frag: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif'); } }); } // both faces keep the normal of the mass
export function branchTree(seed, form, tint, lo = false, hue = [1, 1, 1]) {
  const F = FORMS[form], r = rng(seed * 61 + 17), up = new T.Vector3(0, 1, 0), bark = [], clumps = [];
  const side = lo ? 5 : 8, rnd = (a, b) => a + (b - a) * r();
  const perp = d => { const a = Math.abs(d.y) < 0.9 ? up : new T.Vector3(1, 0, 0); return new T.Vector3().crossVectors(d, a).normalize(); };
  // a limb: a polyline that bends a little at every step and tends up (or, for the cloud pine's limbs, out level)
  const limb = (p, dir, len, r0, r1, flare = 0) => { const n = Math.max(lo ? 3 : 5, Math.ceil(len / (lo ? 1.4 : 0.5))), pts = [p.clone()], d = dir.clone(), ax = perp(d).applyAxisAngle(d, r() * TAU), bendK = F.bend * (0.6 + 0.8 * r());
    for (let i = 1; i <= n; i++) { d.applyAxisAngle(ax, bendK / n * 2.2 * (r() < 0.5 ? 1 : 0.6)); d.y += F.up / n; d.normalize(); const q0 = pts[pts.length - 1], sub = flare && i <= 2 && !lo ? 3 : 1; for (let k = 1; k <= sub; k++) pts.push(q0.clone().addScaledVector(d, len / n * k / sub)); }
    const nn = pts.length - 1;
    bark.push([btube(pts, r0, r1, side, flare), r0]); return { end: pts[nn], dir: d, pts }; };
  const clump = (c, rad) => { clumps.push([c.clone(), rad, r(), r(), r(), r(), r()]); };
  // the trunk
  const tl = rnd(...F.tl), la = r() * TAU, lean = F.lean * (0.6 + 0.6 * r()), d0 = new T.Vector3(sin(lean) * cos(la), cos(lean), sin(lean) * sin(la)).normalize(), R0 = F.tr * (0.85 + 0.3 * r());
  const trunk = limb(new T.Vector3(0, -0.4, 0), d0, tl + 0.4, R0, R0 * (F.side ? 0.25 : 0.68), F.roots ? 1.1 : form == 'young' ? 0.35 : 0.75);
  // surface roots: a few run out from the collar and dive into the soil, so the tree grips the ground instead of standing in it like a post
  { const nr = form == 'bush' ? 0 : form == 'young' ? 3 : F.roots ? 6 : 3 + floor(r() * 3), a0 = r() * TAU; for (let k = 0; k < nr; k++) { const a = a0 + k / nr * TAU + (r() - 0.5) * 0.7, L = R0 * (F.roots ? 4.2 : form == 'young' ? 3.4 : 3.4) * (0.75 + 0.5 * r()), h0 = R0 * (F.roots ? 1.1 : 0.8), c = cos(a), sn = sin(a), bend = (r() - 0.5) * 0.9; if (lo) continue;
    const rt = (u, y) => { const aa = a + bend * u; return new T.Vector3(cos(aa) * L * u, y, sin(aa) * L * u); }; bark.push([btube([new T.Vector3(c * R0 * 0.55, h0, sn * R0 * 0.55), rt(0.3, h0 * 0.4), rt(0.6, 0.06), rt(1, -0.25)], R0 * (form == 'young' ? 0.75 : 0.5), R0 * (form == 'young' ? 0.2 : 0.1), 5), 0]); } } /* each root sweeps sideways as it runs out and sinks */
  if (F.side) { // a leader with side limbs along it (tall narrow trees, cloud pines)
    const n = F.side; for (let k = 0; k < n; k++) { const u = lerp(0.35, 0.92, k / (n - 1)), pi = Math.min(trunk.pts.length - 1, Math.round(u * (trunk.pts.length - 1))), p = trunk.pts[pi], a = k * 2.4 + r() * 0.8;
      const dir = d0.clone().applyAxisAngle(perp(d0).applyAxisAngle(d0, a), F.ang[0] * (0.8 + 0.3 * r())), L = tl * F.lk[0] * (1.15 - 0.6 * u) * (0.8 + 0.4 * r());
      const b = limb(p, dir, L, R0 * (1 - u) * 0.55 + 0.04, 0.04); clump(b.end, rnd(...F.cr) * (1.1 - 0.35 * u)); }
    clump(trunk.end, rnd(...F.cr) * (F.top ? 0.9 : 0.8)); }
  else { // repeated forking
    const grow = (p, dir, len, rr, lv) => { if (lv >= F.lv) { clump(p, rnd(...F.cr)); return; }
      const nf = F.forks[lv] + (r() < 0.3 ? 1 : 0) - (r() < 0.2 ? 1 : 0), a0 = r() * TAU, ax0 = perp(dir);
      for (let k = 0; k < max(1, nf); k++) { const az = a0 + k / max(1, nf) * TAU + (r() - 0.5) * 0.8, ax = ax0.clone().applyAxisAngle(dir, az), nd = dir.clone().applyAxisAngle(ax, F.ang[lv] * (0.75 + 0.5 * r()));
        if (form == 'multi' && lv == 0) nd.y = Math.max(nd.y, 0.8); nd.normalize();
        const L = len * F.lk[lv] * (0.75 + 0.5 * r()), b = limb(p, nd, L, rr, rr * 0.62);
        if (F.pads && lv == F.lv - 1) { const mid = b.pts[Math.floor(b.pts.length / 2)]; clump(mid.clone().add(new T.Vector3(0, 0.25, 0)), rnd(...F.cr) * 0.75); } // layered pads along the outer limbs
        grow(b.end, b.dir, L, rr * 0.64, lv + 1); } };
    grow(trunk.end, trunk.dir, form == 'multi' ? 0.55 : tl, R0 * (F.stem || 0.66), 0); }
  // foliage masses: a main soft blob and a few smaller ones bulging from it; flattened into pads for maples and cloud pines;
  // lit on top, shaded underneath, each mass a slightly different green so the crown reads as separate clumps
  let top = 0; for (const [c, rad] of clumps) top = Math.max(top, c.y + rad);
  // near: each mass is a darker soft core wrapped in a shell of leaf-cluster cards standing a little proud of it, so the outline is
  // leafy rather than a smooth balloon; the cards take the normals of the mass, so the crown still shades as one soft volume.
  // Far: the plain soft masses (the cards would only shimmer, and cost triangles)
  const leafP = [], cd = { pos: [], nor: [], uv: [], col: [], idx: [] }, rc = rng(seed * 97 + 5), P_ = new T.Vector3(), N_ = new T.Vector3(), S_ = new T.Vector3(), U_ = new T.Vector3(), Q_ = new T.Vector3();
  clumps.forEach(([c, rad, a, b, e, f, g2], i) => { const fl = F.fl * (0.85 + 0.3 * a), hv = 0.9 + 0.2 * b;
    const blobs = [[0, 0, 0, 1], [(e - 0.5) * 0.4, 0.55, (f - 0.5) * 0.4, 0.62]]; for (let k = 0; k < F.sub; k++) { const az = e * TAU + k / F.sub * TAU, dr = 0.6 + 0.2 * f; blobs.push([cos(az) * dr, (g2 - 0.2) * 0.45, sin(az) * dr, 0.58 + 0.2 * ((k * 0.37 + f) % 1)]); } // a lumpy mass: a crown bulge on top and lobes round the rim
    const shade = (v, dk) => { const ly = (v.y - c.y) / (rad * fl), k = (0.5 + 0.55 * sm(-0.9, 0.9, ly)) * (0.82 + 0.22 * sm(0, top, v.y)) * hv * dk; return [tint[0] * k * hue[0], tint[1] * k * hue[1], tint[2] * k * hue[2]]; };
    blobs.forEach(([ox, oy, oz, s], j) => { if (lo && j > 1) return; if (j == 1 && F.pads) s *= 0.8;
      const cx = c.x + ox * rad, cy = c.y + oy * rad * fl + rad * fl * 0.25, cz = c.z + oz * rad, R_ = rad * s;
      if (lo) { const g = softBlob(R_ * (j == 0 ? 1.12 : 1), 1, 0.12, seed * 7 + i * 3 + j); g.scale(1, fl, 1); g.translate(cx, cy, cz); leafP.push(done(paintV(g, v => shade(v, 0.96 + 0.08 * noise(v.x * 0.7 + seed, v.y * 0.7, v.z * 0.7))))); return; }
      if (j < 2) { const g = softBlob(R_ * 0.66, 1, 0.1, seed * 7 + i * 3 + j); g.scale(1, fl, 1); g.translate(cx, cy, cz); leafP.push(done(paintV(g, v => shade(v, 0.52)))); } /* the cards hide the core's outline: a coarse one does */
      const sz = Math.max(0.6, R_ * 0.74), nC = Math.max(18, Math.round(4 * PI * R_ * R_ * (0.45 + 0.55 * fl) / (sz * sz) * (R_ < 1.2 ? 1.3 : 0.95))), ph0 = rc() * TAU;
      for (let q = 0; q < nC; q++) { const zz = Math.max(-1, Math.min(1, 1 - 2 * (q + 0.5) / nC + (rc() - 0.5) * 0.6 / nC)), az = ph0 + q * 2.39996 + (rc() - 0.5) * 0.5, sq = Math.sqrt(1 - zz * zz); /* spread evenly over the mass (a Fibonacci sphere, a little jittered), so no bald patch shows the core */ N_.set(sq * cos(az), zz, sq * sin(az)); // a point on the mass's ellipsoid, the card set a little proud of it
        P_.set(cx + N_.x * R_ * (0.84 + 0.14 * rc()), cy + N_.y * R_ * fl * (0.84 + 0.14 * rc()), cz + N_.z * R_ * (0.84 + 0.14 * rc()));
        const en = Q_.set((P_.x - cx) / (R_ * R_), (P_.y - cy) / (R_ * R_ * fl * fl), (P_.z - cz) / (R_ * R_)).normalize(); N_.copy(en).add(Q_.set(rc() - 0.5, rc() - 0.5, rc() - 0.5).multiplyScalar(0.55)).normalize();
        S_.set(N_.y, -N_.x, 0); if (S_.lengthSq() < 1e-4) S_.set(1, 0, 0); S_.normalize(); U_.crossVectors(N_, S_); const roll = rc() * TAU, ss = sz * (0.8 + 0.4 * rc()) / 2, cr = cos(roll) * ss, sr = sin(roll) * ss;
        const sx = [S_.x * cr + U_.x * sr, S_.y * cr + U_.y * sr, S_.z * cr + U_.z * sr], ux = [U_.x * cr - S_.x * sr, U_.y * cr - S_.y * sr, U_.z * cr - S_.z * sr], b0 = cd.pos.length / 3, dk = 0.92 + 0.16 * rc();
        for (const [aa, bb, u, v] of [[-1, 1, 0, 1], [1, 1, 1, 1], [1, -1, 1, 0], [-1, -1, 0, 0]]) { const px = P_.x + sx[0] * aa + ux[0] * bb, py = P_.y + sx[1] * aa + ux[1] * bb, pz = P_.z + sx[2] * aa + ux[2] * bb;
          Q_.set((px - cx) / (R_ * R_), (py - cy) / (R_ * R_ * fl * fl), (pz - cz) / (R_ * R_)).normalize(); cd.pos.push(px, py, pz); cd.nor.push(Q_.x, Q_.y, Q_.z); cd.uv.push(u, v); cd.col.push(...shade(V.set(px, py, pz), dk)); }
        cd.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); } }); });
  let cards = null; if (cd.idx.length) { cards = new T.BufferGeometry(); cards.setAttribute('position', new T.Float32BufferAttribute(cd.pos, 3)); cards.setAttribute('normal', new T.Float32BufferAttribute(cd.nor, 3)); cards.setAttribute('uv', new T.Float32BufferAttribute(cd.uv, 2)); cards.setAttribute('color', new T.Float32BufferAttribute(cd.col, 3)); cards.setIndex(cd.idx); }
  const trunkG = merge(bark.map(([g]) => done(paintV(g, v => { const k = 0.7 + 0.35 * sm(-0.4, 4, v.y); return [0.13 * k, 0.09 * k, 0.065 * k]; })))); // dark trunks and limbs, so the structure reads inside the crown
  return { leaf: merge(leafP), cards, trunk: trunkG, trunkLo: trunkG, rad: Math.max(0.25, R0 * 1.1), pine: form == 'cloud', sty: 1 };
}

// a boulder cut into a few big flat planes: points spread evenly over a squat ellipsoid (so no needle-sharp corner), the top a
// little flattened; warm grey stone, its upper faces lit, its sides a shade darker
export function facetRock(seed) {
  const r = rng(seed * 59 + 7), pts = [], n = 14 + floor(r() * 5), sx = 0.95 + 0.4 * r(), sy = 0.48 + 0.18 * r(), sz = 0.85 + 0.35 * r(), ph = r() * TAU;
  for (let i = 0; i < n; i++) { const z = 1 - 2 * (i + 0.5) / n, a = ph + i * 2.39996, s = Math.sqrt(1 - z * z), q = 0.88 + 0.2 * r(); pts.push(new T.Vector3(cos(a) * s * q * sx, Math.min(0.85, max(-0.4, z)) * q * sy, sin(a) * s * q * sz)); }
  const tone = r(); return facet(new ConvexGeometry(pts), (c, col, ny) => { const k = (0.66 + 0.34 * sm(-0.4, 0.85, ny)) * (0.9 + 0.2 * r()); col[0] = (0.25 + 0.03 * tone) * k; col[1] = (0.235 + 0.02 * tone) * k; col[2] = (0.215 - 0.01 * tone) * k; });
}
// bracken: a low clump of arching fronds; each frond is a curved strip carrying a pinnate frond texture
let FERNTEX = null, FERNMAT = null;
export function fernTex() {
  if (FERNTEX) return FERNTEX; const w = 256, h = 128, c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d');
  // broad, overlapping pinnae along a midrib (a frond seen from above), so the card is mostly leaf and holds up when mipmapped
  for (let i = 0; i < 16; i++) { const u = (i + 0.5) / 16, px = u * w * 0.95, L = h * 0.5 * Math.pow(Math.sin(Math.PI * Math.min(1, u * 1.04)), 0.6) * (1 - 0.25 * u), wd = w / 16 * 0.85, g = 205 + 30 * (i % 2);
    for (const sgn of [-1, 1]) { x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); x.moveTo(px - wd * 0.5, h / 2); x.quadraticCurveTo(px - wd * 0.6, h / 2 + sgn * L * 0.6, px + wd * 0.35, h / 2 + sgn * L); x.quadraticCurveTo(px + wd * 1.0, h / 2 + sgn * L * 0.45, px + wd * 0.6, h / 2); x.closePath(); x.fill(); } }
  x.strokeStyle = 'rgb(165,165,160)'; x.lineWidth = 3; x.beginPath(); x.moveTo(0, h / 2); x.lineTo(w * 0.97, h / 2); x.stroke();
  // transparent texels take the leaf's grey, not black, so mipmapped edges do not darken
  { const d = x.getImageData(0, 0, w, h), a = d.data; for (let k = 0; k < a.length; k += 4) if (a[k + 3] < 250) { const f = a[k + 3] / 255; a[k] = a[k] * f + 210 * (1 - f); a[k + 1] = a[k + 1] * f + 210 * (1 - f); a[k + 2] = a[k + 2] * f + 205 * (1 - f); } x.putImageData(d, 0, 0); }
  FERNTEX = new T.CanvasTexture(c); FERNTEX.colorSpace = T.SRGBColorSpace; FERNTEX.anisotropy = 8; FERNTEX.premultiplyAlpha = false; return FERNTEX; }
export function fernMat() { return FERNMAT ??= patch(new T.MeshStandardMaterial({ map: fernTex(), alphaTest: 0.3, alphaToCoverage: true, vertexColors: true, side: T.DoubleSide, roughness: 0.9 }), { key: 'fern', vert: SWAY('.05'),
    diffuse: '{ vec2 dx_ = dFdx(vMapUv) * vec2(256., 128.), dy_ = dFdy(vMapUv) * vec2(256., 128.); diffuseColor.a *= 1. + .4 * max(0., .5 * log2(max(dot(dx_, dx_), dot(dy_, dy_)))); }', // keep the fronds solid far off
    frag: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif'); } }); }
export function fernClump(seed, tint) {
  const r = rng(seed * 71 + 3), pos = [], nor = [], uv = [], col = [], idx = [], n = 7 + floor(r() * 3), NS = 5;
  for (let f = 0; f < n; f++) { const a = f / n * TAU + (r() - 0.5) * 0.5, L = 1.0 + 0.45 * r(), W = 0.55 + 0.2 * r(), up = 0.5 + 0.25 * r(), b0 = pos.length / 3, dx = cos(a), dz = sin(a), kk = 0.8 + 0.35 * r();
    for (let s2 = 0; s2 <= NS; s2++) { const t = s2 / NS, hx = L * t * (0.75 + 0.25 * t), hy = up * L * (0.85 * Math.sin(t * Math.PI * 0.72) + 0.15 * t) + 0.05, ww = W * 0.5 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.1))); /* each frond rises and arches over, its tip held well clear of the ground */
      for (const e of [-1, 1]) { pos.push(dx * hx - dz * ww * e, hy, dz * hx + dx * ww * e); nor.push(dx * 0.35, 1, dz * 0.35); uv.push(t, (e + 1) / 2); const k = kk * (0.6 + 0.45 * t); col.push(tint[0] * k, tint[1] * k, tint[2] * k); }
      if (s2 < NS) { const q = b0 + s2 * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  { const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) { V.set(nn.getX(i), nn.getY(i), nn.getZ(i)).normalize(); nn.setXYZ(i, V.x, V.y, V.z); } } return g; }
