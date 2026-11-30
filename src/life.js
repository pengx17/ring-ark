import * as T from 'three';
import { R, HW, PI, TAU, sin, cos, max, min, sm, rng, frame, patch, U, AX, Builder } from './common.js';
import { riverZ, riverW, waterLevel, TD, TP } from './terrain.js';

// Animated wooden lantern rafts (with iconic cyan-green control orbs!), circling canyon birds, twilight fireflies & waterfall mist
export function buildLife(scene, smokes, mats) {
  const r = rng(404);

  // ---- 1. Animated Stranger Wooden River Rafts with Twin Cyan-Green Control Totems (ign_gorge_1.jpg!)
  const makeRaft = () => {
    const BR = new Builder();
    BR.box('wood', 2.4, 0.22, 3.6, 0, 0.14, 0, { c: [0.54, 0.46, 0.38], tile: 1.5 });
    for (const sx of [-1.05, 1.05]) BR.box('beam', 0.26, 0.36, 3.8, sx, 0.12, 0, { c: [0.24, 0.20, 0.16] });
    // Ornate carved prow & side gunwales
    BR.box('owlk', 2.4, 0.48, 0.18, 0, 0.42, 1.75, { c: [0.55, 0.62, 0.58] });
    for (const sx of [-1.15, 1.15]) BR.box('owlk', 0.16, 0.42, 3.5, sx, 0.4, 0, { c: [0.52, 0.58, 0.54] });
    // Twin glowing cyan-green lantern totems on pedestals (ign_gorge_1.jpg!)
    for (const sx of [-0.62, 0.62]) {
      BR.box('metalDark', 0.2, 0.95, 0.2, sx, 0.68, 1.15);
      BR.add('greenFire', new T.SphereGeometry(0.2, 10, 8), sx, 1.24, 1.15);
    }
    const g = new T.Group();
    const parts = BR.finish(g, mats, ['greenFire']);
    for (const k in parts) parts[k].castShadow = false;
    scene.add(g);
    return g;
  };
  const raftDefs = [
    { t0: 0.30, sp: 0.011, moored: true, zOff: 3.4 },  // Moored right beside spawn pier!
    { t0: 0.72, sp: 0.016 },
    { t0: 1.55, sp: 0.014 },
    { t0: 2.78, sp: 0.018 },
    { t0: 4.65, sp: 0.008 }, // Drifting gently across the Reservoir!
  ];
  const rafts = raftDefs.map(d => ({ ...d, mesh: makeRaft() }));

  // ---- 2. Circling Canyon Birds
  const NB = 72;
  const wing = s => {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([0.16, 0, 0, -0.2, 0, 0, -0.06, 0, s * 0.62, 0.16, 0, 0, -0.06, 0, s * 0.62, 0.05, 0.02, s * 0.3], 3));
    g.computeVertexNormals(); return g;
  };
  const bm = patch(new T.MeshLambertMaterial({ color: 0x161c1d, side: T.DoubleSide }));
  const wl = new T.InstancedMesh(wing(1), bm, NB), wr = new T.InstancedMesh(wing(-1), bm, NB);
  wl.frustumCulled = wr.frustumCulled = false; scene.add(wl, wr);
  const birds = [...Array(NB)].map((_, i) => {
    const f = i % 6;
    return { f, t0: f * 1.04 + r() * 0.14, z0: (r() - 0.5) * 34, h0: 28 + f * 6 + r() * 10, ph: r() * 9, sp: 0.026 + 0.004 * f, a: 0.5 + r() };
  });
  const m = new T.Matrix4(), rot = new T.Matrix4(), mm = new T.Matrix4();

  // ---- 3. Eerie Emerald-Gold Twilight Fireflies & Canyon Spores
  const fl = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSunPower: U.uSunPower, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float uTime, uPx; varying float vA, vHue;
      void main(){ vec3 ph = fract(position * .731) * 6.283; vHue = fract(position.x * 1.37);
        vec3 p = position + vec3(sin(uTime * .45 + ph.x), sin(uTime * .33 + ph.y), sin(uTime * .41 + ph.z)) * 1.8;
        p = mod(p - cameraPosition + 24., 48.) - 24. + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; float d = -mv.z;
        gl_PointSize = uPx * clamp(58. / max(1., d), 1.5, 6.5);
        vA = smoothstep(24., 14., d) * smoothstep(.5, 2.2, d) * pow(.5 + .5 * sin(uTime * 1.5 + ph.x * 3.), 2.5); }`,
    fragmentShader: `uniform float uSunPower; varying float vA, vHue;
      void main(){ float d = length(gl_PointCoord - .5);
        vec3 col = mix(vec3(.25, 1.0, .75), vec3(1.0, .82, .45), step(.55, vHue));
        gl_FragColor = vec4(col * 2.6 * smoothstep(.5, 0., d) * vA * mix(1.0, .38, uSunPower), 1.); }`,
  }));
  { const a = new Float32Array(450 * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 48; fl.geometry.setAttribute('position', new T.BufferAttribute(a, 3)); }
  fl.frustumCulled = false; scene.add(fl);

  // ---- 4. Waterfall & Rapids Mist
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
  { const x = sc.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(215,240,238,.52)'); g.addColorStop(0.5, 'rgba(180,215,216,.20)'); g.addColorStop(1, 'rgba(160,200,204,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const smoke = new T.Points(sg, new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSunPower: U.uSunPower, uPx: { value: 1 }, uH: { value: 900 }, tMap: { value: new T.CanvasTexture(sc) } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aUp; attribute float aPh, aK; uniform float uTime, uPx, uH; varying float vA;
      void main(){ float a = fract(uTime * .15 + aPh); vec3 side = normalize(cross(aUp, vec3(0., 0., 1.)));
        vec3 p = position + aUp * (a * 5.8) + side * (sin(a * 8. + aPh * 40.) * 1.4) + vec3(0., 0., 1.) * (a * 3.8);
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * uH * (.6 + 2.5 * a) * (1. + 1.8 * aK) / max(1., -mv.z);
        vA = smoothstep(0., .1, a) * (1. - a) * (1. - a); }`,
    fragmentShader: `uniform sampler2D tMap; uniform float uSunPower; varying float vA;
      void main(){ vec3 c = mix(vec3(.12, .24, .26), vec3(.72, .86, .86), uSunPower);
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
        const fa = sin(tm * (7 + b.a) + b.ph) * 0.65 + 0.15;
        wl.setMatrixAt(i, mm.multiplyMatrices(m, rot.makeRotationAxis(AX, -fa)));
        wr.setMatrixAt(i, mm.multiplyMatrices(m, rot.makeRotationAxis(AX, fa)));
      }
      wl.instanceMatrix.needsUpdate = wr.instanceMatrix.needsUpdate = true;

      for (const rf of rafts) {
        let t = rf.moored ? rf.t0 : ((rf.t0 + tm * rf.sp) % TAU);
        // Keep free-drifting rafts clear of aqueduct/dam discontinuity
        if (!rf.moored && t > TP - 0.14 && t < TP + 0.08) t = TP + 0.09;
        if (!rf.moored && t > TD - 0.06 && t < TD + 0.08) t = TD + 0.09;
        const z = rf.moored ? (riverZ(t) + riverW(t) - rf.zOff) : (riverZ(t) + sin(t * 7 + rf.t0 * 5) * 1.4);
        const wl_ = waterLevel(t, z) + 0.06 * sin(tm * 2.1 + rf.t0 * 10);
        const dz = riverZ(t + 0.02) - riverZ(t - 0.02), ds = 0.04 * R;
        const yaw = rf.moored ? PI / 2 : (PI / 2 - Math.atan2(dz, ds));
        frame(t, z, wl_, yaw, 1, rfMat);
        rfMat.decompose(rfPos, rfQ, rfSc);
        rf.mesh.position.copy(rfPos);
        rf.mesh.quaternion.copy(rfQ);
      }
    },
  };
}
