const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { buildPrivateChannelCatalog, normalizeSavedChoice } = require('../../private-channel');

function defaultSyncPath() {
  return process.env.QIZI_PHONE_CHANNEL_SYNC
    || path.join(os.homedir(), '.openclaw', 'qizi', 'channel-sync.json');
}

function defaultSeedPath() {
  return path.join(os.homedir(), 'Library', 'Application Support', 'QiziShell', 'private-channel.json');
}

function readJson(file) {
  if (!file) return null;
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function agentIdFromSessionKey(sessionKey) {
  const match = /^agent:([^:]+):/.exec(String(sessionKey || '').trim());
  return match ? match[1] : '';
}

function assertAgentId(agentId) {
  if (!agentId || agentId === '__proto__' || agentId === 'prototype' || agentId === 'constructor') {
    throw new Error('Agent 编号无效');
  }
}

function choiceFromOption(option) {
  if (!option || option.mode !== 'channel' || option.selectable !== true) return null;
  return normalizeSavedChoice({
    mode: 'channel',
    channel: option.channel,
    accountId: option.accountId,
    peerId: option.peerId,
    originatingTo: option.originatingTo,
    sessionKey: option.sessionKey,
    dmScope: option.dmScope,
  });
}

function sessionActivity(session) {
  const raw = session?.updatedAt ?? session?.updatedAtMs ?? session?.lastMessageAt ?? session?.endedAt ?? 0;
  if (typeof raw === 'number' && Number.isFinite(raw)) return raw < 1e12 ? raw * 1000 : raw;
  const parsed = Date.parse(String(raw || ''));
  return Number.isFinite(parsed) ? parsed : 0;
}

function writeJsonAtomic(file, value) {
  const dir = path.dirname(file);
  fs.mkdirSync(dir, { recursive: true });
  const tmp = path.join(dir, `.${path.basename(file)}.${process.pid}.tmp`);
  fs.writeFileSync(tmp, JSON.stringify(value, null, 2));
  fs.renameSync(tmp, file);
}

function createChannelSync(options = {}) {
  const syncPath = options.syncPath || defaultSyncPath();
  const seedPath = options.seedPath === undefined ? defaultSeedPath() : options.seedPath;
  const derived = new Map();

  function normalizeMap(byAgent) {
    const source = byAgent && typeof byAgent === 'object' && !Array.isArray(byAgent) ? byAgent : {};
    const out = {};
    for (const [rawId, value] of Object.entries(source)) {
      const agentId = String(rawId || '').trim();
      if (!agentId || agentId === '__proto__' || agentId === 'prototype' || agentId === 'constructor') continue;
      const choice = normalizeSavedChoice(value);
      if (choice) out[agentId] = choice;
    }
    return out;
  }

  function readByAgent() {
    const own = readJson(syncPath);
    if (own && typeof own === 'object') return normalizeMap(own.byAgent);
    if (!seedPath) return {};
    const seed = readJson(seedPath);
    if (seed && typeof seed === 'object') return normalizeMap(seed.byAgent);
    return {};
  }

  function sendFields(choice) {
    return {
      deliver: true,
      originatingChannel: choice.channel,
      originatingTo: choice.originatingTo,
      originatingAccountId: choice.accountId,
    };
  }

  function updateFromMac(byAgent) {
    if (!byAgent || typeof byAgent !== 'object' || Array.isArray(byAgent)) {
      throw new Error('byAgent 无效');
    }
    const next = {};
    for (const [rawId, value] of Object.entries(byAgent)) {
      const agentId = String(rawId || '').trim();
      assertAgentId(agentId);
      if (value == null) continue;
      const choice = normalizeSavedChoice(value);
      if (!choice) throw new Error(`通道无效: ${agentId}`);
      next[agentId] = choice;
    }
    writeJsonAtomic(syncPath, { byAgent: next });
    derived.clear();
    for (const [agentId, choice] of Object.entries(next)) derived.set(agentId, choice);
    return next;
  }

  function pickDerived(agentId, mainKey, gatewayCatalog) {
    const catalog = gatewayCatalog || {};
    const built = buildPrivateChannelCatalog({
      agentId,
      defaultAgentId: catalog.defaultAgentId || 'main',
      mainKey: mainKey || catalog.mainKey || 'main',
      dmScope: catalog.dmScope,
      channelStatus: catalog.channelStatus || {},
      bindings: catalog.bindings,
      sessions: catalog.sessions,
      savedChoice: null,
    });
    const selectable = (built.options || [])
      .map((option) => ({ option, choice: choiceFromOption(option) }))
      .filter((item) => item.choice);
    if (!selectable.length) return null;
    const activity = new Map();
    for (const session of catalog.sessions || []) {
      const key = String(session?.key || session?.sessionKey || '');
      if (key) activity.set(key, sessionActivity(session));
    }
    let best = selectable[0];
    let bestAt = activity.get(best.choice.sessionKey) || 0;
    for (const item of selectable.slice(1)) {
      const at = activity.get(item.choice.sessionKey) || 0;
      if (at > bestAt) {
        best = item;
        bestAt = at;
      }
    }
    return best.choice;
  }

  function resolveForAgent(agentId, ctx = {}) {
    const id = String(agentId || '').trim() || 'main';
    assertAgentId(id);
    const mainKey = String(ctx.mainKey || 'main').trim() || 'main';
    const saved = readByAgent()[id];
    if (saved) {
      derived.set(id, saved);
      return saved.sessionKey;
    }
    if (ctx.gatewayCatalog) {
      const choice = pickDerived(id, mainKey, ctx.gatewayCatalog);
      if (choice) {
        derived.set(id, choice);
        return choice.sessionKey;
      }
    }
    derived.delete(id);
    return `agent:${id}:${mainKey}`;
  }

  function sendFieldsForSession(sessionKey) {
    const key = String(sessionKey || '').trim();
    if (!key) return { deliver: false };
    for (const choice of Object.values(readByAgent())) {
      if (choice.sessionKey === key) return sendFields(choice);
    }
    for (const choice of derived.values()) {
      if (choice.sessionKey === key) return sendFields(choice);
    }
    return { deliver: false };
  }

  return {
    syncPath,
    updateFromMac,
    resolveForAgent,
    sendFieldsForSession,
  };
}

module.exports = {
  createChannelSync,
  agentIdFromSessionKey,
  defaultSyncPath,
};
