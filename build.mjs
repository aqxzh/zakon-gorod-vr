/* Сборка: node build.mjs
   1) «Город законов одним файлом.html» — весь сайт одним файлом: открывается двойным щелчком, без интернета;
   2) app/www — копия сайта для приложения iPhone и Android (если в app установлены пакеты: cd app && npm install).
   Сам сайт (index.html) не меняется: в обычной версии three.js и шрифт берутся из интернета, как прислано. */
import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url'; import { createRequire } from 'module';
const D = path.dirname(fileURLToPath(import.meta.url)), rd = (f, e = 'utf8') => fs.readFileSync(path.join(D, f), e), safe = s => s.replace(/<\/script/gi, '<\\/script');
const SRC = rd('index.html');
const swap = (h, a, b) => { if (h.split(a).length !== 2) throw new Error('не нашла место: ' + a.slice(0, 80)); return h.split(a).join(b); };
const CDN3 = 'https://cdn.jsdelivr.net/npm/three@0.170.0/build/three.module.min.js', FONT = w => `<link rel="stylesheet" href="https://cdn.jsdelivr.net/npm/@fontsource/ibm-plex-sans@5/${w}.css">`;
const DATA_A = "try{const r=await fetch('data.json');if(!r.ok)throw 0;DATA=await r.json();}", DATA_B = "try{if(window.__DATA)DATA=window.__DATA;else{const r=await fetch('data.json');if(!r.ok)throw 0;DATA=await r.json();}}";

/* ——— 1. одним файлом ——— */
{
  let h = SRC;
  const b64 = s => Buffer.from(s).toString('base64');
  h = swap(h, CDN3, 'data:text/javascript;base64,' + b64(rd('vendor/three.module.min.js')));
  for (const w of ['400', '500', '600']) {
    const css = rd(`vendor/fonts/${w}.css`).replace(/url\(\.\/([^)]+\.woff2)\)/g, (m, f) => `url(data:font/woff2;base64,${rd('vendor/fonts/' + f, null).toString('base64')})`);
    h = swap(h, FONT(w), `<style>${css}</style>`);
  }
  h = swap(h, DATA_A, DATA_B);
  h = swap(h, '<link rel="apple-touch-icon" href="icon-180.png">', '<link rel="apple-touch-icon" href="data:image/png;base64,' + rd('icon-180.png', null).toString('base64') + '">');
  h = swap(h, '<script src="vr-voice.js"></script>', '<script>window.__DATA=' + safe(JSON.stringify(JSON.parse(rd('data.json')))) + ';</script>\n<script>' + safe(rd('vr-voice.js')) + '</script>');
  h = swap(h, '<script src="vr.js"></script>', '<script>' + safe(rd('vr.js')) + '</script>');
  fs.writeFileSync(path.join(D, 'Город законов одним файлом.html'), h); console.log('готово: Город законов одним файлом.html');
}

/* ——— 2. приложение ——— */
const A = path.join(D, 'app');
if (fs.existsSync(path.join(A, 'node_modules/esbuild'))) {
  const W = path.join(A, 'www'); fs.rmSync(W, { recursive: true, force: true }); fs.mkdirSync(path.join(W, 'vendor/fonts'), { recursive: true });
  for (const f of ['data.json', 'vr.js', 'vr-voice.js', 'icon-180.png', 'vendor/three.module.min.js']) fs.copyFileSync(path.join(D, f), path.join(W, f));
  for (const f of fs.readdirSync(path.join(D, 'vendor/fonts'))) fs.copyFileSync(path.join(D, 'vendor/fonts', f), path.join(W, 'vendor/fonts', f));
  let h = swap(SRC, CDN3, './vendor/three.module.min.js');
  for (const w of ['400', '500', '600']) h = swap(h, FONT(w), `<link rel="stylesheet" href="vendor/fonts/${w}.css">`);
  h = swap(h, '<script src="vr-voice.js"></script>', '<script src="native.js"></script>\n<script src="vr-voice.js"></script>');
  fs.writeFileSync(path.join(W, 'index.html'), h);
  createRequire(path.join(A, 'package.json'))('esbuild').buildSync({ entryPoints: [path.join(A, 'src/native.js')], bundle: true, minify: true, format: 'iife', target: 'es2019', outfile: path.join(W, 'native.js') });
  console.log('готово: app/www');
} else console.log('приложение пропущено: сначала cd app && npm install');
