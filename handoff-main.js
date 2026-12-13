function createHandoffFeature({
  extractMessageText,
  getSessionKey,
  ensureGateway,
  invalidateDisplayChatHistory,
  debugEvent,
  formatGatewayError,
  isMeetingA2ASessionKey,
  parseAgentIdFromSessionKey,
  shellSessionKeyForAgent,
  getGateway,
  convertHistoryMessages,
  broadcastToRenderers,
}) {
  const pendingHandoffRuns = new Map();
  const handoffInFlightSessions = new Set();
  const backgroundInjectWatermarks = new Map();
  const BACKGROUND_INJECT_WATERMARK_MAX = 100;
  /** 原生 chat 事件已经把同一段正文送到界面后，注入检查不再发第二次。 */
  const recentExternalChatTexts = new Map();
  const CHILD_STATUS_MISSING_OPEN_MS = 15 * 60 * 1000;
  const backgroundInjectTimers = new Map();

  function handleHandoffGatewayChatEvent(payload) {
    const runId = payload?.runId != null ? String(payload.runId) : '';
    const pending = runId ? pendingHandoffRuns.get(runId) : null;
    if (!pending) return false;
    const text = extractMessageText(payload?.message);
    if (text && text.length >= pending.text.length) pending.text = text;
    if (payload.state === 'final') {
      clearTimeout(pending.timer);
      pendingHandoffRuns.delete(runId);
      pending.resolve(pending.text.trim());
    } else if (payload.state === 'error' || payload.state === 'aborted') {
      clearTimeout(pending.timer);
      pendingHandoffRuns.delete(runId);
      pending.reject(new Error(payload.errorMessage || '摘要生成中断'));
    }
    return true;
  }

  async function runSilentHandoffSummary(client, sessionKey) {
    const prompt = [
      '[系统 · 会话交接摘要]',
      '请用 500 字以内提炼当前会话的交接卡，直接输出正文，不要寒暄、不要调用任何工具：',
      '1. 正在进行的任务与当前进展',
      '2. 已确认的结论、约束与关键文件路径',
      '3. 下一步待办事项',
    ].join('\n');
    const idempotencyKey = `qizi-handoff-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
    return new Promise(async (resolve, reject) => {
      const entry = {
        text: '',
        runId: idempotencyKey,
        resolve,
        reject,
        timer: null,
      };
      entry.timer = setTimeout(() => {
        pendingHandoffRuns.delete(entry.runId);
        pendingHandoffRuns.delete(idempotencyKey);
        reject(new Error('提炼交接摘要超时'));
      }, 45_000);
      if (typeof entry.timer.unref === 'function') entry.timer.unref();
      pendingHandoffRuns.set(idempotencyKey, entry);
      try {
        const ack = await client.request('chat.send', {
          sessionKey,
          message: prompt,
          deliver: false,
          idempotencyKey,
        }, { timeoutMs: 20_000 });
        const serverRunId = ack?.runId ? String(ack.runId) : '';
        if (serverRunId && serverRunId !== idempotencyKey) {
          pendingHandoffRuns.delete(idempotencyKey);
          entry.runId = serverRunId;
          pendingHandoffRuns.set(serverRunId, entry);
        }
      } catch (err) {
        clearTimeout(entry.timer);
        pendingHandoffRuns.delete(entry.runId);
        pendingHandoffRuns.delete(idempotencyKey);
        reject(err);
      }
    });
  }

  function resetStillBusy(err) {
    const message = String(err?.message || '');
    return /still active|try again|changed before reset|timeout/i.test(message);
  }

  const OPEN_CHILD_STATUSES = new Set(['queued', 'running']);
  const FINISHED_CHILD_STATUSES = new Set(['done', 'failed', 'interrupted', 'killed', 'timeout']);

  function sessionRowKey(row) {
    return String(row?.key || row?.sessionKey || '').trim();
  }

  function sessionIsChildOf(row, key) {
    const parent = String(row?.parentSessionKey || '').trim();
    const spawnedBy = String(row?.spawnedBy || '').trim();
    return parent === key || spawnedBy === key;
  }

  function childActivityMs(row) {
    const raw = row.updatedAt ?? row.updatedAtMs ?? row.lastActivityAt ?? row.startedAt;
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw < 1e12 ? raw * 1000 : raw;
    if (raw == null || raw === '') return 0;
    const parsed = Date.parse(String(raw));
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function childSessionStillOpen(row) {
    if (!row || typeof row !== 'object') return false;
    if (row.hasActiveRun === true) return true;
    if (Number(row.backgroundProcessCount) > 0) return true;
    const status = String(row.status || row.state || '').trim().toLowerCase();
    if (OPEN_CHILD_STATUSES.has(status)) return true;
    if (status && FINISHED_CHILD_STATUSES.has(status)) return false;
    if (row.endedAt || row.ended || row.finishedAt || row.completedAt) return false;
    if (status) return false;
    const at = childActivityMs(row);
    if (!at) return false;
    const age = Date.now() - at;
    return age >= 0 && age <= CHILD_STATUS_MISSING_OPEN_MS;
  }

  function rememberBackgroundInjectWatermark(sessionKey, sig) {
    if (backgroundInjectWatermarks.has(sessionKey)) backgroundInjectWatermarks.delete(sessionKey);
    backgroundInjectWatermarks.set(sessionKey, sig);
    while (backgroundInjectWatermarks.size > BACKGROUND_INJECT_WATERMARK_MAX) {
      const oldest = backgroundInjectWatermarks.keys().next().value;
      if (!oldest) break;
      backgroundInjectWatermarks.delete(oldest);
    }
  }

  function noteExternalSessionChat(sessionKey, text) {
    const key = String(sessionKey || '').trim();
    const body = String(text || '').trim().slice(0, 400);
    if (!key || !body) return;
    if (recentExternalChatTexts.has(key)) recentExternalChatTexts.delete(key);
    recentExternalChatTexts.set(key, { body, at: Date.now() });
    while (recentExternalChatTexts.size > BACKGROUND_INJECT_WATERMARK_MAX) {
      const oldest = recentExternalChatTexts.keys().next().value;
      if (!oldest) break;
      recentExternalChatTexts.delete(oldest);
    }
  }

  function externalChatAlreadyDelivered(sessionKey, text) {
    const prior = recentExternalChatTexts.get(sessionKey);
    if (!prior || Date.now() - prior.at > 2 * 60 * 1000) return false;
    const body = String(text || '').trim().slice(0, 400);
    if (!body) return false;
    return prior.body === body || prior.body.startsWith(body) || body.startsWith(prior.body);
  }

  function historyRowModelName(row) {
    const model = row?.model;
    if (typeof model === 'string') return model.trim().toLowerCase();
    if (model && typeof model === 'object') {
      return String(model.id || model.name || model.model || '').trim().toLowerCase();
    }
    return '';
  }

  function isNativeAnnounceRow(row) {
    const provider = String(row?.provider || '').trim().toLowerCase();
    return provider === 'openclaw' && historyRowModelName(row) === 'automation-result';
  }

  async function activeChildSessionError(client, key) {
    const paramSets = [
      { limit: 500, includeGlobal: true, includeUnknown: true },
      { limit: 500 },
    ];
    let sessions = null;
    for (const params of paramSets) {
      try {
        const listed = await client.request('sessions.list', params, { timeoutMs: 20_000 });
        if (Array.isArray(listed?.sessions)) {
          sessions = listed.sessions;
          break;
        }
      } catch (err) {
        debugEvent('session', 'session_handoff_child_list_failed', { sessionKey: key, error: err?.message || String(err) });
      }
    }
    if (!sessions) return null;
    const active = sessions.find((row) => (
      sessionIsChildOf(row, key)
      && sessionRowKey(row) !== key
      && childSessionStillOpen(row)
    ));
    if (!active) return null;
    return '当前有子会话正在运行，请等待完成后再交接';
  }

  async function resetSessionForHandoff(client, key) {
    let lastErr;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      try {
        await client.request('sessions.reset', { key, reason: 'new' }, { timeoutMs: 60_000 });
        return;
      } catch (err) {
        lastErr = err;
        if (!resetStillBusy(err) || attempt === 7) throw err;
        await new Promise((resolve) => setTimeout(resolve, 1500 * (attempt + 1)));
      }
    }
    throw lastErr;
  }

  async function waitUntilSessionReset(client, key) {
    for (let attempt = 0; attempt < 6; attempt += 1) {
      const opened = await client.request('chat.history', {
        sessionKey: key,
        limit: 30,
      }, { timeoutMs: 20_000 });
      const rows = Array.isArray(opened?.messages) ? opened.messages : [];
      const leftover = rows.filter((row) => !(
        row?.role === 'system' && row?.__openclaw?.kind === 'reset'
      ));
      const tokens = opened?.sessionInfo?.totalTokens;
      if (leftover.length === 0 || tokens === 0) return;
      await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
    }
    throw new Error('新会话没有打开，原会话还在');
  }

  async function performSessionHandoff({ sessionKey } = {}) {
    const key = String(sessionKey || getSessionKey() || '').trim();
    if (!key) return { ok: false, error: '未指定会话' };
    if (handoffInFlightSessions.has(key)) {
      return { ok: false, error: '该会话正在交接中' };
    }
    handoffInFlightSessions.add(key);
    try {
      const client = ensureGateway();
      await client.waitForConnect();
      const blockedBefore = await activeChildSessionError(client, key);
      if (blockedBefore) return { ok: false, error: blockedBefore };
      const summary = await runSilentHandoffSummary(client, key);
      if (!summary) {
        return { ok: false, error: '未生成有效交接摘要，已取消重置' };
      }
      const blocked = await activeChildSessionError(client, key);
      if (blocked) return { ok: false, error: blocked };
      await resetSessionForHandoff(client, key);
      invalidateDisplayChatHistory(key);
      await waitUntilSessionReset(client, key);
      await client.request('chat.inject', {
        sessionKey: key,
        label: '新会话交接摘要',
        message: `【新会话交接摘要】\n${summary}`,
      }, { timeoutMs: 20_000 });
      debugEvent('session', 'session_handoff_done', { sessionKey: key, summaryChars: summary.length });
      return { ok: true, sessionKey: key, summary };
    } catch (err) {
      return { ok: false, error: formatGatewayError(err) || err?.message || '交接失败' };
    } finally {
      handoffInFlightSessions.delete(key);
    }
  }

  function scheduleBackgroundInjectCheck(sessionKey) {
    const key = String(sessionKey || '').trim();
    if (!key || isMeetingA2ASessionKey(key)) return;
    const agentId = parseAgentIdFromSessionKey(key);
    if (!agentId || key !== shellSessionKeyForAgent(agentId)) return;
    if (backgroundInjectTimers.has(key)) clearTimeout(backgroundInjectTimers.get(key));
    const timer = setTimeout(() => {
      backgroundInjectTimers.delete(key);
      void inspectBackgroundInjectedSession(key);
    }, 350);
    if (typeof timer.unref === 'function') timer.unref();
    backgroundInjectTimers.set(key, timer);
  }

  async function inspectBackgroundInjectedSession(sessionKey) {
    if (!getGateway()?.connected) return;
    if (sessionKey === getSessionKey()) return;
    try {
      const res = await getGateway().request('chat.history', {
        sessionKey,
        limit: 3,
        maxChars: 2000,
      }, { timeoutMs: 10_000 });
      const rows = Array.isArray(res?.messages) ? res.messages : [];
      const converted = convertHistoryMessages(rows);
      const latest = [...converted].reverse().find((m) => m && m.who === 'them' && String(m.text || '').trim());
      if (!latest) return;
      const ts = Number(latest.sentAtMs || 0);
      const sig = `${latest.serverId || ''}:${ts}:${String(latest.text || '').slice(0, 60)}`;
      const nativeAnnounce = [...rows].reverse().some(isNativeAnnounceRow);
      if (ts > 0 && Date.now() - ts > 5 * 60 * 1000) {
        rememberBackgroundInjectWatermark(sessionKey, sig);
        return;
      }
      if (backgroundInjectWatermarks.get(sessionKey) === sig) return;
      rememberBackgroundInjectWatermark(sessionKey, sig);
      // --announce 先走正常 chat 事件（model=automation-result）。同一段正文已经送到界面时，这里不再响第二次。
      if (nativeAnnounce && externalChatAlreadyDelivered(sessionKey, latest.text)) return;
      if (!nativeAnnounce && externalChatAlreadyDelivered(sessionKey, latest.text)) return;
      broadcastToRenderers('openclaw:session-chat', {
        sessionKey,
        gatewayRunId: `inject:${sig}`,
        passive: true,
        state: 'final',
        text: String(latest.text || '').slice(0, 400),
        injected: true,
      });
    } catch {
      // non-fatal background unread check
    }
  }

  return {
    handleHandoffGatewayChatEvent,
    runSilentHandoffSummary,
    performSessionHandoff,
    scheduleBackgroundInjectCheck,
    inspectBackgroundInjectedSession,
    childSessionStillOpen,
    noteExternalSessionChat,
  };
}

module.exports = { createHandoffFeature };
