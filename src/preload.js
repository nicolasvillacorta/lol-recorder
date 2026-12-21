const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  getStatus: () => ipcRenderer.invoke('status:get'),
  onStatus: (cb) => ipcRenderer.on('status', (_e, s) => cb(s)),
  startManual: () => ipcRenderer.invoke('rec:manual-start'),
  stopManual: () => ipcRenderer.invoke('rec:manual-stop'),
  listRecordings: () => ipcRenderer.invoke('lib:list'),
  onLibraryChanged: (cb) => ipcRenderer.on('library-changed', () => cb()),
  deleteRecording: (id) => ipcRenderer.invoke('lib:delete', id),
  showInFolder: (id) => ipcRenderer.invoke('lib:show', id),
  openFolder: () => ipcRenderer.invoke('lib:open-folder'),
  getUpdate: () => ipcRenderer.invoke('update:get'),
  onUpdate: (cb) => ipcRenderer.on('update', (_e, u) => cb(u)),
  installUpdate: () => ipcRenderer.invoke('update:install'),
  getLang: () => ipcRenderer.invoke('app:lang'),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  saveSettings: (patch) => ipcRenderer.invoke('settings:save', patch),
  chooseFolder: () => ipcRenderer.invoke('settings:choose-folder'),
});
