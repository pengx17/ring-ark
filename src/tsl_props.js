// Props of the painted scene as node materials: points drawn as camera-facing quads (stars, fireflies, pollen, chimney
// smoke), the thin air around the planets, the bow in the spray, and the hooks of the village's plain surfaces (main.js mats)
import * as T from 'three';
import { Fn, float, sqrt, vec2, vec3, vec4, mix, smoothstep, clamp, dot, normalize, max, min, abs, pow, sin, cos, atan, floor, fract, length, texture, uv, cameraPosition, cameraViewMatrix, positionLocal, positionWorld, modelWorldMatrix, normalGeometry, normalView, screenDPR, vertexStage, varying, instancedBufferAttribute, materialRoughness, materialReference, normalMap, vertexColor, diffuseColor } from 'three/tsl';
import { U, R, TAU, WATER, liftTex } from './common.js';
import { vn, vWp, sunE, sunDir, insideF, macroK, baseColor, lampGate, setShare } from './tsl.js';
const sunDirAt = p => sunDir(p);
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
// Layered opaque-core waterfall curtain & sculpted cloud-foam spheres
// Adapted from CaptainProton42/GodotWaterfallShader (MIT); the layering of streaks is an idea seen in abenoharukas/waterfall (no code taken: it carries no licence)
// seconds since the water left the lip, at a point `drop` of the way down (a unit of uv is 40 m): it leaves at 2 m/s and falls freely, so
// whatever rides on it moves slowly at the top and fast below, and stretches as it goes, as real water does (at a fixed speed it ran ten times too fast)
const tauAt = drop => sqrt(drop.mul(2 * 9.8 * 40).add(4)).sub(2).div(9.8);
const fallPos = Fn(() => {
  const u = uv(), drop = clamp(float(1.0).sub(u.y), 0.0, 1.15), ride = tauAt(drop).sub(U.uTime);
  const vcR = vertexColor().r, t = U.uTime, p = positionLocal;
  const upW = vec3(normalize(p.xy.negate()), 0);
  const isCloud = smoothstep(0.74, 0.78, vcR).mul(sstep(0.86, 0.82, vcR));
  const surge = sin(ride.mul(5.0).add(p.z.mul(0.45)))
    .add(sin(ride.mul(8.0).sub(p.z.mul(0.65))).mul(0.45));
  const curAmp = smoothstep(0.04, 0.55, drop).mul(smoothstep(0.0, 0.06, u.x)).mul(smoothstep(0.0, 0.06, float(1.0).sub(u.x))).mul(0.18);
  const b1 = sin(p.x.mul(1.85).add(t.mul(2.3)).add(p.z.mul(0.9))).mul(0.28);
  const b2 = sin(p.z.mul(2.35).sub(t.mul(2.9)).add(p.y.mul(1.3))).mul(0.24);
  const b3 = cos(p.y.mul(2.80).add(t.mul(2.1)).sub(p.x.mul(1.4))).mul(0.18);
  const puff = b1.add(b2).add(b3);
  const cloudLift = sin(p.z.mul(1.25).add(t.mul(2.6))).mul(0.18).add(0.14);
  return p.add(normalGeometry.mul(mix(surge.mul(curAmp), puff, isCloud))).add(upW.mul(cloudLift.mul(isCloud)));
});
const fallColor = foam => n => Fn(() => {
  const u = uv(), t = U.uTime, p = vWp, vcR = vertexColor().r;
  const f = (a, b) => texture(foam, vec2(a, b)).r;
  const upW = vec3(normalize(p.xy.negate()), 0);
  const nW = normalize(modelWorldMatrix.mul(vec4(normalGeometry, 0)).xyz);
  const isCloud = smoothstep(0.74, 0.78, vcR).mul(sstep(0.86, 0.82, vcR));
  const thF = atan(p.x, p.y.negate()), hF = float(R).sub(length(p.xy));
  const thP = thF.add(TAU).sub(floor(thF.add(TAU).div(TAU)).mul(TAU));
  const isDam = smoothstep(3.45, 3.48, thP).mul(sstep(3.64, 3.59, thP)).mul(isCloud.oneMinus());
  const dPool = abs(sin(thF.sub(0.78).mul(0.5))).mul(2.0);
  const isPool = sstep(0.14, 0.05, dPool).mul(sstep(55.0, 38.0, hF));
  const depthSoft = softDepthFade(mix(float(0.32), float(0.95), isCloud));

  const drop = clamp(float(1.0).sub(u.y), 0.0, 1.15);
  const nUp = dot(nW, upW), nSun = clamp(dot(nW, sunDirAt(p)), 0.0, 1.0);
  const V = normalize(cameraPosition.sub(p));

  const topCol = vec3(0.03, 0.48, 0.56);
  const midCol = vec3(0.02, 0.38, 0.48);
  const botCol = vec3(0.02, 0.32, 0.44);
  const curCol = mix(mix(topCol, midCol, smoothstep(0.06, 0.52, drop)), botCol, smoothstep(0.45, 0.95, drop)).toVar();

  const ride = tauAt(drop).sub(t); // (what rides on the water, by when it left the lip)
  const sFast = f(ride.mul(-0.34), u.x.mul(5.2).add(0.61));
  const sWide = f(ride.mul(-0.22), u.x.mul(2.2).add(0.17));
  const sFine = f(ride.mul(-0.5), u.x.mul(9.4).add(0.29));

  const bx = fract(u.x.mul(4.0));
  const bayOpen = smoothstep(0.04, 0.14, bx).mul(sstep(0.96, 0.86, bx));
  const sWob = sin(ride.mul(-2.2).add(u.x.mul(19.0))).mul(0.05);
  const ribA = pow(abs(sin(bx.add(sWob.mul(0.35)).mul(TAU))), 1.25);
  const ribB = pow(abs(sin(bx.sub(sWob.mul(0.25)).mul(TAU * 1.5).add(0.55))), 1.35);
  const ribPattern = clamp(ribA.mul(0.74).add(ribB.mul(0.36)).mul(bayOpen), 0.0, 1.0);
  const splitProg = smoothstep(0.02, 0.26, drop);
  const ribMask = mix(bayOpen.mul(0.55).add(0.45), ribPattern, splitProg).toVar();
  const strandDetail = smoothstep(0.24, 0.68, sWide.mul(0.52).add(sFast.mul(0.48)));
  const damStrand = clamp(ribMask.mul(mix(float(0.58), float(1.22), strandDetail)), 0.0, 1.0).toVar();

  const damCoreFoam = smoothstep(0.60, 0.90, ribMask.mul(0.66).add(sFine.mul(0.42)).add(drop.mul(0.08)));
  const damCrest = smoothstep(0.0, 0.04, drop).mul(sstep(0.14, 0.04, drop)).mul(smoothstep(0.24, 0.64, sWide.add(0.22))).mul(0.60);
  const damSplash = smoothstep(0.80, 0.99, drop).mul(smoothstep(0.28, 0.72, sFast.mul(0.6).add(sFine.mul(0.4)))).mul(0.76);
  const damFoam = clamp(max(max(damCoreFoam.mul(0.72), damCrest), damSplash), 0.0, 0.84);

  const mWide = smoothstep(0.42, 0.60, sWide.add(drop.mul(0.14)));
  const mFast = smoothstep(0.54, 0.70, sFast).mul(smoothstep(0.02, 0.20, drop));
  const otherFoam = clamp(mWide.mul(0.58).add(mFast.mul(0.68)), 0.0, 0.88).mul(mix(float(1.0), float(0.60), isPool));
  const foamW = mix(otherFoam, damFoam, isDam).toVar();

  const mistTone = mix(vec3(0.58, 0.88, 0.96), vec3(0.88, 0.99, 1.0), mix(float(0.45), float(1.0), nSun.mul(0.55).add(sFine.mul(0.45))));
  curCol.assign(mix(curCol, mistTone, foamW));

  const fres = pow(float(1.0).sub(abs(dot(nW, V))), 2.2);
  curCol.addAssign(vec3(0.04, 0.22, 0.28).mul(fres.mul(0.22)).mul(smoothstep(-0.05, 0.25, sunE(p))));

  const rawSide = min(u.x, float(1.0).sub(u.x));
  const damSide = smoothstep(0.008, 0.036, rawSide);
  const otherSide = smoothstep(0.06, 0.24, rawSide);
  const ed = mix(mix(otherSide, smoothstep(0.18, 0.36, rawSide), isPool), damSide, isDam);
  const damA = mix(float(0.03), mix(float(0.60), float(0.92), damFoam), smoothstep(0.22, 0.72, damStrand));
  const otherA = mix(mix(float(0.52), float(0.82), foamW), mix(float(0.32), float(0.68), foamW), isPool);
  const curAlpha = mix(otherA, damA, isDam).mul(ed).mul(clamp(vcR.mul(1.18), 0.0, 1.0));

  const puffA = vnF(p.mul(0.62).sub(upW.mul(t.mul(1.6))));
  const puffB = vnF(p.mul(1.45).add(vec3(t.mul(1.0), t.mul(-1.4), t.mul(0.8))));
  const puff = puffA.mul(0.58).add(puffB.mul(0.42));
  const cloudLit = smoothstep(-0.30, 0.65, nUp.mul(0.50).add(nSun.mul(0.38)).add(puff.mul(0.52)));
  const cloudCol = mix(vec3(0.76, 0.92, 0.96), vec3(0.94, 0.99, 1.0), cloudLit);
  const edgeFade = pow(smoothstep(0.16, 0.78, abs(dot(nW, V)).add(puff.sub(0.42).mul(0.46))), 1.40);
  const cloudAlpha = edgeFade.mul(smoothstep(0.20, 0.60, puff.add(0.24))).mul(0.66);

  const outCol = mix(curCol, cloudCol, isCloud);
  const outA = mix(curAlpha, cloudAlpha, isCloud).mul(depthSoft);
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

const vnF = Fn(([x]) => {
  const i = floor(x), f = fract(x), u = f.mul(f).mul(f.mul(-2).add(3)).toVar();
  const q0 = fract(i.mul(0.3183099).add(0.1)).mul(17).toVar(), q1 = fract(i.add(1).mul(0.3183099).add(0.1)).mul(17).toVar();
  const px = vec4(q0.x, q1.x, q0.x, q1.x).toVar(), py = vec4(q0.y, q0.y, q1.y, q1.y).toVar(), pxy = px.mul(py).toVar(), sxy = px.add(py).toVar();
  const c = mix(fract(pxy.mul(q0.z).mul(sxy.add(q0.z))), fract(pxy.mul(q1.z).mul(sxy.add(q1.z))), u.z).toVar(), d = mix(c.xz, c.yw, u.x).toVar();
  return mix(d.x, d.y, u.y);
}).setLayout({ name: 'vnCliff', type: 'float', inputs: [{ name: 'x', type: 'vec3' }] });

const cliffPaint = Fn(([vc]) => {
  const p = positionWorld.toVar();
  const vGeo = vertexStage(Fn(() => {
    const pw = positionWorld, rr = length(pw.xy), hg = float(R).sub(rr), th = atan(pw.x, pw.y.negate()), sA = th.mul(R);
    const wl = float(WATER).add(texture(liftTex, vec2(th.div(TAU), 0.5)).level(0).r);
    const dip = sA.mul(0.024).sub(pw.z.mul(0.030)).add(sin(sA.mul(0.042)).mul(cos(pw.z.mul(0.042))).mul(0.45));
    return vec4(sA, hg, hg.sub(wl), dip);
  })()).toVar();
  const sA = vGeo.x, hg = vGeo.y, hW = vGeo.z, dip = vGeo.w;
  const nW = normalize(varying(normalGeometry)).toVar();
  const nUp = vertexStage(dot(normalize(normalGeometry), vec3(normalize(positionWorld.xy.negate()), 0))).toVar();
  const dd = vertexStage(length(positionWorld.sub(cameraPosition))).toVar();
  const nearF = sstep(210.0, 55.0, dd).toVar();
  const fineF = sstep(115.0, 28.0, dd).toVar();

  const nBroad = vnF(p.mul(0.16).add(7.3)).toVar();
  const nMid = vnF(p.mul(0.46).add(31.7)).toVar();
  const nStrata = vnF(vec3(sA.mul(0.055), hg.mul(0.095), p.z.mul(0.055))).toVar();

  const yBed = hg.add(dip).toVar();
  const st = yBed.mul(0.28).add(sin(yBed.mul(0.22)).mul(0.85)).add(sin(yBed.mul(0.51).add(1.4)).mul(0.32)).add(nStrata.sub(0.5).mul(0.3)).toVar(); // (beds all but level: wavier, one bed's edge on a wall read as a great see-through disc)
  const bId = floor(st), bf = fract(st);
  const hb = fract(sin(bId.mul(12.9898).add(4.13)).mul(43758.5453)).toVar();
  const hb2 = fract(sin(bId.mul(39.346).add(11.7)).mul(24634.6345)).toVar();

  const bedCol = mix(
    mix(vec3(0.89, 0.87, 0.91), vec3(1.12, 1.03, 0.88), smoothstep(0.14, 0.52, hb)),
    mix(vec3(1.14, 1.08, 0.96), vec3(0.90, 0.82, 0.74), smoothstep(0.50, 0.90, hb2)),
    smoothstep(0.44, 0.78, hb)
  );

  const br1 = smoothstep(0.24, 0.76, nBroad), br2 = smoothstep(0.26, 0.74, nMid);
  const brush = mix(vec3(0.91, 0.90, 0.94), vec3(1.11, 1.05, 0.93), br1).mul(mix(0.92, 1.07, br2));

  const bedHasSeam = smoothstep(0.32, 0.54, hb2);
  const monolithBreak = smoothstep(0.28, 0.62, nBroad);
  const seamGate = smoothstep(0.24, 0.68, nStrata).mul(bedHasSeam).mul(monolithBreak);
  const seam = sstep(0.048, 0.008, bf).mul(seamGate).mul(0.34).mul(nearF);
  const lipHi = smoothstep(0.03, 0.09, bf).mul(sstep(0.22, 0.09, bf)).mul(seamGate).mul(0.13).mul(nearF);

  const wFace = smoothstep(0.25, 0.75, abs(nW.z));
  const uH = mix(sA.mul(0.79).add(p.z.mul(0.61)), p.z.mul(0.79).sub(sA.mul(0.61)), wFace)
    .add(yBed.mul(0.08)).add(nStrata.sub(0.5).mul(2.8)).mul(0.13).add(bId.mul(0.618));
  const jCell = floor(uH), jf = abs(fract(uH).sub(0.5));
  const jTone = mix(0.93, 1.07, fract(sin(jCell.mul(78.233).add(bId.mul(19.1))).mul(43758.5453)));
  const jExist = smoothstep(0.58, 0.78, fract(sin(jCell.mul(41.17).add(bId.mul(13.7))).mul(43758.5453)));
  const jGate = smoothstep(0.46, 0.78, nBroad).mul(jExist);
  const joint = sstep(0.022, 0.004, jf).mul(jGate).mul(0.26).mul(nearF);

  const bevEdge = smoothstep(0.34, 0.58, nUp).mul(sstep(0.92, 0.66, nUp));
  const dN = length(normalView.dFdx()).add(length(normalView.dFdy()));
  const cornerEdge = smoothstep(0.10, 0.42, dN).mul(fineF);
  const edgeHi = clamp(bevEdge.mul(0.12).add(cornerEdge.mul(0.11)), 0, 0.18);

  const isSide = sstep(0.82, 0.55, nUp);
  const rockMul = min(bedCol.mul(brush).mul(mix(float(1.0), jTone, isSide.mul(0.75)))
    .mul(float(1.0).sub(seam.mul(isSide)).sub(joint.mul(isSide)).add(lipHi.mul(isSide)).add(edgeHi)), vec3(1.24));

  const isGreenVC = smoothstep(1.02, 1.18, vc.g.div(max(vc.r, 0.01)));
  const ledgeTop = smoothstep(0.76, 0.94, nUp);
  const mossPat = nBroad.mul(0.65).add(nMid.mul(0.35));
  const mossCreep = smoothstep(0.34, 0.78, nUp).mul(smoothstep(0.38, 0.68, mossPat)).mul(0.85);
  const turfC = mix(vec3(0.095, 0.135, 0.032), vec3(0.155, 0.195, 0.048), smoothstep(0.26, 0.74, nBroad));
  const stoneTopC = vec3(0.21, 0.185, 0.14).mul(mix(0.86, 1.10, br1));
  const topMix = smoothstep(0.22, 0.64, mossPat);
  const ledgeCol = mix(stoneTopC, turfC, clamp(topMix.add(isGreenVC.mul(0.28)), 0, 0.92));
  const baseRock = mix(vc, vec3(0.22, 0.185, 0.135), isGreenVC.mul(0.85)).mul(rockMul);
  const col = mix(baseRock, ledgeCol, clamp(max(ledgeTop.mul(0.86), mossCreep.mul(0.68)), 0, 0.92)).toVar();

  const wetVar = nBroad.mul(1.90).add(nMid.mul(0.85)).add(0.42);
  const wetM = smoothstep(wetVar.sub(1.45), wetVar, hW).oneMinus().mul(smoothstep(-2.6, 0.1, hW));
  const alreadyWet = sstep(0.135, 0.095, max(vc.r, vc.g)).mul(sstep(0.9, 0.2, hW));
  const wetAdd = wetM.mul(alreadyWet.mul(0.75).oneMinus()).mul(0.68);
  col.mulAssign(mix(vec3(1.0), vec3(0.76, 0.80, 0.82), wetAdd));
  const tideMoss = smoothstep(0.05, 0.45, hW).mul(sstep(1.35, 0.45, hW)).mul(smoothstep(0.46, 0.80, nBroad)).mul(0.22);
  col.assign(mix(col, vec3(0.09, 0.13, 0.08), tideMoss));

  return col;
});

const cliffIndirect = Fn(() => {
  return vertexStage(Fn(() => {
    const pw = positionWorld, hg = float(R).sub(length(pw.xy)), th = atan(pw.x, pw.y.negate());
    const wl = float(WATER).add(texture(liftTex, vec2(th.div(TAU), 0.5)).level(0).r);
    const hW = max(hg.sub(wl), 0);
    const slotLow = sstep(20.0, 2.0, hW);
    const waterBounce = vec3(0.95, 1.04, 1.06);
    return mix(vec3(1.0), waterBounce, slotLow.mul(0.28));
  })());
});

export const cliffHooks = () => ({
  noRim: 1,
  indirectK: () => cliffIndirect(),
  tsl: {
    setup(n) {
      n.setupDiffuseColor = function (b) {
        T.MeshStandardNodeMaterial.prototype.setupDiffuseColor.call(this, b);
        diffuseColor.assign(vec4(cliffPaint(diffuseColor.rgb), 1));
      };
    },
  },
});

// the hooks of main.js' mats, by the marker each leaves in its options (main.js describes the surfaces; here is how they are drawn)
const SHEEN = ['frame', 'winLit', 'winDark']; // (on the walls and roofs the painted light leaves out under one part in a hundred: not worth the physical model)
export function dressMats(mats) {
  for (const n of new Set(Object.values(mats))) {
    const o = n && n.userData.patch; if (!o) continue;
    if (o.real) realLight(n); else if (o.macro == 'plain') n.colorNode = plainColor(n);
    if (!o.real && SHEEN.some(k => mats[k] == n)) outsideLight(n);
    if (o.key == 'roof') n.colorNode = roofColor();
    if (o.key == 'fall') { n.positionNode = fallPos(); n.colorNode = fallColor(n.map)(n); o.indirectK = () => float(0.92); }
    if (o.key == 'glass') o.directK = () => smoothstep(-0.05, 0.25, sunE(vWp)); // (the glazing catches no sun on the night side)
  }
}
