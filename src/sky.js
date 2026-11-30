import * as T from 'three';
import { R, HW, Z_SUN, PI, TAU, sin, cos, abs, max, min, exp, sm, lerp, noise, fbm, rng, U, patch } from './common.js';

function canvasTex(w, h, fn) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d'), im = x.createImageData(w, h), o = [0, 0, 0];
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const lon = i / w * TAU, lat = (0.5 - j / h) * PI, cl = cos(lat);
    fn(cos(lon) * cl, sin(lat), sin(lon) * cl, o, lat);
    const k = (j * w + i) * 4; im.data[k] = o[0] * 255; im.data[k + 1] = o[1] * 255; im.data[k + 2] = o[2] * 255; im.data[k + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.wrapS = T.RepeatWrapping;
  return t;
}

const GN = new T.Vector3(0.42, 0.78, 0.45).normalize();

export function buildSky(scene) {
  const sky = new T.Group(); scene.add(sky);
  const r = rng(3), D = 5600;

  // Crisp realistic deep-space starfield
  const n = 7500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), v = new T.Vector3();
  for (let i = 0; i < n; i++) {
    v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
    if (v.lengthSq() > 1 || v.lengthSq() < 0.01) { i--; continue; }
    v.normalize();
    const band = exp(-((v.dot(GN) / 0.24) ** 2));
    if (r() > 0.35 + 0.65 * band) { i--; continue; }
    v.multiplyScalar(D); pos.set([v.x, v.y, v.z], i * 3);
    const m = Math.pow(r(), 9), tc = r(), b = 0.22 + 3.4 * m;
    col.set([b * lerp(1, 0.72, tc), b * lerp(0.86, 0.90, tc), b * lerp(0.72, 1.0, tc)], i * 3);
    size[i] = 0.8 + 2.2 * m;
  }
  const sg = new T.BufferGeometry();
  sg.setAttribute('position', new T.BufferAttribute(pos, 3));
  sg.setAttribute('col', new T.BufferAttribute(col, 3));
  sg.setAttribute('size', new T.BufferAttribute(size, 1));
  const starMat = new T.ShaderMaterial({
    uniforms: { uB: { value: 1 }, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute float size; attribute vec3 col; uniform float uPx; varying vec3 vC; void main(){ vC = col; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = size * uPx; }',
    fragmentShader: 'uniform float uB; varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .06, d); gl_FragColor = vec4(vC * uB * a * a, 1.); }',
  });
  const stars = new T.Points(sg, starMat); stars.frustumCulled = false; stars.renderOrder = -9; sky.add(stars);

  // Subtle dark Milky Way band (realistic dark deep space!)
  const mw = canvasTex(1024, 512, (x, y, z, o) => {
    const b = x * GN.x + y * GN.y + z * GN.z, d = exp(-((b / 0.18) ** 2));
    const f = fbm(x * 3, y * 3, z * 3, 5), dust = sm(-0.04, 0.28, fbm(x * 6 + 5, y * 6, z * 6, 4));
    const a = max(0, d * (0.45 + 0.95 * f)) * (1 - 0.78 * dust * d);
    o[0] = min(1, a * 0.22 + 0.002); o[1] = min(1, a * 0.25 + 0.003); o[2] = min(1, a * 0.30 + 0.005);
  });
  const dome = new T.Mesh(new T.SphereGeometry(D * 1.35, 48, 24), new T.MeshBasicMaterial({ map: mw, side: T.BackSide, fog: false, depthWrite: false, color: new T.Color(0.22, 0.26, 0.30) }));
  dome.renderOrder = -10; sky.add(dome);

  // Distant outer-space sun (illuminating the Stranger's dark cloaked silhouette from outside!)
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  {
    const sx = sc.getContext('2d'), gr = sx.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,255,248,1)'); gr.addColorStop(0.08, 'rgba(255,235,195,1)');
    gr.addColorStop(0.22, 'rgba(255,180,105,.38)'); gr.addColorStop(0.55, 'rgba(210,110,55,.07)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    sx.fillStyle = gr; sx.fillRect(0, 0, 256, 256);
  }
  const sunTex = new T.CanvasTexture(sc);
  const outerSunDir = new T.Vector3(-0.36, 0.28, -0.89).normalize();
  const outerSun = new T.Sprite(new T.SpriteMaterial({ map: sunTex, color: new T.Color(16, 12, 8), blending: T.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  outerSun.position.copy(outerSunDir).multiplyScalar(D * 0.92); outerSun.scale.setScalar(1350); sky.add(outerSun);

  // Iconic Outer Wilds-inspired ringed gas giant (visible from outer space during Act 1 & Viewpoint 5!)
  const pt = canvasTex(1024, 512, (x, y, z, o, lat) => {
    const wv = fbm(x * 2.5, y * 2.5, z * 2.5, 4), b = noise(0.5, lat * 5.2 + wv * 0.85, 3.1) * 0.5 + 0.5, st = fbm(x * 8, y * 24, z * 8, 3);
    const q = sm(0.22, 0.82, b + st * 0.22);
    // Deep emerald-teal & cream banded gas giant (homage to Giant's Deep / ringed homeworld of the Owlks!)
    o[0] = lerp(0.14, 0.68, q); o[1] = lerp(0.32, 0.72, q); o[2] = lerp(0.36, 0.64, q * 0.9);
  });
  const PR = 1950, pdir = new T.Vector3(0.48, 0.26, -0.84).normalize();
  const planet = new T.Mesh(new T.SphereGeometry(PR, 56, 36), patch(new T.MeshStandardMaterial({ map: pt, roughness: 1, fog: false }), { key: 'planet', light: 'reflectedLight.indirectDiffuse *= .04;' }));
  planet.position.copy(pdir).multiplyScalar(D * 0.95); planet.rotation.set(0.35, 0.2, 0.25); sky.add(planet);

  const atmo = new T.Mesh(new T.SphereGeometry(PR * 1.045, 56, 36), new T.ShaderMaterial({
    uniforms: { uSun: { value: outerSunDir } }, side: T.BackSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN, vV; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: 'uniform vec3 uSun; varying vec3 vN, vV; void main(){ float d = abs(dot(normalize(vN + vec3(1e-4)), normalize(vV + vec3(1e-4)))); float f = pow(max(smoothstep(.0, .42, d), 1e-4), 1.4); float l = smoothstep(-.2, .55, dot(normalize(vN + vec3(1e-4)), uSun)); gl_FragColor = vec4(vec3(.24, .68, .66) * f * l * .75, 1.); }',
  }));
  atmo.position.copy(planet.position); sky.add(atmo);

  const rc = document.createElement('canvas'); rc.width = 512; rc.height = 4;
  {
    const x = rc.getContext('2d'), im = x.createImageData(512, 4);
    for (let i = 0; i < 512; i++) {
      const a = max(0, noise(i * 0.05, 1.5, 0) * 0.6 + noise(i * 0.22, 3, 0) * 0.4 + 0.45) * sm(0, 28, i) * sm(512, 470, i) * (i > 290 && i < 322 ? 0.1 : 1);
      for (let j = 0; j < 4; j++) { const k = (j * 512 + i) * 4; im.data[k] = 155; im.data[k + 1] = 172; im.data[k + 2] = 158; im.data[k + 3] = min(255, a * 185); }
    }
    x.putImageData(im, 0, 0);
  }
  const rg = new T.RingGeometry(PR * 1.38, PR * 2.15, 128, 1), ruv = rg.attributes.uv, rp = rg.attributes.position;
  for (let i = 0; i < ruv.count; i++) ruv.setXY(i, (Math.hypot(rp.getX(i), rp.getY(i)) - PR * 1.38) / (PR * 0.77), 0.5);
  const rt = new T.CanvasTexture(rc); rt.colorSpace = T.SRGBColorSpace;
  const ring = new T.Mesh(rg, patch(new T.MeshStandardMaterial({ map: rt, transparent: true, side: T.DoubleSide, fog: false, depthWrite: false, roughness: 1 }), { key: 'planet', light: 'reflectedLight.indirectDiffuse *= .04;' }));
  ring.position.copy(planet.position); ring.rotation.set(1.22, 0.32, 0.1); sky.add(ring);

  // Two smaller neighboring celestial bodies
  const moon = new T.Mesh(new T.SphereGeometry(290, 36, 24), patch(new T.MeshStandardMaterial({
    map: canvasTex(512, 256, (x, y, z, o) => {
      const v = 0.36 + 0.2 * fbm(x * 3, y * 3, z * 3, 5);
      o[0] = v * 0.9; o[1] = v * 0.88; o[2] = v * 0.82;
    }), roughness: 1, fog: false
  }), { key: 'planet', light: 'reflectedLight.indirectDiffuse *= .04;' }));
  moon.position.copy(new T.Vector3(-0.55, -0.35, -0.75).normalize()).multiplyScalar(D * 0.9);
  sky.add(moon);

  // =========================================================================
  // CENTRAL ARTIFICIAL SUN & CONTAINMENT GIMBAL (Heart of The Stranger!)
  // =========================================================================
  const coreGroup = new T.Group();
  coreGroup.position.set(0, 0, Z_SUN);
  scene.add(coreGroup);

  const coreMat = new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSunPower: U.uSunPower },
    vertexShader: 'varying vec3 vN, vV; void main(){ vN = normalize(normalMatrix * normal); vec4 mv = modelViewMatrix * vec4(position, 1.); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: `uniform float uTime, uSunPower; varying vec3 vN, vV;
      void main(){
        float f = max(1e-4, dot(normalize(vN + vec3(1e-4)), normalize(vV + vec3(1e-4))));
        vec3 hot = mix(vec3(.25, .85, .72), vec3(1.0, .96, .84), uSunPower);
        vec3 rim = mix(vec3(.08, .55, .48), vec3(1.0, .72, .38), uSunPower);
        vec3 c = mix(rim, hot, pow(f, .65)) * mix(1.3, 4.2, uSunPower);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const coreOrb = new T.Mesh(new T.SphereGeometry(10.5, 36, 24), coreMat);
  coreGroup.add(coreOrb);

  // Crisp luminous corona sprite around the artificial sun (fades smoothly on close fly-by so gimbal rings stay sharp!)
  const corona = new T.Sprite(new T.SpriteMaterial({
    map: sunTex, color: new T.Color(1.4, 1.3, 1.0), blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 1, fog: false
  }));
  corona.scale.setScalar(56);
  coreGroup.add(corona);

  // Concentric rotating dark-bronze mechanical gimbal rings & containment fins around the sun
  const gimMat = new T.MeshStandardMaterial({ color: 0x3b352c, metalness: 0.72, roughness: 0.42 });
  const gim1 = new T.Mesh(new T.TorusGeometry(16.5, 0.85, 8, 48), gimMat);
  const gim2 = new T.Mesh(new T.TorusGeometry(20.5, 0.65, 8, 48), gimMat);
  const gim3 = new T.Mesh(new T.TorusGeometry(24.0, 0.55, 8, 48), gimMat);
  gim1.rotation.set(0.4, 0.2, 0); gim2.rotation.set(1.1, -0.5, 0.3); gim3.rotation.set(-0.6, 0.8, 0);
  coreGroup.add(gim1, gim2, gim3);

  // =========================================================================
  // TWO SEALED CIRCULAR GEODESIC HOLOGRAPHIC SKY-SCREEN END-CAPS!
  // Single-sided inward-facing holographic screens (outside face is dark armored bronze hull!)
  // =========================================================================
  const screenMat = new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSunPower: U.uSunPower },
    side: T.FrontSide, transparent: false,
    vertexShader: 'varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform float uTime, uSunPower;
      varying vec2 vP;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        float r = length(vP);
        float ang = atan(vP.y, vP.x);
        // 1. Deep nocturnal starry holographic canvas with fine crisp pinpoint stars
        vec2 sc = vP * .32;
        vec2 ci = floor(sc), cf = fract(sc) - .5;
        float h = hash(ci);
        float star = smoothstep(.095, .012, length(cf - (vec2(h, fract(h * 17.3)) - .5) * .68)) * step(.82, h) * (.55 + .45 * sin(uTime * 1.1 + h * 40.));
        vec3 base = mix(vec3(.018, .036, .044), vec3(.042, .068, .076), uSunPower);
        base += vec3(.78, .90, .92) * star * .9;

        // 2. Iconic Echoes of the Eye emerald-green solar-collector sectors (soft atmospheric glow!)
        float sec = floor((ang + 3.14159265) / (6.2831853 / 8.0));
        float secU = fract((ang + 3.14159265) / (6.2831853 / 8.0));
        float isGreenSec = step(.5, fract(sec * .5 + .25)) * smoothstep(26., 64., r) * (1. - smoothstep(182., 212., r));
        float panelBand = smoothstep(.05, .16, secU) * (1. - smoothstep(.84, .95, secU));
        float emPulse = .86 + .14 * sin(uTime * .45 + sec * 1.3);
        vec3 emerald = vec3(.06, .34, .22) * emPulse * mix(.32, .85, uSunPower);
        base = mix(base, base + emerald, isGreenSec * panelBand * .72);

        // 3. Sleek dark-bronze triangular geodesic lattice grid (just like ign_cinder_1.jpg & ign_res_0.jpg!)
        vec2 gp = vP / 26.0;
        float g1 = abs(fract(gp.x + .5) - .5);
        float g2 = abs(fract(gp.x * .5 + gp.y * .866025 + .5) - .5);
        float g3 = abs(fract(gp.x * .5 - gp.y * .866025 + .5) - .5);
        float triEdge = 1. - smoothstep(.010, .022, min(g1, min(g2, g3)));
        float ringEdge = 1. - smoothstep(.24, .52, abs(mod(r, 34.0) - 17.0));
        float radEdge = 1. - smoothstep(.008, .018, min(secU, 1. - secU) * (r / 95.0));
        float frameMask = clamp(triEdge * .62 + ringEdge * .78 + radEdge, 0., 1.);
        vec3 frameCol = mix(vec3(.04, .06, .06), vec3(.13, .14, .12), uSunPower);
        vec3 col = mix(base, frameCol, frameMask);

        // Subtle warm-teal glow radiating near central axial portal
        col += vec3(.32, .48, .42) * exp(-max(0., r - 18.) * .035) * (.28 + .42 * uSunPower);
        gl_FragColor = vec4(col, 1.);
      }`,
  });

  // -Z end-cap faces +Z (inward); +Z end-cap rotated PI around Y so FrontSide faces -Z (inward)!
  const capNeg = new T.Mesh(new T.RingGeometry(8, R + 2, 96, 1), screenMat);
  capNeg.position.z = -HW - 0.5;
  scene.add(capNeg);

  const capPos = new T.Mesh(new T.RingGeometry(18, R + 2, 96, 1), screenMat);
  capPos.position.z = HW + 0.5;
  capPos.rotation.y = PI;
  scene.add(capPos);

  // Dark armored exterior end-caps (facing OUTWARD into deep space so The Stranger looks like a sleek ominous alien megastructure!)
  const extCapMat = new T.ShaderMaterial({
    uniforms: { uSun: { value: outerSunDir }, uTime: U.uTime },
    side: T.FrontSide,
    vertexShader: 'varying vec2 vP; varying vec3 vN; void main(){ vP = position.xy; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `
      uniform vec3 uSun; uniform float uTime;
      varying vec2 vP; varying vec3 vN;
      void main(){
        float r = length(vP);
        float ang = atan(vP.y, vP.x);
        float secU = fract((ang + 3.14159265) / (6.2831853 / 12.0));
        // Dark ribbed bronze-charcoal alien armor plating
        float ring = 1. - smoothstep(.35, .75, abs(mod(r, 24.0) - 12.0));
        float seam = 1. - smoothstep(.008, .02, min(secU, 1. - secU) * (r / 80.0));
        float lit = .16 + .84 * max(0., dot(normalize(vN), uSun));
        vec3 armor = mix(vec3(.07, .08, .075), vec3(.14, .14, .12), ring * .6 + seam * .5) * lit;
        // Subtle recessed emerald cloaking conduit rings & warm-teal axial hangar glow
        float conduit = smoothstep(.96, .995, cos(r * .11)) * smoothstep(32., 70., r) * (1. - smoothstep(195., 225., r));
        armor += vec3(.08, .48, .36) * conduit * (.35 + .15 * sin(uTime * .8));
        armor += vec3(.18, .72, .58) * exp(-max(0., r - 18.) * .08) * .65;
        gl_FragColor = vec4(armor, 1.);
      }`,
  });
  const extPos = new T.Mesh(new T.RingGeometry(18, R + 5, 96, 1), extCapMat);
  extPos.position.z = HW + 1.8;
  scene.add(extPos);
  const extNeg = new T.Mesh(new T.RingGeometry(8, R + 5, 96, 1), extCapMat);
  extNeg.position.z = -HW - 1.8;
  extNeg.rotation.y = PI;
  scene.add(extNeg);

  return {
    sky,
    sun: outerSun,
    starMat,
    coreGroup,
    updateCore(tm, power, camPos) {
      gim1.rotation.z = tm * 0.14;
      gim2.rotation.y = -tm * 0.11;
      gim3.rotation.x = tm * 0.08;
      const dist = camPos ? camPos.distanceTo(coreGroup.position) : 200;
      const prox = sm(45, 115, dist);
      corona.material.opacity = prox;
      corona.material.color.setRGB(lerp(0.28, 1.45, power), lerp(0.65, 1.32, power), lerp(0.58, 1.0, power));
      const sc_ = lerp(42, 62, power);
      corona.scale.set(sc_, sc_, 1);
    },
  };
}
