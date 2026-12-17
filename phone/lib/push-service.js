const fs = require('node:fs');
const path = require('node:path');
const { agentIdFromSessionKey } = require('./channel-sync');

function defaultPushDir() {
  return path.join(__dirname, '..', '..');
}

function readJson(file) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function writePrivate(file, value) {
  fs.writeFileSync(file, JSON.stringify(value), { mode: 0o600 });
  try { fs.chmodSync(file, 0o600); } catch { /* mode already set */ }
}

function subscriptionOf(body) {
  const endpoint = typeof body?.endpoint === 'string' ? body.endpoint : '';
  const p256dh = body?.keys?.p256dh;
  const auth = body?.keys?.auth;
  if (!endpoint.startsWith('https://') || typeof p256dh !== 'string' || typeof auth !== 'string') return null;
  return { endpoint, keys: { p256dh, auth } };
}

function buildPushPayload({ title, body, tag, agentId, sessionKey }) {
  return {
    title: title || 'QiziShell',
    body: String(body || '').slice(0, 140),
    tag: tag || sessionKey || 'qizi',
    agentId: agentId || agentIdFromSessionKey(sessionKey) || '',
  };
}

function createPushService(options = {}) {
  const dir = options.dir || defaultPushDir();
  const vapidPath = path.join(dir, 'vapid.json');
  const subsPath = path.join(dir, 'push-subscriptions.json');
  const titleFor = typeof options.titleFor === 'function' ? options.titleFor : () => 'QiziShell';
  let webpush = options.webPush;
  if (webpush === undefined) {
    try {
      webpush = require('web-push');
    } catch {
      webpush = null;
    }
  }

  const pushedRuns = new Map();

  function loadVapid() {
    if (!webpush) return null;
    const saved = readJson(vapidPath);
    if (saved?.publicKey && saved?.privateKey) return saved;
    const generated = webpush.generateVAPIDKeys();
    writePrivate(vapidPath, generated);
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
    writePrivate(subsPath, list);
  }

  function rememberSubscription(sub) {
    const list = loadSubs().filter((item) => item.endpoint !== sub.endpoint);
    list.push(sub);
    saveSubs(list);
  }

  async function sendPush(payload, only) {
    if (!webpush || !vapid) return;
    const subs = only ? [only] : loadSubs();
    const raw = JSON.stringify(buildPushPayload(payload));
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

  function notifyPush({ sessionKey, agentId, runId, text }) {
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
      title: titleFor(sessionKey),
      body: body.slice(0, 140),
      tag: sessionKey || 'qizi',
      sessionKey,
      agentId: agentId || agentIdFromSessionKey(sessionKey),
    });
  }

  return {
    ready: Boolean(webpush && vapid),
    publicKey: vapid?.publicKey || '',
    subscriptionOf,
    rememberSubscription,
    sendPush,
    notifyPush,
    buildPushPayload,
  };
}

module.exports = {
  createPushService,
  buildPushPayload,
  subscriptionOf,
};
