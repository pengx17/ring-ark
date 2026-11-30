import * as T from 'three';
import { R, HW, W, Z_SUN, PI, TAU, sin, cos, abs, max, min, exp, sm, lerp, noise, fbm, rng, U, patch } from './common.js';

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
  const r = rng(3), D = 5400;

  // Crisp deep-space starfield (visible right through the crystal-clear transparent glass walls!)
  const n = 8500, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), v = new T.Vector3();
  for (let i = 0; i < n; i++) {
    v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1);
    if (v.lengthSq() > 1 || v.lengthSq() < 0.01) { i--; continue; }
    v.normalize();
    const band = exp(-((v.dot(GN) / 0.24) ** 2));
    if (r() > 0.35 + 0.65 * band) { i--; continue; }
    v.multiplyScalar(D); pos.set([v.x, v.y, v.z], i * 3);
    const m = Math.pow(r(), 8.5), tc = r(), b = 0.32 + 3.8 * m;
    col.set([b * lerp(1, 0.76, tc), b * lerp(0.88, 0.92, tc), b * lerp(0.74, 1.0, tc)], i * 3);
    size[i] = 0.9 + 2.3 * m;
  }
  const sg = new T.BufferGeometry();
  sg.setAttribute('position', new T.BufferAttribute(pos, 3));
  sg.setAttribute('col', new T.BufferAttribute(col, 3));
  sg.setAttribute('size', new T.BufferAttribute(size, 1));
  const starMat = new T.ShaderMaterial({
    uniforms: { uB: { value: 1.2 }, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute float size; attribute vec3 col; uniform float uPx; varying vec3 vC; void main(){ vC = col; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = size * uPx; }',
    fragmentShader: 'uniform float uB; varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .05, d); gl_FragColor = vec4(vC * uB * a * a, 1.); }',
  });
  const stars = new T.Points(sg, starMat); stars.frustumCulled = false; stars.renderOrder = -9; sky.add(stars);

  // Subtle dark Milky Way band
  const mw = canvasTex(1024, 512, (x, y, z, o) => {
    const b = x * GN.x + y * GN.y + z * GN.z, d = exp(-((b / 0.18) ** 2));
    const f = fbm(x * 3, y * 3, z * 3, 5), dust = sm(-0.04, 0.28, fbm(x * 6 + 5, y * 6, z * 6, 4));
    const a = max(0, d * (0.45 + 0.95 * f)) * (1 - 0.78 * dust * d);
    o[0] = min(1, a * 0.22 + 0.002); o[1] = min(1, a * 0.25 + 0.003); o[2] = min(1, a * 0.30 + 0.005);
  });
  const dome = new T.Mesh(new T.SphereGeometry(D * 1.35, 48, 24), new T.MeshBasicMaterial({ map: mw, side: T.BackSide, fog: false, depthWrite: false, color: new T.Color(0.20, 0.24, 0.28) }));
  dome.renderOrder = -10; sky.add(dome);

  // Warm radial glow sprite texture
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  {
    const sx = sc.getContext('2d'), gr = sx.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,254,242,1)'); gr.addColorStop(0.10, 'rgba(255,232,178,1)');
    gr.addColorStop(0.26, 'rgba(255,190,110,.36)'); gr.addColorStop(0.58, 'rgba(210,130,65,.06)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    sx.fillStyle = gr; sx.fillRect(0, 0, 256, 256);
  }
  const sunTex = new T.CanvasTexture(sc);
  const outerSunDir = new T.Vector3(0.45, 0.34, 0.82).normalize();
  const outerSun = new T.Sprite(new T.SpriteMaterial({ map: sunTex, color: new T.Color(12, 10, 7), blending: T.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  outerSun.position.copy(outerSunDir).multiplyScalar(D * 0.92); outerSun.scale.setScalar(1050); sky.add(outerSun);

  // =========================================================================
  // COLOSSAL PALE-GOLD & CELADON RINGED GAS GIANT (Hero backdrop in BOTH v2_b_ext & v2_b_int!)
  // Placed along -Z so:
  //  - From exterior (+Z 3/4 view): looms monumentally right behind the transparent bronze-glass ring-wheel!
  //  - From interior looking downriver/across the dam: gleams right through the left (-Z) crystal geodesic glass wall!
  // =========================================================================
  const pt = canvasTex(1024, 512, (x, y, z, o, lat) => {
    const wv = fbm(x * 2.4, y * 2.4, z * 2.4, 4), b = noise(0.5, lat * 6.0 + wv * 0.8, 3.1) * 0.5 + 0.5, st = fbm(x * 8, y * 26, z * 8, 3);
    const q = sm(0.18, 0.84, b + st * 0.2);
    // Warm Saturn-ivory & subtle celadon bands (matching v2_b_ext.jpg & v2_b_int.jpg!)
    o[0] = lerp(0.42, 0.90, q); o[1] = lerp(0.54, 0.88, q); o[2] = lerp(0.46, 0.72, q);
  });
  const PR = 2150, pdir = new T.Vector3(-0.08, -0.02, -0.996).normalize();
  // Custom self-lit planet shader so it always shows dramatic crescent/gibbous sunlit bands from both inside and outside!
  const planetMat = new T.ShaderMaterial({
    uniforms: { tMap: { value: pt }, uLight: { value: new T.Vector3(0.55, 0.42, 0.72).normalize() } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN; void main(){ vUv = uv; vN = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform sampler2D tMap; uniform vec3 uLight; varying vec2 vUv; varying vec3 vN;
      void main(){
        vec3 col = texture2D(tMap, vUv).rgb;
        float ndl = smoothstep(-.18, .65, dot(normalize(vN), uLight));
        vec3 lit = col * (.05 + .95 * ndl) * vec3(1.04, 1.01, .94);
        gl_FragColor = vec4(lit, 1.);
      }`,
  });
  const planet = new T.Mesh(new T.SphereGeometry(PR, 64, 40), planetMat);
  planet.position.copy(pdir).multiplyScalar(D * 0.92);
  planet.rotation.set(0.28, 0.25, -0.22);
  sky.add(planet);

  // Subtle luminous atmospheric rim around the gas giant
  const atmo = new T.Mesh(new T.SphereGeometry(PR * 1.04, 56, 36), new T.ShaderMaterial({
    uniforms: { uLight: { value: new T.Vector3(0.55, 0.42, 0.72).normalize() } },
    side: T.BackSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN, vV; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: 'uniform vec3 uLight; varying vec3 vN, vV; void main(){ float d = abs(dot(normalize(vN + vec3(1e-4)), normalize(vV + vec3(1e-4)))); float f = pow(max(smoothstep(.0, .40, d), 1e-4), 1.5); float l = smoothstep(-.2, .6, dot(normalize(vN + vec3(1e-4)), uLight)); gl_FragColor = vec4(vec3(.52, .76, .66) * f * l * .75, 1.); }',
  }));
  atmo.position.copy(planet.position); sky.add(atmo);

  // Sweeping luminous planetary rings
  const rc = document.createElement('canvas'); rc.width = 512; rc.height = 4;
  {
    const x = rc.getContext('2d'), im = x.createImageData(512, 4);
    for (let i = 0; i < 512; i++) {
      const a = max(0, noise(i * 0.055, 1.5, 0) * 0.55 + noise(i * 0.24, 3, 0) * 0.45 + 0.48) * sm(0, 26, i) * sm(512, 470, i) * (i > 295 && i < 326 ? 0.08 : 1);
      for (let j = 0; j < 4; j++) { const k = (j * 512 + i) * 4; im.data[k] = 214; im.data[k + 1] = 200; im.data[k + 2] = 172; im.data[k + 3] = min(255, a * 215); }
    }
    x.putImageData(im, 0, 0);
  }
  const rg = new T.RingGeometry(PR * 1.34, PR * 2.15, 128, 1), ruv = rg.attributes.uv, rp = rg.attributes.position;
  for (let i = 0; i < ruv.count; i++) ruv.setXY(i, (Math.hypot(rp.getX(i), rp.getY(i)) - PR * 1.34) / (PR * 0.81), 0.5);
  const rt = new T.CanvasTexture(rc); rt.colorSpace = T.SRGBColorSpace;
  const ring = new T.Mesh(rg, new T.MeshBasicMaterial({ map: rt, transparent: true, opacity: 0.84, side: T.DoubleSide, fog: false, depthWrite: false }));
  ring.position.copy(planet.position); ring.rotation.set(1.38, 0.14, 0.24); sky.add(ring);

  // Luminous ringed sister world gleaming right through the Reservoir's left (-Z) geodesic glass wall (exact v2_b_int.jpg framing!)
  const MR = 620, mdir = new T.Vector3(0.24, -0.60, -0.76).normalize();
  const moon = new T.Mesh(new T.SphereGeometry(MR, 48, 32), planetMat);
  moon.position.copy(mdir).multiplyScalar(D * 0.82);
  moon.rotation.set(0.35, -0.4, 0.25);
  sky.add(moon);
  const mrg = new T.RingGeometry(MR * 1.32, MR * 2.10, 96, 1), mruv = mrg.attributes.uv, mrp = mrg.attributes.position;
  for (let i = 0; i < mruv.count; i++) mruv.setXY(i, (Math.hypot(mrp.getX(i), mrp.getY(i)) - MR * 1.32) / (MR * 0.78), 0.5);
  const mring = new T.Mesh(mrg, new T.MeshBasicMaterial({ map: rt, transparent: true, opacity: 0.78, side: T.DoubleSide, fog: false, depthWrite: false }));
  mring.position.copy(moon.position); mring.rotation.set(1.18, -0.45, 0.42); sky.add(mring);

  // =========================================================================
  // ORNATE BRONZE ARMILLARY SPHERE ARTIFICIAL SUN (青铜浑天仪人工太阳 — v2_b_ext.jpg hero center!)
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
        vec3 hot = mix(vec3(.55, .78, .82), vec3(1.0, .96, .82), uSunPower);
        vec3 rim = mix(vec3(.22, .48, .56), vec3(1.0, .74, .34), uSunPower);
        vec3 c = mix(rim, hot, pow(f, .62)) * mix(1.2, 4.2, uSunPower);
        gl_FragColor = vec4(c, 1.);
      }`,
  });
  const coreOrb = new T.Mesh(new T.SphereGeometry(16.5, 36, 24), coreMat);
  coreGroup.add(coreOrb);

  const corona = new T.Sprite(new T.SpriteMaterial({
    map: sunTex, color: new T.Color(1.5, 1.32, 0.95), blending: T.AdditiveBlending, depthWrite: false, transparent: true, opacity: 1, fog: false
  }));
  corona.scale.setScalar(76);
  coreGroup.add(corona);

  // 4 Monumental Brushed-Gold & Antique-Bronze Armillary Rings (matching v2_b_ext.jpg iconic proportions!)
  const goldMat = new T.MeshStandardMaterial({ color: 0xd4ac62, emissive: 0x4c3414, emissiveIntensity: 0.45, metalness: 0.84, roughness: 0.28 });
  const brzMat = new T.MeshStandardMaterial({ color: 0x7c5e3a, emissive: 0x261a0a, emissiveIntensity: 0.35, metalness: 0.78, roughness: 0.38 });
  const armOuter = new T.Mesh(new T.TorusGeometry(52.0, 2.2, 10, 64), brzMat);
  const arm1 = new T.Mesh(new T.TorusGeometry(43.0, 1.65, 10, 64), goldMat);
  const arm2 = new T.Mesh(new T.TorusGeometry(35.0, 1.45, 10, 64), goldMat);
  const arm3 = new T.Mesh(new T.TorusGeometry(28.0, 1.2, 10, 64), brzMat);
  arm1.rotation.set(0.55, 0.3, 0);
  arm2.rotation.set(-0.65, 0.85, 0.25);
  arm3.rotation.set(1.15, -0.4, 0.6);
  for (let i = 0; i < 4; i++) {
    const a = i * PI / 2;
    const nd = new T.Mesh(new T.SphereGeometry(3.4, 12, 10), goldMat);
    nd.position.set(cos(a) * 52, sin(a) * 52, 0);
    armOuter.add(nd);
  }
  coreGroup.add(armOuter, arm1, arm2, arm3);

  // =========================================================================
  // CRYSTAL-CLEAR TRANSPARENT GEODESIC GLASS ENCLOSURE (End-Caps + Glazed Drum Rim!)
  // Transparent from BOTH sides so:
  //  - Outside in deep space: you look RIGHT THROUGH the glass drum into the glowing 360° shan-shui world!
  //  - Inside the ring: you look RIGHT THROUGH the left/right crystal geodesic glass walls at starry space & the giant ringed planet!
  // =========================================================================
  const glassDomeMat = new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSunPower: U.uSunPower },
    side: T.DoubleSide, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vP; varying vec3 vWp, vWn;
      void main(){ vP = position.xy; vec4 wp = modelMatrix * vec4(position, 1.); vWp = wp.xyz;
        vWn = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uTime, uSunPower;
      varying vec2 vP; varying vec3 vWp, vWn;
      void main(){
        float r = length(vP);
        float ang = atan(vP.y, vP.x);
        // Clean, delicate antique-bronze concentric + radial + diamond geodesic lattice (matching v2_b_ext.jpg & v2_b_int.jpg!)
        vec2 gp = vP / 34.0;
        float g1 = abs(fract(gp.x + .5) - .5);
        float g2 = abs(fract(gp.x * .5 + gp.y * .866025 + .5) - .5);
        float g3 = abs(fract(gp.x * .5 - gp.y * .866025 + .5) - .5);
        float tri = 1. - smoothstep(.005, .012, min(g1, min(g2, g3)));
        float ring = 1. - smoothstep(.18, .40, abs(mod(r, 42.0) - 21.0));
        float secU = fract((ang + 3.14159265) / (6.2831853 / 15.0));
        float rad = 1. - smoothstep(.004, .010, min(secU, 1. - secU) * (r / 110.0));
        // Keep central sightline crystal-clear (like v2_b_ext.jpg where geodesic glass frames the perimeter and stays open around the Armillary Sun!)
        float rimWeight = smoothstep(95., 185., r);
        float strut = clamp(tri * (.18 + .72 * rimWeight) + ring * (.35 + .55 * rimWeight) + rad * (.45 + .50 * rimWeight), 0., 1.);

        // Crystal-clear glass Fresnel sheen (nearly invisible head-on, soft celadon-glass edge glint!)
        vec3 V = normalize(cameraPosition - vWp + vec3(1e-4));
        float fres = pow(max(1. - abs(dot(normalize(vWn + vec3(1e-4)), V)), 1e-4), 3.2);
        vec3 glassTint = mix(vec3(.20, .38, .42), vec3(.45, .66, .68), uSunPower);
        vec3 frameCol = mix(vec3(.14, .11, .08), vec3(.34, .27, .17), uSunPower);
        vec3 col = mix(glassTint * (0.35 + 0.85 * fres), frameCol, strut);
        float alpha = clamp(.02 + .18 * fres + strut * .72, 0., .88);
        gl_FragColor = vec4(col, alpha);
      }`,
  });

  // Front (+HW) and Rear (-HW) circular crystal-clear geodesic glass end-caps!
  const capNeg = new T.Mesh(new T.RingGeometry(16, R + 3, 96, 1), glassDomeMat);
  capNeg.position.z = -HW - 0.5;
  capNeg.renderOrder = 5;
  scene.add(capNeg);

  const capPos = new T.Mesh(new T.RingGeometry(24, R + 3, 96, 1), glassDomeMat);
  capPos.position.z = HW + 0.5;
  capPos.renderOrder = 5;
  scene.add(capPos);

  // Outer Cylindrical Transparent Crystal Glass Barrel Skin (with fine bronze geodesic mesh for 3/4 space views!)
  const barrelMat = new T.ShaderMaterial({
    uniforms: { uSunPower: U.uSunPower },
    side: T.FrontSide, transparent: true, depthWrite: false,
    vertexShader: `varying vec2 vUv; varying vec3 vWp, vWn;
      void main(){ vUv = uv; vec4 wp = modelMatrix * vec4(position, 1.); vWp = wp.xyz;
        vWn = normalize(mat3(modelMatrix) * normal); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `
      uniform float uSunPower;
      varying vec2 vUv; varying vec3 vWp, vWn;
      void main(){
        vec2 gp = vec2(vUv.x * 36.0, vUv.y * 5.0);
        float g1 = abs(fract(gp.x + .5) - .5);
        float g2 = abs(fract(gp.y + .5) - .5);
        float g3 = abs(fract(gp.x + gp.y + .5) - .5);
        float grid = 1. - smoothstep(.018, .042, min(g1, min(g2, g3)));
        vec3 V = normalize(cameraPosition - vWp + vec3(1e-4));
        float fres = pow(max(1. - abs(dot(normalize(vWn + vec3(1e-4)), V)), 1e-4), 2.6);
        vec3 col = mix(vec3(.38, .66, .70) * (.5 + .9 * fres), vec3(.52, .42, .28), grid);
        float alpha = clamp(.05 + .28 * fres + grid * .68, 0., .88);
        gl_FragColor = vec4(col, alpha);
      }`,
  });
  const barrelGeo = new T.CylinderGeometry(R + 5.5, R + 5.5, W + 2, 96, 1, true);
  barrelGeo.rotateX(PI / 2);
  const glassBarrel = new T.Mesh(barrelGeo, barrelMat);
  glassBarrel.renderOrder = 6;
  scene.add(glassBarrel);

  return {
    sky,
    sun: outerSun,
    starMat,
    coreGroup,
    glassMeshes: [capNeg, capPos, glassBarrel],
    updateCore(tm, power, camPos) {
      arm1.rotation.z = tm * 0.16;
      arm2.rotation.y = -tm * 0.12;
      arm3.rotation.x = tm * 0.09;
      const dist = camPos ? camPos.distanceTo(coreGroup.position) : 200;
      const prox = sm(42, 110, dist);
      corona.material.opacity = prox;
      corona.material.color.setRGB(lerp(0.35, 1.55, power), lerp(0.62, 1.34, power), lerp(0.75, 0.92, power));
      const sc_ = lerp(46, 68, power);
      corona.scale.set(sc_, sc_, 1);
    },
  };
}
