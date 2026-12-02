// The sun in the middle of the drum: a small star hung free on the axis inside its turning bronze rings. A boiling skin, darker toward the limb; a crown of
// streamers; arches of fire that rise from the limb and fade; motes drawn round it; rings that take its light on the side that faces it, with a light running round each
import * as T from 'three';
import { Fn, float, vec2, vec3, vec4, uv, attribute, uniform, positionLocal, positionWorld, positionGeometry, normalWorld, cameraPosition, cameraWorldMatrix, normalize, dot, length, atan, sin, cos, pow, exp, max, min, abs, mix, smoothstep, fract, floor, clamp } from 'three/tsl';
import { R, PI, TAU, U, rng, setColor, patch, cos as cs, sin as sn, max as mx, hypot } from './common.js';
import { vn } from './tsl.js';
import { pointQuads, inst, disc } from './tsl_props.js';

const RS = 7, CR = 52; // its radius; how far out its crown reaches
const tm = U.uTime;
const fb = p => vn(p).mul(0.55).add(vn(p.mul(2.1).add(5.2)).mul(0.3)).add(vn(p.mul(4.3).add(9.7)).mul(0.15));
const day = v => new T.Color(...v);

export function buildSun(scene, anim) {
  const OFF = (new URLSearchParams(location.search).get('sunoff') || '').split(',');
  const add = (g, m, o = {}) => { const x = new T.Mesh(g, m); Object.assign(x, o); scene.add(x); return x; };
  const glow = (o = {}) => { const m = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, fog: false, side: T.DoubleSide, ...o }); m.aoK = 0; return m; };

  // the skin: cells of light that well up, part and sink, drifting faster at the waist; long bright veins; a few dark spots. It dims and reddens to its limb
  { const m = new T.MeshBasicNodeMaterial({ fog: false }); m.aoK = 0;
    m.colorNode = Fn(() => { const n = normalize(positionGeometry), a = tm.mul(0.035).mul(n.z.mul(n.z).mul(-0.4).add(1)), c = cos(a), s = sin(a), q = vec3(n.x.mul(c).sub(n.y.mul(s)), n.x.mul(s).add(n.y.mul(c)), n.z).toVar();
      const w = vec3(vn(q.mul(3).add(tm.mul(0.06))), vn(q.mul(3).add(17).sub(tm.mul(0.05))), vn(q.mul(3).add(31).add(tm.mul(0.04)))).sub(0.5).mul(0.9).toVar(), big = fb(q.mul(2.6).add(w)).toVar(), cell = vn(q.mul(11).add(w.mul(2.5)).add(vec3(0, 0, tm.mul(0.16)))).toVar(), fine = vn(q.mul(24).sub(vec3(tm.mul(0.22), 0, 0)));
      const vein = abs(fb(q.mul(4.2).add(w.mul(1.6)).sub(tm.mul(0.03))).sub(0.5)).mul(9).oneMinus().max(0), spot = smoothstep(0.7, 0.8, vn(q.mul(2.1).add(71))), h = big.mul(0.55).add(cell.mul(0.3)).add(fine.mul(0.15)).sub(0.5).mul(1.9).add(0.5).clamp(0, 1).toVar();
      const mu = max(dot(normalize(positionWorld), normalize(cameraPosition.sub(positionWorld))), 0).toVar();
      const hot = mix(mix(vec3(1.15, 0.2, 0.015), vec3(2.6, 0.85, 0.1), smoothstep(0.12, 0.5, h)), vec3(5.2, 3.1, 1.05), smoothstep(0.5, 0.95, h)).add(vec3(2.6, 1.5, 0.5).mul(vein.mul(vein))).mul(mix(1, 0.3, spot));
      return vec4(hot.mul(mix(vec3(0.62, 0.36, 0.2), vec3(1), pow(mu, 0.55))), 1); })();
    add(new T.SphereGeometry(RS, 64, 40), m); }

  // the crown: a soft glow with streamers that lick outward, longer in some quarters than others, never still
  { const cr = glow(); cr.positionNode = cameraWorldMatrix.mul(vec4(positionGeometry.xy.mul(2 * CR), 0, 0)).xyz; // (it always faces the eye)
    cr.colorNode = Fn(() => { const p = uv().sub(0.5).mul(2 * CR / RS), r = length(p).toVar(), d = p.div(max(r, 1e-3)).toVar(), e = r.sub(1).max(0).toVar(), far = float(CR / RS);
      const fl = fb(vec3(d.mul(2.3), r.mul(0.35).sub(tm.mul(0.14)))).toVar(), ray = fb(vec3(d.mul(6.5), r.mul(0.12).sub(tm.mul(0.05)).add(40))).toVar(), lobe = vn(vec3(d.mul(1.5), tm.mul(0.03))).toVar();
      const aw = smoothstep(50, 210, length(cameraPosition)).toVar(); // (from the land it is the sun: it dazzles)
      const inner = exp(e.mul(mix(float(-2.6), float(-1.5), aw))).mul(mix(float(1.25), float(4.2), aw)), tongues = smoothstep(0.34, 0.78, fl.add(exp(e.mul(-1.3)).mul(0.28)).sub(e.mul(0.09))).mul(exp(e.mul(-1.05))), rays = pow(smoothstep(0.36, 0.8, ray), 1.7).mul(exp(e.mul(mix(float(-1.5), float(-0.72), lobe)).mul(aw.mul(-0.5).add(1)))).mul(aw.mul(1.1).add(0.5)), haze = exp(e.mul(mix(float(-0.95), float(-0.6), aw))).mul(aw.mul(0.5).add(0.14));
      const k = smoothstep(far, far.mul(0.55), r).mul(smoothstep(0.86, 1.0, r)), col = vec3(1.5, 0.95, 0.42).mul(inner).add(vec3(1.7, 0.66, 0.16).mul(tongues)).add(vec3(1.4, 0.82, 0.36).mul(rays)).add(vec3(1, 0.62, 0.3).mul(haze));
      return vec4(col.mul(k), 1); })();
    if (!OFF.includes('crown')) add(new T.PlaneGeometry(1, 1), cr, { renderOrder: 4, frustumCulled: false }); }

  // arches of fire on its limb: each grows, hangs, breaks and fades, in its own time
  { const r = rng(8086), pos = [], at = [], id = [], N = 46, M = 6, A = new T.Vector3(), B = new T.Vector3(), C = new T.Vector3(), q = new T.Vector3();
    for (let k = 0; k < 14; k++) { A.set(r() - 0.5, r() - 0.5, r() - 0.5).normalize(); B.set(r() - 0.5, r() - 0.5, r() - 0.5).cross(A).normalize(); C.crossVectors(A, B); const span = 0.16 + 0.28 * r(), hgt = 1.2 + 3.4 * r() * r(), tw = (r() - 0.5) * 0.5, ph = r(), strands = 2 + Math.floor(r() * 2);
      for (let s_ = 0; s_ < strands; s_++) { const b0 = pos.length / 3, hs = hgt * (1 - 0.2 * s_), sp = span * (1 - 0.12 * s_);
        for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) { const u = i / N, a = (u - 0.5) * 2 * sp, h = Math.sin(u * PI), w = (0.11 + 0.1 * h) * 1.5, an = j / M * TAU, off = tw * h * 0.4; q.copy(A).multiplyScalar(cs(a)).addScaledVector(B, sn(a)).addScaledVector(C, off).normalize().multiplyScalar(RS - 0.15 + hs * Math.pow(h, 0.8)); q.addScaledVector(C, cs(an) * w).addScaledVector(A, sn(an) * w); pos.push(q.x, q.y, q.z); at.push(u, ph, s_, j / M); if (i < N && j < M) { const e = b0 + i * (M + 1) + j; id.push(e, e + 1, e + M + 1, e + 1, e + M + 2, e + M + 1); } } } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('aArc', new T.Float32BufferAttribute(at, 4)); g.setIndex(id); g.computeVertexNormals();
    const m = glow({ side: T.FrontSide }), ar = attribute('aArc', 'vec4'), life = fract(tm.mul(0.028).add(ar.y)), grow = smoothstep(0, 0.35, life);
    m.positionNode = Fn(() => { const p = positionGeometry, l = length(p); return p.div(l).mul(mix(float(RS - 0.6), l, grow)); })();
    m.colorNode = Fn(() => { const n = vn(vec3(ar.x.mul(7).sub(tm.mul(0.5)), ar.y.mul(60).add(ar.z.mul(9)), tm.mul(0.12))), f = smoothstep(0.02, 0.2, life).mul(smoothstep(0.98, 0.62, life)), brk = smoothstep(0.62, 1, life); return vec4(vec3(2.6, 0.9, 0.2).mul(n.mul(1.2).add(0.35)).mul(smoothstep(brk.mul(0.8), brk.mul(0.8).add(0.25), n)).mul(f), 1); })();
    if (!OFF.includes('arch')) add(g, m, { renderOrder: 5 }); }

  // motes: sparks drawn round it in a shallow swirl, brightest near
  { const n = 420, r = rng(313), a = new Float32Array(n * 4), b = new Float32Array(n * 4); for (let i = 0; i < n; i++) { const t = r() * TAU, rad = RS + 1.2 + 17 * Math.pow(r(), 1.6); a.set([rad, t, (r() - 0.5) * 0.9, r()], i * 4); b.set([(r() - 0.5) * 1.6, r() * TAU, 0.5 + r(), r()], i * 4); }
    const A = inst(a, 4), B = inst(b, 4), th = A.y.add(tm.mul(1.5).div(A.x.mul(0.55)).mul(B.z)), inc = B.x, px = cos(th).mul(A.x), py = sin(th).mul(A.x), z = A.z.mul(2.2).add(sin(tm.mul(0.4).add(B.y)).mul(0.6));
    const p = vec3(px, py.mul(cos(inc)).sub(z.mul(sin(inc))), py.mul(sin(inc)).add(z.mul(cos(inc)))), tw = sin(tm.mul(B.z.mul(2)).add(B.y.mul(7))).mul(0.4).add(0.6);
    const s = pointQuads(n, { at: p, px: mix(float(1.6), float(4.4), B.w), blending: T.AdditiveBlending, color: vec4(vec3(2.6, 1.25, 0.36).mul(smoothstep(0.5, 0.0, disc())).mul(tw).mul(exp(A.x.sub(RS).mul(-0.09))), 1) }); s.renderOrder = 6; if (!OFF.includes('motes')) scene.add(s); }

  // the rings: bronze, lit by it on their inner side; graduated like an astronomer's, the marks glowing, and a light that runs round each
  const ringMat = patch(new T.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.0, color: 0xffffff }), { key: 'sunRing', tsl: { emissive: () => Fn(() => { const p = positionWorld, d = length(p), l = max(dot(normalWorld, p.div(d).negate()), 0), rim = pow(float(1).sub(abs(dot(normalWorld, normalize(cameraPosition.sub(p))))), 3), a = attribute('aRing', 'vec3'), run = fract(a.x.sub(tm.mul(0.05)).add(a.y)), tail = pow(run, 9).mul(a.z);
    return vec3(1.0, 0.46, 0.13).mul(l.mul(l.mul(0.6).add(0.4)).mul(float(150).div(d.mul(d).add(40)))).add(vec3(0.5, 0.24, 0.08).mul(rim).mul(0.5)).add(vec3(3.2, 1.7, 0.55).mul(a.z.mul(0.35).add(tail.mul(2)))); })() } });
  const tag = (g, u, ph, k) => { const p = g.attributes.position, o = new Float32Array(p.count * 3); for (let i = 0; i < p.count; i++) o.set([u ? u(p.getX(i), p.getY(i)) : Math.atan2(p.getY(i), p.getX(i)) / TAU + 0.5, ph, k], i * 3); g.setAttribute('aRing', new T.BufferAttribute(o, 3)); return g; };
  const rings = [[12.5, 0.62, 0.21, 0.4], [17.2, 0.78, -0.15, 1.2], [21.6, 0.95, 0.1, 2.3]].map(([rad, w, sp, ph], i) => { const g = new T.Group(), parts = [];
    { const sh = [[-w, -0.16], [w, -0.16], [w, 0.16], [w * 0.55, 0.16], [w * 0.45, 0.28], [-w * 0.45, 0.28], [-w * 0.55, 0.16], [-w, 0.16], [-w, -0.16]], b = new T.LatheGeometry(sh.map(([y, x]) => new T.Vector2(rad + x, y)), 160); b.rotateX(PI / 2); parts.push(tag(setColor(b.toNonIndexed(), [0.2, 0.125, 0.058]), null, ph, 0)); } // a band: a flat hoop with a raised spine outside
    const nt = [72, 96, 120][i]; for (let k = 0; k < nt; k++) { const a = k / nt * TAU, big = k % 6 == 0, t = new T.BoxGeometry(0.14, big ? 0.12 : 0.1, big ? w * 1.5 : w * 0.7).toNonIndexed(); t.translate(0, -(rad - 0.19), 0); t.rotateZ(a); parts.push(tag(setColor(t, [0.3, 0.16, 0.05]), () => a / TAU % 1, ph, 1)); } // the marks, on its inner face
    for (const s of [0, 1]) { const b = new T.CylinderGeometry(0.42, 0.42, 1.5, 12).toNonIndexed(); b.translate(0, s ? rad + 0.5 : -rad - 0.5, 0); parts.push(tag(setColor(b, [0.16, 0.1, 0.05]), null, ph, 0)); } // the pivots
    for (const p of parts) { if (p.attributes.uv) p.deleteAttribute('uv'); } const tot = parts.reduce((n, p) => n + p.attributes.position.count, 0), out = new T.BufferGeometry(); for (const nm of ['position', 'normal', 'color', 'aRing']) { const o = new Float32Array(tot * 3); let k = 0; for (const p of parts) { o.set(p.attributes[nm].array, k); k += p.attributes[nm].array.length; } out.setAttribute(nm, new T.BufferAttribute(o, 3)); }
    const me = new T.Mesh(out, ringMat); g.add(me); if (!OFF.includes('rings')) scene.add(g); return { g, sp, ph }; });
  anim.push(t => { for (const k of rings) k.g.rotation.set(k.ph + t * k.sp, k.ph * 2 + t * k.sp * 0.7, t * k.sp * 0.4); });
}
