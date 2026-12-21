const { app } = require('electron');
const fs = require('fs');
const path = require('path');

const DEFAULTS = {
  language: 'auto', // auto (el de Windows) | es | en
  outputDir: path.join(app.getPath('videos'), 'LoL Recorder'),
  fps: 30,
  height: 1080, // 0 = resolución nativa del monitor
  quality: 'media', // alta | media | baja
  monitor: 0,
  captureMethod: 'ddagrab', // ddagrab (GPU) | gdigrab (CPU)
  encoder: 'auto',
  ffmpegPath: '',
  systemAudio: true, // audio del juego (loopback de Windows)
  micDeviceId: '', // '' = sin micrófono
  micVolume: 1,
  startWithWindows: false, // abrir escondida en la bandeja al iniciar sesión en Windows
  closeToTray: true, // la X esconde la ventana y la app sigue esperando partidas
};

const ALLOWED = Object.keys(DEFAULTS);
let cache = null;

function file() {
  return path.join(app.getPath('userData'), 'settings.json');
}

function load() {
  if (cache) return cache;
  try {
    cache = { ...DEFAULTS, ...JSON.parse(fs.readFileSync(file(), 'utf8')) };
  } catch {
    cache = { ...DEFAULTS };
  }
  if (process.env.LOLREC_OUTDIR) cache.outputDir = process.env.LOLREC_OUTDIR; // solo para pruebas
  return cache;
}

function save(patch) {
  const clean = {};
  for (const k of ALLOWED) if (patch && k in patch) clean[k] = patch[k];
  cache = { ...load(), ...clean };
  fs.mkdirSync(path.dirname(file()), { recursive: true });
  fs.writeFileSync(file(), JSON.stringify(cache, null, 2));
  return cache;
}

module.exports = { load, save, DEFAULTS };
