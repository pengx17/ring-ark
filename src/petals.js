// the petals: when the figure is drawn every tree bursts into blossom, and a cloud of petals leaps from each crown and drifts down; some rise to the middle of the
// drum and wheel about the star. After that a few fall from every tree, for good
import * as T from 'three';
import { Fn, float, vec3, vec4, uniform, attribute, positionGeometry, cameraPosition, cameraViewMatrix, varying, normalize, cross, length, sin, cos, exp, fract, floor, mix, max, min, clamp, smoothstep, select, abs, mod, sign } from 'three/tsl';
import { R, HW, LOW, U, rng } from './common.js';
import { POOL } from './terrain.js';

export function petals(scene, homes) { // homes: [x, y, z, r], the middle of each crown and how broad it is
  const r = rng(909), NT = homes.length, per = LOW ? 1 : 11, NO = LOW ? 1500 : 22000, NC = LOW ? 700 : 8000, n = NT * per + NO + NC, g = new T.InstancedBufferGeometry(), base = new T.BufferGeometry(), O = [[0, -1], [0.5, -0.35], [0.6, 0.25], [0.28, 0.92], [0, 0.68], [-0.28, 0.92], [-0.6, 0.25], [-0.5, -0.35]], h = new Float32Array(n * 4), q = new Float32Array(n * 4);
  base.setAttribute('position', new T.Float32BufferAttribute(O.flatMap(([x, y]) => [x, y, 0]), 3)); base.setIndex(Array.from({ length: 6 }, (_, i) => [0, i + 1, i + 2]).flat()); /* (a petal, its tip cleft) */ g.index = base.index; g.setAttribute('position', base.attributes.position); g.instanceCount = n;
  const I = []; for (let i = 0; i < NO; i++) { const c = homes[Math.floor(r() * NT)], a = r() + r() + r() - 1.5; I.push([c[0], c[1], c[2], -(50 + 17 * a), r(), r(), r(), r()]); } for (let i = 0; i < NC; i++) I.push([0, 0, 0, 1000, r(), r(), r(), r()]);
  const tr = []; for (let i = 0; i < NT * per; i++) { const c = homes[i % NT]; tr.push([c[0], c[1], c[2], c[3], r(), r(), r(), r()]); } const own_ = q => (q[4] * 7.13 + q[5] * 3.7) % 1, few = tr.filter(q => own_(q) < 0.22); I.push(...few, ...tr.filter(q => own_(q) >= 0.22)); const rest = NO + NC + few.length; // (first those that are always there; the others are only of the burst)
  I.forEach((c, i) => { h.set(c.slice(0, 4), i * 4); q.set(c.slice(4), i * 4); });
  g.setAttribute('h', new T.InstancedBufferAttribute(h, 4)); g.setAttribute('q', new T.InstancedBufferAttribute(q, 4));
  const uT = uniform(1e4), m = new T.MeshBasicNodeMaterial({ side: T.DoubleSide, fog: false }); m.aoK = 0;
  const place = Fn(() => {
    const a = attribute('h', 'vec4'), k = attribute('q', 'vec4'), up = vec3(normalize(a.xy.negate()), 0).toVar(), e = cross(up, vec3(0, 0, 1)).toVar(), own = fract(k.x.mul(7.13).add(k.y.mul(3.7)));
    const wrapA = mod(a.x.atan(a.y.negate()).sub(POOL.t).add(Math.PI), 2 * Math.PI).sub(Math.PI).toVar(), t = uT.sub(abs(wrapA).div(Math.PI).mul(2.3)).sub(k.w.mul(0.6)).toVar(); // (how long since its tree burst open)
    // falling: thrown out of the crown, then down, over and over for a few of them
    const th = k.x.mul(6.283), cy = k.y.mul(1.7).sub(0.5), rad = max(0.2, float(1).sub(cy.mul(cy))).sqrt(), dir = e.mul(cos(th).mul(rad)).add(vec3(0, 0, 1).mul(sin(th).mul(rad))).add(up.mul(cy));
    const lift0 = k.y.mul(k.w).mul(17).add(2.5), drop = k.z.mul(8).add(6), fallT = drop.div(k.w.mul(0.35).add(0.55)).add(lift0.mul(0.75)), c = max(t, 0), turn = floor(c.div(fallT)), s = c.sub(turn.mul(fallT)), first = turn.lessThan(0.5);
    const out = select(first, float(1).sub(exp(s.mul(-2.4))).mul(k.z.mul(0.9).add(0.75)), k.z.mul(0.35).add(0.55)), fs = max(s.sub(select(first, float(0.7), float(0))), 0), wob = sin(s.mul(k.y.mul(1.2).add(1.1)).add(k.x.mul(40)));
    const fall = a.xyz.add(e.mul(select(first, sign(wrapA).mul(float(1).sub(exp(s.mul(-0.9)))).mul(k.x.mul(9).add(3)), float(0)))).add(dir.mul(abs(a.w)).mul(out)).add(up.mul(select(first, lift0.mul(float(1).sub(exp(s.mul(-1.5)))), float(0)))).sub(up.mul(fs.mul(drop.add(select(first, lift0, float(0))).div(fallT)))).add(e.mul(wob.mul(0.8).add(fs.mul(0.35)))).add(vec3(0, 0, 1).mul(cos(s.mul(1.3).add(k.y.mul(30))).mul(0.7)));
    const live = select(first, float(1), select(own.lessThan(0.22), float(1), float(0))).mul(smoothstep(0, 0.25, s)).mul(smoothstep(0, 1.2, fallT.sub(s)));
    // wheeling about the star
    const rise = smoothstep(0, 11, t.sub(k.z.mul(5))), ang = a.y.atan(a.x).add(k.x.mul(1.2)).add(uT.mul(float(2.2).div(abs(a.w)).add(0.03)).mul(rise)), rr = mix(length(a.xy), abs(a.w).add(sin(uT.mul(0.4).add(k.y.mul(40))).mul(1.5)), rise), zz = mix(a.z, k.y.add(k.w).sub(1).mul(7).add(cos(ang.sub(1.1)).mul(abs(a.w)).mul(0.34)), rise);
    const ring = vec3(cos(ang).mul(rr), sin(ang).mul(rr), zz), isRing = a.w.lessThan(0);
    // and all about the one who looks: a box of air that goes with the eye, full of petals on the wind (its own coordinates: along the ring, across it, and up)
    const BOX = float(46), ce = U.uEye, ca_ = ce.x.atan(ce.y.negate()), ch = float(R).sub(length(ce.xy)), gust = sin(uT.mul(0.5)).mul(0.5).add(1), isCam = a.w.greaterThan(500), mv = vec3(uT.mul(1.5).add(sin(uT.mul(k.x.mul(0.8).add(0.5)).add(k.y.mul(30))).mul(1.6)), uT.mul(0.5).add(cos(uT.mul(k.z.mul(0.7).add(0.4)).add(k.x.mul(30))).mul(1.6)), uT.mul(k.w.mul(0.5).add(0.75)).negate());
    const rel = fract(k.xyz.mul(vec3(1, 1, 1)).add(mv.div(BOX)).sub(vec3(ca_.mul(R), ce.z, ch).div(BOX))).sub(0.5).mul(BOX), hh = float(R).sub(ch.add(rel.z)), aa = ca_.add(rel.x.div(R)), near = vec3(sin(aa).mul(hh), cos(aa).negate().mul(hh), ce.z.add(rel.y)), nearK = select(own.lessThan(mix(float(0.1), float(1), exp(max(uT.sub(7), 0).mul(-0.1)))), float(1), float(0)).mul(smoothstep(0.3, 2.2, uT)).mul(smoothstep(23, 17, length(rel))).mul(select(length(ce.xy).lessThan(R + 1).and(abs(ce.z).lessThan(HW)), float(1), float(0)));
    const p = select(isCam, near, select(isRing, ring, fall)).toVar(), d = length(p.sub(cameraPosition)), alive = select(isCam, nearK, select(isRing, smoothstep(0, 0.6, t), live));
    const size = max(select(isCam, float(0.048), float(0.09)).add(k.z.mul(0.045)), d.mul(select(isRing, float(0.0034), mix(float(0.0012), float(0.0046), exp(max(t, 0).mul(-0.12)))))).mul(alive).mul(smoothstep(0.6, 2.4, d));
    const sp = uT.mul(k.x.mul(2.4).add(0.8)).add(k.y.mul(60)), ca = cos(sp), sa = sin(sp), tip = abs(cos(sp.mul(1.7).add(k.z.mul(20)))).mul(0.75).add(0.25), gx = positionGeometry.x, gy = positionGeometry.y.mul(tip);
    const X = vec3(cameraViewMatrix[0].x, cameraViewMatrix[1].x, cameraViewMatrix[2].x), Y = vec3(cameraViewMatrix[0].y, cameraViewMatrix[1].y, cameraViewMatrix[2].y);
    return p.add(X.mul(gx.mul(ca).sub(gy.mul(sa))).mul(size)).add(Y.mul(gx.mul(sa).add(gy.mul(ca))).mul(size)); });
  m.positionNode = place();
  m.colorNode = Fn(() => { const k = varying(attribute('q', 'vec4')); return vec4(mix(vec3(0.80, 0.30, 0.43), vec3(0.98, 0.66, 0.75), k.z).mul(k.w.mul(0.25).add(0.85)), 1); })();
  const mesh = new T.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; scene.add(mesh);
  return { mesh, n, set(t) { uT.value = t; mesh.visible = t > -0.2; g.instanceCount = t > 45 ? rest : n; } };
}
