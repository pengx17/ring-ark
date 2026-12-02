// Props of the painted scene as node materials: points drawn as camera-facing quads (stars, fireflies, pollen, chimney
// smoke), the thin air around the planets, the bow in the spray, and the hooks of the village's plain surfaces (main.js mats)
import * as T from 'three';
import { Fn, float, vec2, vec3, vec4, mix, smoothstep, clamp, dot, normalize, max, abs, pow, sin, fract, length, texture, uv, cameraPosition, cameraViewMatrix, positionLocal, positionWorld, modelWorldMatrix, normalGeometry, normalView, screenDPR, vertexStage, instancedBufferAttribute, materialRoughness, materialReference, normalMap, vertexColor } from 'three/tsl';
import { U, R } from './common.js';
import { vn, vWp, sunE, insideF, macroK, baseColor, lampGate, setShare } from './tsl.js';
import { softDepthFade } from './tsl_terrain.js';

// smoothstep whose edges may run downward (WGSL leaves smoothstep(hi, lo, x) undefined)
export const sstep = (a, b, x) => a < b ? smoothstep(a, b, x) : smoothstep(b, a, x).oneMinus();

// ---- points: WebGPU draws point primitives one pixel wide only, so a cloud of points is one Sprite quad drawn n times, its size in
// pixels of the target (px, as gl_PointSize) whatever the canvas' own pixel ratio; `at` gives each point's centre
export const inst = (a, n) => instancedBufferAttribute(new T.InstancedBufferAttribute(a, n));
export function pointQuads(n, { at, px, color, ...o }) {
  const m = new T.PointsNodeMaterial({ transparent: true, depthWrite: false, fog: false, sizeAttenuation: false, ...o });
  m.positionNode = at; m.sizeNode = max(px, 1).div(screenDPR); m.colorNode = color; m.aoK = 0; // (never under a pixel)
  const s = new T.Sprite(m); s.count = n; s.frustumCulled = false; return s;
}
export const disc = () => length(uv().sub(0.5)); // distance from the point's middle (gl_PointCoord)

// ---- a thin air around a world: brightest just inside its limb, only on the sunlit side
export const atmoMat = col => {
  const m = new T.MeshBasicNodeMaterial({ side: T.BackSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false, fog: false });
  const N = normalize(vertexStage(normalize(modelWorldMatrix.mul(vec4(normalGeometry, 0)).xyz))), d = abs(dot(N, normalize(cameraPosition.sub(positionWorld))));
  const f = smoothstep(0, 0.28, d).mul(pow(d.oneMinus(), 2.2)).mul(2.4), l = smoothstep(-0.25, 0.5, dot(N, U.uSunS));
  m.colorNode = vec4(col.mul(f).mul(l).mul(0.9), 1); m.aoK = 0; return m;
};

// ---- the plain painted surfaces: a slow drift of warm and cool over a wall, a faint unevenness across it
const plainTint = Fn(() => mix(vec3(0.95, 0.97, 1.03), vec3(1.05, 1.01, 0.94), smoothstep(0.25, 0.75, vn(vWp.mul(0.12).add(3)))).mul(smoothstep(0.2, 0.8, vn(vWp.mul(0.45).add(9))).mul(0.07).add(0.93)));
const plainColor = n => baseColor(n).mul(vec4(plainTint(), 1));
// roof: soft courses of tiles and a slow drift of tone, no hard two-tone patches
const roofColor = Fn(() => {
  const hg = float(R).sub(length(vWp.xy)), rw = fract(hg.mul(2.6).add(vn(vWp.mul(1.5)).sub(0.5).mul(0.12)));
  const tile = mix(vec3(0.15, 0.155, 0.168), vec3(0.18, 0.185, 0.198), smoothstep(0.3, 0.7, vn(vWp.mul(0.08).add(4)))).mul(smoothstep(0.62, 0.95, rw).mul(-0.22).add(1));
  return vec4(tile, 1);
});
const fallPos = Fn(() => {
  const u = uv(), drop = clamp(float(1.0).sub(u.y), 0.0, 1.15);
  const vcR = vertexColor().r, t = U.uTime, p = positionLocal;
  const upW = vec3(normalize(p.xy.negate()), 0);
  const nUp = abs(dot(normalize(normalGeometry), upW));
  const isCap = smoothstep(0.58, 0.86, nUp).mul(smoothstep(0.48, 0.56, vcR)).mul(sstep(0.94, 0.84, vcR));
  const amp = smoothstep(0.08, 0.78, drop).mul(smoothstep(0.02, 0.22, abs(u.y))).mul(clamp(vcR, 0.0, 1.0)).mul(0.24);
  const wv = sin(u.y.mul(14.0).add(t.mul(10.5)).add(p.z.mul(0.45)).add(p.x.mul(0.35)))
    .add(sin(u.y.mul(25.0).add(t.mul(16.0)).sub(p.y.mul(0.4))).mul(0.45));
  const capLift = smoothstep(0.58, 0.96, u.y).mul(sin(p.x.mul(1.8).add(t.mul(8.5))).mul(0.45).add(sin(p.z.mul(2.1).sub(t.mul(11.0))).mul(0.35)).add(0.45)).mul(0.55);
  return p.add(normalGeometry.mul(wv.mul(amp).mul(isCap.oneMinus()))).add(upW.mul(capLift.mul(isCap)));
});
const fallColor = foam => n => Fn(() => {
  const u = uv(), t = U.uTime, p = vWp, vcR = vertexColor().r;
  const f = (a, b) => texture(foam, vec2(a, b)).r;
  const upW = vec3(normalize(p.xy.negate()), 0);
  const nW = normalize(modelWorldMatrix.mul(vec4(normalGeometry, 0)).xyz);
  const nUp = abs(dot(nW, upW));
  const isCap = smoothstep(0.58, 0.86, nUp).mul(smoothstep(0.48, 0.56, vcR)).mul(sstep(0.94, 0.84, vcR));
  const depthSoft = softDepthFade(mix(float(0.50), float(0.75), isCap));

  const drop = clamp(float(1.0).sub(u.y), 0.0, 1.15);
  const vWarp = u.y.mul(float(1.0).sub(drop.mul(0.24)));
  const s1 = f(vWarp.mul(1.35).add(t.mul(1.85)), u.x.mul(1.65).add(vn(p.mul(0.24).add(vec3(0, 0, t.mul(0.45)))).mul(0.18)));
  const s2 = f(vWarp.mul(3.10).add(t.mul(2.85)), u.x.mul(3.40).add(0.37));
  const s3 = f(vWarp.mul(0.70).add(t.mul(1.05)), u.x.mul(0.90).add(0.71));
  const streak = s1.mul(0.50).add(s2.mul(0.35)).add(s3.mul(0.15)).toVar();

  const coreX = clamp(float(1.0).sub(abs(u.x.sub(0.5)).mul(2.0)), 0.0, 1.0);
  const edgeW = mix(float(0.24), float(0.15), smoothstep(0.0, 0.25, drop));
  const ed = smoothstep(0.0, edgeW, u.x).mul(smoothstep(0.0, edgeW, float(1.0).sub(u.x)));
  const entryFade = smoothstep(0.01, 0.07, drop).add(sstep(0.0, -0.05, u.y));
  const isSkirt = sstep(0.75, 0.50, vcR);
  const coherent = sstep(0.65, 0.02, drop).mul(isSkirt.oneMinus());
  const aerate = clamp(smoothstep(0.02, 0.52, drop).mul(0.56).add(streak.mul(0.86)).add(isSkirt.mul(0.42)).sub(coherent.mul(0.24).mul(coreX)), 0.0, 1.0);

  const deepJade = vec3(0.09, 0.36, 0.40);
  const midTurq = vec3(0.28, 0.62, 0.66);
  const brightFoam = vec3(0.82, 0.88, 0.91);
  const jetCol = mix(mix(deepJade, midTurq, smoothstep(0.05, 0.42, aerate)), brightFoam, smoothstep(0.30, 0.72, aerate)).toVar();

  const V = normalize(cameraPosition.sub(p));
  const fres = pow(float(1.0).sub(abs(dot(nW, V))), 2.2);
  const backSun = pow(clamp(dot(V.negate(), U.uSun), 0.0, 1.0), 2.5);
  jetCol.addAssign(vec3(0.10, 0.34, 0.38).mul(fres.mul(0.28).add(backSun.mul(0.22))).mul(smoothstep(-0.05, 0.25, sunE(p))));

  const skirtGate = mix(float(1.0), smoothstep(0.06, 0.32, drop), isSkirt);
  const coreSolid = coherent.mul(smoothstep(0.12, 0.50, coreX)).mul(0.82);
  const lowerBody = smoothstep(0.35, 0.95, drop).mul(0.24).mul(isSkirt.oneMinus());
  const sprayAlpha = clamp(streak.mul(0.86).add(0.20).add(lowerBody).mul(s3.mul(0.52).add(0.54)), 0.0, 1.0);
  const jetAlpha = clamp(max(coreSolid, sprayAlpha), 0.0, 0.94).mul(ed).mul(clamp(entryFade, 0.0, 1.0)).mul(skirtGate).mul(clamp(vcR.mul(1.12), 0.0, 1.0));

  const bN1 = vn(p.mul(0.95).sub(upW.mul(t.mul(3.8))));
  const bN2 = vn(p.mul(2.35).add(vec3(t.mul(2.6), t.mul(-2.1), t.mul(1.7))));
  const boilF = smoothstep(0.22, 0.68, bN1.mul(0.55).add(bN2.mul(0.45)));
  const radSoft = smoothstep(0.58, 0.88, u.y.add(bN2.sub(0.5).mul(0.16)));
  const capCol = mix(vec3(0.55, 0.76, 0.80), vec3(0.96, 0.99, 1.0), boilF.mul(0.75).add(0.25));
  const capAlpha = radSoft.mul(boilF.mul(0.68).add(0.28)).mul(clamp(vcR.mul(1.15), 0.0, 0.92));

  const outCol = mix(jetCol, capCol, isCap);
  const outA = mix(jetAlpha, capAlpha, isCap).mul(depthSoft);
  return vec4(outCol, outA);
})();

// ---- true materials (the ship's metal, the worlds outside; o.real or key 'planet'): three's own physical light, with the painted light's
// warm failing sun at dusk, night darkening and cool fill laid over it
class RealLighting extends T.PhysicalLightingModel {
  finish(builder) { super.finish(builder); setShare(builder.context.reflectedLight); }
  constructor(k) { super(); this.k = k; }
  direct(a, builder) {
    const e = sunE(vWp), sunK = mix(vec3(1), mix(vec3(1, 0.52, 0.24), vec3(1), smoothstep(0.02, 0.62, e)).mul(smoothstep(-0.05, 0.05, e)), insideF(vWp));
    lampGate(a.lightNode, () => super.direct(a.lightNode.light.isDirectionalLight ? { ...a, lightColor: a.lightColor.mul(sunK), ...(this.k < 1 ? { lightDirection: normalize(cameraViewMatrix.mul(vec4(U.uSunS, 0)).xyz) } : {}) } : a, builder)); // (the worlds outside, k < 1: the sun without its steps, so the line of dusk does not tremble)
  }
  indirect(builder) {
    super.indirect(builder);
    const l = builder.context.reflectedLight, inn = insideF(vWp), dk = mix(float(1), smoothstep(-0.08, 0.3, sunE(vWp)), inn), nf = U.uFogK.oneMinus();
    const hm = dot(normalView, normalize(cameraViewMatrix.mul(vec4(vWp.xy.negate(), 0, 0)).xyz)).mul(0.5).add(0.5);
    l.indirectDiffuse.mulAssign(mix(vec3(1), mix(mix(vec3(0.4, 0.44, 0.36), vec3(0.74, 0.68, 0.5), dk), vec3(1.08, 1.12, 1.24), hm), inn)
      .mul(mix(nf.mul(0.08).add(0.16), float(1), dk)).mul(mix(mix(vec3(0.42, 0.6, 1), vec3(0.56, 0.66, 0.88), nf), vec3(1), dk)).mul(mix(float(0.7), float(1), inn))
      .mul(mix(vec3(1), vec3(0.74, 0.92, 1.3).mul(mix(float(1), float(0.82), dk)), inn)).mul(this.k));
    l.indirectSpecular.mulAssign(mix(float(0.2), float(1), dk));
    l.directDiffuse.mulAssign(mix(vec3(1), vec3(1.16, 1.03, 0.84), inn));
  }
}
// painted inside the drum, true outside it, its sheen kept faint: for painted surfaces that are seen from space
// or that shine (the outer frame, window panes); everything else inside needs only the painted light
class OutsideLighting extends RealLighting {
  constructor(painted) { super(1); this.painted = painted; }
  start(builder) { this.pd = vec3(0).toVar(); super.start(builder); }
  direct(a, builder) { super.direct(a, builder); this.painted.direct({ ...a, reflectedLight: { ...a.reflectedLight, directDiffuse: this.pd } }, builder); }
  indirect(builder) {
    super.indirect(builder);
    const l = builder.context.reflectedLight, inn = insideF(vWp), pi = vec3(0).toVar();
    this.painted.indirect({ context: { ...builder.context, reflectedLight: { ...l, indirectDiffuse: pi } } });
    l.directDiffuse.assign(mix(l.directDiffuse, this.pd, inn)); l.indirectDiffuse.assign(mix(l.indirectDiffuse, pi, inn));
    l.directSpecular.mulAssign(inn.mul(-0.85).add(1)); l.indirectSpecular.mulAssign(inn.mul(-0.8).add(1));
  }
}
function outsideLight(n) { const base = n.setupLightingModel; n.setupLightingModel = b => new OutsideLighting(base.call(n, b)); return n; }
// make a patched material true again (its light, and the map and normal read without the painted look's blur); k scales the indirect light
export function realLight(n, k = 1) {
  const o = n.userData.patch; n.setupLightingModel = () => new RealLighting(k); // (toNode gives real materials three's bare model, and planets the painted one)
  if (o.key == 'planet') return n;
  if (n.map) { let c = texture(n.map).bias(2.6).mul(vec4(materialReference('color', 'color', n), 1)); if (o.macro === true) c = c.mul(vec4(vec3(macroK()), 1)); n.colorNode = c; }
  if (o.macro === true) n.roughnessNode = clamp(materialRoughness.mul(macroK().sub(0.78).mul(0.36 / 0.44).add(0.82)), 0, 1);
  if (n.normalMap) n.normalNode = normalMap(texture(n.normalMap), materialReference('normalScale', 'vec2').mul(0.45));
  return n;
}

// the hooks of main.js' mats, by the marker each leaves in its options (main.js describes the surfaces; here is how they are drawn)
const SHEEN = ['frame', 'winLit', 'winDark']; // (on the walls and roofs the painted light leaves out under one part in a hundred: not worth the physical model)
export function dressMats(mats) {
  for (const n of new Set(Object.values(mats))) {
    const o = n && n.userData.patch; if (!o) continue;
    if (o.real) realLight(n); else if (o.macro == 'plain') n.colorNode = plainColor(n);
    if (!o.real && SHEEN.some(k => mats[k] == n)) outsideLight(n);
    if (o.key == 'roof') n.colorNode = roofColor();
    if (o.key == 'fall') { n.positionNode = fallPos(); n.colorNode = fallColor(n.map)(n); o.indirectK = () => float(1.18); }
    if (o.key == 'glass') o.directK = () => smoothstep(-0.05, 0.25, sunE(vWp)); // (the glazing catches no sun on the night side)
  }
}
