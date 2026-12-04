const { contextBridge, ipcRenderer: ipc } = require('electron');
contextBridge.exposeInMainWorld('xy', {
  hw: () => ipc.invoke('hw'), catalog: () => ipc.invoke('catalog'), pull: m => ipc.invoke('pull', m), import: () => ipc.invoke('import'),
  load: (f, c, m) => ipc.invoke('load', f, c, m), unload: () => ipc.invoke('unload'), run: (id, c, d, a) => ipc.invoke('term:run', id, c, d, a), cfg: p => ipc.invoke('cfg', p), relaunch: () => ipc.invoke('relaunch'), kill: id => ipc.invoke('term:kill', id),
  kb: () => ipc.invoke('kb'), snap: h => ipc.invoke('snap', h), snap2: (h, o) => ipc.invoke('snap2', h, o), ocr: b => ipc.invoke('ocr', b), tts: (t, l) => ipc.invoke('tts:say', t, l), ttsStop: () => ipc.invoke('tts:stop'),
  dlStart: (i, u, f) => ipc.invoke('dl:start', i, u, f), dlCancel: i => ipc.invoke('dl:cancel', i), coreInfo: () => ipc.invoke('core:info'), diag: () => ipc.invoke('diag'),
  apiStream: (i, r) => ipc.invoke('api:stream', i, r), apiAbort: i => ipc.invoke('api:abort', i), apiModels: (p, b) => ipc.invoke('api:models', p, b), keySet: (p, v) => ipc.invoke('key:set', p, v), keyHas: () => ipc.invoke('key:has'),
  engStart: (f, c, m, t) => ipc.invoke('eng:start', f, c, m, t), engEnsure: () => ipc.invoke('eng:ensure'), engStop: () => ipc.invoke('eng:stop'), dlRemove: (i, f) => ipc.invoke('dl:remove', i, f),
  imgGen: r => ipc.invoke('img:gen', r), imgSave: (i, u) => ipc.invoke('img:save', i, u), imgRead: p => ipc.invoke('img:read', p), imgDel: p => ipc.invoke('img:del', p), imgExport: p => ipc.invoke('img:export', p),
  on: (ch, fn) => ipc.on(ch, (_, d) => fn(d))
});
