/* 上下文圆环和自动交接提示条。 */
(function initHandoffUi(global) {
  function createHandoffUi(host) {
    const composerHandoffBarEl = document.getElementById('composer-handoff-bar');
    const composerHandoffTextEl = document.getElementById('composer-handoff-text');
    const handoffNowBtn = document.getElementById('handoff-now-btn');
    const handoffCancelBtn = document.getElementById('handoff-cancel-btn');
    const settingsAutoHandoff = document.getElementById('settings-auto-handoff');
    const contextMeter = document.getElementById('context-meter');
    const contextRingFill = document.getElementById('context-ring-fill');
    const contextRingBtn = document.getElementById('context-ring-btn');
    const contextUsagePopover = document.getElementById('context-usage-popover');
const CONTEXT_RING_CIRCUMFERENCE = 2 * Math.PI * 6.5;
let contextUsageDetail = null;
let handoffPromptSessionKey = '';
let handoffCountdownTimer = null;
let handoffCountdownLeft = 0;
let handoffRunning = false;
let handoffRunningSessionKey = '';
let handoffBarBody = '';
let handoffDismissedSignature = '';
const handoffCooldownBySession = new Map();

function handoffStateSignature(sessionKey) {
  const last = host.getMessages()[host.getMessages().length - 1];
  return `${sessionKey || ''}:${host.getMessages().length}:${last?.serverId || last?.id || ''}`;
}

function hideHandoffBar() {
  if (!composerHandoffBarEl) return;
  composerHandoffBarEl.hidden = true;
  composerHandoffBarEl.classList.remove('is-running');
}

function agentLabelForSessionKey(sessionKey) {
  const agentId = host.parseAgentId(sessionKey);
  return host.formatAgentLabel(host.agentCatalogGet(agentId) || { id: agentId });
}

function presentHandoffBar({ sessionKey, body, running }) {
  handoffBarBody = body;
  if (composerHandoffTextEl) {
    composerHandoffTextEl.textContent = `${agentLabelForSessionKey(sessionKey)} · ${body}`;
  }
  if (!composerHandoffBarEl) return;
  composerHandoffBarEl.classList.toggle('is-running', Boolean(running));
  composerHandoffBarEl.hidden = sessionKey !== host.sessionKey();
  if (handoffNowBtn) handoffNowBtn.disabled = Boolean(running);
  if (handoffCancelBtn) handoffCancelBtn.disabled = Boolean(running);
}

function refreshHandoffBarForAgent() {
  if (handoffRunning && handoffRunningSessionKey) {
    presentHandoffBar({
      sessionKey: handoffRunningSessionKey,
      body: '正在存档历史并提炼新会话摘要…',
      running: true,
    });
    return;
  }
  if (handoffPromptSessionKey && handoffBarBody) {
    presentHandoffBar({
      sessionKey: handoffPromptSessionKey,
      body: handoffBarBody,
      running: false,
    });
  }
}

function cancelHandoffCountdown({ rememberDismiss = false } = {}) {
  if (handoffCountdownTimer) {
    clearInterval(handoffCountdownTimer);
    handoffCountdownTimer = null;
  }
  handoffCountdownLeft = 0;
  if (rememberDismiss && (handoffPromptSessionKey || host.sessionKey())) {
    handoffDismissedSignature = handoffStateSignature(handoffPromptSessionKey || host.sessionKey());
  }
  handoffPromptSessionKey = '';
  if (!handoffRunning) {
    handoffBarBody = '';
    hideHandoffBar();
  }
}

function applyAutoHandoffSettings(snapshot) {
  host.setAutoHandoffEnabled(snapshot?.autoHandoffEnabled !== false);
  const threshold = Math.round(Number(snapshot?.autoHandoffThreshold));
  host.setAutoHandoffThreshold(Number.isFinite(threshold) ? Math.max(50, Math.min(95, threshold)) : 85);
  if (settingsAutoHandoff) settingsAutoHandoff.checked = host.autoHandoffEnabled();
  if (!host.autoHandoffEnabled()) cancelHandoffCountdown();
}

async function setAutoHandoffEnabledFromPopover(enabled) {
  host.setAutoHandoffEnabled(enabled === true);
  if (settingsAutoHandoff) settingsAutoHandoff.checked = host.autoHandoffEnabled();
  if (!host.autoHandoffEnabled()) cancelHandoffCountdown();
  try {
    if (window.qizi?.saveSettings) {
      const result = await window.qizi.saveSettings({ autoHandoffEnabled: host.autoHandoffEnabled() });
      if (result?.ok && result.snapshot) applyAutoHandoffSettings(result.snapshot);
    }
  } catch {
    // ignore persistence errors; local toggle remains responsive
  }
}

async function ensureArchiveSavedBeforeHandoff(targetSessionKey) {
  try {
    if (window.qizi?.loadHistory) {
      const full = await window.qizi.loadHistory();
      if (full?.ok && Array.isArray(full.messages) && full.host.getMessages().length > 0) {
        const key = String(full.sessionKey || targetSessionKey).trim();
        if (key === targetSessionKey) {
        await host.rememberReconciledHistory(
          targetSessionKey,
          host.syncedArchiveList(targetSessionKey, full.messages),
        );
        }
      }
    }
  } catch {
    // fallback to archiving in-memory completed messages
  }
  host.appendCompletedMessagesToArchive(
    targetSessionKey,
    host.getMessages().filter((m) => !m.streaming && !m.queued && m.kind !== 'tool'),
  );
  await host.flushMessageArchive(targetSessionKey);
}

async function executeSessionHandoff({ manual = false, sessionKey = '' } = {}) {
  if (handoffRunning || !window.qizi?.handoffSession) return;
  const targetSessionKey = sessionKey || host.sessionKey();
  const viewingTarget = () => targetSessionKey === host.sessionKey();
  if (!targetSessionKey || (viewingTarget() && (host.isBusy() || host.isLocalOwnedActiveRun()))) {
    cancelHandoffCountdown();
    if (manual && viewingTarget()) host.setStatus('当前会话正在回复中，稍后再交接', 'error');
    return;
  }
  if (viewingTarget()) {
    try {
      const live = await window.qizi.getSessionInfo?.();
      if (live?.ok && live.hasActiveRun && viewingTarget()) {
        cancelHandoffCountdown();
        host.setStatus('后台仍在执行命令，等它结束后再交接', 'error');
        return;
      }
    } catch {
      // 读不到会话状态时仍按界面上的空闲继续
    }
  }
  cancelHandoffCountdown();
  hideContextUsagePopup();
  handoffRunning = true;
  handoffRunningSessionKey = targetSessionKey;
  if (viewingTarget()) host.bumpChatEpoch();
  presentHandoffBar({
    sessionKey: targetSessionKey,
    body: '正在存档历史并提炼新会话摘要…',
    running: true,
  });
  try {
    await ensureArchiveSavedBeforeHandoff(targetSessionKey);
    const result = await window.qizi.handoffSession({ sessionKey: targetSessionKey });
    if (!result?.ok) {
      if (viewingTarget()) host.setStatus(result?.error || '自动交接失败，原会话未改动', 'error');
      if (result?.error !== '当前有子会话正在运行，请等待完成后再交接') {
        handoffDismissedSignature = handoffStateSignature(targetSessionKey);
      }
      return;
    }
    handoffCooldownBySession.set(targetSessionKey, Date.now());
    handoffDismissedSignature = '';
    if (viewingTarget()) {
      host.deleteLiveSnapshot(targetSessionKey);
      host.setLastSyncedSignature('');
      // 先丢掉旧会话的内存气泡。其中没对上网关编号、仍标着待确认的用户消息
      // 会在和新会话合并时被重新贴到末尾，看起来就像交接后留下两句旧话。
      host.setMessages([]);
      await host.syncHistoryFromGateway({ allowEmptyServer: true, force: true, freshSession: true });
      host.rememberLiveSnapshot(targetSessionKey, host.getMessages().slice());
      await host.refreshSessionInfo();
      host.setStatus('已开启新会话，旧聊天记录保留在历史窗口', 'ok');
    } else {
      host.rememberLiveSnapshot(targetSessionKey, []);
    }
  } catch (err) {
    if (viewingTarget()) host.setStatus(err?.message || '自动交接失败', 'error');
    handoffDismissedSignature = handoffStateSignature(targetSessionKey);
  } finally {
    handoffRunning = false;
    handoffRunningSessionKey = '';
    handoffBarBody = '';
    if (handoffNowBtn) handoffNowBtn.disabled = false;
    if (handoffCancelBtn) handoffCancelBtn.disabled = false;
    hideHandoffBar();
  }
}

function handoffPromptBody(pct, left) {
  const number = Number(pct);
  const wait = `${left} 秒后自动忽略`;
  if (!Number.isFinite(number)) return `${wait}（旧记录保留在历史中）`;
  return `上下文已达 ${Math.round(number)}% · ${wait}（旧记录保留在历史中）`;
}

function currentHandoffPercent() {
  const detail = contextUsageDetail;
  if (!detail || detail.used == null || detail.max == null || detail.max <= 0) return null;
  return detail.percent != null ? detail.percent : Math.min(100, Math.round((detail.used / detail.max) * 100));
}

function showHandoffPrompt({ pct, sound = false } = {}) {
  if (!host.sessionKey() || handoffRunning) return;
  if (handoffCountdownTimer && handoffPromptSessionKey === host.sessionKey()) return;
  if (handoffCountdownTimer) return;
  const sessionKey = host.sessionKey();
  handoffPromptSessionKey = sessionKey;
  handoffCountdownLeft = 5;
  const paint = () => {
    presentHandoffBar({
      sessionKey,
      body: handoffPromptBody(pct, handoffCountdownLeft),
      running: false,
    });
  };
  paint();
  if (sound) {
    host.maybePlayNewMessageSound({ gatewayRunId: `handoff-prompt:${handoffStateSignature(sessionKey)}` });
  }
  handoffCountdownTimer = setInterval(() => {
    if (handoffRunning) return;
    if (!host.isConnected() || window.MeetingView?.isVisible?.()) {
      cancelHandoffCountdown();
      return;
    }
    if (handoffPromptSessionKey === host.sessionKey() && (host.isBusy() || host.isLocalOwnedActiveRun() || host.hasPendingOutbound())) {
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

function requestHandoffPrompt() {
  if (handoffRunning || !host.isConnected() || !host.sessionKey()) return;
  if (host.isBusy() || host.isLocalOwnedActiveRun()) {
    host.setStatus('当前会话正在回复中，稍后再交接', 'error');
    return;
  }
  hideContextUsagePopup();
  if (handoffCountdownTimer && handoffPromptSessionKey && handoffPromptSessionKey !== host.sessionKey()) {
    cancelHandoffCountdown();
  }
  showHandoffPrompt({ pct: currentHandoffPercent() });
}

function maybeScheduleAutoHandoff(detail) {
  if (!host.autoHandoffEnabled() || !host.isConnected() || handoffRunning) return;
  if (handoffPromptSessionKey && handoffPromptSessionKey !== host.sessionKey()) return;
  if (host.isBusy() || host.isLocalOwnedActiveRun() || host.hasPendingOutbound() || window.MeetingView?.isVisible?.()) {
    if (handoffPromptSessionKey === host.sessionKey()) cancelHandoffCountdown();
    return;
  }
  if (!host.sessionKey() || !detail) return;
  if (handoffCountdownTimer) return;
  const used = detail.used;
  const max = detail.max;
  if (used == null || max == null || max <= 0) return;
  const pct = detail.percent != null ? detail.percent : Math.min(100, Math.round((used / max) * 100));
  if (pct < host.autoHandoffThreshold() || String(host.inputEl()?.value || '').trim()) {
    if (handoffPromptSessionKey === host.sessionKey()) cancelHandoffCountdown();
    return;
  }
  const lastAt = handoffCooldownBySession.get(host.sessionKey()) || 0;
  if (Date.now() - lastAt < 60_000) return;
  const sig = handoffStateSignature(host.sessionKey());
  if (sig === handoffDismissedSignature) return;
  if (handoffPromptSessionKey === host.sessionKey()) return;
  showHandoffPrompt({ pct, sound: true });
}

if (handoffNowBtn) {
  handoffNowBtn.addEventListener('click', () => {
    void executeSessionHandoff({ manual: true, sessionKey: handoffPromptSessionKey || host.sessionKey() });
  });
}
if (handoffCancelBtn) {
  handoffCancelBtn.addEventListener('click', () => {
    cancelHandoffCountdown({ rememberDismiss: true });
  });
}

if (host.inputEl()) {
  host.inputEl().addEventListener('input', () => {
    if (handoffPromptSessionKey === host.sessionKey() && String(host.inputEl().value || '').trim()) {
      cancelHandoffCountdown();
    }
  });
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

function appendContextHandoffControls(hasWindow) {
  if (!contextUsagePopover) return;
  const handoffBox = document.createElement('div');
  handoffBox.className = 'context-usage-handoff';
  const toggleLabel = document.createElement('label');
  toggleLabel.className = 'context-usage-toggle';
  const toggleText = document.createElement('span');
  toggleText.textContent = `空闲自动交接新会话（≥${host.autoHandoffThreshold()}%）`;
  const toggleInput = document.createElement('input');
  toggleInput.type = 'checkbox';
  toggleInput.checked = host.autoHandoffEnabled();
  toggleInput.addEventListener('change', () => {
    void setAutoHandoffEnabledFromPopover(toggleInput.checked);
  });
  toggleLabel.append(toggleText, toggleInput);
  handoffBox.append(toggleLabel);
  if (hasWindow) {
    const handoffBtn = document.createElement('button');
    handoffBtn.type = 'button';
    handoffBtn.className = 'context-usage-handoff-btn';
    handoffBtn.textContent = handoffRunning ? '正在交接新会话…' : '立即提炼摘要并开新会话';
    handoffBtn.disabled = handoffRunning || host.isBusy() || host.isLocalOwnedActiveRun() || !host.isConnected();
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
  header.appendChild(title);
  header.appendChild(value);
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

  const costs = detail.costByType || {};
  const costRows = [
    ['输入', costs.input],
    ['输出', costs.output],
    ['缓存读取', costs.cacheRead],
    ['缓存写入', costs.cacheWrite],
  ].filter(([, amount]) => typeof amount === 'number' && amount > 0);
  if (costRows.length) {
    const costLabel = document.createElement('div');
    costLabel.className = 'context-usage-section';
    costLabel.textContent = '按类型统计费用';
    contextUsagePopover.appendChild(costLabel);
    const costStats = document.createElement('dl');
    costStats.className = 'context-usage-stats';
    for (const [label, amount] of costRows) {
      appendContextStat(costStats, label, formatContextUsd(amount));
    }
    contextUsagePopover.appendChild(costStats);
  }
  appendContextHandoffControls(true);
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
  contextMeter.classList.toggle('is-elevated', hasWindow && pct >= 55 && pct < host.autoHandoffThreshold());
  contextMeter.classList.toggle('is-warning', hasWindow && pct >= host.autoHandoffThreshold());
  const approx = detail.fresh === false ? '约 ' : '';
  const summary = hasWindow
    ? `上下文窗口 ${approx}${formatContextTokens(used)} / ${formatContextTokens(max)}，${approx}${pct}%`
    : '上下文用量';
  contextRingBtn.title = summary;
  contextRingBtn.setAttribute('aria-label', summary);
  if (contextUsagePopover && !contextUsagePopover.hidden) renderContextUsagePopover(detail);
  maybeScheduleAutoHandoff(detail);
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
  host.hideAgentPopup();
  host.hideCommandPopup();
  host.hideModelPopup();
  host.hideSessionControlsPopup();
  host.hidePermissionPopup();
  host.hideChannelPopup();
  hideContextUsagePopup();
  host.hideAttachPopup();
  host.hideEmojiPicker();
  host.hideAppMenu();
  renderContextUsagePopover(contextUsageDetail);
  contextUsagePopover.hidden = false;
  contextRingBtn.classList.add('open');
  contextRingBtn.setAttribute('aria-expanded', 'true');
}

    return {
      handoffStateSignature,
      hideHandoffBar,
      refreshHandoffBarForAgent,
      cancelHandoffCountdown,
      applyAutoHandoffSettings,
      executeSessionHandoff,
      maybeScheduleAutoHandoff,
      updateContextMeter,
      hideContextUsagePopup,
      showContextUsagePopup,
      requestHandoffPrompt,
      isRunning: () => handoffRunning,
      isPromptFor: (sessionKey) => handoffPromptSessionKey === sessionKey,
    };
  }
  global.HandoffUi = { create: createHandoffUi };
}(window));
