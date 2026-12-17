#!/usr/bin/env node
// Phone chat. This process runs on the server (zhuowang@100.114.5.17, ~/qizi-phone),
// not on the Mac that edits this repo. Phone opens http://100.114.5.17:8787.

const fs = require('node:fs');
const http = require('node:http');
const https = require('node:https');
const os = require('node:os');
const path = require('node:path');
const { WebSocketServer } = require('ws');
const { GatewayWsClient } = require('../gateway-ws');
const { rejectUnauthorizedForUrl } = require('../tls-policy');
const { formatClock } = require('../message-time');
const { createChannelSync, agentIdFromSessionKey } = require('./lib/channel-sync');
const {
  createArchiveStore,
  normalizeGatewayMessages,
  visibleMessageText,
  looksLikeToolDump,
  messageRole,
  isToolMessage,
} = require('./lib/archive-store');
const { createMediaHandler } = require('./lib/media-handler');
const { createPushService } = require('./lib/push-service');
const { isArchiveHistoryPage, resolvePhoneStatic } = require('./lib/static-files');

const PORT = Number(process.env.PHONE_PORT) || 8787;
const ROOT = __dirname;
const CATALOG_FRESH_MS = 60 * 1000;
const RUNNING_STALE_MS = 10 * 60 * 1000;

function settingsCandidates() {
  const home = os.homedir();
  return [
    process.env.QIZI_SETTINGS,
    path.join(home, 'Library/Application Support/QiziShell/settings.json'),
    path.join(home, 'Library/Application Support/qizi-shell/settings.json'),
  ].filter(Boolean);
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function loadGatewayConfig() {
  if (process.env.OPENCLAW_GATEWAY_URL) {
    return {
      wsUrl: process.env.OPENCLAW_GATEWAY_URL.trim().replace(/\/$/, ''),
      token: process.env.OPENCLAW_GATEWAY_TOKEN,
      settingsFile: null,
    };
  }
  for (const file of settingsCandidates()) {
    const parsed = readJson(file);
    const wsUrl = typeof parsed?.wsUrl === 'string' ? parsed.wsUrl.trim().replace(/\/$/, '') : '';
    if (!wsUrl) continue;
    return {
      wsUrl,
      token: parsed.tokenless === true ? undefined : parsed.token,
      settingsFile: file,
    };
  }
  return { wsUrl: '', token: undefined, settingsFile: null };
}

function commandOf(args) {
  if (typeof args === 'string') return args.trim();
  if (!args || typeof args !== 'object') return '';
  const cmd = args.command || args.cmd || args.script || args.input;
  if (typeof cmd === 'string' && cmd.trim()) return cmd.trim();
  const hint = args.path || args.file_path || args.filePath || args.url || args.query || args.pattern;
  if (typeof hint === 'string' && hint.trim()) return hint.trim();
  try {
    const raw = JSON.stringify(args);
    return raw.length > 120 ? `${raw.slice(0, 117)}…` : raw;
  } catch {
    return '';
  }
}

function toolNotice(payload) {
  const data = payload?.data && typeof payload.data === 'object' ? payload.data : {};
  let command = commandOf(data.args);
  if (command.length > 240) command = `${command.slice(0, 237)}…`;
  return {
    sessionKey: payload.sessionKey || '',
    runId: payload.runId || '',
    toolCallId: typeof data.toolCallId === 'string' ? data.toolCallId : '',
    name: typeof data.name === 'string' ? data.name : 'tool',
    phase: typeof data.phase === 'string' ? data.phase : '',
    command,
    isError: data.isError === true,
  };
}

function toClientMessage(row) {
  const media = Array.isArray(row.media) ? row.media : [];
  return {
    id: row.id,
    who: row.who,
    text: row.text || '',
    time: row.ts ? formatClock(row.ts) : '',
    ts: row.ts || 0,
    images: media.filter((item) => item.kind === 'image' && item.url).map((item) => item.url),
    files: media.filter((item) => item.kind !== 'image').map((item) => ({
      name: item.name || '文件',
      url: item.url || '',
      mimeType: item.mimeType || '',
    })),
    media,
  };
}

const config = loadGatewayConfig();
const channelSync = createChannelSync();
const archive = createArchiveStore();
const media = createMediaHandler();
const client = config.wsUrl
  ? new GatewayWsClient({
    url: config.wsUrl,
    token: config.token,
    clientDisplayName: 'QiziShell Phone',
    clientVersion: '0.3.17',
  })
  : null;

let mainKey = 'main';
let knownAgents = [];
let catalogCache = { at: 0, source: null };
const runningSessions = new Map();
const activeRuns = new Map();
const sockets = new Set();
const watchedSessions = new Set();

function pruneStaleRunning(now = Date.now()) {
  let pruned = false;
  for (const [sessionKey, at] of runningSessions) {
    if (now - at > RUNNING_STALE_MS) {
      runningSessions.delete(sessionKey);
      activeRuns.delete(sessionKey);
      pruned = true;
    }
  }
  return pruned;
}

function runningSessionKeys() {
  pruneStaleRunning();
  return [...runningSessions.keys()];
}

function markSessionRunning(sessionKey, runId) {
  if (!sessionKey) return;
  runningSessions.set(sessionKey, Date.now());
  if (runId) activeRuns.set(sessionKey, runId);
}

function clearSessionRunning(sessionKey) {
  if (!sessionKey) return;
  runningSessions.delete(sessionKey);
  activeRuns.delete(sessionKey);
}

function clearAllRunning() {
  if (runningSessions.size === 0 && activeRuns.size === 0) return;
  runningSessions.clear();
  activeRuns.clear();
  broadcast({ type: 'running', sessionKeys: [] });
}

function broadcast(payload) {
  const raw = JSON.stringify(payload);
  for (const socket of sockets) {
    if (socket.readyState !== 1) continue;
    try { socket.send(raw); }
    catch { sockets.delete(socket); }
  }
}

const push = createPushService({
  dir: path.join(__dirname, '..'),
  titleFor(sessionKey) {
    const agent = knownAgents.find((item) => item.sessionKey === sessionKey);
    if (agent?.name) return agent.name;
    return agentIdFromSessionKey(sessionKey) || 'QiziShell';
  },
});

function agentView(agent, sessionKey, latest) {
  const identity = agent?.identity || {};
  const name = identity.name || agent?.name || agent?.id || '';
  const avatar = identity.avatarUrl || identity.avatar || '';
  return {
    id: agent.id,
    name,
    emoji: identity.emoji || agent?.emoji || '',
    avatar: typeof avatar === 'string' ? avatar : '',
    sessionKey,
    lastText: latest?.text || '',
    lastTs: latest?.ts || 0,
    running: runningSessions.has(sessionKey),
  };
}

async function loadGatewayCatalog(force) {
  if (!client) return catalogCache.source;
  const fresh = catalogCache.source && Date.now() - catalogCache.at < CATALOG_FRESH_MS;
  if (fresh && !force) return catalogCache.source;
  try {
    await client.waitForConnect();
    const [status, cfg, listed] = await Promise.all([
      client.request('channels.status', { probe: false }),
      client.request('config.get', {}),
      client.request('sessions.list', {
        limit: 500,
        includeGlobal: true,
        includeUnknown: true,
      }).catch(() => ({ sessions: [] })),
    ]);
    const body = cfg?.config || {};
    catalogCache = {
      at: Date.now(),
      source: {
        dmScope: body.session?.dmScope,
        bindings: Array.isArray(body.bindings) ? body.bindings : [],
        channelStatus: status || {},
        sessions: Array.isArray(listed?.sessions) ? listed.sessions : [],
        defaultAgentId: 'main',
        mainKey,
      },
    };
  } catch (err) {
    console.warn('[phone] channel catalog failed:', err.message);
  }
  return catalogCache.source;
}

async function sessionKeyFor(agentId) {
  const catalog = await loadGatewayCatalog(false);
  if (catalog) catalog.mainKey = mainKey;
  return channelSync.resolveForAgent(agentId || 'main', {
    mainKey,
    gatewayCatalog: catalog,
  });
}

async function watchSession(sessionKey) {
  if (!client || !sessionKey || watchedSessions.has(sessionKey)) return;
  watchedSessions.add(sessionKey);
  try {
    await client.request('sessions.messages.subscribe', { key: sessionKey });
  } catch (err) {
    watchedSessions.delete(sessionKey);
    console.warn('[phone] subscribe failed:', err.message);
  }
}

async function materializeRows(rows) {
  const ready = [];
  for (const row of rows) {
    ready.push({
      ...row,
      media: await media.materializePlaceholders(row.media),
    });
  }
  return ready;
}

async function archiveRows(sessionKey, agentId, rows) {
  if (!rows.length) return;
  const ready = await materializeRows(rows);
  archive.upsertMessages(sessionKey, agentId || agentIdFromSessionKey(sessionKey) || 'main', ready);
}

async function archiveChatPayload(payload, fallbackText) {
  const sessionKey = String(payload?.sessionKey || '').trim();
  if (!sessionKey) return;
  let rows = payload?.message ? normalizeGatewayMessages([payload.message], { source: 'live' }) : [];
  if (!rows.length) {
    const text = String(fallbackText || '').trim();
    const role = messageRole(payload?.message);
    if (!text || role === 'user' || role === 'me' || isToolMessage(payload?.message) || looksLikeToolDump(text)) return;
    rows = [{
      who: 'them',
      role: 'assistant',
      runId: payload.runId == null ? '' : String(payload.runId),
      text,
      media: [],
      ts: Date.now(),
      source: 'live',
    }];
  }
  await archiveRows(sessionKey, agentIdFromSessionKey(sessionKey), rows);
}

async function listAgents() {
  const result = await client.request('agents.list', {});
  mainKey = result?.mainKey || 'main';
  const catalog = await loadGatewayCatalog(false);
  if (catalog) {
    catalog.mainKey = mainKey;
    catalog.defaultAgentId = result?.defaultId || catalog.defaultAgentId || 'main';
  }
  const agents = [];
  for (const agent of Array.isArray(result?.agents) ? result.agents : []) {
    const sessionKey = channelSync.resolveForAgent(agent.id, { mainKey, gatewayCatalog: catalog });
    agents.push({ agent, sessionKey });
    watchSession(sessionKey);
  }
  pruneStaleRunning();
  const latest = archive.getLatestBySession(agents.map((item) => item.sessionKey));
  return {
    agents: agents.map((item) => agentView(item.agent, item.sessionKey, latest[item.sessionKey])),
    agentId: result?.defaultId || agents[0]?.agent?.id || 'main',
  };
}

async function watchAllAgents() {
  if (!client) return;
  try {
    const listed = await listAgents();
    knownAgents = listed.agents || [];
  } catch (err) {
    console.warn('[phone] watch agents failed:', err.message);
  }
}

if (client) {
  client.on('close', () => {
    clearAllRunning();
  });
  client.on('connected', () => {
    clearAllRunning();
    const keys = [...watchedSessions];
    watchedSessions.clear();
    client.request('sessions.subscribe', { limit: 60, ownerFirst: true }).catch((err) => {
      console.warn('[phone] sessions.subscribe failed:', err.message);
    }).finally(() => {
      for (const key of keys) watchSession(key);
      watchAllAgents();
    });
  });
  client.on('event', (frame) => {
    if (frame.event === 'chat') {
      const payload = frame.payload || {};
      const snapshot = visibleMessageText(payload.message);
      const text = snapshot || (typeof payload.deltaText === 'string' ? payload.deltaText : '');
      const state = payload.state || '';
      const role = messageRole(payload.message);
      const sessionKey = payload.sessionKey || '';
      const runId = payload.runId == null ? '' : String(payload.runId);
      if (sessionKey && role !== 'user' && state && state !== 'final' && state !== 'error' && state !== 'aborted') {
        markSessionRunning(sessionKey, runId);
      }
      if (state === 'final' || state === 'error' || state === 'aborted') {
        clearSessionRunning(sessionKey);
      }
      if ((state === 'final' || state === 'error') && role !== 'user' && role !== 'tool' && text && !looksLikeToolDump(text)) {
        push.notifyPush({
          sessionKey,
          agentId: agentIdFromSessionKey(sessionKey),
          runId,
          text,
        });
      }
      broadcast({
        type: 'chat',
        sessionKey,
        agentId: agentIdFromSessionKey(sessionKey),
        runId,
        role,
        state,
        text,
        snapshot: Boolean(snapshot),
      });
      if (state === 'final' || state === 'error') {
        archiveChatPayload(payload, text).catch((err) => {
          console.warn('[phone] archive chat failed:', err.message);
        });
      }
      return;
    }
    if (frame.event !== 'agent' && frame.event !== 'session.tool') return;
    const payload = frame.payload || {};
    if (payload.stream === 'tool') {
      const notice = toolNotice(payload);
      if (notice.sessionKey && notice.phase !== 'result') markSessionRunning(notice.sessionKey, notice.runId);
      if (notice.sessionKey && notice.phase === 'result') runningSessions.delete(notice.sessionKey);
      broadcast({ type: 'tool', ...notice });
      return;
    }
    if (payload.stream === 'lifecycle') {
      const phase = payload.data?.phase;
      if (phase !== 'end' && phase !== 'error' && phase !== 'aborted') return;
      clearSessionRunning(payload.sessionKey);
      broadcast({
        type: 'lifecycle',
        sessionKey: payload.sessionKey || '',
        agentId: agentIdFromSessionKey(payload.sessionKey || ''),
        runId: payload.runId || '',
        phase,
      });
    }
  });
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 32 * 1024 * 1024) {
        reject(new Error('附件太大'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8'))); }
      catch (err) { reject(err); }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, body) {
  const raw = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(raw),
    'Cache-Control': 'no-store',
  });
  res.end(raw);
}

function sendBinary(res, file) {
  res.writeHead(200, {
    'Content-Type': file.mimeType || 'application/octet-stream',
    'Content-Length': file.size,
    'Content-Disposition': file.contentDisposition,
    'Cache-Control': file.cacheControl,
  });
  file.stream().pipe(res);
}

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.mp3': 'audio/mpeg',
  '.webmanifest': 'application/manifest+json',
};

const VENDOR = {
  'marked.min.js': path.join(__dirname, '..', 'marked.min.js'),
  'dompurify.min.js': path.join(__dirname, '..', 'dompurify.min.js'),
};

async function requireGateway() {
  if (!client) throw new Error('这台电脑还没配好 OpenClaw 网关地址');
  await client.waitForConnect();
}

async function storedAttachment(item, index) {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(item?.dataUrl || '');
  if (!match) return null;
  const mimeType = (item.mimeType || match[1] || 'application/octet-stream').toLowerCase();
  const kind = item.kind === 'image' || mimeType.startsWith('image/') ? 'image' : 'file';
  const saved = await media.saveMedia({
    buffer: Buffer.from(match[2].replace(/\s+/g, ''), 'base64'),
    mimeType,
    fileName: item.name || `${kind}-${index + 1}`,
    kind,
  });
  return {
    media: {
      id: saved.id,
      kind: saved.kind,
      name: saved.name,
      mimeType: saved.mimeType,
      size: saved.size,
      url: saved.url,
    },
    gateway: {
      type: saved.kind === 'image' ? 'image' : 'file',
      mimeType: saved.mimeType,
      fileName: saved.name,
      content: saved.contentBase64,
    },
  };
}

function gatewayHttpBase() {
  return String(config.wsUrl || '')
    .replace(/^wss:\/\//i, 'https://')
    .replace(/^ws:\/\//i, 'http://')
    .replace(/\/+$/, '');
}

function sanitizeGatewayDisposition(mimeType, nameParam, source) {
  const mime = String(mimeType || '').toLowerCase();
  const isImage = mime.startsWith('image/');
  const rawName = path.basename(String(nameParam || source || (isImage ? 'image' : 'file')))
    .replace(/[\r\n"]/g, '')
    .trim() || (isImage ? 'image' : 'file');
  const ascii = rawName.replace(/[^\x20-\x7e]/g, '_') || (isImage ? 'image' : 'file');
  const encoded = encodeURIComponent(rawName);
  const type = isImage ? 'inline' : 'attachment';
  return `${type}; filename="${ascii}"; filename*=UTF-8''${encoded}`;
}

function proxyGatewayMedia(res, url) {
  const source = String(url.searchParams.get('source') || '').trim();
  if (!source.startsWith('media://')) {
    sendJson(res, 400, { ok: false, error: '媒体来源无效' });
    return;
  }
  const base = gatewayHttpBase();
  if (!base) {
    sendJson(res, 503, { ok: false, error: '网关未配置' });
    return;
  }
  const targetUrl = `${base}/__openclaw__/assistant-media?${new URLSearchParams({ source }).toString()}`;
  let parsed;
  try {
    parsed = new URL(targetUrl);
  } catch {
    sendJson(res, 400, { ok: false, error: '网关地址无效' });
    return;
  }
  const mod = parsed.protocol === 'https:' ? https : http;
  const headers = config.token ? { Authorization: `Bearer ${config.token}` } : {};
  const upstream = mod.request(
    {
      protocol: parsed.protocol,
      hostname: parsed.hostname,
      port: parsed.port || (parsed.protocol === 'https:' ? 443 : 80),
      path: `${parsed.pathname}${parsed.search}`,
      method: 'GET',
      headers,
      timeout: 20_000,
      ...(parsed.protocol === 'https:' ? { rejectUnauthorized: rejectUnauthorizedForUrl(targetUrl) } : {}),
    },
    (up) => {
      if (up.statusCode < 200 || up.statusCode >= 300) {
        up.resume();
        const status = up.statusCode === 404 ? 404 : 502;
        sendJson(res, status, { ok: false, error: '读取网关媒体失败' });
        return;
      }
      const contentType = String(up.headers['content-type'] || 'application/octet-stream');
      const headersOut = {
        'Content-Type': contentType,
        'Cache-Control': 'private, max-age=86400',
        'Content-Disposition': sanitizeGatewayDisposition(contentType, url.searchParams.get('name'), source),
      };
      if (up.headers['content-length']) {
        headersOut['Content-Length'] = up.headers['content-length'];
      }
      res.writeHead(200, headersOut);
      up.pipe(res);
    },
  );
  upstream.on('timeout', () => {
    upstream.destroy();
    if (!res.headersSent) sendJson(res, 504, { ok: false, error: '网关媒体超时' });
  });
  upstream.on('error', () => {
    if (!res.headersSent) sendJson(res, 502, { ok: false, error: '连不上网关媒体' });
  });
  upstream.end();
}

async function handleApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/health') {
    sendJson(res, 200, {
      ok: true,
      connected: client?.connected === true,
      agentCount: knownAgents.length,
    });
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/push/key') {
    if (!push.ready) {
      sendJson(res, 500, { ok: false, error: '推送还没准备好' });
      return;
    }
    sendJson(res, 200, { ok: true, publicKey: push.publicKey });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/push/subscribe') {
    const body = await readBody(req);
    const sub = push.subscriptionOf(body);
    if (!sub) {
      sendJson(res, 400, { ok: false, error: '订阅无效' });
      return;
    }
    push.rememberSubscription(sub);
    sendJson(res, 200, { ok: true });
    void push.sendPush({ title: 'QiziShell', body: '提醒已开启', tag: 'push-on', agentId: '' }, sub);
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/media/gateway') {
    proxyGatewayMedia(res, url);
    return;
  }
  const mediaId = url.pathname.startsWith('/api/media/')
    ? decodeURIComponent(url.pathname.slice('/api/media/'.length))
    : '';
  if (req.method === 'GET' && mediaId) {
    try {
      sendBinary(res, media.getMedia(mediaId));
    } catch (err) {
      const status = err.code === 'NOT_FOUND' ? 404 : 400;
      sendJson(res, status, { ok: false, error: err.message || '找不到这个文件' });
    }
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/agents') {
    try {
      await requireGateway();
      const listed = await listAgents();
      knownAgents = listed.agents || [];
      sendJson(res, 200, { ok: true, agents: knownAgents, agentId: listed.agentId || 'main' });
    } catch (err) {
      sendJson(res, 200, {
        ok: false,
        agents: [],
        error: err.message || '网关没连上',
      });
    }
    return;
  }
  if (req.method === 'GET' && url.pathname === '/api/history') {
    const agentId = url.searchParams.get('agent') || 'main';
    const paging = isArchiveHistoryPage(url.searchParams);
    const sessionKey = paging
      ? channelSync.resolveForAgent(agentId, { mainKey, gatewayCatalog: catalogCache.source })
      : await sessionKeyFor(agentId);
    if (!paging && client) {
      try {
        await client.waitForConnect();
        await watchSession(sessionKey);
        const result = await client.request('chat.history', { sessionKey, limit: 200 });
        const rows = normalizeGatewayMessages(result?.messages);
        await archiveRows(sessionKey, agentId, rows);
      } catch (err) {
        const cached = archive.listPage(sessionKey, { limit: 1 });
        if (!cached.messages.length) throw err;
        console.warn('[phone] history fetch failed:', err.message);
      }
    }
    const page = archive.listPage(sessionKey, {
      beforeTs: url.searchParams.get('before'),
      limit: url.searchParams.get('limit'),
    });
    if (!client && page.messages.length === 0) {
      sendJson(res, 500, { ok: false, error: '这台电脑还没配好 OpenClaw 网关地址' });
      return;
    }
    sendJson(res, 200, {
      ok: true,
      sessionKey,
      messages: page.messages.map(toClientMessage),
      hasMore: page.hasMore,
      nextBeforeTs: page.nextBeforeTs,
    });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/send') {
    const body = await readBody(req);
    const text = String(body.text || '').trim();
    const rawAttachments = Array.isArray(body.attachments) ? body.attachments : [];
    if (!text && rawAttachments.length === 0) {
      sendJson(res, 400, { ok: false, error: '没有要发的内容' });
      return;
    }
    const stored = [];
    try {
      for (const [index, item] of rawAttachments.entries()) {
        const attachment = await storedAttachment(item, index);
        if (attachment) stored.push(attachment);
      }
    } catch (err) {
      const status = err.code === 'TOO_LARGE' ? 400 : 500;
      sendJson(res, status, { ok: false, error: err.message || '附件处理失败' });
      return;
    }
    if (!text && stored.length === 0) {
      sendJson(res, 400, { ok: false, error: '没有要发的内容' });
      return;
    }
    await requireGateway();
    const agentId = body.agentId || 'main';
    const sessionKey = await sessionKeyFor(agentId);
    await watchSession(sessionKey);
    const ts = Date.now();
    archive.upsertMessages(sessionKey, agentId, [{
      who: 'me',
      role: 'user',
      text,
      media: stored.map((item) => item.media),
      ts,
      source: 'live',
    }]);
    await client.request('chat.send', {
      sessionKey,
      message: text,
      idempotencyKey: `qizi-phone-${ts}-${Math.random().toString(36).slice(2, 8)}`,
      attachments: stored.length ? stored.map((item) => item.gateway) : undefined,
      ...channelSync.sendFieldsForSession(sessionKey),
    });
    sendJson(res, 200, { ok: true });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/abort') {
    const body = await readBody(req);
    await requireGateway();
    const agentId = body.agentId || 'main';
    const sessionKey = await sessionKeyFor(agentId);
    const runId = activeRuns.get(sessionKey) || '';
    await client.request('chat.abort', runId ? { sessionKey, runId } : { sessionKey });
    clearSessionRunning(sessionKey);
    broadcast({
      type: 'chat',
      sessionKey,
      agentId,
      runId,
      role: '',
      state: 'aborted',
      text: '',
      snapshot: false,
    });
    sendJson(res, 200, { ok: true });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/sync/channels') {
    const body = await readBody(req);
    let saved;
    try {
      saved = channelSync.updateFromMac(body?.byAgent);
    } catch (err) {
      sendJson(res, 400, { ok: false, error: err.message || '通道无效' });
      return;
    }
    for (const agent of knownAgents) {
      const sessionKey = channelSync.resolveForAgent(agent.id, {
        mainKey,
        gatewayCatalog: catalogCache.source,
      });
      agent.sessionKey = sessionKey;
      watchSession(sessionKey);
    }
    sendJson(res, 200, { ok: true, agents: Object.keys(saved) });
    return;
  }
  sendJson(res, 404, { ok: false, error: '没有这个接口' });
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch((err) => {
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: err.message || '出错了' });
    });
    return;
  }
  const filePath = resolvePhoneStatic(ROOT, VENDOR, url.pathname);
  if (!filePath || !fs.existsSync(filePath)) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  res.writeHead(200, {
    'Content-Type': TYPES[path.extname(filePath)] || 'application/octet-stream',
    'Cache-Control': 'no-store',
  });
  fs.createReadStream(filePath).pipe(res);
});

const socketsServer = new WebSocketServer({ server, path: '/live' });
socketsServer.on('connection', (socket) => {
  sockets.add(socket);
  socket._socket?.setKeepAlive?.(true, 15_000);
  socket.on('close', () => sockets.delete(socket));
  socket.on('error', () => sockets.delete(socket));
  try {
    socket.send(JSON.stringify({ type: 'running', sessionKeys: runningSessionKeys() }));
  } catch {
    sockets.delete(socket);
  }
});
setInterval(() => {
  if (pruneStaleRunning()) broadcast({ type: 'running', sessionKeys: [...runningSessions.keys()] });
  broadcast({ type: 'ping' });
}, 15_000).unref?.();

if (require.main === module) {
  if (client) client.start();
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`QiziShell phone  http://127.0.0.1:${PORT}`);
    if (!config.wsUrl) console.log('还没找到网关地址。桌面版设置里填好后，重新运行这一条。');
  });
}

module.exports = {
  server,
  archive,
  channelSync,
  media,
};
