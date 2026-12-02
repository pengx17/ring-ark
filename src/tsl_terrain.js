// The land and the water as node materials
import * as T from 'three';
import { Fn, If, Loop, Break, Discard, pass, float, vec2, vec3, vec4, mix, smoothstep, step, clamp, dot, cross, normalize, max, min, abs, pow, sin, cos, atan, fract, floor, length, reflect, mod, log2, exp, exp2, fwidth, uniformArray, positionWorld, positionLocal, positionView, positionViewDirection, normalGeometry, normalView, normalMap, uv, varying, attribute, vertexColor, diffuseColor, roughness, texture, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, cameraNear, cameraFar, screenUV, screenSize, perspectiveDepthToViewZ, BRDF_GGX, EnvironmentBRDF } from 'three/tsl';
import { liftTex, U, R, HW, WATER, TAU, PI, LOW } from './common.js';
import { sunE, sunDir, insideF, dayF, lampGate } from './tsl.js';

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
  const uw = ss(WATER + 0.05, WATER - 0.5, hgw).toVar(); // the light's net on the bed of the water
  If(uw.greaterThan(0), () => { const net = x => pow(max(sin(vn(x).mul(12.566)).mul(0.5).add(0.5), 0), 6), ca = net(p.mul(1.3).add(U.uTime.mul(0.22))).add(net(p.mul(2.1).sub(U.uTime.mul(0.17))).mul(0.5));
    out.mulAssign(uw.mul(ca).mul(1.3).mul(dayF(p)).mul(insideF(p)).add(1)); });
  return out;
});
// the patch() hook. The colour goes in after three's own diffuse (white x vertex colour), not through colorNode: the shadow pass would
// take colorNode along (for its alpha) and paint the whole land once more into the shadow map
export const terrainTSL = { setup(n) {
  n.setupDiffuseColor = function (b) { T.MeshStandardNodeMaterial.prototype.setupDiffuseColor.call(this, b); diffuseColor.assign(vec4(diffuseColor.rgb.mul(terrainRGB()), 1)); };
  n.setupEnvironment = () => null; // (its light has no use for the environment map)
} };

// ---- the water ------------------------------------------------------------------------------------------------------------------
const SSR = !LOW; // screen-space reflections, and white water round what stands in the stream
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
  return { pass: wp, tex: wp.getTextureNode('output') }; // (drawn onto nothing, so its colour is already multiplied by its alpha: lay it over with scene * (1 - tex.a) + tex.rgb)
}
const linZ = d => perspectiveDepthToViewZ(d, cameraNear, cameraFar).negate(), zAt = q => linZ(dep.sample(q).r), toUV = q => q.mul(vec2(0.5, -0.5)).add(0.5);
export const softDepthFade = Fn(([dist], _) => {
  if (!dep) return float(1);
  const g = zAt(screenUV).add(positionView.z).toVar();
  Discard(g.lessThan(-0.02));
  return smoothstep(0.0, dist, g);
});
const aDp = attribute('aDepth', 'float'), aFl = attribute('aFlow', 'float');
// two-phase advection along the stream (u), so the surface really travels instead of sliding in place
const flowS = (t, q, sc, sp) => { const p0 = fract(U.uTime.mul(0.11 * sp)), p1 = fract(U.uTime.mul(0.11 * sp).add(0.5)), fl = vec2(aFl.mul(2.4), 0);
  return mix(texture(t, q.mul(sc).sub(fl.mul(p0))), texture(t, q.mul(sc).add(vec2(0.37, 0.61)).sub(fl.mul(p1))), abs(p0.mul(2).sub(1))); };
// the swell: a slow low one over open water, a steeper chop where the stream runs fast
const waterPos = () => Fn(() => { const p = positionLocal, t = U.uTime, tb = clamp(aFl.sub(0.7), 0, 2.6), la = atan(p.x, p.y.negate()).mul(260), up = vec3(normalize(p.xy.negate()), 0);
  const a = sin(la.mul(0.45).add(p.z.mul(0.6)).add(t.mul(1.1))).mul(0.028).add(sin(p.z.mul(0.9).sub(la.mul(0.3)).add(t.mul(0.8))).mul(0.02)).mul(smoothstep(0.2, 1.2, aDp));
  const b = sin(la.mul(0.9).sub(t.mul(4.6))).mul(0.09).add(sin(la.mul(1.7).add(p.z.mul(1.3)).sub(t.mul(6.8))).mul(0.06)).add(sin(p.z.mul(2.1).add(la.mul(0.5)).add(t.mul(3.7))).mul(0.05)).mul(tb);
  return p.add(up.mul(a.add(b))); })();
// screen-space reflection: walk the mirrored view ray across the frame in even screen steps; returns where it met the scene: its uv,
// depth, distance along the ray, confidence
function ssrMarch(ro, rd, jit) {
  const VP = cameraProjectionMatrix.mul(cameraViewMatrix), h0 = VP.mul(vec4(ro, 1)).toVar(), tm = float(420).toVar(), h1 = VP.mul(vec4(ro.add(rd.mul(tm)), 1)).toVar();
  If(h1.w.lessThan(0.2), () => { tm.mulAssign(h0.w.sub(0.2).div(max(h0.w.sub(h1.w), 1e-3))); h1.assign(VP.mul(vec4(ro.add(rd.mul(tm)), 1))); });
  const k0 = h0.w.reciprocal().toVar(), k1 = h1.w.reciprocal().toVar(), p0 = h0.xy.mul(k0).toVar(), p1 = h1.xy.mul(k1).toVar(), dp = p1.sub(p0).toVar(), rz = s => mix(k0, k1, s).reciprocal();
  // stop where the ray leaves the screen
  const se = float(1).toVar(); If(abs(dp.x).greaterThan(1e-5), () => { se.assign(min(se, dp.x.greaterThan(0).select(float(1), float(-1)).sub(p0.x).div(dp.x))); }); If(abs(dp.y).greaterThan(1e-5), () => { se.assign(min(se, dp.y.greaterThan(0).select(float(1), float(-1)).sub(p0.y).div(dp.y))); });
  const N = 64, ds = se.div(N).toVar(), sPrev = float(0).toVar(), zPrev = h0.w.toVar(), sHit = float(-1).toVar(), s = ds.mul(0.3 + 0.7 * jit).toVar(), bh = float(0).toVar(); // (bh: the ray is already behind something it passed)
  const below = (q, z) => zAt(toUV(p0.add(dp.mul(q)))).lessThan(z.sub(0.04).sub(z.mul(0.002)));
  Loop(N, () => {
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
    al.assign(smoothstep(0, 0.06, q.x).mul(ss(1, 0.94, q.x)).mul(smoothstep(0, 0.1, q.y)).mul(ss(1, 0.96, q.y)));
  });
  return { q, hz, t, al };
}
// the water's optical light: depth-safe screen-space refraction of the scene pass, Beer-Lambert depth absorption, world-space shallow
// caustics (works at every elevation including the +40 m reservoir and gorge pools), backlit wave SSS, organic lacy foam, liquid-rippled SSR
class WaterLighting extends T.LightingModel {
  constructor(foam) { super(); this.foam = foam; }
  direct({ lightDirection, lightColor, reflectedLight, lightNode }) {
    if (lightNode?.light?.isDirectionalLight) lightDirection = normalize(cameraViewMatrix.mul(vec4(sunDir(positionWorld), 0)).xyz).toVar();
    const specR = clamp(mix(float(0.068), float(0.16), smoothstep(0.65, 2.2, aFl)), 0.055, 0.22);
    const glint = (lc, k) => reflectedLight.directSpecular.addAssign(min(lc.mul(max(dot(normalView, lightDirection), 0)).mul(BRDF_GGX({ lightDirection, f0: vec3(0.025), f90: float(1), roughness: specR })).mul(k), vec3(0.72)));
    if (!lightNode?.light?.isDirectionalLight) { lampGate(lightNode, () => glint(lightColor, 0.30)); return; }
    const p = positionWorld, e = sunE(p), inn = insideF(p), nl = dot(normalView, lightDirection);
    const lc = lightColor.mul(mix(vec3(1), mix(vec3(1, 0.52, 0.24), vec3(1), smoothstep(0.02, 0.62, e)).mul(smoothstep(-0.05, 0.05, e)), inn));
    const cl = float(1).sub(smoothstep(0.45, 0.75, vn(p.mul(0.03).add(vec3(U.uTime.mul(0.012), 0, U.uTime.mul(0.004))))).mul(0.08));
    const soft = mix(smoothstep(-0.02, 0.16, nl).mul(0.95), smoothstep(0, 1, nl).mul(1.08), 0.5);
    reflectedLight.directDiffuse.addAssign(lc.mul(soft).mul(cl).mul(vec3(1.16 * 1.08, 1.03 * 0.96, 0.84 * 0.78)));
    glint(lc, 0.40);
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
    const fw = max(max(fwidth(la), fwidth(p.z)), 1e-4).toVar();
    const st = flowS(this.foam, uvW, 1.1, 1.15).r.mul(0.58).add(flowS(this.foam, uvW, 2.7, 1.55).r.mul(0.42)).toVar();
    const calm = smoothstep(0.55, 1.15, fl).oneMinus().toVar(), rapidF = smoothstep(0.85, 2.3, fl).toVar();
    const jzF = smoothstep(3.52, 3.60, th).mul(ss(4.03, 3.96, th)).toVar();
    const lkF = smoothstep(3.08, 3.15, th).mul(ss(3.49, 3.41, th)).toVar();
    const msF = ss(0.69, 0.35, ringD(th, 2.5)).toVar();
    const sh = clamp(dot(rl.directDiffuse, vec3(0.28, 0.56, 0.16)).div(max(dk.mul(4.5), 0.3)), 0, 1).toVar();
    const wob = vn(p.mul(1.85).add(vec3(tm.mul(0.45), 0, tm.mul(0.32)))).toVar();
    const lace = smoothstep(0.26, 0.68, st.mul(0.72).add(wob.mul(0.38))).toVar();

    // --- physical boat/raft water contact: hull waterline meniscus, outward ripples, bow wave, Kelvin V-wake, stern trail & underwater hull shadow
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
          const contact = exp(sq(hullD.div(0.078)).negate()).mul(smoothstep(0.16, 0.62, st.mul(0.75).add(wob.mul(0.45))).mul(0.72).add(0.28));
          const hullRipEnv = smoothstep(-0.02, 0.06, hullD).mul(exp(max(hullD, 0).mul(-2.2)));
          const hullSlope = cos(hullD.mul(16.0).sub(tm.mul(4.2))).mul(hullRipEnv).mul(0.14);
          const radDir = normalize(right.mul(eX).add(fwd.mul(eZ)).add(vec3(1e-4)));
          wakeGradW.addAssign(radDir.mul(hullSlope));
          // 2. Crisp lacy bow wave crescent right at prow
          const bowDist = length(vec2(vS.div(hW.mul(1.08)), uA.sub(hL.mul(0.92)).div(0.54)));
          const bowFoam = exp(sq(bowDist.sub(0.28).div(0.20)).negate()).mul(smoothstep(hL.mul(0.40), hL.mul(0.94), uA)).mul(lace.mul(0.75).add(0.25)).mul(0.78);
          // 3. Kelvin V-wake arms (half-angle ~19.5 deg -> tan ≈ 0.35) + physical wave slope
          const sBack = hL.mul(0.88).sub(uA), sb = max(sBack, 0);
          const inWake = smoothstep(0.0, 1.4, sBack).mul(exp(sb.mul(-0.125)));
          const armD = av.sub(hW.mul(0.68).add(sb.mul(0.35)));
          const armEnv = exp(sq(armD.div(float(0.42).add(sb.mul(0.10)))).negate()).mul(inWake);
          const armPh = armD.mul(7.0).sub(sBack.mul(1.15)).sub(tm.mul(5.2));
          const wakeSlope = cos(armPh).mul(armEnv).mul(0.30).mul(bp.w);
          const signV = vS.greaterThanEqual(0).select(float(1), float(-1));
          wakeGradW.addAssign(right.mul(signV).sub(fwd.mul(0.35)).mul(wakeSlope));
          const armS = sin(armPh).mul(0.5).add(0.5);
          const armFoam = armEnv.mul(sq(armS)).mul(lace.mul(0.82).add(0.18)).mul(0.56).mul(bp.w);
          // 4. Turbulent frothy stern slipstream & oar vortex
          const sStern = hL.negate().mul(0.82).sub(uA), ssB = max(sStern, 0);
          const sternEnv = smoothstep(-0.25, 0.5, sStern).mul(exp(ssB.mul(-0.24))).mul(exp(sq(vS.div(float(0.34).add(ssB.mul(0.065)))).negate()));
          const sternFoam = sternEnv.mul(smoothstep(0.22, 0.66, st.mul(0.82).add(wob.mul(0.35)))).mul(0.74).mul(bp.w);
          wakeFoam.addAssign(contact.mul(0.78).add(bowFoam).add(armFoam).add(sternFoam).mul(wakeFade));
          // 5. Real-time sun-projected boat/raft shadow on the water surface & submerged riverbed
          const sunUp = max(dot(U.uSun, upW), 0.26);
          const shSurf = d.sub(U.uSun.mul(float(0.42).div(sunUp)));
          const sR = length(vec2(dot(shSurf, right).div(hW.mul(1.15)), dot(shSurf, fwd).div(hL.mul(1.02))));
          boatSh.mulAssign(mix(float(1.0), smoothstep(0.55, 1.15, sR).mul(0.52).add(0.48), wakeFade.mul(dk)));
          const rayEst = min(gap0.mul(dd.div(max(positionView.z.negate(), 0.15))), 8.0);
          const shBed = p.add(vW.mul(rayEst)).sub(bp.xyz).sub(U.uSun.mul(clamp(max(dp, 0), 0, 5.5).div(sunUp)));
          const bR = length(vec2(dot(shBed, right).div(hW.mul(1.22)), dot(shBed, fwd).div(hL.mul(1.06))));
          boatBedSh.mulAssign(mix(float(1.0), smoothstep(0.50, 1.18, bR).mul(0.62).add(0.38), wakeFade.mul(dk)));
        });
      });
    });

    const flowDir = normalize(cross(upW, vec3(0, 0, 1))).toVar();
    // --- arch dam 3-jet plunge-pool shockwaves, impact craters, aerated jade plume & jet reflections
    const splashAerate = float(0).toVar(), splashJetRefl = float(0).toVar();
    If(dd.lessThan(185.0).and(th.greaterThan(3.48)).and(th.lessThan(3.82)), () => {
      const spFade = ss(185.0, 110.0, dd);
      Loop(MAX_SPLASH, ({ i }) => {
        const sp = uSplashPos.element(i);
        const d = p.sub(sp.xyz).toVar(), d2 = dot(d, d);
        If(d2.lessThan(900.0).and(sp.w.greaterThan(0.5)), () => {
          const r = length(d).toVar(), rad = d.div(max(r, 0.05));
          const along = dot(d, flowDir), lat = dot(d, vec3(0, 0, 1));
          const crater = exp(sq(r.div(4.8)).negate()).mul(smoothstep(0.14, 0.60, st.mul(0.70).add(wob.mul(0.50))).mul(0.55).add(0.45));
          const ringEnv = smoothstep(2.2, 5.2, r).mul(exp(r.mul(-0.088)));
          const rPh = r.mul(1.85).sub(tm.mul(6.6)).add(wob.mul(1.7));
          const ringW = sin(rPh).mul(0.5).add(0.5);
          const ringFoam = ringEnv.mul(sq(sq(ringW))).mul(lace.mul(0.75).add(0.25)).mul(1.15);
          wakeGradW.addAssign(rad.mul(cos(rPh).mul(ringEnv).mul(0.54).mul(spFade)));
          const downEnv = smoothstep(-2.0, 5.5, along).mul(exp(max(along, 0).mul(-0.062))).mul(exp(sq(lat.div(float(4.8).add(max(along, 0).mul(0.20)))).negate()));
          const downFoam = downEnv.mul(smoothstep(0.32, 0.74, st.mul(0.78).add(wob.mul(0.34)))).mul(0.58);
          wakeFoam.addAssign(crater.mul(1.15).add(ringFoam).add(downFoam).mul(spFade));
          splashAerate.addAssign(exp(sq(r.div(9.5)).negate()).mul(0.72).add(downEnv.mul(0.54)).mul(spFade));
          const jetStr = smoothstep(-0.5, 3.5, along).mul(exp(max(along, 0).mul(-0.075))).mul(exp(sq(lat.div(float(2.2).add(max(along, 0).mul(0.08)))).negate()));
          splashJetRefl.addAssign(jetStr.mul(spFade));
        });
      });
    });

    // --- velocity-driven directional obstacle collision: upstream hydraulic pile-up + downstream Karman wake tail
    If(dd.lessThan(68.0).and(fl.greaterThan(0.34)).and(dp.greaterThan(0.16)).and(lkF.lessThan(0.5)), () => {
      const colFade = ss(68.0, 36.0, dd).mul(smoothstep(0.16, 0.48, dp)).mul(lkF.oneMinus());
      const flowK = smoothstep(0.34, 1.15, fl).mul(msF.oneMinus().mul(0.75).add(0.25));
      const fV = cameraViewMatrix.mul(vec4(flowDir, 0)).xyz;
      const probeObs = len => {
        const pv = positionView.add(fV.mul(len)), hc = cameraProjectionMatrix.mul(vec4(pv, 1));
        const uq = toUV(hc.xy.div(max(hc.w, 0.1)));
        const ok = step(0.01, uq.x).mul(step(uq.x, 0.99)).mul(step(0.01, uq.y)).mul(step(uq.y, 0.99)).mul(step(0.25, pv.z.negate()));
        return smoothstep(0.16, -0.04, zAt(clamp(uq, vec2(0.005), vec2(0.995))).add(pv.z)).mul(ok);
      };
      const hitDn = probeObs(float(0.48).add(rapidF.mul(0.38)));
      const hitUp = probeObs(float(-1.10).sub(rapidF.mul(1.05)));
      const pileUp = hitDn.mul(sq(flowK)).mul(smoothstep(0.14, 0.66, lace)).mul(1.05);
      const leeWake = hitUp.mul(flowK).mul(smoothstep(0.18, 0.70, lace)).mul(0.95);
      wakeFoam.addAssign(pileUp.add(leeWake).mul(colFade));
      wakeGradW.subAssign(flowDir.mul(hitDn.mul(sq(flowK)).mul(cos(tm.mul(7.2).add(wob.mul(4.5))).mul(0.45).add(0.55)).mul(0.40).mul(colFade)));
      wakeGradW.addAssign(vec3(0, 0, 1).mul(hitUp.mul(flowK).mul(sin(la.mul(3.4).sub(tm.mul(7.8)).add(wob.mul(3.0)))).mul(0.26).mul(colFade)));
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

    // --- projected world-space dual-layer shallow caustics on the refracted bed/piers/hulls
    const vertD = min(optD, max(dp, 0.04).mul(1.45));
    const caustEnv = smoothstep(0.02, 0.22, vertD).mul(exp(vertD.mul(-0.48))).mul(ss(82, 24, dd)).mul(sh).mul(boatBedSh).mul(dk).mul(inn).toVar();
    const bedLit = bedCol.toVar();
    If(caustEnv.greaterThan(0.01), () => {
      const rayD = min(optD.mul(dd.div(max(positionView.z.negate(), 0.15))), 14.0);
      const pBed = p.add(vW.mul(rayD)).toVar();
      const sBed = atan(pBed.x, pBed.y.negate()).mul(R).toVar(), hBed = float(R).sub(length(pBed.xy)).toVar();
      const flSp = fl.mul(0.28).add(0.18).toVar();
      const c1 = vn(vec3(sBed.mul(0.76).sub(tm.mul(flSp)), pBed.z.mul(0.76).add(tm.mul(0.15)), hBed.mul(0.36).add(tm.mul(0.22))));
      const c2 = vn(vec3(sBed.mul(1.24).add(pBed.z.mul(0.45)).sub(tm.mul(flSp.mul(1.25))), pBed.z.mul(1.24).sub(sBed.mul(0.45)).sub(tm.mul(0.22)), hBed.mul(0.46).sub(tm.mul(0.17))));
      const r1 = abs(c1.sub(0.5)).mul(2.0), r2 = abs(c2.sub(0.5)).mul(2.0);
      const net = pow(float(1.0).sub(min(r1, r2)), 5.2).mul(0.92).add(pow(float(1.0).sub(r1.mul(0.5).add(r2.mul(0.5))), 4.5).mul(0.42));
      const cBoost = mix(mix(float(1.05), float(1.5), jzF), float(0.68), msF);
      const cStr = net.mul(caustEnv).mul(cBoost).toVar();
      bedLit.assign(bedCol.mul(float(1.0).add(cStr.mul(1.22))).add(vec3(0.13, 0.26, 0.24).mul(cStr).mul(0.56)));
    });

    // --- continuous Beer-Lambert absorption + biome volume scattering + backlit wave SSS
    const sigma = vec3(1.06, 0.33, 0.35).toVar();
    sigma.assign(mix(sigma, vec3(1.36, 0.21, 0.18), jzF));
    sigma.assign(mix(sigma, vec3(0.98, 0.31, 0.27), lkF));
    sigma.assign(mix(sigma, vec3(1.06, 0.43, 0.60), msF));
    sigma.addAssign(vec3(0.55, 0.46, 0.44).mul(rapidF));
    const trans = exp(optD.mul(sigma).negate()).toVar();

    const shalC = vec3(0.09, 0.36, 0.34).toVar(), deepC = vec3(0.032, 0.165, 0.21).toVar();
    shalC.assign(mix(shalC, vec3(0.06, 0.48, 0.50), jzF)); deepC.assign(mix(deepC, vec3(0.020, 0.23, 0.34), jzF));
    shalC.assign(mix(shalC, vec3(0.075, 0.36, 0.36), lkF)); deepC.assign(mix(deepC, vec3(0.016, 0.118, 0.192), lkF));
    shalC.assign(mix(shalC, vec3(0.11, 0.27, 0.19), msF)); deepC.assign(mix(deepC, vec3(0.035, 0.125, 0.115), msF));
    const dBlend = smoothstep(0.35, 5.2, max(dp, optD.mul(0.55)));
    const volBase = mix(shalC, deepC, dBlend).toVar();
    volBase.assign(mix(volBase, vec3(0.38, 0.62, 0.65), rapidF.mul(0.52)));
    const sunWarm = mix(vec3(1, 0.68, 0.45), vec3(1.02, 1.0, 0.96), smoothstep(0.04, 0.45, e));
    const bodyLit = volBase.mul(mix(vec3(0.45, 0.55, 0.65), sunWarm.mul(1.05), sh)).mul(mix(0.10, 1.0, dk));

    const sk = vn(vec3(uvW.x.mul(0.85).sub(tm.mul(0.11)), uvW.y.mul(5.2), 3)).mul(0.65).add(vn(vec3(uvW.x.mul(2.1).sub(tm.mul(0.18)), uvW.y.mul(10.5), 9)).mul(0.35));
    const underCol = bedLit.mul(trans).add(bodyLit.mul(vec3(1.0).sub(trans))).toVar();
    underCol.addAssign(volBase.mul(smoothstep(0.58, 0.78, sk).mul(calm).mul(0.13).mul(dk)));

    const backDot = pow(clamp(dot(vW, normalize(U.uSun.add(upW.mul(0.32)))), 0, 1), 3.0);
    const waveSlope = clamp(length(nOff).mul(2.1), 0, 1);
    const sssMask = smoothstep(0.06, 0.45, optD).mul(ss(7.0, 1.4, dp).mul(0.75).add(0.25)).mul(sh).mul(dk).mul(inn);
    const sssCol = mix(mix(vec3(0.05, 0.38, 0.34), vec3(0.06, 0.50, 0.54), jzF), vec3(0.10, 0.30, 0.18), msF);
    underCol.addAssign(sssCol.mul(backDot.mul(0.46).add(waveSlope.mul(0.28)).add(rapidF.mul(0.32))).mul(sssMask));
    const aerateK = clamp(splashAerate, 0.0, 0.85);
    const aerateCol = vec3(0.08, 0.44, 0.50).mul(mix(vec3(0.42, 0.54, 0.62), sunWarm.mul(1.04), sh)).mul(mix(0.10, 1.0, dk));
    underCol.assign(mix(underCol, aerateCol, aerateK.mul(0.62)));

    // --- organic contact meniscus, lacy shoreline lap, rapids whitewater, and boat wake foam
    const objMask = step(0.12, dp).mul(step(gap0.mul(1.5).add(0.08), dp)).mul(step(0.002, gap0));
    const contactW = mix(float(0.18), float(0.45), calm.oneMinus());
    const contactCore = ss(0.068, 0.004, gap0).mul(mix(lace, float(1.0), 0.72));
    const contactRim = ss(contactW, 0.018, gap0).mul(lace).mul(0.85);
    const contactLine = max(contactCore, contactRim).mul(objMask);
    const lapPh = fract(tm.mul(0.32).add(wob.mul(0.65))).mul(0.34).add(0.14);
    const lapRing = exp(pow(gap0.sub(lapPh).div(0.044), 2).negate()).mul(lace).mul(mix(0.46, 0.80, calm.oneMinus())).mul(objMask);
    const shoreBand = smoothstep(0.006, 0.045, optD).mul(ss(mix(0.24, 0.44, calm.oneMinus()), 0.03, optD));
    const shorePulse = sin(optD.mul(22.0).sub(tm.mul(1.8)).add(wob.mul(4.5))).mul(0.5).add(0.5);
    const shoreFoam = shoreBand.mul(lace).mul(mix(0.30, 0.60, shorePulse)).mul(mix(0.52, 0.90, calm.oneMinus()));
    const rapidFoam = smoothstep(0.78, 2.15, fl).mul(smoothstep(0.42, 0.66, st)).add(smoothstep(1.35, 2.55, fl).mul(smoothstep(0.26, 0.48, st.add(sin(uvW.x.mul(8.5).add(tm.mul(5.5))).mul(0.08)))));
    const foamA = clamp(contactLine.mul(0.92).add(lapRing.mul(0.58)).add(shoreFoam).add(rapidFoam).add(wakeFoam), 0, 0.96).mul(step(-0.02, dp)).toVar();
    const foamCol = mix(vec3(0.66, 0.76, 0.80), vec3(0.95, 0.98, 0.97), sh.mul(0.75).add(0.25)).mul(mix(0.10, 1.0, dk));

    // --- liquid-rippled SSR mirror + crisp sky fallback + physical Fresnel
    const rw = normalize(vec4(reflect(V.negate(), N), 0).mul(cameraViewMatrix).xyz).toVar(), hh = max(dot(rw, upW), 0);
    const skyRefl = mix(vec3(0.012, 0.02, 0.04), mix(vec3(0.52, 0.68, 0.88), vec3(0.14, 0.30, 0.64), smoothstep(0, 0.55, hh)), dk).add(vec3(1.0, 0.82, 0.56).mul(pow(max(dot(rw, U.uSun), 0), 28).mul(0.075)).mul(smoothstep(0, 0.1, e))).toVar();
    const pRc = skyRefl.toVar(), pHit = float(0).toVar();
    if (SSR) {
      If(dot(vW, upW).lessThan(-0.01), () => {
        const near = smoothstep(1.2, 5.5, dd).toVar(), lv = max(0, log2(fw.mul(8 / 0.22))).toVar(), l0 = floor(lv).toVar(), lf = lv.sub(l0).toVar(), kk0 = float(1).div(exp2(l0).mul(0.22)).toVar(), kk1 = kk0.mul(0.5).toVar();
        const wn = smoothstep(0.28, 0.75, vn(vec3(la.mul(0.035), p.z.mul(0.035), tm.mul(0.05))).mul(0.7).add(vn(p.mul(0.11).add(7)).mul(0.3))).toVar();
        const wq = vec2(la.mul(0.93).add(p.z.mul(0.37)), p.z.mul(0.93).sub(la.mul(0.37))).toVar(), n0 = vec3(wq.mul(kk0), tm.mul(0.55)).toVar(), n1 = vec3(wq.mul(kk1).add(17.3), tm.mul(0.4)).toVar();
        const rip = o => vn(n0.add(o)).sub(0.5).mul(lf.oneMinus()).add(vn(n1.add(o)).sub(0.5).mul(lf)).mul(2).mul(wn).mul(near);
        const rd = reflect(vW, upW).toVar(), h = ssrMarch(p.add(upW.mul(0.03)).toVar(), rd, 0.5), hw = p.add(rd.mul(h.t)).toVar(), dh = length(p.xy).sub(length(hw.xy)).toVar();
        h.al.mulAssign(ss(0.62, 0.38, dot(rd, upW)).mul(ss(210, 130, h.hz)).mul(ss(45, 28, dh)).mul(smoothstep(-0.05, 0.5, dh)).mul(ss(HW, HW - 3, abs(hw.z))));
        If(h.al.greaterThan(0.001), () => {
          const px = vec2(1).div(screenSize);
          const ripAmp = smoothstep(0.08, 0.9, optD).mul(smoothstep(1.5, 7.0, dd).mul(0.65).add(0.35));
          const u0 = h.q.add(px.mul(vec2(nOff.x.mul(14.0).add(rip(0).mul(1.6)), nOff.y.mul(-6.0).add(rip(41.7).mul(-0.8))).mul(ripAmp))).toVar();
          const c = vec3(0).toVar(), wt = float(0).toVar();
          for (let i = 0; i < 5; i++) { const u = clamp(u0.add(vec2(0, px.y.mul((i - 2) * 0.65))), 0.001, 0.999).toVar(), w = exp(abs(zAt(u).sub(h.hz)).negate().div(h.hz.mul(0.08).add(1))).mul(i == 2 ? 1.5 : 1).toVar(); c.addAssign(scn.sample(u).level(0).rgb.mul(w)); wt.addAssign(w); }
          const ssrCol = min(c.div(max(wt, 1e-3)), vec3(3.0)).mul(rip(83.1).mul(0.14).add(1));
          pRc.assign(mix(skyRefl, ssrCol.mul(vec3(0.93, 0.94, 0.91)), h.al));
          pHit.assign(h.al);
        });
      });
    }

    const fres = pow(nv.oneMinus(), 3.6).mul(0.84).add(0.045).toVar();
    pRc.addAssign(vec3(0.62, 0.76, 0.80).mul(clamp(splashJetRefl, 0.0, 1.0)).mul(mix(0.35, 0.90, sh)).mul(mix(0.10, 1.0, dk)).mul(smoothstep(0.15, 0.85, st).mul(0.55).add(0.45)));
    const reflW = clamp(fres.mul(mix(float(0.72), float(1.36), pHit)), 0, 0.90).mul(smoothstep(0.03, 0.32, dp)).mul(foamA.oneMinus()).mul(rapidF.mul(0.55).oneMinus()).toVar();
    const surfCol = mix(underCol, pRc, reflW).toVar();
    surfCol.assign(mix(surfCol, foamCol, foamA));
    const isBelow = step(0.0, dot(vW, upW));
    const uwUp = mix(vec3(0.025, 0.14, 0.16).mul(mix(0.1, 1, dk)), skyRefl.mul(0.85), smoothstep(0.45, 0.82, nv));
    rl.indirectDiffuse.assign(mix(surfCol, uwUp, isBelow));
    rl.directDiffuse.assign(vec3(0));
    rl.directSpecular.mulAssign(foamA.oneMinus().mul(isBelow.oneMinus()).mul(mix(0.2, 1.0, dk)));
    const env = min(radiance, vec3(1.5)).mul(EnvironmentBRDF({ dotNV: nv, specularColor: vec3(0.03), specularF90: float(1), roughness })).mul(mix(0.15, 1.0, dk)).mul(0.18).mul(foamA.oneMinus()).mul(pHit.oneMinus());
    rl.indirectSpecular.assign(env.mul(isBelow.oneMinus()));
    const edgeA = smoothstep(0.0, 0.05, gap0).mul(smoothstep(-0.02, 0.03, dp));
    const outA = max(edgeA, foamA.mul(smoothstep(0.0, 0.012, gap0)));
    diffuseColor.a.assign(mix(outA, float(1.0), isBelow).mul(step(0.002, outA.add(isBelow))));
  }
}
export const waterTSL = (tex, foam) => ({ position: () => waterPos(), setup(n) {
  n.vertexColors = false; n.setupLightingModel = () => new WaterLighting(foam);
  const uvW = uv(), dd = length(positionWorld.sub(cameraPosition));
  const nBroad = flowS(tex.water1_n, uvW, 0.36, 0.78);
  const nFine = flowS(tex.water2_n, uvW, 1.32, 1.25);
  const nMix = mix(nBroad, nFine, mix(float(0.38), float(0.06), smoothstep(18, 95, dd)));
  const shoreCalm = smoothstep(0.0, 0.25, aDp).mul(0.55).add(0.45);
  const nAmp = mix(float(0.48), float(0.88), smoothstep(0.65, 2.2, aFl)).mul(shoreCalm).mul(mix(float(1.0), float(0.55), smoothstep(45, 160, dd)));
  n.normalNode = normalMap(nMix, vec2(nAmp));
} });
