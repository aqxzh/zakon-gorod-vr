/* Сборка: node build.mjs
   1) zakon-gorod-standalone.html — весь сайт одним файлом;
   2) app/www — копия сайта для приложения (если в app установлены пакеты: cd app && npm install). */
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
const D = path.dirname(fileURLToPath(import.meta.url)), rd = f => fs.readFileSync(path.join(D, f), 'utf8'), safe = s => s.replace(/<\/script/gi, '<\\/script');
let h = rd('index.html');
const put = (a, b) => { if (h.split(a).length !== 2) throw new Error('не нашла место для вставки: ' + a); h = h.split(a).join(b); };
put('<script src="vr-voice.js"></script>', '<script>window.__EMBEDDED_DATA__ = ' + safe(JSON.stringify(JSON.parse(rd('data.json')))) + ';</script>\n<script>' + safe(rd('three.min.js')) + '</script>\n<script>' + safe(rd('vr-voice.js')) + '</script>');
put('<script src="vr.js"></script>', '<script>' + safe(rd('vr.js')) + '</script>');
put('async function loadData() {\n', 'async function loadData() {\n  if (window.__EMBEDDED_DATA__) { prog(.6); return window.__EMBEDDED_DATA__; }\n');
fs.writeFileSync(path.join(D, 'zakon-gorod-standalone.html'), h); console.log('готово: zakon-gorod-standalone.html');
const A = path.join(D, 'app');
if (fs.existsSync(path.join(A, 'node_modules/esbuild'))) {
  const W = path.join(A, 'www'); fs.rmSync(W, { recursive: true, force: true }); fs.mkdirSync(W, { recursive: true });
  for (const f of ['data.json', 'vr.js', 'vr-voice.js', 'three.min.js']) fs.copyFileSync(path.join(D, f), path.join(W, f));
  fs.writeFileSync(path.join(W, 'index.html'), rd('index.html').replace('<script src="vr-voice.js"></script>', '<script src="native.js"></script>\n<script src="vr-voice.js"></script>'));
  createRequire(path.join(A, 'package.json'))('esbuild').buildSync({ entryPoints: [path.join(A, 'src/native.js')], bundle: true, minify: true, format: 'iife', target: 'es2019', outfile: path.join(W, 'native.js') });
  console.log('готово: app/www');
} else console.log('приложение пропущено: сначала cd app && npm install');
