// The one thing the game page may ask of the app: host a world for friends on this computer (see lanhost.mjs).
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('emberfallLan', {
  start: () => ipcRenderer.invoke('lan:start'),
  stop: () => ipcRenderer.invoke('lan:stop'),
  status: () => ipcRenderer.invoke('lan:status'),
});
