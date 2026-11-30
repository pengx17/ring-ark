import * as T from 'three';
import { PI, TAU, ALPHA, sin, cos, abs, max, min, exp, sm, lerp, noise, fbm, rng, U, patch } from './common.js';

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

export function buildSky(scene) {
  const sky = new T.Group(); scene.add(sky);
  const r = rng(3), D = 6000;
  // stars
  const n = 7000, pos = new Float32Array(n * 3), col = new Float32Array(n * 3), size = new Float32Array(n), v = new T.Vector3();
  for (let i = 0; i < n; i++) {
    v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1); if (v.lengthSq() > 1 || v.lengthSq() < 0.01) { i--; continue; }
    v.normalize(); const band = exp(-((v.dot(GN) / 0.25) ** 2)); if (r() > 0.35 + 0.65 * band) { i--; continue; }
    v.multiplyScalar(D); pos.set([v.x, v.y, v.z], i * 3);
    const m = Math.pow(r(), 9), tc = r(), b = 0.28 + 3.6 * m;
    col.set([b * lerp(1, 0.7, tc), b * lerp(0.82, 0.85, tc), b * lerp(0.65, 1.0, tc)], i * 3); size[i] = 0.8 + 2.2 * m;
  }
  const sg = new T.BufferGeometry();
  sg.setAttribute('position', new T.BufferAttribute(pos, 3)); sg.setAttribute('col', new T.BufferAttribute(col, 3)); sg.setAttribute('size', new T.BufferAttribute(size, 1));
  const starMat = new T.ShaderMaterial({
    uniforms: { uB: { value: 1 }, uPx: { value: 1 } }, transparent: true, depthWrite: false, blending: T.AdditiveBlending,
    vertexShader: 'attribute float size; attribute vec3 col; uniform float uPx; varying vec3 vC; void main(){ vC = col; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); gl_PointSize = size * uPx; }',
    fragmentShader: 'uniform float uB; varying vec3 vC; void main(){ float d = length(gl_PointCoord - .5); float a = smoothstep(.5, .05, d); gl_FragColor = vec4(vC * uB * a * a, 1.); }',
  });
  const stars = new T.Points(sg, starMat); stars.frustumCulled = false; stars.renderOrder = -9; sky.add(stars);
  // milky way
  const mw = canvasTex(1024, 512, (x, y, z, o) => {
    const b = x * GN.x + y * GN.y + z * GN.z, d = exp(-((b / 0.2) ** 2)), f = fbm(x * 3, y * 3, z * 3, 5), dust = sm(-0.05, 0.3, fbm(x * 6 + 5, y * 6, z * 6, 4));
    const neb = max(0, fbm(x * 2 + 9, y * 2, z * 2, 4)) * 0.5;
    const a = max(0, d * (0.55 + 1.1 * f)) * (1 - 0.75 * dust * d);
    o[0] = min(1, a * 0.42 + neb * 0.03 + 0.001); o[1] = min(1, a * 0.4 + neb * 0.025 + 0.001); o[2] = min(1, a * 0.44 + neb * 0.05 + 0.003);
  });
  const mwMat = new T.MeshBasicMaterial({ map: mw, side: T.BackSide, fog: false, depthWrite: false, color: new T.Color(0.16, 0.16, 0.18) });
  const dome = new T.Mesh(new T.SphereGeometry(D * 1.4, 48, 24), mwMat); dome.renderOrder = -10; sky.add(dome);
  // sun
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  const sx = sc.getContext('2d'), gr = sx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.06, 'rgba(255,250,235,1)'); gr.addColorStop(0.1, 'rgba(255,225,170,.35)'); gr.addColorStop(0.3, 'rgba(255,190,120,.08)'); gr.addColorStop(1, 'rgba(255,160,90,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, 256, 256);
  const sunDir = new T.Vector3(sin(ALPHA), 0, cos(ALPHA));
  const sun = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(sc), color: new T.Color(30, 27, 22), blending: T.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  sun.position.copy(sunDir).multiplyScalar(D); sun.scale.setScalar(820); sky.add(sun);
  // planet + rings
  const pt = canvasTex(1024, 512, (x, y, z, o, lat) => {
    const wv = fbm(x * 2.5, y * 2.5, z * 2.5, 4), b = noise(0.5, lat * 5.5 + wv * 0.9, 3.1) * 0.5 + 0.5, st = fbm(x * 9, y * 30, z * 9, 3);
    const q = sm(0.2, 0.8, b + st * 0.25);
    o[0] = lerp(0.2, 0.86, q) * (0.9 + 0.1 * st); o[1] = lerp(0.36, 0.8, q); o[2] = lerp(0.5, 0.72, q * q);
  });
  const PR = 3300, pdir = new T.Vector3(0.3, 0.42, -1).normalize();
  const planet = new T.Mesh(new T.SphereGeometry(PR, 64, 40), patch(new T.MeshStandardMaterial({ map: pt, roughness: 1, fog: false }), { key: 'planet', light: 'reflectedLight.indirectDiffuse *= .04;' }));
  planet.position.copy(pdir).multiplyScalar(D); planet.rotation.set(0.4, 0, 0.3); sky.add(planet);
  const atmo = new T.Mesh(new T.SphereGeometry(PR * 1.045, 64, 40), new T.ShaderMaterial({
    uniforms: { uSun: U.uSun }, side: T.BackSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN, vV; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: 'uniform vec3 uSun; varying vec3 vN, vV; void main(){ float d = abs(dot(normalize(vN), normalize(vV))); float f = smoothstep(0., .3, d) * (1. - smoothstep(.3, .34, d) * .0); float l = smoothstep(-.25, .5, dot(normalize(vN), uSun)); gl_FragColor = vec4(vec3(.35, .6, 1.) * f * l * .9, 1.); }',
  }));
  atmo.position.copy(planet.position); sky.add(atmo);
  const rc = document.createElement('canvas'); rc.width = 512; rc.height = 4;
  { const x = rc.getContext('2d'), im = x.createImageData(512, 4); for (let i = 0; i < 512; i++) { const a = max(0, noise(i * 0.045, 1.5, 0) * 0.6 + noise(i * 0.2, 3, 0) * 0.4 + 0.45) * sm(0, 30, i) * sm(512, 470, i) * (i > 300 && i < 325 ? 0.1 : 1); for (let j = 0; j < 4; j++) { const k = (j * 512 + i) * 4; im.data[k] = 150; im.data[k + 1] = 135; im.data[k + 2] = 115; im.data[k + 3] = min(255, a * 190); } } x.putImageData(im, 0, 0); }
  const rg = new T.RingGeometry(PR * 1.4, PR * 2.05, 128, 1), ruv = rg.attributes.uv, rp = rg.attributes.position;
  for (let i = 0; i < ruv.count; i++) ruv.setXY(i, (Math.hypot(rp.getX(i), rp.getY(i)) - PR * 1.4) / (PR * 0.65), 0.5);
  const rt = new T.CanvasTexture(rc); rt.colorSpace = T.SRGBColorSpace;
  const ring = new T.Mesh(rg, patch(new T.MeshStandardMaterial({ map: rt, transparent: true, side: T.DoubleSide, fog: false, depthWrite: false, roughness: 1 }), { key: 'planet', light: 'reflectedLight.indirectDiffuse *= .04;' }));
  ring.position.copy(planet.position); ring.rotation.set(1.25, 0.35, 0); sky.add(ring);
  // more worlds of this system
  const body = (dir, rad, fn, atmoC) => {
    const mesh = new T.Mesh(new T.SphereGeometry(rad, 48, 32), patch(new T.MeshStandardMaterial({ map: canvasTex(512, 256, fn), roughness: 1, fog: false }), { key: 'planet', light: 'reflectedLight.indirectDiffuse *= .04;' }));
    mesh.position.copy(new T.Vector3(...dir).normalize()).multiplyScalar(D); mesh.rotation.set(r() * 3, r() * 3, 0); sky.add(mesh);
    if (atmoC) { const a = new T.Mesh(new T.SphereGeometry(rad * 1.05, 48, 32), atmo.material.clone()); a.material.uniforms.uSun = U.uSun; a.material.fragmentShader = a.material.fragmentShader.replace('vec3(.35, .6, 1.)', atmoC); a.position.copy(mesh.position); sky.add(a); }
    return mesh;
  };
  const craters = [...Array(60)].map(() => { const v = new T.Vector3(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); return [v.x, v.y, v.z, 0.03 + r() * r() * 0.16]; });
  const moonFn = (x, y, z, o) => {
    let v = 0.42 + 0.22 * fbm(x * 3, y * 3, z * 3, 5) - 0.12 * sm(0.05, 0.3, fbm(x * 1.2 + 4, y * 1.2, z * 1.2, 3));
    for (const c of craters) { const d = Math.acos(min(1, x * c[0] + y * c[1] + z * c[2])) / c[3]; if (d < 1.25) v += d < 1 ? -0.1 * (1 - d * d) : 0.08 * (1.25 - d) * 4; }
    o[0] = v; o[1] = v * 0.98; o[2] = v * 0.94;
  };
  // layout follows one plane: the sun and the other planets sit on the ecliptic (small discs, far away);
  // the gas giant we orbit keeps its moons in its ring plane
  const ecl = e => { const v = new T.Vector3(sunDir.x * cos(e), sin(e), sunDir.z * cos(e)).applyAxisAngle(sunDir, 0.06); return [v.x, v.y, v.z]; };
  const moonAt = (k, a) => planet.position.clone().add(new T.Vector3(cos(a) * PR * k, sin(a) * PR * k, 0).applyQuaternion(ring.quaternion)).toArray();
  body(moonAt(3.1, 0.7), 230, moonFn);
  body(ecl(2.05), 120, (x, y, z, o, lat) => {
    const f = fbm(x * 2.2, y * 2.2, z * 2.2, 5), g = fbm(x * 6 + 3, y * 6, z * 6, 4), dk = sm(0.0, 0.28, fbm(x * 1.4 + 8, y * 1.4, z * 1.4, 4)), cap = sm(1.25, 1.42, abs(lat) + 0.1 * g);
    o[0] = lerp(lerp(0.72, 0.4, dk) + 0.12 * f, 0.92, cap); o[1] = lerp(lerp(0.4, 0.2, dk) + 0.1 * f + 0.04 * g, 0.9, cap); o[2] = lerp(lerp(0.22, 0.12, dk) + 0.05 * g, 0.88, cap);
  }, 'vec3(.9, .55, .35)');
  const ice = body(ecl(-1.25), 95, (x, y, z, o) => {
    const f = fbm(x * 2, y * 2, z * 2, 4), cr = 1 - sm(0.0, 0.035, abs(fbm(x * 4 + 2, y * 4, z * 4, 4))), cr2 = 1 - sm(0.0, 0.02, abs(fbm(x * 9 + 5, y * 9, z * 9, 3)));
    const v = 0.74 + 0.16 * f - 0.3 * cr - 0.15 * cr2;
    o[0] = v * 0.82; o[1] = v * 0.93; o[2] = v;
  }, 'vec3(.5, .8, 1.)');
  { const g2 = new T.RingGeometry(95 * 1.5, 95 * 1.9, 96, 1), u2 = g2.attributes.uv, p2 = g2.attributes.position; for (let i = 0; i < u2.count; i++) u2.setXY(i, (Math.hypot(p2.getX(i), p2.getY(i)) - 95 * 1.5) / (95 * 0.4), 0.5);
    const r2 = new T.Mesh(g2, ring.material); r2.position.copy(ice.position); r2.rotation.set(1.9, 0.5, 0); sky.add(r2); }
  body(moonAt(4.4, 3.6), 140, (x, y, z, o) => { const f = fbm(x * 3, y * 3, z * 3, 4); o[0] = 0.5 + 0.2 * f; o[1] = 0.42 + 0.15 * f; o[2] = 0.36 + 0.1 * f; });
  body(ecl(0.42), 45, moonFn);
  return { sky, sun, starMat, sunDir };
}
const GN = new T.Vector3(0.45, 0.8, 0.4).normalize();
