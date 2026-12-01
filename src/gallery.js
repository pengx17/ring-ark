// The asset gallery: every model of the scene on its own, on a neutral patch of ground, in the scene's materials and painted light,
// so each can be judged and fixed by itself. ?set=trees|pines|bamboo|small|boats picks a sheet; ?only=<id> shows one asset from
// four sides; ?cols= sets the grid.
import * as T from 'three';
import { U, patch, SWAY, frame, R, ALPHA, SMOOTH, merge } from './common.js';
import { branchTree, crownPaintMat, clumpCardMat, lpBamboo, bambooSprig, leafCardMat, needleCardMat, bambooLeafMat, facetRock, scaleCards, BIRCH_MARKS } from './trees.js';
import { makeBoatGeo, makeRaftGeo } from './life.js';

const Q = new URLSearchParams(location.search);
U.uPaint.value = 1; U.uLook.value = 1;
const phi = Math.PI / 2 + 0.55; U.uSun.value.set(Math.sin(ALPHA) * Math.cos(phi), Math.sin(ALPHA) * Math.sin(phi), Math.cos(ALPHA));

const renderer = new T.WebGLRenderer({ antialias: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio)); renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = T.ACESFilmicToneMapping; renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
renderer.setScissorTest(true); document.body.appendChild(renderer.domElement);

const scene = new T.Scene(), base = frame(0, 0, 0); // the floor of the drum at t = 0, where up is +y
const amb = new T.AmbientLight(0xc8d4e6, 1.15); scene.add(amb);
const sun = new T.DirectionalLight(0xfff0dc, 6.2); sun.castShadow = true; sun.shadow.mapSize.set(4096, 4096);
const sc = sun.shadow.camera; sc.left = sc.bottom = -16; sc.right = sc.top = 16; sc.near = 1; sc.far = 200; sc.updateProjectionMatrix(); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.04;
const c0 = new T.Vector3().setFromMatrixPosition(base); sun.target.position.copy(c0).add(new T.Vector3(0, 4, 0)); sun.position.copy(sun.target.position).addScaledVector(U.uSun.value, 80); scene.add(sun, sun.target);
{ const g = new T.CircleGeometry(90, 96); g.rotateX(-Math.PI / 2); const m = patch(new T.MeshStandardMaterial({ color: 0x4f8a2e, roughness: 1 }), { key: 'gground' }); const ground = new T.Mesh(g, m); ground.matrixAutoUpdate = false; ground.matrix.copy(base); ground.receiveShadow = true; scene.add(ground); }

// the scene's own materials (as veg.js and village.js make them)
const styM = patch(new T.MeshStandardMaterial({ vertexColors: true, flatShading: !SMOOTH, roughness: 0.92 }), { key: 'sty', vert: SWAY('.0011'), diffuse: BIRCH_MARKS });
const styF = patch(new T.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.95 }), { key: 'styF' });
const bamM = patch(new T.MeshStandardMaterial({ vertexColors: true, flatShading: !SMOOTH, roughness: 0.9, side: T.DoubleSide }), { key: 'lpbamboo', vert: SWAY('.0022', '2.') });
const paintM = patch(new T.MeshStandardMaterial({ roughness: 0.6, vertexColors: true, side: T.DoubleSide }));
const boatM = patch(new T.MeshLambertMaterial({ vertexColors: true, side: T.DoubleSide }));

const G = [.15, .26, .07], G2 = [.12, .23, .08], G3 = [.18, .28, .07], G4 = [.11, .21, .09]; // olive greens, darker than the grass
const tree = (sd, f, tn, geo = false) => { const t = branchTree(sd, f, tn, false, [1, 1, 1], geo), o = []; if (t.leaf) o.push([t.leaf, t.painted ? crownPaintMat() : styM]); o.push([t.trunk, styM]); if (t.cards) o.push([t.cards, t.needle ? needleCardMat() : t.anime ? clumpCardMat(t.ntex || 0) : leafCardMat()]); return o; };
const SETS = {
  trees: [['香樟 camphor', () => tree(11, 'camphor', G)], ['圆冠 round', () => tree(14, 'round', G2)], ['丛生 multi', () => tree(17, 'multi', G3)], 
    ['小树 young', () => tree(23, 'young', G)], ['斜干 lean', () => tree(26, 'lean', G2)], ['老树 old', () => tree(19, 'old', [.06, .25, .07])], ['修剪树 topiary', () => tree(31, 'topiary', [.06, .2, .05])], ['秋枫 autumn', () => tree(15, 'autumn', [.86, .2, .015])],
    ['红枫 maple', () => tree(16, 'maple', [.68, .07, .02])], ['金枫 autumn', () => tree(17, 'autumn', [.88, .34, .015])]],
  pines: [['松 pine 1', () => tree(61, 'pine', [.05, .16, .095])], ['松 pine 2', () => tree(62, 'pine', [.045, .15, .1])], ['云片松 cloud 1', () => tree(5, 'cloud', [.07, .2, .12])], ['云片松 cloud 2', () => tree(6, 'cloud', [.06, .18, .13])]],
  bamboo: [['竹林竹丛', () => { const g = lpBamboo(1, 9); return [[g, bamM], [g.userData.leaves, bambooLeafMat()], ...(g.userData.body ? [[g.userData.body, clumpCardMat(6)]] : [])]; }], ['竹林竹丛 远景版', () => { const g = lpBamboo(1, 9, true); return [[g, bamM], [g.userData.leaves, bambooLeafMat()], ...(g.userData.body ? [[g.userData.body, clumpCardMat(6)]] : [])]; }],
    ['村子竹丛', () => { const g = lpBamboo(70, 4, false, 0.58); return [[g, paintM], [g.userData.leaves, bambooLeafMat(true)]]; }], ['嫩竹', () => { const g = bambooSprig(5); return [[g, bamM], [g.userData.leaves, bambooLeafMat()]]; }]],
  small: [['灌木', () => { const b = branchTree(21, 'shrub', [.035, .12, .06]); b.trunk.scale(0.75, 0.75, 0.75); scaleCards(b.cards, 0.75); return [[b.trunk, styM], [b.cards, clumpCardMat(5)]]; }], ['秋林矮丛', () => { const b = branchTree(26, 'shrub', [.74, .18, .012]); b.trunk.scale(1, 0.45, 1); scaleCards(b.cards, 1, 0.45, 1); return [[b.trunk, styM], [b.cards, clumpCardMat()]]; }],
    ...[1, 2, 3, 4, 5].map(j => ['石头 ' + j, () => [[facetRock(j + 1).scale(1.4, 1.4, 1.4), styF]]])],
  geo: [['圆冠 插片', () => tree(14, 'round', G2)], ['圆冠 几何叶', () => tree(14, 'round', G2, true)], ['秋枫 插片', () => tree(15, 'autumn', [.86, .2, .015])], ['秋枫 几何叶', () => tree(15, 'autumn', [.86, .2, .015], true)]],
  boats: [['竹筏', () => [[makeRaftGeo(), boatM]]], ['乌篷船', () => [[makeBoatGeo(), boatM]]]],
};
const only = Q.get('only'), set = Q.get('set') || 'trees';
let items = SETS[set] || SETS.trees; if (only) { const it = Object.values(SETS).flat().find(([n]) => n.includes(only)); items = [0, 1, 2, 3].map(k => [it[0] + ' ' + ['前', '右', '后', '左'][k], it[1], k * Math.PI / 2]); }
const objs = items.map(([name, mk, yaw0]) => { const grp = new T.Group(); for (const [g, m] of mk()) { const me = new T.Mesh(g, m); me.castShadow = true; me.receiveShadow = !m.userData.noRecv; grp.add(me); } grp.matrixAutoUpdate = false; grp.matrix.copy(base); scene.add(grp); grp.updateMatrixWorld(true);
  const bb = new T.Box3().setFromObject(grp), c = bb.getCenter(new T.Vector3()), r = bb.getSize(new T.Vector3()).length() / 2; return { name, grp, c, r, yaw: yaw0 ?? 0.7 }; });
const cols = +Q.get('cols') || Math.min(objs.length, only ? 2 : objs.length <= 4 ? objs.length : objs.length <= 6 ? 3 : 5), rows = Math.ceil(objs.length / cols);
const cam = new T.PerspectiveCamera(30, 1, 0.1, 500), sky = new T.Color(0x8fb6d2), lab = document.getElementById('labels');
function draw() {
  const W = innerWidth, H = innerHeight, cw = Math.floor(W / cols), ch = Math.floor(H / rows); lab.innerHTML = '';
  objs.forEach((o, i) => { const cx = (i % cols) * cw, cy = Math.floor(i / cols) * ch;
    for (const q of objs) q.grp.visible = q === o;
    cam.aspect = cw / ch; cam.updateProjectionMatrix(); const d = o.r / Math.sin(cam.fov / 2 * Math.PI / 180) * (cam.aspect < 1 ? 1.15 / cam.aspect : 1.05) * (+Q.get('zoom') || 1);
    cam.position.copy(o.c).add(new T.Vector3(Math.sin(o.yaw) * d * 0.94, d * 0.32, Math.cos(o.yaw) * d * 0.94)); cam.up.set(0, 1, 0); cam.lookAt(o.c.clone().add(new T.Vector3(0, (+Q.get('ly') || 0) * o.r, 0)));
    renderer.setViewport(cx, H - cy - ch, cw, ch); renderer.setScissor(cx, H - cy - ch, cw, ch); renderer.setClearColor(sky); renderer.render(scene, cam);
    const el = document.createElement('div'); el.textContent = o.name; el.style.cssText = `position:absolute;left:${cx + 8}px;top:${cy + 6}px;font:14px sans-serif;color:#fff;background:#0007;padding:2px 7px;border-radius:3px`; lab.appendChild(el); });
}
let n = 0; renderer.setAnimationLoop(() => { draw(); if (++n == 3) document.title = 'ready'; });
addEventListener('resize', () => renderer.setSize(innerWidth, innerHeight));
