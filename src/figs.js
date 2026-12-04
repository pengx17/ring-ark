// the one figure of one stroke that lies in the land: out of the round pool below the dam, and down the river to the bridge in the maples. It is seen whole from a
// round stone high on the snowy range
import * as T from 'three';
import { R, PI, P } from './common.js';
import { riverZ, riverW, waterLevel, POOL } from './terrain.js';

export const N = 120, AT = u => POOL.t + (POOL.end - POOL.t) * u;
export function figs() {
  // (its edge, for the sparks: round the pool, and down both banks)
  const rim = [], K = R - POOL.h, wl = waterLevel(POOL.t, POOL.z); for (let i = 0; i < 64; i++) { const a = i / 64 * 2 * PI, t = POOL.t + Math.cos(a) * POOL.r / K, z = POOL.z + Math.sin(a) * POOL.r; if (Math.cos(a) > 0.9) continue; rim.push(P(t, z, wl + 0.5)); }
  const banks = []; for (let i = 8; i < N * 2; i++) { const u = i / (N * 2 - 1), t = AT(u); for (const s of [-1, 1]) { const z = riverZ(t) + s * (riverW(t) + 0.4); banks.push([u, P(t, z, waterLevel(t, z) + 0.4)]); } }
  return [{ id: 'river', rim, banks, p: P(POOL.t, POOL.z, waterLevel(POOL.t, POOL.z)), r: POOL.r, pts: Array.from({ length: N }, (_, i) => { const t = AT(i / (N - 1)), z = i ? riverZ(t) : POOL.z; return P(t, z, waterLevel(t, z) + 0.1); }) }];
}
