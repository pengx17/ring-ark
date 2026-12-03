import { ZH, tr } from './lang.js';
const A = (u, s) => `<a href="${u}" target="_blank" rel="noopener">${s}</a>`, G = (r, s) => A('https://github.com/' + r, s), P = (r, s, d) => `<li>${G(r, s)}<span class="d">${tr(`（${d}）`, ` (${d})`)}</span></li>`;
const TEXT = ZH ? `<h2>致 谢</h2>
<section><p class="k">灵感与致敬</p>
<p class="lead">这片环形山水，从空间结构到画面语言，都深受两部我非常喜欢的作品影响：</p>
<p class="g">《星际拓荒：眼之回响》<i>Outer Wilds: Echoes of the Eye</i><small>Mobius Digital · 2021</small></p><p>一切始于对那座环形巨构的着迷——环形太空站、绕环流淌的河道、峡谷、大坝与木筏。我把这份空间骨架提炼出来，装进了一片东方的星海山水。</p>
<p class="g">《见证者》<i>The Witness</i><small>Thekla, Inc. · 2016</small></p><p>整个场景的美术与光影大量借鉴了它的风格：明净纯粹的色彩、利落的切面山石，以及那种不必多言、把巧思留给观察者的克制。</p>
<p class="n">出于对两部作品的喜爱与尊重，我在世界里也留了一点小小的致敬。本项目为爱好者独立创作，与两家工作室及创作者无任何关联，作品名称归各自权利人所有。</p></section>
<section><p class="k">开源与素材</p>
<p class="lead">感谢这些开源项目让这个网页得以成真：</p>
<ul class="os">${P('mrdoob/three.js', 'three.js', '渲染与水纹法线')}${P('GPUOpen-Effects/FidelityFX-FSR', 'AMD FSR 1', '画面放大')}${P('iryoku/smaa', 'SMAA', '抗锯齿')}${P('owenyuwono/poseidon', 'poseidon', '水面反光')}${P('baditaflorin/threejs-water-free', 'threejs-water-free', '水色与折射')}${P('norio/three-stylized-water', 'three-stylized-water', '水下泡沫影')}${P('CaptainProton42/GodotWaterfallShader', 'GodotWaterfallShader', '瀑布着色')}${P('abenoharukas/waterfall', 'abenoharukas/waterfall', '瀑布分层参考')}</ul>
<p class="meta">贴图来自 ${A('https://ambientcg.com', 'ambientCG')}（CC0），声音与音乐由 ${A('https://elevenlabs.io', 'ElevenLabs')} 生成 · ${A('LICENSES.txt', '完整的许可文本')}</p>
<p class="repo">本项目源码以 MIT 协议开源于 ${A('https://github.com/pengx17/ring-ark', 'github.com/pengx17/ring-ark')}</p></section>` : `<h2>Credits</h2>
<section><p class="k">Inspiration</p>
<p class="lead">From the shape of the ring to the look of the picture, this world owes a great deal to two games I love:</p>
<p class="g">Outer Wilds: Echoes of the Eye<small>Mobius Digital · 2021</small></p><p>It started with a fascination with that ring world: a station in space, a river looping full circle, a gorge, a dam, and rafts. I kept the bare idea of that space and filled it with an Eastern landscape of mountains and water.</p>
<p class="g">The Witness<small>Thekla, Inc. · 2016</small></p><p>The art direction and lighting draw heavily on its style: crisp, pure colors, cleanly faceted rock, and a quiet restraint that leaves its subtleties to the observer.</p>
<p class="n">Out of love and respect for both games, I left a small homage in this world as well. This is an independent fan project. It is not affiliated with either studio or its creators, and all titles remain the property of their respective owners.</p></section>
<section><p class="k">Open source and assets</p>
<p class="lead">With thanks to the open-source projects that made this possible:</p>
<ul class="os">${P('mrdoob/three.js', 'three.js', 'rendering, water normals')}${P('GPUOpen-Effects/FidelityFX-FSR', 'AMD FSR 1', 'upscaling')}${P('iryoku/smaa', 'SMAA', 'antialiasing')}${P('owenyuwono/poseidon', 'poseidon', 'water reflections')}${P('baditaflorin/threejs-water-free', 'threejs-water-free', 'water color, refraction')}${P('norio/three-stylized-water', 'three-stylized-water', 'underwater foam shadows')}${P('CaptainProton42/GodotWaterfallShader', 'GodotWaterfallShader', 'waterfall shading')}${P('abenoharukas/waterfall', 'abenoharukas/waterfall', 'waterfall layering reference')}</ul>
<p class="meta">Textures from ${A('https://ambientcg.com', 'ambientCG')} (CC0); sounds and music generated with ${A('https://elevenlabs.io', 'ElevenLabs')} · ${A('LICENSES.txt', 'Full license texts')}</p>
<p class="repo">Source code (MIT): ${A('https://github.com/pengx17/ring-ark', 'github.com/pengx17/ring-ark')}</p></section>`;
const CSS = `#crb{position:fixed;right:calc(22px + env(safe-area-inset-right));bottom:calc(18px + env(safe-area-inset-bottom));z-index:6;font:13px/1 inherit;font-family:inherit;letter-spacing:.3em;color:#e9d7ac;opacity:.62;background:none;border:0;padding:12px 8px;cursor:pointer;text-shadow:0 1px 8px #000;transition:opacity .3s}#crb:hover{opacity:1}
#crd{position:fixed;inset:0;z-index:7;overflow:auto;background:#05070be3;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:#e9dfc8;font-family:"Songti SC","Noto Serif SC","STSong",-apple-system,"PingFang SC","Microsoft YaHei",serif;opacity:0;pointer-events:none;transition:opacity .45s;-webkit-overflow-scrolling:touch;overscroll-behavior:contain;-webkit-font-smoothing:antialiased}#crd.on{opacity:1;pointer-events:auto}
#crd>div{max-width:600px;margin:0 auto;padding:calc(4.6vh + env(safe-area-inset-top)) 28px calc(5vh + env(safe-area-inset-bottom));text-align:left}
#crd h2{font-weight:400;font-size:25px;letter-spacing:.4em;text-align:center;margin:0 0 3.2vh .4em}#crd section{margin:0 0 3.4vh}#crd section:last-child{margin-bottom:0}#crd p{font-size:14.5px;line-height:1.85;margin:0 0 .5em;opacity:.9}
#crd .k{color:#d9b36c;font-size:13px;letter-spacing:.24em;border-bottom:1px solid #d9b36c38;padding-bottom:.55em;margin-bottom:.95em;opacity:1}#crd .lead{opacity:.78;margin-bottom:.75em}#crd .g{font-size:17px;margin:1em 0 .16em;opacity:1}#crd .g i{font-size:13px;opacity:.72;margin-left:.35em;font-style:italic}#crd .g small{display:block;font-size:12px;letter-spacing:.08em;opacity:.58;margin-top:.08em}#crd .n{font-size:13px;line-height:1.8;opacity:.62;margin-top:1.15em}
#crd .os{display:flex;flex-wrap:wrap;gap:6px 18px;list-style:none;margin:0 0 .95em;padding:0;font-size:13.5px;line-height:1.75;opacity:.94}#crd .os li{white-space:nowrap}#crd .d{font-size:12px;opacity:.62}#crd .meta{font-size:13px;opacity:.78;margin:0 0 .55em}#crd .repo{font-size:13.5px;opacity:.9;margin:0}
#crd a{color:#f0cf8d;text-decoration:none;border-bottom:1px solid #f0cf8d44}#crd a:hover{border-bottom-color:#f0cf8dbb}#crx{position:fixed;right:calc(18px + env(safe-area-inset-right));top:calc(14px + env(safe-area-inset-top));font-size:26px;line-height:1;color:#e9d7ac;background:none;border:0;padding:12px;cursor:pointer;opacity:.75}#crx:hover{opacity:1}
html:lang(en) #crd{font-family:"Iowan Old Style","Palatino Linotype",Palatino,Georgia,serif}html:lang(en) #crd h2{letter-spacing:.18em;margin-left:.18em}html:lang(en) #crd .k{letter-spacing:.1em}html:lang(en) #crb{letter-spacing:.12em}html:lang(en) #crd p{line-height:1.62}
@media (max-width:520px){html:lang(en) #crd .os li{white-space:normal}#crd>div{padding:calc(5vh + env(safe-area-inset-top)) 22px calc(7vh + env(safe-area-inset-bottom))}#crd h2{font-size:23px;margin-bottom:3vh}#crd p{font-size:14px;line-height:1.82}#crd .g{font-size:16px}#crd .g i{display:block;margin:.08em 0 0;font-size:12.5px}#crd .os{gap:7px 14px;font-size:13px}}`;
export function credits() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const b = Object.assign(document.createElement('button'), { id: 'crb', textContent: tr('致谢', 'Credits') }), d = Object.assign(document.createElement('div'), { id: 'crd', innerHTML: `<div>${TEXT}</div><button id="crx" aria-label="${tr('关闭', 'Close')}">×</button>` });
  d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', tr('致谢', 'Credits')); d.inert = true;
  const set = v => { d.classList.toggle('on', v); d.inert = !v; if (v) d.scrollTop = 0; };
  b.onclick = e => { e.stopPropagation(); set(true); }; d.onclick = e => { e.stopPropagation(); if (!e.target.closest('a') && (e.target.id == 'crx' || !e.target.closest('#crd>div'))) set(false); };
  addEventListener('keydown', e => { if (d.classList.contains('on')) { if (e.code == 'Escape') set(false); e.stopImmediatePropagation(); } }, true);
  return { show() { document.body.append(b, d); }, hide() { set(false); b.remove(); d.remove(); } };
}
