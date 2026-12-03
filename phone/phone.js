(() => {
  const thread = document.getElementById('thread');
  const input = document.getElementById('input');
  const composer = document.getElementById('composer');
  const dock = document.getElementById('dock');
  const sendBtn = document.getElementById('send');
  const plus = document.getElementById('plus');
  const pendingEl = document.getElementById('pending');
  const avatarBtn = document.getElementById('avatar-btn');
  const avatarEl = document.getElementById('avatar');
  const sheet = document.getElementById('sheet');
  const agentList = document.getElementById('agent-list');
  const pickImage = document.getElementById('pick-image');
  const pushBtn = document.getElementById('push-btn');
  const pushNote = document.getElementById('push-note');
  const PUSH_ORIGIN = 'https://server.dog-haddock.ts.net:4443';
  let pushKey = '';
  let pushReg = null;

  const LINE = 1.45 * 16;
  const MAX_LINES = 15;
  let agents = [];
  let agentId = localStorage.getItem('qizi-phone-agent') || '';
  let messages = [];
  let pending = [];
  let stickToBottom = true;
  let live = null;
  let liveGen = 0;
  let unseenHere = false;
  const alerted = new Map();
  const unread = new Set(readUnread());
  const chime = new Audio('/chime.mp3');
  chime.preload = 'auto';

  function readUnread() {
    try {
      const saved = JSON.parse(localStorage.getItem('qizi-phone-unread') || '[]');
      return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string' && id) : [];
    } catch {
      return [];
    }
  }

  function escapeHtml(value) {
    return String(value ?? '').replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[ch]));
  }

  function avatarInner(agent) {
    if (!agent) return '?';
    const name = agent.name || agent.id || '?';
    if (agent.avatar && /^(https?:|data:)/i.test(agent.avatar)) {
      return `<img src="${escapeHtml(agent.avatar)}" alt="">`;
    }
    return escapeHtml(agent.emoji || name.slice(0, 1));
  }

  function face(agent) {
    return `<span class="avatar">${avatarInner(agent)}</span>`;
  }

  function currentAgent() {
    return agents.find((agent) => agent.id === agentId) || agents[0] || null;
  }

  function paintTitle() {
    document.title = (unread.size || unseenHere) ? '新消息 · QiziShell' : 'QiziShell';
  }

  function saveUnread() {
    localStorage.setItem('qizi-phone-unread', JSON.stringify([...unread]));
    paintAvatar();
    paintAgents();
    paintTitle();
  }

  function paintAvatar() {
    avatarEl.innerHTML = avatarInner(currentAgent());
    avatarBtn.classList.toggle('has-unread', [...unread].some((id) => id && id !== agentId));
    paintTitle();
  }

  function playChime() {
    try {
      chime.currentTime = 0;
      void chime.play();
    } catch {
      // 系统拒绝播放时仍保留红点
    }
  }

  function showSystemNotice(agent, text) {
    if (document.visibilityState !== 'hidden') return;
    if (!window.isSecureContext || typeof Notification === 'undefined') return;
    if (Notification.permission !== 'granted') return;
    const title = agent?.name || 'QiziShell';
    const body = text.replace(/\s+/g, ' ').slice(0, 120);
    try {
      const notice = new Notification(title, {
        body,
        icon: '/apple-touch-icon.png',
        tag: agent?.id || 'qizi',
      });
      notice.onclick = () => {
        window.focus();
        notice.close();
      };
    } catch {
      // 浏览器不允许系统通知时，声音和红点仍然有效
    }
  }

  function noteChat(frame) {
    const role = String(frame.role || '').toLowerCase();
    if (role === 'user' || role === 'system' || role === 'tool') return;
    const text = String(frame.text || '').trim();
    if (!text) return;
    if (frame.state !== 'delta' && frame.state !== 'final' && frame.state !== 'error') return;
    const mine = frame.sessionKey === currentSession();
    const away = document.visibilityState === 'hidden';
    if (mine && !away) return;
    const runId = String(frame.runId || '');
    const token = runId || (
      frame.state === 'final' || frame.state === 'error' ? `final:${frame.sessionKey}:${text}` : ''
    );
    if (!token || alerted.has(token)) return;
    const now = Date.now();
    alerted.set(token, now);
    if (alerted.size > 80) {
      for (const [id, at] of alerted) {
        if (now - at > 10 * 60 * 1000) alerted.delete(id);
      }
    }
    const agent = agents.find((item) => item.sessionKey === frame.sessionKey);
    if (!mine && agent?.id && agent.id !== agentId) {
      unread.add(agent.id);
      saveUnread();
    }
    if (mine) {
      unseenHere = true;
      paintTitle();
    }
    playChime();
    showSystemNotice(agent, text);
  }

  function armAlerts() {
    chime.volume = 0;
    chime.play().then(() => {
      chime.pause();
      chime.currentTime = 0;
      chime.volume = 1;
    }).catch(() => {
      chime.volume = 1;
    });
  }

  function iosBrowser() {
    return /iPad|iPhone|iPod/.test(navigator.userAgent);
  }

  function standaloneApp() {
    return navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches;
  }

  function urlBase64ToUint8Array(value) {
    const padded = `${value}${'='.repeat((4 - (value.length % 4)) % 4)}`.replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(padded);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
    return out;
  }

  async function saveSubscription(sub) {
    const res = await fetch('/api/push/subscribe', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(sub),
    });
    const body = await res.json();
    if (!body.ok) throw new Error(body.error || '没存上');
  }

  function showPushNote(text) {
    if (!pushNote) return;
    pushNote.textContent = text;
    pushNote.hidden = false;
  }

  function hidePushNote() {
    if (pushNote) pushNote.hidden = true;
  }

  async function preparePush() {
    if (!pushBtn) return;
    pushBtn.hidden = false;
    if (!window.isSecureContext || !('serviceWorker' in navigator) || typeof Notification === 'undefined') return;
    if (iosBrowser() && !standaloneApp()) {
      showPushNote('手机浏览器里点不出授权窗。请点底部分享，选「添加到主屏幕」，再用那个新图标打开，点「开启提醒」。');
    }
    try {
      pushReg = await navigator.serviceWorker.register('/sw.js');
      const keyRes = await fetch('/api/push/key');
      const keyBody = await keyRes.json();
      if (keyBody.ok && keyBody.publicKey) pushKey = keyBody.publicKey;
      if (Notification.permission !== 'granted') return;
      const existing = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (!existing) return;
      await saveSubscription(existing);
      pushBtn.hidden = true;
      hidePushNote();
    } catch {
      // 按钮还在，点的时候再试一次
    }
  }

  function enablePush() {
    if (location.origin !== PUSH_ORIGIN) {
      location.assign(`${PUSH_ORIGIN}/`);
      return;
    }
    if (!window.isSecureContext || typeof Notification === 'undefined' || !('serviceWorker' in navigator)) {
      showPushNote('这个地址还不能向系统要授权。请打开加密地址后再试。');
      return;
    }
    if (iosBrowser() && !standaloneApp()) {
      showPushNote('手机浏览器里点不出授权窗。请点底部分享，选「添加到主屏幕」，再用那个新图标打开，点「开启提醒」。');
      return;
    }
    pushBtn.disabled = true;
    // 必须在这次点击里立刻申请。先去等网络的话，手机不会弹出授权窗。
    Notification.requestPermission().then(async (permission) => {
      if (permission !== 'granted') {
        pushBtn.textContent = '提醒未允许';
        pushBtn.disabled = false;
        return;
      }
      const reg = await navigator.serviceWorker.ready;
      let key = pushKey;
      if (!key) {
        const keyRes = await fetch('/api/push/key');
        const keyBody = await keyRes.json();
        if (!keyBody.ok || !keyBody.publicKey) throw new Error(keyBody.error || '没有公钥');
        key = keyBody.publicKey;
      }
      const existing = await reg.pushManager.getSubscription();
      const sub = existing || await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(key),
      });
      await saveSubscription(sub);
      pushBtn.hidden = true;
      hidePushNote();
    }).catch(() => {
      pushBtn.textContent = '没能开启';
      pushBtn.disabled = false;
    });
  }

  const activityEl = document.getElementById('run-activity');
  const activityTimeEl = document.getElementById('run-activity-time');
  const activityLineEl = document.getElementById('run-activity-line');
  const tools = new Map();
  let activityStarted = 0;
  let activityTimer = 0;
  let activityNote = '';

  function toolsStillRunning() {
    return [...tools.values()].some((item) => item.phase !== 'result');
  }

  function activityLine() {
    const list = [...tools.values()];
    const running = list.filter((item) => item.phase !== 'result');
    const pick = (running.length ? running : list).at(-1);
    if (pick) {
      if (pick.command) {
        return pick.name === 'exec' || pick.name === 'bash' || pick.name === 'shell'
          ? `$ ${pick.command}`
          : `${pick.name}  ${pick.command}`;
      }
      return pick.name || '正在运行命令';
    }
    if (activityNote) return activityNote;
    if (messages.some((message) => message.streaming)) return '正在输出…';
    return '正在处理…';
  }

  function paintActivity() {
    if (!activityStarted) return;
    const total = Math.max(0, Math.floor((Date.now() - activityStarted) / 1000));
    activityTimeEl.textContent = `${Math.floor(total / 60)}:${String(total % 60).padStart(2, '0')}`;
    activityLineEl.textContent = activityLine();
  }

  function showRun() {
    if (!activityStarted) activityStarted = Date.now();
    activityEl.hidden = false;
    paintActivity();
    if (!activityTimer) activityTimer = setInterval(paintActivity, 1000);
    syncDock();
  }

  function hideRun() {
    activityStarted = 0;
    activityNote = '';
    tools.clear();
    clearInterval(activityTimer);
    activityTimer = 0;
    activityEl.hidden = true;
    syncDock();
  }

  function finishRunIfIdle() {
    if (toolsStillRunning()) return;
    if (messages.some((message) => message.streaming)) return;
    hideRun();
  }

  function syncDock() {
    thread.style.paddingBottom = `${dock.offsetHeight + 6}px`;
  }

  function nearBottom() {
    return thread.scrollHeight - thread.scrollTop - thread.clientHeight < 80;
  }

  function renderMarkdown(text) {
    const source = String(text || '');
    const root = window.marked;
    const parse = root && (
      typeof root.parse === 'function'
        ? root.parse.bind(root)
        : (typeof root.marked === 'function' ? root.marked.bind(root) : null)
    );
    let html = '';
    if (parse) {
      try {
        html = parse(source, { async: false, gfm: true, breaks: true });
      } catch {
        html = '';
      }
    }
    if (!html) html = escapeHtml(source).replace(/\n/g, '<br>');
    if (window.DOMPurify?.sanitize) {
      html = DOMPurify.sanitize(html, {
        ALLOWED_TAGS: [
          'a', 'b', 'blockquote', 'br', 'code', 'div', 'em', 'h1', 'h2', 'h3', 'h4',
          'hr', 'i', 'img', 'li', 'ol', 'p', 'pre', 'span', 'strong', 'table', 'tbody',
          'td', 'th', 'thead', 'tr', 'ul',
        ],
        ALLOWED_ATTR: ['href', 'title', 'alt', 'src', 'class', 'colspan', 'rowspan'],
        ALLOW_DATA_ATTR: false,
      });
    }
    return html;
  }

  function paintThread() {
    if (!messages.length) {
      thread.innerHTML = '<div class="status-line">还没有消息</div>';
      return;
    }
    const prevScroll = thread.scrollTop;
    thread.innerHTML = messages.map((message) => {
      const shots = (message.images || []).map((url) => `<img class="shot" src="${escapeHtml(url)}" alt="">`).join('');
      const files = (message.files || []).map((file) => `<span class="file-chip">${escapeHtml(file.name || '文件')}</span>`).join('');
      const time = message.time ? `<time>${escapeHtml(message.time)}</time>` : '';
      const live = message.streaming ? '<div class="bubble-live">输入中…</div>' : '';
      return `<article class="bubble ${message.who === 'me' ? 'me' : 'them'}">${renderMarkdown(message.text || '')}${shots}${files}${live}${time}</article>`;
    }).join('');
    if (stickToBottom) {
      requestAnimationFrame(() => {
        thread.scrollTop = thread.scrollHeight;
      });
    } else {
      thread.scrollTop = prevScroll;
    }
  }

  function fitInput() {
    input.style.height = 'auto';
    const max = LINE * MAX_LINES + 16;
    const next = Math.min(input.scrollHeight, max);
    input.style.height = `${Math.max(next, 36)}px`;
    input.style.overflowY = input.scrollHeight > max ? 'auto' : 'hidden';
    sendBtn.disabled = !input.value.trim() && pending.length === 0;
    syncDock();
  }

  function paintPending() {
    pendingEl.hidden = pending.length === 0;
    pendingEl.innerHTML = pending.map((item, index) => (
      `<button type="button" class="chip" data-remove="${index}">${escapeHtml(item.name)} ×</button>`
    )).join('');
    fitInput();
  }

  function readFile(file, kind) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({
        kind,
        name: file.name || (kind === 'image' ? '图片' : '文件'),
        mimeType: file.type || 'application/octet-stream',
        dataUrl: String(reader.result || ''),
      });
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  async function addFiles(list) {
    const files = [...list];
    for (const file of files) {
      if (file.size > 20 * 1024 * 1024) {
        thread.insertAdjacentHTML('beforeend', `<div class="status-line">${escapeHtml(file.name)} 超过 20MB</div>`);
        continue;
      }
      pending.push(await readFile(file, file.type.startsWith('image/') ? 'image' : 'file'));
    }
    paintPending();
  }

  function sameThread(a, b) {
    if (a.length !== b.length) return false;
    for (let i = 0; i < a.length; i += 1) {
      if (a[i].who !== b[i].who || a[i].text !== b[i].text || a[i].time !== b[i].time) return false;
      if ((a[i].images || []).length !== (b[i].images || []).length) return false;
    }
    return true;
  }

  async function loadHistory(keepPlace) {
    if (!agentId) return;
    const res = await fetch(`/api/history?agent=${encodeURIComponent(agentId)}`);
    const body = await res.json();
    if (!body.ok) throw new Error(body.error || '读取失败');
    const next = body.messages || [];
    if (keepPlace && sameThread(messages, next)) return;
    stickToBottom = keepPlace ? nearBottom() : true;
    messages = next;
    paintThread();
  }

  async function boot() {
    const res = await fetch('/api/agents');
    const body = await res.json();
    if (!body.ok) {
      thread.innerHTML = `<div class="status-line">${escapeHtml(body.error || '连不上网关')}</div>`;
      return;
    }
    agents = body.agents || [];
    if (!agents.some((agent) => agent.id === agentId)) agentId = body.agentId || agents[0]?.id || '';
    localStorage.setItem('qizi-phone-agent', agentId);
    if (unread.delete(agentId)) saveUnread();
    paintAvatar();
    paintAgents();
    await loadHistory();
    connectLive();
    preparePush().catch(() => {});
    document.addEventListener('visibilitychange', catchUp);
    window.addEventListener('pageshow', catchUp);
    setInterval(catchUp, 20_000);
  }

  function agentRow(agent) {
    const unreadClass = unread.has(agent.id) && agent.id !== agentId ? ' has-unread' : '';
    return `<button type="button" class="agent-row${agent.id === agentId ? ' is-current' : ''}${unreadClass}" data-agent="${escapeHtml(agent.id)}" role="option">${face(agent)}<span class="agent-name">${escapeHtml(agent.name || agent.id)}</span></button>`;
  }

  function paintAgents() {
    const rest = agents.filter((agent) => agent.id !== 'maintainer');
    const maintainer = agents.find((agent) => agent.id === 'maintainer');
    const divider = maintainer && rest.length ? '<div class="agent-divider" role="separator"></div>' : '';
    agentList.innerHTML = `${rest.map(agentRow).join('')}${divider}${maintainer ? agentRow(maintainer) : ''}`;
  }

  let liveOpened = false;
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
      if (liveOpened) loadHistory(true).catch(() => {});
      liveOpened = true;
    });
    socket.addEventListener('message', (event) => {
      arm();
      let frame;
      try { frame = JSON.parse(event.data); } catch { return; }
      if (frame.type === 'ping') return;
      if (frame.type === 'chat') noteChat(frame);
      if (frame.sessionKey !== currentSession()) return;
      if (frame.type === 'activity') {
        activityNote = frame.text || '';
        showRun();
        return;
      }
      if (frame.type === 'tool') {
        const id = frame.toolCallId || `${frame.runId || ''}:${frame.name || 'tool'}`;
        const prev = tools.get(id) || {};
        tools.set(id, {
          name: frame.name || prev.name || 'tool',
          phase: frame.phase || prev.phase || 'start',
          command: frame.command || prev.command || '',
        });
        showRun();
        if (frame.phase === 'result') finishRunIfIdle();
        return;
      }
      if (frame.type === 'lifecycle') {
        for (const item of tools.values()) item.phase = 'result';
        finishRunIfIdle();
        return;
      }
      if (frame.type !== 'chat') return;
      if (frame.state === 'delta' && frame.text) {
        let last = messages[messages.length - 1];
        if (!last || !last.streaming) {
          last = { who: 'them', text: '', streaming: true, time: '' };
          messages.push(last);
        }
        last.text = frame.snapshot ? frame.text : `${last.text}${frame.text}`;
        stickToBottom = nearBottom();
        showRun();
        paintThread();
      }
      if (frame.state === 'final' || frame.state === 'error' || frame.state === 'aborted') {
        loadHistory(true).catch(() => {}).finally(() => finishRunIfIdle());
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
    if (unseenHere) {
      unseenHere = false;
      paintTitle();
    }
    if (messages.some((message) => message.streaming)) return;
    if (!live || live.readyState !== WebSocket.OPEN) connectLive();
    loadHistory(true).catch(() => {});
  }

  function currentSession() {
    return currentAgent()?.sessionKey || '';
  }

  plus.addEventListener('click', () => pickImage.click());
  pickImage.addEventListener('change', () => { void addFiles(pickImage.files); pickImage.value = ''; });
  pendingEl.addEventListener('click', (event) => {
    const index = event.target.closest('[data-remove]')?.dataset.remove;
    if (index == null) return;
    pending.splice(Number(index), 1);
    paintPending();
  });
  input.addEventListener('input', fitInput);
  thread.addEventListener('scroll', () => { stickToBottom = nearBottom(); });

  composer.addEventListener('submit', async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text && pending.length === 0) return;
    sendBtn.disabled = true;
    const attachments = pending.splice(0);
    paintPending();
    input.value = '';
    fitInput();
    messages.push({
      who: 'me',
      text,
      images: attachments.filter((item) => item.kind === 'image').map((item) => item.dataUrl),
      files: attachments.filter((item) => item.kind !== 'image').map((item) => ({ name: item.name })),
      time: '',
    });
    stickToBottom = true;
    showRun();
    paintThread();
    const res = await fetch('/api/send', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ agentId, text, attachments }),
    });
    const body = await res.json();
    if (!body.ok) {
      hideRun();
      messages.push({ who: 'them', text: body.error || '没发出去', time: '' });
      paintThread();
    }
  });

  avatarBtn.addEventListener('click', () => { sheet.hidden = false; });
  document.getElementById('sheet-backdrop').addEventListener('click', () => { sheet.hidden = true; });
  agentList.addEventListener('click', async (event) => {
    const id = event.target.closest('[data-agent]')?.dataset.agent;
    if (!id || id === agentId) {
      sheet.hidden = true;
      return;
    }
    agentId = id;
    localStorage.setItem('qizi-phone-agent', agentId);
    if (unread.delete(agentId)) saveUnread();
    sheet.hidden = true;
    paintAvatar();
    paintAgents();
    messages = [];
    hideRun();
    paintThread();
    try { await loadHistory(); } catch (err) {
      thread.innerHTML = `<div class="status-line">${escapeHtml(err.message || '读取失败')}</div>`;
    }
  });

  pushBtn?.addEventListener('click', () => { void enablePush(); });
  document.addEventListener('pointerdown', armAlerts, { once: true });
  fitInput();
  new ResizeObserver(syncDock).observe(dock);
  boot().catch((err) => {
    thread.innerHTML = `<div class="status-line">${escapeHtml(err.message || '打不开')}</div>`;
  });
})();
