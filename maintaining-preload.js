const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('qiziLocalTime', {
  parts: (ms) => {
    try {
      return ipcRenderer.sendSync('qizi:local-time-parts', ms);
    } catch {
      return null;
    }
  },
});

contextBridge.exposeInMainWorld('maintaining', {
  openKeepalive: () => ipcRenderer.invoke('keepalive:open'),
  openAutomation: () => ipcRenderer.invoke('automation:open'),
  openToken: () => ipcRenderer.invoke('token:open'),
  setSideWidth: (width) => ipcRenderer.send('maintaining:side-width', width),
  setChatWidth: (width) => ipcRenderer.send('maintaining:chat-width', width),
  onSide: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('maintaining:side', handler);
    return () => ipcRenderer.removeListener('maintaining:side', handler);
  },
  onAlerts: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('maintaining:alerts', handler);
    return () => ipcRenderer.removeListener('maintaining:alerts', handler);
  },
  boot: () => ipcRenderer.invoke('hermes:boot'),
  onSendShortcut: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('hermes:send-shortcut', handler);
    return () => ipcRenderer.removeListener('hermes:send-shortcut', handler);
  },
  login: (payload) => ipcRenderer.invoke('hermes:login', payload),
  testConnection: (payload) => ipcRenderer.invoke('hermes:test', payload),
  send: (payload) => ipcRenderer.invoke('hermes:send', payload),
  abort: () => ipcRenderer.invoke('hermes:abort'),
  context: () => ipcRenderer.invoke('hermes:context'),
  handoff: () => ipcRenderer.invoke('hermes:handoff'),
  patchSettings: (payload) => ipcRenderer.invoke('hermes:settings:patch', payload),
  respond: (payload) => ipcRenderer.invoke('hermes:respond', payload),
  captureScreenshot: () => ipcRenderer.invoke('hermes:screenshot'),
  pickImages: () => ipcRenderer.invoke('hermes:pick-images'),
  pickFiles: () => ipcRenderer.invoke('hermes:pick-files'),
  exportMessagesWord: (entries) => ipcRenderer.invoke('openclaw:export:word', { entries }),
  normalizeImage: (dataUrl) => ipcRenderer.invoke('openclaw:normalize-image', dataUrl),
  getSttStatus: () => ipcRenderer.invoke('openclaw:stt:status'),
  transcribeStt: (payload) => ipcRenderer.invoke('openclaw:stt:transcribe', payload),
  onStatus: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('hermes:status', handler);
    return () => ipcRenderer.removeListener('hermes:status', handler);
  },
  onHistory: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('hermes:history', handler);
    return () => ipcRenderer.removeListener('hermes:history', handler);
  },
  onStream: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('hermes:stream', handler);
    return () => ipcRenderer.removeListener('hermes:stream', handler);
  },
  onComplete: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('hermes:complete', handler);
    return () => ipcRenderer.removeListener('hermes:complete', handler);
  },
  onTurnError: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('hermes:turn-error', handler);
    return () => ipcRenderer.removeListener('hermes:turn-error', handler);
  },
  onRequest: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('hermes:request', handler);
    return () => ipcRenderer.removeListener('hermes:request', handler);
  },
  onActivity: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('hermes:activity', handler);
    return () => ipcRenderer.removeListener('hermes:activity', handler);
  },
  onContext: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('hermes:context', handler);
    return () => ipcRenderer.removeListener('hermes:context', handler);
  },
  onAppSettings: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('hermes:app-settings', handler);
    return () => ipcRenderer.removeListener('hermes:app-settings', handler);
  },
});
