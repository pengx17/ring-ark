import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { R, HW, EYE, PI, TAU, WATER, ALPHA, sin, cos, abs, max, min, hypot, floor, sm, lerp, clamp, wrap, P, AX, AY, AZ, U, patch } from './common.js';
import { buildTerrain, buildWater, ground, sites, pathZ, riverZ, riverW } from './terrain.js';
import { buildWorld } from './build.js';
import { buildVeg } from './veg.js';
import { buildSky } from './sky.js';
import * as TX from './tex.js';
import { leafTex } from './trees.js';

const Q = new URLSearchParams(location.search), qn = (k, d) => Q.has(k) ? parseFloat(Q.get(k)) : d;
const hud = document.getElementById('hud'), intro = document.getElementById('intro'), prog = document.getElementById('prog');
const tick = s => new Promise(r => { prog.textContent = s; setTimeout(r, 0); });

function makeAudio() {
  let ac = null, g = {}, on = true, master;
  const noise = (len, brown) => { const b = ac.createBuffer(1, ac.sampleRate * len, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { l = (l + 0.02 * w) / 1.02; d[i] = l * 3.5; } else d[i] = w; } const s = ac.createBufferSource(); s.buffer = b; s.loop = true; s.start(); return s; };
  const chain = (src, type, f, q) => { const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const gn = ac.createGain(); gn.gain.value = 0; src.connect(fl).connect(gn).connect(master); return gn; };
  return {
    start() {
      if (ac) return; try { ac = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
      master = ac.createGain(); master.gain.value = 0.9; master.connect(ac.destination);
      g.hum = ac.createGain(); g.hum.gain.value = 0; g.hum.connect(master);
      for (const [f, a] of [[41, 0.5], [61.5, 0.3], [82.4, 0.16], [123, 0.05]]) { const o = ac.createOscillator(); o.frequency.value = f; const og = ac.createGain(); og.gain.value = a; o.connect(og).connect(g.hum); o.start(); }
      g.rumble = chain(noise(4, true), 'lowpass', 160, 0.5);
      g.wind = chain(noise(5, false), 'bandpass', 480, 0.5);
      const lfo = ac.createOscillator(); lfo.frequency.value = 0.07; const lg = ac.createGain(); lg.gain.value = 0.012; lfo.connect(lg).connect(g.wind.gain); lfo.start();
      g.water = chain(noise(3, false), 'bandpass', 1500, 0.7);
      const cr = ac.createOscillator(); cr.type = 'triangle'; cr.frequency.value = 4300; const am = ac.createGain(); am.gain.value = 0;
      const tr = ac.createOscillator(); tr.type = 'square'; tr.frequency.value = 31; const trg = ac.createGain(); trg.gain.value = 0.5; tr.connect(trg).connect(am.gain); tr.start();
      const gate = ac.createGain(); gate.gain.value = 0; const sl = ac.createOscillator(); sl.type = 'square'; sl.frequency.value = 0.9; const slg = ac.createGain(); slg.gain.value = 0.5; sl.connect(slg).connect(gate.gain); sl.start();
      g.cricket = ac.createGain(); g.cricket.gain.value = 0; cr.connect(am).connect(gate).connect(g.cricket).connect(master); cr.start();
    },
    toggle() { on = !on; if (master) master.gain.setTargetAtTime(on ? 0.9 : 0, ac.currentTime, 0.1); },
    update(inside, day, water, speed) {
      if (!ac) return; const t = ac.currentTime, set = (n, v) => n.gain.setTargetAtTime(v, t, 0.4);
      set(g.hum, inside ? 0.035 : 0.06); set(g.rumble, inside ? 0.16 : 0.3);
      set(g.wind, inside ? 0.02 + 0.03 * day + min(0.03, speed * 0.002) : 0); set(g.water, inside ? water * 0.07 : 0); set(g.cricket, inside ? (1 - day) * 0.012 : 0);
    },
  };
}

async function main() {
  const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(min(devicePixelRatio, qn('dpr', 1.5)));
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  document.body.prepend(renderer.domElement);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(68, 1, 0.2, 16000);
  scene.fog = new T.FogExp2(0x000000, 0.00125);

  await tick('载入贴图');
  const loader = new T.TextureLoader(), tex = {}, aniso = renderer.capabilities.getMaxAnisotropy();
  await Promise.all(Object.entries(TX).map(async ([k, url]) => {
    const t = await loader.loadAsync(url); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = min(8, aniso);
    if (k.endsWith('_c')) t.colorSpace = T.SRGBColorSpace; tex[k] = t;
  }));

  const S = (o, p) => patch(new T.MeshStandardMaterial(o), p);
  const pbr = (n, o = {}, p = { macro: true }) => { const m = { map: tex[n + '_c'], normalMap: tex[n + '_n'], roughness: 1, vertexColors: true, ...o }; if (tex[n + '_r']) m.roughnessMap = tex[n + '_r']; if (tex[n + '_a']) { m.aoMap = tex[n + '_a']; m.aoMapIntensity = o.aoMapIntensity ?? 0.85; } return S(m, p); };
  for (const k of ['c', 'n', 'r', 'a']) tex['stone_' + k].repeat.set(1, 2);
  const mats = {
    ivy: S({ map: leafTex(), alphaTest: 0.42, alphaToCoverage: true, vertexColors: true, roughness: 0.8, side: T.DoubleSide }),
    plaster: pbr('plaster', { aoMapIntensity: 0.7 }),
    wood: pbr('plank', { side: T.DoubleSide }),
    beam: pbr('beam', { aoMapIntensity: 0.75 }),
    siding: pbr('siding'),
    bark: S({ map: tex.bark_c, normalMap: tex.bark_n, roughness: 0.95, vertexColors: true, color: 0x8a7a6a }),
    roof: pbr('roof', { roughness: 1.6 }),
    shingle: pbr('shingle', { roughness: 1.3 }),
    stone: pbr('stone', { aoMapIntensity: 0.9, color: new T.Color(0.8, 0.8, 0.76) }),
    paint: S({ roughness: 0.6, vertexColors: true, side: T.DoubleSide }),
    cloth: S({ normalMap: tex.plaster_n, roughness: 0.95, vertexColors: true, side: T.DoubleSide }),
    metal: pbr('hull', { metalnessMap: tex.hull_m, metalness: 0.55, aoMapIntensity: 0.75, color: new T.Color(0.8, 0.83, 0.87) }),
    hull: pbr('hull', { metalnessMap: tex.hull_m, metalness: 0.45, aoMapIntensity: 0.75, side: T.DoubleSide, color: new T.Color(0.8, 0.83, 0.87) }),
    metalDark: pbr('iron', { metalness: 0.6, color: new T.Color(0.42, 0.44, 0.47) }),
    frame: S({ color: 0x8c949e, metalness: 0.8, roughness: 0.4, vertexColors: true }),
    winLit: S({ color: 0x2a3a48, metalness: 0.3, emissive: new T.Color(1, 0.62, 0.28), emissiveIntensity: 2.8, roughness: 0.1, vertexColors: true }, { night: true }),
    winDark: S({ color: 0x2a3a48, roughness: 0.08, metalness: 0.2, vertexColors: true }),
    lampGlow: S({ color: 0x332211, emissive: new T.Color(1, 0.7, 0.35), emissiveIntensity: 6, vertexColors: true }, { night: true }),
    strip: S({ color: 0x111111, emissive: new T.Color(0.7, 0.88, 1), emissiveIntensity: 1.3, vertexColors: true }),
    beacon: S({ color: 0x111111, emissive: new T.Color(1, 0.9, 0.6), emissiveIntensity: 30, vertexColors: true }, { night: true }),
    nav: S({ color: 0x111111, emissive: new T.Color(1, 0.15, 0.1), emissiveIntensity: 20, vertexColors: true }),
    glass: patch(new T.MeshPhysicalMaterial({ color: 0xbfe0ff, roughness: 0.18, metalness: 0, transparent: true, opacity: 0.1, side: T.DoubleSide, depthWrite: false, envMapIntensity: 0.45, vertexColors: true }), { key: 'glass', light: 'reflectedLight.directSpecular *= smoothstep(-.05, .25, e_); reflectedLight.directDiffuse *= smoothstep(-.05, .25, e_);' }),
  };

  await tick('生成地形');
  buildTerrain(scene, tex);
  const water = buildWater(scene);
  await tick('建造村落与船体');
  const world = buildWorld(scene, mats);
  if (world.meshes.glass) world.meshes.glass.renderOrder = 3;
  await tick('种植植被');
  const updateGrass = buildVeg(scene, tex, world.colliders, world.blocked);
  await tick('点亮星空');
  const { sky, sun: sunSprite, starMat } = buildSky(scene);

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
  motes.frustumCulled = false; scene.add(motes);
  // air glow: a thin atmosphere that turns the sky blue by day, amber toward the low sun, and clears to stars at night
  const air = new T.Mesh(new T.SphereGeometry(5200, 32, 16), new T.ShaderMaterial({
    uniforms: { uSun: U.uSun, uCamDay: U.uCamDay, uUp: { value: new T.Vector3(0, 1, 0) }, uE: { value: 0 } }, side: T.BackSide, transparent: true, depthWrite: false,
    vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.); }',
    fragmentShader: `uniform vec3 uSun, uUp; uniform float uCamDay, uE; varying vec3 vD;
      void main(){ vec3 d = normalize(vD); float h = dot(d, uUp), s = max(dot(d, uSun), 0.);
        float hz = exp(-abs(h) * 2.6);
        vec3 day = mix(vec3(.16, .3, .62), vec3(.5, .66, .86), hz);
        float low = 1. - smoothstep(.05, .5, uE);
        vec3 dusk = mix(vec3(.9, .42, .16), vec3(1., .72, .4), pow(s, 4.)) * (pow(s, 3.) * .9 + hz * .35);
        vec3 c = day * uCamDay * (1. - .55 * low) + dusk * low * smoothstep(-.2, .05, uE) + vec3(1., .8, .55) * (pow(s, 8.) * .14 + pow(s, 64.) * .5 + pow(s, 600.) * 2.) * smoothstep(-.1, .1, uE);
        float a = clamp(uCamDay * .9 + low * smoothstep(-.2, .05, uE) * (pow(s, 3.) + hz * .4), 0., .93);
        gl_FragColor = vec4(c, a); }`,
  }));
  air.frustumCulled = false; air.renderOrder = -5; scene.add(air);
  // lights
  const amb = new T.AmbientLight(0xcfe0ff, 0.95); scene.add(amb);
  const sun = new T.DirectionalLight(0xffdcae, 5.6); sun.castShadow = true;
  const SM = qn('sm', 4096); sun.shadow.mapSize.set(SM, SM);
  Object.assign(sun.shadow.camera, { left: -110, right: 110, top: 110, bottom: -110, near: 50, far: 1500 });
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = 0.07; sun.shadow.radius = 2.5;
  scene.add(sun, sun.target);
  const pool = [0, 1, 2, 3, 4, 5].map(() => { const l = new T.PointLight(0xffc78a, 0, 22, 1.6); scene.add(l); return l; });

  // colliders -> bins
  const NB = 128, bins = [...Array(NB)].map(() => []);
  for (const c of world.colliders) { const rr = (c.rr || c.r) + 1, b0 = floor((c.t - rr / R) / TAU * NB), b1 = floor((c.t + rr / R) / TAU * NB); for (let b = b0; b <= b1; b++) bins[((b % NB) + NB) % NB].push(c); }

  // post
  const rt = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, cam));
  const noAO = [water, world.meshes.glass, sky, ...scene.children.filter(o => o.material && (o.material.blending == T.AdditiveBlending || o.material.alphaTest > 0))].filter(Boolean);
  class AO extends GTAOPass { render(...a) { for (const o of noAO) { o._v = o.visible; o.visible = false; } super.render(...a); for (const o of noAO) o.visible = o._v; } }
  if (qn('ao', 1)) {
    const ao = new AO(scene, cam, 2, 2);
    ao.updateGtaoMaterial({ radius: 1.1, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1.5, rings: 2, samples: 12 });
    ao.blendIntensity = 0.95; composer.addPass(ao);
  }
  const rays = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uSunUv: { value: new T.Vector2(0.5, 0.5) }, uVis: { value: 0 }, uT: U.uTime },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSunUv; uniform float uVis, uT; varying vec2 vUv;
      void main(){
        vec3 base = texture2D(tDiffuse, vUv).rgb;
        if (uVis < .002) { gl_FragColor = vec4(base, 1.); return; }
        vec2 d = (uSunUv - vUv) / 56.; float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uT) * 31., vec2(.06711056, .00583715))));
        vec2 uv = vUv + d * j; vec3 acc = vec3(0.); float ill = 1.;
        for (int i = 0; i < 56; i++) { vec3 s = texture2D(tDiffuse, uv).rgb; float l = max(max(s.r, s.g), s.b); acc += min(s, vec3(12.)) * smoothstep(1.6, 5., l) * ill; ill *= .972; uv += d; }
        gl_FragColor = vec4(base + acc / 56. * 1.15 * uVis * vec3(1., .86, .66), 1.);
      }`,
  });
  composer.addPass(rays);
  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), 0.06, 0.75, 0.0); composer.addPass(bloom);
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uT: U.uTime, uPx: { value: new T.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uT; uniform vec2 uPx; varying vec2 vUv;
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main(){
        vec2 q = vUv - .5; float r2 = dot(q, q);
        vec3 c = vec3(texture2D(tDiffuse, vUv + q * r2 * .004).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - q * r2 * .004).b);
        vec3 nb = (texture2D(tDiffuse, vUv + vec2(uPx.x, 0.)).rgb + texture2D(tDiffuse, vUv - vec2(uPx.x, 0.)).rgb + texture2D(tDiffuse, vUv + vec2(0., uPx.y)).rgb + texture2D(tDiffuse, vUv - vec2(0., uPx.y)).rgb) * .25;
        c += clamp(c - nb, -.06, .06) * .45;
        float l = dot(c, vec3(.299, .587, .114));
        c *= mix(vec3(.84, 1.0, 1.1), vec3(1.06, 1., .92), smoothstep(.03, .55, l));
        c = mix(c, c * c * (3. - 2. * c), .22);
        c = mix(vec3(l), c, .96) + vec3(.006, .0085, .011);
        c *= 1. - .3 * smoothstep(.15, .75, r2 * 2.2);
        float g = ign(gl_FragCoord.xy + fract(uT) * 97.);
        c += (g - .5) * .02 * (1. - .5 * l) + (ign(gl_FragCoord.xy * 1.7) - .5) / 255.;
        gl_FragColor = vec4(c, 1.);
      }`,
  }));
  const gradePass = composer.passes[composer.passes.length - 1];
  const fit = () => { renderer.setSize(innerWidth, innerHeight); composer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); starMat.uniforms.uPx.value = motes.material.uniforms.uPx.value = renderer.getPixelRatio(); gradePass.uniforms.uPx.value.set(1 / (innerWidth * renderer.getPixelRatio()), 1 / (innerHeight * renderer.getPixelRatio())); };
  addEventListener('resize', fit); fit();

  // state
  const s0 = sites[0];
  let fly = false, th = qn('th', s0.t - 0.3), z = qn('z', pathZ(qn('th', s0.t - 0.3))), hf = 0, vh = 0, yaw = qn('yaw', PI / 2), pitch = qn('pitch', 0.05);
  let phi = qn('phi', th + 0.95), timeScale = 1, tm = 0;
  const DAY = qn('day', 420), fq = new T.Quaternion(), qa = new T.Quaternion(), v = new T.Vector3(), vel = new T.Vector2(), keys = {};
  hf = ground(th, z);
  if (Q.has('fly')) { fly = true; const a = Q.get('fly').split(',').map(Number), b = (Q.get('look') || '0,0,0').split(',').map(Number); cam.position.set(...a); cam.up.set(0, 0, 1); cam.lookAt(...b); fq.copy(cam.quaternion); }

  const sAx = new T.Vector3(), sAy = new T.Vector3(), sC = new T.Vector3();
  const setSun = () => {
    U.uSun.value.set(sin(ALPHA) * cos(phi), sin(ALPHA) * sin(phi), cos(ALPHA));
    // shadow frustum follows the camera (snapped to texels); wide and coarse when viewing from outside
    const cp = cam.position, far_ = hypot(cp.x, cp.y) > R + 3 || abs(cp.z) > HW + 1, half = far_ ? R + 40 : 110, sc = sun.shadow.camera;
    if (sc.right != half) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); }
    const sd = U.uSun.value, ux = sAx.set(-sd.y, sd.x, 0).normalize(), uy = sAy.crossVectors(sd, ux).normalize(), tx = 2 * half / SM;
    const c0 = far_ ? sC.set(0, 0, 0) : cp, a1 = Math.round(c0.dot(ux) / tx) * tx, a2 = Math.round(c0.dot(uy) / tx) * tx, a3 = c0.dot(sd);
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
  const startCine = fixed => {
    const pd = new T.Vector3(0.3, 0.42, -1).normalize().applyAxisAngle(AZ, phi), p0 = pd.clone().multiplyScalar(-1250);
    const pts = [p0, new T.Vector3(p0.x * 0.3, p0.y * 0.3, HW + 190), P(th - 0.3, HW * 0.3, R * 0.52), P(th + 0.3, z + 8, 46), P(th + 0.07, z, hf + EYE + 4), P(th, z, hf + EYE)];
    cine = { t: fixed != null ? fixed * 18 : 0, dur: 18, fixed: fixed != null, curve: new T.CatmullRomCurve3(pts, false, 'centripetal'), q1: walkQuat(new T.Quaternion()), tg: P(th - 0.35, z, hf + EYE + 3), tv: new T.Vector3() };
    hud.style.opacity = 0;
  };
  const stepCine = dt => {
    if (!cine.fixed) cine.t += dt;
    const u = min(1, cine.t / cine.dur), e = u * u * u * (u * (u * 6 - 15) + 10);
    cine.curve.getPoint(e, cam.position);
    cine.tv.set(0, 0, 0).lerp(cine.tg, sm(0.3, 0.75, e));
    cam.up.set(-sin(th), cos(th), 0); cam.lookAt(cine.tv);
    cam.quaternion.slerp(cine.q1, sm(0.82, 1, e));
    if (u >= 1) { cine = null; hud.style.opacity = ''; }
  };
  const audio = makeAudio();
  intro.onclick = () => { intro.style.display = 'none'; audio.start(); if (!Q.has('nocine')) startCine(); };
  addEventListener('keydown', e => { if (cine && !cine.fixed && (e.code == 'Escape' || e.code == 'Enter' || e.code == 'Space')) cine.t = cine.dur; if (e.code == 'KeyM') audio.toggle(); });
  if (Q.has('cine')) startCine(qn('cine', 0));
  let drag = false, lx = 0, ly = 0, pdx = 0, pdy = 0;
  el.onmousedown = e => { drag = true; lx = e.clientX; ly = e.clientY; };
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
    if (!fly) { fly = true; fq.copy(cam.quaternion); return; }
    const p = cam.position, r = hypot(p.x, p.y);
    if (r < R - 0.5 && r > 8 && abs(p.z) < HW - 1) {
      th = Math.atan2(p.x, -p.y); z = p.z; hf = max(ground(th, z), R - r - EYE);
      cam.getWorldDirection(v); yaw = Math.atan2(-(v.x * cos(th) + v.y * sin(th)), -v.z);
    } else { th = s0.t - 0.3; z = pathZ(th); hf = ground(th, z); yaw = PI / 2; }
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
  let last = performance.now(), frames = 0, expo = 1;
  intro.classList.add('ready'); prog.textContent = '点击进入';
  if (Q.has('shot')) { intro.style.display = 'none'; hud.style.display = 'none'; }

  renderer.setAnimationLoop(now => {
    const dt = min(0.05, (now - last) / 1e3); last = now; tm += dt;
    phi += dt * TAU / DAY * timeScale; setSun();
    U.uTime.value = tm;
    const f = K('KeyW', 'KeyS'), s = K('KeyD', 'KeyA'), run = keys.ShiftLeft || keys.ShiftRight;
    look(K('ArrowRight', 'ArrowLeft') * dt * 900, K('ArrowDown', 'ArrowUp') * dt * 600);
    if (cine) stepCine(dt);
    else if (fly) {
      const sp = (run ? 280 : 60) * dt;
      fq.multiply(qa.setFromAxisAngle(AZ, K('KeyQ', 'KeyE') * dt)).normalize();
      cam.position.add(v.set(s, K('Space', 'KeyC'), -f).multiplyScalar(sp).applyQuaternion(fq));
      cam.quaternion.copy(fq);
    } else {
      const g0 = ground(th, z), wade = g0 < WATER - 0.4, sp = (run ? 11 : 5) * (wade ? 0.5 : 1);
      const tx = (-sin(yaw) * f + cos(yaw) * s) * sp, tz = (-cos(yaw) * f - sin(yaw) * s) * sp, k = 1 - Math.exp(-dt * 10);
      vel.x += (tx - vel.x) * k; vel.y += (tz - vel.y) * k;
      const nt = th + vel.x * dt / (R - hf), nz = clamp(z + vel.y * dt, -HW + 1.2, HW - 0.8);
      if (ground(nt, nz) - hf < 1.1 || wade) { th = wrap(nt); z = nz; } else vel.set(0, 0);
      collide();
      const g = max(ground(th, z), WATER - 1.3); vh -= 15 * dt; hf += vh * dt;
      if (hf <= g + 0.02) { hf = lerp(hf < g ? g : hf, g, 1); vh = keys.Space ? 5.5 : 0; }
      const bob = hf <= g + 0.03 ? sin(tm * (run ? 13 : 9)) * 0.03 * min(1, vel.length() / 4) : 0;
      P(th, z, hf + EYE + bob, cam.position);
      cam.quaternion.setFromAxisAngle(AZ, th).multiply(qa.setFromAxisAngle(AY, yaw)).multiply(qa.setFromAxisAngle(AX, pitch));
    }
    const p = cam.position, rr = hypot(p.x, p.y), inside = rr < R + 3 && abs(p.z) < HW + 1, ct = Math.atan2(p.x, -p.y);
    const e = sin(ALPHA) * sin(phi - ct), camDay = inside ? sm(-0.08, 0.3, e) : 0.5;
    U.uCamDay.value = camDay; air.visible = inside; air.material.uniforms.uE.value = e; air.material.uniforms.uUp.value.set(-sin(ct), cos(ct), 0);
    scene.fog.density = inside ? 0.00125 : 0.00002;
    motes.visible = inside;
    scene.environmentRotation.z = phi - phi0;
    expo += ((inside ? lerp(1.2, 1.3, camDay) : 1.0) - expo) * min(1, dt * 1.5);
    renderer.toneMappingExposure = expo;
    starMat.uniforms.uB.value = inside ? lerp(1.3, 0.45, camDay) : 1.2;
    // nearest lamps get real lights
    for (let i = 0; i < world.lamps.length; i++) lampD[i] = world.lamps[i].p.distanceToSquared(p);
    const used = [];
    for (const l of pool) {
      let bi = -1, bd = 60 * 60;
      for (let i = 0; i < lampD.length; i++) if (lampD[i] < bd && !used.includes(i)) { bd = lampD[i]; bi = i; }
      if (bi < 0) { l.intensity = 0; continue; }
      used.push(bi); const L = world.lamps[bi], night = 1 - sm(-0.06, 0.1, sin(ALPHA) * sin(phi - L.t));
      l.position.copy(L.p); l.intensity = (L.big ? 200 : 34) * night * (1 - sm(35, 60, Math.sqrt(bd))); l.distance = L.big ? 60 : 22;
    }
    for (const a of world.anim) a(tm);
    updateGrass(cam);
    v.copy(p).addScaledVector(U.uSun.value, 6000).project(cam);
    const front = v.z < 1 && v.z > -1, sr = hypot(v.x, v.y);
    rays.uniforms.uSunUv.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
    rays.uniforms.uVis.value += ((front ? (1 - sm(0.9, 1.7, sr)) : 0) * (inside ? 1 : 0.5) - rays.uniforms.uVis.value) * min(1, dt * 4);
    audio.update(inside, camDay, sm(22, 2, abs((inside ? p.z : 99) - riverZ(ct)) - riverW(ct)), hypot(vel.x, vel.y));
    composer.render(dt);
    if (++frames == 3) document.title = 'ready';
  });
}
main().catch(e => { console.error(e); prog.textContent = '出错了：' + e.message; });
