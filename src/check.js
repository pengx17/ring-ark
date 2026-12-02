import * as T from 'three';
import { R, HW, TAU, abs, max, min, hypot, floor, wrap } from './common.js';
import { terrain, waterLevel, riverZ, riverW, riverLift, pathZ, sites, bridges, decks, biome, TP, TD, falls, fallC, tribAt, tribSpan, pools, POOLS_ON, TRAILS } from './terrain.js';

// terrain plausibility: every rule is something a real landscape obeys; the report lists how often each is broken and where
const slope = (t, z, d = 1.5) => { const a = (terrain(t + d / R, z) - terrain(t - d / R, z)) / (2 * d), b = (terrain(t, z + d) - terrain(t, z - d)) / (2 * d); return Math.atan(hypot(a, b)) * 57.3; };
const ring = p => ({ t: Math.atan2(p.x, -p.y), z: p.z, h: R - hypot(p.x, p.y) });
const norm = t => ((t % TAU) + TAU) % TAU;
const fmt = (t, z) => `th=${norm(t).toFixed(3)}&z=${z.toFixed(1)}`;

export function terrainCheck(world, veg) {
  const out = [], rule = (name, list, total, limit = 0) => { out.push({ name, n: list.length, total, pass: list.length <= limit, ex: list.slice(0, 4) }); };
  const N = 1440, ts = [...Array(N)].map((_, i) => i / N * TAU);

  // 1 water runs downhill: going downstream (increasing t) the surface may only drop, except where the pump station lifts it
  { const bad = []; for (const t of ts) { const up = riverLift(t + TAU / N) - riverLift(t); if (up > 0.02 && abs(wrap(t - TP)) * R > 6) bad.push(`${fmt(t, riverZ(t))} rises ${up.toFixed(2)}m`); } rule('河水只往低处流（泵站除外）', bad, N); }
  // 2 the river has a bed: the centre line lies below the surface by a real depth, and the banks hold it in
  { const bad = [], spill = []; for (const t of ts) { const rz = riverZ(t), w = riverW(t), wl = waterLevel(t, rz), d = wl - terrain(t, rz);
      if (d < 0.6 && abs(wrap(t - TD)) * R > 8 && abs(wrap(t - TP)) * R > 8) bad.push(`${fmt(t, rz)} depth ${d.toFixed(2)}m`);
      for (const s of [-1, 1]) { const zb = rz + s * (w + 4); if (!(t > 3.07 && t < 3.49) && !(s < 0 && t > TD && t < TD + 0.36) /* (the basin below the dam runs wider on its far side) */ && abs(zb) < HW - 2 && terrain(t, zb) < wl - 0.1 && biome(t, 'marsh') < 0.3 && !(s < 0 && falls.some(f => abs(wrap(t - f.t)) * R < 12))) { spill.push(`${fmt(t, zb)} bank ${(terrain(t, zb) - wl).toFixed(2)}m`); break; } } }
    rule('河道有足够水深（≥0.6m）', bad, N); rule('河岸高于水面（不漫出河道）', spill, N, 6); }
  // 3 the river is never a ditch
  { const bad = []; for (const t of ts) if (riverW(t) * 2 < 9) bad.push(`${fmt(t, riverZ(t))} width ${(riverW(t) * 2).toFixed(1)}m`); rule('河宽 ≥ 9m', bad, N); }
  // 4 the walking path stays dry and walkable
  { const wet = [], steep = []; for (const t of ts) { const z = pathZ(t); if (terrain(t, z) < waterLevel(t, z) + 0.2 && !decks.some(d => abs(wrap(t - d.t)) * R < d.hw + 1)) wet.push(fmt(t, z)); if (slope(t, z) > 32) steep.push(`${fmt(t, z)} ${slope(t, z).toFixed(0)}°`); }
    rule('步道不进水', wet, N); rule("步道坡度 ≤ 32°", steep, N, 10); if (location.search.includes("tall")) console.log("STEEP " + steep.join(" | ")); }
  // 5 villages stand on near-level dry ground
  { const bad = []; for (const s of sites) { const wl = waterLevel(s.t, s.z), sl = slope(s.t, s.z, 4); if (s.h < wl + 0.8 || sl > 8) bad.push(`${fmt(s.t, s.z)} ${s.k} above water ${(s.h - wl).toFixed(1)}m slope ${sl.toFixed(0)}° rz ${riverZ(s.t).toFixed(1)} w ${riverW(s.t).toFixed(1)} pz ${pathZ(s.t).toFixed(1)} h ${[-4, 0, 4].map(q => terrain(s.t, s.z + q).toFixed(1)).join('/')}`); } rule('村落建在干燥平地', bad, sites.length); }
  // 6 bridges span the river and clear the water
  { const bad = []; for (const b of bridges) { const d = decks.find(d => abs(wrap(d.t - b.t)) < 1e-3); const rz = riverZ(b.t), w = riverW(b.t), wl = waterLevel(b.t, rz);
      if (!d) { bad.push(`${fmt(b.t, rz)} no deck`); continue; } if (d.z0 > rz - w || d.z1 < rz + w) bad.push(`${fmt(b.t, rz)} deck ${d.z0.toFixed(0)}..${d.z1.toFixed(0)} river ${(rz - w).toFixed(0)}..${(rz + w).toFixed(0)}`);
      const mid = (d.h0 + d.h1) / 2 + d.arch; if (mid < wl + 2) bad.push(`${fmt(b.t, rz)} clearance ${(mid - wl).toFixed(1)}m`); } rule('桥跨过整条河、桥下净空 ≥ 2m', bad, bridges.length); }
  // 7 lamps on dry ground
  { const bad = []; for (const L of world.lamps) { const p = ring(L.p); if (p.h - 0.2 < waterLevel(p.t, p.z) && terrain(p.t, p.z) < waterLevel(p.t, p.z) && !decks.some(d => abs(wrap(p.t - d.t)) * R < d.hw + 0.5)) bad.push(fmt(p.t, p.z)); } rule('灯不立在水里', bad, world.lamps.length); }
  // 8 trees: on land, not on cliffs too steep to hold soil, broadleaf below the tree line, stands not mixed
  { const wet = [], steep = [], high = [], mix = [], pts = []; let n = 0;
    for (const k of veg.kinds) for (const m of k.list) { const p = ring(new T.Vector3().setFromMatrixPosition(m)), s = new T.Vector3().setFromMatrixScale(m).x; n++;
      const g = terrain(p.t, p.z), wl = waterLevel(p.t, p.z); if (p.h + 0.1 < wl + 0.25 && g < wl) wet.push(fmt(p.t, p.z));
      const sl = slope(p.t, p.z); if (s > 0.6 && sl > 42) steep.push(`${fmt(p.t, p.z)} ${sl.toFixed(0)}° ${k.pine ? 'pine' : 'broadleaf'}`);
      if (!k.pine && biome(p.t, 'alpine') > 0.5 && g > 26) high.push(`${fmt(p.t, p.z)} broadleaf at ${g.toFixed(0)}m`);
      if (s > 0.6) pts.push([p.t, p.z, !!k.pine]); }
    pts.sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < pts.length; i++) for (let j = i + 1; j < pts.length && (pts[j][0] - pts[i][0]) * R < 3.5; j++) if (pts[i][2] != pts[j][2] && hypot((pts[j][0] - pts[i][0]) * R, pts[j][1] - pts[i][1]) < 3.5) { mix.push(fmt(pts[i][0], pts[i][1])); break; }
    rule('树不长在水里', wet, n); rule('大树不长在 >42° 的陡坡', steep, n, floor(n * 0.01)); rule('雪线以上没有阔叶树', high, n); rule('针叶林、阔叶林不混杂（3.5m 内）', mix, n, floor(n * 0.02)); }
  // 8b side streams: the surface only drops toward the river, and the bed lies below the stream's banks
  { const up = [], over = []; let n = 0; for (const f of falls) { const [zs, z0_] = tribSpan(f), z0 = POOLS_ON && f === falls[0] ? pools()[0].z - 4 : z0_; /* (below, the basins have rims of their own) */ let prev = -1e9; for (let z = zs + 0.25; z < z0; z += 0.5) { n++; const lv = tribAt(f, z); if (lv == null) continue; if (lv > prev + 0.01 && prev > -1e9) up.push(`${fmt(f.t, z)} +${(lv - prev).toFixed(2)}m`); prev = lv;
      const t = f.t + fallC(f, z) / R, g = terrain(t, z), side = min(terrain(t + 4 / R, z), terrain(t - 4 / R, z)); const nearStep = [-1.2, -0.6, 0.6, 1.2].some(q => (tribAt(f, z + q) ?? lv) != lv); if (z < z0 - 4 && !nearStep && (g > lv - 0.3 || side < lv + 0.2)) over.push(`${fmt(t, z)} bed ${(g - lv).toFixed(1)} bank ${(side - lv).toFixed(1)}`); } }
    rule('支流水面只往河的方向下降', up, n); rule('支流河床低于水面、两岸高于水面', over, n, floor(n * 0.03)); }
  // 8c mountain trails: walkable all the way, dry, and reaching a summit well above the valley
  { const steep = [], wet = []; let n = 0; for (const tr of TRAILS) for (let k = 1; k < tr.pts.length; k++) { n++; const [t0, z0] = tr.pts[k - 1], [t1, z1] = tr.pts[k], g0 = terrain(t0, z0), g1 = terrain(t1, z1), L = hypot(wrap(t1 - t0) * R, z1 - z0), a = Math.atan(abs(g1 - g0) / max(L, 0.1)) * 57.3;
      if (a > 40) steep.push(`${fmt(t1, z1)} ${a.toFixed(0)}°`); if (g1 < waterLevel(t1, z1) + 0.2) wet.push(fmt(t1, z1)); }
    rule(`山路坡度 ≤ 40°，陡段铺石阶（${TRAILS.length} 条，最高爬升 ${TRAILS.length ? max(...TRAILS.map(tr => tr.summit[2] - tr.pts[0][2])).toFixed(0) : 0}m）`, steep, n, floor(n * 0.01)); rule('山路不进水', wet, n); }
  // 9 relief: the land is not just flat floor and mountains; count how much of the valley sits at intermediate heights and slopes
  { const hb = [0, 0, 0, 0]; let c = 0; for (const t of ts) for (let z = -HW + 4; z < HW - 4; z += 6) { const h = terrain(t, z) - waterLevel(t, riverZ(t)); if (h < 0) continue; c++; hb[h < 2 ? 0 : h < 8 ? 1 : h < 20 ? 2 : 3]++; }
    const mid = (hb[1] + hb[2]) / c; out.push({ name: '中间高度（高于河面 2–20m）占陆地比例 ≥ 35%', n: Math.round(mid * 100), total: 100, pass: mid >= 0.35, ex: [`<2m ${(hb[0] / c * 100).toFixed(0)}%  2–8m ${(hb[1] / c * 100).toFixed(0)}%  8–20m ${(hb[2] / c * 100).toFixed(0)}%  >20m ${(hb[3] / c * 100).toFixed(0)}%`] }); }
  return out;
}
export const reportText = rs => rs.map(r => `${r.pass ? 'PASS' : 'FAIL'} ${r.name}: ${r.n}/${r.total}${r.ex.length ? '  e.g. ' + r.ex.join(' | ') : ''}`).join('\n');
