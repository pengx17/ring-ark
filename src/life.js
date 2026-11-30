import * as T from 'three';
import { R, HW, PI, TAU, sin, cos, max, min, sm, rng, frame, patch, U, AX, Builder } from './common.js';
import { riverZ, riverW, waterLevel, TD, TP } from './terrain.js';

// Animated Eastern Wooden Sampan Boats (乌篷小舟 + 船头暖黄提灯), circling cranes, twilight fireflies & waterfall mist
export function buildLife(scene, smokes, mats) {
  const r = rng(404);

  const makeSampan = () => {
    const BR = new Builder();
    // Sleek dark-cedar curved skiff hull
    BR.box('wood', 1.85, 0.24, 4.4, 0, 0.14, 0, { c: [0.46, 0.34, 0.24], tile: 1.5 });
    for (const sx of [-0.88, 0.88]) BR.box('beam', 0.16, 0.42, 4.2, sx, 0.28, 0, { c: [0.26, 0.20, 0.15] });
    // Tapered upturned bow & stern
    BR.box('beam', 1.2, 0.34, 1.1, 0, 0.34, 2.4, { rx: -0.26, c: [0.30, 0.22, 0.16] });
    BR.box('beam', 1.2, 0.34, 1.0, 0, 0.32, -2.35, { rx: 0.24, c: [0.30, 0.22, 0.16] });
    // Arched bamboo-mat canopy (乌篷)
    BR.add('tileRoof', new T.CylinderGeometry(0.95, 0.95, 2.0, 10, 1, true, 0, PI).rotateZ(PI / 2).rotateY(PI / 2), 0, 0.56, -0.2, { c: [0.38, 0.36, 0.30] });
    // Glowing warm amber bow lantern suspended from curved pole!
    BR.box('beam', 0.08, 1.35, 0.08, 0, 0.95, 2.05, { rx: 0.18, c: [0.28, 0.20, 0.14] });
    BR.cyl('lantern', 0.16, 0.14, 0.34, 0, 1.32, 2.28, { seg: 8 });
    const g = new T.Group();
    const parts = BR.finish(g, mats, ['lantern']);
    for (const k in parts) parts[k].castShadow = false;
    scene.add(g);
    return g;
  };
  const boatDefs = [
    { t0: 0.31, sp: 0.011, moored: true, zOff: 3.4 },
    { t0: 0.72, sp: 0.015 },
    { t0: 1.55, sp: 0.014 },
    { t0: 2.78, sp: 0.017 },
    { t0: 4.96, sp: 0.008 }, // Gliding gently across the jade Reservoir!
  ];
  const boats = boatDefs.map(d => ({ ...d, mesh: makeSampan() }));

  // White-winged mountain cranes circling in the misty shan-shui canyon
  const NB = 72;
  const wing = s => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([0.16, 0, 0, -0.2, 0, 0, -0.06, 0, s * 0.65, 0.16, 0, 0, -0.06, 0, s * 0.65, 0.05, 0.02, s * 0.3], 3));
    g.computeVertexNormals(); return g;
  };
  const bm = patch(new T.MeshLambertMaterial({ color: 0xe2ece8, side: T.DoubleSide }));
  const wl = new T.InstancedMesh(wing(1), bm, NB), wr = new T.InstancedMesh(wing(-1), bm, NB);
  wl.frustumCulled = wr.frustumCulled = false; scene.add(wl, wr);
  const birds = [...Array(NB)].map((_, i) => {
    const f = i % 6;
    return { f, t0: f * 1.04 + r() * 0.14, z0: (r() - 0.5) * 34, h0: 28 + f * 6 + r() * 10, ph: r() * 9, sp: 0.025 + 0.004 * f, a: 0.5 + r() };
  });
  const m = new T.Matrix4(), rot = new T.Matrix4(), mm = new T.Matrix4();

  // Warm golden twilight fireflies
  const fl = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSunPower: U.uSunPower, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float uTime, uPx; varying float vA;
      void main(){ vec3 ph = fract(position * .731) * 6.283;
        vec3 p = position + vec3(sin(uTime * .45 + ph.x), sin(uTime * .33 + ph.y), sin(uTime * .41 + ph.z)) * 1.8;
        p = mod(p - cameraPosition + 24., 48.) - 24. + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; float d = -mv.z;
        gl_PointSize = uPx * clamp(56. / max(1., d), 1.5, 6.5);
        vA = smoothstep(24., 14., d) * smoothstep(.5, 2.2, d) * pow(max(1e-4, .5 + .5 * sin(uTime * 1.5 + ph.x * 3.)), 2.5); }`,
    fragmentShader: `uniform float uSunPower; varying float vA;
      void main(){ float d = length(gl_PointCoord - .5);
        gl_FragColor = vec4(vec3(1.0, .82, .40) * 2.6 * smoothstep(.5, 0., d) * vA * mix(1.0, .35, uSunPower), 1.); }`,
  }));
  { const a = new Float32Array(420 * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 48; fl.geometry.setAttribute('position', new T.BufferAttribute(a, 3)); }
  fl.frustumCulled = false; scene.add(fl);

  // Waterfall & Rapids Mist
  const NP = 14, n = smokes.length * NP, pos = new Float32Array(n * 3), up = new Float32Array(n * 3), ph = new Float32Array(n), kd = new Float32Array(n);
  smokes.forEach((s, i) => {
    const u = s.p.clone().set(-sin(s.t), cos(s.t), 0);
    for (let k = 0; k < NP; k++) {
      const j = i * NP + k;
      pos.set([s.p.x, s.p.y, s.p.z], j * 3);
      up.set([u.x, u.y, u.z], j * 3);
      ph[j] = k / NP + r() * 0.05 + i * 0.37;
      kd[j] = s.mist || 0.5;
    }
  });
  const sg = new T.BufferGeometry();
  sg.setAttribute('position', new T.BufferAttribute(pos, 3));
  sg.setAttribute('aUp', new T.BufferAttribute(up, 3));
  sg.setAttribute('aPh', new T.BufferAttribute(ph, 1));
  sg.setAttribute('aK', new T.BufferAttribute(kd, 1));
  const sc = document.createElement('canvas'); sc.width = sc.height = 64;
  { const x = sc.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(225,246,242,.52)'); g.addColorStop(0.5, 'rgba(190,224,220,.20)'); g.addColorStop(1, 'rgba(170,210,208,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const smoke = new T.Points(sg, new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSunPower: U.uSunPower, uPx: { value: 1 }, uH: { value: 900 }, tMap: { value: new T.CanvasTexture(sc) } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aUp; attribute float aPh, aK; uniform float uTime, uPx, uH; varying float vA;
      void main(){ float a = fract(uTime * .15 + aPh); vec3 side = normalize(cross(aUp, vec3(0., 0., 1.)));
        vec3 p = position + aUp * (a * 5.8) + side * (sin(a * 8. + aPh * 40.) * 1.4) + vec3(0., 0., 1.) * (a * 3.8);
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * uH * (.6 + 2.5 * a) * (1. + 1.8 * aK) / max(1., -mv.z);
        vA = smoothstep(0., .1, a) * (1. - a) * (1. - a); }`,
    fragmentShader: `uniform sampler2D tMap; uniform float uSunPower; varying float vA;
      void main(){ vec3 c = mix(vec3(.14, .28, .30), vec3(.78, .92, .90), uSunPower);
        gl_FragColor = vec4(c, texture2D(tMap, gl_PointCoord).a * vA * .65); }`,
  }));
  smoke.frustumCulled = false; smoke.renderOrder = 4; scene.add(smoke);

  const rfMat = new T.Matrix4(), rfPos = new T.Vector3(), rfQ = new T.Quaternion(), rfSc = new T.Vector3(1, 1, 1);

  return {
    noAO: [fl, smoke],
    resize(px, h) { fl.material.uniforms.uPx.value = px; smoke.material.uniforms.uPx.value = px; smoke.material.uniforms.uH.value = h * px * 0.9; },
    update(tm, sunPower) {
      for (let i = 0; i < NB; i++) {
        const b = birds[i], t = b.t0 + tm * b.sp + 0.03 * sin(tm * 0.21 + b.ph);
        const z = b.z0 + 9 * sin(tm * 0.13 + b.ph), h = b.h0 + 4 * sin(tm * 0.17 + b.ph * 2);
        frame(t, z, h, 0.3 * cos(tm * 0.13 + b.ph), 1.45 * (0.3 + 0.7 * sunPower), m);
        const fa = sin(tm * (6.5 + b.a) + b.ph) * 0.6 + 0.12;
        wl.setMatrixAt(i, mm.multiplyMatrices(m, rot.makeRotationAxis(AX, -fa)));
        wr.setMatrixAt(i, mm.multiplyMatrices(m, rot.makeRotationAxis(AX, fa)));
      }
      wl.instanceMatrix.needsUpdate = wr.instanceMatrix.needsUpdate = true;

      for (const bt of boats) {
        let t = bt.moored ? bt.t0 : ((bt.t0 + tm * bt.sp) % TAU);
        if (!bt.moored && t > TP - 0.14 && t < TP + 0.08) t = TP + 0.09;
        if (!bt.moored && t > TD - 0.06 && t < TD + 0.08) t = TD + 0.09;
        const z = bt.moored ? (riverZ(t) + riverW(t) - bt.zOff) : (riverZ(t) + sin(t * 7 + bt.t0 * 5) * 1.4);
        const wl_ = waterLevel(t, z) + 0.05 * sin(tm * 2.0 + bt.t0 * 10);
        const dz = riverZ(t + 0.02) - riverZ(t - 0.02), ds = 0.04 * R;
        const yaw = bt.moored ? PI / 2 : (PI / 2 - Math.atan2(dz, ds));
        frame(t, z, wl_, yaw, 1, rfMat);
        rfMat.decompose(rfPos, rfQ, rfSc);
        bt.mesh.position.copy(rfPos);
        bt.mesh.quaternion.copy(rfQ);
      }
    },
  };
}
