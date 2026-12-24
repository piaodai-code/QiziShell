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

contextBridge.exposeInMainWorld('tokenUsage', {
  agents: () => ipcRenderer.invoke('token:agents'),
  query: (payload) => ipcRenderer.invoke('token:query', payload),
  heatmap: (payload) => ipcRenderer.invoke('token:heatmap', payload),
  onShown: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('token:shown', handler);
    return () => ipcRenderer.removeListener('token:shown', handler);
  },
  onUpdated: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('token:updated', handler);
    return () => ipcRenderer.removeListener('token:updated', handler);
  },
});
