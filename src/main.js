import * as T from 'three';
import { modelWorldMatrix, Fn, pass, rtt, sample, sqrt, normalView, select, textureSize, mrt, output, materialReference, texture, uniform, float, vec2, vec3, vec4, mix, smoothstep, dot, fract, normalize, pow, exp, screenUV, screenCoordinate, renderOutput, positionLocal, positionWorld, cameraPosition, clamp as tclamp, abs as tabs, max as tmax, min as tmin, shadow as shadowTSL, floor as floorT, If as IfT, shadowPositionWorld, normalWorld, uniformArray, int } from 'three/tsl';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { smaa } from 'three/addons/tsl/display/SMAANode.js';
import { fsr1 } from 'three/addons/tsl/display/FSR1Node.js';
import { letGo, ORBS, BIGT, sunAtP, LEAN, LOW, R, HW, WATER, EYE, PI, TAU, ALPHA, sin, cos, abs, max, min, hypot, floor, sm, lerp, clamp, wrap, P, AX, AY, AZ, U, patch, frame } from './common.js';
import { terrainCheck, reportText } from './check.js';
import { buildRopes, ROPES, WALK } from './ropes.js';
import { capAt, capH, LIFT, raftLane, GINKGO, TRAILS, buildTerrain, buildWater, foamTex, waterLevel, biome, terrain, ground, pathZ, riverZ, riverW, TD, STEPS, riverLift, gorgeM, raftZ } from './terrain.js';
import { waterOver } from './tsl_terrain.js';
import { mist } from './mist.js';
import { sunDir, unroll, aoShare, brass, inlay, oldBrass, fire } from './tsl.js';
import { scaler } from './scaler.js';
import { credits } from './credits.js';
import { stroke, wheelFigure } from './stroke.js';
import { eyes } from './eyes.js';
import { makeRide } from './ride.js';
import { petals } from './petals.js';
import { SITE as BOAT } from './beetle.js';
import { batchWrites } from './batch.js';
import { ZH, tr } from './lang.js';
import { chime } from './chime.js';
import { hatch, hatchPaint } from './hatch.js';
import { buildWorld } from './build.js';
import { buildVeg } from './veg.js';
import { buildSky } from './sky.js';
import * as TX from './tex.js';
import { makeAudio } from './audio.js';
import { buildLife } from './life.js';
import { clumpCardMat } from './trees.js';

const Q = new URLSearchParams(location.search), qn = (k, d) => Q.has(k) ? parseFloat(Q.get(k)) : d;
const hud = document.getElementById('hud'), intro = document.getElementById('intro'), prog = document.getElementById('prog');
let stage = 0;
const tick = s => new Promise(r => { if (Q.has('dbg')) console.log('TICK ' + (performance.now() / 1000).toFixed(1) + ' ' + s); prog.textContent = s; window.__load?.(...(LOADS[stage++] || [0.97, 4])); setTimeout(r, document.hidden ? 30 : 400); const fr = k => requestAnimationFrame(() => k ? fr(k - 1) : setTimeout(r, 0)); fr(4); }); // (the light's next move is on its way to the screen before the page is busy again; a hidden tab has no frames, hence the clock too)
const LOADS = [[0.44, 0.5], [0.57, 1.8], [0.67, 1.4], [0.79, 1.7], [0.81, 0.4], [0.83, 0.4], [0.97, 4.5], [0.98, 2]]; // (how far each stage brings the bar, and about how long it takes)

async function main() {
  const renderer = new T.WebGPURenderer({ antialias: false, depth: !LOW, trackTimestamp: Q.has('gpu'), reversedDepthBuffer: true, powerPreference: 'high-performance' }); await renderer.init();
  if (qn('batch', /AppleWebKit/.test(navigator.userAgent) && !/Chrome|Chromium/.test(navigator.userAgent) ? 1 : 0) && renderer.backend.device) batchWrites(renderer.backend.device, renderer.backend.bindingUtils);
  if (!renderer.backend.isWebGPUBackend) throw new Error(tr('需要支持 WebGPU 的浏览器', 'This browser does not support WebGPU.')); // (three would fall back to WebGL2, which this scene is not made for)
  const KEEP = 'ring-ark-size', kept = (() => { try { return Q.has('shot') || Q.has('rs') ? 0 : +localStorage.getItem(KEEP) || 0; } catch (e) { return 0; } })(); // (the size this machine settled on last time, to begin with: the arrival flies through the heaviest views before there is time to choose)
  let dynK = qn('rs', kept || 1); // render scale chosen at run time from the measured frame time
  // render at the screen's real resolution (up to 2x and 4K worth of pixels); the adaptive scale below lowers it only when frames run long
  // the canvas is as fine as the screen (up to 2x and 4K worth of pixels; on a touch screen 2.6 million); the scene is drawn at that or smaller and enlarged by FSR (rescale, below)
  const AREA = () => innerWidth * innerHeight, basePR = () => min(devicePixelRatio, qn('dpr', 2), Math.sqrt((LOW ? 2.6e6 : 8.3e6) / AREA())), pixRatio = () => max(0.5 * basePR(), dynK * min(basePR(), Math.sqrt(qn('maxpx', BIGT ? 1.2e6 : LOW ? 0.95e6 : 8.3e6) / AREA())));
  renderer.setPixelRatio(basePR()); // (the canvas stays at full resolution: when the scale is lowered the scene is drawn smaller and stretched by the post chain, see fit)
  if (Q.has('stats')) renderer.info.autoReset = false;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  renderer.toneMapping = T.ACESFilmicToneMapping;
  document.body.prepend(renderer.domElement);
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(68, 1, 0.35, 15000);
  scene.fog = new T.FogExp2(0x000000, 0.00125);

  await tick(tr('载入贴图', 'Loading textures'));
  const loader = new T.TextureLoader(), tex = {}, aniso = renderer.getMaxAnisotropy();
  await Promise.all(Object.entries(TX).map(async ([k, url]) => {
    const t = await loader.loadAsync(url); if (LOW && (t.image.width > 2048 || (/^(bark|hull)_[amr]$/.test(k) && t.image.width >= 1024))) { const c = document.createElement('canvas'); c.width = t.image.width >> 1; c.height = t.image.height >> 1; c.getContext('2d').drawImage(t.image, 0, 0, c.width, c.height); t.image = c; } t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = min(8, aniso);
    if (k.endsWith('_c')) t.colorSpace = T.SRGBColorSpace; tex[k] = t;
  }));

  const foam = foamTex();
  const S = (o, p) => patch(new T.MeshStandardMaterial(o), p);
  // The Witness uses no surface textures: walls, timber, roofs and paving are plain colour, the life in them from the light (and a slow
  // drift of warm and cool over a wall, so it is never dead flat: macro 'plain'). Each surface takes its photo texture's average colour,
  // so it keeps its tone; only the ship's outer metal keeps its maps
  const PLAIN_AVG = {
    beam: [0.3993, 0.2688, 0.1901], pave: [0.4945, 0.4644, 0.3646], plank: [0.3138, 0.2727, 0.2235],
    roof: [0.2192, 0.2098, 0.2030], shingle: [0.4000, 0.3491, 0.2684], siding: [0.2930, 0.2397, 0.1913],
    stone: [0.5003, 0.4689, 0.3415], lime: [0.7473, 0.7509, 0.7318], slab: [0.4858, 0.4978, 0.4950],
    bark: [0.5418, 0.4779, 0.3171],
  };
  const plain = (n, o = {}, p) => S({ roughness: 1, vertexColors: true, ...o, color: (o.color ? new T.Color(o.color) : new T.Color()).multiply(new T.Color().setRGB(...PLAIN_AVG[n], T.SRGBColorSpace)) }, { macro: 'plain', ...p });
  const real = (n, o) => { const m = { map: tex[n + '_c'], normalMap: tex[n + '_n'], roughnessMap: tex[n + '_r'], roughness: 1, vertexColors: true, ...o }; if (tex[n + '_a']) m.aoMap = tex[n + '_a']; return S(m, { macro: true, real: true }); };
  const mats = { // (key, real and macro 'plain' are drawn by the hooks of dressMats, tsl_props.js, which buildWorld runs)
    bamcard: clumpCardMat(7), // (the village clumps' soft canopy: merged world-space, so the unswayed kind)
    lime: plain('lime'),
    slab: plain('slab', { color: new T.Color(1.15, 1.15, 1.12) }),
    wood: plain('plank', { side: T.DoubleSide }),
    beam: plain('beam'),
    siding: plain('siding'),
    bark: plain('bark', { roughness: 0.95, color: 0x8a7a6a }),
    roof: plain('roof', { roughness: 1.6 }, { key: 'roof' }),
    roofD: plain('roof', { roughness: 1.6, side: T.DoubleSide }),
    shingle: plain('shingle', { roughness: 1.3 }),
    stone: plain('stone', { color: new T.Color(0.8, 0.8, 0.76) }),
    ashlar: plain('pave', { roughness: 0.92, color: new T.Color(1.25, 1.25, 1.22) }),
    paint: S({ roughness: 0.6, vertexColors: true, side: T.DoubleSide }),
    tower: S({ roughness: 0.75, vertexColors: true }), // (the spoke towers, single-sided: the double-sided paint lit their outside as if from within, a black chimney)
    fall: patch(new T.MeshLambertMaterial({ color: 0xe4f1f4, map: foam, transparent: true, depthWrite: false, side: T.DoubleSide, vertexColors: true }), { key: 'fall', noMist: true }),
    cloth: S({ roughness: 0.95, vertexColors: true, side: T.DoubleSide }, { macro: 'plain' }),
    hull: real('hull', { metalnessMap: tex.hull_m, metalness: 0.65, aoMapIntensity: 0.75, side: T.DoubleSide, color: new T.Color(1.1, 0.78, 0.45) }),
    metalDark: S({ vertexColors: true, roughness: 0.95, color: new T.Color(0.2, 0.17, 0.14) }),
    strut: S({ roughness: 1 }, { tsl: brass() }), // (the great rings, the spokes and the hub: aged brass)
    inlay: S({ roughness: 1 }, { tsl: inlay() }), wheel: S({ roughness: 1 }, { tsl: oldBrass(0.75) }), // (the figure in the front wheel, and the wheel)
    frame: S({ roughness: 1 }, { tsl: brass(0.36) }), // (the glazing bars: the same, a little duller, so the fine ones do not glitter)
    winLit: S({ color: 0x2a3a48, metalness: 0.3, emissive: new T.Color(1, 0.62, 0.28), emissiveIntensity: 2.8, roughness: 0.1, vertexColors: true }, { night: true }),
    winDark: S({ color: 0x2b2622, roughness: 0.7, metalness: 0, vertexColors: true }),
    lampGlow: S({ color: 0xcbb890, emissive: new T.Color(1, 0.7, 0.35), emissiveIntensity: 3.2, vertexColors: true }, { night: true }),
    strip: S({ color: 0x111111, emissive: new T.Color(0.7, 0.88, 1), emissiveIntensity: 0.45, vertexColors: true }), // (a faint line of light, not a glare across the sky)
    nav: S({ color: 0x111111, emissive: new T.Color(1, 0.15, 0.1), emissiveIntensity: 20, vertexColors: true }),
    glass: patch(new T.MeshPhysicalMaterial({ color: 0xbfe0ff, roughness: 0.18, metalness: 0, transparent: true, opacity: 0.1, side: T.DoubleSide, depthWrite: false, envMapIntensity: 0.45, vertexColors: true }), { key: 'glass', noMist: 0 }),
  };

  mats.frameNS = mats.frame; // (the same, but casting no shadow: see buildWorld)
  await tick(tr('生成地形', 'Shaping the terrain'));
  const landLod = buildTerrain(scene, tex).userData.lod;
  const gcHint = async (ms = 250) => {
    if (!LOW) return;
    // Pressure JSC GC + pause for WebKit libpas scavenger to decommit freed build buffers before next stage
    try { const b = new ArrayBuffer(600e6); let x = []; for (let i = 0; i < 2000; i++) x.push({}); x = null; b.transfer?.(0); } catch (e) {}
    await new Promise(r => setTimeout(r, ms));
  };
  const water = buildWater(scene, tex, foam); mats.waterSheet = water.material; // (the lock chamber's water is drawn as the river's)
  await gcHint(250);
  await tick(tr('建造村落与船体', 'Building the hull and villages'));
  const world = buildWorld(scene, mats);
  buildRopes(scene);
  const door = hatch(scene, S({ roughness: 1, side: T.DoubleSide }, { tsl: hatchPaint() }));
  if (world.meshes.glass) world.meshes.glass.renderOrder = 3;
  await gcHint(250);
  await tick(tr('种植植被', 'Planting the forests'));
  const initTh = Q.has('th') ? qn('th', 4.1) : (!Q.has('shot') && !Q.has('nocine') && !Q.has('fly') || Q.has('raft') || Q.has('idle')) ? 4.02 : 4.1;
  const updateGrass = buildVeg(scene, tex, world.colliders, world.blocked, initTh);
  await gcHint(250);
  if (Q.has('hgrid')) { const [t0, t1] = Q.get('hgrid').split(',').map(Number), rows = []; for (let z = -84; z <= 84; z += 6) { let row = (z + '').padStart(4) + ' '; for (let t = t0; t <= t1 + 1e-9; t += 6 / R) { const h = terrain(t, z) - waterLevel(t, z); row += h < 0 ? ' ~' : h > 99 ? '##' : String(Math.round(h)).padStart(2); } rows.push(row); } console.log('HGRID ' + t0 + '..' + t1 + ' step 6m\n' + rows.join('\n')); }
  if (Q.has('prof')) { const tp = qn('prof', 0); const hs = []; const pz0 = pathZ(tp); for (let z = pz0 - 4; z < pz0 + 16; z += 0.5) hs.push(terrain(tp, z).toFixed(2)); hs.unshift('pz=' + pz0.toFixed(1)); console.log('PROF ' + hs.join(' ')); }
  if (Q.has('tcheck')) { updateGrass.warmAll(); let bt = 0, bz = 0, bh = -1; for (let t = 4.3; t < 4.8; t += 0.004) for (let z = -80; z < 80; z += 2) { const h = terrain(t, z); if (h > bh) { bh = h; bt = t; bz = z; } } const hs = []; for (let q = -30; q < 30; q += 0.85) hs.push(terrain(bt + q / 260, bz).toFixed(1)); console.log('PROFILE ' + bt.toFixed(3) + ',' + bz + ' ' + hs.join(' ')); const rs = terrainCheck(world, updateGrass); console.log('TCHECK\n' + reportText(rs)); console.log('LANDMARKS ' + JSON.stringify(world.LANDMARKS)); console.log('TRAILS ' + TRAILS.map(tr => tr.pts[0].map(v => v.toFixed(2)).join(',') + '->' + tr.summit.map(v => v.toFixed(2)).join(',') + ' n=' + tr.pts.length).join(' / ')); window.__tcheck = rs; }
  await tick(tr('点亮星空', 'Lighting the stars'));
  const { sky, sun: sunSprite, starMat, face: faceWorlds, spin: spinWorlds } = buildSky(scene, tex);
  const life = buildLife(scene, world.smokes);
  const _rx = new T.Matrix4();
  const raftBoat = new T.Mesh(life.raftGeo, life.boatMat); raftBoat.visible = false; /* (casts none: the map is drawn over many frames, a moving boat's shadow would lag behind it and jump) */ scene.add(raftBoat);

  // air glow: a thin atmosphere that turns the sky blue by day, amber toward the low sun, and clears to stars at night
  const air = new T.Mesh(new T.SphereGeometry(5200, 32, 16), new T.MeshBasicNodeMaterial({ side: T.BackSide, transparent: true, depthWrite: false, fog: false }));
  { const m = air.material, uUp = uniform(new T.Vector3(0, 1, 0)), uE = uniform(0); m.uniforms = { uUp, uE }; m.toneMapped = true;
    m.positionNode = positionLocal.add(cameraPosition); // (the dome rides with the camera)
    const air_ = Fn(() => { const d = normalize(positionWorld.sub(cameraPosition)), h = dot(d, uUp), s = tmax(dot(d, U.uSun), 0);
      const hz = exp(tabs(h).mul(-2.6)), day = mix(vec3(0.03, 0.07, 0.1), vec3(0.16, 0.26, 0.28), hz), low = smoothstep(0.05, 0.5, uE).oneMinus();
      const dusk = mix(vec3(0.9, 0.42, 0.16), vec3(1, 0.72, 0.4), pow(s, 4)).mul(pow(s, 3).mul(0.9).add(hz.mul(0.35))), up = smoothstep(-0.2, 0.05, uE);
      const c = day.mul(U.uCamDay).mul(low.mul(-0.55).add(1)).add(dusk.mul(low).mul(up)).add(vec3(1, 0.8, 0.55).mul(pow(s, 8).mul(0.14).add(pow(s, 64).mul(0.5)).add(pow(s, 600).mul(2))).mul(smoothstep(-0.1, 0.1, uE)));
      const a = tclamp(U.uCamDay.mul(0.22).add(low.mul(0.5).mul(up).mul(pow(s, 3).add(hz.mul(0.4)))), 0, 0.93);
      return vec4(c, a); })();
    m.colorNode = vec4(air_.rgb, 1); m.opacityNode = air_.a; }
  air.frustumCulled = false; air.renderOrder = -5; scene.add(air);
  // lights
  const amb = new T.AmbientLight(0xc8d4e6, 1.15); scene.add(amb);
  const sun = new T.DirectionalLight(0xfff0dc, 6.2); sun.castShadow = true;
  const SM = qn('sm', LOW ? 1024 : 4096), SH = qn('sh', LOW ? 150 : 85); sun.shadow.mapSize.set(SM, SM);
  Object.assign(sun.shadow.camera, { left: -SH, right: SH, top: SH, bottom: -SH, near: 50, far: 1500 });
  sun.shadow.bias = -0.0002; sun.shadow.normalBias = SH < 100 ? 0.075 : 0.1; sun.shadow.radius = 1.6; sun.shadow.blurSamples = 12; // soft-edged shadows, so a crown's shadow is a soft pool, not a scatter of specks
  scene.add(sun, sun.target);

  // colliders -> bins
  const NB = 128, bins = [...Array(NB)].map(() => []);
  for (const c of world.colliders) { const rr = (c.rr || c.r) + 1, b0 = floor((c.t - rr / R) / TAU * NB), b1 = floor((c.t + rr / R) / TAU * NB); for (let b = b0; b <= b1; b++) bins[((b % NB) + NB) % NB].push(c); }

  // soft shadows without noise: three's PCF turns a few taps by a per-pixel noise (meant for a TAA we do not run), which leaves a fine sieve
  // over every shadowed surface and streaks on culms. A fixed 3x3 grid of hardware-filtered taps with Gaussian weights instead, as The
  // Witness did when it threw out its stochastic sampling
  // The map is redrawn a tile at a time into a back map, sixteen tiles over as many frames, and copied to the front when it is whole: no frame
  // is heavy, so the map can follow the sun in steps too small to see (redrawn at once every second and a half it made a stutter, and every
  // shadow in the land jumped together)
  const front = new T.DepthTexture(SM, SM); front.minFilter = front.magFilter = T.LinearFilter; front.compareFunction = renderer.reversedDepthBuffer ? T.GreaterEqualCompare : T.LessEqualCompare;
  // The light spreads from the star in the middle, so the maps are laid out on the drum unrolled (tsl.js, unroll): a near one of 170 m about the walker, redrawn a
  // tile a frame as they move on (nothing that casts ever moves), and a far one of the whole drum, 20 cm a texel, drawn once behind the loading screen
  const sh = { busy: false, full: true, tile: 0, ready: false, c: [0, 0], at: [1e9, 1e9] }, TN = 4, shadowN = shadowTSL(sun, sun.shadow); sun.shadow.shadowNode = shadowN;
  const FW = qn('fm', LOW ? 0 : 8192), FH = FW / 8, VH = 132, LEN = TAU * R, HB = -10, HT = 118, /* (what floats higher, by the star itself, would lay a quarter of the ring in its shade: it casts none) */ fr = { ready: false }, sgn = renderer.reversedDepthBuffer ? 1 : -1;
  const front2 = new T.DepthTexture(max(1, FW), max(1, FH)); front2.minFilter = front2.magFilter = T.LinearFilter; front2.wrapS = T.RepeatWrapping; front2.compareFunction = front.compareFunction;
  renderer.initTexture(front); renderer.initTexture(front2); // pre-allocate 1x shadow depth textures before 4x MSAA scenePass.compileAsync
  const rt2 = FW ? new T.RenderTarget(FW, FH, { format: T.RGBAFormat, depthTexture: new T.DepthTexture(FW, FH) }) : null; if (rt2) rt2.depthTexture.compareFunction = front.compareFunction;
  const uNear = uniform(new T.Vector3(0, 0, SH)), uFarOn = uniform(0), uDraw = uniform(new T.Vector4()), uDrawH = uniform(new T.Vector2(1, 1)); // (the near map's middle and half its breadth; what is being drawn: its middle and half its breadths)
  { // every caster drawn straight into the unrolled map; what lies on the far side of the ring is put out of reach (a triangle must not be stretched across the seam)
    const m = new T.NodeMaterial(); m.colorNode = vec4(0, 0, 0, 1); m.isShadowPassMaterial = true; m.name = 'ShadowMaterial'; m.blending = T.NoBlending; m.fog = false; shadowN.getShadowMaterial = () => m;
    m.setupModelViewProjection = () => { const q = unroll(modelWorldMatrix.mul(vec4(positionLocal, 1)).xyz).toVar(), d = q.x.sub(uDraw.x).add(LEN / 2), w = d.sub(floorT(d.div(LEN)).mul(LEN)).sub(LEN / 2), zz = q.z.sub(HB).div(HT - HB);
    return vec4(w.div(uDrawH.x), q.y.sub(uDraw.y).div(uDrawH.y), select(tabs(w).greaterThan(LEN * 0.36).or(q.z.greaterThan(HT)), float(-1), sgn > 0 ? zz : zz.oneMinus()), 1); }; }
  // (a 5 x 5 tent in nine hardware-filtered taps, after Castano: the edge of a shadow is a smooth ramp, where nine taps on a plain grid left a weave of squares)
  const tent = (map, size, uvz) => { const uv0 = uvz.xy.mul(size), bs = floorT(uv0.add(0.5)), f = uv0.add(0.5).sub(bs).toVar(), o = bs.sub(0.5);
    const W = [f.mul(-3).add(4), vec2(7), f.mul(3).add(1)], D = [f.mul(-2).add(3).div(W[0]).sub(2), f.add(3).div(7), f.div(W[2]).add(2)]; let s = float(0);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) s = s.add(texture(map, o.add(vec2(D[i].x, D[j].y)).div(size)).compare(uvz.z).mul(W[i].x).mul(W[j].y));
    return s.div(144); };
  const depthAt = (h, bias) => { const z = h.sub(HB).add(bias).div(HT - HB); return sgn > 0 ? z : z.oneMinus(); };
  const nearAt = q => { const d = q.x.sub(uNear.x).add(LEN / 2), w = d.sub(floorT(d.div(LEN)).mul(LEN)).sub(LEN / 2); return vec2(w, uNear.y.sub(q.y)).div(uNear.z).mul(0.5).add(0.5); };
  const farAt = q => { const u = q.x.div(LEN); return vec2(u.sub(floorT(u)), float(0.5).sub(q.y.div(2 * VH))); };
  const litMist = q0 => { const q = q0.toVar(), n = nearAt(q).toVar(), e = tmax(tabs(n.x.sub(0.5)), tabs(n.y.sub(0.5))), f = FW ? select(uFarOn.greaterThan(0.5), texture(front2, farAt(q)).compare(depthAt(q.z, 0.6)), float(1)) : float(1); return select(e.lessThan(0.46), texture(front, n).compare(depthAt(q.z, 0.3)), f); };
  const leafShadow = (map, size, uvz) => { const d = vec2(0.65).div(size);
    return texture(map, uvz.xy.add(vec2(d.x.negate(), d.y.negate()))).compare(uvz.z)
      .add(texture(map, uvz.xy.add(vec2(d.x, d.y.negate()))).compare(uvz.z))
      .add(texture(map, uvz.xy.add(vec2(d.x.negate(), d.y))).compare(uvz.z))
      .add(texture(map, uvz.xy.add(d)).compare(uvz.z)).mul(0.25); };
  shadowN.setupShadowFilter = () => Fn((_, b) => { const isLeaf = /^clcard/.test(b?.material?.name || '');
    const gz = float(1).sub(tclamp(dot(normalWorld, sunDir(shadowPositionWorld)), 0, 1)).toVar(), /* (the more a face slants to the light, the farther off it the map is asked: steep rock was ruled with fine lines) */ q = unroll(shadowPositionWorld.add(normalWorld.mul(mix(float(0.06), float(0.3), gz)))).toVar(), c = nearAt(q).toVar(), e = tmax(tabs(c.x.sub(0.5)), tabs(c.y.sub(0.5))).mul(2).toVar(), w = tclamp(e.sub(0.86).div(0.1), 0, 1).toVar(), lit = float(1).toVar(); // (w: 0 within the near map, 1 beyond it)
    IfT(q.z.greaterThan(-2.5).and(q.z.lessThan(HT - 2)).and(tabs(shadowPositionWorld.z).lessThan(HW + 1.2)), () => { // (none on the hull's outside, nor on the wheel before it)
      const n = float(1).toVar(), f = float(1).toVar();
      IfT(w.lessThan(1), () => { n.assign((isLeaf ? leafShadow : tent)(front, float(SM), vec3(c, depthAt(q.z, 0.16)))); });
      if (FW) IfT(w.greaterThan(0).and(uFarOn.greaterThan(0.5)), () => { const g = unroll(shadowPositionWorld.add(normalWorld.mul(mix(float(0.25), float(1.1), gz)))).toVar(); f.assign((isLeaf ? leafShadow : tent)(front2, vec2(FW, FH), vec3(farAt(g), depthAt(g.z, 0.5)))); });
      lit.assign(FW ? mix(n, f, w) : mix(n, float(1), w)); });
    return lit; })();
  const eyeAt = (c, t, zc, hx, hy) => { P(t, zc, 240, c.position); c.up.set(0, 0, 1); c.left = -hx; c.right = hx; c.top = hy; c.bottom = -hy; c.near = 1; c.far = 290; c.lookAt(P(t, zc, 0, new T.Vector3())); c.updateProjectionMatrix(); c.updateMatrixWorld(); }; // (only what it might see is drawn)
  const drawFar = (rn, sc_, c) => { const keep = rn.getRenderTarget(), ac = rn.autoClear; rn.setRenderTarget(rt2);
    for (let k = 0; k < 2; k++) { const q = FW / 2; uDraw.value.set((k + 0.5) / 2 * LEN, 0, 0, 0); uDrawH.value.set(LEN / 4, VH); eyeAt(c, (k + 0.5) * PI, 0, R + 60, 200); c.far = 700; c.updateProjectionMatrix(); rt2.viewport.set(k * q, 0, q, FH); rt2.scissor.set(k * q, 0, q, FH); rt2.scissorTest = true; rn.autoClear = k == 0; rn.render(sc_, c); }
    rn.initTexture(front2); rn.copyTextureToTexture(rt2.depthTexture, front2); uFarOn.value = 1; fr.ready = true; rn.autoClear = ac; rn.setRenderTarget(keep); };
  shadowN.renderShadow = ({ renderer: rn, scene: sc_ }) => { const { shadow: sw, shadowMap: rt } = shadowN, c = sw.camera, all = sh.full || !sh.ready;
    if (FW && !fr.ready && sh.bake) drawFar(rn, sc_, c);
    if (!sh.busy && sh.ready && !sh.full) return;
    rt.setSize(SM, SM); const t0 = sh.c[0] / R, z0 = sh.c[1];
    if (all) { uDraw.value.set(sh.c[0], z0, 0, 0); uDrawH.value.set(SH, SH); eyeAt(c, t0, z0, SH + 60, SH + 60); rt.viewport.set(0, 0, SM, SM); rt.scissor.set(0, 0, SM, SM); rt.scissorTest = false; rn.render(sc_, c); sh.tile = TN * TN; }
    else { const i = sh.tile % TN, j = floor(sh.tile / TN), q = SM / TN, hq = SH / TN, uc = sh.c[0] + ((2 * i + 1) / TN - 1) * SH, vc = z0 + (1 - (2 * j + 1) / TN) * SH; uDraw.value.set(uc, vc, 0, 0); uDrawH.value.set(hq, hq); eyeAt(c, (uc + 12) / R, vc + 8, hq + 24, hq + 22); rt.viewport.set(i * q, j * q, q, q); rt.scissor.set(i * q, j * q, q, q); rt.scissorTest = true; rn.autoClear = sh.tile == 0; rn.render(sc_, c); sh.tile++; }
    if (sh.tile >= TN * TN) { rn.initTexture(front); rn.copyTextureToTexture(rt.depthTexture, front); uNear.value.set(sh.c[0], sh.c[1], SH); sh.busy = sh.full = false; sh.ready = true; sh.tile = 0; } };
  if (world.meshes.glass) world.meshes.glass.receiveShadow = false; // (no shapes of trees on the panes)
  sun.shadow.autoUpdate = false; sun.shadow.needsUpdate = true; // (drawn when setSun says so)

  // post: one TSL pipeline. The scene is drawn with MSAA into its own pass; on its result run the contact shade (GTAO at half
  // size from the scene's own depth, its normals rebuilt from that depth: no second pass over the geometry), the glow off the brightest
  // light, tone mapping, the grade, and SMAA (for the edges MSAA does not reach: leaves and grass cut by alpha)
  const pipe = new T.RenderPipeline(renderer); pipe.outputColorTransform = false; // (tone mapping and sRGB are applied in the chain, before the grade)
  const scenePass = pass(scene, cam, { samples: qn('msaa', 4), depthTexture: Object.assign(new T.DepthTexture(), { type: T.FloatType }) }); // (a float depth on every GPU: the reversed depth wants one, and where depth24plus is 24 bits, as off Apple, faces a hand apart fought from out in space)
  T.Material.prototype.aoK = 1; Object.defineProperty(T.Material.prototype, 'aoW', { get() { return this.transparent && !this.depthWrite ? 0 : 1; }, configurable: true });
  // (aoK is blended by aoW: a veil that writes no depth, such as smoke, glass, a glow, leaves what stands behind it as it was)
  // a phone's GPU has little room for shapes: the small things of the villages, and the lotus, only when near, and none from outside
  let small = null; if (LOW) { small = []; scene.traverse(m => { if (!m.isMesh || m.userData.nearMesh) return; const d = { slab: 170, beam: 150, paint: 130, cloth: 130, wood: 150, lampGlow: 200, lotus: 170, lilypad: 220, styF: 1e9, ginkgo: 1e9, fish: 60, ropeBridge: 1e9, clcard7: 1e9 }[m.name || m.material.name]; if (!d || d == 1e9 && m.material.name == 'ginkgo') return; if (m.isInstancedMesh) m.computeBoundingSphere(); else m.geometry.boundingSphere || m.geometry.computeBoundingSphere(); const s = m.isInstancedMesh ? m.boundingSphere : m.geometry.boundingSphere; m.updateWorldMatrix(true, false); const c = s.center.clone().applyMatrix4(m.matrixWorld); if (s.radius < 60 && hypot(c.x, c.y) < 150) return; /* (a thing that is put in its place later, such as the mill's wheel) */ small.push({ m, c, r: s.radius, d }); }); }
  const AO = qn('ao', LOW ? 0 : 1); if (AO) { const w = materialReference('aoW', 'float'); // (the material's own blending, so only veils blend: blending on every material's pixels turned off the GPU's hidden-surface removal and cost 16 ms a frame)
    scenePass.setMRT(mrt({ output, aoK: vec4(vec3(materialReference('aoK', 'float').mul(aoShare.mul(0.5).add(0.5)), normalView.xy.mul(0.5).add(0.5)).mul(w), w) }).setBlendMode('aoK', new T.BlendMode(T.MaterialBlending))); } if (AO) { const t = scenePass.getTexture('aoK'); t.type = T.UnsignedByteType; t.format = T.RGBAFormat; t.colorSpace = T.NoColorSpace; } // (aoK: in r, 0 where the contact shade does not belong: leaf cards, grass, water, glass; see toNode; in gb the view normal)
  const lite = { ao: 1, mist: 1, set: [] }, aoU = uniform(1); // (on a machine that cannot keep up even with the picture drawn small, the contact shade and then the mist are left out)
  const parts = []; // (every step of the picture, with its size as a part of the whole: all are drawn smaller together when the scale is lowered, see rescale)
  const sCol = scenePass.getTextureNode('output'), sDep = scenePass.getTextureNode('depth'), sAoK = AO ? scenePass.getTextureNode('aoK') : null, LDR = LOW ? T.UnsignedByteType : T.HalfFloatType; // (a phone: the finished picture in bytes, not in half floats)
  let hdr = sCol.rgb.max(0).min(64); // (a stray negative or huge pixel would otherwise be smeared across the screen by the bloom)
  // the water in a pass of its own, over the finished land: its shader reads the scene's resolved colour and depth (contact foam, reflections)
  const wOver = waterOver(water, scene, cam, scenePass); hdr = hdr.mul(wOver.tex.a.oneMinus()).add(wOver.tex.rgb.max(0).min(64));
  // how far off what is drawn stands at some points of the screen (xy: pixels of the page): read back from the scene's depth, after the frame it is asked in
  const SN = 64, spots = Array.from({ length: SN }, () => new T.Vector4()), spotRT = new T.RenderTarget(SN, 1, { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false }), spotQ = new T.QuadMesh(new T.NodeMaterial()); let ask = null;
  { const u = uniformArray(spots, 'vec4'); spotQ.material.fragmentNode = Fn(() => vec4(sDep.sample(u.element(int(screenCoordinate.x)).xy).r, 0, 0, 1))(); }
  const sight = xy => new Promise((ok, no) => { if (ask) return no(); for (let i = 0; i < SN; i++) spots[i].set((xy[2 * i] ?? -9) / innerWidth, (xy[2 * i + 1] ?? -9) / innerHeight, 0, 0); ask = { ok, xy, w: innerWidth, h: innerHeight, tn: Math.tan(cam.fov * PI / 360) }; });
  const lookOut = () => { if (!ask) return; const a = ask, keep = renderer.getRenderTarget(); ask = null; renderer.setRenderTarget(spotRT); spotQ.render(renderer); renderer.setRenderTarget(keep);
    renderer.readRenderTargetPixelsAsync(spotRT, 0, 0, SN, 1).then(d => { const o = [], n = cam.near, f = cam.far; for (let i = 0; i * 2 < a.xy.length; i++) { const x = (a.xy[2 * i] / a.w * 2 - 1) * a.tn * a.w / a.h, y = (a.xy[2 * i + 1] / a.h * 2 - 1) * a.tn; o.push(n * f / (d[i * 4] * (f - n) + n) * Math.sqrt(1 + x * x + y * y)); } a.ok(o); }, () => a.ok(null)); };
  const onceRtt = r => { const s = r.setup, p = Object.getPrototypeOf(Object.getPrototypeOf(r)).setup; r.setup = function (b) { return this._quadMesh.material.fragmentNode === this.node ? p.call(this, b) : s.call(this, b); }; return r; };
  if (AO) {
    // (the AO's own depth, at half size: where a leaf card, a blade of grass, water or glass stands, as far as the sky, so they neither take
    // the contact shade nor cast it; then a small blur that stays within one surface, for the few taps' noise)
    const half = { format: T.RedFormat, minFilter: T.NearestFilter, magFilter: T.NearestFilter, depthBuffer: false, resolutionScale: 0.5 };
    const aoDep = onceRtt(rtt(vec4(select(sAoK.r.lessThan(0.25), float(0), sDep.r), 0, 0, 1), null, null, { ...half, type: T.FloatType }));
    const aoNor = sample(u => { const xy = sAoK.sample(u).gb.mul(2).sub(1); return vec3(xy, sqrt(tmax(float(1).sub(dot(xy, xy)), 0))); }); /* (the surface's own normal, from the mask's spare channels: rebuilt from the half-size depth it striped the walls) */
    const aoN = ao(aoDep, aoNor, cam); aoN.resolutionScale = qn('aor', 0.5); // (half size: a soft contact shade needs no more, and costs a quarter)
    aoN.radius.value = 1.1; aoN.distanceExponent.value = 1.4; aoN.thickness.value = qn('aot', 0.5); aoN.scale.value = 1.15; aoN.samples.value = qn('aos', 9); aoN.distanceFallOff.value = 1;
    const aoT = aoN.getTextureNode(), nf = [cam.near, cam.far], lz = d => float(nf[0] * nf[1]).div(d.mul(nf[1] - nf[0]).add(nf[0])); // (reversed depth)
    const aoB = onceRtt(rtt(Fn(() => { const px = vec2(1).div(vec2(textureSize(aoDep, 0))), z0 = lz(aoDep.sample(screenUV).r).toVar(), acc = float(0).toVar(), ws = float(0).toVar();
      for (let i = -qn('aob', 2); i <= qn('aob', 2); i++) for (let j = -qn('aob', 2); j <= qn('aob', 2); j++) { const u = screenUV.add(px.mul(vec2(i, j))), /* (5 x 5: the AO's noise tile, so its pattern cancels out) */ w = smoothstep(0.02, 0.06, tabs(lz(aoDep.sample(u).r).sub(z0)).div(z0)).oneMinus().add(1e-4); acc.addAssign(aoT.sample(u).r.mul(w)); ws.addAssign(w); }
      return vec4(acc.div(ws), 0, 0, 1); })(), null, null, { ...half, type: T.HalfFloatType, minFilter: T.LinearFilter, magFilter: T.LinearFilter }));
    const ub_ = aoN.updateBefore.bind(aoN); aoN.updateBefore = f => { if (lite.ao) ub_(f); }; lite.set.push(() => { aoDep.autoUpdate = aoB.autoUpdate = !!lite.ao; aoU.value = lite.ao; });
    parts.push([aoDep, 0.5], [aoB, 0.5], [{ setResolutionScale: v => { aoN.resolutionScale = v; } }, 0.5]);
    hdr = hdr.mul(mix(float(1), aoB.sample(screenUV).r, tclamp(sAoK.r.sub(0.5).mul(2), 0, 1).mul(qn('aok', 0.95)).mul(aoU))); // (only the sky's part of the light is dimmed, never the sun's)
  }
  // mist in the low, wet places (mist.js), over the finished land and water
  const mst = qn('mist', LOW ? 0 : 1) ? mist({ clouds: qn('clouds', 1), cam, sDep, lit: litMist, rev: renderer.reversedDepthBuffer, lz: d => float(cam.near * cam.far).div(d.mul(cam.far - cam.near).add(cam.near)) }) : null; if (mst) { parts.push(...mst.parts); lite.set.push(() => { for (const [p] of mst.parts) p.autoUpdate = !!lite.mist; mst.uOn.value = lite.mist; }); mst.uK.value = qn('mist', 1); hdr = mst.over(hdr); }
  // the glow starts from an average of four taps weighed by how dim each is (Karis): one bright speck of water or glass no longer flares and goes out
  // from frame to frame as it crosses a pixel
  const hdrT = onceRtt(rtt(vec4(hdr, 1), null, null, { type: T.HalfFloatType, depthBuffer: false })), glow = bloom(hdrT, 3 * qn('bls', 0.2), qn('blt', 0.62), 3); // (only lamps and windows glow; times 3, as UnrealBloomPass did inside)
  glow.highPassFn = Fn(({ threshold, smoothWidth }) => { const px = vec2(1).div(vec2(textureSize(hdrT, 0))), acc = vec3(0).toVar(), ws = float(0).toVar();
    for (const [x, y] of [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]]) { const c = hdrT.sample(screenUV.add(px.mul(vec2(x, y).mul(1.0)))).rgb, w = float(1).div(dot(c, vec3(0.2126, 0.7152, 0.0722)).add(1)); acc.addAssign(c.mul(w)); ws.addAssign(w); }
    const c = acc.div(ws), l = dot(c, vec3(0.2126, 0.7152, 0.0722)); return vec4(c.mul(smoothstep(threshold, threshold.add(smoothWidth), l)), 1); });
  parts.push([hdrT, 1], [glow, 0.5]);
  const flash = uniform(0); /* (the moment the figure is drawn: the whole picture floods with light, for a breath) */ hdr = hdrT.rgb.mul(flash.mul(0.55).add(1)).add(glow.mul(flash.mul(3.2).add(1))).add(vec3(1.0, 0.82, 0.55).mul(flash.mul(flash).mul(0.22)));
  const ldr = renderOutput(hdr, renderer.toneMapping, T.SRGBColorSpace); // (explicit: the pipeline turns the renderer's tone mapping off while it draws)
  const gE = uniform(0.5), gLk = 0.35, ign = Fn(([p]) => fract(fract(dot(p, vec2(0.06711056, 0.00583715))).mul(52.9829189)));
  const gradeF = Fn(([c0]) => { // the grade: cool shade, warm light, a gentle S-curve and a little more colour; rosy-gold near sunrise and sunset, clear at noon, blue at night
    const c = c0.rgb.toVar(), l = dot(c, vec3(0.299, 0.587, 0.114)), q = screenUV.sub(0.5), r2 = dot(q, q);
    c.mulAssign(mix(vec3(0.82, 0.98, 1.12), vec3(1.02, 1, 0.97), smoothstep(0.03, 0.55, l)));
    c.assign(mix(c, c.mul(c).mul(c.mul(-2).add(3)), 0.14 + 0.3 * gLk)); { const l2 = dot(c, vec3(0.299, 0.587, 0.114)); c.assign(mix(vec3(l2), c, 1 + 0.32 * gLk)); }
    c.assign(mix(vec3(l), c, 0.97));
    const gold = smoothstep(-0.06, 0.1, gE).mul(smoothstep(0.12, 0.42, gE).oneMinus()), noon = smoothstep(0.45, 0.85, gE), nt = smoothstep(-0.14, 0.02, gE).oneMinus();
    c.mulAssign(mix(vec3(1), vec3(1.1, 0.97, 0.84), gold.mul(0.85)).mul(mix(vec3(1), vec3(0.97, 1, 1.03), noon)).mul(mix(vec3(1), vec3(0.84, 0.92, 1.12), nt.mul(0.8))));
    c.assign(mix(c, c.mul(vec3(1.06, 0.94, 0.98)), gold.mul(smoothstep(0, 0.5, dot(c, vec3(0.3, 0.6, 0.1)))).mul(0.4)));
    c.mulAssign(float(1).sub(smoothstep(0.15, 0.75, r2.mul(2.2)).mul(0.3)));
    c.addAssign(ign(screenCoordinate.xy).sub(0.5).mul(0.006).mul(float(1).sub(l.mul(0.5))).add(ign(screenCoordinate.xy.mul(1.7)).sub(0.5).div(255))); // (dither: no banding in the sky's gradients)
    return vec4(c, 1); });
  const graded = gradeF(ldr);
  // the finished picture, smoothed, is enlarged to the screen by FSR 1 when it was drawn smaller; at full size it is shown as it is
  const gradedT = onceRtt(rtt(graded, null, null, { type: LDR, depthBuffer: false })); parts.push([gradedT, 1]); let fin = gradedT;
  if (qn('smaa', 1)) { const sn = smaa(gradedT); if (LOW) for (const k of ['_renderTargetEdges', '_renderTargetWeights', '_renderTargetBlend']) sn[k].texture.type = LDR; const ss = sn.setSize.bind(sn); sn.sK = 1; sn.setSize = (w, h) => ss(max(1, floor(w * sn.sK)), max(1, floor(h * sn.sK))); parts.push([{ setResolutionScale: v => { sn.sK = v; } }, 1]); fin = sn.getTextureNode(); }
  const big = fsr1(fin, float(qn('sharp', 0.7))); if (LOW) for (const k of ['_easuRT', '_rcasRT']) big[k].texture.type = LDR; const outs = [fin, big.getTextureNode()]; let outK = -1;
  const rescale = K_ => { for (const p of [scenePass, wOver.pass]) p.setResolutionScale(K_); for (const [p, k] of parts) p.setResolutionScale(k * K_); const o = K_ < 0.995 && qn('fsr', 1) ? 1 : 0; if (o != outK) { outK = o; pipe.outputNode = outs[o]; pipe.needsUpdate = true; } };
  const fit = () => { const ip = pixRatio(); renderer.setPixelRatio(basePR()); rescale(min(1, ip / renderer.getPixelRatio())); renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); starMat.uniforms.uPx.value = ip; life.resize(ip, innerHeight); };
  let refitAll = false; addEventListener('resize', () => { refitAll = true; }); fit(); // (done at the head of the next frame: a canvas set to a size is cleared, and after this frame was drawn that showed as a black one)

  // state
  let fly = false, th = qn('th', 4.1), z = qn('z', pathZ(qn('th', 4.1))), hf = 0, vh = 0, yaw = qn('yaw', -PI / 2), pitch = qn('pitch', 0.05);
  let phi = qn('phi', th + 0.8); const PHB = phi; let timeScale = 1, tm = 0, raft = false; 
  const sunAt = () => 0.8; // the sun's height at a place: it is always day
  let boatNext = false, lockS = null, laneSet = false;
  // the raft on the water: its heading along the stream, and how it rocks there (rolls and nods gently on slow water, more on a rapid)
  let rockH = 0; const rock = { roll: 0, nod: 0, m: new T.Matrix4(), r: new T.Matrix4() }, raftHead = (t, zf) => Math.atan((zf(t + 3.2 / R) - zf(t - 0.8 / R)) / 4);
  const raftRock = tb => { const k = 1 + 2.2 * min(0.5, tb); rock.roll = k * (0.022 * sin(tm * 0.83) + 0.012 * sin(tm * 1.57 + 1.1)); rock.nod = k * (0.015 * sin(tm * 0.67 + 0.6) + 0.009 * sin(tm * 1.31 + 2.2)); return rock.m.makeRotationX(rock.nod).multiply(rock.r.makeRotationZ(rock.roll)); };
  const raftPose = () => { boatNext = true; th = 4.02; z = riverZ(th); hf = waterLevel(th, z) + 0.35 + 1.25 - EYE; const tall = innerWidth < innerHeight; yaw = -PI / 2 + (tall ? 0.24 : 0.1); pitch = tall ? 0.32 : 0.14; fly = false; }; // (the eyes lifted to where the land climbs away ahead; more so on a tall screen)
  const DAY = qn('day', 90), /* (the station turns once in a minute and a half: seen from within, so do the heavens) */ fq = new T.Quaternion(), qa = new T.Quaternion(), v = new T.Vector3(), vel = new T.Vector2(), keys = {};
  hf = ground(th, z);
  if (Q.has('fly')) { fly = true; const a = Q.get('fly').split(',').map(Number), b = (Q.get('at') || (Q.get('look') || '').includes(',') && Q.get('look') || '0,0,0').split(',').map(Number); cam.position.set(...a); cam.up.set(-a[0], -a[1], 0).normalize(); cam.lookAt(...b); fq.copy(cam.quaternion); }

  const shadowAtP = new T.Vector3(); let shadowDirty = false;
  const setSun = () => {
    sky.rotation.z = phi; U.uSunS.value.set(sin(ALPHA) * cos(phi), sin(ALPHA) * sin(phi), cos(ALPHA)); // (the heavens turn; the star outside lights only the worlds and the hull)
    const cp = cam.position, far_ = hypot(cp.x, cp.y) > R + 3 || abs(cp.z) > HW + 1; if (!far_) sunAtP(cp, U.uSun.value); else U.uSun.value.copy(U.uSunS.value);
    sun.target.position.set(0, 0, 0); sun.position.copy(U.uSun.value).multiplyScalar(100);
    const leap = shadowAtP.distanceTo(cp) > 25; shadowAtP.copy(cp); if (sh.busy && !leap) { sun.shadow.needsUpdate = true; return; } // (the next tile)
    if (far_ && sh.ready) return; // (from outside the far map is the only one)
    const gs = 2 * SH / SM * 144, a = [Math.round(Math.atan2(cp.x, -cp.y) * R / gs) * gs, Math.round(cp.z / gs) * gs]; // re-centred in whole-texel steps of ~6 m
    if (sh.ready && !shadowDirty && !leap && a[0] == sh.at[0] && a[1] == sh.at[1]) return;
    sh.at = a; sh.c = a; sh.busy = true; sh.full = leap || !sh.ready; sh.tile = 0; shadowDirty = false; sun.shadow.needsUpdate = true; };
  setSun();

  if (LOW || Q.has('slim')) {
    const keepBufs = new Set();
    scene.traverse(q => { if (q.userData?.colKeep?.buffer) keepBufs.add(q.userData.colKeep.buffer); });
    const seen = new Set(), done = new Map(), spent = new Set();
    // Group meshes by shared material so hi>1 plain vertex colors rescale m.color exactly once
    const matGrp = new Map();
    scene.traverse(q => {
      if (!q.isMesh || !q.geometry || !q.material || Array.isArray(q.material)) return;
      const m = q.material, g = q.geometry;
      let mg = matGrp.get(m); if (!mg) { mg = { ok: !!(m.color && !m.map && !m.userData?.patch?.night && !m.userData?.patch?.tsl), hi: 0, gs: new Set() }; matGrp.set(m, mg); }
      if (!mg.ok) return;
      const ca = g.attributes.color;
      if (!ca || ca.isInterleavedBufferAttribute || g.userData?.keepCPU || keepBufs.has(ca.array?.buffer)) { mg.ok = false; return; }
      if (!mg.gs.has(g)) {
        mg.gs.add(g);
        const S = ca.array, norm = ca.normalized;
        if (S instanceof Float32Array) {
          for (let i = 0; i < S.length; i++) { const v = S[i]; if (v < 0) { mg.ok = false; break; } if (v > mg.hi) mg.hi = v; }
        } else if (S instanceof Uint8Array && norm) {
          if (mg.hi < 1) mg.hi = 1;
        } else { mg.ok = false; }
      }
    });
    for (const [m, mg] of matGrp) {
      if (!mg.ok || mg.hi <= 1 || mg.hi > 4) continue;
      const inv = 255 / mg.hi;
      for (const g of mg.gs) {
        const ca = g.attributes.color, S = ca.array;
        if (S instanceof Float32Array) {
          const o = new Uint8Array(S.length); for (let i = 0; i < S.length; i++) o[i] = Math.round(S[i] * inv);
          g.setAttribute('color', new T.BufferAttribute(o, ca.itemSize, true)); spent.add(S);
        } else if (S instanceof Uint8Array && ca.normalized) {
          const k = 1 / mg.hi; for (let i = 0; i < S.length; i++) S[i] = Math.round(S[i] * k);
        }
      }
      m.color.multiplyScalar(mg.hi);
    }
    scene.traverse(q => {
      const g = q.geometry; if (!g || seen.has(g) || g.userData?.keepCPU) return; seen.add(g);
      for (const n of ['normal', 'color', 'uv', 'splat']) {
        const a = g.attributes[n]; if (done.has(a)) { g.setAttribute(n, done.get(a)); continue; }
        if (!a || a.isInterleavedBufferAttribute || !(a.array instanceof Float32Array)) continue;
        const S = a.array, N = S.length; let lo = 0, hi = 0; for (let i = 0; i < N; i++) { const v = S[i]; if (v < lo) lo = v; else if (v > hi) hi = v; }
        if (n == 'normal') { const o = new Int8Array(N); for (let i = 0; i < N; i++) o[i] = Math.round(clamp(S[i], -1, 1) * 127); g.setAttribute(n, new T.BufferAttribute(o, a.itemSize, true)); done.set(a, g.attributes[n]); spent.add(S); }
        else if (lo >= 0 && hi <= 1) {
          const isByte = n == 'color' || n == 'splat';
          const o = isByte ? new Uint8Array(N) : new Uint16Array(N), sc = isByte ? 255 : 65535;
          for (let i = 0; i < N; i++) o[i] = Math.round(S[i] * sc);
          g.setAttribute(n, new T.BufferAttribute(o, a.itemSize, true)); done.set(a, g.attributes[n]); spent.add(S);
        }
      }
    });
    if (LOW) {
      const used = new Set();
      scene.traverse(q => { const g = q.geometry; if (g) for (const a of [...Object.values(g.attributes), g.index]) if (a) used.add((a.array || a.data?.array)?.buffer); });
      for (const a of spent) if (!used.has(a.buffer) && !keepBufs.has(a.buffer)) letGo(a);
      const up = new Set(), drop0 = new Set();
      scene.traverse(q => {
        const g = q.geometry; if (!g || g.userData?.keepCPU) return;
        for (const a of [...Object.values(g.attributes), g.index]) {
          if (!a || a.usage != T.StaticDrawUsage || a.isInterleavedBufferAttribute || !a.array || a.array.length <= 600) continue;
          if (!up.has(a)) {
            if (a == g.attributes.position) g.boundingSphere || g.computeBoundingSphere();
            renderer._attributes.update(a, a === g.index ? 2 : 1);
            up.add(a);
            if (!keepBufs.has(a.array.buffer)) { drop0.add(a.array); a.array = new a.array.constructor(0); }
          }
        }
      });
      const stillUsed = new Set();
      scene.traverse(q => { const g = q.geometry; if (g) for (const a of [...Object.values(g.attributes), g.index]) if (a) stillUsed.add((a.array || a.data?.array)?.buffer); });
      for (const a of drop0) if (!stillUsed.has(a.buffer) && !keepBufs.has(a.buffer)) letGo(a);
      await gcHint(80);
    }
  }
  // environment capture (rotates with the sun)
  await tick(tr('采集环境光', 'Capturing ambient light'));
  const phi0 = phi;
  {
    const crt = new T.CubeRenderTarget(LOW ? 128 : 256, { type: T.HalfFloatType, generateMipmaps: true, minFilter: T.LinearMipmapLinearFilter });
    const cc = new T.CubeCamera(1, 16000, crt); P(phi - PI / 2, 4, 90, cc.position);
    sunSprite.visible = false; U.uCamDay.value = 1; scene.updateMatrixWorld(true);
    const hid = []; if (!Q.has('fullenv')) scene.traverse(q => { const m = q.material; if ((q.isMesh || q.isPoints || q.isSprite || q.isLine) && q.visible && (q.isInstancedMesh || !(q == world.meshes.tower || q == world.meshes.glass || m?.name == 'terrain' || m?.name == 'planet' || m?.map == tex.skyway_c || (!m?.fog && (m?.isMeshBasicNodeMaterial || (m?.isPointsNodeMaterial && m.blending == T.AdditiveBlending)))))) { q.visible = false; hid.push(q); } });
    const shOn = renderer.shadowMap.enabled; renderer.shadowMap.enabled = false;
    cc.update(renderer, scene); renderer.shadowMap.enabled = shOn; sunSprite.visible = true; for (const q of hid) q.visible = true;
    scene.environment = crt.texture; scene.environmentIntensity = 0.55;
  }

  addEventListener('keydown', e => {
    keys[e.code] = 1;
    if (trip?.on) return;
    if (e.code == 'KeyF') toggle();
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
  let last = performance.now(), last0 = last, frames = 0, expo = 1; const EXK = qn('ex', 1);
  const fogD0 = U.uFogDay.value.clone(), fogN0 = U.uFogNight.value.clone(), fogUW = new T.Color(0.03, 0.2, 0.19), fogUWn = new T.Color(0.004, 0.02, 0.025), fogB = new T.Color(0.32, 0.5, 0.36), fogMp = new T.Color(0.6, 0.68, 0.7), fogA = new T.Color(0.74, 0.8, 0.88), fogF = new T.Color(0.7, 0.72, 0.56), fogMs = new T.Color(0.5, 0.56, 0.5); let wasUnder = false;
  // touch: left half of the screen is a movement stick, right half drags the view
  const tMove = new T.Vector2(), touches = {};
  let bloomT = null; /* (since the figure was drawn, the blossom's own time) */ const pet = petals(scene, updateGrass.homes); let eye = null, trip = null; // (the figures in the land; the ride in the little ship, once all are drawn)
  const boatAt = P(BOAT.t, BOAT.z, terrain(BOAT.t, BOAT.z) + 2.2), boatV = new T.Vector3(), boardable = () => eye && eye.found.size >= 1 && (entered || Q.has('dbg')) && !cine && !fly && !trip?.on && cam.position.distanceTo(boatAt) < 11;
  // (a click on the ship, when one stands by it and its seven lamps burn)
  const board = (x, y) => { if (!boardable()) return false; boatV.copy(boatAt).project(cam); if (boatV.z > 1) return false; const px = (boatV.x + 1) / 2 * innerWidth, py = (1 - boatV.y) / 2 * innerHeight, r = 3 * innerHeight / (2 * cam.position.distanceTo(boatAt) * Math.tan(cam.fov * PI / 360)); if (hypot(px - x, py - y) > r) return false; trip ||= makeRide(scene, cam, world.beetle); trip.start(); raft = false; return true; };
  el.addEventListener('touchstart', e => { e.preventDefault(); for (const t of e.changedTouches) if (board(t.clientX, t.clientY)) ; else if (eye && !eye.on && !trip?.on && eye.hit(t.clientX, t.clientY, 1)) { eye.begin(); touches[t.identifier] = { eye: 1, x: t.clientX, y: t.clientY }; } else touches[t.identifier] = { x0: t.clientX, y0: t.clientY, x: t.clientX, y: t.clientY, stick: t.clientX < innerWidth / 2 }; }, { passive: false });
  el.addEventListener('touchmove', e => { e.preventDefault(); for (const t of e.changedTouches) { const s = touches[t.identifier]; if (!s) continue; if (s.eye) { eye.move((t.clientX - s.x) * 1.2, (t.clientY - s.y) * 1.2); s.x = t.clientX; s.y = t.clientY; continue; } if (s.stick) tMove.set(clamp((t.clientX - s.x0) / 50, -1, 1), clamp((s.y0 - t.clientY) / 50, -1, 1)); else (trip?.on ? trip.look : look)((t.clientX - s.x) * 2.2, (t.clientY - s.y) * 2.2); s.x = t.clientX; s.y = t.clientY; } }, { passive: false });
  const tEnd = e => { for (const t of e.changedTouches) { if (touches[t.identifier]?.eye) eye.drop(); if (touches[t.identifier] && touches[t.identifier].stick) tMove.set(0, 0); delete touches[t.identifier]; } };
  el.addEventListener('touchend', tEnd); el.addEventListener('touchcancel', tEnd);
  if (!ZH) hud.textContent = 'WASD move · Mouse / Arrows look (click to lock, Esc/L to unlock) · Space jump · Shift run · F fly · B raft · 1–9 landmarks (1 village, 2 lake, 3 dam, 4 pools, 5 bamboo, 6 stone forest, 7 snow peak, 8 terraces, 9 marsh) · R replay intro · M mute · H hide';
  if (LOW) hud.textContent = tr('左半屏拖动：移动 · 右半屏拖动：转视角', 'Drag left: move · Drag right: look');
  // where the raft lies on the water, and where the one who rides it stands and looks: one rule for the arrival flight and for the ride, so the one
  // runs into the other without a jump
  const rideP = new T.Vector3(), rideQ = new T.Quaternion(), rideT = new T.Vector3();
  const ride = (wl, lock, dt) => {
    const tb = lock ? 0 : max(0, min(2.6, 0.25 + 1.5 / riverW(th) + min(3.2, abs(riverLift(th + 0.006) - riverLift(th - 0.006)) * 3.2) + 1.5 * gorgeM(th) - 0.7)) * 0.2; // (the rapids' waves heave the surface by as much: the raft rides their crests)
    hf = wl + tb + 0.35 + 0.05 * sin(tm * 1.3);
    const head = raftHead(th, raftZ), hd = head + 0.035 * sin(tm * 0.31); rockH += (head - rockH) * min(1, dt * 0.7); // (it points down the stream: the bow turns into a bend first, and the eyes follow a little after)
    // the raft rides the water: on a rapid it lies along the slope of the surface and sits on its highest point, never ploughed in under the foam
    const w0 = lock ? wl : waterLevel(th - 1.7 / R, z), w1 = lock ? wl : waterLevel(th + 4.7 / R, z), ws = lock ? wl : max(wl, waterLevel(th + 1.5 / R, z), (w0 + w1) / 2);
    const ta = max(-0.12, min(0.12, Math.atan2(w1 - w0, 6.4))), lift = 3.2 * abs(Math.sin(ta)), hs = max(ws, w0 + lift, w1 + lift, waterLevel(th + 0.4 / R, z) + lift * 0.6, waterLevel(th + 2.9 / R, z) + lift * 0.6); /* (both ends and the quarters above their own water, whichever way the raft lies: never a deck awash) */
    raftBoat.matrixAutoUpdate = false; frame(th + 1.5 * cos(hd) / R, z + 1.5 * sin(hd), hs + tb + 0.06 + 0.03 * sin(tm * 1.3), PI / 2 - hd, 1, raftBoat.matrix).multiply(_rx.makeRotationX(-ta)).multiply(raftRock(tb)); raftBoat.matrixWorldNeedsUpdate = true; // (its middle 1.5 m ahead of the one who stands on it, along its own heading)
    rideT.setFromMatrixPosition(raftBoat.matrix); hf = max(hf, hs + tb + 0.53 + 0.03 * sin(tm * 1.3)); P(th, z, hf + 1.25, rideP); /* (the eye stands on the deck, which floats with the tops of its poles some 25 cm above the crests) */
    const rel = yaw + PI / 2, rc = 0.3 * (rock.roll * cos(rel) - rock.nod * sin(rel)), pc = 0.3 * (rock.nod * cos(rel) + rock.roll * sin(rel)); // (standing on the deck one sways with it a little)
    rideQ.setFromAxisAngle(AZ, th).multiply(qa.setFromAxisAngle(AY, yaw - rockH)).multiply(qa.setFromAxisAngle(AX, pitch + pc)).multiply(qa.setFromAxisAngle(AZ, rc));
  };
  // square before the great front wheel, as far off as shows all of it
  const frontZ = () => { const k = Math.tan(cam.fov * PI / 360), asp = innerWidth / innerHeight; return HW + 52 + (R + 16) / min(0.8 * k, 0.88 * k * asp); };
  const startCine = fixed => {
    // from space to the lake, then low over the water: across the lake, over the dam, down the gorge, out to the path
    // approach the spoked front wheel off-axis, thread its hub, pass the armillary, drop through the gate ring to the lake
        const thN = ((th % TAU) + TAU) % TAU, T0 = 3.04, TB = 2.92, T1 = thN - 0.02, avg = (f, t, w) => { let a = 0; for (let k = -4; k <= 4; k++) a += f(t + k * w / 4); return a / 9; };
    const RES_ = WATER + LIFT, SK = RES_ + 3, hgt = t => t < TD ? SK + (86 - SK) * Math.pow(clamp((3.27 - t) / (3.27 - TB), 0, 1), 1.6) + 7 * sm(TD - 0.13, TD - 0.03, t) : lerp(SK + 7, waterLevel(t, riverZ(t)) + 2.3, sm(0.015, 0.29, t - TD)); // down to the lake and close over its water, a hop over the dam's road, down before its falls, and close over the river's water to the raft
    // through the hub and down a long slant round the drum, always going forward (a plunge straight down to the lake had the eye look along its own up, and
    // the view spun)
    const at = (a, r, zz) => new T.Vector3(sin(a) * r, -cos(a) * r, zz), hub = [new T.Vector3(0, 0, HW + 52), new T.Vector3(0, 0, HW - 4), at(T0 - 1.2, 13, HW - 27), at(T0 - 1.06, 44, 39), at(T0 - 0.84, 84, 29), at(T0 - 0.6, 118, 25), at(T0 - 0.36, 145, 19), at(T0 - 0.2, 163, 12)], Bp = [];
    for (let t = TB; t < T1; t += 0.02) {
      const k = sm(T1 - 0.2, T1, t);
      const low = sm(TD + 0.12, TD + 0.3, t), zz = lerp(avg(riverZ, t, 0.045), avg(raftZ, t, 0.015), low); /* (below the dam along the stream itself, round its bends) */ let gmax = -99; for (let q = -2; q <= 2; q++) gmax = max(gmax, terrain(t + q * 0.012 * (1 - 0.8 * low), zz), terrain(t, zz + q * 2 * (1 - 0.6 * low)));
      Bp.push(P(t, zz, max(lerp(avg(hgt, t, 0.05), hf + EYE, k * k), gmax + lerp(3, 1.4, low))));
    }
    Bp.push(P(th, z, hf + EYE));
    // in flight there is no up: the eye's frame is carried along the route without twist, back from where it stands on the raft, through the hub, out into
    // space, and the approach is laid out by it. Only on the raft is there a ground to stand on
    // (once down among the land, though, the ground is below: from where the route comes within some 130 m of it the eye keeps level)
    const carry = (c, n, u1) => { const ups = [], p = new T.Vector3(), t0 = new T.Vector3(), t1 = new T.Vector3(), up = new T.Vector3(), qq = new T.Quaternion(), level = i => { c.getPointAt(u1 * i / n, p); c.getTangentAt(u1 * i / n, t0); up.set(-p.x, -p.y, 0).normalize(); return up.clone(); }; // (up is up: straight away from the ground, whichever way the path climbs or bends)
      let i0 = n; for (let i = 0; i <= n; i++) { c.getPointAt(u1 * i / n, p); if (abs(p.z) < HW - 4 && hypot(p.x, p.y) > R - 130) { i0 = i; break; } }
      for (let i = n; i >= i0; i--) ups[i] = level(i);
      up.copy(ups[i0]); c.getTangentAt(u1 * i0 / n, t0); up.addScaledVector(t0, -up.dot(t0)).normalize(); for (let i = i0 - 1; i >= 0; i--) { c.getTangentAt(u1 * i / n, t1); qq.setFromUnitVectors(t0, t1); up.applyQuaternion(qq).normalize(); ups[i] = up.clone(); t0.copy(t1); } return ups; };
    const inside = new T.CatmullRomCurve3([...hub, ...Bp], false, 'centripetal'); inside.arcLengthDivisions = 12000;
    const ua = carry(inside, 1200, 1)[0].clone(); ua.z = 0; ua.normalize(); faceWorlds(Math.atan2(ua.y, ua.x) + 1.582);
    const p0 = new T.Vector3(0, 0, 1150).addScaledVector(ua, -520).applyAxisAngle(ua, 0.5), F = new T.Vector3(0, 0, frontZ()), A = [F, ...hub];
    const upT = carry(new T.CatmullRomCurve3([p0, new T.Vector3(0, 0, HW + 330).addScaledVector(ua, -60), ...hub, ...Bp], false, 'centripetal'), 1200, 1)[0]; // (how the eye is held at the title)
    const cA = new T.CatmullRomCurve3([...A, Bp[0]], false, 'centripetal'), curve = new T.CatmullRomCurve3([...A, ...Bp], false, 'centripetal');
    curve.arcLengthDivisions = 24000; cA.arcLengthDivisions = 8000;
    const L = curve.getLength(), La = cA.getLength(), Lb = L - La, vB = 25, vH = 56, /* (a rush through space, on through the hub and down the slant, slowing to a glide over the water) */ Lh = (() => { const p = new T.Vector3(); let q = 0; while (q < 0.9 && curve.getPointAt(q, p).z > HW + 30) q += 0.0005; return q * L; })(), tO = 10, tI = (La - Lh) / ((vH + vB) / 2), dA = tO + tI, bump = t => sin(PI * Math.pow(t / tO, 0.7)) ** 2, v0 = t => lerp(14, vH, t / tO), vp = (Lh - (14 + vH) / 2 * tO) / (() => { let q = 0; for (let t = 0.025; t < tO; t += 0.05) q += bump(t) * 0.05; return q; })(), dE = 6.5, vEnd = boatNext ? 3.2 : 0.6, dB = (Lb - (vB + vEnd) / 2 * dE) / vB + dE, dur = dA + dB;
    const tab = [0]; for (let t = 0, x = 0; t < dur; t += 0.05) { const v = t < tO ? v0(t) + vp * bump(t) : t < dA ? lerp(vH, vB, (t - tO) / tI) : t < dur - dE ? vB : lerp(vB, vEnd, (t - (dur - dE)) / dE); x += v * 0.05; tab.push(min(1, x / L)); }
    phi = PHB + (fixed != null ? 0 : turnAt(0));
    cine = { t: fixed != null ? fixed * dur : 0, dur, fixed: fixed != null, curve, tab, L, uA: La / L, q1: walkQuat(new T.Quaternion()), tv: new T.Vector3(), up: new T.Vector3(), tg: new T.Vector3(0, 0, HW - 20) };
    cine.ups = carry(curve, 2400, 1); cine.title = { p0, upT, F, upF: cine.ups[0].clone() };
    { // where it looks, over the land: some fifty metres on along its way, but steadied: averaged over a long stretch of the path, so the eye neither nods nor swings with every bend
      const N = 2400, q = new T.Vector3(), w = new T.Vector3(), raw = [], F = []; let i0 = N; for (let i = 0; i <= N; i++) { curve.getPointAt(i / N, q); if (abs(q.z) < HW - 4 && hypot(q.x, q.y) > R - 130) { i0 = i; break; } }
      for (let i = 0; i <= N; i++) { curve.getPointAt(i / N, q); curve.getPointAt(min(1, i / N + 50 / L), w); if (i / N + 50 / L > 1) { curve.getTangentAt(1, w); w.multiplyScalar(50).add(q); } w.sub(q).normalize(); const l = hypot(q.x, q.y) || 1, ux = -q.x / l, uy = -q.y / l; raw.push([w.x * uy - w.y * ux, w.x * ux + w.y * uy, w.z]); } // (in the place's own axes: along, up, across)
      const sg = 24 / L * N; for (let i = i0; i <= N; i++) { const o = [0, 0, 0]; let ws = 0; for (let k = -Math.round(2.6 * sg); k <= 2.6 * sg; k++) { const j = i + k; if (j < i0 - sg || j > N) continue; const g = Math.exp(-k * k / (2 * sg * sg)), r_ = raw[max(0, j)]; for (let e = 0; e < 3; e++) o[e] += g * r_[e]; ws += g; } o[1] = o[1] < 0 ? -0.3 * Math.tanh(-o[1] / ws / 0.3) * ws : o[1]; /* (it sinks past the dam with the eyes ahead, not down) */ F[i] = o.map((x, e) => lerp(raw[i][e], x / ws, sm(0, 1.2 * sg, i - i0))); }
      cine.gaze = { F, i0, N }; }
    hud.style.opacity = 0; cine.boat = boatNext; boatNext = false;
  };
  const cineObj = new T.PerspectiveCamera(); let eyeZ = 1e9;
  // out in space the eye does not turn with the station: it hangs still among the stars, and the station is seen to spin. Coming in it takes up the station's own turning,
  // gently, and has it by the time it passes the hub
  const TURN = 9.5, turnAt = t => t < TURN ? -TAU / DAY * TURN / 2 * (1 - t / TURN) ** 2 : 0;
  // at the title: the slanting view, and after a click the swing round to square before the wheel (swing 0 to 1). The eye hangs still among the stars
  let swing = 0, swingOn = false; const tp = new T.Vector3(), tu = new T.Vector3();
  const stepTitle = dt => {
    if (cine.boat) ride(waterLevel(th, z), 0, 1e3);
    if (swingOn) swing = min(1, swing + dt / 3); const e = swing * swing * swing * (swing * (6 * swing - 15) + 10), o = cine.title, a = phi - PHB;
    tp.lerpVectors(o.p0, o.F, e).applyAxisAngle(AZ, a); tu.lerpVectors(o.upT, o.upF, e).normalize().applyAxisAngle(AZ, a);
    cineObj.position.copy(tp); cineObj.up.copy(tu); cineObj.lookAt(cine.tg); cam.position.copy(tp); cam.quaternion.copy(cineObj.quaternion);
  };
  const stepCine = dt => {
    if (cine.fixed && !cine.t && !Q.has('cinecheck') && !(Q.has('dbg') && window.__cineT != null)) { stepTitle(dt); return; }
    if (Q.has('dbg') && window.__cineT != null) { cine.t = window.__cineT * cine.dur; dt = 0; } else if (!cine.fixed) cine.t += dt; else if (!Q.has('cinecheck')) dt = 0;
    const x = clamp(cine.t, 0, cine.dur) / 0.05, i0 = min(cine.tab.length - 2, floor(x)), u = lerp(cine.tab[i0], cine.tab[i0 + 1], x - i0), c = cam.position;
    cine.curve.getPointAt(u, c); cine.curve.getPointAt(min(1, u + 50 / cine.L), cine.tv);
    if (cine.boat) ride(waterLevel(th, z), 0, 1e3); // (the raft waits on the river from the start)
    const x_ = u * 2400, i_ = min(2399, floor(x_)); cine.up.copy(cine.ups[i_]).lerp(cine.ups[i_ + 1], x_ - i_).normalize(); // (the frame carried along the route)
    // outside look at the hub; inside along the route, the raft coming nearer ahead, and on to it
    const w = cine.boat ? sm(cine.dur - 4, cine.dur - 0.05, cine.t) : 0;
    { const g = cine.gaze, x = u * g.N, i = min(g.N - 1, floor(x)); if (i >= g.i0) { const A = g.F[i], B = g.F[i + 1], f = x - i, l = hypot(c.x, c.y), ux = -c.x / l, uy = -c.y / l, d = [lerp(A[0], B[0], f), lerp(A[1], B[1], f), lerp(A[2], B[2], f)]; cine.tv.set(c.x + 50 * (d[0] * uy + d[1] * ux), c.y + 50 * (-d[0] * ux + d[1] * uy), c.z + 50 * d[2]); cine.up.set(ux, uy, 0); } }
    cine.tv.lerp(cine.tg, sm(HW + 20, HW + 170, c.z));
    { const a = turnAt(cine.t); if (a) { c.applyAxisAngle(AZ, a); cine.tv.applyAxisAngle(AZ, a); cine.up.applyAxisAngle(AZ, a); } }
    v.copy(cine.tv).sub(c);
    cineObj.position.copy(c); cineObj.up.copy(cine.up); cineObj.lookAt(cine.tv.copy(c).add(v)); if (cine.boat) { cineObj.quaternion.slerp(rideQ, w); c.lerp(rideP, w); } else cineObj.quaternion.slerp(cine.q1, sm(0.955, 1, u));
    if (!cine.init || dt <= 0) { cam.quaternion.copy(cineObj.quaternion); cine.init = dt > 0; } else cam.quaternion.slerp(cineObj.quaternion, 1 - Math.exp(-dt / lerp(cine.gaze && u * cine.gaze.N > cine.gaze.i0 ? 0.16 : 0.35, 0.05, w)));
    eyeZ = c.z; if (cine.t >= cine.dur) { if (cine.boat) raft = true; cine = null; hud.style.opacity = ''; }
  };
  const audio = makeAudio();
  let up = null; audio.preload(LOW ? new Promise(r => { up = r; }) : 0); // (the sound comes in when it is ready; the picture does not wait for it)
  await tick(tr('准备画面', 'Preparing the scene'));
  let entered = false;
  const cred = credits();
  const enter = smooth => { if (entered) return; entered = true; cred.hide(); lockMouse(); audio.start(!Q.has('nocine')); if (smooth) { go(1); return; } const veil = document.createElement('div'); veil.style.cssText = 'position:fixed;inset:0;background:#000;opacity:0;transition:opacity .28s;pointer-events:none;z-index:50'; document.body.appendChild(veil); veil.offsetWidth; veil.style.opacity = 1; setTimeout(() => { veil.style.transition = 'opacity .7s'; veil.style.opacity = 0; setTimeout(() => veil.remove(), 900); go(); }, Q.has('probe') ? 0 : 300); }; /* (a blink of black, in which the station is set to the turn that brings the flight in true) */
  const go = smooth => { intro.style.display = 'none'; if (!Q.has('nocine')) { try { if (cine && cine.fixed) { cine.fixed = false; cine.t = 0; if (smooth) cine.init = true; else phi = PHB + turnAt(0); } else startCine(); } catch (err) { console.error('CINE-ERR ' + err.message); cine = null; hud.style.opacity = ''; hud.textContent = tr('开场镜头出错：', 'Intro sequence failed: ') + err.message; } } if (Q.has('probe')) setTimeout(() => console.log('PROBE cine=' + (cine ? 'on t=' + cine.t.toFixed(2) + ' dur=' + cine.dur.toFixed(1) : 'off') + ' cam=' + cam.position.toArray().map(v => v.toFixed(0)).join(',')), 2500); };
  if (Q.has('probe')) setTimeout(enter, qn('probe', 300));
  // the way in: a click swings the eye round till the wheel stands square before it; then one stroke is to be drawn on it, out of the hub and once round the rim.
  // The closed circle turns the station like a dial to the angle from which the flight runs true, and the flight goes on from there without a cut
  const bells = chime(audio.ctx, audio.out); eye = eyes(cam, bells, { sight, done: () => { bloomT = -0.6; } }); bells.loaded().catch(() => {}); /* (decoded now, so the fire is there the moment the figure is lit) */ if (eye.found.size || Q.has('bloom')) { bloomT = 1e3; world.beetle.lamps(7); } if (Q.has('dbg')) { window.__eye = eye; window.__ground = ground; window.__path = pathZ; window.__vis = eye.vis; window.__board = board; window.__trip = () => trip; window.__bloom = v => { bloomT = v; }; window.__pal = o => { for (const k in o) U[k].value.set(...o[k]); }; } let flew = 0, title = null, dial = null, open = 1, warm = 0, wt = 0, lock = 0, press = 0; // (open: the hub's door, 0 shut, 1 open; lock: 1 fallen, 2 the petals turn)
  const drawn = () => { audio.wake(); setTimeout(() => { const goal = PHB + turnAt(0); let d = (goal - phi) % TAU; while (d < PI * 0.8) d += TAU; dial = { t: 0, dur: 2.2 + d / TAU * 1.3, a: phi, d }; }, 350); };
  const stepDial = dt => { dial.t += dt; const u = min(1, dial.t / dial.dur), e = u * u * u * (u * (6 * u - 15) + 10), w = TAU / DAY * dial.dur; phi = dial.a + (dial.d - w) * e + w * u; setSun(); spinWorlds(tm); /* (the heavens with it, in the same frame: left for the next, the planet shook) */ if (u > 0.62) title?.fadeOut(dial.dur * 0.36); if (u > 0.93 && !lock) { lock = 1; bells.lock(); } if (u >= 1) { dial = null; enter(1); title?.end(); title = null; } }; // (it starts and ends at the station's own speed)
  const toFront = () => { if (swingOn || !cine || !cine.fixed) return; swingOn = true; audio.wake(); setTimeout(() => audio.swing(), 60); cred.hide(); intro.classList.add('draw'); };
  const shut = () => { if (cine && cine.fixed && !Q.has('probe') && !Q.has('cinecheck')) { open = 0; door.set(0); } };
  const stepWay = dt => { wt += dt; audio.duck(title?.on ? 0.45 : 1); audio.hush(eye?.on || bloomT != null && bloomT < 2.5 ? 0.22 : 1); if (!flew && cine && !cine.fixed && lock && cine.t > 1.2) { flew = 1; audio.fly(); } if (lock == 1 && cine && !cine.fixed && cine.t > 0.1 && eyeZ < HW + 52 + 290) { lock = 2; bells.door(); } if (lock == 2 && open < 1) open = min(1, open + dt / 2.5); { const w = warm + ((lock ? 1.15 * (1 - open) : swingOn ? (title && title.on ? 1 : 0.3 + 0.24 * sin(wt * 1.9) + 0.6 * (title ? title.hover : 0)) : 0.12) - warm) * min(1, dt * 4); press += ((title ? title.press : 0) - press) * min(1, dt * 16); fire.s.value = title ? title.s : -9; fire.k.value = title ? title.lit : 0; if (w != warm || open < 1) { warm = w; door.set(open, warm, press); } } if (dial) stepDial(dt); if (swingOn && swing >= 1 && !title && !entered && !dial) title = stroke(intro, cam, { ...wheelFigure(33, HW + 52 + 6.2), sound: bells, onDone: drawn, onUp: () => audio.wake() }); if (Q.has('dbg')) { window.__title = title; window.__lock = lock; } };
  addEventListener('keydown', e => { if (cine && !cine.fixed && (e.code == 'Escape' || e.code == 'Enter' || e.code == 'Space')) cine.t = cine.dur; if (e.code == 'KeyM') audio.toggle(); });
  if (Q.has('cinecheck')) { raftPose(); // numeric acceptance test of the arrival flight: clearance, speed and turn rate, sampled at 30 fps
    startCine(0); const dur0 = cine.dur, n = Math.floor(cine.dur * 30) - 1, pp = new T.Vector3(), fw = new T.Vector3(), pf = new T.Vector3(); const series = [], qPrev = cam.quaternion.clone(); let maxRoll = 0, rollT = 0, minC = 1e9, minT = 0, maxTurn = 0, turnT = 0, maxAcc = 0, accT = 0, pv = 0;
    for (let i = 0; i <= n; i++) {
      cine.t = i / 30; stepCine(1 / 30); const c = cam.position, r = hypot(c.x, c.y), tt = Math.atan2(c.x, -c.y);
      if (r < R && abs(c.z) < HW) { const cl = (R - r) - max(terrain(tt, c.z), abs(c.z - riverZ(tt)) < riverW(tt) + 3 ? waterLevel(tt, c.z) : -99); if (cl < minC) { minC = cl; minT = i / 30; } }
      cam.getWorldDirection(fw); { const q_ = qPrev.clone().invert().multiply(cam.quaternion); if (i) { const roll = abs(2 * Math.atan2(q_.z, q_.w)) * 30 * 57.3; if (roll > maxRoll) { maxRoll = roll; rollT = i / 30; } } qPrev.copy(cam.quaternion); }
      if (i) { const turn = fw.angleTo(pf) * 30 * 57.3, v = c.distanceTo(pp) * 30, acc = abs(v - pv) * 30; if (turn > maxTurn) { maxTurn = turn; turnT = i / 30; } if (i > 1 && acc > maxAcc) { maxAcc = acc; accT = i / 30; } pv = v; if (i % 15 == 0) series.push((i / 30).toFixed(1) + ':' + v.toFixed(0) + '/' + turn.toFixed(0)); }
      if (Q.get('cinecheck') == '2' && i % 15 == 0 && r < R && abs(c.z) < HW) { const up_ = new T.Vector3(-c.x, -c.y, 0).normalize(), rt = new T.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), al = new T.Vector3(cos(tt), sin(tt), 0); (window.__sw ||= []).push((i / 30).toFixed(1) + ' h' + (R - r).toFixed(0) + ' roll ' + (Math.asin(clamp(rt.dot(up_), -1, 1)) * 57.3).toFixed(1) + ' pitch ' + (Math.asin(clamp(fw.dot(up_), -1, 1)) * 57.3).toFixed(1) + ' yaw ' + (Math.atan2(fw.z, fw.dot(al)) * 57.3).toFixed(1)); }
      pp.copy(c); pf.copy(fw);
    }
    console.log('CINECHECK dur=' + dur0.toFixed(1) + ' minClear=' + minC.toFixed(2) + '@' + minT.toFixed(1) + 's maxTurn=' + maxTurn.toFixed(0) + 'deg/s@' + turnT.toFixed(1) + 's maxRoll=' + maxRoll.toFixed(1) + 'deg/s@' + rollT.toFixed(1) + 's maxAccel=' + maxAcc.toFixed(1) + 'm/s2@' + accT.toFixed(1) + 's | t:speed/turn ' + series.join(' '));
    cine = null;
  }
  if (Q.has('cine')) { if (Q.has('boat')) raftPose(); startCine(qn('cine', 0)); if (Q.has('boat')) cine.boat = true; }
  if (Q.has('raft')) { raftPose(); th = qn('th', th); z = raftZ(th); hf = waterLevel(th, z) + 1.6 - EYE; rockH = raftHead(th, raftZ); raft = true; }
  else if (!Q.has('shot') && !Q.has('nocine') && !Q.has('fly') || Q.has('idle')) { raftPose(); startCine(0); cine.boat = true; } // wait in space, looking at the wheel, until the visitor enters
  let drag = false, lx = 0, ly = 0, pdx = 0, pdy = 0;
  const lockMouse = () => { if (Q.has('nolock') || Q.has('shot') || locked()) return; try { const pr = el.requestPointerLock({ unadjustedMovement: true }); if (pr && pr.catch) pr.catch(() => { try { el.requestPointerLock(); } catch (e) {} }); } catch (e) { try { el.requestPointerLock(); } catch (e2) {} } };
  el.onmousedown = e => { if (e.button == 0 && (locked() ? board(innerWidth / 2, innerHeight / 2) : board(e.clientX, e.clientY))) { lockMouse(); return; } if (e.button == 0 && eye && (locked() ? eye.hit(innerWidth / 2, innerHeight / 2) : eye.hit(e.clientX, e.clientY))) { eye.begin(); lockMouse(); return; } drag = true; lx = e.clientX; ly = e.clientY; lockMouse(); };
  addEventListener('mouseup', () => { drag = false; eye?.drop(); });
  addEventListener('keydown', e => { if (e.code == 'KeyL') { if (locked()) document.exitPointerLock(); else el.requestPointerLock(); } });
  addEventListener('mousemove', e => {
    if (locked()) {
      const mx = e.movementX || 0, my = e.movementY || 0;
      if (Math.abs(mx) > 90 + 5 * Math.abs(pdx) || Math.abs(my) > 90 + 5 * Math.abs(pdy)) { pdx = pdy = 30; return; }
      pdx = mx; pdy = my; if (eye?.on) eye.move(mx, my); else if (trip?.on) trip.look(mx, my); else look(mx, my);
    } else if (drag) { (trip?.on ? trip.look : look)(e.clientX - lx, e.clientY - ly); lx = e.clientX; ly = e.clientY; }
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
  if (Q.has('walk')) keys[Q.get('walk')] = 1;
  { // every shader is compiled now, behind the loading screen, for the targets it is really drawn to: the scene's own pass, the water's, the shadow
    // map. (Compiled for the canvas instead they were all made again in flight, as each thing came into sight; on Windows each took a long moment)
    const all = []; scene.traverse(o => { if (o.isMesh || o.isPoints || o.isSprite || o.isLine) { let on = true; for (let p = o.parent; p; p = p.parent) if (!p.visible) on = false; if (on) { all.push([o, o.visible, o.frustumCulled]); o.visible = true; o.frustumCulled = false; } } });
    const p0 = cam.position.clone(), q0 = cam.quaternion.clone(); P(4.02, riverZ(4.02), waterLevel(4.02, riverZ(4.02)) + 3, cam.position); cam.quaternion.setFromAxisAngle(AZ, 4.02).multiply(qa.setFromAxisAngle(AY, -PI / 2)); cam.updateMatrixWorld();
    wOver.update(renderer, 0, 0.016);
    await scenePass.compileAsync(renderer);
    if (Q.has('dbg')) console.log('TICK ' + (performance.now() / 1000).toFixed(1) + ' passes compiled');
    if (LOW) {
      // once for real, a tenth of the things at a time: what is only asked for in advance is not all made (a thing drawn in two passes, the shadow's own), and made
      // on the way it stopped the flight for seconds at a time; all of it in one picture takes more memory than a phone gives
      for (let b = 0, n = 10; b < n; b++) { all.forEach(([o], i) => { o.visible = i % n == b; o.frustumCulled = false; }); wOver.update(renderer, 0, 0.016); sh.full = sh.busy = sh.bake = true; sun.shadow.needsUpdate = true; pipe.render(); await renderer.backend.device.queue.onSubmittedWorkDone(); await new Promise(r => setTimeout(r, 0)); }
      sh.ready = false;
      for (const [o, v, f] of all) { o.visible = v; o.frustumCulled = f; }
      cam.position.copy(p0); cam.quaternion.copy(q0); cam.updateMatrixWorld();
      U.uEye.value.copy(cam.position);
      const p = cam.position, rr = hypot(p.x, p.y);
      if (landLod) for (const q of landLod) { const n = q.c.distanceTo(p) < 130; q.near.visible = n; q.far.visible = !n; }
      if (small) { const o = rr > R + 8 || abs(p.z) > HW + 40; for (const q of small) q.m.visible = !o && q.c.distanceTo(p) - q.r < q.d; }
      updateGrass(cam); setSun();
      sh.full = sh.busy = sh.bake = true; sun.shadow.needsUpdate = true;
      // Separate shadowPass and scenePass on Apple TBDR to prevent permanent ~200 MB parameter-buffer doubling
      scene.updateMatrixWorld();
      if (shadowN.shadowMap) {
        sh.full = false; sh.tile = 0; sh.busy = true;
        for (let t = 0; t < TN * TN; t++) {
          shadowN.updateShadow({ renderer, scene, camera: cam });
          if ((t & 3) == 3 || t == TN * TN - 1) await renderer.backend.device.queue.onSubmittedWorkDone();
        }
        sun.shadow.needsUpdate = false;
      }
      pipe.render();
      await renderer.backend.device.queue.onSubmittedWorkDone();
    } else {
      sh.full = sh.busy = sh.bake = true; sun.shadow.needsUpdate = true; pipe.render();
      for (const [o, v, f] of all) { o.visible = v; o.frustumCulled = f; }
      cam.position.copy(p0); cam.quaternion.copy(q0); cam.updateMatrixWorld(); sh.at = [1e9, 1e9]; sh.ready = false; shadowDirty = true;
    } }
  const drop = new Set(); if (LOW || Q.has('slim')) scene.traverse(q => { const g = q.geometry; if (!g || g.userData?.keepCPU) return; for (const a of [...Object.values(g.attributes), g.index]) if (a && a.usage == T.StaticDrawUsage && !a.isInterleavedBufferAttribute && a.array.length > 600 && renderer.backend.has(a) && renderer.backend.get(a).buffer) { if (a == g.attributes.position) { g.boundingSphere || g.computeBoundingSphere(); } drop.add(a.array); a.array = new a.array.constructor(0); } }); // (and the copies the page itself kept of what the GPU now holds are let go)
  if (drop.size) { const used = new Set(); scene.traverse(q => { const g = q.geometry; if (g) for (const a of [...Object.values(g.attributes), g.index]) if (a) used.add((a.array || a.data?.array)?.buffer); }); for (const a of drop) if (!used.has(a.buffer)) letGo(a); drop.clear(); }
  frames = 0; expo = 1;
  if (up) setTimeout(up, 1500); window.__load?.(1, 1.2); intro.classList.add('ready'); prog.textContent = LOW ? tr('点击进入', 'Tap to enter') : tr('点击 或 按回车 进入', 'Click or press Enter');
  if (Q.has('shot')) { intro.style.display = 'none'; hud.style.display = 'none'; } else if (!entered) cred.show();
  shut();
  if (cine && cine.fixed && !Q.has('probe') && !Q.has('shot')) audio.title();
  if (cine && cine.fixed && !Q.has('probe')) { intro.onclick = toFront; addEventListener('keydown', e => { if (!entered && (e.code == 'Enter' || e.code == 'Space')) { e.stopImmediatePropagation(); toFront(); } }, true); let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { if (cine && cine.fixed && !cine.t && !dial) { const ph = phi; startCine(0); cine.boat = true; phi = ph; } }, 250); }); } else intro.onclick = () => enter();

  let refit = false; // a new render scale is applied at the start of the next frame: resizing the canvas clears it, and doing that after this frame was drawn would show a black frame
  const HZ = Q.has('hz') && { n: 0, js: 0, dr: 0, t: performance.now(), q: 0, w: 0, el: document.body.appendChild(Object.assign(document.createElement('div'), { style: 'position:fixed;left:8px;top:calc(8px + env(safe-area-inset-top));color:#fff;background:#000a;padding:4px 8px;font:13px/1.5 monospace;z-index:9;pointer-events:none;white-space:pre' })) }; // (?hz: how long a frame takes, and where)
  const STEP = Q.has('step') && 1 / qn('step', 60), SHSEP = LOW && qn('shsep', 1);
  let inShadow = false, gpuInFlight = false, gpuGen = 0, drawnAt = -1e9, slowN = 0, half = (() => { try { return Date.now() - (+localStorage.getItem('ring-ark-half') || 0) < 2.6e8; } catch (e) { return false; } })();
  renderer.setAnimationLoop(now => {
    if (inShadow) return;
    if (STEP) { if (!window.__go) return; window.__go--; }
    if (LOW && !STEP && !Q.has('free')) { if (now - drawnAt < (half || cine?.fixed && !swingOn && !title?.on ? 30 : 14)) return; drawnAt = now; } // (a phone that cannot keep up draws every other time, evenly, rather than now and then a frame late, and stays cooler; so does the title, which hardly moves. Never above 60 a second)
    const hz0 = HZ && performance.now();
    if (refitAll) { refitAll = refit = false; fit(); } if (refit) { refit = false; const ip = pixRatio(); rescale(min(1, ip / renderer.getPixelRatio())); starMat.uniforms.uPx.value = ip; life.resize(ip, innerHeight); } // (only the passes change size, not the canvas: resizing that too stalled for a moment)
    const dt = STEP ? STEP : Q.has('freeze') ? 0 : clamp((now - last) / 1e3, 0, 0.05); /* (?freeze: time stands still, for exact picture comparisons) */ last = now; tm += dt;
    phi += (Q.get('freeze') == 'sway' ? clamp((now - last0) / 1e3, 0, 0.05) : dt) * TAU / DAY * timeScale; setSun(); last0 = now; /* (?freeze=sway: only the sun goes on, to see its shadows move) */
    U.uTime.value = tm; spinWorlds(tm);
    { const w = WALK.value; let k = -1; if (!raft && !fly && !cine) for (let i = 0; i < ROPES.length; i++) { const b = ROPES[i]; if (abs(wrap(th - b.t)) * R < 0.9 && z > b.za && z < b.zb && abs(hf - ground(th, z)) < 0.6) k = i; } if (k >= 0) { const b = ROPES[k]; if (w.x != k) { w.x = k; w.z = 0; } w.y = (z - b.za) / (b.zb - b.za); w.z += (1 - w.z) * min(1, dt * 6); } else w.z *= 1 - min(1, dt * 3); } // (the rope bridge underfoot gives)
    const hold = eye?.on ? 0 : 1, f = hold * (K('KeyW', 'KeyS') + tMove.y), s = hold * (K('KeyD', 'KeyA') + tMove.x), run = keys.ShiftLeft || keys.ShiftRight;
    if (hold && !trip?.on) look(K('ArrowRight', 'ArrowLeft') * dt * 900, K('ArrowDown', 'ArrowUp') * dt * 600);
    raftBoat.visible = (raft || !!(cine && cine.boat)) && !trip?.on;
    if (lockS && !raft) { lockS = null; for (const l of world.locks) { l.done = false; l.idle(); } } // (left in mid-lock: the lock goes back to rest)
    stepWay(dt); if (trip?.on) { if (trip.step(dt, tm).done) { trip.end(); raft = fly = false; th = BOAT.t - 0.034; z = BOAT.z - 9; hf = ground(th, z); vh = 0; vel.set(0, 0); pitch = 0.06; yaw = Math.atan2(-(BOAT.t - th) * R, -(BOAT.z - z)); } } else if (cine) { stepCine(dt); title?.frame(dt); /* (drawn when the eye has moved: else the line lagged a frame behind the turning wheel) */ }
    else if (raft && !fly) { // drift downstream on the river, free to look around
      // at the dam and the pump station the boat leaves the river for the ship lock beside it: in, gate shut, water down (or up), gate open, out
      let L = null, d = 9; for (const l of world.locks) { const dd = wrap(th - l.t); if (abs(dd) < abs(d)) { d = dd; L = l; } }
      const stop = 1 / R, isDam = !!L.dam, upL = isDam ? L.hi : L.lo, dnL = isDam ? L.lo : L.hi;
      if (lockS) { lockS.k += dt; const k = lockS.k, e = 2.5 + max(7, 0.42 * abs(dnL - upL)); L.set(lerp(upL, dnL, sm(2.5, e, k)), 1 - sm(0, 2, k), sm(e + 0.5, e + 2.5, k)); if (k > e + 3) { lockS = null; L.done = true; } }
      else { if (th > 2.0 && th < 2.1) { if (!laneSet) { laneSet = true; raftLane.i = floor(Math.random() * 2); } } else laneSet = false; /* (each time it takes one of the gorge's two ways) */ const nth = wrap(th + (th > 2.26 && th < 2.86 ? 4.2 : 3.2) * cos(raftHead(th, raftZ)) * dt / R); /* (the same speed over the water whichever way it goes) */ if (!L.done && d < stop && wrap(nth - L.t) >= stop && abs(d) < 0.05) { th = wrap(L.t + stop); lockS = { k: 0 }; } else th = nth; }
      const dd = wrap(th - L.t); if (L.done && abs(dd) > 0.1) { L.done = false; L.idle(); }
      z = raftZ(th); ride(lockS ? L.level : abs(dd) < 0.03 ? (dd < stop ? upL : dnL) : waterLevel(th, z), !!lockS, dt); cam.position.copy(rideP); cam.quaternion.copy(rideQ);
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
    if (window.__shot) window.__shot(cam, { P, R, HW, waterLevel, terrain, riverZ, raftZ, phi: () => phi, turn: a => { phi = a; setSun(); spinWorlds(tm); } });
    if (bloomT != null) { const b0 = bloomT; bloomT += dt; { const q = bloomT + 0.6; flash.value = q < 0 || q > 3.2 ? 0 : q < 0.16 ? q / 0.16 : Math.pow(1 - (q - 0.16) / 3.04, 2.0); glow.threshold.value = 3 * (1 - 0.8 * min(1, flash.value * 1.5)); } if (b0 < 0 && bloomT >= 0) { bells.bloom(); world.beetle.lamps(7); } U.uBloom.value = clamp(bloomT / 3.4, 0, 1); pet.set(bloomT); } else pet.mesh.visible = false;
    eye?.frame(dt, (entered || Q.has('dbg')) && !cine && !fly && !trip?.on);
    const p = cam.position, rr = hypot(p.x, p.y), inside = rr < R + 3 && abs(p.z) < HW + 1, ct = Math.atan2(p.x, -p.y);
    const e = sunAt(ct), camDay = inside ? sm(-0.08, 0.3, e) : 0.5; gE.value += ((inside ? e : 0.5) - gE.value) * min(1, dt * 2);
    U.uCamDay.value = camDay; air.visible = inside; air.material.uniforms.uE.value = e; air.material.uniforms.uUp.value.set(-sin(ct), cos(ct), 0);
    const under = inside && R - rr < waterLevel(ct, p.z) - 0.02 && abs(p.z - riverZ(ct)) < riverW(ct) + 3.5;
    scene.fog.density = under ? 0.085 : inside ? 0.0017 : 0.00002; U.uFogK.value = under ? 1 : 0; // (no haze in the drum: the far side seen clear)
    if (under != wasUnder) { wasUnder = under; U.uFogNight.value.copy(under ? fogUWn : fogN0); }
    if (under) U.uFogDay.value.copy(fogUW);
    else { // each biome has its own air: green shade, amber haze, cold white, pale gold, grey-green damp
      const fd = U.uFogDay.value.copy(fogD0), wB = biome(ct, 'bamboo'), wMp = biome(ct, 'maple'), wA = biome(ct, 'alpine'), wF = biome(ct, 'meadow'), wMs = biome(ct, 'marsh');
      fd.lerp(fogB, wB).lerp(fogMp, wMp).lerp(fogA, wA).lerp(fogF, wF).lerp(fogMs, wMs);
      U.uAlp.value = wA;
      if (inside) scene.fog.density = 0.65 * 0.0017 * (1 + 0.4 * wA + 0.9 * wMs + 0.15 * wB - 0.35 * wF + 0.7 * wMp);
    }
    scene.environmentRotation.z = phi - phi0;
    expo += ((inside ? lerp(1.4, 1.2, camDay) : 1.0) - expo) * min(1, dt * 1.5);
    renderer.toneMappingExposure = expo * EXK;
    starMat.uniforms.uB.value = inside ? lerp(1.3, 0.9, camDay) : 1.2;
    if (landLod) for (const q of landLod) { const n = q.c.distanceTo(p) < 130; q.near.visible = n; q.far.visible = !n; }
    if (small) { const o = rr > R + 8 || abs(p.z) > HW + 40; for (const q of small) q.m.visible = !o && q.c.distanceTo(p) - q.r < q.d; }
    for (const a of world.anim) a(tm);
    life.update(tm, phi, raftBoat.visible ? { t: th + 1.5 / R, z } : null, cam.position);
    if (updateGrass(cam)) shadowDirty = true; // (a detail switch changes what casts: redrawn with the next rate-limited redraw, not at once)
    { const ctn = ((ct % TAU) + TAU) % TAU, wn = sm(30, 2, abs((inside ? p.z : 99) - riverZ(ct)) - riverW(ct)); let fd = abs(wrap(ct - 3.5)) * R + 6, bd = 1e9;
      for (const ft of [0.78, 1.58, 1.88, 3.95, 5.05]) if (p.z < riverZ(ct)) bd = min(bd, abs(wrap(ct - ft)) * R);
      let sd = 1e9; for (const [st] of STEPS) sd = min(sd, hypot(wrap(ct - st) * R, p.z - riverZ(st)));
      audio.update(inside, camDay, wn, sm(60, 8, fd), sm(2.74, 2.82, ctn) * (1 - sm(3.44, 3.5, ctn)) * wn, max(sm(3.5, 3.56, ctn) * (1 - sm(3.98, 4.06, ctn)) * sm(45, 6, abs(p.z - riverZ(ct))), 0.7 * sm(28, 5, sd)), sm(22, 3, bd),
        { boat: raft ? 1 : 0, alt: R - rr - ground(ct, p.z), alpine: biome(ct, 'alpine'), bamboo: biome(ct, 'bamboo'), marsh: biome(ct, 'marsh'), under }); }
    U.uEye.value.copy(cam.position);
    const afterRender = c0_ => {
      if (HZ) { const e_ = performance.now(); HZ.n++; HZ.js += e_ - hz0; HZ.dr += e_ - c0_; if (!HZ.busy) { HZ.busy = 1; renderer.backend.device.queue.onSubmittedWorkDone().then(() => { HZ.busy = 0; HZ.q++; HZ.w += performance.now() - e_; }); }
        if (e_ - HZ.t > 1500) { const k = HZ.n; HZ.el.textContent = `${(k / (e_ - HZ.t) * 1000).toFixed(0)} fps  ${((e_ - HZ.t) / k).toFixed(1)} ms\njs ${(HZ.js / k).toFixed(1)} (draw ${(HZ.dr / k).toFixed(1)})  gpu wait ${(HZ.w / max(1, HZ.q)).toFixed(1)}\nscale ${dynK} x ${renderer.getPixelRatio().toFixed(2)}  ${innerWidth}x${innerHeight}@${devicePixelRatio}  ao ${lite.ao} mist ${lite.mist}\ncalls ${renderer.info.render.drawCalls}  low ${LOW ? 1 : 0}${BIGT ? ' big' : ''}`; if (Q.has('shot')) document.title = 'ready ' + HZ.el.textContent.replace(/\n/g, ' | '); HZ.n = HZ.js = HZ.dr = HZ.q = HZ.w = 0; HZ.t = e_; } }
      if (window.__pf) (window.__pf.cpu ||= []).push(performance.now() - c0_); if (Q.has('gpu')) { const q0 = performance.now(); renderer.resolveTimestampsAsync('render').then(() => (window.__gpu ||= []).push([performance.now(), renderer.info.render.timestamp])); renderer.resolveTimestampsAsync('compute').then(() => (window.__gpuC ||= []).push([performance.now(), renderer.info.compute.timestamp])); renderer.backend.device.queue.onSubmittedWorkDone().then(() => (window.__done ||= []).push(performance.now() - q0)); }
      if (Q.has('auto')) { window.__fc = (window.__fc || 0) + 1; window.__scale = () => ({ dynK, ao: lite.ao, mist: lite.mist, pr: renderer.getPixelRatio() }); } // (to watch the choice being made)
      if (!Q.has('shot') && !Q.has('dpr') && !document.hidden && (entered && !cine || LOW)) { // the picture's size, chosen from how long frames take (scaler.js). On a touch screen from the title on, and in the arrival too when that runs badly
        const ad = window.__ad || (window.__ad = Object.assign(scaler(dynK, LOW), { sum: 0, n: 0, t: tm + (LOW ? 1.5 : 0) })); if (tm > ad.t) { ad.sum += min(dt, 0.1); ad.n++; }
        if (tm - ad.t > (entered ? 2.5 : 1.5)) { const ms = ad.sum / max(1, ad.n) * 1000; ad.sum = ad.n = 0; ad.t = tm; if (LOW && entered && !half) { slowN = ms > 20.5 ? slowN + 1 : 0; if (slowN > 2) { half = true; try { localStorage.setItem('ring-ark-half', Date.now()); } catch (e) {} } }
          if (!half && entered && (!cine || ms > 24) && ad.feed(ms, tm)) { if (dynK != ad.k) { dynK = ad.k; refit = true; try { localStorage.setItem(KEEP, dynK); } catch (e) {} } if (lite.ao != ad.ao || lite.mist != ad.mist) { lite.ao = ad.ao; lite.mist = ad.mist; lite.set.forEach(f => f()); } } } }
      if (Q.has('dbg')) { window.__cam = cam; window.__door = door; window.__pose = (a, b, c, d, up = 0) => { fly = false; th = a; z = b; yaw = c; pitch = d; hf = ground(th, z) + up; }; window.__fly = (a, b, h, c, d) => { fly = true; P(a, b, h, cam.position); fq.setFromAxisAngle(AZ, a).multiply(qa.setFromAxisAngle(AY, c)).multiply(qa.setFromAxisAngle(AX, d)); }; window.__life = life; window.__land = { capAt, capH, TRAILS, pathZ, terrain, waterLevel, riverZ, riverW, raftZ, R, ORBS }; window.__scene = scene; window.__sun = sun; window.__sh = sh; window.__dynK = dynK; }
      if (++frames == 3) document.title = 'ready';
      if (Q.has('hide') && frames < 30) { const hs = Q.get('hide').split(','); scene.traverse(o => { if (o.isMesh && o.material && o.material.name) { const k = o.material.name; if (hs.some(h => k.startsWith(h))) o.material.visible = false; } }); } // (profiling: hide materials by key)
      if (Q.has('stats') && frames == 12) { const agg = {}; scene.traverse(o => { if (!o.isMesh || !o.visible) return; const g = o.geometry, n = (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1), k = (o.material.name || o.material.type) + (o.isInstancedMesh ? '*' : ''); agg[k] = (agg[k] || 0) + n; }); window.__top = Object.entries(agg).sort((x, y) => y[1] - x[1]).slice(0, 12).map(([k, n]) => k + '=' + (n / 1e6).toFixed(2) + 'M').join(' '); console.log('TOP ' + Object.entries(agg).sort((x, y) => y[1] - x[1]).slice(0, 9).map(([k, n]) => k + '=' + (n / 1e6).toFixed(2) + 'M').join(' ')); }
      if (Q.has('stats')) { const pf = window.__pf || (window.__pf = { t: [], calls: 0, tris: 0 }); pf.t.push(performance.now()); if (pf.t.length > 240) pf.t.shift(); pf.calls = renderer.info.render.drawCalls; pf.tris = renderer.info.render.triangles; }
      if (Q.has('stats')) { if (frames == 12) console.log('STATS calls=' + renderer.info.render.calls + ' tris=' + renderer.info.render.triangles + ' px=' + Math.round(innerWidth * innerHeight * renderer.getPixelRatio() ** 2)); renderer.info.reset(); }
    };
    if (SHSEP && !STEP && sun.shadow.needsUpdate && shadowN.shadowMap) {
      // Gate re-entry via inShadow; resize (refitAll) and dynK (refit) only run at the top of the next tick
      inShadow = true; sun.shadow.needsUpdate = false; ++gpuGen;
      const q = renderer.backend.device.queue;
      (async () => {
        try {
          if (gpuInFlight) await q.onSubmittedWorkDone();
          scene.updateMatrixWorld();
          if (sh.full || !sh.ready) {
            sh.full = false; sh.tile = 0; sh.busy = true;
            for (let t = 0; t < TN * TN; t++) {
              shadowN.updateShadow({ renderer, scene, camera: cam });
              if ((t & 3) == 3 || t == TN * TN - 1) await q.onSubmittedWorkDone();
            }
          } else {
            shadowN.updateShadow({ renderer, scene, camera: cam });
            await q.onSubmittedWorkDone();
          }
          wOver.update(renderer, tm, dt);
          const c0_ = performance.now(); pipe.render(); lookOut();
          afterRender(c0_);
          gpuInFlight = true;
          await q.onSubmittedWorkDone();
        } catch (e) {
          console.error(e);
        } finally {
          gpuInFlight = false; inShadow = false;
        }
      })();
    } else {
      wOver.update(renderer, tm, dt);
      const c0_ = performance.now(); pipe.render(); lookOut();
      afterRender(c0_);
      if (SHSEP && !STEP) {
        gpuInFlight = true;
        const g_ = ++gpuGen;
        renderer.backend.device.queue.onSubmittedWorkDone().then(() => { if (gpuGen === g_) gpuInFlight = false; });
      }
    }
  });
}
main().catch(e => { console.error(e, e.stack); intro.classList.add('err'); prog.textContent = tr('出错了：', 'Something went wrong: ') + e.message; });
