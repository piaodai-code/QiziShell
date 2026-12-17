import { createChatState } from './state.js?v=15';
import { createAgentsDrawer, fillAvatar, formatStamp } from './agents-drawer.js';
import { createThread } from './thread.js?v=15';
import { createComposer } from './composer.js?v=17';
import { createPush } from './push.js';

const state = createChatState();
const topbar = document.getElementById('topbar');
const threadEl = document.getElementById('thread');
const dock = document.getElementById('dock');
const avatarEl = document.getElementById('avatar');
const nameEl = document.getElementById('agent-name');
const statusEl = document.getElementById('agent-status');
const badgeEl = document.getElementById('unread-badge');
const activityEl = document.getElementById('run-activity');
const activityTimeEl = document.getElementById('run-time');
const activityLineEl = document.getElementById('run-line');

const thread = createThread({
  root: threadEl,
  lightbox: document.getElementById('lightbox'),
  lightboxImg: document.getElementById('lightbox-img'),
  toast: document.getElementById('toast'),
}, {
  onLoadOlder: () => { void loadOlder(); },
});

const drawer = createAgentsDrawer({
  root: document.getElementById('drawer'),
  list: document.getElementById('agent-list'),
  backdrop: document.getElementById('drawer-backdrop'),
}, {
  onSelect: (id) => { void switchAgent(id); },
});

const composer = createComposer({
  appShell: document.getElementById('app-shell'),
  dock,
  form: document.getElementById('composer'),
  input: document.getElementById('input'),
  send: document.getElementById('send'),
  plus: document.getElementById('plus'),
  pendingEl: document.getElementById('pending'),
  pickAny: document.getElementById('pick-any'),
}, {
  onSend: (payload) => { void sendMessage(payload); },
  onAbort: () => { void abortRun(); },
  onLayout: syncInsets,
  notify: (text) => thread.showStatus(text),
});

const push = createPush({
  button: document.getElementById('push-btn'),
  note: document.getElementById('push-note'),
});

const tools = new Map();
const alerted = new Map();
const chime = new Audio('/chime.mp3');
chime.preload = 'auto';
let live = null;
let liveGen = 0;
let liveOpened = false;
let loadingOlder = false;
let activityStarted = 0;
let activityTimer = 0;
let pendingAgent = '';
let syncingAgents = null;

function syncInsets() {
  const wasNear = thread.nearBottom();
  const top = Math.max(54, topbar.getBoundingClientRect().bottom + 6);
  const bottom = dock.offsetHeight + 12;
  thread.setPadding(top, bottom);
  if (wasNear) thread.scrollToEnd();
}

function paintChrome() {
  const agent = state.current();
  fillAvatar(avatarEl, agent);
  nameEl.textContent = agent?.name || agent?.id || 'QiziShell';
  const running = state.isRunning(state.agentId());
  statusEl.textContent = running ? '正在回复' : '';
  statusEl.hidden = !running;
  const count = state.otherUnread();
  badgeEl.hidden = count <= 0;
  badgeEl.textContent = count > 99 ? '99+' : String(count);
  document.title = count ? '新消息 · QiziShell' : 'QiziShell';
  drawer.render(state.agents(), state.agentId(), (id) => state.unreadOf(id), (id) => state.isRunning(id));
  composer.setRunning(running);
}

function activityLine() {
  const list = [...tools.values()];
  const running = list.filter((item) => item.phase !== 'result');
  const pick = (running.length ? running : list).at(-1);
  if (pick?.command) {
    return pick.name === 'exec' || pick.name === 'bash' || pick.name === 'shell'
      ? `$ ${pick.command}`
      : `${pick.name}  ${pick.command}`;
  }
  if (pick?.name) return pick.name;
  if (state.messages().some((item) => item.streaming)) return '正在输出…';
  return '正在回复';
}

function paintActivity() {
  if (!activityStarted) return;
  const total = Math.max(0, Math.floor((Date.now() - activityStarted) / 1000));
  activityTimeEl.textContent = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
  activityLineEl.textContent = activityLine();
}

function showActivity() {
  if (!activityStarted) activityStarted = Date.now();
  activityEl.hidden = false;
  paintActivity();
  if (!activityTimer) activityTimer = setInterval(paintActivity, 1000);
  syncInsets();
}

function hideActivity() {
  activityStarted = 0;
  tools.clear();
  clearInterval(activityTimer);
  activityTimer = 0;
  activityEl.hidden = true;
  syncInsets();
}

function refreshRun() {
  const id = state.agentId();
  const streaming = state.messages().some((item) => item.streaming);
  const toolsBusy = [...tools.values()].some((item) => item.phase !== 'result');
  const on = streaming || toolsBusy;
  state.setRunning(id, on);
  if (on) showActivity();
  else hideActivity();
  paintChrome();
}

function normalizeMessage(message, index) {
  return {
    id: String(message.id || `row-${message.ts || 0}-${index}`),
    who: message.who === 'me' ? 'me' : 'them',
    text: message.text || '',
    time: message.time || formatStamp(message.ts),
    ts: Number(message.ts) || 0,
    images: Array.isArray(message.images) ? message.images : [],
    files: Array.isArray(message.files) ? message.files : [],
    streaming: false,
  };
}

function sameThread(a, b) {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    if (a[i].id !== b[i].id || a[i].text !== b[i].text || a[i].time !== b[i].time) return false;
    if ((a[i].images || []).join('\n') !== (b[i].images || []).join('\n')) return false;
  }
  return true;
}

function renderCurrent(force) {
  thread.setMessages(state.messages(), { stick: force === true || thread.nearBottom() });
}

async function loadLatest(force) {
  const id = state.agentId();
  if (!id) return;
  const res = await fetch(`/api/history?agent=${encodeURIComponent(id)}&limit=60`);
  const body = await res.json();
  if (!body.ok) throw new Error(body.error || '读取失败');
  if (id !== state.agentId()) return;
  const before = state.messages(id).map((item) => ({ ...item, images: [...(item.images || [])] }));
  const incoming = (body.messages || []).map(normalizeMessage);
  state.applyLatest(id, incoming, { hasMore: body.hasMore, nextBeforeTs: body.nextBeforeTs });
  if (force !== true && sameThread(before, state.messages(id))) return;
  renderCurrent(force === true);
}

async function loadOlder() {
  const id = state.agentId();
  const before = state.nextBeforeTs(id);
  if (loadingOlder || !id || !state.hasMore(id) || before == null) return;
  loadingOlder = true;
  try {
    const res = await fetch(`/api/history?agent=${encodeURIComponent(id)}&before=${encodeURIComponent(before)}&limit=60`);
    const body = await res.json();
    if (!body.ok) throw new Error(body.error || '读取失败');
    if (id !== state.agentId()) return;
    const incoming = (body.messages || []).map(normalizeMessage);
    const added = state.prependPage(id, incoming, { hasMore: body.hasMore, nextBeforeTs: body.nextBeforeTs });
    const delta = thread.prependMessages(added);
    thread.addScroll(delta);
  } catch (err) {
    thread.showStatus(err.message || '更早的消息没读到');
  } finally {
    loadingOlder = false;
  }
}

async function syncAgents() {
  if (syncingAgents) return syncingAgents;
  syncingAgents = (async () => {
    try {
      const res = await fetch('/api/agents');
      const body = await res.json();
      if (!body.ok) return;
      const id = state.agentId();
      const hadStreaming = Boolean(id && state.messages(id).some((item) => item.streaming));
      state.setAgents(body.agents || []);
      if (id && !state.isRunning(id)) {
        const cleared = state.clearStreaming(id);
        hideActivity();
        if (hadStreaming || cleared) {
          loadLatest(thread.nearBottom()).catch(() => {});
        }
      }
      paintChrome();
    } catch {
      // 轮询失败时保持当前状态
    } finally {
      syncingAgents = null;
    }
  })();
  return syncingAgents;
}

async function switchAgent(id) {
  if (!id) return;
  drawer.close();
  if (id === state.agentId()) return;
  state.setAgentId(id);
  const url = new URL(location.href);
  url.searchParams.set('agent', id);
  history.replaceState(null, '', `${url.pathname}${url.search}`);
  hideActivity();
  paintChrome();
  void syncAgents();
  const cached = state.messages(id);
  if (cached.length) thread.setMessages(cached, { stick: true });
  else thread.showStatus('正在读取…');
  try {
    await loadLatest(true);
  } catch (err) {
    thread.showStatus(err.message || '读取失败');
  }
}

async function sendMessage({ text, attachments }) {
  const id = state.agentId();
  if (!id) return;
  const local = {
    id: `local-${Date.now()}`,
    who: 'me',
    text,
    time: formatStamp(Date.now()),
    ts: Date.now(),
    images: attachments.filter((item) => item.kind === 'image').map((item) => item.dataUrl),
    files: attachments.filter((item) => item.kind !== 'image').map((item) => ({ name: item.name })),
    streaming: false,
  };
  state.appendMessage(id, local);
  thread.upsertMessage(local);
  state.touchAgent(id, { lastText: text || (local.images.length ? '[图片]' : '[文件]'), lastTs: local.ts });
  paintChrome();
  try {
    const res = await fetch('/api/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: id, text, attachments }),
    });
    const body = await res.json();
    if (!body.ok) throw new Error(body.error || '没发出去');
  } catch (err) {
    thread.showStatus(err.message || '没发出去');
  }
}

async function abortRun() {
  const id = state.agentId();
  if (!id) return;
  try {
    await fetch('/api/abort', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId: id }),
    });
  } catch {
    thread.showStatus('没能停下来');
  }
  state.setRunning(id, false);
  hideActivity();
  paintChrome();
}

function playChime() {
  try {
    chime.currentTime = 0;
    void chime.play();
  } catch {
    // 系统拒绝播放时仍保留未读
  }
}

function noteChat(frame) {
  const role = String(frame.role || '').toLowerCase();
  if (role === 'user' || role === 'system' || role === 'tool') return;
  const text = String(frame.text || '').trim();
  if (!text) return;
  if (frame.state !== 'delta' && frame.state !== 'final' && frame.state !== 'error') return;
  const agent = state.agents().find((item) => item.sessionKey === frame.sessionKey);
  const mine = agent?.id === state.agentId();
  const away = document.visibilityState === 'hidden';
  const token = String(frame.runId || '') || `${frame.sessionKey}:${text.slice(0, 80)}`;
  if (!mine && agent?.id && frame.state === 'final' && !alerted.has(`read:${token}`)) {
    alerted.set(`read:${token}`, Date.now());
    state.bumpUnread(agent.id);
  }
  if (agent?.id && (frame.state === 'final' || frame.state === 'error')) {
    state.touchAgent(agent.id, { lastText: text, lastTs: Date.now() });
  }
  if (mine && !away) {
    paintChrome();
    return;
  }
  if (alerted.has(`chime:${token}`)) {
    paintChrome();
    return;
  }
  alerted.set(`chime:${token}`, Date.now());
  if (alerted.size > 120) {
    const now = Date.now();
    for (const [key, at] of alerted) {
      if (now - at > 10 * 60 * 1000) alerted.delete(key);
    }
  }
  playChime();
  paintChrome();
}

function applyDelta(frame) {
  const id = state.agentId();
  const mid = `live:${frame.runId || 'run'}`;
  let message = state.findMessage(id, mid);
  if (!message) {
    message = state.appendMessage(id, {
      id: mid,
      who: 'them',
      text: '',
      time: '',
      ts: Date.now(),
      images: [],
      files: [],
      streaming: true,
    });
    thread.upsertMessage(message, { stream: true });
  }
  message.text = frame.snapshot ? frame.text : `${message.text || ''}${frame.text || ''}`;
  message.streaming = true;
  thread.upsertMessage(message, { stream: true });
  state.setRunning(id, true);
  showActivity();
  paintChrome();
}

function connectLive() {
  const gen = ++liveGen;
  if (live) live.close();
  const url = `${location.protocol === 'https:' ? 'wss:' : 'ws:'}//${location.host}/live`;
  const socket = new WebSocket(url);
  live = socket;
  let watch = 0;
  const arm = () => {
    clearTimeout(watch);
    watch = setTimeout(() => {
      if (gen === liveGen) socket.close();
    }, 40_000);
  };
  socket.addEventListener('open', () => {
    arm();
    if (gen !== liveGen || socket !== live) return;
    if (liveOpened) {
      void syncAgents();
      if (!state.messages().some((item) => item.streaming)) {
        loadLatest(false).catch(() => {});
      }
    }
    liveOpened = true;
  });
  socket.addEventListener('message', (event) => {
    arm();
    let frame;
    try { frame = JSON.parse(event.data); } catch { return; }
    if (frame.type === 'ping') return;
    if (frame.type === 'running') {
      const id = state.agentId();
      const hadStreaming = Boolean(id && state.messages(id).some((item) => item.streaming));
      state.syncRunningSessions(frame.sessionKeys);
      if (id && !state.isRunning(id)) {
        state.clearStreaming(id);
        hideActivity();
        if (hadStreaming) {
          loadLatest(thread.nearBottom()).catch(() => {});
        }
      }
      paintChrome();
      return;
    }
    const currentKey = state.sessionKey();
    const targetAgent = state.agentBySessionKey(frame.sessionKey);
    const isCurrent = Boolean(currentKey && frame.sessionKey === currentKey);
    let prevRunning = false;
    if (targetAgent?.id && !isCurrent) {
      prevRunning = state.isRunning(targetAgent.id);
      if (frame.type === 'chat') {
        const role = String(frame.role || '').toLowerCase();
        if (frame.state === 'final' || frame.state === 'error' || frame.state === 'aborted') {
          state.setRunning(targetAgent.id, false);
          state.clearStreaming(targetAgent.id);
        } else if (frame.state && role !== 'user') {
          state.setRunning(targetAgent.id, true);
        }
      } else if (frame.type === 'tool') {
        state.setRunning(targetAgent.id, frame.phase !== 'result');
      } else if (frame.type === 'lifecycle' && (frame.phase === 'end' || frame.phase === 'error' || frame.phase === 'aborted')) {
        state.setRunning(targetAgent.id, false);
        state.clearStreaming(targetAgent.id);
      }
    }
    if (frame.type === 'chat') noteChat(frame);
    if (!isCurrent) {
      if (targetAgent?.id && prevRunning !== state.isRunning(targetAgent.id)) {
        paintChrome();
      }
      return;
    }
    if (frame.type === 'tool') {
      const toolId = frame.toolCallId || `${frame.runId || ''}:${frame.name || 'tool'}`;
      const prev = tools.get(toolId) || {};
      tools.set(toolId, {
        name: frame.name || prev.name || 'tool',
        phase: frame.phase || prev.phase || 'start',
        command: frame.command || prev.command || '',
      });
      refreshRun();
      return;
    }
    if (frame.type === 'lifecycle') {
      if (frame.phase !== 'end' && frame.phase !== 'error' && frame.phase !== 'aborted') return;
      for (const item of tools.values()) item.phase = 'result';
      const id = state.agentId();
      const hadStreaming = state.clearStreaming(id);
      state.setRunning(id, false);
      hideActivity();
      paintChrome();
      if (hadStreaming) {
        loadLatest(thread.nearBottom()).catch(() => {});
      }
      return;
    }
    if (frame.type !== 'chat') return;
    if (frame.state === 'delta' && frame.text) {
      applyDelta(frame);
      return;
    }
    if (frame.state === 'final' || frame.state === 'error' || frame.state === 'aborted') {
      const id = state.agentId();
      const follow = thread.nearBottom();
      state.clearStreaming(id);
      state.setRunning(id, false);
      hideActivity();
      paintChrome();
      loadLatest(follow).catch(() => {});
    }
  });
  socket.addEventListener('close', () => {
    clearTimeout(watch);
    if (gen !== liveGen) return;
    setTimeout(() => {
      if (gen === liveGen) connectLive();
    }, 1500);
  });
}

function catchUp() {
  if (document.visibilityState === 'hidden') return;
  if (!live || live.readyState !== WebSocket.OPEN) connectLive();
  void syncAgents();
  if (!state.messages().some((item) => item.streaming)) {
    loadLatest(false).catch(() => {});
  }
}

async function boot() {
  const requested = new URLSearchParams(location.search).get('agent') || pendingAgent;
  pendingAgent = '';
  const res = await fetch('/api/agents');
  const body = await res.json();
  if (!body.ok) throw new Error(body.error || '连不上网关');
  state.setAgents(body.agents || []);
  const candidates = [requested, state.agentId(), body.agentId, state.agents()[0]?.id];
  const picked = candidates.find((id) => id && state.agents().some((agent) => agent.id === id)) || '';
  state.setAgentId(picked);
  if (picked) {
    const url = new URL(location.href);
    url.searchParams.set('agent', picked);
    history.replaceState(null, '', `${url.pathname}${url.search}`);
  }
  paintChrome();
  await loadLatest(true);
  connectLive();
  push.prepare().catch(() => {});
}

document.getElementById('agent-pill').addEventListener('click', () => {
  composer.dismissKeyboard();
  if (drawer.isOpen()) drawer.close();
  else {
    paintChrome();
    drawer.open();
    void syncAgents();
  }
});

let threadTap = null;
threadEl.addEventListener('pointerdown', (event) => {
  if (!composer.isFocused()) {
    threadTap = null;
    return;
  }
  threadTap = {
    id: event.pointerId,
    x: event.clientX,
    y: event.clientY,
    at: Date.now(),
  };
}, { passive: true });
threadEl.addEventListener('pointercancel', () => {
  threadTap = null;
}, { passive: true });
threadEl.addEventListener('pointerup', (event) => {
  const tap = threadTap;
  threadTap = null;
  if (!tap || tap.id !== event.pointerId) return;
  if (Date.now() - tap.at > 380) return;
  if (Math.hypot(event.clientX - tap.x, event.clientY - tap.y) > 10) return;
  composer.dismissKeyboard();
}, { passive: true });

navigator.serviceWorker?.addEventListener('message', (event) => {
  const id = event.data?.type === 'open-agent' ? event.data.agentId : '';
  if (!id) return;
  if (!state.agents().length) {
    pendingAgent = id;
    return;
  }
  void switchAgent(id);
});

document.addEventListener('visibilitychange', catchUp);
window.addEventListener('pageshow', catchUp);
setInterval(catchUp, 20_000);
document.addEventListener('pointerdown', () => {
  chime.volume = 0;
  chime.play().then(() => {
    chime.pause();
    chime.currentTime = 0;
    chime.volume = 1;
  }).catch(() => {
    chime.volume = 1;
  });
}, { once: true });

new ResizeObserver(syncInsets).observe(dock);
new ResizeObserver(syncInsets).observe(topbar);
syncInsets();
boot().catch((err) => {
  thread.showStatus(err.message || '打不开');
});
