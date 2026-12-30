const { contextBridge, ipcRenderer } = require('electron')
if (location.pathname === '/index.html') contextBridge.exposeInMainWorld('pc', { do: (name, arg) => ipcRenderer.invoke('mon', name, arg).then(r => { if (r.error) throw new Error(r.error); return r.value }), on: f => ipcRenderer.on('mon', (_, name, value) => f(name, value)) })
