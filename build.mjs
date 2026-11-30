import { build } from 'esbuild';
import fs from 'fs';
const ezStub = { name: 'ez-stub', setup(b) { b.onLoad({ filter: /ez-tree\/src\/lib\/textures\.js$/ }, () => ({ contents: "import * as THREE from 'three'; const t = new THREE.Texture(); export const getBarkTexture = () => t, getLeafTexture = () => t;", loader: 'js' })); } };
const r = await build({ plugins: [ezStub], entryPoints: ['src/main.js'], bundle: true, minify: true, format: 'iife', write: false, loader: { '.jpg': 'dataurl', '.webp': 'dataurl', '.mp3': 'dataurl', '.glb': 'dataurl' }, target: 'es2022', legalComments: 'none' });
const js = r.outputFiles[0].text.replaceAll('</script', '<\\/script');
const html = fs.readFileSync('src/index.html', 'utf8').replace('/*JS*/', () => js);
fs.writeFileSync('ringship.html', html);
console.log((html.length / 1e6).toFixed(2) + ' MB');
