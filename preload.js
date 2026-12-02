const { contextBridge, ipcRenderer: ipc } = require('electron');
contextBridge.exposeInMainWorld('xy', {
  hw: () => ipc.invoke('hw'), catalog: () => ipc.invoke('catalog'), pull: m => ipc.invoke('pull', m), import: () => ipc.invoke('import'),
  load: (f, c) => ipc.invoke('load', f, c), run: (id, c, d) => ipc.invoke('term:run', id, c, d), kill: id => ipc.invoke('term:kill', id),
  kb: () => ipc.invoke('kb'), snap: () => ipc.invoke('snap'),
  on: (ch, fn) => ipc.on(ch, (_, d) => fn(d))
});
