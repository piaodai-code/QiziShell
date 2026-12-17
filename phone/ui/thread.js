const MARKDOWN_TAGS = [
  'a', 'b', 'blockquote', 'br', 'code', 'em', 'h1', 'h2', 'h3', 'h4',
  'hr', 'i', 'img', 'li', 'ol', 'p', 'pre', 'span', 'strong', 'table', 'tbody',
  'td', 'th', 'thead', 'tr', 'ul',
];

function safeMediaUrl(url) {
  const value = String(url || '');
  if (value.startsWith('/api/media/')) return value;
  if (/^https?:\/\//i.test(value)) return value;
  if (/^data:image\//i.test(value)) return value;
  return '';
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
  if (!html) {
    const escaped = source.replace(/[&<>"']/g, (ch) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    }[ch]));
    html = escaped.replace(/\n/g, '<br>');
  }
  if (window.DOMPurify?.sanitize) {
    html = window.DOMPurify.sanitize(html, {
      ALLOWED_TAGS: MARKDOWN_TAGS,
      ALLOWED_ATTR: ['href', 'title', 'alt', 'src', 'colspan', 'rowspan'],
      ALLOW_DATA_ATTR: false,
    });
  }
  return html;
}

async function copyText(text) {
  const value = String(text || '');
  if (!value) return false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      return true;
    }
  } catch {
    // 下面用选区兜底
  }
  try {
    const area = document.createElement('textarea');
    area.value = value;
    area.setAttribute('readonly', '');
    area.style.position = 'fixed';
    area.style.left = '-9999px';
    document.body.appendChild(area);
    area.select();
    const ok = document.execCommand('copy');
    area.remove();
    return ok;
  } catch {
    return false;
  }
}

export function createThread({ root, lightbox, lightboxImg, toast }, { onLoadOlder, onCopied }) {
  const nodes = new Map();
  const texts = new Map();
  let stickToBottom = true;
  let streamTimer = 0;
  let toastTimer = 0;
  const streamQueue = new Map();

  function showToast(text) {
    toast.textContent = text;
    toast.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.hidden = true;
    }, 1200);
    if (onCopied) onCopied(text);
  }

  function openLightbox(url) {
    const safe = safeMediaUrl(url);
    if (!safe) return;
    lightboxImg.src = safe;
    lightbox.hidden = false;
  }

  function closeLightbox() {
    lightbox.hidden = true;
    lightboxImg.removeAttribute('src');
  }

  lightbox.addEventListener('click', closeLightbox);

  function scrollToEnd() {
    root.scrollTop = root.scrollHeight;
  }

  function nearBottom() {
    return root.scrollHeight - root.scrollTop - root.clientHeight < 80;
  }

  function enhanceBody(body) {
    body.querySelectorAll('a').forEach((link) => {
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
    });
    body.querySelectorAll('table').forEach((table) => {
      if (table.parentElement?.classList.contains('table-wrap')) return;
      const wrap = document.createElement('div');
      wrap.className = 'table-wrap';
      table.replaceWith(wrap);
      wrap.appendChild(table);
    });
    body.querySelectorAll('pre').forEach((pre) => {
      if (pre.parentElement?.classList.contains('code-wrap')) return;
      const wrap = document.createElement('div');
      wrap.className = 'code-wrap';
      pre.replaceWith(wrap);
      wrap.appendChild(pre);
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'code-copy';
      button.textContent = '复制';
      button.addEventListener('click', async (event) => {
        event.stopPropagation();
        const ok = await copyText(pre.innerText || '');
        if (ok) showToast('已复制');
      });
      wrap.appendChild(button);
    });
    body.querySelectorAll('img').forEach((img) => {
      img.classList.add('shot');
      img.addEventListener('click', (event) => {
        event.stopPropagation();
        openLightbox(img.getAttribute('src') || '');
      });
    });
  }

  function paintBody(el, message) {
    const body = el.querySelector('.bubble-body');
    body.innerHTML = renderMarkdown(message.text || '');
    enhanceBody(body);
  }

  function paintMedia(el, message) {
    const media = el.querySelector('.bubble-media');
    media.replaceChildren();
    for (const url of message.images || []) {
      const safe = safeMediaUrl(url);
      if (!safe) continue;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'shot-btn';
      const img = document.createElement('img');
      img.className = 'shot';
      img.alt = '';
      img.src = safe;
      button.appendChild(img);
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        openLightbox(safe);
      });
      media.appendChild(button);
    }
    for (const file of message.files || []) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'file-card';
      const name = document.createElement('span');
      name.className = 'file-name';
      name.textContent = file.name || '文件';
      const meta = document.createElement('span');
      meta.className = 'file-meta';
      button.append(name, meta);
      const url = safeMediaUrl(file.url);
      meta.textContent = url ? '打开' : '文件';
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        if (url) window.open(url, '_blank', 'noopener');
      });
      media.appendChild(button);
    }
  }

  function bindPress(el, id) {
    let timer = 0;
    const clear = () => {
      clearTimeout(timer);
      timer = 0;
    };
    el.addEventListener('pointerdown', (event) => {
      if (event.target.closest('a, button, img, .file-card, .code-copy')) return;
      clear();
      timer = setTimeout(async () => {
        timer = 0;
        const ok = await copyText(texts.get(id) || '');
        if (ok) showToast('已复制');
      }, 450);
    });
    el.addEventListener('pointerup', clear);
    el.addEventListener('pointercancel', clear);
    el.addEventListener('pointermove', clear);
  }

  function build(message) {
    const el = document.createElement('article');
    el.className = `bubble ${message.who === 'me' ? 'me' : 'them'}`;
    el.dataset.msgId = message.id;
    const body = document.createElement('div');
    body.className = 'bubble-body';
    const media = document.createElement('div');
    media.className = 'bubble-media';
    const time = document.createElement('time');
    el.append(body, media, time);
    bindPress(el, message.id);
    return el;
  }

  function paint(el, message) {
    texts.set(message.id, message.text || '');
    el.classList.toggle('me', message.who === 'me');
    el.classList.toggle('them', message.who !== 'me');
    el.classList.toggle('is-streaming', message.streaming === true);
    paintBody(el, message);
    paintMedia(el, message);
    const time = el.querySelector('time');
    time.textContent = message.time || '';
    time.hidden = !message.time;
  }

  function flushStream() {
    streamTimer = 0;
    const batch = [...streamQueue.values()];
    streamQueue.clear();
    for (const message of batch) {
      const el = nodes.get(message.id);
      if (!el) continue;
      texts.set(message.id, message.text || '');
      paintBody(el, message);
    }
    if (stickToBottom) scrollToEnd();
  }

  function scheduleStream(message) {
    streamQueue.set(message.id, message);
    if (streamTimer) return;
    streamTimer = setTimeout(flushStream, 60);
  }

  function clearStatus() {
    root.querySelectorAll('.status-line').forEach((el) => el.remove());
  }

  root.addEventListener('scroll', () => {
    stickToBottom = nearBottom();
    if (root.scrollTop < 48) onLoadOlder();
  }, { passive: true });

  return {
    nearBottom,
    scrollToEnd,
    setPadding(top, bottom) {
      root.style.paddingTop = `${Math.ceil(top)}px`;
      root.style.paddingBottom = `${Math.ceil(bottom)}px`;
    },
    showStatus(text) {
      clearStatus();
      if (!text) return;
      const el = document.createElement('div');
      el.className = 'status-line';
      el.textContent = text;
      root.appendChild(el);
    },
    setMessages(messages, { stick = true } = {}) {
      const saved = root.scrollTop;
      nodes.clear();
      texts.clear();
      root.replaceChildren();
      if (!messages.length) {
        this.showStatus('还没有消息');
        return;
      }
      const frag = document.createDocumentFragment();
      for (const message of messages) {
        const el = build(message);
        paint(el, message);
        nodes.set(message.id, el);
        frag.appendChild(el);
      }
      root.appendChild(frag);
      stickToBottom = stick;
      if (stick) requestAnimationFrame(scrollToEnd);
      else root.scrollTop = saved;
    },
    prependMessages(messages) {
      clearStatus();
      const prev = root.scrollHeight;
      const frag = document.createDocumentFragment();
      for (const message of messages) {
        if (!message?.id || nodes.has(message.id)) continue;
        const el = build(message);
        paint(el, message);
        nodes.set(message.id, el);
        frag.appendChild(el);
      }
      const anchor = root.querySelector('.bubble');
      root.insertBefore(frag, anchor);
      return root.scrollHeight - prev;
    },
    addScroll(delta) {
      root.scrollTop += delta;
    },
    upsertMessage(message, { stream = false } = {}) {
      clearStatus();
      texts.set(message.id, message.text || '');
      let el = nodes.get(message.id);
      if (!el) {
        el = build(message);
        nodes.set(message.id, el);
        root.appendChild(el);
        paintMedia(el, message);
        const time = el.querySelector('time');
        time.textContent = message.time || '';
        time.hidden = !message.time;
      }
      el.classList.toggle('me', message.who === 'me');
      el.classList.toggle('them', message.who !== 'me');
      el.classList.toggle('is-streaming', message.streaming === true);
      if (stream) scheduleStream(message);
      else paintBody(el, message);
      if (stickToBottom) scrollToEnd();
    },
  };
}
