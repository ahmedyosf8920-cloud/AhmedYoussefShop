const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('aysDesktop', {
  wa: {
    get: () => ipcRenderer.invoke('wa:get'),
    set: c => ipcRenderer.invoke('wa:set', c),
    pick: () => ipcRenderer.invoke('wa:pick'),
    launch: () => ipcRenderer.invoke('wa:launch'),
    send: (p, t) => ipcRenderer.invoke('wa:send', p, t)
  }
});
