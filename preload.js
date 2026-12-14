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

contextBridge.exposeInMainWorld('qizi', {
  sendBtw: (payload) => ipcRenderer.invoke('openclaw:btw:send', payload),
  onSideResult: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:side-result', handler);
    return () => ipcRenderer.removeListener('openclaw:side-result', handler);
  },
  openHistory: (context) => ipcRenderer.invoke('openclaw:history:open', context),
  openCopyEdit: (payload) => ipcRenderer.invoke('copy-edit:open', payload),
  openAgentFiles: (payload) => ipcRenderer.invoke('agent-files:open', payload),
  listCopyEditDrafts: () => ipcRenderer.invoke('copy-edit:drafts:list'),
  deleteCopyEditDraft: (id) => ipcRenderer.invoke('copy-edit:drafts:delete', id),
  openCopyEditDraft: (id) => ipcRenderer.invoke('copy-edit:drafts:open', id),
  onCopyEditDraftsChanged: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('copy-edit:drafts-changed', handler);
    return () => ipcRenderer.removeListener('copy-edit:drafts-changed', handler);
  },
  onHistoryMessageAction: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:history:message-action', handler);
    return () => ipcRenderer.removeListener('openclaw:history:message-action', handler);
  },
  checkConnection: () => ipcRenderer.invoke('openclaw:check'),
  loadHistory: (payload) => ipcRenderer.invoke('openclaw:history', payload),
  loadHistoryForSession: (payload) => ipcRenderer.invoke('openclaw:history:session', payload),
  listMessageArchives: () => ipcRenderer.invoke('openclaw:archive:list'),
  readMessageArchive: (sessionKey) => ipcRenderer.invoke('openclaw:archive:read', sessionKey),
  writeMessageArchive: (payload) => ipcRenderer.invoke('openclaw:archive:write', payload),
  onArchiveFlush: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:archive:flush', handler);
    return () => ipcRenderer.removeListener('openclaw:archive:flush', handler);
  },
  finishArchiveFlush: (payload) => ipcRenderer.send('openclaw:archive:flush-done', payload),
  onCopyEditDeliver: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('copy-edit:deliver', handler);
    return () => ipcRenderer.removeListener('copy-edit:deliver', handler);
  },
  finishCopyEditDeliver: (payload) => ipcRenderer.send('copy-edit:deliver-result', payload),
  chatStream: (payload, runId) => ipcRenderer.invoke('openclaw:chat', { ...payload, runId }),
  onChatDelta: (callback) => {
    const handler = (_event, payload) => {
      if (typeof payload === 'string') callback(payload, undefined, false, null);
      else callback(payload?.delta || '', payload?.runId, payload?.replace === true, payload);
    };
    ipcRenderer.on('openclaw:delta', handler);
    return () => ipcRenderer.removeListener('openclaw:delta', handler);
  },
  onChatDone: (callback) => {
    const handler = (_event, payload) => {
      if (payload == null) callback(undefined);
      else if (typeof payload === 'object') callback(payload.runId, payload);
      else callback(undefined);
    };
    ipcRenderer.on('openclaw:done', handler);
    return () => ipcRenderer.removeListener('openclaw:done', handler);
  },
  onChatError: (callback) => {
    const handler = (_event, payload) => {
      if (typeof payload === 'string') callback(payload, undefined, null);
      else callback(payload?.error || '未知错误', payload?.runId, payload);
    };
    ipcRenderer.on('openclaw:error', handler);
    return () => ipcRenderer.removeListener('openclaw:error', handler);
  },
  onGatewayStatus: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:gateway-status', handler);
    return () => ipcRenderer.removeListener('openclaw:gateway-status', handler);
  },
  onSessionChat: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:session-chat', handler);
    return () => ipcRenderer.removeListener('openclaw:session-chat', handler);
  },
  onToolEvent: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:tool-event', handler);
    return () => ipcRenderer.removeListener('openclaw:tool-event', handler);
  },
  onAgentLifecycle: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:agent-lifecycle', handler);
    return () => ipcRenderer.removeListener('openclaw:agent-lifecycle', handler);
  },
  onSessionChanged: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:session-changed', handler);
    return () => ipcRenderer.removeListener('openclaw:session-changed', handler);
  },
  onAgentsUpdated: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:agents-updated', handler);
    return () => ipcRenderer.removeListener('openclaw:agents-updated', handler);
  },
  onModelsUpdated: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:models-updated', handler);
    return () => ipcRenderer.removeListener('openclaw:models-updated', handler);
  },
  onPrivateChannelUpdated: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:private-channel-updated', handler);
    return () => ipcRenderer.removeListener('openclaw:private-channel-updated', handler);
  },
  abortChat: (payload) => ipcRenderer.invoke('openclaw:abort', payload),
  getSessionKey: () => ipcRenderer.invoke('openclaw:getSessionKey'),
  listAgents: () => ipcRenderer.invoke('openclaw:agents:list'),
  forwardMessage: (payload) => ipcRenderer.invoke('openclaw:forward', payload),
  onForwardSent: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:forward-sent', handler);
    return () => ipcRenderer.removeListener('openclaw:forward-sent', handler);
  },
  exportMessagesWord: (entries) => ipcRenderer.invoke('openclaw:export:word', { entries }),
  switchAgent: (agentId) => ipcRenderer.invoke('openclaw:session:switch', agentId),
  getPrivateChannel: (agentId) => ipcRenderer.invoke('openclaw:private-channel:get', agentId),
  setPrivateChannel: (payload) => ipcRenderer.invoke('openclaw:private-channel:set', payload),
  setOpsRoute: (payload) => ipcRenderer.invoke('openclaw:ops-route:set', payload),
  listModels: () => ipcRenderer.invoke('openclaw:models:list'),
  getCurrentModel: () => ipcRenderer.invoke('openclaw:models:current'),
  getSessionInfo: () => ipcRenderer.invoke('openclaw:session:info'),
  handoffSession: (payload) => ipcRenderer.invoke('openclaw:session:handoff', payload),
  onAppSettings: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:app-settings', handler);
    return () => ipcRenderer.removeListener('openclaw:app-settings', handler);
  },
  setModel: (qualifiedModel) => ipcRenderer.invoke('openclaw:models:set', qualifiedModel),
  getSessionControls: () => ipcRenderer.invoke('openclaw:session:controls'),
  patchSessionControls: (payload) => ipcRenderer.invoke('openclaw:session:controls:patch', payload),
  getSessionPermission: () => ipcRenderer.invoke('openclaw:session:permission'),
  setSessionPermission: (mode) => ipcRenderer.invoke('openclaw:session:permission:set', { mode }),
  normalizeImage: (dataUrl) => ipcRenderer.invoke('openclaw:normalize-image', dataUrl),
  pickImages: () => ipcRenderer.invoke('openclaw:pickImages'),
  pickFiles: () => ipcRenderer.invoke('openclaw:pickFiles'),
  captureScreenshot: () => ipcRenderer.invoke('openclaw:screenshot'),
  getSettings: () => ipcRenderer.invoke('openclaw:settings:get'),
  pokeHistoryWindow: () => ipcRenderer.invoke('openclaw:history:poke'),
  testGatewaySettings: (payload) => ipcRenderer.invoke('openclaw:settings:test', payload),
  saveSettings: (payload) => ipcRenderer.invoke('openclaw:settings:save', payload),
  getDebugMode: () => ipcRenderer.invoke('openclaw:debug:get'),
  setDebugMode: (payload) => ipcRenderer.invoke('openclaw:debug:set', payload),
  openMaintaining: () => ipcRenderer.invoke('hermes:open'),
  openSettings: () => ipcRenderer.invoke('openclaw:open-settings'),
  openAbout: () => ipcRenderer.invoke('openclaw:open-about'),
  openUpdate: () => ipcRenderer.invoke('openclaw:open-update'),
  openControl: () => ipcRenderer.invoke('openclaw:open-control'),
  openKeepalive: () => ipcRenderer.invoke('keepalive:open'),
  startMeeting: (config) => ipcRenderer.invoke('qizi-meeting:start', config),
  cancelMeeting: () => ipcRenderer.invoke('qizi-meeting:cancel'),
  listMeetingRecords: () => ipcRenderer.invoke('qizi-meeting:list-records'),
  listPriorTopics: (topic) => ipcRenderer.invoke('qizi-meeting:prior-topics', topic),
  listMeetingPresets: () => ipcRenderer.invoke('qizi-meeting:presets:list'),
  getMeetingPreset: (id) => ipcRenderer.invoke('qizi-meeting:presets:get', { id }),
  saveMeetingPreset: (payload) => ipcRenderer.invoke('qizi-meeting:presets:save', payload),
  checkReadingReport: (filePath) => ipcRenderer.invoke('qizi-meeting:check-reading-report', filePath),
  deleteMeetingPreset: (payload) => ipcRenderer.invoke('qizi-meeting:presets:delete', payload),
  openMeetingHelp: () => ipcRenderer.invoke('qizi-meeting:open-help'),
  loadMeetingRecord: (payload) => ipcRenderer.invoke('qizi-meeting:load-record', payload),
  sendMeetingOwnerNote: (text) => ipcRenderer.invoke('qizi-meeting:send-owner-note', { text }),
  exitMeeting: () => ipcRenderer.invoke('qizi-meeting:exit'),
  onMeetingEvent: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('qizi-meeting:event', handler);
    return () => ipcRenderer.removeListener('qizi-meeting:event', handler);
  },
  quitApp: () => ipcRenderer.invoke('openclaw:quit'),
  onOpenSettings: (callback) => {
    const handler = () => callback();
    ipcRenderer.on('openclaw:open-settings', handler);
    return () => ipcRenderer.removeListener('openclaw:open-settings', handler);
  },
  onAuxModalDim: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:aux-modal-dim', handler);
    return () => ipcRenderer.removeListener('openclaw:aux-modal-dim', handler);
  },
  getSttStatus: () => ipcRenderer.invoke('openclaw:stt:status'),
  installStt: () => ipcRenderer.invoke('openclaw:stt:install'),
  uninstallStt: () => ipcRenderer.invoke('openclaw:stt:uninstall'),
  transcribeStt: (payload) => ipcRenderer.invoke('openclaw:stt:transcribe', payload),
  onSttProgress: (callback) => {
    const handler = (_event, payload) => callback(payload);
    ipcRenderer.on('openclaw:stt:progress', handler);
    return () => ipcRenderer.removeListener('openclaw:stt:progress', handler);
  },
  composerDidMount: () => ipcRenderer.invoke('composer:mounted'),
  setComposerSuppressed: (suppressed) => ipcRenderer.invoke('composer:suppressed', Boolean(suppressed)),
  setComposerDocked: (docked) => ipcRenderer.invoke('composer:docked', Boolean(docked)),
  raiseComposer: () => ipcRenderer.send('composer:raise'),
  growComposer: (extra) => ipcRenderer.invoke('composer:grow', extra),
  restoreComposerSize: () => ipcRenderer.invoke('composer:restore-size'),
  resizeComposerTop: (phase, screenY) => ipcRenderer.send('composer:top-resize', { phase, screenY }),
});
