const { startMeetingGroupRelay } = require('./meeting-group');
const {
  listFinishedMeetings,
  saveFinishedMeeting,
  loadFinishedMeeting,
  listPriorSummaries,
  priorTopicExcerpt,
} = require('./meeting-record-remote');
const {
  buildMeetingSessionKey,
  isModeratorPostCloseStub,
} = require('./meeting-protocol');
const {
  PRESET_ID_RE,
  MEETING_RULES_VERSION,
  meetingPresetId,
  buildMeetingPresetMarkdown,
  presetFromMarkdown,
  customRequirementsForSave,
  unsavedMeetingParameters,
} = require('./meeting-preset-doc');
const { normalizeRoundCount, resolveAgentLabel } = require('./meeting-common');
const { prepareReadingReportPath, isMissingGatewayMethod } = require('./meeting-report-file');
const {
  findModeratorFinalMessage,
  buildMeetingForwardPayload,
  isMeetingClosingStub,
} = require('./meeting-forward');

function createMeetingFeature({
  ipcMain,
  ensureGateway,
  formatGatewayError,
  getAuthorizedMainWindow,
  forbiddenSenderResult,
  safeSendTo,
  getMainWindow,
  extractMessageText,
  looksLikeLeakedToolPayloadText,
  resolveDeltaText,
  shellSessionKeyForAgent,
  forwardMessageToAgents,
  isForwardAlreadySent,
  meetingForwardDone,
  ensureGatewaySessionSubscription,
  getGateway,
}) {
  const pendingMeetingRuns = new Map();
  const subscribedMeetingSessions = new Set();
  let meetingBriefingRunning = false;
  let meetingBriefingCancelled = false;
  let activeMeetingSessionKey = null;
  let activeMeetingMeta = null;
  let activeMeetingRelay = null;
  let activeMeetingForwardConfig = null;
  let activeMeetingTranscript = [];

  function broadcastMeetingEvent(event) {
    const mainWindow = getMainWindow();
    if (mainWindow && !mainWindow.isDestroyed()) {
      safeSendTo(mainWindow.webContents, 'qizi-meeting:event', event);
    }
  }

  function setActiveMeetingMeta(meta) {
    activeMeetingMeta = meta;
    activeMeetingSessionKey = meta?.sessionKey || null;
  }

  function clearActiveMeeting() {
    subscribedMeetingSessions.clear();
    activeMeetingSessionKey = null;
    activeMeetingMeta = null;
    activeMeetingRelay = null;
    activeMeetingForwardConfig = null;
    activeMeetingTranscript = [];
  }

  function finishMeetingRun(gatewayRunId, outcome) {
    const run = pendingMeetingRuns.get(gatewayRunId);
    if (!run || run.settled) return;
    run.settled = true;
    if (run.timeout) clearTimeout(run.timeout);
    pendingMeetingRuns.delete(gatewayRunId);
    if (run.stoppingForTools && (outcome.stoppedForTools || outcome.aborted)) {
      run.resolve({ text: outcome.text || run.fullText || '', stoppedForTools: true });
      return;
    }
    if (outcome.stoppedForTools) {
      run.resolve({ text: outcome.text || run.fullText || '', stoppedForTools: true });
      return;
    }
    if (outcome.error) {
      run.reject(new Error(formatGatewayError(new Error(outcome.error))));
      return;
    }
    if (outcome.aborted) {
      run.reject(new Error('回复已中止'));
      return;
    }
    run.resolve({ text: outcome.text || run.fullText || '' });
  }

  function handleMeetingGatewayChatEvent(payload) {
    const found = findPendingMeetingRun(payload);
    if (!found) return false;
    const { id, run } = found;
    run.lastEventAt = Date.now();
    if (typeof run.armIdle === 'function') run.armIdle();
    if (payload.state === 'delta') {
      run.fullText = resolveDeltaText(run.fullText, payload);
      if (typeof run.onDelta === 'function') {
        run.onDelta(run.fullText);
      }
      return true;
    }
    if (payload.state === 'final') {
      const finalText = extractMessageText(payload.message);
      if (finalText && finalText.length >= run.fullText.length && !looksLikeLeakedToolPayloadText(finalText)) {
        run.fullText = finalText;
      }
      finishMeetingRun(id, { ok: true, text: run.fullText });
      return true;
    }
    if (payload.state === 'aborted') {
      finishMeetingRun(id, { aborted: true, text: run.fullText });
      return true;
    }
    if (payload.state === 'error') {
      finishMeetingRun(id, { error: payload.errorMessage || 'chat error' });
      return true;
    }
    return true;
  }

  function findPendingMeetingRun(payload) {
    const runId = payload?.runId == null ? '' : String(payload.runId);
    if (runId && pendingMeetingRuns.has(runId)) {
      return { id: runId, run: pendingMeetingRuns.get(runId) };
    }
    const sessionKey = typeof payload?.sessionKey === 'string' ? payload.sessionKey.trim() : '';
    if (!sessionKey) return null;
    const matches = [];
    for (const [id, run] of pendingMeetingRuns.entries()) {
      if (run.sessionKey === sessionKey) matches.push({ id, run });
    }
    return matches.length === 1 ? matches[0] : null;
  }

  function noteMeetingRunActivity(payload, { tool = false } = {}) {
    const found = findPendingMeetingRun(payload);
    if (!found || found.run.settled) return;
    const { id, run } = found;
    run.lastEventAt = Date.now();
    if (typeof run.armIdle === 'function') run.armIdle();
    if (tool && run.stopOnTools && !String(run.fullText || '').trim() && !run.stoppingForTools) {
      run.stoppingForTools = true;
      void (async () => {
        await abortMeetingChatRun(run.sessionKey, id);
        finishMeetingRun(id, { stoppedForTools: true, text: '' });
      })();
    }
  }

  async function abortMeetingChatRun(sessionKey, runId) {
    try {
      const client = ensureGateway();
      if (!client?.connected) return;
      await client.request('chat.abort', { sessionKey, runId });
    } catch (err) {
      console.warn('[qizi] meeting chat.abort failed:', err?.message || err);
    }
  }

  async function subscribeMeetingSession(client, sessionKey) {
    if (!sessionKey || subscribedMeetingSessions.has(sessionKey)) return;
    subscribedMeetingSessions.add(sessionKey);
    try {
      await client.request('sessions.messages.subscribe', { key: sessionKey });
    } catch (err) {
      subscribedMeetingSessions.delete(sessionKey);
      console.warn('[qizi] meeting session subscribe failed:', err?.message || err);
    }
  }

  async function resetMeetingSessions(record) {
    const meetingId = String(record?.id || '').trim();
    if (!meetingId) return;
    const agentIds = [record.moderatorAgentId, ...(record.participantAgentIds || [])]
      .map((id) => String(id || '').trim())
      .filter(Boolean);
    try {
      const client = ensureGateway();
      if (!client?.connected) return;
      for (const agentId of agentIds) {
        const key = buildMeetingSessionKey(agentId, meetingId);
        try {
          await client.request('sessions.reset', { key, reason: 'new' });
        } catch (err) {
          console.warn('[qizi] meeting session reset failed:', key, err?.message || err);
        }
      }
    } catch (err) {
      console.warn('[qizi] meeting session reset failed:', err?.message || err);
    }
  }

  function runMeetingChatTurn(sessionKey, message, {
    timeoutMs = 180000,
    absoluteTimeoutMs,
    onDelta,
    stopOnTools = false,
  } = {}) {
    return new Promise((resolve, reject) => {
      const idleMs = timeoutMs;
      const absoluteMs = typeof absoluteTimeoutMs === 'number' ? absoluteTimeoutMs : timeoutMs;
      const startedAt = Date.now();
      let gatewayRunId = '';
      let settled = false;

      const fail = (error) => {
        if (settled) return;
        settled = true;
        const run = gatewayRunId ? pendingMeetingRuns.get(gatewayRunId) : null;
        if (run) {
          run.settled = true;
          if (run.timeout) clearTimeout(run.timeout);
          pendingMeetingRuns.delete(gatewayRunId);
        }
        const runId = gatewayRunId;
        void (async () => {
          if (runId) await abortMeetingChatRun(sessionKey, runId);
          reject(error instanceof Error ? error : new Error(String(error || '会议发言失败')));
        })();
      };

      const succeed = (value) => {
        if (settled) return;
        settled = true;
        resolve(value);
      };

      void (async () => {
        try {
          const client = ensureGateway();
          await client.waitForConnect();
          await subscribeMeetingSession(client, sessionKey);
          const idempotencyKey = `qizi-meeting-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
          const ack = await client.request('chat.send', {
            sessionKey,
            message,
            deliver: false,
            idempotencyKey,
          });
          gatewayRunId = (ack && ack.runId) || idempotencyKey;
        } catch (err) {
          fail(err);
          return;
        }

        const armIdle = () => {
          const run = pendingMeetingRuns.get(gatewayRunId);
          if (!run || run.settled || settled) return;
          if (run.timeout) clearTimeout(run.timeout);
          const remain = absoluteMs - (Date.now() - startedAt);
          if (remain <= 0) {
            fail(new Error('会议发言超时'));
            return;
          }
          run.timeout = setTimeout(() => {
            fail(new Error('会议发言超时'));
          }, Math.min(idleMs, remain));
          run.timeout.unref?.();
        };

        pendingMeetingRuns.set(gatewayRunId, {
          fullText: '',
          sessionKey,
          stopOnTools,
          stoppingForTools: false,
          settled: false,
          armIdle,
          resolve: (value) => succeed(value),
          reject: (err) => fail(err),
          timeout: null,
          lastEventAt: Date.now(),
          onDelta,
        });
        armIdle();
      })();
    });
  }

  function resolveExecAgentLabel(config, agentId) {
    return resolveAgentLabel(config?.agentCatalog || [], agentId);
  }

  async function maybeForwardMeetingConclusion(config, messages, meetingId) {
    const agentId = String(config?.postMeetingExecAgentId || '').trim();
    if (!agentId) return null;

    const execSessionKey = shellSessionKeyForAgent(agentId);
    const normalizedMeetingId = String(meetingId || '').trim();
    const label = resolveExecAgentLabel(config, agentId);
    const goal = String(config?.goal || '').trim();

    const finalMsg = findModeratorFinalMessage(messages, config.moderatorAgentId);
    let forwardMessage = '';
    if (finalMsg?.text?.trim()
      && !isMeetingClosingStub(finalMsg.text)
      && !isModeratorPostCloseStub(finalMsg.text)) {
      forwardMessage = buildMeetingForwardPayload(config, finalMsg);
    }

    const dedupeScope = normalizedMeetingId
      ? `meeting-fwd:${normalizedMeetingId}:${agentId}`
      : undefined;
    if (dedupeScope && isForwardAlreadySent(agentId, dedupeScope)) {
      meetingForwardDone.add(normalizedMeetingId);
      return {
        ok: true,
        agentId,
        sessionKey: execSessionKey,
        forwardMessage,
        goal,
        label,
        deduped: true,
      };
    }
    if (normalizedMeetingId && meetingForwardDone.has(normalizedMeetingId)) {
      return {
        ok: true,
        agentId,
        sessionKey: execSessionKey,
        forwardMessage,
        goal,
        label,
        deduped: true,
      };
    }

    if (!finalMsg?.text?.trim()) {
      return {
        ok: false,
        agentId,
        sessionKey: execSessionKey,
        goal,
        label,
        error: '未找到主持最终总结，无法转发结论',
      };
    }
    if (isMeetingClosingStub(finalMsg.text) || isModeratorPostCloseStub(finalMsg.text)) {
      return {
        ok: false,
        agentId,
        sessionKey: execSessionKey,
        goal,
        label,
        error: '主持仅回复了「会议结束」等收尾语，缺少可转发的最终总结',
      };
    }

    try {
      const outbound = forwardMessage || buildMeetingForwardPayload(config, finalMsg);
      const result = await forwardMessageToAgents({
        agentIds: [agentId],
        message: outbound,
        dedupeScope,
      });
      if (result?.ok && normalizedMeetingId) {
        meetingForwardDone.add(normalizedMeetingId);
      }
      const sentSessionKey = result?.results?.find((entry) => entry.agentId === agentId)?.sessionKey
        || execSessionKey;
      return {
        ok: Boolean(result?.ok),
        agentId,
        sessionKey: sentSessionKey,
        forwardMessage: outbound,
        goal,
        label,
        deduped: Boolean(result?.deduped),
        error: result?.ok ? undefined : (result?.error || '转发失败'),
      };
    } catch (err) {
      return {
        ok: false,
        agentId,
        sessionKey: execSessionKey,
        forwardMessage,
        goal,
        label,
        error: err?.message || String(err),
      };
    }
  }

  async function runMeetingBriefingFlow(config) {
    meetingBriefingRunning = true;
    meetingBriefingCancelled = false;
    config = {
      ...(config || {}),
      startedAt: config?.startedAt || new Date().toISOString(),
      noRepeatPastTopics: Boolean(config?.noRepeatPastTopics),
    };
    if (config.noRepeatPastTopics) {
      try {
        config.priorTopicSummaries = await listPriorSummaries(requestMeetingGateway, config.topic);
      } catch (err) {
        config.priorTopicSummaries = [];
        console.error('[qizi] prior topic ledger:', err?.message || err);
      }
    } else {
      config.priorTopicSummaries = [];
    }
    activeMeetingForwardConfig = { ...config };
    activeMeetingTranscript = [];
    try {
      await startMeetingGroupRelay(config, {
        chatTurn: (sessionKey, message, opts) => runMeetingChatTurn(sessionKey, message, opts || {}),
        chatTurnStream: (sessionKey, message, opts = {}) => runMeetingChatTurn(sessionKey, message, opts),
        onRelayReady: (api) => {
          activeMeetingRelay = api;
        },
        onEvent: (event) => {
          if (event.type === 'briefing_ready' && event.payload) {
            if (config.ephemeral) event.payload.ephemeral = true;
            setActiveMeetingMeta({
              sessionKey: event.payload.sessionKey,
              meetingId: event.payload.meetingId,
              moderatorAgentId: config.moderatorAgentId,
              moderatorLabel: config.moderatorLabel,
              participantAgentIds: [...(config.participantAgentIds || [])],
              agentCatalog: config.agentCatalog || [],
              topic: config.topic,
            });
          }
          if (event.type === 'transcript') {
            if (Array.isArray(event.payload?.messages)) {
              activeMeetingTranscript = event.payload.messages;
            }
            broadcastMeetingEvent(event);
            return;
          }
          if (event.type === 'done') {
            clearActiveMeeting();
            broadcastMeetingEvent(event);
            void (async () => {
              const forwardResult = await maybeForwardMeetingConclusion(
                config,
                event.payload?.messages,
                event.payload?.meetingId,
              );
              if (forwardResult) {
                broadcastMeetingEvent({
                  type: 'post_meeting_forward',
                  payload: forwardResult,
                });
              }
            })();
            return;
          }
          if (event.type === 'cancelled') {
            void (async () => {
              let forwardResult = null;
              if (event.payload?.hasFinalSummary) {
                forwardResult = await maybeForwardMeetingConclusion(
                  config,
                  event.payload.messages,
                  event.payload.meetingId,
                );
              }
              clearActiveMeeting();
              broadcastMeetingEvent(event);
              if (forwardResult) {
                broadcastMeetingEvent({
                  type: 'post_meeting_forward',
                  payload: forwardResult,
                });
              }
            })();
            return;
          }
          if (event.type === 'error') {
            clearActiveMeeting();
          }
          broadcastMeetingEvent(event);
        },
        saveRecord: async (record) => {
          const saved = await saveFinishedMeeting(requestMeetingGateway, record);
          if (!saved.ok) throw new Error(saved.error || '保存会议记录失败');
          await resetMeetingSessions(record);
          return saved.id;
        },
        isCancelled: () => meetingBriefingCancelled,
      });
    } catch (err) {
      console.error('[qizi] meeting failed:', err?.message || err);
      clearActiveMeeting();
      if (!meetingBriefingCancelled) {
        broadcastMeetingEvent({ type: 'error', payload: { error: err.message || String(err) } });
      } else {
        broadcastMeetingEvent({ type: 'cancelled', payload: {} });
      }
    } finally {
      activeMeetingRelay = null;
      meetingBriefingRunning = false;
      meetingBriefingCancelled = false;
      try {
        const gateway = getGateway();
        if (gateway?.connected) void ensureGatewaySessionSubscription(gateway);
      } catch {
        // ignore
      }
    }
  }

  function normalizeMeetingPresetInput(raw) {
    const topic = String(raw?.topic || '').trim();
    if (!topic) return { ok: false, error: '请填写议题' };
    const moderatorAgentId = String(raw?.moderatorAgentId || '').trim();
    if (!moderatorAgentId) return { ok: false, error: '请选择主持 Agent' };
    const participantAgentIds = Array.isArray(raw?.participantAgentIds)
      ? raw.participantAgentIds.map((id) => String(id || '').trim()).filter(Boolean)
      : [];
    if (!participantAgentIds.length) return { ok: false, error: '请至少选择一名议事 Agent' };
    return {
      ok: true,
      preset: {
        topic,
        goal: String(raw?.goal || '').trim(),
        draft: String(raw?.draft || '').trim(),
        readingReport: String(raw?.readingReport || '').trim(),
        postMeetingExecAgentId: String(raw?.postMeetingExecAgentId || '').trim(),
        postMeetingExecLabel: String(raw?.postMeetingExecLabel || '').trim(),
        moderatorAgentId,
        moderatorLabel: String(raw?.moderatorLabel || '').trim(),
        participantAgentIds,
        participantLabels: participantAgentIds.map((id, index) => {
          const label = Array.isArray(raw?.participantLabels) ? raw.participantLabels[index] : '';
          return String(label || '').trim() || id;
        }),
        roundCount: normalizeRoundCount(raw?.roundCount),
        noRepeatPastTopics: Boolean(raw?.noRepeatPastTopics),
        customRequirements: String(raw?.customRequirements || '').trim(),
        savedAtMs: Date.now(),
      },
    };
  }

  async function requestMeetingGateway(method, params) {
    const client = await withMeetingPresetClient();
    return client.request(method, params);
  }

  async function withMeetingPresetClient() {
    const client = ensureGateway();
    await client.waitForConnect();
    return client;
  }

  async function listMeetingPresets() {
    try {
      const client = await withMeetingPresetClient();
      const listed = await client.request('qizi.meetings.list', {});
      const meetings = Array.isArray(listed?.meetings) ? listed.meetings : [];
      const presets = meetings.map((entry) => {
        const id = String(entry?.id || '').trim();
        if (!PRESET_ID_RE.test(id)) return null;
        const savedAt = String(entry?.savedAt || '').trim();
        const savedAtMs = Date.parse(savedAt);
        return {
          id,
          topic: String(entry?.topic || id).trim() || id,
          savedAt,
          savedAtMs: Number.isFinite(savedAtMs) ? savedAtMs : 0,
        };
      }).filter(Boolean);
      presets.sort((a, b) => b.savedAtMs - a.savedAtMs);
      return { ok: true, presets };
    } catch (err) {
      return { ok: false, error: formatGatewayError(err), presets: [] };
    }
  }

  async function getMeetingPreset(id) {
    const presetId = String(id || '').trim();
    if (!PRESET_ID_RE.test(presetId)) return { ok: false, error: '会议 id 无效' };
    try {
      const client = await withMeetingPresetClient();
      const got = await client.request('qizi.meetings.get', { id: presetId });
      const preset = presetFromMarkdown(got?.markdown || '', presetId);
      if (!preset) return { ok: false, error: '已保存的会议参数不完整' };
      return { ok: true, preset };
    } catch (err) {
      return { ok: false, error: formatGatewayError(err) };
    }
  }

  async function checkReadingReportOnGateway(readingReport) {
    const prepared = prepareReadingReportPath(readingReport);
    if (!prepared.ok || !prepared.path) return prepared;
    try {
      const result = await requestMeetingGateway('qizi.files.stat', { path: prepared.path });
      const resolved = String(result?.path || '').trim();
      if (!resolved.startsWith('/')) {
        return { ok: false, error: '网关没有返回阅读报告的绝对路径' };
      }
      return { ok: true, path: resolved };
    } catch (err) {
      if (isMissingGatewayMethod(err)) {
        return {
          ok: false,
          error: '网关还不能检查服务器上的文件。请在 OpenClaw 网关的 qizi-meetings 插件里补上 qizi.files.stat，然后重启网关。',
        };
      }
      const message = formatGatewayError(err);
      return { ok: false, error: message || `无法在网关上确认阅读报告：${prepared.path}` };
    }
  }

  async function saveMeetingPreset(raw) {
    const normalized = normalizeMeetingPresetInput(raw);
    if (!normalized.ok) return normalized;
    const preset = normalized.preset;
    const report = await checkReadingReportOnGateway(preset.readingReport);
    if (!report.ok) return report;
    preset.readingReport = report.path;
    const id = meetingPresetId(preset.topic);
    if (!Object.prototype.hasOwnProperty.call(raw || {}, 'customRequirements')) {
      const existing = await getMeetingPreset(id);
      if (existing?.ok) {
        preset.customRequirements = customRequirementsForSave(raw, existing.preset);
      } else if (!/not found|no such|enoent|missing|不存在|未找到/i.test(String(existing?.error || ''))) {
        return { ok: false, error: existing?.error || '读取已保存的会议失败，没有覆盖' };
      }
    }
    const markdown = buildMeetingPresetMarkdown({ ...preset, id });
    try {
      const client = await withMeetingPresetClient();
      const result = await client.request('qizi.meetings.put', { id, markdown });
      return { ok: true, preset: { ...preset, id }, bytes: result?.bytes };
    } catch (err) {
      return { ok: false, error: formatGatewayError(err) };
    }
  }

  async function loadMeetingRequirements(topic) {
    const key = String(topic || '').trim();
    if (!key) return { ok: false, error: '请填写议题' };
    const id = meetingPresetId(key);
    try {
      const client = await withMeetingPresetClient();
      const got = await client.request('qizi.meetings.get', { id });
      const markdown = got?.markdown || '';
      const preset = presetFromMarkdown(markdown, id);
      if (!preset) return { ok: false, error: '已保存的会议参数不完整' };
      return { ok: true, preset };
    } catch (err) {
      const message = formatGatewayError(err);
      if (/not found|no such|enoent|missing|不存在|未找到/i.test(message)) {
        return { ok: false, error: '未找到已保存的会议，请先保存再开始' };
      }
      return { ok: false, error: message ? `读取会议要求失败：${message}` : '读取会议要求失败' };
    }
  }

  async function deleteMeetingPreset(raw) {
    const topic = String(raw?.topic || '').trim();
    const givenId = String(raw?.id || '').trim();
    const id = PRESET_ID_RE.test(givenId) ? givenId : meetingPresetId(topic);
    if (!PRESET_ID_RE.test(id)) return { ok: false, error: '请填写议题' };
    try {
      const client = await withMeetingPresetClient();
      const result = await client.request('qizi.meetings.delete', { id });
      if (result?.deleted === false) return { ok: false, error: '未找到已保存的会议' };
      return { ok: true, id, topic, deleted: true };
    } catch (err) {
      return { ok: false, error: formatGatewayError(err) };
    }
  }

  ipcMain.handle('qizi-meeting:presets:list', async (event) => {
    if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
    return listMeetingPresets();
  });

  ipcMain.handle('qizi-meeting:presets:get', async (event, payload) => {
    if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
    return getMeetingPreset(payload?.id);
  });

  ipcMain.handle('qizi-meeting:presets:save', async (event, payload) => {
    if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
    return saveMeetingPreset(payload || {});
  });

  ipcMain.handle('qizi-meeting:check-reading-report', async (event, filePath) => {
    if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
    return checkReadingReportOnGateway(filePath);
  });

  ipcMain.handle('qizi-meeting:presets:delete', async (event, payload) => {
    if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
    return deleteMeetingPreset(payload || {});
  });

  function isMissingSavedMeetingError(error) {
    return /未找到已保存的会议/.test(String(error || ''));
  }

  function catalogAgentLabel(catalog, agentId, fallback) {
    if (!String(agentId || '').trim()) return '';
    return resolveAgentLabel(catalog, agentId, fallback);
  }

  async function resolveMeetingLaunch(config) {
    const topic = String(config?.topic || '').trim();
    const loaded = await loadMeetingRequirements(topic);
    if (!loaded.ok && !isMissingSavedMeetingError(loaded.error)) return loaded;
    const savedReady = loaded.ok && unsavedMeetingParameters(config, loaded.preset).length === 0;
    if (savedReady) {
      const report = await checkReadingReportOnGateway(loaded.preset.readingReport);
      if (!report.ok) return report;
      return {
        ok: true,
        config: {
          ...(config || {}),
          topic: loaded.preset.topic,
          draft: String(config?.draft || '').trim(),
          savedDraft: loaded.preset.draft == null ? '' : loaded.preset.draft,
          goal: loaded.preset.goal,
          readingReport: report.path,
          participantLabels: loaded.preset.participantLabels,
          postMeetingExecLabel: loaded.preset.postMeetingExecLabel,
          postMeetingExecAgentId: loaded.preset.postMeetingExecAgentId,
          moderatorAgentId: loaded.preset.moderatorAgentId,
          moderatorLabel: loaded.preset.moderatorLabel || config?.moderatorLabel,
          participantAgentIds: loaded.preset.participantAgentIds,
          roundCount: loaded.preset.roundCount,
          noRepeatPastTopics: loaded.preset.noRepeatPastTopics,
          customRequirements: loaded.preset.customRequirements || '',
          meetingRequirements: {
            rulesVersion: MEETING_RULES_VERSION,
            customRequirements: loaded.preset.customRequirements || '',
          },
          ephemeral: false,
        },
      };
    }

    const report = await checkReadingReportOnGateway(config?.readingReport);
    if (!report.ok) return report;
    const catalog = config?.agentCatalog || [];
    const participantAgentIds = Array.isArray(config?.participantAgentIds)
      ? config.participantAgentIds.map((id) => String(id || '').trim()).filter(Boolean)
      : [];
    const roundCount = Number(config?.roundCount);
    return {
      ok: true,
      config: {
        ...(config || {}),
        topic,
        draft: String(config?.draft || '').trim(),
        savedDraft: '',
        goal: String(config?.goal || '').trim(),
        readingReport: report.path,
        participantAgentIds,
        participantLabels: participantAgentIds.map((id, index) => catalogAgentLabel(
          catalog,
          id,
          Array.isArray(config?.participantLabels) ? config.participantLabels[index] : '',
        )),
        postMeetingExecAgentId: String(config?.postMeetingExecAgentId || '').trim(),
        postMeetingExecLabel: catalogAgentLabel(catalog, config?.postMeetingExecAgentId, config?.postMeetingExecLabel),
        moderatorAgentId: String(config?.moderatorAgentId || '').trim(),
        moderatorLabel: catalogAgentLabel(catalog, config?.moderatorAgentId, config?.moderatorLabel),
        roundCount: normalizeRoundCount(roundCount),
        noRepeatPastTopics: Boolean(config?.noRepeatPastTopics),
        customRequirements: String(config?.customRequirements || '').trim(),
        meetingRequirements: {
          rulesVersion: MEETING_RULES_VERSION,
          customRequirements: String(config?.customRequirements || '').trim(),
        },
        ephemeral: true,
      },
    };
  }

  ipcMain.handle('qizi-meeting:start', async (event, config) => {
    if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
    try {
      if (meetingBriefingRunning) {
        return { ok: false, error: '已有会议在进行中' };
      }
      const launch = await resolveMeetingLaunch(config);
      if (!launch.ok) return launch;
      void runMeetingBriefingFlow(launch.config);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message || '无法启动会议' };
    }
  });

  ipcMain.handle('qizi-meeting:cancel', async (event) => {
    if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
    meetingBriefingCancelled = true;
    const runs = [...pendingMeetingRuns.entries()];
    for (const [runId, run] of runs) {
      await abortMeetingChatRun(run.sessionKey, runId);
    }
    for (const [runId, run] of runs) {
      if (run.settled) continue;
      if (run.timeout) clearTimeout(run.timeout);
      run.settled = true;
      pendingMeetingRuns.delete(runId);
      try {
        run.reject(new Error('会议已取消'));
      } catch {
        // 这一轮可能已经结束
      }
    }
    if (!meetingBriefingRunning) {
      clearActiveMeeting();
      broadcastMeetingEvent({ type: 'cancelled', payload: {} });
    }
    return { ok: true };
  });

  ipcMain.handle('qizi-meeting:send-owner-note', async (event, payload) => {
    if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
    const text = String(payload?.text || '').trim();
    if (!text) return { ok: false, error: '消息不能为空' };
    if (!meetingBriefingRunning) return { ok: false, error: '会议未进行中' };
    if (!activeMeetingRelay?.appendOwnerNote) return { ok: false, error: '会议尚未就绪' };
    try {
      activeMeetingRelay.appendOwnerNote(text);
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  });

  ipcMain.handle('qizi-meeting:list-records', async (event) => {
    if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
    try {
      return await listFinishedMeetings(requestMeetingGateway, 10);
    } catch (err) {
      return { ok: false, error: err.message || String(err), records: [] };
    }
  });

  const priorTopicCache = new Map();

  ipcMain.handle('qizi-meeting:prior-topics', async (event, topic) => {
    if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
    const key = String(topic || '').trim();
    const cached = priorTopicCache.get(key);
    if (cached && Date.now() - cached.at < 60_000) return cached.value;
    try {
      const entries = (await listPriorSummaries(requestMeetingGateway, topic, { skipMigration: true })).map((entry) => ({
        meetingId: entry.meetingId,
        finishedAt: entry.finishedAt,
        excerpt: priorTopicExcerpt(entry.finalSummary),
      }));
      const value = { ok: true, count: entries.length, entries };
      priorTopicCache.set(key, { at: Date.now(), value });
      return value;
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  });

  ipcMain.handle('qizi-meeting:load-record', async (event, payload) => {
    if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
    try {
      const record = await loadFinishedMeeting(requestMeetingGateway, payload || {});
      return { ok: true, record };
    } catch (err) {
      return { ok: false, error: err.message || String(err) };
    }
  });

  ipcMain.handle('qizi-meeting:exit', (event) => {
    if (!getAuthorizedMainWindow(event)) return forbiddenSenderResult();
    clearActiveMeeting();
    return { ok: true };
  });

  return {
    handleChatEvent: handleMeetingGatewayChatEvent,
    noteRunActivity: noteMeetingRunActivity,
    isActiveSession(sessionKey) {
      return Boolean(sessionKey) && sessionKey === activeMeetingSessionKey;
    },
  };
}

module.exports = { createMeetingFeature };
