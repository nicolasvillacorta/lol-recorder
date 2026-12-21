// Qué ffmpeg usar: el que eligió el usuario en Ajustes, si no el que viene dentro
// de la app empaquetada (resources/ffmpeg/ffmpeg.exe), si no el del sistema (PATH).
const fs = require('fs');
const path = require('path');

let bundled;

function bundledPath() {
  if (bundled === undefined) {
    const p = process.resourcesPath ? path.join(process.resourcesPath, 'ffmpeg', 'ffmpeg.exe') : '';
    bundled = p && fs.existsSync(p) ? p : null;
  }
  return bundled;
}

function ffmpegBin(s) {
  if (s && s.ffmpegPath) return s.ffmpegPath;
  return bundledPath() || 'ffmpeg';
}

module.exports = { ffmpegBin };
