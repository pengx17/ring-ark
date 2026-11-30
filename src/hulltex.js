import * as T from 'three';
import { rng, floor, hypot, min, max, fbm, noise } from './common.js';

// procedural plated-hull trim: albedo, normal (from height) and roughness, tileable
export function hullTex(seed = 5) {
  const n = 1024, r = rng(seed), mk = () => { const c = document.createElement('canvas'); c.width = c.height = n; return c; };
  const C = mk(), H = mk(), Rg = mk(), c = C.getContext('2d'), h = H.getContext('2d'), g = Rg.getContext('2d');
  c.fillStyle = '#9a9ea4'; c.fillRect(0, 0, n, n); h.fillStyle = '#808080'; h.fillRect(0, 0, n, n); g.fillStyle = '#a0a0a0'; g.fillRect(0, 0, n, n);
  const panels = [];
  const split = (x, y, w, hh, d) => {
    const big = max(w, hh);
    if (d > 0 && (big > 300 || (big > 110 && r() < 0.72))) {
      if (w > hh) { const k = floor(w * (0.3 + 0.4 * r()) / 16) * 16 || 16; split(x, y, k, hh, d - 1); split(x + k, y, w - k, hh, d - 1); }
      else { const k = floor(hh * (0.3 + 0.4 * r()) / 16) * 16 || 16; split(x, y, w, k, d - 1); split(x, y + k, w, hh - k, d - 1); }
    } else panels.push([x, y, w, hh]);
  };
  split(0, 0, n, n, 7);
  for (const [x, y, w, hh] of panels) {
    const q = r(), s = floor(138 + r() * 50);
    let col = `rgb(${s},${s + 2},${s + 6})`;
    if (q < 0.05) col = `rgb(${floor(s * 0.95)},${floor(s * 0.62)},${floor(s * 0.38)})`; else if (q < 0.13) col = `rgb(${floor(s * 0.5)},${floor(s * 0.53)},${floor(s * 0.58)})`; else if (q < 0.2) col = `rgb(${s + 22},${s + 20},${s + 12})`;
    c.fillStyle = col; c.fillRect(x, y, w, hh);
    const hv = floor(118 + r() * 26); h.fillStyle = `rgb(${hv},${hv},${hv})`; h.fillRect(x, y, w, hh);
    const rv = floor(120 + r() * 90); g.fillStyle = `rgb(${rv},${rv},${rv})`; g.fillRect(x, y, w, hh);
    const gr = c.createLinearGradient(0, y, 0, y + hh); gr.addColorStop(0, 'rgba(40,32,24,.0)'); gr.addColorStop(0.6, 'rgba(40,32,24,.03)'); gr.addColorStop(1, 'rgba(40,32,24,.3)');
    c.fillStyle = gr; c.fillRect(x, y, w, hh);
    if (r() < 0.12 && w > 60 && hh > 50) { // louvre vent
      for (let yy = y + 12; yy < y + hh - 12; yy += 9) { c.fillStyle = 'rgba(15,17,20,.75)'; c.fillRect(x + 12, yy, w - 24, 4); h.fillStyle = '#404040'; h.fillRect(x + 12, yy, w - 24, 4); h.fillStyle = '#a8a8a8'; h.fillRect(x + 12, yy + 4, w - 24, 2); }
    } else if (r() < 0.06 && w > 80 && hh > 30) { // faded hazard stripe
      c.save(); c.beginPath(); c.rect(x + 8, y + hh - 26, w - 16, 16); c.clip();
      for (let k = -20; k < w + 20; k += 22) { c.fillStyle = 'rgba(190,150,50,.75)'; c.beginPath(); c.moveTo(x + k, y + hh - 10); c.lineTo(x + k + 11, y + hh - 10); c.lineTo(x + k + 27, y + hh - 26); c.lineTo(x + k + 16, y + hh - 26); c.fill(); }
      c.restore();
    }
    c.strokeStyle = 'rgba(22,24,28,.9)'; c.lineWidth = 3; c.strokeRect(x, y, w, hh);
    h.strokeStyle = '#303030'; h.lineWidth = 4; h.strokeRect(x, y, w, hh);
    g.strokeStyle = '#f0f0f0'; g.lineWidth = 4; g.strokeRect(x, y, w, hh);
    const riv = (px, py) => { c.fillStyle = 'rgba(215,218,224,.8)'; c.beginPath(); c.arc(px, py, 1.8, 0, 7); c.fill(); c.fillStyle = 'rgba(0,0,0,.35)'; c.beginPath(); c.arc(px + 1, py + 1.5, 1.8, 0, 7); c.fill(); h.fillStyle = '#e0e0e0'; h.beginPath(); h.arc(px, py, 2.6, 0, 7); h.fill(); };
    if (w > 40 && hh > 40) { for (let px = x + 9; px < x + w - 6; px += 24) { riv(px, y + 9); riv(px, y + hh - 9); } for (let py = y + 33; py < y + hh - 30; py += 24) { riv(x + 9, py); riv(x + w - 9, py); } }
  }
  for (let i = 0; i < 90; i++) { const x = r() * n, y = r() * n, l = 40 + r() * 220, w = 2 + r() * 7, gr = c.createLinearGradient(0, y, 0, y + l); gr.addColorStop(0, `rgba(50,36,24,${0.1 + 0.2 * r()})`); gr.addColorStop(1, 'rgba(50,36,24,0)'); c.fillStyle = gr; c.fillRect(x, y, w, l); }
  { const im = c.getImageData(0, 0, n, n), d = im.data; for (let i = 0; i < d.length; i += 4) { const k = (r() - 0.5) * 14; d[i] += k; d[i + 1] += k; d[i + 2] += k; } c.putImageData(im, 0, 0); }
  // height -> normal
  const N = mk(), nc = N.getContext('2d'), hd = h.getImageData(0, 0, n, n).data, out = nc.createImageData(n, n), o = out.data;
  const at = (x, y) => hd[(((y + n) % n) * n + (x + n) % n) * 4];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const dx = (at(x + 1, y) - at(x - 1, y)) / 255 * 2.2, dy = (at(x, y + 1) - at(x, y - 1)) / 255 * 2.2, l = hypot(dx, dy, 1), i = (y * n + x) * 4;
    o[i] = 127.5 - 127.5 * dx / l; o[i + 1] = 127.5 + 127.5 * dy / l; o[i + 2] = 127.5 + 127.5 / l; o[i + 3] = 255;
  }
  nc.putImageData(out, 0, 0);
  const tx = (cv, srgb) => { const t = new T.CanvasTexture(cv); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; if (srgb) t.colorSpace = T.SRGBColorSpace; return t; };
  return { c: tx(C, 1), n: tx(N), r: tx(Rg) };
}

// aged lime plaster: mottling, damp blotches, hairline cracks, drip streaks
export function plasterTex() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n; const x = c.getContext('2d'), im = x.createImageData(n, n), d = im.data, r = rng(9);
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = i / n * 6.2832, b = j / n * 6.2832, X = Math.cos(a) * 2, Y = Math.sin(a) * 2, Z = Math.cos(b) * 2, W2 = Math.sin(b) * 2;
    const m = fbm(X + W2 * 0.7, Y + 3, Z + W2 * 0.3, 5), bl = Math.max(0, fbm(X * 0.6 + 9, Y * 0.6 + Z * 0.5, W2 * 0.6, 3) - 0.08) * 2.2, g = (r() - 0.5) * 10;
    const v = 226 + m * 46 - bl * 60 + g, k = (j * n + i) * 4;
    d[k] = v; d[k + 1] = v * 0.975 - bl * 4; d[k + 2] = v * 0.93 - bl * 10; d[k + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  for (let k = 0; k < 14; k++) { let px = r() * n, py = r() * n, a = r() * 6.28; x.strokeStyle = 'rgba(70,60,50,.35)'; x.lineWidth = 0.8; x.beginPath(); x.moveTo(px, py); for (let s = 0; s < 40; s++) { a += (r() - 0.5) * 0.9; px += Math.cos(a) * 5; py += Math.sin(a) * 5; x.lineTo(px, py); } x.stroke(); }
  for (let k = 0; k < 26; k++) { const px = r() * n, py = r() * n, l = 50 + r() * 160, g = x.createLinearGradient(0, py, 0, py + l); g.addColorStop(0, 'rgba(80,66,48,.16)'); g.addColorStop(1, 'rgba(80,66,48,0)'); x.fillStyle = g; x.fillRect(px, py, 3 + r() * 8, l); }
  const t = new T.CanvasTexture(c); t.wrapS = t.wrapT = T.RepeatWrapping; t.anisotropy = 8; t.colorSpace = T.SRGBColorSpace;
  return t;
}
