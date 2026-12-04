// Mist lying in the low and wet places of the land, lit by the sun and cut by its shadows: the gorge, the marsh, the foot of the falls, and at
// the two ends of the day a thin layer over the river and in the woods. Never a veil over everything: above it, and across the drum, the air is clear
import * as T from 'three';
import { Fn, mod, float, vec2, vec3, vec4, uniform, texture, screenUV, screenCoordinate, fract, dot, length, normalize, min, max, mix, smoothstep, exp, pow, atan, sin, abs, select, clamp, getViewPosition, textureSize, rtt, texture3D, If, Loop, sqrt } from 'three/tsl';
import { R, HW, TAU, U, rng, noise, sm, wrap, min as mn, max as mx, abs as ab } from './common.js';
import { sunDir, unroll, sunE } from './tsl.js';
import { inGorge, gorgeD, terrain, waterLevel, riverZ, riverW, biome, gorgeM, TD, autumn } from './terrain.js';

// a map of the land (round the ring by across it): the level the mist lies on, how dense it is at any hour, how dense at dawn and dusk, and how high it reaches
function mistMap() {
  const w = 768, h = 96, d = new Uint16Array(w * h * 4), hf = T.DataUtils.toHalfFloat;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const t = (i + 0.5) / w * TAU, z = -HW + (j + 0.5) / h * 2 * HW, wl = waterLevel(t, z), g = terrain(t, z), rz = riverZ(t), rw = riverW(t), off = ab(z - rz);
    const marsh = biome(t, 'marsh'), gorge = gorgeM(t), bam = biome(t, 'bamboo'), au = autumn(t, z), low = 1 - sm(2, 9, g - wl), river = 1 - sm(rw, rw + 10, off), fall = Math.exp(-((wrap(t - TD - 0.11) * R / 16) ** 2)) * (1 - sm(12, 30, off));
    const slot = inGorge(t) ? (1 - sm(-0.5, 3, gorgeD(t, z))) * sm(2.22, 2.3, t) * (1 - sm(2.82, 2.92, t)) : 0; // (over the rapids in the two narrow ways)
    const floor = mx(wl, mn(g, wl + 6)), always = 0.0052 * slot + 0.003 * marsh * low * (1 - sm(20, 46, off)) + 0.0062 * gorge * (1 - sm(rw + 3, rw + 14, off)) + 0.0016 * fall;
    const dawn = 0.014 * river * low + 0.016 * marsh * low + 0.010 * mx(bam, au) * (1 - sm(6, 20, g - wl)), hs = 1.8 + 0.4 * slot + 1.6 * gorge + 6 * fall + 2.2 * mx(bam, au) + 0.8 * marsh, k = (j * w + i) * 4;
    d[k] = hf(floor); d[k + 1] = hf(always); d[k + 2] = hf(dawn); d[k + 3] = hf(hs); }
  const tx = new T.DataTexture(d, w, h, T.RGBAFormat, T.HalfFloatType); tx.wrapS = T.RepeatWrapping; tx.magFilter = tx.minFilter = T.LinearFilter; tx.needsUpdate = true; return tx; }

// A few small clouds afloat in mid-air, between the land and the axis: flat below, heaped above (up is toward the axis), drifting slowly round the ring.
// Sparse, so the land across the drum stays clear. The map (round the ring by across it) holds how thick the cloud is there and the height of its base
const C0 = 78, C1 = 136, RC = R - 104;
function cloudMap() {
  const w = 1024, h = 192, d = new Uint16Array(w * h * 4), th = new Float32Array(w * h), bs = new Float32Array(w * h).fill(C0 + 6), r = rng(4177), hf = T.DataUtils.toHalfFloat, kx = TAU * RC / w, kz = 2 * HW / h;
  // a few banks of very different size, each a cloud of its own shape: a body of big puffs heaped toward one end, smaller ones crowding its edges, a ragged
  // tail streaming off it, scraps torn away; the outline eaten into by noise, so no row of balls is to be seen from above
  const puff = (sx, zz, rad, ht, base, rag) => { for (let j = Math.max(0, Math.floor((zz - rad * 1.25 + HW) / kz)); j <= Math.min(h - 1, Math.ceil((zz + rad * 1.25 + HW) / kz)); j++) for (let i = Math.floor((sx - rad * 1.25) / kx); i <= Math.ceil((sx + rad * 1.25) / kx); i++) { const X = (i + 0.5) * kx, Z = (j + 0.5) * kz - HW, wb = 1 + rag * (noise(X * 0.085, Z * 0.085, base) + 0.6 * noise(X * 0.21, Z * 0.21, base + 9)), q = Math.hypot(X - sx, Z - zz) / (rad * wb); if (q >= 1) continue;
      const k = j * w + ((i % w) + w) % w, v = Math.pow(1 - q * q, 0.75) * ht / 14; th[k] = Math.max(v, th[k] + 0.3 * v * (th[k] > 0 ? 1 : 0) * (1 - Math.min(1, th[k] / Math.max(v, 1e-3)))); bs[k] = base; } };
  const BANKS = [[4.12, 18, 1.25], [4.5, -40, 0.7], [4.93, 34, 0.5], [5.28, -14, 1.0], [5.72, 44, 0.85], [6.2, -34, 0.55], [0.42, 30, 1.1], [0.86, -46, 0.6], [1.22, 40, 0.45]];
  for (const [tc, z0, big] of BANKS) { const s0 = tc / TAU * w * kx, base = C0 + 4 + 16 * r(), ang = (r() - 0.5) * 1.3, ca = Math.cos(ang), sa = Math.sin(ang), L = (15 + 15 * r()) * big, Wd = (8 + 5 * r()) * big, head = r() < 0.5 ? -1 : 1, at = (u, v) => [s0 + (u * L) * ca - (v * Wd) * sa, z0 + (u * L) * sa * 0.8 + (v * Wd) * ca];
    for (let i = 0; i < 5; i++) { const u = head * (0.35 + 0.35 * (r() - 0.5)) + (r() - 0.5) * 0.5, v = (r() - 0.5) * 0.9, rad = big * (9 + 6 * r()); puff(...at(u, v), rad, rad * (0.85 + 0.35 * r()), base, 0.42); } // its body
    for (let i = 0; i < 12; i++) { const a = r() * TAU, u = Math.cos(a) * (0.75 + 0.35 * r()) + head * 0.15, v = Math.sin(a) * (0.9 + 0.4 * r()), rad = big * (3.2 + 4.2 * r()); puff(...at(u, v), rad, rad * (0.8 + 0.4 * r()), base, 0.5); } // the lesser puffs about it
    for (let i = 0; i < 8; i++) { const f = i / 7, rad = big * (5.5 - 3.6 * f) * (0.8 + 0.4 * r()); puff(...at(-head * (0.8 + 1.3 * f), (r() - 0.5) * (0.7 + 0.9 * f)), rad, rad * (0.75 - 0.3 * f), base, 0.65); } // a tail
    for (let i = 0; i < 4; i++) puff(...at((r() - 0.5) * 3.6, (r() < 0.5 ? -1 : 1) * (1.5 + 0.9 * r())), big * (1.6 + 1.8 * r()), big * (1.4 + 1.2 * r()), base, 0.7); // scraps
    for (let j = 0; j < h; j++) for (let i = Math.floor((s0 - 3 * L - 30) / kx); i < (s0 + 3 * L + 30) / kx; i++) { const k = j * w + ((i % w) + w) % w; if (th[k] <= 0) bs[k] = base; } }
  for (let k = 0; k < w * h; k++) { d[k * 4] = hf(th[k]); d[k * 4 + 1] = hf(bs[k]); d[k * 4 + 3] = hf(1); }
  const tx = new T.DataTexture(d, w, h, T.RGBAFormat, T.HalfFloatType); tx.wrapS = T.RepeatWrapping; tx.magFilter = tx.minFilter = T.LinearFilter; tx.needsUpdate = true; return tx; }
// billows: 1 in the heart of a puff, 0 in the clefts (two octaves of cellular noise, tiling)
function billow() {
  const n = 48, d = new Uint8Array(n * n * n), r = rng(99), cells = [[6, 0.68], [13, 0.32]].map(([m, a]) => ({ m, a, p: Array.from({ length: m * m * m }, () => [r(), r(), r()]) }));
  for (let z = 0; z < n; z++) for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let v = 0;
    for (const { m, a, p } of cells) { const X = (x + 0.5) / n * m, Y = (y + 0.5) / n * m, Z = (z + 0.5) / n * m, cx = Math.floor(X), cy = Math.floor(Y), cz = Math.floor(Z); let b = 9;
      for (let k = -1; k < 2; k++) for (let j = -1; j < 2; j++) for (let i = -1; i < 2; i++) { const q = p[(((cz + k + m) % m) * m + (cy + j + m) % m) * m + (cx + i + m) % m], dx = cx + i + q[0] - X, dy = cy + j + q[1] - Y, dz = cz + k + q[2] - Z, e = dx * dx + dy * dy + dz * dz; if (e < b) b = e; }
      v += a * (1 - Math.min(1, Math.sqrt(b))); }
    d[(z * n + y) * n + x] = Math.max(0, Math.min(255, v * 255)); }
  const tx = new T.Data3DTexture(d, n, n, n); tx.format = T.RedFormat; tx.type = T.UnsignedByteType; tx.wrapS = tx.wrapT = tx.wrapR = T.RepeatWrapping; tx.magFilter = tx.minFilter = T.LinearFilter; tx.unpackAlignment = 1; tx.needsUpdate = true; return tx; }

// cam, its depth (reversed), and the sun's two shadow maps with their places
export function mist({ cam, sDep, lit, rev, lz, steps = 18, scale = 0.4, clouds = 1 }) {
  const cmap = clouds ? cloudMap() : null, bil = clouds ? billow() : null, uCK = uniform(clouds);
  // how deep within a cloud a point lies: 0 outside, 1 a few metres in (without its billows)
  const inCloud = p => { const rr = length(p.xy), h = float(R).sub(rr), q = atan(p.x, p.y.negate()).sub(U.uTime.mul(0.0011)), m = texture(cmap, vec2(q.div(TAU), p.z.add(HW).div(2 * HW))).level(0), up = h.sub(m.g); return min(up.mul(0.8), m.r.mul(17).sub(up).mul(0.26)).mul(smoothstep(0, 0.14, m.r)).clamp(0, 1); };
  // no cloud comes before the figure, as it is seen from its round stone: drifting into that stretch of air they melt away
  const keep = p => { const t = mod(atan(p.x, p.y.negate()), TAU), lo = mix(float(-32), float(8), smoothstep(3.8, 4.6, t)); return float(1).sub(smoothstep(3.45, 3.6, t).mul(smoothstep(6.28, 6.12, t)).mul(smoothstep(lo.sub(10), lo, p.z)).mul(smoothstep(66, 55, p.z))); };
  const cloudSpan = (ro, rd, a, b, n, jit, tr, acc) => { If(b.greaterThan(a), () => { const dt = b.sub(a).div(n).toVar(); Loop(n, ({ i }) => { const p = ro.add(rd.mul(a.add(dt.mul(float(i).add(jit))))).toVar(), c = inCloud(p).mul(keep(p)).toVar();
    If(c.greaterThan(0.01).and(tr.greaterThan(0.02)), () => {
      const q0 = vec3(p.x, p.y, p.z.add(U.uTime.mul(0.25))), n1 = texture3D(bil, q0.mul(0.021)).level(0).r, n2 = texture3D(bil, q0.mul(0.062)).level(0).r, den = c.mul(1.75).sub(n1.oneMinus().mul(1.1)).sub(n2.oneMinus().mul(0.55)).clamp(0, 1).mul(0.46).mul(uCK).toVar();
      If(den.greaterThan(0.001), () => { const e = sunE(p), sd_ = sunDir(p).toVar(), od = inCloud(p.add(sd_.mul(4))).mul(5).add(inCloud(p.add(sd_.mul(10))).mul(7)).add(inCloud(p.add(sd_.mul(19))).mul(9)).mul(0.2).toVar();
        const hk = float(R).sub(length(p.xy)).sub(C0).div(C1 - C0).clamp(0, 1), day = smoothstep(-0.12, 0.2, e), sunC = mix(vec3(1, 0.52, 0.3), vec3(1, 0.95, 0.86), smoothstep(0.0, 0.5, e)).mul(day), sky = mix(vec3(0.075, 0.095, 0.15), vec3(0.42, 0.5, 0.62), smoothstep(-0.15, 0.35, e));
        const L_ = sunC.mul(exp(od.mul(-1.15)).mul(0.95).add(exp(od.mul(-0.25)).mul(0.34))).add(sky.mul(hk.mul(0.75).add(0.36))), T_ = exp(den.mul(dt).negate()); acc.addAssign(tr.mul(T_.oneMinus()).mul(L_)); tr.mulAssign(T_); }); }); }); }); };
  const map = mistMap(), uOn = uniform(1), uPI = uniform(cam.projectionMatrixInverse), uCW = uniform(cam.matrixWorld), uK = uniform(1), sg = rev ? 1 : -1, DMAX = 240;
  const half = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, resolutionScale: scale };
  const sunVis = p => lit(unroll(p)); // (main.js: in the near shadow map, or the far one)
  const onceRtt = r => { const s = r.setup, p = Object.getPrototypeOf(Object.getPrototypeOf(r)).setup; r.setup = function (b) { return this._quadMesh.material.fragmentNode === this.node ? p.call(this, b) : s.call(this, b); }; return r; };
  // the depth it is marched to: of the few pixels a texel covers, the nearest in one square of a checkerboard and the farthest in the next, so beside every
  // edge both of its sides were marched, and the full-size pixel finds its own (a thin strut before a cloud came out beaded)
  const low = onceRtt(rtt(Fn(() => { const q = vec2(0.25).div(vec2(textureSize(sDep, 0)).mul(scale)), a = sDep.sample(screenUV.add(q)).r, b = sDep.sample(screenUV.sub(q)).r, c = sDep.sample(screenUV.add(q.mul(vec2(1, -1)))).r, e = sDep.sample(screenUV.add(q.mul(vec2(-1, 1)))).r;
    return vec4(select(fract(screenCoordinate.x.floor().add(screenCoordinate.y.floor()).mul(0.5)).greaterThan(0.25), max(max(a, b), max(c, e)), min(min(a, b), min(c, e))), 0, 0, 1); })(), null, null, { type: T.FloatType, format: T.RedFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false, resolutionScale: scale }));
  const raw = onceRtt(rtt(Fn(() => {
    const d = low.sample(screenUV).r, ro = uCW.mul(vec4(0, 0, 0, 1)).xyz.toVar(), wp = uCW.mul(vec4(getViewPosition(screenUV, max(d, 1e-6), uPI), 1)).xyz, dv = wp.sub(ro).toVar(), L = min(length(dv), DMAX).toVar(), rd = normalize(dv).toVar();
    const jit = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)).toVar(), tr = float(1).toVar(), acc = vec3(0).toVar(), mu = dot(rd, U.uSun);
    const ph = mix(float(0.079), pow(max(float(1.36).sub(mu.mul(1.2)), 0.05), -1.5).mul(0.051), 0.75).mul(6.0).toVar(); // (forward scattering: brighter looking toward the sun)
    Loop(steps, ({ i }) => { const a = float(i).add(jit).div(steps), t = pow(a, 1.7).mul(L), dt = pow(max(a, 0.02), 0.7).mul(1.7).mul(L).div(steps), p = ro.add(rd.mul(t)).toVar();
      const rr = length(p.xy), h = float(R).sub(rr), th = atan(p.x, p.y.negate()), m = texture(map, vec2(th.div(TAU), p.z.add(HW).div(2 * HW))).level(0).toVar();
      If(m.g.greaterThan(1e-5), () => {
        const s = th.mul(R), puff = sin(s.mul(0.13).add(U.uTime.mul(0.22)).add(p.z.mul(0.07))).mul(sin(p.z.mul(0.19).sub(U.uTime.mul(0.13)).add(s.mul(0.05)))).mul(0.45).add(0.75);
        const den = m.g.mul(exp(max(h.sub(m.r), 0).div(m.a).negate())).mul(puff).mul(uK).mul(smoothstep(R - 2, R + 1, rr).oneMinus()).mul(smoothstep(HW - 2, HW + 1, abs(p.z)).oneMinus()).toVar();
        If(den.greaterThan(1e-5), () => { const T_ = exp(den.mul(dt).negate()).toVar(); acc.addAssign(tr.mul(T_.oneMinus()).mul(vec3(2.6, 2.392, 2.028).mul(ph).mul(sunVis(p)).add(vec3(0.3, 0.38, 0.5)))); tr.mulAssign(T_); });
      }); });
    if (clouds) { // the shell the clouds lie in, crossed once on this side of the axis and once on the other
      const r1 = R - C1, r2 = R - C0, far = min(length(dv), 520), A = max(dot(rd.xy, rd.xy), 1e-5), Bq = dot(ro.xy, rd.xy), Cq = dot(ro.xy, ro.xy), d2 = Bq.mul(Bq).sub(A.mul(Cq.sub(r2 * r2))).toVar(), d1 = Bq.mul(Bq).sub(A.mul(Cq.sub(r1 * r1))).toVar();
      const zt = v => v.sub(ro.z).div(select(abs(rd.z).lessThan(1e-4), float(1e-4), rd.z)), za = zt(float(-HW)), zb = zt(float(HW)), z0 = max(min(za, zb), 0), z1 = min(max(za, zb), far); // (within the end walls)
      If(d2.greaterThan(0), () => { const o = sqrt(d2).toVar(), i = sqrt(max(d1, 0)).toVar(), hit = d1.greaterThan(0), t0 = Bq.negate().sub(o).div(A), t3 = Bq.negate().add(o).div(A), t1 = select(hit, Bq.negate().sub(i).div(A), t3), t2 = select(hit, Bq.negate().add(i).div(A), t3);
        cloudSpan(ro, rd, max(t0, z0).toVar(), min(t1, z1).toVar(), 44, jit, tr, acc); cloudSpan(ro, rd, max(t2, z0).toVar(), min(t3, z1).toVar(), 32, jit, tr, acc); }); }
    return vec4(acc, tr); })(), null, null, { ...half, minFilter: T.NearestFilter, magFilter: T.NearestFilter }));
  // a small blur within one surface clears the few steps' grain
  const soft = onceRtt(rtt(Fn(() => { const px = vec2(1).div(vec2(textureSize(raw, 0))), z0 = lz(low.sample(screenUV).r).toVar(), a0 = raw.sample(screenUV).a.toVar(), acc = vec4(0).toVar(), ws = float(0).toVar(); // (one surface, or a cloud that stands before both: as thick over this texel as over that)
    for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) { const u = screenUV.add(px.mul(vec2(i - 0.5, j - 0.5))), c = raw.sample(u).toVar(), w = smoothstep(0.05, 0.2, abs(lz(low.sample(u).r).sub(z0)).div(z0)).oneMinus().max(smoothstep(0.12, 0.4, abs(c.a.sub(a0))).oneMinus().mul(0.8)).add(1e-3); acc.addAssign(c.mul(w)); ws.addAssign(w); }
    return acc.div(ws); })(), null, null, half));
  const up = Fn(() => { const n = vec2(textureSize(low, 0)), st = screenUV.mul(n).sub(0.5), b = st.floor().toVar(), f = st.sub(b).toVar(), z0 = lz(sDep.sample(screenUV).r).toVar(), acc = vec4(0).toVar(), ws = float(0).toVar();
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const u = b.add(vec2(i + 0.5, j + 0.5)).div(n), w = (i ? f.x : f.x.oneMinus()).mul(j ? f.y : f.y.oneMinus()).mul(smoothstep(0.04, 0.2, abs(lz(low.sample(u).r).sub(z0)).div(z0)).oneMinus().add(2e-3)); acc.addAssign(soft.sample(u).mul(w)); ws.addAssign(w); }
    return acc.div(ws); });
  return { parts: [[low, scale], [raw, scale], [soft, scale]], uOn, over: hdr => { const m = up().toVar(); return hdr.mul(mix(float(1), clamp(m.a, 0, 1), uOn)).add(m.rgb.max(0).min(8).mul(uOn)); }, uK };
}
