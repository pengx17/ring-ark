// Mist lying in the low and wet places of the land, lit by the sun and cut by its shadows: the gorge, the marsh, the foot of the falls, and at
// the two ends of the day a thin layer over the river and in the woods. Never a veil over everything: above it, and across the drum, the air is clear
import * as T from 'three';
import { Fn, float, vec2, vec3, vec4, uniform, texture, screenUV, screenCoordinate, fract, dot, length, normalize, min, max, mix, smoothstep, exp, pow, atan, sin, abs, select, clamp, getViewPosition, textureSize, rtt } from 'three/tsl';
import { R, HW, TAU, U, sm, wrap, min as mn, max as mx, abs as ab } from './common.js';
import { terrain, waterLevel, riverZ, riverW, biome, gorgeM, TD, autumn } from './terrain.js';

// a map of the land (round the ring by across it): the level the mist lies on, how dense it is at any hour, how dense at dawn and dusk, and how high it reaches
function mistMap() {
  const w = 768, h = 96, d = new Uint16Array(w * h * 4), hf = T.DataUtils.toHalfFloat;
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const t = (i + 0.5) / w * TAU, z = -HW + (j + 0.5) / h * 2 * HW, wl = waterLevel(t, z), g = terrain(t, z), rz = riverZ(t), rw = riverW(t), off = ab(z - rz);
    const marsh = biome(t, 'marsh'), gorge = gorgeM(t), bam = biome(t, 'bamboo'), au = autumn(t, z), low = 1 - sm(2, 9, g - wl), river = 1 - sm(rw, rw + 10, off), fall = Math.exp(-((wrap(t - TD - 0.035) * R / 14) ** 2)) * (1 - sm(10, 24, off));
    const floor = mx(wl, mn(g, wl + 6)), always = 0.0045 * marsh * low * (1 - sm(20, 46, off)) + 0.004 * gorge * (1 - sm(rw + 3, rw + 16, off)) + 0.011 * fall;
    const dawn = 0.014 * river * low + 0.016 * marsh * low + 0.010 * mx(bam, au) * (1 - sm(6, 20, g - wl)), hs = 1.8 + 5.5 * gorge + 6 * fall + 2.2 * mx(bam, au) + 0.8 * marsh, k = (j * w + i) * 4;
    d[k] = hf(floor); d[k + 1] = hf(always); d[k + 2] = hf(dawn); d[k + 3] = hf(hs); }
  const tx = new T.DataTexture(d, w, h, T.RGBAFormat, T.HalfFloatType); tx.wrapS = T.RepeatWrapping; tx.magFilter = tx.minFilter = T.LinearFilter; tx.needsUpdate = true; return tx; }

// cam, its depth (reversed), and the sun's two shadow maps with their places
export function mist({ cam, sDep, front, front2, nearM, uFar, uFarOn, rev, lz, steps = 18, scale = 0.4 }) {
  const map = mistMap(), uPI = uniform(cam.projectionMatrixInverse), uCW = uniform(cam.matrixWorld), uK = uniform(1), sg = rev ? 1 : -1, DMAX = 240;
  const half = { type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter, depthBuffer: false, resolutionScale: scale };
  const sunVis = p => { const q = nearM.mul(vec4(p, 1)).xyz.toVar(), n = vec3(q.x, q.y.oneMinus(), q.z.add(0.0004 * sg)), f = uFar.mul(vec4(p, 1)).xyz.toVar(), e = max(abs(q.x.sub(0.5)), abs(q.y.sub(0.5)));
    return select(e.lessThan(0.46), texture(front, n.xy).compare(n.z), select(uFarOn.greaterThan(0.5), texture(front2, vec2(f.x, f.y.oneMinus())).compare(f.z.add(0.0004 * sg)), float(1))); };
  const raw = rtt(Fn(() => {
    const d = sDep.sample(screenUV).r, ro = uCW.mul(vec4(0, 0, 0, 1)).xyz.toVar(), wp = uCW.mul(vec4(getViewPosition(screenUV, max(d, 1e-6), uPI), 1)).xyz, dv = wp.sub(ro).toVar(), L = min(length(dv), DMAX).toVar(), rd = normalize(dv).toVar();
    const jit = fract(fract(dot(screenCoordinate.xy, vec2(0.06711056, 0.00583715))).mul(52.9829189)).toVar(), tr = float(1).toVar(), acc = vec3(0).toVar(), mu = dot(rd, U.uSun);
    const ph = mix(float(0.079), pow(max(float(1.36).sub(mu.mul(1.2)), 0.05), -1.5).mul(0.051), 0.75).mul(6.0).toVar(); // (forward scattering: brighter looking toward the sun)
    for (let i = 0; i < steps; i++) { const a = float(i).add(jit).div(steps), t = pow(a, 1.7).mul(L), dt = pow(max(a, 0.02), 0.7).mul(1.7).mul(L).div(steps), p = ro.add(rd.mul(t)).toVar();
      const rr = length(p.xy), h = float(R).sub(rr), th = atan(p.x, p.y.negate()), m = texture(map, vec2(th.div(TAU), p.z.add(HW).div(2 * HW))).level(0).toVar(), e = dot(normalize(p.xy.negate().add(1e-4)), U.uSun.xy);
      const dawn = smoothstep(-0.16, 0.06, e).mul(smoothstep(0.2, 0.5, e).oneMinus()), s = th.mul(R), puff = sin(s.mul(0.13).add(U.uTime.mul(0.22)).add(p.z.mul(0.07))).mul(sin(p.z.mul(0.19).sub(U.uTime.mul(0.13)).add(s.mul(0.05)))).mul(0.45).add(0.75);
      const den = m.g.add(m.b.mul(dawn)).mul(exp(max(h.sub(m.r), 0).div(m.a).negate())).mul(puff).mul(uK), T_ = exp(den.mul(dt).negate()).toVar();
      const sunC = mix(vec3(1, 0.5, 0.24), vec3(1, 0.92, 0.78), smoothstep(0.05, 0.55, e)).mul(smoothstep(-0.03, 0.14, e)).mul(2.6), sky = mix(vec3(0.02, 0.032, 0.06), vec3(0.3, 0.38, 0.5), smoothstep(-0.12, 0.35, e));
      acc.addAssign(tr.mul(T_.oneMinus()).mul(sunC.mul(ph).mul(sunVis(p)).add(sky))); tr.mulAssign(T_); }
    return vec4(acc, tr); })(), null, null, half);
  // a small blur within one surface clears the few steps' grain
  const soft = rtt(Fn(() => { const px = vec2(1).div(vec2(textureSize(raw, 0))), z0 = lz(sDep.sample(screenUV).r).toVar(), acc = vec4(0).toVar(), ws = float(0).toVar();
    for (let i = -1; i <= 2; i++) for (let j = -1; j <= 2; j++) { const u = screenUV.add(px.mul(vec2(i - 0.5, j - 0.5))), w = smoothstep(0.05, 0.2, abs(lz(sDep.sample(u).r).sub(z0)).div(z0)).oneMinus().add(1e-3); acc.addAssign(raw.sample(u).mul(w)); ws.addAssign(w); }
    return acc.div(ws); })(), null, null, half);
  return { over: hdr => { const m = soft.sample(screenUV); return hdr.mul(clamp(m.a, 0, 1)).add(m.rgb.max(0).min(8)); }, uK };
}
