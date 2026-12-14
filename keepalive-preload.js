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

function subscribe(channel, callback) {
  const handler = (_event, payload) => callback(payload);
  ipcRenderer.on(channel, handler);
  return () => ipcRenderer.removeListener(channel, handler);
}

contextBridge.exposeInMainWorld('keepalive', {
  boot: () => ipcRenderer.invoke('keepalive:boot'),
  setServer: (url) => ipcRenderer.invoke('keepalive:set-server', { url }),
  op: (op, platformId, payload) => ipcRenderer.invoke('keepalive:op', { op, platformId, payload }),
  saveGuide: (which) => ipcRenderer.invoke('keepalive:save-guide', { which }),
  onState: (callback) => subscribe('keepalive:state', callback),
  onLink: (callback) => subscribe('keepalive:link', callback),
  onRelay: (callback) => subscribe('keepalive:relay', callback),
});
