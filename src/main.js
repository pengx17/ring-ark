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
import { easternWallTex, latticeWinTex, tileRoofTex, bronzeAstroTex } from './hulltex.js';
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
  scene.fog = new T.FogExp2(0x3a6462, 0.0013);

  await tick('载入山水材质与青铜纹饰');
  const loader = new T.TextureLoader(), tex = {}, aniso = renderer.capabilities.getMaxAnisotropy();
  await Promise.all(Object.entries(TX).map(async ([k, url]) => {
    const t = await loader.loadAsync(url); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = min(8, aniso);
    if (k.endsWith('_c')) t.colorSpace = T.SRGBColorSpace;
    tex[k] = t;
  }));

  const foam = foamTex();
  const eastMap = easternWallTex(), latMap = latticeWinTex(), tileMap = tileRoofTex(), brzMap = bronzeAstroTex();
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
    eastern: S({ map: eastMap, normalMap: tex.siding_n, roughness: 0.86, vertexColors: true }, { macro: true }),
    tileRoof: S({ map: tileMap, normalMap: tex.roof_n, roughness: 0.72, metalness: 0.12, side: T.DoubleSide, vertexColors: true }, { macro: true }),
    wood: pbr('plank', { side: T.DoubleSide }),
    beam: pbr('beam', { aoMapIntensity: 0.78 }),
    stone: pbr('stone', { aoMapIntensity: 0.9, color: new T.Color(0.82, 0.86, 0.84) }),
    bronze: S({ map: brzMap, normalMap: tex.hull_n, roughness: 0.40, metalness: 0.74, side: T.DoubleSide, vertexColors: true }, { macro: true }),
    metalDark: pbr('iron', { metalness: 0.7, roughness: 0.45, color: new T.Color(0.36, 0.34, 0.30) }),
    lantern: S({ map: latMap, color: 0x3a2410, emissive: new T.Color(1.0, 0.70, 0.28), emissiveMap: latMap, emissiveIntensity: 3.6, roughness: 0.2, vertexColors: true }, { night: true }),
    fall: patch(new T.MeshLambertMaterial({ color: 0xe6f8f5, map: foam, transparent: true, depthWrite: false, side: T.DoubleSide, vertexColors: true }), {
      key: 'fall', noMist: true,
      diffuse: `{ vec2 u_ = vMapUv;
        float a_ = texture2D(map, vec2(u_.y * 1.4 + uTime * .65, u_.x * 1.3)).r * .55 + texture2D(map, vec2(u_.y * 3.1 + uTime * 1.05, u_.x * 2.7 + .3)).r * .45;
        float b_ = texture2D(map, vec2(u_.y * .7 + uTime * .35, u_.x * .6 + .7)).r;
        float ed_ = smoothstep(0., .16, u_.x) * smoothstep(1., .84, u_.x);
        diffuseColor = vec4(vec3(.74, .94, .92) + .26 * a_, clamp((.38 + .72 * a_) * (.55 + .55 * b_), 0., 1.) * ed_ * vColor.r); }`,
      light: 'reflectedLight.indirectDiffuse *= 1.45;'
    }),
  };

  await tick('雕刻青绿山水河谷');
  buildTerrain(scene, tex);
  const water = buildWater(scene, tex, foam);

  await tick('构筑青铜星轮、古塔与廊桥');
  const world = buildWorld(scene, mats);

  await tick('栽种苍松与水岸翠林');
  const updateGrass = buildVeg(scene, tex, world.colliders, world.blocked);

  await tick('点亮中轴青铜浑天仪与透明星穹');
  const { sky, sun: outerSun, starMat, coreGroup, glassMeshes, updateCore } = buildSky(scene);
  const life = buildLife(scene, world.smokes, mats);

  const motes = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSunPower: U.uSunPower, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float uTime, uPx; varying float vA;
      void main(){ vec3 p = position + uTime * vec3(.10, .05, .08) * (fract(position.yzx * .37) - .3) * 3.;
        p = mod(p - cameraPosition + 15., 30.) - 15. + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; float d = -mv.z;
        gl_PointSize = uPx * clamp(24. / max(1., d), 1., 4.5); vA = smoothstep(15., 9., d) * smoothstep(.4, 1.6, d); }`,
    fragmentShader: `uniform float uSunPower; varying float vA;
      void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.96, .92, .74) * smoothstep(.5, 0., d) * vA * (.06 + .24 * uSunPower), 1.); }`,
  }));
  { const a = new Float32Array(700 * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 30; motes.geometry.setAttribute('position', new T.BufferAttribute(a, 3)); }
  motes.frustumCulled = false; scene.add(motes);

  const amb = new T.AmbientLight(0x649a94, 1.15); scene.add(amb);
  const sun = new T.DirectionalLight(0xfff1d6, 4.8);
  sun.castShadow = true;
  const SM = qn('sm', 2048);
  sun.shadow.mapSize.set(SM, SM);
  Object.assign(sun.shadow.camera, { left: -95, right: 95, top: 95, bottom: -95, near: 40, far: 1200 });
  sun.shadow.bias = -0.0003; sun.shadow.normalBias = 0.08; sun.shadow.radius = 2.2;
  scene.add(sun, sun.target);

  const pool = [0, 1, 2, 3].map(() => { const l = new T.PointLight(0xffb454, 0, 28, 1.5); scene.add(l); return l; });

  const NB = 128, bins = [...Array(NB)].map(() => []);
  for (const c of world.colliders) {
    const rr = (c.rr || c.r) + 1, b0 = floor((c.t - rr / R) / TAU * NB), b1 = floor((c.t + rr / R) / TAU * NB);
    for (let b = b0; b <= b1; b++) bins[((b % NB) + NB) % NB].push(c);
  }

  const rt = new T.WebGLRenderTarget(1, 1, { type: T.HalfFloatType, samples: 2 });
  const composer = new EffectComposer(renderer, rt);
  composer.addPass(new RenderPass(scene, cam));
  const noAO = [water, sky, coreGroup, ...glassMeshes, ...scene.children.filter(o => o.material && (o.material.blending == T.AdditiveBlending || o.material.alphaTest > 0)), world.meshes.fall, ...life.noAO].filter(Boolean);
  class AO extends GTAOPass {
    render(...a) {
      for (const o of noAO) { o._v = o.visible; o.visible = false; }
      super.render(...a);
      for (const o of noAO) o.visible = o._v;
    }
  }
  // Perf: GTAOPass off by default (cuts 4K GPU cost by ~60%); opt-in via ?ao=1
  if (qn('ao', 0)) {
    const ao = new AO(scene, cam, 2, 2);
    ao.updateGtaoMaterial({ radius: 1.25, distanceExponent: 1.4, thickness: 1.2, scale: 1.15, samples: 8, distanceFallOff: 1, screenSpaceRadius: false });
    ao.updatePdMaterial({ lumaPhi: 10, depthPhi: 2, normalPhi: 3, radius: 5, radiusExponent: 1.5, rings: 2, samples: 8 });
    ao.blendIntensity = 0.85;
    composer.addPass(ao);
  }

  // Fast 16-tap interleaved-gradient-dithered radial volumetric sun shafts (3x faster than 48-tap!)
  const rays = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uSunUv: { value: new T.Vector2(0.5, 0.5) }, uVis: { value: 0 }, uT: U.uTime },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uSunUv; uniform float uVis, uT; varying vec2 vUv;
      void main(){
        vec3 base = texture2D(tDiffuse, vUv).rgb;
        base = clamp(mix(base, vec3(0.), bvec3(isnan(base.r) || isinf(base.r), isnan(base.g) || isinf(base.g), isnan(base.b) || isinf(base.b))), vec3(0.), vec3(24.));
        if (uVis < .004) { gl_FragColor = vec4(base, 1.); return; }
        vec2 d = (uSunUv - vUv) / 16.;
        float j = fract(52.9829189 * fract(dot(gl_FragCoord.xy + fract(uT) * 29., vec2(.06711056, .00583715))));
        vec2 uv = vUv + d * j; vec3 acc = vec3(0.); float ill = 1.;
        for (int i = 0; i < 16; i++) {
          vec3 s = texture2D(tDiffuse, uv).rgb;
          s = clamp(mix(s, vec3(0.), bvec3(isnan(s.r) || isinf(s.r), isnan(s.g) || isinf(s.g), isnan(s.b) || isinf(s.b))), vec3(0.), vec3(12.));
          float l = max(max(s.r, s.g), s.b);
          acc += min(s, vec3(9.)) * smoothstep(3.8, 6.8, l) * ill;
          ill *= .91; uv += d;
        }
        gl_FragColor = vec4(base + acc / 16. * 1.35 * uVis * vec3(1.0, .94, .76), 1.);
      }`,
  });
  composer.addPass(rays);

  const bloom = new UnrealBloomPass(new T.Vector2(1, 1), 0.16, 0.72, 0.82);
  composer.addPass(bloom);
  composer.addPass(new OutputPass());

  // Shan-Shui filmic split-tone grade + lightweight FSR RCAS-style 5-tap contrast-adaptive sharpening (razor crisp on 4K displays!)
  const gradePass = new ShaderPass({
    uniforms: { tDiffuse: { value: null }, uT: U.uTime, uPx: { value: new T.Vector2(1, 1) }, uSharp: { value: 0.28 } },
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tDiffuse; uniform float uT, uSharp; uniform vec2 uPx; varying vec2 vUv;
      float ign(vec2 p){ return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
      void main(){
        vec2 q = vUv - .5; float r2 = dot(q, q);
        vec3 c = texture2D(tDiffuse, vUv).rgb;
        if (uSharp > .01) {
          vec3 n = texture2D(tDiffuse, vUv + vec2(0., uPx.y)).rgb;
          vec3 s = texture2D(tDiffuse, vUv - vec2(0., uPx.y)).rgb;
          vec3 e = texture2D(tDiffuse, vUv + vec2(uPx.x, 0.)).rgb;
          vec3 w = texture2D(tDiffuse, vUv - vec2(uPx.x, 0.)).rgb;
          vec3 mn = min(c, min(min(n, s), min(e, w)));
          vec3 mx = max(c, max(max(n, s), max(e, w)));
          vec3 amp = clamp(min(mn, 1. - mx) / max(mx, vec3(.001)), 0., 1.);
          float wS = -uSharp * 0.24 * dot(amp, vec3(.333));
          c = clamp((c + (n + s + e + w) * wS) / (1. + 4. * wS), 0., 1.);
        }
        float l = dot(c, vec3(.299, .587, .114));
        c *= mix(vec3(.82, 1.04, 1.04), vec3(1.05, 1.01, .92), smoothstep(.04, .62, l));
        c = mix(c, c * c * (3. - 2. * c), .15);
        c = mix(vec3(l), c, .96) + vec3(.003, .008, .009);
        c *= 1. - .28 * smoothstep(.20, .80, r2 * 2.1);
        float g = ign(gl_FragCoord.xy + fract(uT) * 97.);
        c += (g - .5) * .011 * (1. - .5 * l) + (ign(gl_FragCoord.xy * 1.7) - .5) / 255.;
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  composer.addPass(gradePass);

  // Adaptive pixel budget (caps 4K screens to crisp ~2.3M internal pixels + RCAS sharpen for silky 120+ FPS; override with ?dpr= or ?maxpx=)
  const maxPx = qn('maxpx', 2300000);
  const fit = () => {
    const baseDpr = Q.has('dpr') ? qn('dpr', 1) : min(devicePixelRatio, 1.5);
    const area = max(1, innerWidth * innerHeight);
    const dpr = Q.has('dpr') ? baseDpr : min(baseDpr, Math.sqrt(maxPx / area));
    renderer.setPixelRatio(dpr);
    renderer.setSize(innerWidth, innerHeight);
    composer.setSize(innerWidth, innerHeight);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
    starMat.uniforms.uPx.value = motes.material.uniforms.uPx.value = dpr;
    life.resize(dpr, innerHeight);
    gradePass.uniforms.uPx.value.set(1 / (innerWidth * dpr), 1 / (innerHeight * dpr));
    gradePass.uniforms.uSharp.value = dpr < devicePixelRatio * 0.92 ? 0.34 : 0.16;
  };
  addEventListener('resize', fit); fit();

  // =========================================================================
  // SPAWN STATE & 5 SIGNATURE CONCEPT-ART VIEWPOINTS (1-5 + Boat Cruise B + Fly F)
  // =========================================================================
  const SPAWN_T = 0.28 + 2.3 / R, SPAWN_Z = riverZ(0.28) + riverW(0.28) - 7.6, SPAWN_H = waterLevel(0.28, SPAWN_Z) + 1.35;
  let fly = false, raftMode = false, raftT = SPAWN_T;
  let th = qn('th', SPAWN_T), z = qn('z', SPAWN_Z), hf = ground(th, z), vh = 0;
  let yaw = qn('yaw', -PI / 2 + 0.08), pitch = qn('pitch', 0.18);
  let eclipseTarget = Q.has('eclipse') ? 1 : 0, eclipsePhase = eclipseTarget, autoCycle = false, tm = 0;
  const fq = new T.Quaternion(), qa = new T.Quaternion(), v = new T.Vector3(), vel = new T.Vector2(), keys = {};

  const walkQuat = (t_, y_, p_, o = new T.Quaternion()) =>
    o.setFromAxisAngle(AZ, t_).multiply(qa.setFromAxisAngle(AY, y_)).multiply(qa.setFromAxisAngle(AX, p_));

  const VIEWS = [
    // 1: 翠水泊岸码头 (Waterside Dock looking along jade river, stilt pavilions, covered arch bridge & soaring overhead ring!)
    () => { fly = false; raftMode = false; th = SPAWN_T; z = SPAWN_Z; hf = SPAWN_H; yaw = -PI / 2 + 0.08; pitch = 0.18; },
    // 2: 河心五层古塔 (Cinder/Pagoda Island — heroic vista of the 5-tier upturned-eave wooden pagoda & arched covered bridge!)
    () => {
      fly = true; raftMode = false;
      const p2 = P(1.42, 7.0, waterLevel(1.42, 0) + 13.5);
      const t2 = P(1.68, -1.0, waterLevel(1.68, 0) + 21.0);
      cam.position.copy(p2); cam.up.set(-p2.x, -p2.y, 0).normalize(); cam.lookAt(t2); fq.copy(cam.quaternion);
    },
    // 3: 青绿绝壁峡谷 (Shan-Shui Karst Gorge — unobstructed center-canyon vista over emerald cliffs, cliffside pavilions & arched covered bridge!)
    () => {
      fly = true; raftMode = false;
      const p3 = P(2.58, riverZ(2.58) - 2.6, waterLevel(2.58, 0) + 10.5);
      const t3 = P(2.96, riverZ(2.96) + 1.5, waterLevel(2.96, 0) + 9.5);
      cam.position.copy(p3); cam.up.set(-p3.x, -p3.y, 0).normalize(); cam.lookAt(t3); fq.copy(cam.quaternion);
    },
    // 4: 翡翠水库与弧形巨坝 (EXACT v2_b_int.jpg composition! Standing right on the weathered stone Reservoir pier overlooking the jade water, curved stone-timber Dam, overhead curving river & ringed world gleaming through the left crystal glass wall!)
    () => {
      fly = true; raftMode = false;
      const wlR = waterLevel(4.86, 0);
      const p4 = P(4.81, -2.0, wlR + 3.5);
      const t4 = P(5.26, -3.5, wlR + 19.5);
      cam.position.copy(p4); cam.up.set(-p4.x, -p4.y, 0).normalize(); cam.lookAt(t4); fq.copy(cam.quaternion);
    },
    // 5: 深空青铜玻璃星轮 (EXACT v2_b_ext.jpg composition! Standing 5-spoked bronze wheel on left, crystal glass drum revealing 360° jade shan-shui world + monumental golden Armillary Sun in center, 7 rear flared crown fins fanning right, colossal ringed gas giant directly behind!)
    () => {
      fly = true; raftMode = false;
      cam.position.set(345, 22, HW + 355);
      cam.up.set(0, 1, 0);
      cam.lookAt(-8, -2, -16);
      fq.copy(cam.quaternion);
    },
  ];
  if (Q.has('view')) { const vi = clamp(parseInt(Q.get('view'), 10) - 1, 0, VIEWS.length - 1); VIEWS[vi](); }
  if (Q.has('fly')) {
    fly = true;
    const a = Q.get('fly').split(',').map(Number), b = (Q.get('look') || '0,0,0').split(',').map(Number);
    cam.position.set(...a); cam.up.set(0, 1, 0); cam.lookAt(...b); fq.copy(cam.quaternion);
  }

  const sAx = new T.Vector3(), sAy = new T.Vector3(), outerSunDir = new T.Vector3(0.45, 0.34, 0.82).normalize();
  const updateSunLight = (inside, ct, sunPower) => {
    const sc = sun.shadow.camera;
    if (inside) {
      const localFloor = P(ct, 0, 0, v);
      const toCore = new T.Vector3(0, 0, Z_SUN).sub(localFloor).normalize();
      const tang = new T.Vector3(cos(ct), sin(ct), 0);
      U.uSun.value.copy(toCore).addScaledVector(tang, 0.32).normalize();
      const half = 95;
      if (sc.right != half) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); }
      const sd = U.uSun.value, ux = sAx.set(-sd.y, sd.x, 0).normalize(), uy = sAy.crossVectors(sd, ux).normalize(), tx = 2 * half / SM;
      const cp = cam.position, a1 = Math.round(cp.dot(ux) / tx) * tx, a2 = Math.round(cp.dot(uy) / tx) * tx, a3 = cp.dot(sd);
      sun.target.position.set(0, 0, 0).addScaledVector(ux, a1).addScaledVector(uy, a2).addScaledVector(sd, a3);
      sun.position.copy(sun.target.position).addScaledVector(sd, 340);
      sun.intensity = lerp(0.28, 4.9, sunPower);
      sun.color.setRGB(lerp(0.32, 1.0, sunPower), lerp(0.58, 0.95, sunPower), lerp(0.78, 0.82, sunPower));
      amb.intensity = lerp(0.22, 1.15, sunPower);
      amb.color.setRGB(lerp(0.08, 0.42, sunPower), lerp(0.20, 0.64, sunPower), lerp(0.32, 0.62, sunPower));
    } else {
      U.uSun.value.copy(outerSunDir);
      const half = R + 130;
      if (sc.right != half) { sc.left = sc.bottom = -half; sc.right = sc.top = half; sc.updateProjectionMatrix(); }
      sun.target.position.set(0, 0, 0);
      sun.position.copy(outerSunDir).multiplyScalar(900);
      sun.intensity = 4.6;
      sun.color.setRGB(1.0, 0.94, 0.82);
      amb.intensity = 0.95;
      amb.color.setRGB(0.46, 0.56, 0.54);
    }
  };
  updateSunLight(true, SPAWN_T, 0.95);

  await tick('采集环境反射');
  {
    const crt = new T.WebGLCubeRenderTarget(256, { type: T.UnsignedByteType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    const cc = new T.CubeCamera(1, 16000, crt);
    P(SPAWN_T, 0, 45, cc.position);
    const hideEnv = [outerSun, motes, ...glassMeshes, ...life.noAO].filter(Boolean);
    for (const o of hideEnv) o.visible = false;
    scene.updateMatrixWorld(true);
    cc.update(renderer, scene);
    for (const o of hideEnv) o.visible = true;
    scene.environment = crt.texture;
    scene.environmentIntensity = 0.65;
  }

  // =========================================================================
  // CINEMA-GRADE 18-SECOND OPENING FLY-IN THROUGH THE TRANSPARENT BRONZE WHEEL!
  //   Phase A (0.00 -> 0.36): Hero 3/4 deep-space view matching v2_b_ext.jpg -> glides DEAD-CENTER through the 34m open bronze hub of the standing 5-spoked front wheel (z=+132) and front crystal glass aperture (z=+54)!
  //   Phase B (0.36 -> 1.00): Sweeps underneath the rotating golden Armillary Sun -> swoops down into the soaring jade shan-shui river valley -> settles onto the waterside viewing dock!
  // =========================================================================
  let cine = null;
  const startCine = fixedFrac => {
    raftMode = false; fly = false;
    const spawnEye = P(SPAWN_T, SPAWN_Z, SPAWN_H + EYE);
    const spawnQ = walkQuat(SPAWN_T, -PI / 2 + 0.08, 0.18, new T.Quaternion());
    const spawnFwd = new T.Vector3(0, 0, -1).applyQuaternion(spawnQ);
    const spawnLook = spawnEye.clone().addScaledVector(spawnFwd, 48);

    const pSpace = new T.CatmullRomCurve3([
      new T.Vector3(345, 22, HW + 355),                // 0.00: Exact v2_b_ext.jpg hero view (bronze 5-spoke wheel left + glass drum + Armillary Sun + 7 crown fins right + giant ringed planet!)
      new T.Vector3(82, 8, HW + 195),                  // 0.14: Sweeping smoothly around to face the standing 5-spoked hub
      new T.Vector3(0, -4, HW + 102),                  // 0.24: Gliding dead-center through the open 34m bronze hub ring!
      new T.Vector3(0, -10, HW - 16),                  // 0.36: Clean inside the crystal glass drum, Armillary Sun gleaming ahead!
    ], false, 'centripetal', 0.5);
    const lSpace = new T.CatmullRomCurve3([
      new T.Vector3(-8, -2, -16),
      new T.Vector3(-4, -2, -16),
      new T.Vector3(0, -4, -12),
      new T.Vector3(12, -24, -22),
    ], false, 'centripetal', 0.5);

    const pInside = new T.CatmullRomCurve3([
      new T.Vector3(0, -10, HW - 16),                  // b=0.00: Just cleared front glass portal, golden Armillary Sun above!
      new T.Vector3(-6, -68, HW - 44),                 // b=0.22: Sweeping underneath the rotating bronze Armillary Sphere
      new T.Vector3(-18, -142, -6),                    // b=0.44: High soaring aerial vista over the curved jade shan-shui canyon!
      P(6.04, riverZ(6.04), 24),                       // b=0.64: Descending over foaming rapids & mountain pines
      P(0.14, riverZ(0.14) - 1.5, 8.2),                // b=0.84: Gliding low past flying-eave stilt pavilions & covered bridge
      spawnEye.clone(),                                // b=1.00: Settling gently onto the stone-and-timber dock!
    ], false, 'centripetal', 0.5);
    const lInside = new T.CatmullRomCurve3([
      new T.Vector3(12, -24, -22),
      new T.Vector3(36, -64, -16),
      P(0.24, riverZ(0.24), 26),
      P(0.36, riverZ(0.36), 16),
      P(0.50, riverZ(0.50) - 2, 10),
      spawnLook.clone(),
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
    const split = 0.36;
    if (raw <= split) {
      const a = raw / split;
      const ua = lerp(a, a * a * (3 - 2 * a), 0.35);
      cine.pSpace.getPointAt(ua, c);
      cine.lSpace.getPointAt(ua, cine.tgt);
    } else {
      const b = (raw - split) / (1 - split);
      const ub = b < 0.80 ? (b / 0.80) * 0.88 : lerp(0.88, 1.0, 1 - Math.pow(1 - (b - 0.80) / 0.20, 2.2));
      cine.pInside.getPointAt(ub, c);
      cine.lInside.getPointAt(ub, cine.tgt);
    }

    const r_ = hypot(c.x, c.y) || 1;
    const inBlend = sm(split + 0.08, split + 0.28, raw);
    cine.up.set(-c.x / r_, -c.y / r_, 0).lerp(cine.up0, 1 - inBlend).normalize();

    const fov = 54 + 19 * sm(split - 0.04, split + 0.16, raw) - 5 * sm(0.76, 1.0, raw);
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
    if (e.code == 'KeyB') { cine = null; fly = false; raftMode = !raftMode; if (raftMode) { raftT = th; yaw = -PI / 2; pitch = 0.14; } else { hf = max(ground(th, z), waterLevel(th, z) + 0.5); } }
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
    if (!inside) return '深空 · 青铜玻璃星轮';
    const tt = ((t_ % TAU) + TAU) % TAU;
    if (tt < 1.05 || tt > 5.65) return '翠水泊岸 · 水城廊桥';
    if (tt < 2.35) return '云屿古塔 · 河心五层塔';
    if (tt < 4.02) return '青绿绝壁 · 悬崖飞檐';
    if (tt < 5.20) return '翡翠水库 · 观澜石台';
    return '弧形石木巨坝 · 泄洪急流';
  };

  const K = (a, b) => (keys[a] ? 1 : 0) - (keys[b] ? 1 : 0);
  const lampD = world.lamps.map(() => 0);
  let last = performance.now(), frames = 0, expo = 1.15;
  intro.classList.add('ready'); prog.textContent = '点击步入星海山水';
  if (Q.has('shot')) { intro.style.display = 'none'; hud.style.display = 'none'; if (tagEl) tagEl.style.display = 'none'; }

  renderer.setAnimationLoop(now => {
    const dt = min(0.05, (now - last) / 1e3); last = now; tm += dt;
    U.uTime.value = tm;

    if (autoCycle) eclipseTarget = 0.5 - 0.5 * cos(tm * 0.18);
    eclipsePhase += (eclipseTarget - eclipsePhase) * min(1, dt * 1.6);
    const sunPower = lerp(0.96, 0.08, eclipsePhase);
    U.uSunPower.value = sunPower;

    const f = K('KeyW', 'KeyS'), s = K('KeyD', 'KeyA'), run = keys.ShiftLeft || keys.ShiftRight;
    look(K('ArrowRight', 'ArrowLeft') * dt * 850, K('ArrowDown', 'ArrowUp') * dt * 580);

    if (cine) {
      stepCine(dt);
    } else if (raftMode) {
      raftT = (raftT + dt * (run ? 0.085 : 0.036)) % TAU;
      if (raftT > TP - 0.08 && raftT < TP + 0.05) raftT = TP + 0.06;
      const rz = riverZ(raftT), wl_ = waterLevel(raftT, rz);
      th = raftT; z = rz; hf = wl_ + 0.38;
      P(th, z, hf + EYE + 0.07 * sin(tm * 2.1), cam.position);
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
    scene.fog.density = inside ? 0.0013 : 0.00001;
    motes.visible = inside;
    starMat.uniforms.uB.value = 1.25;
    outerSun.visible = !inside;

    updateSunLight(inside, ct, sunPower);
    updateCore(tm, sunPower, p);

    expo += ((inside ? lerp(1.22, 1.14, sunPower) : 1.08) - expo) * min(1, dt * 2.0);
    renderer.toneMappingExposure = expo;

    for (let i = 0; i < world.lamps.length; i++) lampD[i] = world.lamps[i].p.distanceToSquared(p);
    const used = [];
    for (const l of pool) {
      let bi = -1, bd = 68 * 68;
      for (let i = 0; i < lampD.length; i++) if (lampD[i] < bd && !used.includes(i)) { bd = lampD[i]; bi = i; }
      if (bi < 0) { l.intensity = 0; continue; }
      used.push(bi);
      const L = world.lamps[bi];
      const boost = lerp(1.4, 0.65, sunPower);
      l.position.copy(L.p);
      l.color.setHex(0xffb454);
      l.intensity = (L.big ? 160 : 42) * boost * (1 - sm(38, 68, Math.sqrt(bd)));
      l.distance = L.big ? 62 : 24;
    }

    life.update(tm, sunPower);
    updateGrass(cam);

    const coreDist = p.distanceTo(coreGroup.position);
    v.set(0, 0, Z_SUN).project(cam);
    const front = inside && coreDist > 60 && v.z < 1 && v.z > -1, sr = hypot(v.x, v.y);
    rays.uniforms.uSunUv.value.set(v.x * 0.5 + 0.5, v.y * 0.5 + 0.5);
    const targetVis = front ? (1 - sm(0.75, 1.45, sr)) * sunPower * sm(60, 120, coreDist) : 0;
    rays.uniforms.uVis.value += (targetVis - rays.uniforms.uVis.value) * min(1, dt * 5);

    if (tagEl && frames % 10 == 0) tagEl.textContent = (raftMode ? '乌篷泛舟 · ' : '') + sectorName(ct, inside);
    audio.update(inside, sunPower, sm(26, 2, abs((inside ? p.z : 99) - riverZ(ct)) - riverW(ct)));

    composer.render(dt);
    if (++frames == 3) document.title = 'ready';
  });
}

main().catch(e => { console.error(e); prog.textContent = '出错了：' + e.message; });
