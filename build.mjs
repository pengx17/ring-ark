import { build } from 'esbuild';
import fs from 'fs';
const ezStub = { name: 'ez-stub', setup(b) { b.onLoad({ filter: /ez-tree\/src\/lib\/textures\.js$/ }, () => ({ contents: "import * as THREE from 'three'; const t = new THREE.Texture(); export const getBarkTexture = () => t, getLeafTexture = () => t;", loader: 'js' })); } };
const audioPrev = { name: 'audio-prev', setup(b) { if (process.env.AUDIO_PREV) b.onResolve({ filter: /^\.\/audio\.js$/ }, a => ({ path: a.resolveDir + '/audio_prev.js' })); } };
const r = await build({ plugins: [ezStub, audioPrev], entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, loader: { '.jpg': 'dataurl', '.webp': 'dataurl', '.mp3': 'dataurl', '.glb': 'dataurl' }, target: 'es2022', legalComments: 'none' });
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
