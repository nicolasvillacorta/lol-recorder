// Actualizaciones automáticas (solo en la app instalada).
// Busca versiones nuevas en GitHub Releases (lo configura "publish" en package.json y queda
// grabado en resources/app-update.yml al empaquetar), las baja en segundo plano y avisa a la ventana
// cuando están listas. Instalar = cerrar la app, correr el instalador nuevo y volver a abrirla.
const { app } = require('electron');

const CHECK_EVERY = 10 * 60 * 1000; // cada 10 minutos
const MIN_GAP = 60 * 1000; // al volver a la ventana, como mucho una vez por minuto

let updater = null;
let lastCheck = 0;
let state = { state: 'idle', version: null, current: app.getVersion() };
let notify = () => {};

function set(patch) {
  state = { ...state, ...patch };
  if (patch.state) console.log('[update]', JSON.stringify(state));
  notify(state);
}

function check() {
  if (!updater || state.state === 'downloading' || state.state === 'ready') return;
  if (Date.now() - lastCheck < MIN_GAP) return;
  lastCheck = Date.now();
  updater.checkForUpdates().catch((e) => console.warn('updater', e.message));
}

function initUpdater(onChange) {
  notify = onChange;
  if (!app.isPackaged || process.env.LOLREC_SELFTEST) return;
  ({ autoUpdater: updater } = require('electron-updater'));
  updater.autoDownload = true;
  updater.autoInstallOnAppQuit = true; // si no se toca el botón, se instala al salir de la app
  updater.on('update-available', (i) => set({ state: 'downloading', version: i.version, percent: 0 }));
  updater.on('download-progress', (p) => set({ percent: Math.round(p.percent) }));
  updater.on('update-downloaded', (i) => set({ state: 'ready', version: i.version }));
  updater.on('update-not-available', () => set({ state: 'idle', version: null }));
  updater.on('error', (e) => {
    console.warn('updater', e && e.message);
    // Sin conexión o sin servidor de actualizaciones: no es un error para el usuario
    if (state.state === 'downloading') set({ state: 'idle', version: null });
  });
  setTimeout(check, 5000);
  setInterval(check, CHECK_EVERY);
}

function getUpdateState() {
  return state;
}

function installUpdate() {
  if (state.state !== 'ready') return false;
  // isSilent: sin las pantallas del instalador; isForceRunAfter: vuelve a abrir la app
  updater.quitAndInstall(true, true);
  return true;
}

module.exports = { initUpdater, checkForUpdate: check, getUpdateState, installUpdate };
