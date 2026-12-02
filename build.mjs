import { build } from 'esbuild';
import fs from 'fs';
const audioPrev = { name: 'audio-prev', setup(b) { if (process.env.AUDIO_PREV) b.onResolve({ filter: /^\.\/audio\.js$/ }, a => ({ path: a.resolveDir + '/audio_prev.js' })); } };
import crypto from 'crypto';
// every bare 'three' import, ours and the addons', is the WebGPU build, so there is one set of classes
const gpuThree = { name: 'gpu-three', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: fs.realpathSync('node_modules/three/build/three.webgpu.js') })); } };
// heavy assets that the first frame does not need (sound) ship as separate files next to the page and are fetched later
fs.rmSync('a', { recursive: true, force: true }); fs.mkdirSync('a');
const ext = { name: 'ext-asset', setup(b) { b.onLoad({ filter: /\.mp3$/ }, a => { const d = fs.readFileSync(a.path), h = crypto.createHash('sha1').update(d).digest('hex').slice(0, 10), n = a.path.split('/').pop().replace(/(\.\w+)$/, '-' + h + '$1');
  fs.writeFileSync('a/' + n, d); return { contents: 'export default ' + JSON.stringify('a/' + n), loader: 'js' }; }); } };
// most surface textures are read only for their tone, so the bundle carries 256px copies (tex_lite/); the bronze hull and water keep full size
const lite = { name: 'tex-lite', setup(b) { if (process.env.FULLTEX) return; b.onResolve({ filter: /\/tex\/[^/]+\.webp$/ }, a => { const n = a.path.split('/').pop(), p = a.resolveDir + '/../tex_lite/' + n; return fs.existsSync(p) ? { path: fs.realpathSync(p) } : undefined; }); } };
const r = await build({ plugins: [gpuThree, audioPrev, ext, lite], entryPoints: ['src/main.js'], bundle: true, minify: !process.env.NOMIN, format: 'iife', write: false, loader: { '.webp': 'dataurl' }, target: 'es2022', legalComments: 'none' });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
const intro = fs.readFileSync('src/intro.html', 'utf8');
const html = fs.readFileSync('src/index.html', 'utf8').replace('<!--INTRO-->', () => intro).replace('/*JS*/', () => js);
fs.writeFileSync('loader.html', `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>星海山水</title>
<style>html,body{margin:0;height:100%;overflow:hidden;background:#000;font-family:"Songti SC","Noto Serif SC","STSong",-apple-system,"PingFang SC","Microsoft YaHei",serif}</style></head><body>
${intro.replace('载入中', '下载中')}<script>
(async () => {
  const intro = document.getElementById('intro'), prog = document.getElementById('prog');
  try {
    const j = await (await fetch('version.json?t=' + Date.now(), { cache: 'no-store' })).json();
    const res = await fetch('app-' + j.v + '.html'), total = +res.headers.get('content-length') || j.size || 0, rd = res.body.getReader(), chunks = []; let got = 0;
    for (;;) { const { done, value } = await rd.read(); if (done) break; chunks.push(value); got += value.length; if (total) { const f = Math.min(1, got / total); intro.style.setProperty('--p', f); prog.textContent = '下载中 ' + Math.round(f * 100) + '%'; } }
    const html = new TextDecoder().decode(await new Blob(chunks).arrayBuffer());
    document.open(); document.write(html); document.close();
  } catch (e) { prog.textContent = '载入失败，请刷新'; }
})();
</script></body></html>`);
fs.writeFileSync('ringship.html', html);
console.log((html.length / 1e6).toFixed(2) + ' MB');
// the asset gallery (src/gallery.js): each model on its own, for judging and fixing it apart from the scene
{ const g = await build({ plugins: [gpuThree, lite], entryPoints: ['src/gallery.js'], bundle: true, minify: !process.env.NOMIN, format: 'iife', write: false, loader: { '.webp': 'dataurl' }, target: 'es2022', legalComments: 'none' });
  fs.writeFileSync('gallery.html', `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>星海山水 · 物件</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#222}#labels{position:fixed;inset:0;pointer-events:none}</style></head><body><div id="labels"></div><script>${g.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script></body></html>`); }
