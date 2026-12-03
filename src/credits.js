// the credits: a small word at the title's foot, and the page it opens
const A = (u, s) => `<a href="${u}" target="_blank" rel="noopener">${s}</a>`, G = (r, s) => A('https://github.com/' + r, s);
const TEXT = `<h2>致 谢</h2>
<section><p class="k">这片山水，受两个游戏启发</p>
<p class="g">《见证者》<i>The Witness</i><small>Thekla, Inc. · 2016</small></p><p>形状要大，颜色要干净，光和影要说得清。</p>
<p class="g">《星际拓荒：眼之回响》<i>Outer Wilds: Echoes of the Eye</i><small>Mobius Digital · 2021</small></p><p>一个会转的环形世界，一条绕圈的河，还有木筏、峡谷和大坝。</p>
<p class="n">我们只学想法，没有用它们的代码、模型、贴图、声音和文字。这是爱好者的致敬，与两家公司无关，游戏名称归各自的权利人所有。</p></section>
<section><p class="k">站在这些开源项目的肩上</p>
<p>${G('mrdoob/three.js', 'three.js')}　画面的底子<br>${G('iodiot/webgpu-ocean', 'webgpu-ocean')}　湖上的浪<br>${G('owenyuwono/poseidon', 'poseidon')}　水面的反光<br>${G('baditaflorin/threejs-water-free', 'threejs-water-free')}　水的颜色与折射<br>${G('norio/three-stylized-water', 'three-stylized-water')}　水下的影子<br>${G('CaptainProton42/GodotWaterfallShader', 'GodotWaterfallShader')}　瀑布<br>${G('abenoharukas/waterfall', 'waterfall')}　瀑布分层的想法<br>${G('GPUOpen-Effects/FidelityFX-FSR', 'AMD FSR 1')}　放大画面<br>${G('iryoku/smaa', 'SMAA')}　抹平边缘</p>
<p>贴图 ${A('https://ambientcg.com', 'ambientCG')}（CC0）　·　声音与音乐用 ${A('https://elevenlabs.io', 'ElevenLabs')} 生成</p>
<p class="n">${A('LICENSES.txt', '完整的许可文本')}</p></section>`;
const CSS = `#crb{position:fixed;right:calc(22px + env(safe-area-inset-right));bottom:calc(18px + env(safe-area-inset-bottom));z-index:6;font:13px/1 inherit;font-family:inherit;letter-spacing:.3em;color:#e9d7ac;opacity:.62;background:none;border:0;padding:12px 8px;cursor:pointer;text-shadow:0 1px 8px #000;transition:opacity .3s}#crb:hover{opacity:1}
#crd{position:fixed;inset:0;z-index:7;overflow:auto;background:#05070bd9;backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);color:#e9dfc8;opacity:0;pointer-events:none;transition:opacity .45s;-webkit-overflow-scrolling:touch;overscroll-behavior:contain}#crd.on{opacity:1;pointer-events:auto}
#crd>div{max-width:560px;margin:0 auto;padding:calc(7vh + env(safe-area-inset-top)) 28px calc(9vh + env(safe-area-inset-bottom));text-align:left}
#crd h2{font-weight:400;font-size:27px;letter-spacing:.4em;text-align:center;margin:0 0 5vh .4em}#crd section{margin:0 0 5vh}#crd p{font-size:15px;line-height:1.95;margin:0 0 .5em;opacity:.9}
#crd .k{color:#d9b36c;font-size:13px;letter-spacing:.24em;border-bottom:1px solid #d9b36c38;padding-bottom:.7em;margin-bottom:1.3em;opacity:1}#crd .g{font-size:18px;margin:1.2em 0 .1em;opacity:1}#crd .g i{font-size:14px;opacity:.75;margin-left:.2em}#crd .g small{display:block;font-size:12px;letter-spacing:.08em;opacity:.6}#crd .n{font-size:13px;opacity:.62;margin-top:1.6em}
#crd a{color:#f0cf8d;text-decoration:none;border-bottom:1px solid #f0cf8d44}#crx{position:fixed;right:calc(18px + env(safe-area-inset-right));top:calc(14px + env(safe-area-inset-top));font-size:26px;line-height:1;color:#e9d7ac;background:none;border:0;padding:12px;cursor:pointer;opacity:.75}`;
// returns { show, hide, open }: the word is there with the title only
export function credits() {
  const st = document.createElement('style'); st.textContent = CSS; document.head.appendChild(st);
  const b = Object.assign(document.createElement('button'), { id: 'crb', textContent: '致谢' }), d = Object.assign(document.createElement('div'), { id: 'crd', innerHTML: `<div>${TEXT}</div><button id="crx" aria-label="关闭">×</button>` });
  d.setAttribute('role', 'dialog'); d.setAttribute('aria-label', '致谢'); d.inert = true;
  const set = v => { d.classList.toggle('on', v); d.inert = !v; if (v) d.scrollTop = 0; };
  b.onclick = e => { e.stopPropagation(); set(true); }; d.onclick = e => { e.stopPropagation(); if (!e.target.closest('a') && (e.target.id == 'crx' || !e.target.closest('#crd>div'))) set(false); };
  addEventListener('keydown', e => { if (d.classList.contains('on')) { if (e.code == 'Escape') set(false); e.stopImmediatePropagation(); } }, true); // (no key goes through to the world behind)
  return { show() { document.body.append(b, d); }, hide() { set(false); b.remove(); d.remove(); } };
}
