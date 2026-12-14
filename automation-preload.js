const { contextBridge, ipcRenderer } = require('electron');

ipcRenderer.on('monitoring:join-style', (_event, payload) => {
  const x = Number(payload?.x);
  const width = Number(payload?.width);
  if (!Number.isFinite(x) || !Number.isFinite(width) || width <= 0) return;
  document.documentElement.style.setProperty('--tab-join-x', `${Math.round(x)}px`);
  document.documentElement.style.setProperty('--tab-join-w', `${Math.round(width)}px`);
});

contextBridge.exposeInMainWorld('qiziLocalTime', {
  parts: (ms) => {
    try {
      return ipcRenderer.sendSync('qizi:local-time-parts', ms);
    } catch {
      return null;
    }
  },
});

contextBridge.exposeInMainWorld('automation', {
  list: () => ipcRenderer.invoke('automation:list'),
  run: (id) => ipcRenderer.invoke('automation:run', { id }),
});
