// Foliage in TSL: what trees.js and veg.js share on top of tsl.js: the card's alpha, its normals, the clump card's ball and shadow lookup,
// the grass' sway in its own frame, birch marks. Nodes are made inside functions (common.js and tsl.js
// import each other: U is not there yet at load)
import { Fn, sin, abs, mod, fract, texture, varyingProperty, float, vec2, vec3, vec4, mix, smoothstep, clamp, max, pow, atan, dot, length, distance, normalize, log2, sqrt, select, uv, attribute, varying, positionGeometry, normalViewGeometry, cameraPosition, modelWorldMatrix, modelViewMatrix, diffuseColor, vertexColor, materialOpacity, materialReference } from 'three/tsl';
import { U, R, LOW } from './common.js';
import { POOL } from './terrain.js';
import { sunDir, vWp, vn, edgeFade, IM, instM, instOrigin, localSway } from './tsl.js';

// ---- leaf cards -------------------------------------------------------------------------------------------------------------------
// the mip chain averages thin leaves into faint alpha: lift it with the mip level (of a 512 px map), so foliage far off fills in rather than thinning to specks
const alphaLift = () => { const s = vec2(512, 512), dx = uv().dFdx().mul(s), dy = uv().dFdy().mul(s); return max(0, log2(max(max(dot(dx, dx), dot(dy, dy)), 1e-8)).mul(0.5)).mul(0.35).add(1); };
// a card's opacity on top of its map's alpha: lifted, faded edge-on
const cardOpacity = () => materialOpacity.mul(alphaLift()).mul(edgeFade);
// both faces keep the vertex normal, not flipped on the back: it is the crown's, not the card's
const unflipped = () => normalViewGeometry;

// (the clump's centre and radius; merged geometry has lost them: (0, 0, 0, 1) then)
const cenA = b => b.hasGeometryAttribute('cen') ? attribute('cen', 'vec4') : vec4(0, 0, 0, 1);
// ---- the clump card (clumpCardMat) ------------------------------------------------------------------------------------------------
// offset of this pixel from its clump's centre, in view space and in clump radii (linear across a card: the vertex stage's is exact)
const clumpOffset = () => varying(Fn((_, b) => {
  const I = instM(b), cen = cenA(b), c = vec4(cen.xyz, 1), p = vec4(positionGeometry, 1), r = vec4(cen.w, 0, 0, 0);
  const cv = modelViewMatrix.mul(I ? I.mul(c) : c).xyz, pv = modelViewMatrix.mul(I ? I.mul(p) : p).xyz, rv = modelViewMatrix.mul(I ? I.mul(r) : r).xyz;
  return pv.xy.sub(cv.xy).div(length(rv)); })());
// the crown's normal with each clump a gentle swell on it: a sphere impostor, whatever card the pixel belongs to, over the crown's own
// normal (unflipped on back faces), so a crown keeps one terminator
const clumpNormal = () => { const d = clumpOffset().mul(0.9), ball = normalize(vec3(d, sqrt(max(0.05, float(1).sub(dot(d, d)))))); return normalize(ball.mul(0.35).add(normalViewGeometry)); };
// a clump takes the sun's shadow whole: every pixel of it looks the shadow map up at one point, just outside the clump on its sunward
// side (1.7 radii out), so a clump under others is in shade and one on the sunlit top is lit, with no shards of card-by-card self-shadow
const clumpShadowPos = () => varying(Fn((_, b) => {
  const I = instM(b), cen = cenA(b), c = vec4(cen.xyz, 1), r = vec4(cen.w, 0, 0, 0);
  const cw = modelWorldMatrix.mul(I ? I.mul(c) : c).xyz, rw = modelWorldMatrix.mul(I ? I.mul(r) : r).xyz;
  return cw.add(sunDir(cw).mul(length(rw)).mul(1.7)); })());
// ---- grass and flowers --------------------------------------------------------------------------------------------------------------
// ---- birch marks: the black marks of a birch's bole, drawn per pixel where the vertex colour is the birch's white
const birchMarks = () => Fn(() => { const vc = vertexColor(), c = vc.rgb, hh = float(260).sub(length(vWp.xy)), ax = atan(vWp.x, vWp.y.negate()).mul(260);
  const m1 = smoothstep(0.7, 0.72, vn(vec3(ax.mul(3.2), hh.mul(7), vWp.z.mul(3.2)))), m2 = smoothstep(0.78, 0.8, vn(vec3(ax.mul(9), hh.mul(38), vWp.z.mul(9)).add(17)));
  return select(c.r.greaterThan(0.45).and(c.r.sub(c.b).lessThan(0.12)), float(1).sub(max(m1, m2.mul(0.8)).mul(0.86)), float(1)); })();

// ---- the materials' hooks (patch options: spread into a patch() call) ------------------------------------------------------------------
// the clump card
// in blossom: it goes out from the pool both ways round the ring like a gust of wind, and meets itself on the far side; what was dark green is deep rose, what was light or gold is pale
const fromPool = o => abs(mod(atan(o.x, o.y.negate()).sub(POOL.t).add(Math.PI), 2 * Math.PI).sub(Math.PI)).div(Math.PI);
// (no two trees quite the same red: crimson, vermilion, a few near orange)
const redTone = () => varying(Fn(() => { const o = instOrigin(), h = fract(sin(o.x.mul(39.3).add(o.y.mul(11.1)).add(o.z.mul(83.2))).mul(24634.6)); return mix(mix(vec3(0.66, 0.6, 0.8), vec3(1), smoothstep(0, 0.45, h)), vec3(1.15, 2.1, 1.2), smoothstep(0.72, 1, h)); })());
export const blossomK = () => varying(Fn(() => { const o = instOrigin(), d = fract(sin(o.x.mul(12.9).add(o.y.mul(78.2)).add(o.z.mul(37.7))).mul(43758.5)).mul(0.1).add(fromPool(o).mul(0.68)); return smoothstep(d, d.add(0.22), U.uBloom); })());
const blossom = n => Fn((_, b) => { const t = texture(n.map), c = vec4(t.rgb.mul(materialReference('color', 'color', n)), t.a), vc = (b.object?.instanceColor ? vertexColor().rgb.mul(varyingProperty('vec3', 'vInstanceColor')) : vertexColor().rgb).max(0.002).toVar();
  const k = clamp(log2(max(vc.r, max(vc.g, vc.b)).div(0.03)).div(4.4), 0, 1), to = mix(mix(U.uB0, U.uB1, smoothstep(0, 0.55, k)), U.uB2, smoothstep(0.5, 1, k));
  return vec4(c.rgb.mul(mix(vec3(1), to.mul(redTone()).div(vc), blossomK())), c.a); })();
export const clumpHooks = (bl = true) => ({
  directK: () => vec3(1.3, 1.22, 0.92), indirectK: () => mix(vec3(0.7, 0.8, 0.76), vec3(0.86, 0.66, 0.5), smoothstep(0, 0.3, diffuseColor.r.sub(diffuseColor.g))).mul(bl ? mix(vec3(1), U.uBS, U.uBloom) : vec3(1)), // soft, creamy crowns: a light sage shade that never goes inky, a sunlit side that does not glare
  tsl: { ...(bl ? { color: blossom } : {}), opacity: cardOpacity, normal: clumpNormal, emissive: () => diffuseColor.rgb.mul(vec3(0.16, 0.18, 0.13)), setup: n => { n.receivedShadowPositionNode = clumpShadowPos(); } } });
// the trunks (styM): the birch's black marks over the plain colour
// (dark bark: a little less of the sun, which turns it to caramel, and a warmer, fuller shade, so it is a deep brown in the shade, not ink)
const pale = () => smoothstep(0.14, 0.4, diffuseColor.g);
export const birchHooks = () => ({ directK: () => mix(vec3(0.58, 0.58, 0.6), vec3(1), pale()), indirectK: () => mix(vec3(2.9, 2.05, 1.45), vec3(1), pale()), tsl: { color: n => vec4(materialReference('color', 'color', n).mul(birchMarks()), 1) } });
// grass: the blades darker at the foot, brighter where a gust passes, and in the same swaths of light and dark as the ground they grow from (terrainRGB in tsl_terrain.js);
// only the very tips soften: a solid turf with a soft top, not transparent wisps. Matte from every side: the vertex normal on both faces
export function grassHooks({ k, gk, shrink }) {
  const [pos, gust] = localSway(k, gk, shrink, true);
  const swath = varying(Fn(() => {
    const w = instOrigin(), b1 = vn(w.mul(0.22)), b2 = vn(w.mul(0.9).add(5)), g0 = vec3(0.084, 0.104, 0.01);
    let g = mix(vec3(0.068, 0.09, 0.008), g0, smoothstep(0.4, 0.6, b1.mul(0.85).add(b2.mul(0.15))));
    g = mix(g, vec3(0.058, 0.084, 0.012), smoothstep(0.6, 0.7, vn(w.mul(0.07).add(21))));
    return g.div(g0);
  })());
  const col = Fn((_, b) => {
    const hasBt = b.hasGeometryAttribute('bt');
    const vH = varying(hasBt ? attribute('bt', 'float') : clamp(positionGeometry.y.div(0.45), 0, 1)).toVar();
    const sheen = gust.mul(vH).mul(0.25).add(1);
    if (!hasBt) return vec4(vec3(sheen), 1);
    const tipWarm = mix(vec3(1), vec3(1.19, 1.15, 0.82), pow(vH, 1.35));
    return vec4(tipWarm.mul(sheen).mul(swath), 1);
  });
  return { indirectK: () => vec3(0.91), tsl: { color: () => col(), normal: unflipped, position: () => pos(), setup: n => { n.aoK = 0; } } };
}
// the far trees' contact blob: a soft dark pool on the slope, slid away from the sun along the ground, seen only beyond the shadow map's reach and by day
export function blobNodes(n) {
  const w0 = Fn(() => modelWorldMatrix.mul(IM.mul(vec4(positionGeometry, 1))).xyz), nn = Fn(() => normalize(modelWorldMatrix.mul(IM.mul(vec4(0, 1, 0, 0))).xyz));
  const wp = Fn(() => { const w = w0().toVar(), m = nn(), L_ = sunDir(w).toVar(), s = L_.sub(m.mul(dot(L_, m))); w.subAssign(s.mul(1.2).mul(length(IM.mul(vec4(1, 0, 0, 0))))); return w; });
  n.positionNode = wp(); // (the mesh stands at the origin: its space is the world's)
  const vR = varying(length(positionGeometry.xz)), vF = varying(smoothstep(LOW ? 50 : 70, LOW ? 75 : 100, distance(wp(), cameraPosition))), vD = float(1);
  n.colorNode = vec4(0.04, 0.06, 0.03, 1); n.alphaTest = 0.004; // (its empty part is discarded: it must not write into the AO mask round the near trees)
  n.opacityNode = pow(float(1).sub(clamp(vR, 0, 1)), 1.4).mul(0.55).mul(vF).mul(vD);
  return n;
}
