const { contextBridge, ipcRenderer: ipc } = require('electron');
contextBridge.exposeInMainWorld('xy', {
  hw: () => ipc.invoke('hw'), catalog: () => ipc.invoke('catalog'), local: () => ipc.invoke('local'),
  pull: m => ipc.invoke('pull', m), import: () => ipc.invoke('import'), load: (f, c) => ipc.invoke('load', f, c),
  unload: () => ipc.invoke('unload'), sh: (c, d) => ipc.invoke('sh', c, d),
  on: (ch, fn) => ipc.on(ch, (_, d) => fn(d))
});
