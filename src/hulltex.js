import * as T from 'three';
import { rng, floor, TAU, sin, cos } from './common.js';

function mkTex(c, srgb = true, rep = true) {
  const t = new T.CanvasTexture(c);
  if (rep) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  return t;
}

// Eastern carved walnut-cedar timber wall with subtle vermilion/dark-gold lattice molding
export function easternWallTex() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), r = rng(27);
  x.fillStyle = '#3c2d23'; x.fillRect(0, 0, n, n);
  const cols = 12, pw = n / cols;
  for (let i = 0; i < cols; i++) {
    const px = i * pw, sh = 46 + floor(r() * 18);
    x.fillStyle = `rgb(${sh + 14},${sh + 4},${sh - 6})`;
    x.fillRect(px, 0, pw - 2, n);
    for (let k = 0; k < 22; k++) {
      x.fillStyle = `rgba(18,12,8,${0.05 + r() * 0.08})`;
      x.fillRect(px + r() * pw, 0, 1.5, n);
    }
    x.fillStyle = 'rgba(14,10,8,.78)'; x.fillRect(px + pw - 2, 0, 2, n);
  }
  // Horizontal dark-cedar & muted-vermilion fretwork frieze bands
  x.fillStyle = '#251c16'; x.fillRect(0, 0, n, 38); x.fillRect(0, n - 42, n, 42);
  x.strokeStyle = 'rgba(148,54,36,.62)'; x.lineWidth = 5;
  x.strokeRect(10, 46, n - 20, n - 96);
  x.strokeStyle = 'rgba(196,154,88,.48)'; x.lineWidth = 2.5;
  for (let i = 0; i < 4; i++) x.strokeRect(24 + i * 120, 62, 100, n - 128);
  const gr = x.createLinearGradient(0, 0, 0, n);
  gr.addColorStop(0, 'rgba(16,12,10,.32)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(12,16,14,.5)');
  x.fillStyle = gr; x.fillRect(0, 0, n, n);
  return mkTex(c, true, true);
}

// Warm glowing Eastern wooden lattice paper window (窗棂暖光)
export function latticeWinTex() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(128, 128, 16, 128, 128, 160);
  gr.addColorStop(0, '#fff2c2'); gr.addColorStop(0.55, '#ffbe58'); gr.addColorStop(1, '#d97824');
  x.fillStyle = gr; x.fillRect(0, 0, n, n);
  // Crisp dark-cedar ice-ray / traditional square lattice muntins
  x.strokeStyle = '#261a12'; x.lineWidth = 10;
  x.strokeRect(5, 5, n - 10, n - 10);
  x.lineWidth = 6;
  for (let i = 1; i < 4; i++) {
    const p = i * n / 4;
    x.beginPath(); x.moveTo(p, 0); x.lineTo(p, n); x.moveTo(0, p); x.lineTo(n, p); x.stroke();
  }
  x.lineWidth = 4;
  x.strokeRect(40, 40, n - 80, n - 80);
  return mkTex(c, true, true);
}

// Dark glazed ribbed Chinese roof tile texture (黛瓦)
export function tileRoofTex() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), r = rng(61);
  x.fillStyle = '#262f33'; x.fillRect(0, 0, n, n);
  // Vertical ribbed cylindrical roof tiles + horizontal overlapping courses
  const cols = 16, rows = 10, cw = n / cols, rh = n / rows;
  for (let i = 0; i < cols; i++) {
    const g = x.createLinearGradient(i * cw, 0, (i + 1) * cw, 0);
    g.addColorStop(0, '#182024'); g.addColorStop(0.45, '#3b484e'); g.addColorStop(0.85, '#222b2f'); g.addColorStop(1, '#12181b');
    x.fillStyle = g; x.fillRect(i * cw, 0, cw, n);
  }
  for (let j = 0; j < rows; j++) {
    x.fillStyle = `rgba(10,14,16,${0.42 + r() * 0.2})`;
    x.fillRect(0, j * rh, n, 4);
    x.fillStyle = `rgba(130,152,154,${0.08 + r() * 0.08})`;
    x.fillRect(0, j * rh + 4, n, 2);
  }
  return mkTex(c, true, true);
}

// Ornate antique bronze & brushed-gold astronomical ring texture (for the 5-spoke wheel, crown fins & Armillary Sun!)
export function bronzeAstroTex() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), r = rng(88);
  x.fillStyle = '#4c3e2c'; x.fillRect(0, 0, n, n);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
    const px = col * 128, py = row * 128, v = 64 + floor(r() * 22);
    x.fillStyle = `rgb(${v + 24},${v + 12},${v - 8})`; x.fillRect(px + 2, py + 2, 124, 124);
    x.strokeStyle = 'rgba(20,16,12,.85)'; x.lineWidth = 3; x.strokeRect(px + 1, py + 1, 126, 126);
    // Subtle gold engraved linework & verdigris patina
    x.strokeStyle = 'rgba(204,168,96,.38)'; x.lineWidth = 2; x.strokeRect(px + 10, py + 10, 108, 108);
    if (r() < 0.32) { x.fillStyle = 'rgba(42,108,96,.20)'; x.fillRect(px + 8, py + 104, 112, 14); }
    x.fillStyle = 'rgba(218,184,114,.55)';
    for (let k = 16; k < 120; k += 24) { x.fillRect(px + k, py + 8, 3, 3); x.fillRect(px + k, py + 116, 3, 3); }
  }
  return mkTex(c, true, true);
}
