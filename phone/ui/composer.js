const MAX_BYTES = 20 * 1024 * 1024;
const LINE = 22;
const MAX_LINES = 6;
const SEND_ICON = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6"/></svg>';
const STOP_ICON = '<svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true"><rect x="4" y="4" width="16" height="16" rx="3"/></svg>';

function kindOf(file) {
  const type = String(file?.type || '');
  const name = String(file?.name || '');
  if (type.startsWith('image/') || /\.(png|jpe?g|gif|webp|heic|heif)$/i.test(name)) return 'image';
  return 'file';
}

function readFile(file, kind) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve({
      kind,
      name: file.name || (kind === 'image' ? '图片' : '文件'),
      mimeType: file.type || (kind === 'image' ? 'image/jpeg' : 'application/octet-stream'),
      dataUrl: String(reader.result || ''),
    });
    reader.onerror = () => reject(reader.error || new Error('读不到这个文件'));
    reader.readAsDataURL(file);
  });
}

export function createComposer({
  appShell,
  dock,
  form,
  input,
  send,
  plus,
  pendingEl,
  pickAny,
}, { onSend, onAbort, onLayout, notify }) {
  let pending = [];
  let running = false;
  let iconRunning = null;
  let keyboardOpen = false;
  let focused = document.activeElement === input;
  let baseHeight = Math.max(window.innerHeight, window.visualViewport?.height || 0);
  let resyncTimers = [];

  function isCompact() {
    return !focused && !keyboardOpen && !input.value && pending.length === 0;
  }

  function syncComposerState() {
    const compact = isCompact();
    form.classList.toggle('is-compact', compact);
    const hasContent = Boolean(input.value.trim() || pending.length > 0);
    const canSummon = !running && !hasContent && compact;
    send.disabled = !running && !hasContent && !canSummon;
    send.classList.toggle('is-stop', running);
    send.classList.toggle('is-ready', !running && hasContent);
    send.classList.toggle('is-idle', !running && !hasContent);
    if (iconRunning !== running) {
      send.innerHTML = running ? STOP_ICON : SEND_ICON;
      iconRunning = running;
    }
    send.setAttribute('aria-label', running ? '停止生成' : (canSummon ? '输入消息' : '发送'));
    return compact;
  }

  function fit() {
    syncComposerState();
    input.style.height = 'auto';
    const max = LINE * MAX_LINES + 14;
    const next = Math.min(Math.max(input.scrollHeight, 36), max);
    input.style.height = `${next}px`;
    input.style.overflowY = input.scrollHeight > max ? 'auto' : 'hidden';
    if (onLayout) onLayout();
  }

  function paintPending() {
    pendingEl.hidden = pending.length === 0;
    pendingEl.replaceChildren();
    pending.forEach((item, index) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      if (item.kind === 'image' && item.dataUrl) {
        const img = document.createElement('img');
        img.alt = '';
        img.src = item.dataUrl;
        chip.appendChild(img);
      }
      const label = document.createElement('span');
      label.textContent = `${item.name} ×`;
      chip.appendChild(label);
      chip.addEventListener('click', () => {
        pending.splice(index, 1);
        paintPending();
      });
      pendingEl.appendChild(chip);
    });
    fit();
  }

  async function addFiles(list) {
    for (const file of list) {
      if (!file) continue;
      if (file.size > MAX_BYTES) {
        notify(`${file.name || '文件'} 超过 20MB`);
        continue;
      }
      try {
        pending.push(await readFile(file, kindOf(file)));
      } catch {
        notify(`${file.name || '文件'} 读不到`);
      }
    }
    paintPending();
  }

  function syncKeyboard() {
    if (!appShell) return;
    const vv = window.visualViewport;
    const vvH = vv ? Math.round(vv.height) : window.innerHeight;
    const isPortrait = window.innerWidth < window.innerHeight;
    const screenMin = (isPortrait && window.screen?.height) ? Math.round(window.screen.height - 80) : 0;
    baseHeight = Math.max(baseHeight, window.innerHeight, vvH);
    const refHeight = Math.max(baseHeight, screenMin);
    keyboardOpen = Boolean(vv && (refHeight - vvH > 80));
    if (keyboardOpen) {
      if (window.scrollY !== 0) window.scrollTo(0, 0);
      const top = Math.round(vv.offsetTop);
      const height = Math.round(vv.height);
      appShell.style.position = 'fixed';
      appShell.style.left = '0';
      appShell.style.right = '0';
      appShell.style.top = `${top}px`;
      appShell.style.height = `${height}px`;
      if (dock) dock.style.paddingBottom = '6px';
    } else {
      appShell.style.position = '';
      appShell.style.left = '';
      appShell.style.right = '';
      appShell.style.top = '';
      appShell.style.height = '';
      if (dock) dock.style.paddingBottom = '';
      if (window.scrollY !== 0) window.scrollTo(0, 0);
    }
    syncComposerState();
    if (onLayout) onLayout();
  }

  function anchorPicker() {
    const rect = plus.getBoundingClientRect();
    pickAny.style.left = `${Math.round(rect.left)}px`;
    pickAny.style.top = `${Math.round(rect.top)}px`;
    pickAny.style.width = `${Math.max(1, Math.round(rect.width))}px`;
    pickAny.style.height = `${Math.max(1, Math.round(rect.height))}px`;
  }

  function isInputActive() {
    return focused || keyboardOpen || document.activeElement === input;
  }

  function dismissKeyboard() {
    if (document.activeElement === input) {
      input.blur();
    } else if (focused) {
      focused = false;
      fit();
      resyncKeyboard();
    }
  }

  function resetPickerAnchor() {
    pickAny.style.left = '-9999px';
  }

  plus.addEventListener('click', () => {
    anchorPicker();
    pickAny.click();
  });
  pickAny.addEventListener('change', () => {
    resetPickerAnchor();
    void addFiles(pickAny.files);
    pickAny.value = '';
  });
  pickAny.addEventListener('cancel', resetPickerAnchor);
  send.addEventListener('click', (event) => {
    if (!running && !input.value.trim() && pending.length === 0 && isCompact()) {
      event.preventDefault();
      input.focus();
    }
  });
  form.addEventListener('click', (event) => {
    if (isCompact() && !event.target.closest('#plus, #send, #input')) {
      input.focus();
    }
  });
  input.addEventListener('input', fit);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (running) {
      onAbort();
      return;
    }
    const text = input.value.trim();
    if (!text && pending.length === 0) return;
    const attachments = pending.splice(0);
    input.value = '';
    paintPending();
    onSend({ text, attachments });
  });
  document.addEventListener('paste', (event) => {
    const items = [...(event.clipboardData?.items || [])];
    const files = [];
    for (const item of items) {
      if (item.kind !== 'file') continue;
      const file = item.getAsFile();
      if (file) files.push(file);
    }
    if (!files.length) return;
    event.preventDefault();
    void addFiles(files);
  });
  if (window.visualViewport) {
    window.visualViewport.addEventListener('resize', syncKeyboard);
    window.visualViewport.addEventListener('scroll', syncKeyboard);
  }
  window.addEventListener('resize', syncKeyboard);
  const resyncKeyboard = () => {
    for (const id of resyncTimers) clearTimeout(id);
    resyncTimers = [];
    syncKeyboard();
    for (const delay of [60, 180, 350]) {
      resyncTimers.push(setTimeout(syncKeyboard, delay));
    }
  };
  input.addEventListener('focus', () => {
    focused = true;
    fit();
    resyncKeyboard();
  });
  input.addEventListener('blur', () => {
    focused = false;
    fit();
    resyncKeyboard();
  });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') resyncKeyboard();
  });
  window.addEventListener('pageshow', resyncKeyboard);
  window.addEventListener('orientationchange', () => {
    baseHeight = 0;
    resyncKeyboard();
  });
  syncKeyboard();
  fit();

  return {
    setRunning(on) {
      running = on === true;
      fit();
    },
    keyboardOpen() {
      return keyboardOpen;
    },
    isFocused: isInputActive,
    dismissKeyboard,
  };
}
