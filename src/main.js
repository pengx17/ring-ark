import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { LOW, R, HW, EYE, PI, TAU, WATER, ALPHA, sin, cos, abs, max, min, hypot, floor, sm, lerp, clamp, wrap, P, AX, AY, AZ, U, patch, frame, SWAY, TRANSLUCENT } from './common.js';
import { terrainCheck, reportText } from './check.js';
import { buildWonder } from './wonder.js';
import { TRAILS, buildTerrain, buildWater, foamTex, REFL, waterLevel, biome, terrain, ground, sites, pathZ, riverZ, riverW, TD, STEPS, riverLift, gorgeM } from './terrain.js';
import { buildWorld } from './build.js';
import { buildVeg } from './veg.js';
import { buildSky } from './sky.js';
import * as TX from './tex.js';
import { makeAudio } from './audio.js';
import { buildLife } from './life.js';
import { loadModels } from './models.js';
import { leafTex, bambooLeafMat, clumpCardMat } from './trees.js';

const Q = new URLSearchParams(location.search), qn = (k, d) => Q.has(k) ? parseFloat(Q.get(k)) : d;
const hud = document.getElementById('hud'), intro = document.getElementById('intro'), prog = document.getElementById('prog');
let stage = 0; const barEl = document.querySelector('#bar u');
const tick = s => new Promise(r => { prog.textContent = s; intro.style.setProperty('--p', Math.min(1, ++stage / 9)); setTimeout(r, 30); });

async function main() {
  const renderer = new T.WebGLRenderer({ antialias: false, reversedDepthBuffer: !Q.has('norev'), powerPreference: 'high-performance' });
  let dynK = qn('rs', 1); // render scale chosen at run time from the measured frame time
  // render at the screen's real resolution (up to 2x and 4K worth of pixels); the adaptive scale below lowers it only when frames run long
  const basePR = () => min(devicePixelRatio, qn('dpr', 2), Math.sqrt(qn('maxpx', LOW ? 0.85e6 : 8.3e6) / (innerWidth * innerHeight))), pixRatio = () => dynK * basePR();
  // UPS: when the scale is lowered, the canvas stays at full resolution and the frame is upscaled into it by our own pass (see upPass),
  // not stretched by the browser
  const UPS = qn('ups', 1) > 0; let upPass = null;
  renderer.setPixelRatio(qn('ups', 1) > 0 ? basePR() : pixRatio());
  if (Q.has('stats')) renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = T.PCFSoftShadowMap;
  const LOOK = (Q.get('look') || '').includes(',') ? 1 : qn('look', 1); U.uLook.value = LOOK; // ?look=x,y,z is the fly camera's target, not the look switch
  U.uPaint.value = qn('paint', qn('sty', 1) >= 1 ? 1 : 0);
  renderer.toneMapping = qn('agx', 0) ? T.AgXToneMapping : T.ACESFilmicToneMapping;
  document.body.prepend(renderer.domElement);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(68, 1, 0.35, 15000);
  scene.fog = new T.FogExp2(0x000000, 0.00125);

  await tick('载入贴图');
  const loader = new T.TextureLoader(), tex = {}, aniso = renderer.capabilities.getMaxAnisotropy();
  await Promise.all(Object.entries(TX).map(async ([k, url]) => {
    const t = await loader.loadAsync(url); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = min(8, aniso);
    if (k.endsWith('_c')) t.colorSpace = T.SRGBColorSpace; tex[k] = t;
  }));

  const foam = foamTex();
  const S = (o, p) => patch(new T.MeshStandardMaterial(o), p);
  // The Witness look (sty 1) uses no surface textures: walls, timber, roofs and paving are plain colour, the life in them from the light.
  // Each photo texture is replaced by its own average colour, so every surface keeps its tone (the ship's outer metal keeps its maps)
  const PLAIN = qn('sty', 1) == 1 && !qn('tex', 0), avgC = {}, avgOf = t => { if (!t || !t.image) return new T.Color(1, 1, 1); const k = t.uuid; if (avgC[k]) return avgC[k];
    const c = document.createElement('canvas'); c.width = c.height = 16; const x = c.getContext('2d'); x.drawImage(t.image, 0, 0, 16, 16); const d = x.getImageData(0, 0, 16, 16).data; let r = 0, g = 0, b = 0; for (let i = 0; i < d.length; i += 4) { r += d[i]; g += d[i + 1]; b += d[i + 2]; }
    return avgC[k] = new T.Color().setRGB(r / 256 / 255, g / 256 / 255, b / 256 / 255, T.SRGBColorSpace); };
  const plain = (m, p = {}) => { if (!PLAIN || p.real) return [m, p]; const c = avgOf(m.map); const q = { ...m, color: (m.color ? new T.Color(m.color) : new T.Color(1, 1, 1)).multiply(c) }; for (const k of ['map', 'normalMap', 'roughnessMap', 'aoMap']) delete q[k]; return [q, { ...p, macro: 'mix(vec3(.95, .97, 1.03), vec3(1.05, 1.01, .94), smoothstep(.25, .75, vn_(vWp * .12 + 3.))) * (.93 + .07 * smoothstep(.2, .8, vn_(vWp * .45 + 9.)))' }]; }; // (plain colour, but never dead flat: a slow drift of warm and cool over a wall, a faint unevenness across it)
  const pbr = (n, o = {}, p = { macro: true }) => { const m = { map: tex[n + '_c'], normalMap: tex[n + '_n'], roughness: 1, vertexColors: true, ...o }; if (tex[n + '_r']) m.roughnessMap = tex[n + '_r']; if (tex[n + '_a']) { m.aoMap = tex[n + '_a']; m.aoMapIntensity = o.aoMapIntensity ?? 0.85; } return S(...plain(m, p)); };
  for (const k of ['c', 'n', 'r', 'a']) tex['stone_' + k].repeat.set(1, 2);
  for (const k of ['c', 'n', 'r']) tex['slab_' + k].repeat.set(1, 2);
  const mats = {
    bamleaf: bambooLeafMat(true),
    bamcard: clumpCardMat(7), // (the village clumps' soft canopy: merged world-space, so the unswayed kind)
    ivy: S({ map: (tex.leafCluster = leafTex(tex)), alphaTest: 0.42, alphaToCoverage: true, vertexColors: true, roughness: 0.8, side: T.DoubleSide }),
    plaster: pbr('plaster', { aoMapIntensity: 0.7 }),
    lime: pbr('lime', { normalScale: new T.Vector2(0.6, 0.6) }, {}),
    slab: pbr('slab', { color: new T.Color(1.15, 1.15, 1.12) }),
    wood: pbr('plank', { side: T.DoubleSide }),
    beam: pbr('beam', { aoMapIntensity: 0.75 }),
    siding: pbr('siding'),
    bark: S(...plain({ map: tex.bark_c, normalMap: tex.bark_n, roughness: 0.95, vertexColors: true, color: 0x8a7a6a })),
    roof: pbr('roof', { roughness: 1.6 }, { key: 'roof', macro: true, diffuse: `if (uPaint > .5) { float hg_ = 260. - length(vWp.xy), rw_ = fract(hg_ * 2.6 + (vn_(vWp * 1.5) - .5) * .12); diffuseColor.rgb = mix(vec3(.15, .155, .168), vec3(.18, .185, .198), smoothstep(.3, .7, vn_(vWp * .08 + 4.))) * (1. - .22 * smoothstep(.62, .95, rw_)); }` /* (soft courses of tiles and a slow drift of tone: no hard two-tone patches) */ }),
    roofD: pbr('roof', { roughness: 1.6, side: T.DoubleSide }),
    shingle: pbr('shingle', { roughness: 1.3 }),
    turf: S(...plain({ map: tex.grass_c, normalMap: tex.grass_n, roughness: 1, vertexColors: true }, { macro: true })),
    stone: pbr('stone', { aoMapIntensity: 0.9, color: new T.Color(0.8, 0.8, 0.76) }),
    ashlar: S(...plain({ map: tex.pave_c, normalMap: tex.pave_n, roughness: 0.92, vertexColors: true, color: new T.Color(1.25, 1.25, 1.22) }, { macro: true })),
    paint: S({ roughness: 0.6, vertexColors: true, side: T.DoubleSide }),
    tower: S({ roughness: 0.75, vertexColors: true }), // (the spoke towers, single-sided: the double-sided paint lit their outside as if from within, a black chimney)
    fall: patch(new T.MeshLambertMaterial({ color: 0xe4f1f4, map: foam, transparent: true, depthWrite: false, side: T.DoubleSide, vertexColors: true }), { key: 'fall', noMist: true,
      diffuse: `{ vec2 u_ = vMapUv; float a_ = texture2D(map, vec2(u_.y * 1.4 + uTime * .55, u_.x * 1.3)).r * .55 + texture2D(map, vec2(u_.y * 3.1 + uTime * .95, u_.x * 2.7 + .3)).r * .45;
        float b_ = texture2D(map, vec2(u_.y * .7 + uTime * .32, u_.x * .6 + .7)).r;
        float ed_ = smoothstep(0., .14, u_.x) * smoothstep(1., .86, u_.x);
        diffuseColor = vec4(vec3(.72, .84, .88) + .28 * a_, clamp((.35 + .75 * a_) * (.55 + .6 * b_), 0., 1.) * ed_ * vColor.r); }`,
      light: 'reflectedLight.indirectDiffuse *= 1.5;' }),
    cloth: S(...plain({ normalMap: tex.plaster_n, roughness: 0.95, vertexColors: true, side: T.DoubleSide })),
    metal: pbr('hull', { metalnessMap: tex.hull_m, metalness: 0.7, aoMapIntensity: 0.75, color: new T.Color(1.15, 0.82, 0.48) }, { macro: true, real: true }),
    hull: pbr('hull', { metalnessMap: tex.hull_m, metalness: 0.65, aoMapIntensity: 0.75, side: T.DoubleSide, color: new T.Color(1.1, 0.78, 0.45) }, { macro: true, real: true }),
    metalDark: PLAIN ? S({ vertexColors: true, roughness: 0.95, color: new T.Color(0.2, 0.17, 0.14) }) : pbr('iron', { metalness: 0.7, roughness: 1, color: new T.Color(0.5, 0.38, 0.24) }, { macro: true, real: true }),
    frameNS: null,
    strut: pbr('iron', { metalness: 0.1, roughness: 0.9, normalScale: new T.Vector2(0.3, 0.3), color: new T.Color(0.62, 0.58, 0.52) }, { macro: true, real: true }), // (sty 1: matte, in the painted light: the sun glinting off it at a grazing angle bloomed into a white glare)
    frame: PLAIN ? S({ vertexColors: true, roughness: 0.95, color: new T.Color(0.16, 0.15, 0.14) }) : pbr('iron', { metalness: 0.85, roughness: 0.75, color: new T.Color(1.5, 1.05, 0.55) }, { macro: true, real: true }), // (sty 1: the glazing bars in the painted light and the air: a soft bronze, no glinting sun on polished metal, and far bars melt into the haze)
    winLit: S({ color: 0x2a3a48, metalness: 0.3, emissive: new T.Color(1, 0.62, 0.28), emissiveIntensity: 2.8, roughness: 0.1, vertexColors: true }, { night: true }),
    winDark: S({ color: qn('sty', 1) >= 1 ? 0x2b2622 : 0x2a3a48, roughness: qn('sty', 1) >= 1 ? 0.7 : 0.08, metalness: qn('sty', 1) >= 1 ? 0 : 0.2, vertexColors: true }),
    lampGlow: S({ color: 0xcbb890, emissive: new T.Color(1, 0.7, 0.35), emissiveIntensity: 3.2, vertexColors: true }, { night: true }),
    strip: S({ color: 0x111111, emissive: new T.Color(0.7, 0.88, 1), emissiveIntensity: qn('sty', 1) == 1 ? 0.45 : 1.3, vertexColors: true }), // (sty 1: a faint line of light, not a glare across the sky)
    beacon: S({ color: 0x111111, emissive: new T.Color(1, 0.9, 0.6), emissiveIntensity: 30, vertexColors: true }, { night: true }),
    nav: S({ color: 0x111111, emissive: new T.Color(1, 0.15, 0.1), emissiveIntensity: 20, vertexColors: true }),
    glass: patch(new T.MeshPhysicalMaterial({ color: 0xbfe0ff, roughness: 0.18, metalness: 0, transparent: true, opacity: 0.1, side: T.DoubleSide, depthWrite: false, envMapIntensity: 0.45, vertexColors: true }), { key: 'glass', noMist: 0, light: 'reflectedLight.directSpecular *= smoothstep(-.05, .25, e_); reflectedLight.directDiffuse *= smoothstep(-.05, .25, e_);', diffuse: qn('skyveil', 0) ? `diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.5, .64, .84), .8 * uCamDay * uPaint); diffuseColor.a = mix(diffuseColor.a, ${qn('skyveil', 0.34).toFixed(2)}, uCamDay * uPaint);` : '' }), // (by day the glazing carries the sunlit air of the drum: a soft blue sky veil over the black of space, as a sky stands behind the land in The Witness)
  };

  mats.frameNS = qn('fm', 0) ? mats.strut : mats.frame; if (qn('ng', 0)) mats.glass.visible = false;
  await tick('载入模型');
  const MD = await loadModels();
  await tick('生成地形');
  buildTerrain(scene, tex);
  const water = buildWater(scene, tex, foam);
  await tick('建造村落与船体');
  const world = buildWorld(scene, mats);
  const wonder = buildWonder(scene, mats, world.lamps, world.smokes);
  const reflBase = new Set(scene.children);
  for (const [name, list] of Object.entries(world.props)) { if (!list.length) continue; const im = new T.InstancedMesh(MD[name].geo, MD[name].mat, list.length); list.forEach((mm, i) => im.setMatrixAt(i, mm)); im.castShadow = im.receiveShadow = true; scene.add(im); }
  if (world.meshes.glass) world.meshes.glass.renderOrder = 3;
  await tick('种植植被');
  const updateGrass = buildVeg(scene, tex, world.colliders, world.blocked, MD, renderer);
  if (Q.has('hgrid')) { const [t0, t1] = Q.get('hgrid').split(',').map(Number), rows = []; for (let z = -84; z <= 84; z += 6) { let row = (z + '').padStart(4) + ' '; for (let t = t0; t <= t1 + 1e-9; t += 6 / R) { const h = terrain(t, z) - waterLevel(t, z); row += h < 0 ? ' ~' : h > 99 ? '##' : String(Math.round(h)).padStart(2); } rows.push(row); } console.log('HGRID ' + t0 + '..' + t1 + ' step 6m\n' + rows.join('\n')); }
  if (Q.has('prof')) { const tp = qn('prof', 0); const hs = []; const pz0 = pathZ(tp); for (let z = pz0 - 4; z < pz0 + 16; z += 0.5) hs.push(terrain(tp, z).toFixed(2)); hs.unshift('pz=' + pz0.toFixed(1)); console.log('PROF ' + hs.join(' ')); }
  if (Q.has('tcheck')) { let bt = 0, bz = 0, bh = -1; for (let t = 4.3; t < 4.8; t += 0.004) for (let z = -80; z < 80; z += 2) { const h = terrain(t, z); if (h > bh) { bh = h; bt = t; bz = z; } } const hs = []; for (let q = -30; q < 30; q += 0.85) hs.push(terrain(bt + q / 260, bz).toFixed(1)); console.log('PROFILE ' + bt.toFixed(3) + ',' + bz + ' ' + hs.join(' ')); const rs = terrainCheck(world, updateGrass); console.log('TCHECK\n' + reportText(rs)); console.log('LANDMARKS ' + JSON.stringify(world.LANDMARKS)); console.log('TRAILS ' + TRAILS.map(tr => tr.pts[0].map(v => v.toFixed(2)).join(',') + '->' + tr.summit.map(v => v.toFixed(2)).join(',') + ' n=' + tr.pts.length).join(' / ')); window.__tcheck = rs; }
  await tick('点亮星空');
  const { sky, sun: sunSprite, starMat } = buildSky(scene);
  for (const o of [sky, sunSprite]) if (o) reflBase.add(o);
  const life = buildLife(scene, world.smokes);
  const _rx = new T.Matrix4();
  const raftBoat = new T.Mesh(life.raftGeo, life.boatMat); raftBoat.visible = false; raftBoat.castShadow = true; scene.add(raftBoat);

  const glowMesh = null;
  // drifting dust motes around the camera
  const motes = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uCamDay: U.uCamDay, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float uTime, uPx; varying float vA;
      void main(){ vec3 p = position + uTime * vec3(.12, .05, .09) * (fract(position.yzx * .37) - .3) * 3.;
        p = mod(p - cameraPosition + 14., 28.) - 14. + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; float d = -mv.z;
        gl_PointSize = uPx * clamp(26. / d, 1., 5.); vA = smoothstep(14., 9., d) * smoothstep(.4, 1.5, d); }`,
    fragmentShader: `uniform float uCamDay; varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .82, .55) * smoothstep(.5, 0., d) * vA * (.05 + .3 * uCamDay), 1.); }`,
  }));
  { const a = new Float32Array(900 * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 28; motes.geometry.setAttribute('position', new T.BufferAttribute(a, 3)); }
  motes.frustumCulled = false; if (qn('motes', 0)) scene.add(motes); // (off: specks of dust read as noise, white pinholes in a dark crown)
  // air glow: a thin atmosphere that turns the sky blue by day, amber toward the low sun, and clears to stars at night
  const air = new T.Mesh(new T.SphereGeometry(5200, 32, 16), new T.ShaderMaterial({
    uniforms: { uSun: U.uSun, uCamDay: U.uCamDay, uUp: { value: new T.Vector3(0, 1, 0) }, uE: { value: 0 } }, side: T.BackSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); }',
    fragmentShader: `uniform vec3 uSun, uUp; uniform float uCamDay, uE; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = dot(d, uUp), s = max(dot(d, uSun), 0.);
        float hz = exp(-abs(h) * 2.6);
        vec3 day = mix(vec3(.03, .07, .1), vec3(.16, .26, .28), hz);
        float low = 1. - smoothstep(.05, .5, uE);
        vec3 dusk = mix(vec3(.9, .42, .16), vec3(1., .72, .4), pow(s, 4.)) * (pow(s, 3.) * .9 + hz * .35);
        vec3 c = day * uCamDay * (1. - .55 * low) + dusk * low * smoothstep(-.2, .05, uE) + vec3(1., .8, .55) * (pow(s, 8.) * .14 + pow(s, 64.) * .5 + pow(s, 600.) * 2.) * smoothstep(-.1, .1, uE);
        float a = clamp(uCamDay * .22 + low * .5 * smoothstep(-.2, .05, uE) * (pow(s, 3.) + hz * .4), 0., .93);
        gl_FragColor = vec4(c, a); }`,
  }));
  air.frustumCulled = false; air.renderOrder = -5; scene.add(air);
  // lights
  const amb = new T.AmbientLight(0xc8d4e6, 1.15); scene.add(amb);
  const sun = new T.DirectionalLight(0xfff0dc, 6.2); sun.castShadow = true;
  const SM = qn('sm', LOW ? 1024 : 4096), SH = qn('sh', LOW ? 150 : 85); sun.shadow.mapSize.set(SM, SM);
  Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 50, far: 1500 });
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = SH < 100 ? 0.04 : 0.07; sun.shadow.radius = 1.6; sun.shadow.blurSamples = 12; // soft-edged shadows, so a crown's shadow is a soft pool, not a scatter of specks
  scene.add(sun, sun.target);
  const hubLight = new T.PointLight(0xffd29a, 0.3, 0, 0); scene.add(hubLight);
  const boatLight = new T.PointLight(0xffc78a, 0, 45, 1.1); scene.add(boatLight); boatLight.layers.enable(1);
  const pool = [0, 1, 2, 3].map(() => { const l = new T.PointLight(0xffc78a, 0, 22, 1.6); scene.add(l); return l; });
  let plOn = true, plOff = -1e9;

  // colliders -> bins
  const NB = 128, bins = [...Array(NB)].map(() => []);
  for (const c of world.colliders) { const rr = (c.rr || c.r) + 1, b0 = floor((c.t - rr / R) / TAU * NB), b1 = floor((c.t + rr / R) / TAU * NB); for (let b = b0; b <= b1; b++) bins[((b % NB) + NB) % NB].push(c); }

  // post
  // the scene alone is drawn with MSAA (into sceneRT); the post chain runs on plain targets, so no full-screen pass pays for four
  // samples a pixel and a resolve (at a Retina screen's 5-6 million pixels that was most of the frame)
  const SSR = qn('ssr', LOW ? 0 : 1); // the water pass reads the scene depth (contact foam); in the painted look it does not trace reflections
  const sceneRT = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: LOW ? 0 : qn('msaa', 4) });
  if (SSR) sceneRT.depthTexture = new T.DepthTexture(1, 1, T.FloatType);
  const rt = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 0 });
  const composer = new EffectComposer(renderer, rt);
  const copy = new FullScreenQuad(new T.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = texture2D(t, vUv); }' }));
  if (SSR) { water.layers.set(1); for (const l of [amb, sun, hubLight, ...pool]) l.layers.enable(1); } // water is drawn after everything else, so its shader can read the finished frame's colour and depth
  { const sp = new Pass(); sp.needsSwap = true; sp.setSize = (w, h) => sceneRT.setSize(w, h);
    sp.render = (rnd, wb) => {
      rnd.setRenderTarget(sceneRT); rnd.clear(); rnd.render(scene, cam);
      if (SSR) { REFL.sc.value = sceneRT.texture; REFL.sd.value = sceneRT.depthTexture; REFL.res.value.set(wb.width, wb.height); REFL.ssr.value = qn('ssrdbg', 0) ? 2 : 1;
        REFL.svp.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); REFL.nf.value.set(cam.near, cam.far, renderer.capabilities.reversedDepthBuffer ? 1 : 0); }
      rnd.setRenderTarget(wb); rnd.clear(); copy.material.uniforms.t.value = sceneRT.texture; copy.render(rnd);
      if (SSR) { const ac = rnd.autoClear; rnd.autoClear = false; cam.layers.set(1); rnd.render(scene, cam); cam.layers.set(0); rnd.autoClear = ac; } };
    composer.addPass(sp); }
  const noAO = [water, world.meshes.glass, sky, ...scene.children.filter(o => o.material && (o.material.blending == T.AdditiveBlending || o.material.alphaTest > 0)), world.meshes.fall, ...life.noAO].filter(Boolean);
  // screen-space AO for the contact shade at the foot of walls, rocks and trunks. The foliage cards are hidden from it (their flat quads
  // are not the shapes they draw), so where a card stands in front of what the AO saw, the AO is not applied: the scene's depth is
  // copied out (it cannot be read while its target is drawn to) and compared with the AO's own
  const dRT = new T.WebGLRenderTarget(1, 1, { type: T.FloatType, format: T.RedFormat, depthBuffer: false });
  const dCopy = new FullScreenQuad(new T.ShaderMaterial({ uniforms: { t: REFL.sd }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }', fragmentShader: 'uniform sampler2D t; varying vec2 vUv; void main(){ gl_FragColor = vec4(texture2D(t, vUv).r, 0., 0., 1.); }' }));
  class AO extends GTAOPass { setSize(w, h) { super.setSize(Math.ceil(w / 2), Math.ceil(h / 2)); } /* (at half size: a soft contact shade needs no more, and the AO costs a quarter) */
    render(rnd, wb, rb, ...a) { const m = this.blendMaterial.uniforms; m.uM.value = REFL.sd.value ? 1 : 0;
      if (REFL.sd.value) { if (dRT.width != rb.width || dRT.height != rb.height) dRT.setSize(rb.width, rb.height); rnd.setRenderTarget(dRT); dCopy.render(rnd); m.uNF.value.set(cam.near, cam.far); }
      const hid = [...new Set([...noAO, ...scene.children.filter(o => o.userData.noAO), ...updateGrass.nearMeshes.filter(n => n.d < 0 && n.m.visible).map(n => n.m)])]; /* (each once: a mesh listed twice would be restored hidden) */ /* (the far versions of the trees too: at half resolution and that range the AO shows nothing) */ /* (and the grass: a second pass over millions of blades for no visible contact shade) */
      for (const o of hid) { o._v = o.visible; o.visible = false; } super.render(rnd, wb, rb, ...a); for (const o of hid) o.visible = o._v; } }
  if (qn('ao', LOW ? 0 : 1)) {
    const ao = new AO(scene, cam, 2, 2);
    ao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.4, thickness: qn('aot', 0.5), /* (only what lies within half a metre in depth shades a surface: a thin culm a metre in front of another casts no dark seam down it) */ scale: 1.15, samples: 16, distanceFallOff: 1, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 8, radiusExponent: 1.5, rings: 3, samples: 16 });
    Object.assign(ao.blendMaterial.uniforms, { tSD: { value: dRT.texture }, tAD: { value: ao.depthTexture }, uM: { value: 0 }, uNF: { value: new T.Vector2(0.1, 1000) } });
    ao.blendMaterial.fragmentShader = `uniform float intensity, uM; uniform sampler2D tDiffuse, tSD, tAD; uniform vec2 uNF; varying vec2 vUv;
      float lz(float d) { return ${renderer.capabilities.reversedDepthBuffer ? 'uNF.x * uNF.y / (uNF.x + d * (uNF.y - uNF.x))' : 'uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x))'}; } /* (the reversed depth buffer stores 1 at the near plane) */
      void main() { vec4 texel = texture2D(tDiffuse, vUv); float k = intensity; if (uM > .5) { float a = lz(texture2D(tAD, vUv).r), s = lz(texture2D(tSD, vUv).r); k *= step(a * .97 - .08, s) * step(s, a * 1.03 + .08); } /* (only where the half-size AO saw this same surface: no dark seam on the far side of an edge, where it saw the thing in front) */
        gl_FragColor = vec4(mix(vec3(1.), texel.rgb, k), texel.a); }`; ao.blendMaterial.needsUpdate = true;
    ao.blendIntensity = U.uPaint.value ? 0.8 : 0.95; composer.addPass(ao);
  }
  const rays = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uSunUv: { value: new T.Vector2(0.5, 0.5) }, uVis: { value: 0 }, uT: U.uTime },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSunUv; uniform float uVis, uT; varying vec2 vUv;
      void main(){
        vec3 base = texture2D(tDiffuse, vUv).rgb;
        if (uVis < .002) { gl_FragColor = vec4(base, 1.); return; }
        vec2 d = (uSunUv - vUv) / 64.; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(.06711056, .00583715))));
        vec2 uv = vUv + d * j * .3; vec3 acc = vec3(0.); float ill = 1.;
        for (int i = 0; i < 64; i++) { vec3 s = texture2D(tDiffuse, uv).rgb; float l = max(max(s.r, s.g), s.b); acc += min(s, vec3(14.)) * smoothstep(9., 16., l) * ill * smoothstep(.2, .06, distance(uv, uSunUv)); ill *= .976; uv += d; }
        gl_FragColor = vec4(base + acc / 64. * 2.2 * uVis * vec3(.95, .9, .82), 1.);
      }`,
  });
  if (!LOW && !U.uPaint.value) composer.addPass(rays); // light shafts only in the old look: in the painted look they read as stray streaks
  composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      bool ok(vec3 c){ return !(c.r != c.r || c.g != c.g || c.b != c.b || min(c.r, min(c.g, c.b)) < 0. || max(c.r, max(c.g, c.b)) > 6.5e4); }
      void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; if (ok(c)) { gl_FragColor = vec4(min(c, vec3(64.)), 1.); return; }
        vec2 px = 1. / vec2(textureSize(tDiffuse, 0)); vec3 s = vec3(0.); float n = 0.;
        for (int i = -2; i <= 2; i++) for (int j = -2; j <= 2; j++) { vec3 q = texture2D(tDiffuse, vUv + vec2(i, j) * px * 2.).rgb; if (ok(q)) { s += min(q, vec3(64.)); n += 1.; } }
        gl_FragColor = vec4(n > 0. ? s / n : vec3(0.), 1.); }` })); // a NaN or negative pixel would otherwise be smeared across the screen by the bloom
  if (SSR && U.uPaint.value && qn('brush', 0)) { // (off: the user found the screen-wide smear wrong; the painted strokes are on the surfaces instead) // brushed paint: a Kuwahara filter (each pixel takes the mean of the calmest of four
    // quarters around it) turns texture noise and speckle into flat strokes of colour with crisp edges; its reach grows with
    // distance (from the scene depth), so the near ground stays crisp and the far land is laid in broad smears, like a painting
    composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null }, tDepth: REFL.sd, uNF: REFL.nf, uK: { value: qn('brush', 1) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform vec3 uNF; uniform float uK; varying vec2 vUv;
        float linZ(float d){ return uNF.z > .5 ? uNF.x * uNF.y / (uNF.x + d * (uNF.y - uNF.x)) : uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
        void main(){ vec2 ts = vec2(textureSize(tDiffuse, 0)), px = 1. / ts; float z = linZ(texture2D(tDepth, vUv).r);
          float rad = mix(1.0, 3.8, smoothstep(12., 240., z)) * uK * ts.y / 900.; // (a generalized Kuwahara: eight round sectors weighted by how calm each is, so strokes are soft-edged, not square)
          vec3 acc = vec3(0.); float ws = 0.;
          for (int k = 0; k < 8; k++) { float a0 = float(k) * .785398; vec3 m = vec3(0.); float l = 0., l2 = 0.;
            for (int i = 0; i < 3; i++) for (int j = 0; j < 2; j++) { float rr = (float(i) + 1.) / 3., a = a0 + (float(j) + .25) * .3927; vec3 c = min(texture2D(tDiffuse, vUv + vec2(cos(a), sin(a)) * rr * rad * px).rgb, vec3(8.)); float y = dot(c, vec3(.3, .59, .11)); m += c; l += y; l2 += y * y; }
            m /= 6.; l /= 6.; float v = max(0., l2 / 6. - l * l), w = 1. / pow(v * 600. + .03, 2.); /* the calmest sector dominates: edges stay sharp */ acc += m * w; ws += w; }
          vec3 best = acc / ws;
          gl_FragColor = vec4(best, 1.); }` }));
  }
  if (SSR && U.uPaint.value && qn('dsoft', 0)) { // the far land laid in softly, as a painter lays in the distance: a gentle, depth-weighted soft blur that grows
    // from nothing at ~40 m to a few pixels far off and mixes only with what lies at about the same depth (no halo of the near over the far)
    composer.addPass(new ShaderPass({ uniforms: { tDiffuse: { value: null }, tDepth: REFL.sd, uNF: REFL.nf, uK: { value: qn('dsoft', 0) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse, tDepth; uniform vec3 uNF; uniform float uK; varying vec2 vUv;
        float linZ(float d){ return uNF.z > .5 ? uNF.x * uNF.y / (uNF.x + d * (uNF.y - uNF.x)) : uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
        void main(){ vec2 ts = vec2(textureSize(tDiffuse, 0)), px = 1. / ts; float z = linZ(texture2D(tDepth, vUv).r); vec3 c0 = texture2D(tDiffuse, vUv).rgb;
          float rad = smoothstep(40., 260., z) * 2.6 * uK * ts.y / 945.; if (rad < .3) { gl_FragColor = vec4(c0, 1.); return; }
          vec3 acc = c0; float ws = 1.;
          for (int k = 0; k < 12; k++) { float a = float(k) * 2.39996, r = sqrt((float(k) + .5) / 12.) * rad; vec2 u = vUv + vec2(cos(a), sin(a)) * r * px; float zk = linZ(texture2D(tDepth, u).r), w = smoothstep(.25, .05, abs(zk - z) / z); acc += texture2D(tDiffuse, u).rgb * w; ws += w; }
          gl_FragColor = vec4(acc / ws, 1.); }` }));
  }
  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), qn('bls', 0.2), qn('blt', 0.62), U.uPaint.value ? 3 : 1.2); /* (a soft glow off the brightest light: the sunlit crowns and water haze over a little, as in the Witness) */ composer.addPass(bloom); // painted look: only lamps and windows glow, not sparkles
  composer.addPass(new OutputPass());
  const grade = new ShaderPass({
    uniforms: { uE: { value: 0.5 }, tDiffuse: { value: null }, uT: U.uTime, uPx: { value: new T.Vector2(1, 1) }, uInk: { value: qn('ink', 0) }, uLk: { value: qn('grade', 0.35) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uT, uInk, uLk, uE; uniform vec2 uPx; varying vec2 vUv;
      float lum(vec2 o){ return dot(texture2D(tDiffuse, vUv + o * uPx).rgb, vec3(.299, .587, .114)); }
      float pn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); float a = fract(sin(dot(i, vec2(127.1, 311.7))) * 43758.5), b = fract(sin(dot(i + vec2(1, 0), vec2(127.1, 311.7))) * 43758.5), c2 = fract(sin(dot(i + vec2(0, 1), vec2(127.1, 311.7))) * 43758.5), d = fract(sin(dot(i + vec2(1, 1), vec2(127.1, 311.7))) * 43758.5); return mix(mix(a, b, f.x), mix(c2, d, f.x), f.y); }
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main(){
        vec2 q = vUv - .5; float r2 = dot(q, q);
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        vec3 nb = (texture2D(tDiffuse, vUv + vec2(uPx.x, 0.)).rgb + texture2D(tDiffuse, vUv - vec2(uPx.x, 0.)).rgb + texture2D(tDiffuse, vUv + vec2(0., uPx.y)).rgb + texture2D(tDiffuse, vUv - vec2(0., uPx.y)).rgb) * .25;
        c += clamp(c - nb, -.05, .05) * .08;
        float l = dot(c, vec3(.299, .587, .114));
        c *= mix(vec3(.82, .98, 1.12), vec3(1.02, 1., .97), smoothstep(.03, .55, l));
        c = mix(c, c * c * (3. - 2. * c), .14 + .3 * uLk); { float l2 = dot(c, vec3(.299, .587, .114)); c = mix(vec3(l2), c, 1. + .32 * uLk); }
        c = mix(vec3(l), c, .97);
        { float gold_ = smoothstep(-.06, .1, uE) * (1. - smoothstep(.12, .42, uE)), noon_ = smoothstep(.45, .85, uE), nt_ = 1. - smoothstep(-.14, .02, uE); // time of day: rosy-gold near sunrise and sunset, clear at noon, blue at night
          c *= mix(vec3(1.), vec3(1.1, .97, .84), gold_ * .85) * mix(vec3(1.), vec3(.97, 1., 1.03), noon_) * mix(vec3(1.), vec3(.84, .92, 1.12), nt_ * .8);
          c = mix(c, c * vec3(1.06, .94, .98), gold_ * smoothstep(.0, .5, dot(c, vec3(.3, .6, .1))) * .4); }
        c *= 1. - .3 * smoothstep(.15, .75, r2 * 2.2);
        float g = ign(gl_FragCoord.xy);
        if (uInk > 0.) { // ink-and-wash: soft tonal bands on paper, brushed contour lines, colour kept only as a faint tint with red and jade accents
          float w = 2.6; float gx = lum(vec2(w, -w)) + 2. * lum(vec2(w, 0.)) + lum(vec2(w, w)) - lum(vec2(-w, -w)) - 2. * lum(vec2(-w, 0.)) - lum(vec2(-w, w));
          float gy = lum(vec2(-w, w)) + 2. * lum(vec2(0., w)) + lum(vec2(w, w)) - lum(vec2(-w, -w)) - 2. * lum(vec2(0., -w)) - lum(vec2(w, -w));
          float edge = smoothstep(.34, .95, length(vec2(gx, gy))) * (.5 + .6 * pn(gl_FragCoord.xy * .05));
          float t = pow(clamp(l * 1.25, 0., 1.), .8), bands = 5.; float q = floor(t * bands) / bands, fq = smoothstep(.25, .75, fract(t * bands)); t = mix(t, q + fq / bands, .55);
          vec3 paper = vec3(.93, .9, .82) * (.95 + .07 * pn(gl_FragCoord.xy * .5) * pn(gl_FragCoord.xy * .013 + 3.));
          vec3 ink = vec3(.07, .09, .11);
          vec3 wash = mix(ink, paper, smoothstep(.02, .95, t));
          float sat = max(max(c.r, c.g), c.b) - min(min(c.r, c.g), c.b);
          float red = smoothstep(.12, .35, c.r - max(c.g, c.b)), jade = smoothstep(.05, .2, min(c.g, c.b) - c.r) * smoothstep(.25, .6, l);
          vec3 tint = normalize(c + 1e-3) * 1.6;
          vec3 hue = c / max(l, .04); hue = mix(vec3(1.), hue, .62); hue *= vec3(.94, 1.02, 1.04);
          wash = wash * mix(vec3(1.), hue, .85 * smoothstep(.04, .5, t));
          wash = mix(wash, vec3(.74, .22, .15), red * .5); wash = mix(wash, vec3(.42, .66, .6), jade * .25);
          wash = mix(wash, ink, edge * .6);
          if (uInk > 2.5) { wash = mix(ink, paper, smoothstep(.02, .9, t)); wash *= mix(vec3(1.), hue, .22 * smoothstep(.04, .5, t)); wash = mix(wash, vec3(.74, .2, .13), red * .75); wash = mix(wash, ink, edge * .75); }
          else if (uInk > 1.5) { float gr = smoothstep(.0, .1, c.g - max(c.r, c.b) * .92), wm = smoothstep(.03, .16, c.r - c.b) * (1. - gr), bl = smoothstep(.02, .14, c.b - c.r);
            vec3 qing = vec3(.08, .25, .46), lv = vec3(.2, .56, .43), zhe = vec3(.74, .5, .28);
            vec3 pal = mix(qing * .55, qing, smoothstep(.03, .25, t)); pal = mix(pal, lv, smoothstep(.2, .5, t) * (1. - .7 * bl)); pal = mix(pal, mix(lv, vec3(.72, .8, .5), .6), smoothstep(.5, .8, t) * gr);
            pal = mix(pal, zhe * (.45 + .8 * t), wm); pal = mix(pal, paper, smoothstep(.62, .97, t) * (1. - .6 * gr));
            pal = mix(pal, mix(ink, paper, smoothstep(.02, .9, t)), (1. - smoothstep(.03, .14, sat)) * .8);
            pal *= .93 + .1 * pn(gl_FragCoord.xy * .5) * pn(gl_FragCoord.xy * .013 + 3.);
            wash = mix(pal, vec3(.76, .2, .12), red * .7); wash = mix(wash, vec3(.92, .72, .3), smoothstep(.75, 1., l) * wm * .5); wash = mix(wash, ink, edge * .7); }
          c = mix(c, wash, min(uInk, 1.));
        }
        c += (g - .5) * .006 * (1. - .5 * l) + (ign(gl_FragCoord.xy * 1.7) - .5) / 255.;
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  composer.addPass(grade);
  // morphological AA after the grade: MSAA does not reach the edges cut by alpha (leaves, grass) nor survive a lowered render scale
  const smaa = qn('smaa', 1) ? new SMAAPass() : null; if (smaa) composer.addPass(smaa);
  // spatial upscaling, after FSR 1: a Catmull-Rom (bicubic) resample of the lowered frame up to the screen, then AMD's contrast-adaptive
  // sharpening to give back the edge the resample softens; no history, so swaying leaves leave no trails. Only on while the scale is lowered
  if (UPS) { upPass = new ShaderPass({ uniforms: { tDiffuse: { value: null }, uSharp: { value: qn('sharp', 0.35) } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
      fragmentShader: `uniform sampler2D tDiffuse; uniform float uSharp; varying vec2 vUv;
        vec3 T_(vec2 p) { return texture2D(tDiffuse, p).rgb; }
        void main() { vec2 sz = vec2(textureSize(tDiffuse, 0)), sp = vUv * sz, tp = floor(sp - .5) + .5, f = sp - tp;
          vec2 w0 = f * (-.5 + f * (1. - .5 * f)), w1 = 1. + f * f * (-2.5 + 1.5 * f), w2 = f * (.5 + f * (2. - 1.5 * f)), w3 = f * f * (-.5 + .5 * f), w12 = w1 + w2;
          vec2 t0 = (tp - 1.) / sz, t3 = (tp + 2.) / sz, t12 = (tp + w2 / w12) / sz;
          vec3 c = T_(vec2(t12.x, t0.y)) * w12.x * w0.y + T_(vec2(t0.x, t12.y)) * w0.x * w12.y + T_(t12) * w12.x * w12.y + T_(vec2(t3.x, t12.y)) * w3.x * w12.y + T_(vec2(t12.x, t3.y)) * w12.x * w3.y;
          c /= w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
          vec2 px = 1. / sz; vec3 n = T_(vUv - vec2(0., px.y)), s = T_(vUv + vec2(0., px.y)), e = T_(vUv + vec2(px.x, 0.)), w = T_(vUv - vec2(px.x, 0.));
          vec3 mn = min(c, min(min(n, s), min(e, w))), mx = max(c, max(max(n, s), max(e, w)));
          vec3 amp = sqrt(clamp(min(mn, 2. - mx) / max(mx, vec3(1e-4)), 0., 1.)), wt = amp * (-1. / mix(8., 5., uSharp));
          gl_FragColor = vec4(clamp((c + (n + s + e + w) * wt) / (1. + 4. * wt), 0., 1.), 1.); }` });
    upPass.enabled = dynK < 0.99; composer.addPass(upPass); }
  if (U.uPaint.value && qn('paint2', 0)) { // the whole frame hand-painted: an anisotropic Kuwahara filter (Kyprianidis et al.) lays the image
    // down in brush strokes that follow the local direction of the forms; then a slight hand-drawn wobble, pigment pooling at the edges
    // of strokes, and paper grain. Stroke size grows with distance (scene depth), so near things stay legible
    const PK = qn('paint2', 0), half = { type: T.HalfFloatType, depthBuffer: false };
    const rtT = new T.WebGLRenderTarget(4, 4, half), rtB = new T.WebGLRenderTarget(4, 4, half);
    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }';
    const qT = new FullScreenQuad(new T.ShaderMaterial({ uniforms: { t: { value: null }, px: { value: new T.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D t; uniform vec2 px; varying vec2 vUv; vec3 c(float x, float y){ return texture2D(t, vUv + vec2(x, y) * px).rgb; }
        void main(){ vec3 sx = (-c(-1.,-1.) - 2. * c(-1.,0.) - c(-1.,1.) + c(1.,-1.) + 2. * c(1.,0.) + c(1.,1.)) / 4., sy = (-c(-1.,-1.) - 2. * c(0.,-1.) - c(1.,-1.) + c(-1.,1.) + 2. * c(0.,1.) + c(1.,1.)) / 4.;
          gl_FragColor = vec4(dot(sx, sx), dot(sx, sy), dot(sy, sy), 1.); }` }));
    const qB = new FullScreenQuad(new T.ShaderMaterial({ uniforms: { t: { value: null }, px: { value: new T.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D t; uniform vec2 px; varying vec2 vUv;
        void main(){ vec4 a = vec4(0.); float ws = 0.; for (int j = -3; j <= 3; j++) for (int i = -3; i <= 3; i++) { float w = exp(-float(i * i + j * j) / 8.); a += texture2D(t, vUv + vec2(float(i), float(j)) * px * 1.5) * w; ws += w; } gl_FragColor = a / ws; }` }));
    const qK = new FullScreenQuad(new T.ShaderMaterial({ uniforms: { t: { value: null }, tT: { value: null }, tDepth: REFL.sd, uNF: REFL.nf, px: { value: new T.Vector2() }, uK: { value: PK }, uRes: { value: new T.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D t, tT, tDepth; uniform vec2 px, uRes; uniform vec3 uNF; uniform float uK; varying vec2 vUv;
        float h2(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float vn2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y); }
        float linZ(float d){ return uNF.z > .5 ? uNF.x * uNF.y / (uNF.x + d * (uNF.y - uNF.x)) : uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)); }
        void main(){
          vec2 sp = vUv * uRes, uv = vUv + (vec2(vn2(sp / 23.), vn2(sp / 23. + 17.)) - .5) * px * 3. * uK; // hand-drawn wobble of edges
          vec3 tn = texture2D(tT, uv).xyz; float E = tn.x, F = tn.y, G = tn.z, D = sqrt(max(0., (E - G) * (E - G) + 4. * F * F)), l1 = .5 * (E + G + D), l2 = .5 * (E + G - D);
          vec2 v = vec2(l1 - E, -F); vec2 tt = length(v) > 0. ? normalize(v) : vec2(0., 1.); float phi = -atan(tt.y, tt.x), A = l1 + l2 > 0. ? (l1 - l2) / (l1 + l2) : 0.;
          float z = linZ(texture2D(tDepth, vUv).r), rad = mix(1.6, 6., smoothstep(8., 160., z)) * uK * uRes.y / 900.; /* small strokes near by, so fine leaves and grass keep their texture */
          float a = rad * clamp((1. + A) / 1., .1, 2.), b = rad * clamp(1. / (1. + A), .1, 2.), cp = cos(phi), sp2 = sin(phi);
          mat2 SR = mat2(.5 / a, 0., 0., .5 / b) * mat2(cp, -sp2, sp2, cp);
          float mx = sqrt(a * a * cp * cp + b * b * sp2 * sp2), my = sqrt(a * a * sp2 * sp2 + b * b * cp * cp), st = max(1., max(mx, my) / 5.);
          vec4 m[8]; vec3 s[8]; for (int k = 0; k < 8; k++) { m[k] = vec4(0.); s[k] = vec3(0.); }
          float zeta = 2. / rad, zc = .58, sz = sin(zc), eta = (zeta + cos(zc)) / (sz * sz);
          for (int j = -5; j <= 5; j++) for (int i = -5; i <= 5; i++) { vec2 o = vec2(float(i), float(j)) * st; if (abs(o.x) > mx + .5 || abs(o.y) > my + .5) continue; vec2 q = SR * o; if (dot(q, q) > .25) continue;
            vec3 c = clamp(texture2D(t, uv + o * px).rgb, 0., 1.); float w[8], sum = 0., vxx = zeta - eta * q.x * q.x, vyy = zeta - eta * q.y * q.y, zz;
            zz = max(0., q.y + vxx); w[0] = zz * zz; zz = max(0., -q.x + vyy); w[2] = zz * zz; zz = max(0., -q.y + vxx); w[4] = zz * zz; zz = max(0., q.x + vyy); w[6] = zz * zz;
            vec2 r = .7071068 * vec2(q.x - q.y, q.x + q.y); vxx = zeta - eta * r.x * r.x; vyy = zeta - eta * r.y * r.y;
            zz = max(0., r.y + vxx); w[1] = zz * zz; zz = max(0., -r.x + vyy); w[3] = zz * zz; zz = max(0., -r.y + vxx); w[5] = zz * zz; zz = max(0., r.x + vyy); w[7] = zz * zz;
            for (int k = 0; k < 8; k++) sum += w[k]; float g = exp(-3.125 * dot(q, q)) / max(sum, 1e-5);
            for (int k = 0; k < 8; k++) { float wk = w[k] * g; m[k] += vec4(c * wk, wk); s[k] += c * c * wk; } }
          vec4 o4 = vec4(0.); for (int k = 0; k < 8; k++) { if (m[k].w <= 0.) continue; vec3 mu = m[k].rgb / m[k].w, sg = abs(s[k] / m[k].w - mu * mu); float sig = sg.r + sg.g + sg.b, w = 1. / (1. + pow(sig * 1000. * 8., 4.)); o4 += vec4(mu * w, w); }
          vec3 col = o4.w > 0. ? o4.rgb / o4.w : texture2D(t, uv).rgb;
          float edge = smoothstep(.002, .02, l1) * (1. - smoothstep(.2, .6, A) * 0.); col *= 1. - .13 * edge * uK; // pigment pools at the edges of strokes
          /* (no paper grain: flat colour, as in The Witness) */
          gl_FragColor = vec4(col, 1.); }` }));
    const pp = new Pass(); pp.needsSwap = true;
    pp.setSize = (w, h) => { rtT.setSize(w, h); rtB.setSize(w, h); for (const q of [qT, qB, qK]) q.material.uniforms.px.value.set(1 / w, 1 / h); qK.material.uniforms.uRes.value.set(w, h); };
    pp.render = (rnd, wb, rb) => { qT.material.uniforms.t.value = rb.texture; rnd.setRenderTarget(rtT); qT.render(rnd); qB.material.uniforms.t.value = rtT.texture; rnd.setRenderTarget(rtB); qB.render(rnd);
      qK.material.uniforms.t.value = rb.texture; qK.material.uniforms.tT.value = rtB.texture; rnd.setRenderTarget(pp.renderToScreen ? null : wb); qK.render(rnd); };
    composer.addPass(pp);
  }
  const gradePass = grade;
  const reflOn = qn('refl', 0), reflRT = new T.WebGLRenderTarget(4, 4, { type: T.HalfFloatType, samples: LOW ? 0 : 4 }), rCam = new T.PerspectiveCamera(), rN = new T.Vector3(), rP0 = new T.Vector3(), rT = new T.Vector3(), rPlane = new T.Plane(), rHide = [], rLo = updateGrass.nearMeshes.filter(n => n.d < 0).map(n => n.m); let rInit = false, rSkip = 0; const RN = Q.has('shot') ? 1 : qn('refln', 6);
  REFL.tex.value = reflRT.texture;
  // mirror the camera in the water's local tangent plane and render the scene above it; the water shader projects each fragment into that image
  const renderRefl = (on, ct, p) => {
    if (!reflOn || !on) { REFL.k.value = 0; return; }
    if (!rInit) { rInit = true; const keep = new Set(rLo); for (const o of scene.children) if (!o.isLight && !(reflBase.has(o) && o != water && o != world.meshes.fall && o != world.meshes.glass) && !keep.has(o) && !o.userData.refl) rHide.push(o); }
    // skip the pass when no water is near enough to show a reflection
    if (hypot(abs(p.z - riverZ(ct)) - riverW(ct), 0) > 140 && abs(p.z - riverZ(ct)) > riverW(ct) + 140) { REFL.k.value = 0; return; }
    rN.set(-sin(ct), cos(ct), 0); P(ct, riverZ(ct), waterLevel(ct, 0), rP0);
    const d = rT.copy(p).sub(rP0).dot(rN); if (d < 0.08) { REFL.k.value = 0; return; }
    if (rSkip++ % RN && REFL.k.value) return; // the image is anchored by its own view-projection matrix, so it stays put between refreshes
    rCam.fov = min(120, cam.fov * 1.12); rCam.aspect = cam.aspect; rCam.near = cam.near; rCam.far = cam.far; rCam.updateProjectionMatrix();
    rCam.position.copy(p).addScaledVector(rN, -2 * d);
    rT.set(0, 0, -1).applyQuaternion(cam.quaternion).add(p); rT.addScaledVector(rN, -2 * (rT.clone().sub(rP0).dot(rN)));
    rCam.up.set(0, 1, 0).applyQuaternion(cam.quaternion).reflect(rN); rCam.lookAt(rT); rCam.updateMatrixWorld();
    rPlane.setFromNormalAndCoplanarPoint(rN, rP0); rPlane.constant += 0.12;
    const sz = renderer.getDrawingBufferSize(new T.Vector2()); const w = max(4, Math.round(sz.x * 0.75)), h = max(4, Math.round(sz.y * 0.75)); if (reflRT.width != w || reflRT.height != h) reflRT.setSize(w, h);
    for (const o of rHide) { o._rv = o.visible; o.visible = false; } for (const o of rLo) { o._rv = o.visible; o.visible = true; }
    const i0 = { c: renderer.info.render.calls, t: renderer.info.render.triangles };
    const au = renderer.shadowMap.autoUpdate, nu = renderer.shadowMap.needsUpdate; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.needsUpdate = false; renderer.clippingPlanes = [rPlane]; /* the mirror pass hides most of the scene: it must not redraw the shadow map */
    renderer.setRenderTarget(reflRT); renderer.clear(); renderer.render(scene, rCam); renderer.setRenderTarget(null);
    renderer.clippingPlanes = []; renderer.shadowMap.autoUpdate = au; renderer.shadowMap.needsUpdate = nu; for (const o of rHide) o.visible = o._rv; for (const o of rLo) o.visible = o._rv;
    if (Q.has('stats') && frames == 12) console.log('REFL calls=' + (renderer.info.render.calls - i0.c) + ' tris=' + (renderer.info.render.triangles - i0.t));
    REFL.vp.value.multiplyMatrices(rCam.projectionMatrix, rCam.matrixWorldInverse); REFL.k.value = 1; REFL.p0.value.copy(rP0); REFL.n.value.copy(rN);
  };
  const fit = () => { const ip = pixRatio(); renderer.setPixelRatio(UPS ? basePR() : ip); composer.setPixelRatio(ip); if (upPass) upPass.enabled = UPS && dynK < 0.99; renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); starMat.uniforms.uPx.value = motes.material.uniforms.uPx.value = ip; life.resize(ip, innerHeight); gradePass.uniforms.uPx.value.set(1 / (innerWidth * ip), 1 / (innerHeight * ip)); };
  addEventListener('resize', fit); fit();

  // state
  const s0 = sites[0];
  let fly = false, th = qn('th', 4.1), z = qn('z', pathZ(qn('th', 4.1))), hf = 0, vh = 0, yaw = qn('yaw', -PI / 2), pitch = qn('pitch', 0.05);
  let phi = qn('phi', th + 0.8), timeScale = 1, tm = 0, raft = false; const TH0 = th, TUBE = qn('tube', 0) > 0; // (?tube=1: the axial light tube; tried 12-02, the user found the far view's trouble was not the light) U.uTube.value = TUBE ? 1 : 0;
  // (the tube: the hour is the same all round the ring, phi less the angle the walk began at; sunAt(t) is the sun's height at a place)
  const sunAt = t => sin(ALPHA) * sin(TUBE ? phi - TH0 : phi - t), camT = () => Math.atan2(cam.position.x, -cam.position.y);
  let boatNext = false, lockS = null;
  const raftPose = () => { boatNext = true; th = 4.02; z = riverZ(th); hf = waterLevel(th, z) + 0.35 + 1.25 - EYE; yaw = -PI / 2; pitch = -0.02; fly = false; };
  const DAY = qn('day', 1500), fq = new T.Quaternion(), qa = new T.Quaternion(), v = new T.Vector3(), vel = new T.Vector2(), keys = {};
  hf = ground(th, z);
  if (Q.has('fly')) { fly = true; const a = Q.get('fly').split(',').map(Number), b = (Q.get('at') || (Q.get('look') || '').includes(',') && Q.get('look') || '0,0,0').split(',').map(Number); cam.position.set(...a); cam.up.set(-a[0], -a[1], 0).normalize(); cam.lookAt(...b); fq.copy(cam.quaternion); }

  const sAx = new T.Vector3(), sAy = new T.Vector3(), sC = new T.Vector3();
  let shadowTick = 0, shadowKey = '', shadowPhi = -1, shadowAge = 0, shadowAt = -1e9, shadowDirty = false;
  const setSun = () => {
    const ct_ = TUBE ? camT() : 0, phiE = TUBE ? phi - TH0 + ct_ : phi, phiQ = Math.round(phiE / 0.006) * 0.006; // the sun moves in tiny steps rather than every frame, so shadow edges do not crawl and shimmer
    U.uSun.value.set(sin(ALPHA) * cos(phiQ), sin(ALPHA) * sin(phiQ), cos(ALPHA)); U.uSunT.value = TUBE ? phiQ - (phi - TH0) : 0; // (tube: the sun at the camera's place; the shaders turn it about the axis for every other place)
    // shadow frustum follows the camera (snapped to texels); wide and coarse when viewing from outside
    if (LOW && shadowTick++ % 3) return;
    const cp = cam.position, far_ = hypot(cp.x, cp.y) > R + 3 || abs(cp.z) > HW + 1, half = far_ ? R + 40 : SH, sc = sun.shadow.camera;
    if (sc.right != half) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); }
    const sd = U.uSun.value, ux = sAx.set(-sd.y, sd.x, 0).normalize(), uy = sAy.crossVectors(sd, ux).normalize(), tx = 2 * half / SM;
    const c0 = far_ ? sC.set(0, 0, 0) : cp, gs = tx * 144, a1 = Math.round(c0.dot(ux) / gs) * gs, a2 = Math.round(c0.dot(uy) / gs) * gs, a3 = Math.round(c0.dot(sd) / gs) * gs; // re-centred in whole-texel steps of ~6 m: the map is redrawn only then or when the sun steps, never every frame
    { const k = a1.toFixed(2) + ':' + a2.toFixed(2) + ':' + a3.toFixed(1) + ':' + half; const now_ = performance.now(); if (phiQ == shadowPhi && k == shadowKey && !(shadowDirty && now_ - shadowAt > 1500)) return; if (shadowKey && now_ - shadowAt < 1500 && k.endsWith(':' + half) && abs(phiQ - shadowPhi) < 0.03) return; shadowAt = now_; shadowDirty = false; shadowKey = k; shadowPhi = phiQ; renderer.shadowMap.needsUpdate = true; } // (redrawn at most every 1.5 s for small changes: each redraw is a heavy frame, and a run of them shows as a stutter) // redrawn only when the sun steps or the shadowed area shifts by a texel
    sun.target.position.set(0, 0, 0).addScaledVector(ux, a1).addScaledVector(uy, a2).addScaledVector(sd, a3);
    sun.position.copy(sun.target.position).addScaledVector(sd, 750);
    sky.rotation.z = phi;
  };
  setSun();

  // environment capture (rotates with the sun)
  await tick('采集环境光');
  const phi0 = phi;
  {
    const crt = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    const cc = new T.CubeCamera(1, 16000, crt); P(phi - PI / 2, 4, 90, cc.position);
    sunSprite.visible = false; U.uCamDay.value = 1; scene.updateMatrixWorld(true);
    cc.update(renderer, scene); sunSprite.visible = true;
    scene.environment = crt.texture; scene.environmentIntensity = 0.55;
  }

  addEventListener('keydown', e => {
    keys[e.code] = 1;
    if (e.code == 'KeyF') toggle();
    if (e.code == 'KeyT') timeScale = timeScale == 1 ? 25 : 1;
    if (e.code == 'KeyN') phi += PI;
    if (e.code == 'KeyR' && !cine) { raft = false; raftPose(); startCine(); cine.boat = true; }
    if (e.code == 'KeyB' && !cine) { raft = !raft; fly = false; if (!raft) { z = pathZ(th); hf = ground(th, z); } }
    const spot = { Digit1: [4.1, null, -PI / 2], Digit2: [3.3, null, 0.9], Digit3: [3.57, null, 1.3], Digit4: [3.76, null, 1.45], Digit5: [4.5, null, -PI / 2], Digit6: [5.5, null, -PI / 2], Digit7: [0.22, null, -PI / 2], Digit8: [1.42, null, -PI / 2], Digit9: [2.5, null, -PI / 2] }[e.code];
    if (spot && !cine) { fly = false; raft = false; th = spot[0]; z = spot[1] == null ? pathZ(th) : spot[1]; hf = ground(th, z); yaw = spot[2]; pitch = 0.05; vh = 0; }
    if (e.code == 'KeyH') hud.style.display = hud.style.display == 'none' ? '' : 'none';
    if (e.code == 'Space') e.preventDefault();
  });
  addEventListener('keyup', e => keys[e.code] = 0);
  const el = renderer.domElement;
  const look = (mx, my) => {
    const dx = mx * SENS, dy = my * SENS;
    if (fly) fq.multiply(qa.setFromAxisAngle(AY, -dx)).multiply(qa.setFromAxisAngle(AX, -dy)).normalize();
    else { yaw -= dx; pitch = clamp(pitch - dy, -1.5, 1.5); }
  };
  const locked = () => document.pointerLockElement == el;
  // ---- fly-in: from space, past the hub, down into the valley
  let cine = null;
  const walkQuat = o => o.setFromAxisAngle(AZ, th).multiply(qa.setFromAxisAngle(AY, yaw)).multiply(qa.setFromAxisAngle(AX, pitch));
  let last = performance.now(), frames = 0, expo = 1; const EXK = qn('ex', 1), FOGK = qn('fogk', 0.65);
  const INK = qn('ink', 0), inkFog = new T.Color(0.86, 0.86, 0.8);
  const fogD0 = U.uFogDay.value.clone(), fogN0 = U.uFogNight.value.clone(), fogUW = new T.Color(0.03, 0.2, 0.19), fogUWn = new T.Color(0.004, 0.02, 0.025), fogB = new T.Color(0.32, 0.5, 0.36), fogMp = new T.Color(0.6, 0.68, 0.7), fogA = new T.Color(0.74, 0.8, 0.88), fogF = new T.Color(0.7, 0.72, 0.56), fogMs = new T.Color(0.5, 0.56, 0.5); let wasUnder = false;
  // touch: left half of the screen is a movement stick, right half drags the view
  const tMove = new T.Vector2(), touches = {};
  el.addEventListener('touchstart', e => { e.preventDefault(); for (const t of e.changedTouches) touches[t.identifier] = { x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, stick: t.clientX < innerWidth / 2 }; }, { passive: false });
  el.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) { const s = touches[t.identifier]; if (!s) continue; if (s.stick) tMove.set(clamp((t.clientX - s.x0) / 50, -1, 1), clamp((s.y0 - t.clientY) / 50, -1, 1)); else look((t.clientX - s.x) * 2.2, (t.clientY - s.y) * 2.2); s.x = t.clientX; s.y = t.clientY; } }, { passive: false });
  const tEnd = e => { for (const t of e.changedTouches) { if (touches[t.identifier] && touches[t.identifier].stick) tMove.set(0, 0); delete touches[t.identifier]; } };
  el.addEventListener('touchend', tEnd); el.addEventListener('touchcancel', tEnd);
  if (LOW) hud.textContent = '左半屏拖动：移动 · 右半屏拖动：转视角';
  const WH_ = 64;
  const startCine = fixed => {
    // from space to the lake, then low over the water: across the lake, over the dam, down the gorge, out to the path
    // approach the spoked front wheel off-axis, thread its hub, pass the armillary, drop through the gate ring to the lake
    const ua = new T.Vector3(-sin(3.13), cos(3.13), 0), p0 = new T.Vector3(0, 0, 1150).addScaledVector(ua, -520).applyAxisAngle(ua, 0.5);
    const thN = ((th % TAU) + TAU) % TAU, T0 = 3.13, T1 = thN - 0.02, avg = (f, t, w) => { let a = 0; for (let k = -4; k <= 4; k++) a += f(t + k * w / 4); return a / 9; };
    const hgt = t => waterLevel(t, 0) + lerp(lerp(40, 16, sm(T0, 3.22, t)), 6.5, sm(3.33, 3.46, t)) + 12 * Math.exp(-(((t - 3.5) / 0.045) ** 2)); // glide high over the lake for the wide view, then come down for the dam and the pools
    const A = [p0, new T.Vector3(0, 0, HW + 330).addScaledVector(ua, -60), new T.Vector3(0, 0, HW + 52), new T.Vector3(0, 0, HW - 4), new T.Vector3(0, 0, 24).addScaledVector(ua, -46), P(T0, 14, R - 120), P(T0 + 0.02, 6, 78)], Bp = [];
    for (let t = T0; t < T1; t += 0.02) {
      const k = sm(T1 - 0.2, T1, t);
      const zz = lerp(avg(riverZ, t, 0.045), z, k); let gmax = -99; for (let q = -2; q <= 2; q++) gmax = max(gmax, terrain(t + q * 0.012, zz), terrain(t, zz + q * 2));
      Bp.push(P(t, zz, max(lerp(avg(hgt, t, 0.05), hf + EYE + 1.5, k * k), gmax + 3)));
    }
    Bp.push(P(th, z, hf + EYE));
    const cA = new T.CatmullRomCurve3([...A, Bp[0]], false, 'centripetal'), curve = new T.CatmullRomCurve3([...A, ...Bp], false, 'centripetal');
    curve.arcLengthDivisions = 24000; cA.arcLengthDivisions = 8000;
    const L = curve.getLength(), La = cA.getLength(), Lb = L - La, vB = 10.5, dA = 16, vp = 2 * (La - vB * dA) / dA, dE = 3.5, vEnd = boatNext ? 3.2 : 0.6, dB = (Lb - (vB + vEnd) / 2 * dE) / vB + dE, dur = dA + dB;
    const tab = [0]; for (let t = 0, x = 0; t < dur; t += 0.05) { const v = t < dA ? vB + vp * sin(PI * t / dA) ** 2 : t < dur - dE ? vB : lerp(vB, vEnd, (t - (dur - dE)) / dE); x += v * 0.05; tab.push(min(1, x / L)); }
    cine = { t: fixed != null ? fixed * dur : 0, dur, fixed: fixed != null, curve, tab, L, uA: La / L, q1: walkQuat(new T.Quaternion()), tv: new T.Vector3(), up0: new T.Vector3(-sin(T0), cos(T0), 0), up: new T.Vector3(), tg: Bp[2].clone() };
    hud.style.opacity = 0; cine.boat = boatNext; boatNext = false;
  };
  const cineObj = new T.PerspectiveCamera();
  const stepCine = dt => {
    if (!cine.fixed) cine.t += dt; else if (!Q.has('cinecheck')) dt = 0;
    const x = clamp(cine.t, 0, cine.dur) / 0.05, i0 = min(cine.tab.length - 2, floor(x)), u = lerp(cine.tab[i0], cine.tab[i0 + 1], x - i0), c = cam.position;
    cine.curve.getPointAt(u, c); cine.curve.getPointAt(min(1, u + 50 / cine.L), cine.tv);
    // keep the horizon level: up follows the ring's local up, eased in from a fixed up while still outside
    const r = hypot(c.x, c.y) || 1, k = sm(R - 130, R - 60, r) * sm(HW + 20, HW - 10, abs(c.z));
    cine.up.set(-c.x / r, -c.y / r, 0).lerp(cine.up0, 1 - k).normalize();
    // look far ahead along the route and flatten most of the pitch, so climbs and drops do not swing the view
    cine.tv.lerp(cine.tg, 1 - sm(cine.uA * 0.45, cine.uA * 1.2, u));
    v.copy(cine.tv).sub(c); v.addScaledVector(cine.up, -0.45 * v.dot(cine.up) * sm(cine.uA * 0.7, cine.uA * 1.25, u));
    // aim is low-pass filtered so the view swings gently even where the route bends hard
    cineObj.position.copy(c); cineObj.up.copy(cine.up); cineObj.lookAt(cine.tv.copy(c).add(v)); cineObj.quaternion.slerp(cine.q1, sm(0.955, 1, u));
    if (!cine.init || dt <= 0) { cam.quaternion.copy(cineObj.quaternion); cine.init = dt > 0; } else cam.quaternion.slerp(cineObj.quaternion, 1 - Math.exp(-dt / 1.7));
    if (cine.t >= cine.dur) { if (cine.boat) raft = true; cine = null; hud.style.opacity = ''; }
  };
  const audio = makeAudio();
  await tick('载入声音');
  await Promise.race([audio.preload(), new Promise(r => setTimeout(r, 8000))]);
  let entered = false, idleHold = false;
  const enter = () => { if (entered) return; entered = true; intro.style.display = 'none'; lockMouse(); audio.start(!Q.has('nocine')); if (!Q.has('nocine')) { try { if (cine && cine.fixed) { cine.fixed = false; cine.t = 0; } else startCine(); } catch (err) { console.error('CINE-ERR ' + err.message); cine = null; hud.style.opacity = ''; hud.textContent = '开场镜头出错：' + err.message; } } if (Q.has('probe')) setTimeout(() => console.log('PROBE cine=' + (cine ? 'on t=' + cine.t.toFixed(2) + ' dur=' + cine.dur.toFixed(1) : 'off') + ' cam=' + cam.position.toArray().map(v => v.toFixed(0)).join(',')), 2500); };
  if (Q.has('probe')) setTimeout(enter, qn('probe', 300));
  intro.onclick = enter; addEventListener('keydown', e => { if (!entered && (e.code == 'Enter' || e.code == 'Space')) { e.stopImmediatePropagation(); enter(); } }, true);
  addEventListener('keydown', e => { if (cine && !cine.fixed && (e.code == 'Escape' || e.code == 'Enter' || e.code == 'Space')) cine.t = cine.dur; if (e.code == 'KeyM') audio.toggle(); });
  if (Q.has('cinecheck')) { raftPose(); // numeric acceptance test of the arrival flight: clearance, speed and turn rate, sampled at 30 fps
    startCine(0); const dur0 = cine.dur, n = Math.floor(cine.dur * 30) - 1, pp = new T.Vector3(), pq = new T.Quaternion(), fw = new T.Vector3(), pf = new T.Vector3(); const series = []; let minC = 1e9, minT = 0, maxTurn = 0, turnT = 0, maxAcc = 0, accT = 0, pv = 0, maxRoll = 0;
    for (let i = 0; i <= n; i++) {
      cine.t = i / 30; stepCine(1 / 30); const c = cam.position, r = hypot(c.x, c.y), tt = Math.atan2(c.x, -c.y);
      if (r < R && abs(c.z) < HW) { const cl = (R - r) - max(terrain(tt, c.z), abs(c.z - riverZ(tt)) < riverW(tt) + 3 ? waterLevel(tt, c.z) : -99); if (cl < minC) { minC = cl; minT = i / 30; } }
      cam.getWorldDirection(fw);
      if (i) { const turn = fw.angleTo(pf) * 30 * 57.3, v = c.distanceTo(pp) * 30, acc = abs(v - pv) * 30; if (turn > maxTurn) { maxTurn = turn; turnT = i / 30; } if (i > 1 && acc > maxAcc) { maxAcc = acc; accT = i / 30; } pv = v; if (i % 15 == 0) series.push((i / 30).toFixed(1) + ':' + v.toFixed(0) + '/' + turn.toFixed(0)); }
      pp.copy(c); pf.copy(fw);
    }
    console.log('CINECHECK dur=' + dur0.toFixed(1) + ' minClear=' + minC.toFixed(2) + '@' + minT.toFixed(1) + 's maxTurn=' + maxTurn.toFixed(0) + 'deg/s@' + turnT.toFixed(1) + 's maxAccel=' + maxAcc.toFixed(1) + 'm/s2@' + accT.toFixed(1) + 's | t:speed/turn ' + series.join(' '));
    cine = null;
  }
  if (Q.has('cine')) { if (Q.has('boat')) raftPose(); startCine(qn('cine', 0)); if (Q.has('boat')) cine.boat = true; }
  if (Q.has('raft')) { raftPose(); th = qn('th', th); z = riverZ(th); hf = waterLevel(th, z) + 1.6 - EYE; raft = true; }
  else if (!Q.has('shot') && !Q.has('nocine') && !Q.has('fly') || Q.has('idle')) { raftPose(); startCine(0); cine.boat = true; idleHold = true; } // wait in space, looking at the wheel, until the visitor enters
  let drag = false, lx = 0, ly = 0, pdx = 0, pdy = 0;
  const lockMouse = () => { if (Q.has('nolock') || Q.has('shot') || locked()) return; try { const pr = el.requestPointerLock({ unadjustedMovement: true }); if (pr && pr.catch) pr.catch(() => { try { el.requestPointerLock(); } catch (e) {} }); } catch (e) { try { el.requestPointerLock(); } catch (e2) {} } };
  el.onmousedown = e => { drag = true; lx = e.clientX; ly = e.clientY; lockMouse(); };
  addEventListener('mouseup', () => drag = false);
  addEventListener('keydown', e => { if (e.code == 'KeyL') { if (locked()) document.exitPointerLock(); else el.requestPointerLock(); } });
  addEventListener('mousemove', e => {
    if (locked()) {
      const mx = e.movementX || 0, my = e.movementY || 0;
      if (Math.abs(mx) > 90 + 5 * Math.abs(pdx) || Math.abs(my) > 90 + 5 * Math.abs(pdy)) { pdx = pdy = 30; return; }
      pdx = mx; pdy = my; look(mx, my);
    } else if (drag) { look(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; }
  });
  function toggle() {
    if (!fly) { fly = true; raft = false; fq.copy(cam.quaternion); return; }
    const p = cam.position, r = hypot(p.x, p.y);
    if (r < R - 0.5 && r > 8 && abs(p.z) < HW - 1) {
      th = Math.atan2(p.x, -p.y); z = p.z; hf = max(ground(th, z), R - r - EYE);
      cam.getWorldDirection(v); yaw = Math.atan2(-(v.x * cos(th) + v.y * sin(th)), -v.z);
    } else { th = 4.1; z = pathZ(th); hf = ground(th, z); yaw = -PI / 2; }
    pitch = 0; vh = 0; fly = false;
  }
  function collide() {
    const b = ((floor(th / TAU * NB) % NB) + NB) % NB, pr = 0.38;
    for (const c of bins[b]) {
      const ds = wrap(th - c.t) * R, dz = z - c.z;
      if (c.r) { const d = hypot(ds, dz), m = c.r + pr; if (d < m && d > 1e-4) { th += ds / d * (m - d) / R; z += dz / d * (m - d); } }
      else {
        const cy = cos(c.yaw), sy = sin(c.yaw), lx = ds * cy - dz * sy, lz = ds * sy + dz * cy, px = c.hw + pr - abs(lx), pz = c.hd + pr - abs(lz);
        if (px > 0 && pz > 0) { let nx = lx, nz = lz; if (px < pz) nx += Math.sign(lx || 1) * px; else nz += Math.sign(lz || 1) * pz; th = c.t + (nx * cy + nz * sy) / R; z = c.z + (-nx * sy + nz * cy); }
      }
    }
  }
  const SENS = 0.0016 * qn('sens', 1);
  const K = (a, b) => (keys[a] ? 1 : 0) - (keys[b] ? 1 : 0);
  const lampD = world.lamps.map(() => 0);
  if (Q.has('walk')) keys[Q.get('walk')] = 1;
  { const p0 = cam.position.clone(), q0 = cam.quaternion.clone(); // compile the inside's shaders now, so flying in does not stall on them
    for (const tt of [4.02, 1.0, 5.5]) { P(tt, riverZ(tt), waterLevel(tt, riverZ(tt)) + 3, cam.position); cam.quaternion.setFromAxisAngle(AZ, tt).multiply(qa.setFromAxisAngle(AY, -PI / 2)); cam.updateMatrixWorld(); renderer.compile(scene, cam); composer.render(0.016); }
    cam.position.copy(p0); cam.quaternion.copy(q0); cam.updateMatrixWorld(); shadowKey = ''; } // the warm-up drew the shadow map with the plants near other spots shown: draw it again
  frames = 0; expo = 1;
  intro.classList.add('ready'); prog.textContent = '点击 或 按回车 进入';
  if (Q.has('shot')) { intro.style.display = 'none'; hud.style.display = 'none'; }

  let refit = false; // a new render scale is applied at the start of the next frame: resizing the canvas clears it, and doing that after this frame was drawn would show a black frame
  renderer.setAnimationLoop(now => {
    if (refit) { refit = false; fit(); }
    const dt = clamp((now - last) / 1e3, 0, 0.05); last = now; tm += dt;
    phi += dt * TAU / DAY * timeScale; setSun();
    U.uTime.value = tm;
    const f = K('KeyW', 'KeyS') + tMove.y, s = K('KeyD', 'KeyA') + tMove.x, run = keys.ShiftLeft || keys.ShiftRight;
    look(K('ArrowRight', 'ArrowLeft') * dt * 900, K('ArrowDown', 'ArrowUp') * dt * 600);
    raftBoat.visible = raft || !!(cine && cine.boat && cine.t > cine.dur - 4);
    if (cine && cine.boat && raftBoat.visible) { raftBoat.matrixAutoUpdate = false; frame(th + 1.5 / R, riverZ(th + 1.5 / R), waterLevel(th, z) - 0.12, PI / 2, 1, raftBoat.matrix); raftBoat.matrixWorldNeedsUpdate = true; }
    if (cine) stepCine(dt);
    else if (raft && !fly) { // drift downstream on the river, free to look around
      // at the dam and the pump station the boat leaves the river for the ship lock beside it: in, gate shut, water down (or up), gate open, out
      let L = null, d = 9; for (const l of world.locks) { const dd = wrap(th - l.t); if (abs(dd) < abs(d)) { d = dd; L = l; } }
      const stop = 1 / R, isDam = abs(wrap(L.t - TD)) < 0.01, upL = isDam ? L.hi : L.lo, dnL = isDam ? L.lo : L.hi;
      if (lockS) { lockS.k += dt; const k = lockS.k; L.set(lerp(upL, dnL, sm(2.5, 9.5, k)), 1 - sm(0, 2, k), sm(10, 12, k)); if (k > 12.5) { lockS = null; L.done = true; } }
      else { const nth = wrap(th + 3.2 * dt / R); if (!L.done && d < stop && wrap(nth - L.t) >= stop && abs(d) < 0.05) { th = wrap(L.t + stop); lockS = { k: 0 }; } else th = nth; }
      const dd = wrap(th - L.t); if (L.done && abs(dd) > 0.1) { L.done = false; L.idle(); }
      z = lerp(riverZ(th), L.z, sm(-0.045, -0.016, dd) * (1 - sm(0.016, 0.045, dd)));
      const wl = lockS ? L.level : abs(dd) < 0.03 ? (dd < stop ? upL : dnL) : waterLevel(th, z);
      const tb = lockS ? 0 : max(0, min(2.6, 0.25 + 1.5 / riverW(th) + min(3.2, abs(riverLift(th + 0.006) - riverLift(th - 0.006)) * 3.2) + 1.5 * gorgeM(th) - 0.7)) * 0.2; // (the rapids' waves heave the surface by as much: the raft rides their crests)
      hf = wl + tb + 0.35 + 0.05 * sin(tm * 1.3);
      P(th, z, hf + 1.25, cam.position);
      { // the raft rides the water: on a rapid it lies along the slope of the surface and sits on its highest point, never ploughed in under the foam
        const w0 = lockS ? wl : waterLevel(th - 1.7 / R, z), w1 = lockS ? wl : waterLevel(th + 4.7 / R, z), ws = lockS ? wl : max(wl, waterLevel(th + 1.5 / R, z), (w0 + w1) / 2);
        const ta = max(-0.12, min(0.12, Math.atan2(w1 - w0, 6.4))), lift = 3.2 * abs(Math.sin(ta)), hs_ = max(ws, w0 + lift, w1 + lift, waterLevel(th + 0.4 / R, z) + lift * 0.6, waterLevel(th + 2.9 / R, z) + lift * 0.6); /* (both ends and the quarters above their own water, whichever way the raft lies: never a deck awash) */ raftBoat.matrixAutoUpdate = false; frame(th + 1.5 / R, z, hs_ + tb + 0.06 + 0.03 * sin(tm * 1.3), PI / 2, 1, raftBoat.matrix).multiply(_rx.makeRotationX(-ta)); raftBoat.matrixWorldNeedsUpdate = true; if (hs_ + tb + 0.53 > hf) { hf = hs_ + tb + 0.53 + 0.03 * sin(tm * 1.3); /* (the eye stands on the deck, which floats with the tops of its poles some 25 cm above the crests) */ P(th, z, hf + 1.25, cam.position); } }
      cam.quaternion.setFromAxisAngle(AZ, th).multiply(qa.setFromAxisAngle(AY, yaw)).multiply(qa.setFromAxisAngle(AX, pitch));
    } else if (fly) {
      const sp = (run ? 280 : 60) * dt;
      fq.multiply(qa.setFromAxisAngle(AZ, K('KeyQ', 'KeyE') * dt)).normalize();
      cam.position.add(v.set(s, K('Space', 'KeyC'), -f).multiplyScalar(sp).applyQuaternion(fq));
      { // the flying camera never enters the ground, the water or a rock pillar
        const p = cam.position, rr = hypot(p.x, p.y); if (rr < R + 2 && abs(p.z) < HW) { const t = Math.atan2(p.x, -p.y); let hg = R - rr; const g = max(ground(t, p.z), waterLevel(t, p.z)) + 1.2; if (hg < g) hg = g;
          const b = ((floor(t / TAU * NB) % NB) + NB) % NB; let tt = t, zz = p.z; for (const c of bins[b]) if (c.r && (c.top ? hg < c.top + 1.5 : hg < g + 14)) { const ds = wrap(tt - c.t) * R, dz = zz - c.z, d = hypot(ds, dz), m = c.r + (c.top ? 1 : 3.5); if (d < m && d > 1e-4) { tt += ds / d * (m - d) / R; zz += dz / d * (m - d); } }
          P(tt, zz, hg, p); } }
      cam.quaternion.copy(fq);
    } else {
      const g0 = ground(th, z), wade = g0 < waterLevel(th, z) - 0.4, sp = (run ? 11 : 5) * (wade ? 0.5 : 1);
      const tx = (-sin(yaw) * f + cos(yaw) * s) * sp, tz = (-cos(yaw) * f - sin(yaw) * s) * sp, k = 1 - Math.exp(-dt * 10);
      vel.x += (tx - vel.x) * k; vel.y += (tz - vel.y) * k;
      const nt = th + vel.x * dt / (R - hf), nz = clamp(z + vel.y * dt, -HW + 1.2, HW - 0.8);
      // ledges up to one terrace high (3.6 m) can be climbed: walking into one pulls you up it at climbing speed; anything taller stops you
      const rise = ground(nt, nz) - hf; if (rise < 3.6 || wade) { if (rise > 0.6) { const k = 0.35; th = wrap(th + (nt - th) * k); z += (nz - z) * k; } else { th = wrap(nt); z = nz; } } else vel.set(0, 0);
      collide();
      const g = max(ground(th, z), waterLevel(th, z) - 1.3); vh -= 15 * dt; hf += vh * dt;
      if (hf < g - 0.35) { hf = min(g, hf + 3.2 * dt + (g - hf) * 0.02); vh = 0; } // climbing
      else if (hf <= g + 0.02) { hf = g; vh = keys.Space ? 5.5 : 0; }
      if (Q.has('walk')) window.__walk = { tm, th, z, hf, g };
      const bob = hf <= g + 0.03 ? sin(tm * (run ? 13 : 9)) * 0.03 * min(1, vel.length() / 4) : 0;
      P(th, z, hf + EYE + bob, cam.position);
      cam.quaternion.setFromAxisAngle(AZ, th).multiply(qa.setFromAxisAngle(AY, yaw)).multiply(qa.setFromAxisAngle(AX, pitch));
    }
    const p = cam.position, rr = hypot(p.x, p.y), inside = rr < R + 3 && abs(p.z) < HW + 1, ct = Math.atan2(p.x, -p.y);
    const e = sunAt(ct), camDay = inside ? sm(-0.08, 0.3, e) : 0.5; grade.uniforms.uE.value += ((inside ? e : 0.5) - grade.uniforms.uE.value) * min(1, dt * 2);
    U.uCamDay.value = camDay; hubLight.intensity = inside ? lerp(0.3, 0.12, camDay) : 0.3; air.visible = inside; air.material.uniforms.uE.value = e; air.material.uniforms.uUp.value.set(-sin(ct), cos(ct), 0);
    const under = inside && R - rr < waterLevel(ct, p.z) - 0.02 && abs(p.z - riverZ(ct)) < riverW(ct) + 3.5;
    scene.fog.density = under ? 0.085 : inside ? 0.0017 : 0.00002; U.uFogK.value = under ? 1 : qn('fog', 0); // (no haze in the drum: the far side seen clear; ?fog=1 brings it back)
    if (under != wasUnder) { wasUnder = under; U.uFogNight.value.copy(under ? fogUWn : fogN0); }
    if (under) U.uFogDay.value.copy(fogUW);
    else { // each biome has its own air: green shade, amber haze, cold white, pale gold, grey-green damp
      const fd = U.uFogDay.value.copy(fogD0), wB = biome(ct, 'bamboo'), wMp = biome(ct, 'maple'), wA = biome(ct, 'alpine'), wF = biome(ct, 'meadow'), wMs = biome(ct, 'marsh');
      fd.lerp(fogB, wB).lerp(fogMp, wMp).lerp(fogA, wA).lerp(fogF, wF).lerp(fogMs, wMs);
      U.uAlp.value = wA;
      if (inside) scene.fog.density = FOGK * 0.0017 * (1 + 0.4 * wA + 0.9 * wMs + 0.15 * wB - 0.35 * wF + 0.7 * wMp) * (1 + 1.3 * INK);
      if (INK) fd.lerp(inkFog, 0.75 * INK);
    }
    motes.visible = inside;
    scene.environmentRotation.z = (TUBE ? phi - TH0 + camT() : phi) - phi0;
    expo += ((inside ? lerp(1.4, 1.2, camDay) : 1.0) - expo) * min(1, dt * 1.5);
    renderer.toneMappingExposure = expo * EXK;
    starMat.uniforms.uB.value = inside ? lerp(1.3, 0.9, camDay) : 1.2;
    // nearest lamps get real lights
    for (let i = 0; i < world.lamps.length; i++) lampD[i] = world.lamps[i].p.distanceToSquared(p);
    const used = [];
    for (const l of pool) {
      let bi = -1, bd = 60 * 60;
      for (let i = 0; i < lampD.length; i++) if (lampD[i] < bd && !used.includes(i)) { bd = lampD[i]; bi = i; }
      if (bi < 0) { l.intensity = 0; continue; }
      used.push(bi); const L = world.lamps[bi], night = 1 - sm(0.02, 0.22, sunAt(L.t));
      l.position.copy(L.p); l.intensity = (L.big ? 200 : 22) * (L.w || 1) * night * (1 - sm(35, 60, Math.sqrt(bd))); l.distance = L.big ? 60 : 22;
    }
    { const on = raftBoat.visible; boatLight.intensity = on ? 40 * (1 - sm(-0.04, 0.1, sunAt(th))) : 0; /* (lit as the light goes, and soft: at dusk it no longer bleaches the bank) */ if (on) boatLight.position.set(0, 2.6, 5).applyMatrix4(raftBoat.matrix); }
    { // the point lights cost every lit pixel a loop over them even at zero strength: by day (all dark) they are taken out of the scene
      // altogether, and put back as dusk falls (one change of the shaders' light count each way, not every frame)
      const any = boatLight.intensity > 0.01 || pool.some(l => l.intensity > 0.01); if (any) plOff = tm; const want = any || tm - plOff < 3;
      if (want != plOn) { plOn = want; for (const l of [boatLight, ...pool]) l.visible = want; } }
    for (const a of world.anim) a(tm);
    life.update(tm, TUBE ? { tube: phi - TH0 } : phi, raftBoat.visible ? { t: th + 1.5 / R, z } : null, cam.position);
    if (updateGrass(cam)) shadowDirty = true; // (a detail switch changes what casts: redrawn with the next rate-limited redraw, not at once)
    v.copy(p).addScaledVector(U.uSun.value, 6000).project(cam);
    const front = v.z < 1 && v.z > -1, sr = hypot(v.x, v.y);
    rays.uniforms.uSunUv.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
    rays.uniforms.uVis.value += ((front ? (1 - sm(0.9, 1.7, sr)) : 0) * (inside ? sm(0.02, 0.2, e) : 0) - rays.uniforms.uVis.value) * min(1, dt * 4);
    { const ctn = ((ct % TAU) + TAU) % TAU, wn = sm(30, 2, abs((inside ? p.z : 99) - riverZ(ct)) - riverW(ct)); let fd = abs(wrap(ct - 3.5)) * R + 6, bd = 1e9;
      for (const ft of [0.78, 1.5, 2.55, 3.95, 5.05]) if (p.z < riverZ(ct)) bd = min(bd, abs(wrap(ct - ft)) * R);
      let sd = 1e9; for (const [st] of STEPS) sd = min(sd, hypot(wrap(ct - st) * R, p.z - riverZ(st)));
      audio.update(inside, camDay, wn, sm(60, 8, fd), sm(3.04, 3.12, ctn) * (1 - sm(3.44, 3.5, ctn)) * wn, max(sm(3.5, 3.56, ctn) * (1 - sm(3.98, 4.06, ctn)) * sm(45, 6, abs(p.z - riverZ(ct))), 0.7 * sm(28, 5, sd)), sm(22, 3, bd),
        { boat: raftBoat.visible ? 1 : 0, alt: R - rr - ground(ct, p.z), alpine: biome(ct, 'alpine'), bamboo: biome(ct, 'bamboo'), marsh: biome(ct, 'marsh'), under }); }
    renderRefl(inside && !under, ct, p);
    composer.render(dt);
    if (!Q.has('shot') && !Q.has('dpr') && entered && !document.hidden) { // adaptive resolution: drop the render scale while frames run long, try to win it back later
      const ad = window.__ad || (window.__ad = { sum: 0, n: 0, t: tm, hold: 0, failAt: -1e9 }); ad.sum += min(dt, 0.1); ad.n++;
      if (tm - ad.t > 2.5) { const ms = ad.sum / ad.n * 1000; ad.sum = ad.n = 0; ad.t = tm;
        // (quality first: the scale only gives way below ~30 fps and never under 0.8; a 60 Hz display that misses a frame now and then
        // averages above 17 ms, which must not drag the image down to a blocky half resolution)
        if (ms > 30 && dynK > 0.81) { if (tm - ad.hold < 6) ad.failAt = tm; dynK = max(0.8, dynK - 0.1); ad.hold = tm; refit = true; }
        else if (ms < 24 && dynK < 0.99 && tm - ad.hold > 10 && tm - ad.failAt > 45) { dynK = min(1, dynK + 0.1); ad.hold = tm; refit = true; } } }
    if (++frames == 3) document.title = 'ready';
    if (Q.has('hide') && frames < 30) { const hs = Q.get('hide').split(','); scene.traverse(o => { if (o.isMesh && o.material && o.material.customProgramCacheKey) { const k = o.material.customProgramCacheKey(); if (hs.some(h => k.startsWith(h))) o.material.visible = false; } }); } // (profiling: hide materials by key)
    if (Q.has('stats') && frames == 12) { const agg = {}; scene.traverse(o => { if (!o.isMesh || !o.visible) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1), k = (o.material.customProgramCacheKey ? o.material.customProgramCacheKey() : o.material.type) + (o.isInstancedMesh ? '*' : ''); agg[k] = (agg[k] || 0) + n; }); window.__top = Object.entries(agg).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, n]) => k + '=' + (n / 1e6).toFixed(2) + 'M').join(' '); console.log('TOP ' + Object.entries(agg).sort((x, y) => y[1] - x[1]).slice(0, 9).map(([k, n]) => k + '=' + (n / 1e6).toFixed(2) + 'M').join(' ')); }
    if (Q.has('stats')) { const pf = window.__pf || (window.__pf = { t: [], calls: 0, tris: 0 }); pf.t.push(performance.now()); if (pf.t.length > 240) pf.t.shift(); pf.calls = renderer.info.render.calls; pf.tris = renderer.info.render.triangles; }
    if (Q.has('stats')) { if (frames == 12) console.log('STATS calls=' + renderer.info.render.calls + ' tris=' + renderer.info.render.triangles + ' px=' + Math.round(innerWidth * innerHeight * renderer.getPixelRatio() ** 2)); renderer.info.reset(); }
  });
}
main().catch(e => { console.error(e, e.stack); prog.textContent = '出错了：' + e.message; });
