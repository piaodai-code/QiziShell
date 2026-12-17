const PUSH_ORIGIN = 'https://server.dog-haddock.ts.net:4443';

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

export function createPush({ button, note }) {
  let pushKey = '';

  function showNote(text) {
    note.textContent = text;
    note.hidden = !text;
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

  async function prepare() {
    if (!window.isSecureContext || !('serviceWorker' in navigator) || typeof Notification === 'undefined') {
      button.hidden = true;
      return;
    }
    if (iosBrowser() && !standaloneApp()) {
      showNote('请点底部分享，选「添加到主屏幕」，再用那个图标打开后点「提醒」。');
    }
    try {
      await navigator.serviceWorker.register('/sw.js');
      const keyRes = await fetch('/api/push/key');
      const keyBody = await keyRes.json();
      if (keyBody.ok && keyBody.publicKey) pushKey = keyBody.publicKey;
      if (Notification.permission !== 'granted') {
        button.hidden = false;
        return;
      }
      const existing = await (await navigator.serviceWorker.ready).pushManager.getSubscription();
      if (!existing) {
        button.hidden = false;
        return;
      }
      await saveSubscription(existing);
      button.hidden = true;
      showNote('');
    } catch {
      button.hidden = false;
    }
  }

  function enable() {
    if (location.origin !== PUSH_ORIGIN) {
      location.assign(`${PUSH_ORIGIN}/`);
      return;
    }
    if (!window.isSecureContext || typeof Notification === 'undefined' || !('serviceWorker' in navigator)) {
      showNote('这个地址还不能向系统要授权。请打开加密地址后再试。');
      return;
    }
    if (iosBrowser() && !standaloneApp()) {
      showNote('请点底部分享，选「添加到主屏幕」，再用那个图标打开后点「提醒」。');
      return;
    }
    button.disabled = true;
    Notification.requestPermission().then(async (permission) => {
      if (permission !== 'granted') {
        button.textContent = '未允许';
        button.disabled = false;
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
      button.hidden = true;
      showNote('');
    }).catch(() => {
      button.textContent = '没能开启';
      button.disabled = false;
    });
  }

  button.addEventListener('click', enable);
  return { prepare };
}
