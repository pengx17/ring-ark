// a figure of one stroke that lies in the land itself: the round pool below the dam and the river out of it. Nothing points to it. Where the whole of it is seen, with
// nothing between the eye and any of it, the pool answers; held, its water fills with light, and the light runs down the river as the hand moves
import * as T from 'three';
import { PI, U, abs, min, max, hypot } from './common.js';
import { figs, N, AT } from './figs.js';
import { riverZ } from './terrain.js';
import { stroke } from './stroke.js';

const KEY = 'ring-ark-figure'; // (not 'ring-ark-eyes': that held the six figures of before, and one of them drawn turned this world red unasked)
// sight(xy): how far off what is drawn stands at each point of the screen (a promise); done(): it is drawn
export function eyes(cam, sound, { sight, done }) {
  const host = Object.assign(document.createElement('div'), { id: 'eyes' }); host.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:4'; document.body.append(host);
  const L = figs(), found = new Set((() => { try { return [].concat(JSON.parse(localStorage.getItem(KEY)) || []).filter(id => L.some(l => l.id == id)); } catch (e) { return []; } })()), v = new T.Vector3(), w = new T.Vector3(), F = U.uFill.value;
  const scr = p => { v.copy(p).project(cam); return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight, z: v.z }; }, px = (r, d) => r * innerHeight / (2 * d * Math.tan(cam.fov * PI / 360)), inside = s => s.z < 1 && s.x > 0 && s.y > 0 && s.x < innerWidth && s.y < innerHeight;
  let cur = null, st = null, seen = '', asked = 0, busy = 0, gone = 0, mx = -1, my = -1, held = false, t = 0, bright = 0;
  addEventListener('mousemove', e => { mx = e.clientX; my = e.clientY; }); addEventListener('blur', () => st?.drop());
  document.addEventListener('pointerlockchange', () => { const h = !!document.pointerLockElement; if (held && !h) st?.drop(); held = h; });
  const find = (x, y, lim) => { for (const l of L) { if (found.has(l.id)) continue; const o = scr(l.p); if (!inside(o)) continue; const D = l.p.distanceTo(cam.position), r = px(l.r, D); if (r < 7 || r > 200 || hypot(o.x - x, o.y - y) > (lim || max(140, r * 3))) continue;
      const e = scr(l.pts[N - 1]); if (!inside(e) || hypot(e.x - o.x, e.y - o.y) < min(innerHeight, innerWidth) * 0.3) continue; return { key: l.id, l, dot: l.p, r0: l.r, r, D }; } return null; };
  // truly seen: the whole of the pool, and all but a leaf or two of the river
  const look = async c => { const o = scr(c.dot), xy = [], lo = []; for (let k = 0; k < 13; k++) { const a = k / 12 * 2 * PI, q = k ? 0.8 : 0; xy.push(o.x + q * c.r * Math.cos(a), o.y + q * c.r * 0.8 * Math.sin(a)); lo.push(c.D * 0.95 - 10); }
    for (let i = 0; i < 45; i++) { w.copy(c.l.pts[Math.round((i + 0.5) / 45 * (N - 1))]); const s = scr(w), D = w.distanceTo(cam.position); if (!inside(s)) return false; xy.push(s.x, s.y); lo.push(D - max(5, D * 0.05)); }
    const z = await sight(xy); if (!z) return null; let bad = 0; for (let i = 0; i < lo.length; i++) if (z[i] < lo[i]) bad += i < 13 ? 1 : 1; return bad <= 5; };
  const end = () => { st?.end(); st = cur = null; };
  const take = c => { cur = c; const P = c.l.pts;
    st = stroke(host, cam, { manual: 1, ink: false, rim: c.l.rim, banks: c.l.banks, sound: Object.assign(Object.create(sound), { flare: () => {}, done: () => sound.boom() }), /* (it ends in a burst of fire, not a bell) */ nodes: [c.dot, P[N - 1]], edges: [[0, 1, P.slice(1, -1)]], start: 0, r0: c.r0, ring: 1, width: 12, length: 1, measure: (p, e) => p.length > 1 ? 1 : e ? e.q : 0, goal: p => p.length == 2,
      onDone: () => { found.add(c.key); try { localStorage.setItem(KEY, JSON.stringify([...found])); } catch (e) {} gone = 6; st.fadeOut(5); done?.(); } }); };
  // (for laying it out: is the whole of a line seen from here)
  const vis = async pts => { const xy = [], lo = []; for (let i = 0; i < 24; i++) { const u = (i + 0.5) / 24 * (pts.length - 1), k = Math.floor(u); w.lerpVectors(pts[k], pts[min(k + 1, pts.length - 1)], u - k); const s = scr(w), D = w.distanceTo(cam.position); if (!inside(s)) return false; xy.push(s.x, s.y); lo.push(D - max(3.5, D * 0.045)); } const z = await sight(xy); return z && lo.filter((l, i) => z[i] < l).length == 0; };
  return {
    found, L, scr, find, look, vis, sight, get on() { return !!st?.on; }, get key() { return cur ? cur.key : ''; }, get stroke() { return st; }, get current() { return cur; },
    hit(x, y, touch) { if (!st || st.busy) return false; if (!touch && document.pointerLockElement) { const o = scr(cur.dot); x = o.x; y = o.y; } st.point(x, y, touch); return st.near; }, // (the mouse held by the game has no place on the screen: it is enough that the whole figure is in view)
    begin() { st.begin(); }, move(dx, dy) { st?.on && st.move(dx, dy); }, drop() { st?.drop(); },
    frame(dt, active) { t += dt; if (gone > 0 && (gone -= dt) <= 0) end();
      const coarse = matchMedia('(pointer: coarse)').matches, lock = !!document.pointerLockElement || mx < 0 || coarse, x = lock ? innerWidth / 2 : mx, y = lock ? innerHeight / 2 : my;
      if (!st?.busy) { if (active) cam.updateMatrixWorld(); const c = active ? find(x, y, lock ? max(innerWidth, innerHeight) * 0.55 : 0) : null;
        if (!c) { seen = ''; if (cur) end(); }
        else { if (!busy && t - asked > 0.15) { asked = t; busy = 1; look(c).then(g => { busy = 0; if (g) seen = c.key; else if (g === false) seen = ''; }, () => { busy = 0; }); }
          if (seen == c.key) { if (!cur) take(c); } else if (cur) end(); } }
      if (st) { if (!st.busy && !coarse) { if (lock) { const o = scr(cur.dot); st.point(o.x, o.y); } else st.point(x, y); } st.frame(dt); }
      // the light in the water
      const lit = st ? st.fill : 0; bright = st?.done ? st.lit : st ? Math.min(1, lit * 1.4) : bright * Math.max(0, 1 - dt * 3); F.x = st ? (st.r_ = lit * (cur.r0 + 1)) : F.x; F.y = st && (st.busy) ? AT(st.way) : st ? 0 : F.y; U.uFillZ.value = riverZ(F.y || 0); F.z = bright < 0.004 ? 0 : bright; F.w = st && !st.done ? st.hover * 0.8 : 0;
    },
  };
}
