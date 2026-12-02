// The land and the water as node materials
import * as T from 'three';
import { Fn, If, Loop, Break, Discard, pass, float, vec2, vec3, vec4, mix, smoothstep, step, clamp, dot, normalize, max, min, abs, pow, sin, atan, fract, floor, length, reflect, mod, log2, exp, exp2, fwidth, positionWorld, positionLocal, positionView, positionViewDirection, normalGeometry, normalView, normalMap, uv, varying, attribute, vertexColor, diffuseColor, roughness, texture, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, cameraNear, cameraFar, screenUV, screenSize, perspectiveDepthToViewZ, BRDF_GGX, EnvironmentBRDF } from 'three/tsl';
import { U, R, HW, WATER, TAU, PI, LOW } from './common.js';
import { sunE, insideF, dayF, lampGate } from './tsl.js';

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
  const rr = length(p.xy).toVar(), hg = float(R).sub(rr).toVar(), th = atan(p.x, p.y.negate()).toVar(), sA = th.mul(R).toVar();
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
  const rockF = max(smoothstep(lo, lo.add(0.06), up).oneMinus(), bam.mul(smoothstep(5, 7, hg)).mul(smoothstep(0.93, 0.965, up).oneMinus())).mul(gR); // (the karst's flanks under their boulders a dark cleft-stone, so no lit hill skin shows between them)
  const rkT = mix(mix(vec3(0.2, 0.188, 0.17), vec3(0.15, 0.132, 0.1), bam), vec3(0.11, 0.12, 0.14), alp).mul(0.99); // slate in the snowy range, warm grey elsewhere; linear values, so they read as mid-dark rock after the light
  out.assign(mix(out, rkT.div(vcN), rockF));
  If(alp.greaterThan(0), () => { // snow lies on every face it can hold on above the snow line, and caps the summits
    const hs = vn(p.mul(0.12).add(7)).toVar();
    const line = mix(float(1e3), hs.sub(0.5).mul(6).add(21).add(vn(p.mul(0.03)).mul(6)).add(vn(p.mul(0.21).add(13)).sub(0.5).mul(5)), alp).toVar(); // (a ragged edge: no smooth cream contour)
    const snow = smoothstep(line.sub(0.8), line.add(0.8), hg).mul(smoothstep(0.3, 0.38, up.add(step(line.add(14), hg).mul(0.25)))).mul(gR);
    out.assign(mix(out, vec3(0.7, 0.74, 0.8).mul(hs.mul(0.06).add(0.94)).div(vcN), snow)); }); // (snow a soft blue-white, below paper white: it no longer glares as a flat sheet from across the drum)
  out.mulAssign(smoothstep(0.18, 0.45, spl.x).mul(smoothstep(0.62, 0.92, spl.x).oneMinus()).mul(-0.3).add(1)); // the path's edge: a band of darker, damp, trodden earth where it meets the grass
  out.assign(mix(out, vec3(0.42, 0.44, 0.47), smoothstep(1.5, 1.85, vc.y))); // (the snow painted into the vertex colours)
  const uw = ss(WATER + 0.05, WATER - 0.5, hg).toVar(); // the light's net on the bed of the water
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
let scn = null, dep = null; // (the land's finished pass: its resolved colour and depth, read by the water)
// the water in a pass of its own over the finished scene pass, reading that pass's colour and
// depth, so the scene's multisampled pass is never broken off for copies. Give it the scene pass before the first render and
// once every light is in the scene
const WLAYER = 1;
export function waterOver(water, scene, cam, scenePass) {
  scn = scenePass.getTextureNode('output'); dep = scenePass.getTextureNode('depth'); water.layers.set(WLAYER); scene.traverse(o => { if (o.isLight) o.layers.enable(WLAYER); });
  const wp = pass(scene, cam, { depthBuffer: false, samples: 0 }), l = new T.Layers(); l.set(WLAYER); wp.setLayers(l);
  const ub = wp.updateBefore.bind(wp); wp.updateBefore = f => { f.updateBeforeNode(scenePass); const r = f.renderer, a = r.getClearAlpha(); r.setClearAlpha(0); const q = ub(f); r.setClearAlpha(a); return q; }; // (the scene first: drawn from inside the water's pass it would inherit that pass's layer; and onto nothing: the post chain clears to solid black)
  return { pass: wp, tex: wp.getTextureNode('output') }; // (drawn onto nothing, so its colour is already multiplied by its alpha: lay it over with scene * (1 - tex.a) + tex.rgb)
}
const linZ = d => perspectiveDepthToViewZ(d, cameraNear, cameraFar).negate(), zAt = q => linZ(dep.sample(q).r), toUV = q => q.mul(vec2(0.5, -0.5)).add(0.5);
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
// the water's light. In the painted look it has none of its own but a little shade: its colour is paint by depth, with the mirrored bank
// laid over it and a breath of sky at a glancing view. direct() gathers the sun (for the shade, and for the glint), indirect() does the rest
class WaterLighting extends T.LightingModel {
  constructor(foam) { super(); this.foam = foam; }
  direct({ lightDirection, lightColor, reflectedLight, lightNode }) {
    const glint = lc => reflectedLight.directSpecular.addAssign(lc.mul(max(dot(normalView, lightDirection), 0)).mul(BRDF_GGX({ lightDirection, f0: vec3(0.04), f90: float(1), roughness })).mul(0.15));
    if (!lightNode?.light?.isDirectionalLight) { lampGate(lightNode, () => glint(lightColor)); return; } // (the lamps only glint: they take no dusk tint, and the sun's shade is the sun's alone)
    const p = positionWorld, e = sunE(p), inn = insideF(p), nl = dot(normalView, lightDirection);
    const lc = lightColor.mul(mix(vec3(1), mix(vec3(1, 0.52, 0.24), vec3(1), smoothstep(0.02, 0.62, e)).mul(smoothstep(-0.05, 0.05, e)), inn));
    const cl = float(1).sub(smoothstep(0.45, 0.75, vn(p.mul(0.03).add(vec3(U.uTime.mul(0.012), 0, U.uTime.mul(0.004))))).mul(0.08));
    const soft = mix(smoothstep(-0.02, 0.16, nl).mul(0.95), smoothstep(0, 1, nl).mul(1.08), 0.5);
    reflectedLight.directDiffuse.addAssign(lc.mul(soft).mul(cl).mul(vec3(1.16 * 1.08, 1.03 * 0.96, 0.84 * 0.78))); // (irradiance only: multiplied by the colour in indirect())
    glint(lc);
  }
  indirect({ context }) {
    Discard(zAt(screenUV).add(positionView.z).lessThan(-0.001)); // (no depth buffer of its own in that pass)
    const { reflectedLight: rl, radiance } = context, tm = U.uTime, p = positionWorld.toVar(), e = sunE(p).toVar(), dk = mix(float(1), smoothstep(-0.08, 0.3, e), insideF(p)).toVar();
    const dp = aDp.toVar(), fl = aFl.toVar(), uvW = uv(), N = normalView, V = positionViewDirection, vc = attribute('color', 'vec4').rgb;
    const nv = max(dot(N, V), 0).toVar(), upW = vec3(normalize(p.xy.negate()), 0).toVar(), la = atan(p.x, p.y.negate()).mul(260).toVar();
    const vW = p.sub(cameraPosition).toVar(), dd = length(vW).toVar(); vW.divAssign(max(dd, 1e-4));
    // (screen derivatives and mip-mapped reads first, outside every branch)
    const fw = max(max(fwidth(la), fwidth(p.z)), 1e-4).toVar(), st = flowS(this.foam, uvW, 1.1, 1.2).r.mul(0.6).add(flowS(this.foam, uvW, 2.9, 1.6).r.mul(0.4)).toVar();
    // --- paint by depth: depth reads as colour in painted bands: a pale shelf where the bed shows, then teal, blue, and a deep navy over
    // the drowned valley floor; each band edge is ragged, and the deepest band only exists where the water really is deep (the
    // reservoir), so depth is legible from the bank
    const rg = vn(p.mul(0.7).add(tm.mul(0.05))).sub(0.5).mul(0.5).add(vn(p.mul(2.3)).sub(0.5).mul(0.15)).toVar(), d = dp.add(rg.mul(dp.mul(0.5).add(0.3))).toVar();
    const wc = mix(vec3(0.26, 0.46, 0.44), vec3(0.1, 0.31, 0.36), smoothstep(0.4, 0.47, d)).toVar(); wc.assign(mix(wc, vec3(0.05, 0.19, 0.28), smoothstep(1.4, 1.52, d)));
    wc.assign(mix(wc, vec3(0.035, 0.15, 0.32), smoothstep(3.4, 3.6, d.add(rg.mul(2))))); wc.assign(mix(wc, vec3(0.018, 0.075, 0.19), smoothstep(6.8, 7.1, d.add(rg.mul(3))))); wc.assign(mix(wc, vec3(0.5, 0.74, 0.8), smoothstep(1.1, 2.4, fl).mul(0.35)));
    const wc0 = wc.toVar(), a0 = mix(0.42, 0.97, smoothstep(0.15, 3.2, d)).toVar(), calm = smoothstep(0.55, 1.1, fl).oneMinus().toVar();
    const ring = step(dp.add(rg.mul(0.2)), 0.07).mul(calm.oneMinus()).add(step(abs(fract(dp.mul(2.4).sub(tm.mul(0.1)).add(rg.mul(0.8))).sub(0.5)), 0.06).mul(step(dp, 0.55)).mul(step(0.6, vn(p.mul(0.5).add(vec3(0, tm.mul(0.2), 0))))).mul(calm.mul(-0.7).add(1))).toVar();
    // calm reaches: long pale streaks drawn out along the current, drifting downstream, instead of speckle
    const sk = vn(vec3(uvW.x.mul(0.9).sub(tm.mul(0.12)), uvW.y.mul(5.5), 3)).mul(0.7).add(vn(vec3(uvW.x.mul(2.3).sub(tm.mul(0.2)), uvW.y.mul(11), 9)).mul(0.3));
    wc.assign(mix(wc, wc.mul(1.18).add(0.03), smoothstep(0.6, 0.7, sk).mul(calm).mul(0.8)));
    if (SSR) { // where anything stands in the water (piers, hulls, rocks, walls) the water piles up white against it, with a ripple ring pulsing out
      const gap = zAt(screenUV).add(positionView.z).toVar(), wob = vn(p.mul(1.7).add(vec3(tm.mul(0.6), 0, tm.mul(0.4)))).toVar();
      ring.addAssign(step(gap.add(rg.mul(0.3)), mix(wob.mul(0.18).add(0.32), wob.mul(0.04).add(0.05), calm)).add(calm.mul(-0.8).add(1).mul(0.7).mul(step(abs(gap.sub(fract(tm.mul(0.35).add(wob)).mul(0.35).add(0.75))), 0.07)).mul(step(0.5, vn(p.mul(3).add(tm))))).mul(step(0.1, dp)).mul(step(gap.mul(2).add(0.15), dp)).mul(step(0, gap))); } /* (gap < 0: the rim of something nearer, of which this pixel holds a sample or two: no white fringe along a blade of grass) */ // (still water only laps a thin line round what stands in it: a wide white collar is for the rapids; only round things standing in the water: the sloping bed itself is never nearer than its own depth)
    const str = smoothstep(0.74, 0.77, st).mul(mix(0.15, 0.55, smoothstep(0.3, 1, fl))).mul(calm.oneMinus()).add(smoothstep(0.7, 2.2, fl).mul(smoothstep(0.5, 0.56, st))).add(smoothstep(1.3, 2.6, fl).mul(smoothstep(0.3, 0.42, st.add(sin(uvW.x.mul(9).add(tm.mul(6))).mul(0.1)))));
    const foam = clamp(ring.add(str), 0, 1).mul(step(-0.02, dp)).toVar(), gWp = mix(wc, vec3(0.86, 0.92, 0.9), foam.mul(0.92)).toVar(), al = max(a0, foam.mul(0.95)).toVar();
    // --- the mirror
    const pRc = vec3(0).toVar(), pRefl = float(0).toVar();
    if (SSR) {
      // the bank is mirrored by marching the reflected ray through the frame, about the water's own (curved) normal, so it lines up wherever
      // the water is. The ripples are smooth noise laid on the water itself (arc length round the ring, distance along the axis), never
      // anything tied to the camera; its scale is picked per pixel from a ladder of octaves so a ripple spans some 8 px across its narrowest
      // screen extent; seen at a glance the noise is squashed along the line of sight, so it tears the mirrored bank into short, uneven
      // horizontal strokes, and up close it is a gentle wobble
      If(dot(vW, upW).lessThan(-0.01), () => {
        const near = smoothstep(1.5, 6, dd).toVar(), lv = max(0, log2(fw.mul(8 / 0.22))).toVar(), l0 = floor(lv).toVar(), lf = lv.sub(l0).toVar(), kk0 = float(1).div(exp2(l0).mul(0.22)).toVar(), kk1 = kk0.mul(0.5).toVar();
        const wn = smoothstep(0.3, 0.75, vn(vec3(la.mul(0.035), p.z.mul(0.035), tm.mul(0.05))).mul(0.7).add(vn(p.mul(0.11).add(7)).mul(0.3))).toVar(); // calm patches and rippled ones, as wind catches the surface
        const wq = vec2(la.mul(0.93).add(p.z.mul(0.37)), p.z.mul(0.93).sub(la.mul(0.37))).toVar(), n0 = vec3(wq.mul(kk0), tm.mul(0.55)).toVar(), n1 = vec3(wq.mul(kk1).add(17.3), tm.mul(0.4)).toVar(); // (a little off the ring's axes)
        const rip = o => vn(n0.add(o)).sub(0.5).mul(lf.oneMinus()).add(vn(n1.add(o)).sub(0.5).mul(lf)).mul(2).mul(wn).mul(near), haze = vec3(0.12, 0.19, 0.19).mul(mix(0.1, 1, dk)).toVar();
        const rd = reflect(vW, upW).toVar(), h = ssrMarch(p.add(upW.mul(0.03)).toVar(), rd, 0.5), hw = p.add(rd.mul(h.t)).toVar(), dh = length(p.xy).sub(length(hw.xy)).toVar();
        // steep rays, far hits, anything high above the water or on the glass end walls would bring in the land overhead and the dome; heights on
        // the drum are measured from its axis (on the tangent plane the floor curving up some d^2/2R ahead read a river bed below the
        // water as well above it), and a ray that would meet the scene below the water's surface (the bed of the river beyond an arch,
        // which the depth holds as the water is drawn after it) sees the water there, not the bed: no grey disc in the arch's reflection
        h.al.mulAssign(ss(0.62, 0.38, dot(rd, upW)).mul(ss(210, 130, h.hz)).mul(ss(45, 28, dh)).mul(smoothstep(-0.05, 0.5, dh)).mul(ss(HW, HW - 3, abs(hw.z))));
        If(h.al.greaterThan(0.001), () => {
          const px = vec2(1).div(screenSize), u0 = h.q.add(px.mul(vec2(rip(0).mul(0.7), rip(41.7).mul(-0.5)))).toVar(), c = vec3(0).toVar(), wt = float(0).toVar(); // (only the faintest shiver: a wider one tore the edges of the mirrored banks into combs; a nearly still mirror, as the water of The Witness)
          // a short vertical soften (2.4 px) that only takes texels at about the depth of the hit, so nothing nearer is dragged into it
          for (let i = 0; i < 5; i++) { const u = clamp(u0.add(vec2(0, px.y.mul((i - 2) * 0.6))), 0.001, 0.999).toVar(), w = exp(abs(zAt(u).sub(h.hz)).negate().div(h.hz.mul(0.08).add(1))).mul(i == 2 ? 1.5 : 1).toVar(); c.addAssign(scn.sample(u).level(0).rgb.mul(w)); wt.addAssign(w); }
          pRc.assign(mix(haze, min(c.div(max(wt, 1e-3)), vec3(3)), h.al)); pRefl.assign(mix(near.mul(0.45), smoothstep(0, 2, dd), h.al)); // (where a hit fades out it fades into the haze below, never through bare water: no hard ring round a far reflection)
        }).Else(() => { pRc.assign(haze); pRefl.assign(near.mul(0.45)); }); // nothing in the frame: the haze of the far land
        pRc.mulAssign(rip(83.1).mul(0.16).add(1)); // the tilt of the ripple: its eye-facing faces a little lighter, the far ones darker
      });
    }
    // --- composed
    const fr = pow(nv.oneMinus(), 5).mul(0.975).add(0.025).toVar(); if (SSR) fr.assign(clamp(fr.mul(1.7).add(0.1), 0, 1)); fr.mulAssign(0.4);
    const rw = normalize(vec4(reflect(V.negate(), N), 0).mul(cameraViewMatrix).xyz).toVar(), hh = max(dot(rw, upW), 0); // (row vector: the inverse of the view's rotation)
    const sky = mix(vec3(0.012, 0.018, 0.035), mix(vec3(0.5, 0.64, 0.84), vec3(0.14, 0.28, 0.6), smoothstep(0, 0.55, hh)), dk).add(vec3(1, 0.8, 0.55).mul(pow(max(dot(rw, U.uSun), 0), 24).mul(0.0525)).mul(smoothstep(0, 0.1, e))); // (no pinpoint sun glints to sparkle)
    // the shade: how much of the sun falls here, as the lit (vertex-coloured) water had it against its paint
    const sh = clamp(dot(rl.directDiffuse.mul(mix(wc0, vec3(0.8, 0.86, 0.86), foam.mul(0.9))).mul(vc), vec3(4 / Math.PI)).div(max(dot(gWp, vec3(1)), 0.05)), 0, 1).toVar();
    // the mirrored scene covers most of a calm surface (more at a glancing view), a little darker and greener than the bank itself; the
    // shallow rim, where the bed shows through, and the foam keep their own colour; looking straight down, mostly the water's own colour
    const rA = pRefl.mul(pow(nv.oneMinus(), 2.5).mul(0.78).add(0.14)).mul(foam.oneMinus()).mul(smoothstep(0, 0.12, dp)).toVar();
    rl.indirectDiffuse.assign(mix(gWp.mul(mix(0.1, 1, dk)).mul(mix(0.62, 1, sh)), pRc.mul(vec3(0.86, 0.85, 0.8)), rA)); rl.directDiffuse.assign(vec3(0));
    al.assign(max(al, rA.mul(0.95))); fr.mulAssign(rA.oneMinus());
    const env = min(radiance, vec3(1.5)).mul(EnvironmentBRDF({ dotNV: nv, specularColor: vec3(0.04), specularF90: float(1), roughness })).mul(mix(0.2, 1, dk)).mul(0.2); // (its brightest spots held down: the sun's own disc in the captured sky sparkled on night water)
    rl.indirectSpecular.assign(sky.mul(fr).mul(0.8).add(env));
    diffuseColor.a.assign(mix(al, 1, fr.mul(0.95)).mul(step(0.004, al)));
  }
}
export const waterTSL = (tex, foam) => ({ position: () => waterPos(), setup(n) {
  // (the vertex colours are read by hand: they only weigh the shade)
  n.vertexColors = false; n.setupLightingModel = () => new WaterLighting(foam);
  const uvW = uv(); n.normalNode = normalMap(mix(flowS(tex.water1_n, uvW, 0.55, 1).mul(0.5).add(flowS(tex.water2_n, uvW, 1.7, 1.35).mul(0.5)), vec4(0.5, 0.5, 1, 1), 0.65), vec2(0.55));
} });
