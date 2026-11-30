import * as T from 'three';
import { rng, floor, hypot, min, max, fbm, noise, PI, TAU, sin, cos } from './common.js';

function mkTex(c, srgb = true, rep = true) {
  const t = new T.CanvasTexture(c);
  if (rep) t.wrapS = t.wrapT = T.RepeatWrapping;
  t.anisotropy = 8;
  if (srgb) t.colorSpace = T.SRGBColorSpace;
  return t;
}

// Owlk / Stranger carved dark timber paneling with verdigris-teal & muted rust-red geometric antler motifs
export function owlkWallTex() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), r = rng(19);
  x.fillStyle = '#332d26'; x.fillRect(0, 0, n, n);
  // vertical dark weathered cedar planks
  const cols = 10, pw = n / cols;
  for (let i = 0; i < cols; i++) {
    const px = i * pw, shade = 44 + floor(r() * 18);
    x.fillStyle = `rgb(${shade + 6},${shade + 2},${shade - 4})`;
    x.fillRect(px, 0, pw - 2, n);
    for (let k = 0; k < 28; k++) {
      x.fillStyle = `rgba(20,16,12,${0.05 + r() * 0.1})`;
      x.fillRect(px + r() * pw, 0, 1 + r() * 2, n);
    }
    x.fillStyle = 'rgba(10,8,6,.85)'; x.fillRect(px + pw - 2, 0, 2, n);
  }
  // verdigris teal & rust-red Stranger geometric trim band
  x.strokeStyle = 'rgba(54,132,124,.72)'; x.lineWidth = 7;
  x.beginPath(); x.moveTo(0, n * 0.16); x.lineTo(n, n * 0.16); x.moveTo(0, n * 0.84); x.lineTo(n, n * 0.84); x.stroke();
  x.strokeStyle = 'rgba(138,60,44,.65)'; x.lineWidth = 4;
  x.beginPath(); x.moveTo(0, n * 0.19); x.lineTo(n, n * 0.19); x.moveTo(0, n * 0.81); x.lineTo(n, n * 0.81); x.stroke();
  // stylized horned arch / eye-ring emblems
  for (const cx of [n * 0.25, n * 0.75]) {
    x.strokeStyle = 'rgba(64,152,140,.62)'; x.lineWidth = 5;
    x.beginPath(); x.arc(cx, n * 0.5, 42, 0, TAU); x.stroke();
    x.beginPath(); x.arc(cx, n * 0.5, 22, 0, TAU); x.stroke();
    x.strokeStyle = 'rgba(148,66,46,.58)'; x.lineWidth = 4;
    for (const s of [-1, 1]) {
      x.beginPath(); x.moveTo(cx + s * 42, n * 0.5);
      x.bezierCurveTo(cx + s * 78, n * 0.42, cx + s * 86, n * 0.28, cx + s * 62, n * 0.22);
      x.stroke();
      x.beginPath(); x.moveTo(cx + s * 36, n * 0.54);
      x.lineTo(cx + s * 72, n * 0.72); x.stroke();
    }
  }
  // grime & weathering gradient
  const gr = x.createLinearGradient(0, 0, 0, n);
  gr.addColorStop(0, 'rgba(12,18,18,.32)'); gr.addColorStop(0.5, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(10,16,14,.55)');
  x.fillStyle = gr; x.fillRect(0, 0, n, n);
  return mkTex(c, true, true);
}

// Cutout glowing amber lantern texture (silhouetted woodland branches against warm fire, like steam_2.jpg)
export function lanternTex() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), r = rng(53);
  const gr = x.createLinearGradient(0, 0, 0, n);
  gr.addColorStop(0, '#ff8e38'); gr.addColorStop(0.5, '#ffcf70'); gr.addColorStop(1, '#ff7a28');
  x.fillStyle = gr; x.fillRect(0, 0, n, n);
  // dark cutout tree/antler silhouette bars
  x.strokeStyle = '#19130e'; x.fillStyle = '#19130e'; x.lineCap = 'round';
  x.fillRect(0, 0, n, 18); x.fillRect(0, n - 18, n, 18);
  for (let i = 0; i < 6; i++) {
    const bx = 22 + i * 42 + (r() - 0.5) * 10;
    x.lineWidth = 7 + r() * 4;
    x.beginPath(); x.moveTo(bx, n); x.lineTo(bx + (r() - 0.5) * 14, 24 + r() * 40); x.stroke();
    for (let k = 0; k < 3; k++) {
      const yy = n * (0.3 + k * 0.22), s = k % 2 ? 1 : -1;
      x.lineWidth = 4; x.beginPath(); x.moveTo(bx, yy); x.lineTo(bx + s * (16 + r() * 14), yy - 22 - r() * 16); x.stroke();
    }
  }
  return mkTex(c, true, true);
}

// Circular emerald-green branch-tracery window (like Cinder Isles Island Tower in ign_cinder_1.jpg)
export function towerWinTex() {
  const n = 256, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d');
  const gr = x.createRadialGradient(128, 128, 12, 128, 128, 124);
  gr.addColorStop(0, '#8affde'); gr.addColorStop(0.45, '#2ad4a4'); gr.addColorStop(0.85, '#0f5c4e'); gr.addColorStop(1, '#082420');
  x.fillStyle = gr; x.fillRect(0, 0, n, n);
  x.strokeStyle = '#18211e'; x.lineWidth = 14;
  x.beginPath(); x.arc(128, 128, 114, 0, TAU); x.stroke();
  x.lineWidth = 9;
  for (let i = 0; i < 6; i++) {
    const a = i * TAU / 6;
    x.beginPath(); x.moveTo(128 + cos(a) * 28, 128 + sin(a) * 28);
    x.quadraticCurveTo(128 + cos(a + 0.35) * 74, 128 + sin(a + 0.35) * 74, 128 + cos(a) * 114, 128 + sin(a) * 114);
    x.stroke();
  }
  x.lineWidth = 7; x.beginPath(); x.arc(128, 128, 30, 0, TAU); x.stroke();
  return mkTex(c, true, false);
}

// Dark weathered bronze/steel structural hull texture with subtle rivets & patina
export function bronzeHullTex() {
  const n = 512, c = document.createElement('canvas'); c.width = c.height = n;
  const x = c.getContext('2d'), r = rng(88);
  x.fillStyle = '#383a36'; x.fillRect(0, 0, n, n);
  for (let row = 0; row < 4; row++) for (let col = 0; col < 4; col++) {
    const px = col * 128, py = row * 128, v = 48 + floor(r() * 20);
    x.fillStyle = `rgb(${v + 8},${v + 5},${v})`; x.fillRect(px + 2, py + 2, 124, 124);
    x.strokeStyle = 'rgba(15,18,16,.85)'; x.lineWidth = 3; x.strokeRect(px + 1, py + 1, 126, 126);
    if (r() < 0.28) {
      x.fillStyle = 'rgba(42,96,88,.22)'; x.fillRect(px + 6, py + 6, 116, 14);
    }
    x.fillStyle = 'rgba(145,138,118,.35)';
    for (let k = 12; k < 120; k += 24) { x.fillRect(px + k, py + 8, 3, 3); x.fillRect(px + k, py + 116, 3, 3); }
  }
  return mkTex(c, true, true);
}
