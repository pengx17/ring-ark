// The land and the water as node materials
import * as T from 'three';
import { Fn, If, Loop, Break, Discard, pass, float, vec2, vec3, vec4, mix, smoothstep, step, clamp, dot, cross, normalize, max, min, abs, pow, sqrt, sin, cos, atan, fract, floor, length, reflect, mod, log2, exp, exp2, fwidth, uniformArray, positionWorld, positionLocal, positionView, positionViewDirection, normalGeometry, normalView, normalMap, uv, varying, varyingProperty, attribute, vertexColor, diffuseColor, roughness, texture, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, cameraNear, cameraFar, screenUV, screenSize, perspectiveDepthToViewZ, BRDF_GGX, EnvironmentBRDF } from 'three/tsl';
import { BIGT, liftTex, U, R, HW, WATER, TAU, PI, LOW } from './common.js';
import { sunE, sunDir, insideF, dayF, lampGate } from './tsl.js';
import { OceanFFT, CASCADE_L } from './ocean_fft.js';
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
    const snow = smoothstep(line.sub(0.8), line.add(0.8), hgw).mul(smoothstep(0.3, 0.38, up.add(step(line.add(14), hgw).mul(0.25)))).mul(gR);
    out.assign(mix(out, vec3(0.7, 0.74, 0.8).mul(hs.mul(0.06).add(0.94)).div(vcN), snow)); }); // (snow a soft blue-white, below paper white: it no longer glares as a flat sheet from across the drum)
  out.mulAssign(smoothstep(0.18, 0.45, spl.x).mul(smoothstep(0.62, 0.92, spl.x).oneMinus()).mul(-0.3).add(1)); // the path's edge: a band of darker, damp, trodden earth where it meets the grass
  out.assign(mix(out, vec3(0.42, 0.44, 0.47), smoothstep(1.5, 1.85, vc.y))); // (the snow painted into the vertex colours)
  const uw = ss(WATER + 0.05, WATER - 0.35, hgw).mul(smoothstep(WATER - 2.0, WATER - 0.50, hgw)).toVar(); // the light's net on the shallow bed (< 2 m only)
  If(uw.greaterThan(0), () => { const net = x => pow(max(sin(vn(x).mul(12.566)).mul(0.5).add(0.5), 0), 6), ca = net(p.mul(1.3).add(U.uTime.mul(0.22))).add(net(p.mul(2.1).sub(U.uTime.mul(0.17))).mul(0.5));
    out.mulAssign(uw.mul(ca).mul(0.55).mul(dayF(p)).mul(insideF(p)).add(1)); });
  return out;
});
// the patch() hook. The colour goes in after three's own diffuse (white x vertex colour), not through colorNode: the shadow pass would
// take colorNode along (for its alpha) and paint the whole land once more into the shadow map
export const terrainTSL = { setup(n) {
  n.setupDiffuseColor = function (b) { T.MeshStandardNodeMaterial.prototype.setupDiffuseColor.call(this, b); diffuseColor.assign(vec4(diffuseColor.rgb.mul(terrainRGB()), 1)); };
  n.setupEnvironment = () => null; // (its light has no use for the environment map)
} };

// ---- the water ------------------------------------------------------------------------------------------------------------------
// Water optics & wave modules incorporate MIT-licensed components from:
// - iodiot/webgpu-ocean (Copyright (c) 2026 Mike Smahin, MIT): workgroup shared-memory Stockham 2D IFFT & JONSWAP wave cascades (src/ocean_fft.js)
// - owenyuwono/poseidon (Copyright (c) 2026 owenyuwono, MIT): exact dielectric Fresnel (n=1.34) & Henyey-Greenstein wave-crest SSS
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
const hgForward = (g, cosT) => {
  const r = float((1 - g) * (1 - g)).div(max(float(1 + g * g).sub(cosT.mul(2 * g)), float(1e-4))).toVar();
  return r.mul(sqrt(r));
};
const IS_PHONE = LOW || (typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
const USE_FFT = !IS_PHONE && (typeof location === 'undefined' || new URLSearchParams(location.search).get('fft') !== '0');
let oceanFFT = null;
const getOceanFFT = () => (USE_FFT ? (oceanFFT ||= new OceanFFT()) : null);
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
  scn = scenePass.getTextureNode('output'); dep = scenePass.getTextureNode('depth'); water.layers.set(WLAYER); water.renderOrder = 1;
  scene.traverse(o => {
    if (o.isLight) o.layers.enable(WLAYER);
    if (o.material?.userData?.patch?.key == 'fall') { o.layers.set(WLAYER); o.renderOrder = 3; }
    if (o.userData?.waterOver) { o.layers.set(WLAYER); o.renderOrder = 5; }
  });
  const wp = pass(scene, cam, { depthBuffer: false, samples: 0 }), l = new T.Layers(); l.set(WLAYER); wp.setLayers(l);
  const ub = wp.updateBefore.bind(wp); wp.updateBefore = f => { f.updateBeforeNode(scenePass); const r = f.renderer, a = r.getClearAlpha(); r.setClearAlpha(0); const q = ub(f); r.setClearAlpha(a); return q; }; // (the scene first: drawn from inside the water's pass it would inherit that pass's layer; and onto nothing: the post chain clears to solid black)
  return { pass: wp, tex: wp.getTextureNode('output'), update: (renderer, tm, dt) => { if (oceanFFT) oceanFFT.update(renderer, tm, dt); } }; // (drawn onto nothing, so its colour is already multiplied by its alpha: lay it over with scene * (1 - tex.a) + tex.rgb)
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
// Real 3D waves: 2-cascade GPU Compute Stockham IFFT (iodiot/webgpu-ocean MIT) + standing gorge hydraulic crests + dam radial surges + bow wake lift
const waterPos = fft => Fn(() => {
  const p = positionLocal, t = U.uTime, th = atan(p.x, p.y.negate()), la = th.mul(R);
  const upW = vec3(normalize(p.xy.negate()), 0).toVar();
  const tanW = normalize(cross(upW, vec3(0, 0, 1))).toVar();
  const bankW = vec3(0, 0, 1);
  vBaseSZ.assign(vec2(la, p.z));

  const shoal = smoothstep(0.14, 2.20, aDp).toVar();
  const openLake = ss(0.58, 0.22, aFl).mul(smoothstep(0.9, 3.6, aDp)).toVar();
  const wRap = smoothstep(0.82, 2.05, aFl).toVar();
  const msDamp = ss(0.45, 0.22, ringD(th, 1.98)).toVar();
  const seamDamp = smoothstep(0.005, 0.024, ringD(th, 2.873)).mul(smoothstep(0.005, 0.024, ringD(th, 2.2385))).toVar();
  const dFade = ss(320.0, 90.0, length(p.sub(cameraPosition))).toVar();

  const hTotal = float(0).toVar(), dHoriz = vec2(0).toVar();
  if (fft) {
    const w0 = mix(float(0.24), float(0.68), openLake).mul(wRap.oneMinus()).mul(msDamp.mul(0.82).oneMinus()).mul(shoal).mul(dFade).mul(seamDamp);
    If(w0.greaterThan(0.005), () => {
      const d0 = texture(fft.displacement[0], vec2(la, p.z).div(CASCADE_L[0])).level(0).xyz;
      hTotal.addAssign(d0.y.mul(w0));
      dHoriz.addAssign(d0.xz.mul(w0.mul(0.52).mul(openLake)));
    });
  } else {
    const g1 = sin(la.mul(0.42).add(p.z.mul(0.58)).add(t.mul(1.25))).mul(0.055);
    const g2 = sin(p.z.mul(0.88).sub(la.mul(0.32)).add(t.mul(0.95))).mul(0.038);
    hTotal.addAssign(g1.add(g2).mul(shoal).mul(dFade).mul(seamDamp));
  }

  const c1 = pow(sin(la.mul(0.76).sub(t.mul(7.4)).add(p.z.mul(0.28))).mul(0.5).add(0.5), 2.0).sub(0.35);
  const c2 = pow(sin(la.mul(1.32).sub(t.mul(11.0)).sub(p.z.mul(0.44))).mul(0.5).add(0.5), 2.0).sub(0.35);
  const c3 = sin(p.z.mul(1.65).add(la.mul(0.52)).sub(t.mul(5.8))).mul(0.07);
  hTotal.addAssign(c1.mul(0.30).add(c2.mul(0.16)).add(c3).mul(wRap).mul(shoal).mul(dFade).mul(seamDamp));

  const thP = mod(th, TAU);
  If(thP.greaterThan(3.48).and(thP.lessThan(3.80)), () => {
    Loop(MAX_SPLASH, ({ i }) => {
      const sp = uSplashPos.element(i);
      const sd = p.sub(sp.xyz), r2 = dot(sd, sd);
      If(r2.lessThan(784.0).and(sp.w.greaterThan(0.5)), () => {
        const r = sqrt(max(r2, 0.04));
        const env = smoothstep(1.5, 5.5, r).mul(exp(r.mul(-0.085))).mul(shoal);
        hTotal.addAssign(cos(r.mul(1.15).sub(t.mul(5.0))).mul(env).mul(0.28));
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
    If(below(s, zr), () => {
      If(bh.lessThan(0.5), () => {
        // where the ray first went behind the drawn surface, found by halving the step, and the hit judged there: whether a ray counts as
        // hitting no longer depends on where its coarse steps happened to land, so neighbouring pixels agree and the edges of the
        // mirrored banks and arches come out clean instead of in stairs and combs
        const a = sPrev.toVar(), b = s.toVar(); Loop(7, () => { const m = a.add(b).mul(0.5).toVar(); If(below(m, rz(m)), () => { b.assign(m); }).Else(() => { a.assign(m); }); });
        const zb = rz(b).toVar(), zsb = zAt(toUV(p0.add(dp.mul(b))));
        If(zb.sub(zsb).lessThan(abs(zr.sub(zPrev)).add(0.25).add(zb.mul(0.006))), () => { sHit.assign(b); sPrev.assign(a); Break(); }); // (the thickness allowed is the depth one coarse step covers, as before the search: the halved interval's own is near nothing, and rays grazing a thin edge flickered between hit and miss)
      }); bh.assign(1);
    }).Else(() => { bh.assign(0); });
    sPrev.assign(s); zPrev.assign(zr); s.addAssign(ds);
  });
  const q = vec2(0).toVar(), hz = float(0).toVar(), t = float(0).toVar(), al = float(0).toVar();
  If(sHit.greaterThan(0), () => {
    const a = sPrev.toVar(), b = sHit.toVar(); Loop(9, () => { const m = a.add(b).mul(0.5).toVar(); If(zAt(toUV(p0.add(dp.mul(m)))).lessThan(rz(m)), () => { b.assign(m); }).Else(() => { a.assign(m); }); });
    q.assign(toUV(p0.add(dp.mul(b)))); t.assign(tm.mul(k1).mul(b).mul(rz(b))); hz.assign(zAt(q));
    al.assign(smoothstep(0, 0.14, q.x).mul(ss(1, 0.86, q.x)).mul(smoothstep(0, 0.10, q.y)).mul(ss(1, 0.94, q.y)));
  });
  return { q, hz, t, al };
}
// the water's optical light: depth-safe screen-space refraction of the scene pass, Beer-Lambert depth absorption, world-space shallow
// caustics (works at every elevation including the +40 m reservoir and gorge pools), backlit wave SSS, organic lacy foam, liquid-rippled SSR
class WaterLighting extends T.LightingModel {
  constructor(foam, fft) { super(); this.foam = foam; this.fft = fft; }
  direct({ lightDirection, lightColor, reflectedLight, lightNode }) {
    if (lightNode?.light?.isDirectionalLight) lightDirection = normalize(cameraViewMatrix.mul(vec4(sunDir(positionWorld), 0)).xyz).toVar();
    const specR = clamp(mix(float(0.022), float(0.095), smoothstep(0.65, 2.2, aFl)), 0.020, 0.115);
    const glint = (lc, k, isSun) => {
      const H = normalize(lightDirection.add(positionViewDirection));
      const ggx = min(lc.mul(max(dot(normalView, lightDirection), 0)).mul(BRDF_GGX({ lightDirection, f0: vec3(0.014), f90: float(0.65), roughness: specR })).mul(k), vec3(0.32));
      if (!isSun) { reflectedLight.directSpecular.addAssign(ggx); return; }
      const p = positionWorld, tm = U.uTime;
      // the sun's glitter: points fixed to the water, each lighting up and going out in its own slow time, over a band that moves smoothly with the eye. (They hung on the ripples'
      // slant to the eye, so all of them changed with the least turn of the view.) Two sizes of them; each fades before its points grow finer than a pixel
      const sharp = vec3(0).toVar(), upS = normalize(cameraViewMatrix.mul(vec4(normalize(vec3(p.xy.negate(), 0)), 0)).xyz), lobe = pow(max(dot(upS, H), 0), 190.0).toVar();
      const sz = vec2(atan(p.x, p.y.negate()).mul(R), p.z), px = max(fwidth(p.z), length(vec2(p.x.dFdx(), p.y.dFdx())).max(length(vec2(p.x.dFdy(), p.y.dFdy())))).toVar();
      If(lobe.greaterThan(0.01), () => {
        const pts = (cell, seed) => { const q = sz.div(cell).add(seed), c = floor(q), f = fract(q), h1 = fract(sin(dot(c, vec2(12.9898, 78.233))).mul(43758.5453)), h2 = fract(sin(dot(c, vec2(39.346, 11.135))).mul(24634.6345)), h3 = fract(sin(dot(c, vec2(73.156, 52.235))).mul(35412.332));
          const d = length(f.sub(vec2(h1.mul(0.6).add(0.2), h2.mul(0.6).add(0.2)))), on = pow(sin(tm.mul(h3.mul(0.7).add(0.7)).add(h1.mul(40))).mul(0.5).add(0.5), 5.0), r_ = max(float(0.09), px.div(cell).mul(0.8));
          return ss(r_, r_.mul(0.35), d).mul(on).mul(step(0.45, h2)).mul(ss(0.45, 0.2, px.div(cell))); };
        sharp.assign(min(lc.mul(lobe).mul(pts(0.55, 0).add(pts(1.7, 31.7)).mul(0.5)).mul(vec3(1.0, 0.96, 0.86)), vec3(0.85)));
      });
      reflectedLight.directSpecular.addAssign(ggx.mul(0.55).add(sharp));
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
    const calm = smoothstep(0.48, 1.18, fl).oneMinus().toVar(), rapidF = smoothstep(0.82, 1.95, fl).toVar();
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
    const splashAerate = float(0).toVar(), splashJetRefl = float(0).toVar();
    If(dd.lessThan(185.0).and(th.greaterThan(3.48)).and(th.lessThan(3.82)), () => {
      const spFade = ss(185.0, 110.0, dd);
      Loop(MAX_SPLASH, ({ i }) => {
        const sp = uSplashPos.element(i);
        const d = p.sub(sp.xyz).toVar(), d2 = dot(d, d);
        If(d2.lessThan(900.0).and(sp.w.greaterThan(0.5)), () => {
          const r = length(d).toVar(), rad = d.div(max(r, 0.05));
          const along = dot(d, flowDir), lat = dot(d, vec3(0, 0, 1));
          const spWarp = vn(p.mul(0.34).sub(flowDir.mul(tm.mul(1.4)))).sub(0.5).mul(2.4);
          const rW = max(r.add(spWarp), 0.1);
          const crater = exp(sq(rW.div(4.2)).negate()).mul(smoothstep(0.24, 0.68, bFine).mul(0.55).add(0.45));
          const downGate = smoothstep(-2.4, 3.2, along);
          const arc1 = exp(sq(rW.sub(6.8).div(2.2)).negate()).mul(smoothstep(0.36, 0.78, bFine)).mul(downGate).mul(0.52);
          const arc2 = exp(sq(rW.sub(10.2).div(2.4)).negate()).mul(smoothstep(0.44, 0.84, bFine)).mul(downGate).mul(0.22);
          const ringEnv = smoothstep(2.0, 6.5, r).mul(exp(r.mul(-0.095)));
          wakeGradW.addAssign(rad.mul(cos(rW.mul(1.25).sub(tm.mul(4.8))).mul(ringEnv).mul(0.38).mul(spFade)));
          const downEnv = smoothstep(-1.0, 4.0, along).mul(exp(max(along, 0).mul(-0.145))).mul(exp(sq(lat.div(float(5.6).add(max(along, 0).mul(0.18)))).negate()));
          const downFoam = downEnv.mul(smoothstep(0.42, 0.80, bFine)).mul(0.46);
          wakeFoam.addAssign(crater.mul(0.95).add(arc1).add(arc2).add(downFoam).mul(spFade));
          splashAerate.addAssign(exp(sq(rW.div(7.2)).negate()).mul(0.65).add(downEnv.mul(0.38)).mul(spFade));
          const jetStr = smoothstep(-0.5, 4.0, along).mul(exp(max(along, 0).mul(-0.085))).mul(exp(sq(lat.div(float(3.2).add(max(along, 0).mul(0.10)))).negate()));
          splashJetRefl.addAssign(jetStr.mul(spFade));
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

    const N = normalize(normalView.sub(cameraViewMatrix.mul(vec4(wakeGradW, 0)).xyz)).toVar();
    const nv = max(dot(N, V), 0).toVar();
    sh.mulAssign(boatSh);

    // --- depth-safe screen-space refraction (rejects foreground piers/hulls/grass above the water plane)
    const nOff = N.xy.sub(upV.xy).toVar();
    const refrScale = smoothstep(0.015, 0.38, gap0).mul(clamp(float(0.082).div(dd.mul(0.072).add(1.0)), 0.002, 0.050)).mul(mix(float(1.0), float(1.38), rapidF));
    const uvRefr = clamp(screenUV.add(vec2(nOff.x, nOff.y.negate()).mul(refrScale)), vec2(0.002), vec2(0.998)).toVar();
    const refrGap = zAt(uvRefr).add(positionView.z).toVar();
    const refrOk = step(0.015, refrGap);
    const uvBed = mix(screenUV, uvRefr, refrOk).toVar();
    const optD = clamp(max(mix(gap0, refrGap, refrOk), 0), 0, 28).toVar();
    const bedCol = scn.sample(uvBed).level(0).rgb.max(0).min(10).mul(boatBedSh).toVar();

    const rayLen = gap0.mul(dd.div(max(positionView.z.negate(), 0.15))).toVar();
    const vertD = rayLen.mul(max(dot(vW, upW).negate(), 0.05)).toVar();
    const wetDark = mix(float(1.0), float(0.70), smoothstep(0.006, 0.14, vertD));
    const shallowGate = ss(2.10, 0.35, dp).mul(ss(2.60, 0.55, optD)).mul(ss(1.22, 0.62, fl));
    const caustEnv = smoothstep(0.22, 0.56, vertD).mul(shallowGate).mul(ss(72, 22, dd)).mul(sh).mul(boatBedSh).mul(dk).mul(inn).toVar();
    const bedLit = bedCol.mul(wetDark).toVar();
    If(caustEnv.greaterThan(0.015), () => {
      const rayD = min(optD.mul(dd.div(max(positionView.z.negate(), 0.15))), 8.0);
      const pBed = p.add(vW.mul(rayD)).toVar();
      const sBed = atan(pBed.x, pBed.y.negate()).mul(R).toVar(), hBed = float(R).sub(length(pBed.xy)).toVar();
      const flSp = fl.mul(0.85).add(0.18).toVar();
      const c1 = vn(vec3(sBed.mul(0.74).sub(tm.mul(flSp)), pBed.z.mul(0.74).add(tm.mul(0.15)), hBed.mul(0.36).add(tm.mul(0.22))));
      const c2 = vn(vec3(sBed.mul(1.22).add(pBed.z.mul(0.45)).sub(tm.mul(flSp.mul(1.30))), pBed.z.mul(1.22).sub(sBed.mul(0.45)).sub(tm.mul(0.22)), hBed.mul(0.46).sub(tm.mul(0.17))));
      const r1 = abs(c1.sub(0.5)).mul(2.0), r2 = abs(c2.sub(0.5)).mul(2.0);
      const net = pow(float(1.0).sub(min(r1, r2)), 4.6).mul(1.02).add(pow(float(1.0).sub(r1.mul(0.5).add(r2.mul(0.5))), 4.2).mul(0.42));
      const cBoost = mix(mix(float(1.12), float(1.55), jzF), float(0.80), msF);
      const cStr = net.mul(caustEnv).mul(cBoost).toVar();
      bedLit.mulAssign(float(1.0).add(cStr.mul(0.32)));
    });

    // --- crystal-clear per-channel Beer-Lambert absorption with distinct biome water palettes
    const sigma = vec3(0.76, 0.24, 0.20).toVar();
    sigma.assign(mix(sigma, vec3(0.58, 0.115, 0.10), grgF));
    sigma.assign(mix(sigma, vec3(0.88, 0.14, 0.105), jzF));
    sigma.assign(mix(sigma, vec3(0.72, 0.20, 0.115), lkF));
    sigma.assign(mix(sigma, vec3(0.72, 0.24, 0.50), msF));
    sigma.assign(mix(sigma, vec3(0.52, 0.18, 0.15), alF));
    const trans = exp(optD.mul(sigma).negate()).toVar();

    const shalC = vec3(0.072, 0.42, 0.37).toVar(), deepC = vec3(0.020, 0.180, 0.195).toVar();
    shalC.assign(mix(shalC, vec3(0.048, 0.46, 0.42), grgF)); deepC.assign(mix(deepC, vec3(0.012, 0.195, 0.225), grgF));
    shalC.assign(mix(shalC, vec3(0.055, 0.56, 0.54), jzF)); deepC.assign(mix(deepC, vec3(0.015, 0.27, 0.37), jzF));
    shalC.assign(mix(shalC, vec3(0.042, 0.34, 0.42), lkF)); deepC.assign(mix(deepC, vec3(0.011, 0.130, 0.255), lkF));
    shalC.assign(mix(shalC, vec3(0.11, 0.33, 0.14), msF)); deepC.assign(mix(deepC, vec3(0.030, 0.145, 0.072), msF));
    shalC.assign(mix(shalC, vec3(0.19, 0.46, 0.49), alF)); deepC.assign(mix(deepC, vec3(0.080, 0.24, 0.30), alF));
    const dBlend = smoothstep(0.55, 6.2, max(dp, optD.mul(0.62)));
    const volBase = mix(shalC, deepC, dBlend).toVar();
    const sunWarm = mix(vec3(1, 0.68, 0.45), vec3(1.02, 1.0, 0.96), smoothstep(0.04, 0.45, e));
    const nW = normalize(vec4(N, 0).mul(cameraViewMatrix).xyz).toVar();
    const ndSun = clamp(dot(nW, sunD), 0.0, 1.0).toVar();
    const troughShade = mix(float(0.78), float(1.16), smoothstep(-0.32, 0.32, vWaveH));
    const faceLit = mix(float(0.84), float(1.16), ndSun);
    const curShift = mix(float(1.0), mix(float(0.72), float(1.28), smoothstep(0.24, 0.76, curPatch)), rapidF.mul(smoothstep(0.16, 1.25, dp)));
    const waveSculpt = mix(float(1.0), troughShade.mul(faceLit), smoothstep(0.22, 1.65, dp));
    const bodyLit = volBase.mul(mix(vec3(0.52, 0.62, 0.70), sunWarm.mul(1.08), sh)).mul(waveSculpt).mul(curShift).mul(mix(0.10, 1.0, dk));

    const objMask = smoothstep(0.04, 0.16, dp).mul(smoothstep(0.02, 0.14, dp.sub(vertD.mul(1.15)))).mul(smoothstep(0.001, 0.010, vertD));
    const contactLine = ss(mix(float(0.065), float(0.075), calm.oneMinus()), 0.003, vertD).mul(smoothstep(0.001, 0.010, vertD)).mul(mix(smoothstep(0.28, 0.74, lace), float(0.82), 0.22)).mul(mix(float(0.30), float(0.84), objMask));
    const rockEnv = objMask.mul(ss(0.52, 0.02, vertD)).mul(rapidF).mul(bsF.mul(0.85).oneMinus());
    const rockBoil = smoothstep(float(0.64).sub(aaW), float(0.64).add(aaW), lobeF.mul(0.56).add(rockEnv.mul(0.58))).mul(holeCut.mul(0.82).oneMinus()).mul(0.86);
    const shoreMask = ss(0.28, 0.05, dp).mul(objMask.oneMinus());
    const surfDepth = smoothstep(0.008, 0.035, vertD).mul(ss(mix(float(0.09), float(0.20), lkF), 0.022, vertD)).mul(shoreMask);
    const surfPh = vertD.mul(18.0).sub(tm.mul(2.15)).add(wob.mul(2.4));
    const surfCrest = pow(sin(surfPh).mul(0.5).add(0.5), 3.0);
    const shoreFoam = surfDepth.mul(mix(float(0.42), lace, 0.58)).mul(mix(0.10, 0.46, surfCrest)).mul(mix(0.26, 0.56, lkF.add(calm.oneMinus()).min(1.0))).mul(msF.mul(0.55).oneMinus());
    const wallEnv = ss(0.50, 0.03, dp).mul(smoothstep(-0.01, 0.04, dp)).mul(rapidF).mul(bsF.mul(0.85).oneMinus()); // (not in the dam's basin: a thick white line ran round its blocky rim)
    const wallFoam = smoothstep(float(0.68).sub(aaW), float(0.68).add(aaW), lobeF.mul(0.62).add(wallEnv.mul(0.46))).mul(holeCut.mul(0.75).oneMinus()).mul(0.80);

    const crestFoam = float(0).toVar();
    if (this.fft) {
      const shoalF = smoothstep(0.22, 1.5, dp);
      const wavePeak = smoothstep(0.28, 0.48, vWaveH).mul(wRapid.mul(0.52).add(lkF.mul(0.08))).mul(shoalF);
      crestFoam.assign(smoothstep(float(0.70).sub(aaW.mul(2)), float(0.74).add(aaW.mul(2)), lobeF.mul(0.60).add(wavePeak.mul(0.60))).mul(holeCut.mul(0.80).oneMinus()).mul(0.6));
    }

    const inGorgeSteps = smoothstep(2.25, 2.27, th).mul(ss(2.805, 2.765, th)).toVar();
    const stepQ = th.sub(2.26).div(0.58).mul(8.0).add(puffWarpX.mul(0.22)).toVar();
    const stepQf = fract(stepQ);
    const stepFoot = smoothstep(0.50, 0.64, stepQf).mul(ss(0.86, 0.68, stepQf));
    const flDrop = smoothstep(2.5, 3.6, fl).mul(0.55);
    const dropZone = max(inGorgeSteps.mul(stepFoot), flDrop.mul(smoothstep(2.84, 2.86, th).add(ss(2.26, 2.24, th)).min(1.0))).toVar();
    const two = (f, c, w) => smoothstep(float(c + 0.07).sub(w), float(c + 0.07).add(w), f).mul(0.66).add(smoothstep(float(c - 0.04).sub(w), float(c - 0.04).add(w), f).mul(0.34)); // (a crisp white heart, and a thin veil round it)
    const nearF = ss(22.0, 6.0, dd).mul(farF.oneMinus()).toVar(); // (close to, the drop's foam was one wide white sheet with spots: there it is torn into small pieces, with water between)
    const tear = float(0).toVar();
    If(nearF.greaterThan(0.01).and(dropZone.greaterThan(0.01)), () => { const fs_ = la.sub(tm.mul(8.2)), t1 = vn(vec3(fs_.mul(1.7).add(puffWarpX.mul(0.6)), p.z.mul(1.15), tm.mul(0.5))), t2 = vn(vec3(fs_.mul(4.1).add(5.0), p.z.mul(3.1).add(9.0), tm.mul(0.7))); tear.assign(t1.mul(0.62).add(t2.mul(0.38)).sub(0.42).mul(0.95).mul(nearF)); });
    const dropMask = two(lobeF.mul(0.66).add(dropZone.mul(float(0.46).sub(nearF.mul(0.06)))).sub(tear), 0.68, aaW).mul(smoothstep(0.0, 0.08, dropZone));
    const dropFoam = dropMask.mul(holeCut.mul(0.86).oneMinus()).mul(mix(float(0.88), float(0.76), farF));

    const mouthSeam = smoothstep(2.800, 2.822, th).mul(ss(2.885, 2.835, th)).mul(exp(sq(p.z.add(4.0).add(puffWarpX.mul(1.6)).div(2.6)).negate())); // (the thin line where the two ways meet below the point)
    const forkMeet = smoothstep(2.23, 2.27, th).mul(ss(2.34, 2.29, th));
    const collideZone = clamp(mouthSeam.mul(1.08).add(forkMeet.mul(0.5)), 0.0, 1.0).toVar();
    const collideMask = two(lobeF.mul(0.72).add(collideZone.mul(0.36)), 0.68, aaW).mul(smoothstep(0.0, 0.08, collideZone));
    const collideFoam = collideMask.mul(holeCut.mul(0.86).oneMinus()).mul(mix(float(0.72), float(0.55), farF));

    const basinChunk = pow(smoothstep(0.46, 0.78, bWisp), 1.4).mul(ss(68.0, 14.0, dd).mul(0.85).add(0.15)).mul(0.36);
    const rapidFoam = mix(max(dropFoam, collideFoam), basinChunk, bsF).mul(smoothstep(0.14, 0.52, dp));
    const edgeFoam = clamp(max(contactLine.add(shoreFoam), max(rockBoil, wallFoam)), 0, 0.88);
    const foamA = clamp(max(edgeFoam, max(crestFoam, rapidFoam)).add(wakeFoam), 0, 0.90).mul(step(-0.02, dp)).toVar();
    const foamCol = mix(vec3(0.82, 0.90, 0.92), vec3(0.99, 1.0, 0.99), sh.mul(ndSun.mul(0.38).add(0.62)).mul(0.72).add(0.28)).mul(mix(0.10, 1.0, dk));

    const uwShMask = smoothstep(0.06, 0.42, optD).mul(exp(optD.mul(-0.45))).mul(foamA).mul(sh).mul(dk);
    bedLit.mulAssign(float(1.0).sub(uwShMask.mul(0.10)));

    const underCol = bedLit.mul(trans).add(bodyLit.mul(vec3(1.0).sub(trans))).toVar();

    const hgLobe = hgForward(0.64, dot(vW, normalize(sunD.add(upW.mul(0.28)))));
    const crestLift = smoothstep(0.06, 0.42, vWaveH);
    const backlit = pow(clamp(dot(sunD, vW), 0.0, 1.0), 3.0).mul(pow(dot(sunD, nW).mul(-0.5).add(0.5), 2.0));
    const waveSlope = clamp(length(nOff).mul(1.8), 0, 1);
    const sssMask = smoothstep(0.26, 0.90, vertD).mul(ss(10.0, 1.6, dp).mul(0.65).add(0.35)).mul(sh).mul(dk).mul(inn);
    const sssCol = mix(mix(mix(vec3(0.05, 0.52, 0.45), vec3(0.04, 0.64, 0.62), jzF), vec3(0.09, 0.36, 0.16), msF), vec3(0.14, 0.48, 0.52), alF);
    underCol.addAssign(sssCol.mul(hgLobe.mul(crestLift.mul(0.78).add(0.22)).mul(0.68).add(backlit.mul(crestLift).mul(1.15)).add(crestLift.mul(0.40)).add(waveSlope.mul(0.22)).add(rapidF.mul(0.04))).mul(sssMask));
    const aerateK = clamp(splashAerate.add(dropZone.mul(dropMask).mul(0.32)).add(collideZone.mul(collideMask).mul(0.24)), 0.0, 0.85);
    const aerateCol = vec3(0.10, 0.56, 0.58).mul(mix(vec3(0.50, 0.64, 0.70), sunWarm.mul(1.08), sh)).mul(mix(0.10, 1.0, dk));
    underCol.assign(mix(underCol, aerateCol, aerateK.mul(0.38)));

    // --- coherent wave-rippled SSR (rapids skip SSR -> zero blocky canyon wall reflections & big Mac GPU savings!)
    const fres = clamp(fresnelDielectric(nv, ETA_AW), 0.02, 0.96).toVar();
    const rw = normalize(vec4(reflect(V.negate(), N), 0).mul(cameraViewMatrix).xyz).toVar(), hh = max(dot(rw, upW), 0);
    const skyRefl = mix(vec3(0.012, 0.02, 0.04), mix(vec3(0.16, 0.44, 0.56), vec3(0.10, 0.30, 0.48), smoothstep(0, 0.58, hh)), dk).add(vec3(1.0, 0.90, 0.70).mul(pow(max(dot(rw, sunD), 0), 640).mul(0.06)).mul(smoothstep(0, 0.1, e))).toVar();
    const pRc = skyRefl.toVar(), pHit = float(0).toVar();
    const ssrFlowMask = ss(1.38, 0.82, fl).toVar();
    if (SSR) {
      If(dot(vW, upW).lessThan(-0.01).and(foamA.lessThan(0.64)).and(fres.greaterThan(0.045)).and(dp.greaterThan(0.05)).and(ssrFlowMask.greaterThan(0.01)), () => {
        const scrEdge = smoothstep(0.0, 0.10, screenUV.x).mul(ss(1.0, 0.90, screenUV.x));
        const near = smoothstep(1.2, 5.5, dd).toVar(), lv = max(0, log2(fw.mul(8 / 0.22))).toVar(), l0 = floor(lv).toVar(), lf = lv.sub(l0).toVar(), kk0 = float(1).div(exp2(l0).mul(0.22)).toVar(), kk1 = kk0.mul(0.5).toVar();
        const wn = smoothstep(0.28, 0.75, vn(vec3(la.mul(0.035), p.z.mul(0.035), tm.mul(0.05))).mul(0.7).add(vn(p.mul(0.11).add(7)).mul(0.3))).toVar();
        const wq = vec2(la.mul(0.93).add(p.z.mul(0.37)), p.z.mul(0.93).sub(la.mul(0.37))).toVar(), n0 = vec3(wq.mul(kk0), tm.mul(0.55)).toVar(), n1 = vec3(wq.mul(kk1).add(17.3), tm.mul(0.4)).toVar();
        const rip = o => vn(n0.add(o)).sub(0.5).mul(lf.oneMinus()).add(vn(n1.add(o)).sub(0.5).mul(lf)).mul(2).mul(wn).mul(near);
        const rd = reflect(vW, upW).toVar(), h = ssrMarch(p.add(upW.mul(0.03)).toVar(), rd, 0.5, mix(float(44), float(18), smoothstep(0.65, 1.25, fl))), hw = p.add(rd.mul(h.t)).toVar(), dh = length(p.xy).sub(length(hw.xy)).toVar();
        h.al.mulAssign(ssrFlowMask.mul(scrEdge).mul(ss(0.68, 0.36, dot(rd, upW))).mul(ss(280, 120, h.hz)).mul(ss(115, 36, dh)).mul(smoothstep(-0.05, 0.5, dh)).mul(ss(HW, HW - 3, abs(hw.z))));
        If(h.al.greaterThan(0.001), () => {
          const px = vec2(1).div(screenSize);
          const ripAmp = smoothstep(0.08, 0.9, optD).mul(smoothstep(1.5, 7.0, dd).mul(0.65).add(0.35));
          const u0 = h.q.add(px.mul(vec2(nOff.x.mul(16.0).add(rip(0).mul(1.0)), nOff.y.mul(-7.0).add(rip(41.7).mul(-0.5))).mul(ripAmp))).toVar();
          const u0Edge = smoothstep(0.005, 0.11, u0.x).mul(ss(0.995, 0.89, u0.x));
          const hitA = h.al.mul(u0Edge);
          const c = vec3(0).toVar(), wt = float(0).toVar();
          for (let i = 0; i < 5; i++) { const u = clamp(u0.add(vec2(0, px.y.mul((i - 2) * 0.65))), 0.001, 0.999).toVar(), w = exp(abs(zAt(u).sub(h.hz)).negate().div(h.hz.mul(0.08).add(1))).mul(i == 2 ? 1.5 : 1).toVar(); c.addAssign(scn.sample(u).level(0).rgb.mul(w)); wt.addAssign(w); }
          const ssrCol = min(c.div(max(wt, 1e-3)), vec3(3.0)).mul(rip(83.1).mul(0.07).add(1));
          pRc.assign(mix(skyRefl, ssrCol.mul(vec3(0.93, 0.94, 0.91)), hitA));
          pHit.assign(hitA);
        });
      });
    }

    pRc.addAssign(vec3(0.62, 0.76, 0.80).mul(clamp(splashJetRefl, 0.0, 1.0)).mul(mix(0.35, 0.90, sh)).mul(mix(0.10, 1.0, dk)).mul(smoothstep(0.15, 0.85, st).mul(0.55).add(0.45)));
    const reflW = clamp(fres.mul(mix(float(0.62), float(1.15), pHit)), 0, 0.82).mul(smoothstep(0.03, 0.34, dp)).mul(smoothstep(0.015, 0.22, vertD)).mul(foamA.oneMinus()).mul(rapidF.mul(0.62).oneMinus()).toVar();
    const surfCol = mix(underCol, pRc, reflW).toVar();
    surfCol.assign(mix(surfCol, foamCol, foamA));
    const isBelow = step(0.0, dot(vW, upW));
    const snellR = clamp(fresnelDielectric(nv, N_WATER), 0.0, 1.0);
    const uwUp = mix(bedCol.mul(vec3(0.86, 0.96, 0.98)), vec3(0.018, 0.150, 0.185).mul(mix(0.10, 1.0, dk)), snellR);
    rl.indirectDiffuse.assign(mix(surfCol, uwUp, isBelow));
    rl.directDiffuse.assign(vec3(0));
    rl.directSpecular.mulAssign(foamA.oneMinus().mul(isBelow.oneMinus()).mul(mix(0.2, 1.0, dk)));
    const env = min(radiance, vec3(1.5)).mul(EnvironmentBRDF({ dotNV: nv, specularColor: vec3(0.03), specularF90: float(1), roughness })).mul(mix(0.15, 1.0, dk)).mul(0.06).mul(foamA.oneMinus()).mul(pHit.oneMinus());
    rl.indirectSpecular.assign(env.mul(isBelow.oneMinus()));
    const edgeA = smoothstep(0.0, 0.05, gap0).mul(smoothstep(-0.02, 0.03, dp));
    const outA = max(edgeA, foamA.mul(smoothstep(0.0, 0.012, gap0)));
    diffuseColor.a.assign(mix(outA, float(1.0), isBelow).mul(step(0.002, outA.add(isBelow))));
  }
}
export const waterTSL = (tex, foam) => {
  const fft = getOceanFFT();
  return { position: () => waterPos(fft), setup(n) {
    n.vertexColors = false; n.setupLightingModel = () => new WaterLighting(foam, fft);
    const uvW = uv(), dd = length(positionWorld.sub(cameraPosition));
    const shoreCalm = smoothstep(0.0, 0.25, aDp).mul(0.55).add(0.45);
    const nLite = mix(
      panTex(tex.water1_n, uvW, 0.36, 0.36, 0.14, 0.0, 0.0),
      panTex(tex.water1_n, uvW, 0.62, 0.70, 0.86, 0.27, 0.43),
      smoothstep(0.62, 1.65, aFl)
    );
    if (fft) {
      const nAmp = mix(float(0.015), float(0.125), smoothstep(0.65, 2.1, aFl)).mul(shoreCalm).mul(ss(130, 30, dd));
      const baseN = normalMap(nLite, vec2(nAmp));
      n.normalNode = Fn(() => {
        const p = positionWorld, upW = vec3(normalize(p.xy.negate()), 0);
        const flowDir = normalize(cross(upW, vec3(0, 0, 1)));
        const thN = atan(p.x, p.y.negate());
        const msN = ss(0.45, 0.22, ringD(thN, 1.98));
        const openLk = ss(0.58, 0.22, aFl).mul(smoothstep(0.9, 3.6, aDp));
        const wRap = smoothstep(0.82, 2.05, aFl);
        const shoalF = smoothstep(0.08, 1.55, aDp).mul(mix(float(1.0), float(0.28), smoothstep(28, 130, dd)));
        const k0 = mix(float(0.18), float(0.46), openLk).mul(wRap.oneMinus()).mul(msN.mul(0.82).oneMinus()).mul(shoalF);
        const ph1 = vBaseSZ.x.mul(0.76).sub(U.uTime.mul(7.4)).add(vBaseSZ.y.mul(0.28));
        const ph2 = vBaseSZ.x.mul(1.32).sub(U.uTime.mul(11.0)).sub(vBaseSZ.y.mul(0.44));
        const dsStand = sin(ph1).mul(0.5).add(0.5).mul(cos(ph1)).mul(0.76 * 0.30)
          .add(sin(ph2).mul(0.5).add(0.5).mul(cos(ph2)).mul(1.32 * 0.16)).mul(wRap).mul(shoalF);
        const dzStand = sin(ph1).mul(0.5).add(0.5).mul(cos(ph1)).mul(0.28 * 0.30)
          .sub(sin(ph2).mul(0.5).add(0.5).mul(cos(ph2)).mul(0.44 * 0.16)).mul(wRap).mul(shoalF);
        const dS = dsStand.toVar(), dZ = dzStand.toVar(), jX = float(0).toVar(), jZ = float(0).toVar();
        const s0 = texture(fft.derivatives[0], vBaseSZ.div(CASCADE_L[0]));
        dS.addAssign(s0.x.mul(k0)); dZ.addAssign(s0.y.mul(k0));
        jX.addAssign(s0.z.mul(k0)); jZ.addAssign(s0.w.mul(k0));
        const gx = dS.div(max(jX.add(1.0), 0.25));
        const gz = dZ.div(max(jZ.add(1.0), 0.25));
        const gradV = cameraViewMatrix.mul(vec4(flowDir.mul(gx).add(vec3(0, 0, gz)), 0)).xyz;
        return normalize(baseN.sub(gradV));
      })();
    } else {
      const nAmp = mix(float(0.055), float(0.14), smoothstep(0.65, 2.1, aFl)).mul(shoreCalm).mul(ss(130, 30, dd));
      n.normalNode = normalMap(nLite, vec2(nAmp));
    }
  } };
};
