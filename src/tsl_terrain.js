// The land and the water as node materials
import * as T from 'three';
import { Fn, If, Loop, Break, Discard, pass, float, vec2, vec3, vec4, mix, smoothstep, step, clamp, dot, cross, normalize, max, min, abs, pow, sqrt, sin, cos, atan, fract, floor, length, reflect, mod, log2, exp, exp2, fwidth, uniformArray, positionWorld, positionLocal, positionView, positionViewDirection, normalGeometry, normalView, normalMap, uv, varying, varyingProperty, attribute, vertexColor, diffuseColor, roughness, texture, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, cameraNear, cameraFar, screenUV, screenSize, perspectiveDepthToViewZ, BRDF_GGX, EnvironmentBRDF } from 'three/tsl';
import { POOL, VIEW, TD, LOCKDZ, sag } from './terrain.js';
import { BIGT, liftTex, U, R, HW, WATER, TAU, PI, LOW } from './common.js';
import { sunE, sunDir, insideF, dayF, lampGate } from './tsl.js';
const sunDirAt = p => sunDir(p);

// smoothstep that also takes its edges the other way round (WGSL refuses constant edges that fall)
const ss = (a, b, x) => a <= b ? smoothstep(a, b, x) : smoothstep(b, a, x).oneMinus();
// the value noise of tsl.js (vn), the same numbers to the last bit, but as one WGSL function (some twenty call sites would each inline
// eight hashes) and with the hash's fract taken once per axis, not once per corner
const vn = Fn(([x]) => { const i = floor(x), f = fract(x), u = f.mul(f).mul(f.mul(-2).add(3)).toVar();
  const q0 = fract(i.mul(0.3183099).add(0.1)).mul(17).toVar(), q1 = fract(i.add(1).mul(0.3183099).add(0.1)).mul(17).toVar();
  const px = vec4(q0.x, q1.x, q0.x, q1.x).toVar(), py = vec4(q0.y, q0.y, q1.y, q1.y).toVar(), pxy = px.mul(py).toVar(), sxy = px.add(py).toVar();
  const c = mix(fract(pxy.mul(q0.z).mul(sxy.add(q0.z))), fract(pxy.mul(q1.z).mul(sxy.add(q1.z))), u.z).toVar(), d = mix(c.xz, c.yw, u.x).toVar();
  return mix(d.x, d.y, u.y); }).setLayout({ name: 'vnT', type: 'float', inputs: [{ name: 'x', type: 'vec3' }] });
// how far round the ring from angle c (0..pi)
const ringD = (th, c) => abs(mod(th.sub(c).add(PI), TAU).sub(PI));
const hash1 = (x, k = 43758.5) => fract(sin(x).mul(k));
const bedStones = Fn(([q, dens]) => {
  const g = floor(q).toVar(), f = fract(q).toVar();
  const cov = float(0.0).toVar(), shade = float(0.5).toVar();
  for (let iy = -1; iy <= 1; iy++) {
    for (let ix = -1; ix <= 1; ix++) {
      const o = vec2(float(ix), float(iy));
      const c = g.add(o);
      const h1 = fract(sin(dot(c, vec2(127.1, 311.7))).mul(43758.5453)).toVar();
      const h2 = fract(sin(dot(c, vec2(269.5, 183.3))).mul(43758.5453)).toVar();
      const h3 = fract(sin(dot(c, vec2(419.2, 371.9))).mul(43758.5453)).toVar();
      const h4 = fract(sin(dot(c, vec2(113.5, 271.9))).mul(43758.5453));
      If(h4.greaterThan(dens), () => {
        const d = o.add(vec2(h1.mul(0.68).add(0.16), h2.mul(0.68).add(0.16))).sub(f).toVar();
        const ang = h3.mul(TAU), cs = cos(ang), sn = sin(ang);
        const rx = d.x.mul(cs).sub(d.y.mul(sn));
        const ry = d.x.mul(sn).add(d.y.mul(cs)).mul(mix(float(0.62), float(1.38), fract(h1.mul(3.71))));
        const pa = atan(ry, rx);
        const poly = float(1.0).add(cos(pa.mul(3.0).add(h2.mul(TAU))).mul(0.13)).add(cos(pa.mul(5.0).sub(h1.mul(TAU))).mul(0.08));
        const rad = mix(float(0.15), float(0.39), h3.mul(h3)).mul(poly);
        const nd = length(vec2(rx, ry)).div(max(rad, float(0.05)));
        const m = ss(1.08, 0.62, nd).toVar();
        If(m.greaterThan(cov), () => { cov.assign(m); shade.assign(fract(h1.mul(7.13))); });
      });
    }
  }
  return vec2(cov, shade);
}).setLayout({ name: 'bedStones3', type: 'vec2', inputs: [{ name: 'q', type: 'vec2' }, { name: 'dens', type: 'float' }] });

// ---- the land -------------------------------------------------------------------------------------------------------------------
// the colour of the ground before the vertex colour (which the material multiplies in): the layer weights first (grass, earth, rock,
// paving: where two meet, soft noise decides the edge), then only the layers that show at this pixel are painted
const terrainRGB = Fn(() => {
  const p = positionWorld.toVar(), spl = attribute('splat', 'vec3').toVar(), aut = attribute('aut', 'float').toVar(), vc = vertexColor().rgb.toVar(), vcN = max(vc, vec3(0.2)).toVar();
  const rr = length(p.xy).toVar(), hg = float(R).sub(rr).toVar(), th = atan(p.x, p.y.negate()).toVar(), hgw = hg.sub(texture(liftTex, vec2(th.div(TAU), 0.5)).level(0).r).toVar(), /* (its height over the river there) */ sA = th.mul(R).toVar();
  const bam = ss(0.66, 0.3, ringD(th, 4.52)).toVar(); // the bamboo reach
  const w = vec4(max(0, float(1).sub(spl.x).sub(spl.y).sub(spl.z)), spl).toVar(), has = step(0.004, w).toVar();
  const b2 = vn(p.mul(0.9).add(5)).toVar(), bw = has.toVar();
  If(dot(has, vec4(1)).greaterThan(1.5), () => {
    const m = w.add(vec4(b2, vn(p.mul(0.9).add(31)), vn(p.mul(0.9).add(47)), vn(p.mul(0.9).add(63))).mul(0.55)).mul(has).toVar();
    bw.assign(max(m.sub(max(max(m.x, m.y), max(m.z, m.w)).sub(0.025)), 0)); bw.divAssign(max(dot(bw, vec4(1)), 1e-4)); });
  // the autumn wood's floor: fallen leaves in a few oranges
  const lit = vec3(0).toVar(); If(aut.greaterThan(0.12), () => { lit.assign(mix(vec3(0.33, 0.07, 0.007), vec3(0.41, 0.12, 0.01), smoothstep(0.3, 0.7, vn(p.mul(0.3).add(50))))); });
  const out = vec3(0).toVar(), vl = dot(vc, vec3(0.3333)).div(vcN); // (the earth of the paths and the paving keep their own colour: the meadow's yellow tint in the vertex colour is the grass's, not theirs)
  If(bw.x.greaterThan(0), () => { // the warm olive of The Witness' turf, in soft lighter and darker swaths (the grass repeats these: grassHooks in tsl_foliage.js); olive, not a lime green
    const g = mix(vec3(0.068, 0.09, 0.008), vec3(0.084, 0.104, 0.01), smoothstep(0.4, 0.6, vn(p.mul(0.22)).mul(0.85).add(b2.mul(0.15)))).toVar();
    g.assign(mix(g, vec3(0.058, 0.084, 0.012), smoothstep(0.6, 0.7, vn(p.mul(0.07).add(21)))));
    g.assign(mix(g, g.mul(vec3(1.22, 1.1, 0.62)), bam.mul(0.85))); // the bamboo reach: a sunny yellow-green
    g.assign(mix(g, lit, smoothstep(0.12, 0.4, aut))); // (no noise at the edge of the leaf litter: green patches inside the autumn wood broke its one colour)
    out.addAssign(g.mul(2.1).mul(bw.x)); });
  If(bw.y.greaterThan(0), () => { // a trodden grey-buff earth, not a yellow band: soft hollows and worn patches a metre or two across; under the autumn wood, leaf litter too
    const c = mix(vec3(0.245, 0.222, 0.182), vec3(0.285, 0.258, 0.208), smoothstep(0.2, 0.8, vn(p.mul(0.06).add(9))));
    const k = smoothstep(0.3, 0.7, vn(p.mul(0.35).add(4))).mul(0.28).add(smoothstep(0.35, 0.65, vn(p.mul(1.1).add(8))).mul(0.08)).add(0.8);
    out.addAssign(mix(c.mul(k), lit.mul(1.7), smoothstep(0.15, 0.6, aut)).mul(vl).mul(bw.y)); });
  If(bw.z.greaterThan(0), () => { // rock strata: horizontal beds of a few metres, each its own shade of grey, ochre or buff, a dark seam under each bed
    const st = hg.mul(0.14).add(vn(vec3(sA.mul(0.03), 0, p.z.mul(0.03))).sub(0.5).mul(1.2)).toVar(), hb = hash1(floor(st).mul(12.9898)).toVar(), sf = fract(st).toVar();
    const rk = mix(mix(vec3(0.25, 0.25, 0.25), vec3(0.36, 0.29, 0.2), smoothstep(0.3, 0.7, hb)), vec3(0.42, 0.39, 0.33), step(0.78, hb));
    out.addAssign(rk.mul(float(1).sub(smoothstep(0, 0.09, sf).oneMinus().mul(0.35)).sub(smoothstep(0.85, 1, sf).mul(0.12))).mul(bw.z)); });
  If(bw.w.greaterThan(0), () => { // the yards are paved: courses of flagstones, each its own shade, with thin dark joints
    const c = mix(vec3(0.47, 0.44, 0.38), vec3(0.5, 0.465, 0.4), smoothstep(0.2, 0.8, vn(p.mul(0.05).add(21)))), q0 = vec2(sA.div(1.15), p.z.div(0.8)).toVar(), q = vec2(q0.x.add(floor(q0.y).mul(0.5)), q0.y).toVar();
    const f = fract(q).toVar(), hs = hash1(dot(floor(q), vec2(12.99, 78.23))), e = min(min(f.x, f.x.oneMinus()).mul(1.15), min(f.y, f.y.oneMinus()).mul(0.8));
    out.addAssign(c.mul(hs.mul(0.1).add(0.95)).mul(mix(0.7, 1, smoothstep(0.012, 0.03, e))).mul(vl).mul(bw.w)); });
  // material follows the smooth slope, so grass/rock/snow edges are curves, not saw-teeth of single triangles (its noise, and the snow,
  // only where they can show: on slopes, in the karst, in the snowy range)
  const nUp = dot(normalize(varying(normalGeometry)), vec3(normalize(p.xy.negate()), 0)).toVar(), up = nUp.toVar(), gR = bw.x.add(bw.z).toVar(), alp = ss(0.8, 0.45, ringD(th, 0.22)).toVar();
  If(nUp.lessThan(mix(float(0.82), float(0.997), step(0.001, bam))), () => { up.addAssign(vn(p.mul(0.35)).sub(0.5).mul(0.06)); });
  const mar = ss(0.78, 0.5, ringD(th, 3)), lo = float(0.7).sub(bam.mul(0.5)).sub(mar.mul(0.7)).toVar(); // (bamboo: the karst towers are clothed in green, rock only on the sheerest faces; the marsh: its slopes stay grass, rock only on true cliffs)
  const rockF = max(smoothstep(lo, lo.add(0.06), up).oneMinus(), bam.mul(smoothstep(5, 7, hgw)).mul(smoothstep(0.93, 0.965, up).oneMinus())).mul(gR); // (the karst's flanks under their boulders a dark cleft-stone, so no lit hill skin shows between them)
  const rkT = mix(mix(vec3(0.2, 0.188, 0.17), vec3(0.15, 0.132, 0.1), bam), vec3(0.11, 0.12, 0.14), alp).mul(0.99); // slate in the snowy range, warm grey elsewhere; linear values, so they read as mid-dark rock after the light
  out.assign(mix(out, rkT.div(vcN), rockF));
  If(alp.greaterThan(0), () => { // snow lies on every face it can hold on above the snow line, and caps the summits
    const hs = vn(p.mul(0.12).add(7)).toVar();
    const line = mix(float(1e3), hs.sub(0.5).mul(6).add(21).add(vn(p.mul(0.03)).mul(6)).add(vn(p.mul(0.21).add(13)).sub(0.5).mul(5)), alp).toVar(); // (a ragged edge: no smooth cream contour)
    const snow = smoothstep(line.sub(0.8), line.add(0.8), hgw).mul(smoothstep(0.3, 0.38, up.add(step(line.add(14), hgw).mul(0.25)))).mul(gR).mul(smoothstep(3.7, 5.4, length(vec2(mod(atan(positionWorld.x, positionWorld.y.negate()), TAU).sub(VIEW.t).mul(R - 50.7), positionWorld.z.sub(VIEW.z))))); // (none where one stands to see the figure)
    out.assign(mix(out, vec3(0.7, 0.74, 0.8).mul(hs.mul(0.06).add(0.94)).div(vcN), snow)); }); // (snow a soft blue-white, below paper white: it no longer glares as a flat sheet from across the drum)
  out.mulAssign(smoothstep(0.18, 0.45, spl.x).mul(smoothstep(0.62, 0.92, spl.x).oneMinus()).mul(-0.3).add(1)); // the path's edge: a band of darker, damp, trodden earth where it meets the grass
  out.assign(mix(out, vec3(0.42, 0.44, 0.47), smoothstep(1.5, 1.85, vc.y))); // (the snow painted into the vertex colours)
  const sub = ss(WATER + 0.08, WATER - 0.30, hgw).toVar();
  If(sub.greaterThan(0.005), () => {
    const bedSand = mix(vec3(0.15, 0.23, 0.18), vec3(0.19, 0.27, 0.21), smoothstep(0.25, 0.75, vn(p.mul(0.13).add(11.0)))).toVar();
    const stoneFade = smoothstep(WATER - 4.8, WATER - 0.6, hgw).toVar();
    const bed = bedSand.toVar();
    If(stoneFade.greaterThan(0.01), () => {
      const clus = smoothstep(0.38, 0.72, vn(vec3(sA.mul(0.075), p.z.mul(0.075), float(3.1)))).toVar();
      const stBig = bedStones(vec2(sA, p.z).mul(0.18), float(0.62)).toVar();
      const cBig = mix(vec3(0.24, 0.34, 0.27), vec3(0.36, 0.46, 0.35), stBig.y);
      bed.assign(mix(bed, cBig, stBig.x.mul(mix(float(0.32), float(0.95), clus)).mul(stoneFade).mul(0.92)));
      const midGate = clus.mul(smoothstep(WATER - 3.6, WATER - 0.2, hgw)).toVar();
      If(midGate.greaterThan(0.02), () => {
        const stMid = bedStones(vec2(sA.add(13.7), p.z.sub(7.3)).mul(0.36), float(0.56)).toVar();
        const cMid = mix(vec3(0.23, 0.33, 0.26), vec3(0.34, 0.44, 0.33), stMid.y);
        bed.assign(mix(bed, cMid, stMid.x.mul(midGate).mul(0.88)));
      });
      const smGate = clus.mul(smoothstep(WATER - 2.2, WATER - 0.1, hgw)).toVar();
      If(smGate.greaterThan(0.02), () => {
        const stSm = bedStones(vec2(sA.sub(21.1), p.z.add(19.4)).mul(0.68), float(0.60)).toVar();
        const cSm = mix(vec3(0.22, 0.32, 0.25), vec3(0.32, 0.42, 0.32), stSm.y);
        bed.assign(mix(bed, cSm, stSm.x.mul(smGate).mul(0.82)));
      });
    });
    const bedSlope = smoothstep(0.25, 0.65, nUp);
    out.assign(mix(out, bed.div(vcN), sub.mul(bedSlope)));
  });
  return out;
});
// the patch() hook. The colour goes in after three's own diffuse (white x vertex colour), not through colorNode: the shadow pass would
// take colorNode along (for its alpha) and paint the whole land once more into the shadow map
export const terrainTSL = { setup(n) {
  n.setupDiffuseColor = function (b) { T.MeshStandardNodeMaterial.prototype.setupDiffuseColor.call(this, b); const c = diffuseColor.rgb.mul(terrainRGB()).toVar(), leaf = smoothstep(0.80, 0.62, c.g.div(c.r.max(1e-3))).mul(smoothstep(0.30, 0.14, c.b.div(c.r.max(1e-3)))).mul(U.uBloom); /* (in blossom the floor of red and gold leaves is one of petals) */ diffuseColor.assign(vec4(mix(c, U.uBL.mul(c.r.mul(0.6).add(0.4)), leaf), 1)); };
  n.setupEnvironment = () => null; // (its light has no use for the environment map)
} };

// ---- the water ------------------------------------------------------------------------------------------------------------------
// Water optics incorporate MIT-licensed components from:
// - owenyuwono/poseidon (Copyright (c) 2026 owenyuwono, MIT): exact dielectric Fresnel (n=1.34)
// - baditaflorin/threejs-water-free (Copyright (c) 2026 Florin Badita, MIT): per-channel Beer-Lambert absorption, refraction & shoreline surf
// - norio/three-stylized-water (MIT): parallax underwater foam shadows & clear optical water body
const N_WATER = 1.34, ETA_AW = 1 / N_WATER;
const fresnelDielectric = (cosI, eta) => {
  const ci = abs(cosI).toVar(), e = float(eta);
  const k = float(1).sub(e.mul(e).mul(float(1).sub(ci.mul(ci)))).toVar();
  const ct = sqrt(max(k, float(0))).toVar();
  const ec = e.mul(ci), et = e.mul(ct);
  const rs = ec.sub(ct).div(max(ec.add(ct), float(1e-5))), rp = et.sub(ci).div(max(et.add(ci), float(1e-5)));
  return rs.mul(rs).add(rp.mul(rp)).mul(0.5);
};
const vWaveH = varyingProperty('float', 'vWaveH');
const vBaseSZ = varyingProperty('vec2', 'vBaseSZ');
const SSR = !LOW || BIGT; // screen-space reflections, and white water round what stands in the stream
const MAX_BOATS = 4, MAX_SPLASH = 3;
const boatPosArr = Array.from({ length: MAX_BOATS }, () => new T.Vector4(0, 0, 1e6, 0));
const boatDirArr = Array.from({ length: MAX_BOATS }, () => new T.Vector4(0, 0, 1, 3.6));
const splashPosArr = Array.from({ length: MAX_SPLASH }, () => new T.Vector4(0, 0, 1e6, 0));
U.boatPosArr = boatPosArr;
U.boatDirArr = boatDirArr;
U.splashPosArr = splashPosArr;
const uBoatPos = uniformArray(boatPosArr, 'vec4');
const uBoatDir = uniformArray(boatDirArr, 'vec4');
const uSplashPos = uniformArray(splashPosArr, 'vec4');
const sq = x => x.mul(x);
let scn = null, dep = null; // (the land's finished pass: its resolved colour and depth, read by the water)
// the water in a pass of its own over the finished scene pass, reading that pass's colour and
// depth, so the scene's multisampled pass is never broken off for copies. Give it the scene pass before the first render and
// once every light is in the scene
const WLAYER = 1;
export function waterOver(water, scene, cam, scenePass) {
  scn = scenePass.getTextureNode('output'); dep = scenePass.getTextureNode('depth'); water.layers.set(WLAYER); water.renderOrder = 1; water.material.depthWrite = true;
  scene.traverse(o => {
    if (o.isLight) o.layers.enable(WLAYER);
    if (o.material?.userData?.patch?.key == 'fall') { o.layers.set(WLAYER); o.renderOrder = 3; }
    if (o.userData?.waterOver) { o.layers.set(WLAYER); o.renderOrder = 5; }
  });
  const wp = pass(scene, cam, { depthBuffer: true, samples: 0 }), l = new T.Layers(); l.set(WLAYER); wp.setLayers(l);
  const ub = wp.updateBefore.bind(wp); wp.updateBefore = f => { f.updateBeforeNode(scenePass); const r = f.renderer, a = r.getClearAlpha(); r.setClearAlpha(0); const q = ub(f); r.setClearAlpha(a); return q; }; // (the scene first: drawn from inside the water's pass it would inherit that pass's layer; and onto nothing: the post chain clears to solid black)
  return { pass: wp, tex: wp.getTextureNode('output'), update: () => {} }; // (drawn onto nothing, so its colour is already multiplied by its alpha: lay it over with scene * (1 - tex.a) + tex.rgb)
}
const linZ = d => perspectiveDepthToViewZ(d, cameraNear, cameraFar).negate(), zAt = q => linZ(dep.sample(q).r), toUV = q => q.mul(vec2(0.5, -0.5)).add(0.5);
export const softDepthFade = Fn(([dist], _) => {
  if (!dep) return float(1);
  const g = zAt(screenUV).add(positionView.z).toVar();
  Discard(g.lessThan(-0.02));
  return smoothstep(0.0, dist, g);
});
const aDp = attribute('aDepth', 'float'), aFl = attribute('aFlow', 'float');
// Continuous 3-band constant-velocity directional advection (zero phase-reset breathing, zero UV shear)
const panTex = (t, q, sx, sy, sp, ox = 0, oy = 0) => texture(t, vec2(q.x.mul(sx).sub(U.uTime.mul(sp)).add(ox), q.y.mul(sy).add(oy)));
const flowN = (t, q, sc) => {
  const tm = U.uTime, wS = smoothstep(0.48, 1.22, aFl), wR = smoothstep(1.15, 2.25, aFl);
  const nCalm = mix(
    texture(t, q.mul(sc).add(vec2(tm.mul(-0.075), tm.mul(0.045)))),
    texture(t, q.mul(sc * 1.45).add(vec2(tm.mul(0.065), tm.mul(-0.055))).add(vec2(0.37, 0.61))),
    0.5
  );
  const nStream = mix(
    panTex(t, q, sc * 0.78, sc * 1.45, 1.05, 0.11, 0.23),
    panTex(t, q, sc * 1.25, sc * 2.15, 1.65, 0.49, 0.71),
    0.5
  );
  const nRapid = mix(
    panTex(t, q, sc * 0.48, sc * 2.15, 2.75, 0.27, 0.41),
    panTex(t, q, sc * 0.85, sc * 3.10, 3.85, 0.67, 0.19),
    0.5
  );
  return mix(mix(nCalm, nStream, wS), nRapid, wR);
};
const waterPos = () => Fn(() => {
  const p = positionLocal, t = U.uTime, th = atan(p.x, p.y.negate()), la = th.mul(R);
  const upW = vec3(normalize(p.xy.negate()), 0).toVar();
  const tanW = normalize(cross(upW, vec3(0, 0, 1))).toVar();
  const bankW = vec3(0, 0, 1);
  vBaseSZ.assign(vec2(la, p.z));

  const shoal = smoothstep(0.14, 2.20, aDp).toVar();
  const thP = mod(th, TAU).toVar();
  const bsW = smoothstep(3.45, 3.53, thP).mul(ss(4.06, 3.86, thP)).toVar();
  const openLake = ss(0.58, 0.22, aFl).mul(smoothstep(0.9, 3.6, aDp)).toVar();
  const wRap = smoothstep(0.82, 2.05, aFl).mul(bsW.mul(0.92).oneMinus()).toVar();
  const msDamp = ss(0.45, 0.22, ringD(th, 1.98)).toVar();
  const seamDamp = smoothstep(0.005, 0.024, ringD(th, 2.873)).mul(smoothstep(0.005, 0.024, ringD(th, 2.2385))).toVar();
  const dFade = ss(320.0, 90.0, length(p.sub(cameraPosition))).toVar();

  const hTotal = float(0).toVar(), dHoriz = vec2(0).toVar();
  const swWarp = sin(la.mul(0.024).sub(p.z.mul(0.017)).add(t.mul(0.08))).mul(7.5)
    .add(cos(la.mul(0.015).add(p.z.mul(0.029)).sub(t.mul(0.06))).mul(5.5));
  const phA = la.mul(0.115).add(p.z.mul(0.072)).add(swWarp.mul(0.12)).sub(t.mul(0.48));
  const phB = la.mul(-0.048).add(p.z.mul(0.072)).add(swWarp.mul(0.08)).sub(t.mul(0.34));
  const phC = la.mul(0.175).sub(p.z.mul(0.125)).sub(t.mul(0.62));
  const calmSw = sin(phA).mul(0.060).add(sin(phB).mul(0.044)).add(sin(phC).mul(0.020));
  const calmW = mix(float(0.45), float(1.0), openLake).mul(wRap.oneMinus()).mul(bsW.mul(0.65).oneMinus()).mul(msDamp.mul(0.75).oneMinus()).mul(shoal).mul(dFade).mul(seamDamp);
  hTotal.addAssign(calmSw.mul(calmW));

  const c1 = pow(sin(la.mul(0.76).sub(t.mul(7.4)).add(p.z.mul(0.28))).mul(0.5).add(0.5), 2.0).sub(0.35);
  const c2 = pow(sin(la.mul(1.32).sub(t.mul(11.0)).sub(p.z.mul(0.44))).mul(0.5).add(0.5), 2.0).sub(0.35);
  const c3 = sin(p.z.mul(1.65).add(la.mul(0.52)).sub(t.mul(5.8))).mul(0.07);
  hTotal.addAssign(c1.mul(0.30).add(c2.mul(0.16)).add(c3).mul(wRap).mul(shoal).mul(dFade).mul(seamDamp));

  If(thP.greaterThan(3.48).and(thP.lessThan(3.80)), () => {
    Loop(MAX_SPLASH, ({ i }) => {
      const sp = uSplashPos.element(i);
      const sd = p.sub(sp.xyz), r2 = dot(sd, sd);
      If(r2.lessThan(784.0).and(sp.w.greaterThan(0.5)), () => {
        const r = sqrt(max(r2, 0.04));
        const rJit = r.add(sin(p.z.mul(0.28).add(la.mul(0.19))).mul(1.1)).add(cos(la.mul(0.27).sub(p.z.mul(0.16))).mul(0.9));
        const env = smoothstep(1.5, 5.5, r).mul(exp(r.mul(-0.085))).mul(shoal);
        hTotal.addAssign(cos(rJit.mul(1.15).sub(t.mul(5.0))).mul(env).mul(0.036));
      });
    });
  });

  const hullClamp = float(0).toVar();
  Loop(MAX_BOATS, ({ i }) => {
    const bp = uBoatPos.element(i), bd = uBoatDir.element(i);
    const d = p.sub(bp.xyz), d2 = dot(d, d);
    If(d2.lessThan(144.0).and(bp.w.greaterThan(0.05)), () => {
      const fwd = bd.xyz, right = normalize(cross(upW, fwd));
      const uA = dot(d, fwd), vS = dot(d, right), av = abs(vS), hL = bd.w, hW = hL.mul(0.25);
      const hullD = length(vec2(vS.div(max(hW.mul(1.55), 0.55)), uA.div(max(hL.mul(1.22), 0.95))));
      hullClamp.assign(max(hullClamp, ss(1.45, 0.72, hullD)));
      const bow = exp(sq(length(vec2(vS.div(max(hW.mul(1.3), 0.3)), uA.sub(hL.mul(0.95)).div(0.85)))).negate()).mul(0.09);
      const sBack = hL.mul(0.85).sub(uA), sb = max(sBack, 0);
      const armD = av.sub(hW.mul(0.70).add(sb.mul(0.35)));
      const arm = smoothstep(0.0, 1.2, sBack).mul(exp(sb.mul(-0.14))).mul(exp(sq(armD.div(0.65)).negate())).mul(sin(armD.mul(5.5).sub(t.mul(4.8)))).mul(0.065);
      hTotal.addAssign(bow.add(arm).mul(bp.w).mul(shoal));
    });
  });
  hTotal.assign(mix(hTotal, min(hTotal, float(0.03)), hullClamp));
  dHoriz.mulAssign(hullClamp.mul(0.85).oneMinus());

  vWaveH.assign(hTotal);
  return p.add(upW.mul(hTotal)).add(tanW.mul(dHoriz.x)).add(bankW.mul(dHoriz.y));
})();
// screen-space reflection: walk the mirrored view ray across the frame in even screen steps; returns where it met the scene: its uv,
// depth, distance along the ray, confidence
function ssrMarch(ro, rd, jit, n = 64) { // (n: how many steps across the screen)
  const VP = cameraProjectionMatrix.mul(cameraViewMatrix), h0 = VP.mul(vec4(ro, 1)).toVar(), tm = float(420).toVar(), h1 = VP.mul(vec4(ro.add(rd.mul(tm)), 1)).toVar();
  If(h1.w.lessThan(0.2), () => { tm.mulAssign(h0.w.sub(0.2).div(max(h0.w.sub(h1.w), 1e-3))); h1.assign(VP.mul(vec4(ro.add(rd.mul(tm)), 1))); });
  const k0 = h0.w.reciprocal().toVar(), k1 = h1.w.reciprocal().toVar(), p0 = h0.xy.mul(k0).toVar(), p1 = h1.xy.mul(k1).toVar(), dp = p1.sub(p0).toVar(), rz = s => mix(k0, k1, s).reciprocal();
  // stop where the ray leaves the screen
  const se = float(1).toVar(); If(abs(dp.x).greaterThan(1e-5), () => { se.assign(min(se, dp.x.greaterThan(0).select(float(1), float(-1)).sub(p0.x).div(dp.x))); }); If(abs(dp.y).greaterThan(1e-5), () => { se.assign(min(se, dp.y.greaterThan(0).select(float(1), float(-1)).sub(p0.y).div(dp.y))); });
  const N = 64, ds = se.div(n).toVar(), sPrev = float(0).toVar(), zPrev = h0.w.toVar(), sHit = float(-1).toVar(), s = ds.mul(0.3 + 0.7 * jit).toVar(), bh = float(0).toVar(); // (bh: the ray is already behind something it passed)
  const below = (q, z) => zAt(toUV(p0.add(dp.mul(q)))).lessThan(z.sub(0.04).sub(z.mul(0.002)));
  Loop(N, () => {
    If(s.greaterThan(se.add(ds)), () => { Break(); });
    const zr = rz(s).toVar();
    const zs = zAt(toUV(p0.add(dp.mul(s)))).toVar();
    If(zs.lessThan(zr.sub(0.04).sub(zr.mul(0.002))), () => {
      const stepThick = max(abs(zr.sub(zPrev)).mul(2.8).add(3.5), zr.mul(0.14));
      If(bh.lessThan(0.5), () => {
        const a = sPrev.toVar(), b = s.toVar(); Loop(7, () => { const m = a.add(b).mul(0.5).toVar(); If(below(m, rz(m)), () => { b.assign(m); }).Else(() => { a.assign(m); }); });
        const zb = rz(b).toVar(), zsb = zAt(toUV(p0.add(dp.mul(b))));
        If(zsb.greaterThan(h0.w.sub(0.25)).and(zb.sub(zsb).lessThan(stepThick)), () => { sHit.assign(b); sPrev.assign(a); Break(); });
      }).Else(() => {
        If(zs.greaterThan(h0.w.sub(0.25)).and(zr.sub(zs).lessThan(max(abs(zr.sub(zPrev)).mul(2.4).add(2.5), zr.mul(0.09)))), () => { sHit.assign(s); Break(); });
      }); bh.assign(1);
    }).Else(() => { bh.assign(0); });
    sPrev.assign(s); zPrev.assign(zr); s.addAssign(ds);
  });
  const q = vec2(0).toVar(), hz = float(0).toVar(), t = float(0).toVar(), al = float(0).toVar();
  If(sHit.greaterThan(0), () => {
    const a = sPrev.toVar(), b = sHit.toVar(); Loop(9, () => { const m = a.add(b).mul(0.5).toVar(); If(zAt(toUV(p0.add(dp.mul(m)))).lessThan(rz(m)), () => { b.assign(m); }).Else(() => { a.assign(m); }); });
    q.assign(toUV(p0.add(dp.mul(b)))); t.assign(tm.mul(k1).mul(b).mul(rz(b))); hz.assign(zAt(q));
    al.assign(smoothstep(0, 0.12, q.x).mul(ss(1, 0.88, q.x)).mul(smoothstep(0, 0.22, q.y)).mul(ss(1, 0.92, q.y)));
  });
  return { q, hz, t, al };
}
// the water's optical light: depth-safe screen-space refraction of the scene pass, Beer-Lambert depth absorption, world-space shallow
// caustics (works at every elevation including the +40 m reservoir and gorge pools), backlit wave SSS, organic lacy foam, liquid-rippled SSR
class WaterLighting extends T.LightingModel {
  constructor(foam, steps = []) { super(); this.foam = foam; this.steps = steps; }
  direct({ lightDirection, lightColor, reflectedLight, lightNode }) {
    if (lightNode?.light?.isDirectionalLight) lightDirection = normalize(cameraViewMatrix.mul(vec4(sunDir(positionWorld), 0)).xyz).toVar();
    const specR = clamp(mix(float(0.052), float(0.105), smoothstep(0.65, 2.2, aFl)), 0.048, 0.115);
    const glint = (lc, k, isSun) => {
      const H = normalize(lightDirection.add(positionViewDirection));
      const ggx = min(lc.mul(max(dot(normalView, lightDirection), 0)).mul(BRDF_GGX({ lightDirection, f0: vec3(0.014), f90: float(0.65), roughness: specR })).mul(k), vec3(0.24));
      if (!isSun) { reflectedLight.directSpecular.addAssign(ggx); return; }
      const p = positionWorld, tm = U.uTime;
      const upS = normalize(cameraViewMatrix.mul(vec4(normalize(vec3(p.xy.negate(), 0)), 0)).xyz);
      const ddS = length(p.sub(cameraPosition));
      const lowAngle = ss(0.42, 0.14, max(dot(positionViewDirection, upS), 0)).mul(ss(68.0, 16.0, ddS));
      const sharp = vec3(0).toVar(), lobe = pow(max(dot(upS, H), 0), 480.0).mul(lowAngle).toVar();
      const sz = vec2(atan(p.x, p.y.negate()).mul(R), p.z), px = max(fwidth(p.z), length(vec2(p.x.dFdx(), p.y.dFdx())).max(length(vec2(p.x.dFdy(), p.y.dFdy())))).toVar();
      If(lobe.greaterThan(0.015), () => {
        const pts = (cell, seed) => { const q = sz.div(cell).add(seed), c = floor(q), f = fract(q), h1 = fract(sin(dot(c, vec2(12.9898, 78.233))).mul(43758.5453)), h2 = fract(sin(dot(c, vec2(39.346, 11.135))).mul(24634.6345)), h3 = fract(sin(dot(c, vec2(73.156, 52.235))).mul(35412.332));
          const d = length(f.sub(vec2(h1.mul(0.6).add(0.2), h2.mul(0.6).add(0.2)))), on = pow(sin(tm.mul(h3.mul(0.6).add(0.5)).add(h1.mul(40))).mul(0.5).add(0.5), 6.0), r_ = max(float(0.055), px.div(cell).mul(0.75));
          return ss(r_, r_.mul(0.30), d).mul(on).mul(step(0.78, h2)).mul(ss(0.32, 0.14, px.div(cell))); };
        sharp.assign(min(lc.mul(lobe).mul(pts(2.4, 0)).mul(vec3(1.0, 0.97, 0.90)), vec3(0.70)));
      });
      reflectedLight.directSpecular.addAssign(ggx.mul(mix(float(0.08), float(0.34), lowAngle)).add(sharp));
    };
    if (!lightNode?.light?.isDirectionalLight) { lampGate(lightNode, () => glint(lightColor, 0.24, false)); return; }
    const p = positionWorld, e = sunE(p), inn = insideF(p), nl = dot(normalView, lightDirection);
    const lc = lightColor.mul(mix(vec3(1), mix(vec3(1, 0.52, 0.24), vec3(1), smoothstep(0.02, 0.62, e)).mul(smoothstep(-0.05, 0.05, e)), inn));
    const cl = float(1).sub(smoothstep(0.45, 0.75, vn(p.mul(0.03).add(vec3(U.uTime.mul(0.012), 0, U.uTime.mul(0.004))))).mul(0.08));
    const soft = mix(smoothstep(-0.02, 0.16, nl).mul(0.95), smoothstep(0, 1, nl).mul(1.08), 0.5);
    reflectedLight.directDiffuse.addAssign(lc.mul(soft).mul(cl).mul(vec3(1.16 * 1.08, 1.03 * 0.96, 0.84 * 0.78)));
    glint(lc, 0.22, true);
  }
  indirect({ context }) {
    const gap0 = zAt(screenUV).add(positionView.z).toVar();
    Discard(gap0.lessThan(-0.001)); // (no depth buffer in waterOver pass)
    const { reflectedLight: rl, radiance } = context, tm = U.uTime, p = positionWorld.toVar(), e = sunE(p).toVar();
    const inn = insideF(p).toVar(), dk = mix(float(1), smoothstep(-0.08, 0.3, e), inn).toVar();
    const dp = aDp.toVar(), fl = aFl.toVar(), uvW = uv(), V = positionViewDirection;
    const upW = vec3(normalize(p.xy.negate()), 0).toVar();
    const upV = normalize(cameraViewMatrix.mul(vec4(upW, 0)).xyz).toVar();
    const th = mod(atan(p.x, p.y.negate()), TAU).toVar(), la = th.mul(R).toVar();
    const vW = p.sub(cameraPosition).toVar(), dd = length(vW).toVar(); vW.divAssign(max(dd, 1e-4));
    // screen derivatives and mip-mapped texture fetches outside every branch
    // (a uv is some 6 m along the river: a pan of sp at scale sx runs at 6 sp / sx m/s. The white water goes at 9 and 12 m/s, the raft at 4: at 45, as it was, every streak jumped
    // its own width from one frame to the next and the rapids flickered)
    // Note: foamTex() already carries a 5:1 longitudinal stretch, so keep sy modest and domain-warp laterally for chunky organic ribbons
    const fw = max(max(fwidth(la), fwidth(p.z)), 1e-4).toVar();
    const farF = smoothstep(0.03, 0.12, fw).toVar(); // (from high above fine detail melts into soft patches)
    const aaW = mix(clamp(fw.mul(0.55), 0.006, 0.055), float(0.085), farF).toVar();
    const wStream = smoothstep(0.48, 1.22, fl).toVar(), wRapid = smoothstep(1.02, 2.05, fl).toVar();
    const bsF = smoothstep(3.45, 3.53, th).mul(ss(4.08, 3.88, th)).toVar();
    const grgF = smoothstep(2.22, 2.28, th).mul(ss(2.90, 2.83, th)).toVar();
    const wob = vn(p.mul(1.85).add(vec3(tm.mul(0.45), 0, tm.mul(0.32)))).toVar();
    const puffWarpX = float(0).toVar(), curPatch = float(0.5).toVar(), lobeBig = float(0.5).toVar(), lobeF = float(0.5).toVar(), holeCut = float(0).toVar();
    If(wStream.greaterThan(0.01), () => {
      const flowS1 = la.sub(tm.mul(6.8)), flowS2 = la.sub(tm.mul(9.6));
      const wx = vn(vec3(flowS1.mul(0.24), p.z.mul(0.24), tm.mul(0.30))).sub(0.5).mul(2.4).toVar();
      const wy = vn(vec3(flowS1.mul(0.24).add(11.3), p.z.mul(0.24).add(5.7), tm.mul(0.30))).sub(0.5).mul(2.4).toVar();
      puffWarpX.assign(wx);
      const pCloud1 = vn(vec3(flowS1.add(wx).mul(0.34), p.z.add(wy).mul(0.34), tm.mul(0.24))).toVar();
      const pCloud2 = vn(vec3(flowS2.add(wx.mul(0.60)).mul(0.86).add(7.1), p.z.add(wy.mul(0.60)).mul(0.86).add(3.9), tm.mul(0.36))).toVar();
      lobeBig.assign(pCloud1);
      const cp = pCloud1.mul(0.64).add(pCloud2.mul(0.36)).toVar();
      curPatch.assign(cp);
      const fine = vn(vec3(flowS2.add(wx.mul(0.5)).mul(2.3).add(3.7), p.z.add(wy.mul(0.5)).mul(2.3).add(8.9), tm.mul(0.6))).toVar(); // (round blobs alone looked like a cow's hide: their edges are broken into small scallops)
      lobeF.assign(mix(cp.mul(0.74).add(fine.mul(0.26)), pCloud1.mul(0.78).add(pCloud2.mul(0.22)), farF));
      If(farF.lessThan(0.95), () => {
        const holeN = vn(vec3(flowS2.add(wx.mul(0.35)).mul(2.9).add(21.7), p.z.add(wy.mul(0.35)).mul(2.9).add(14.3), tm.mul(0.45)));
        holeCut.assign(smoothstep(float(0.60).sub(aaW.mul(2.4)), float(0.60).add(aaW.mul(2.4)), holeN).mul(farF.oneMinus()).mul(0.8));
      });
    });
    const stCalm = panTex(this.foam, uvW, 0.95, 1.0, 0.16, 0.0, 0.0).r.toVar();
    const st = mix(stCalm, lobeF, wStream).toVar();
    const calm = smoothstep(0.48, 1.18, fl).oneMinus().toVar(), rapidF = smoothstep(0.82, 1.95, fl).mul(bsF.mul(0.85).oneMinus()).toVar();
    const jzF = smoothstep(3.52, 3.60, th).mul(ss(4.05, 3.96, th)).toVar();
    const lkF = smoothstep(2.85, 2.94, th).mul(ss(3.52, 3.44, th)).toVar();
    const msF = ss(0.46, 0.18, ringD(th, 1.98)).toVar();
    const alF = ss(0.72, 0.30, ringD(th, 0.22)).toVar();
    const sh = clamp(dot(rl.directDiffuse, vec3(0.28, 0.56, 0.16)).div(max(dk.mul(4.5), 0.3)), 0, 1).toVar();
    const lace = mix(smoothstep(0.26, 0.68, stCalm.mul(0.72).add(wob.mul(0.38))), smoothstep(float(0.56).sub(aaW), float(0.56).add(aaW), lobeF), rapidF).toVar();

    // --- physical boat/raft water contact: hull waterline meniscus, outward ripples, bow wave, Kelvin V-wake, stern trail & underwater hull shadow
    const sunD = sunDirAt(p).toVar();
    const wakeFoam = float(0).toVar(), wakeGradW = vec3(0).toVar(), boatSh = float(1).toVar(), boatBedSh = float(1).toVar();
    If(dd.lessThan(92.0), () => {
      const wakeFade = ss(92.0, 48.0, dd);
      Loop(MAX_BOATS, ({ i }) => {
        const bp = uBoatPos.element(i), bd = uBoatDir.element(i);
        const d = p.sub(bp.xyz).toVar(), d2 = dot(d, d);
        If(d2.lessThan(225.0).and(bp.w.greaterThan(0.01)), () => {
          const fwd = bd.xyz, right = normalize(cross(upW, fwd));
          const uA = dot(d, fwd), vS = dot(d, right), av = abs(vS), hL = bd.w, hW = hL.mul(0.245);
          // 1. Crisp frothy hull perimeter meniscus + concentric rocking ripples
          const eX = vS.div(max(hW, 0.2)), eZ = uA.div(max(hL, 0.5));
          const hullD = length(vec2(eX, eZ)).sub(1.0);
          const contact = exp(sq(hullD.div(0.095)).negate()).mul(smoothstep(0.24, 0.76, st.mul(0.75).add(wob.mul(0.45))).mul(0.65).add(0.20));
          const hullRipEnv = smoothstep(-0.02, 0.06, hullD).mul(exp(max(hullD, 0).mul(-2.2)));
          const hullSlope = cos(hullD.mul(16.0).sub(tm.mul(4.2))).mul(hullRipEnv).mul(0.14);
          const radDir = normalize(right.mul(eX).add(fwd.mul(eZ)).add(vec3(1e-4)));
          wakeGradW.addAssign(radDir.mul(hullSlope));
          const bowDist = length(vec2(vS.div(hW.mul(1.08)), uA.sub(hL.mul(0.92)).div(0.54)));
          const bowFoam = exp(sq(bowDist.sub(0.28).div(0.26)).negate()).mul(smoothstep(hL.mul(0.40), hL.mul(0.94), uA)).mul(smoothstep(0.24, 0.80, lace).mul(0.75).add(0.15)).mul(0.52);
          const sBack = hL.mul(0.88).sub(uA), sb = max(sBack, 0);
          const inWake = smoothstep(0.0, 1.4, sBack).mul(exp(sb.mul(-0.125)));
          const armD = av.sub(hW.mul(0.68).add(sb.mul(0.35)));
          const armEnv = exp(sq(armD.div(float(0.42).add(sb.mul(0.10)))).negate()).mul(inWake);
          const armPh = armD.mul(7.0).sub(sBack.mul(1.15)).sub(tm.mul(5.2));
          const wakeSlope = cos(armPh).mul(armEnv).mul(0.30).mul(bp.w);
          const signV = vS.greaterThanEqual(0).select(float(1), float(-1));
          wakeGradW.addAssign(right.mul(signV).sub(fwd.mul(0.35)).mul(wakeSlope));
          const armS = sin(armPh).mul(0.5).add(0.5);
          const armFoam = armEnv.mul(sq(armS)).mul(smoothstep(0.22, 0.82, lace).mul(0.80).add(0.12)).mul(0.42).mul(bp.w);
          const sStern = hL.negate().mul(0.82).sub(uA), ssB = max(sStern, 0);
          const sternEnv = smoothstep(-0.25, 0.5, sStern).mul(exp(ssB.mul(-0.24))).mul(exp(sq(vS.div(float(0.34).add(ssB.mul(0.065)))).negate()));
          const sternFoam = sternEnv.mul(smoothstep(0.28, 0.78, st.mul(0.82).add(wob.mul(0.35)))).mul(0.52).mul(bp.w);
          wakeFoam.addAssign(contact.mul(0.54).add(bowFoam).add(armFoam).add(sternFoam).mul(wakeFade));
          // 5. Real-time sun-projected boat/raft shadow on the water surface & submerged riverbed
          const sunUp = max(dot(sunD, upW), 0.26);
          const shSurf = d.sub(sunD.mul(float(0.42).div(sunUp)));
          const sR = length(vec2(dot(shSurf, right).div(hW.mul(1.15)), dot(shSurf, fwd).div(hL.mul(1.02))));
          boatSh.mulAssign(mix(float(1.0), smoothstep(0.55, 1.15, sR).mul(0.52).add(0.48), wakeFade.mul(dk)));
          const rayEst = min(gap0.mul(dd.div(max(positionView.z.negate(), 0.15))), 8.0);
          const shBed = p.add(vW.mul(rayEst)).sub(bp.xyz).sub(sunD.mul(clamp(max(dp, 0), 0, 5.5).div(sunUp)));
          const bR = length(vec2(dot(shBed, right).div(hW.mul(1.22)), dot(shBed, fwd).div(hL.mul(1.06))));
          boatBedSh.mulAssign(mix(float(1.0), smoothstep(0.50, 1.18, bR).mul(0.62).add(0.38), wakeFade.mul(dk)));
        });
      });
    });

    const flowDir = normalize(cross(upW, vec3(0, 0, 1))).toVar();
    const bFine = float(0).toVar(), bWisp = float(0).toVar();
    If(bsF.greaterThan(0.01), () => {
      const b1 = vn(p.mul(0.38).sub(flowDir.mul(tm.mul(1.10))));
      const b2 = vn(p.mul(0.92).sub(flowDir.mul(tm.mul(1.75))).add(vec3(5.3, 1.7, 9.1)));
      const b3 = vn(p.mul(2.35).sub(flowDir.mul(tm.mul(2.45))).add(vec3(13.1, 4.2, 2.7)));
      bFine.assign(b1.mul(0.42).add(b2.mul(0.34)).add(b3.mul(0.24)));
      bWisp.assign(b1.mul(b2).mul(0.70).add(b3.mul(0.30)));
    });
    const splashAerate = float(0).toVar(), splashJetRefl = float(0).toVar(), basinRing = float(0).toVar();
    If(dd.lessThan(185.0).and(th.greaterThan(3.48)).and(th.lessThan(3.84)), () => {
      const spFade = ss(185.0, 110.0, dd);
      const spMid = uSplashPos.element(1);
      If(spMid.w.greaterThan(0.5), () => {
        const dc = p.sub(spMid.xyz).toVar();
        const alongC = dot(dc, flowDir).toVar(), latC = dot(dc, vec3(0, 0, 1)).toVar();
        const rRing = length(vec2(max(alongC, float(0.0)), latC.mul(0.56))).toVar();
        const rWarp = vn(vec3(latC.mul(0.11).add(3.7), alongC.mul(0.14).sub(tm.mul(0.45)), tm.mul(0.12))).sub(0.5).mul(4.6)
          .add(vn(vec3(latC.mul(0.28).add(11.3), alongC.mul(0.26).sub(tm.mul(0.85)), tm.mul(0.22))).sub(0.5).mul(2.2));
        const rIrreg = max(rRing.add(rWarp), float(0.1)).toVar();
        const ringEnv = smoothstep(0.8, 2.8, alongC).mul(exp(rRing.mul(-0.16))).mul(ss(17.5, 9.5, rRing)).mul(spFade);
        const rPh = rIrreg.mul(1.85).sub(tm.mul(3.1));
        const rPh2 = rIrreg.mul(3.15).add(latC.mul(0.22)).sub(tm.mul(4.3));
        const ringPatch = smoothstep(0.44, 0.80, vn(vec3(latC.mul(0.17).add(5.1), alongC.mul(0.21).sub(tm.mul(0.60)), tm.mul(0.16))));
        const ringFine = smoothstep(0.32, 0.76, vn(vec3(latC.mul(0.52), alongC.mul(0.48).sub(tm.mul(1.3)), tm.mul(0.28))));
        const ringCrest = max(smoothstep(0.84, 0.985, cos(rPh)), smoothstep(0.88, 0.99, cos(rPh2)).mul(0.60));
        basinRing.assign(ringCrest.mul(ringEnv).mul(ringPatch).mul(ringFine.mul(0.65).add(0.35)));
        const radC = normalize(flowDir.mul(max(alongC, float(0.1))).add(vec3(0, 0, latC.mul(0.52))).add(vec3(1e-4)));
        wakeGradW.addAssign(radC.mul(sin(rPh).mul(ringEnv).mul(ringPatch).mul(0.040)));
        const rdWall = reflect(vW, upW).toVar();
        const rdAlong = dot(rdWall, flowDir).toVar();
        If(rdAlong.lessThan(-0.02).and(alongC.greaterThan(0.2)), () => {
          const tHit = alongC.negate().div(rdAlong).toVar();
          const pHit = p.add(rdWall.mul(tHit)).sub(spMid.xyz).toVar();
          const hWall = dot(pHit, upW).toVar();
          const ripOff = sin(rPh).mul(ringEnv).mul(0.55).add(vn(vec3(p.z.mul(0.45), alongC.mul(0.55).sub(tm.mul(1.8)), tm.mul(0.35))).sub(0.5).mul(0.75));
          const latWall = dot(pHit, vec3(0, 0, 1)).add(ripOff).toVar();
          const uW = latWall.div(35.0).add(0.5).toVar();
          const inWall = smoothstep(0.02, 0.08, uW).mul(ss(0.98, 0.92, uW)).mul(smoothstep(0.5, 4.0, hWall)).mul(ss(38.0, 26.0, hWall));
          const bxW = fract(uW.mul(4.0));
          const bayW = smoothstep(0.06, 0.16, bxW).mul(ss(0.94, 0.84, bxW));
          const strW = pow(abs(sin(bxW.mul(TAU).add(0.15))), 6.5).mul(bayW);
          const sId = floor(uW.mul(8.0)).toVar();
          const sh1 = hash1(sId.mul(17.3).add(3.1)).toVar(), sh2 = hash1(sId.mul(31.7).add(9.7)).toVar();
          const yC = alongC.mul(mix(float(0.55), float(1.15), sh1)).add(sh2.mul(37.0)).sub(tm.mul(mix(float(1.6), float(2.8), sh1)));
          const brkN = vn(vec3(sId.mul(13.7).add(latWall.mul(0.25)), yC.mul(0.55), tm.mul(0.24))).mul(0.66)
            .add(vn(vec3(sId.mul(29.3), yC.mul(1.45), tm.mul(0.38))).mul(0.34));
          const farK = smoothstep(4.0, 38.0, alongC.mul(mix(float(0.76), float(1.26), sh2)));
          const brkCut = mix(float(0.24), float(0.74), farK);
          const waveBreak = smoothstep(brkCut.sub(0.14), brkCut.add(0.14), brkN);
          const distFade = exp(max(alongC, float(0.0)).mul(mix(float(-0.068), float(-0.042), sh2))).mul(ss(54.0, 26.0, alongC));
          splashJetRefl.assign(inWall.mul(strW).mul(waveBreak).mul(distFade).mul(spFade));
        });
      });
      Loop(MAX_SPLASH, ({ i }) => {
        const sp = uSplashPos.element(i);
        const d = p.sub(sp.xyz).toVar(), d2 = dot(d, d);
        If(d2.lessThan(256.0).and(sp.w.greaterThan(0.5)), () => {
          const r = length(d).toVar();
          const spWarp = vn(p.mul(0.48).sub(flowDir.mul(tm.mul(1.8)))).sub(0.5).mul(1.6);
          const rW = max(r.add(spWarp), 0.1);
          const craterEnv = exp(sq(rW.div(3.4)).negate());
          const crater = smoothstep(float(0.58).sub(aaW), float(0.58).add(aaW), bFine.mul(0.55).add(craterEnv.mul(0.75))).mul(smoothstep(0.08, 0.35, craterEnv));
          wakeFoam.addAssign(crater.mul(0.82).mul(spFade));
          splashAerate.addAssign(exp(sq(rW.div(4.8)).negate()).mul(0.38).mul(spFade));
        });
      });
    });

    If(dd.lessThan(68.0).and(fl.greaterThan(0.38)).and(dp.greaterThan(0.16)).and(lkF.lessThan(0.5)), () => {
      const colFade = ss(68.0, 26.0, dd).mul(smoothstep(3.5, 8.5, dd)).mul(smoothstep(0.16, 0.48, dp)).mul(lkF.oneMinus());
      const flowK = smoothstep(0.34, 1.15, fl).mul(msF.oneMinus().mul(0.75).add(0.25));
      const fV = cameraViewMatrix.mul(vec4(flowDir, 0)).xyz;
      const probeObs = len => {
        const pv = positionView.add(fV.mul(len)), hc = cameraProjectionMatrix.mul(vec4(pv, 1));
        const uq = toUV(hc.xy.div(max(hc.w, 0.1)));
        const ok = step(0.01, uq.x).mul(step(uq.x, 0.99)).mul(step(0.01, uq.y)).mul(step(uq.y, 0.99)).mul(step(0.25, pv.z.negate()));
        const og = zAt(clamp(uq, vec2(0.005), vec2(0.995))).add(pv.z);
        return smoothstep(-0.55, -0.06, og).mul(ss(0.24, -0.02, og)).mul(ok);
      };
      const hitDn = probeObs(float(0.45).add(rapidF.mul(0.32)));
      const hitUp = probeObs(float(-0.80).sub(rapidF.mul(0.60))); // (a longer reach left chips of foam lying about in clear water)
      const obsEnv = clamp(hitDn.mul(sq(flowK)).mul(0.95).add(hitUp.mul(flowK).mul(1.10)), 0, 1).mul(colFade);
      const obsCrisp = smoothstep(float(0.82).sub(aaW.mul(1.5)), float(0.82).add(aaW.mul(1.5)), lobeF.mul(0.95).add(obsEnv.mul(0.36))).mul(smoothstep(0.02, 0.2, obsEnv)).mul(holeCut.mul(0.85).oneMinus()).mul(0.6); // (broken up by the foam's own pattern: filled whole it drew a second outline of each stone beside it, like a white boomerang)
      wakeFoam.addAssign(obsCrisp);
      wakeGradW.subAssign(flowDir.mul(hitDn.mul(sq(flowK)).mul(cos(tm.mul(7.2).add(wob.mul(4.5))).mul(0.45).add(0.55)).mul(0.32).mul(colFade)));
      wakeGradW.addAssign(vec3(0, 0, 1).mul(hitUp.mul(flowK).mul(sin(la.mul(3.4).sub(tm.mul(7.8)).add(wob.mul(3.0)))).mul(0.22).mul(colFade)));
    });

    const stepBand = float(0).toVar(), stepSlopeZone = float(0).toVar();
    if (this.steps.length) {
      If(grgF.lessThan(0.5).and(bsF.lessThan(0.5)).and(lkF.lessThan(0.5)), () => {
        for (const [sc, srz, srw] of this.steps) {
          const dAng = mod(th.sub(sc).add(PI), TAU).sub(PI).toVar();
          If(abs(dAng).lessThan(0.052), () => {
            const invW = 1 / Math.max(srw, 5.0);
            const uS = clamp(p.z.sub(srz).mul(invW), -1.3, 1.3).toVar();
            const arc = float(1.9).mul(float(0.45).sub(uS.mul(uS)))
              .add(sin(uS.mul(2.3).add(sc * 3.1)).mul(1.0))
              .add(cos(uS.mul(4.2).sub(sc * 1.7)).mul(0.45));
            const warpS = vn(vec3(p.z.mul(0.24).add(sc * 7.1), la.mul(0.20).sub(tm.mul(2.1)), tm.mul(0.18))).sub(0.5).mul(2.4);
            const distM = dAng.mul(R).sub(arc).add(warpS).toVar();
            const lipBand = exp(sq(distM.add(0.25).div(1.25)).negate());
            const tailBand = exp(sq(distM.sub(1.15).div(1.90)).negate()).mul(0.45);
            stepBand.assign(max(stepBand, max(lipBand, tailBand)));
            stepSlopeZone.assign(max(stepSlopeZone, ss(6.2, 2.2, abs(dAng.mul(R).sub(arc)))));
          });
        }
        If(stepBand.greaterThan(0.02), () => {
          const rRip = vn(vec3(la.mul(1.15).sub(tm.mul(4.8)), p.z.mul(0.85), tm.mul(0.32))).sub(0.5);
          wakeGradW.addAssign(flowDir.mul(rRip.mul(stepBand).mul(0.18)));
        });
      });
    }

    const N = normalize(normalView.sub(cameraViewMatrix.mul(vec4(wakeGradW, 0)).xyz)).toVar();
    const nv = max(dot(N, V), 0).toVar();
    sh.mulAssign(boatSh);

    // --- depth-safe screen-space refraction (rejects foreground piers/hulls/grass above the water plane)
    const nOff = N.xy.sub(upV.xy).toVar();
    const refrScale = smoothstep(0.015, 0.38, gap0).mul(clamp(float(0.048).div(dd.mul(0.072).add(1.0)), 0.001, 0.032)).mul(mix(float(0.45), float(1.45), rapidF));
    const uvRefr = clamp(screenUV.add(vec2(nOff.x, nOff.y.negate()).mul(refrScale)), vec2(0.002), vec2(0.998)).toVar();
    const refrGap = zAt(uvRefr).add(positionView.z).toVar();
    const refrOk = step(0.015, refrGap);
    const uvBed = mix(screenUV, uvRefr, refrOk).toVar();
    const optD = clamp(max(mix(gap0, refrGap, refrOk), 0), 0, 28).toVar();
    const bedCol = scn.sample(uvBed).level(0).rgb.max(0).min(10).mul(boatBedSh).toVar();

    const rayLen = gap0.mul(dd.div(max(positionView.z.negate(), 0.15))).toVar();
    const vertD = rayLen.mul(max(dot(vW, upW).negate(), 0.05)).toVar();
    const pixD = mix(vertD, max(dp, float(0.0)), 0.25).toVar();
    const wetDark = mix(float(1.0), float(0.95), smoothstep(0.01, 0.22, vertD));
    const shallowGate = ss(1.35, 0.10, pixD).mul(ss(1.75, 0.16, optD)).mul(ss(1.22, 0.62, fl));
    const caustEnv = smoothstep(0.08, 0.34, vertD).mul(shallowGate).mul(ss(44, 14, dd)).mul(sh).mul(boatBedSh).mul(dk).mul(inn).toVar();
    const bedLit = bedCol.mul(wetDark).toVar();
    If(caustEnv.greaterThan(0.015), () => {
      const rayD = min(optD.mul(dd.div(max(positionView.z.negate(), 0.15))), 6.0);
      const pBed = p.add(vW.mul(rayD)).toVar();
      const sBed = atan(pBed.x, pBed.y.negate()).mul(R).toVar(), zBed = pBed.z.toVar(), hBed = float(R).sub(length(pBed.xy)).toVar();
      const flSp = fl.mul(0.75).add(0.15).toVar();
      const ws = vn(vec3(sBed.mul(0.24).sub(tm.mul(flSp.mul(0.45))), zBed.mul(0.24).add(3.7), tm.mul(0.14))).sub(0.5).mul(3.4).toVar();
      const wz = vn(vec3(sBed.mul(0.24).add(9.1), zBed.mul(0.24).sub(tm.mul(0.18)), tm.mul(0.14).add(5.3))).sub(0.5).mul(3.4).toVar();
      const sw = sBed.add(ws).toVar(), zw = zBed.add(wz).toVar();
      const cBig = vn(vec3(sw.mul(0.34).sub(tm.mul(flSp.mul(0.55))), zw.mul(0.34), hBed.mul(0.22).add(tm.mul(0.15))));
      const cMid = vn(vec3(sw.mul(0.78).add(zw.mul(0.52)).sub(tm.mul(flSp.mul(0.95))), zw.mul(0.78).sub(sw.mul(0.52)), hBed.mul(0.35).sub(tm.mul(0.18))));
      const cSm = vn(vec3(sw.mul(1.65).sub(zw.mul(0.85)).sub(tm.mul(flSp.mul(1.35))), zw.mul(1.65).add(sw.mul(0.85)), tm.mul(0.28)));
      const rBig = pow(float(1.0).sub(abs(cBig.sub(0.5)).mul(2.0)), 4.0);
      const rMid = pow(float(1.0).sub(abs(cMid.sub(0.5)).mul(2.0)), 5.0);
      const rSm = pow(float(1.0).sub(abs(cSm.sub(0.5)).mul(2.0)), 5.5);
      const cCluster = smoothstep(0.28, 0.78, vn(vec3(sBed.mul(0.19).add(2.3), zBed.mul(0.19).sub(4.1), tm.mul(0.09))));
      const net = rBig.mul(0.55).add(rMid.mul(0.45).mul(cCluster)).add(rSm.mul(0.32).mul(rBig));
      const cStr = net.mul(caustEnv).mul(mix(float(1.0), float(0.72), msF)).toVar();
      bedLit.mulAssign(float(1.0).add(cStr.mul(0.22)));
    });

    const nvFlat = max(dot(upV, V), 0).toVar();
    const sigma = mix(vec3(0.88, 0.26, 0.30), vec3(0.78, 0.30, 0.48), msF).toVar();
    const deepCut = ss(6.2, 3.2, vertD);
    const trans = exp(optD.mul(sigma).negate()).mul(deepCut).toVar();

    const shalC = mix(vec3(0.068, 0.244, 0.174), vec3(0.09, 0.22, 0.12), msF).toVar();
    const midC = mix(vec3(0.040, 0.198, 0.188), vec3(0.055, 0.17, 0.10), msF).toVar();
    const deepC = mix(vec3(0.017, 0.114, 0.164), vec3(0.024, 0.115, 0.07), msF).toVar();
    const tMid = smoothstep(0.25, 2.8, pixD);
    const tDeep = smoothstep(3.6, 7.6, pixD);
    const volBase = mix(mix(shalC, midC, tMid), deepC, tDeep).toVar();
    const nearClarity = ss(28.0, 4.5, dd).mul(smoothstep(0.16, 0.48, nvFlat)).mul(msF.oneMinus());
    volBase.assign(mix(volBase, vec3(0.026, 0.142, 0.148), nearClarity.mul(0.72)));

    const deepSlabGate = nearClarity.mul(smoothstep(3.8, 8.2, dd)).mul(smoothstep(1.1, 2.8, optD)).mul(mix(float(1.0), float(0.80), rapidF)).toVar();
    If(deepSlabGate.greaterThan(0.01), () => {
      const pDeep = p.add(vW.mul(min(rayLen, float(9.0)))).toVar();
      const sDeep = atan(pDeep.x, pDeep.y.negate()).mul(R);
      const sl = bedStones(vec2(sDeep, pDeep.z).mul(0.24), float(0.64)).toVar();
      const slTone = mix(float(0.84), float(1.18), sl.y);
      volBase.addAssign(vec3(0.014, 0.044, 0.038).mul(sl.x).mul(slTone).mul(deepSlabGate));
    });

    const sunWarm = mix(vec3(1, 0.68, 0.45), vec3(1.01, 1.0, 0.97), smoothstep(0.04, 0.45, e));
    const nW = normalize(vec4(N, 0).mul(cameraViewMatrix).xyz).toVar();
    const ndSun = clamp(dot(nW, sunD), 0.0, 1.0).toVar();
    const shSoft = mix(sh, float(1.0), smoothstep(42.0, 62.0, dd)).toVar();
    const troughShade = mix(float(0.86), float(1.12), smoothstep(-0.28, 0.28, vWaveH));
    const faceLit = mix(float(0.94), float(1.06), ndSun);
    const broadDrift = sin(la.mul(0.022).add(p.z.mul(0.014)).sub(tm.mul(0.04))).mul(cos(p.z.mul(0.019).sub(la.mul(0.011)).add(tm.mul(0.03)))).mul(0.035).add(1.0);
    const waveSculpt = mix(broadDrift, troughShade.mul(faceLit), rapidF);
    const bodyLit = volBase.mul(mix(vec3(0.92, 0.95, 0.97), sunWarm, shSoft)).mul(waveSculpt).mul(mix(0.10, 1.0, dk)).toVar();
    bedLit.assign(max(bedLit.div(bedLit.mul(0.42).add(1.0)), bodyLit.mul(0.55)));

    const uA1 = la.mul(0.036).sub(p.z.mul(0.014)).add(sin(p.z.mul(0.062).add(la.mul(0.018))).mul(0.42)).sub(tm.mul(0.045));
    const len1 = smoothstep(0.54, 0.88, vn(vec3(floor(uA1).mul(3.17), p.z.mul(0.055).add(la.mul(0.022)), float(1.7))));
    const arc1 = ss(0.016, 0.003, abs(fract(uA1).sub(0.5))).mul(len1);
    const uA2 = la.mul(0.030).add(p.z.mul(0.009)).add(cos(p.z.mul(0.054).sub(la.mul(0.021))).mul(0.38)).sub(tm.mul(0.038)).add(0.47);
    const len2 = smoothstep(0.58, 0.90, vn(vec3(floor(uA2).mul(5.41), p.z.mul(0.048).sub(la.mul(0.018)), float(4.3))));
    const arc2 = ss(0.014, 0.003, abs(fract(uA2).sub(0.5))).mul(len2);
    const arcGate = smoothstep(2.0, 5.0, pixD).mul(smoothstep(22.0, 48.0, dd)).mul(rapidF.oneMinus()).mul(smoothstep(0.28, 0.56, nvFlat)).mul(mix(0.10, 1.0, dk));
    bodyLit.addAssign(vec3(0.010, 0.030, 0.040).mul(max(arc1, arc2.mul(0.85))).mul(arcGate));

    const objMask = smoothstep(0.08, 0.28, dp).mul(smoothstep(0.06, 0.22, dp.sub(vertD.mul(1.25)))).mul(smoothstep(0.004, 0.015, vertD));
    const lapW = sin(la.mul(0.32).add(p.z.mul(0.26)).sub(tm.mul(1.65))).mul(0.006);
    const shRim = shSoft.mul(0.35).add(0.65);
    const objRim = smoothstep(0.006, 0.018, vertD).mul(smoothstep(float(0.028).add(lapW), float(0.058).add(lapW), vertD).oneMinus()).mul(objMask).mul(0.34).mul(shRim);
    const shoreMask = smoothstep(0.06, 0.28, dp).oneMinus().mul(objMask.oneMinus());
    const bankRim = smoothstep(0.022, 0.045, vertD).mul(smoothstep(float(0.058).add(lapW), float(0.110).add(lapW), vertD).oneMinus()).mul(smoothstep(0.012, 0.040, dp)).mul(shoreMask).mul(0.26).mul(shRim).mul(msF.mul(0.65).oneMinus());
    const contactLine = max(objRim, bankRim);
    const shoreFoam = float(0.0);
    const rockEnv = objMask.mul(ss(0.38, 0.02, vertD)).mul(rapidF).mul(bsF.mul(0.85).oneMinus());
    const rockBoil = smoothstep(float(0.66).sub(aaW), float(0.66).add(aaW), lobeF.mul(0.54).add(rockEnv.mul(0.62))).mul(holeCut.mul(0.82).oneMinus()).mul(0.92);
    const wallEnv = ss(0.22, 0.02, dp).mul(smoothstep(0.005, 0.04, dp)).mul(rapidF).mul(bsF.mul(0.85).oneMinus());
    const wallFoam = smoothstep(float(0.74).sub(aaW), float(0.74).add(aaW), lobeF.mul(0.56).add(wallEnv.mul(0.44))).mul(holeCut.mul(0.75).oneMinus()).mul(0.40);

    const crestFoam = float(0).toVar();

    const inGorgeSteps = smoothstep(2.25, 2.27, th).mul(ss(2.805, 2.765, th)).toVar();
    const stepQ = th.sub(2.26).div(0.58).mul(8.0).add(puffWarpX.mul(0.22)).toVar();
    const stepQf = fract(stepQ);
    const stepFoot = smoothstep(0.50, 0.64, stepQf).mul(ss(0.86, 0.68, stepQf));
    const flDrop = smoothstep(3.0, 4.0, fl).mul(0.55);
    const dropZone = max(inGorgeSteps.mul(stepFoot), flDrop.mul(smoothstep(2.84, 2.86, th).add(ss(2.26, 2.24, th)).min(1.0))).toVar();
    const two = (f, c, w) => smoothstep(float(c + 0.07).sub(w), float(c + 0.07).add(w), f).mul(0.66).add(smoothstep(float(c - 0.04).sub(w), float(c - 0.04).add(w), f).mul(0.34)); // (a crisp white heart, and a thin veil round it)
    const nearF = ss(22.0, 6.0, dd).mul(farF.oneMinus()).toVar(); // (close to, the drop's foam was one wide white sheet with spots: there it is torn into small pieces, with water between)
    const tear = float(0).toVar();
    If(nearF.greaterThan(0.01).and(dropZone.greaterThan(0.01)), () => { const fs_ = la.sub(tm.mul(8.2)), t1 = vn(vec3(fs_.mul(1.7).add(puffWarpX.mul(0.6)), p.z.mul(1.15), tm.mul(0.5))), t2 = vn(vec3(fs_.mul(4.1).add(5.0), p.z.mul(3.1).add(9.0), tm.mul(0.7))); tear.assign(t1.mul(0.62).add(t2.mul(0.38)).sub(0.42).mul(0.95).mul(nearF)); });
    const dropMask = two(lobeF.mul(0.66).add(dropZone.mul(float(0.46).sub(nearF.mul(0.06)))).sub(tear), 0.68, aaW).mul(smoothstep(0.0, 0.08, dropZone));
    const dropFoam = dropMask.mul(holeCut.mul(0.86).oneMinus()).mul(mix(float(0.88), float(0.76), farF));

    const riffleFoam = float(0).toVar();
    If(stepBand.greaterThan(0.04), () => {
      const rB1 = vn(vec3(p.z.mul(0.52).add(3.1), la.mul(0.42).sub(tm.mul(3.2)), tm.mul(0.20)));
      const rB2 = vn(vec3(p.z.mul(1.38).sub(7.4), la.mul(1.35).sub(tm.mul(5.4)), tm.mul(0.36)));
      const rB3 = vn(vec3(p.z.mul(2.90).add(11.7), la.mul(2.60).sub(tm.mul(7.2)), tm.mul(0.52)));
      const rPat = rB1.mul(0.38).add(rB2.mul(0.40)).add(rB3.mul(0.22));
      const rGap = smoothstep(0.44, 0.74, rB1.mul(0.55).add(rB2.mul(0.45)));
      const rCore = smoothstep(float(0.66).sub(aaW), float(0.66).add(aaW), rPat.mul(0.66).add(stepBand.mul(0.44)));
      const rVeil = smoothstep(float(0.54).sub(aaW), float(0.54).add(aaW), rPat.mul(0.68).add(stepBand.mul(0.38))).mul(0.34);
      riffleFoam.assign(max(rCore.mul(0.76), rVeil).mul(smoothstep(0.16, 0.56, stepBand)).mul(rGap).mul(holeCut.mul(0.75).oneMinus()).mul(smoothstep(0.06, 0.30, dp)));
    });

    const mouthSeam = smoothstep(2.800, 2.822, th).mul(ss(2.885, 2.835, th)).mul(exp(sq(p.z.add(4.0).add(puffWarpX.mul(1.6)).div(2.6)).negate())); // (the thin line where the two ways meet below the point)
    const forkMeet = smoothstep(2.23, 2.27, th).mul(ss(2.34, 2.29, th));
    const collideZone = clamp(mouthSeam.mul(1.08).add(forkMeet.mul(0.5)), 0.0, 1.0).toVar();
    const collideMask = two(lobeF.mul(0.72).add(collideZone.mul(0.36)), 0.68, aaW).mul(smoothstep(0.0, 0.08, collideZone));
    const collideFoam = collideMask.mul(holeCut.mul(0.86).oneMinus()).mul(mix(float(0.72), float(0.55), farF));

    const rapidFoam = max(max(dropFoam, collideFoam), riffleFoam).mul(bsF.oneMinus()).mul(smoothstep(0.10, 0.48, dp));
    const edgeFoam = clamp(max(contactLine.add(shoreFoam), max(rockBoil, wallFoam)), 0, 0.88);
    const foamA = clamp(max(edgeFoam, max(crestFoam, rapidFoam)).add(wakeFoam), 0, 0.90).mul(step(-0.02, dp)).toVar();
    const foamCol = mix(vec3(0.84, 0.94, 0.97), vec3(0.99, 1.0, 1.0), sh.mul(ndSun.mul(0.22).add(0.78)).mul(0.65).add(0.35)).mul(mix(0.10, 1.0, dk));

    const uwShMask = smoothstep(0.06, 0.42, optD).mul(exp(optD.mul(-0.45))).mul(foamA).mul(sh).mul(dk);
    bedLit.mulAssign(float(1.0).sub(uwShMask.mul(0.08)));

    const underCol = bedLit.mul(trans).add(bodyLit.mul(vec3(1.0).sub(trans))).toVar();

    const crestLift = smoothstep(0.10, 0.42, vWaveH);
    const sssMask = smoothstep(0.30, 1.0, vertD).mul(rapidF).mul(sh).mul(dk).mul(inn);
    const sssCol = vec3(0.05, 0.50, 0.47);
    underCol.addAssign(sssCol.mul(crestLift.mul(0.35)).mul(sssMask));
    const aerateK = clamp(splashAerate.add(dropZone.mul(dropMask).mul(0.28)).add(collideZone.mul(collideMask).mul(0.20)).add(stepBand.mul(0.26)), 0.0, 0.80);
    const aerateCol = vec3(0.08, 0.52, 0.54).mul(mix(vec3(0.54, 0.66, 0.72), sunWarm.mul(1.05), sh)).mul(mix(0.10, 1.0, dk));
    underCol.assign(mix(underCol, aerateCol, aerateK.mul(0.32)));

    const nvMirror = mix(nvFlat, nv, mix(float(0.12), float(0.65), rapidF)).toVar();
    const fres = clamp(fresnelDielectric(nvMirror, ETA_AW), 0.02, 0.96).toVar();
    const rw = normalize(vec4(reflect(V.negate(), N), 0).mul(cameraViewMatrix).xyz).toVar(), hh = max(dot(rw, upW), 0);
    const wRowW = vn(vec3(la.mul(0.08), p.z.mul(0.08), tm.mul(0.06))).sub(0.5).mul(2.8);
    const wRow = la.mul(0.19).add(wRowW).sub(tm.mul(0.26)).toVar();
    const wSeg = smoothstep(0.64, 0.88, vn(vec3(floor(wRow).mul(2.17), p.z.mul(0.28).add(la.mul(0.08)), tm.mul(0.05))));
    const ripLine = ss(0.12, 0.025, abs(fract(wRow).sub(0.5))).mul(wSeg).mul(rapidF.oneMinus()).toVar();
    const ripWob = vn(vec3(la.mul(0.42).sub(tm.mul(0.35)), p.z.mul(0.14), tm.mul(0.16))).sub(0.5).mul(2.0).toVar();
    const fbCol = mix(vec3(0.168, 0.190, 0.194), vec3(0.028, 0.185, 0.245), smoothstep(0.02, 0.36, hh));
    const skyRefl = mix(vec3(0.008, 0.016, 0.032), fbCol, dk).add(vec3(1.0, 0.92, 0.76).mul(pow(max(dot(rw, sunD), 0), 640).mul(0.03)).mul(smoothstep(0, 0.1, e))).toVar();
    const pRc = skyRefl.toVar(), pHit = float(0).toVar();
    const aerialFade = ss(0.52, 0.22, nvFlat).toVar();
    const fresGate = smoothstep(0.025, 0.10, fres).toVar();
    const flSsr = fl.mul(bsF.mul(0.75).oneMinus()).mul(stepSlopeZone.mul(0.65).oneMinus());
    const ssrFlowMask = ss(1.48, 0.82, flSsr).mul(stepBand.mul(0.52).oneMinus()).mul(aerialFade).mul(fresGate).toVar();
    if (SSR) {
      If(dot(vW, upW).lessThan(-0.01).and(foamA.lessThan(0.64)).and(pixD.greaterThan(0.12)).and(ssrFlowMask.greaterThan(0.01)), () => {
        const scrEdge = smoothstep(0.0, 0.14, screenUV.x).mul(ss(1.0, 0.86, screenUV.x));
        const near = smoothstep(1.2, 5.5, dd).toVar();
        const pFlat = p.sub(upW.mul(vWaveH.mul(rapidF.oneMinus()))).toVar();
        const rd = reflect(vW, upW).toVar(), h = ssrMarch(pFlat.add(upW.mul(0.02)).toVar(), rd, 0.5, mix(float(56), float(20), smoothstep(0.65, 1.25, fl))), hw = pFlat.add(rd.mul(h.t)).toVar(), dh = length(pFlat.xy).sub(length(hw.xy)).toVar();
        h.al.mulAssign(ssrFlowMask.mul(scrEdge).mul(ss(0.72, 0.36, dot(rd, upW))).mul(ss(380, 190, h.hz)).mul(ss(200, 100, dh)).mul(smoothstep(0.22, 0.85, dh)).mul(ss(HW, HW - 3, abs(hw.z))));
        If(h.al.greaterThan(0.001), () => {
          const px = vec2(1).div(screenSize);
          const ripAmp = smoothstep(0.10, 0.90, optD).mul(near.mul(0.72).add(0.28));
          const uRaw = clamp(h.q.add(px.mul(vec2(nOff.x.mul(2.4).add(ripWob.mul(2.2)), nOff.y.mul(-0.25)).mul(ripAmp))), vec2(0.002), vec2(0.998)).toVar();
          const zRaw = zAt(uRaw);
          const uOk = step(abs(zRaw.sub(h.hz)), h.hz.mul(0.14).add(2.2));
          const u0 = mix(h.q, uRaw, uOk).toVar();
          const u0Edge = smoothstep(0.002, 0.12, u0.x).mul(ss(0.998, 0.88, u0.x));
          const hitA = h.al.mul(u0Edge);
          const ssrRaw = min(scn.sample(u0).level(0).rgb, vec3(3.0));
          const ssrToned = ssrRaw.div(ssrRaw.mul(0.32).add(1.0));
          const ssrCol = ssrToned.mul(vec3(0.28, 0.52, 0.74)).add(vec3(0.010, 0.038, 0.068));
          pRc.assign(mix(skyRefl, ssrCol, hitA));
          pHit.assign(hitA);
        });
      });
    }

    pRc.addAssign(vec3(0.60, 0.84, 0.90).mul(clamp(splashJetRefl, 0.0, 1.0)).mul(mix(0.65, 1.0, shSoft)).mul(mix(0.10, 1.0, dk)));
    const grazing = smoothstep(0.14, 0.76, nvFlat.oneMinus());
    const mirrorW = clamp(fres.mul(0.68).add(grazing.mul(0.26).mul(aerialFade)), 0.0, 0.62);
    const reflW = mirrorW.mul(smoothstep(0.18, 1.65, pixD)).mul(smoothstep(0.05, 0.45, vertD)).mul(foamA.oneMinus()).mul(rapidF.mul(0.72).oneMinus()).mul(bsF.mul(0.38).oneMinus()).toVar();
    const surfCol = mix(underCol, pRc, reflW).toVar();
    surfCol.addAssign(vec3(0.26, 0.44, 0.48).mul(basinRing).mul(foamA.oneMinus()).mul(mix(0.10, 1.0, dk)));
    surfCol.addAssign(vec3(0.34, 0.54, 0.58).mul(clamp(splashJetRefl, 0.0, 1.0)).mul(foamA.oneMinus()).mul(mix(0.10, 1.0, dk)));
    surfCol.addAssign(vec3(0.014, 0.052, 0.068).mul(ripLine).mul(aerialFade).mul(smoothstep(0.45, 1.8, pixD)).mul(foamA.oneMinus()).mul(mix(0.10, 1.0, dk)));
    const edgeRimCol = mix(foamCol, vec3(0.68, 0.86, 0.84).mul(mix(0.10, 1.0, dk)), smoothstep(0.12, 0.35, rapidF).oneMinus().mul(smoothstep(0.35, 0.55, foamA).oneMinus()));
    surfCol.assign(mix(surfCol, edgeRimCol, foamA));
    const isBelow = step(0.0, dot(vW, upW));
    const snellR = clamp(fresnelDielectric(nv, N_WATER), 0.0, 1.0);
    const uwUp = mix(bedCol.mul(vec3(0.86, 0.96, 0.98)), vec3(0.018, 0.130, 0.155).mul(mix(0.10, 1.0, dk)), snellR);
    rl.indirectDiffuse.assign(mix(surfCol, uwUp, isBelow));
    rl.directDiffuse.assign(vec3(0));
    rl.directSpecular.mulAssign(foamA.oneMinus().mul(isBelow.oneMinus()).mul(mix(0.2, 1.0, dk)));
    const env = min(radiance, vec3(1.5)).mul(EnvironmentBRDF({ dotNV: nv, specularColor: vec3(0.03), specularF90: float(1), roughness })).mul(mix(0.15, 1.0, dk)).mul(0.05).mul(foamA.oneMinus()).mul(pHit.oneMinus());
    rl.indirectSpecular.assign(env.mul(isBelow.oneMinus()));
    If(U.uFill.z.add(U.uFill.w).greaterThan(0.001), () => { // the figure: the water itself is lit
      const th = mod(atan(p.x, p.y.negate()), TAU), dp_ = length(vec2(th.sub(POOL.t).mul(R - POOL.h), p.z.sub(POOL.z))).toVar(), aa = fwidth(dp_).max(0.02);
      const inP = smoothstep(U.uFill.x.sub(aa), U.uFill.x, dp_).oneMinus(), inR = step(POOL.t + 0.04, th).mul(step(th, U.uFill.y.add(sqrt(max(float(POOL.w * POOL.w).sub(p.z.sub(U.uFillZ).pow(2)), 0)).div(R)))) /* (its end is round) */, lit = max(inP, inR).mul(U.uFill.z), hov = smoothstep(POOL.r - 3.2, POOL.r - 0.2, dp_).mul(step(dp_, POOL.r + 0.3)).mul(U.uFill.w);
      const glow = mix(vec3(1.5, 1.02, 0.42), vec3(1.75, 1.5, 0.95), sin(th.mul(90).sub(U.uTime.mul(3))).mul(0.5).add(0.5).mul(0.6));
      const hd = smoothstep(0.22, 0.0, U.uFill.y.sub(th)).mul(inR), lw = rl.indirectDiffuse.mul(1.3).add(vec3(0.13, 0.145, 0.115)), wet = mix(lw, glow, hd.mul(0.85).add(0.07)); /* (it stays water, only lit; brightest where the hand is) */ rl.indirectDiffuse.assign(mix(mix(rl.indirectDiffuse, glow, hov.mul(0.7)), wet, lit)); });
    const edgeA = smoothstep(0.015, 0.08, gap0).mul(smoothstep(0.0, 0.04, dp));
    const outA = max(edgeA, foamA.mul(smoothstep(0.02, 0.07, gap0)).mul(smoothstep(0.0, 0.03, dp)));
    diffuseColor.a.assign(mix(outA, float(1.0), isBelow).mul(step(0.002, outA.add(isBelow))));
  }
}
export const waterTSL = (tex, foam, steps = []) => ({
  position: () => waterPos(),
  setup(n) {
    n.vertexColors = false; n.setupLightingModel = () => new WaterLighting(foam, steps);
    { const LT = TD + (sag(LOCKDZ) + 1) / R, p = positionWorld, e = mod(atan(p.x, p.y.negate()), TAU).sub(LT).mul(R); // the dam's lock chamber has water of its own (flow -1): the river's is cut away there, out to inside its walls
      n.maskNode = aFl.lessThan(-0.5).or(e.lessThan(-5.3)).or(e.greaterThan(7.3)).or(abs(p.z.sub(LOCKDZ)).greaterThan(3.6)); }
    const uvW = uv(), dd = length(positionWorld.sub(cameraPosition));
    const shoreCalm = smoothstep(0.0, 0.25, aDp).mul(0.55).add(0.45);
    const nLite = mix(
      panTex(tex.water1_n, uvW, 0.36, 0.36, 0.14, 0.0, 0.0),
      panTex(tex.water1_n, uvW, 0.62, 0.70, 0.86, 0.27, 0.43),
      smoothstep(0.62, 1.65, aFl)
    );
    const nAmp = mix(float(0.004), float(0.115), smoothstep(0.75, 2.0, aFl)).mul(shoreCalm).mul(ss(130, 30, dd)).mul(smoothstep(3.45, 3.53, mod(atan(positionWorld.x, positionWorld.y.negate()), TAU)).mul(ss(4.06, 3.86, mod(atan(positionWorld.x, positionWorld.y.negate()), TAU))).mul(0.88).oneMinus());
    const baseN = normalMap(nLite, vec2(nAmp));
    n.normalNode = Fn(() => {
      const p = positionWorld, upW = vec3(normalize(p.xy.negate()), 0);
      const flowDir = normalize(cross(upW, vec3(0, 0, 1)));
      const thN = mod(atan(p.x, p.y.negate()), TAU);
      const bsN = smoothstep(3.45, 3.53, thN).mul(ss(4.06, 3.86, thN));
      const wRap = smoothstep(0.82, 2.05, aFl).mul(bsN.mul(0.92).oneMinus());
      const shoalF = smoothstep(0.08, 1.55, aDp).mul(mix(float(1.0), float(0.28), smoothstep(32, 130, dd)));
      const tm = U.uTime, la = vBaseSZ.x, zz = vBaseSZ.y;
      const swW = sin(la.mul(0.024).sub(zz.mul(0.017)).add(tm.mul(0.08))).mul(7.5)
        .add(cos(la.mul(0.015).add(zz.mul(0.029)).sub(tm.mul(0.06))).mul(5.5));
      const phA = la.mul(0.115).add(zz.mul(0.072)).add(swW.mul(0.12)).sub(tm.mul(0.48));
      const phB = la.mul(-0.048).add(zz.mul(0.072)).add(swW.mul(0.08)).sub(tm.mul(0.34));
      const phC = la.mul(0.175).sub(zz.mul(0.125)).sub(tm.mul(0.62));
      const dsCalm = cos(phA).mul(0.115 * 0.14).add(cos(phB).mul(-0.048 * 0.12)).add(cos(phC).mul(0.175 * 0.06)).mul(wRap.oneMinus()).mul(shoalF);
      const dzCalm = cos(phA).mul(0.072 * 0.14).add(cos(phB).mul(0.072 * 0.12)).add(cos(phC).mul(-0.125 * 0.06)).mul(wRap.oneMinus()).mul(shoalF);
      const ph1 = la.mul(0.76).sub(tm.mul(7.4)).add(zz.mul(0.28));
      const ph2 = la.mul(1.32).sub(tm.mul(11.0)).sub(zz.mul(0.44));
      const dsStand = sin(ph1).mul(0.5).add(0.5).mul(cos(ph1)).mul(0.76 * 0.30)
        .add(sin(ph2).mul(0.5).add(0.5).mul(cos(ph2)).mul(1.32 * 0.16)).mul(wRap).mul(shoalF);
      const dzStand = sin(ph1).mul(0.5).add(0.5).mul(cos(ph1)).mul(0.28 * 0.30)
        .sub(sin(ph2).mul(0.5).add(0.5).mul(cos(ph2)).mul(0.44 * 0.16)).mul(wRap).mul(shoalF);
      const gradV = cameraViewMatrix.mul(vec4(flowDir.mul(dsCalm.add(dsStand)).add(vec3(0, 0, dzCalm.add(dzStand))), 0)).xyz;
      return normalize(baseN.sub(gradV));
    })();
  }
});
