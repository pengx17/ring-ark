// figures of one stroke that lie in the land itself: a round thing near at hand held against the end of some far line, a tower, the dam's crest, a hung bridge, a
// reach of the river, the axle; or the far star as it passes behind a bar of the end wall. Nothing points to them. Where a circle and a line meet on the screen,
// with nothing between the eye and either, the circle answers; held, the line is drawn as at the gate
import * as T from 'three';
import { R, HW, PI, WATER, P, ORBS, abs, min, max, hypot } from './common.js';
import { riverZ, waterLevel, sites, bridges, LIFT, TD, DAMZ, sag } from './terrain.js';
import { ROPES, SAG } from './ropes.js';
import { stroke } from './stroke.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), KEY = 'ring-ark-eyes', N = 28, line = (f, a, b) => Array.from({ length: N }, (_, i) => f(a + (b - a) * i / (N - 1)));
export const KINDS = ['star', 'tower', 'dam', 'rope', 'river', 'axle'];
// the far lines, each whole from end to end
const lines = () => {
  const out = [], put = (id, pts, w) => out.push({ id, pts, w }, { id, pts: pts.slice().reverse(), w });
  for (const s of sites.filter(s => s.k == 's')) { const a = P(s.t, s.z, s.h + 0.6), b = P(s.t, 0, R - 24.4); put('tower', line(q => V().lerpVectors(a, b, q), 0, 1), 2.6); }
  put('dam', line(z => P(TD + (sag(z) + 1.3) / R, z, WATER + LIFT + 3.7), DAMZ - 58, DAMZ + 50), 4);
  for (const b of ROPES) put('rope', line(u => P(b.t, b.za + (b.zb - b.za) * u, b.h0 + (b.h1 - b.h0) * u - SAG * (b.zb - b.za) * 4 * u * (1 - u)), 0, 1), 1.6);
  const bt = bridges.map(b => b.t).sort((a, b) => a - b), water = t => P(t, riverZ(t), waterLevel(t, riverZ(t)) + 0.3); bt.forEach((t, i) => { const e = i + 1 < bt.length ? bt[i + 1] : bt[0] + 2 * PI; if (t < 2.1 && e > 2.5) return; put('river', line(water, t, e), 12); }); // (not through the gorge, the lake and the dam)
  put('axle', line(z => V(0, 0, z), -27, -HW - 0.6), 4.8);
  return out;
};

// star: {mesh, r}; sight(xy): how far off what is drawn stands at each point of the screen (a promise); done(found): another one drawn
export function eyes(cam, sound, { star, sight, done }) {
  const host = Object.assign(document.createElement('div'), { id: 'eyes' }); host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4'; document.body.append(host);
  const found = new Set((() => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } })()), L = lines(), v = V(), w = V(), q = V();
  const scr = p => { v.copy(p).project(cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, z: v.z }; }, px = (r, d) => r * innerHeight / (2 * d * Math.tan(cam.fov * PI / 360)), inside = s => s.z < 1 && s.x > 0 && s.y > 0 && s.x < innerWidth && s.y < innerHeight;
  let cur = null, st = null, seenArms = [], seen = '', asked = 0, busy = 0, gone = 0, mx = -1, my = -1, held = false, t = 0;
  addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; }); addEventListener('blur', () => st?.drop());
  document.addEventListener('pointerlockchange', () => { const h = !!document.pointerLockElement; if (held && !h) st?.drop(); held = h; });
  const starBar = { pts: [V(), V()], id: 'star' }, starDot = V(); let wall = 0, barPx = 0; // the star, and the great bar of the end wall nearest to it, in to the hub
  const starAt = () => { star.mesh.getWorldPosition(starDot); q.copy(starDot).sub(cam.position); const z = (q.z < 0 ? -1 : 1) * (HW + 0.6), u = (z - cam.position.z) / q.z; if (u < 0) return false; q.multiplyScalar(u); wall = q.length(); q.add(cam.position); const r = hypot(q.x, q.y); if (r < 45 || r > 235) return false;
    const b = Math.atan2(q.x, -q.y), a = Math.round(b / (PI / 8)) * PI / 8, c = r * Math.cos(b - a); starBar.pts[0].set(Math.sin(a) * c, -Math.cos(a) * c, z); starBar.pts[1].set(Math.sin(a) * 14, -Math.cos(a) * 14, z); const s = scr(starBar.pts[0]), o = scr(starDot); barPx = hypot(s.x - o.x, s.y - o.y); return true; };
  // the round things in view near where one looks (x, y), each with the lines whose end it stands before
  const find = (x, y) => { let best = null; const take = c => { if (!best || c.d < best.d) best = c; };
    if (!found.has('star') && starAt()) { const o = scr(starDot), r = px(star.r, starDot.distanceTo(cam.position)), e = scr(starBar.pts[1]), d = hypot(o.x - x, o.y - y); if (inside(o) && inside(e) && d < 110 && barPx < r * 0.8) take({ key: 'star', dot: starDot, r0: star.r, r, d, arms: [starBar], near: wall - 4, star: 1 }); }
    ORBS.forEach((b, i) => { const c = cam.position; if (abs(b.p.x - c.x) > 16 || abs(b.p.y - c.y) > 16 || abs(b.p.z - c.z) > 16) return; const o = scr(b.p); if (!inside(o)) return; const D = b.p.distanceTo(c), r = px(b.r, D), d = hypot(o.x - x, o.y - y); if (r < 9 || r > 130 || d > max(110, r * 3) || best && best.d < d) return;
      const arms = L.filter(l => { if (found.has(l.id)) return false; const s = scr(l.pts[0]); if (s.z > 1 || hypot(s.x - o.x, s.y - o.y) > r * 0.75) return false; const e = scr(l.pts[N - 1]); if (!inside(e) || hypot(e.x - o.x, e.y - o.y) < max(3.5 * r, 90)) return false;
        let out = false; for (const p of l.pts) { const k = scr(p), h = hypot(k.x - o.x, k.y - o.y); if (k.z > 1 || out && h < r * 0.9) return false; if (h > r * 1.1) out = true; } return true; });
      if (arms.length) take({ key: i + ':' + arms.map(l => L.indexOf(l)), dot: b.p, r0: b.r, r, d, arms, near: D - 0.7, far: D + 0.7 }); });
    return best; };
  // truly seen: the whole of the circle, and the whole of each line
  const look = async c => { const o = scr(c.dot), xy = [], lo = [], hi = [], put = (s, a, b = 1e9) => { xy.push(s.x, s.y); lo.push(a); hi.push(b); }; for (const [a, b] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) put({ x: o.x + a * c.r, y: o.y + b * c.r }, c.near, c.far); const arms = c.arms.slice(0, 3);
    for (const l of arms) { let n = 0; for (let i = 0; i < 60 && n < 14; i++) { const u = (i + 0.5) / 60 * (l.pts.length - 1), k = Math.floor(u); w.lerpVectors(l.pts[k], l.pts[min(k + 1, l.pts.length - 1)], u - k); const s = scr(w); if (hypot(s.x - o.x, s.y - o.y) < c.r * 1.15) continue; if (i % 4 && i < 58) continue; const D = w.distanceTo(cam.position); put(s, D - max(3.5, D * 0.045)); n++; } l.n = n; }
    const z = await sight(xy.slice(0, 128)); if (!z) return null; const ok = i => i >= z.length || z[i] > lo[i] && z[i] < hi[i]; for (let i = 0; i < 5; i++) if (!ok(i)) return ''; let at = 5; const good = []; for (const l of arms) { let bad = 0; for (let i = 0; i < l.n; i++) if (!ok(at + i)) bad++; at += l.n; if (!bad) good.push(l); } return good; };
  const end = () => { st?.end(); st = cur = null; };
  const take = (c, arms, key) => { let to = 0; cur = { ...c, key };
    st = stroke(host, cam, { manual: 1, sound, nodes: [c.dot, ...arms.map(a => a.pts[a.pts.length - 1])], edges: arms.map((a, i) => [0, i + 1, a.star ? [a.pts[0]] : a.pts.length > 2 ? a.pts.slice(0, -1) : [a.pts[0]]]), start: 0, r0: c.r0, ring: 1, width: c.r0 * 0.3, length: 1, measure: (p, e) => p.length > 1 ? 1 : e ? e.q : 0, goal: p => p.length == 2 && (to = p[1]),
      onDone: () => { found.add(arms[to - 1].id); try { localStorage.setItem(KEY, JSON.stringify([...found])); } catch (e) {} gone = 3.4; st.fadeOut(3.2); done?.(found); } }); };
  // (for laying them out: is the whole of a line seen from here)
  const vis = async pts => { const xy = [], lo = []; for (let i = 0; i < 24; i++) { const u = (i + 0.5) / 24 * (pts.length - 1), k = Math.floor(u); w.lerpVectors(pts[k], pts[min(k + 1, pts.length - 1)], u - k); const s = scr(w), D = w.distanceTo(cam.position); if (!inside(s)) return false; xy.push(s.x, s.y); lo.push(D - max(3.5, D * 0.045)); } const z = await sight(xy); return z && lo.filter((l, i) => z[i] < l).length == 0; };
  return {
    found, L, scr, find, starAt, vis, get on() { return !!st?.on; }, get key() { return cur ? cur.key : ''; }, get stroke() { return st; }, get current() { return cur; },
    hit(x, y, touch) { if (!st || st.busy) return false; st.point(x, y, touch); return st.near; },
    begin() { st.begin(); }, move(dx, dy) { st?.on && st.move(dx, dy); }, drop() { st?.drop(); },
    frame(dt, active) { t += dt; if (gone > 0 && (gone -= dt) <= 0) end();
      const lock = !!document.pointerLockElement || mx < 0, x = lock ? innerWidth / 2 : mx, y = lock ? innerHeight / 2 : my;
      if (st?.busy) { if (cur.star && !st.done) { starAt(); if (st.on && barPx > 5 * px(star.r, starDot.distanceTo(cam.position))) st.drop(); } }
      else { cam.updateMatrixWorld(); const c = active ? find(x, y) : null;
        if (!c) { seen = ''; if (cur) end(); }
        else { if (!busy && t - asked > 0.12) { asked = t; busy = 1; look(c).then(g => { busy = 0; if (g) { seen = c.key; seenArms = g; } else if (g === '') seen = ''; }, () => { busy = 0; }); }
          const ok = seen == c.key && seenArms.length, key = ok ? c.key + '|' + seenArms.map(a => a.id) : ''; if (key != (cur ? cur.key : '')) { end(); if (key) take(c, seenArms, key); } } }
      if (st) { if (!st.busy && !matchMedia('(pointer: coarse)').matches) st.point(x, y); st.frame(dt); }
    },
  };
}
