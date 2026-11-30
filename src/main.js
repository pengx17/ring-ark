import * as T from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { R, HW, EYE, Z_SUN, PI, TAU, WATER, sin, cos, abs, max, min, hypot, floor, sm, lerp, clamp, wrap, P, AX, AY, AZ, U, patch } from './common.js';
import { buildTerrain, buildWater, foamTex, waterLevel, ground, riverZ, riverW, pathZ, TD, TP } from './terrain.js';
import { buildWorld } from './build.js';
import { buildVeg } from './veg.js';
import { buildSky } from './sky.js';
import { owlkWallTex, lanternTex, towerWinTex, bronzeHullTex } from './hulltex.js';
import * as TX from './tex.js';
import { makeAudio } from './audio.js';
import { buildLife } from './life.js';
import { leafTex } from './trees.js';

const Q = new URLSearchParams(location.search), qn = (k, d) => Q.has(k) ? parseFloat(Q.get(k)) : d;
const hud = document.getElementById('hud'), intro = document.getElementById('intro'), prog = document.getElementById('prog'), tagEl = document.getElementById('sector');
const tick = s => new Promise(r => { prog.textContent = s; setTimeout(r, 0); });

async function main() {
  const renderer = new T.WebGLRenderer({ antialias: false, powerPreference: 'high-performance' });
  renderer.setPixelRatio(min(devicePixelRatio, qn('dpr', 1.5)));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  document.body.prepend(renderer.domElement);

  const scene = new T.Scene();
  const cam = new T.PerspectiveCamera(68, 1, 0.25, 16000);
  scene.fog = new T.FogExp2(0x1e3840, 0.00145);

  await tick('载入材质与纹理');
  const loader = new T.TextureLoader(), tex = {}, aniso = renderer.capabilities.getMaxAnisotropy();
  await Promise.all(Object.entries(TX).map(async ([k, url]) => {
    const t = await loader.loadAsync(url); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = min(8, aniso);
    if (k.endsWith('_c')) t.colorSpace = T.SRGBColorSpace;
    tex[k] = t;
  }));

  const foam = foamTex();
  const owlkMap = owlkWallTex(), lanMap = lanternTex(), twinMap = towerWinTex(), brzMap = bronzeHullTex();
  const S = (o, p) => patch(new T.MeshStandardMaterial(o), p);
  const pbr = (n, o = {}, p = { macro: true }) => {
    const m = { map: tex[n + '_c'], normalMap: tex[n + '_n'], roughness: 1, vertexColors: true, ...o };
    if (tex[n + '_r']) m.roughnessMap = tex[n + '_r'];
    if (tex[n + '_a']) { m.aoMap = tex[n + '_a']; m.aoMapIntensity = o.aoMapIntensity ?? 0.85; }
    return S(m, p);
  };
  for (const k of ['c', 'n', 'r', 'a']) tex['stone_' + k].repeat.set(1, 1.8);
  tex.leafCluster = leafTex(tex);

  const mats = {
    owlk: S({ map: owlkMap, normalMap: tex.siding_n, roughness: 0.88, vertexColors: true }, { macro: true }),
    wood: pbr('plank', { side: T.DoubleSide }),
    beam: pbr('beam', { aoMapIntensity: 0.8 }),
    shingle: pbr('shingle', { roughness: 1.25 }),
    stone: pbr('stone', { aoMapIntensity: 0.9, color: new T.Color(0.76, 0.82, 0.82) }),
    bronze: S({ map: brzMap, normalMap: tex.hull_n, roughness: 0.56, metalness: 0.62, vertexColors: true }, { macro: true }),
    hull: pbr('hull', { metalnessMap: tex.hull_m, metalness: 0.58, aoMapIntensity: 0.8, side: T.DoubleSide, color: new T.Color(0.55, 0.58, 0.56) }),
    metalDark: pbr('iron', { metalness: 0.68, roughness: 0.5, color: new T.Color(0.32, 0.34, 0.33) }),
    winDark: S({ color: 0x0e181a, roughness: 0.15, metalness: 0.3, vertexColors: true }),
    lantern: S({ map: lanMap, color: 0x302010, emissive: new T.Color(1.0, 0.66, 0.28), emissiveMap: lanMap, emissiveIntensity: 3.8, roughness: 0.2, vertexColors: true }, { night: true }),
    greenFire: S({ color: 0x0c3028, emissive: new T.Color(0.18, 1.0, 0.78), emissiveIntensity: 4.5, roughness: 0.15, vertexColors: true }),
    towerWin: S({ map: twinMap, color: 0x102822, emissive: new T.Color(0.25, 1.0, 0.78), emissiveMap: twinMap, emissiveIntensity: 3.4, roughness: 0.2, vertexColors: true }),
    strip: S({ color: 0x202828, emissive: new T.Color(0.92, 0.96, 0.92), emissiveIntensity: 2.6, vertexColors: true }),
    sail: S({ color: 0x1a5642, emissive: new T.Color(0.08, 0.34, 0.26), emissiveIntensity: 0.9, roughness: 0.35, metalness: 0.3, transparent: true, opacity: 0.78, side: T.DoubleSide, vertexColors: true }),
    fall: patch(new T.MeshLambertMaterial({ color: 0xdff2f0, map: foam, transparent: true, depthWrite: false, side: T.DoubleSide, vertexColors: true }), {
      key: 'fall', noMist: true,
      diffuse: `{ vec2 u_ = vMapUv;
        float a_ = texture2D(map, vec2(u_.y * 1.4 + uTime * .65, u_.x * 1.3)).r * .55 + texture2D(map, vec2(u_.y * 3.1 + uTime * 1.05, u_.x * 2.7 + .3)).r * .45;
        float b_ = texture2D(map, vec2(u_.y * .7 + uTime * .35, u_.x * .6 + .7)).r;
        float ed_ = smoothstep(0., .16, u_.x) * smoothstep(1., .84, u_.x);
        diffuseColor = vec4(vec3(.68, .88, .86) + .3 * a_, clamp((.38 + .72 * a_) * (.55 + .55 * b_), 0., 1.) * ed_ * vColor.r); }`,
      light: 'reflectedLight.indirectDiffuse *= 1.4;'
    }),
  };

  await tick('雕刻峡湾与河谷');
  buildTerrain(scene, tex);
  const water = buildWater(scene, tex, foam);

  await tick('建造陌生者号巨构与聚落');
  const world = buildWorld(scene, mats);

  await tick('种植秋林与河岸芦苇');
  const updateGrass = buildVeg(scene, tex, world.colliders, world.blocked);

  await tick('点亮中轴人工太阳');
  const { sky, sun: outerSun, starMat, coreGroup, updateCore } = buildSky(scene);
  const life = buildLife(scene, world.smokes, mats);

  // Floating twilight spores / dust motes
  const motes = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSunPower: U.uSunPower, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float uTime, uPx; varying float vA;
      void main(){ vec3 p = position + uTime * vec3(.10, .05, .08) * (fract(position.yzx * .37) - .3) * 3.;
        p = mod(p - cameraPosition + 15., 30.) - 15. + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; float d = -mv.z;
        gl_PointSize = uPx * clamp(24. / max(1., d), 1., 4.5); vA = smoothstep(15., 9., d) * smoothstep(.4, 1.6, d); }`,
    fragmentShader: `uniform float uSunPower; varying float vA;
      void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.88, .92, .76) * smoothstep(.5, 0., d) * vA * (.06 + .24 * uSunPower), 1.); }`,
  }));
  { const a = new Float32Array(750 * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 30; motes.geometry.setAttribute('position', new T.BufferAttribute(a, 3)); }
  motes.frustumCulled = false; scene.add(motes);

  // Lights:
  // 1. Rich teal-slate ambient fill (for deep moody Stranger shadows!)
  const amb = new T.AmbientLight(0x52828a, 1.05); scene.add(amb);
  // 2. High-res shadow-casting DirectionalLight following camera from the Central Artificial Sun (or outer sun in deep space!)
  const sun = new T.DirectionalLight(0xffefd2, 4.6);
  sun.castShadow = true;
  const SM = qn('sm', 4096);
  sun.shadow.mapSize.set(SM, SM);
  Object.assign(sun.shadow.camera, { left: -125, right: 125, top: 125, bottom: -125, near: 40, far: 1200 });
  sun.shadow.bias = -0.00025; sun.shadow.normalBias = 0.08; sun.shadow.radius = 2.6;
  scene.add(sun, sun.target);

  // 3. Dynamic pool of real point lights for nearest lanterns & green fire braziers
  const pool = [0, 1, 2, 3, 4, 5, 6, 7].map(() => { const l = new T.PointLight(0xffb86a, 0, 26, 1.5); scene.add(l); return l; });

  // Spatial collider bins
  const NB = 128, bins = [...Array(NB)].map(() => []);
  for (const c of world.colliders) {
    const rr = (c.rr || c.r) + 1, b0 = floor((c.t - rr / R) / TAU * NB), b1 = floor((c.t + rr / R) / TAU * NB);
    for (let b = b0; b <= b1; b++) bins[((b % NB) + NB) % NB].push(c);
  }

  // Post-processing pipeline (HalfFloat MSAA + GTAO + Central Sun God-Rays + Subtle Bloom + Filmic Teal-Gold Grade)
  const rt = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 4 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, cam));
  const noAO = [water, sky, coreGroup, ...scene.children.filter(o => o.material && (o.material.blending == T.AdditiveBlending || o.material.alphaTest > 0)), world.meshes.fall, ...life.noAO].filter(Boolean);
  class AO extends GTAOPass {
    render(...a) {
      for (const o of noAO) { o._v = o.visible; o.visible = false; }
      super.render(...a);
      for (const o of noAO) o.visible = o._v;
    }
  }
  if (qn('ao', 1)) {
    const ao = new AO(scene, cam, 2, 2);
    ao.updateGtaoMaterial({ radius: 1.25, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: 12, distanceFallOff: 1, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 6, radiusExponent: 1.5, rings: 2, samples: 12 });
    ao.blendIntensity = 0.88;
    composer.addPass(ao);
  }

  // Soft volumetric god-rays strictly around the Central Artificial Sun (never streaking off lanterns!)
  const rays = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uSunUv: { value: new T.Vector2(0.5, 0.5) }, uVis: { value: 0 }, uT: U.uTime },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSunUv; uniform float uVis, uT; varying vec2 vUv;
      void main(){
        vec3 base = texture2D(tDiffuse, vUv).rgb;
        // Sanitize any NaN/Inf from half-float buffer before UnrealBloomPass downsamples it!
        base = clamp(mix(base, vec3(0.), bvec3(isnan(base.r) || isinf(base.r), isnan(base.g) || isinf(base.g), isnan(base.b) || isinf(base.b))), vec3(0.), vec3(24.));
        if (uVis < .004) { gl_FragColor = vec4(base, 1.); return; }
        vec2 d = (uSunUv - vUv) / 48.;
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uT) * 29., vec2(.06711056, .00583715))));
        vec2 uv = vUv + d * j; vec3 acc = vec3(0.); float ill = 1.;
        for (int i = 0; i < 48; i++) {
          vec3 s = texture2D(tDiffuse, uv).rgb;
          s = clamp(mix(s, vec3(0.), bvec3(isnan(s.r) || isinf(s.r), isnan(s.g) || isinf(s.g), isnan(s.b) || isinf(s.b))), vec3(0.), vec3(12.));
          float l = max(max(s.r, s.g), s.b);
          acc += min(s, vec3(9.)) * smoothstep(4.2, 7.5, l) * ill;
          ill *= .968; uv += d;
        }
        gl_FragColor = vec4(base + acc / 48. * 1.45 * uVis * vec3(.92, .96, .84), 1.);
      }`,
  });
  composer.addPass(rays);

  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), 0.16, 0.72, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // Signature Echoes of the Eye filmic split-tone color grade (cool emerald-teal shadows, warm pale-gold highlights, subtle vignette)
  const gradePass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uT: U.uTime, uPx: { value: new T.Vector2(1, 1) } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uT; uniform vec2 uPx; varying vec2 vUv;
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main(){
        vec2 q = vUv - .5; float r2 = dot(q, q);
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        float l = dot(c, vec3(.299, .587, .114));
        // Split-tone: cool deep teal in shadows, warm sunlit ivory in highlights
        c *= mix(vec3(.80, 1.03, 1.08), vec3(1.04, 1.00, .93), smoothstep(.04, .62, l));
        // Gentle filmic S-curve + rich shadow floor
        c = mix(c, c * c * (3. - 2. * c), .18);
        c = mix(vec3(l), c, .94) + vec3(.003, .009, .011);
        c *= 1. - .34 * smoothstep(.18, .78, r2 * 2.1);
        float g = ign(gl_FragCoord.xy + fract(uT) * 97.);
        c += (g - .5) * .014 * (1. - .5 * l) + (ign(gl_FragCoord.xy * 1.7) - .5) / 255.;
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  composer.addPass(gradePass);

  const fit = () => {
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    starMat.uniforms.uPx.value = motes.material.uniforms.uPx.value = renderer.getPixelRatio();
    life.resize(renderer.getPixelRatio(), innerHeight);
    gradePass.uniforms.uPx.value.set(1 / (innerWidth * renderer.getPixelRatio()), 1 / (innerHeight * renderer.getPixelRatio()));
  };
  addEventListener('resize', fit); fit();

  // =========================================================================
  // SPAWN STATE & SCENIC VIEWPOINTS (Keys 1-5 + Raft Cruise B + Fly F)
  // =========================================================================
  const SPAWN_T = 0.28 + 2.3 / R, SPAWN_Z = riverZ(0.28) + riverW(0.28) - 5.2, SPAWN_H = waterLevel(0.28, SPAWN_Z) + 0.95;
  let fly = false, raftMode = false, raftT = SPAWN_T;
  let th = qn('th', SPAWN_T), z = qn('z', SPAWN_Z), hf = ground(th, z), vh = 0;
  let yaw = qn('yaw', -PI / 2 + 0.08), pitch = qn('pitch', 0.18);
  let eclipseTarget = Q.has('eclipse') ? 1 : 0, eclipsePhase = eclipseTarget, autoCycle = false, tm = 0;
  const fq = new T.Quaternion(), qa = new T.Quaternion(), v = new T.Vector3(), vel = new T.Vector2(), keys = {};

  const walkQuat = (t_, y_, p_, o = new T.Quaternion()) =>
    o.setFromAxisAngle(AZ, t_).multiply(qa.setFromAxisAngle(AY, y_)).multiply(qa.setFromAxisAngle(AX, p_));

  const VIEWS = [
    // 1: River Lowlands Pier (clean water-edge vista: teal river, moored raft, stilt village, arched bridge & curving ring overhead!)
    () => { fly = false; raftMode = false; th = SPAWN_T; z = SPAWN_Z; hf = SPAWN_H; yaw = -PI / 2 + 0.08; pitch = 0.18; },
    // 2: Cinder Isles Tower & Stilt Town (high over-water vista framing the 34m Island Tower, emerald tracery windows & in-water stilt village!)
    () => {
      fly = true; raftMode = false;
      const p2 = P(1.42, 6.5, waterLevel(1.42, 0) + 12.5);
      const t2 = P(1.68, -1.0, waterLevel(1.68, 0) + 19.0);
      cam.position.copy(p2); cam.up.set(-p2.x, -p2.y, 0).normalize(); cam.lookAt(t2); fq.copy(cam.quaternion);
    },
    // 3: Hidden Gorge High Chasm (clean centered bridge vista down the sheer basalt gorge, cliffside lodges & emerald ruin!)
    () => {
      fly = true; raftMode = false;
      const p3 = P(2.86, riverZ(2.86), ground(2.86, riverZ(2.86)) + 3.2);
      const t3 = P(3.16, riverZ(3.16), waterLevel(3.16, 0) + 6.0);
      cam.position.copy(p3); cam.up.set(-p3.x, -p3.y, 0).normalize(); cam.lookAt(t3); fq.copy(cam.quaternion);
    },
    // 4: Reservoir & Curved Dam Vista (recreating the jaw-dropping ign_res_0.jpg composition!)
    () => {
      fly = true; raftMode = false;
      const p4 = P(4.92, -3.5, waterLevel(4.92, 0) + 12.0);
      const t4 = P(5.32, 0, waterLevel(5.32, 0) + 18.0);
      cam.position.copy(p4); cam.up.set(-p4.x, -p4.y, 0).normalize(); cam.lookAt(t4); fq.copy(cam.quaternion);
    },
    // 5: Outer Space Megastructure (dramatic 3/4 oblique view: dark armored Stranger drum + 6 emerald solar sails + eclipsed sun + ringed gas giant!)
    () => {
      fly = true; raftMode = false;
      cam.position.set(-280, -105, HW + 410);
      cam.up.set(0, 1, 0);
      cam.lookAt(25, 10, -25);
      fq.copy(cam.quaternion);
    },
  ];
    if (Q.has('view')) { const vi = clamp(parseInt(Q.get('view'), 10) - 1, 0, VIEWS.length - 1); VIEWS[vi](); }
    if (Q.has('fly')) {
    fly = true;
    const a = Q.get('fly').split(',').map(Number), b = (Q.get('look') || '0,0,0').split(',').map(Number);
    cam.position.set(...a); cam.up.set(0, 1, 0); cam.lookAt(...b); fq.copy(cam.quaternion);
  }

  // Environment reflection probe (captured inside the Stranger so water & bronze reflect the teal canyon!)
  const sAx = new T.Vector3(), sAy = new T.Vector3(), outerSunDir = new T.Vector3(-0.36, 0.28, -0.89).normalize();
  const updateSunLight = (inside, ct, sunPower) => {
    const sc = sun.shadow.camera;
    if (inside) {
      // Point from Central Artificial Sun (0, 0, Z_SUN) with a crisp 22° tangential rake for dramatic canyon shadows!
      const localFloor = P(ct, 0, 0, v);
      const toCore = new T.Vector3(0, 0, Z_SUN).sub(localFloor).normalize();
      const tang = new T.Vector3(cos(ct), sin(ct), 0);
      U.uSun.value.copy(toCore).addScaledVector(tang, 0.34).normalize();
      const half = 125;
      if (sc.right != half) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); }
      const sd = U.uSun.value, ux = sAx.set(-sd.y, sd.x, 0).normalize(), uy = sAy.crossVectors(sd, ux).normalize(), tx = 2 * half / SM;
      const cp = cam.position, a1 = Math.round(cp.dot(ux) / tx) * tx, a2 = Math.round(cp.dot(uy) / tx) * tx, a3 = cp.dot(sd);
      sun.target.position.set(0, 0, 0).addScaledVector(ux, a1).addScaledVector(uy, a2).addScaledVector(sd, a3);
      sun.position.copy(sun.target.position).addScaledVector(sd, 340);
      sun.intensity = lerp(0.55, 4.9, sunPower);
      sun.color.setRGB(lerp(0.45, 1.0, sunPower), lerp(0.75, 0.94, sunPower), lerp(0.78, 0.80, sunPower));
      amb.intensity = lerp(0.42, 1.12, sunPower);
      amb.color.setRGB(lerp(0.14, 0.34, sunPower), lerp(0.32, 0.56, sunPower), lerp(0.38, 0.60, sunPower));
    } else {
      U.uSun.value.copy(outerSunDir);
      const half = R + 120;
      if (sc.right != half) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); }
      sun.target.position.set(0, 0, 0);
      sun.position.copy(outerSunDir).multiplyScalar(900);
      sun.intensity = 4.2;
      sun.color.setRGB(1.0, 0.90, 0.76);
      amb.intensity = 0.32;
      amb.color.setRGB(0.24, 0.38, 0.44);
    }
  };
  updateSunLight(true, SPAWN_T, 0.94);

  await tick('采集环境反射');
  {
    const crt = new T.WebGLCubeRenderTarget(256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    const cc = new T.CubeCamera(1, 16000, crt);
    P(SPAWN_T, 0, 45, cc.position);
    scene.updateMatrixWorld(true);
    cc.update(renderer, scene);
    scene.environment = crt.texture;
    scene.environmentIntensity = 0.58;
  }

  // =========================================================================
  // CINEMA-GRADE 18-SECOND OPENING FLY-IN
  // Two-phase C1-continuous spline:
  //   Phase A (0.00 -> 0.34, 6.1s): 3/4 Deep Space hero shot -> glides DEAD-CENTER through the 18m axial docking portal (ZERO clipping!)
  //   Phase B (0.34 -> 1.00, 11.9s): Sweeps inside the sealed drum past the Artificial Sun -> swoops into the misty teal canyon -> settles onto River Lowlands pier!
  // =========================================================================
  let cine = null;
  const startCine = fixedFrac => {
    raftMode = false; fly = false;
    const spawnEye = P(SPAWN_T, SPAWN_Z, SPAWN_H + EYE);
    const spawnQ = walkQuat(SPAWN_T, -PI / 2 + 0.08, 0.18, new T.Quaternion());
    const spawnFwd = new T.Vector3(0, 0, -1).applyQuaternion(spawnQ);
    const spawnLook = spawnEye.clone().addScaledVector(spawnFwd, 48);

    // Phase A: Space approach straight through the 18m axial portal (guaranteed r <= 7m at z = HW, never near the sun at z = -10!)
    const pSpace = new T.CatmullRomCurve3([
      new T.Vector3(-210, -72, HW + 365),
      new T.Vector3(-56, -20, HW + 165),
      new T.Vector3(0, -4, HW + 52),
      new T.Vector3(0, -10, HW - 18),
    ], false, 'centripetal', 0.5);
    const lSpace = new T.CatmullRomCurve3([
      new T.Vector3(18, 6, -15),
      new T.Vector3(4, 2, -20),
      new T.Vector3(0, -4, -25),
      new T.Vector3(12, -26, -30),
    ], false, 'centripetal', 0.5);

    // Phase B: Entirely INSIDE the hollow drum, sweeping cleanly UNDERNEATH the central sun (z=-10) into the misty canyon!
    const pInside = new T.CatmullRomCurve3([
      new T.Vector3(0, -10, HW - 18),                  // b=0.00: Just cleared axial portal, hollow ringworld & central sun ahead!
      new T.Vector3(-6, -68, HW - 44),                 // b=0.22: Sweeping smoothly underneath the central sun & bronze gimbals
      new T.Vector3(-18, -142, -6),                    // b=0.44: High sweeping aerial view down the curved canyon
      P(6.04, riverZ(6.04), 24),                       // b=0.64: Descending over foaming rapids & dark coastal pines
      P(0.14, riverZ(0.14) - 1.5, 8.2),                // b=0.84: Gliding low over teal river past horned stilt lodges
      spawnEye.clone(),                                // b=1.00: Settling gently onto the River Lowlands wooden pier!
    ], false, 'centripetal', 0.5);
    const lInside = new T.CatmullRomCurve3([
      new T.Vector3(12, -26, -30),                     // b=0.00: Matches Phase A end target seamlessly!
      new T.Vector3(36, -64, -18),                     // b=0.22: Sweeping gaze across the curving opposite ring & canyon
      P(0.24, riverZ(0.24), 26),                       // b=0.44: Framing full soaring river valley & geodesic domes!
      P(0.36, riverZ(0.36), 16),                       // b=0.64: Looking downriver into the misty village canyon
      P(0.50, riverZ(0.50) - 2, 10),                   // b=0.84: Framing arched bridge, stilt lodges & Island Tower overhead
      spawnLook.clone(),                               // b=1.00: Exact spawn framing!
    ], false, 'centripetal', 0.5);

    pSpace.arcLengthDivisions = 400; lSpace.arcLengthDivisions = 400;
    pInside.arcLengthDivisions = 600; lInside.arcLengthDivisions = 600;
    const dur = 18.0;
    cine = {
      t: fixedFrac != null ? clamp(fixedFrac, 0, 1) * dur : 0,
      dur, fixed: fixedFrac != null,
      pSpace, lSpace, pInside, lInside, spawnQ,
      up0: new T.Vector3(0, 1, 0), up: new T.Vector3(0, 1, 0),
      tgt: new T.Vector3(),
    };
    hud.style.opacity = '0';
  };

  const stepCine = dt => {
    if (!cine.fixed) cine.t += dt;
    const raw = clamp(cine.t / cine.dur, 0, 1);
    const c = cam.position;
    const split = 0.34;
    if (raw <= split) {
      const a = raw / split;
      // Gentle ease-in-out speed in space so portal glide feels authoritative and crisp
      const ua = lerp(a, a * a * (3 - 2 * a), 0.35);
      cine.pSpace.getPointAt(ua, c);
      cine.lSpace.getPointAt(ua, cine.tgt);
    } else {
      const b = (raw - split) / (1 - split);
      // Smooth continuous cruise with gentle ease-out landing in final 2.8 seconds
      const ub = b < 0.80 ? (b / 0.80) * 0.88 : lerp(0.88, 1.0, 1 - Math.pow(1 - (b - 0.80) / 0.20, 2.2));
      cine.pInside.getPointAt(ub, c);
      cine.lInside.getPointAt(ub, cine.tgt);
    }

    // Continuous UP transport: stays (0,1,0) through space & portal, blends smoothly to local radial UP inside canyon (ZERO roll jump!)
    const r_ = hypot(c.x, c.y) || 1;
    const inBlend = sm(split + 0.08, split + 0.28, raw);
    cine.up.set(-c.x / r_, -c.y / r_, 0).lerp(cine.up0, 1 - inBlend).normalize();

    // Dynamic IMAX FOV breath: 54° in space -> opens to 74° right after clearing the portal -> settles smoothly to 68°
    const fov = 54 + 20 * sm(split - 0.04, split + 0.16, raw) - 6 * sm(0.76, 1.0, raw);
    if (abs(cam.fov - fov) > 0.05) { cam.fov = fov; cam.updateProjectionMatrix(); }

    cam.up.copy(cine.up);
    cam.lookAt(cine.tgt);
    cam.quaternion.slerp(cine.spawnQ, sm(0.92, 1.0, raw));

    if (cine.t >= cine.dur && !cine.fixed) {
      cine = null;
      cam.fov = 68; cam.updateProjectionMatrix();
      th = SPAWN_T; z = SPAWN_Z; hf = SPAWN_H; yaw = -PI / 2 + 0.08; pitch = 0.18;
      hud.style.opacity = '';
    }
  };

  // =========================================================================
  // INPUTS, RAFT CRUISE, VIEWPOINTS & COLLISION
  // =========================================================================
  const audio = makeAudio();
  window.__setCine = u => { intro.style.display = 'none'; hud.style.display = 'none'; if (tagEl) tagEl.style.display = 'none'; startCine(u); };
  intro.onclick = () => { intro.style.display = 'none'; audio.start(!Q.has('nocine')); if (!Q.has('nocine') && !Q.has('view')) startCine(); };
  if (Q.has('cine')) startCine(qn('cine', 0));

  const toggleFly = () => {
    raftMode = false;
    if (!fly) { fly = true; fq.copy(cam.quaternion); return; }
    const p = cam.position, r_ = hypot(p.x, p.y);
    if (r_ < R - 0.5 && r_ > 12 && abs(p.z) < HW - 1) {
      th = Math.atan2(p.x, -p.y); z = p.z; hf = max(ground(th, z), R - r_ - EYE);
      cam.getWorldDirection(v); yaw = Math.atan2(-(v.x * cos(th) + v.y * sin(th)), -v.z);
    } else { VIEWS[0](); return; }
    pitch = 0; vh = 0; fly = false;
  };

  addEventListener('keydown', e => {
    keys[e.code] = 1;
    if (cine && !cine.fixed && (e.code == 'Escape' || e.code == 'Enter' || e.code == 'Space')) { cine.t = cine.dur; return; }
    if (e.code == 'KeyF') toggleFly();
    if (e.code == 'KeyB') { cine = null; fly = false; raftMode = !raftMode; if (raftMode) { raftT = th; yaw = -PI / 2; pitch = 0.12; } else { hf = max(ground(th, z), waterLevel(th, z) + 0.5); } }
    if (e.code == 'KeyR') { intro.style.display = 'none'; startCine(); }
    if (e.code == 'KeyN') { autoCycle = false; eclipseTarget = eclipseTarget > 0.5 ? 0 : 1; }
    if (e.code == 'KeyT') autoCycle = !autoCycle;
    if (e.code == 'KeyM') audio.toggle();
    if (e.code == 'KeyH') hud.style.display = hud.style.display == 'none' ? '' : 'none';
    if (e.code == 'KeyL') { if (document.pointerLockElement == renderer.domElement) document.exitPointerLock(); else renderer.domElement.requestPointerLock(); }
    if (e.code >= 'Digit1' && e.code <= 'Digit5') { cine = null; cam.fov = 68; cam.updateProjectionMatrix(); hud.style.opacity = ''; VIEWS[parseInt(e.code[5], 10) - 1](); }
    if (e.code == 'Space') e.preventDefault();
  });
  addEventListener('keyup', e => keys[e.code] = 0);

  const el = renderer.domElement, SENS = 0.0017 * qn('sens', 1);
  const look = (mx, my) => {
    const dx = mx * SENS, dy = my * SENS;
    if (fly) fq.multiply(qa.setFromAxisAngle(AY, -dx)).multiply(qa.setFromAxisAngle(AX, -dy)).normalize();
    else { yaw -= dx; pitch = clamp(pitch - dy, -1.48, 1.48); }
  };
  let drag = false, lx = 0, ly = 0, pdx = 0, pdy = 0;
  el.onmousedown = e => { drag = true; lx = e.clientX; ly = e.clientY; };
  addEventListener('mouseup', () => drag = false);
  addEventListener('mousemove', e => {
    if (document.pointerLockElement == el) {
      const mx = e.movementX || 0, my = e.movementY || 0;
      if (abs(mx) > 90 + 5 * abs(pdx) || abs(my) > 90 + 5 * abs(pdy)) { pdx = pdy = 30; return; }
      pdx = mx; pdy = my; look(mx, my);
    } else if (drag) { look(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; }
  });

  function collide() {
    const b = ((floor(th / TAU * NB) % NB) + NB) % NB, pr = 0.42;
    for (const c of bins[b]) {
      const ds = wrap(th - c.t) * R, dz = z - c.z;
      if (c.r) {
        const d = hypot(ds, dz), m = c.r + pr;
        if (d < m && d > 1e-4) { th += ds / d * (m - d) / R; z += dz / d * (m - d); }
      } else {
        const cy = cos(c.yaw), sy = sin(c.yaw), lx_ = ds * cy - dz * sy, lz_ = ds * sy + dz * cy;
        const px = c.hw + pr - abs(lx_), pz = c.hd + pr - abs(lz_);
        if (px > 0 && pz > 0) {
          let nx = lx_, nz = lz_;
          if (px < pz) nx += Math.sign(lx_ || 1) * px; else nz += Math.sign(lz_ || 1) * pz;
          th = c.t + (nx * cy + nz * sy) / R; z = c.z + (-nx * sy + nz * cy);
        }
      }
    }
  }

  const sectorName = (t_, inside) => {
    if (!inside) return '深空 · 陌生者号外环';
    const tt = ((t_ % TAU) + TAU) % TAU;
    if (tt < 1.05 || tt > 5.65) return '河谷低地 · River Lowlands';
    if (tt < 2.35) return '余烬群岛 · Cinder Isles';
    if (tt < 4.02) return '隐秘峡谷 · Hidden Gorge';
    if (tt < 5.20) return '高地水库 · Reservoir';
    return '弧形巨坝 · The Dam';
  };

  const K = (a, b) => (keys[a] ? 1 : 0) - (keys[b] ? 1 : 0);
  const lampD = world.lamps.map(() => 0);
  let last = performance.now(), frames = 0, expo = 1.15;
  intro.classList.add('ready'); prog.textContent = '点击进入陌生者号';
  if (Q.has('shot')) { intro.style.display = 'none'; hud.style.display = 'none'; if (tagEl) tagEl.style.display = 'none'; }

  renderer.setAnimationLoop(now => {
    const dt = min(0.05, (now - last) / 1e3); last = now; tm += dt;
    U.uTime.value = tm;

    // Solar sail eclipse / twilight cycle
    if (autoCycle) eclipseTarget = 0.5 - 0.5 * cos(tm * 0.18);
    eclipsePhase += (eclipseTarget - eclipsePhase) * min(1, dt * 1.6);
    const sunPower = lerp(0.95, 0.14, eclipsePhase);
    U.uSunPower.value = sunPower;

    const f = K('KeyW', 'KeyS'), s = K('KeyD', 'KeyA'), run = keys.ShiftLeft || keys.ShiftRight;
    look(K('ArrowRight', 'ArrowLeft') * dt * 850, K('ArrowDown', 'ArrowUp') * dt * 580);

    if (cine) {
      stepCine(dt);
    } else if (raftMode) {
      // Iconic wooden raft drift cruising right down the ring river!
      raftT = (raftT + dt * (run ? 0.085 : 0.036)) % TAU;
      if (raftT > TP - 0.08 && raftT < TP + 0.05) raftT = TP + 0.06;
      const rz = riverZ(raftT), wl_ = waterLevel(raftT, rz);
      th = raftT; z = rz; hf = wl_ + 0.35;
      P(th, z, hf + EYE + 0.08 * sin(tm * 2.2), cam.position);
      walkQuat(th, yaw, pitch, cam.quaternion);
    } else if (fly) {
      const sp = (run ? 240 : 62) * dt;
      fq.multiply(qa.setFromAxisAngle(AZ, K('KeyQ', 'KeyE') * dt)).normalize();
      cam.position.add(v.set(s, K('Space', 'KeyC'), -f).multiplyScalar(sp).applyQuaternion(fq));
      cam.quaternion.copy(fq);
    } else {
      const g0 = ground(th, z), wade = g0 < waterLevel(th, z) - 0.4, sp = (run ? 12 : 5.4) * (wade ? 0.55 : 1);
      const tx = (-sin(yaw) * f + cos(yaw) * s) * sp, tz = (-cos(yaw) * f - sin(yaw) * s) * sp, k = 1 - Math.exp(-dt * 10);
      vel.x += (tx - vel.x) * k; vel.y += (tz - vel.y) * k;
      const nt = th + vel.x * dt / (R - hf), nz = clamp(z + vel.y * dt, -HW + 1.4, HW - 1.4);
      if (ground(nt, nz) - hf < 1.25 || wade) { th = wrap(nt); z = nz; } else vel.set(0, 0);
      collide();
      const g = max(ground(th, z), waterLevel(th, z) - 1.1); vh -= 15 * dt; hf += vh * dt;
      if (hf <= g + 0.02) { hf = g; vh = keys.Space ? 5.6 : 0; }
      const bob = hf <= g + 0.03 ? sin(tm * (run ? 13 : 9)) * 0.03 * min(1, vel.length() / 4) : 0;
      P(th, z, hf + EYE + bob, cam.position);
      walkQuat(th, yaw, pitch, cam.quaternion);
    }

    const p = cam.position, rr = hypot(p.x, p.y);
    const inside = rr < R + 4 && abs(p.z) < HW + 3;
    const ct = Math.atan2(p.x, -p.y);
    U.uCamIn.value = inside ? 1.0 : 0.0;
    scene.fog.density = inside ? 0.00145 : 0.00001;
    motes.visible = inside;
    starMat.uniforms.uB.value = inside ? 0.4 : 1.25;
    outerSun.visible = !inside;

    updateSunLight(inside, ct, sunPower);
    updateCore(tm, sunPower, p);

    expo += ((inside ? lerp(1.52, 1.18, sunPower) : 1.08) - expo) * min(1, dt * 2.0);
    renderer.toneMappingExposure = expo;

    // Nearest lanterns & emerald fire braziers get real dynamic point lights
    for (let i = 0; i < world.lamps.length; i++) lampD[i] = world.lamps[i].p.distanceToSquared(p);
    const used = [];
    for (const l of pool) {
      let bi = -1, bd = 68 * 68;
      for (let i = 0; i < lampD.length; i++) if (lampD[i] < bd && !used.includes(i)) { bd = lampD[i]; bi = i; }
      if (bi < 0) { l.intensity = 0; continue; }
      used.push(bi);
      const L = world.lamps[bi];
      const boost = L.green ? 1.0 : lerp(1.35, 0.55, sunPower);
      l.position.copy(L.p);
      l.color.setHex(L.green ? 0x30ffca : 0xffb866);
      l.intensity = (L.big ? 160 : 38) * boost * (1 - sm(38, 68, Math.sqrt(bd)));
      l.distance = L.big ? 62 : 24;
    }

    life.update(tm, sunPower);
    updateGrass(cam);

    // Volumetric god-rays strictly anchored to Central Artificial Sun (0, 0, Z_SUN) when inside and clear of the core!
    const coreDist = p.distanceTo(coreGroup.position);
    v.set(0, 0, Z_SUN).project(cam);
    const front = inside && coreDist > 60 && v.z < 1 && v.z > -1, sr = hypot(v.x, v.y);
    rays.uniforms.uSunUv.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
    const targetVis = front ? (1 - sm(0.75, 1.45, sr)) * sunPower * sm(60, 120, coreDist) : 0;
    rays.uniforms.uVis.value += (targetVis - rays.uniforms.uVis.value) * min(1, dt * 5);

    if (tagEl && frames % 10 == 0) tagEl.textContent = (raftMode ? '木筏巡游 · ' : '') + sectorName(ct, inside);
    audio.update(inside, sunPower, sm(26, 2, abs((inside ? p.z : 99) - riverZ(ct)) - riverW(ct)));

    composer.render(dt);
    if (++frames == 3) document.title = 'ready';
  });
}

main().catch(e => { console.error(e); prog.textContent = '出错了：' + e.message; });
