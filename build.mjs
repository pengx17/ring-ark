import { build } from 'esbuild';
import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
// every bare 'three' import, ours and the addons', is the WebGPU build, so there is one set of classes
const gpuThree = { name: 'gpu-three', setup(b) { b.onResolve({ filter: /^three$/ }, () => ({ path: fs.realpathSync('node_modules/three/build/three.webgpu.js') })); } };
// heavy assets that the first frame does not need (sound) ship as separate files next to the page and are fetched later
fs.rmSync('a', { recursive: true, force: true }); fs.mkdirSync('a');
const ext = { name: 'ext-asset', setup(b) { b.onLoad({ filter: /\.mp3$/ }, a => { const d = fs.readFileSync(a.path), h = crypto.createHash('sha1').update(d).digest('hex').slice(0, 10), n = path.basename(a.path).replace(/(\.\w+)$/, '-' + h + '$1');
  fs.writeFileSync('a/' + n, d); return { contents: 'export default ' + JSON.stringify('a/' + n), loader: 'js' }; }); } };
// most surface textures are read only for their tone, so the bundle carries 256px copies (tex_lite/); the bronze hull and water keep full size
const lite = { name: 'tex-lite', setup(b) { if (process.env.FULLTEX) return; b.onResolve({ filter: /\/tex\/[^/]+\.webp$/ }, a => { const n = a.path.split('/').pop(), p = a.resolveDir + '/../tex_lite/' + n; return fs.existsSync(p) ? { path: fs.realpathSync(p) } : undefined; }); } };
const r = await build({ plugins: [gpuThree, ext, lite], entryPoints: ['src/main.js'], bundle: true, minify: !process.env.NOMIN, format: 'iife', write: false, loader: { '.webp': 'dataurl' }, target: 'es2022', legalComments: 'none' });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
const open = fs.readFileSync('tex/open.webp'), openN = 'a/open-' + crypto.createHash('sha1').update(open).digest('hex').slice(0, 10) + '.webp'; fs.writeFileSync(openN, open); // (the opening picture, taken from the title itself: mkopen.sh)
const intro = fs.readFileSync('src/intro.html', 'utf8').replace('%OPEN%', openN);
const html = fs.readFileSync('src/index.html', 'utf8').replace('<!--INTRO-->', () => intro).replace('/*JS*/', () => js);
fs.writeFileSync('loader.html', `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="apple-mobile-web-app-capable" content="yes"><meta name="mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent"><meta name="apple-mobile-web-app-title" content="星海山水"><meta name="theme-color" content="#000000"><link rel="manifest" href="manifest.webmanifest"><link rel="apple-touch-icon" href="icon-180.png"><title>星海山水</title><meta name="description" content="An orbital ring of mountains and rivers, built in three.js and WebGPU. Explore on foot, by raft, or by air."><meta property="og:type" content="website"><meta property="og:title" content="Ring Ark"><meta property="og:description" content="An orbital ring of mountains and rivers, built in three.js and WebGPU. Explore on foot, by raft, or by air."><meta property="og:image" content="https://ring-ark.pages.dev/docs/title.jpg"><meta property="og:url" content="https://ring-ark.pages.dev/"><meta name="twitter:card" content="summary_large_image">
<style>html,body{margin:0;height:100%;overflow:hidden;background:#000;font-family:"Songti SC","Noto Serif SC","STSong",-apple-system,"PingFang SC","Microsoft YaHei",serif}</style></head><body>
${intro.replace('data-en="Loading">载入中', 'data-en="Downloading">下载中')}<script>
(async () => {
  const intro = document.getElementById('intro'), prog = document.getElementById('prog');
  // the page comes packed, in pieces (pack.mjs): three at a time, each begun again by itself when the connection goes quiet, so what has come is kept
  const QUIET = 10000, quiet = p => { let t; return Promise.race([p, new Promise((_, no) => { t = setTimeout(() => no(new Error('quiet')), QUIET); })]).finally(() => clearTimeout(t)); };
  const wait = ms => new Promise(r => setTimeout(r, ms)), show = (f, s) => { window.__load(f * 0.4, 0.3); prog.textContent = s; };
  let slow = 0, shown = 0;
  const ZH = /^zh/i.test(navigator.language || ''), tr = (zh, en) => ZH ? zh : en;
  const step = (got, total) => { const f = Math.min(1, got.reduce((a, b) => a + b, 0) / total); shown = Math.max(shown, f); show(shown, tr('下载中 ', 'Downloading ') + Math.floor(shown * 100) + '%' + (slow ? tr(' · 网络不稳，正在重试', ' · Slow connection, retrying…') : '')); };
  const piece = async (url, k, size, got, data, total) => {
    const ac = new AbortController();
    try {
      const res = await quiet(fetch(url, { signal: ac.signal })); if (!res.ok) throw Object.assign(new Error('http ' + res.status), { gone: res.status == 404 });
      const rd = res.body.getReader(), c = []; got[k] = 0;
      for (;;) { const { done, value } = await quiet(rd.read()); if (done) break; c.push(value); got[k] += value.length; step(got, total); }
      if (size && got[k] != size) throw new Error('short');
      data[k] = new Blob(c);
    } catch (e) { ac.abort(); got[k] = 0; throw e; }
  };
  const run = async () => {
    let j; for (let k = 0; ; k++) { try { const ac = new AbortController(); try { j = await quiet(fetch('version.json?t=' + Date.now(), { cache: 'no-store', signal: ac.signal }).then(r => r.json())); } catch (e) { ac.abort(); throw e; } break; } catch (e) { if (k > 6) throw e; show(0, tr('网络不稳，正在重试', 'Slow connection, retrying…')); await wait(700 * (k + 1)); } }
    const packed = j.parts && typeof DecompressionStream != 'undefined', list = packed ? j.parts.map((n, k) => ['p-' + j.v + '-' + k + '.bin', n]) : [['app-' + j.v + '.html', j.size]];
    const total = list.reduce((a, b) => a + b[1], 0), got = [], data = []; // (this run's own: a piece of an older version still on its way must not land among them)
    let next = 0;
    const worker = async () => { while (next < list.length) { const k = next++; for (let q = 0; ; q++) { try { await piece(list[k][0], k, list[k][1], got, data, total); slow = 0; break; } catch (e) { if (e.gone || q > 8) throw e; slow = 1; step(got, total); await wait(500 * (q + 1)); } } } };
    await Promise.all([worker(), worker(), worker()]);
    show(1, tr('正在展开', 'Unpacking')); await wait(380); /* (the light comes to rest before the page is changed, else it jumps) */
    const b = new Blob(data); return new TextDecoder().decode(await (packed ? new Response(b.stream().pipeThrough(new DecompressionStream('gzip'))) : b).arrayBuffer());
  };
  let html = null;
  for (let k = 0; k < 2 && html == null; k++) try { html = await run(); } catch (e) { shown = 0; } // (a second time from the start: a new version may have come out meanwhile)
  if (html == null) { show(0, tr('网络不通，点一下重试', 'No connection. Tap to retry.')); intro.style.cursor = 'pointer'; intro.onclick = () => location.reload(); return; }
  document.open(); document.write(html); document.close();
})();
</script></body></html>`);
fs.writeFileSync('ringship.html', html);
console.log((html.length / 1e6).toFixed(2) + ' MB');
// the asset gallery (src/gallery.js): each model on its own, for judging and fixing it apart from the scene
{ const g = await build({ plugins: [gpuThree, lite], entryPoints: ['src/gallery.js'], bundle: true, minify: !process.env.NOMIN, format: 'iife', write: false, loader: { '.webp': 'dataurl' }, target: 'es2022', legalComments: 'none' });
  fs.writeFileSync('gallery.html', `<!doctype html><html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>星海山水 · 物件</title><style>html,body{margin:0;height:100%;overflow:hidden;background:#222}#labels{position:fixed;inset:0;pointer-events:none}</style></head><body><div id="labels"></div><script>${g.outputFiles[0].text.replaceAll('</script', '<\\/script')}</script></body></html>`); }
