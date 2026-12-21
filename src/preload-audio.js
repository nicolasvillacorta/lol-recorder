const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('audioApi', {
  onStart: (cb) => ipcRenderer.on('audio:start', (_e, opts) => cb(opts)),
  onStop: (cb) => ipcRenderer.on('audio:stop', () => cb()),
  started: (wall) => ipcRenderer.send('audio:started', wall),
  chunk: (buf) => ipcRenderer.send('audio:chunk', buf),
  stopped: () => ipcRenderer.send('audio:stopped'),
  error: (msg) => ipcRenderer.send('audio:error', String(msg)),
});
