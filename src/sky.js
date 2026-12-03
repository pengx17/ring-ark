import * as T from 'three';
import { PI, TAU, ALPHA, sin, cos, abs, max, min, exp, sm, lerp, noise, fbm, rng, patch, U } from './common.js';
import { uniform, vec3, vec4, mix, pow, dot, normalize, smoothstep, texture, normalWorld, positionWorld, cameraPosition, modelWorldMatrix, select, float, vec2, length, abs as abs_ } from 'three/tsl';
import { pointQuads, inst, disc, sstep, atmoMat, realLight } from './tsl_props.js';

export function buildSky(scene, tex) {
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
  const uB = uniform(1), uPx = uniform(1), fall = sstep(0.5, 0.05, disc());
  const stars = pointQuads(n, { at: inst(pos, 3), px: inst(size, 1).mul(uPx), color: vec4(inst(col, 3).mul(uB).mul(fall).mul(fall), 1), blending: T.AdditiveBlending });
  const starMat = stars.material; starMat.uniforms = { uB, uPx }; stars.renderOrder = -9; sky.add(stars);
  // milky way
  const mwMat = new T.MeshBasicMaterial({ map: tex.skyway_c, side: T.BackSide, fog: false, depthWrite: false, color: new T.Color(0.16, 0.16, 0.18) });
  const dome = new T.Mesh(new T.SphereGeometry(D * 1.4, 48, 24), mwMat); dome.renderOrder = -10; sky.add(dome);
  // sun
  const sc = document.createElement('canvas'); sc.width = sc.height = 256;
  const sx = sc.getContext('2d'), gr = sx.createRadialGradient(128, 128, 0, 128, 128, 128);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.06, 'rgba(255,250,235,1)'); gr.addColorStop(0.1, 'rgba(255,225,170,.35)'); gr.addColorStop(0.3, 'rgba(255,190,120,.08)'); gr.addColorStop(1, 'rgba(255,160,90,0)');
  sx.fillStyle = gr; sx.fillRect(0, 0, 256, 256);
  const sunDir = new T.Vector3(sin(ALPHA), 0, cos(ALPHA));
  const sun = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(sc), color: new T.Color(16, 15, 13), blending: T.AdditiveBlending, depthWrite: false, fog: false, transparent: true }));
  sun.position.copy(sunDir).multiplyScalar(D); sun.scale.setScalar(360); sky.add(sun); // (a far star: the sun of this land hangs in its middle)
  // planet + rings
  // a faint warm glow from the ship's side on the worlds' dark halves, so their bands still show (it was a lamp of its own once, worked out for every material in the scene)
  const ember = (n, c) => { n.emissiveNode = c.mul(vec3(1, 0.644, 0.323)).mul(0.0955).mul(dot(normalWorld, normalize(positionWorld.negate())).max(0)); return n; };
  const WORLD = { key: 'planet', tsl: { setup: n => { realLight(n, 0.04); return ember(n, texture(n.map).rgb); } } }; // (the worlds outside: plainly lit, their night sides all but black)
  // (the gas giant: its cloud tops darken and redden toward the limb, where one looks through more of its air, and glow amber along the line of dusk)
  const GIANT = { key: 'planet', tsl: { setup: n => { realLight(n, 0.04); const mu = dot(normalWorld, normalize(cameraPosition.sub(positionWorld))).clamp(0, 1), l = dot(normalWorld, U.uSunS); n.colorNode = vec4(texture(n.map).rgb.mul(mix(vec3(0.46, 0.4, 0.38), vec3(1), pow(mu, 0.5))).mul(mix(vec3(1.05, 0.6, 0.38), vec3(1), smoothstep(0, 0.32, l))), 1);
    // the rings' shadow across the clouds: toward the sun from here, does the light cross the rings, and how thick are they there
    const c = modelWorldMatrix.mul(vec4(0, 0, 0, 1)).xyz, pole = normalize(modelWorldMatrix.mul(vec4(0, 1, 0, 0)).xyz), q = positionWorld.sub(c), dn = dot(U.uSunS, pole), t = dot(q, pole).negate().div(select(abs_(dn).lessThan(1e-3), float(1e-3), dn)), rr = length(q.add(U.uSunS.mul(t))).sub(PR * RI).div(PR * (RO - RI));
    const a = texture(rt, vec2(rr.clamp(0, 1), 0.5)).a.mul(t.greaterThan(0).select(float(1), float(0))).mul(smoothstep(0, 0.02, rr)).mul(smoothstep(0.98, 1, rr).oneMinus()); n.colorNode = vec4(pow(n.colorNode.rgb, vec3(1.25)).mul(0.86).mul(a.mul(0.75).oneMinus()), 1); return ember(n, n.colorNode.rgb); } } };
  // the planet's own shadow across its rings
  const RINGM = { key: 'planet', tsl: { setup: n => { realLight(n, 0.04); const c = modelWorldMatrix.mul(vec4(0, 0, 0, 1)).xyz, q = positionWorld.sub(c), d = dot(q, U.uSunS), off = length(q.sub(U.uSunS.mul(d))), sh = smoothstep(PR * 0.97, PR * 1.03, off).oneMinus().mul(smoothstep(0, PR * 0.2, d.negate())); const tx = texture(n.map); n.colorNode = vec4(tx.rgb.mul(sh.mul(0.94).oneMinus()), tx.a); return n; } } };
  const worlds = new T.Group(); sky.add(worlds); // (turned, by face, so the planet stands behind the ship as the flight comes in)
  const PR = 3300, RI = 1.3, RO = 1.8, pdir = new T.Vector3(0.3, 0.42, -1).normalize();
  const rc = document.createElement('canvas'); rc.width = 512; rc.height = 4;
  { const x = rc.getContext('2d'), im = x.createImageData(512, 4); for (let i = 0; i < 512; i++) { const a = max(0, noise(i * 0.045, 1.5, 0) * 0.6 + noise(i * 0.2, 3, 0) * 0.4 + 0.45) * sm(0, 30, i) * sm(512, 470, i) * (i > 300 && i < 325 ? 0.1 : 1); for (let j = 0; j < 4; j++) { const k = (j * 512 + i) * 4; im.data[k] = 150; im.data[k + 1] = 135; im.data[k + 2] = 115; im.data[k + 3] = min(255, a * 190); } } x.putImageData(im, 0, 0); }
  const rt = new T.CanvasTexture(rc); rt.colorSpace = T.SRGBColorSpace;
  const planet = new T.Mesh(new T.SphereGeometry(PR, 160, 96), patch(new T.MeshStandardMaterial({ map: tex.giant_c, roughness: 1, fog: false }), GIANT));
  planet.position.copy(pdir).multiplyScalar(D); planet.rotation.set(0.4, 0, 0.3); worlds.add(planet);
  const atmo = new T.Mesh(new T.SphereGeometry(PR * 1.045, 64, 40), atmoMat(vec3(0.35, 0.6, 1)));
  atmo.position.copy(planet.position); worlds.add(atmo);
  const rg = new T.RingGeometry(PR * RI, PR * RO, 192, 1), ruv = rg.attributes.uv, rp = rg.attributes.position;
  for (let i = 0; i < ruv.count; i++) ruv.setXY(i, (Math.hypot(rp.getX(i), rp.getY(i)) - PR * RI) / (PR * (RO - RI)), 0.5);
  const ring = new T.Mesh(rg, patch(new T.MeshStandardMaterial({ map: rt, transparent: true, side: T.DoubleSide, fog: false, depthWrite: false, roughness: 1 }), RINGM));
  ring.position.copy(planet.position); ring.rotation.set(1.25, 0.35, 0); worlds.add(ring);
  // more worlds of this system
  const body = (dir, rad, map, atmoC) => {
    const mesh = new T.Mesh(new T.SphereGeometry(rad, 48, 32), patch(new T.MeshStandardMaterial({ map, roughness: 1, fog: false }), WORLD));
    mesh.position.copy(new T.Vector3(...dir).normalize()).multiplyScalar(D); mesh.rotation.set(r() * 3, r() * 3, 0); worlds.add(mesh);
    if (atmoC) { const a = new T.Mesh(new T.SphereGeometry(rad * 1.05, 48, 32), atmoMat(atmoC)); a.position.copy(mesh.position); worlds.add(a); }
    return mesh;
  };
  for (let i = 0; i < 300; i++) r(); // (the draws of the moons' craters, kept: what is placed after stays where it was)
  // layout follows one plane: the sun and the other planets sit on the ecliptic (small discs, far away);
  // the gas giant we orbit keeps its moons in its ring plane
  const ecl = e => { const v = new T.Vector3(sunDir.x * cos(e), sin(e), sunDir.z * cos(e)).applyAxisAngle(sunDir, 0.06); return [v.x, v.y, v.z]; };
  const moonAt = (k, a) => planet.position.clone().add(new T.Vector3(cos(a) * PR * k, sin(a) * PR * k, 0).applyQuaternion(ring.quaternion)).toArray();
  body(moonAt(3.1, 0.7), 230, tex.moon_c);
  body(ecl(2.05), 120, tex.dune_c, vec3(0.9, 0.55, 0.35));
  const ice = body(ecl(-1.25), 95, tex.ice_c, vec3(0.5, 0.8, 1));
  { const g2 = new T.RingGeometry(95 * 1.5, 95 * 1.9, 96, 1), u2 = g2.attributes.uv, p2 = g2.attributes.position; for (let i = 0; i < u2.count; i++) u2.setXY(i, (Math.hypot(p2.getX(i), p2.getY(i)) - 95 * 1.5) / (95 * 0.4), 0.5);
    const r2 = new T.Mesh(g2, ring.material); r2.position.copy(ice.position); r2.rotation.set(1.9, 0.5, 0); worlds.add(r2); }
  body(moonAt(4.4, 3.6), 140, tex.rock_c);
  body(ecl(0.42), 45, tex.moon_c);
  // turn the worlds about the axis, and the planet's rings so their sunlit face shows from the ship, all but edge on: so near a world the near half of a ring tipped
  // any more is seen well off the equator it lies over
  const face = a => { worlds.rotation.z = a; const ax = new T.Vector3(0, 0, 1), c = pdir.clone().negate().applyAxisAngle(ax, a), n = sunDir.clone().addScaledVector(c, -sunDir.dot(c)).normalize().addScaledVector(c, 0.08); ring.quaternion.setFromUnitVectors(ax, n.applyAxisAngle(ax, -a));
    // (the rings lie over the planet's equator, so its bands run along with them; turned about its pole till the great storm is toward the ship)
    const Y = new T.Vector3(0, 1, 0), v = pdir.clone().negate(); planet.quaternion.setFromUnitVectors(Y, n.clone().normalize().negate()); v.applyQuaternion(planet.quaternion.clone().invert()); planet.quaternion.multiply(new T.Quaternion().setFromAxisAngle(Y, Math.atan2(v.x, v.z) - Math.atan2(-cos(1.955), sin(1.955)) + 0.5)); home.copy(planet.quaternion); };
  // the giant turns on its pole, once in five minutes: slow, but its clouds are seen to go by
  const home = planet.quaternion.clone(), qs = new T.Quaternion(), Yp = new T.Vector3(0, 1, 0), spin = t => { planet.quaternion.copy(home).multiply(qs.setFromAxisAngle(Yp, t * TAU / 300)); };
  return { sky, sun, starMat, sunDir, face, spin, moons: [{ mesh: sun, r: 130 }] };
}
const GN = new T.Vector3(0.45, 0.8, 0.4).normalize();
