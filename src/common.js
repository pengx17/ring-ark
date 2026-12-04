import * as T from 'three';
import { uniform } from 'three/tsl';
import { toNode } from './tsl.js';
import { mergeGeometries, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const R = 260, W = 176, HW = W / 2, EYE = 1.7, PI = Math.PI, TAU = 2 * PI, WATER = -0.9, ALPHA = 58 * PI / 180;
export const LOW = typeof location != 'undefined' && (/[?&]low=1/.test(location.search) || (!/[?&]low=0/.test(location.search) && typeof matchMedia != 'undefined' && matchMedia('(pointer: coarse)').matches)); // phones and tablets get a lighter scene
export const BIGT = LOW && typeof innerWidth != 'undefined' && Math.min(innerWidth, innerHeight) >= 600; // a touch screen as large as a tablet's (or a phone unfolded): the light scene, but with the water's mirror and twice the pixels
export const { sin, cos, abs, max, min, floor, exp, hypot } = Math;

export function rng(seed) {
  return () => {
    seed |= 0; seed = seed + 0x6D2B79F5 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
export const sm = (a, b, x) => { x = min(1, max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x); };
export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (x, a, b) => min(b, max(a, x));
// a function of one number that remembers its last thousand answers (the river's course, width and level are asked for again and again at the same place)
export const memo = f => { const K = new Float64Array(1024).fill(NaN), V = new Float64Array(1024); return t => { const i = (t * 97531.7 | 0) & 1023; if (K[i] === t) return V[i]; const v = f(t); K[i] = t; return V[i] = v; }; };
export const wrap = a => a - TAU * Math.round(a / TAU);

const perm = new Uint8Array(512);
{
  const r = rng(1234), p = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = floor(r() * (i + 1)); [p[i], p[j]] = [p[j], p[i]]; }
  for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
}
const fade = t => t * t * t * (t * (t * 6 - 15) + 10);
const grad = (h, x, y, z) => { h &= 15; const u = h < 8 ? x : y, v = h < 4 ? y : h == 12 || h == 14 ? x : z; return ((h & 1) ? -u : u) + ((h & 2) ? -v : v); };
export function noise(x, y, z) {
  const X = floor(x) & 255, Y = floor(y) & 255, Z = floor(z) & 255;
  x -= floor(x); y -= floor(y); z -= floor(z);
  const u = fade(x), v = fade(y), w = fade(z);
  const A = perm[X] + Y, AA = perm[A] + Z, AB = perm[A + 1] + Z, B = perm[X + 1] + Y, BA = perm[B] + Z, BB = perm[B + 1] + Z;
  return lerp(
    lerp(lerp(grad(perm[AA], x, y, z), grad(perm[BA], x - 1, y, z), u), lerp(grad(perm[AB], x, y - 1, z), grad(perm[BB], x - 1, y - 1, z), u), v),
    lerp(lerp(grad(perm[AA + 1], x, y, z - 1), grad(perm[BA + 1], x - 1, y, z - 1), u), lerp(grad(perm[AB + 1], x, y - 1, z - 1), grad(perm[BB + 1], x - 1, y - 1, z - 1), u), v), w);
}
export function fbm(x, y, z, oct = 4) {
  let a = 0.5, s = 0;
  for (let i = 0; i < oct; i++) { s += a * noise(x, y, z); x *= 2.03; y *= 2.03; z *= 2.03; a *= 0.5; }
  return s;
}

export const ORBS = []; // the round things hung and set about the land: {p, r} (eyes.js)
export const P = (t, z, h, o = new T.Vector3()) => o.set((R - h) * sin(t), -(R - h) * cos(t), z);
const _q = new T.Quaternion(), _q2 = new T.Quaternion(), _v = new T.Vector3(), _s = new T.Vector3();
export const AX = new T.Vector3(1, 0, 0), AY = new T.Vector3(0, 1, 0), AZ = new T.Vector3(0, 0, 1);
export function frame(t, z, h, yaw = 0, s = 1, o = new T.Matrix4()) {
  P(t, z, h, _v);
  _q.setFromAxisAngle(AZ, t).multiply(_q2.setFromAxisAngle(AY, yaw));
  return o.compose(_v, _q, _s.set(s, s, s));
}

// where the light comes from: the star in the middle of the drum, leaning a little (metres along the ring, and across it, for every metre down), so that it
// lights walls and throws shadows a man can see; it is always day
export const LEAN = [0.52, 0.34];
export const sunAtP = (p, o) => { const l = Math.hypot(p.x, p.y) || 1e-4, n = Math.hypot(p.x, p.y, p.z) || 1; return o.set(-p.x / n - p.y / l * LEAN[0], -p.y / n + p.x / l * LEAN[0], -p.z / n + LEAN[1]).normalize(); };
// the river's level round the ring (its height over WATER; filled when the land is built), for the shaders
export const liftTex = (() => { const t = new T.DataTexture(new Uint16Array(2048), 2048, 1, T.RedFormat, T.HalfFloatType); t.wrapS = T.RepeatWrapping; t.magFilter = t.minFilter = T.LinearFilter; return t; })();
// the shared uniforms (TSL uniform nodes; .value reads and writes)
export const U = {
  uSun: uniform(new T.Vector3(1, 0, 0)), uLamps: uniform(0), /* (1 while any lamp burns: see lampGate) */ uSunS: uniform(new T.Vector3(1, 0, 0)), /* (uSunS: the same sun without the steps, for the worlds outside) */ uFogK: uniform(0),
  uBounce: uniform(typeof location != 'undefined' ? +(new URLSearchParams(location.search).get('bk') ?? 0.34) : 0.34), uTime: uniform(0), uBloom: uniform(0), uB0: uniform(new T.Vector3(0.085, 0.004, 0.006)), uB1: uniform(new T.Vector3(0.33, 0.012, 0.013)), uB2: uniform(new T.Vector3(0.60, 0.040, 0.026)), uBS: uniform(new T.Vector3(1.1, 0.9, 1.0)), uBL: uniform(new T.Vector3(0.40, 0.030, 0.022)), uP0: uniform(new T.Vector3(0.34, 0.012, 0.012)), uP1: uniform(new T.Vector3(0.78, 0.075, 0.035)), /* (the red the trees turn: deep, middle, light; its shade; the fallen leaves; the leaves in the air) */ /* (the blossom: 0 none, 1 on every tree) */ uFill: uniform(new T.Vector4()), uFillZ: uniform(0), /* (the light in the water of the figure: the pool's lit radius, how far down the river (the angle), how bright, the answer to the pointer) */ uAlp: uniform(0), uCamDay: uniform(1), uFogDay: uniform(new T.Color(0.52, 0.6, 0.6)), uFogNight: uniform(new T.Color(0.012, 0.02, 0.035)), uEye: uniform(new T.Vector3()),
};

// a material with its options, as a node material (tsl.js): key, sky, noRim, night, macro, real, noMist, sway: [k, gust], translucent, directK / indirectK, tsl: { color, opacity, position, normal, emissive, setup }
export function patch(m, o = {}) { m.userData.patch = o; return toNode(m, o); }
export function setColor(g, c) {
  const n = g.attributes.position.count, a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { a[i * 3] = c[0]; a[i * 3 + 1] = c[1]; a[i * 3 + 2] = c[2]; }
  g.setAttribute('color', new T.BufferAttribute(a, 3));
  return g;
}
// smooth shading with creases: curved surfaces, edges kept only where faces meet at a real angle
export const crease = (g, deg = 48) => toCreasedNormals(g, deg / 57.3);
// (an array done with gives its room back at once: left to the browser's own collecting, a phone's page grew to 1.9 GB while loading)
export const letGo = a => { try { if (a?.buffer?.byteLength) a.buffer.transfer?.(0); } catch (e) {} };
export function merge(list, spent = false, keepUV = true, keepIdx = false) {
  const hasIdx = keepIdx && list.some(g => g.index);
  const out = list.map(g => {
    if (hasIdx) {
      if (!g.index) { const n = g.attributes.position.count, ix = n < 65535 ? new Uint16Array(n) : new Uint32Array(n); for (let i = 0; i < n; i++) ix[i] = i; g.setIndex(new T.BufferAttribute(ix, 1)); }
    } else if (g.index) g = g.toNonIndexed();
    for (const k of Object.keys(g.attributes)) if (k != 'position' && k != 'normal' && k != 'color' && (!keepUV || k != 'uv')) g.deleteAttribute(k);
    return g;
  });
  const all = mergeGeometries(out, false);
  if (all?.index && all.attributes.position.count < 65535 && !(all.index.array instanceof Uint16Array)) {
    const old = all.index.array; all.setIndex(new T.BufferAttribute(new Uint16Array(old), 1)); letGo(old);
  }
  if (spent) for (const g of [...out, ...list]) { if (g === all) continue; for (const k in g.attributes) letGo(g.attributes[k].array); letGo(g.index?.array); }
  return all;
}

// trees that the villages plant (a corner fruit tree, the old tree, shrubs at a wall's foot), handed to the woods (veg.js) to be drawn
// as their own kinds: { form, m }
export const TREESPOTS = [];
const WHITE = [1, 1, 1];
let PIECE = 0;
export class Builder {
  constructor() { this.parts = {}; this.chunks = {}; this.stack = [new T.Matrix4()]; this.r = rng(99); }
  get base() { return this.stack[this.stack.length - 1]; }
  at(m) { this.stack = [m.clone()]; return this; }
  push(x, y, z, ry = 0, rx = 0, rz = 0) {
    const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz, 'YXZ')), new T.Vector3(1, 1, 1));
    this.stack.push(this.base.clone().multiply(m)); return this;
  }
  pop() { this.stack.pop(); return this; }
  add(mat, g, x = 0, y = 0, z = 0, o = {}) {
    const m = new T.Matrix4().compose(new T.Vector3(x, y, z), new T.Quaternion().setFromEuler(new T.Euler(o.rx || 0, o.ry || 0, o.rz || 0, 'YXZ')), new T.Vector3(1, 1, 1));
    if (!/^(fall|glass)/.test(mat)) { // (each piece a few millimetres bigger than drawn, no two in a row by the same: where two pieces' faces were laid in one plane, the GPU showed now the one, now the other as the eye moved)
      const off = 0.0005 + 0.006 * ((++PIECE * 0.7548776662) % 1); g.computeBoundingBox(); const b = g.boundingBox, c = b.getCenter(new T.Vector3()), z = b.getSize(new T.Vector3()), k = v => v > 1e-5 ? 1 + 2 * min(off, 0.12 * v) / v : 1; g.translate(-c.x, -c.y, -c.z); g.scale(k(z.x), k(z.y), k(z.z)); g.translate(c.x, c.y, c.z); }
    g.applyMatrix4(m.premultiply(this.base));
    if (!g.attributes.color) setColor(g, o.c || WHITE);
    const L = (this.parts[mat] ??= []); L.push(g);
    if (LOW && L.length >= 256) {
      const keepUV = /^(cloth|fall|bamcard|hull)$/.test(mat);
      (this.chunks[mat] ??= []).push(merge(L, true, keepUV, true));
      this.parts[mat] = [];
    }
    return this;
  }
  box(mat, w, h, d, x, y, z, o = {}) {
    // (the larger pieces, walls, plinths, steps, posts, get a small rounded bevel that catches a line of light along each edge;
    // no box in The Witness has a knife-sharp corner)
    const mn = min(w, h, d), BEV = !o.sharp && (o.bevel || /^(slab|stone|ashlar)$/.test(mat)) && mn > 0.12 && max(w, h, d) > 0.45; // (only the stonework: plinths, steps, kerbs, posts; walls built of pieces and timbers keep their sharp joins)
    if (BEV) { const g = new RoundedBoxGeometry(w, h, d, 1, min(0.045, mn * 0.18)); g.deleteAttribute('uv'); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); return this.add(mat, g, x, y, z, o); }
    if (mat == 'lime' && h > 1.2 && !o.grime) { // a lime-washed wall: damp and splashed a little darker along its foot, a touch shaded under the eaves, never a dead-flat white
      const g = new T.BoxGeometry(w, h, d, 1, LOW ? 4 : 12, 1), p = g.attributes.position, a = new Float32Array(p.count * 3), cc = o.c || WHITE;
      for (let i = 0; i < p.count; i++) { const yn = p.getY(i) / h + 0.5, wm = 1 - sm(0, 0.5, yn), k = (1 - 0.17 * wm * wm) * (1 - 0.07 * sm(0.75, 1, yn)); a[i * 3] = cc[0] * k; a[i * 3 + 1] = cc[1] * k * (1 - 0.02 * wm); a[i * 3 + 2] = cc[2] * k * (1 - 0.06 * wm); } // (a long soft ramp, no line where it stops)
      g.setAttribute('color', new T.BufferAttribute(a, 3)); return this.add(mat, g, x, y, z, o); }
    const g = new T.BoxGeometry(w, h, d), uv = g.attributes.uv, tl = o.tile || 2, ou = this.r(), ov = this.r();
    const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k, U_ = uv.getX(i) * dims[f][0] / tl + ou, V_ = uv.getY(i) * dims[f][1] / tl + ov; if (o.grain && dims[f][1] > dims[f][0]) uv.setXY(i, V_, U_); else uv.setXY(i, U_, V_); }
    if (o.grime) { const p = g.attributes.position, a = new Float32Array(p.count * 3), cc = o.c || WHITE; for (let i = 0; i < p.count; i++) { const k = p.getY(i) < 0 ? o.grime : (o.gtop || 1); a[i * 3] = cc[0] * k; a[i * 3 + 1] = cc[1] * k * 0.97; a[i * 3 + 2] = cc[2] * k * 0.9; } g.setAttribute('color', new T.BufferAttribute(a, 3)); }
    return this.add(mat, g, x, y, z, o);
  }
  cyl(mat, rt, rb, h, x, y, z, o = {}) {
    const g = new T.CylinderGeometry(rt, rb, h, max(o.seg || 10, Math.ceil(min(24, max(rt, rb) * 40))), 1, !!o.open), uv = g.attributes.uv, tl = o.tile || 2; // thick ones get enough sides to read as round
    const cir = TAU * max(rt, rb) / tl;
    const nr = g.attributes.normal, ps = g.attributes.position;
    for (let i = 0; i < uv.count; i++) { if (abs(nr.getY(i)) > 0.9) uv.setXY(i, ps.getX(i) / tl, ps.getZ(i) / tl); else uv.setXY(i, uv.getX(i) * cir, uv.getY(i) * h / tl); }
    return this.add(mat, g, x, y, z, o);
  }
  tri(mat, a, b, c, o = {}) {
    const g = new T.BufferGeometry(), tl = o.tile || 2;
    g.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...b], 3));
    const u = p => [(p[0] + p[2]) / tl, p[1] / tl];
    g.setAttribute('uv', new T.Float32BufferAttribute([...u(a), ...u(b), ...u(c), ...u(a), ...u(c), ...u(b)], 2));
    g.computeVertexNormals();
    return this.add(mat, g, 0, 0, 0, o);
  }
  // band of revolution around Z between (r0,z0) and (r1,z1), world space
  band(mat, r0, z0, r1, z1, o = {}) {
    const n = o.seg || 400, tl = o.tile || 4, pos = [], uv = [], idx = [], len = hypot(r1 - r0, z1 - z0);
    const t0 = o.t0 || 0, t1 = o.t1 ?? TAU, un = Math.round((t1 - t0) * max(r0, r1) / tl) || 1;
    for (let i = 0; i <= n; i++) {
      const t = t0 + (t1 - t0) * i / n;
      pos.push(r0 * sin(t), -r0 * cos(t), z0, r1 * sin(t), -r1 * cos(t), z1);
      uv.push(i / n * un, 0, i / n * un, len / tl);
      if (i < n) { const a = i * 2; o.flip ? idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3) : idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
    g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx); g.computeVertexNormals();
    const save = this.stack; this.stack = [new T.Matrix4()];
    this.add(mat, g, 0, 0, 0, o); this.stack = save;
    return this;
  }
  finish(scene, mats, noShadow = []) {
    const out = {};
    const keys = new Set([...Object.keys(this.parts), ...Object.keys(this.chunks)]);
    for (const k of keys) {
      const list = [...(this.chunks[k] || []), ...(this.parts[k] || [])];
      this.parts[k] = null; this.chunks[k] = null;
      if (!list.length) continue;
      const keepUV = !LOW || /^(cloth|fall|bamcard|hull)$/.test(k);
      const g = merge(list, LOW, keepUV, LOW);
      if (LOW && g) {
        const na = g.attributes.normal;
        if (na && na.array instanceof Float32Array) { const S = na.array, o = new Int8Array(S.length); for (let i = 0; i < S.length; i++) o[i] = Math.round(clamp(S[i], -1, 1) * 127); g.setAttribute('normal', new T.BufferAttribute(o, na.itemSize, true)); letGo(S); }
        const ca = g.attributes.color;
        if (ca && ca.array instanceof Float32Array) {
          const S = ca.array; let lo = 0, hi = 0; for (let i = 0; i < S.length; i++) { const v = S[i]; if (v < lo) lo = v; else if (v > hi) hi = v; }
          if (lo >= 0 && hi <= 1) { const o = new Uint8Array(S.length); for (let i = 0; i < S.length; i++) o[i] = Math.round(S[i] * 255); g.setAttribute('color', new T.BufferAttribute(o, ca.itemSize, true)); letGo(S); }
        }
      }
      const mesh = new T.Mesh(g, mats[k]); mesh.name = k;
      mesh.castShadow = !noShadow.includes(k); mesh.receiveShadow = true;
      scene.add(mesh); out[k] = mesh;
    }
    return out;
  }
}

