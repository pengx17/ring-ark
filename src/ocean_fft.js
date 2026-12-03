/*
 * GPU Workgroup Shared-Memory Stockham 2D IFFT & JONSWAP Spectral Wave Engine
 * Adapted from iodiot/webgpu-ocean (https://github.com/iodiot/webgpu-ocean)
 * Copyright (c) 2026 Mike Smahin — MIT License
 *
 * Permission is hereby granted, free of charge, to any person obtaining a copy
 * of this software and associated documentation files (the "Software"), to deal
 * in the Software without restriction, including without limitation the rights
 * to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
 * copies of the Software, and to permit persons to whom the Software is
 * furnished to do so, subject to the following conditions:
 * The above copyright notice and this permission notice shall be included in all
 * copies or substantial portions of the Software.
 */
import * as T from 'three';
import {
  Fn, cos, exp, float, instanceIndex, localId, workgroupId, workgroupArray, workgroupBarrier,
  length, max, mix, pow, saturate, select, sin, sqrt, textureStore, uniform, uint, uvec2,
  vec2, vec3, vec4, instancedArray,
} from 'three/tsl';

export const FFT_N = 64;
const FFT_LOG2 = 6;
const FFT_HALF = FFT_N / 2;
const NN = FFT_N * FFT_N;
const G = 9.81;

export const CASCADE_L = [24.0];

const cmul = (a, b) => vec2(a.x.mul(b.x).sub(a.y.mul(b.y)), a.x.mul(b.y).add(a.y.mul(b.x)));
const pack = (a, b) => vec2(a.x.sub(b.y), a.y.add(b.x));

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussianPairs(count, seed) {
  const rand = mulberry32(seed), out = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const u1 = Math.max(rand(), 1e-12), u2 = rand(), r = Math.sqrt(-2 * Math.log(u1));
    out[2 * i] = r * Math.cos(2 * Math.PI * u2);
    out[2 * i + 1] = r * Math.sin(2 * Math.PI * u2);
  }
  return out;
}

function createFFTPass(data, groups, vertical) {
  const shared = workgroupArray('vec4', 2 * FFT_N);
  const pass = Fn(() => {
    const t = localId.x;
    const line = workgroupId.x;
    const base = workgroupId.y.mul(NN);
    const addr = i => (vertical ? base.add(i.mul(FFT_N)).add(line) : base.add(line.mul(FFT_N)).add(i));
    const at = i => shared.element(i);

    at(t).assign(data.element(addr(t)));
    at(t.add(FFT_HALF)).assign(data.element(addr(t.add(FFT_HALF))));
    workgroupBarrier();

    let src = 0;
    for (let s = 0; s < FFT_LOG2; s++) {
      const p = 1 << s;
      const dst = FFT_N - src;
      const k = t.bitAnd(p - 1);
      const u0 = at(t.add(src)).toVar();
      const u1 = at(t.add(src + FFT_HALF)).toVar();
      const angle = float(k).mul(Math.PI / p);
      const w = vec2(cos(angle), sin(angle)).toVar();
      const v = vec4(cmul(u1.xy, w), cmul(u1.zw, w)).toVar();
      const j = t.mul(2).sub(k);
      at(j.add(dst)).assign(u0.add(v));
      at(j.add(dst + p)).assign(u0.sub(v));
      workgroupBarrier();
      src = dst;
    }

    data.element(addr(t)).assign(at(t.add(src)));
    data.element(addr(t.add(FFT_HALF))).assign(at(t.add(src + FFT_HALF)));
  })().computeKernel([FFT_HALF]);
  pass.dispatchSize = [FFT_N, groups, 1];
  return pass;
}

function makeTex() {
  const t = new T.StorageTexture(FFT_N, FFT_N);
  t.type = T.HalfFloatType;
  t.format = T.RGBAFormat;
  t.wrapS = t.wrapT = T.RepeatWrapping;
  t.magFilter = T.LinearFilter;
  t.minFilter = T.LinearMipmapLinearFilter;
  t.generateMipmaps = true;
  t.anisotropy = 2;
  return t;
}

export class OceanFFT {
  constructor() {
    this.displacement = [];
    this.derivatives = [];
    this.initPasses = [];
    this.framePasses = [];
    this.ready = false;

    const wd = 28 * Math.PI / 180;
    this.u = {
      windDir: uniform(new T.Vector2(Math.cos(wd), Math.sin(wd))),
      windSpeed: uniform(10.8),
      fetchMeters: uniform(30000),
      waveScale: uniform(1.38),
      spread: uniform(0.36),
      time: uniform(14.0),
      dt: uniform(0.016),
      choppiness: uniform(0.84),
      foamAmount: uniform(0.50),
      foamDecay: uniform(1.45),
    };

    const bands = [[0, 1e9]];

    for (let c = 0; c < CASCADE_L.length; c++) {
      const L = CASCADE_L[c], [kMin, kMax] = bands[c];
      const disp = makeTex(), deriv = makeTex();
      this.displacement.push(disp);
      this.derivatives.push(deriv);

      const noise = instancedArray(gaussianPairs(NN, 1337 + c * 7919), 'vec2');
      const h0 = instancedArray(NN, 'vec4');
      const spectrum = instancedArray(2 * NN, 'vec4');
      const foam = instancedArray(NN, 'float');

      this.initPasses.push(this._initPass(L, kMin, kMax, noise, h0));
      this.framePasses.push(
        this._evolvePass(L, h0, spectrum),
        createFFTPass(spectrum, 2, false),
        createFFTPass(spectrum, 2, true),
        this._assemblePass(spectrum, foam, disp, deriv),
      );
    }
  }

  _waveVec(x, y, L) {
    return vec2(float(x), float(y)).sub(FFT_N / 2).mul((2 * Math.PI) / L);
  }

  _spectrumDensity(k) {
    const u = this.u;
    const kl = max(length(k), 1e-4);
    const omega = sqrt(kl.mul(G));
    const dOmegaDk = float(G / 2).div(omega);
    const U = max(u.windSpeed, 0.5);

    const alpha = pow(U.mul(U).div(u.fetchMeters.mul(G)), 0.22).mul(0.076);
    const omegaP = pow(float(G * G).div(U.mul(u.fetchMeters)), 1 / 3).mul(22);
    const sigma = select(omega.lessThanEqual(omegaP), float(0.07), float(0.09));
    const r = exp(omega.sub(omegaP).pow(2).div(sigma.mul(sigma).mul(omegaP).mul(omegaP).mul(2)).negate());
    const jonswapW = alpha.mul(G * G).div(omega.pow(5))
      .mul(exp(omegaP.div(omega).pow(4).mul(-1.25)))
      .mul(pow(3.3, r));
    const jonswapK = jonswapW.mul(dOmegaDk).div(kl);

    const c = k.div(kl).dot(u.windDir);
    const downwind = select(c.greaterThan(0), c.mul(c).mul(2 / Math.PI), float(0));
    const smoothCap = exp(kl.mul(kl).mul(-0.062));
    return jonswapK.mul(mix(downwind, float(1 / (2 * Math.PI)), u.spread)).mul(smoothCap);
  }

  _initPass(L, kMin, kMax, noise, h0) {
    const u = this.u;
    return Fn(() => {
      const i = instanceIndex;
      const x = i.bitAnd(FFT_N - 1);
      const y = i.shiftRight(FFT_LOG2);
      const xm = uint(FFT_N).sub(x).bitAnd(FFT_N - 1);
      const ym = uint(FFT_N).sub(y).bitAnd(FFT_N - 1);
      const iNeg = ym.mul(FFT_N).add(xm);

      const dk = (2 * Math.PI) / L;
      const amp = k => {
        const kl = length(k);
        const inBand = kl.greaterThanEqual(kMin).and(kl.lessThan(kMax)).and(kl.greaterThan(1e-4));
        return select(inBand, sqrt(this._spectrumDensity(k).mul(dk * dk)).mul(0.5).mul(u.waveScale), float(0));
      };
      const k = this._waveVec(x, y, L);
      const hk = noise.element(i).mul(amp(k));
      const hmk = noise.element(iNeg).mul(amp(k.negate()));
      const keep = select(x.equal(0).or(y.equal(0)), float(0), float(1));
      h0.element(i).assign(vec4(hk.x, hk.y, hmk.x, hmk.y.negate()).mul(keep));
    })().compute(NN);
  }

  _evolvePass(L, h0, spectrum) {
    const u = this.u;
    return Fn(() => {
      const i = instanceIndex;
      const k = this._waveVec(i.bitAnd(FFT_N - 1), i.shiftRight(FFT_LOG2), L).toVar();
      const kl = max(length(k), 1e-4).toVar();
      const phase = sqrt(kl.mul(G)).mul(u.time);
      const e = vec2(cos(phase), sin(phase)).toVar();
      const h0v = h0.element(i).toVar();
      const h = cmul(h0v.xy, vec2(e.x, e.y.negate())).add(cmul(h0v.zw, e)).toVar();
      const ih = vec2(h.y.negate(), h.x).toVar();

      const dx = ih.mul(k.x.div(kl));
      const dz = ih.mul(k.y.div(kl));
      const sx = ih.mul(k.x);
      const sz = ih.mul(k.y);
      const dxx = h.mul(k.x.mul(k.x).div(kl).negate());
      const dzz = h.mul(k.y.mul(k.y).div(kl).negate());
      const dxz = h.mul(k.x.mul(k.y).div(kl).negate());

      spectrum.element(i).assign(vec4(pack(dx, h), pack(dz, dxz)));
      spectrum.element(i.add(NN)).assign(vec4(pack(sx, sz), pack(dxx, dzz)));
    })().compute(NN);
  }

  _assemblePass(spectrum, foam, disp, deriv) {
    const u = this.u;
    return Fn(() => {
      const i = instanceIndex;
      const x = i.bitAnd(FFT_N - 1);
      const y = i.shiftRight(FFT_LOG2);
      const sign = select(x.add(y).bitAnd(1).equal(0), float(1), float(-1));
      const a = spectrum.element(i).mul(sign).toVar();
      const b = spectrum.element(i.add(NN)).mul(sign).toVar();
      const lam = u.choppiness;

      const jxx = b.z.mul(lam);
      const jzz = b.w.mul(lam);
      const jxz = a.w.mul(lam);
      const jac = jxx.add(1).mul(jzz.add(1)).sub(jxz.mul(jxz));

      const thr = u.foamAmount.mul(0.8).add(0.1);
      const inject = saturate(thr.sub(jac).div(0.42));
      const f = max(foam.element(i).mul(exp(u.foamDecay.mul(u.dt).negate())), inject).toVar();
      foam.element(i).assign(f);

      const texel = uvec2(x, y);
      textureStore(disp, texel, vec4(vec3(a.x.mul(lam), a.y, a.z.mul(lam)), f));
      textureStore(deriv, texel, vec4(b.x, b.y, jxx, jzz));
    })().compute(NN);
  }

  update(renderer, tm, dt) {
    if (!this.ready) {
      this.ready = true;
      this.u.time.value = tm + 13.7;
      this.u.dt.value = 0.08;
      renderer.compute([...this.initPasses, ...this.framePasses]);
      for (const off of [13.85, 14.0]) {
        this.u.time.value = tm + off;
        renderer.compute(this.framePasses);
      }
      return;
    }
    this.u.time.value = tm + 14.0;
    this.u.dt.value = dt > 0 ? dt : 0.0;
    renderer.compute(this.framePasses);
  }
}
