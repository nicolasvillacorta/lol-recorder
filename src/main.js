const { app, BrowserWindow, ipcMain, shell, dialog, session: electronSession, desktopCapturer, Tray, Menu, Notification } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');
const settings = require('./settings');
const { GameWatcher } = require('./watcher');
const { Recorder, finalizeVideo } = require('./recorder');
const { buildMeta } = require('./meta');
const { ffmpegBin } = require('./ffmpeg');
const updater = require('./updater');
const { t, lang } = require('./lang');

// Identidad propia en Windows (AppUserModelID): la app instalada usa el appId de
// package.json, el mismo que lleva su acceso directo. En desarrollo (electron.exe) usa
// otro ID, el de scripts/shortcut.js, para que Windows no mezcle las dos en el menú Inicio.
const APP_ID = app.isPackaged ? 'com.lolrecorder.app' : 'com.lolrecorder.app.dev';
const ASSETS = path.join(__dirname, '..', 'assets');
const ICON = path.join(ASSETS, 'icon.ico');
const TRAY_IDLE = path.join(ASSETS, 'tray-idle.ico');
const TRAY_REC = path.join(ASSETS, 'tray-rec.ico');
// Con --tray (inicio con Windows) la app arranca escondida en la bandeja
const LAUNCHED_HIDDEN = process.argv.includes('--tray');
if (process.platform === 'win32') app.setAppUserModelId(APP_ID);

// Pruebas: otra carpeta de datos, para correr al lado de la app instalada
if (process.env.LOLREC_USERDATA) app.setPath('userData', process.env.LOLREC_USERDATA);

if (!app.requestSingleInstanceLock()) {
  app.quit();
  return;
}

let win = null;
let tray = null;
let appQuitting = false; // true cuando se sale de verdad (no al esconder en la bandeja)
let trayHintShown = false;
let audioWin = null;
const recorder = new Recorder();
const watcher = new GameWatcher();

let session = null; // grabación en curso
let finalizing = false;
let lastError = null;
let audio = null; // { file, stream, startWall, stopped: Promise, resolveStopped }

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const ID_RE = /^[\w-]+$/;

function stamp(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
}

function send(channel, payload) {
  if (win && !win.isDestroyed()) win.webContents.send(channel, payload);
}

function getStatus() {
  const d = session && session.lastData;
  let champion = null;
  if (d) {
    const me = d.activePlayer || {};
    const p = (d.allPlayers || []).find((x) => x.riotId === me.riotId || x.summonerName === me.summonerName);
    champion = p ? p.championName : null;
  }
  return {
    state: session ? (session.startWall ? 'recording' : 'starting') : finalizing ? 'saving' : 'idle',
    manual: !!(session && session.manual),
    startedAt: session ? session.startWall : null,
    gameTime: d ? d.gameData.gameTime : null,
    champion,
    audio: !!audio,
    encoder: recorder.encoder,
    method: recorder.method,
    error: lastError,
  };
}

const pushStatus = () => {
  const s = getStatus();
  send('status', s);
  updateTray(s);
};

// ---------- Audio (loopback del sistema + micrófono, en una ventana oculta) ----------

function createAudioWindow() {
  audioWin = new BrowserWindow({
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload-audio.js'),
      contextIsolation: true,
      sandbox: true,
      backgroundThrottling: false,
    },
  });
  audioWin.loadFile(path.join(__dirname, 'renderer', 'audio.html'));
}

ipcMain.on('audio:started', (_e, wall) => {
  if (audio) audio.startWall = wall;
});
ipcMain.on('audio:chunk', (_e, buf) => {
  if (audio && audio.stream) audio.stream.write(Buffer.from(buf));
});
ipcMain.on('audio:stopped', () => {
  if (audio) audio.resolveStopped();
});
ipcMain.on('audio:error', (_e, msg) => {
  console.warn('[audio]', msg);
  if (audio) {
    lastError = 'Audio: ' + msg;
    audio.failed = true;
    audio.resolveStopped();
    pushStatus();
  }
});

function startAudio(file) {
  const s = settings.load();
  if (!audioWin || audioWin.isDestroyed() || (!s.systemAudio && !s.micDeviceId)) return;
  let resolveStopped;
  const stopped = new Promise((r) => (resolveStopped = r));
  audio = { file, stream: fs.createWriteStream(file), startWall: 0, stopped, resolveStopped, failed: false };
  audioWin.webContents.send('audio:start', {
    systemAudio: !!s.systemAudio,
    micDeviceId: s.micDeviceId || '',
    micVolume: Number(s.micVolume) || 1,
  });
}

async function stopAudio() {
  const a = audio;
  if (!a) return null;
  if (audioWin && !audioWin.isDestroyed()) audioWin.webContents.send('audio:stop');
  await Promise.race([a.stopped, sleep(5000)]);
  await new Promise((r) => a.stream.end(r));
  audio = null;
  return a.failed || !a.startWall ? null : a;
}

// ---------- Ciclo de grabación ----------

async function startSession({ manual, data }) {
  if (session || finalizing) return;
  const s = settings.load();
  try {
    fs.mkdirSync(s.outputDir, { recursive: true });
  } catch (e) {
    lastError = 'No se pudo crear la carpeta de grabaciones: ' + e.message;
    return pushStatus();
  }
  const id = stamp();
  const base = path.join(s.outputDir, id);
  const sess = { id, manual, base, part: base + '.part.mp4', startWall: 0, offset: null, lastData: data || null };
  session = sess;
  lastError = null;
  pushStatus();

  startAudio(base + '.audio.webm');
  try {
    await recorder.start(sess.part, s);
  } catch (e) {
    session = null;
    const a = await stopAudio();
    if (a) fs.rmSync(a.file, { force: true });
    fs.rmSync(sess.part, { force: true });
    lastError = e.message;
    return pushStatus();
  }
  sess.startWall = recorder.videoStartWall;
  pushStatus();
  send('library-changed');
}

async function endSession() {
  if (!session || finalizing) return;
  const sess = session;
  finalizing = true;
  session = null;
  pushStatus();
  try {
    await recorder.stop();
    // videoStartWall se corrige con el progreso real de ffmpeg mientras graba
    sess.startWall = recorder.videoStartWall || sess.startWall;
    const durationSec = (Date.now() - sess.startWall) / 1000;
    const a = await stopAudio();
    const s = settings.load();
    const meta = buildMeta(sess, durationSec);
    meta.file = sess.id + '.mp4';
    meta.hasAudio = !!a;
    const offset = a ? (a.startWall - sess.startWall) / 1000 : 0;
    await finalizeVideo(ffmpegBin(s), sess.part, a ? a.file : sess.base + '.audio.webm', offset, sess.base + '.mp4');
    fs.writeFileSync(sess.base + '.json', JSON.stringify(meta, null, 2));
  } catch (e) {
    lastError = t('err.save', { msg: e.message });
  } finally {
    finalizing = false;
    pushStatus();
    send('library-changed');
  }
}

watcher.on('gameStart', (data) => {
  if (!session) startSession({ manual: false, data });
});

watcher.on('update', (data, now) => {
  if (!session || session.manual) return;
  session.lastData = data;
  // Desfase entre el reloj del juego y el segundo del video (para ubicar los eventos)
  if (session.startWall) {
    session.offset = (now - recorder.videoStartWall) / 1000 - data.gameData.gameTime;
  }
  pushStatus();
});

watcher.on('gameEnd', () => {
  if (session && !session.manual) endSession();
});

recorder.on('unexpectedExit', (code) => {
  lastError = t('err.ffmpegStopped', { code });
  if (session) endSession();
});

// Archivos que quedaron a medias si la app se cerró de golpe
async function recoverOrphans() {
  const s = settings.load();
  let files = [];
  try {
    files = fs.readdirSync(s.outputDir).filter((f) => f.endsWith('.part.mp4'));
  } catch {
    return;
  }
  for (const f of files) {
    const id = f.slice(0, -'.part.mp4'.length);
    if (session && session.id === id) continue;
    const base = path.join(s.outputDir, id);
    const createdAt = fs.statSync(base + '.part.mp4').mtime;
    await finalizeVideo(ffmpegBin(s), base + '.part.mp4', null, 0, base + '.mp4');
    fs.rmSync(base + '.audio.webm', { force: true });
    if (!fs.existsSync(base + '.json')) {
      const meta = { id, file: id + '.mp4', createdAt: createdAt.toISOString(), champion: 'Grabación recuperada', duration: 0, events: [], recovered: true };
      fs.writeFileSync(base + '.json', JSON.stringify(meta, null, 2));
    }
  }
  if (files.length) send('library-changed');
}

// ---------- Biblioteca ----------

function listRecordings() {
  const dir = settings.load().outputDir;
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((f) => f.endsWith('.json'));
  } catch {
    return [];
  }
  return files
    .map((f) => {
      try {
        const m = JSON.parse(fs.readFileSync(path.join(dir, f), 'utf8'));
        const video = path.join(dir, m.file);
        if (!fs.existsSync(video)) return null;
        m.videoUrl = pathToFileURL(video).href;
        m.size = fs.statSync(video).size;
        return m;
      } catch {
        return null;
      }
    })
    .filter(Boolean)
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

// ---------- IPC ----------

ipcMain.handle('status:get', () => getStatus());
ipcMain.handle('rec:manual-start', () => startSession({ manual: true }));
ipcMain.handle('rec:manual-stop', () => (session && session.manual ? endSession() : null));
ipcMain.handle('lib:list', () => listRecordings());
ipcMain.handle('lib:delete', async (_e, id) => {
  if (!ID_RE.test(String(id))) return false;
  const base = path.join(settings.load().outputDir, id);
  for (const ext of ['.mp4', '.json']) {
    if (fs.existsSync(base + ext)) await shell.trashItem(base + ext); // a la Papelera, recuperable
  }
  send('library-changed');
  return true;
});
ipcMain.handle('lib:show', (_e, id) => {
  if (ID_RE.test(String(id))) shell.showItemInFolder(path.join(settings.load().outputDir, id + '.mp4'));
});
ipcMain.handle('lib:open-folder', () => {
  const dir = settings.load().outputDir;
  fs.mkdirSync(dir, { recursive: true });
  return shell.openPath(dir);
});
ipcMain.handle('update:get', () => updater.getUpdateState());
// No se instala en medio de una grabación: se cortaría el video
ipcMain.handle('update:install', () => (session || finalizing ? false : updater.installUpdate()));
ipcMain.handle('settings:get', () => settings.load());
ipcMain.handle('app:lang', () => lang());
ipcMain.handle('settings:save', (_e, patch) => {
  const before = settings.load();
  const after = settings.save(patch);
  if (before.ffmpegPath !== after.ffmpegPath || before.encoder !== after.encoder) recorder.resetEncoder();
  if (before.outputDir !== after.outputDir) send('library-changed');
  if (before.startWithWindows !== after.startWithWindows) applyStartWithWindows(after.startWithWindows);
  if (before.language !== after.language) updateTray(getStatus()); // menú de la bandeja en el idioma nuevo
  return after;
});
ipcMain.handle('settings:choose-folder', async () => {
  const r = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
  return r.canceled ? null : r.filePaths[0];
});

// ---------- App ----------

function createWindow() {
  win = new BrowserWindow({
    width: 1400,
    height: 860,
    minWidth: 980,
    minHeight: 620,
    backgroundColor: '#141415',
    autoHideMenuBar: true,
    title: 'LoL Recorder',
    icon: ICON,
    show: !LAUNCHED_HIDDEN,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      sandbox: true,
    },
  });
  win.loadFile(path.join(__dirname, 'renderer', 'index.html'));
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  if (process.env.LOLREC_SELFTEST) {
    win.webContents.on('console-message', (e) => console.log('[renderer]', e.level, e.message, e.lineNumber));
  }
  win.webContents.on('will-navigate', (e) => e.preventDefault());
  // Cerrar con la X esconde la ventana en la bandeja (si está activado en Ajustes):
  // la app sigue vigilando el juego y graba la próxima partida.
  win.on('focus', () => updater.checkForUpdate());
  win.on('close', (e) => {
    if (appQuitting || !settings.load().closeToTray) return;
    e.preventDefault();
    win.hide();
    if (!trayHintShown) {
      trayHintShown = true;
      notify(t('notify.stillOpen'), t('notify.stillOpenBody'));
    }
  });
  // La ventana de audio está oculta: cerrar la principal de verdad cierra la app (guardando si está grabando).
  win.on('closed', () => {
    win = null;
    app.quit();
  });
}

function showWindow() {
  if (!win) createWindow();
  if (win.isMinimized()) win.restore();
  win.show();
  win.focus();
}

function quitApp() {
  appQuitting = true;
  app.quit();
}

function notify(title, body) {
  if (!Notification.isSupported()) return;
  const n = new Notification({ title, body, icon: path.join(ASSETS, 'icon.png'), silent: true });
  n.on('click', showWindow);
  n.show();
}

// ---------- Bandeja del sistema ----------

let trayKey = '';
let trayState = 'idle';

function trayLabel(s) {
  if (s.state === 'starting') return t('status.starting');
  if (s.state === 'saving') return t('status.saving');
  if (s.state === 'recording') return s.manual ? t('tray.recScreen') : s.champion ? t('tray.recGame', { champion: s.champion }) : t('tray.recGameNoChamp');
  return t('tray.waiting');
}

function updateTray(s) {
  if (!tray || tray.isDestroyed()) return;
  const hidden = !win || !win.isVisible();
  // Avisos solo cuando la ventana está escondida: ahí no hay otra forma de enterarse
  if (hidden && s.state !== trayState) {
    if (s.state === 'recording' && !s.manual) notify(trayLabel(s), t('notify.recStartedBody'));
    if (trayState === 'saving' && s.state === 'idle') {
      if (s.error) notify(t('notify.saveFailed'), s.error);
      else notify(t('notify.saved'), t('notify.savedBody'));
    }
  }
  trayState = s.state;

  const busy = s.state === 'recording' || s.state === 'starting';
  const key = [s.state, s.manual, s.champion, t('tray.open')].join('|'); // incluye el idioma
  if (key === trayKey) return; // el menú solo se rearma cuando algo cambia
  trayKey = key;
  tray.setImage(busy ? TRAY_REC : TRAY_IDLE);
  tray.setToolTip(`LoL Recorder · ${trayLabel(s)}`);
  tray.setContextMenu(
    Menu.buildFromTemplate([
      { label: trayLabel(s), enabled: false },
      { type: 'separator' },
      { label: t('tray.open'), click: showWindow },
      s.manual && busy
        ? { label: t('tray.stop'), click: () => endSession() }
        : { label: t('btn.recordNow'), enabled: s.state === 'idle', click: () => startSession({ manual: true }) },
      { type: 'separator' },
      { label: t('tray.quit'), click: quitApp },
    ])
  );
}

function createTray() {
  tray = new Tray(TRAY_IDLE);
  tray.on('click', showWindow);
  updateTray(getStatus());
}

// ---------- Inicio con Windows ----------

function applyStartWithWindows(on) {
  if (process.platform !== 'win32' || process.env.LOLREC_SELFTEST) return;
  app.setLoginItemSettings({
    openAtLogin: !!on,
    name: 'LoL Recorder',
    path: process.execPath,
    // En desarrollo electron.exe necesita la carpeta de la app; empaquetada no
    args: app.isPackaged ? ['--tray'] : [app.getAppPath(), '--tray'],
  });
}

app.on('second-instance', showWindow);

app.whenReady().then(() => {
  const ses = electronSession.defaultSession;
  // Solo nuestras propias páginas (file://) pueden usar micrófono/captura.
  const MEDIA_PERMS = new Set(['media', 'display-capture']);
  ses.setPermissionRequestHandler((wc, permission, cb) => cb(MEDIA_PERMS.has(permission) && wc.getURL().startsWith('file://')));
  ses.setPermissionCheckHandler((wc, permission) => MEDIA_PERMS.has(permission) && !!wc && wc.getURL().startsWith('file://'));
  // getDisplayMedia en la ventana de audio: pantalla principal + audio del sistema (loopback)
  ses.setDisplayMediaRequestHandler(async (_req, cb) => {
    const sources = await desktopCapturer.getSources({ types: ['screen'] });
    cb({ video: sources[0], audio: 'loopback' });
  });

  createWindow();
  createTray();
  // Se reaplica en cada arranque para que la ruta siga siendo la correcta si se movió la carpeta
  applyStartWithWindows(settings.load().startWithWindows);
  createAudioWindow();
  watcher.start();
  updater.initUpdater((u) => send('update', u));
  setTimeout(() => recoverOrphans().catch((e) => console.warn('recover', e)), 3000);

  // Prueba de humo: LOLREC_SELFTEST=1 graba 6 s, guarda y sale.
  if (process.env.LOLREC_SELFTEST) {
    setTimeout(async () => {
      await startSession({ manual: true });
      console.log('[selftest] start', JSON.stringify(getStatus()));
      await sleep(6000);
      await endSession();
      const last = listRecordings()[0];
      console.log('[selftest] status', JSON.stringify(getStatus()));
      console.log('[selftest] last', JSON.stringify(last && { id: last.id, size: last.size, hasAudio: last.hasAudio, duration: last.duration }));
      if (process.env.LOLREC_SHOT && win) {
        await sleep(2500);
        fs.writeFileSync(process.env.LOLREC_SHOT, (await win.webContents.capturePage()).toPNG());
      }
      app.quit();
    }, 2000);
  }
});

let quitting = false;
app.on('before-quit', (e) => {
  appQuitting = true; // desde acá cerrar la ventana es salir, no esconderla
  if (quitting || (!session && !finalizing)) return;
  e.preventDefault();
  quitting = true;
  (async () => {
    await endSession();
    while (finalizing) await sleep(200);
    app.quit();
  })();
});

app.on('window-all-closed', () => app.quit());
