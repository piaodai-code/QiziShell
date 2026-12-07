const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('tokenUsage', {
  agents: () => ipcRenderer.invoke('token:agents'),
  query: (payload) => ipcRenderer.invoke('token:query', payload),
  heatmap: (payload) => ipcRenderer.invoke('token:heatmap', payload),
  onShown: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('token:shown', handler);
    return () => ipcRenderer.removeListener('token:shown', handler);
  },
});
