// one stroke: a figure of dots and lines that lies in the scene itself. Nothing of it shows until the pointer comes to its starting dot; pressed, the dot fills
// with light and a line runs out of it, along the figure's own lines only, as the hand moves. Back along itself it is drawn in again; it never crosses itself
import * as T from 'three';
const clamp = (x, a, b) => Math.max(a, Math.min(b, x)), sm = (a, b, x) => { x = clamp((x - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
const GOLD = '255,222,140', PALE = '255,246,220';

// host: takes the pointer and holds the canvas. o.nodes: points in the world; o.edges: [a, b, [points between]]; o.start: the node it begins at, o.r0: its dot's
// radius, o.width: the line's thickness (world units); o.closes(path, node): may a node already passed be come to again, ending the figure; o.goal(path); o.onDone, o.onUp
export function stroke(host, cam, o) {
  const cv = document.createElement('canvas'); cv.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;pointer-events:none;mix-blend-mode:screen'; host.insertBefore(cv, host.querySelector('.tx') || null);
  const g = cv.getContext('2d'), v = new T.Vector3(), snd = o.sound, E = o.edges.map(([a, b, m]) => { const P = [o.nodes[a], ...m, o.nodes[b]]; return { a, b, P, S: P.map(() => ({ x: 0, y: 0, l: 0 })) }; }), NS = o.nodes.map(() => ({ x: 0, y: 0 })), INC = o.nodes.map((_, n) => E.filter(e => e.a == n || e.b == n));
  let W = 0, H = 0, D = 1, on = false, path = [], edge = null, hov = 0, idle = 0, t = 0, done = 0, fade = 0, miss = 0, fill = 0, grace = 0, back = false, live = true, unit = 1, touch = false, mx = -1e9, my = -1e9, dotPx = 20, tip = 0, key = [0, 0], stuck = 0, acc = 0, ac2 = 0; const SP = [];
  const len = e => e.S[e.S.length - 1].l, at = (e, q) => { const S = e.S, s = clamp(q, 0, 1) * len(e); let a = 0, b = S.length - 1; while (b - a > 1) { const m = (a + b) >> 1; S[m].l <= s ? a = m : b = m; } const f = (s - S[a].l) / Math.max(1e-6, S[b].l - S[a].l); return [S[a].x + (S[b].x - S[a].x) * f, S[a].y + (S[b].y - S[a].y) * f]; };
  const along = (e, from, q) => at(e, from == e.a ? q : 1 - q), tang = (e, from, q) => { const h = 4 / Math.max(8, len(e)), [x0, y0] = along(e, from, clamp(q - h, 0, 1 - h)), [x1, y1] = along(e, from, clamp(q + h, h, 1)), l = Math.hypot(x1 - x0, y1 - y0) || 1; return [(x1 - x0) / l, (y1 - y0) / l]; };
  const other = (e, n) => e.a == n ? e.b : e.a, used = e => path.some((n, i) => i && ((path[i - 1] == e.a && n == e.b) || (path[i - 1] == e.b && n == e.a))), may = n => !path.includes(n) || !!o.closes?.(path, n);
  const best = (n, ux, uy, min) => { let b = null, bs = min; const prev = path[path.length - 2]; for (const e of INC[n]) { const m = other(e, n), bk = m == prev && used(e); if (!bk && used(e)) continue; const [tx, ty] = tang(e, n, 0), s = tx * ux + ty * uy; if (s > bs) { bs = s; b = { e, m, bk }; } } return b; };
  const step = (dx, dy) => { // the head moves by the hand's movement, along the lines
    const l = Math.hypot(dx, dy); if (l < 1e-6 || done) return; const ux = dx / l, uy = dy / l; let rest = l;
    for (let g_ = 0; g_ < 8 && rest > 1e-3 && !done; g_++) {
      if (!edge) { const n = path[path.length - 1], b = best(n, ux, uy, 0.3); if (!b) return; if (b.bk) { path.pop(); edge = { e: b.e, from: b.m, to: n, q: 1 }; } else edge = { e: b.e, from: n, to: b.m, q: 0 }; }
      const L = Math.max(8, len(edge.e)), [tx, ty] = tang(edge.e, edge.from, edge.q); let pr = clamp((tx * ux + ty * uy) * 1.6, -1, 1) * rest; /* (a hand that goes roughly the line's way carries it at its full pace) */ const pp = Math.abs(tx * uy - ty * ux) * rest;
      // (turning a corner a little early is forgiven: the head slides on to the crossing)
      if (pp > Math.abs(pr) * 1.1) { const near = 26 + unit; if ((1 - edge.q) * L < near && may(edge.to)) { path.push(edge.to); const b = best(edge.to, ux, uy, 0.6); path.pop(); if (b && b.e != edge.e) pr = rest; } else if (edge.q * L < near) { const b = best(edge.from, ux, uy, 0.6); if (b && b.e != edge.e) pr = -rest; } }
      const q = edge.q + pr / L;
      if (q >= 1) { if (may(edge.to)) { rest *= Math.max(0, (q - 1) * L / Math.max(1e-6, Math.abs(pr))); const to = edge.to; path.push(to); edge = null; if (o.goal(path)) { done = 1e-3; snd.flare(); snd.done(); o.onDone(); return; } } else { const lim = 1 - Math.min(0.4, (unit * 1.15) / L); if (edge.q < lim - 0.01 || stuck <= 0) { if (stuck <= 0 && edge.q >= lim - 0.02) { snd.stop(); stuck = 0.6; } } edge.q = lim; rest = 0; } }
      else if (q <= 0) { rest *= Math.max(0, -q * L / Math.max(1e-6, Math.abs(pr))); edge = null; if (Math.abs(pr) < 1e-6) return; } else { edge.q = q; rest = 0; }
    }
  };
  const move = (dx, dy) => { const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 3)); for (let k = 0; k < n; k++) step(dx / n, dy / n); };
  const nearDot = () => Math.hypot(mx - NS[o.start].x, my - NS[o.start].y) < Math.max(touch ? 46 : 34, dotPx * 1.35);
  const unlock = () => { try { if (document.pointerLockElement == host) document.exitPointerLock(); } catch (e) {} };
  const begin = e => { on = true; back = false; path = [o.start]; edge = null; fill = Math.max(fill, 0.01); idle = 0; snd.wake(); snd.light(); if (e && !o.manual && e.pointerType != 'touch') try { const p = host.requestPointerLock?.(); p?.catch?.(() => {}); } catch (x) {} };
  const drop = () => { if (!on || done) return; on = false; back = true; grace = 0; snd.out(); unlock(); };
  const dn = e => { if (!live || done || e.button > 0 || e.target.closest?.('button,a,#crd')) return; touch = e.pointerType == 'touch'; mx = e.clientX; my = e.clientY; snd.wake();
    if (on) return; if (nearDot()) begin(e); else { miss = 1; return; } try { host.setPointerCapture(e.pointerId); } catch (x) {} e.preventDefault(); };
  const mv = e => { if (!live) return; touch = e.pointerType == 'touch'; const lock = document.pointerLockElement == host, L = e.getCoalescedEvents ? e.getCoalescedEvents() : [], list = L.length ? L : [e];
    if (lock) { if (on && Math.abs(e.movementX) + Math.abs(e.movementY) < 600) move(e.movementX, e.movementY); return; } // (the sum of them: not every browser gives the single steps of a held mouse)
    for (const c of list) { const dx = c.clientX - mx, dy = c.clientY - my; mx = c.clientX; my = c.clientY; if (on && Math.abs(dx) + Math.abs(dy) < 600) move(dx * (touch ? 1.2 : 1), dy * (touch ? 1.2 : 1)); } };
  const up = e => { if (!live) return; if (on && !done) drop(); /* (let go, the line is drawn in) */ if (done) o.onUp?.(); };
  const lc = () => { if (document.pointerLockElement != host && on && !touch && had) drop(); had = document.pointerLockElement == host; }; let had = false;
  const kd = e => { if (!live || done) return; if (e.code == 'Escape' && on) drop(); };
  if (!o.manual) { host.addEventListener('pointermove', mv); host.addEventListener('pointerdown', dn); host.addEventListener('pointerup', up); host.addEventListener('pointercancel', up); addEventListener('blur', drop); document.addEventListener('pointerlockchange', lc); addEventListener('keydown', kd); host.style.touchAction = 'none'; }
  const trace = (e, from, q0, q1) => { const n = Math.max(2, e.S.length); for (let k = 0; k <= n; k++) { const [x, y] = along(e, from, q0 + (q1 - q0) * k / n); g.lineTo(x, y); } };
  const whole = () => { g.beginPath(); const s0 = e => Math.min(0.9, dotPx * o.ring / Math.max(1, len(e))), first = e => { const q = along(e, path[0], s0(e)); g.moveTo(q[0], q[1]); }; for (let i = 1; i < path.length; i++) { const e = INC[path[i - 1]].find(q => other(q, path[i - 1]) == path[i]); if (i == 1) first(e); trace(e, path[i - 1], i == 1 ? s0(e) : 0, 1); } if (edge) { const a = path.length == 1 ? s0(edge.e) : 0; if (path.length == 1) first(edge.e); if (edge.q > a) trace(edge.e, edge.from, a, edge.q); } }; // (it starts at the dot's ring)
  const ink = (w, rgb, a) => { g.lineWidth = w; g.strokeStyle = `rgba(${rgb},${a})`; g.stroke(); }, disc = (x, y, r, rgb, a) => { g.beginPath(); g.arc(x, y, Math.max(0.1, r), 0, 7); g.fillStyle = `rgba(${rgb},${a})`; g.fill(); };
  const glow = (x, y, r, a) => { if (a < 0.004) return; const q = g.createRadialGradient(x, y, 0, x, y, r); q.addColorStop(0, `rgba(255,214,120,${a})`); q.addColorStop(0.35, `rgba(255,196,96,${a * 0.35})`); q.addColorStop(1, 'rgba(255,190,80,0)'); g.fillStyle = q; g.fillRect(x - r, y - r, 2 * r, 2 * r); };
  return {
    fadeOut(sec) { fade = Math.max(fade, 1e-3); this.fs = sec; }, fs: 1, begin() { begin(); }, move, drop, point(x, y, t) { mx = x; my = y; touch = !!t; }, get near() { return nearDot(); }, get busy() { return on || back || !!done; }, get done() { return done; }, get on() { return on; }, get hover() { return hov; }, get press() { return on ? fill : 0; }, get s() { return path.length ? o.measure(path, edge) : -9; }, get lit() { return fill * (1 - sm(0, 1, fade)); }, get path() { return path; }, next(d) { let e = edge, n = path[path.length - 1]; if (!e) { const q = INC[n]?.find(x => !used(x)); if (!q) return null; e = { e: q, from: n, q: 0 }; } return along(e.e, e.from, Math.min(1, e.q + d / Math.max(8, len(e.e)))); }, get head() { const n = path[path.length - 1]; return n == null ? null : edge ? along(edge.e, edge.from, edge.q) : [NS[n].x, NS[n].y]; },
    frame(dt) {
      if (!live) return; const w = host.clientWidth, h = host.clientHeight, d = Math.min(2, devicePixelRatio); if (w != W || h != H || d != D) { W = w; H = h; D = d; cv.width = W * D; cv.height = H * D; }
      dt = Math.min(dt, 0.05); t += dt; stuck -= dt; if (!on && !done) idle += dt; if (grace > 0 && !on) { grace -= dt; if (grace <= 0) back = true; }
      cam.updateMatrixWorld(); const pj = (q, s) => { v.copy(q).project(cam); s.x = (v.x + 1) / 2 * W; s.y = (1 - v.y) / 2 * H; }; o.nodes.forEach((q, i) => pj(q, NS[i])); for (const e of E) { let L = 0; e.P.forEach((q, i) => { const s = e.S[i]; pj(q, s); if (i) L += Math.hypot(s.x - e.S[i - 1].x, s.y - e.S[i - 1].y); s.l = L; }); }
      const far = v.copy(o.nodes[o.start]).sub(cam.position).length(), ppu = H / (2 * far * Math.tan(cam.fov * Math.PI / 360)); unit = o.width * ppu; dotPx = o.r0 * ppu;
      if (back && !done) { let r = dt * (path.length * 260 + 500); while (r > 0) { if (!edge) { if (path.length < 2) { back = false; path = []; break; } const to = path.pop(), from = path[path.length - 1], e = INC[from].find(q => other(q, from) == to); edge = { e, from, to, q: 1 }; } const L = Math.max(8, len(edge.e)), s = Math.min(r, edge.q * L); edge.q -= s / L; r -= s; if (edge.q <= 1e-4) edge = null; else break; } }
      if (on) snd.burn(o.measure(path, edge) / o.length); const hot = !on && !done && !touch && nearDot(); hov += ((hot ? 1 : 0) - hov) * Math.min(1, dt * 7); if (!done && !o.manual) host.style.cursor = on ? 'none' : hot ? 'pointer' : ''; fill += (((on || grace > 0 || back || done) ? 1 : 0) - fill) * Math.min(1, dt * 9); miss = Math.max(0, miss - dt * 0.75); if (done) done += dt; if (fade) fade = Math.min(1, fade + dt / this.fs);
      g.setTransform(D, 0, 0, D, 0, 0); g.clearRect(0, 0, W, H); g.lineCap = 'round'; g.lineJoin = 'round'; const A = 1 - sm(0, 1, fade), lw = clamp(unit, 4.5, 15), x0 = NS[o.start].x, y0 = NS[o.start].y;
      // the dot answers the pointer: its ring warms. A press elsewhere sends one ripple out from it. Left alone a long while, it glints
      const rg = dotPx; if (hov > 0.01 && fill < 0.98) { glow(x0, y0, rg * 2.6, 0.5 * hov * A * (1 - fill)); g.beginPath(); g.arc(x0, y0, rg, 0, 7); ink(Math.max(1.5, lw * 0.35), GOLD, 0.75 * hov * A * (1 - fill)); }
      if (miss > 0 && !on) { const q = 1 - miss; g.beginPath(); g.arc(x0, y0, rg * (1 + q * 1.5), 0, 7); ink(1 + 1.5 * miss, GOLD, 0.6 * miss * Math.min(1, q * 6)); }
      if (idle > 25 && !on && !back && !o.manual) { const q = ((idle - 25) % 8) / 1.6; if (q < 1) { const a = -2.4 + q * 5.2, b = Math.sin(Math.PI * q); for (let k = 0; k < 7; k++) { g.beginPath(); g.arc(x0, y0, dotPx, a - k * 0.09 - 0.1, a - k * 0.09); ink(Math.max(1.4, lw * 0.3), PALE, 0.5 * b * (1 - k / 7)); } glow(x0 + dotPx * Math.cos(a), y0 + dotPx * Math.sin(a), dotPx * 0.9, 0.45 * b); } }
      if (fill > 0.02) { const rr = dotPx * o.ring; glow(x0, y0, rr * 2, 0.3 * fill * A); g.beginPath(); g.arc(x0, y0, rr, 0, 7); ink(lw * 4, '255,150,50', 0.10 * fill * A); ink(lw * 0.9, GOLD, 0.5 * fill * A); } // (pressed, the dot's own ring lights: it grows no larger)
      if (path.length > 1 || edge) { const pw = done ? 1 + 0.6 * sm(0, 0.12, done) * sm(1.1, 0.25, done) : 1, fk = 0.9 + 0.1 * Math.sin(t * 17) * Math.sin(t * 11.3); whole(); ink(lw * 9 * pw, '255,120,30', 0.05 * A * fk); ink(lw * 5 * pw, '255,150,50', 0.09 * A * fk); ink(lw * 2.6 * pw, '255,186,84', 0.16 * A * fk); ink(lw * 0.9 * pw, GOLD, 0.6 * A); ink(lw * 0.34, PALE, 0.8 * A); }
      { const n = path[path.length - 1], hp = n == null ? null : edge ? along(edge.e, edge.from, edge.q) : [NS[n].x, NS[n].y]; if (!done && hp && (path.length > 1 || edge && edge.q * len(edge.e) > dotPx * o.ring)) { glow(hp[0], hp[1], lw * 9, 0.75 * A); disc(hp[0], hp[1], lw * 0.6, PALE, A); }
        // sparks: off the burning tip, a few along the way, and a shower when it is done
        const put = (x, y, v, up) => { if (SP.length < 160) { const a = Math.random() * 6.283, q = v * (0.3 + Math.random()); SP.push({ x, y, vx: Math.cos(a) * q, vy: Math.sin(a) * q - up, l: 0.35 + Math.random() * 0.7, t: 0, r: 0.6 + Math.random() * 1.3 }); } };
        if (hp && (on || done && done < 0.6)) { acc += dt * (on ? 46 : 0); while (acc > 1) { acc--; put(hp[0], hp[1], 60, 18); } ac2 += dt * (path.length * 4 + (done ? 260 : 0)); while (ac2 > 1) { ac2--; const i = Math.floor(Math.random() * (path.length + (edge ? 0 : -1))), e = i < path.length - 1 ? INC[path[i]].find(q => other(q, path[i]) == path[i + 1]) : edge?.e; if (e) { const q = along(e, path[i], Math.random() * (i < path.length - 1 ? 1 : edge.q)); put(q[0], q[1], done ? 120 : 26, 14); } } }
        for (let i = SP.length - 1; i >= 0; i--) { const q = SP[i]; q.t += dt; if (q.t > q.l) { SP.splice(i, 1); continue; } q.vx *= 1 - 1.6 * dt; q.vy = q.vy * (1 - 1.6 * dt) - 22 * dt; q.x += q.vx * dt; q.y += q.vy * dt; const f = 1 - q.t / q.l; disc(q.x, q.y, q.r * (0.5 + 0.5 * f), f > 0.55 ? '255,236,180' : '255,150,60', 0.9 * f * A); } }
      if (done && path.length) { const cx = NS[o.start].x, cy = NS[o.start].y; for (const k of [0, 0.22]) { const e = clamp(done / 1.5 - k, 0, 1); if (e > 0 && e < 1) { const z = 1 + 0.4 * (1 - (1 - e) ** 3); g.save(); g.translate(cx, cy); g.scale(z, z); g.translate(-cx, -cy); whole(); ink(lw * (1 - e), GOLD, 0.35 * (1 - e) * A); g.restore(); } } }
    },
    end() { live = false; if (!done) unlock(); /* (once drawn, the mouse stays held: the world takes it over) */ host.removeEventListener('pointermove', mv); host.removeEventListener('pointerdown', dn); host.removeEventListener('pointerup', up); host.removeEventListener('pointercancel', up); removeEventListener('blur', drop); document.removeEventListener('pointerlockchange', lc); removeEventListener('keydown', kd); cv.remove(); host.style.cursor = host.style.touchAction = ''; },
  };
}

// the figure let into the station's front wheel: out of the hub along the one spoke, and round the rim to its rounded end (build.js lays it)
export const WAY = { r: 270, hub: 27, w: 7, arc: Math.PI * 2 * (1 - 1 / 22) };
export function wheelFigure(r0, z) {
  const pt = (a, r) => new T.Vector3(Math.sin(a) * r, -Math.cos(a) * r, z), N = 12, nodes = [new T.Vector3(0, 0, z)], edges = [[0, 1, []]];
  for (let k = 0; k <= N; k++) nodes.push(pt(k / N * WAY.arc, WAY.r));
  for (let k = 0; k < N; k++) edges.push([k + 1, k + 2, Array.from({ length: 9 }, (_, i) => pt((k + (i + 1) / 10) / N * WAY.arc, WAY.r))]);
  return { nodes, edges, start: 0, r0, length: WAY.r - WAY.hub + WAY.arc * WAY.r, ring: WAY.hub / r0, measure: (p, e) => { const n = p.length, q = e ? e.q : 0; return n < 2 ? Math.max(0, q * WAY.r - WAY.hub) : WAY.r - WAY.hub + (n - 2 + q) / N * WAY.arc * WAY.r; }, width: WAY.w + 3, goal: p => p[p.length - 1] == N + 1 };
}
