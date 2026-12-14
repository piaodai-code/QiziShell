#!/usr/bin/env node
// Phone chat. This process runs on the server (zhuowang@100.114.5.17, ~/qizi-phone),
// not on the Mac that edits this repo. Phone opens http://100.114.5.17:8787.

const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { WebSocketServer } = require('ws');
const { GatewayWsClient } = require('../gateway-ws');
const { createPrivateChannelStore } = require('../private-channel');

const PORT = Number(process.env.PHONE_PORT) || 8787;
const ROOT = __dirname;
const MAX_ATTACHMENT_BYTES = 20 * 1024 * 1024;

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

function userDataDir(settingsFile) {
  if (settingsFile) return path.dirname(settingsFile);
  return path.join(os.homedir(), 'Library/Application Support/QiziShell');
}

function visibleTextBlock(block) {
  if (!block || block.type !== 'text' || typeof block.text !== 'string') return '';
  const phase = String(block.textSignature?.phase ?? block.phase ?? '').toLowerCase();
  if (phase === 'commentary' || phase === 'thinking' || phase === 'reasoning') return '';
  return block.text;
}

function roleOf(message) {
  if (!message || typeof message !== 'object') return '';
  return String(message.role || '').toLowerCase();
}

function textOf(message) {
  if (!message) return '';
  if (typeof message === 'string') return message;
  if (typeof message.content === 'string') return message.content;
  if (!Array.isArray(message.content)) return '';
  return message.content.map((block) => (
    typeof block === 'string' ? block : visibleTextBlock(block)
  )).filter(Boolean).join('\n').trim();
}

function looksLikeToolDump(text) {
  const raw = String(text || '').trim();
  if (!raw || raw.length < 40) return false;
  if (raw.includes('<<<EXTERNAL_UNTRUSTED_CONTENT')) return true;
  if (!raw.startsWith('{')) return false;
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return false;
    const source = parsed.externalContent?.source;
    if (source === 'web_search' || source === 'web_fetch') return true;
    if ('query' in parsed && Array.isArray(parsed.results)) return true;
    if ('url' in parsed && 'fetchedAt' in parsed && ('extractMode' in parsed || typeof parsed.text === 'string')) return true;
  } catch {
    return false;
  }
  return false;
}

function imagesOf(message) {
  if (!message || !Array.isArray(message.content)) return [];
  const images = [];
  for (const block of message.content) {
    if (block?.type === 'image' && block.source?.data) {
      const mime = block.source.media_type || 'image/png';
      images.push(`data:${mime};base64,${block.source.data}`);
    } else if (block?.type === 'image_url' && block.image_url?.url) {
      images.push(block.image_url.url);
    }
  }
  return images;
}

function filesOf(message) {
  const paths = Array.isArray(message?.MediaPaths)
    ? message.MediaPaths
    : (message?.MediaPath ? [message.MediaPath] : []);
  return paths.map((filePath) => ({ name: path.basename(String(filePath)) }));
}

function isTool(message) {
  const role = String(message?.role || '').toLowerCase().replace(/[_-]/g, '');
  return role === 'tool' || role === 'toolresult' || role === 'function';
}

function clock(message) {
  const raw = message?.timestamp ?? message?.createdAt ?? message?.ts;
  const ms = typeof raw === 'number' ? raw : Date.parse(raw || '');
  if (!Number.isFinite(ms)) return '';
  const parts = require('../message-time').localParts(ms);
  if (!parts) return '';
  return `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
}

function projectMessages(list) {
  if (!Array.isArray(list)) return [];
  return list.flatMap((message) => {
    if (isTool(message)) return [];
    const role = String(message?.role || message?.who || '').toLowerCase();
    if (role && role !== 'user' && role !== 'assistant' && role !== 'me' && role !== 'them') return [];
    const text = textOf(message);
    const images = imagesOf(message);
    const files = filesOf(message);
    if (role !== 'user' && role !== 'me' && looksLikeToolDump(text)) return [];
    if (!text && images.length === 0 && files.length === 0) return [];
    return [{
      who: role === 'user' || role === 'me' ? 'me' : 'them',
      text,
      images,
      files,
      time: clock(message),
    }];
  });
}

function agentView(agent, sessionKey) {
  const identity = agent?.identity || {};
  const name = identity.name || agent?.name || agent?.id || '';
  const avatar = identity.avatarUrl || identity.avatar || '';
  return {
    id: agent.id,
    name,
    emoji: identity.emoji || agent?.emoji || '',
    avatar: typeof avatar === 'string' ? avatar : '',
    sessionKey,
  };
}

function attachmentFromDataUrl(item, index) {
  const match = /^data:([^;]+);base64,(.+)$/i.exec(item?.dataUrl || '');
  if (!match) return null;
  const base64 = match[2].replace(/\s+/g, '');
  if (Buffer.byteLength(base64, 'base64') > MAX_ATTACHMENT_BYTES) {
    throw new Error(`${item.name || '文件'} 超过 20MB`);
  }
  const mimeType = (item.mimeType || match[1] || 'application/octet-stream').toLowerCase();
  const isImage = item.kind === 'image' || mimeType.startsWith('image/');
  return {
    type: isImage ? 'image' : 'file',
    mimeType,
    fileName: item.name || `${isImage ? 'image' : 'file'}-${index + 1}`,
    content: base64,
  };
}

const config = loadGatewayConfig();
const channels = createPrivateChannelStore(path.join(userDataDir(config.settingsFile), 'private-channel.json'));
const client = config.wsUrl
  ? new GatewayWsClient({
    url: config.wsUrl,
    token: config.token,
    clientDisplayName: 'QiziShell Phone',
    clientVersion: '0.3.5',
  })
  : null;

let mainKey = 'main';
const sockets = new Set();

function broadcast(payload) {
  const raw = JSON.stringify(payload);
  for (const socket of sockets) {
    if (socket.readyState !== 1) continue;
    try { socket.send(raw); }
    catch { sockets.delete(socket); }
  }
}

let webpush = null;
try {
  webpush = require('web-push');
} catch (err) {
  console.warn('[phone] web-push 没装好，系统提醒不可用');
}

const pushDir = path.join(__dirname, '..');
const vapidPath = path.join(pushDir, 'vapid.json');
const subsPath = path.join(pushDir, 'push-subscriptions.json');
let knownAgents = [];
const pushedRuns = new Map();

function loadVapid() {
  if (!webpush) return null;
  const saved = readJson(vapidPath);
  if (saved?.publicKey && saved?.privateKey) return saved;
  const generated = webpush.generateVAPIDKeys();
  fs.writeFileSync(vapidPath, JSON.stringify(generated), { mode: 0o600 });
  try { fs.chmodSync(vapidPath, 0o600); } catch { /* mode already set */ }
  return generated;
}

const vapid = loadVapid();
if (webpush && vapid) {
  webpush.setVapidDetails('mailto:phone@qizi.local', vapid.publicKey, vapid.privateKey);
}

function loadSubs() {
  const saved = readJson(subsPath);
  return Array.isArray(saved) ? saved : [];
}

function saveSubs(list) {
  fs.writeFileSync(subsPath, JSON.stringify(list), { mode: 0o600 });
  try { fs.chmodSync(subsPath, 0o600); } catch { /* mode already set */ }
}

function rememberSubscription(sub) {
  const list = loadSubs().filter((item) => item.endpoint !== sub.endpoint);
  list.push(sub);
  saveSubs(list);
}

function subscriptionOf(body) {
  const endpoint = typeof body?.endpoint === 'string' ? body.endpoint : '';
  const p256dh = body?.keys?.p256dh;
  const auth = body?.keys?.auth;
  if (!endpoint.startsWith('https://') || typeof p256dh !== 'string' || typeof auth !== 'string') return null;
  return { endpoint, keys: { p256dh, auth } };
}

function titleForSession(sessionKey) {
  const agent = knownAgents.find((item) => item.sessionKey === sessionKey);
  if (agent?.name) return agent.name;
  const parts = String(sessionKey || '').split(':');
  if (parts[0] === 'agent' && parts[1]) return parts[1];
  return 'QiziShell';
}

function notifyPush(sessionKey, runId, text) {
  if (!webpush || !vapid) return;
  const body = String(text || '').replace(/\s+/g, ' ').trim();
  if (!body) return;
  const token = `${sessionKey}:${runId || body.slice(0, 80)}`;
  if (pushedRuns.has(token)) return;
  const now = Date.now();
  pushedRuns.set(token, now);
  if (pushedRuns.size > 200) {
    for (const [id, at] of pushedRuns) {
      if (now - at > 2 * 60 * 60 * 1000) pushedRuns.delete(id);
    }
  }
  void sendPush({
    title: titleForSession(sessionKey),
    body: body.slice(0, 140),
    tag: sessionKey || 'qizi',
  });
}

async function sendPush(payload, only) {
  if (!webpush || !vapid) return;
  const subs = only ? [only] : loadSubs();
  const raw = JSON.stringify(payload);
  const kept = only ? null : [];
  for (const sub of subs) {
    try {
      await webpush.sendNotification(sub, raw, { TTL: 60 * 60, urgency: 'high' });
      if (kept) kept.push(sub);
    } catch (err) {
      const status = err?.statusCode;
      if (status === 404 || status === 410) continue;
      console.warn('[phone] push failed:', status || err.message);
      if (kept) kept.push(sub);
    }
  }
  if (kept && kept.length !== subs.length) saveSubs(kept);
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

const watchedSessions = new Set();

async function watchSession(sessionKey) {
  if (!sessionKey || watchedSessions.has(sessionKey)) return;
  watchedSessions.add(sessionKey);
  try {
    await client.request('sessions.messages.subscribe', { key: sessionKey });
  } catch (err) {
    watchedSessions.delete(sessionKey);
    console.warn('[phone] subscribe failed:', err.message);
  }
}

if (client) {
  client.on('connected', () => {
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
      const snapshot = textOf(payload.message);
      const text = snapshot || (typeof payload.deltaText === 'string' ? payload.deltaText : '');
      const state = payload.state || '';
      const role = roleOf(payload.message);
      if ((state === 'final' || state === 'error') && role !== 'user' && role !== 'tool') {
        notifyPush(payload.sessionKey || '', payload.runId == null ? '' : String(payload.runId), text);
      }
      broadcast({
        type: 'chat',
        sessionKey: payload.sessionKey || '',
        runId: payload.runId == null ? '' : String(payload.runId),
        role,
        state,
        text,
        snapshot: Boolean(snapshot),
      });
      return;
    }
    if (frame.event !== 'agent' && frame.event !== 'session.tool') return;
    const payload = frame.payload || {};
    if (payload.stream === 'tool') {
      broadcast({ type: 'tool', ...toolNotice(payload) });
      return;
    }
    if (payload.stream === 'lifecycle') {
      const phase = payload.data?.phase;
      if (phase !== 'end' && phase !== 'error') return;
      broadcast({
        type: 'lifecycle',
        sessionKey: payload.sessionKey || '',
        runId: payload.runId || '',
        phase,
      });
    }
  });
  client.start();
}

function sessionKeyFor(agentId) {
  return channels.shellSessionKey(agentId || 'main', mainKey);
}

async function listAgents() {
  const result = await client.request('agents.list', {});
  mainKey = result?.mainKey || 'main';
  const agents = (Array.isArray(result?.agents) ? result.agents : []).map((agent) => (
    agentView(agent, sessionKeyFor(agent.id))
  ));
  for (const agent of agents) watchSession(agent.sessionKey);
  return { agents, agentId: result?.defaultId || agents[0]?.id || 'main' };
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 25 * 1024 * 1024) {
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

async function handleApi(req, res, url) {
  if (req.method === 'GET' && url.pathname === '/api/push/key') {
    if (!vapid) {
      sendJson(res, 500, { ok: false, error: '推送还没准备好' });
      return;
    }
    sendJson(res, 200, { ok: true, publicKey: vapid.publicKey });
    return;
  }
  if (req.method === 'POST' && url.pathname === '/api/push/subscribe') {
    const body = await readBody(req);
    const sub = subscriptionOf(body);
    if (!sub) {
      sendJson(res, 400, { ok: false, error: '订阅无效' });
      return;
    }
    rememberSubscription(sub);
    sendJson(res, 200, { ok: true });
    void sendPush({ title: 'QiziShell', body: '提醒已开启', tag: 'push-on' }, sub);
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
    await requireGateway();
    const sessionKey = sessionKeyFor(agentId);
    await watchSession(sessionKey);
    const result = await client.request('chat.history', { sessionKey, limit: 200 });
    sendJson(res, 200, {
      ok: true,
      sessionKey,
      messages: projectMessages(result?.messages),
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
    await requireGateway();
    const attachments = [];
    for (const [index, item] of rawAttachments.entries()) {
      const attachment = attachmentFromDataUrl(item, index);
      if (attachment) attachments.push(attachment);
    }
    const sessionKey = sessionKeyFor(body.agentId || 'main');
    await watchSession(sessionKey);
    await client.request('chat.send', {
      sessionKey,
      message: text,
      idempotencyKey: `qizi-phone-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      attachments: attachments.length ? attachments : undefined,
      ...channels.sendFieldsForSession(sessionKey),
    });
    sendJson(res, 200, { ok: true });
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
  const ext = path.extname(url.pathname);
  const fileName = !ext || url.pathname === '/' ? 'index.html' : path.basename(url.pathname);
  const filePath = VENDOR[fileName] || path.join(ROOT, fileName);
  if (!filePath.startsWith(ROOT) && !VENDOR[fileName]) {
    res.writeHead(404);
    res.end('not found');
    return;
  }
  if (!fs.existsSync(filePath)) {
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
});
setInterval(() => {
  broadcast({ type: 'ping' });
}, 15_000).unref?.();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`QiziShell phone  http://127.0.0.1:${PORT}`);
  if (!config.wsUrl) console.log('还没找到网关地址。桌面版设置里填好后，重新运行这一条。');
});
