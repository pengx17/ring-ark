// the door in the hub of the front wheel: eight petals, shut a round boss like a great button, open turned back on their rim one after another, as a lotus opens
import * as T from 'three';
import { uniform, uv, vec3, vec4, float, mix, smoothstep, abs, sin, fwidth } from 'three/tsl';
import { brassRay } from './tsl.js';
import { HW, TAU } from './common.js';
const RP = 21.6, N = 8, HA = TAU / N / 2, glow = uniform(0);

// painted by uv: x the share of the radius, y across the petal
export const hatchPaint = () => {
  const r = uv().x.mul(RP), a = abs(uv().y.sub(0.5)).mul(2), ed = r.mul(sin(a.oneMinus().mul(HA))); // (ed: how far from the petal's side)
  const w = fwidth(r).max(0.04).mul(0.8), B = (x, e) => smoothstep(float(e).sub(w), float(e).add(w), x), t = r.sub(6.6).div(12.2).clamp(0, 1), leaf = smoothstep(-0.03, 0.03, t.oneMinus().pow(0.62).mul(0.74).sub(a)).mul(B(r, 6.6)); // (a lighter pointed leaf within each petal)
  const seam = B(ed, 0.55).oneMinus(), rim = B(r, RP - 1.15), boss = B(r, 5.6).oneMinus(), ringE = B(abs(r.sub(6.1)), 0.5).oneMinus();
  const gold = seam.max(rim).max(ringE), q = brassRay().toVar();
  return { color: () => { const enamel = mix(mix(vec3(0.006, 0.10, 0.105), vec3(0.003, 0.052, 0.062), smoothstep(6, RP, r)), mix(vec3(0.03, 0.22, 0.20), vec3(0.012, 0.15, 0.145), t), leaf), metal = mix(vec3(0.12, 0.07, 0.026), vec3(0.42, 0.27, 0.10), smoothstep(-0.5, 0.8, q.x)); return vec4(mix(mix(enamel, metal, gold), metal.mul(1.35).add(vec3(0.05, 0.034, 0.012)), boss), 1); },
    emissive: () => { const gl = smoothstep(0.35, 0.97, q.y).pow(2), m = gold.max(boss); return vec3(1, 0.76, 0.36).mul(m).mul(gl.mul(0.5).add(0.05)).add(vec3(0.012, 0.095, 0.09).mul(m.oneMinus()).mul(smoothstep(4, RP, r).oneMinus().mul(0.6).add(0.15)))
      .add(vec3(0.6, 0.95, 0.85).mul(m.oneMinus()).mul(gl).mul(0.035)).add(mix(vec3(1.0, 0.72, 0.3), vec3(1, 0.85, 0.55), boss).mul(glow).mul(boss.mul(0.9).add(gold.mul(0.45)).add(smoothstep(4, 17, r).oneMinus().mul(0.2)))); } };
};

function petal() { // a domed sector, laid from its hinge (x 0) in to the middle (x -RP); a back a little behind it
  const nr = 12, na = 8, pos = [], uvs = [], idx = [];
  for (const back of [0, 1]) for (let i = 0; i <= nr; i++) for (let j = 0; j <= na; j++) { const r = RP * i / nr, a = (j / na * 2 - 1) * HA; pos.push(r * Math.cos(a) - RP, r * Math.sin(a), 4.2 * (1 - (r / RP) ** 2) - back * 0.7); uvs.push(i / nr, j / na); }
  const M = (nr + 1) * (na + 1); for (const back of [0, 1]) for (let i = 0; i < nr; i++) for (let j = 0; j < na; j++) { const p = back * M + i * (na + 1) + j, q = p + na + 1; back ? idx.push(p, p + 1, q, p + 1, q + 1, q) : idx.push(p, q, p + 1, p + 1, q, q + 1); }
  const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}

// set(k, warm): k 0 shut to 1 open; warm: how much it glows
export function hatch(scene, mat) {
  const G = petal(), hinges = [], arms = [];
  for (let k = 0; k < N; k++) { const a = new T.Group(), h = new T.Group(), m = new T.Mesh(G, mat); a.rotation.z = k * TAU / N + HA; h.position.x = RP; h.add(m); a.add(h); a.position.z = HW + 52 + 1.2; scene.add(a); hinges.push(h); arms.push(a); m.castShadow = m.receiveShadow = false; }
  const set = (k, warm = 0, press = 0) => { glow.value = warm; for (const a of arms) { a.scale.setScalar(1 - 0.07 * press); a.position.z = HW + 53.2 - 3 * press; } /* (pressed, it goes in a little, as a button does) */ hinges.forEach((h, i) => { const u = Math.max(0, Math.min(1, k * 1.45 - i / N * 0.45)), e = u * u * (3 - 2 * u), o = e + 0.06 * Math.sin(Math.PI * Math.min(1, u)) * u; h.rotation.y = o * 1.95; }); };
  set(1); return { set };
}
