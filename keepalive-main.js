const { execFile } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { KeepaliveClient, normalizeServerUrl, DEFAULT_PORT } = require('./keepalive-client');

/** Notes the keep-alive window can drop into a folder. The program itself is packed on demand. */
const GUIDE_FILES = {
  install: '服务端安装.md',
  keepalive: '保活维护.md',
  publish: '日常发布.md',
};

function serverVersion() {
  const versionFile = path.join(__dirname, 'keepalive-bundle', 'version');
  try {
    const text = fs.readFileSync(versionFile, 'utf8').trim();
    if (text) return text;
  } catch {
    // Dev checkouts read the server package until a build has written the bundle.
  }
  return require('./keepalive-server/package.json').version;
}

function notePath(fileName) {
  const candidates = [
    path.join(__dirname, 'keepalive-server', fileName),
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'keepalive-server', fileName),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || '';
}

function bundledProgram() {
  const candidates = [
    path.join(__dirname, 'keepalive-bundle', 'qizi-keepalive-server.tgz'),
    path.join(process.resourcesPath || '', 'app.asar.unpacked', 'keepalive-bundle', 'qizi-keepalive-server.tgz'),
  ];
  return candidates.find((candidate) => fs.existsSync(candidate)) || '';
}

/** Installed app copies the tarball produced at build time. A checkout packs the current sources. */
async function saveServerProgram(destDir, hostApp) {
  const fileName = `qizi-keepalive-server-${serverVersion()}.tgz`;
  const dest = path.join(destDir, fileName);
  if (hostApp.isPackaged) {
    const bundled = bundledProgram();
    if (!bundled) throw new Error('这个安装包里没有服务端程序');
    fs.copyFileSync(bundled, dest);
    return dest;
  }
  return packServerProgram(destDir);
}

function packServerProgram(destDir) {
  const version = require('./keepalive-server/package.json').version;
  const fileName = `qizi-keepalive-server-${version}.tgz`;
  const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'qizi-keepalive-pack-'));
  const root = path.join(stage, 'qizi-keepalive-server');
  const source = path.join(__dirname, 'keepalive-server');
  try {
    fs.mkdirSync(path.join(root, 'vendor'), { recursive: true });
    for (const name of ['package.json', 'package-lock.json', 'server.js', 'shell.js', 'shell-icon.png', ...Object.values(GUIDE_FILES)]) {
      fs.copyFileSync(path.join(source, name), path.join(root, name));
    }
    fs.cpSync(path.join(source, 'lib'), path.join(root, 'lib'), { recursive: true });
    fs.copyFileSync(path.join(__dirname, 'hermes-client.js'), path.join(root, 'vendor', 'hermes-client.js'));
    fs.copyFileSync(path.join(__dirname, 'tls-policy.js'), path.join(root, 'vendor', 'tls-policy.js'));
    const dest = path.join(destDir, fileName);
    return new Promise((resolve, reject) => {
      execFile('tar', ['-czf', dest, '-C', stage, 'qizi-keepalive-server'], (err) => {
        fs.rmSync(stage, { recursive: true, force: true });
        if (err) reject(err);
        else resolve(dest);
      });
    });
  } catch (err) {
    fs.rmSync(stage, { recursive: true, force: true });
    throw err;
  }
}

const PROBE_STALE_MS = 25000;
const SERVICE_DOWN_GRACE_MS = 60 * 1000;
const SERVICE_DOWN_REPEAT_MS = 5 * 60 * 1000;
const SERVICE_DOWN_RETRY_MS = 60 * 1000;

/**
 * What to tell the ops agent about a keep-alive server that QiziShell cannot
 * reach. `connecting` after an outage has already started still counts as down.
 * A failed delivery is retried sooner than a delivered reminder.
 */
/** Same reminder clock as a dead keep-alive service, for one platform that is logged out. */
function logoutReminderAction({ loggedOut, downSince, now, lastSentAt, announced, lastOk }) {
  return serviceOutageAction({
    linkState: loggedOut ? 'offline' : 'connected',
    hasUrl: true,
    downSince,
    now,
    lastSentAt,
    announced,
    lastOk,
  });
}

function serviceOutageAction({
  linkState,
  hasUrl,
  downSince,
  now,
  lastSentAt,
  announced,
  lastOk,
}) {
  if (!hasUrl || linkState === 'idle') return { type: 'clear' };
  if (linkState === 'connected') return announced ? { type: 'recovered' } : { type: 'idle' };
  const stillDown = linkState === 'offline' || (linkState === 'connecting' && downSince != null);
  if (!stillDown) return { type: 'wait' };
  if (downSince == null || now - downSince < SERVICE_DOWN_GRACE_MS) return { type: 'wait' };
  const gap = lastOk ? SERVICE_DOWN_REPEAT_MS : SERVICE_DOWN_RETRY_MS;
  if (lastSentAt == null || now - lastSentAt >= gap) return { type: 'alert' };
  return { type: 'wait' };
}

function keepaliveLinkDown(link, state, now = Date.now()) {
  if (link?.state === 'offline') return true;
  if (link?.state !== 'connected') return false;
  const stamps = (state?.platforms || []).map((item) => item.status?.last_heartbeat_at).filter(Boolean);
  if (!stamps.length) return false;
  return now - Math.max(...stamps) > PROBE_STALE_MS;
}

function platformKeepaliveLost(platform) {
  const status = platform?.status;
  if (!status?.chrome_on || status.paused) return false;
  const scriptReady = status.script && status.script.state === 'ok';
  if (!status.browser_alive || !scriptReady) return false;
  return Boolean(
    status.awaiting_login
    || (status.session && status.session.status !== 'alive')
    || (status.last_keepalive && (status.last_keepalive.result === 'action_failed' || status.last_keepalive.result === 'error')),
  );
}

const DEFAULT_WIDTH = 560;
const DEFAULT_HEIGHT = 780;
const MIN_WIDTH = 480;
const MIN_HEIGHT = 520;

/** Everything the window may ask the server to do. Anything else is refused. */
const OPERATIONS = {
  'platform.create': (_id, payload) => ['POST', '/api/platforms', payload],
  'platform.update': (id, payload) => ['PUT', `/api/platforms/${id}`, payload],
  'platform.delete': (id) => ['DELETE', `/api/platforms/${id}`],
  chrome: (id, payload) => ['POST', `/api/platforms/${id}/chrome`, { on: payload?.on === true }],
  pause: (id, payload) => ['POST', `/api/platforms/${id}/pause`, { paused: payload?.paused === true }],
  check: (id) => ['POST', `/api/platforms/${id}/check`, {}],
  'settings.cdp': (_id, payload) => ['PUT', '/api/settings/cdp', { cdp_port: payload?.cdp_port }],
};

/**
 * The Chrome Keep-alive window: a remote control for the keep-alive server that
 * runs next to OpenClaw. Once a server address is saved, QiziShell keeps the
 * connection while it is running and forwards logout notices to the ops agent.
 * The sandbox Chrome does not depend on it.
 */
function createKeepaliveFeature({
  app,
  BrowserWindow,
  ipcMain,
  screen,
  presentWindow,
  cancelPresent,
  syncDockVisibility,
  safeSendTo,
  isMainWindowSender,
  isMaintainingWindowSender,
  dialog,
  forbiddenResult,
  gatewayHost,
  relayToMaintainer,
  onKeepaliveAlert,
  getMaintainingWindow,
  openBesideMaintainer,
}) {
  let win = null;
  const client = new KeepaliveClient();
  // Resolved on use: this is created before the app has settled its userData path.
  const settingsPath = () => path.join(app.getPath('userData'), 'keepalive-client.json');

  function readSettings() {
    try {
      const saved = JSON.parse(fs.readFileSync(settingsPath(), 'utf8'));
      if (!saved || typeof saved !== 'object') return {};
      // An earlier build stored one folder and reused it. Every download asks again.
      if (saved.docsDir) {
        delete saved.docsDir;
        fs.writeFileSync(settingsPath(), JSON.stringify(saved));
      }
      return saved;
    } catch {
      return {};
    }
  }

  function writeSettings(patch) {
    try {
      fs.writeFileSync(settingsPath(), JSON.stringify({ ...readSettings(), ...patch }));
    } catch {
      // non-fatal: the window still works, it just forgets on next launch
    }
  }

  /** The saved address, or a first guess: the keep-alive server sits on the OpenClaw host. */
  function serverUrl() {
    const saved = String(readSettings().serverUrl || '').trim();
    if (saved) return saved;
    const host = gatewayHost();
    return host ? `http://${host}:${DEFAULT_PORT}` : '';
  }

  const sideSenders = new Set();

  function attach(contents) {
    sideSenders.add(contents);
    contents.once('destroyed', () => sideSenders.delete(contents));
  }

  function push(channel, payload) {
    if (win && !win.isDestroyed()) safeSendTo(win.webContents, channel, payload);
    for (const contents of sideSenders) safeSendTo(contents, channel, payload);
  }

  const relayed = new Set();
  const inflight = new Set();
  let lastState = null;
  let relayTimer = null;
  const logouts = new Map();
  const outage = {
    downSince: null,
    lastSentAt: null,
    announced: false,
    lastOk: true,
    sending: false,
  };

  function serviceOutageText(kind) {
    const where = client.baseUrl || `http://127.0.0.1:${DEFAULT_PORT}`;
    if (kind === 'recovered') {
      return `【Chrome Keep-alive】保活服务已恢复（${where}）。不用再启动，也不要另写看门狗。`;
    }
    return [
      `【Chrome Keep-alive】保活服务没有响应（${where}）。`,
      '按《服务端安装》在含有 server.js 的目录再执行一次 node server.js。',
      'curl 到 /api/state 已是 ok 就不要再启动。不要另写看门狗、cron 或别的进程来看护它。',
    ].join('\n');
  }

  function noteServiceLink(link) {
    const hasUrl = Boolean(client.baseUrl);
    if (link?.state === 'offline' && hasUrl) {
      if (outage.downSince == null) outage.downSince = Date.now();
      return;
    }
    if (!hasUrl || link?.state === 'idle') {
      outage.downSince = null;
      outage.announced = false;
      outage.lastSentAt = null;
      outage.lastOk = true;
    }
  }

  async function tickServiceOutage() {
    if (typeof relayToMaintainer !== 'function' || outage.sending) return;
    const action = serviceOutageAction({
      linkState: client.link?.state,
      hasUrl: Boolean(client.baseUrl),
      downSince: outage.downSince,
      now: Date.now(),
      lastSentAt: outage.lastSentAt,
      announced: outage.announced,
      lastOk: outage.lastOk,
    });
    if (action.type === 'clear') {
      outage.downSince = null;
      outage.announced = false;
      outage.lastSentAt = null;
      outage.lastOk = true;
      return;
    }
    if (action.type === 'idle') {
      outage.downSince = null;
      return;
    }
    if (action.type !== 'alert' && action.type !== 'recovered') return;
    outage.sending = true;
    try {
      await relayToMaintainer(serviceOutageText(action.type));
      outage.lastSentAt = Date.now();
      outage.lastOk = true;
      if (action.type === 'recovered') {
        outage.announced = false;
        outage.downSince = null;
        outage.lastSentAt = null;
      } else {
        outage.announced = true;
      }
    } catch {
      outage.lastSentAt = Date.now();
      outage.lastOk = false;
    } finally {
      outage.sending = false;
    }
  }

  function relayText(platform) {
    const notice = platform.status?.notice;
    if (notice?.text) return notice.text;
    const title = `${platform.name}（${platform.platform_id}）`;
    if (notice?.kind === 'script_trouble') {
      return `【Chrome Keep-alive】${title}的保活脚本连续没跑通，请对照现在的页面更新脚本。`;
    }
    const why = platform.status?.session?.reason_text;
    return [
      `【Chrome Keep-alive】${title}掉线，请去重新登录。`,
      why ? `判定依据：${why}` : '',
      `沙盒 Chrome 的 CDP 地址：http://127.0.0.1:${platform.cdp_port}`,
      '登录前先占锁，登录完解锁。',
    ].filter(Boolean).join('\n');
  }

  function platformLoggedOut(platform) {
    const status = platform?.status;
    return Boolean(status?.awaiting_login || status?.session?.status === 'logged_out');
  }

  function scriptTroubleText(platform) {
    const notice = platform.status?.notice;
    if (notice?.kind === 'script_trouble' && notice.text) return notice.text;
    const title = `${platform.name || platform.platform_id}（${platform.platform_id}）`;
    return `【Chrome Keep-alive】${title}的保活脚本连续没跑通，请对照现在的页面更新脚本。`;
  }

  function notePlatformReminders(state) {
    const seen = new Set();
    const now = Date.now();
    for (const platform of state?.platforms || []) {
      const id = platform.platform_id;
      if (!id) continue;
      const title = `${platform.name || id}（${id}）`;
      const specs = [
        {
          key: `${id}:logged_out`,
          kind: 'logged_out',
          down: platformLoggedOut(platform),
          text: relayText(platform),
          recovered: `【Chrome Keep-alive】${title}已重新登录。不用再登录，也不要另写看门狗。`,
          again: '还没登录上之前，大约每 5 分钟会再发一次，直到这个平台重新登录。不要另写看门狗。',
        },
        {
          key: `${id}:script_trouble`,
          kind: 'script_trouble',
          down: Boolean(platform.status?.trouble?.open),
          text: scriptTroubleText(platform),
          recovered: `【Chrome Keep-alive】${title}的保活脚本已跑通。不用再改，也不要另写看门狗。`,
          again: '还没跑通之前，大约每 5 分钟会再发一次，直到有一轮结果是 ok 且已登录。不要另写看门狗。',
        },
      ];
      for (const spec of specs) {
        seen.add(spec.key);
        let row = logouts.get(spec.key);
        if (!row) {
          row = { downSince: null, lastSentAt: null, announced: false, lastOk: true, sending: false, down: false, text: '', noticeAt: 0, kind: spec.kind, platformId: id };
          logouts.set(spec.key, row);
        }
        row.kind = spec.kind;
        row.platformId = id;
        row.text = spec.text;
        row.recovered = spec.recovered;
        row.again = spec.again;
        row.down = spec.down;
        if (!row.down) continue;
        if (row.downSince == null) row.downSince = now;
        const notice = platform.status?.notice;
        if (
          row.lastSentAt == null
          && notice?.kind === spec.kind
          && notice.state === 'sent'
          && notice.at
          && now - notice.at < SERVICE_DOWN_REPEAT_MS
        ) {
          row.lastSentAt = notice.at;
          row.announced = true;
          row.lastOk = true;
          row.noticeAt = notice.at;
        }
      }
    }
    for (const key of logouts.keys()) {
      if (!seen.has(key)) logouts.delete(key);
    }
  }

  function reminderText(row, kind) {
    if (kind === 'recovered') return row.recovered;
    return row.text.includes('每 5 分钟') ? row.text : `${row.text}\n${row.again}`;
  }

  async function tickPlatformReminders() {
    if (typeof relayToMaintainer !== 'function') return;
    const now = Date.now();
    for (const [, row] of logouts) {
      if (row.sending) continue;
      const action = logoutReminderAction({
        loggedOut: row.down,
        downSince: row.downSince,
        now,
        lastSentAt: row.lastSentAt,
        announced: row.announced,
        lastOk: row.lastOk,
      });
      if (action.type === 'idle') {
        row.downSince = null;
        continue;
      }
      if (action.type !== 'alert' && action.type !== 'recovered') continue;
      row.sending = true;
      try {
        await relayToMaintainer(reminderText(row, action.type));
        row.lastSentAt = Date.now();
        row.lastOk = true;
        if (action.type === 'recovered') {
          row.announced = false;
          row.downSince = null;
          row.lastSentAt = null;
          row.noticeAt = 0;
        } else {
          row.announced = true;
          const platform = (lastState?.platforms || []).find((item) => item.platform_id === row.platformId);
          const notice = platform?.status?.notice;
          if (notice?.kind === row.kind && notice.state !== 'sent' && notice.at && notice.at !== row.noticeAt) {
            row.noticeAt = notice.at;
            client.request('POST', `/api/platforms/${row.platformId}/ack`, { at: notice.at }).catch(() => {});
          }
        }
      } catch {
        row.lastSentAt = Date.now();
        row.lastOk = false;
      } finally {
        row.sending = false;
      }
    }
  }

  function considerRelay(state) {
    lastState = state;
    notePlatformReminders(state);
    if (typeof relayToMaintainer !== 'function') return;
    for (const platform of state?.platforms || []) {
      const notice = platform.status?.notice;
      const id = platform.platform_id;
      if (notice?.kind === 'logged_out' || notice?.kind === 'script_trouble') continue;
      if (!notice?.kind || notice.state === 'sent' || notice.state === 'idle') {
        for (const key of [...relayed]) {
          if (key.startsWith(`${id}:`)) relayed.delete(key);
        }
        continue;
      }
      if (!['pending', 'failed', 'not_configured'].includes(notice.state)) continue;
      const key = `${id}:${notice.kind}`;
      if (relayed.has(key) || inflight.has(key)) continue;
      inflight.add(key);
      relayToMaintainer(relayText(platform)).then(async () => {
        relayed.add(key);
        push('keepalive:relay', { platformId: id, at: notice.at, ok: true });
        await client.request('POST', `/api/platforms/${id}/ack`, { at: notice.at });
      }).catch((err) => {
        push('keepalive:relay', {
          platformId: id,
          at: notice.at,
          ok: false,
          error: err?.message || '运维消息没发出去',
        });
        clearTimeout(relayTimer);
        relayTimer = setTimeout(() => { if (lastState) considerRelay(lastState); }, 20000);
      }).finally(() => inflight.delete(key));
    }
  }

  let keepaliveAlertOn = null;
  function publishKeepaliveAlert() {
    if (typeof onKeepaliveAlert !== 'function') return;
    const lost = (lastState?.platforms || []).some(platformKeepaliveLost);
    const on = lost || keepaliveLinkDown(client.link, lastState);
    if (on === keepaliveAlertOn) return;
    keepaliveAlertOn = on;
    onKeepaliveAlert(on);
  }

  client.on('state', (state) => {
    push('keepalive:state', state);
    considerRelay(state);
    publishKeepaliveAlert();
    void tickPlatformReminders();
  });
  client.on('link', (link) => {
    noteServiceLink(link);
    push('keepalive:link', link);
    publishKeepaliveAlert();
    void tickServiceOutage();
  });
  const outageTimer = setInterval(() => {
    void tickServiceOutage();
    void tickPlatformReminders();
  }, 15000);
  if (typeof outageTimer.unref === 'function') outageTimer.unref();
  const alertTimer = setInterval(publishKeepaliveAlert, 1000);
  if (typeof alertTimer.unref === 'function') alertTimer.unref();

  function loadBounds() {
    const saved = readSettings().bounds || {};
    const width = Math.max(MIN_WIDTH, Math.min(2400, Number(saved.width) || DEFAULT_WIDTH));
    const height = Math.max(MIN_HEIGHT, Math.min(1600, Number(saved.height) || DEFAULT_HEIGHT));
    const x = Number(saved.x);
    const y = Number(saved.y);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return { width, height };
    const visible = screen.getAllDisplays().some((display) => {
      const area = display.workArea;
      return x < area.x + area.width - 80
        && x + width > area.x + 80
        && y < area.y + area.height - 40
        && y + 48 > area.y;
    });
    return visible ? { width, height, x, y } : { width, height };
  }

  function saveBounds() {
    if (!win || win.isDestroyed()) return;
    writeSettings({ bounds: win.getBounds() });
  }

  function open() {
    if (win && !win.isDestroyed()) {
      presentWindow(win, { dock: true });
      return { ok: true };
    }
    win = new BrowserWindow({
      ...loadBounds(),
      minWidth: MIN_WIDTH,
      minHeight: MIN_HEIGHT,
      title: 'Keep-alive',
      show: false,
      fullscreenable: false,
      backgroundColor: '#f2f2f2',
      webPreferences: {
        preload: path.join(__dirname, 'keepalive-preload.js'),
        contextIsolation: true,
        nodeIntegration: false,
        devTools: Boolean(process.env.QIZI_DEVTOOLS_PORT),
      },
    });
    const created = win;
    created.setMenu(null);
    created.once('ready-to-show', () => presentWindow(created, { dock: true }));
    created.on('close', saveBounds);
    created.on('closed', () => {
      cancelPresent(created);
      if (win === created) win = null;
      // The socket stays up so a logout still reaches the ops agent while QiziShell
      // is only sitting in the menu bar.
      syncDockVisibility();
    });
    created.loadFile(path.join(__dirname, 'keepalive.html'));
    return { ok: true };
  }

  function fromKeepaliveWindow(event) {
    if (sideSenders.has(event.sender)) return true;
    return Boolean(win && !win.isDestroyed() && BrowserWindow.fromWebContents(event.sender) === win);
  }

  function dialogParent(event) {
    return BrowserWindow.fromWebContents(event.sender)
      || (typeof getMaintainingWindow === 'function' ? getMaintainingWindow() : null)
      || win;
  }

  async function boot() {
    const url = serverUrl();
    client.setBaseUrl(url);
    client.watch();
    const state = url ? await client.request('GET', '/api/state') : { ok: false, error: '还没填保活服务的地址' };
    if (state?.ok) considerRelay(state);
    return { ok: true, serverUrl: url, link: client.link, state };
  }

  app.whenReady().then(() => {
    const url = serverUrl();
    if (!url) return;
    client.setBaseUrl(url);
    client.watch();
  });

  ipcMain.handle('keepalive:open', (event) => {
    const fromMaintainer = typeof isMaintainingWindowSender === 'function' && isMaintainingWindowSender(event);
    if (fromMaintainer && typeof openBesideMaintainer === 'function') return openBesideMaintainer('keepalive');
    if (!isMainWindowSender(event) && !fromMaintainer) return forbiddenResult();
    return open();
  });

  ipcMain.handle('keepalive:save-guide', async (event, payload) => {
    if (!fromKeepaliveWindow(event)) return { ok: false, error: 'Forbidden' };
    const which = String(payload?.which || '');
    const fileName = GUIDE_FILES[which] || '';
    if (which !== 'program' && !fileName) return { ok: false, error: '没有这份文件' };
    if (!dialog) return { ok: false, error: '还没选择下载目录' };
    const parent = dialogParent(event);
    if (!parent) return { ok: false, error: '还没选择下载目录' };
    const picked = await dialog.showOpenDialog(parent, {
      title: '选择下载目录',
      buttonLabel: '下载到这里',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (picked.canceled || !picked.filePaths[0]) return { ok: false, canceled: true };
    const dir = picked.filePaths[0];
    try {
      if (which === 'program') {
        const dest = await saveServerProgram(dir, app);
        return { ok: true, path: dest, dir };
      }
      const source = notePath(fileName);
      if (!source) return { ok: false, error: `安装包里没有${fileName}` };
      const dest = path.join(dir, fileName);
      fs.copyFileSync(source, dest);
      return { ok: true, path: dest, dir };
    } catch (err) {
      return { ok: false, error: err.message || '没保存成功' };
    }
  });

  ipcMain.handle('keepalive:boot', (event) => {
    if (!fromKeepaliveWindow(event)) return { ok: false, error: 'Forbidden' };
    return boot();
  });

  ipcMain.handle('keepalive:set-server', (event, payload) => {
    if (!fromKeepaliveWindow(event)) return { ok: false, error: 'Forbidden' };
    let url;
    try {
      url = normalizeServerUrl(payload?.url);
    } catch (err) {
      return { ok: false, error: err.message };
    }
    writeSettings({ serverUrl: url });
    return boot();
  });

  ipcMain.handle('keepalive:op', (event, payload) => {
    if (!fromKeepaliveWindow(event)) return { ok: false, error: 'Forbidden' };
    const build = OPERATIONS[String(payload?.op || '')];
    if (!build) return { ok: false, error: '不支持的操作' };
    const platformId = String(payload?.platformId || '');
    if (platformId && !/^[A-Za-z0-9_-]{1,40}$/.test(platformId)) return { ok: false, error: '平台 ID 无效' };
    const [method, pathname, body] = build(platformId, payload?.payload);
    return client.request(method, pathname, body);
  });

  return {
    open,
    attach,
    isVisible: () => Boolean(win && !win.isDestroyed() && win.isVisible()),
  };
}

module.exports = {
  createKeepaliveFeature,
  platformKeepaliveLost,
  keepaliveLinkDown,
  serviceOutageAction,
  logoutReminderAction,
  SERVICE_DOWN_GRACE_MS,
  SERVICE_DOWN_REPEAT_MS,
  SERVICE_DOWN_RETRY_MS,
};
