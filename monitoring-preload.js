const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('monitoring', {
  selectTab: (tab) => ipcRenderer.invoke('monitoring:tab', tab),
  setJoin: (payload) => ipcRenderer.send('monitoring:join', payload),
  onTab: (handler) => {
    const listener = (_event, payload) => handler(payload);
    ipcRenderer.on('monitoring:tab', listener);
    return () => ipcRenderer.removeListener('monitoring:tab', listener);
  },
});
