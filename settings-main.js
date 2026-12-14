const fs = require('fs');
const path = require('path');
const { normalizeOpsAgentId, normalizeOpsChannel } = require('./ops-route');
const {
  DEFAULT_STT_CLOUD_URL,
  DEFAULT_STT_CLOUD_MODEL,
  normalizeSttProvider,
  normalizeSttCloudUrl,
  normalizeSttCloudModel,
} = require('./stt-manager');

function createSettingsFeature({
  app,
  GatewayWsClient,
  formatTestConnectionError,
}) {
  function normalizeDebugMode(input) {
    const mode = String(input || '').trim().toLowerCase();
    if (mode === 'stream' || mode === 'session' || mode === 'all') return mode;
    return '';
  }
  function getEnvDebugMode() {
    const mode = normalizeDebugMode(process.env.QIZI_DEBUG);
    if (mode) return mode;
    if (process.env.QIZI_DEBUG_STREAM === '1') return 'stream';
    return '';
  }
  const ENV_DEBUG_MODE = getEnvDebugMode();
  let runtimeDebugMode = '';

  function getRuntimeDebugMode() {
    return runtimeDebugMode || '';
  }

  let openClawConfigCache = null;
  const SETTINGS_PATH = path.join(app.getPath('userData'), 'settings.json');
  const MESSAGE_SOUND_IDS = ['日历铃声.mp3', '明亮音调.mp3', '水滴音.mp3'];

  function normalizeMessageSoundId(value) {
    const id = String(value || '').trim();
    return MESSAGE_SOUND_IDS.includes(id) ? id : MESSAGE_SOUND_IDS[0];
  }

  function normalizeSendShortcut(value) {
    const raw = String(value || '').trim();
    if (!raw) return 'Enter';
    const parts = raw.split('+').map((part) => part.trim()).filter(Boolean);
    if (!parts.length) return 'Enter';
    const keyRaw = parts[parts.length - 1];
    let key = '';
    if (keyRaw.toLowerCase() === 'enter') key = 'Enter';
    else if (/^[a-z]$/i.test(keyRaw)) key = keyRaw.toUpperCase();
    else if (/^[0-9]$/.test(keyRaw)) key = keyRaw;
    else if (/^f([1-9]|1[0-2])$/i.test(keyRaw)) key = keyRaw.toUpperCase();
    if (!key) return 'Enter';
    const modMap = {
      ctrl: 'Ctrl',
      control: 'Ctrl',
      alt: 'Alt',
      option: 'Alt',
      shift: 'Shift',
      meta: 'Meta',
      cmd: 'Meta',
      command: 'Meta',
    };
    const mods = [];
    for (const part of parts.slice(0, -1)) {
      const mapped = modMap[part.toLowerCase()];
      if (!mapped || mods.includes(mapped)) return 'Enter';
      mods.push(mapped);
    }
    if (key !== 'Enter' && !mods.some((mod) => mod === 'Ctrl' || mod === 'Alt' || mod === 'Meta')) {
      return 'Enter';
    }
    const order = ['Meta', 'Ctrl', 'Alt', 'Shift'];
    return [...order.filter((mod) => mods.includes(mod)), key].join('+');
  }

  function normalizeAutoHandoffThreshold(value) {
    const num = Math.round(Number(value));
    if (!Number.isFinite(num)) return 85;
    return Math.max(50, Math.min(95, num));
  }

  function loadShellSettings() {
    try {
      const parsed = JSON.parse(fs.readFileSync(SETTINGS_PATH, 'utf8'));
      return {
        wsUrl: typeof parsed.wsUrl === 'string' ? parsed.wsUrl.trim() : undefined,
        token: typeof parsed.token === 'string' ? parsed.token.trim() : undefined,
        launchAtLogin: parsed.launchAtLogin === true,
        showMainOnLaunch: parsed.showMainOnLaunch !== false,
        messageSoundEnabled: parsed.messageSoundEnabled === true,
        messageSoundId: normalizeMessageSoundId(parsed.messageSoundId),
        conciseMessages: parsed.conciseMessages !== false,
        autoHandoffEnabled: parsed.autoHandoffEnabled !== false,
        autoHandoffThreshold: normalizeAutoHandoffThreshold(parsed.autoHandoffThreshold),
        sendShortcut: normalizeSendShortcut(parsed.sendShortcut),
        tokenless: parsed.tokenless === true,
        debugMode: normalizeDebugMode(parsed.debugMode),
        sttProvider: normalizeSttProvider(parsed.sttProvider),
        sttCloudUrl: normalizeSttCloudUrl(parsed.sttCloudUrl) || DEFAULT_STT_CLOUD_URL,
        sttCloudModel: normalizeSttCloudModel(parsed.sttCloudModel) || DEFAULT_STT_CLOUD_MODEL,
        sttCloudKey: typeof parsed.sttCloudKey === 'string' ? parsed.sttCloudKey.trim() : undefined,
        opsAgentId: normalizeOpsAgentId(parsed.opsAgentId),
        opsChannel: normalizeOpsChannel(parsed.opsChannel),
      };
    } catch {
      return {};
    }
  }

  function saveShellSettings(next) {
    const current = loadShellSettings();
    const hasDebugMode = Object.prototype.hasOwnProperty.call(next || {}, 'debugMode');
    const nextDebugMode = hasDebugMode ? next.debugMode : current.debugMode;
    const merged = {
      wsUrl: typeof next.wsUrl === 'string' ? next.wsUrl.trim().replace(/\/$/, '') : current.wsUrl,
      token: typeof next.token === 'string' && next.token.trim()
        ? next.token.trim()
        : current.token,
      launchAtLogin: next.launchAtLogin == null ? current.launchAtLogin === true : next.launchAtLogin === true,
      showMainOnLaunch: next.showMainOnLaunch == null ? current.showMainOnLaunch !== false : next.showMainOnLaunch !== false,
      messageSoundEnabled: next.messageSoundEnabled == null
        ? current.messageSoundEnabled === true
        : next.messageSoundEnabled === true,
      messageSoundId: next.messageSoundId == null
        ? normalizeMessageSoundId(current.messageSoundId)
        : normalizeMessageSoundId(next.messageSoundId),
      conciseMessages: next.conciseMessages == null
        ? current.conciseMessages !== false
        : next.conciseMessages !== false,
      autoHandoffEnabled: next.autoHandoffEnabled == null
        ? current.autoHandoffEnabled !== false
        : next.autoHandoffEnabled !== false,
      autoHandoffThreshold: next.autoHandoffThreshold == null
        ? normalizeAutoHandoffThreshold(current.autoHandoffThreshold)
        : normalizeAutoHandoffThreshold(next.autoHandoffThreshold),
      sendShortcut: next.sendShortcut == null
        ? normalizeSendShortcut(current.sendShortcut)
        : normalizeSendShortcut(next.sendShortcut),
      tokenless: next.tokenless == null ? current.tokenless === true : next.tokenless === true,
      debugMode: normalizeDebugMode(nextDebugMode),
      sttProvider: next.sttProvider == null
        ? normalizeSttProvider(current.sttProvider)
        : normalizeSttProvider(next.sttProvider),
      sttCloudUrl: next.sttCloudUrl == null
        ? (normalizeSttCloudUrl(current.sttCloudUrl) || DEFAULT_STT_CLOUD_URL)
        : (normalizeSttCloudUrl(next.sttCloudUrl) || normalizeSttCloudUrl(current.sttCloudUrl) || DEFAULT_STT_CLOUD_URL),
      sttCloudModel: next.sttCloudModel == null
        ? (normalizeSttCloudModel(current.sttCloudModel) || DEFAULT_STT_CLOUD_MODEL)
        : (normalizeSttCloudModel(next.sttCloudModel) || normalizeSttCloudModel(current.sttCloudModel) || DEFAULT_STT_CLOUD_MODEL),
      sttCloudKey: typeof next.sttCloudKey === 'string' && next.sttCloudKey.trim()
        ? next.sttCloudKey.trim()
        : current.sttCloudKey,
      opsAgentId: next.opsAgentId == null
        ? normalizeOpsAgentId(current.opsAgentId)
        : normalizeOpsAgentId(next.opsAgentId),
      opsChannel: Object.prototype.hasOwnProperty.call(next || {}, 'opsChannel')
        ? normalizeOpsChannel(next.opsChannel)
        : normalizeOpsChannel(current.opsChannel),
    };
    if (!merged.wsUrl) delete merged.wsUrl;
    if (!merged.token) delete merged.token;
    if (!merged.tokenless) delete merged.tokenless;
    if (!merged.debugMode) delete merged.debugMode;
    if (!merged.sttCloudKey) delete merged.sttCloudKey;
    if (merged.sttProvider !== 'cloud') delete merged.sttProvider;
    if (!merged.opsChannel) delete merged.opsChannel;
    if (merged.opsAgentId === 'main') delete merged.opsAgentId;
    fs.mkdirSync(path.dirname(SETTINGS_PATH), { recursive: true, mode: 0o700 });
    fs.writeFileSync(SETTINGS_PATH, JSON.stringify(merged, null, 2), { encoding: 'utf8', mode: 0o600 });
    if (process.platform === 'darwin') {
      app.setLoginItemSettings({
        openAtLogin: merged.launchAtLogin === true,
        openAsHidden: merged.showMainOnLaunch === false,
      });
    }
    openClawConfigCache = null;
    return merged;
  }

  function applyRuntimeDebugMode(mode, { persist = false } = {}) {
    const normalized = normalizeDebugMode(mode);
    if (ENV_DEBUG_MODE) {
      runtimeDebugMode = ENV_DEBUG_MODE;
      return { ok: true, mode: runtimeDebugMode, source: 'env' };
    }
    runtimeDebugMode = normalized;
    if (persist) {
      saveShellSettings({ debugMode: normalized });
    }
    return { ok: true, mode: runtimeDebugMode, source: 'settings' };
  }

  function initRuntimeDebugMode() {
    if (ENV_DEBUG_MODE) {
      runtimeDebugMode = ENV_DEBUG_MODE;
      return;
    }
    const shell = loadShellSettings();
    runtimeDebugMode = normalizeDebugMode(shell.debugMode);
  }

  function resolveGatewayConfigSource(shell = loadShellSettings()) {
    const tokenless = shell.tokenless === true;
    if (process.env.OPENCLAW_GATEWAY_URL || (!tokenless && process.env.OPENCLAW_GATEWAY_TOKEN)) {
      return 'environment';
    }
    if (shell.wsUrl || shell.token || tokenless) return 'shell';
    return 'unset';
  }

  function loadOpenClawConfig() {
    const shell = loadShellSettings();
    const tokenless = shell.tokenless === true;
    const cacheKey = `${shell.wsUrl || ''}\0${shell.token || ''}\0${tokenless ? '1' : '0'}`;
    if (openClawConfigCache && openClawConfigCache.__cacheKey === cacheKey) {
      return openClawConfigCache;
    }
    const wsUrl = (process.env.OPENCLAW_GATEWAY_URL || shell.wsUrl || '').trim().replace(/\/$/, '');
    const token = tokenless ? undefined : (process.env.OPENCLAW_GATEWAY_TOKEN || shell.token);
    openClawConfigCache = {
      token,
      wsUrl,
      tokenless,
      source: resolveGatewayConfigSource(shell),
      __cacheKey: cacheKey,
    };
    return openClawConfigCache;
  }

  function getSettingsSnapshot() {
    const shell = loadShellSettings();
    const effective = loadOpenClawConfig();
    return {
      wsUrl: shell.wsUrl || '',
      tokenSet: Boolean(shell.token || process.env.OPENCLAW_GATEWAY_TOKEN),
      tokenless: shell.tokenless === true,
      source: effective.source,
      shellSettingsPath: SETTINGS_PATH,
      launchAtLogin: shell.launchAtLogin === true,
      showMainOnLaunch: shell.showMainOnLaunch !== false,
      messageSoundEnabled: shell.messageSoundEnabled === true,
      messageSoundId: normalizeMessageSoundId(shell.messageSoundId),
      conciseMessages: shell.conciseMessages !== false,
      autoHandoffEnabled: shell.autoHandoffEnabled !== false,
      autoHandoffThreshold: normalizeAutoHandoffThreshold(shell.autoHandoffThreshold),
      sendShortcut: normalizeSendShortcut(shell.sendShortcut),
      sttProvider: normalizeSttProvider(shell.sttProvider),
      sttCloudUrl: shell.sttCloudUrl || DEFAULT_STT_CLOUD_URL,
      sttCloudModel: shell.sttCloudModel || DEFAULT_STT_CLOUD_MODEL,
      sttCloudKeySet: Boolean(shell.sttCloudKey),
      opsAgentId: normalizeOpsAgentId(shell.opsAgentId),
      opsChannelId: shell.opsChannel?.id || 'mac',
      debugMode: getRuntimeDebugMode(),
      debugModeSource: ENV_DEBUG_MODE ? 'env' : 'settings',
      envOverrides: Boolean(
        process.env.OPENCLAW_GATEWAY_URL
        || (!shell.tokenless && process.env.OPENCLAW_GATEWAY_TOKEN),
      ),
    };
  }

  async function testGatewaySettings({ wsUrl, token, tokenless }) {
    const url = (wsUrl || '').trim().replace(/\/$/, '');
    if (!url) {
      return { ok: false, error: 'Gateway地址错误' };
    }
    const skipToken = tokenless === true;
    const shell = loadShellSettings();
    const authToken = skipToken
      ? ''
      : (token || process.env.OPENCLAW_GATEWAY_TOKEN || shell.token);
    if (!skipToken && !authToken) {
      return { ok: false, error: 'Gateway可访问，但Token错误' };
    }
    const client = new GatewayWsClient({
      url,
      token: skipToken ? undefined : authToken,
      clientVersion: '0.1.0',
    });
    try {
      client.start();
      await client.waitForConnect();
      client.stop();
      return { ok: true, wsUrl: url };
    } catch (err) {
      client.stop();
      return { ok: false, error: formatTestConnectionError(err) };
    }
  }

  return {
    normalizeDebugMode,
    getRuntimeDebugMode,
    ENV_DEBUG_MODE,
    normalizeMessageSoundId,
    normalizeSendShortcut,
    normalizeAutoHandoffThreshold,
    loadShellSettings,
    saveShellSettings,
    applyRuntimeDebugMode,
    initRuntimeDebugMode,
    resolveGatewayConfigSource,
    loadOpenClawConfig,
    getSettingsSnapshot,
    testGatewaySettings,
  };
}

module.exports = { createSettingsFeature };
