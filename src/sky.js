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
    const m = Math.pow(r(), 6), tc = r(), b = 0.5 + 3.5 * m;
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
    o[0] = min(1, a * 0.5 + neb * 0.22 + 0.004); o[1] = min(1, a * 0.46 + neb * 0.08 + 0.005); o[2] = min(1, a * 0.56 + neb * 0.3 + 0.012);
  });
  const mwMat = new T.MeshBasicMaterial({ map: mw, side: T.BackSide, fog: false, depthWrite: false, color: new T.Color(0.55, 0.55, 0.6) });
  const dome = new T.Mesh(new T.SphereGeometry(D * 1.4, 48, 24), mwMat); dome.renderOrder = -10; sky.add(dome);
  // sun
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  const sx = sc.getContext('2d'), gr = sx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.06, 'rgba(255,250,235,1)'); gr.addColorStop(0.1, 'rgba(255,225,170,.35)'); gr.addColorStop(0.3, 'rgba(255,190,120,.08)'); gr.addColorStop(1, 'rgba(255,160,90,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, 256, 256);
  const sunDir = new T.Vector3(sin(ALPHA), 0, cos(ALPHA));
  const sun = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(sc), color: new T.Color(30, 27, 22), blending: T.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  sun.position.copy(sunDir).multiplyScalar(D); sun.scale.setScalar(1500); sky.add(sun);
  // planet + rings
  const pt = canvasTex(1024, 512, (x, y, z, o, lat) => {
    const wv = fbm(x * 2.5, y * 2.5, z * 2.5, 4), b = noise(0.5, lat * 5.5 + wv * 0.9, 3.1) * 0.5 + 0.5, st = fbm(x * 9, y * 30, z * 9, 3);
    const q = sm(0.2, 0.8, b + st * 0.25);
    o[0] = lerp(0.2, 0.86, q) * (0.9 + 0.1 * st); o[1] = lerp(0.36, 0.8, q); o[2] = lerp(0.5, 0.72, q * q);
  });
  const PR = 1500, pdir = new T.Vector3(0.38, 0.3, -1).normalize();
  const planet = new T.Mesh(new T.SphereGeometry(PR, 64, 40), patch(new T.MeshStandardMaterial({ map: pt, roughness: 1, fog: false }), { key: 'planet', light: 'reflectedLight.indirectDiffuse *= .04;' }));
  planet.position.copy(pdir).multiplyScalar(D); planet.rotation.set(0.4, 0, 0.3); sky.add(planet);
  const atmo = new T.Mesh(new T.SphereGeometry(PR * 1.045, 64, 40), new T.ShaderMaterial({
    uniforms: { uSun: U.uSun }, side: T.BackSide, transparent: true, blending: T.AdditiveBlending, depthWrite: false,
    vertexShader: 'varying vec3 vN, vV; void main(){ vN = normalize(mat3(modelMatrix) * normal); vec4 wp = modelMatrix * vec4(position, 1.); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }',
    fragmentShader: 'uniform vec3 uSun; varying vec3 vN, vV; void main(){ float d = abs(dot(normalize(vN), normalize(vV))); float f = smoothstep(0., .3, d) * (1. - smoothstep(.3, .34, d) * .0); float l = smoothstep(-.25, .5, dot(normalize(vN), uSun)); gl_FragColor = vec4(vec3(.35, .6, 1.) * f * l * .9, 1.); }',
  }));
  atmo.position.copy(planet.position); sky.add(atmo);
  const rc = document.createElement('canvas'); rc.width = 512; rc.height = 4;
  { const x = rc.getContext('2d'), im = x.createImageData(512, 4); for (let i = 0; i < 512; i++) { const a = max(0, noise(i * 0.045, 1.5, 0) * 0.6 + noise(i * 0.2, 3, 0) * 0.4 + 0.45) * sm(0, 30, i) * sm(512, 470, i) * (i > 300 && i < 325 ? 0.1 : 1); for (let j = 0; j < 4; j++) { const k = (j * 512 + i) * 4; im.data[k] = 225; im.data[k + 1] = 205; im.data[k + 2] = 175; im.data[k + 3] = min(255, a * 190); } } x.putImageData(im, 0, 0); }
  const rg = new T.RingGeometry(PR * 1.35, PR * 2.3, 128, 1), ruv = rg.attributes.uv, rp = rg.attributes.position;
  for (let i = 0; i < ruv.count; i++) ruv.setXY(i, (Math.hypot(rp.getX(i), rp.getY(i)) - PR * 1.35) / (PR * 0.95), 0.5);
  const rt = new T.CanvasTexture(rc); rt.colorSpace = T.SRGBColorSpace;
  const ring = new T.Mesh(rg, patch(new T.MeshStandardMaterial({ map: rt, transparent: true, side: T.DoubleSide, fog: false, depthWrite: false, roughness: 1 }), { key: 'planet', light: 'reflectedLight.indirectDiffuse *= .04;' }));
  ring.position.copy(planet.position); ring.rotation.set(1.25, 0.35, 0); sky.add(ring);
  return { sky, sun, starMat, sunDir };
}
const GN = new T.Vector3(0.45, 0.8, 0.4).normalize();
