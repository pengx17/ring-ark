// figures of one stroke that lie in the land itself, where things near and far fall into line for one who stands in the right place. Nothing points to them.
// Where the parts of one meet on the screen and are seen, its dot answers the eye; held, the line is drawn as at the gate
import * as T from 'three';
import { R, HW, TAU, PI, P, abs, min, max, hypot } from './common.js';
import { riverZ, waterLevel, terrain, sites, TD, GINKGO } from './terrain.js';
import { SITE } from './beetle.js';
import { stroke } from './stroke.js';

const V = (x = 0, y = 0, z = 0) => new T.Vector3(x, y, z), KEY = 'ring-ark-eyes', N = 28;
const line = (f, a, b) => Array.from({ length: N }, (_, i) => f(a + (b - a) * i / (N - 1)));
const water = t => P(t, riverZ(t), waterLevel(t, riverZ(t)) + 0.4);

// a figure: dot (its middle), r0 (its radius, metres), px (how small and large the dot may stand on the screen), arms: the lines that leave it, each with the id it counts
// as. fit(k): does it hold together from here; an arm with `far` is a line of the land beyond the dot, taken up where it comes out from behind it
const figures = (moons, lamps) => {
  const out = [];
  { out.push({ dot: V(), r0: 7.6, px: [12, 70], slack: 30, /* the sun, and the axle to the hub of the end wall */ arms: [{ id: 'axle', pts: line(z => V(0, 0, z), -27, -HW - 0.6) }] }); }
  { const c = water(3.185), e = [P(2.9, 0, 45), P(3.47, -8, 45), P(3.13, -52, 45), P(3.13, 56, 45)]; // the lake, seen from where it looks round; over the dam and down the river to the bridge
    out.push({ dot: c, r0: 50, px: [26, 150], slack: 30, fit: k => { const s = e.map(k.scr), a = hypot(s[0].x - s[1].x, s[0].y - s[1].y), b = hypot(s[2].x - s[3].x, s[2].y - s[3].y); return b > 1 && a / b > 0.74 && a / b < 1.3; }, arms: [{ id: 'lake', pts: line(water, TD - 0.02, 4.79) }] }); }
  { const g = P(GINKGO.t, GINKGO.z, terrain(GINKGO.t, GINKGO.z) + 27); // the great ginkgo, and the river as it comes out from behind its crown
    out.push({ dot: g, r0: 25, px: [26, 230], slack: 34, arms: [[1.34, 0.06], [1.52, 2.05]].map(([a, b]) => ({ id: 'ginkgo', far: Array.from({ length: 120 }, (_, i) => water(a + (b - a) * i / 119)), pts: line(() => V(), 0, 1) })) }); }
  { const s = P(SITE.t, SITE.z, terrain(SITE.t, SITE.z) + 3.95); // the little ship, and the river as it comes out from behind it
    out.push({ dot: s, r0: 4.1, px: [14, 130], slack: 9, arms: [{ id: 'ship', far: Array.from({ length: 120 }, (_, i) => water(1.0 - i / 119 * 0.94)), pts: line(() => V(), 0, 1) }] }); }
  { const up = sites.filter(s => s.k == 's').map(s => { const a = P(s.t, s.z, s.h + 1), b = P(s.t, 0, R - 24.4); return line(q => V().lerpVectors(a, b, q), 0, 1); }), arm = { id: 'lamp', pts: line(() => V(), 0, 1) }, f = { dot: V(), r0: 0.27, px: [11, 90], slack: 0.8, arms: [arm] }; // a lamp by the way, held against one of the great towers, and the tower up to the sun
    f.upd = (k, x, y) => { if (x == null) return true; let best = 1e9; const c = k.cam.position; for (const l of lamps) { if (abs(l.p.x - c.x) > 14 || abs(l.p.y - c.y) > 14 || abs(l.p.z - c.z) > 14) continue; const s = k.scr(l.p), d = hypot(s.x - x, s.y - y); if (s.z < 1 && d < best && d < 160) { best = d; f.dot.copy(l.p); } } if (best > 1e8) return false;
      const o = k.scr(f.dot), r = f.r0 * innerHeight / (2 * f.dot.distanceTo(c) * Math.tan(k.cam.fov * PI / 360)); for (const T_ of up) { const S = T_.map(k.scr); let b = 1e9, j = -1; for (let i = 0; i < N - 1; i++) { if (S[i].z > 1 || S[i + 1].z > 1) continue; const dx = S[i + 1].x - S[i].x, dy = S[i + 1].y - S[i].y, u = max(0, min(1, ((o.x - S[i].x) * dx + (o.y - S[i].y) * dy) / (dx * dx + dy * dy))), d = hypot(S[i].x + u * dx - o.x, S[i].y + u * dy - o.y); if (d < b) { b = d; j = i + u; } }
        if (j < 0 || b > r * 0.6) continue; const n0 = Math.floor(j), p0 = V().lerpVectors(T_[n0], T_[n0 + 1], j - n0); for (let i = 0; i < N; i++) arm.pts[i].lerpVectors(p0, T_[N - 1], i / (N - 1)); return true; } return false; };
    out.push(f); }
  for (const m of moons) { // the far star as it passes behind one of the end wall's great bars, and the bar in to the hub
    const arm = { id: 'moon', pts: [V(), V()] }, q = V(), f = { dot: V(), r0: m.r, px: [9, 60], arms: [arm], moving: 1 }; let wall = 0;
    f.upd = k => { m.mesh.getWorldPosition(f.dot); q.copy(f.dot).sub(k.cam.position); const z = (q.z < 0 ? -1 : 1) * (HW + 0.6), u = (z - k.cam.position.z) / q.z; if (u < 0) return false; q.multiplyScalar(u); wall = q.length(); q.add(k.cam.position); const r = hypot(q.x, q.y); if (r < 45 || r > 235) return false;
      const a = Math.round(Math.atan2(q.x, -q.y) / (PI / 8)) * PI / 8, c = r * Math.cos(Math.atan2(q.x, -q.y) - a); arm.pts[0].set(Math.sin(a) * c, -Math.cos(a) * c, z); arm.pts[1].set(Math.sin(a) * 14, -Math.cos(a) * 14, z); arm.mid = [arm.pts[0]]; return true; };
    f.off = k => { const d = k.scr(arm.pts[0]), o = k.scr(f.dot); return hypot(d.x - o.x, d.y - o.y) / k.r; }; f.fit = k => f.off(k) < 0.8; f.dist = () => wall - 4; out.push(f); }
  return out;
};

// moons: [{mesh, r}]; sight(xy): how far off what is drawn stands at each point of the screen (a promise); done(n): another one found
export function eyes(cam, sound, { moons = [], lamps = [], sight, done }) {
  const host = Object.assign(document.createElement('div'), { id: 'eyes' }); host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4'; document.body.append(host);
  const found = new Set((() => { try { return JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { return []; } })()), all = figures(moons, lamps), v = V();
  const k = { cam, r: 1, scr: p => { v.copy(p).project(cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, z: v.z }; } };
  let cur = null, st = null, seen = '', asked = 0, busy = 0, gone = 0, mx = -1, my = -1, held = false, last = '', t = 0;
  addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; }); addEventListener('blur', () => st?.drop());
  document.addEventListener('pointerlockchange', () => { const h = !!document.pointerLockElement; if (held && !h) st?.drop(); held = h; });
  const inside = (s, m = 0) => s.z < 1 && s.x > -m && s.y > -m && s.x < innerWidth + m && s.y < innerHeight + m;
  // how the figure stands to the eye: {d: how far its dot is from where one looks, in dots; arms: those that can be drawn}, or null
  const read = (f, x, y) => {
    if (f.arms.every(a => found.has(a.id)) || f.upd && !f.upd(k, x, y)) return null; const o = k.scr(f.dot); if (!inside(o)) return null;
    const dist = v.copy(f.dot).sub(cam.position).length(); k.r = f.r0 * innerHeight / (2 * dist * Math.tan(cam.fov * PI / 360)); const r = k.r; if (r < f.px[0] || r > f.px[1]) return null;
    const d = hypot(o.x - x, o.y - y) / max(r, 34); if (d > 3.2 || f.fit && !f.fit(k)) return null;
    const arms = f.arms.filter(a => { if (found.has(a.id)) return false;
      if (a.far) { let b = 1e9, j = -1; const s = a.far.map(k.scr); for (let i = 0; i < s.length; i++) { const q = hypot(s[i].x - o.x, s[i].y - o.y); if (s[i].z < 1 && q < b && a.far[i].distanceTo(cam.position) > dist) { b = q; j = i; } } if (j < 0 || b > r * (a.gap || 0.7)) return false;
        while (j < s.length - 1 && hypot(s[j].x - o.x, s[j].y - o.y) < r * 0.9) j++; if (s.length - j < s.length * 0.4) return false; for (let i = j; i < s.length; i++) if (hypot(s[i].x - o.x, s[i].y - o.y) < r * 0.85 || a.far[i].distanceTo(cam.position) < dist) return false; // (it goes away beyond, and does not come back across the dot)
        for (let i = 0; i < N; i++) { const u = j + (s.length - 1 - j) * i / (N - 1), n = Math.floor(u); a.pts[i].copy(a.far[n]).lerp(a.far[min(n + 1, s.length - 1)], u - n); } }
      const e = k.scr(a.pts[a.pts.length - 1]); return inside(e) && hypot(e.x - o.x, e.y - o.y) > max(1.7 * r, 70); });
    return arms.length ? { f, d, r, arms, key: all.indexOf(f) + ':' + arms.map(a => f.arms.indexOf(a)) } : null; };
  // is it truly seen: the dot, and most of each line, not behind a tree or a house or the turn of the land
  const look = async c => { const f = c.f, o = k.scr(f.dot), pts = [], lim = [], put = (s, l) => { pts.push(s.x, s.y); lim.push(l); }, dist = f.dot.distanceTo(cam.position), L = f.dist ? f.dist() : dist - (f.slack || 10);
    for (const [a, b] of [[0, 0], [0.55, 0], [-0.55, 0], [0, 0.55], [0, -0.55]]) put({ x: o.x + a * c.r, y: o.y + b * c.r }, L);
    for (const a of c.arms) for (let i = 0; i < 8; i++) { const p = a.pts.length > 8 ? a.pts[Math.round((i + 0.5) / 8 * (a.pts.length - 1))] : v.lerpVectors(a.pts[0], a.pts[a.pts.length - 1], (i + 0.5) / 8).clone(), q = p.distanceTo(cam.position); put(k.scr(p), q - max(a.tol ? 3 : 6, q * (a.tol || 0.06))); }
    const z = await sight(pts); if (!z) return ''; const ok = lim.map((l, i) => z[i] > l), n = (a, b) => ok.slice(a, b).filter(Boolean).length; if (n(0, 5) < 4) return '';
    const arms = c.arms.filter((a, i) => n(5 + 8 * i, 13 + 8 * i) >= 6); return arms.length ? all.indexOf(f) + ':' + arms.map(a => f.arms.indexOf(a)) : ''; };
  const end = () => { st?.end(); st = cur = null; last = ''; };
  const take = (f, arms, key) => { let to = 0; cur = f; last = key;
    st = stroke(host, cam, { manual: 1, sound, nodes: [f.dot, ...arms.map(a => a.pts[a.pts.length - 1])], edges: arms.map((a, i) => [0, i + 1, a.mid || a.pts.slice(0, -1)]), start: 0, r0: f.r0, ring: 1, width: f.moving ? f.r0 * 0.2 : max(f.r0 * 0.1, 1.2), length: 1, measure: (p, e) => p.length > 1 ? 1 : e ? e.q : 0, goal: p => p.length == 2 && (to = p[1]),
      onDone: () => { found.add(arms[to - 1].id); try { localStorage.setItem(KEY, JSON.stringify([...found])); } catch (e) {} gone = 3.4; st.fadeOut(3.2); done?.(found); } }); };
  return {
    found, get on() { return !!st?.on; }, get key() { return last; }, get stroke() { return st; }, list: all, k, read,
    hit(x, y, touch) { if (!st || st.busy) return false; st.point(x, y, touch); return st.near; },
    begin() { st.begin(); }, move(dx, dy) { st?.on && st.move(dx, dy); }, drop() { st?.drop(); },
    frame(dt, active) { t += dt; if (gone > 0 && (gone -= dt) <= 0) end();
      const lock = !!document.pointerLockElement || mx < 0, x = lock ? innerWidth / 2 : mx, y = lock ? innerHeight / 2 : my;
      if (st?.busy) { if (cur.upd && !st.done) { cur.upd(k); const dist = v.copy(cur.dot).sub(cam.position).length(); k.r = cur.r0 * innerHeight / (2 * dist * Math.tan(cam.fov * PI / 360)); if (cur.off && st.on && cur.off(k) > 5) st.drop(); } }
      else { let c = null; cam.updateMatrixWorld(); if (active) for (const f of all) { const q = read(f, x, y); if (q && (!c || q.d < c.d)) c = q; }
        if (!c) { seen = ''; if (cur) end(); }
        else { if (!busy && t - asked > 0.12) { asked = t; busy = 1; look(c).then(s => { busy = 0; seen = s; }, () => { busy = 0; }); }
          const key = seen.split(':')[0] == String(all.indexOf(c.f)) ? seen : ''; if (key != last) { end(); if (key) { const ar = key.split(':')[1].split(',').map(i => c.f.arms[i]); take(c.f, ar, key); } } } }
      if (st) { if (!st.busy && !matchMedia('(pointer: coarse)').matches) st.point(x, y); st.frame(dt); }
    },
  };
}
