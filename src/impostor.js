import * as T from 'three';
import { patch, TRANSLUCENT, LOW, TAU, HW, floor, min, max, abs } from './common.js';

// Octahedral impostors for the far woods (after "Silhouette-Strip Depth-Parallax Octahedral Impostors", and Brucks' octahedral
// impostors before it). Each tree kind is drawn once at load time from N x N directions spread over the upper hemisphere (a
// hemi-octahedral map: the square's centre looks straight down, its border is the horizon), each view a tile of one shared atlas:
// albedo with coverage, and the object-space normal with depth. A far tree is then one quad facing the eye (sized to the tree's
// upright bounding cylinder rather than the paper's 8-strip silhouette mesh); it reads the three views nearest its direction, each
// through its own frame's plane and walked along the eye's ray by the baked depth (parallax), blends them, and is lit with the baked
// normal by the same light as the leaf cards (patch), so near and far trees share their colour, sun, sky, fog and air.

const QP = typeof location != 'undefined' ? new URLSearchParams(location.search) : new Map(), qn = (k, d) => QP.has(k) ? +QP.get(k) : d;
const N = 8, NM1 = (N - 1).toFixed(1), MARGIN = 1.04, SS = 2; // views per side, frame margin round the bounding sphere, supersampling of the bake
const PIT = qn('impit', 1); // parallax steps
const DENS = qn('impd', LOW ? 2.6 : 5.2), TSMAX = LOW ? 64 : 128, TSMIN = LOW ? 32 : 48; // atlas texels per metre of the tree, tile sizes

// the hemi-octahedral map and each view's frame (the same in the baker and the shader)
const hoDec = (px, py, o) => { const qx = (px + py) / 2, qz = (px - py) / 2; return o.set(qx, 1 - abs(qx) - abs(qz), qz).normalize(); };
const hoBasis = (d, R, U) => { R.set(d.z, 0, -d.x); const l = R.length(); if (l < 1e-4) R.set(1, 0, 0); else R.multiplyScalar(1 / l); U.crossVectors(d, R); };
const HO_GLSL = `
vec3 hoDec_(vec2 p) { vec2 q = vec2(p.x + p.y, p.x - p.y) * .5; return normalize(vec3(q.x, 1. - abs(q.x) - abs(q.y), q.y)); }
vec2 hoEnc_(vec3 d) { d /= abs(d.x) + abs(d.y) + abs(d.z); return vec2(d.x + d.z, d.x - d.z); }
void hoBasis_(vec3 d, out vec3 R, out vec3 U) { R = vec3(d.z, 0., -d.x); float l = length(R); R = l < 1e-4 ? vec3(1., 0., 0.) : R / l; U = cross(d, R); }
`;

// ---- bake ----------------------------------------------------------------------------------------------------------------------
// override materials: plain albedo, no light (the impostor is lit at run time). Albedo is stored as its square root (8 bits keep
// the dark bark and shade apart), coverage binary per supersample; the normal in the tree's own frame, depth along the view
const BAKE_V = `
out vec3 vP_, vN_, vCol_; out vec2 vUv_; out vec4 vCen_;
#ifdef CARDS
in vec4 cen;
#endif
void main() { vP_ = position; vN_ = normal; vCol_ = color; vUv_ = uv;
#ifdef CARDS
  vCen_ = cen;
#else
  vCen_ = vec4(0.);
#endif
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }`;
const BAKE_F = `
layout(location = 0) out highp vec4 oA; layout(location = 1) out highp vec4 oB;
in vec3 vP_, vN_, vCol_; in vec2 vUv_; in vec4 vCen_;
uniform sampler2D map; uniform vec3 uR, uU, uD, uC; uniform float uRad, uThr;
void main() {
  if (vP_.y < 0.) discard; /* (the roots below the ground are never seen) */
  vec3 n = normalize(vN_), alb = vCol_;
#ifdef CARDS
  /* as clumpCardMat draws a card: its texture gives the coverage (more of it where the leaves average out in the mips), the card
     fades as it turns edge-on, and the normal is the crown form with a gentle swell of the clump ball seen face on */
  vec4 tx = texture(map, vUv_); float a = tx.a;
  { vec2 dx = dFdx(vUv_) * 512., dy = dFdy(vUv_) * 512.; a *= 1. + .35 * max(0., .5 * log2(max(dot(dx, dx), dot(dy, dy)))); }
  { vec3 fn = cross(dFdx(vP_), dFdy(vP_)); a *= smoothstep(.12, .42, abs(dot(normalize(fn), uD))); }
  if (a < uThr) discard;
  alb *= tx.rgb;
  { vec3 o = vP_ - vCen_.xyz; vec2 d = vec2(dot(o, uR), dot(o, uU)) / vCen_.w * .9; vec3 sn = normalize(uR * d.x + uU * d.y + uD * sqrt(max(.05, 1. - dot(d, d)))); n = normalize(sn * .35 + n); }
#else
  if (alb.r > .45 && alb.r - alb.b < .12) alb *= .9; /* (birch bark: its dark marks, on average) */
#endif
  oA = vec4(sqrt(max(alb, 0.)), 1.);
  oB = vec4(n * .5 + .5, clamp(.5 + dot(vP_ - uC, uD) / (2. * uRad), 0., 1.));
}`;
// the supersampled views, averaged down into the atlas with their colour and normal weighted by coverage (premultiplied: the
// mips then average them only over what is covered, with no dark fringe)
const DS_F = `
layout(location = 0) out highp vec4 oA; layout(location = 1) out highp vec4 oB;
uniform sampler2D tA, tB; uniform float uBlk;
in vec2 vUv_;
void main() { ivec2 o = ivec2(floor(vUv_ * uBlk)); vec4 a = vec4(0.), b = vec4(0.);
  for (int j = 0; j < ${SS}; j++) for (int i = 0; i < ${SS}; i++) { ivec2 s = o * ${SS} + ivec2(i, j); vec4 A = texelFetch(tA, s, 0), B = texelFetch(tB, s, 0); a += vec4(A.rgb * A.a, A.a); b += B * A.a; }
  oA = a / ${SS * SS}.; oB = vec4(b.rgb / ${SS * SS}., a.a > 0. ? b.a / a.a : .5); } /* (depth not premultiplied: where nothing is drawn, the frame's own plane, which is where a crown's rim lies) */`;

// parts: [{ trunk, cards, cardMat }]; returns { atlas, items: [{ C, r, rect }] } (C, r: the frame sphere in the tree's own frame,
// r with the margin; rect: the kind's block in the atlas, in uv)
export function bakeImpostors(renderer, parts) {
  const t0 = performance.now(), V = new T.Vector3();
  const items = parts.map(p => { const bb = new T.Box3(), C = new T.Vector3(); let r = 0, rho = 0;
    const pts = g => { if (!g) return; const a = g.attributes.position; for (let i = 0; i < a.count; i++) { V.fromBufferAttribute(a, i); V.y = max(V.y, 0); bb.expandByPoint(V); } };
    const far = g => { if (!g) return; const a = g.attributes.position; for (let i = 0; i < a.count; i++) { V.fromBufferAttribute(a, i); V.y = max(V.y, 0); r = max(r, V.distanceTo(C)); rho = max(rho, Math.hypot(V.x - C.x, V.z - C.z)); } };
    pts(p.trunk); pts(p.cards); bb.getCenter(C); far(p.trunk); far(p.cards); r *= MARGIN;
    const ts = min(TSMAX, max(TSMIN, 16 * Math.round(2 * r * DENS / 16))); return { ...p, C, r, ts, b: ts * N, cyl: [rho, bb.min.y - C.y, bb.max.y - C.y, 0] }; }); // (cyl: the upright cylinder round the tree, for the quad's size)
  // one atlas for all kinds, the blocks packed in shelves
  const maxT = renderer.capabilities.maxTextureSize, W = min(maxT, LOW ? 2048 : 4096); let x = 0, y = 0, rowH = 0;
  for (const it of [...items].sort((a, b) => b.b - a.b)) { if (x + it.b > W) { x = 0; y += rowH; rowH = 0; } it.x = x; it.y = y; x += it.b; rowH = max(rowH, it.b); }
  const H = Math.ceil((y + rowH) / 16) * 16;
  const opt = { type: T.UnsignedByteType, format: T.RGBAFormat, count: 2 };
  const atlas = new T.WebGLRenderTarget(W, H, { ...opt, depthBuffer: false, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter, magFilter: T.LinearFilter });
  const TS = Math.max(...items.map(it => it.b)) * SS, tmp = new T.WebGLRenderTarget(TS, TS, { ...opt, depthBuffer: true, generateMipmaps: false, minFilter: T.NearestFilter, magFilter: T.NearestFilter });
  for (const t of atlas.textures) { t.generateMipmaps = true; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; }
  for (const t of tmp.textures) { t.generateMipmaps = false; t.minFilter = t.magFilter = T.NearestFilter; }
  const U = { uR: { value: new T.Vector3() }, uU: { value: new T.Vector3() }, uD: { value: new T.Vector3() }, uC: { value: new T.Vector3() }, uRad: { value: 1 }, uThr: { value: 0.5 }, map: { value: null } };
  const mk = cards => new T.ShaderMaterial({ glslVersion: T.GLSL3, uniforms: U, vertexColors: true, side: T.DoubleSide, defines: cards ? { CARDS: 1 } : {}, vertexShader: BAKE_V, fragmentShader: BAKE_F });
  const mTrunk = mk(false), mCards = mk(true), scene = new T.Scene(), cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.01, 10);
  const dsMat = new T.ShaderMaterial({ glslVersion: T.GLSL3, depthTest: false, depthWrite: false, uniforms: { tA: { value: tmp.textures[0] }, tB: { value: tmp.textures[1] }, uBlk: { value: 1 } },
    vertexShader: 'out vec2 vUv_; void main() { vUv_ = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: DS_F });
  const dsScene = new T.Scene(), dsQuad = new T.Mesh(new T.PlaneGeometry(2, 2), dsMat); dsQuad.frustumCulled = false; dsScene.add(dsQuad);
  const keep = { rt: renderer.getRenderTarget(), cc: renderer.getClearColor(new T.Color()), ca: renderer.getClearAlpha(), ac: renderer.autoClear };
  renderer.setClearColor(0x000000, 0); renderer.autoClear = false;
  const d = new T.Vector3(), R = new T.Vector3(), Up = new T.Vector3();
  items.forEach((it, n) => {
    scene.clear(); const mt = it.trunk && new T.Mesh(it.trunk, mTrunk), mc = it.cards && new T.Mesh(it.cards, mCards); for (const m of [mt, mc]) if (m) { m.frustumCulled = false; scene.add(m); }
    U.map.value = it.cardMat.map; U.uThr.value = it.cardMat.alphaTest || 0.5; U.uC.value.copy(it.C); U.uRad.value = it.r;
    tmp.viewport.set(0, 0, TS, TS); renderer.setRenderTarget(tmp); renderer.clear(true, true, false);
    Object.assign(cam, { left: -it.r, right: it.r, top: it.r, bottom: -it.r, near: 0.01, far: it.r * 4 }); cam.updateProjectionMatrix();
    const tsS = it.ts * SS;
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      hoDec(i / (N - 1) * 2 - 1, j / (N - 1) * 2 - 1, d); hoBasis(d, R, Up);
      U.uR.value.copy(R); U.uU.value.copy(Up); U.uD.value.copy(d);
      cam.position.copy(it.C).addScaledVector(d, it.r * 2); cam.up.copy(Up); cam.lookAt(it.C); cam.updateMatrixWorld();
      tmp.viewport.set(i * tsS, j * tsS, tsS, tsS); renderer.setRenderTarget(tmp); renderer.render(scene, cam);
    }
    for (const t of atlas.textures) t.mipmapsAutoUpdate = n == items.length - 1; // (the mips once, after the last kind)
    dsMat.uniforms.uBlk.value = it.b; atlas.viewport.set(it.x, it.y, it.b, it.b); renderer.setRenderTarget(atlas); renderer.render(dsScene, cam);
    it.rect = [it.x / W, it.y / H, it.ts / W, it.ts / H];
  });
  renderer.setRenderTarget(keep.rt); renderer.setClearColor(keep.cc, keep.ca); renderer.autoClear = keep.ac;
  tmp.dispose(); mTrunk.dispose(); mCards.dispose(); dsMat.dispose(); dsQuad.geometry.dispose();
  if (typeof window != 'undefined') window.__impMs = performance.now() - t0;
  if (QP.has('impdbg')) console.log('IMPOSTOR baked ' + items.length + ' kinds in ' + (performance.now() - t0).toFixed(0) + ' ms, atlas ' + W + 'x' + H + ' (' + (W * H * 8 * 4 / 3 / 1e6).toFixed(0) + ' MB with mips); ' + items.map(it => (it.form || '?') + ' r' + it.r.toFixed(1) + ' t' + it.ts).join(', '));
  return { atlas, items };
}

// ---- run time ------------------------------------------------------------------------------------------------------------------
const VPARS = `attribute vec4 ia, ib, ic; varying vec4 vIA_, vIB_, vIC_, vID_, vIE_, vNX_, vNY_; varying vec3 vNZ_; vec3 impSh_;
${HO_GLSL}
/* where the eye's ray through this corner of the quad meets the plane of the view at cell c, in that view's tile */
/* (zw: how far that uv moves per unit of baked depth, for the parallax: the ray's slant against the view's own direction) */
vec4 impUV_(vec2 c, vec3 C, float r, vec3 P, vec3 w) { vec3 d = hoDec_(c / ${NM1} * 2. - 1.), R, U; hoBasis_(d, R, U); float wd = dot(w, d); vec3 X = P + w * (dot(C - P, d) / wd) - C; return vec4(vec2(dot(X, R), dot(X, U)) / (2. * r) + .5, vec2(dot(w, R), dot(w, U)) / wd); }
`;
const VERT = `
#ifdef USE_INSTANCING
{ mat3 im_ = mat3(instanceMatrix);
  vec3 cl_ = inverse(im_) * ((inverse(modelMatrix) * vec4(cameraPosition, 1.)).xyz - instanceMatrix[3].xyz); /* the eye in the tree's own frame */
  vec3 C_ = ia.xyz; float r_ = ia.w;
  vec3 v_ = cl_ - C_; v_.y = max(v_.y, 0.); v_ = normalize(v_ + vec3(0., 1e-5, 0.)); /* (from below the tree's horizon: the horizon views) */
  vec2 g_ = (hoEnc_(v_) * .5 + .5) * ${NM1}, f0_ = clamp(floor(g_), 0., ${NM1} - 1.), fr_ = g_ - f0_, ca_; vec3 w_;
  if (fr_.x + fr_.y < 1.) { ca_ = f0_; w_ = vec3(1. - fr_.x - fr_.y, fr_.x, fr_.y); } else { ca_ = f0_ + 1.; w_ = vec3(fr_.x + fr_.y - 1., 1. - fr_.y, 1. - fr_.x); }
  vec2 cb_ = f0_ + vec2(1., 0.), cc_ = f0_ + vec2(0., 1.);
  vec3 R_, U_; hoBasis_(v_, R_, U_);
  /* the quad: no larger than the tree's upright bounding cylinder seen from here (about half the square round its sphere: half
     the overdraw), with a margin for what the neighbouring views still show */
  float uy_ = U_.y, uh_ = sqrt(max(0., 1. - uy_ * uy_)), m_ = .08 * r_, lo_ = max(-r_, min(ic.y * uy_, ic.z * uy_) - ic.x * uh_ - m_), hi_ = min(r_, max(ic.y * uy_, ic.z * uy_) + ic.x * uh_ + m_);
  vec3 P_ = C_ + R_ * position.x * min(r_, ic.x + m_) + U_ * mix(lo_, hi_, position.y * .5 + .5), wv_ = normalize(P_ - cl_);
  vec4 ua_ = impUV_(ca_, C_, r_, P_, wv_), ub_ = impUV_(cb_, C_, r_, P_, wv_), uc_ = impUV_(cc_, C_, r_, P_, wv_);
  vIA_ = vec4(ua_.xy, ub_.xy); vIB_ = vec4(uc_.xy, ib.zw); vIE_ = vec4(ua_.zw, ub_.zw);
  vIC_ = vec4(ib.xy + ca_ * ib.zw, ib.xy + cb_ * ib.zw); vID_ = vec4(ib.xy + cc_ * ib.zw, w_.xy);
  mat3 vm_ = mat3(viewMatrix * modelMatrix); /* the baked normal to view space (inverse transpose of the instance's stretch) */
  vNX_ = vec4(vm_ * (im_[0] / dot(im_[0], im_[0])), uc_.z); vNY_ = vec4(vm_ * (im_[1] / dot(im_[1], im_[1])), uc_.w); vNZ_ = vm_ * (im_[2] / dot(im_[2], im_[2]));
  transformed = P_;
  /* the sun's shadow (from hills, cliffs, near trees) looked up over a smaller copy of the quad set out on the tree's sunward side,
     so a far crown is shaded in a soft piece, never by the ground it stands in */
  impSh_ = (modelMatrix * instanceMatrix * vec4(C_ + (P_ - C_) * .6, 1.)).xyz + normalize(uSun) * r_ * length(im_[1]) * .6; }
#endif
vG_ = 0.;`;
const FPARS = `varying vec4 vIA_, vIB_, vIC_, vID_, vIE_, vNX_, vNY_; varying vec3 vNZ_; uniform sampler2D uImpA, uImpB; uniform vec2 uImpPx; uniform float uImpPar; vec3 impN_ = vec3(0., 1., 0.);
/* one view: its uv walked along the eye's ray to where the ray meets the baked surface (depth parallax), so the three views agree
   on where each clump is instead of showing it three times */
void impS_(vec2 u0, vec2 p, vec2 o, float w, float lod, vec2 ts, inout vec4 A, inout vec4 B) { if (w <= 0.) return; vec2 u = u0;
  for (int k = 0; k < ${PIT}; k++) u = u0 + p * (textureLod(uImpB, o + clamp(u, 0., 1.) * ts, lod).a - .5) * uImpPar;
  if (min(u.x, u.y) < 0. || max(u.x, u.y) > 1.) return; vec2 t = o + u * ts; A += textureLod(uImpA, t, lod) * w; B += textureLod(uImpB, t, lod) * w; }
`;
const DIFFUSE = `
{ vec2 ts_ = vIB_.zw, dx_ = dFdx(vIA_.xy) * ts_ * uImpPx, dy_ = dFdy(vIA_.xy) * ts_ * uImpPx;
  float lod_ = clamp(.5 * log2(max(dot(dx_, dx_), dot(dy_, dy_))), 0., 3.); /* (from the unshifted uv; capped so no tile bleeds into the next) */
  vec4 A_ = vec4(0.), B_ = vec4(0.);
  vec3 wt_ = vec3(vID_.zw, 1. - vID_.z - vID_.w);
  impS_(vIA_.xy, vIE_.xy, vIC_.xy, wt_.x, lod_, ts_, A_, B_); impS_(vIA_.zw, vIE_.zw, vIC_.zw, wt_.y, lod_, ts_, A_, B_); impS_(vIB_.xy, vec2(vNX_.w, vNY_.w), vID_.xy, wt_.z, lod_, ts_, A_, B_);
  float a_ = max(A_.a, 1e-4); vec3 al_ = A_.rgb / a_; diffuseColor.rgb = al_ * al_;
  impN_ = normalize(B_.rgb / a_ * 2. - 1. + vec3(0., .002, 0.)); /* (never a zero vector, where opposed normals average out) */
  diffuseColor.a = A_.a * (1. + .3 * lod_); /* (far off the coverage averages out in the mips: the crown fills in rather than thinning) */${qn('impquad', 0) ? ' diffuseColor = vec4(mix(vec3(.6, .1, .1), diffuseColor.rgb, step(.5, diffuseColor.a)), 1.);' : ''} /* (?impquad: the quads shown) */
}`;
// the leaf cards' light (clumpCardMat): soft, creamy crowns, the shaded side glowing with the light through the leaves
const LIGHT = `
  reflectedLight.indirectDiffuse *= mix(vec3(.7, .8, .76), vec3(.86, .66, .5), smoothstep(.0, .3, diffuseColor.r - diffuseColor.g)); reflectedLight.indirectDiffuse += diffuseColor.rgb * vec3(.16, .18, .13); reflectedLight.directDiffuse *= vec3(1.3, 1.22, .92);
` + TRANSLUCENT.replace('* .35 *', '* 1.05 *');

export function impostorMaterial(atlas) {
  return patch(new T.MeshStandardMaterial({ alphaTest: qn('impa', 0.5), alphaToCoverage: true, roughness: 0.95 }), {
    key: 'impostor', uniforms: { uImpA: { value: atlas.textures[0] }, uImpB: { value: atlas.textures[1] }, uImpPx: { value: new T.Vector2(atlas.width, atlas.height) }, uImpPar: { value: qn('imppar', 1) } },
    vpars: VPARS, fpars: FPARS, vert: VERT, diffuse: DIFFUSE, light: LIGHT,
    frag: s => { s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\n normal = normalize(vNX_.xyz * impN_.x + vNY_.xyz * impN_.y + vNZ_ * impN_.z);');
      s.vertexShader = s.vertexShader.replace('#include <shadowmap_vertex>', '#include <shadowmap_vertex>\n#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0\n vDirectionalShadowCoord[0] = directionalShadowMatrix[0] * vec4(impSh_, 1.);\n#endif'); },
  });
}
export function impostorGeometry() { return new T.PlaneGeometry(2, 2); }

// the far woods: every tree of the given kinds beyond D of the eye drawn as an impostor, one mesh per sector of the ring (as veg.js'
// inst, so the detail switch of nearMeshes changes both versions together)
export function impostorWoods(renderer, scene, kinds, nearMeshes, D, NK = 24) {
  const { atlas, items } = bakeImpostors(renderer, kinds.map(k => ({ trunk: k.trunk, cards: k.cards, cardMat: k.cardMat, form: k.form })));
  const mat = impostorMaterial(atlas), base = impostorGeometry(); let ext = 0; for (const it of items) ext = max(ext, it.C.length() + it.r);
  const bk = [...Array(NK)].map(() => []);
  kinds.forEach((k, ki) => { for (const mm of k.list) { const e = mm.elements; bk[(((floor(Math.atan2(e[12], -e[13]) / TAU * NK) % NK) + NK) % NK)].push([mm, items[ki]]); } });
  const meshes = [];
  bk.forEach((b, s) => { if (!b.length) return;
    const g = new T.BufferGeometry(); g.setIndex(base.index); g.setAttribute('position', base.attributes.position); g.setAttribute('uv', base.attributes.uv); g.setAttribute('normal', base.attributes.normal);
    const ia = new Float32Array(b.length * 4), ib = new Float32Array(b.length * 4), ic = new Float32Array(b.length * 4);
    b.forEach(([, it], i) => { ia.set([it.C.x, it.C.y, it.C.z, it.r], i * 4); ib.set(it.rect, i * 4); ic.set(it.cyl, i * 4); });
    g.setAttribute('ia', new T.InstancedBufferAttribute(ia, 4)); g.setAttribute('ib', new T.InstancedBufferAttribute(ib, 4)); g.setAttribute('ic', new T.InstancedBufferAttribute(ic, 4));
    g.boundingSphere = new T.Sphere(new T.Vector3(), ext); g.boundingBox = new T.Box3(new T.Vector3(-ext, -ext, -ext), new T.Vector3(ext, ext, ext));
    const x = new T.InstancedMesh(g, mat, b.length); b.forEach(([mm], i) => x.setMatrixAt(i, mm)); x.castShadow = false; x.receiveShadow = true; scene.add(x); meshes.push(x);
    nearMeshes.push({ m: x, t: (s + 0.5) / NK * TAU, z: 0, hz: HW, d: -D, ha: 0 }); });
  if (QP.has('impview')) { // (debug: one kind's block of the atlas, albedo over coverage and normal, laid over the page)
    const it = items[qn('impview', 0)], w = it.b, cv = document.createElement('canvas'); cv.width = w * 2; cv.height = w; Object.assign(cv.style, { position: 'fixed', left: 0, top: 0, zIndex: 99, width: w + 'px', height: w / 2 + 'px' }); const cx = cv.getContext('2d');
    for (let ti = 0; ti < 2; ti++) { const px = new Uint8Array(w * w * 4); renderer.readRenderTargetPixels(atlas, it.x, it.y, w, w, px, undefined, ti); const im = cx.createImageData(w, w);
      for (let yy = 0; yy < w; yy++) for (let xx = 0; xx < w; xx++) { const s = ((w - 1 - yy) * w + xx) * 4, d = (yy * w + xx) * 4, a = ti ? 255 : px[s + 3]; for (let c = 0; c < 3; c++) im.data[d + c] = ti ? px[s + c] : (a ? px[s + c] / a * 255 : 0) * (a / 255) + 60 * (1 - a / 255); im.data[d + 3] = 255; }
      cx.putImageData(im, ti * w, 0); } document.body.appendChild(cv); }
  if (QP.has('impoff')) for (let i = nearMeshes.length - 1; i >= 0; i--) if (meshes.includes(nearMeshes[i].m)) { nearMeshes[i].m.visible = false; nearMeshes.splice(i, 1); } // (debug: no far broadleaf trees at all, to time what they cost)
  if (QP.has('impall')) { // (debug: the impostors at every distance, the near trees of these kinds hidden, to compare them up close)
    const gs = new Set(kinds.flatMap(k => [k.trunk, k.cards])); for (let i = nearMeshes.length - 1; i >= 0; i--) { const n = nearMeshes[i]; if (meshes.includes(n.m) || gs.has(n.m.geometry)) { n.m.visible = meshes.includes(n.m); nearMeshes.splice(i, 1); } } }
  return { atlas, items, meshes, mat };
}
