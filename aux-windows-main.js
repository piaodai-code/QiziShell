'use strict';

const { BrowserWindow, dialog, screen } = require('electron');
const fs = require('fs');
const path = require('path');

function createAuxWindowsFeature(deps) {
  const {
    safeSendTo,
    centerAuxiliaryWindowOnParent,
    presentWindow,
    showMainWindow,
    isSafeExternalHttpUrl,
    openExternal,
    sendToMainRenderer,
    createAuxiliaryModalWindow,
    getMainWindow,
    app,
  } = deps;

  const COPY_EDIT_STATE_PATH = path.join(app.getPath('userData'), 'copy-edit-window-state.json');
  const HISTORY_STATE_PATH = path.join(app.getPath('userData'), 'history-window-state.json');
  const HISTORY_MIN_WIDTH = 360;
  const HISTORY_MIN_HEIGHT = 420;
  const HISTORY_DEFAULT_WIDTH = 480;
  const HISTORY_DEFAULT_HEIGHT = 760;
  const COPY_EDIT_MIN_WIDTH = 720;
  const COPY_EDIT_MIN_HEIGHT = 480;
  const COPY_EDIT_DEFAULT_WIDTH = 960;
  const COPY_EDIT_DEFAULT_HEIGHT = 680;
  const COPY_EDIT_MAX_CHARS = 2 * 1024 * 1024;
  const COPY_EDIT_DRAFTS_PATH = path.join(app.getPath('userData'), 'copy-edit-drafts.json');
  const COPY_EDIT_MAX_DRAFTS = 50;
  const COPY_EDIT_MAX_PATCHES = 5000;

  let aboutWindow = null;
  let historyWindow = null;
  let historyWindowContext = null;
  let copyEditWindow = null;
  let copyEditClosing = false;
  let copyEditClosePrompt = false;
  let copyEditDirty = false;
  let copyEditCloseWait = null;
  let copyEditPayload = null;
  let updateWindow = null;
  let pendingUpdateInfo = null;

function getAuthorizedHistoryWindow(event) {
  if (!historyWindow || historyWindow.isDestroyed()) return null;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win !== historyWindow) return null;
  return historyWindow;
}

function closeHistoryWindow() {
  if (historyWindow && !historyWindow.isDestroyed()) {
    historyWindow.close();
  }
  historyWindow = null;
  historyWindowContext = null;
}

function loadHistoryWindowState() {
  const fallback = {
    width: HISTORY_DEFAULT_WIDTH,
    height: HISTORY_DEFAULT_HEIGHT,
    x: null,
    y: null,
  };
  try {
    const saved = JSON.parse(fs.readFileSync(HISTORY_STATE_PATH, 'utf8'));
    const width = Math.max(HISTORY_MIN_WIDTH, Math.min(2400, Number(saved.width) || fallback.width));
    const height = Math.max(HISTORY_MIN_HEIGHT, Math.min(1600, Number(saved.height) || fallback.height));
    const x = Number(saved.x);
    const y = Number(saved.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { width, height, x: null, y: null };
    const visible = screen.getAllDisplays().some((display) => {
      const area = display.workArea;
      return x < area.x + area.width - 80
        && x + width > area.x + 80
        && y < area.y + area.height - 40
        && y + 48 > area.y;
    });
    if (!visible) return { width, height, x: null, y: null };
    return { width, height, x, y };
  } catch {
    return fallback;
  }
}

function saveHistoryWindowState() {
  if (!historyWindow || historyWindow.isDestroyed()) return;
  try {
    const bounds = historyWindow.getBounds();
    fs.writeFileSync(HISTORY_STATE_PATH, JSON.stringify({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    }));
  } catch {
    // non-fatal
  }
}

function openHistoryWindow(context) {
  historyWindowContext = context || {};
  const title = `${historyWindowContext.agentLabel || 'Agent'} · 历史消息`;

  if (historyWindow && !historyWindow.isDestroyed()) {
    historyWindow.setTitle(title);
    safeSendTo(historyWindow.webContents, 'openclaw:history:refresh', historyWindowContext);
    historyWindow.show();
    historyWindow.focus();
    return;
  }

  const state = loadHistoryWindowState();
  const options = {
    width: state.width,
    height: state.height,
    minWidth: HISTORY_MIN_WIDTH,
    minHeight: HISTORY_MIN_HEIGHT,
    title,
    backgroundColor: '#eceff1',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'history-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  };
  if (state.x != null && state.y != null) {
    options.x = state.x;
    options.y = state.y;
  }
  const mainRef = getMainWindow() && !getMainWindow().isDestroyed() ? getMainWindow() : null;
  historyWindow = new BrowserWindow(options);
  historyWindow.setMenu(null);
  historyWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (isSafeExternalHttpUrl(url)) openExternal(url);
    return { action: 'deny' };
  });
  historyWindow.webContents.on('will-navigate', (event, url) => {
    const currentUrl = historyWindow.webContents.getURL();
    if (!url || url === currentUrl) return;
    event.preventDefault();
    if (isSafeExternalHttpUrl(url)) openExternal(url);
  });
  historyWindow.on('resize', saveHistoryWindowState);
  historyWindow.on('move', saveHistoryWindowState);
  historyWindow.on('close', saveHistoryWindowState);
  historyWindow.once('ready-to-show', () => {
    if (state.x == null && mainRef && !mainRef.isDestroyed()) {
      centerAuxiliaryWindowOnParent(historyWindow, mainRef);
    }
    historyWindow.show();
    historyWindow.focus();
  });
  historyWindow.loadFile(path.join(__dirname, 'history.html'));
  historyWindow.on('closed', () => {
    historyWindow = null;
    historyWindowContext = null;
  });
}

function loadCopyEditWindowState() {
  const fallback = {
    width: COPY_EDIT_DEFAULT_WIDTH,
    height: COPY_EDIT_DEFAULT_HEIGHT,
    x: null,
    y: null,
  };
  try {
    const saved = JSON.parse(fs.readFileSync(COPY_EDIT_STATE_PATH, 'utf8'));
    const width = Math.max(COPY_EDIT_MIN_WIDTH, Math.min(2400, Number(saved.width) || fallback.width));
    const height = Math.max(COPY_EDIT_MIN_HEIGHT, Math.min(1600, Number(saved.height) || fallback.height));
    const x = Number(saved.x);
    const y = Number(saved.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { width, height, x: null, y: null };
    const visible = screen.getAllDisplays().some((display) => {
      const area = display.workArea;
      return x < area.x + area.width - 80
        && x + width > area.x + 80
        && y < area.y + area.height - 40
        && y + 48 > area.y;
    });
    if (!visible) return { width, height, x: null, y: null };
    return { width, height, x, y };
  } catch {
    return fallback;
  }
}

function saveCopyEditWindowState() {
  if (!copyEditWindow || copyEditWindow.isDestroyed()) return;
  try {
    const bounds = copyEditWindow.getBounds();
    fs.writeFileSync(COPY_EDIT_STATE_PATH, JSON.stringify({
      x: bounds.x,
      y: bounds.y,
      width: bounds.width,
      height: bounds.height,
    }));
  } catch {
    // non-fatal
  }
}

function sanitizeCopyEditPayload(payload, extra) {
  const source = payload && typeof payload === 'object' ? payload : {};
  const text = typeof source.text === 'string' ? source.text : '';
  if (!text.trim() || text.length > COPY_EDIT_MAX_CHARS) return null;
  const sessionSource = extra && typeof extra.sessionKey === 'string' ? extra.sessionKey : source.sessionKey;
  const labelSource = extra && typeof extra.agentLabel === 'string' ? extra.agentLabel : source.agentLabel;
  return {
    text,
    sessionKey: typeof sessionSource === 'string' ? sessionSource.slice(0, 300) : '',
    agentLabel: typeof labelSource === 'string' ? labelSource.trim().slice(0, 80) : '',
  };
}

let copyEditDraftsCache = null;

function loadCopyEditDrafts() {
  if (copyEditDraftsCache) return copyEditDraftsCache;
  try {
    const parsed = JSON.parse(fs.readFileSync(COPY_EDIT_DRAFTS_PATH, 'utf8'));
    copyEditDraftsCache = Array.isArray(parsed) ? parsed.filter((draft) => draft && typeof draft.id === 'string') : [];
  } catch {
    copyEditDraftsCache = [];
  }
  return copyEditDraftsCache;
}

function writeCopyEditDrafts(drafts) {
  copyEditDraftsCache = drafts;
  try {
    fs.writeFileSync(COPY_EDIT_DRAFTS_PATH, JSON.stringify(drafts));
  } catch (err) {
    console.warn('[qizi] save copy-edit drafts failed:', err.message);
  }
  sendToMainRenderer('copy-edit:drafts-changed', copyEditDraftSummaries());
}

function copyEditDraftSummaries() {
  return loadCopyEditDrafts().map((draft) => ({
    id: draft.id,
    sessionKey: draft.sessionKey,
    savedAt: draft.savedAt,
    preview: draft.preview,
  }));
}

function sanitizeCopyEditDraft(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const originalText = typeof raw.originalText === 'string' ? raw.originalText : '';
  const baseText = typeof raw.baseText === 'string' ? raw.baseText : '';
  if (originalText.length > COPY_EDIT_MAX_CHARS || baseText.length > COPY_EDIT_MAX_CHARS) return null;
  if (!Array.isArray(raw.patches) || raw.patches.length > COPY_EDIT_MAX_PATCHES) return null;
  let patches;
  try {
    const encoded = JSON.stringify(raw.patches);
    if (encoded.length > COPY_EDIT_MAX_CHARS * 2) return null;
    patches = JSON.parse(encoded);
  } catch {
    return null;
  }
  const id = typeof raw.id === 'string' && /^draft_[a-z0-9]{1,40}$/.test(raw.id)
    ? raw.id
    : `draft_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
  return {
    id,
    sessionKey: typeof raw.sessionKey === 'string' ? raw.sessionKey.slice(0, 300) : '',
    agentLabel: typeof raw.agentLabel === 'string' ? raw.agentLabel.trim().slice(0, 80) : '',
    originalText,
    baseText,
    patches,
    postscript: typeof raw.postscript === 'string' ? raw.postscript.trim().slice(0, COPY_EDIT_MAX_CHARS) : '',
    preview: typeof raw.preview === 'string' ? raw.preview.replace(/\s+/g, ' ').trim().slice(0, 120) : '',
    savedAt: Date.now(),
  };
}

function removeCopyEditDraft(id) {
  if (!id) return false;
  const drafts = loadCopyEditDrafts();
  const next = drafts.filter((draft) => draft.id !== id);
  if (next.length === drafts.length) return false;
  writeCopyEditDrafts(next);
  return true;
}

function closeCopyEditWindowSoon() {
  copyEditClosing = true;
  setTimeout(() => {
    if (copyEditWindow && !copyEditWindow.isDestroyed()) copyEditWindow.close();
  }, 0);
}

function requestCopyEditCloseAction(win, action) {
  return new Promise((resolve) => {
    if (copyEditCloseWait) copyEditCloseWait(false);
    const timer = setTimeout(() => {
      if (copyEditCloseWait !== finish) return;
      copyEditCloseWait = null;
      resolve(false);
    }, 20000);
    const finish = (ok) => {
      clearTimeout(timer);
      resolve(ok === true);
    };
    copyEditCloseWait = finish;
    win.webContents.send('copy-edit:close-action', action);
  });
}

async function confirmCopyEditClose(win) {
  if (!win || win.isDestroyed() || copyEditClosing || copyEditClosePrompt) return;
  if (!copyEditDirty) {
    copyEditClosing = true;
    win.close();
    return;
  }
  copyEditClosePrompt = true;
  try {
    win.show();
    const { response } = await dialog.showMessageBox(win, {
      type: 'question',
      buttons: ['暂存修改', '放弃修改', '取消'],
      defaultId: 0,
      cancelId: 2,
      noLink: true,
      message: '这些修改还没处理完。',
      detail: '要先暂存再关闭吗？',
    });
    if (win.isDestroyed() || response === 2) return;
    const ok = await requestCopyEditCloseAction(win, response === 0 ? 'stash' : 'discard');
    if (!ok && !win.isDestroyed()) return;
  } catch {
    copyEditDirty = false;
    copyEditClosing = true;
    if (!win.isDestroyed()) win.destroy();
  } finally {
    copyEditClosePrompt = false;
  }
}

function getAuthorizedCopyEditWindow(event) {
  if (!copyEditWindow || copyEditWindow.isDestroyed()) return null;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win !== copyEditWindow) return null;
  return copyEditWindow;
}

function openCopyEditWindow(payload) {
  copyEditPayload = payload;
  const title = payload.agentLabel ? `文案修订 · ${payload.agentLabel}` : '文案修订';
  if (copyEditWindow && !copyEditWindow.isDestroyed()) {
    copyEditWindow.setTitle(title);
    safeSendTo(copyEditWindow.webContents, 'copy-edit:load', copyEditPayload);
    copyEditWindow.show();
    copyEditWindow.focus();
    return { ok: true };
  }

  const state = loadCopyEditWindowState();
  const options = {
    width: state.width,
    height: state.height,
    minWidth: COPY_EDIT_MIN_WIDTH,
    minHeight: COPY_EDIT_MIN_HEIGHT,
    title,
    backgroundColor: '#f2f2f2',
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'copy-edit-preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  };
  if (state.x != null && state.y != null) {
    options.x = state.x;
    options.y = state.y;
  }
  const mainRef = getMainWindow() && !getMainWindow().isDestroyed() ? getMainWindow() : null;
  copyEditDirty = false;
  copyEditClosing = false;
  copyEditClosePrompt = false;
  copyEditWindow = new BrowserWindow(options);
  copyEditWindow.setMenu(null);
  copyEditWindow.on('resize', saveCopyEditWindowState);
  copyEditWindow.on('move', saveCopyEditWindowState);
  copyEditWindow.on('close', (event) => {
    saveCopyEditWindowState();
    if (!copyEditWindow || copyEditWindow.isDestroyed()) return;
    if (copyEditClosing || !copyEditDirty) return;
    if (copyEditClosePrompt) {
      copyEditDirty = false;
      copyEditClosing = true;
      copyEditWindow.destroy();
      return;
    }
    event.preventDefault();
    void confirmCopyEditClose(copyEditWindow);
  });
  copyEditWindow.once('ready-to-show', () => {
    if (state.x == null && mainRef && !mainRef.isDestroyed()) {
      centerAuxiliaryWindowOnParent(copyEditWindow, mainRef);
    }
    copyEditWindow.show();
    copyEditWindow.focus();
  });
  copyEditWindow.loadFile(path.join(__dirname, 'copy-edit.html'));
  copyEditWindow.on('closed', () => {
    copyEditWindow = null;
    copyEditClosing = false;
    copyEditDirty = false;
    copyEditClosePrompt = false;
    if (copyEditCloseWait) {
      const wait = copyEditCloseWait;
      copyEditCloseWait = null;
      wait(false);
    }
  });
  return { ok: true };
}

function openAbout() {
  if (aboutWindow && !aboutWindow.isDestroyed()) {
    showMainWindow();
    presentWindow(aboutWindow, { dock: false });
    return;
  }
  const { version } = require('./package.json');
  aboutWindow = createAuxiliaryModalWindow({
    width: 360,
    height: 440,
    title: 'About QiziShell',
    backgroundColor: '#1a2421',
    ...(process.platform === 'darwin' ? {
      titleBarStyle: 'hidden',
      trafficLightPosition: { x: 12, y: 14 },
    } : {}),
  });
  aboutWindow.loadFile(path.join(__dirname, 'about.html'), {
    query: { version },
  });
  aboutWindow.on('closed', () => {
    aboutWindow = null;
  });
}

function getAuthorizedUpdateWindow(event) {
  if (!updateWindow || updateWindow.isDestroyed()) return null;
  const win = BrowserWindow.fromWebContents(event.sender);
  if (win !== updateWindow) return null;
  return updateWindow;
}

function openUpdate() {
  if (updateWindow && !updateWindow.isDestroyed()) {
    showMainWindow();
    presentWindow(updateWindow, { dock: false });
    safeSendTo(updateWindow.webContents, 'qizi-update:recheck');
    return;
  }
  const { version } = require('./package.json');
  updateWindow = createAuxiliaryModalWindow({
    width: 400,
    height: 580,
    title: 'Update QiziShell',
    backgroundColor: '#1a2421',
    ...(process.platform === 'darwin' ? {
      titleBarStyle: 'hidden',
      trafficLightPosition: { x: 12, y: 14 },
    } : {}),
    webPreferences: {
      preload: path.join(__dirname, 'update-preload.js'),
    },
  });
  updateWindow.loadFile(path.join(__dirname, 'update.html'), {
    query: { version },
  });
  updateWindow.on('closed', () => {
    updateWindow = null;
    pendingUpdateInfo = null;
  });
}

  return {
    COPY_EDIT_MAX_CHARS,
    COPY_EDIT_MAX_DRAFTS,
    getAuthorizedHistoryWindow,
    getAuthorizedCopyEditWindow,
    getAuthorizedUpdateWindow,
    openHistoryWindow,
    closeHistoryWindow,
    openCopyEditWindow,
    openAbout,
    openUpdate,
    sanitizeCopyEditPayload,
    sanitizeCopyEditDraft,
    loadCopyEditDrafts,
    writeCopyEditDrafts,
    copyEditDraftSummaries,
    removeCopyEditDraft,
    closeCopyEditWindowSoon,
    getHistoryWindow: () => historyWindow,
    getHistoryContext: () => historyWindowContext,
    getCopyEditPayload: () => copyEditPayload,
    getPendingUpdateInfo: () => pendingUpdateInfo,
    setPendingUpdateInfo: (value) => { pendingUpdateInfo = value; },
    setCopyEditDirty: (dirty) => { copyEditDirty = dirty === true; },
    settleCopyEditClose: (ok) => {
      const wait = copyEditCloseWait;
      copyEditCloseWait = null;
      if (wait) wait(ok === true);
    },
  };
}

module.exports = { createAuxWindowsFeature };
