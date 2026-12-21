// Crea los accesos directos de LoL Recorder en el Escritorio y en el menú Inicio,
// con nuestro ícono y el mismo AppUserModelID que usa la app (src/main.js).
// Se corre con Electron porque shell.writeShortcutLink sabe grabar ese ID:
//   npm run shortcut
const { app, shell } = require('electron');
const path = require('path');
const fs = require('fs');

const APP_ID = 'LoLRecorder.App';
const root = path.resolve(__dirname, '..');
const icon = path.join(root, 'assets', 'icon.ico');

app.whenReady().then(() => {
  if (process.platform !== 'win32') {
    console.log('Los accesos directos son solo para Windows.');
    return app.quit();
  }
  if (!fs.existsSync(icon)) require('./make-icon');

  const link = {
    target: process.execPath, // electron.exe de node_modules
    args: `"${root}"`,
    cwd: root,
    description: 'Graba tus partidas de League of Legends',
    icon,
    iconIndex: 0,
    appUserModelId: APP_ID,
  };
  const places = [
    path.join(app.getPath('desktop'), 'LoL Recorder.lnk'),
    path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'LoL Recorder.lnk'),
  ];
  let ok = true;
  for (const file of places) {
    const done = shell.writeShortcutLink(file, fs.existsSync(file) ? 'replace' : 'create', link);
    console.log(done ? `Listo: ${file}` : `No se pudo crear: ${file}`);
    ok = ok && done;
  }
  app.exit(ok ? 0 : 1);
});
