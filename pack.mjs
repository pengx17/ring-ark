// the page packed and cut into pieces for the loader: each is fetched, and fetched again, by itself, so a poor connection loses one piece and not the whole
// node pack.mjs <page.html> <out folder> <version>
import fs from 'fs'; import zlib from 'zlib';
const [src, out, v] = process.argv.slice(2), raw = fs.readFileSync(src), gz = zlib.gzipSync(raw, { level: 9 }), N = 120000, parts = [];
for (const f of fs.readdirSync(out)) if (/^p-.*\.bin$/.test(f)) fs.rmSync(out + '/' + f);
for (let k = 0; k * N < gz.length; k++) { const b = gz.subarray(k * N, (k + 1) * N); fs.writeFileSync(`${out}/p-${v}-${k}.bin`, b); parts.push(b.length); }
fs.writeFileSync(out + '/version.json', JSON.stringify({ v, size: raw.length, parts }) + '\n');
console.log('packed', raw.length, 'to', gz.length, 'in', parts.length);
