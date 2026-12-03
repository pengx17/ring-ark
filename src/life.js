import * as T from 'three';
import { R, HW, PI, TAU, ALPHA, sin, cos, abs, max, sm, lerp, rng, P, wrap, frame, patch, merge, setColor, crease, U, AX, min, floor, hypot } from './common.js';
import { Fn, Loop, If, float, vec2, vec3, vec4, uniform, uniformArray, texture, uv, clamp, cross, dot, fract, length, mix, mod, normalize, pow, sin as tSin, cos as tCos, max as tMax, min as tMin, smoothstep, cameraPosition, cameraViewMatrix, vertexStage, varyingProperty, positionGeometry, normalGeometry } from 'three/tsl';
import { pointQuads, inst, disc, sstep } from './tsl_props.js';
import { softDepthFade } from './tsl_terrain.js';
import { waterLevel, riverZ, riverW, riverLift, raftZ, terrain, biome, inGorge, chZ, chW, G0, G1, pools, SPLASH, LOCKZ, STEPS } from './terrain.js';

export const makeBoatGeo = () => {
  const NS = 32, Lh = 3.25, pos = [], col = [], idx = [];
  const HULL_OUT = [0.11, 0.072, 0.046], HULL_IN = [0.24, 0.145, 0.075], GUNWALE = [0.42, 0.27, 0.135];
  const DECK = [0.30, 0.19, 0.095], BILGE = [0.12, 0.075, 0.042], RIB = [0.18, 0.11, 0.056];
  const CAN_OUT = [0.068, 0.078, 0.092], CAN_IN = [0.66, 0.43, 0.14], HOOP = [0.46, 0.37, 0.22];
  const WIN_FR = [0.22, 0.13, 0.065], BLIND = [0.58, 0.43, 0.20], ROPE = [0.55, 0.44, 0.26];
  const OAR = [0.38, 0.24, 0.115], ARM = [0.14, 0.095, 0.06], LAN = [1.25, 0.36, 0.08], TAS = [0.85, 0.20, 0.06];

  const halfW = u => 0.72 * Math.pow(max(0, 1 - Math.pow(abs(u), 2.35)), 0.58) + 0.035;
  const gunY = u => 0.34 + 0.38 * Math.pow(max(0, u), 2.35) + 0.30 * Math.pow(max(0, -u), 2.35);
  const hullD = u => 0.48 * (1 - 0.62 * u * u);

  // double-walled sleek hull loft (outer planking -> gunwale cap -> inner planking -> bilge floor)
  const NR = 22;
  for (let i = 0; i <= NS; i++) {
    const u = i / NS * 2 - 1, w = halfW(u), gy = gunY(u), dp = hullD(u), z = u * Lh;
    const tW = min(0.055, w * 0.28), wi = max(0.015, w - tW), dIn = max(0.06, dp - 0.065);
    const ring = [];
    for (let k = 0; k <= 8; k++) { const a = k / 8 * PI, yy = gy - sin(a) * dp * (0.78 + 0.22 * sin(a)); const hc = k == 0 || k == 8 ? GUNWALE : yy < 0.16 ? [0.068, 0.044, 0.028] : HULL_OUT; ring.push([-cos(a) * w, yy, hc]); }
    ring.push([w + 0.022, gy + 0.022, GUNWALE], [wi, gy + 0.024, GUNWALE]);
    for (let k = 0; k <= 8; k++) { const a = k / 8 * PI; ring.push([cos(a) * wi, gy - sin(a) * dIn * (0.78 + 0.22 * sin(a)), k >= 2 && k <= 6 ? BILGE : HULL_IN]); }
    ring.push([-wi, gy + 0.024, GUNWALE], [-w - 0.022, gy + 0.022, GUNWALE]);
    ring.forEach(([x, y, c]) => { pos.push(x, y, z); col.push(...c); });
    if (i < NS) for (let k = 0; k < NR; k++) { const a = i * NR + k, b = i * NR + (k + 1) % NR, c = a + NR, d = b + NR; idx.push(a, c, b, b, c, d); }
  }
  let g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new T.Float32BufferAttribute(col, 3)); g.setIndex(idx); g = crease(g.toNonIndexed(), 38);
  const parts = [g], add = (geo, c) => { let n = geo.index ? geo.toNonIndexed() : geo; if (n.attributes.uv) n.deleteAttribute('uv'); n = crease(n, 48); setColor(n, c); parts.push(n); };

  // upturned bow & stern end caps
  for (const s of [-1, 1]) {
    const gy = gunY(s), dp = hullD(s), cap = new T.BoxGeometry(0.11, dp + 0.14, 0.14);
    cap.rotateX(s * 0.32); cap.translate(0, gy - dp * 0.35 + 0.04, s * (Lh + 0.02)); add(cap, GUNWALE);
  }
  // slatted cockpit floorboards (strictly inside curved bilge width) + curved interior ribs + fore/aft decks & benches
  const fY = 0.08;
  for (let k = -3; k <= 3; k++) {
    const x = k * 0.105, uLim = 1 - 0.52 * (k / 3) * (k / 3), len = 3.55 * uLim;
    const pl = new T.BoxGeometry(0.084, 0.030, len); pl.translate(x, fY, -0.02); add(pl, k % 2 ? DECK : [0.27, 0.17, 0.085]);
  }
  for (const zr of [-1.75, -1.20, -0.65, -0.10, 0.45, 1.00, 1.55, 1.92]) {
    const u = zr / Lh, wi = max(0.08, halfW(u) - 0.065), gy = gunY(u), dIn = hullD(u) - 0.08, pts = [];
    for (let k = 0; k <= 10; k++) { const a = k / 10 * PI; pts.push(new T.Vector3(-cos(a) * (wi - 0.012), gy - 0.03 - sin(a) * (dIn - 0.012) * (0.78 + 0.22 * sin(a)), zr)); }
    add(new T.TubeGeometry(new T.CatmullRomCurve3(pts), 12, 0.022, 5, false), RIB);
  }
  // fore deck (rope platform) + aft steerer bench
  for (let k = 0; k < 5; k++) {
    const zz = 2.02 + k * 0.19, u = zz / Lh, w = max(0.14, (halfW(u) - 0.06) * 1.92);
    const dk = new T.BoxGeometry(w, 0.035, 0.165); dk.translate(0, gunY(u) - 0.10, zz); add(dk, DECK);
  }
  for (const zz of [-2.42, -2.02]) {
    const u = zz / Lh, w = (halfW(u) - 0.06) * 1.88;
    const bn = new T.BoxGeometry(w, 0.04, 0.32); bn.translate(0, gunY(u) - 0.11, zz); add(bn, DECK);
  }

  // 3-bay overlapping flattened-arch woven bamboo canopy (dark slate exterior, warm golden interior lining)
  const makeCanopyBay = (z0, z1, rScale, yLift) => {
    const NA = 16, NZ_ = 4, thk = 0.026, cp = [], cc = [], ci = [];
    const pt = (u, a, off) => {
      const w = (halfW(u) - 0.015) * rScale + off, gy = gunY(u) + yLift, ry = w * 0.72 + off * 0.85;
      return [-cos(a) * w, gy + sin(a) * ry, u * Lh];
    };
    const buildShell = (off, colC, flip) => {
      const b0 = cp.length / 3;
      for (let j = 0; j <= NZ_; j++) {
        const z = lerp(z0, z1, j / NZ_), u = z / Lh;
        for (let i = 0; i <= NA; i++) {
          const a = i / NA * PI, [x, y, zz] = pt(u, a, off);
          cp.push(x, y, zz); cc.push(...colC);
          if (j < NZ_ && i < NA) { const p = b0 + j * (NA + 1) + i, q = p + NA + 1; flip ? ci.push(p, p + 1, q, p + 1, q + 1, q) : ci.push(p, q, p + 1, p + 1, q, q + 1); }
        }
      }
    };
    buildShell(0.018, CAN_OUT, false);
    buildShell(-thk, CAN_IN, true);
    // close front and back arch rims cleanly
    for (const [zz, flip] of [[z0, true], [z1, false]]) {
      const b0 = cp.length / 3, u = zz / Lh;
      for (let i = 0; i <= NA; i++) {
        const a = i / NA * PI, o = pt(u, a, 0.018), inn = pt(u, a, -thk);
        cp.push(...o, ...inn); cc.push(...HOOP, ...HOOP);
        if (i < NA) { const p = b0 + i * 2; flip ? ci.push(p, p + 2, p + 1, p + 1, p + 2, p + 3) : ci.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
      }
    }
    let cg = new T.BufferGeometry(); cg.setAttribute('position', new T.Float32BufferAttribute(cp, 3)); cg.setAttribute('color', new T.Float32BufferAttribute(cc, 3)); cg.setIndex(ci);
    cg = crease(cg.toNonIndexed(), 42); parts.push(cg);
    // pale rattan binding hoops at front and back edge of each bay
    for (const zz of [z0 + 0.03, z1 - 0.03]) {
      const u = zz / Lh, hPts = [];
      for (let i = 0; i <= 14; i++) { const [x, y, z_] = pt(u, i / 14 * PI, 0.028); hPts.push(new T.Vector3(x, y, z_)); }
      add(new T.TubeGeometry(new T.CatmullRomCurve3(hPts), 16, 0.017, 6, false), HOOP);
    }
  };
  makeCanopyBay(-1.58, -0.52, 0.99, 0.0);
  makeCanopyBay(-0.58, 0.56, 1.04, 0.025);
  makeCanopyBay(0.48, 1.48, 0.99, 0.0);

  // framed recessed side window with rolled bamboo curtain on both flanks of middle bay
  for (const s of [-1, 1]) {
    const u = 0.0, w = (halfW(u) - 0.015) * 1.04 + 0.018, gy = gunY(u) + 0.025, ry = w * 0.72;
    const aM = 0.62, wx = s * cos(aM) * w, wy = gy + sin(aM) * ry;
    const nx = s * cos(aM) / w, ny = sin(aM) / ry, tilt = -s * Math.atan2(ny, abs(nx));
    const mkW = (geo, c, ox, oy, oz) => { geo.translate(ox, oy, oz); geo.rotateZ(tilt); geo.translate(wx, wy, 0.0); add(geo, c); };
    mkW(new T.BoxGeometry(0.032, 0.34, 0.44), [0.06, 0.038, 0.022], s * 0.022, 0, 0);
    for (const sy of [-1, 1]) mkW(new T.BoxGeometry(0.048, 0.038, 0.48), WIN_FR, s * 0.036, sy * 0.165, 0);
    for (const sz of [-1, 1]) mkW(new T.BoxGeometry(0.048, 0.36, 0.038), WIN_FR, s * 0.036, 0, sz * 0.225);
    const rl = new T.CylinderGeometry(0.042, 0.042, 0.46, 10); rl.rotateX(PI / 2); mkW(rl, BLIND, s * 0.064, 0.12, 0);
    for (const sz of [-0.13, 0.13]) { const st = new T.CylinderGeometry(0.047, 0.047, 0.024, 8); st.rotateX(PI / 2); mkW(st, WIN_FR, s * 0.064, 0.12, sz); }
  }

  // coiled hemp mooring rope resting on fore deck
  for (let k = 0; k < 4; k++) {
    const rt = new T.TorusGeometry(0.065 + k * 0.036, 0.018, 6, 16); rt.rotateX(PI / 2);
    rt.translate(0.0, gunY(2.38 / Lh) - 0.075, 2.38); add(rt, k % 2 ? ROPE : [0.49, 0.39, 0.22]);
  }

  // stern sculling oar (摇橹) mounted on a stern pivot peg
  { const pPost = new T.CylinderGeometry(0.022, 0.026, 0.30, 7); pPost.translate(0.24, gunY(-2.45 / Lh) + 0.08, -2.45); add(pPost, WIN_FR);
    const oPts = [new T.Vector3(0.22, 0.72, -1.85), new T.Vector3(0.24, 0.64, -2.45), new T.Vector3(0.26, 0.36, -3.55), new T.Vector3(0.27, 0.05, -4.55)];
    add(new T.TubeGeometry(new T.CatmullRomCurve3(oPts), 14, 0.028, 7, false), OAR);
    const bl = new T.BoxGeometry(0.15, 0.024, 0.92); bl.rotateX(-0.29); bl.translate(0.27, 0.02, -4.65); add(bl, OAR); }

  // graceful curved bow gooseneck lantern arm + ribbed warm glowing red-amber silk lantern
  { const baseY = gunY(2.74 / Lh) - 0.06;
    const armPts = [new T.Vector3(0, baseY, 2.74), new T.Vector3(0, baseY + 0.62, 2.84), new T.Vector3(0, baseY + 0.94, 3.06), new T.Vector3(0, baseY + 0.78, 3.24)];
    add(new T.TubeGeometry(new T.CatmullRomCurve3(armPts), 16, 0.020, 7, false), ARM);
    const lx = 0, ly = baseY + 0.56, lz = 3.24;
    const str = new T.CylinderGeometry(0.005, 0.005, 0.16, 4); str.translate(lx, ly + 0.17, lz); add(str, ARM);
    const body = new T.SphereGeometry(0.135, 8, 8); body.scale(0.95, 1.32, 0.95); body.translate(lx, ly, lz); add(body, LAN);
    for (let k = 0; k < 4; k++) { const rb = new T.TorusGeometry(0.132, 0.006, 4, 12); rb.scale(0.95, 1.32, 1); rb.rotateY(k * PI / 4); rb.translate(lx, ly, lz); add(rb, ARM); }
    for (const dy of [0.165, -0.165]) { const cp = new T.CylinderGeometry(0.065, 0.072, 0.036, 8); cp.translate(lx, ly + dy, lz); add(cp, ARM); }
    const ts = new T.CylinderGeometry(0.012, 0.028, 0.13, 6); ts.translate(lx, ly - 0.24, lz); add(ts, TAS); }

  return merge(parts);
};

export const makeRaftGeo = () => {
  const parts = [], add = (g, c) => { let n = g.index ? g.toNonIndexed() : g; if (n.attributes.uv) n.deleteAttribute('uv'); n = crease(n, 48); setColor(n, c); parts.push(n); }, rr = rng(31);
  const NC = 10, rad = 0.098, L = 6.4, bow = z => 0.54 * Math.pow(sm(1.35, L / 2, z), 1.75);
  const LASH = [0.13, 0.085, 0.042], DECK = [0.27, 0.155, 0.068], SEAT = [0.40, 0.29, 0.12];
  const ROPE = [0.36, 0.27, 0.14], LAN = [1.25, 0.34, 0.08], ARM = [0.26, 0.23, 0.085], DK = [0.075, 0.05, 0.032];

  // 10 rich olive-gold bamboo culms with upturned front bow, dark nodes, and recessed hollow ends
  for (let k = 0; k < NC; k++) {
    const x = (k - (NC - 1) / 2) * rad * 2.02, ln = L * (0.975 + 0.04 * rr()), z0 = -L / 2 + (rr() - 0.5) * 0.10, pts = [];
    for (let i = 0; i <= 18; i++) { const z = z0 + ln * i / 18; pts.push(new T.Vector3(x, 0.1 + bow(z), z)); }
    const crv = new T.CatmullRomCurve3(pts), cr = rad * (0.94 + 0.10 * rr()), kk = 0.86 + 0.22 * rr();
    add(new T.TubeGeometry(crv, 24, cr, 10, false), [0.25 * kk, 0.27 * kk, 0.095 * kk]);
    for (const tEnd of [0, 1]) {
      const ep = crv.getPointAt(tEnd), et = crv.getTangentAt(tEnd);
      const cap = new T.CylinderGeometry(cr * 0.68, cr * 0.68, 0.02, 8);
      cap.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), et)); cap.translate(ep.x, ep.y, ep.z); add(cap, [0.10, 0.085, 0.04]);
    }
    for (let n = 0; n < 7; n++) {
      const z = z0 + 0.45 + n * 0.92 + rr() * 0.18; if (z > z0 + ln - 0.12) break;
      const nd = new T.TorusGeometry(cr * 1.03, 0.017, 5, 10); nd.translate(x, 0.1 + bow(z), z); add(nd, [0.14 * kk, 0.145 * kk, 0.05 * kk]);
    }
  }
  // crossbars + dark rattan lashing bands
  const wFull = NC * rad * 2.02 + 0.08;
  for (const z of [-2.55, -0.95, 0.80, 2.35]) {
    const by = 0.1 + bow(z) + rad * 0.96, b = new T.CylinderGeometry(0.046, 0.046, wFull, 8);
    b.rotateZ(PI / 2); b.translate(0, by, z); add(b, LASH);
    for (const sx of [-1, 1]) { const lr = new T.TorusGeometry(0.06, 0.018, 5, 8); lr.rotateY(PI / 2); lr.translate(sx * (wFull / 2 - 0.12), by - 0.02, z); add(lr, DK); }
  }
  // slatted warm wooden mid-deck duckboard platform
  const dY = 0.1 + rad * 1.15;
  for (const sx of [-0.62, 0.62]) { const bt = new T.BoxGeometry(0.08, 0.06, 1.48); bt.translate(sx, dY + 0.02, 0.15); add(bt, LASH); }
  for (let k = 0; k < 7; k++) {
    const pl = new T.BoxGeometry(1.52, 0.042, 0.18); pl.translate(0, dY + 0.068, -0.48 + k * 0.21); add(pl, k % 2 ? DECK : [0.23, 0.13, 0.058]);
  }
  // two woven-bamboo low stools aft of the slatted deck
  for (const sx of [-0.46, 0.46]) {
    const sz = -1.48, sy = 0.1 + rad * 1.05, sw = 0.56, sd = 0.46, sh = 0.34;
    for (const lx of [-1, 1]) for (const lz of [-1, 1]) {
      const leg = new T.CylinderGeometry(0.024, 0.028, sh, 6); leg.translate(sx + lx * (sw / 2 - 0.04), sy + sh / 2, sz + lz * (sd / 2 - 0.04)); add(leg, LASH);
    }
    for (const lz of [-1, 1]) { const r1 = new T.CylinderGeometry(0.018, 0.018, sw - 0.06, 6); r1.rotateZ(PI / 2); r1.translate(sx, sy + 0.13, sz + lz * (sd / 2 - 0.04)); add(r1, LASH); }
    for (const lx of [-1, 1]) { const r2 = new T.CylinderGeometry(0.018, 0.018, sd - 0.06, 6); r2.rotateX(PI / 2); r2.translate(sx + lx * (sw / 2 - 0.04), sy + 0.13, sz); add(r2, LASH); }
    const topF = new T.BoxGeometry(sw + 0.02, 0.045, sd + 0.02); topF.translate(sx, sy + sh + 0.01, sz); add(topF, LASH);
    const pad = new T.BoxGeometry(sw - 0.06, 0.025, sd - 0.06); pad.translate(sx, sy + sh + 0.036, sz); add(pad, SEAT);
  }
  // coiled hemp rope at fore deck + bamboo punting pole along starboard side
  for (let k = 0; k < 3; k++) {
    const rt = new T.TorusGeometry(0.07 + k * 0.042, 0.020, 6, 16); rt.rotateX(PI / 2);
    rt.translate(-0.34, 0.1 + bow(1.32) + rad * 1.12, 1.32); add(rt, k % 2 ? ROPE : [0.30, 0.22, 0.11]);
  }
  { const p = new T.CylinderGeometry(0.032, 0.038, 5.4, 8); p.rotateX(PI / 2); p.rotateY(0.04); p.translate(0.76, 0.25, -0.25); add(p, [0.32, 0.28, 0.12]); }

  // graceful curved bamboo bow lantern arm suspending ribbed red-amber lantern at (0, 1.45, 2.95) matching boatLight
  { const zBase = 2.02, yBase = 0.1 + bow(zBase) + rad * 0.9;
    const armPts = [new T.Vector3(0, yBase, zBase), new T.Vector3(0, yBase + 0.85, zBase + 0.12), new T.Vector3(0, 1.88, 2.66), new T.Vector3(0, 1.74, 2.95)];
    add(new T.TubeGeometry(new T.CatmullRomCurve3(armPts), 18, 0.024, 8, false), ARM);
    const str = new T.CylinderGeometry(0.005, 0.005, 0.16, 4); str.translate(0, 1.65, 2.95); add(str, DK);
    const body = new T.SphereGeometry(0.145, 8, 8); body.scale(0.95, 1.30, 0.95); body.translate(0, 1.45, 2.95); add(body, LAN);
    for (let k = 0; k < 4; k++) { const rb = new T.TorusGeometry(0.142, 0.006, 4, 12); rb.scale(0.95, 1.30, 1); rb.rotateY(k * PI / 4); rb.translate(0, 1.45, 2.95); add(rb, DK); }
    for (const dy of [0.175, -0.175]) { const cp = new T.CylinderGeometry(0.070, 0.076, 0.038, 8); cp.translate(0, 1.45 + dy, 2.95); add(cp, DK); }
    const ts = new T.CylinderGeometry(0.013, 0.028, 0.14, 6); ts.translate(0, 1.20, 2.95); add(ts, [0.85, 0.20, 0.06]); }

  return merge(parts);
};

// sculpted stylized koi/carp/trout geometry (local +Z snout -> -Z forked tail, flared pectoral fins for top-down readability)
const makeFishGeo = () => {
  const rings = [
    [0.50, 0.014, 0.016, 0.00],
    [0.38, 0.095, 0.088, 0.01],
    [0.18, 0.148, 0.145, 0.015],
    [-0.04, 0.132, 0.138, 0.01],
    [-0.26, 0.082, 0.095, 0.00],
    [-0.44, 0.036, 0.052, 0.00],
    [-0.52, 0.016, 0.028, 0.00],
  ];
  const NS = 6, pos = [], idx = [];
  for (let i = 0; i < rings.length; i++) {
    const [z, rx, ry, yc] = rings[i];
    for (let j = 0; j < NS; j++) {
      const a = j / NS * TAU;
      pos.push(sin(a) * rx, yc + cos(a) * ry, z);
    }
    if (i < rings.length - 1) {
      for (let j = 0; j < NS; j++) {
        const a = i * NS + j, b = i * NS + (j + 1) % NS, c = a + NS, d = b + NS;
        idx.push(a, b, c, b, d, c);
      }
    }
  }
  const sn = pos.length / 3; pos.push(0, 0, 0.53);
  for (let j = 0; j < NS; j++) idx.push(sn, (j + 1) % NS, j);

  const pushTri = (a, b, c) => {
    const k = pos.length / 3;
    pos.push(...a, ...b, ...c);
    idx.push(k, k + 1, k + 2, k, k + 2, k + 1);
  };
  pushTri([0, 0.028, -0.48], [0, 0.165, -0.76], [0, 0.0, -0.62]);
  pushTri([0, -0.028, -0.48], [0, 0.0, -0.62], [0, -0.155, -0.75]);
  pushTri([0, 0.138, 0.14], [0, 0.235, -0.08], [0, 0.092, -0.24]);
  for (const s of [-1, 1]) {
    pushTri([s * 0.11, -0.02, 0.25], [s * 0.34, -0.06, 0.02], [s * 0.12, -0.05, 0.02]);
    pushTri([s * 0.08, -0.04, -0.08], [s * 0.20, -0.08, -0.24], [s * 0.06, -0.05, -0.22]);
  }
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
};

// birds, fireflies and chimney smoke
export function buildLife(scene, smokes) {
  const r = rng(404);
  // ---- birds: two wing meshes per bird, flapped about the body axis
  const NB = 90, wing = s => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([0.16, 0, 0, -0.2, 0, 0, -0.06, 0, s * 0.62, 0.16, 0, 0, -0.06, 0, s * 0.62, 0.05, 0.02, s * 0.3], 3)); g.computeVertexNormals(); return g; };
  const bm = patch(new T.MeshLambertMaterial({ color: 0x1c1c20, side: T.DoubleSide }));
  const wl = new T.InstancedMesh(wing(1), bm, NB), wr = new T.InstancedMesh(wing(-1), bm, NB);
  wl.frustumCulled = wr.frustumCulled = false; scene.add(wl, wr);
  const birds = [...Array(NB)].map((_, i) => { const f = i % 6; return { f, t0: f * 1.05 + r() * 0.12, z0: (r() - 0.5) * 30 + (f % 2 ? 14 : -12), h0: 26 + f * 5 + r() * 9, ph: r() * 9, sp: 0.03 + 0.004 * f, a: 0.5 + r() }; });
  const m = new T.Matrix4(), rot = new T.Matrix4(), mm = new T.Matrix4(), BP_ = new T.Vector3();
  const uPx = uniform(1), uH = uniform(900), rnd = (n, k) => { const a = new Float32Array(n * 3); for (let i = 0; i < a.length; i++) a[i] = Math.random() * k; return inst(a, 3); };
  const around = (p, k) => mod(p.sub(cameraPosition).add(k / 2), k).sub(k / 2).add(cameraPosition), depth = p => cameraViewMatrix.mul(vec4(p, 1)).z.negate(); // (a box of points that goes with the camera, each wrapping round to the far side)
  // ---- fireflies
  const fl = (() => { const q = rnd(500, 44), t = U.uTime, ph = fract(q.mul(0.731)).mul(6.283);
    const p = around(q.add(vec3(tSin(t.mul(0.5).add(ph.x)), tSin(t.mul(0.37).add(ph.y)), tSin(t.mul(0.43).add(ph.z))).mul(1.6)), 44), d = depth(p);
    const vA = vertexStage(sstep(22, 14, d).mul(smoothstep(0.5, 2, d)).mul(pow(tSin(t.mul(1.7).add(ph.x.mul(3))).mul(0.5).add(0.5), 3)));
    return pointQuads(500, { at: p, px: clamp(float(60).div(d), 1.5, 7).mul(uPx), color: vec4(vec3(0.75, 1, 0.3).mul(3).mul(sstep(0.5, 0, disc())).mul(vA).mul(sstep(0.4, 0.05, U.uCamDay)), 1), blending: T.AdditiveBlending }); })();
  scene.add(fl);
  if (U.splashPosArr && SPLASH.length) {
    for (let k = 0; k < U.splashPosArr.length; k++) {
      const s = SPLASH[k];
      if (s) {
        const q = P(s.t, s.z, waterLevel(s.t, s.z));
        U.splashPosArr[k].set(q.x, q.y, q.z, 1.0);
      } else U.splashPosArr[k].set(0, 0, 1e6, 0);
    }
  }
  const NP = 14, sc = document.createElement('canvas'); sc.width = sc.height = 64;
  { const x = sc.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,.55)'); g.addColorStop(0.5, 'rgba(255,255,255,.22)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }
  const smokeTex = new T.CanvasTexture(sc);
  const mkSmoke = (list, isMist) => {
    const n = list.length * NP; if (!n) return;
    const pos = new Float32Array(n * 3), up = new Float32Array(n * 3), ph = new Float32Array(n), kd = new Float32Array(n);
    list.forEach((s, i) => { const u = s.p.clone().set(-sin(s.t), cos(s.t), 0); for (let k = 0; k < NP; k++) { const j = i * NP + k; pos.set([s.p.x, s.p.y, s.p.z], j * 3); up.set([u.x, u.y, u.z], j * 3); ph[j] = k / NP + r() * 0.05 + i * 0.37; kd[j] = s.mist || 0; } });
    const aUp = inst(up, 3), aPh = inst(ph, 1), aK = inst(kd, 1), a = fract(U.uTime.mul(mix(0.07, 0.20, aK)).add(aPh)), K = aK.oneMinus(), side = normalize(cross(aUp, vec3(0, 0, 1)));
    const p = inst(pos, 3).add(aUp.mul(a.mul(mix(9, 6.2, aK)))).add(side.mul(a.mul(a).mul(5).mul(K).add(tSin(a.mul(8).add(aPh.mul(40))).mul(mix(0.35, 1.8, aK))).add(a.mul(aK.mul(2.2))))).add(vec3(0, 0, 1).mul(a.mul(mix(1.5, 2.4, aK)).mul(tSin(aPh.mul(23.7))))), d = depth(p);
    const farCull = isMist ? sstep(145, 110, d) : float(1);
    const vA = vertexStage(smoothstep(0, 0.14, a).mul(a.oneMinus().pow(2.1)).mul(smoothstep(2.5, 12, d)).mul(farCull).mul(mix(0.95, 0.14, aK)));
    const vL = float(1);
    const vK = vertexStage(aK);
    const uq = uv(), puff = texture(smokeTex, uq).a.mul(isMist ? tSin(uq.x.mul(10.0).add(uq.y.mul(8.0)).add(U.uTime.mul(1.8))).mul(0.16).mul(vK).add(1.0) : float(1));
    const soft = isMist ? softDepthFade(float(3.2)) : float(1);
    const col = mix(vec3(0.55, 0.56, 0.58), vec3(0.86, 0.93, 0.96), vK).mul(vL);
    const sz = uPx.mul(uH).mul(a.mul(2.0).add(0.5)).mul(aK.mul(1.15).add(1)).div(d.max(1)).min(isMist ? float(210) : float(511)).mul(farCull);
    const sp = pointQuads(n, { at: p, px: sz, color: vec4(col, clamp(puff.mul(vA).mul(soft).mul(0.80), 0.0, 0.72)) });
    sp.renderOrder = isMist ? 5 : 4; if (isMist) sp.userData.waterOver = true; scene.add(sp);
  };
  mkSmoke(smokes.filter(s => !s.mist), false);
  mkSmoke(smokes.filter(s => s.mist), true);
  // awning boats drifting on the lake and the Li River reach
  // awning boat: a solid lofted hull (gunwale, bilge, keel, with a deck closing it), ends swept up, arched mat cover on hoops, bow lantern
  const boatGeo = makeBoatGeo(), raftGeo = makeRaftGeo();
  const NBT = 9, boats = new T.InstancedMesh(boatGeo, patch(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide })), NBT); boats.frustumCulled = false; scene.add(boats);
  // three boats on the reservoir, each keeping to its own stretch of water clear of the islands, so they never bunch up; the rest drift on the river reaches
  const LAKE = [[2.99, -20, 5], [3.2, 18, 6], [3.33, -14, 6]], RIVT = [4.18, 4.62, 4.9, 5.5, 1.7, 0.45];
  const fleet = [...Array(NBT)].map((_, i) => i < 3 ? { lake: 1, t0: LAKE[i][0], z0: LAKE[i][1] * 2, rad: LAKE[i][2], sp: (i % 2 ? 1 : -1) * 0.35, ph: i * 1.7 } : { t0: RIVT[i - 3], sp: i % 2 ? 1 : -1, ph: i * 2.1, k: 0 });
  // how far to one side of the stream's middle a boat may go and still float, its whole length over water deep enough (worked out once along each reach)
  const room = (t, side) => { let o = 0; for (let q = 0.4; q < 9; q += 0.2) { let ok = true; for (const ds of [-3.6, 0, 3.6]) { const tt = t + ds / R, zz = riverZ(t) + (riverZ(tt) - riverZ(t)) + side * (q + 0.9); if (terrain(tt, zz) > waterLevel(tt, zz) - 0.4) ok = false; } if (!ok) break; o = q; } return o; };
  for (const f of fleet) if (!f.lake) { f.room = []; for (let j = 0; j <= 40; j++) { const t = f.t0 + 0.11 * (j / 20 - 1); f.room.push([room(t, -1), room(t, 1)]); } }
  const roomAt = (f, t, side) => { const x = min(39.999, max(0, ((t - f.t0) / 0.11 + 1) * 20)), j = floor(x), k = side < 0 ? 0 : 1; return f.room[j][k] + (f.room[j + 1][k] - f.room[j][k]) * (x - j); };
  // it turns where the stream is widest at either end of its reach; where that is too narrow for its length it does not turn there but drifts back as it lies
  for (const f of fleet) if (!f.lake) { const best = (a, b) => { let bt = f.t0, bw = -1; for (let q = 0; q <= 30; q++) { const t = f.t0 + a + (b - a) * q / 30, w = min(roomAt(f, t, -1), roomAt(f, t, 1)); if (w > bw) { bw = w; bt = t; } } return [bt, bw]; }, [ta, wa] = best(-0.1, -0.035), [tb, wb] = best(0.035, 0.1); f.tm0 = (ta + tb) / 2; f.amp = (tb - ta) / 2; f.turns = min(wa, wb) > 3.7; }
  // a boat's place: the lake's go round in slow ovals, the river's up one side of the stream and down the other, turning at the ends as they drift
  const placeBoat = (f, tm, me, o) => {
    if (f.lake) { const a = f.ph + tm * f.sp / f.rad * 0.9; o.t = f.t0 + cos(a) * f.rad / R; o.z = riverZ(f.t0) + f.z0 * 0.5 + sin(a) * f.rad * 0.7; return o; }
    const a = tm * 0.012 * f.sp + f.ph, s = sin(a), c = cos(a); o.t = f.tm0 + f.amp * s; const side = c >= 0 ? 1 : -1, w = min(2, roomAt(f, o.t, side) * 0.55); let off = f.turns ? side * w * min(1, abs(c) * 4) : min(2.2, roomAt(f, o.t, 1) * 0.6) * 0.7;
    // meeting the visitor's raft, which keeps to the middle, it goes over to the side with more water and lets it by; where the stream is too narrow it waits there close by the bank
    if (me) { const dS = abs(wrap(o.t - me.t)) * R, k = sm(40, 16, dS); if (k > 0) { const l = roomAt(f, o.t, -1), rr = roomAt(f, o.t, 1), sd = f.sd || (f.sd = off >= 0 ? (rr > 2.2 || rr >= l ? 1 : -1) : (l > 2.2 || l >= rr ? -1 : 1)), far = sd * min(3.4, sd < 0 ? l : rr); off += (far - off) * k; } else f.sd = 0; }
    o.z = riverZ(o.t) + off; return o; };
  const b0 = {}, b1 = {}, _rp0 = new T.Vector3(), _rp1 = new T.Vector3();

  // ---- underwater fish schools: dynamically discovered from terrain(), waterLevel() & pools()
  const MAX_THREAT = 5;
  const fishThreats = Array.from({ length: MAX_THREAT }, () => new T.Vector4(0, 0, 1e6, 0));
  const uFishThreat = uniformArray(fishThreats, 'vec4');
  const fishSchools = [];
  const fishMesh = (() => {
    const rf = rng(731);
    const probeOval = (t0, z0, rx, rz, minDep, allowGorge = false) => {
      if (abs(z0) > HW - 8 || (!allowGorge && inGorge(t0))) return null;
      const wl0 = waterLevel(t0, z0);
      let worstDep = 999, maxBed = -999;
      for (const l of LOCKZ) if (hypot(wrap(t0 - l.t) * R, z0 - l.z) < 13 + rx) return null;
      for (const sp of SPLASH) if (hypot(wrap(t0 - sp.t) * R, z0 - sp.z) < 20 + rx) return null;
      for (const [st] of STEPS) if (abs(wrap(t0 - st)) * R < 9 + rx) return null;
      const check = (t, z) => {
        if (abs(z) > HW - 6 || (!allowGorge && inGorge(t))) return false;
        const wl = waterLevel(t, z), bh = terrain(t, z), dp = wl - bh;
        if (dp < minDep || abs(wl - wl0) > 0.25) return false;
        if (abs(riverLift(t + 0.015) - riverLift(t - 0.015)) > 0.26) return false;
        if (dp < worstDep) worstDep = dp;
        if (bh > maxBed) maxBed = bh;
        return true;
      };
      if (!check(t0, z0)) return null;
      const mx = rx + 1.6, mz = rz + 1.6;
      for (let k = 0; k < 12; k++) {
        const a = k / 12 * TAU;
        if (!check(t0 + cos(a) * mx / R, z0 + sin(a) * mz)) return null;
      }
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * TAU;
        if (!check(t0 + cos(a) * rx * 0.55 / R, z0 + sin(a) * rz * 0.55)) return null;
      }
      return { wl: wl0, minDep: worstDep, maxBed };
    };
    const farEnough = (t, z, minD) => fishSchools.every(s => hypot(wrap(t - s.t) * R, z - s.z) >= minD);

    // 1. Large lake schools (auto-discovers across entire reservoir regardless of extent)
    for (let t = 0; t < TAU; t += 0.032) {
      if (fishSchools.length >= 9) break;
      if (inGorge(t)) continue;
      const w = riverW(t); if (w < 24) continue;
      const rz0 = riverZ(t);
      for (const zf of [0.34, -0.30, 0.04, 0.56, -0.52]) {
        if (fishSchools.length >= 9) break;
        const z = rz0 + zf * w * 0.72;
        if (!farEnough(t, z, 20)) continue;
        const rx = 4.8 + rf() * 3.4, rz = 3.4 + rf() * 2.4;
        const ok = probeOval(t, z, rx, rz, 2.4);
        if (!ok) continue;
        const isKoi = fishSchools.length % 2 === 0;
        const sub = 1.5 + rf() * 1.5;
        const swimH = max(ok.maxBed + 0.45, ok.wl - sub);
        fishSchools.push({
          kind: isKoi ? 'lake_koi' : 'lake_trout', t, z, rx, rz, wl: ok.wl, swimH, maxBed: ok.maxBed,
          count: 9 + floor(rf() * 12), speed: 0.10 + rf() * 0.06,
          scale0: 0.26, scale1: 0.52, scatR: 2.6,
        });
      }
    }

    // 2. Marsh & reed shallows schools
    let nMarsh = 0;
    for (let t = 0; t < TAU && nMarsh < 6; t += 0.05) {
      if (inGorge(t) || biome(t, 'marsh') < 0.20 || riverW(t) > 24) continue;
      const rz0 = riverZ(t), w = riverW(t);
      for (const zf of [0.0, 0.42, -0.42]) {
        const z = rz0 + zf * w * 0.58;
        if (!farEnough(t, z, 14)) continue;
        const rx = 2.4 + rf() * 1.8, rz = 1.6 + rf() * 1.3;
        const ok = probeOval(t, z, rx, rz, 0.52);
        if (!ok) continue;
        const swimH = min(ok.wl - 0.28, ok.maxBed + 0.24 + rf() * 0.18);
        fishSchools.push({
          kind: 'marsh', t, z, rx, rz, wl: ok.wl, swimH, maxBed: ok.maxBed,
          count: 14 + floor(rf() * 6), speed: (rf() < 0.5 ? 1 : -1) * (0.28 + rf() * 0.18),
          scale0: 0.16, scale1: 0.30, scatR: 1.6,
        });
        nMarsh++; break;
      }
    }

    // 3. Flowing river reach schools around the rest of the ring
    let nRiv = 0;
    for (let t = 0; t < TAU && nRiv < 14; t += 0.072) {
      if (inGorge(t)) continue;
      const w = riverW(t); if (w > 24 || biome(t, 'marsh') >= 0.20) continue;
      const z = riverZ(t) + (rf() - 0.5) * w * 0.4;
      if (!farEnough(t, z, 22)) continue;
      const rx = 2.8 + rf() * 2.2, rz = min(w * 0.34, 1.5 + rf() * 1.3);
      const ok = probeOval(t, z, rx, rz, 0.62);
      if (!ok) continue;
      const swimH = ok.minDep < 1.8 ? min(ok.wl - 0.30, ok.maxBed + 0.24 + rf() * 0.20) : max(ok.maxBed + 0.38, ok.wl - (0.85 + rf() * 0.75));
      fishSchools.push({
        kind: 'river', t, z, rx, rz, wl: ok.wl, swimH, maxBed: ok.maxBed,
        count: 10 + floor(rf() * 6), speed: (rf() < 0.5 ? 1 : -1) * (0.26 + rf() * 0.18),
        scale0: 0.20, scale1: 0.40, scatR: 1.8,
      });
      nRiv++;
    }

    // 4. Tiny colorful minnow/koi schools inside the calm terraced bowls (falls[0] pools)
    const Pq = pools ? pools() : [];
    for (let k = 0; k < Pq.length; k += 2) {
      const p = Pq[k];
      if (!p || p.rx < 3.6 || p.rz < 3.0) continue;
      fishSchools.push({
        kind: 'pool', t: p.t, z: p.z, rx: p.rx * 0.38, rz: p.rz * 0.36, wl: p.lv,
        swimH: p.lv - 0.42, maxBed: p.lv - 0.95, count: 6 + floor(rf() * 4),
        speed: (k % 4 === 0 ? 1 : -1) * (0.32 + rf() * 0.14),
        scale0: 0.18, scale1: 0.28, scatR: 0.9,
      });
    }

    // 5. Calm pocket schools inside Hidden Gorge channels (adapts dynamically to chZ.length)
    const nCh = chZ ? chZ.length : 0, maxGorge = max(2, min(6, nCh * 2));
    let nGorge = 0;
    for (let ci = 0; ci < nCh && nGorge < maxGorge; ci++) {
      for (let t = G0 + 0.07; t < G1 - 0.03 && nGorge < maxGorge; t += 0.05) {
        const hw = chW(ci, t); if (hw < 3.2) continue;
        const z = chZ[ci](t);
        if (!farEnough(t, z, 15)) continue;
        const rx = min(2.6, hw * 0.52), rz = min(1.5, hw * 0.34);
        const ok = probeOval(t, z, rx, rz, 1.05, true);
        if (!ok) continue;
        const swimH = max(ok.maxBed + 0.30, ok.wl - (0.55 + rf() * 0.45));
        fishSchools.push({
          kind: 'gorge', t, z, rx, rz, wl: ok.wl, swimH, maxBed: ok.maxBed,
          count: 8 + floor(rf() * 5), speed: (rf() < 0.5 ? 1 : -1) * (0.28 + rf() * 0.16),
          scale0: 0.20, scale1: 0.38, scatR: 1.4,
        });
        nGorge++;
      }
    }

    const NF = fishSchools.reduce((a, s) => a + s.count, 0);
    if (!NF) return null;
    const cArr = new Float32Array(NF * 4), axArr = new Float32Array(NF * 4), ofArr = new Float32Array(NF * 4), clArr = new Float32Array(NF * 4);
    // backs the colour of the water's own bed, so that from above they are a stir in the water rather than things laid on it; only in the stone bowls a few muted koi
    const KOI_PAL = [[0.42, 0.13, 0.05], [0.36, 0.30, 0.22], [0.30, 0.16, 0.06], [0.10, 0.11, 0.09]], LAKE_PAL = [[0.045, 0.095, 0.10], [0.055, 0.11, 0.105], [0.04, 0.08, 0.09], [0.075, 0.12, 0.10]];
    const MARSH_PAL = [[0.09, 0.10, 0.045], [0.07, 0.085, 0.04], [0.11, 0.10, 0.05]], RIV_PAL = [[0.07, 0.115, 0.10], [0.095, 0.105, 0.06], [0.055, 0.09, 0.085]];
    const cp0 = new T.Vector3();
    let fi = 0;
    for (const s of fishSchools) {
      P(s.t, s.z, s.swimH, cp0);
      const pal = s.kind == 'pool' ? KOI_PAL : s.kind.startsWith('lake') ? LAKE_PAL : s.kind == 'marsh' ? MARSH_PAL : RIV_PAL;
      const basePh = rf() * TAU, diveRoom = max(0.05, min(0.55, s.swimH - (s.maxBed + 0.22)));
      for (let k = 0; k < s.count; k++) {
        cArr.set([cp0.x, cp0.y, cp0.z, s.scatR], fi * 4);
        axArr.set([s.rx, s.rz, s.speed, basePh], fi * 4);
        const dY = (rf() - 0.5) * min(0.48, max(0.08, (s.wl - 0.32 - (s.maxBed + 0.24)) * 0.48));
        const sc = lerp(s.scale0, s.scale1, Math.pow(rf(), 1.6)), lag = (rf() - 0.5) * 9; // (most of them small, a few large; each a while behind or ahead of the others on the school's way)
        ofArr.set([rf(), min(s.wl - 0.28 - s.swimH, max(-(s.swimH - s.maxBed - 0.22), dY)), lag, sc], fi * 4);
        const pc = pal[floor(rf() * pal.length)], jit = 0.88 + rf() * 0.22;
        clArr.set([min(1, pc[0] * jit), min(1, pc[1] * jit), min(1, pc[2] * jit), diveRoom], fi * 4);
        fi++;
      }
    }

    const aFCtr = inst(cArr, 4), aFAxes = inst(axArr, 4), aFOff = inst(ofArr, 4), aFCol = inst(clArr, 4);
    const vFishNor = varyingProperty('vec3', 'vFishNor');
    const fishPos = Fn(() => {
      const ctr = aFCtr.xyz, scatR = aFCtr.w, diveR = aFCol.w, ax = aFAxes, off = aFOff, tm = U.uTime;
      const camD = length(ctr.sub(cameraPosition));
      const vis = sstep(70.0, 46.0, camD);
      const upW = normalize(vec3(ctr.x.negate(), ctr.y.negate(), 0)).toVar();
      const fwdW = normalize(cross(upW, vec3(0, 0, 1))).toVar();
      const latW = vec3(0, 0, 1);

      // the school wanders about its water on a way that never quite closes; each fish goes the same way a little before or after, at a place of its own in the crowd,
      // and drifts about that place. Its nose points where it is going
      const sd = off.x, way = q => vec3(tSin(q).mul(0.5).add(tSin(q.mul(1.73).add(ax.w.mul(1.3))).mul(0.26)), tCos(q.mul(0.81).add(ax.w)).mul(0.5).add(tSin(q.mul(1.37).add(ax.w.mul(2.1))).mul(0.26)), tSin(q.mul(0.9).add(ax.w.mul(0.7)))).mul(vec3(ax.x, ax.y, 0.22));
      const q0 = tm.mul(ax.z).add(ax.w).add(off.z.mul(ax.z)), a0 = sd.mul(39.7), r0_ = fract(sd.mul(13.71)).sqrt(), w1 = fract(sd.mul(7.13)).mul(0.4).add(0.25), w2 = fract(sd.mul(3.77)).mul(0.35).add(0.2);
      const own = q => vec3(tCos(a0).mul(r0_).mul(ax.x.mul(0.22).add(0.35)).add(tSin(tm.add(q).mul(w1).add(sd.mul(50))).mul(0.45)), tSin(a0).mul(r0_).mul(ax.y.mul(0.22).add(0.3)).add(tSin(tm.add(q).mul(w2).add(sd.mul(80))).mul(0.4)), tSin(tm.add(q).mul(0.6).add(sd.mul(30))).mul(0.09));
      const L0 = way(q0).add(own(0)).toVar(), L1 = way(q0.add(ax.z.mul(0.5))).add(own(0.5)).toVar();
      const baseP = ctr.add(fwdW.mul(L0.x)).add(latW.mul(L0.y)).add(upW.mul(L0.z.add(off.y))).toVar(), dL = L1.sub(L0).toVar(), spd = length(dL.xy).mul(2);
      const orbDir = normalize(fwdW.mul(dL.x).add(latW.mul(dL.y)).add(upW.mul(dL.z.mul(0.6))).add(fwdW.mul(1e-4))).toVar();

      const flee = vec3(0).toVar(), panic = float(0).toVar();
      Loop(MAX_THREAT, ({ i }) => {
        const th = uFishThreat.element(i);
        const dv = baseP.sub(th.xyz).toVar(), dist = length(dv);
        If(dist.lessThan(th.w).and(th.w.greaterThan(2.0)), () => {
          const sc = smoothstep(float(1.5), th.w, dist).oneMinus();
          const flat = dv.sub(upW.mul(dot(dv, upW)));
          flee.addAssign(normalize(flat.add(orbDir.mul(0.05))).mul(sc.mul(scatR)));
          panic.assign(tMax(panic, sc));
        });
      });
      const fleeL = length(flee);
      const fleeCl = flee.mul(tMin(fleeL, scatR).div(tMax(fleeL, 1e-4)));
      const fishP = baseP.add(fleeCl).sub(upW.mul(panic.mul(diveR)));
      const fleeDir = normalize(fleeCl.add(orbDir.mul(0.05)));
      const swimDir = normalize(mix(orbDir, fleeDir, panic.mul(0.85))).toVar();
      const fRight = normalize(cross(upW, swimDir)).toVar();

      const pLoc = positionGeometry;
      const tailW = sstep(0.32, -0.72, pLoc.z);
      const wPh = tm.mul(float(5.2).add(panic.mul(11.0))).add(sd.mul(91.0)).add(pLoc.z.mul(7.2));
      const sway = tSin(wPh).mul(tailW).mul(float(0.04).add(tMin(spd, 1.2).mul(0.09)).add(panic.mul(0.065)));
      const lp = vec3(pLoc.x.add(sway), pLoc.y, pLoc.z).mul(off.w).mul(vis);

      const ng = normalGeometry;
      vFishNor.assign(normalize(fRight.mul(ng.x).add(upW.mul(ng.y)).add(swimDir.mul(ng.z))));
      return fishP.add(fRight.mul(lp.x)).add(upW.mul(lp.y)).add(swimDir.mul(lp.z));
    });
    const fishMat = patch(new T.MeshLambertMaterial({ side: T.DoubleSide }), {
      key: 'fish',
      noMist: true,
      indirectK: () => float(0.92),
      tsl: {
        position: () => fishPos(),
        color: () => vec4(vertexStage(aFCol.rgb.mul(tMax(normalGeometry.y, 0).mul(0.18).add(0.84))), 1),
        normal: () => normalize(cameraViewMatrix.mul(vec4(vFishNor, 0)).xyz),
      },
    });
    const im = new T.InstancedMesh(makeFishGeo(), fishMat, NF);
    const idM = new T.Matrix4();
    for (let i = 0; i < NF; i++) im.setMatrixAt(i, idM);
    im.instanceMatrix.needsUpdate = true;
    im.frustumCulled = false;
    im.castShadow = false;
    im.receiveShadow = true;
    scene.add(im);
    return im;
  })();

  return {
    boatGeo, raftGeo, boatMat: boats.material, fleet, placeBoat, fishSchools, fishMesh,
    resize(px, h) { uPx.value = px; uH.value = h * px * 0.9; },
    update(tm, phi, me, cp) {
      for (let i = 0; i < NB; i++) {
        const b = birds[i], t = b.t0 + tm * b.sp + 0.03 * sin(tm * 0.21 + b.ph), z = b.z0 + 9 * sin(tm * 0.13 + b.ph), h = max(b.h0 + 4 * sin(tm * 0.17 + b.ph * 2), terrain(t, z) + 9, terrain(t + 8 / R, z) + 7, terrain(t - 8 / R, z) + 7); // (over the hills, not through them)
        const s = 1.5 * (cp ? sm(12, 40, P(t, z, h, BP_).distanceTo(cp)) : 1); // always-day ring: birds soar over every reach; shrink cleanly if passing near camera
        frame(t, z, h, 0.3 * cos(tm * 0.13 + b.ph), s, m);
        const fa = sin(tm * (7 + b.a) + b.ph) * 0.7 + 0.15;
        wl.setMatrixAt(i, mm.multiplyMatrices(m, rot.makeRotationAxis(AX, -fa))); wr.setMatrixAt(i, mm.multiplyMatrices(m, rot.makeRotationAxis(AX, fa)));
      }
      wl.instanceMatrix.needsUpdate = wr.instanceMatrix.needsUpdate = true;
      const bPos = U.boatPosArr, bDir = U.boatDirArr, cands = [];
      for (let i = 0; i < NBT; i++) {
        const f = fleet[i]; placeBoat(f, tm - 0.6, me, b0); placeBoat(f, tm, me, b1); const { t, z } = b1; // it points the way it goes, turning as a boat turns; meeting the raft it lies along the stream
        { const ds = wrap(b1.t - b0.t) * R, dz = b1.z - b0.z, along = Math.atan2(R * 0.02, riverZ(t + 0.01) - riverZ(t - 0.01)), way = f.turns === false ? along : Math.hypot(ds, dz) > 1e-4 ? Math.atan2(ds, dz) : f.yaw ?? along; f.yaw ??= way; let d = wrap(way - f.yaw); const dtm = min(0.1, max(0, tm - (f.tm ?? tm))); f.tm = tm; if (dtm == 0) f.yaw = way; else f.yaw += max(-0.25 * dtm, min(0.25 * dtm, d * dtm)); }
        const yaw = f.yaw;
        frame(t, z, waterLevel(t, z) - 0.06 + 0.025 * sin(tm * 1.3 + i), yaw, 1.15, m); boats.setMatrixAt(i, m);
        if (bPos && bDir) {
          const e = m.elements, px = e[12], py = e[13], pz = e[14], fl = Math.hypot(e[8], e[9], e[10]) || 1;
          const d2 = cp ? (px - cp.x) ** 2 + (py - cp.y) ** 2 + (pz - cp.z) ** 2 : i;
          cands.push([d2, px, py, pz, f.lake ? 0.78 : 0.92, e[8] / fl, e[9] / fl, e[10] / fl, 3.65]);
        }
      }
      if (bPos && bDir) {
        if (me) {
          const t0 = me.t - 1.5 / R;
          const hd = Math.atan((raftZ(t0 + 3.2 / R) - raftZ(t0 - 0.8 / R)) / 4);
          const tc = t0 + 1.5 * cos(hd) / R, zc = me.z + 1.5 * sin(hd), wl0 = waterLevel(tc, zc);
          const t1 = tc + 1.2 * cos(hd) / R, z1 = zc + 1.2 * sin(hd);
          P(tc, zc, wl0, _rp0); P(t1, z1, waterLevel(t1, z1), _rp1); _rp1.sub(_rp0).normalize();
          const d2 = cp ? (_rp0.x - cp.x) ** 2 + (_rp0.y - cp.y) ** 2 + (_rp0.z - cp.z) ** 2 : -1;
          cands.push([d2, _rp0.x, _rp0.y, _rp0.z, 0.85, _rp1.x, _rp1.y, _rp1.z, 2.55]);
        }
        cands.sort((a, b) => a[0] - b[0]);
        for (let k = 0; k < bPos.length; k++) {
          const c = cands[k];
          if (c) { bPos[k].set(c[1], c[2], c[3], c[4]); bDir[k].set(c[5], c[6], c[7], c[8]); }
          else bPos[k].set(0, 0, 1e6, 0);
        }
      }
      if (cp) fishThreats[0].set(cp.x, cp.y, cp.z, 9.0);
      else fishThreats[0].set(0, 0, 1e6, 0);
      if (bPos) {
        for (let k = 0; k < 4; k++) {
          const bp = bPos[k];
          if (bp && bp.w > 0.01) fishThreats[k + 1].set(bp.x, bp.y, bp.z, 10.5);
          else fishThreats[k + 1].set(0, 0, 1e6, 0);
        }
      }
      boats.instanceMatrix.needsUpdate = true;
    },
  };
}
