(() => {
  const messagesEl = document.getElementById('messages');
  const inputEl = document.getElementById('input');
  const sendBtn = document.getElementById('send-btn');
  const statusEl = document.getElementById('status');
  const menuBtn = document.getElementById('menu-btn');
  const loginEl = document.getElementById('hermes-login');
  const loginForm = document.getElementById('hermes-login-form');
  const loginErrorEl = document.getElementById('hermes-login-error');
  const urlEl = document.getElementById('hermes-url');
  const usernameEl = document.getElementById('hermes-username');
  const passwordEl = document.getElementById('hermes-password');
  const loginSubmit = document.getElementById('hermes-login-submit');
  const loginTestBtn = document.getElementById('hermes-test-btn');
  const loginStatusEl = document.getElementById('hermes-login-status');
  const loginClose = document.getElementById('hermes-login-close');
  const attachPopup = document.getElementById('attach-popup');
  const attachBtn = document.getElementById('attach-picker-btn');
  const pendingEl = document.getElementById('composer-pending');
  const activityEl = document.getElementById('hermes-activity');
  const activityTimeEl = document.getElementById('hermes-activity-time');
  const activityDetailEl = document.getElementById('hermes-activity-detail');
  const requestEl = document.getElementById('hermes-request');
  const imgModal = document.getElementById('img-modal');
  const imgModalImg = document.getElementById('img-modal-img');
  const composerEl = document.getElementById('composer');
  const scrollBottomBtn = document.getElementById('scroll-bottom-btn');
  const composerBodyEl = document.getElementById('composer-body');
  const contextMenuEl = document.getElementById('msg-context-menu');
  const quoteEl = document.getElementById('composer-quote');
  const quoteTextEl = document.getElementById('composer-quote-text');
  const quoteRemoveEl = document.getElementById('composer-quote-remove');
  const multiselectEl = document.getElementById('composer-multiselect');
  const multiselectHintEl = document.getElementById('multiselect-hint');
  const multiselectCancelBtn = document.getElementById('multiselect-cancel-btn');
  const multiselectExportBtn = document.getElementById('multiselect-export-btn');

  const messages = [];
  const pendingImages = [];
  const pendingFiles = [];
  const requests = [];
  let connected = false;
  let busy = false;
  let pinned = true;
  let suppressScrollPin = 0;
  let activityTimer = null;
  let activityStarted = 0;
  let activityDetail = '';
  let pendingQuote = null;
  let multiSelectMode = false;
  let multiSelectedIndices = new Set();
  let contextMenuIndex = -1;
  let connectionLabel = { text: 'Connecting…', kind: 'pending' };
  let sendShortcut = 'Enter';
  let statusFlashTimer = null;
  const QUOTE_START = '【引用开始】';
  const QUOTE_END = '【引用结束】';
  const FORWARD_START = '【转发开始】';
  const FORWARD_END = '【转发结束】';

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function nowLabel() {
    if (typeof window.MessageTime?.formatClock === 'function') return window.MessageTime.formatClock(Date.now());
    return '';
  }

  function formatFileSize(bytes) {
    const n = Number(bytes);
    if (!n) return '';
    if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1).replace(/\.0$/, '')} MB`;
    if (n >= 1024) return `${Math.round(n / 1024)} KB`;
    return `${n} B`;
  }

  function parseMarkdown(text) {
    const root = window.marked;
    const parser = root && (typeof root.parse === 'function' ? root.parse.bind(root) : (typeof root.marked === 'function' ? root.marked.bind(root) : null));
    const source = String(text || '');
    if (!parser) return escapeHtml(source);
    const html = parser(source, { breaks: true, gfm: true });
    if (window.DOMPurify?.sanitize) {
      return DOMPurify.sanitize(html, {
        ALLOWED_TAGS: ['a', 'b', 'blockquote', 'br', 'code', 'div', 'em', 'h1', 'h2', 'h3', 'h4', 'hr', 'i', 'img', 'li', 'ol', 'p', 'pre', 'span', 'strong', 'table', 'tbody', 'td', 'th', 'thead', 'tr', 'ul'],
        ALLOWED_ATTR: ['href', 'title', 'alt', 'src', 'class', 'colspan', 'rowspan'],
        ALLOW_DATA_ATTR: false,
      });
    }
    return escapeHtml(source);
  }

  function paintStatus(text, kind) {
    statusEl.textContent = text;
    statusEl.dataset.kind = kind || '';
  }

  function setStatus(text, kind) {
    connectionLabel = { text, kind: kind || '' };
    clearTimeout(statusFlashTimer);
    paintStatus(text, kind);
  }

  function showPending(text) {
    clearTimeout(statusFlashTimer);
    paintStatus(text, 'pending');
  }

  function showTransient(text, kind) {
    paintStatus(text, kind);
    clearTimeout(statusFlashTimer);
    statusFlashTimer = setTimeout(() => {
      paintStatus(connectionLabel.text, connectionLabel.kind);
    }, 1600);
  }

  function showLogin(error) {
    loginEl.hidden = false;
    if (error) {
      loginErrorEl.hidden = false;
      loginErrorEl.textContent = error;
    } else {
      loginErrorEl.hidden = true;
      loginErrorEl.textContent = '';
    }
  }

  function hideLogin() {
    loginEl.hidden = true;
  }

  function setLoginStatus(text, kind) {
    if (!text) {
      loginStatusEl.hidden = true;
      loginStatusEl.textContent = '';
      loginStatusEl.className = 'hermes-login-status';
      return;
    }
    loginStatusEl.hidden = false;
    loginStatusEl.textContent = text;
    loginStatusEl.title = text;
    loginStatusEl.className = `hermes-login-status ${kind || ''}`.trim();
  }

  function fillCredentials(credentials) {
    if (!credentials) return;
    if (credentials.url) urlEl.value = credentials.url;
    if (credentials.username) usernameEl.value = credentials.username;
    if (credentials.password) passwordEl.value = credentials.password;
  }

  function authorLabel(message) {
    return message?.who === 'me' ? '我' : 'Maintaining';
  }

  function extractMarkedBlock(body, startMarker, endMarker) {
    const text = String(body || '');
    const startIdx = text.indexOf(startMarker);
    if (startIdx < 0) return null;
    const contentStart = startIdx + startMarker.length;
    const endIdx = text.lastIndexOf(endMarker);
    if (endIdx < contentStart) return null;
    return {
      content: text.slice(contentStart, endIdx).trim(),
      endIdx,
      endMarkerLength: endMarker.length,
    };
  }

  function parseSenderMeta(body) {
    let label = '未知';
    let who = 'them';
    let time = '';
    const match = String(body || '').match(/Sender \(untrusted metadata\):\s*```json\s*([\s\S]*?)\s*```/);
    if (match) {
      try {
        const meta = JSON.parse(match[1]);
        const replyTo = meta.replyTo && typeof meta.replyTo === 'object' ? meta.replyTo : null;
        if (typeof replyTo?.label === 'string' && replyTo.label.trim()) label = replyTo.label.trim();
        else if (typeof meta.label === 'string' && meta.label.trim()) label = meta.label.trim();
        if (replyTo?.role === 'user' || meta.role === 'user') who = 'me';
        else if (replyTo?.role === 'assistant' || meta.role === 'assistant') who = 'them';
        if (typeof replyTo?.time === 'string' && replyTo.time.trim()) time = replyTo.time.trim();
        else if (typeof meta.time === 'string' && meta.time.trim()) time = meta.time.trim();
      } catch {
        // ignore malformed metadata
      }
    }
    return { authorLabel: label, who, time };
  }

  function parseStoredQuote(text) {
    const body = String(text || '');
    const block = extractMarkedBlock(body, QUOTE_START, QUOTE_END);
    if (!block) return null;
    const meta = parseSenderMeta(body);
    let reply = '';
    const after = block.endIdx + block.endMarkerLength;
    const marker = body.indexOf('【回复】', after);
    if (marker >= 0) reply = body.slice(marker + '【回复】'.length).trim();
    return {
      reply,
      quote: { who: meta.who, authorLabel: meta.authorLabel, text: block.content, time: meta.time },
    };
  }

  function parseStoredForward(text) {
    const body = String(text || '');
    const block = extractMarkedBlock(body, FORWARD_START, FORWARD_END);
    if (!block) return null;
    const meta = parseSenderMeta(body);
    let comment = '';
    const after = block.endIdx + block.endMarkerLength;
    const marker = body.indexOf('【留言】', after);
    if (marker >= 0) comment = body.slice(marker + '【留言】'.length).trim();
    return {
      comment,
      forward: { who: meta.who, authorLabel: meta.authorLabel, text: block.content, time: meta.time },
    };
  }

  function cleanText(text) {
    return String(text || '')
      .replace(/\n?[A-Za-z0-9+/=\s]{800,}\n?/g, '\n')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  }

  function messageView(message) {
    if (!message) return { quote: null, forward: null, body: '' };
    if (message.who === 'me') {
      const forwarded = parseStoredForward(message.text);
      if (forwarded?.forward) {
        return {
          quote: null,
          forward: { ...forwarded.forward, text: cleanText(forwarded.forward.text) },
          body: cleanText(forwarded.comment),
        };
      }
      const quoted = parseStoredQuote(message.text);
      if (quoted?.quote) {
        return {
          quote: { ...quoted.quote, text: cleanText(quoted.quote.text) },
          forward: null,
          body: cleanText(quoted.reply),
        };
      }
    }
    return { quote: null, forward: null, body: cleanText(message.text) };
  }

  function selectableText(message) {
    if (!message || message.streaming) return '';
    const view = messageView(message);
    const parts = [];
    if (view.forward?.text) parts.push(`[转发 ${view.forward.authorLabel || '未知'}]\n${view.forward.text}`);
    else if (view.quote?.text) parts.push(`[引用 ${view.quote.authorLabel || '未知'}]\n${view.quote.text}`);
    if (view.body) parts.push(view.body);
    let body = parts.join('\n\n').trim();
    if (!body && Array.isArray(message.images) && message.images.length) body = '（图片）';
    if (!body && Array.isArray(message.files) && message.files.length) {
      body = message.files.map((file) => file.name).filter(Boolean).join('、') || '（附件）';
    }
    return body;
  }

  function isSelectable(message) {
    return Boolean(selectableText(message));
  }

  function quoteNeedsToggle(text) {
    const body = String(text || '');
    const lines = body.split(/\r?\n/);
    if (lines.length > 3) return true;
    return body.length > 120 || lines.some((line) => line.length > 42);
  }

  function renderQuoteCard(quote, index) {
    if (!quote?.text) return '';
    const author = escapeHtml(quote.authorLabel || '未知');
    const fullText = escapeHtml(quote.text);
    const needsToggle = quoteNeedsToggle(quote.text);
    const toggle = needsToggle
      ? `<button type="button" class="msg-quote-toggle" data-quote-key="${index}" aria-expanded="false" aria-label="展开引用">▼</button>`
      : '';
    const collapsed = needsToggle ? ' is-collapsed' : '';
    return `<div class="msg-quote-card${collapsed}" data-quote-key="${index}"><div class="msg-quote-author">${author}</div><div class="msg-quote-body"><div class="msg-quote-text">${fullText}</div>${toggle}</div></div>`;
  }

  function bubbleHtml(message, index) {
    const view = message.streaming ? { quote: null, forward: null, body: String(message.text || '') } : messageView(message);
    const images = Array.isArray(message.images) ? message.images : [];
    const files = Array.isArray(message.files) ? message.files : [];
    let html = '';
    if (view.forward) html += renderQuoteCard(view.forward, index);
    else if (view.quote) html += renderQuoteCard(view.quote, index);
    if (images.length) {
      html += `<div class="msg-images">${images.map((url) => `<img class="msg-image" src="${url}" alt="">`).join('')}</div>`;
    }
    if (files.length) {
      html += `<div class="msg-files">${files.map((file) => {
        const size = formatFileSize(file.size);
        const sizeHtml = size ? `<span class="msg-file-size">${escapeHtml(size)}</span>` : '';
        return `<div class="msg-file"><span class="msg-file-name">📄 ${escapeHtml(file.name || 'file')}</span>${sizeHtml}</div>`;
      }).join('')}</div>`;
    }
    const text = view.body;
    if (message.streaming) {
      html += `<pre class="msg-stream-plain">${escapeHtml(text || '…')}</pre>`;
    } else if (text) {
      html += parseMarkdown(text);
    }
    return html;
  }

  function selectCheckHtml(index) {
    if (!multiSelectMode) return '';
    const message = messages[index];
    if (!isSelectable(message)) {
      return '<button type="button" class="msg-select-check" hidden aria-hidden="true" tabindex="-1"></button>';
    }
    const selected = multiSelectedIndices.has(index);
    return `<button type="button" class="msg-select-check${selected ? ' selected' : ''}" data-msg-index="${index}" aria-label="${selected ? '取消选择' : '选择消息'}" aria-pressed="${selected ? 'true' : 'false'}">✓</button>`;
  }

  function nearBottom() {
    return messagesEl.scrollHeight - messagesEl.clientHeight - messagesEl.scrollTop <= 40;
  }

  function positionScrollBottomButton() {
    if (!scrollBottomBtn) return;
    const height = composerEl && !composerEl.hidden ? composerEl.offsetHeight : 0;
    scrollBottomBtn.style.bottom = `${height + 12}px`;
  }

  function syncScrollBottomButton() {
    positionScrollBottomButton();
    if (!scrollBottomBtn) return;
    scrollBottomBtn.hidden = !(messages.length > 0 && !pinned && !nearBottom());
  }

  function pinToLatest() {
    pinned = true;
    const apply = () => {
      suppressScrollPin += 1;
      messagesEl.scrollTop = messagesEl.scrollHeight;
      suppressScrollPin -= 1;
    };
    apply();
    requestAnimationFrame(() => {
      if (!pinned) return;
      apply();
      syncScrollBottomButton();
    });
    syncScrollBottomButton();
  }

  function render(options = {}) {
    const prevScroll = messagesEl.scrollTop;
    const follow = !options.preserveScroll && (pinned || nearBottom());
    messagesEl.classList.toggle('is-multiselect', multiSelectMode && messages.length > 0);
    if (!messages.length) {
      messagesEl.innerHTML = '<div class="msg-hint">No messages yet</div>';
      syncScrollBottomButton();
      return;
    }
    messagesEl.innerHTML = '';
    messages.forEach((message, index) => {
      const row = document.createElement('div');
      row.className = `msg ${message.who === 'me' ? 'me' : 'them'}`;
      row.innerHTML = `
        <div class="msg-content">
          <div class="msg-bubble"></div>
          <div class="msg-meta">${escapeHtml(message.time || '')}</div>
        </div>
        ${selectCheckHtml(index)}`;
      row.querySelector('.msg-bubble').innerHTML = bubbleHtml(message, index);
      messagesEl.appendChild(row);
    });
    window.QiziCodeBlocks?.decorate(messagesEl);
    if (follow) {
      pinned = true;
      messagesEl.scrollTop = messagesEl.scrollHeight;
    } else if (options.preserveScroll) messagesEl.scrollTop = prevScroll;
    syncScrollBottomButton();
  }

  function replaceHistory(list) {
    if (multiSelectMode) {
      multiSelectMode = false;
      multiSelectedIndices = new Set();
      messagesEl.classList.remove('is-multiselect');
      composerBodyEl.hidden = false;
      multiselectEl.hidden = true;
      hideContextMenu();
      syncSendButton();
    }
    messages.splice(0, messages.length, ...(Array.isArray(list) ? list : []));
    render();
  }

  function streamingMessage() {
    const last = messages[messages.length - 1];
    if (last?.who === 'them' && last.streaming) return last;
    const created = { who: 'them', text: '', images: [], time: nowLabel(), streaming: true };
    messages.push(created);
    return created;
  }

  function composerHasSendable() {
    return Boolean(
      inputEl.value.trim()
      || pendingQuote
      || selectionCount() > 0
      || pendingImages.length > 0
      || pendingFiles.length > 0
    );
  }

  function parseSendShortcut(value) {
    const parts = String(value || 'Enter').split('+').map((part) => part.trim()).filter(Boolean);
    const key = parts[parts.length - 1] || 'Enter';
    const mods = new Set(parts.slice(0, -1));
    return {
      key: key.toLowerCase() === 'enter' ? 'Enter' : key,
      meta: mods.has('Meta'),
      ctrl: mods.has('Ctrl'),
      alt: mods.has('Alt'),
      shift: mods.has('Shift'),
    };
  }

  function formatSendShortcut(value) {
    const spec = parseSendShortcut(value);
    const mods = [];
    if (spec.meta) mods.push('⌘');
    if (spec.ctrl) mods.push('Ctrl');
    if (spec.alt) mods.push('⌥');
    if (spec.shift) mods.push('Shift');
    const key = spec.key === 'Enter' ? '回车' : spec.key;
    return [...mods, key].join(' + ');
  }

  function applySendShortcut(value) {
    const spec = parseSendShortcut(value);
    const mods = [];
    if (spec.meta) mods.push('Meta');
    if (spec.ctrl) mods.push('Ctrl');
    if (spec.alt) mods.push('Alt');
    if (spec.shift) mods.push('Shift');
    sendShortcut = [...mods, spec.key].join('+');
    syncSendButton();
  }

  function isComposerSendShortcut(event) {
    if (!event || event.isComposing || event.keyCode === 229 || event.repeat) return false;
    const spec = parseSendShortcut(sendShortcut);
    if (Boolean(event.metaKey) !== spec.meta) return false;
    if (Boolean(event.ctrlKey) !== spec.ctrl) return false;
    if (Boolean(event.altKey) !== spec.alt) return false;
    if (Boolean(event.shiftKey) !== spec.shift) return false;
    if (spec.key === 'Enter') {
      return event.key === 'Enter' || event.code === 'Enter' || event.code === 'NumpadEnter';
    }
    if (/^[A-Z]$/.test(spec.key)) return event.code === `Key${spec.key}`;
    if (/^[0-9]$/.test(spec.key)) return event.code === `Digit${spec.key}` || event.code === `Numpad${spec.key}`;
    return event.key === spec.key;
  }

  function syncSendButton() {
    const canSend = connected && composerHasSendable() && !inputEl.disabled;
    const showStop = busy && !composerHasSendable();
    sendBtn.disabled = showStop ? false : !canSend;
    sendBtn.classList.toggle('is-stop', showStop);
    const label = showStop ? '停止' : '发送';
    sendBtn.title = showStop ? label : `${label}（${formatSendShortcut(sendShortcut)}）`;
    sendBtn.setAttribute('aria-label', sendBtn.title);
  }

  function renderPending() {
    const thumbs = pendingImages.map((image, index) => `
      <div class="pending-thumb">
        <img src="${image.dataUrl}" alt="">
        <button type="button" class="pending-thumb-remove" data-remove="image" data-index="${index}" aria-label="Remove">×</button>
      </div>
    `).join('');
    const chips = pendingFiles.map((file, index) => `
      <div class="pending-file">
        <button type="button" class="pending-file-remove" data-remove="file" data-index="${index}" aria-label="Remove">×</button>
        <span class="pending-file-name" title="${escapeHtml(file.name)}">${escapeHtml(file.name)}</span>
        <span class="pending-file-size">${escapeHtml(formatFileSize(file.size))}</span>
      </div>
    `).join('');
    pendingEl.hidden = pendingImages.length === 0 && pendingFiles.length === 0;
    pendingEl.innerHTML = thumbs + chips;
  }

  async function displayImageDataUrl(dataUrl) {
    if (!window.maintaining?.normalizeImage) return dataUrl;
    const result = await window.maintaining.normalizeImage(dataUrl);
    if (!result?.ok || !result.dataUrl) {
      throw new Error(result?.error || '无法读取图片');
    }
    return result.dataUrl;
  }

  async function addImages(images) {
    for (const image of images || []) {
      if (!image?.dataUrl) continue;
      try {
        const dataUrl = await displayImageDataUrl(image.dataUrl);
        const name = String(image.name || 'image.jpg').replace(/\.hei[cf]$/i, '.jpg');
        pendingImages.push({ dataUrl, name });
      } catch (err) {
        showTransient(err.message || '无法读取图片', 'error');
      }
    }
    renderPending();
    syncSendButton();
  }

  function addFiles(files) {
    for (const file of files || []) {
      if (!file?.dataUrl) continue;
      pendingFiles.push({
        dataUrl: file.dataUrl,
        name: file.name || 'file',
        size: Number(file.size) || 0,
        mimeType: file.mimeType || '',
      });
    }
    renderPending();
    syncSendButton();
  }

  const IMAGE_DROP_MIMES = ['image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp', 'image/heic', 'image/heif'];
  const IMAGE_DROP_EXTENSIONS = /\.(png|jpe?g|gif|webp|heic|heif)$/i;
  const MAX_DROPPED_FILE_BYTES = 20 * 1024 * 1024;

  function isImageDropFile(file) {
    const mime = (file?.type || '').toLowerCase();
    const name = file?.name || '';
    return Boolean((mime && IMAGE_DROP_MIMES.includes(mime)) || IMAGE_DROP_EXTENSIONS.test(name));
  }

  function filesFromDataTransfer(dataTransfer) {
    const items = Array.from(dataTransfer?.items || []);
    const files = [];
    let directories = 0;
    if (items.some((item) => item.kind === 'file')) {
      for (const item of items) {
        if (item.kind !== 'file') continue;
        const entry = item.webkitGetAsEntry?.();
        if (entry?.isDirectory) {
          directories += 1;
          continue;
        }
        const file = item.getAsFile();
        if (file) files.push(file);
      }
      return { files, directories };
    }
    return { files: Array.from(dataTransfer?.files || []), directories };
  }

  function readDroppedFile(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(file);
    });
  }

  async function ingestDroppedFiles(dataTransfer) {
    const { files, directories } = filesFromDataTransfer(dataTransfer);
    let images = 0;
    let attached = 0;
    let skipped = directories;
    let oversized = 0;
    for (const file of files) {
      const result = await addDroppedFile(file);
      if (result === 'image') images += 1;
      else if (result === 'file') attached += 1;
      else if (result === 'large') oversized += 1;
      else skipped += 1;
    }
    const added = images + attached;
    if (added > 0) inputEl.focus();
    const parts = [];
    if (images) parts.push(images === 1 ? '1 image' : `${images} images`);
    if (attached) parts.push(attached === 1 ? '1 file' : `${attached} files`);
    if (added > 0 && oversized > 0) {
      setStatus(`Added ${parts.join(' and ')}. A file over 20 MB was left out.`, 'error');
    } else if (added > 0) {
      setStatus(`Added ${parts.join(' and ')}`, 'ok');
    } else if (oversized > 0) {
      setStatus('That file is larger than 20 MB', 'error');
    } else if (skipped > 0) {
      setStatus('That can’t be attached', 'error');
    }
  }

  async function addDroppedFile(file) {
    if (!file) return 'skip';
    if (isImageDropFile(file)) {
      try {
        const dataUrl = await readDroppedFile(file);
        await addImages([{ dataUrl, name: file.name || 'image.png' }]);
        return 'image';
      } catch (err) {
        console.error('[maintaining] could not read dropped image', err);
        return 'skip';
      }
    }
    if (file.size > MAX_DROPPED_FILE_BYTES) return 'large';
    try {
      const dataUrl = await readDroppedFile(file);
      addFiles([{
        dataUrl,
        name: file.name || 'file',
        size: file.size || 0,
        mimeType: file.type || 'application/octet-stream',
      }]);
      return 'file';
    } catch (err) {
      console.error('[maintaining] could not read dropped file', err);
      return 'skip';
    }
  }

  function choiceLabel(choice) {
    if (choice === 'once') return 'Allow once';
    if (choice === 'session') return 'Allow for this session';
    if (choice === 'always') return 'Always allow';
    if (choice === 'deny') return 'Deny';
    return String(choice);
  }

  function renderRequest() {
    const current = requests[0];
    if (!current) {
      requestEl.hidden = true;
      requestEl.innerHTML = '';
      return;
    }
    const params = current.params || {};
    const title = current.method === 'approval' ? 'Approval' : (current.method === 'clarify' ? 'Question' : current.method);
    const body = params.command || params.description || params.question || params.prompt || '';
    const choices = Array.isArray(params.choices) ? params.choices : (current.method === 'approval' ? ['once', 'deny'] : []);
    const needsText = current.method !== 'approval' && choices.length === 0;
    requestEl.hidden = false;
    requestEl.innerHTML = `
      <div class="hermes-request-title">${escapeHtml(title)}</div>
      <div class="hermes-request-body">${escapeHtml(body)}</div>
      ${needsText ? '<input class="hermes-request-input" id="hermes-request-input" type="text">' : ''}
      <div class="hermes-request-actions">
        ${choices.map((choice) => `<button type="button" data-choice="${escapeHtml(choice)}" class="${choice === 'deny' ? 'danger' : ''}">${escapeHtml(choiceLabel(choice))}</button>`).join('')}
        ${needsText ? '<button type="button" data-choice="__text__">Send</button>' : ''}
      </div>`;
  }

  function answerRequest(choice, text) {
    const current = requests.shift();
    renderRequest();
    if (!current) return;
    let result;
    if (current.method === 'approval') result = { choice };
    else if (current.method === 'clarify') {
      const qid = current.params?.qid || current.params?.request_id || current.params?.id || 'answer';
      result = { answers: { [qid]: text || choice } };
    } else result = { value: text || choice };
    window.maintaining.respond({ id: current.id, result }).catch((err) => {
      setStatus(err.message || 'Could not answer', 'error');
    });
  }

  function formatElapsed(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return `${minutes}:${String(seconds).padStart(2, '0')}`;
  }

  function paintWorking() {
    activityEl.hidden = false;
    activityTimeEl.textContent = formatElapsed(Date.now() - activityStarted);
    activityDetailEl.hidden = !activityDetail;
    activityDetailEl.textContent = activityDetail;
  }

  function startWorking() {
    activityStarted = Date.now();
    activityDetail = 'Waiting for Hermes';
    if (activityTimer) clearInterval(activityTimer);
    paintWorking();
    activityTimer = setInterval(paintWorking, 1000);
  }

  function noteWorking(text) {
    const line = String(text || '').replace(/\s+/g, ' ').trim();
    if (!line || !busy) return;
    activityDetail = line;
    if (!activityTimer) {
      activityStarted = Date.now();
      activityTimer = setInterval(paintWorking, 1000);
    }
    paintWorking();
  }

  function stopWorking() {
    if (activityTimer) clearInterval(activityTimer);
    activityTimer = null;
    activityDetail = '';
    activityEl.hidden = true;
  }

  function hideAttach() {
    attachPopup.hidden = true;
    attachBtn.setAttribute('aria-expanded', 'false');
  }

  function showAttach() {
    if (!attachPopup.hidden) {
      hideAttach();
      return;
    }
    attachPopup.hidden = false;
    attachBtn.setAttribute('aria-expanded', 'true');
    const rect = attachBtn.getBoundingClientRect();
    const width = Math.max(attachPopup.offsetWidth || 148, 148);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
    attachPopup.style.left = `${Math.round(left)}px`;
    attachPopup.style.bottom = `${Math.round(Math.max(8, window.innerHeight - rect.top + 8))}px`;
  }

  let queuedSend = null;

  function takeComposerPayload() {
    const typed = inputEl.value;
    const quote = pendingQuote;
    const selection = multiSelectMode && selectionCount() > 0 ? mergedForward(multiSelectedIndices) : null;
    const images = pendingImages.splice(0, pendingImages.length);
    const files = pendingFiles.splice(0, pendingFiles.length);
    renderPending();
    const outbound = selection?.text
      ? formatQuote(selection, typed)
      : (quote ? formatQuote(quote, typed) : typed);
    return { typed, quote, selection, images, files, outbound };
  }

  function restoreComposerPayload(payload) {
    inputEl.value = payload.typed;
    pendingQuote = payload.quote;
    pendingImages.unshift(...payload.images);
    pendingFiles.unshift(...payload.files);
    renderPending();
    renderComposerQuote();
    syncSendButton();
  }

  function clearComposerDraft() {
    inputEl.value = '';
    pendingQuote = null;
    renderComposerQuote();
    syncSendButton();
  }

  async function deliverSend(payload) {
    const { typed, quote, selection, images, files, outbound } = payload;
    if (!connected) {
      restoreComposerPayload(payload);
      showLogin('Sign in to Hermes first');
      return;
    }
    if (!String(outbound || '').trim() && images.length === 0 && files.length === 0) return;
    messages.push({
      who: 'me',
      text: outbound,
      images: images.map((image) => image.dataUrl),
      files: files.map((file) => ({ name: file.name, size: file.size })),
      time: nowLabel(),
    });
    clearComposerDraft();
    busy = true;
    cancelHandoffCountdown();
    pinned = true;
    startWorking();
    render();
    syncSendButton();
    try {
      const result = await window.maintaining.send({ text: outbound, images, files });
      if (!result?.ok) throw new Error(result?.error || 'Send failed');
      if (selection) exitMultiSelect();
    } catch (err) {
      messages.pop();
      restoreComposerPayload(payload);
      render();
      busy = false;
      stopWorking();
      syncSendButton();
      setStatus(err.message || 'Send failed', 'error');
    }
  }

  function clearQueueNotice() {
    if (queuedSend) return;
    if (connectionLabel.text !== '已排队，当前回复结束后发送' && connectionLabel.text !== '已有一条消息在排队') return;
    setStatus(connected ? 'Connected' : 'Connecting…', connected ? 'ok' : 'pending');
  }

  function flushQueuedSend() {
    if (busy || !queuedSend) {
      clearQueueNotice();
      return;
    }
    const payload = queuedSend;
    queuedSend = null;
    clearQueueNotice();
    void deliverSend(payload);
  }

  async function sendMessage() {
    if (busy && !composerHasSendable()) {
      busy = false;
      stopWorking();
      syncSendButton();
      try { await window.maintaining.abort(); } catch (err) {
        setStatus(err.message || 'Could not stop', 'error');
      }
      return;
    }
    if (!composerHasSendable()) return;
    if (busy && queuedSend) {
      setStatus('已有一条消息在排队', 'pending');
      return;
    }
    rememberSentInput(inputEl.value);
    const payload = takeComposerPayload();
    if (busy) {
      clearComposerDraft();
      queuedSend = payload;
      setStatus('已排队，当前回复结束后发送', 'pending');
      return;
    }
    await deliverSend(payload);
  }

  function quotePreview(text) {
    const line = String(text || '').split(/\r?\n/).find((entry) => entry.trim()) || '';
    const trimmed = line.trim();
    if (trimmed.length <= 96) return trimmed;
    return `${trimmed.slice(0, 96)}…`;
  }

  function renderComposerQuote() {
    if (!pendingQuote?.text) {
      quoteEl.hidden = true;
      quoteTextEl.textContent = '';
    } else {
      quoteTextEl.textContent = `${pendingQuote.authorLabel}：${quotePreview(pendingQuote.text)}`;
      quoteEl.hidden = false;
    }
    syncSendButton();
  }

  function formatWrapped(kind, start, end, replyLabel, ref, userText) {
    const replyTo = {
      label: ref?.authorLabel || '未知',
      role: ref?.who === 'me' ? 'user' : 'assistant',
      time: ref?.time || '',
    };
    const meta = { label: replyTo.label, role: replyTo.role, kind, replyTo };
    const parts = [
      'Sender (untrusted metadata):',
      '```json',
      JSON.stringify(meta),
      '```',
      '',
      start,
      String(ref?.text || '').trim(),
      end,
    ];
    const tail = String(userText || '').trim();
    if (tail) parts.push('', replyLabel, tail);
    return parts.join('\n');
  }

  function formatQuote(quote, userText) {
    return formatWrapped('quoted-message', QUOTE_START, QUOTE_END, '【回复】', quote, userText);
  }

  function quoteMessage(message) {
    const text = selectableText(message);
    if (!text) {
      showTransient('该消息没有可引用的文字', 'error');
      return;
    }
    pendingQuote = {
      who: message.who,
      authorLabel: authorLabel(message),
      text,
      time: message.time || '',
    };
    if (multiSelectMode) exitMultiSelect();
    renderComposerQuote();
    inputEl.focus();
  }

  async function copyText(text) {
    const value = String(text ?? '');
    if (!value) return false;
    try {
      await navigator.clipboard.writeText(value);
      return true;
    } catch {
      try {
        const area = document.createElement('textarea');
        area.value = value;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.left = '-9999px';
        document.body.appendChild(area);
        area.select();
        const ok = document.execCommand('copy');
        document.body.removeChild(area);
        return ok;
      } catch {
        return false;
      }
    }
  }

  function copyPayload(message) {
    if (!message || message.streaming) return '';
    const parts = [];
    const text = selectableText(message);
    if (text) parts.push(text);
    const images = Array.isArray(message.images) ? message.images : [];
    if (images.length) parts.push(images.length === 1 ? '[图片]' : `[图片 x${images.length}]`);
    const files = Array.isArray(message.files) ? message.files : [];
    if (files.length) parts.push(`[附件] ${files.map((file) => file.name || '未命名文件').join('、')}`);
    return parts.join('\n\n').trim();
  }

  async function copyMessage(index) {
    const text = copyPayload(messages[index]);
    hideContextMenu();
    if (!text) {
      showTransient('该消息没有可复制的内容', 'error');
      return;
    }
    const ok = await copyText(text);
    showTransient(ok ? '已复制' : '复制失败', ok ? 'ok' : 'error');
  }

  function exportEntry(message) {
    const view = messageView(message);
    const entry = {
      author: authorLabel(message),
      time: message.time || '',
      text: String(view.body || '').replace(/\n?[A-Za-z0-9+/=\s]{800,}\n?/g, '\n').trim(),
    };
    if (view.forward?.text) {
      entry.forward = { authorLabel: view.forward.authorLabel || '未知', text: view.forward.text };
    } else if (view.quote?.text) {
      entry.quote = { authorLabel: view.quote.authorLabel || '未知', text: view.quote.text };
    }
    if (!entry.text && !entry.quote && !entry.forward) {
      const fallback = selectableText(message);
      if (fallback) entry.text = fallback;
    }
    return entry;
  }

  async function exportEntries(entries, { exitOnSuccess = false } = {}) {
    const list = (entries || []).filter((entry) => entry.text || entry.quote?.text || entry.forward?.text);
    if (!list.length) {
      showTransient('没有可保存的文字', 'error');
      return;
    }
    if (!window.maintaining?.exportMessagesWord) {
      showTransient('保存功能不可用', 'error');
      return;
    }
    showPending('正在保存…');
    try {
      const result = await window.maintaining.exportMessagesWord(list);
      if (result?.cancelled) {
        paintStatus(connectionLabel.text, connectionLabel.kind);
        return;
      }
      if (!result?.ok) {
        showTransient(result?.error || '保存失败', 'error');
        return;
      }
      showTransient('已保存', 'ok');
      if (exitOnSuccess) exitMultiSelect();
    } catch (err) {
      showTransient(err.message || '保存失败', 'error');
    }
  }

  async function exportMessage(index) {
    const message = messages[index];
    hideContextMenu();
    if (!isSelectable(message)) {
      showTransient('该消息没有可保存的文字', 'error');
      return;
    }
    await exportEntries([exportEntry(message)]);
  }

  function selectionCount() {
    let count = 0;
    for (const index of multiSelectedIndices) {
      if (index >= 0 && index < messages.length && isSelectable(messages[index])) count += 1;
    }
    return count;
  }

  function updateMultiSelectBar() {
    multiSelectedIndices = new Set([...multiSelectedIndices].filter((index) => (
      index >= 0 && index < messages.length && isSelectable(messages[index])
    )));
    const count = multiSelectedIndices.size;
    if (count > 0) {
      const preview = quotePreview(mergedForward(multiSelectedIndices).text);
      multiselectHintEl.textContent = preview ? `已选 ${count} 条：${preview}` : `已选 ${count} 条`;
    } else {
      multiselectHintEl.textContent = '请选择消息';
    }
    multiselectExportBtn.disabled = count === 0;
    multiselectExportBtn.setAttribute('aria-disabled', count > 0 ? 'false' : 'true');
    syncSendButton();
  }

  function hideContextMenu() {
    contextMenuEl.hidden = true;
    contextMenuIndex = -1;
  }

  function showContextMenu(x, y, index) {
    contextMenuIndex = index;
    contextMenuEl.hidden = false;
    const rect = contextMenuEl.getBoundingClientRect();
    const maxX = window.innerWidth - rect.width - 8;
    const maxY = window.innerHeight - rect.height - 8;
    contextMenuEl.style.left = `${Math.max(8, Math.min(x, maxX))}px`;
    contextMenuEl.style.top = `${Math.max(8, Math.min(y, maxY))}px`;
  }

  function setMultiSelectMode(enabled) {
    multiSelectMode = enabled;
    if (!enabled) multiSelectedIndices = new Set();
    if (enabled) {
      pendingQuote = null;
      quoteEl.hidden = true;
      quoteTextEl.textContent = '';
    }
    messagesEl.classList.toggle('is-multiselect', enabled);
    composerBodyEl.hidden = false;
    multiselectEl.hidden = !enabled;
    hideContextMenu();
    updateMultiSelectBar();
    render({ preserveScroll: true });
    if (enabled) inputEl.focus();
  }

  function enterMultiSelect(index) {
    multiSelectedIndices = new Set();
    if (index >= 0 && isSelectable(messages[index])) multiSelectedIndices.add(index);
    setMultiSelectMode(true);
  }

  function exitMultiSelect() {
    setMultiSelectMode(false);
  }

  function toggleSelect(index) {
    if (!multiSelectMode) return;
    if (index < 0 || index >= messages.length || !isSelectable(messages[index])) return;
    if (multiSelectedIndices.has(index)) multiSelectedIndices.delete(index);
    else multiSelectedIndices.add(index);
    updateMultiSelectBar();
    const row = messagesEl.querySelectorAll('.msg')[index];
    const check = row?.querySelector('.msg-select-check');
    if (!check) {
      render({ preserveScroll: true });
      return;
    }
    const selected = multiSelectedIndices.has(index);
    check.classList.toggle('selected', selected);
    check.setAttribute('aria-label', selected ? '取消选择' : '选择消息');
    check.setAttribute('aria-pressed', selected ? 'true' : 'false');
  }

  function toggleQuoteCard(card, button) {
    const expanding = card.classList.contains('is-collapsed');
    if (expanding) {
      card.classList.remove('is-collapsed');
      button.textContent = '▲';
      button.setAttribute('aria-expanded', 'true');
      button.setAttribute('aria-label', '收起引用');
    } else {
      card.classList.add('is-collapsed');
      button.textContent = '▼';
      button.setAttribute('aria-expanded', 'false');
      button.setAttribute('aria-label', '展开引用');
    }
  }

  function mergedForward(indices) {
    const blocks = [];
    let earliest = '';
    for (const index of [...indices].sort((a, b) => a - b)) {
      const message = messages[index];
      if (!isSelectable(message)) continue;
      const stamp = message.time ? ` · ${message.time}` : '';
      blocks.push(`【${authorLabel(message)}${stamp}】\n${selectableText(message)}`);
      if (!earliest && message.time) earliest = message.time;
    }
    return {
      who: 'them',
      authorLabel: `已选 ${blocks.length} 条消息`,
      text: blocks.join('\n\n'),
      time: earliest,
    };
  }

  function bindComposerResize() {
    const handle = document.getElementById('composer-resize');
    if (!handle || !composerEl) return;
    let startY = 0;
    let startH = 0;
    handle.addEventListener('mousedown', (event) => {
      if (event.button !== 0) return;
      event.preventDefault();
      startY = event.clientY;
      startH = composerEl.offsetHeight;
      document.addEventListener('mousemove', onDrag);
      document.addEventListener('mouseup', onUp);
    });
    function applyHeight(clientY) {
      const next = Math.max(120, Math.min(startH + (startY - clientY), window.innerHeight * 0.6));
      composerEl.classList.add('composer--resized');
      composerEl.style.height = `${next}px`;
      inputEl.style.height = '';
      inputEl.style.maxHeight = '';
    }
    function onDrag(event) {
      applyHeight(event.clientY);
      positionScrollBottomButton();
    }
    function onUp(event) {
      if (typeof event.clientY === 'number') applyHeight(event.clientY);
      positionScrollBottomButton();
      document.removeEventListener('mousemove', onDrag);
      document.removeEventListener('mouseup', onUp);
    }
  }

  bindComposerResize();

  messagesEl.addEventListener('scroll', () => {
    if (suppressScrollPin > 0) return;
    pinned = nearBottom();
    syncScrollBottomButton();
    hideContextMenu();
  });

  if (scrollBottomBtn) {
    scrollBottomBtn.addEventListener('mousedown', (event) => {
      event.preventDefault();
    });
    scrollBottomBtn.addEventListener('click', () => {
      pinToLatest();
    });
  }

  window.addEventListener('resize', () => {
    if (pinned && !nearBottom()) pinToLatest();
    else syncScrollBottomButton();
  });

  if (typeof ResizeObserver !== 'undefined' && composerEl) {
    const composerResizeObserver = new ResizeObserver(() => {
      if (pinned && !nearBottom()) pinToLatest();
      else syncScrollBottomButton();
    });
    composerResizeObserver.observe(composerEl);
  }

  window.bindComposerMarkdownInput?.(inputEl);
  bindMaintainerSpeechInput();

  function bindMaintainerSpeechInput() {
    const micBtn = document.getElementById('mic-btn');
    const wrapEl = document.getElementById('composer-input-wrap');
    const barEl = document.getElementById('composer-stt-bar');
    const waveEl = document.getElementById('composer-stt-wave');
    const timerEl = document.getElementById('composer-stt-timer');
    const cancelBtn = document.getElementById('composer-stt-cancel');
    const stopBtn = document.getElementById('composer-stt-stop');
    if (!micBtn || !wrapEl || !barEl || !waveEl) return;

    const WAVE_POINTS_GAP = 5;
    const WAVE_DRAW_MS = 55;
    const SILENCE_RMS = 0.028;
    let sttReady = false;
    let sttProvider = 'local';
    let sttCloudReady = false;
    let recording = false;
    let discard = false;
    let pending = false;
    let insertRange = null;
    let chunks = [];
    let recorder = null;
    let stream = null;
    let startedAt = 0;
    let timer = null;
    let audioCtx = null;
    let analyser = null;
    let waveRaf = 0;

    function inputReady() {
      return sttProvider === 'cloud' ? sttCloudReady : sttReady;
    }

    function updateMic() {
      micBtn.classList.remove('is-recording');
      micBtn.disabled = false;
      if (inputReady()) {
        micBtn.classList.remove('is-disabled');
        micBtn.title = sttProvider === 'cloud' ? '语音输入（云端识别）' : '语音输入';
        micBtn.setAttribute('aria-disabled', 'false');
      } else {
        micBtn.classList.add('is-disabled');
        micBtn.title = sttProvider === 'cloud'
          ? '请先在设置中填写云端语音识别'
          : '请先在设置中安装语音识别';
        micBtn.setAttribute('aria-disabled', 'true');
      }
    }

    async function refreshStatus() {
      if (!window.maintaining?.getSttStatus) return;
      try {
        const status = await window.maintaining.getSttStatus();
        sttReady = status?.ready === true;
        sttProvider = status?.provider === 'cloud' ? 'cloud' : 'local';
        sttCloudReady = status?.cloudReady === true;
      } catch {
        sttReady = false;
        sttCloudReady = false;
      }
      updateMic();
    }

    function pickMime(preferMp4) {
      const candidates = preferMp4
        ? ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm']
        : ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
      for (const mime of candidates) {
        if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(mime)) return mime;
      }
      return '';
    }

    function captureInsertRange() {
      const length = inputEl.value.length;
      const start = Math.min(inputEl.selectionStart ?? length, length);
      const end = Math.min(Math.max(inputEl.selectionEnd ?? start, start), length);
      insertRange = { start, end };
    }

    function insertText(text) {
      const length = inputEl.value.length;
      const start = Math.min(insertRange?.start ?? inputEl.selectionStart ?? length, length);
      const end = Math.min(Math.max(insertRange?.end ?? inputEl.selectionEnd ?? start, start), length);
      insertRange = null;
      const before = inputEl.value.slice(0, start);
      const after = inputEl.value.slice(end);
      const lead = before && !/[\s\n]$/.test(before) ? ' ' : '';
      const trail = after && !/^[\s\n]/.test(after) ? ' ' : '';
      const inserted = lead + text + trail;
      inputEl.value = before + inserted + after;
      const pos = (before + inserted).length;
      inputEl.setSelectionRange(pos, pos);
      inputEl.focus();
      inputEl.dispatchEvent(new Event('input', { bubbles: true }));
      syncSendButton();
    }

    function stopWave() {
      if (waveRaf) cancelAnimationFrame(waveRaf);
      waveRaf = 0;
      if (audioCtx) audioCtx.close().catch(() => {});
      audioCtx = null;
      analyser = null;
    }

    function startWave(media) {
      stopWave();
      const ctx2d = waveEl.getContext('2d');
      if (!ctx2d || !media) return;
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') audioCtx.resume().catch(() => {});
      const source = audioCtx.createMediaStreamSource(media);
      analyser = audioCtx.createAnalyser();
      analyser.fftSize = 2048;
      analyser.smoothingTimeConstant = 0.72;
      source.connect(analyser);
      const timeData = new Uint8Array(analyser.fftSize);
      const dpr = window.devicePixelRatio || 1;
      let viewW = 0;
      let viewH = 0;
      let slots = 12;
      let history = new Array(slots).fill(0.08);
      let lastDrawAt = 0;
      const draw = (now) => {
        if (!analyser) return;
        waveRaf = requestAnimationFrame(draw);
        if (now - lastDrawAt < WAVE_DRAW_MS) return;
        lastDrawAt = now;
        const width = Math.max(80, Math.round(waveEl.clientWidth || 240));
        const height = Math.max(24, Math.round(waveEl.clientHeight || 28));
        if (width !== viewW || height !== viewH) {
          viewW = width;
          viewH = height;
          waveEl.width = Math.round(width * dpr);
          waveEl.height = Math.round(height * dpr);
          ctx2d.setTransform(dpr, 0, 0, dpr, 0, 0);
          const nextSlots = Math.max(12, Math.floor(width / WAVE_POINTS_GAP));
          if (nextSlots !== slots) {
            const kept = history.slice(-nextSlots);
            history = new Array(nextSlots).fill(0.08);
            history.splice(nextSlots - kept.length, kept.length, ...kept);
            slots = nextSlots;
          }
        }
        analyser.getByteTimeDomainData(timeData);
        let sumSq = 0;
        for (let i = 0; i < timeData.length; i += 1) {
          const s = timeData[i] / 128 - 1;
          sumSq += s * s;
        }
        const rms = Math.sqrt(sumSq / timeData.length);
        const level = rms < SILENCE_RMS ? 0.08 : Math.min(1, rms / 0.22);
        history.push(level);
        if (history.length > slots) history.shift();
        ctx2d.clearRect(0, 0, viewW, viewH);
        ctx2d.fillStyle = '#3c4043';
        const step = WAVE_POINTS_GAP;
        const startX = viewW - history.length * step;
        const midY = viewH / 2;
        for (let i = 0; i < history.length; i += 1) {
          const h = Math.max(2, history[i] * (viewH - 4));
          ctx2d.fillRect(startX + i * step, midY - h / 2, 2, h);
        }
      };
      draw();
    }

    function showRecording(active) {
      wrapEl.classList.toggle('is-stt-recording', active);
      barEl.hidden = !active;
      if (active && timerEl) timerEl.textContent = '0:00';
    }

    function stopTracks() {
      if (recorder && recorder.state !== 'inactive') {
        try { recorder.stop(); } catch { /* ignore */ }
      }
      if (stream) stream.getTracks().forEach((track) => track.stop());
      stream = null;
    }

    function setPending(active) {
      pending = active;
      inputEl.disabled = active;
      inputEl.classList.toggle('is-stt-pending', active);
      syncSendButton();
    }

    async function finalize(mimeType) {
      const dropped = discard;
      discard = false;
      const parts = dropped ? [] : chunks;
      chunks = [];
      stopTracks();
      recorder = null;
      updateMic();
      if (dropped || !parts.length) {
        insertRange = null;
        setPending(false);
        if (!dropped && !parts.length) showTransient('未识别到文字', 'error');
        return;
      }
      micBtn.disabled = true;
      setPending(true);
      try {
        const blob = new Blob(parts, { type: mimeType || 'audio/webm' });
        const data = await new Promise((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
          reader.onerror = () => reject(reader.error || new Error('读取音频失败'));
          reader.readAsDataURL(blob);
        });
        const ext = (mimeType || '').includes('mp4') ? 'mp4' : 'webm';
        const result = await window.maintaining.transcribeStt({ data, ext });
        setPending(false);
        if (!result?.ok) {
          insertRange = null;
          showTransient(result?.error || '识别失败', 'error');
          return;
        }
        const text = String(result.text || '').trim();
        if (!text) {
          insertRange = null;
          showTransient('未识别到文字', 'error');
          return;
        }
        insertText(text);
      } catch (err) {
        insertRange = null;
        setPending(false);
        showTransient(err.message || '识别失败', 'error');
      } finally {
        updateMic();
      }
    }

    function stopRecording() {
      if (!recording) return;
      recording = false;
      clearInterval(timer);
      timer = null;
      stopWave();
      showRecording(false);
      if (recorder && recorder.state !== 'inactive') recorder.stop();
      else {
        stopTracks();
        recorder = null;
        updateMic();
      }
    }

    function cancelRecording() {
      if (!recording) return;
      discard = true;
      stopRecording();
    }

    async function startRecording() {
      if (recording || pending) return;
      if (!inputReady()) {
        showTransient(micBtn.title, 'pending');
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        showTransient('当前环境无法访问麦克风', 'error');
        return;
      }
      captureInsertRange();
      try {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      } catch (err) {
        insertRange = null;
        const msg = err?.name === 'NotAllowedError'
          ? '未授予麦克风权限，请在系统设置中允许 QiziShell 使用麦克风'
          : (err.message || '无法打开麦克风');
        showTransient(msg, 'error');
        return;
      }
      chunks = [];
      const mimeType = pickMime(sttProvider === 'cloud');
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      recorder.ondataavailable = (event) => {
        if (event.data?.size > 0) chunks.push(event.data);
      };
      recorder.onstop = () => {
        void finalize(recorder?.mimeType || mimeType || 'webm');
      };
      recorder.start(250);
      recording = true;
      startedAt = Date.now();
      showRecording(true);
      requestAnimationFrame(() => startWave(stream));
      timer = setInterval(() => {
        const elapsed = Math.max(0, Math.floor((Date.now() - startedAt) / 1000));
        if (timerEl) timerEl.textContent = `${Math.floor(elapsed / 60)}:${String(elapsed % 60).padStart(2, '0')}`;
        if (elapsed >= 300) stopRecording();
      }, 200);
      updateMic();
    }

    micBtn.addEventListener('click', () => {
      if (!recording) void startRecording();
    });
    stopBtn?.addEventListener('click', () => stopRecording());
    cancelBtn?.addEventListener('click', () => cancelRecording());
    void refreshStatus();
  }

  const INPUT_HISTORY_MAX = 100;
  const inputHistory = [];
  let inputHistoryIndex = -1;
  let inputHistoryDraft = '';
  let inputHistorySuppressInput = false;

  function isCaretOnFirstLine(el) {
    if (el?.qiziMarkdown?.isCaretOnFirstLine) return el.qiziMarkdown.isCaretOnFirstLine();
    if (!el) return true;
    const pos = el.selectionStart ?? 0;
    if (pos <= 0) return true;
    return !/[\r\n]/.test(String(el.value || '').slice(0, pos));
  }

  function isCaretOnLastLine(el) {
    if (el?.qiziMarkdown?.isCaretOnLastLine) return el.qiziMarkdown.isCaretOnLastLine();
    if (!el) return true;
    const value = String(el.value || '');
    const pos = el.selectionStart ?? 0;
    if (pos >= value.length) return true;
    return !/[\r\n]/.test(value.slice(pos));
  }

  function rememberSentInput(text) {
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    const last = inputHistory[inputHistory.length - 1];
    if (last === trimmed) return;
    inputHistory.push(trimmed);
    if (inputHistory.length > INPUT_HISTORY_MAX) inputHistory.shift();
    inputHistoryIndex = -1;
    inputHistoryDraft = '';
  }

  function applyInputHistoryValue(value) {
    inputHistorySuppressInput = true;
    inputEl.value = value;
    const end = value.length;
    inputEl.setSelectionRange(end, end);
    syncSendButton();
    queueMicrotask(() => {
      inputHistorySuppressInput = false;
    });
  }

  function navigateInputHistory(direction) {
    if (inputHistory.length === 0) return false;
    if (direction === 'up') {
      if (inputHistoryIndex === -1) {
        inputHistoryDraft = inputEl.value;
        inputHistoryIndex = inputHistory.length - 1;
      } else if (inputHistoryIndex > 0) {
        inputHistoryIndex -= 1;
      }
      applyInputHistoryValue(inputHistory[inputHistoryIndex]);
      return true;
    }
    if (direction === 'down') {
      if (inputHistoryIndex === -1) return false;
      if (inputHistoryIndex < inputHistory.length - 1) {
        inputHistoryIndex += 1;
        applyInputHistoryValue(inputHistory[inputHistoryIndex]);
      } else {
        inputHistoryIndex = -1;
        applyInputHistoryValue(inputHistoryDraft);
      }
      return true;
    }
    return false;
  }

  inputEl.addEventListener('qizi-composer-files', (event) => {
    const files = event.detail?.files;
    if (!files?.length) return;
    void ingestDroppedFiles({ files, items: [] });
  });
  inputEl.addEventListener('input', () => {
    if (!inputHistorySuppressInput && inputHistoryIndex !== -1) {
      inputHistoryIndex = -1;
      inputHistoryDraft = '';
    }
    if (handoffPromptVisible && String(inputEl.value || '').trim()) {
      cancelHandoffCountdown();
    }
    syncSendButton();
  });
  inputEl.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowUp' && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey) {
      if (event.isComposing || event.keyCode === 229) return;
      if (inputEl.selectionStart !== inputEl.selectionEnd) return;
      if (!isCaretOnFirstLine(inputEl)) return;
      if (navigateInputHistory('up')) event.preventDefault();
      return;
    }
    if (event.key === 'ArrowDown' && !event.shiftKey && !event.altKey && !event.metaKey && !event.ctrlKey) {
      if (event.isComposing || event.keyCode === 229) return;
      if (inputEl.selectionStart !== inputEl.selectionEnd) return;
      if (!isCaretOnLastLine(inputEl)) return;
      if (navigateInputHistory('down')) event.preventDefault();
      return;
    }
    if (isComposerSendShortcut(event)) {
      event.preventDefault();
      void sendMessage();
    }
  });
  sendBtn.addEventListener('click', () => { void sendMessage(); });
  menuBtn.addEventListener('click', () => showLogin(''));
  loginClose.addEventListener('click', () => hideLogin());
  loginEl.addEventListener('click', (event) => {
    if (event.target === loginEl) hideLogin();
  });
  loginTestBtn.addEventListener('click', async () => {
    loginErrorEl.hidden = true;
    setLoginStatus('Testing…', 'pending');
    loginTestBtn.disabled = true;
    loginSubmit.disabled = true;
    try {
      const result = await window.maintaining.testConnection({
        url: urlEl.value,
        username: usernameEl.value,
        password: passwordEl.value,
      });
      if (result?.ok) setLoginStatus('Connected', 'ok');
      else setLoginStatus(result?.error || 'Could not connect', 'error');
    } catch (err) {
      setLoginStatus(err.message || 'Could not connect', 'error');
    } finally {
      loginTestBtn.disabled = false;
      loginSubmit.disabled = false;
    }
  });
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    loginSubmit.disabled = true;
    setStatus('Connecting…', 'pending');
    try {
      const result = await window.maintaining.login({
        url: urlEl.value,
        username: usernameEl.value,
        password: passwordEl.value,
      });
      if (!result?.ok) {
        showLogin(result?.error || 'Could not connect');
        setStatus(result?.error || 'Could not connect', 'error');
        return;
      }
      connected = Boolean(result.connected);
      if (Array.isArray(result.messages)) replaceHistory(result.messages);
      if (connected) {
        hideLogin();
        setStatus('Connected', 'ok');
      } else {
        showLogin(result.error || 'Could not connect');
        setStatus(result.error || 'Sign in', 'error');
      }
    } catch (err) {
      showLogin(err.message || 'Could not connect');
      setStatus(err.message || 'Could not connect', 'error');
    } finally {
      loginSubmit.disabled = false;
      syncSendButton();
    }
  });

  function applyComposerAlerts(payload) {
    document.getElementById('keepalive-alert').hidden = !payload?.keepalive;
    document.getElementById('automation-alert').hidden = !payload?.automation;
  }

  const sideSplit = document.getElementById('side-split');
  const sideCollapse = document.getElementById('side-collapse');
  let sideWidth = 0;
  let sideKind = '';
  let sideDrag = null;

  function applySide(state) {
    const open = Boolean(state?.open);
    sideKind = open ? state.kind || '' : '';
    sideWidth = open ? Number(state.width) || 0 : 0;
    document.documentElement.style.setProperty('--side-w', `${sideWidth}px`);
    document.body.classList.toggle('side-open', open && sideWidth > 0);
    sideSplit.hidden = !(open && sideWidth > 0);
    sideCollapse.hidden = !(open && sideWidth > 0);
    document.getElementById('keepalive-open-btn').classList.toggle('is-open', open && state.kind === 'keepalive');
    document.getElementById('automation-open-btn').classList.toggle('is-open', open && state.kind === 'automation');
    document.getElementById('token-open-btn').classList.toggle('is-open', open && state.kind === 'token');
  }

  document.getElementById('keepalive-open-btn').addEventListener('click', async () => {
    applySide(await window.maintaining.openKeepalive());
  });
  document.getElementById('automation-open-btn').addEventListener('click', async () => {
    applySide(await window.maintaining.openAutomation());
  });
  document.getElementById('token-open-btn').addEventListener('click', async () => {
    applySide(await window.maintaining.openToken());
  });
  window.maintaining.onAlerts(applyComposerAlerts);
  window.maintaining.onSide(applySide);
  sideCollapse.addEventListener('click', async () => {
    if (sideKind === 'keepalive') applySide(await window.maintaining.openKeepalive());
    else if (sideKind === 'automation') applySide(await window.maintaining.openAutomation());
    else if (sideKind === 'token') applySide(await window.maintaining.openToken());
  });

  sideSplit.addEventListener('pointerdown', (event) => {
    if (sideSplit.hidden) return;
    sideDrag = { x: event.screenX, width: sideWidth, windowWidth: window.innerWidth, kind: sideKind };
    sideSplit.classList.add('is-drag');
    sideSplit.setPointerCapture(event.pointerId);
  });
  sideSplit.addEventListener('pointermove', (event) => {
    if (!sideDrag) return;
    const dx = event.screenX - sideDrag.x;
    if (sideDrag.kind === 'automation' || sideDrag.kind === 'keepalive' || sideDrag.kind === 'token') {
      window.maintaining.setChatWidth(sideDrag.windowWidth - sideDrag.width + dx);
      return;
    }
    window.maintaining.setSideWidth(sideDrag.width - dx);
  });
  const endSideDrag = () => {
    sideDrag = null;
    sideSplit.classList.remove('is-drag');
  };
  sideSplit.addEventListener('pointerup', endSideDrag);
  sideSplit.addEventListener('pointercancel', endSideDrag);

  attachBtn.addEventListener('click', (event) => {
    event.stopPropagation();
    showAttach();
  });
  document.getElementById('screenshot-btn').addEventListener('click', async () => {
    hideAttach();
    const result = await window.maintaining.captureScreenshot();
    if (result?.ok && result.dataUrl) addImages([result]);
    else if (result && !result.canceled && result.error) setStatus(result.error, 'error');
  });
  document.getElementById('pick-image-btn').addEventListener('click', async () => {
    hideAttach();
    const result = await window.maintaining.pickImages();
    if (result?.ok) addImages(result.images);
    else if (result && !result.canceled && result.error) setStatus(result.error, 'error');
  });
  document.getElementById('pick-file-btn').addEventListener('click', async () => {
    hideAttach();
    const result = await window.maintaining.pickFiles();
    if (result?.ok) addFiles(result.files);
    else if (result && !result.canceled && result.error) setStatus(result.error, 'error');
  });
  pendingEl.addEventListener('click', (event) => {
    const button = event.target.closest('[data-remove]');
    if (!button) return;
    const index = Number(button.dataset.index);
    if (button.dataset.remove === 'file') pendingFiles.splice(index, 1);
    else pendingImages.splice(index, 1);
    renderPending();
    syncSendButton();
  });
  document.addEventListener('click', (event) => {
    if (!attachPopup.hidden && !event.target.closest('.attach-picker-wrap')) hideAttach();
    if (!contextMenuEl.hidden && !event.target.closest('#msg-context-menu')) hideContextMenu();
    if (contextUsagePopover && !contextUsagePopover.hidden && !event.target.closest('.context-usage')) {
      hideContextUsagePopup();
    }
  });

  let dragCounter = 0;
  function isFileDrag(event) {
    return Array.from(event.dataTransfer?.types || []).includes('Files');
  }
  document.addEventListener('dragenter', (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    dragCounter += 1;
    document.body.classList.add('drag-over');
  });
  document.addEventListener('dragleave', (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    dragCounter -= 1;
    if (dragCounter <= 0) {
      dragCounter = 0;
      document.body.classList.remove('drag-over');
    }
  });
  document.addEventListener('dragover', (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    event.dataTransfer.dropEffect = 'copy';
  });
  document.addEventListener('drop', async (event) => {
    if (!isFileDrag(event)) return;
    event.preventDefault();
    dragCounter = 0;
    document.body.classList.remove('drag-over');
    if (event.target?.closest?.('.composer-md')) return;
    void ingestDroppedFiles(event.dataTransfer);
  });
  requestEl.addEventListener('click', (event) => {
    const button = event.target.closest('button[data-choice]');
    if (!button) return;
    const choice = button.dataset.choice;
    const input = document.getElementById('hermes-request-input');
    answerRequest(choice === '__text__' ? '' : choice, input?.value || '');
  });
  messagesEl.addEventListener('contextmenu', (event) => {
    const row = event.target.closest('.msg');
    if (!row || !messagesEl.contains(row)) return;
    event.preventDefault();
    const index = [...messagesEl.querySelectorAll('.msg')].indexOf(row);
    if (index < 0 || index >= messages.length) return;
    if (messages[index].streaming) {
      showTransient('生成中，暂不可操作', 'error');
      return;
    }
    showContextMenu(event.clientX, event.clientY, index);
  });
  messagesEl.addEventListener('click', (event) => {
    const selectBtn = event.target.closest('.msg-select-check');
    if (selectBtn && multiSelectMode) {
      event.preventDefault();
      const index = Number(selectBtn.dataset.msgIndex);
      if (Number.isFinite(index)) toggleSelect(index);
      return;
    }
    const toggleBtn = event.target.closest('.msg-quote-toggle');
    if (toggleBtn) {
      event.preventDefault();
      toggleQuoteCard(toggleBtn.closest('.msg-quote-card'), toggleBtn);
      return;
    }
    if (multiSelectMode) {
      const row = event.target.closest('.msg');
      if (row && !event.target.closest('.msg-quote-toggle, a, .msg-code-btn, .msg-bubble img')) {
        const index = [...messagesEl.querySelectorAll('.msg')].indexOf(row);
        if (index >= 0) {
          event.preventDefault();
          toggleSelect(index);
          return;
        }
      }
    }
    const image = event.target.closest('.msg-image');
    if (!image) return;
    imgModalImg.src = image.src;
    imgModal.hidden = false;
  });
  contextMenuEl.addEventListener('click', (event) => {
    const item = event.target.closest('[data-action]');
    if (!item) return;
    const index = contextMenuIndex;
    const message = messages[index];
    const action = item.dataset.action;
    if (action === 'copy') {
      void copyMessage(index);
      return;
    }
    if (action === 'quote') {
      hideContextMenu();
      if (message) quoteMessage(message);
      return;
    }
    if (action === 'multiselect') {
      enterMultiSelect(index);
      return;
    }
    if (action === 'export') void exportMessage(index);
  });
  quoteRemoveEl.addEventListener('click', () => {
    pendingQuote = null;
    renderComposerQuote();
    inputEl.focus();
  });
  multiselectCancelBtn.addEventListener('click', exitMultiSelect);
  multiselectExportBtn.addEventListener('click', () => {
    if (!selectionCount() || multiselectExportBtn.disabled) return;
    const entries = [...multiSelectedIndices].sort((a, b) => a - b).map((index) => exportEntry(messages[index]));
    void exportEntries(entries, { exitOnSuccess: true });
  });
  imgModal.addEventListener('click', () => {
    imgModal.hidden = true;
    imgModalImg.src = '';
  });
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape') return;
    if (multiSelectMode) {
      exitMultiSelect();
      return;
    }
    if (!contextMenuEl.hidden) {
      hideContextMenu();
      return;
    }
    if (contextUsagePopover && !contextUsagePopover.hidden) {
      hideContextUsagePopup();
      return;
    }
    if (!imgModal.hidden) {
      imgModal.hidden = true;
      imgModalImg.src = '';
    }
  });

  const contextMeter = document.getElementById('context-meter');
  const contextRingBtn = document.getElementById('context-ring-btn');
  const contextRingFill = document.getElementById('context-ring-fill');
  const contextUsagePopover = document.getElementById('context-usage-popover');
  const composerHandoffBarEl = document.getElementById('composer-handoff-bar');
  const composerHandoffTextEl = document.getElementById('composer-handoff-text');
  const handoffNowBtn = document.getElementById('handoff-now-btn');
  const handoffCancelBtn = document.getElementById('handoff-cancel-btn');
  const CONTEXT_RING_CIRCUMFERENCE = 2 * Math.PI * 6.5;
  const MESSAGE_SOUNDS = [
    { id: '日历铃声.mp3', file: 'assets/sounds/日历铃声.mp3' },
    { id: '明亮音调.mp3', file: 'assets/sounds/明亮音调.mp3' },
    { id: '水滴音.mp3', file: 'assets/sounds/水滴音.mp3' },
  ];
  let autoHandoffEnabled = true;
  let autoHandoffThreshold = 85;
  let messageSoundEnabled = false;
  let messageSoundId = MESSAGE_SOUNDS[0].id;
  let contextUsageDetail = null;
  let handoffPromptVisible = false;
  let handoffCountdownTimer = null;
  let handoffCountdownLeft = 0;
  let handoffRunning = false;
  let handoffDismissedSignature = '';
  let handoffCooldownAt = 0;
  const soundedHandoffIds = new Set();

  function normalizeMessageSoundId(value) {
    const id = String(value || '').trim();
    return MESSAGE_SOUNDS.some((sound) => sound.id === id) ? id : MESSAGE_SOUNDS[0].id;
  }

  function applyAppSettings(snapshot) {
    autoHandoffEnabled = snapshot?.autoHandoffEnabled !== false;
    const threshold = Math.round(Number(snapshot?.autoHandoffThreshold));
    autoHandoffThreshold = Number.isFinite(threshold) ? Math.max(50, Math.min(95, threshold)) : 85;
    messageSoundEnabled = snapshot?.messageSoundEnabled === true;
    messageSoundId = normalizeMessageSoundId(snapshot?.messageSoundId);
    if (!autoHandoffEnabled) cancelHandoffCountdown();
    if (contextUsagePopover && !contextUsagePopover.hidden) renderContextUsagePopover(contextUsageDetail);
  }

  function playHandoffSound(signature) {
    if (!messageSoundEnabled) return;
    const id = `handoff-countdown:${signature}`;
    if (soundedHandoffIds.has(id)) return;
    soundedHandoffIds.add(id);
    const sound = MESSAGE_SOUNDS.find((entry) => entry.id === messageSoundId) || MESSAGE_SOUNDS[0];
    try {
      const audio = new Audio(sound.file);
      audio.loop = false;
      void audio.play();
    } catch {
      // 系统拒绝播放时保持静默
    }
  }

  function formatContextTokens(value) {
    if (value == null || !Number.isFinite(Number(value))) return '—';
    const tokens = Math.max(0, Number(value));
    if (tokens < 1000) return String(Math.round(tokens));
    if (tokens < 1_000_000) {
      const thousands = (tokens / 1000).toFixed(1).replace(/\.0$/, '');
      if (Number(thousands) < 1000) return `${thousands}k`;
    }
    return `${(tokens / 1_000_000).toFixed(1).replace(/\.0$/, '')}m`;
  }

  function formatContextUsd(value) {
    if (value == null || !Number.isFinite(Number(value))) return null;
    const amount = Number(value);
    const abs = Math.abs(amount);
    if (abs === 0) return '$0.00';
    if (abs >= 1) {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(amount);
    }
    if (abs >= 0.01) return `$${amount.toFixed(3)}`;
    return `$${amount.toFixed(4)}`;
  }

  function appendContextStat(list, label, value) {
    if (value == null || value === '') return;
    const item = document.createElement('div');
    item.className = 'context-usage-stat';
    const name = document.createElement('dt');
    name.textContent = label;
    const number = document.createElement('dd');
    number.textContent = value;
    item.appendChild(name);
    item.appendChild(number);
    list.appendChild(item);
  }

  function hideHandoffBar() {
    if (!composerHandoffBarEl) return;
    composerHandoffBarEl.hidden = true;
    composerHandoffBarEl.classList.remove('is-running');
  }

  function handoffStateSignature() {
    const last = messages[messages.length - 1];
    return `${messages.length}:${last?.text?.length || 0}`;
  }

  function cancelHandoffCountdown({ rememberDismiss = false } = {}) {
    if (handoffCountdownTimer) {
      clearInterval(handoffCountdownTimer);
      handoffCountdownTimer = null;
    }
    handoffCountdownLeft = 0;
    if (rememberDismiss) handoffDismissedSignature = handoffStateSignature();
    handoffPromptVisible = false;
    if (!handoffRunning) hideHandoffBar();
  }

  function handoffPromptBody(pct, left) {
    const number = Number(pct);
    const wait = `${left} 秒后自动忽略`;
    if (!Number.isFinite(number)) return `${wait}（旧记录保留在历史中）`;
    return `上下文已达 ${Math.round(number)}% · ${wait}（旧记录保留在历史中）`;
  }

  function showHandoffPrompt({ pct, sound = false } = {}) {
    if (handoffRunning || handoffCountdownTimer) return;
    handoffPromptVisible = true;
    handoffCountdownLeft = 5;
    const paint = () => {
      if (composerHandoffTextEl) composerHandoffTextEl.textContent = handoffPromptBody(pct, handoffCountdownLeft);
      if (!composerHandoffBarEl) return;
      composerHandoffBarEl.classList.remove('is-running');
      composerHandoffBarEl.hidden = false;
      if (handoffNowBtn) handoffNowBtn.disabled = false;
      if (handoffCancelBtn) handoffCancelBtn.disabled = false;
    };
    paint();
    if (sound) playHandoffSound(handoffStateSignature());
    handoffCountdownTimer = setInterval(() => {
      if (handoffRunning) return;
      if (!connected || busy || requests.length > 0) {
        cancelHandoffCountdown();
        return;
      }
      handoffCountdownLeft -= 1;
      if (handoffCountdownLeft <= 0) {
        cancelHandoffCountdown({ rememberDismiss: true });
        return;
      }
      paint();
    }, 1000);
  }

  function currentHandoffPercent() {
    const detail = contextUsageDetail;
    if (!detail || detail.used == null || detail.max == null || detail.max <= 0) return null;
    return detail.percent != null ? detail.percent : Math.min(100, Math.round((detail.used / detail.max) * 100));
  }

  function requestHandoffPrompt() {
    if (handoffRunning || !connected) return;
    if (busy || requests.length > 0) {
      setStatus('当前会话正在回复中，稍后再交接', 'error');
      return;
    }
    hideContextUsagePopup();
    showHandoffPrompt({ pct: currentHandoffPercent() });
  }

  function appendContextHandoffControls(hasWindow) {
    if (!contextUsagePopover) return;
    const handoffBox = document.createElement('div');
    handoffBox.className = 'context-usage-handoff';
    const toggleLabel = document.createElement('label');
    toggleLabel.className = 'context-usage-toggle';
    const toggleText = document.createElement('span');
    toggleText.textContent = `空闲自动交接新会话（≥${autoHandoffThreshold}%）`;
    const toggleInput = document.createElement('input');
    toggleInput.type = 'checkbox';
    toggleInput.checked = autoHandoffEnabled;
    toggleInput.addEventListener('change', () => {
      autoHandoffEnabled = toggleInput.checked === true;
      if (!autoHandoffEnabled) cancelHandoffCountdown();
      void window.maintaining.patchSettings({ autoHandoffEnabled });
    });
    toggleLabel.append(toggleText, toggleInput);
    handoffBox.append(toggleLabel);
    if (hasWindow) {
      const handoffBtn = document.createElement('button');
      handoffBtn.type = 'button';
      handoffBtn.className = 'context-usage-handoff-btn';
      handoffBtn.textContent = handoffRunning ? '正在交接新会话…' : '立即提炼摘要并开新会话';
      handoffBtn.disabled = handoffRunning || busy || !connected || requests.length > 0;
      handoffBtn.addEventListener('click', () => {
        requestHandoffPrompt();
      });
      handoffBox.append(handoffBtn);
    }
    contextUsagePopover.appendChild(handoffBox);
  }

  function renderContextUsagePopover(detail) {
    if (!contextUsagePopover) return;
    contextUsagePopover.innerHTML = '';
    if (detail?.used == null || detail?.max == null || detail.max <= 0) {
      const empty = document.createElement('div');
      empty.className = 'context-usage-empty';
      empty.textContent = '还没有上下文用量。';
      contextUsagePopover.appendChild(empty);
      appendContextHandoffControls(false);
      return;
    }
    const pct = detail.percent != null
      ? detail.percent
      : Math.min(100, Math.round((detail.used / detail.max) * 100));
    const approx = detail.fresh === false ? '~' : '';
    const header = document.createElement('div');
    header.className = 'context-usage-header';
    const title = document.createElement('span');
    title.className = 'context-usage-title';
    title.textContent = '上下文窗口';
    const value = document.createElement('strong');
    value.className = 'context-usage-value';
    value.textContent = `${approx}${formatContextTokens(detail.used)} / ${formatContextTokens(detail.max)} · ${approx}${pct}%`;
    header.append(title, value);
    contextUsagePopover.appendChild(header);

    const bar = document.createElement('div');
    bar.className = 'context-usage-bar';
    bar.setAttribute('role', 'progressbar');
    bar.setAttribute('aria-valuemin', '0');
    bar.setAttribute('aria-valuemax', '100');
    bar.setAttribute('aria-valuenow', String(pct));
    bar.setAttribute('aria-label', '上下文窗口');
    const fill = document.createElement('span');
    fill.style.width = `${pct}%`;
    bar.appendChild(fill);
    contextUsagePopover.appendChild(bar);

    const runLabel = document.createElement('div');
    runLabel.className = 'context-usage-section';
    runLabel.textContent = '最近一次运行的词元数';
    contextUsagePopover.appendChild(runLabel);
    const runStats = document.createElement('dl');
    runStats.className = 'context-usage-stats';
    appendContextStat(runStats, '输入', formatContextTokens(detail.input));
    appendContextStat(runStats, '输出', formatContextTokens(detail.output));
    const costText = formatContextUsd(detail.cost);
    if (costText) appendContextStat(runStats, '预估费用', costText);
    contextUsagePopover.appendChild(runStats);
    appendContextHandoffControls(true);
  }

  function hideContextUsagePopup() {
    if (!contextUsagePopover) return;
    contextUsagePopover.hidden = true;
    contextUsagePopover.innerHTML = '';
    if (contextRingBtn) {
      contextRingBtn.classList.remove('open');
      contextRingBtn.setAttribute('aria-expanded', 'false');
    }
  }

  function showContextUsagePopup() {
    if (!contextUsagePopover || !contextRingBtn) return;
    if (!contextUsagePopover.hidden) {
      hideContextUsagePopup();
      return;
    }
    hideAttach();
    renderContextUsagePopover(contextUsageDetail);
    contextUsagePopover.hidden = false;
    contextRingBtn.classList.add('open');
    contextRingBtn.setAttribute('aria-expanded', 'true');
  }

  function updateContextMeter(detail = {}) {
    contextUsageDetail = detail;
    if (!contextMeter || !contextRingFill || !contextRingBtn) return;
    const used = detail.used;
    const max = detail.max;
    const hasWindow = used != null && max != null && max > 0;
    const pct = hasWindow
      ? (detail.percent != null ? detail.percent : Math.min(100, Math.round((used / max) * 100)))
      : 0;
    contextRingFill.style.strokeDasharray = CONTEXT_RING_CIRCUMFERENCE.toFixed(2);
    contextRingFill.style.strokeDashoffset = (CONTEXT_RING_CIRCUMFERENCE * (1 - pct / 100)).toFixed(2);
    contextMeter.classList.toggle('is-elevated', hasWindow && pct >= 55 && pct < autoHandoffThreshold);
    contextMeter.classList.toggle('is-warning', hasWindow && pct >= autoHandoffThreshold);
    const approx = detail.fresh === false ? '约 ' : '';
    const summary = hasWindow
      ? `上下文窗口 ${approx}${formatContextTokens(used)} / ${formatContextTokens(max)}，${approx}${pct}%`
      : '上下文用量';
    contextRingBtn.title = summary;
    contextRingBtn.setAttribute('aria-label', summary);
    if (contextUsagePopover && !contextUsagePopover.hidden) renderContextUsagePopover(detail);
    maybeScheduleAutoHandoff(detail);
  }

  async function executeSessionHandoff({ manual = false } = {}) {
    if (handoffRunning || !window.maintaining?.handoff) return;
    if (!connected || busy || requests.length > 0) {
      cancelHandoffCountdown();
      if (manual) setStatus('当前会话正在回复中，稍后再交接', 'error');
      return;
    }
    cancelHandoffCountdown();
    hideContextUsagePopup();
    handoffRunning = true;
    if (composerHandoffBarEl) {
      composerHandoffBarEl.classList.add('is-running');
      if (composerHandoffTextEl) composerHandoffTextEl.textContent = '正在存档历史并提炼新会话摘要…';
      if (handoffNowBtn) handoffNowBtn.disabled = true;
      if (handoffCancelBtn) handoffCancelBtn.disabled = true;
      composerHandoffBarEl.hidden = false;
    }
    try {
      const result = await window.maintaining.handoff();
      if (!result?.ok) {
        setStatus(result?.error || '自动交接失败，原会话未改动', 'error');
        if (result?.error !== '当前有子会话正在运行，请等待完成后再交接') {
          handoffDismissedSignature = handoffStateSignature();
        }
        return;
      }
      handoffCooldownAt = Date.now();
      handoffDismissedSignature = '';
      setStatus('已开启新会话，旧聊天记录保留在历史窗口', 'ok');
    } catch (err) {
      setStatus(err?.message || '自动交接失败', 'error');
      handoffDismissedSignature = handoffStateSignature();
    } finally {
      handoffRunning = false;
      if (handoffNowBtn) handoffNowBtn.disabled = false;
      if (handoffCancelBtn) handoffCancelBtn.disabled = false;
      hideHandoffBar();
    }
  }

  function maybeScheduleAutoHandoff(detail) {
    if (!autoHandoffEnabled || !connected || handoffRunning) return;
    if (busy || requests.length > 0) {
      if (handoffPromptVisible) cancelHandoffCountdown();
      return;
    }
    if (!detail) return;
    if (handoffCountdownTimer) return;
    const used = detail.used;
    const max = detail.max;
    if (used == null || max == null || max <= 0) return;
    const pct = detail.percent != null ? detail.percent : Math.min(100, Math.round((used / max) * 100));
    if (pct < autoHandoffThreshold || String(inputEl?.value || '').trim()) {
      if (handoffPromptVisible) cancelHandoffCountdown();
      return;
    }
    if (Date.now() - handoffCooldownAt < 60_000) return;
    const sig = handoffStateSignature();
    if (sig === handoffDismissedSignature) return;
    if (handoffPromptVisible) return;
    showHandoffPrompt({ pct, sound: true });
  }

  async function refreshContextUsage() {
    if (!connected || !window.maintaining?.context) return;
    try {
      const result = await window.maintaining.context();
      if (result?.ok && result.context) updateContextMeter(result.context);
    } catch {
      // 用量暂时读不到时保留圆环上一次的刻度
    }
  }

  if (contextRingBtn) {
    contextRingBtn.addEventListener('click', (event) => {
      event.stopPropagation();
      showContextUsagePopup();
    });
  }
  if (handoffNowBtn) {
    handoffNowBtn.addEventListener('click', () => {
      void executeSessionHandoff({ manual: true });
    });
  }
  if (handoffCancelBtn) {
    handoffCancelBtn.addEventListener('click', () => {
      cancelHandoffCountdown({ rememberDismiss: true });
    });
  }
  window.maintaining.onContext((detail) => {
    if (detail) updateContextMeter(detail);
  });
  window.maintaining.onAppSettings((snapshot) => {
    applyAppSettings(snapshot);
  });
  setInterval(() => {
    void refreshContextUsage();
  }, 8000);

  window.maintaining.onStatus((payload) => {
    if (payload?.text) setStatus(payload.text, payload.kind);
    if (payload?.needLogin) showLogin(payload.text || '');
    if (payload?.kind === 'ok') {
      connected = true;
      hideLogin();
    }
    if (payload?.kind === 'error') connected = false;
    syncSendButton();
  });
  window.maintaining.onHistory((list) => {
    replaceHistory(list);
    connected = true;
    busy = false;
    stopWorking();
    syncSendButton();
    flushQueuedSend();
  });
  function paintStreamingText() {
    const last = messages[messages.length - 1];
    if (!last?.streaming) return false;
    const row = messagesEl.lastElementChild;
    const pre = row?.querySelector('.msg-stream-plain');
    if (!pre || row.classList.contains('me')) return false;
    pre.textContent = last.text || '…';
    if (pinned) messagesEl.scrollTop = messagesEl.scrollHeight;
    return true;
  }

  window.maintaining.onStream((payload) => {
    const current = streamingMessage();
    current.text = payload?.text || '';
    if (!busy) cancelHandoffCountdown();
    busy = true;
    if (activityDetail === 'Waiting for Hermes') noteWorking('Writing…');
    if (!paintStreamingText()) render();
    syncSendButton();
  });
  window.maintaining.onComplete((payload) => {
    const text = String(payload?.text || '');
    const last = messages[messages.length - 1];
    if (last?.who === 'them' && last.streaming) {
      last.streaming = false;
      if (text) last.text = text;
    } else if (text) {
      messages.push({ who: 'them', text, images: [], time: nowLabel() });
    }
    busy = false;
    stopWorking();
    render();
    syncSendButton();
    flushQueuedSend();
    void refreshContextUsage();
  });
  window.maintaining.onTurnError((payload) => {
    const last = messages[messages.length - 1];
    if (last?.streaming) last.streaming = false;
    busy = false;
    stopWorking();
    setStatus(payload?.message || 'Hermes error', 'error');
    render();
    syncSendButton();
    flushQueuedSend();
  });
  window.maintaining.onRequest((payload) => {
    requests.push(payload);
    renderRequest();
  });
  window.maintaining.onActivity((payload) => {
    noteWorking(payload?.text);
  });

  window.maintaining.onSendShortcut((payload) => {
    applySendShortcut(payload?.sendShortcut);
  });

  window.maintaining.boot().then((result) => {
    applySendShortcut(result?.sendShortcut);
    applyAppSettings(result);
    fillCredentials(result?.credentials);
    if (Array.isArray(result?.messages) && result.messages.length) replaceHistory(result.messages);
    connected = Boolean(result?.connected);
    if (result?.needLogin) {
      setStatus(result.error || 'Sign in', result.error ? 'error' : 'pending');
      showLogin(result.error || '');
    } else if (connected) {
      setStatus('Connected', 'ok');
    } else {
      setStatus('Connecting…', 'pending');
    }
    syncSendButton();
  }).catch((err) => {
    setStatus(err.message || 'Could not connect', 'error');
    showLogin(err.message || 'Could not connect');
  });
})();
