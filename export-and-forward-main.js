'use strict';

const crypto = require('crypto');
const fs = require('fs');
const { buildExportMarkdown } = require('./export-html');
const { buildExportDocx } = require('./export-docx');

function createExportAndForwardFeature(deps) {
  const {
    ensureGateway,
    shellSessionKeyForAgent,
    sendFieldsForSession,
    formatGatewayError,
    debugEvent,
    broadcastToRenderers,
    path,
    app,
    dialog,
    getAuthorizedMainWindow,
    getAuthorizedHistoryWindow,
    getAuthorizedMaintainingWindow,
    forbiddenSenderResult,
  } = deps;
  const FORWARD_REGISTRY_PATH = () => path.join(app.getPath('userData'), 'forward-sent-registry.json');

const FORWARD_DEDUP_MS = 120_000;
const FORWARD_REGISTRY_RETENTION_MS = 90 * 24 * 60 * 60 * 1000;
const FORWARD_REGISTRY_MAX_ENTRIES = 8000;
const forwardInFlight = new Map();
/** @type {Map<string, number>} */
const recentForwardScopes = new Map();
/** @type {Set<string>} */
const meetingForwardDone = new Set();
/** @type {Map<string, number> | null} */
let forwardSentRegistry = null;
/** @type {Map<string, { sessionKey: string, agentId: string, startedAt: number }>} */
const pendingForwardRuns = new Map();
const FORWARD_WATCH_MS = 5 * 60 * 1000;

function watchForwardSession(sessionKey, agentId, gatewayRunId) {
  if (gatewayRunId) {
    pendingForwardRuns.set(gatewayRunId, {
      sessionKey: String(sessionKey || '').trim(),
      agentId: String(agentId || '').trim(),
      startedAt: Date.now(),
    });
  }
}

function pruneForwardWatchState() {
  const now = Date.now();
  for (const [runId, meta] of pendingForwardRuns) {
    if (now - meta.startedAt > FORWARD_WATCH_MS) pendingForwardRuns.delete(runId);
  }
}

function finishForwardRun(gatewayRunId) {
  pendingForwardRuns.delete(gatewayRunId);
}

const FORWARD_SCOPE_START = '【转发开始】';
const FORWARD_SCOPE_END = '【转发结束】';
const FORWARD_SCOPE_COMMENT = '【留言】';

function extractForwardScopeContent(message) {
  const trimmed = String(message || '').trim();
  const start = trimmed.indexOf(FORWARD_SCOPE_START);
  const end = trimmed.indexOf(FORWARD_SCOPE_END);
  if (start >= 0 && end > start) {
    const body = trimmed.slice(start + FORWARD_SCOPE_START.length, end).trim();
    const commentIdx = trimmed.indexOf(FORWARD_SCOPE_COMMENT, end);
    const comment = commentIdx >= 0
      ? trimmed.slice(commentIdx + FORWARD_SCOPE_COMMENT.length).trim()
      : '';
    return comment ? `${body}\0${comment}` : body;
  }
  return trimmed;
}

function forwardHistoryFingerprint(msg) {
  if (!msg || msg.who !== 'me') return null;
  const text = String(msg.text || '');
  if (!text.includes(FORWARD_SCOPE_START) && !/"kind"\s*:\s*"forwarded-message"/.test(text)) {
    return null;
  }
  const content = extractForwardScopeContent(text);
  if (!content) return null;
  return content.includes('\0') ? content.split('\0')[0] : content;
}

function dedupeForwardHistoryMessages(list) {
  if (!Array.isArray(list) || list.length === 0) return list;
  const out = [];
  for (const msg of list) {
    if (msg?.who !== 'me') {
      out.push(msg);
      continue;
    }
    const fp = forwardHistoryFingerprint(msg);
    if (!fp) {
      out.push(msg);
      continue;
    }
    const prev = out.length > 0 ? out[out.length - 1] : null;
    const prevFp = prev?.who === 'me' ? forwardHistoryFingerprint(prev) : null;
    if (prevFp && prevFp === fp) continue;
    out.push(msg);
  }
  return out;
}

function buildForwardDedupeScope(agentIds, message, dedupeScope) {
  const explicit = typeof dedupeScope === 'string' ? dedupeScope.trim() : '';
  if (explicit) return explicit;
  const normalizedIds = [...new Set(agentIds.map((id) => id.trim()).filter(Boolean))].sort().join(',');
  const contentKey = extractForwardScopeContent(message);
  return crypto
    .createHash('sha256')
    .update(normalizedIds)
    .update('\0')
    .update(contentKey)
    .digest('hex')
    .slice(0, 40);
}

function buildForwardIdempotencyKey(scope, agentId) {
  return `qizi-fwd-${scope}-${agentId}`.slice(0, 120);
}

function isMeetingForwardScope(dedupeScope) {
  return typeof dedupeScope === 'string' && dedupeScope.startsWith('meeting-fwd:');
}

function buildManualForwardAttemptKey() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

function dedupeAgentEntries(rawAgents) {
  const byId = new Map();
  for (const agent of rawAgents) {
    const id = typeof agent?.id === 'string' ? agent.id.trim() : '';
    if (!id || byId.has(id)) continue;
    byId.set(id, agent);
  }
  return [...byId.values()];
}

function uniqueAgentsMatchingIds(rawAgents, ids) {
  const idSet = new Set(
    (Array.isArray(ids) ? ids : [])
      .filter((id) => typeof id === 'string' && id.trim())
      .map((id) => id.trim()),
  );
  if (idSet.size === 0) return [];
  return dedupeAgentEntries(rawAgents.filter((agent) => idSet.has(agent?.id)));
}

function pruneRecentForwardScopes(now = Date.now()) {
  for (const [scope, ts] of recentForwardScopes) {
    if (now - ts > FORWARD_DEDUP_MS) recentForwardScopes.delete(scope);
  }
}

function loadForwardSentRegistry() {
  if (forwardSentRegistry) return forwardSentRegistry;
  forwardSentRegistry = new Map();
  try {
    const raw = fs.readFileSync(FORWARD_REGISTRY_PATH(), 'utf8');
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      for (const [key, ts] of Object.entries(parsed)) {
        if (typeof key === 'string' && typeof ts === 'number') {
          forwardSentRegistry.set(key, ts);
        }
      }
    }
  } catch {
    // ignore missing or corrupt registry
  }
  pruneForwardSentRegistry();
  for (const key of forwardSentRegistry.keys()) {
    const marker = ':meeting-fwd:';
    const pos = key.indexOf(marker);
    if (pos >= 0) {
      const meetingId = key.slice(pos + marker.length).split(':')[0];
      if (meetingId) meetingForwardDone.add(meetingId);
    }
  }
  return forwardSentRegistry;
}

function pruneForwardSentRegistry(now = Date.now()) {
  if (!forwardSentRegistry) return;
  for (const [key, ts] of forwardSentRegistry) {
    if (now - ts > FORWARD_REGISTRY_RETENTION_MS) forwardSentRegistry.delete(key);
  }
  if (forwardSentRegistry.size <= FORWARD_REGISTRY_MAX_ENTRIES) return;
  const sorted = [...forwardSentRegistry.entries()].sort((a, b) => a[1] - b[1]);
  const dropCount = sorted.length - FORWARD_REGISTRY_MAX_ENTRIES;
  for (let i = 0; i < dropCount; i += 1) {
    forwardSentRegistry.delete(sorted[i][0]);
  }
}

function saveForwardSentRegistry() {
  if (!forwardSentRegistry) return;
  pruneForwardSentRegistry();
  try {
    fs.writeFileSync(
      FORWARD_REGISTRY_PATH(),
      JSON.stringify(Object.fromEntries(forwardSentRegistry)),
      'utf8',
    );
  } catch (err) {
    console.warn('[qizi] save forward registry failed:', err.message);
  }
}

function forwardBodyRegistryKey(agentId, message) {
  const agent = String(agentId || '').trim();
  if (!agent) return '';
  const contentKey = extractForwardScopeContent(message);
  const bodyOnly = contentKey.includes('\0') ? contentKey.split('\0')[0] : contentKey;
  if (!bodyOnly) return '';
  const hash = crypto.createHash('sha256').update(bodyOnly).digest('hex').slice(0, 32);
  return `${agent}:fwd-body:${hash}`;
}

function forwardSentRegistryKey(agentId, scope) {
  return `${String(agentId || '').trim()}:${String(scope || '').trim()}`;
}

function isForwardAlreadySent(agentId, scope) {
  const key = forwardSentRegistryKey(agentId, scope);
  if (!key || key === ':') return false;
  return loadForwardSentRegistry().has(key);
}

function isForwardBodyAlreadySent(agentId, message) {
  const key = forwardBodyRegistryKey(agentId, message);
  if (!key || !key.includes(':fwd-body:')) return false;
  return loadForwardSentRegistry().has(key);
}

function markForwardSent(agentId, scope, message) {
  const key = forwardSentRegistryKey(agentId, scope);
  if (key && key !== ':') {
    loadForwardSentRegistry().set(key, Date.now());
    if (scope.startsWith('meeting-fwd:')) {
      const meetingId = scope.split(':')[1];
      if (meetingId) meetingForwardDone.add(meetingId);
    }
  }
  const bodyKey = forwardBodyRegistryKey(agentId, message);
  if (bodyKey && bodyKey.includes(':fwd-body:')) {
    loadForwardSentRegistry().set(bodyKey, Date.now());
  }
  saveForwardSentRegistry();
}

async function forwardMessageToAgents({ agentIds, message, dedupeScope } = {}) {
  const ids = Array.isArray(agentIds)
    ? [...new Set(agentIds.filter((id) => typeof id === 'string' && id.trim()))]
    : [];
  if (ids.length === 0) {
    return { ok: false, error: '请至少选择一个 Agent' };
  }
  const trimmed = typeof message === 'string' ? message.trim() : '';
  if (!trimmed) {
    return { ok: false, error: '转发内容为空' };
  }

  const meetingForward = isMeetingForwardScope(dedupeScope);
  const scope = buildForwardDedupeScope(ids, trimmed, dedupeScope);
  const inFlightKey = meetingForward ? scope : buildManualForwardAttemptKey();

  if (meetingForward) {
    pruneRecentForwardScopes();
    loadForwardSentRegistry();
    const recentTs = recentForwardScopes.get(scope);
    if (recentTs && Date.now() - recentTs < FORWARD_DEDUP_MS) {
      return { ok: true, deduped: true, results: [] };
    }
    if (ids.every((agentId) => isForwardAlreadySent(agentId, scope) || isForwardBodyAlreadySent(agentId, trimmed))) {
      return { ok: true, deduped: true, results: [] };
    }
  }

  if (forwardInFlight.has(inFlightKey)) {
    return forwardInFlight.get(inFlightKey);
  }

  const work = (async () => {
    try {
      const client = ensureGateway();
      await client.waitForConnect();
      const result = await client.request('agents.list', {});
      const mainKey = result?.mainKey || 'main';
      const rawAgents = Array.isArray(result?.agents) ? result.agents : [];
      const targets = uniqueAgentsMatchingIds(rawAgents, ids);
      if (targets.length === 0) {
        return { ok: false, error: '未找到所选 Agent' };
      }
      const matchedEntryCount = rawAgents.filter((agent) => ids.includes(agent?.id)).length;
      if (matchedEntryCount > targets.length) {
        console.warn(
          `[qizi] forward: agents.list had ${matchedEntryCount} entries for ${targets.length} unique target(s); deduped before send`,
        );
      }

      const results = [];
      for (const agent of targets) {
        const sessionKey = shellSessionKeyForAgent(agent.id, mainKey);
        const idempotencyKey = meetingForward
          ? buildForwardIdempotencyKey(scope, agent.id)
          : `qizi-fwd-${inFlightKey}-${agent.id}`.slice(0, 120);
        if (meetingForward && (isForwardAlreadySent(agent.id, scope) || isForwardBodyAlreadySent(agent.id, trimmed))) {
          results.push({
            agentId: agent.id,
            sessionKey,
            ok: true,
            deduped: true,
            runId: idempotencyKey,
          });
          continue;
        }
        try {
          const ack = await client.request('chat.send', {
            sessionKey,
            message: trimmed,
            idempotencyKey,
            ...sendFieldsForSession(sessionKey),
          });
          const gatewayRunId = (ack && ack.runId) || idempotencyKey;
          debugEvent('session', 'forward_sent', {
            agentId: agent.id,
            sessionKey,
            runId: gatewayRunId,
            idempotencyKey,
          });
          if (meetingForward) {
            markForwardSent(agent.id, scope, trimmed);
          }
          watchForwardSession(sessionKey, agent.id, gatewayRunId);
          results.push({
            agentId: agent.id,
            sessionKey,
            ok: true,
            runId: gatewayRunId,
          });
        } catch (err) {
          results.push({
            agentId: agent.id,
            sessionKey,
            ok: false,
            error: formatGatewayError(err),
          });
        }
      }

      const failed = results.filter((entry) => !entry.ok);
      if (failed.length === results.length) {
        return {
          ok: false,
          error: failed.map((entry) => entry.error).filter(Boolean).join('；') || '转发失败',
          results,
        };
      }
      pruneForwardWatchState();
      if (meetingForward && failed.length === 0) {
        recentForwardScopes.set(scope, Date.now());
      }
      const newSends = results.filter((entry) => entry.ok && !entry.deduped);
      if (newSends.length > 0) {
        broadcastToRenderers('openclaw:forward-sent', {
          targets: newSends.map((entry) => ({
            agentId: entry.agentId,
            sessionKey: entry.sessionKey,
            runId: entry.runId,
          })),
        });
      }
      return {
        ok: true,
        deduped: newSends.length === 0,
        results,
      };
    } catch (err) {
      return { ok: false, error: formatGatewayError(err) };
    } finally {
      forwardInFlight.delete(inFlightKey);
    }
  })();

  forwardInFlight.set(inFlightKey, work);
  return work;
}

  function registerIpc(ipcMain) {
    ipcMain.handle('openclaw:forward', (event, payload) => {
      if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
      return forwardMessageToAgents(payload || {});
    });
    ipcMain.handle('openclaw:export:word', async (event, payload) => {
      const win = getAuthorizedMainWindow(event) || getAuthorizedHistoryWindow(event) || getAuthorizedMaintainingWindow(event);
      if (!win) return forbiddenSenderResult();
      const entries = Array.isArray(payload?.entries) ? payload.entries : [];
      if (!entries.length) return { ok: false, error: '没有可导出的消息' };
      if (entries.some((entry) => typeof entry?.html === 'string' && entry.html.trim())) {
        return { ok: false, error: '导出格式无效' };
      }
      const stamp = new Date().toISOString().slice(0, 10);
      const result = await dialog.showSaveDialog(win, {
        title: '保存',
        defaultPath: `qizi-export-${stamp}.md`,
        filters: [
          { name: 'Markdown', extensions: ['md'] },
          { name: 'Word 文档', extensions: ['docx'] },
        ],
      });
      if (result.canceled || !result.filePath) {
        return { ok: false, cancelled: true };
      }
      try {
        let filePath = result.filePath;
        const ext = path.extname(filePath).toLowerCase();
        if (ext !== '.md' && ext !== '.docx') filePath = `${filePath}.md`;
        if (path.extname(filePath).toLowerCase() === '.docx') {
          fs.writeFileSync(filePath, buildExportDocx(entries));
        } else {
          fs.writeFileSync(filePath, buildExportMarkdown(entries), 'utf8');
        }
        return { ok: true, path: filePath };
      } catch (err) {
        return { ok: false, error: err.message || '保存失败' };
      }
    });
  }

  return {
    dedupeAgentEntries,
    isForwardAlreadySent,
    dedupeForwardHistoryMessages,
    pendingForwardRuns,
    finishForwardRun,
    meetingForwardDone,
    forwardMessageToAgents,
    registerIpc,
  };
}

module.exports = { createExportAndForwardFeature };
