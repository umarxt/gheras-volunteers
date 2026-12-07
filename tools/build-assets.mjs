// يولد worker/assets.js من مجلد public (الواجهة تقدم من داخل الـ Worker)
import fs from 'node:fs';
import path from 'node:path';

const MIME = {
  html: 'text/html; charset=utf-8',
  js: 'application/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  svg: 'image/svg+xml',
  png: 'image/png',
  woff2: 'font/woff2',
  md: 'text/markdown; charset=utf-8',
  txt: 'text/plain; charset=utf-8',
  json: 'application/json',
};
const out = {};
(function walk(d) {
  for (const f of fs.readdirSync(d)) {
    const p = path.join(d, f);
    if (fs.statSync(p).isDirectory()) { walk(p); continue; }
    const key = '/' + path.relative('public', p).split(path.sep).join('/');
    out[key] = [MIME[f.split('.').pop()] || 'application/octet-stream', fs.readFileSync(p).toString('base64')];
  }
})('public');
fs.writeFileSync('worker/assets.js', 'export default ' + JSON.stringify(out) + ';\n');
console.log(Object.keys(out).length, 'files');
