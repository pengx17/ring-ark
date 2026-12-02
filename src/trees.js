import * as T from 'three';
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { Tree } from '../node_modules/@dgreenheck/ez-tree/src/lib/tree.js';
import { TreePreset } from '../node_modules/@dgreenheck/ez-tree/src/lib/presets/index.js';
import { LOW, PI, TAU, sin, cos, abs, max, min, hypot, floor, sm, lerp, noise, rng, AX, colorize, merge, crease, SMOOTH, patch, SWAY, TRANSLUCENT, EDGEFADE } from './common.js';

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
const BSPRAY = typeof location != 'undefined' && /[?&]bspray=1/.test(location.search); // (?bspray=1: the old canopy of leaf-spray cards)
let BAMTEX = null; const bUV = (u, v, q) => [((q % 2) + u) * 0.5, 1 - (floor(q / 2) + 1 - v) * 0.5]; // a card's corner in one of the leaf texture's four sprays
// a leafy bamboo branch, as in the photographs: a thin twig with sprays of small, narrow, pointed leaves fanning out and down from it.
// Grey values only (the vertex colour tints it); the leaves behind are darker than those in front, so a card has depth of its own
export function bambooLeafTex() {
  if (BAMTEX) return BAMTEX; const n = 512, N2 = 1024, c = document.createElement('canvas'); c.width = c.height = N2; const x = c.getContext('2d'), r = rng(808);
  // (four different sprays, one in each quarter of the texture, so the cards do not repeat one outline: see bUV)
  // sprays of long, narrow, pointed leaves hanging from thin twigs that arch out and down (the plume of a bamboo, w07), in three layers,
  // the back ones darker, so the leaves read as strokes within the mass; every leaf stays inside the card, so its outline is leaf tips
  const leaf = (px, py, ang, len, wid) => { x.save(); x.translate(px, py); x.rotate(ang); x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(len * 0.18, -wid, len * 0.55, -wid * 0.85, len, 0); x.bezierCurveTo(len * 0.55, wid * 0.7, len * 0.18, wid * 0.9, 0, 0); x.fill(); x.restore(); };
  const fits = (px, py, ang, len) => { const ex = px + cos(ang) * len, ey = py + sin(ang) * len; return ex > 6 && ex < n - 6 && ey > 6 && ey < n - 6; };
  for (let qd = 0; qd < 4; qd++) { x.save(); x.translate((qd % 2) * n, floor(qd / 2) * n); const nk = qd < 2 ? 3 + floor(r() * 2) : 6 + floor(r() * 3); /* (the top two sprays loose, for the canopy's edge; the bottom two dense, for its body and the far clumps) */ for (const layer of [0, 1, 2]) { const v = Math.round(255 * [0.82, 0.91, 1][layer]); /* (the layers barely apart: no dark flecks between the leaves) */ x.fillStyle = x.strokeStyle = `rgb(${v},${v},${v})`;
    for (let k = 0; k < nk; k++) { const side = r() < 0.5 ? -1 : 1, st = n * (0.045 + 0.015 * r()), steps = 5 + floor(r() * 3), pts = []; let px = n * (0.5 - side * (0.05 + 0.3 * r())), py = n * (0.05 + 0.32 * r()), hd = side > 0 ? 0.25 + 0.4 * r() : PI - 0.25 - 0.4 * r();
      for (let q = 0; q < steps; q++) { pts.push([px, py, hd]); px += cos(hd) * st; py += sin(hd) * st; hd += (PI / 2 - hd) * 0.18; if (px < 12 || px > n - 12 || py > n * 0.8) break; }
      x.lineWidth = 1.2; x.beginPath(); pts.forEach(([p0, p1], i) => i ? x.lineTo(p0, p1) : x.moveTo(p0, p1)); x.stroke();
      pts.forEach(([p0, p1, h0], i) => { if (!i) return; const last = i == pts.length - 1; for (let q = 0, nq = last ? 4 : 2; q < nq; q++) { const ang = lerp(h0, PI / 2, 0.3) + (q / max(1, nq - 1) - 0.5) * (last ? 1.1 : 0.8) + (r() - 0.5) * 0.35; let len = n * (0.12 + 0.06 * r()); const wid = len * (0.085 + 0.02 * r()); /* (long narrow blades in loose sprays, the gaps between them open: each leaf reads, no torn paper) */
        if (!fits(p0, p1, ang, len)) len *= 0.65; if (fits(p0, p1, ang, len)) leaf(p0, p1, ang, len, wid); } }); } } x.restore(); }
  { const d = x.getImageData(0, 0, N2, N2), a = d.data; for (let k = 0; k < a.length; k += 4) if (a[k + 3] < 250) { const f = a[k + 3] / 255; a[k] = a[k] * f + 200 * (1 - f); a[k + 1] = a[k + 1] * f + 200 * (1 - f); a[k + 2] = a[k + 2] * f + 200 * (1 - f); } x.putImageData(d, 0, 0); }
  if (SOFT) { const c2 = document.createElement('canvas'); c2.width = c2.height = N2; const x2 = c2.getContext('2d'); x2.filter = `blur(${(n / 256 * SOFT * 1.1).toFixed(2)}px)`; x2.drawImage(c, 0, 0); x.clearRect(0, 0, N2, N2); x.drawImage(c2, 0, 0); } // soft-edged leaves, as the crowns (a little less: the blades are narrow)
  BAMTEX = new T.CanvasTexture(c); BAMTEX.colorSpace = T.SRGBColorSpace; BAMTEX.anisotropy = 8; return BAMTEX; }
// both faces of a frond take the same upward-leaning normal, so a plume seen from below is not a dark blade; the underside only turns
// a little warmer and glows where the sun shines through it
// (merged, world-space geometry such as the village clumps must not sway: the sway grows with the vertex height above the origin,
// which there is the height above the ring's axis, hundreds of metres, and flings the fronds off their culms)
const BAMMAT = {};
export function bambooLeafMat(still = false) {
  return BAMMAT[still] ??= patch(new T.MeshStandardMaterial({ map: still === 'far' ? clumpCardTex(4) : bambooLeafTex(), alphaTest: still === 'far' ? 0.3 : 0.07, /* (far: soft masses of colour, not leaves) */ alphaToCoverage: true, vertexColors: true, side: T.DoubleSide, roughness: 0.85 }), { key: still ? 'bamleafS' : 'bamleaf', vert: still ? '' : SWAY('.0022', '2.'), light: TRANSLUCENT,
    diffuse: 'if (!gl_FrontFacing) diffuseColor.rgb *= vec3(.92, .97, .8); { vec2 dx_ = dFdx(vMapUv) * vec2(512., 512.), dy_ = dFdy(vMapUv) * vec2(512., 512.); diffuseColor.a *= 1. + .35 * max(0., .5 * log2(max(dot(dx_, dx_), dot(dy_, dy_)))); }' + EDGEFADE, // the mip chain averages thin leaves into faint alpha: lift it with distance so the foliage does not thin out
    frag: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif'); } }); }
export function lpBamboo(seed, n = 9, lo = false, hs = 1) {
  // after the bamboo groves of painted landscapes: a wall of tall straight culms, yellow-green to yellow, bare for the lower half;
  // the foliage is a few soft masses at the top of the clump (a darker core wrapped in cards of narrow-leaf clusters, normals from
  // the mass), so the canopy reads as one soft green cloud over a rhythm of verticals. The far version draws the same clump coarser
  const r = rng(seed * 37 + 11), parts = [], cores = [], cd = { pos: [], nor: [], uv: [], col: [], idx: [] }, V3 = new T.Vector3(), N3 = new T.Vector3(), S3 = new T.Vector3(), U3 = new T.Vector3();
  const tint = (g, c) => { g = g.index ? g.toNonIndexed() : g; if (g.attributes.uv) g.deleteAttribute('uv'); const a = new Float32Array(g.attributes.position.count * 3); for (let i = 0; i < a.length; i += 3) a.set(c, i); g.setAttribute('color', new T.BufferAttribute(a, 3)); return g; };
  const nc = n + 2, tops = [], culms = [];
  for (let k = 0; k < nc; k++) {
    const yg = r() < 0.15, a = r() * TAU, d = Math.sqrt(r()) * 2.1 * Math.sqrt(hs), h = (yg ? 7.5 + r() * 2.5 : 10.5 + r() * 4) * hs * (1 - 0.12 * sm(0.6, 1.9, d)), lean = 0.006 + 0.012 * r() * sm(0.2, 1.4, d), bow = (0.02 + 0.03 * r()) * sm(0.5, 2.0, d), /* (the outer culms bow outward as they rise, so the grove fans open under its canopy) */ rad = (yg ? 0.05 + 0.02 * r() : 0.08 + 0.05 * r()), /* (straight culms: a clean rhythm of verticals, as the bamboo of The Witness) */ /* culms of every age: young thin ones lower down, the outer ones leaning out (a clump fans open), not a palisade of equal posts */ yel = r(), g0 = 0.9 + 0.2 * r(), sr = r();
    const yk = sm(0.55, 0.8, yel) * (lo ? 0.55 : 1), /* (far off the golden culms only warm the green a little: a fine even screen of verticals, not a scatter of yellow and green sticks) */ col = [lerp(0.16, 0.72, yk) * g0, lerp(0.42, 0.6, yk) * g0, lerp(0.03, 0.07, yk) * g0], /* vivid bamboo green, and here and there a golden culm, as in The Witness */ inner = 0.36 + 0.64 * min(1, d / 1.3); /* jade green culms, a few old ones golden (The Witness' bamboo), and the ones within the clump in its shade */
    const at = y => { const o = d + lean * y + bow * y * y / 6; return V3.set(cos(a) * o, y, sin(a) * o).clone(); }, seg = lo ? h / 5 : 1.3 + 0.3 * sr /* (far: enough joints that a bowed culm stays a smooth curve, not a kinked stick) */; let y = 0;
    while (y < h * 0.97 - 1e-3) { const y1 = min(h * 0.97, y + seg), p0 = at(y), p1 = at(y1), tpr = q => (1 - 0.3 * q / h) * (1 - 0.45 * sm(h * 0.8, h, q)), /* (a gentle taper ending inside the canopy: no needle tips showing below it) */ L_ = p1.distanceTo(p0), c = new T.CylinderGeometry(rad * tpr(y1) * (lo ? 1.45 : 1), rad * tpr(y) * (lo ? 1.45 : 1), L_, lo ? 6 : 10, 1, true); /* (far: a little stouter, so a culm a pixel or two wide does not break up into a dotted, flickering line) */ /* (the culm tapers away to a whip at its top: no cut-off pipe in the air) */
      c.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), p1.clone().sub(p0).normalize())); c.translate((p0.x + p1.x) / 2, (p0.y + p1.y) / 2, (p0.z + p1.z) / 2); c.userData.cy = (p0.y + p1.y) / 2;
      { const k0 = (0.62 + 0.38 * sm(0, h * 0.7, y)) * inner; parts.push(tint(c, [col[0] * k0, col[1] * k0, col[2] * k0])); }
      if (!lo && y1 < h * 0.7) { const nr = rad * 1.05 * tpr(y1), nd = new T.CylinderGeometry(nr, nr, 0.07, 10, 1, true); nd.translate(p1.x, p1.y, p1.z); { const k0 = 1.12 * inner; /* (a node is a faint pale ring (w07), not a black band cutting the culm) */ parts.push(tint(nd, [col[0] * k0, col[1] * k0, col[2] * k0])); } }
      y = y1; }
    tops.push(at(h)); culms.push({ a, d, h, lean, bow, inner }); }
  // the foliage, after w07: sprays of leaves hang from the top of every culm, down to about half its height on the outside of the clump,
  // so the canopy arches over the grove and droops at its rim; the cards face out from the clump (give or take) and tip up towards the
  // top, so it is closed seen from the hills too; their normals come from the canopy's mass, so it takes the light as one soft volume
  const H = tops.reduce((m, p) => max(m, p.y), 0), lv = 0.9 + 0.2 * r(), Rc = 2.1 * Math.sqrt(hs) + 1.2, bC = new T.Vector3(0, H * 0.7, 0), bA = new T.Vector3(Rc, H * 0.38, Rc), F = new T.Vector3(), Uv = new T.Vector3(), Sv = new T.Vector3(), S2 = new T.Vector3(), U2 = new T.Vector3(), P = new T.Vector3();
  // the body of the canopy, drawn as the broadleaf crowns are (clumpCardMat, tufts of fine blades on a soft volume): a flattened,
  // arching pillow laid over the top quarter of the clump, warm yellow-green above and deep olive below; the spray cards below
  // only fringe its rim with the narrow leaves of a bamboo (w07)
  const bd = { pos: [], nor: [], uv: [], col: [], cen: [], idx: [] }, BODY = !BSPRAY;
  const Ra = 2.1 * Math.sqrt(hs) + (hs >= 1 ? 2.0 : 1.0), Hc = H * 0.1 + 0.5, bc = new T.Vector3(0, H - Hc * 0.35, 0), Nn = new T.Vector3(), Sx = new T.Vector3(), Ux = new T.Vector3(), Cc = new T.Vector3(), Bc = new T.Vector3(), Q_ = new T.Vector3();
  const tuft = (rc, dk) => { for (let q = 0, nk = lo ? 3 : 4; q < nk; q++) { const z2 = (1 - 2 * (q + 0.5) / nk) * 0.7, a2 = r() * TAU, s2 = Math.sqrt(max(0, 1 - z2 * z2)); Q_.set(s2 * cos(a2), z2, s2 * sin(a2)); Bc.copy(Cc).addScaledVector(Q_, rc * 0.45);
      Sx.set(Q_.z, 0, -Q_.x); if (Sx.lengthSq() < 1e-4) Sx.set(1, 0, 0); Sx.normalize(); Ux.crossVectors(Q_, Sx); const sz = rc * 1.25, rot = r() * TAU, cR = cos(rot) * sz, sR = sin(rot) * sz, b0 = bd.pos.length / 3;
      for (const [aa, bb, u_, v_] of [[-1, 1, 0, 1], [1, 1, 1, 1], [1, -1, 1, 0], [-1, -1, 0, 0]]) { const px = Bc.x + (Sx.x * cR + Ux.x * sR) * aa + (Ux.x * cR - Sx.x * sR) * bb, py = Bc.y + ((Sx.y * cR + Ux.y * sR) * aa + (Ux.y * cR - Sx.y * sR) * bb) * (lo ? 0.55 : 0.7), pz = Bc.z + (Sx.z * cR + Ux.z * sR) * aa + (Ux.z * cR - Sx.z * sR) * bb;
        const en = V3.set((px - bc.x) / (Ra * Ra), (py - bc.y) / (Hc * Hc) + 0.4 / Hc, (pz - bc.z) / (Ra * Ra)).normalize(), k = (0.55 + 0.45 * sm(bc.y - Hc * 1.6, bc.y + Hc, py)) * lv * dk;
        bd.pos.push(px, py, pz); bd.nor.push(en.x, en.y, en.z); bd.uv.push(u_, v_); bd.cen.push(Cc.x, Cc.y, Cc.z, rc); bd.col.push(0.12 * k, 0.26 * k, 0.012 * k); }
      bd.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); } };
  if (BODY) { const nb = Math.round((lo ? 0.5 : 1) * 4 * PI * Math.pow((2 * Math.pow(Ra * Ra, 0.8) + Math.pow(Ra * Hc, 0.8)) / 3, 1 / 0.8) / 5.2), ph = r() * TAU;
    for (let i = 0; i < nb; i++) { const zz = 1 - 1.55 * (i + 0.5) / nb, az = ph + i * 2.39996 + (r() - 0.5) * 0.4, sq = Math.sqrt(max(0, 1 - zz * zz)), rc = (1.2 + 0.4 * r()) * min(1, 0.55 + 0.45 * hs) * (lo ? 1.35 : 1); Nn.set(sq * cos(az), zz, sq * sin(az)); /* (the top and the flanks: none under the belly, where the culms show) */
      Cc.set(bc.x + Nn.x * Ra * (0.78 + 0.12 * r()), bc.y + Nn.y * Hc * (0.8 + 0.12 * r()) - 0.25 * (1 - zz) * (1 - zz), bc.z + Nn.z * Ra * (0.78 + 0.12 * r())); tuft(rc, 1); }
    // the soft lower edge: a small tuft or two hanging from the top of each outer culm, below the body's rim (the fringe of narrow leaves
    // a bamboo grove shows at its edge, in the same soft tufts: no cut-out leaf cards)
    for (const cu of culms) if (cu.d > 0.85 * Math.sqrt(hs)) for (let q = 0, nq = lo ? 1 : 1 + (r() < 0.5 ? 1 : 0); q < nq; q++) { const y = H - Hc * (1.1 + 0.9 * r()) - q * 0.8, o = cu.d + cu.lean * y + cu.bow * y * y / 6 + 0.3 + 0.6 * r(), a = cu.a + (r() - 0.5) * 0.5;
      if (y > cu.h) continue; Cc.set(cos(a) * o, y, sin(a) * o); tuft((0.55 + 0.3 * r()) * min(1, 0.6 + 0.4 * hs) * (lo ? 1.3 : 1), 0.86); }
    for (const cu of culms) if (!lo || cu.h < bc.y - Hc * 0.6) { const o = cu.d + cu.lean * cu.h + cu.bow * cu.h * cu.h / 6; Cc.set(cos(cu.a) * o, cu.h - 0.35, sin(cu.a) * o); tuft((0.6 + 0.3 * r()) * min(1, 0.6 + 0.4 * hs) * (lo ? 1.3 : 1), 0.8); } } // (a shorter culm ends in its own tuft of leaves: no bare tip in the air under the canopy)
  const yB = BODY ? -1e9 : 1e9; // (below this the sprays fringe the body; above it the body is the canopy)
  for (const cu of culms) { const y0 = cu.h * lerp(0.74, 0.6, sm(0.6, 1.9, cu.d)) * min(1, 0.45 + 0.55 * hs), K = max(lo ? 2 : 4, Math.round((cu.h - y0) / ((lo ? 0.65 : 0.4) * (hs >= 1 ? 1.3 : 1) * max(0.6, min(1, hs))))); /* (fewer sprays where the soft body carries the canopy: they only fringe it) */
    for (let j = 0; j < K; j++) { const u = (j + 0.25 + 0.5 * r()) / K, y = lerp(y0, cu.h + 0.3, u), top = sm(0.72, 1, u); if (y > yB + 0.6 || (yB < 1e8 && cu.d < 0.9)) { r(); r(); r(); continue; } const out = cu.d < 0.7 ? r() * TAU : cu.a + (r() - 0.5) * 1.8, tilt = 0.12 + 1.1 * top * (0.6 + 0.4 * r()), s = (1.3 + 0.5 * r()) * min(1, hs) * (lo ? 1.6 : 1) /* (a short courtyard clump: smaller sprays, more of them) */, reach = (cu.d < 0.7 ? 0.3 + 1.2 * r() : (0.4 + 1.3 * r()) * (1 - 0.3 * u)) * min(1, hs * 1.3) * (1 - 0.6 * top) /* (the top sprays stay over the clump: no lone card hanging in the sky) */ /* (a spray hangs from a branch a metre or two long: the canopy spreads well past the culms) */, tw = (r() - 0.5) * 0.5;
      { const o = cu.d + cu.lean * y + cu.bow * y * y / 6; P.set(cos(cu.a) * o + cos(out) * reach, y - s * 0.32 * (1 - top) + 0.3 * top, sin(cu.a) * o + sin(out) * reach); }
      F.set(cos(out) * cos(tilt), sin(tilt), sin(out) * cos(tilt)); Sv.set(-sin(out), 0, cos(out)); Uv.crossVectors(Sv, F); S2.copy(Sv).multiplyScalar(cos(tw)).addScaledVector(Uv, sin(tw)); U2.copy(Uv).multiplyScalar(cos(tw)).addScaledVector(Sv, -sin(tw)); /* (the card's top leans in over the clump, its hanging leaves out and down) */
      const b0 = cd.pos.length / 3, dk = (0.92 + 0.16 * r()) * (cu.d < 0.8 ? 0.82 : 1), w2 = s / 2, h2 = s * 0.575, mir = r() < 0.5, qd = (lo || hs < 1 || cu.d < 0.9 || u > 0.55 ? 2 : 0) + floor(r() * 2); /* (a courtyard clump has few culms: all its sprays the dense ones) */ /* (half the sprays mirrored: the one texture does not repeat as a pattern) */
      for (const [aa, bb, u_, v_] of [[-1, 1, 0, 1], [1, 1, 1, 1], [1, -1, 1, 0], [-1, -1, 0, 0]]) { const px = P.x + S2.x * aa * w2 + U2.x * bb * h2, py = P.y + S2.y * aa * w2 + U2.y * bb * h2, pz = P.z + S2.z * aa * w2 + U2.z * bb * h2;
        const en = V3.set((px - bC.x) / (bA.x * bA.x), (py - bC.y) / (bA.y * bA.y) + 0.35 / bA.y, (pz - bC.z) / (bA.z * bA.z)).normalize(), k = (0.55 + 0.45 * sm(H * 0.5, H, py)) * lv * dk; /* a deep, saturated bamboo green, dark under the canopy and in it, lighter towards the top (w07) */
        cd.pos.push(px, py, pz); cd.nor.push(en.x, en.y, en.z); cd.uv.push(...bUV(mir ? 1 - u_ : u_, v_, qd)); cd.col.push(0.12 * k, 0.26 * k, 0.012 * k); }
      cd.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); } }
  const g = crease(merge([...parts.map(q => { q.computeVertexNormals(); return q; }), ...cores.map(q => { if (q.attributes.uv) q.deleteAttribute('uv'); return q; })]), 60);
  g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); // a uv channel so it merges with the textured builder parts
  if (cd.idx.length) { const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(cd.pos, 3)); lg.setAttribute('normal', new T.Float32BufferAttribute(cd.nor, 3)); lg.setAttribute('uv', new T.Float32BufferAttribute(cd.uv, 2)); lg.setAttribute('color', new T.Float32BufferAttribute(cd.col, 3)); lg.setIndex(cd.idx); g.userData.leaves = lg.toNonIndexed(); }
  else g.userData.leaves = null;
  if (bd.idx.length) { const bg = new T.BufferGeometry(); bg.setAttribute('position', new T.Float32BufferAttribute(bd.pos, 3)); bg.setAttribute('normal', new T.Float32BufferAttribute(bd.nor, 3)); bg.setAttribute('uv', new T.Float32BufferAttribute(bd.uv, 2)); bg.setAttribute('color', new T.Float32BufferAttribute(bd.col, 3)); bg.setAttribute('cen', new T.Float32BufferAttribute(bd.cen, 4)); bg.setIndex(bd.idx); g.userData.body = bg.toNonIndexed(); } else g.userData.body = null;
  return g;
}

// a sprig of young bamboo for the foot of a grove (w07): a few thin stems knee to waist high, each with a spray or two of the same
// narrow leaves at its top; the stems vertex-coloured (the culms' material), the leaves the culms' leaf cards
export function bambooSprig(seed) {
  const r = rng(seed * 53 + 7), parts = [], cd = { pos: [], nor: [], uv: [], col: [], idx: [] }, ns = 3 + floor(r() * 4), F = new T.Vector3(), S = new T.Vector3(), U = new T.Vector3(), N = new T.Vector3();
  for (let k = 0; k < ns; k++) { const a = r() * TAU, d = 0.05 + 0.2 * r(), h = 0.3 + 0.6 * r(), ln = 0.1 + 0.15 * r(), tp = new T.Vector3(cos(a) * (d + ln * h), h, sin(a) * (d + ln * h)), bt = new T.Vector3(cos(a) * d, -0.05, sin(a) * d), L = tp.distanceTo(bt);
    const c = new T.CylinderGeometry(0.006, 0.011, L, 4, 1, true); c.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), tp.clone().sub(bt).normalize())); c.translate((tp.x + bt.x) / 2, (tp.y + bt.y) / 2, (tp.z + bt.z) / 2);
    const g = c.toNonIndexed(); g.deleteAttribute('uv'); const col = new Float32Array(g.attributes.position.count * 3), yk = r() < 0.3; for (let i = 0; i < col.length; i += 3) col.set(yk ? [0.4, 0.42, 0.05] : [0.14, 0.34, 0.04], i); g.setAttribute('color', new T.BufferAttribute(col, 3)); parts.push(g);
    for (let q = 0, nq = 3 + floor(r() * 2); q < nq; q++) { const out = a + (r() - 0.5) * 2.4, tilt = 0.2 + 0.5 * r(), s = (0.32 + 0.18 * r()) * (1 - 0.12 * q), y = h - q * h * 0.2, P = new T.Vector3(cos(a) * (d + ln * y) + cos(out) * s * 0.25, y - s * 0.22, sin(a) * (d + ln * y) + sin(out) * s * 0.25), mir = r() < 0.5;
      F.set(cos(out) * cos(tilt), sin(tilt), sin(out) * cos(tilt)); S.set(-sin(out), 0, cos(out)); U.crossVectors(S, F); const b0 = cd.pos.length / 3, kk = 0.85 + 0.3 * r(), qd = floor(r() * 4);
      for (const [aa, bb, u_, v_] of [[-1, 1, 0, 1], [1, 1, 1, 1], [1, -1, 1, 0], [-1, -1, 0, 0]]) { const px = P.x + (S.x * aa + U.x * bb) * s / 2, py = P.y + (S.y * aa + U.y * bb) * s / 2, pz = P.z + (S.z * aa + U.z * bb) * s / 2; N.set(px, py - 0.2, pz).normalize();
        cd.pos.push(px, py, pz); cd.nor.push(N.x, N.y, N.z); cd.uv.push(...bUV(mir ? 1 - u_ : u_, v_, qd)); cd.col.push(0.11 * kk, 0.26 * kk, 0.015 * kk); }
      cd.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); } }
  const g = merge(parts); g.computeVertexNormals();
  const lg = new T.BufferGeometry(); lg.setAttribute('position', new T.Float32BufferAttribute(cd.pos, 3)); lg.setAttribute('normal', new T.Float32BufferAttribute(cd.nor, 3)); lg.setAttribute('uv', new T.Float32BufferAttribute(cd.uv, 2)); lg.setAttribute('color', new T.Float32BufferAttribute(cd.col, 3)); lg.setIndex(cd.idx);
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
  camphor: { tl: [3.0, 3.8], lean: 0.12, bend: 0.12, forks: [3, 2], ang: [0.75, 0.55], lk: [1.05, 0.62], up: 0.12, cr: [2.1, 2.7], fl: 0.66, lv: 2, tr: 0.55, sub: 3, fill: 1 },
  round:   { tl: [2.6, 3.4], lean: 0.1, bend: 0.14, forks: [3, 2], ang: [0.5, 0.5], lk: [0.95, 0.6], up: 0.25, cr: [1.8, 2.3], fl: 0.8, lv: 2, tr: 0.45, sub: 2, fill: 1 },
  multi:   { tl: [1.0, 1.5], lean: 0.08, bend: 0.14, forks: [3, 2, 2], ang: [0.38, 0.55, 0.5], lk: [7.5, 0.38, 0.55], up: 0.2, cr: [1.6, 2.0], fl: 0.74, lv: 3, tr: 0.5, sub: 2, stem: 0.6, fill: 1 },
  column:  { tl: [9, 12], lean: 0.05, bend: 0.08, side: 7, ang: [1.0], lk: [0.15], up: 0.45, cr: [1.2, 1.5], fl: 0.9, lv: 1, tr: 0.36, sub: 2 },
  young:   { tl: [2.0, 2.6], lean: 0.1, bend: 0.1, forks: [3, 2], ang: [0.6, 0.55], lk: [0.85, 0.65], up: 0.25, cr: [1.0, 1.3], fl: 0.8, lv: 2, tr: 0.22, sub: 2 },
  lean:    { tl: [2.6, 3.4], lean: 0.3, bend: 0.24, forks: [2, 3], ang: [0.6, 0.6], lk: [0.75, 0.55], up: 0.3, cr: [1.6, 2.1], fl: 0.64, lv: 2, tr: 0.36, sub: 3, fill: 1 }, // (leaning out over the water at some 17°, not a felled post)
  old:     { tl: [3.4, 4.0], lean: 0.08, bend: 0.22, forks: [4, 2], ang: [0.68, 0.55], lk: [1.1, 0.62], up: 0.2, cr: [2.3, 2.9], fl: 0.66, lv: 2, tr: 0.8, sub: 3, roots: 1, fill: 1 },
  maple:   { tl: [2.2, 3.0], lean: 0.35, bend: 0.22, forks: [3, 3], ang: [0.75, 0.65], lk: [1.3, 0.55], up: 0.08, cr: [1.5, 1.95], fl: 0.56, lv: 2, tr: 0.38, sub: 3, pads: 1 },
  topiary: { tl: [2.4, 3.0], lean: 0.1, bend: 0.2, forks: [3, 2], ang: [0.6, 0.55], lk: [1.0, 0.65], up: 0.2, cr: [1.6, 2.0], fl: 0.7, lv: 2, tr: 0.4, sub: 1, topi: 1 }, // a pruned garden tree: solid clipped pads
  shrub:   { tl: [0.12, 0.2], lean: 0.1, bend: 0.1, forks: [6], ang: [1.2], lk: [4.6], up: 0.04, cr: [0.6, 0.8], fl: 0.62, lv: 1, tr: 0.08, sub: 2, shrub: 1 }, // a shrub is not a small tree: many stems from the ground, a low dense mound of small dark leaves // a garden shrub: a few stems, a low mound of clumps
  bloom:   { tl: [0.12, 0.2], lean: 0.1, bend: 0.1, forks: [6], ang: [1.2], lk: [4.6], up: 0.04, cr: [0.6, 0.8], fl: 0.62, lv: 1, tr: 0.08, sub: 2, shrub: 1 }, // a flowering shrub (azalea, hydrangea): the shrub's mound, in bloom
  bush:    { tl: [0.15, 0.25], lean: 0.15, bend: 0.1, forks: [4], ang: [1.15], lk: [4.2], up: 0.15, cr: [0.6, 0.85], fl: 0.72, lv: 1, tr: 0.06, sub: 2 },
  pine:    { tl: [10, 13], lean: 0.02, bend: 0.04, side: 9, whorl: 4, ang: [1.38], lk: [0.3], lk1: 1.05, u0: 0.14, up: -0.24, cr: [1.7, 2.1], ct: 0.82, fl: 0.5, lv: 1, tr: 0.36, sub: 2, top: 1, mid: 1, base: 1, needle: 1 }, // whorls of drooping limbs, needle tufts along and at the ends of them
  autumn:  { tl: [3.8, 4.8], lean: 0.1, bend: 0.16, forks: [3, 3], ang: [0.5, 0.55], lk: [0.95, 0.6], up: 0.3, cr: [1.75, 2.2], fl: 0.95, lv: 2, tr: 0.38, sub: 3, fill: 1 },
  cloud:   { tl: [7, 9.5], lean: 0.2, bend: 0.4, u0: 0.56, side: 5, ang: [1.3], lk: [0.36], up: 0.06, cr: [1.6, 2.2], fl: 0.42, lv: 1, tr: 0.42, sub: 3, pads: 1, top: 1 },
};
function btube(pts, r0, r1, sides, flare = 0, wob = 0, cap = false, collar = 0, clen = 1) {
  const n = pts.length, pos = [], idx = [], N = new T.Vector3(), B = new T.Vector3(), tg = new T.Vector3(), q = new T.Vector3();
  let nrm = null, acc = 0; // (collar: a branch starts as wide as the wood it grows from and narrows to its own girth over clen, so it flows out of its parent)
  for (let i = 0; i < n; i++) {
    tg.copy(pts[Math.min(n - 1, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
    if (!nrm) { nrm = Math.abs(tg.y) < 0.9 ? new T.Vector3(0, 1, 0) : new T.Vector3(1, 0, 0); nrm.sub(q.copy(tg).multiplyScalar(nrm.dot(tg))).normalize(); }
    else { nrm.sub(q.copy(tg).multiplyScalar(nrm.dot(tg))).normalize(); } // carried along the curve, so the tube does not twist
    B.crossVectors(tg, nrm); if (i) acc += pts[i].distanceTo(pts[i - 1]); const u = i / (n - 1), rr = lerp(r0, r1, u) * (1 + flare * Math.exp(-Math.max(0, pts[i].y) * 2.2)) * (1 + collar * Math.exp(-acc / clen)); // the root collar swells where the trunk meets the ground
    for (let s = 0; s < sides; s++) { const a = s / sides * TAU, w = wob ? 1 + wob * (0.6 * sin(a * 2 + i * 0.9 + pts[0].x * 7) + 0.4 * sin(a * 3 - i * 1.3 + pts[0].z * 5)) : 1; N.copy(nrm).multiplyScalar(cos(a)).addScaledVector(B, sin(a)); pos.push(pts[i].x + N.x * rr * w, pts[i].y + N.y * rr * w, pts[i].z + N.z * rr * w); } // (wob: a gnarled, fluted trunk)
    if (i < n - 1) for (let s = 0; s < sides; s++) { const a = i * sides + s, b = i * sides + (s + 1) % sides; idx.push(a, b, a + sides, b, b + sides, a + sides); }
  }
  if (cap) { const e = pts[n - 1], rr = r1 * 0.7, c0 = n * sides, b0 = (n - 1) * sides; tg.copy(pts[n - 1]).sub(pts[n - 2]).normalize(); pos.push(e.x + tg.x * rr, e.y + tg.y * rr, e.z + tg.z * rr); for (let s = 0; s < sides; s++) idx.push(b0 + s, b0 + (s + 1) % sides, c0); } // a domed end: a fork never shows a hollow stump
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g;
}
// a cluster of small rounded-oval leaves for the crown cards: grey values (the vertex colour tints it), the leaves behind darker, an
// irregular lobed outline
let LCTEX = null, LCMAT = null;
export function leafCardTex() {
  // a painted spray of leaves: fairly large soft-pointed leaves, overlapping into a solid mass in the middle and scattering out at
  // the rim; almost one tone (a slightly lighter centre), no veins, so a crown of these reads as a clean wash of colour with a leafy edge
  if (LCTEX) return LCTEX; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), r = rng(515);
  for (let i = 0; i < 520; i++) { const a = r() * TAU, u = Math.pow(r(), 0.8), d = u * n * 0.45, px = n / 2 + cos(a) * d, py = n / 2 + sin(a) * d; if (u > 0.6 && r() < (u - 0.6) * 2) continue; // hundreds of tiny leaves: a fine stipple, thinning to loose flecks at the rim, light between them
    const L = n * (0.022 + 0.014 * r()), W = L * (0.45 + 0.15 * r()), g = 248; /* one tone: the leaves give the crown its outline, the light gives it its shading */
    x.save(); x.translate(px, py); x.rotate(a + Math.PI / 2 + (r() - 0.5) * 1.6); x.fillStyle = `rgb(${g},${g},${g})`; x.beginPath(); x.moveTo(0, -L); x.quadraticCurveTo(W * 1.3, -L * 0.15, 0, L); x.quadraticCurveTo(-W * 1.3, -L * 0.15, 0, -L); x.fill(); x.restore(); }
  { const d = x.getImageData(0, 0, n, n), a = d.data; for (let k = 0; k < a.length; k += 4) if (a[k + 3] < 250) { const f = a[k + 3] / 255; a[k] = a[k] * f + 238 * (1 - f); a[k + 1] = a[k + 1] * f + 238 * (1 - f); a[k + 2] = a[k + 2] * f + 238 * (1 - f); } x.putImageData(d, 0, 0); } // transparent texels take the leaf grey, so mipmaps do not darken
  LCTEX = new T.CanvasTexture(c); LCTEX.colorSpace = T.SRGBColorSpace; LCTEX.anisotropy = 8; return LCTEX; }
// a tuft of pine needles for the conifer cards: a few drooping twigs, each bristling with short thin needles; grey values, low contrast
let NCTEX = null, NCMAT = null;
export function needleCardTex() {
  // a spray of pine: a twig down the middle of the card with dense short needles on both sides, drawn as a filled feather of strokes
  // that tapers to the tip; nearly one tone, so a tier of these reads as a soft dark-green shelf with a bristly edge
  if (NCTEX) return NCTEX; const n = 256, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), r = rng(717);
  x.lineCap = 'round';
  for (const [ox, sc] of [[0, 1], [-0.22, 0.7], [0.22, 0.7]]) for (let i = 0; i < 260; i++) { const s = r(), cx = n * (0.5 + ox * (1 - s) ), cy = n * (0.06 + 0.88 * s), w = n * 0.42 * sc * Math.pow(Math.sin(Math.PI * Math.min(1, 0.15 + s)), 0.7), sg = r() < 0.5 ? -1 : 1, nl = w * (0.45 + 0.55 * r()), a = sg * (0.55 + 0.35 * r()) + Math.PI / 2, g = floor(205 + 40 * r());
    x.strokeStyle = `rgb(${g},${g},${g})`; x.lineWidth = 3.2; x.beginPath(); x.moveTo(cx, cy); x.lineTo(cx + Math.cos(a) * nl * sg * sg, cy + Math.sin(a) * nl * 0.5); x.stroke(); }
  { const d = x.getImageData(0, 0, n, n), a = d.data; for (let k = 0; k < a.length; k += 4) if (a[k + 3] < 250) { const f = a[k + 3] / 255; a[k] = a[k] * f + 225 * (1 - f); a[k + 1] = a[k + 1] * f + 225 * (1 - f); a[k + 2] = a[k + 2] * f + 225 * (1 - f); } x.putImageData(d, 0, 0); }
  NCTEX = new T.CanvasTexture(c); NCTEX.colorSpace = T.SRGBColorSpace; NCTEX.anisotropy = 8; return NCTEX; }
export function needleCardMat() {
  return NCMAT ??= patch(new T.MeshStandardMaterial({ map: needleCardTex(), alphaTest: 0.4, alphaToCoverage: true, vertexColors: true, side: T.DoubleSide, roughness: 0.9 }), { key: 'ncard', vert: SWAY('.0008'), light: TRANSLUCENT,
    diffuse: '{ vec2 dx_ = dFdx(vMapUv) * 256., dy_ = dFdy(vMapUv) * 256.; diffuseColor.a *= 1. + .4 * max(0., .5 * log2(max(dot(dx_, dx_), dot(dy_, dy_)))); }' + EDGEFADE,
    frag: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif'); } }); }
// the solid masses of a crown, painted: broad brush dabs of a lighter, warmer green laid across the lit side and darker cool dabs in
// the shade, stretched sideways like strokes of a brush (world-space, so a tree's strokes stay put); the painterly look of the
// canopies in The Witness, instead of a smooth gradient on a ball
let CRMAT = null;
const CROWN_DABS = ''; // (no painted dabs: a crown is plain colour; its light and shade do the work)
export function crownPaintMat() {
  return CRMAT ??= patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.92 }), { key: 'crownP', vert: SWAY('.0011'), light: TRANSLUCENT,
    diffuse: CROWN_DABS }); }
// the clump card. Broadleaf (kind 0): a loose cluster of single leaves, each a plain pointed oval in one flat tone, dense in the middle,
// thinning out to a scatter at the rim with sky between them (as the crowns of The Witness: you see leaves, never a disc). Pine
// (kind 1): a spray of needles fanning out from the middle, a spiky outline
const FARD = (+(typeof location != 'undefined' && new URLSearchParams(location.search).get('fard') || 0)).toFixed(2); const CLTEX = [], CLMAT = [], QP_ = typeof location != 'undefined' ? new URLSearchParams(location.search) : new Map(), LEAFN = +(QP_.get('leafn') || 40), LEAFL = +(QP_.get('leafl') || 0.56), LEAFD = +(QP_.get('leafd') || 20), SOFT = +(QP_.get('soft') ?? 1.6); const CDBG = +((typeof location != 'undefined' && new URLSearchParams(location.search).get('cdbg')) || 0), CSO = +((typeof location != 'undefined' && new URLSearchParams(location.search).get('cso')) || 1.7); // (how far sunward of a clump its shadow is looked up, in clump radii)
export function clumpCardTex(kind = 0) {
  if (CLTEX[kind]) return CLTEX[kind]; const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), r = rng(4242 + kind * 17);
  x.fillStyle = x.strokeStyle = 'rgb(246,246,246)';
  if (kind == 5) for (let i = 0; i < 900; i++) { const u = Math.pow(r(), 0.5), a = r() * TAU, d = u * n * 0.42, L = n * (0.011 + 0.008 * r()), W = L * (0.7 + 0.2 * r()); if (u > 0.8 && r() < (u - 0.8) * 4) continue; x.save(); x.translate(n / 2 + cos(a) * d, n / 2 + sin(a) * d); x.rotate(r() * TAU); x.beginPath(); x.ellipse(0, 0, W, L, 0, 0, TAU); x.fill(); x.restore(); } // a shrub: a dense mat of tiny round leaves, an even close edge (box, holly), unlike the loose tufts of a crown
  else if (kind == 4) { x.beginPath(); x.arc(n / 2, n / 2, n * 0.4, 0, TAU); x.fill(); }
  else if (kind == 6) for (let i = 0; i < 520; i++) { const u = Math.pow(r(), 0.6), a = r() * TAU, d = u * n * 0.4, L = n * (0.04 + 0.025 * r()), W = L * (0.13 + 0.05 * r()); /* bamboo: a soft tuft of fine narrow blades, full in the middle and feathering out at the rim, drooping and pointing outward */
    if (u > 0.6 && r() < (u - 0.6) * 1.8) continue; x.save(); x.translate(n / 2 + cos(a) * d, n / 2 + sin(a) * d); x.rotate(lerp(a, Math.PI / 2, 0.35) + (r() - 0.5) * 0.9); x.beginPath(); x.moveTo(-L * 0.2, 0); x.quadraticCurveTo(L * 0.2, -W, L, 0); x.quadraticCurveTo(L * 0.2, W, -L * 0.2, 0); x.fill(); x.restore(); } // the far crowns: a plain soft ball of colour, no leaves (far off The Witness paints masses, not foliage)
  else if (kind == 0) for (let i = 0; i < 420; i++) { const u = Math.pow(r(), 0.6), a = r() * TAU, d = u * n * 0.4, L = n * (0.02 + 0.016 * r()), W = L * (0.55 + 0.2 * r());
    if (u > 0.62 && r() < (u - 0.62) * 1.8) continue; // a soft tuft: many small rounded leaves, full in the middle and thinning to a fine fuzz at the rim (the olive crowns of The Witness), no sharp spikes
    x.save(); x.translate(n / 2 + cos(a) * d, n / 2 + sin(a) * d); x.rotate(a + Math.PI / 2 + (r() - 0.5) * 1.6); x.beginPath(); x.moveTo(0, -L); x.quadraticCurveTo(W * 1.25, -L * 0.1, 0, L); x.quadraticCurveTo(-W * 1.25, -L * 0.1, 0, -L); x.fill(); x.restore(); }
  else { x.lineCap = 'round'; for (let i = 0; i < 70; i++) { const a = r() * TAU, d0 = n * 0.04 * r(), L = n * (0.24 + 0.16 * r()); x.lineWidth = (2.2 + 1.6 * r()) * n / 256; x.beginPath(); x.moveTo(n / 2 + cos(a) * d0, n / 2 + sin(a) * d0); x.lineTo(n / 2 + cos(a) * (d0 + L), n / 2 + sin(a) * (d0 + L)); x.stroke(); }
    x.beginPath(); x.arc(n / 2, n / 2, n * 0.17, 0, TAU); x.fill(); } // a dense heart, needles radiating out of it
  if (SOFT || kind == 4) { const c2 = document.createElement('canvas'); c2.width = c2.height = n; const x2 = c2.getContext('2d'); x2.filter = `blur(${(n / 256 * (kind == 4 ? 7 : kind == 0 || kind == 6 ? SOFT * 1.4 : SOFT)).toFixed(2)}px)`; x2.drawImage(c, 0, 0); x.clearRect(0, 0, n, n); x.drawImage(c2, 0, 0); } // soft-edged leaves: the coverage fades over a few pixels, so a crown is soft against the sky
  { const d = x.getImageData(0, 0, n, n), a = d.data; for (let k = 0; k < a.length; k += 4) if (a[k + 3] < 250) { const f = a[k + 3] / 255; a[k] = a[k] * f + 246 * (1 - f); a[k + 1] = a[k + 1] * f + 246 * (1 - f); a[k + 2] = a[k + 2] * f + 246 * (1 - f); } x.putImageData(d, 0, 0); }
  const t = CLTEX[kind] = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t; }
export function clumpCardMat(kind = 0) {
  // the normal is the clump sphere's, worked out per pixel (the offset from the clump's centre is linear across a card, so it interpolates
  // exactly): every clump shades as one smooth ball, with no seams where its cards overlap
  return CLMAT[kind] ??= patch(new T.MeshStandardMaterial({ map: kind == 2 ? null : clumpCardTex(kind == 3 ? 0 : kind == 7 ? 6 : kind), alphaTest: kind == 4 ? 0.3 : SOFT && kind != 2 ? 0.08 : 0.5, alphaToCoverage: true, vertexColors: true, side: T.DoubleSide, roughness: 0.95 }), { key: 'clcard' + kind, light: '\n  reflectedLight.indirectDiffuse *= mix(vec3(.7, .8, .76), vec3(.86, .66, .5), smoothstep(.0, .3, diffuseColor.r - diffuseColor.g)); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.16, .18, .13); reflectedLight.directDiffuse *= vec3(1.3, 1.22, .92); // soft, creamy crowns: a light sage shade that never goes inky, a sunlit side that does not glare\n' + TRANSLUCENT.replace('* .35 *', '* 1.05 *') /* (once, three times as strong) */ /* looking up into a crown against the sun, the leaves glow: never an ink-black lump */,
    vpars: 'attribute vec4 cen; varying vec3 vSD_;\n', fpars: 'varying vec3 vSD_;\n',
    vert: (kind == 7 ? '' : SWAY('.0011')) /* (kind 7: kind 6 on merged world-space geometry, which must not sway) */ + `\n { vec4 c_ = vec4(cen.xyz, 1.), p_ = vec4(position, 1.), r_ = vec4(cen.w, 0., 0., 0.);\n #ifdef USE_INSTANCING\n c_ = instanceMatrix * c_; p_ = instanceMatrix * p_; r_ = instanceMatrix * r_;\n #endif\n vec3 cv_ = (modelViewMatrix * c_).xyz, pv_ = (modelViewMatrix * p_).xyz; vSD_ = vec3((pv_.xy - cv_.xy) / length((modelViewMatrix * r_).xyz), 0.); }` + (kind != 2 && kind != 3 ? '' : `
 #ifdef USE_INSTANCING
 if ((distance(cameraPosition, (modelMatrix * vec4(instanceMatrix[3].xyz, 1.)).xyz) > ${LEAFD.toFixed(1)}) == ${kind == 2 ? 'true' : 'false'}) transformed = vec3(0.);
 #endif`), /* kind 2, the leaves of real geometry: only within LEAFD of the eye; kind 3, the textured cards of the same trees: only beyond it (per tree, so each tree is drawn one way) */
    diffuse: (kind == 2 ? '' : '{ vec2 dx_ = dFdx(vMapUv) * 512., dy_ = dFdy(vMapUv) * 512.; diffuseColor.a *= 1. + .35 * max(0., .5 * log2(max(dot(dx_, dx_), dot(dy_, dy_)))); }') + EDGEFADE, /* (kind 2: geometric leaves, no texture) */ /* (far off the leaves average out in the mips: the cluster fills in rather than thinning to specks) */
    // a sphere impostor on the crown's normal: each clump bulges as a ball seen face on, whatever card the pixel belongs to, while the
    // crown keeps one terminator (a ball's own would stripe a side-lit crown: lit, dark, lit, clump by clump); vNormal: unflipped on back faces
    // a clump takes the sun's shadow whole: every pixel of it looks the shadow map up at one point, just outside the clump on its sunward
    // side, so a clump under others is in shade and one on the sunlit top is lit, with no shards of card-by-card self-shadow
    frag: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n { vec2 d_ = vSD_.xy * .9; normal = normalize(normalize(vec3(d_, sqrt(max(.05, 1. - dot(d_, d_))))) * .35 * (1. - ' + FARD + ' * smoothstep(45., 140., length(vViewPosition))) + normalize(vNormal)); } /* (FARD: far off the clumps own roundness fades, so a crown reads as one lit mass: less detail, the outline as sharp) */ /* (the crown form leads; each clump only a gentle swell on it) */');
      if (CDBG) s.fragmentShader = s.fragmentShader.replace('#include <dithering_fragment>', '#include <dithering_fragment>\n { vec3 l_ = normalize((viewMatrix * vec4(uSun, 0.)).xyz); gl_FragColor = ' + (CDBG == 1 ? 'vec4(normal * .5 + .5, 1.)' : CDBG == 2 ? 'vec4(vec3(max(dot(normal, l_), 0.)), 1.)' : CDBG == 3 ? 'vec4(reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.01)) * .25, 1.)' : 'vec4(reflectedLight.indirectDiffuse / max(diffuseColor.rgb, vec3(.01)), 1.)') + '; }');
      s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', `#include <shadowmap_vertex>
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
 { vec4 cw_ = vec4(cen.xyz, 1.), rw_ = vec4(cen.w, 0., 0., 0.);
 #ifdef USE_INSTANCING
 cw_ = instanceMatrix * cw_; rw_ = instanceMatrix * rw_;
 #endif
 cw_ = modelMatrix * cw_; vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * vec4(cw_.xyz + normalize(uSun) * length((modelMatrix * rw_).xyz) * ${CSO.toFixed(2)}, 1.); }
#endif`); } }); }
export function leafCardMat() {
  return LCMAT ??= patch(new T.MeshStandardMaterial({ map: leafCardTex(), alphaTest: 0.42, alphaToCoverage: true, vertexColors: true, side: T.DoubleSide, roughness: 0.9 }), { key: 'lcard', vert: SWAY('.0011'), light: TRANSLUCENT + TRANSLUCENT + `
  { vec3 lv_ = normalize((viewMatrix * vec4(uSun, 0.)).xyz); float nl2_ = dot(normal, lv_), sh_ = 1. - max(nl2_, 0.); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.55, .66, .5) * .5 * sh_ * dk_ * smoothstep(-.02, .2, e_);
    reflectedLight.indirectDiffuse *= mix(vec3(1.), vec3(.9, .98, 1.06), sh_ * .6); reflectedLight.directDiffuse *= mix(vec3(1.), vec3(1.12, 1.08, .86), max(nl2_, 0.)); }`, // the leaves on the shaded side glow with the light coming through them: a crown is luminous, not a dark lump
    diffuse: '{ vec2 dx_ = dFdx(vMapUv) * 256., dy_ = dFdy(vMapUv) * 256.; diffuseColor.a *= 1. + .3 * max(0., .5 * log2(max(dot(dx_, dx_), dot(dy_, dy_)))); }' + EDGEFADE + CROWN_DABS, // the same painted dabs as the masses, so leaves and mass read as one painted crown /* far off the tiny leaves average out: keep the crown from thinning */
    frag: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif'); } }); } // both faces keep the normal of the mass
// a pine: a straight tapering trunk and tiers of drooping limbs, each limb clothed in flat sprays of needles that lie along it,
// longest at the bottom tier and short at the top, so the tree reads as a layered cone with gaps between the tiers
export function needlePine(seed, tint, lo = false) {
  const r = rng(seed * 89 + 13), H = 10 + 4 * r(), R0 = 0.32 + 0.08 * r(), bark = [], cd = { pos: [], nor: [], uv: [], col: [], idx: [], cen: [] }, la = r() * TAU, lean = 0.03 * r();
  const tAt = y => new T.Vector3(cos(la) * lean * y, y, sin(la) * lean * y);
  { const pts = []; for (let i = 0; i <= 8; i++) pts.push(tAt(-0.4 + (H + 0.4) * i / 8)); bark.push(btube(pts, R0, 0.04, lo ? 5 : 7, 0.6)); }
  const cC = new T.Vector3(0, H * 0.48, 0), cA = new T.Vector3(H * 0.3, H * 0.55, H * 0.3), N = new T.Vector3(), S = new T.Vector3(), D = new T.Vector3(), P = new T.Vector3(), up = new T.Vector3(0, 1, 0);
  // a clump of needles drawn as the broadleaf crowns are (see clumpCardMat): a few cards on a squat ball, the ball's centre and radius
  // carried along for the shader's sphere normal and its one shadow lookup
  const Nn = new T.Vector3(), Sx = new T.Vector3(), Ux = new T.Vector3(), Bc = new T.Vector3();
  const clumpAt = (x, y, z, r_, k) => { const nk = lo ? 3 : 4, ph = r() * TAU;
    for (let q = 0; q < nk; q++) { const zz = (1 - 2 * (q + 0.5) / nk) * 0.7, az = ph + q * 2.39996, sq = Math.sqrt(max(0, 1 - zz * zz)); Nn.set(sq * cos(az), zz, sq * sin(az)); Bc.set(x, y, z).addScaledVector(Nn, r_ * 0.45);
      Sx.set(Nn.z, 0, -Nn.x); if (Sx.lengthSq() < 1e-4) Sx.set(1, 0, 0); Sx.normalize(); Ux.crossVectors(Nn, Sx); const sz = r_ * 1.25, rot = r() * TAU, cR = cos(rot) * sz, sR = sin(rot) * sz, b0 = cd.pos.length / 3;
      for (const [aa, bb, u, v] of [[-1, 1, 0, 1], [1, 1, 1, 1], [1, -1, 1, 0], [-1, -1, 0, 0]]) { P.set(Bc.x + (Sx.x * cR + Ux.x * sR) * aa + (Ux.x * cR - Sx.x * sR) * bb, Bc.y + ((Sx.y * cR + Ux.y * sR) * aa + (Ux.y * cR - Sx.y * sR) * bb) * 0.45, Bc.z + (Sx.z * cR + Ux.z * sR) * aa + (Ux.z * cR - Sx.z * sR) * bb);
        N.set((P.x - cC.x) / (cA.x * cA.x), (P.y - cC.y) / (cA.y * cA.y) + 0.5 / cA.y, (P.z - cC.z) / (cA.z * cA.z)).normalize(); cd.pos.push(P.x, P.y, P.z); cd.nor.push(N.x, N.y, N.z); cd.uv.push(u, v); cd.cen.push(x, y, z, r_);
        const kk = k * (0.62 + 0.42 * sm(-0.2, H, P.y)); cd.col.push(tint[0] * kk, tint[1] * kk, tint[2] * kk); }
      cd.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); } };
  const nt = lo ? 5 : 7;
  for (let i = 0; i < nt; i++) { const u = lerp(0.2, 0.93, i / (nt - 1)), y0 = H * u, Rt = H * 0.32 * Math.pow(1 - u, 0.85) + 0.55, m = lo ? 5 : 6 + floor(r() * 3), a0 = r() * TAU;
    for (let j = 0; j < m; j++) { const a = a0 + j / m * TAU + (r() - 0.5) * 0.5, L = Rt * (0.85 + 0.3 * r()), droop = 0.28 + 0.15 * r(), base = tAt(y0);
      D.set(cos(a), -droop, sin(a)).normalize(); S.crossVectors(D, up).normalize();
      if (!lo) bark.push(btube([base, base.clone().addScaledVector(D, L * 0.5), base.clone().addScaledVector(D, L).add(new T.Vector3(0, -L * 0.12, 0))], R0 * (1 - u) * 0.5 + 0.035, 0.02, 4));
      for (const [s, f] of lo ? [[0.7, 0.5]] : [[0.5, 0.4], [0.9, 0.32]]) { const c = base.clone().addScaledVector(D, L * s).add(new T.Vector3(0, -L * 0.12 * s * s + 0.08, 0)), rr_ = Math.min(1.25, max(0.32, L * f)) * (0.9 + 0.2 * r()); clumpAt(c.x, c.y, c.z, rr_, (0.9 + 0.2 * r()) * (j % 2 ? 0.94 : 1)); } } } // each limb carries two flattened clumps of needles: tiers of painted puffs, widest at the foot
  { const top = tAt(H); clumpAt(top.x, top.y - 0.4, top.z, 0.55, 1.05); clumpAt(top.x, top.y - 1.2, top.z, 0.75, 1.0); }
  const cards = new T.BufferGeometry(); cards.setAttribute('position', new T.Float32BufferAttribute(cd.pos, 3)); cards.setAttribute('normal', new T.Float32BufferAttribute(cd.nor, 3)); cards.setAttribute('uv', new T.Float32BufferAttribute(cd.uv, 2)); cards.setAttribute('color', new T.Float32BufferAttribute(cd.col, 3)); cards.setAttribute('cen', new T.Float32BufferAttribute(cd.cen, 4)); cards.setIndex(cd.idx);
  const trunk = merge(bark.map(g => done(paintV(g, v => { const k = 0.7 + 0.3 * sm(-0.4, 4, v.y); return [0.13 * k, 0.085 * k, 0.055 * k]; }))));
  return { leaf: null, cards, trunk, trunkLo: trunk, rad: R0 * 1.2, pine: true, needle: false, anime: true, ntex: 1, leanA: la, sty: 1 };
}
export function branchTree(seed, form, tint, lo = false, hue = [1, 1, 1], geoLeaf = false) {
  if (form == 'pine') return needlePine(seed, tint, lo);
  const F = FORMS[form], r = rng(seed * 61 + 17), up = new T.Vector3(0, 1, 0), bark = [], clumps = [], WT = form != 'bush', BIRCH = form == 'column' || form == 'young'; /* BIRCH: pale bark with dark marks, as the Witness' birch woods */ // WT: the Witness-style broadleaf (thick sculpted trunk, solid crown masses)
  const side = lo ? 5 : 8, rnd = (a, b) => a + (b - a) * r();
  const perp = d => { const a = Math.abs(d.y) < 0.9 ? up : new T.Vector3(1, 0, 0); return new T.Vector3().crossVectors(d, a).normalize(); };
  // a limb: a polyline that bends a little at every step and tends up (or, for the cloud pine's limbs, out level)
  const limb = (p, dir, len, r0, r1, flare = 0, sd = 0, pdir = null, pr = 0) => { const n = Math.max(lo ? 3 : 5, Math.ceil(len / (lo ? 1.4 : 0.5))), pts = [p.clone()], d = dir.clone(), ax = perp(d).applyAxisAngle(d, r() * TAU), bendK = F.bend * (0.6 + 0.8 * r()), dd = new T.Vector3(), PD = WT && !lo && pdir;
    for (let i = 1; i <= n; i++) { d.applyAxisAngle(ax, bendK / n * 2.2 * (r() < 0.5 ? 1 : 0.6)); d.y += F.up / n; d.normalize(); const st = PD ? dd.copy(pdir).lerp(d, sm(0, 0.45, i / n)).normalize() : d; /* (a branch leaves along its parent and swings out to its own way: a fork, not a stick pushed into a pipe) */ const q0 = pts[pts.length - 1], sub = flare && i <= 2 && !lo ? 3 : 1; for (let k = 1; k <= sub; k++) pts.push(q0.clone().addScaledVector(st, len / n * k / sub)); }
    if (WT && !lo && pts.length > 2) { const cv = new T.CatmullRomCurve3(pts.slice()), m = Math.round(pts.length * (r0 > 0.2 ? 1.5 : 1.1)), sm_ = []; for (let i = 0; i <= m; i++) sm_.push(cv.getPoint(i / m)); pts.splice(0, pts.length, ...sm_); } // limbs flow in curves, not bent pipes
    const nn = pts.length - 1;
    bark.push([btube(pts, r0, r1, sd || (WT && !lo ? (r0 > 0.22 ? 8 : r0 > 0.1 ? 6 : 4) : side), flare, WT && r0 > 0.12 ? (form == 'old' ? 0.2 : 0.06) : 0, WT && r1 > 0.05, PD && pr > r0 ? pr / r0 - 1 : 0, max(0.25, pr * 3)), r0]); return { end: pts[nn], dir: d, pts }; };
  const clump = (c, rad) => { clumps.push([c.clone(), rad, r(), r(), r(), r(), r()]); };
  // the trunk
  const tl = rnd(...F.tl) * (WT ? { camphor: 1.05, round: 1.15, multi: 1.1, lean: 1.1, young: 2.1, autumn: 0.95 }[form] || 1 : 1), la = r() * TAU, /* (WT: clear boles under a high crown, as in the Witness' woods) */ lean = F.lean * (0.6 + 0.6 * r()), d0 = new T.Vector3(sin(lean) * cos(la), cos(lean), sin(lean) * sin(la)).normalize(), R0 = F.tr * (WT ? 0.68 + 0.64 * r() : 0.85 + 0.3 * r()) /* (WT: trunks of many girths) */ * (WT ? (BIRCH ? 1.5 : form == 'old' ? 1.5 : form == 'cloud' ? 0.95 : 1.05) : 1) /* (stout trunks: the trees of The Witness stand on thick, characterful boles) */;
  const trunk = limb(new T.Vector3(0, -0.4, 0), d0, tl + 0.4, R0, R0 * (F.side ? 0.25 : 0.68), F.roots ? 1.1 : form == 'young' ? 0.35 : 0.75);
  // surface roots: a few run out from the collar and dive into the soil, so the tree grips the ground instead of standing in it like a post
  { const nr = form == 'bush' ? 0 : form == 'young' ? 3 : F.roots ? 6 : 3 + floor(r() * 3), a0 = r() * TAU; for (let k = 0; k < nr; k++) { const a = a0 + k / nr * TAU + (r() - 0.5) * 0.7, L = R0 * (F.roots ? 2.4 : WT ? 2.0 : 3.4) * (0.75 + 0.5 * r()), h0 = R0 * (F.roots ? 0.7 : WT ? 0.55 : 0.8), c = cos(a), sn = sin(a), bend = (r() - 0.5) * 0.9; if (lo) continue;
    const rt = (u, y) => { const aa = a + bend * u; return new T.Vector3(cos(aa) * L * u, y, sin(aa) * L * u); }; bark.push([btube([new T.Vector3(c * R0 * 0.55, h0, sn * R0 * 0.55), rt(0.3, h0 * 0.4), rt(0.6, 0.06), rt(1, -0.25)], R0 * (form == 'young' ? 0.75 : 0.5), R0 * (form == 'young' ? 0.2 : 0.1), 5), 0]); } } /* each root sweeps sideways as it runs out and sinks */
  if (F.side) { // a leader with side limbs along it (tall narrow trees, cloud pines)
    const n = F.side * (F.whorl || 1); for (let kk = 0; kk < n; kk++) { const k = floor(kk / (F.whorl || 1)), u = lerp(F.u0 || 0.35, 0.92, k / (F.side - 1)) + (r() - 0.5) * 0.03, pi = Math.min(trunk.pts.length - 1, Math.round(u * (trunk.pts.length - 1))), p = trunk.pts[pi], a = F.whorl ? kk % F.whorl / F.whorl * TAU + k * 1.1 + (r() - 0.5) * 0.7 : k * 2.4 + r() * 0.8; /* whorls: several limbs from one level, as on a pine */
      const dir = d0.clone().applyAxisAngle(perp(d0).applyAxisAngle(d0, a), F.ang[0] * (0.8 + 0.3 * r())), L = tl * F.lk[0] * (1.15 - (F.lk1 || 0.6) * u) * (0.8 + 0.4 * r());
      if (dir.y < 0.08) { dir.y = 0.08; dir.normalize(); } const b = limb(p, dir, L, R0 * (1 - u) * 0.55 + 0.04, 0.04, 0, F.needle ? 5 : 0); if (b.end.y < Math.max(1.2, tl * 0.42)) { bark.pop(); continue; } /* a limb that bent down low is not grown at all: a cloud pine's lower bole stays bare */ clump(b.end, rnd(...F.cr) * (1.1 - (F.ct || 0.35) * u)); if (F.base) clump(b.pts[1], rnd(...F.cr) * (0.95 - F.ct * u)); /* a tuft where the limb leaves the trunk fills the tier */ if (F.mid && L > 1.6 && u < 0.62) clump(b.pts[Math.floor(b.pts.length / 2)], rnd(...F.cr) * (1.05 - (F.ct || 0.3) * u)); } /* (conifers taper: the tufts shrink up the tree) */
    clump(trunk.end, rnd(...F.cr) * (F.top ? 0.9 : 0.8)); }
  else { // repeated forking
    // WT: a fork as a tree grows one: a leader carries on near the parent's line, the side limbs are thinner and leave it a little
    // below its end, each from its own height, and no child is thicker than the parent where it leaves (sum of squares), so a fork
    // flows on instead of three pipes of the trunk's girth bursting from one point
    const grow = (p, dir, len, rr, lv, pp) => { if (lv >= F.lv) { clump(p, rnd(...F.cr)); return; }
      const nf = F.forks[lv] + (r() < 0.3 ? 1 : 0) - (r() < 0.2 ? 1 : 0), a0 = r() * TAU, ax0 = perp(dir);
      for (let k = 0; k < max(1, nf); k++) { const az = a0 + k / max(1, nf) * TAU + (r() - 0.5) * 0.8, ax = ax0.clone().applyAxisAngle(dir, az), lead = WT && k == 0 && (form == 'young' || form == 'lean'), /* (a leader only in the narrow, excurrent forms: the spreading ones divide into a few great limbs) */ nd = dir.clone().applyAxisAngle(ax, F.ang[lv] * (0.75 + 0.5 * r()) * (lead ? 0.4 : 1));
        if (form == 'multi' && lv == 0) nd.y = Math.max(nd.y, 0.8); nd.normalize();
        const end = lead || k == 0, at = WT && !end && pp && pp.length > 4 ? pp[Math.round((pp.length - 1) * (0.72 + 0.2 * r()))] : p, r0 = WT ? rr * (lead ? 1 : k == 0 ? 0.82 : lv == 0 ? 0.7 : 0.6) : rr; /* (one limb always carries on from the parent's end, so no bare stub stands above the side limbs) */ /* (the leader takes up the parent's girth where it ends, so no flat stump shows at the fork) */
        const L = len * F.lk[lv] * (0.75 + 0.5 * r()) * (lead ? 1.1 : 1), b = limb(at, nd, L, r0, r0 * (WT && lv + 1 >= F.lv ? 0.22 : 0.6), 0, 0, dir, rr * (at === p ? 1 : 0.8)); /* (a limb that carries on from the parent's end starts at the parent's full girth there and narrows to its own: no ring of a step at the fork) */ /* (the outermost limbs taper away to twigs: no cut stub shows past the leaves) */
        if (F.fill && lv == F.lv - 1) clump(b.pts[Math.floor(b.pts.length * 0.45)].clone().add(new T.Vector3(0, 0.3, 0)), rnd(...F.cr) * 0.85); // more foliage along the outer limbs: one continuous crown, not balls on sticks
        if (F.pads && lv == F.lv - 1) { const mid = b.pts[Math.floor(b.pts.length / 2)]; clump(mid.clone().add(new T.Vector3(0, 0.25, 0)), rnd(...F.cr) * 0.75); } // layered pads along the outer limbs
        grow(b.end, b.dir, L, WT ? r0 * 0.6 : rr * 0.64, lv + 1, b.pts); } };
    grow(trunk.end, trunk.dir, form == 'multi' ? 0.55 : tl, WT ? R0 * (F.side ? 0.25 : 0.68) : R0 * (F.stem || 0.66), 0, trunk.pts); }
  // foliage masses: a main soft blob and a few smaller ones bulging from it; flattened into pads for maples and cloud pines;
  // lit on top, shaded underneath, each mass a slightly different green so the crown reads as separate clumps
  let top = 0; for (const [c, rad] of clumps) top = Math.max(top, c.y + rad);
  // the whole crown as one soft volume (the way Witness-style trees take their normals from a proxy blob round the crown): every
  // leaf card and far mass is lit by the normal of this ellipsoid, leaning outward and up, so the tree shades as one form
  const cMin = new T.Vector3(1e9, 1e9, 1e9), cMax = new T.Vector3(-1e9, -1e9, -1e9); for (const [c, rad] of clumps) { const fy = rad * F.fl; cMin.min(new T.Vector3(c.x - rad, c.y - fy * 0.6, c.z - rad)); cMax.max(new T.Vector3(c.x + rad, c.y + fy * 1.6, c.z + rad)); }
  const cC = cMin.clone().add(cMax).multiplyScalar(0.5), cA = cMax.clone().sub(cMin).multiplyScalar(0.5).max(new T.Vector3(0.5, 0.5, 0.5));
  const crownN = (x, y, z, o) => o.set((x - cC.x) / (cA.x * cA.x), (y - cC.y) / (cA.y * cA.y) + 0.35 / cA.y, (z - cC.z) / (cA.z * cA.z)).normalize();
  const crownK = y => WT ? 0.66 + 1.0 * sm(-1.0, 1.0, (y - cC.y) / cA.y) : 0.74 + 0.4 * sm(-0.85, 0.95, (y - cC.y) / cA.y); // lit crown top, dark underside: the crown reads as one solid volume
  // near: each mass is a darker soft core wrapped in a shell of leaf-cluster cards standing a little proud of it, so the outline is
  // leafy rather than a smooth balloon; the cards take the normals of the mass, so the crown still shades as one soft volume.
  // Far: the plain soft masses (the cards would only shimmer, and cost triangles)
  const leafP = [], cd = { pos: [], nor: [], uv: [], col: [], idx: [], cen: [] }, rc = rng(seed * 97 + 5), P_ = new T.Vector3(), N_ = new T.Vector3(), S_ = new T.Vector3(), U_ = new T.Vector3(), Q_ = new T.Vector3();
  clumps.forEach(([c, rad, a, b, e, f, g2], i) => { const fl = F.fl * (0.85 + 0.3 * a), hv = 0.9 + 0.2 * b;
    const blobs = [[0, 0, 0, 1], [(e - 0.5) * 0.4, 0.55, (f - 0.5) * 0.4, 0.62]]; for (let k = 0; k < (WT && F.topi ? 1 : F.sub); k++) { const az = e * TAU + k / F.sub * TAU, dr = 0.6 + 0.2 * f; blobs.push([cos(az) * dr, (g2 - 0.2) * 0.45, sin(az) * dr, 0.58 + 0.2 * ((k * 0.37 + f) % 1)]); } // a lumpy mass: a crown bulge on top and lobes round the rim
    const shade = (v, dk) => { const k = crownK(v.y) * hv * dk; /* luminous crowns: a gentle fall from the lit top to the underside of the whole crown */ return [tint[0] * k * hue[0], tint[1] * k * hue[1], tint[2] * k * hue[2]]; };
    blobs.forEach(([ox, oy, oz, s], j) => { if (lo && j > 1) return; if (j == 1 && F.pads) s *= 0.8; if (lo) s *= j == 0 ? 1.15 : 1;
      const cx = c.x + ox * rad, cy = c.y + oy * rad * fl + rad * fl * 0.25, cz = c.z + oz * rad, R_ = rad * s;
      if (false) { const g = softBlob(R_ * (F.topi ? (j ? 0.95 : 0.92) : 0.86), lo ? 1 : 2, F.topi ? 0.07 : 0.1, seed * 7 + i * 3 + j); /* natural crowns: one soft mass per lobe */ /* (coarse: the crown's normals smooth it, the cards hide its outline) */ g.scale(1, fl, 1); g.translate(cx, cy, cz); const d = done(paintV(g, v => shade(v, 1))), pp = d.attributes.position, nn = d.attributes.normal;
        for (let k = 0; k < pp.count; k++) { crownN(pp.getX(k), pp.getY(k), pp.getZ(k), Q_); Q_.lerp(V.set(nn.getX(k), nn.getY(k), nn.getZ(k)), 0.15).normalize(); nn.setXYZ(k, Q_.x, Q_.y, Q_.z); } leafP.push(d); } // a solid mass, shaded as part of the whole crown
      const sz = Math.max(0.75, R_ * (lo ? 1.05 : 0.8)), nS = Math.max(lo ? 7 : 10, Math.round(4 * PI * R_ * R_ * (0.45 + 0.55 * fl) / (sz * sz) * (lo ? 0.75 : WT ? (F.topi ? 0.8 : 1.5) : 0.95))), nC = nS + (lo || (WT && F.topi) ? 0 : Math.round(nS * 0.6)), ph0 = rc() * TAU, airy = WT && !F.topi ? (form == 'autumn' || form == 'maple' ? 0.02 : -0.08) : -9; /* see-through crowns: the foliage parts in many places */ /* the far version: the same crown in fewer, larger cards */ /* an open shell of cards and a looser layer inside: no solid core, sky shows through */
      if (j == 0 && !lo && !F.needle && !WT) for (let k = 0; k < 4; k++) { /* (not in the clump crowns: loose twigs floated in the gaps) */ const az = rc() * TAU, el = (rc() - 0.3) * 1.2, L = R_ * (0.7 + 0.25 * rc()), e2 = new T.Vector3(cos(az) * cos(el), sin(el) * fl, sin(az) * cos(el)); bark.push([btube([new T.Vector3(c.x, c.y - rad * 0.2, c.z), new T.Vector3(cx + e2.x * L * 0.5, cy + e2.y * L * 0.5 + 0.1, cz + e2.z * L * 0.5), new T.Vector3(cx + e2.x * L, cy + e2.y * L, cz + e2.z * L)], 0.06, 0.02, 4), 0]); } /* twigs reaching into the mass, seen through the gaps */
      for (let q = 0; q < (WT ? 0 : nC); q++) { const inner = q >= nS, qq = inner ? q - nS : q, nn_ = inner ? nC - nS : nS, zz = Math.max(-1, Math.min(1, 1 - 2 * (qq + 0.5) / nn_ + (rc() - 0.5) * 0.6 / nn_)), az = ph0 + qq * 2.39996 + (rc() - 0.5) * 0.5 + (inner ? 1.3 : 0), sq = Math.sqrt(1 - zz * zz), dep = inner ? 0.35 + 0.35 * rc() : WT ? (F.topi ? 0.9 : 0.84) + 0.16 * rc() : 0.72 + 0.26 * rc(); /* spread evenly over the mass (a Fibonacci sphere, a little jittered), so no bald patch shows the core */ N_.set(sq * cos(az), zz, sq * sin(az)); // a point on the mass's ellipsoid, the card set a little proud of it
        P_.set(cx + N_.x * R_ * dep, cy + N_.y * R_ * fl * dep, cz + N_.z * R_ * dep); if (noise(P_.x * 0.55 + seed, P_.y * 0.55, P_.z * 0.55) < airy - (inner ? 0.1 : 0)) continue; // (natural crowns: the foliage parts here and there, and sky and branches show)
        const en = Q_.set((P_.x - cx) / (R_ * R_), (P_.y - cy) / (R_ * R_ * fl * fl), (P_.z - cz) / (R_ * R_)).normalize(); N_.copy(en).add(Q_.set(rc() - 0.5, rc() - 0.5, rc() - 0.5).multiplyScalar(0.55)).normalize();
        S_.set(N_.y, -N_.x, 0); if (S_.lengthSq() < 1e-4) S_.set(1, 0, 0); S_.normalize(); U_.crossVectors(N_, S_); const roll = rc() * TAU, ss = sz * (0.8 + 0.4 * rc()) / 2, cr = cos(roll) * ss, sr = sin(roll) * ss;
        const sx = [S_.x * cr + U_.x * sr, S_.y * cr + U_.y * sr, S_.z * cr + U_.z * sr], ux = [U_.x * cr - S_.x * sr, U_.y * cr - S_.y * sr, U_.z * cr - S_.z * sr], b0 = cd.pos.length / 3, dk = (inner ? (WT ? 0.74 : 0.9) : 1) * (WT ? 1.08 : 1); /* no per-card jitter: a crown is one even wash (WT: the cards' leaves average a little under white: lift them to the core's tone) */
        for (const [aa, bb, u, v] of [[-1, 1, 0, 1], [1, 1, 1, 1], [1, -1, 1, 0], [-1, -1, 0, 0]]) { const px = P_.x + sx[0] * aa + ux[0] * bb, py = P_.y + sx[1] * aa + ux[1] * bb, pz = P_.z + sx[2] * aa + ux[2] * bb;
          crownN(px, py, pz, Q_); cd.pos.push(px, py, pz); cd.nor.push(Q_.x, Q_.y, Q_.z); cd.uv.push(u, v); cd.col.push(...shade(V.set(px, py, pz), dk)); }
        cd.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); } }); });
  // natural crowns, as the painted backgrounds of animated films (and The Witness) draw them: the foliage is never drawn leaf by leaf;
  // each mass is a cluster of clumps, every clump a ball of flat painted colour lit on its own (bright on top, dark beneath, a soft
  // terminator) with a leafy, scalloped outline. A clump is a few cards standing on its sphere, with that sphere's normals
  if (WT) { const B = new T.Vector3(), TP = F.topi || F.shrub ? 1 : 0, /* a clipped tree: the same clumps, packed tight into smooth pads */ Nn = new T.Vector3(), Sx = new T.Vector3(), Ux = new T.Vector3(), cr = new T.Vector3();
    const sub = []; clumps.forEach(([c, rad, a, b, e, f, g2], i) => { const fl = F.fl * (0.85 + 0.3 * a), cy = c.y + rad * fl * 0.25, n = lo ? 3 : (TP ? 6 : 7) + floor(rad * 3), ph = rc() * TAU; /* many smallish clumps, loosely packed: the crown reads as clumps with sky between them, not a few balls */
      sub.push([c.x, cy + rad * fl * 0.15, c.z, rad * (lo ? 0.62 : 0.5)]);
      for (let q = 0; q < n; q++) { const zz = (0.85 - 1.45 * (q + 0.5) / n) * (F.pads ? 0.45 : 1), az = ph + q * 2.39996, sq = Math.sqrt(max(0, 1 - zz * zz)), d = rad * (lo ? 0.5 : TP ? 0.45 : 0.62 + 0.14 * rc()) * (F.pads ? 1.12 : 1); /* (pads: the clumps spread in a flat layer) */
        sub.push([c.x + sq * cos(az) * d, cy + zz * d * fl, c.z + sq * sin(az) * d, rad * (lo ? 0.42 + 0.14 * rc() : TP ? 0.46 + 0.06 * rc() : 0.3 + 0.12 * rc())]); } });
    // geoLeaf (the nearest trees): every leaf a little pointed oval of real geometry (4 triangles), no texture at all, so its edge is
    // crisp at any distance; laid in a shell round the clump's ball, facing out with a tilt, the long axis drooping outward
    if (geoLeaf) for (const [x, y, z, r_] of sub) { const depth = sm(0.2, 1.05, hypot((x - cC.x) / cA.x, (y - cC.y) / cA.y, (z - cC.z) / cA.z)), dk = (0.5 + 0.5 * depth) * (0.94 + 0.12 * rc()), nl = Math.round(LEAFN * (0.6 + 0.8 * r_)), ph = rc() * TAU;
      for (let q = 0; q < nl; q++) { const zz = 1 - 2 * (q + 0.5) / nl, az = ph + q * 2.39996, sq = Math.sqrt(max(0, 1 - zz * zz)); Nn.set(sq * cos(az), zz, sq * sin(az)); const rr_ = r_ * (0.62 + 0.38 * Math.sqrt(rc()));
        B.set(x, y, z).addScaledVector(Nn, rr_); Q_.set(rc() - 0.5, rc() - 0.5, rc() - 0.5).multiplyScalar(1.1).add(Nn).normalize(); // the leaf's face: outward, tilted
        Sx.set(Nn.x, -0.6, Nn.z); Sx.addScaledVector(Q_, -Sx.dot(Q_)); if (Sx.lengthSq() < 1e-4) Sx.set(1, 0, 0); Sx.normalize().applyAxisAngle(Q_, (rc() - 0.5) * 2.2); Ux.crossVectors(Q_, Sx); // its long axis: out and down, swung at random
        const L = LEAFL * (0.8 + 0.4 * rc()) * (0.75 + 0.5 * r_), Wd = L * 0.42, b0 = cd.pos.length / 3, k = dk * (0.9 + 0.2 * sm(cC.y - cA.y, cC.y + cA.y, B.y)) * (0.96 + 0.08 * rc());
        for (const [u, v] of [[0, 0], [0.32, 0.5], [0.32, -0.5], [0.7, 0.4], [0.7, -0.4], [1, 0]]) { const px = B.x + Sx.x * (u - 0.35) * L + Ux.x * v * Wd, py = B.y + Sx.y * (u - 0.35) * L + Ux.y * v * Wd, pz = B.z + Sx.z * (u - 0.35) * L + Ux.z * v * Wd;
          crownN(px, py, pz, cr); cd.pos.push(px, py, pz); cd.nor.push(cr.x, cr.y, cr.z); cd.uv.push(u, v + 0.5); cd.cen.push(x, y, z, r_); cd.col.push(tint[0] * k * hue[0], tint[1] * k * hue[1], tint[2] * k * hue[2]); }
        cd.idx.push(b0, b0 + 1, b0 + 2, b0 + 1, b0 + 3, b0 + 2, b0 + 2, b0 + 3, b0 + 4, b0 + 3, b0 + 5, b0 + 4); } }
    else for (const [x, y, z, r_] of sub) { const depth = sm(0.2, 1.05, hypot((x - cC.x) / cA.x, (y - cC.y) / cA.y, (z - cC.z) / cA.z)), dk = (0.72 + 0.28 * depth) * (0.96 + 0.08 * rc()), nk = lo ? 4 : 5, ph = rc() * TAU; /* (five cards a clump: as full a ball, a third less overdraw) */
      for (let q = 0; q < nk; q++) { const zz = 1 - 2 * (q + 0.5) / nk, az = ph + q * 2.39996, sq = Math.sqrt(max(0, 1 - zz * zz)); Nn.set(sq * cos(az), zz, sq * sin(az));
        B.set(x, y, z).addScaledVector(Nn, r_ * 0.55); Sx.set(Nn.z, 0, -Nn.x); if (Sx.lengthSq() < 1e-4) Sx.set(1, 0, 0); Sx.normalize(); Ux.crossVectors(Nn, Sx); const sz = r_ * 1.25, rot = rc() * TAU, cR = cos(rot) * sz, sR = sin(rot) * sz, b0 = cd.pos.length / 3;
        for (const [aa, bb, u, v] of [[-1, 1, 0, 1], [1, 1, 1, 1], [1, -1, 1, 0], [-1, -1, 0, 0]]) { const px = B.x + (Sx.x * cR + Ux.x * sR) * aa + (Ux.x * cR - Sx.x * sR) * bb, py = B.y + (Sx.y * cR + Ux.y * sR) * aa + (Ux.y * cR - Sx.y * sR) * bb, pz = B.z + (Sx.z * cR + Ux.z * sR) * aa + (Ux.z * cR - Sx.z * sR) * bb;
          crownN(px, py, pz, Q_); /* the crown's normal: the whole crown has one terminator, each clump bulging from it (the shader adds the clump's own ball) */ cd.pos.push(px, py, pz); cd.nor.push(Q_.x, Q_.y, Q_.z); cd.uv.push(u, v); cd.cen.push(x, y, z, r_);
          const k = dk * (0.9 + 0.2 * sm(cC.y - cA.y, cC.y + cA.y, py)); cd.col.push(tint[0] * k * hue[0], tint[1] * k * hue[1], tint[2] * k * hue[2]); }
        cd.idx.push(b0, b0 + 2, b0 + 1, b0, b0 + 3, b0 + 2); } } }
  let cards = null; if (cd.idx.length) { cards = new T.BufferGeometry(); cards.setAttribute('position', new T.Float32BufferAttribute(cd.pos, 3)); cards.setAttribute('normal', new T.Float32BufferAttribute(cd.nor, 3)); cards.setAttribute('uv', new T.Float32BufferAttribute(cd.uv, 2)); cards.setAttribute('color', new T.Float32BufferAttribute(cd.col, 3)); if (cd.cen.length) cards.setAttribute('cen', new T.Float32BufferAttribute(cd.cen, 4)); cards.setIndex(cd.idx); }
  const rb = rng(seed * 13 + 7); let trunkG = merge(bark.map(([g]) => done(paintV(g, v => { const u = sm(-0.4, 5, v.y), k = 0.66 + 0.42 * u; if (BIRCH) { const m = 1, f = sm(-0.4, 0.6, v.y); /* (the black marks are drawn per pixel: see BIRCH_MARKS) */ return [lerp(0.1, 0.62, f) * m, lerp(0.09, 0.6, f) * m, lerp(0.08, 0.55, f) * m]; } return WT ? [lerp(0.11, 0.17, u) * k, lerp(0.075, 0.11, u) * k, lerp(0.05, 0.07, u) * k] : [lerp(0.1, 0.16, u) * k, lerp(0.075, 0.1, u) * k, lerp(0.07, 0.065, u) * k]; })))); /* (WT: near-black bark, as the trunks of The Witness) */ // dark trunks and limbs, painted from a cool dark foot to a warmer top

  let leafG = leafP.length ? merge(leafP) : null; if (WT) { const S = form == 'young' ? 1.15 : 1.3; for (const g of [leafG, cards, trunkG]) if (g) g.scale(S, S, S); const ce = cards?.attributes.cen; if (ce) { for (let k = 0; k < ce.array.length; k++) ce.array[k] *= S; ce.needsUpdate = true; } } /* (the clump centres and radii scale with the cards)*/ // big trees, as in The Witness
  return { leaf: leafG, cards, trunk: trunkG, trunkLo: trunkG, rad: Math.max(0.25, R0 * 1.1), pine: form == 'cloud' || form == 'pine', needle: !!F.needle, leanA: la, painted: WT, anime: WT, ntex: geoLeaf ? 2 : form == 'cloud' ? 1 : F.shrub ? 5 : 0, sty: 1 };
}

// a boulder cut into a few big flat planes: points spread evenly over a squat ellipsoid (so no needle-sharp corner), the top a
// little flattened; warm grey stone, its upper faces lit, its sides a shade darker
// a block of a cliff's bed: a tall, roughly cut box ([-1, 1] on each axis), its edges chamfered off at uneven widths and its top a
// little narrower, so stacked side by side up a slope they read as courses of rock; painted a neutral grey (each instance is tinted)
export function cliffBlock(seed) {
  const r = rng(seed * 71 + 3), pts = [];
  const sx_ = (r() - 0.5) * 0.22, sz_ = -0.1 - 0.16 * r(); // (a gentle fall only: thick, blunt beds, not crystal spikes) // the top slopes: down toward the front and to one side, so the blocks' tops never line up level
  for (const X of [-1, 1]) for (const Y of [-1, 1]) for (const Z of [-1, 1]) { const tp = Y > 0 ? 0.84 + 0.1 * r() : 1, k = 0.22 + 0.16 * r(), hx = X * tp * (0.94 + 0.12 * r()), hy = Y > 0 ? 0.92 + 0.08 * r() + sx_ * X + sz_ * (Z + 1) * 0.5 : -1, hz = Z * tp * (0.9 + 0.2 * r());
    for (const [ex, ey, ez] of [[k, 0, 0], [0, k * 0.8, 0], [0, 0, k * 1.4]]) pts.push(new T.Vector3(hx - X * ex, hy - Y * ey, hz - Z * ez)); }
  let g = new ConvexGeometry(pts); g.deleteAttribute('uv'); g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals();
  const P = g.attributes.position, c = new Float32Array(P.count * 3), A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), N = new T.Vector3();
  for (let i = 0; i < P.count; i += 3) { A.fromBufferAttribute(P, i); B.fromBufferAttribute(P, i + 1); C.fromBufferAttribute(P, i + 2); N.crossVectors(B.sub(A), C.sub(A)).normalize();
    const h = Math.abs(Math.sin(Math.round(N.x * 5) * 12.99 + Math.round(N.y * 5) * 78.23 + Math.round(N.z * 5) * 37.71 + seed) * 43758.5) % 1, w = h < 0.3 ? [1.06, 1.01, 0.9] : h > 0.72 ? [0.94, 0.98, 1.05] : [1, 1, 1], k = 0.5 * (0.88 + 0.2 * sm(-0.3, 0.9, N.y));
    for (let q = 0; q < 3; q++) c.set([k * w[0], k * w[1], k * w[2]], (i + q) * 3); }
  g.setAttribute('color', new T.BufferAttribute(c, 3)); return g;
}
// the birch's black marks, crisp-edged, drawn per pixel on the trunk material where the bark is birch white (vertex colours would smear
// them along the trunk): broad horizontal patches and thin lenticel dashes, fixed on the tree
export const BIRCH_MARKS = `
#ifdef USE_COLOR
  if (vColor.r > .45 && vColor.r - vColor.b < .12) { float hh_ = 260. - length(vWp.xy), ax_ = atan(vWp.x, -vWp.y) * 260.;
    float m1_ = smoothstep(.7, .72, vn_(vec3(ax_ * 3.2, hh_ * 7., vWp.z * 3.2))), m2_ = smoothstep(.78, .8, vn_(vec3(ax_ * 9., hh_ * 38., vWp.z * 9.) + 17.));
    diffuseColor.rgb *= 1. - .86 * max(m1_, m2_ * .8);}
#endif
`;
// scale clump cards with their clump centres and radii (the shader's ball and shadow lookups read them)
export function scaleCards(g, sx, sy = sx, sz = sx) { g.scale(sx, sy, sz); const ce = g.attributes.cen; if (ce) { const a = ce.array, k = Math.cbrt(sx * sy * sz); for (let i = 0; i < a.length; i += 4) { a[i] *= sx; a[i + 1] *= sy; a[i + 2] *= sz; a[i + 3] *= k; } ce.needsUpdate = true; } return g; }
export function facetRock(seed, np = 0) {
  // a boulder as The Witness draws them: a long, rounded stone (a squat, egg-like mass, wider one way than the other) cut into a few
  // dozen facets of uneven size, so it reads as worn rock, not a box; warm light grey, each facet only a shade off its neighbours
  const r = rng(seed * 59 + 7), pts = [], n = np || 22 + floor(r() * 10), sx = 1.2 + 0.45 * r(), sy = 0.68 + 0.22 * r(), sz = 0.9 + 0.25 * r(), l1 = r() * TAU, tone = r(); /* (np: a few corners only, for a split block of big flat planes) */
  for (let i = 0; i < n; i++) { const u = r() * 2 - 1, a = r() * TAU, s = Math.sqrt(1 - u * u), q = 0.9 + 0.14 * r() + 0.08 * sin(a * 2 + l1);
    pts.push(new T.Vector3(cos(a) * s * q * sx, Math.max(-0.25, u) * q * sy * (u > 0 ? 1 : 0.7), sin(a) * s * q * sz)); }
  let g = new ConvexGeometry(pts); g.deleteAttribute('uv'); g = g.index ? g.toNonIndexed() : g; g.computeVertexNormals();
  const P = g.attributes.position, c = new Float32Array(P.count * 3), A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), N = new T.Vector3();
  for (let i = 0; i < P.count; i += 3) { A.fromBufferAttribute(P, i); B.fromBufferAttribute(P, i + 1); C.fromBufferAttribute(P, i + 2); N.crossVectors(B.sub(A), C.sub(A)).normalize();
    const k = 0.8 + 0.22 * sm(-0.4, 0.9, N.y); // (no random per-triangle tint: each plane's light alone sets it apart)
    for (let q = 0; q < 3; q++) c.set([(0.235 + 0.02 * tone) * k, (0.214 + 0.015 * tone) * k, (0.176 + 0.01 * tone) * k], (i + q) * 3); } /* (a warm grey, of a piece with the buff limestone of the cliffs) */ /* a mid grey, as w07's stones: in the sun their tops are a warm light grey, not white */
  g.setAttribute('color', new T.BufferAttribute(c, 3)); g.translate(0, -0.08, 0); return g;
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
    diffuse: '{ vec2 dx_ = dFdx(vMapUv) * vec2(256., 128.), dy_ = dFdy(vMapUv) * vec2(256., 128.); diffuseColor.a *= 1. + .4 * max(0., .5 * log2(max(dot(dx_, dx_), dot(dy_, dy_)))); }' + EDGEFADE, // keep the fronds solid far off
    frag: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n#ifdef DOUBLE_SIDED\n normal *= faceDirection;\n#endif'); } }); }
export function fernClump(seed, tint) {
  const r = rng(seed * 71 + 3), pos = [], nor = [], uv = [], col = [], idx = [], n = 7 + floor(r() * 3), NS = 5;
  for (let f = 0; f < n; f++) { const a = f / n * TAU + (r() - 0.5) * 0.5, L = 1.0 + 0.45 * r(), W = 0.55 + 0.2 * r(), up = 0.5 + 0.25 * r(), b0 = pos.length / 3, dx = cos(a), dz = sin(a), kk = 0.8 + 0.35 * r();
    for (let s2 = 0; s2 <= NS; s2++) { const t = s2 / NS, hx = L * t * (0.75 + 0.25 * t), hy = up * L * (0.85 * Math.sin(t * Math.PI * 0.72) + 0.15 * t) + 0.05, ww = W * 0.5 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, t * 1.1))); /* each frond rises and arches over, its tip held well clear of the ground */
      for (const e of [-1, 1]) { pos.push(dx * hx - dz * ww * e, hy, dz * hx + dx * ww * e); nor.push(dx * 0.35, 1, dz * 0.35); uv.push(t, (e + 1) / 2); const k = kk * (0.6 + 0.45 * t); col.push(tint[0] * k, tint[1] * k, tint[2] * k); }
      if (s2 < NS) { const q = b0 + s2 * 2; idx.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); } } }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  { const nn = g.attributes.normal; for (let i = 0; i < nn.count; i++) { V.set(nn.getX(i), nn.getY(i), nn.getZ(i)).normalize(); nn.setXYZ(i, V.x, V.y, V.z); } } return g; }
