import * as T from 'three';
import { R, HW, PI, TAU, ALPHA, sin, cos, abs, max, min, sm, rng, frame, patch, U, AX } from './common.js';
import { waterLevel, riverZ, riverW, biome } from './terrain.js';
import { merge, setColor, P, wrap, STY, crease, lerp } from './common.js';

export const makeBoatGeo = () => {
    // a wupeng boat of the water towns: a long slender hull of dark oiled planks, its sheer sweeping up at bow and stern, a pale
    // gunwale rail, deck boards; amidships three black arched awnings of woven bamboo, the middle one taller, each banded with
    // pale lashings; a long sculling oar trailing from the stern and a lantern on a stake at the bow
    const NS = 28, Lh = 2.9, NR = 13, pos = [], col = [], idx = [], HULL = [0.07, 0.05, 0.035], RAIL = [0.3, 0.22, 0.13], DECK = [0.32, 0.24, 0.15];
    for (let i = 0; i <= NS; i++) { const u = i / NS * 2 - 1, au = abs(u), w = 0.62 * Math.pow(max(0, 1 - Math.pow(au, 2.6)), 0.6) + 0.03, gy = 0.32 + 0.42 * Math.pow(au, 3), z = u * Lh, dp = 0.4 * (1 - 0.55 * u * u);
      const ring = []; for (let k = 0; k <= 8; k++) { const a = k / 8 * PI; ring.push([-cos(a) * w, gy - sin(a) * dp * (0.75 + 0.25 * sin(a))]); } // the rounded bilge, port gunwale to starboard gunwale
      ring.push([w * 0.88, gy - 0.07], [0, gy - 0.12], [-w * 0.88, gy - 0.07], [-w, gy]); // the deck, sitting just below the gunwale
      ring.forEach(([x, y], k) => { pos.push(x, y, z); col.push(...(k > 8 ? DECK : k == 0 || k == 8 ? RAIL : HULL)); });
      if (i < NS) for (let k = 0; k < NR; k++) { const a = i * NR + k, b = i * NR + (k + 1) % NR, c = a + NR, d = b + NR; idx.push(a, c, b, b, c, d); } }
    let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g = crease(g.toNonIndexed(), 40);
    const parts = [g], add = (geo, c) => { let n = geo.toNonIndexed(); n.deleteAttribute('uv'); n = crease(n, 50); setColor(n, c); parts.push(n); };
    for (const [zz, len, rad] of [[-1.05, 0.95, 0.6], [-0.05, 1.05, 0.68], [0.95, 0.9, 0.6]]) { // the awnings
      const aw = new T.CylinderGeometry(rad, rad, len, 18, 1, true, 0, PI); aw.rotateZ(PI / 2); aw.rotateY(PI / 2); aw.translate(0, 0.3, zz); add(aw, [0.045, 0.04, 0.035]);
      for (const e of [-0.46, 0.46]) { const b = new T.TorusGeometry(rad + 0.01, 0.014, 4, 18, PI); b.translate(0, 0.3, zz + e * len); add(b, [0.2, 0.15, 0.09]); } }
    for (const zz of [-2.2, 2.0]) { const th = new T.BoxGeometry(0.9, 0.04, 0.35); th.translate(0, 0.27 + (abs(zz) > 2 ? 0.08 : 0), zz); add(th, DECK); }
    { const oar = new T.CylinderGeometry(0.03, 0.035, 3.2, 6); oar.rotateX(PI / 2 - 0.35); oar.translate(0.25, 0.55, -3.6); add(oar, [0.36, 0.26, 0.15]); const bl = new T.BoxGeometry(0.16, 0.025, 0.7); bl.rotateX(-0.35); bl.translate(0.25, 0.02, -5.0); add(bl, [0.36, 0.26, 0.15]); }
    { // a paper lantern hung from the bow post by a short arm (as on the raft): no bare glowing ball
      const post = new T.CylinderGeometry(0.02, 0.025, 1.0, 6); post.translate(0, 1.08, 2.45); add(post, [0.2, 0.15, 0.1]);
      const arm = new T.CylinderGeometry(0.014, 0.018, 0.4, 6); arm.rotateX(PI / 2 - 0.25); arm.translate(0, 1.6, 2.63); add(arm, [0.2, 0.15, 0.1]);
      const str = new T.CylinderGeometry(0.004, 0.004, 0.14, 3); str.translate(0, 1.56, 2.82); add(str, [0.07, 0.05, 0.04]);
      const body = new T.SphereGeometry(0.11, 14, 10); body.scale(1, 1.2, 1); body.translate(0, 1.37, 2.82); add(body, [1.15, 0.3, 0.1]);
      for (const dy of [0.125, -0.125]) { const cp = new T.CylinderGeometry(0.05, 0.055, 0.03, 10); cp.translate(0, 1.37 + dy, 2.82); add(cp, [0.07, 0.05, 0.04]); }
      const ts = new T.CylinderGeometry(0.011, 0.022, 0.09, 6); ts.translate(0, 1.19, 2.82); add(ts, [0.8, 0.16, 0.06]); }
    return merge(parts);
};
  // the walker's own craft: a bamboo raft of ten thick culms lashed side by side, the bow bent up, a punt pole along one side and a
  // lantern on a stake at the bow for the night
export const makeRaftGeo = () => {
    const parts = [], add = (g, c) => { let n = g.index ? g.toNonIndexed() : g; if (n.attributes.uv) n.deleteAttribute('uv'); n = crease(n, 50); setColor(n, c); parts.push(n); }, rr = rng(31);
    const NC = 10, rad = 0.095, L = 6.4, bow = z => 0.42 * Math.pow(sm(1.7, L / 2, z), 1.6);
    for (let k = 0; k < NC; k++) { const x = (k - (NC - 1) / 2) * rad * 2.02, ln = L * (0.97 + 0.05 * rr()), z0 = -L / 2 + (rr() - 0.5) * 0.12, pts = [];
      for (let i = 0; i <= 16; i++) { const z = z0 + ln * i / 16; pts.push(new T.Vector3(x, 0.1 + bow(z), z)); }
      const g = new T.TubeGeometry(new T.CatmullRomCurve3(pts), 24, rad * (0.92 + 0.14 * rr()), 10, false), kk = 0.8 + 0.25 * rr(); add(g, [0.42 * kk, 0.4 * kk, 0.2 * kk]);
      for (let n = 0; n < 7; n++) { const z = z0 + 0.5 + n * 0.95 + rr() * 0.2; if (z > L / 2 - 0.1) break; const nd = new T.TorusGeometry(rad * 1.02, 0.018, 4, 10); nd.translate(x, 0.1 + bow(z), z); add(nd, [0.3 * kk, 0.27 * kk, 0.13 * kk]); } }
    for (const z of [-2.5, -0.9, 0.7, 2.1]) { const w = NC * rad * 2.02 + 0.06, b = new T.CylinderGeometry(0.045, 0.045, w, 8); b.rotateZ(PI / 2); b.translate(0, 0.1 + bow(z) + rad * 0.95, z); add(b, [0.24, 0.17, 0.1]); }
    { const p = new T.CylinderGeometry(0.035, 0.04, 5.6, 8); p.rotateX(PI / 2); p.rotateY(0.06); p.translate(0.62, 0.24, -0.3); add(p, [0.55, 0.46, 0.26]); }
    { // a paper lantern hung from a bamboo stake by a short arm (a bare glowing ball on a stick read as a lollipop)
      const y0 = 0.1 + bow(2.4), z0 = 2.4, BAM = [0.42, 0.36, 0.17], DK = [0.07, 0.05, 0.04];
      const st = new T.CylinderGeometry(0.022, 0.03, 1.25, 8); st.translate(0, y0 + 0.62, z0); add(st, BAM);
      const arm = new T.CylinderGeometry(0.016, 0.02, 0.46, 6); arm.rotateX(PI / 2 - 0.25); arm.translate(0, y0 + 1.27, z0 + 0.21); add(arm, BAM);
      const str = new T.CylinderGeometry(0.004, 0.004, 0.16, 3); str.translate(0, y0 + 1.25, z0 + 0.42); add(str, DK);
      const body = new T.SphereGeometry(0.12, 14, 10); body.scale(1, 1.2, 1); body.translate(0, y0 + 1.04, z0 + 0.42); add(body, [1.15, 0.3, 0.1]);
      for (const dy of [0.135, -0.135]) { const cp = new T.CylinderGeometry(0.055, 0.06, 0.035, 10); cp.translate(0, y0 + 1.04 + dy, z0 + 0.42); add(cp, DK); }
      const ts = new T.CylinderGeometry(0.012, 0.025, 0.1, 6); ts.translate(0, y0 + 0.84, z0 + 0.42); add(ts, [0.8, 0.16, 0.06]); }
    return merge(parts);
};

// birds, fireflies and chimney smoke
export function buildLife(scene, smokes) {
  const r = rng(404);
  // ---- birds: two wing meshes per bird, flapped about the body axis
  const NB = 90, wing = s => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0.16, 0, 0, -0.2, 0, 0, -0.06, 0, s * 0.62, 0.16, 0, 0, -0.06, 0, s * 0.62, 0.05, 0.02, s * 0.3], 3)); g.computeVertexNormals(); return g; };
  const bm = patch(new T.MeshLambertMaterial({ color: 0x1c1c20, side: T.DoubleSide }));
  const wl = new T.InstancedMesh(wing(1), bm, NB), wr = new T.InstancedMesh(wing(-1), bm, NB);
  wl.frustumCulled = wr.frustumCulled = false; if (!(typeof location != 'undefined' && location.search.includes('nobird'))) scene.add(wl, wr);
  const birds = [...Array(NB)].map((_, i) => { const f = i % 6; return { f, t0: f * 1.05 + r() * 0.12, z0: (r() - 0.5) * 30 + (f % 2 ? 14 : -12), h0: 26 + f * 5 + r() * 9, ph: r() * 9, sp: 0.03 + 0.004 * f, a: 0.5 + r() }; });
  const m = new T.Matrix4(), rot = new T.Matrix4(), mm = new T.Matrix4(), BP_ = new T.Vector3();
  // ---- fireflies
  const fl = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uCamDay: U.uCamDay, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float uTime, uPx; varying float vA;
      void main(){ vec3 ph = fract(position * .731) * 6.283; vec3 p = position + vec3(sin(uTime * .5 + ph.x), sin(uTime * .37 + ph.y), sin(uTime * .43 + ph.z)) * 1.6;
        p = mod(p - cameraPosition + 22., 44.) - 22. + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; float d = -mv.z;
        gl_PointSize = uPx * clamp(60. / d, 1.5, 7.); vA = smoothstep(22., 14., d) * smoothstep(.5, 2., d) * pow(.5 + .5 * sin(uTime * 1.7 + ph.x * 3.), 3.); }`,
    fragmentShader: `uniform float uCamDay; varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(.75, 1., .3) * 3. * smoothstep(.5, 0., d) * vA * (1. - smoothstep(.05, .4, uCamDay)), 1.); }`,
  }));
  { const a = new Float32Array(500 * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 44; fl.geometry.setAttribute('position', new T.BufferAttribute(a, 3)); }
  fl.frustumCulled = false; scene.add(fl);
  // ---- pollen and seed fluff drifting on the wind by day, catching the sun
  const pol = new T.Points(new T.BufferGeometry(), new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uCamDay: U.uCamDay, uPx: fl.material.uniforms.uPx }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: `uniform float uTime, uPx; varying float vA;
      void main(){ vec3 ph = fract(position * .913) * 6.283; float th = atan(cameraPosition.x, -cameraPosition.y); vec3 wind = vec3(cos(th), sin(th), 0.);
        vec3 p = position + wind * uTime * 1.1 + vec3(sin(uTime * .31 + ph.x), sin(uTime * .23 + ph.y), sin(uTime * .27 + ph.z)) * 1.2;
        p = mod(p - cameraPosition + 18., 36.) - 18. + cameraPosition;
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv; float d = -mv.z;
        gl_PointSize = uPx * clamp(26. / d, 1., 3.5); vA = smoothstep(18., 9., d) * smoothstep(.6, 2.5, d) * .45; }`,
    fragmentShader: `uniform float uCamDay; varying float vA; void main(){ float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(1., .95, .8) * .9 * smoothstep(.5, .1, d) * vA * smoothstep(.3, .7, uCamDay), 1.); }`,
  }));
  { const a = new Float32Array(350 * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 36; pol.geometry.setAttribute('position', new T.BufferAttribute(a, 3)); }
  pol.frustumCulled = false; if (STY != 1) scene.add(pol); // (sty 1: no specks of light drifting about: noise, read as white pinholes)
  // ---- chimney smoke
  const NP = 14, n = smokes.length * NP, pos = new Float32Array(n * 3), up = new Float32Array(n * 3), ph = new Float32Array(n), kd = new Float32Array(n);
  smokes.forEach((s, i) => { const u = s.p.clone().set(-sin(s.t), cos(s.t), 0); for (let k = 0; k < NP; k++) { const j = i * NP + k; pos.set([s.p.x, s.p.y, s.p.z], j * 3); up.set([u.x, u.y, u.z], j * 3); ph[j] = k / NP + r() * 0.05 + i * 0.37; kd[j] = s.mist || 0; } });
  const sg = new T.BufferGeometry(); sg.setAttribute('position', new T.BufferAttribute(pos, 3)); sg.setAttribute('aUp', new T.BufferAttribute(up, 3)); sg.setAttribute('aPh', new T.BufferAttribute(ph, 1)); sg.setAttribute('aK', new T.BufferAttribute(kd, 1));
  const sc = document.createElement('canvas'); sc.width = sc.height = 64; { const x = sc.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const smoke = new T.Points(sg, new T.ShaderMaterial({
    uniforms: { uTime: U.uTime, uSun: U.uSun, uSunT: U.uSunT, uTube: U.uTube, uPx: { value: 1 }, uH: { value: 900 }, tMap: { value: new T.CanvasTexture(sc) } }, transparent: true, depthWrite: false,
    vertexShader: `attribute vec3 aUp; attribute float aPh, aK; varying float vK; uniform float uTime, uPx, uH, uSunT, uTube; uniform vec3 uSun; varying float vA, vL;
      void main(){ vK = aK; float a = fract(uTime * mix(.07, .16, aK) + aPh); vec3 side = normalize(cross(aUp, vec3(0., 0., 1.)));
        vec3 p = position + aUp * (a * mix(9., 5., aK)) + side * (a * a * 5. * (1. - aK) + sin(a * 9. + aPh * 40.) * mix(.35, 1.6, aK)) + vec3(0., 0., 1.) * a * mix(1.5, 5., aK);
        vec4 mv = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mv;
        gl_PointSize = uPx * uH * (.5 + 2.4 * a) * (1. + 2.2 * aK) / max(1., -mv.z); vA = smoothstep(0., .08, a) * (1. - a) * (1. - a) * smoothstep(2., 11., -mv.z) * mix(1., .6, aK);
        float ta_ = (atan(-aUp.x, aUp.y) - uSunT) * uTube; vec3 sl_ = vec3(cos(ta_) * uSun.x - sin(ta_) * uSun.y, sin(ta_) * uSun.x + cos(ta_) * uSun.y, uSun.z); vL = mix(.025, 1., smoothstep(-.08, .3, dot(aUp, sl_))); }`,
    fragmentShader: `uniform sampler2D tMap; varying float vA, vL, vK; void main(){ gl_FragColor = vec4(mix(vec3(.55, .56, .58), vec3(.95, .97, 1.), vK) * vL, texture2D(tMap, gl_PointCoord).a * vA * .8); }`,
  }));
  smoke.frustumCulled = false; smoke.renderOrder = 4; scene.add(smoke);
  // koi circling under the surface of the lake
  const NK = STY == 1 ? 0 : 46, // koi belong in ponds; from the reservoir's banks they read as specks of litter on the water
   _nk = 0, kg = new T.SphereGeometry(1, 8, 6); kg.scale(0.07, 0.06, 0.28);
  { const p = kg.attributes.position; for (let i = 0; i < p.count; i++) if (p.getZ(i) < -0.2) { p.setX(i, p.getX(i) * 0.2); p.setY(i, p.getY(i) * 2.2); p.setZ(i, p.getZ(i) - 0.1); } kg.computeVertexNormals(); }
  const koi = new T.InstancedMesh(kg, patch(new T.MeshLambertMaterial()), NK), kc = new T.Color(); koi.frustumCulled = false; scene.add(koi);
  const fish = [...Array(NK)].map((_, i) => { const t0 = 3.14 + r() * 0.3, w = riverW(t0); koi.setColorAt(i, kc.set([0xff7a2a, 0xf4f0e6, 0xd8361e, 0xffb04a, 0x33302c][i % 5])); return { t0, z0: riverZ(t0) + (r() * 2 - 1) * (w - 9), rad: 1.5 + r() * 4, sp: (0.25 + r() * 0.4) * (r() < 0.5 ? 1 : -1), ph: r() * 9, d: 0.22 + r() * 0.4, s: 0.8 + r() * 0.9 }; });
  // awning boats drifting on the lake and the Li River reach
  // awning boat: a solid lofted hull (gunwale, bilge, keel, with a deck closing it), ends swept up, arched mat cover on hoops, bow lantern
  const boatGeo = makeBoatGeo(), raftGeo = makeRaftGeo();
  const NBT = 9, boats = new T.InstancedMesh(boatGeo, patch(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })), NBT); boats.frustumCulled = false; boats.castShadow = true; scene.add(boats);
  // three boats on the reservoir, each keeping to its own stretch of water clear of the islands, so they never bunch up; the rest drift on the river reaches
  const LAKE = [[3.165, -16, 5], [3.29, 20, 6], [3.405, -10, 5]], RIVT = [4.18, 4.62, 4.9, 5.5, 1.7, 0.45];
  const fleet = [...Array(NBT)].map((_, i) => i < 3 ? { lake: 1, t0: LAKE[i][0], z0: LAKE[i][1] * 2, rad: LAKE[i][2], sp: (i % 2 ? 1 : -1) * 0.35, ph: i * 1.7 } : { t0: RIVT[i - 3], sp: i % 2 ? 1 : -1, ph: i * 2.1, off: (i % 2 ? 1 : -1) * 2.2 });
  // sea of clouds over the Huangshan reach: a drifting deck half-way up the peaks, seen from below as a soft ceiling and from afar as peaks standing out of cloud
  const cg = (() => { const NT_ = 90, NZ_ = 20, pos = [], idx = [], v = new T.Vector3(); for (let i = 0; i <= NT_; i++) for (let j = 0; j <= NZ_; j++) { P(0.22 + (i / NT_ * 2 - 1) * 0.74, (j / NZ_ * 2 - 1) * (HW - 1), 31, v); pos.push(v.x, v.y, v.z); if (i < NT_ && j < NZ_) { const a = i * (NZ_ + 1) + j, c = a + NZ_ + 1; idx.push(a, a + 1, c, a + 1, c + 1, c); } } const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); return g; })();
  const cloud = new T.Mesh(cg, new T.ShaderMaterial({ uniforms: { uTime: U.uTime, uSun: U.uSun, uSunT: U.uSunT, uTube: U.uTube }, transparent: true, depthWrite: false, side: T.DoubleSide,
    vertexShader: 'varying vec3 vW; void main(){ vW = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }',
    fragmentShader: `uniform float uTime, uSunT, uTube; uniform vec3 uSun; varying vec3 vW;
      float h3(vec3 p){ p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
      float vn(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f); return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y), mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z); }
      void main(){ float th = atan(vW.x, -vW.y), e = 1. - smoothstep(.45, .74, abs(th - .22)); vec3 q = vW * .022 + vec3(uTime * .012, 0., uTime * .008);
        float n = vn(q) * .55 + vn(q * 2.3) * .3 + vn(q * 5.1) * .15; float a = smoothstep(.5, .72, n) * e * smoothstep(${(HW - 1).toFixed(1)}, ${(HW - 22).toFixed(1)}, abs(vW.z));
        float ta_ = (th - uSunT) * uTube; vec2 sl_ = vec2(cos(ta_) * uSun.x - sin(ta_) * uSun.y, sin(ta_) * uSun.x + cos(ta_) * uSun.y); float day = smoothstep(-.08, .3, dot(normalize(-vW.xy), sl_)); vec3 c = mix(vec3(.05, .07, .1), mix(vec3(.8, .84, .9), vec3(1., .93, .82), n), day);
        gl_FragColor = vec4(c, a * .6); }` }));
  cloud.renderOrder = 5; cloud.frustumCulled = false; // not added: from below the deck read as a flat white slab
  return {
    boatGeo, raftGeo, boatMat: boats.material,
    noAO: [fl, smoke, pol],
    resize(px, h) { fl.material.uniforms.uPx.value = px; smoke.material.uniforms.uPx.value = px; smoke.material.uniforms.uH.value = h * px * 0.9; },
    update(tm, phi, me, cp) {
      for (let i = 0; i < NB; i++) {
        const b = birds[i], t = b.t0 + tm * b.sp + 0.03 * sin(tm * 0.21 + b.ph), z = b.z0 + 9 * sin(tm * 0.13 + b.ph), h = b.h0 + 4 * sin(tm * 0.17 + b.ph * 2);
        const day = sm(0.05, 0.3, sin(ALPHA) * sin(phi.tube != null ? phi.tube : phi - t)), s = 1.5 * day * (cp ? sm(12, 40, P(t, z, h, BP_).distanceTo(cp)) : 1); // (a bird that passes close to the eye shrinks away rather than sweep across the view as a black wedge)
        frame(t, z, h, 0.3 * cos(tm * 0.13 + b.ph), s, m);
        const fa = sin(tm * (7 + b.a) + b.ph) * 0.7 + 0.15;
        wl.setMatrixAt(i, mm.multiplyMatrices(m, rot.makeRotationAxis(AX, -fa))); wr.setMatrixAt(i, mm.multiplyMatrices(m, rot.makeRotationAxis(AX, fa)));
      }
      wl.instanceMatrix.needsUpdate = wr.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NK; i++) {
        const f = fish[i], a = f.ph + tm * f.sp / f.rad * 1.2, rr = f.rad * (1 + 0.25 * sin(tm * 0.2 + f.ph)), dir = Math.sign(f.sp);
        const t = f.t0 + cos(a) * rr / R, z = f.z0 + sin(a) * rr;
        frame(t, z, waterLevel(t, z) - f.d, Math.atan2(-sin(a) * dir, cos(a) * dir) + 0.25 * sin(tm * 6 + f.ph), f.s, m); koi.setMatrixAt(i, m);
      }
      koi.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < NBT; i++) {
        const f = fleet[i]; let t, z, yaw;
        if (f.lake) { const a = f.ph + tm * f.sp / f.rad * 0.9, d = Math.sign(f.sp); t = f.t0 + cos(a) * f.rad / R; z = riverZ(f.t0) + f.z0 * 0.5 + sin(a) * f.rad * 0.7; yaw = Math.atan2(-sin(a) * d, cos(a) * 0.7 * d); }
        else { const s = sin(tm * 0.012 + f.ph); t = f.t0 + 0.07 * s; z = riverZ(t) + f.off; yaw = (cos(tm * 0.012 + f.ph) > 0 ? PI / 2 : -PI / 2);
          // a boat meeting the walker's raft keeps to the far side of the river and passes it there, never alongside
          if (me) { const dS = abs(wrap(t - me.t)) * R, k = sm(34, 14, dS), side = me.z > riverZ(t) ? -1 : 1, w = riverW(t); z = lerp(z, riverZ(t) + side * Math.max(2.2, w - 1.5), k); if (dS < 8 && abs(z - me.z) < 4.5) z = me.z + side * 4.5; } }
        frame(t, z, waterLevel(t, z) - 0.06 + 0.025 * sin(tm * 1.3 + i), yaw, 1.15, m); boats.setMatrixAt(i, m);
      }
      boats.instanceMatrix.needsUpdate = true;
    },
  };
}
