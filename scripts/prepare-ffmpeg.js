// Copia ffmpeg.exe (y su licencia) a vendor/ffmpeg para meterlo dentro del instalador.
// Toma el ffmpeg de la variable FFMPEG_PATH o, si no está, el que esté en el PATH.
// Uso: node scripts/prepare-ffmpeg.js   (lo corre `npm run dist`)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

function findFfmpeg() {
  if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH;
  try {
    const out = execFileSync('where', ['ffmpeg'], { encoding: 'utf8' });
    return out.split(/\r?\n/).find(Boolean).trim();
  } catch {
    return null;
  }
}

const src = findFfmpeg();
if (!src || !fs.existsSync(src)) {
  console.error('No encontré ffmpeg.exe. Instalalo (winget install Gyan.FFmpeg) o indicá la ruta con FFMPEG_PATH.');
  process.exit(1);
}

const out = path.join(__dirname, '..', 'vendor', 'ffmpeg');
fs.mkdirSync(out, { recursive: true });
fs.copyFileSync(src, path.join(out, 'ffmpeg.exe'));

// ffmpeg se distribuye bajo GPL: va su licencia y de dónde sale el código fuente.
const root = path.resolve(path.dirname(src), '..');
for (const name of ['LICENSE', 'LICENSE.txt', 'README.txt']) {
  const f = path.join(root, name);
  if (fs.existsSync(f)) fs.copyFileSync(f, path.join(out, name === 'README.txt' ? 'BUILD-INFO.txt' : 'LICENSE.txt'));
}
let version = '';
try {
  version = execFileSync(src, ['-version'], { encoding: 'utf8' }).split(/\r?\n/)[0];
} catch {}
fs.writeFileSync(
  path.join(out, 'NOTICE.txt'),
  [
    'LoL Recorder incluye FFmpeg como un programa aparte, sin modificar.',
    version,
    'FFmpeg es software libre distribuido bajo la licencia GNU GPL (ver LICENSE.txt).',
    'Código fuente de FFmpeg: https://ffmpeg.org/download.html',
    'Esta compilación: https://www.gyan.dev/ffmpeg/builds/ (ver BUILD-INFO.txt)',
    '',
  ].join('\r\n')
);
console.log(`ffmpeg listo en vendor/ffmpeg (${(fs.statSync(path.join(out, 'ffmpeg.exe')).size / 1e6).toFixed(0)} MB)`);
