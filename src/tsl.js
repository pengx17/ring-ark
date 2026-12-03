// The painted look as node materials. patch() in common.js hands each material and its options here:
// - PaintedLighting: the soft wrapped sun with its warm dusk tint, the cool sky shade from above and warm bounce from below, the
//   night darkening of the far side, the faint rim
// - o.sway, o.translucent: leaves and grass that move in the wind, leaves that glow against the sun
// - o.tsl: each material's own hooks ({ color, opacity, position, normal, emissive, setup })
import * as T from 'three';
import { fwidth, uniform, Fn, If, float, vec3, vec4, mix, smoothstep, clamp, dot, normalize, max, min, abs, pow, sin, cos, atan, fract, floor, length, positionWorld, positionLocal, positionGeometry, positionView, normalView, cameraViewMatrix, diffuseColor, attribute, BRDF_Lambert, texture, materialReference, materialEmissive, normalMap, vertexColor, reference, exp, step, cameraPosition, distance, modelWorldMatrix, referenceAttribute, varyingProperty, property, select } from 'three/tsl';
import { U, R, TAU, LEAN } from './common.js';
import { WAY } from './stroke.js';

// ---- shared helpers -------------------------------------------------------------------------------
export const vWp = positionWorld;
export const vn = Fn(([x]) => { const i = floor(x), f = fract(x), u = f.mul(f).mul(f.mul(-2).add(3)).toVar();
  const q0 = fract(i.mul(0.3183099).add(0.1)).mul(17).toVar(), q1 = fract(i.add(1).mul(0.3183099).add(0.1)).mul(17).toVar();
  const px = vec4(q0.x, q1.x, q0.x, q1.x).toVar(), py = vec4(q0.y, q0.y, q1.y, q1.y).toVar(), pxy = px.mul(py).toVar(), sxy = px.add(py).toVar();
  const c = mix(fract(pxy.mul(q0.z).mul(sxy.add(q0.z))), fract(pxy.mul(q1.z).mul(sxy.add(q1.z))), u.z).toVar(), d = mix(c.xz, c.yw, u.x).toVar();
  return mix(d.x, d.y, u.y); }).setLayout({ name: 'vn3', type: 'float', inputs: [{ name: 'x', type: 'vec3' }] });
export const insideF = Fn(([p]) => float(length(p.xy).lessThan(R + 1.5)).mul(float(abs(p.z).lessThan(88.605)))).setLayout({ name: 'insideF3', type: 'float', inputs: [{ name: 'p', type: 'vec3' }] });
// the way to the light from a point, and how high it stands there
export const sunDir = Fn(([p]) => { const l = p.xy.length().max(1e-3); return normalize(normalize(p.negate()).add(vec3(p.y.negate().div(l), p.x.div(l), 0).mul(LEAN[0])).add(vec3(0, 0, LEAN[1]))); }).setLayout({ name: 'sunDir3', type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }] });
const SUN_E = uniform(0.8); export const sunE = () => SUN_E; // (it is always day. A value handed in, never a number written out: Firefox refuses a shader that calls a function on bare numbers alone, as smoothstep(0.0, 0.5, 0.8))
// the drum unrolled, and slid along the light: a point and its shadow fall on one place of it (x round the ring, y across, in metres; z the height)
export const unroll = Fn(([p]) => { const h = float(R).sub(p.xy.length()).toVar(); return vec3(atan(p.x, p.y.negate()).mul(R).sub(h.mul(LEAN[0])), p.z.sub(h.mul(float(LEAN[1]).sub(p.z.div(R)))), h); }).setLayout({ name: 'unroll3', type: 'vec3', inputs: [{ name: 'p', type: 'vec3' }] });
export const dayF = Fn(() => float(1));

// ---- the painted light ---------------------------------------------------------------------------------------------------------
// the lamps (village, boat) stay in the scene's list of lights day and night, so the shaders need never be made again at dusk (that froze the
// picture for seconds on Windows); by day one test of a uniform skips all their work
export const lampGate = (lightNode, f) => { if (lightNode?.light?.userData.lamp) If(U.uLamps.greaterThan(0.5), () => { f(); }); else f(); };
// how much of a pixel's light is the sky's and not the sun's: the contact shade dims only that part (main.js), so a sunlit face stays clear and bright
export const aoShare = property('float', 'aoShare');
export const setShare = l => { const k = vec3(0.3, 0.59, 0.11), i = dot(l.indirectDiffuse, k), d = dot(l.directDiffuse, k); aoShare.assign(clamp(i.div(i.add(d).add(1e-4)), 0, 1)); };
class PaintedLighting extends T.LightingModel {
  constructor(o) { super(); this.o = o; }
  direct(a) { lampGate(a.lightNode, () => this.lit(a)); }
  lit({ lightDirection, lightColor, reflectedLight, lightNode }) {
    const isSun = !!lightNode?.light?.isDirectionalLight;
    const o = this.o, p = vWp, inn = insideF(p).toVar();
    if (isSun) lightDirection = normalize(cameraViewMatrix.mul(vec4(mix(U.uSunS, sunDir(p), inn), 0)).xyz).toVar();
    const nlL = dot(normalView, lightDirection), nl = isSun ? nlL : dot(normalView, normalize(cameraViewMatrix.mul(vec4(U.uSun, 0)).xyz));
    const cl = float(1).sub(smoothstep(0.45, 0.75, vn(p.mul(0.03).add(vec3(U.uTime.mul(0.012), 0, U.uTime.mul(0.004))))).mul(0.08)); // drifting cloud shade
    const soft = mix(smoothstep(-0.02, 0.16, nl).mul(0.95), smoothstep(0, 1, nl).mul(1.08), 0.5); // (a soft, wrapped terminator, not a hard cel edge; the sunlit planes full strength, so a lit face and a shaded one stand two stops apart, as on a clear day in The Witness)
    const painted = isSun ? mix(max(nl, 0), soft.mul(cl).mul(clamp(nl.div(0.05), 0, 1)), inn) /* (none on a face turned just away from the sun) */ : max(nlL, 0).mul(mix(float(1), soft.mul(cl).div(max(nl, 0.05)), inn)); // (outside the drum: plain Lambert)
    let irr = lightColor.mul(painted).mul(mix(vec3(1), vec3(1.2528, 0.9888, 0.6552), inn));
    if (o.directK) irr = irr.mul(o.directK());
    reflectedLight.directDiffuse.addAssign(irr.mul(BRDF_Lambert({ diffuseColor: diffuseColor.rgb })));
    if (o.translucent && isSun) { // light through the leaves when looking toward the sun
      const back = pow(clamp(dot(positionView.normalize(), lightDirection.add(normalView.mul(0.35))), 0, 1), 3); // (the view ray runs on toward the light, through the leaf)
      reflectedLight.directDiffuse.addAssign(diffuseColor.rgb.mul(vec3(0.6, 0.7, 0.2)).mul(back).mul(o.translucent));
    }
  }
  indirect({ context }) {
    const o = this.o, p = vWp, inn = insideF(p).toVar();
    const upV = normalize(cameraViewMatrix.mul(vec4(p.xy.negate(), 0, 0)).xyz), hm = dot(normalView, upV).mul(0.5).add(0.5).toVar();
    const hemi = mix(vec3(0.3844, 0.3596, 0.2356), vec3(0.52, 0.624, 0.9568), hm); // cool sky light from above, a warm bounce from the land below
    const sv = o.sky ? attribute('skyv', 'float') : float(1);
    const bk = U.uBounce, side = float(1).sub(abs(hm.sub(0.5)).mul(2)), hemi2 = hemi.add(vec3(0.46, 0.36, 0.2).mul(bk).mul(side)).add(vec3(0.3, 0.24, 0.13).mul(bk).mul(float(1).sub(hm))); // (the sunlit land throws warm light back on the faces that look sideways and down)
    let ind = diffuseColor.rgb.mul(hemi2).mul(sv.mul(0.72).add(0.28)).mul(0.72); // (by day less sky fill in the shade, so it is a clear cool dark, not an overcast grey)
    const outside = diffuseColor.rgb.mul(vec3(0.42, 0.44, 0.48)); // (seen from space: a dim, even fill)
    ind = mix(outside, ind, inn);
    if (!o.noRim) { const nlS = dot(normalView, normalize(cameraViewMatrix.mul(vec4(sunDir(p), 0)).xyz)), rim = pow(float(1).sub(max(dot(normalView, positionView.normalize().negate()), 0)), 3).mul(smoothstep(-0.35, 0.25, nlS));
      ind = ind.add(diffuseColor.rgb.mul(vec3(1, 0.88, 0.66)).mul(rim).mul(0.3).mul(inn)); }
    if (o.indirectK) ind = ind.mul(o.indirectK());
    context.reflectedLight.indirectDiffuse.addAssign(ind);
  }
  finish(builder) { setShare(builder.context.reflectedLight); }
}

// ---- sway: leaves and grass move in the wind, and gusts roll along the ring as bands: every plant in a band leans the same way at once -----
// the instance's matrix (identity on a plain mesh), as `instanceMatrix` under USE_INSTANCING. (referenceAttribute: read from whichever
// mesh is drawn, so one material serves many instanced meshes)
export const IM = referenceAttribute('instanceMatrix', 'mat4'); // (one node for all: each makes four vertex attributes of its own, and there are sixteen in all)
export const instM = b => b.object?.isInstancedMesh ? IM : null;
// the instance's origin in the world
export const instOrigin = Fn((_, b) => { const I = instM(b); return modelWorldMatrix.mul(I ? I.mul(vec4(0, 0, 0, 1)) : vec4(0, 0, 0, 1)).xyz; });
// the sway in the plant's own frame (local displacement, so it scales with the instance; one phase and one gust
// a plant); returns [swayed position in the mesh's space, the gust as a varying, set while the position is worked out]. shrink: [near, far] a plant shrinks to nothing between these distances
export function localSway(k, gk, shrink, needGust = false) {
  const vG = needGust ? varyingProperty('float', 'vGust') : null, gust = w => { const th = atan(w.x, w.y.negate()), s = th.mul(R), t = U.uTime;
    const gn = sin(s.mul(0.045).add(w.z.mul(0.02)).sub(t.mul(1.25))).mul(0.5).add(0.5), gm = sin(s.mul(0.011).sub(w.z.mul(0.013)).sub(t.mul(0.21))).mul(0.5).add(0.5);
    return pow(gn, 3).mul(gm.mul(0.65).add(0.35)); };
  const pos = Fn((_, b) => { const I = instM(b), ip = I ? I.mul(vec4(0, 0, 0, 1)).xyz : vec3(0), t = U.uTime, ph = dot(ip, vec3(0.31, 0.17, 0.23)), p = vec3(positionGeometry).toVar(), sw = p.y.mul(p.y).mul(k).toVar(), calm = 0.4, w = instOrigin().toVar();
    const gv = gust(w).toVar(); if (vG) vG.assign(gv); const g = gv.mul(sw).mul(gk).toVar();
    p.x.addAssign(sin(t.mul(1.3).add(ph)).add(sin(t.mul(3.1).add(ph.mul(2.3))).mul(0.4)).mul(sw).mul(calm)); p.z.addAssign(cos(t.mul(1.1).add(ph.mul(1.7))).mul(sw).mul(0.7).mul(calm));
    const th = atan(w.x, w.y.negate()), tn = vec3(cos(th), sin(th), 0), wl = I ? normalize(vec3(dot(I.mul(vec4(1, 0, 0, 0)).xyz, tn), dot(I.mul(vec4(0, 1, 0, 0)).xyz, tn), dot(I.mul(vec4(0, 0, 1, 0)).xyz, tn))) : vec3(1, 0, 0);
    p.x.addAssign(wl.x.mul(g)); p.z.addAssign(wl.z.mul(g)); p.y.subAssign(g.mul(0.25));
    if (shrink) p.mulAssign(float(1).sub(smoothstep(shrink[0], shrink[1], distance(cameraPosition, w))));
    return I ? I.mul(vec4(p, 1)).xyz : p; });
  return [pos, vG];
}

// ---- generic patch options ------------------------------------------------------------------------
// a photo map is read from its smallest mips, so the surface keeps the map's tone and none of its grain
const MAPBIAS = 12.6;
// macro: a slow, large light-and-dark variation over the surface (o.macro === true)
export const macroK = Fn(() => { const mc = vn(vWp.mul(0.4)).mul(0.6).add(vn(vWp.mul(1.9)).mul(0.4)); return mc.mul(0.44).add(0.78); });
// the base colour (before the vertex colour, which three multiplies in after colorNode):
// hooks build on it, e.g. color: n => baseColor(n, o).mul(vec4(tint, 1))
export function baseColor(n, o = n.userData.patch || {}, m = n) {
  // (references bound to this material: the shadow pass borrows colorNode into its own material, which has no colour)
  const col = vec4(materialReference('color', 'color', n), 1);
  let c = n.map ? texture(n.map).mul(col) : col;
  if (n.map && !(m.alphaTest > 0) && o.key != 'planet') c = texture(n.map).bias(MAPBIAS).mul(col);
  if (o.macro === true) c = c.mul(vec4(macroK(), macroK(), macroK(), 1));
  return c;
}
// leaf cards fade out as they turn edge-on to the eye (as The Witness' foliage does), so a card never shows as a streak; the true
// face normal from screen derivatives, since the shading normal is borrowed from the crown. Multiply it into a card's opacity
export const edgeFade = Fn(() => smoothstep(0.12, 0.42, abs(dot(normalize(positionView.dFdx().cross(positionView.dFdy())), normalize(positionView)))))();
// night: lit windows and lamps glow only on the night side
const nightK = float(0.004);

// ---- painted brass: the painted light has no reflections, so metal in it went black. Here the sheen is painted too, by where the mirrored ray points:
// umber below, warm brass above, a pale gold streak round the star and a thin bright line at the horizon, as a painter sets down a polished rail -----
export const brassRay = Fn(() => { const p = vWp, N = normalize(vec4(normalView, 0).mul(cameraViewMatrix).xyz), V = normalize(p.sub(cameraPosition)), r = V.sub(N.mul(dot(N, V).mul(2))), inn = insideF(p);
  const up = vec3(normalize(p.xy).negate(), 0), L = normalize(mix(U.uSunS, sunDir(p), inn)); return vec3(dot(r, up), dot(r, L), dot(N, V).abs()); });
export const brass = (hi = 1) => ({
  color: () => { const q = brassRay().toVar(); return vec4(mix(mix(vec3(0.085, 0.042, 0.016), vec3(0.33, 0.182, 0.060), smoothstep(-0.75, 0.4, q.x)), vec3(0.50, 0.315, 0.115), smoothstep(0.3, 1, q.x).mul(0.6)), 1); },
  emissive: () => { const q = brassRay().toVar(), g = smoothstep(0.45, 0.985, q.y), h = exp(q.x.sub(0.06).div(0.13).pow(2).negate()); return vec3(1.0, 0.76, 0.38).mul(g.mul(g).mul(0.42).add(h.mul(0.06)).add(0.012)).add(vec3(0.5, 0.36, 0.2).mul(float(1).sub(q.z).pow(4)).mul(0.14)).mul(hi); },
});

// the figure in the front wheel: a narrow channel edged with bright wire, in the wheel's dark metal. d: how far from the line's middle; s: how far along it
const wayDS = Fn(() => { const p = vWp, r = length(p.xy).toVar(), a0 = atan(p.x, p.y.negate()), a = a0.add(step(a0, 0).mul(TAU)).toVar(); const ARC = WAY.arc, dh = abs(r.sub(WAY.hub)).sub(1.9), ds = length(vec3(p.x, max(max(p.y, float(0).sub(p.y).sub(WAY.r)), 0).mul(0), 0)).toVar();
  ds.assign(mix(float(99), abs(p.x), step(p.y, -WAY.hub + 2).mul(step(-WAY.r - 0.2, p.y)))); const on = step(a, ARC), e0 = length(vec3(p.x, p.y.add(WAY.r), 0)), e1 = length(vec3(p.x.sub(Math.sin(ARC) * WAY.r), p.y.add(Math.cos(ARC) * WAY.r), 0));
  const da = min(mix(float(99), abs(r.sub(WAY.r)), on), min(e0, e1)), s = mix(a.mul(WAY.r).add(WAY.r - WAY.hub), r.sub(WAY.hub).max(0), step(r, WAY.r - 6)); return vec3(min(min(max(dh, 0), ds), da), s, mix(float(0), float(1), step(r, WAY.hub + 6.3))); });
// the fire of the drawn line: fire.s how far along the figure it has come, fire.k how bright. It burns in the channel and throws its light on the metal beside it
export const fire = { s: uniform(-9), k: uniform(0) };
const burning = q => smoothstep(fire.s.sub(2.5), fire.s.add(1.5), q.y).oneMinus().mul(fire.k), flick = q => vn(vec3(q.y.mul(0.11).sub(U.uTime.mul(2.6)), q.x.mul(0.45), U.uTime.mul(1.7))).mul(0.6).add(vn(vec3(q.y.mul(0.37).sub(U.uTime.mul(5.2)), q.x, U.uTime.mul(3.1))).mul(0.4));
// in the channel lies deep blue-green enamel between two gold wires (cloisonné)
export const inlay = () => { const parts = () => { const q = wayDS().toVar(), w = fwidth(q.x).max(0.05).mul(0.7), E = e => smoothstep(float(e).sub(w), float(e).add(w), q.x).oneMinus(); return { q, fill: E(2.7), wire: E(3.7) }; };
  return { color: () => { const { q, fill, wire } = parts(), dark = mix(vec3(0.04, 0.021, 0.009), vec3(0.12, 0.066, 0.024), smoothstep(-0.6, 0.6, brassRay().x)), f = mix(vec3(0.002, 0.036, 0.044), vec3(0.008, 0.125, 0.125), float(1).sub(q.x.div(3)).clamp(0, 1));
      return vec4(mix(mix(mix(dark, vec3(0.045, 0.026, 0.012), smoothstep(4.2, 5.4, q.x).oneMinus()), vec3(0.30, 0.19, 0.068), wire), f, fill), 1); },
    emissive: () => { const { q, fill, wire } = parts(), core = float(1).sub(q.x.div(2.4)).clamp(0, 1), gl = smoothstep(0.4, 0.97, brassRay().y).pow(2);
      return vec3(1, 0.74, 0.34).mul(gl.mul(0.45).add(0.03)).mul(wire).mul(fill.oneMinus()).add(vec3(0.002, 0.030, 0.032).mul(fill).mul(core.mul(0.6).add(0.4))).add(vec3(0.45, 0.85, 0.8).mul(fill).mul(gl).mul(core.mul(core)).mul(0.03))
        .add(Fn(() => { const b = burning(q).toVar(), n = flick(q).toVar(), hot = exp(abs(q.y.sub(fire.s)).div(-13)).mul(step(-0.5, fire.s)); // (pale at the heart, orange at the sides, hottest where it is being drawn)
          return mix(vec3(3.0, 1.0, 0.14), vec3(4.6, 3.1, 1.15), core.mul(0.75).add(n.mul(0.35)).clamp(0, 1)).mul(n.mul(0.75).add(0.55)).mul(fill).mul(b).add(vec3(5.5, 3.8, 1.7).mul(fill).mul(hot).mul(b)).add(vec3(1.0, 0.36, 0.06).mul(fill.oneMinus()).mul(smoothstep(2.4, 5.8, q.x).oneMinus()).mul(b).mul(n.mul(0.6).add(0.6))); })()); } }; };
// the wheel itself: old dark brass, against which the figure stands out
export const oldBrass = k => ({ color: () => { const q = brassRay().toVar(); return vec4(mix(mix(vec3(0.085, 0.042, 0.016), vec3(0.33, 0.182, 0.060), smoothstep(-0.75, 0.4, q.x)), vec3(0.50, 0.315, 0.115), smoothstep(0.3, 1, q.x).mul(0.6)).mul(k), 1); }, emissive: () => { const q = brassRay().toVar(), g = smoothstep(0.45, 0.985, q.y), w = wayDS().toVar(); return vec3(1.0, 0.76, 0.38).mul(g.mul(g).mul(0.3)).mul(k).add(vec3(0.85, 0.32, 0.06).mul(exp(w.x.div(-5))).mul(burning(w)).mul(0.8)); } });

// ---- the air ------------------------------------------------------------------------------------------
// inside the drum there is none (uFogK 0, at the user's word: the far side seen clear); under water (uFogK 1) the murk, the cool distance
// and the pale watercolour veil all come back; outside the drum only a trace of haze. A mist band hugs the valley floor (uAlp).
// (smoothstep with its edges reversed is undefined in WGSL: every falling ramp is written 1 - smoothstep)
function paintFog(builder, out, o) {
  const f = builder.scene && builder.scene.fog; if (!f || !(f.isFogExp2 || f.isFog)) return out;
  const p = vWp, inn = insideF(p).toVar(), K = U.uFogK, c = out.rgb.toVar();
  If(K.greaterThan(0.001).or(inn.lessThan(0.5)), () => {
    const dens = reference('density', 'float', f), z = positionView.z.negate(), PT = !(o.real || o.key == 'planet'); // (true materials: without the paint's air)
    const hg = float(R).sub(length(p.xy)), mr = U.uAlp.mul(6).add(10);
    const mb = U.uAlp.mul(0.5).add(0.34).mul(float(1).sub(smoothstep(2, mr, abs(hg.sub(30).sub(vn(p.mul(0.02).add(U.uTime.mul(0.01))).mul(6)))))).mul(vn(p.mul(0.035).add(vec3(U.uTime.mul(0.02), 0, 0)))).mul(step(abs(hg.sub(30)), 23)); // (the noise only inside the band's reach)
    const mist = float(1).sub(exp(z.mul(-0.007))).mul(smoothstep(-1.5, 9, hg).oneMinus().mul(0.42).add(mb)).mul(inn);
    const nm = o.noMist === 0 ? 0 : o.noMist ? 0.25 : 1;
    let ff = float(1).sub(exp(dens.mul(dens).mul(z).mul(z).negate())).oneMinus().mul(float(1).sub(mist.mul(nm))).oneMinus();
    ff = min(ff, PT ? 0.22 : 0.62).mul(mix(float(1), K, inn));
    const fd = mix(float(1), U.uCamDay, 0.35);
    let fgc = mix(vec3(U.uFogDay), PT ? vec3(0.3, 0.46, 0.66) : vec3(0.5, 0.62, 0.78), smoothstep(120, 520, z).mul(PT ? 0.9 : 0.6)); if (PT) fgc = mix(fgc, vec3(0.42, 0.56, 0.7), smoothstep(60, 260, z));
    const lm = v => dot(v, vec3(0.3, 0.6, 0.1));
    { const ap = inn.mul(float(1).sub(exp(z.mul(-0.0013)))).mul(K), air = mix(vec3(0.02, 0.035, 0.07), mix(vec3(0.6, 0.74, 0.92), vec3(U.uFogDay), 0.35), fd), l = lm(c);
      c.assign(mix(mix(c, vec3(l), ap.mul(0.2)), PT ? air.mul(vec3(0.62, 0.8, 1)) : air, ap.mul(PT ? 0.28 : 0.45))); } // distance cools and fades a little
    if (PT) { const lay = inn.mul(smoothstep(90, 480, z)).mul(0.4).mul(K), l = lm(c), cc = mix(vec3(l), c, 1.25);
      c.assign(mix(c, cc.mul(mix(vec3(0.6, 0.66, 0.8), vec3(0.86, 0.95, 1.1), fd)).add(mix(vec3(0, 0.01, 0.03), vec3(0.04, 0.08, 0.14), fd)), lay)); } // far land a little bluer and lighter but more saturated, so regions keep their colour
    if (PT) { const aw = inn.mul(smoothstep(120, 480, z)).mul(K), hz = mix(vec3(U.uFogNight).mul(1.5), mix(vec3(0.76, 0.78, 0.9), vec3(U.uFogDay).mul(1.15), 0.2), fd), l2 = lm(c);
      c.assign(mix(c, mix(mix(c, vec3(l2), 0.35), hz, 0.55), aw)); } // watercolour distance: everything melts toward a pale, faintly violet air
    c.assign(mix(c, mix(vec3(U.uFogNight), fgc.mul(0.8), fd), ff));
  });
  return vec4(c, out.a);
}

// ---- conversion ----------------------------------------------------------------------------------------------------------------
const SKIP = new Set(['uuid', 'id', 'type', 'name', 'version', 'userData', 'isMaterial', 'defines', 'onBeforeCompile']);
const MAT_CLS = new Map();
function matClass(Base, lit) {
  const k = Base.type + (lit ? '1' : '0');
  let C = MAT_CLS.get(k);
  if (!C) {
    C = class PaintedMat extends Base {
      setupLightingModel(b) { return lit ? new PaintedLighting(this.userData.patch) : super.setupLightingModel(b); }
      setupEnvironment(b) { return lit && this.setupLightingModel === C.prototype.setupLightingModel ? null : super.setupEnvironment(b); }
      setupVariants(b) { if (!lit || this.setupLightingModel !== C.prototype.setupLightingModel) super.setupVariants(b); }
      setupFog(b, out) { return this.fog ? paintFog(b, out, this.userData.patch) : out; }
    };
    MAT_CLS.set(k, C);
  }
  return C;
}
export function toNode(m, o = {}) {
  const Base = m.isMeshLambertMaterial ? T.MeshLambertNodeMaterial : m.isMeshPhysicalMaterial ? T.MeshPhysicalNodeMaterial : T.MeshStandardNodeMaterial;
  const Mat = matClass(Base, !o.real);
  const n = new Mat();
  for (const k of Object.keys(m)) { if (SKIP.has(k) || k.startsWith('_') || typeof m[k] == 'function') continue; if (k in n) { try { n[k] = m[k]; } catch (e) {} } }
  for (const k of ['alphaTest', 'transmission', 'clearcoat', 'sheen', 'iridescence', 'anisotropy', 'dispersion']) if (m[k] > 0 && k in n) n[k] = m[k]; // (accessors: three keeps them as _alphaTest and so on, which the loop above skips)
  n.userData = { ...m.userData, patch: o }; n.name = o.key || m.name;
  if (o.sway) { n.positionNode = localSway(...o.sway)[0](); n.castShadowPositionNode = positionLocal; } // (the shadow is cast at rest: the map is only redrawn now and then, a swaying caster would make it jump)
  // the generic options; a hook of the same slot replaces them (and may build on baseColor)
  if ((n.map && !(m.alphaTest > 0) && o.key != 'planet') || o.macro === true) n.colorNode = baseColor(n, o, m);
  if (n.normalMap) n.normalNode = normalMap(texture(n.normalMap), materialReference('normalScale', 'vec2').mul(0.1125)); // (bump maps all but flat)
  if (o.night) n.emissiveNode = n.vertexColors ? materialEmissive.mul(nightK).mul(vertexColor().rgb) : materialEmissive.mul(nightK);
  if (m.alphaToCoverage && n.map) n.maskShadowNode = texture(n.map).a.greaterThan(0.5); // (the shadow pass cuts every alpha-to-coverage card at 0.5, whatever its own alphaTest: at 0.08 a canopy casts nearly solid shade)
  // the contact shade (AO) is for solid ground, walls, rocks and trunks: leaf cards, grass, water, glass and glows are kept out of it
  if (m.alphaTest > 0 || m.alphaToCoverage || m.transparent || m.blending == T.AdditiveBlending) n.aoK = 0;
  // hooks
  if (o.tsl?.color) n.colorNode = o.tsl.color(n);
  if (o.tsl?.opacity) n.opacityNode = o.tsl.opacity(n);
  if (o.tsl?.position) n.positionNode = o.tsl.position(n);
  if (o.tsl?.normal) n.normalNode = o.tsl.normal(n);
  if (o.tsl?.emissive) n.emissiveNode = o.tsl.emissive(n);
  if (o.tsl?.setup) o.tsl.setup(n);
  if (o.lod) {
    const [d0, d1] = o.lod, pBase = n.positionNode || positionLocal;
    if (!n.castShadowPositionNode) n.castShadowPositionNode = positionLocal;
    n.positionNode = Fn(() => {
      const d = distance(instOrigin(), U.uEye);
      return select(d.greaterThanEqual(d0).and(d.lessThan(d1)), pBase, vec3(0, 1e6, 0));
    })();
  }
  return n;
}
