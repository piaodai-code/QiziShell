/* 消息右键菜单、多选、导出和转发。 */
(function initForwardUi(global) {
  function createForwardUi(host) {
function getForwardSourceText(msg) {
  if (!msg) return '';
  if (msg.who === 'me') {
    const parts = [];
    const forwardRef = host.resolveMessageForwardRef(msg);
    if (forwardRef?.text) {
      parts.push(String(forwardRef.text).trim());
    } else if (msg.quote?.text) {
      parts.push(`[引用 ${msg.quote.authorLabel || '未知'}]\n${msg.quote.text}`);
    }
    const reply = host.getUserMessageDisplayText(msg);
    if (reply && reply !== String(forwardRef?.text || '').trim()) parts.push(reply);
    const combined = parts.join('\n\n').trim();
    if (combined) return combined;
  }
  return host.extractQuoteTextFromMessage(msg);
}

function buildForwardSnapshot(msg) {
  if (!msg) {
    return { who: 'them', authorLabel: '未知', text: '', time: '' };
  }
  if (msg.preparedForward === true || msg.isMergedForward) {
    return {
      who: msg.who || 'them',
      authorLabel: msg.authorLabel || '已选消息',
      text: String(msg.text || '').trim(),
      time: msg.time || '',
      sentAtMs: msg.sentAtMs,
      sentTime: msg.sentTime,
    };
  }
  return {
    who: msg.who,
    authorLabel: host.getMessageAuthorLabel(msg),
    text: getForwardSourceText(msg),
    time: host.resolveMessageOriginalSentTime(msg),
    sentAtMs: msg.sentAtMs,
    sentTime: msg.sentTime,
  };
}

function utf8ByteLength(text) {
  try {
    return new TextEncoder().encode(String(text || '')).length;
  } catch {
    return String(text || '').length;
  }
}

function getMessageSelectableText(msg) {
  if (!msg) return '';
  if (host.contextMenuSource === 'meeting') {
    return String(msg.text || '').trim();
  }
  const parts = [];
  const forwardRef = host.resolveMessageForwardRef(msg);
  if (forwardRef?.text) {
    parts.push(`[转发 ${forwardRef.authorLabel || '未知'}]\n${forwardRef.text}`);
  } else if (msg.quote?.text) {
    parts.push(`[引用 ${msg.quote.authorLabel || '未知'}]\n${msg.quote.text}`);
  }
  const body = msg.who === 'me' ? host.getUserMessageDisplayText(msg) : host.extractQuoteTextFromMessage(msg);
  if (body) parts.push(body);
  return parts.join('\n\n').trim();
}

function buildMessageCopyText(msg) {
  if (!msg || msg.streaming) return '';
  const parts = [];
  const text = getMessageSelectableText(msg);
  if (text) parts.push(text);
  const images = Array.isArray(msg.images) ? msg.images : [];
  if (images.length > 0) {
    parts.push(images.length === 1 ? '[图片]' : `[图片 x${images.length}]`);
  }
  const files = Array.isArray(msg.files) ? msg.files : [];
  if (files.length > 0) {
    const names = files.map((f) => f.name || '未命名文件').join('、');
    parts.push(`[附件] ${names}`);
  }
  return parts.join('\n\n').trim();
}

async function copyTextToClipboard(text) {
  const value = String(text ?? '');
  if (!value) return false;
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    try {
      const ta = document.createElement('textarea');
      ta.value = value;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.left = '-9999px';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      document.body.removeChild(ta);
      return ok;
    } catch {
      return false;
    }
  }
}

async function copyMessageAtIndex(index) {
  const msg = host.getActiveMessages()[index];
  const text = buildMessageCopyText(msg);
  if (!text) {
    host.setStatus('该消息没有可复制的内容', 'error');
    hideMessageContextMenu();
    return;
  }
  hideMessageContextMenu();
  const ok = await copyTextToClipboard(text);
  host.setStatus(ok ? '已复制' : '复制失败', ok ? 'ok' : 'error');
}

function isMessageSelectable(msg) {
  if (!msg || msg.streaming) return false;
  return Boolean(getMessageSelectableText(msg));
}

function buildMergedForwardSnapshot(indices) {
  const sorted = [...indices].sort((a, b) => a - b);
  const list = host.getActiveMessages();
  const blocks = [];
  let earliestTime = '';
  let earliestSentAtMs;
  for (const idx of sorted) {
    const msg = list[idx];
    if (!isMessageSelectable(msg)) continue;
    const text = getMessageSelectableText(msg);
    const author = host.getMessageAuthorLabel(msg);
    const clock = host.messageClockLabel(msg);
    const stamp = clock ? ` · ${clock}` : '';
    blocks.push(`【${author}${stamp}】\n${text}`);
    const originalTime = host.resolveMessageOriginalSentTime(msg);
    if (!earliestTime && originalTime) earliestTime = originalTime;
    if (earliestSentAtMs == null && msg.sentAtMs) earliestSentAtMs = msg.sentAtMs;
  }
  return {
    isMergedForward: true,
    who: 'them',
    authorLabel: `已选 ${sorted.length} 条消息`,
    text: blocks.join('\n\n'),
    time: earliestTime,
    sentAtMs: earliestSentAtMs,
  };
}

function buildExportEntryForMessage(msg) {
  const forwardRef = host.resolveMessageForwardRef(msg);
  const entry = {
    author: host.getMessageAuthorLabel(msg),
    time: host.messageClockLabel(msg),
    text: host.contextMenuSource === 'meeting'
      ? String(msg.text || '').trim()
      : (msg.who === 'me'
        ? host.getUserMessageDisplayText(msg)
        : String(msg.text || '')),
  };
  entry.text = entry.text.replace(/\n?[A-Za-z0-9+/=\s]{800,}\n?/g, '\n').trim();
  if (forwardRef?.text) {
    entry.forward = {
      authorLabel: forwardRef.authorLabel || '未知',
      text: forwardRef.text,
    };
  } else if (msg.quote?.text) {
    entry.quote = {
      authorLabel: msg.quote.authorLabel || '未知',
      text: msg.quote.text,
    };
  }
  return entry;
}

function buildExportEntries(indices) {
  const sorted = [...indices].sort((a, b) => a - b);
  const list = host.getActiveMessages();
  return sorted
    .map((idx) => buildExportEntryForMessage(list[idx]))
    .filter((entry) => entry.text || entry.quote?.text || entry.forward?.text);
}

function countMultiSelectSelection() {
  if (!host.multiSelectMode || host.multiSelectedIndices.size === 0) return 0;
  const list = host.getActiveMessages();
  let count = 0;
  for (const index of host.multiSelectedIndices) {
    if (index >= 0 && index < list.length && isMessageSelectable(list[index])) count += 1;
  }
  return count;
}

function hasMultiSelectSelection() {
  return countMultiSelectSelection() > 0;
}

function shouldUseMeetingMultiSelectBar() {
  return host.multiSelectMode && (host.contextMenuSource === 'meeting' || window.MeetingView?.isVisible?.());
}

function setMultiSelectActionEnabled(enabled) {
  for (const btn of [
    host.multiselectExportBtn,
    host.multiselectSendBtn,
    host.meetingMultiselectExportBtn,
    host.meetingMultiselectSendBtn,
  ]) {
    if (!btn) continue;
    btn.disabled = !enabled;
    btn.setAttribute('aria-disabled', enabled ? 'false' : 'true');
  }
}

async function exportMessagesToWord(entries, { exitMultiSelectOnSuccess = false } = {}) {
  if (!Array.isArray(entries) || entries.length === 0) {
    host.setStatus('没有可保存的文字', 'error');
    return;
  }
  if (!window.qizi?.exportMessagesWord) {
    host.setStatus('保存功能不可用', 'error');
    return;
  }
  host.setStatus('正在保存…', 'pending');
  try {
    const result = await window.qizi.exportMessagesWord(entries);
    if (result?.cancelled) {
      host.setStatus('', '');
      return;
    }
    if (!result?.ok) {
      host.setStatus(result?.error || '保存失败', 'error');
      return;
    }
    host.setStatus('已保存', 'ok');
    if (exitMultiSelectOnSuccess) exitMultiSelectMode();
  } catch (err) {
    host.setStatus(err.message || '保存失败', 'error');
  }
}

async function exportMessageAtIndex(index) {
  const msg = host.getActiveMessages()[index];
  if (!isMessageSelectable(msg)) {
    host.setStatus('该消息没有可保存的文字', 'error');
    return;
  }
  hideMessageContextMenu();
  await exportMessagesToWord([buildExportEntryForMessage(msg)]);
}

function updateMultiSelectBar() {
  const count = countMultiSelectSelection();
  if (host.multiSelectedIndices.size > count) {
    const list = host.getActiveMessages();
    host.multiSelectedIndices = new Set(
      [...host.multiSelectedIndices].filter(
        (index) => index >= 0 && index < list.length && isMessageSelectable(list[index]),
      ),
    );
  }
  const effectiveCount = countMultiSelectSelection();
  const hintText = effectiveCount > 0 ? `已选 ${effectiveCount} 条` : '请选择消息';
  if (host.multiselectHintEl) host.multiselectHintEl.textContent = hintText;
  if (host.meetingMultiselectHintEl) host.meetingMultiselectHintEl.textContent = hintText;
  setMultiSelectActionEnabled(effectiveCount > 0);
}

function setMultiSelectMode(enabled) {
  host.multiSelectMode = enabled;
  if (!enabled) host.multiSelectedIndices = new Set();
  const meetingMessagesEl = host.getMeetingMessagesEl();
  const meetingMultiSelectUi = shouldUseMeetingMultiSelectBar();
  if (meetingMessagesEl) {
    meetingMessagesEl.classList.toggle('is-multiselect', enabled && meetingMultiSelectUi);
  }
  if (host.messagesEl) {
    host.messagesEl.classList.toggle('is-multiselect', enabled && !meetingMultiSelectUi);
  }
  if (host.composerBodyEl) host.composerBodyEl.hidden = enabled && !meetingMultiSelectUi;
  if (host.composerMultiselectEl) host.composerMultiselectEl.hidden = !enabled || meetingMultiSelectUi;
  if (host.meetingToolbarActionsEl) host.meetingToolbarActionsEl.hidden = meetingMultiSelectUi;
  if (host.meetingToolbarMultiselectEl) host.meetingToolbarMultiselectEl.hidden = !meetingMultiSelectUi;
  if (window.MeetingView?.setHistoryPickerEnabled) {
    window.MeetingView.setHistoryPickerEnabled(!meetingMultiSelectUi);
  }
  hideMessageContextMenu();
  updateMultiSelectBar();
  host.renderActiveMessageView({ preserveScroll: true });
}

function messageIndexFromRow(row) {
  const index = Number(row?.dataset?.msgIndex);
  return Number.isInteger(index) && index >= 0 ? index : -1;
}

function updateMultiSelectRowUI(index) {
  const container = host.contextMenuSource === 'meeting' || (host.multiSelectMode && window.MeetingView?.isVisible?.())
    ? host.getMeetingMessagesEl()
    : host.messagesEl;
  if (!container) return;
  const row = container.querySelector(`.msg[data-msg-index="${index}"]`);
  if (!row) {
    host.renderActiveMessageView({ preserveScroll: true });
    return;
  }
  const msg = host.getActiveMessages()[index];
  if (!isMessageSelectable(msg)) return;
  const selected = host.multiSelectedIndices.has(index);
  const check = row.querySelector('.msg-select-check');
  if (!check) {
    host.renderActiveMessageView({ preserveScroll: true });
    return;
  }
  check.hidden = false;
  check.classList.toggle('selected', selected);
  check.setAttribute('aria-label', selected ? '取消选择' : '选择消息');
  check.setAttribute('aria-pressed', selected ? 'true' : 'false');
}

function toggleMultiSelectIndex(index) {
  if (!host.multiSelectMode) return;
  const list = host.getActiveMessages();
  if (index < 0 || index >= list.length) return;
  const msg = list[index];
  if (!isMessageSelectable(msg)) return;
  if (host.multiSelectedIndices.has(index)) {
    host.multiSelectedIndices.delete(index);
  } else {
    host.multiSelectedIndices.add(index);
  }
  updateMultiSelectBar();
  updateMultiSelectRowUI(index);
}

function enterMultiSelectMode(initialIndex = -1) {
  host.multiSelectedIndices = new Set();
  const list = host.getActiveMessages();
  if (initialIndex >= 0 && isMessageSelectable(list[initialIndex])) {
    host.multiSelectedIndices.add(initialIndex);
  }
  setMultiSelectMode(true);
}

function exitMultiSelectMode() {
  setMultiSelectMode(false);
}

function renderMessageSelectCheckHtml(index) {
  if (!host.multiSelectMode) return '';
  const msg = host.getActiveMessages()[index];
  if (!isMessageSelectable(msg)) {
    return '<button type="button" class="msg-select-check" hidden aria-hidden="true" tabindex="-1"></button>';
  }
  const selected = host.multiSelectedIndices.has(index);
  return `<button type="button" class="msg-select-check${selected ? ' selected' : ''}" data-msg-index="${index}" aria-label="${selected ? '取消选择' : '选择消息'}" aria-pressed="${selected ? 'true' : 'false'}">✓</button>`;
}

function formatForwardForAgent(forward, userText) {
  const forwardedBody = String(forward?.text || '').trim();
  const replyTo = host.buildClientReplyToMeta(forward);
  const meta = {
    label: replyTo.label,
    role: replyTo.role,
    kind: 'forwarded-message',
    replyTo,
  };
  const parts = [
    'Sender (untrusted metadata):',
    '```json',
    JSON.stringify(meta),
    '```',
    '',
    '【转发开始】',
    forwardedBody,
    '【转发结束】',
  ];
  const tail = String(userText || '').trim();
  if (tail) {
    parts.push('', '【留言】', tail);
  }
  return parts.join('\n');
}

function updateForwardPreviewEllipsis() {
  if (!host.forwardPreviewScrollEl || !host.forwardPreviewEllipsisEl) return;
  const overflow = host.forwardPreviewScrollEl.scrollHeight > host.forwardPreviewScrollEl.clientHeight + 1;
  host.forwardPreviewEllipsisEl.hidden = !overflow;
}

function scheduleForwardPreviewEllipsisCheck() {
  requestAnimationFrame(() => {
    updateForwardPreviewEllipsis();
    requestAnimationFrame(updateForwardPreviewEllipsis);
  });
}

function updateForwardSendButton() {
  if (!host.forwardSendBtn) return;
  host.forwardSendBtn.disabled = host.forwardSelectedAgentIds.size === 0;
}

function renderForwardAgentList(agents) {
  if (!host.forwardAgentsListEl) return;
  if (!agents.length) {
    host.forwardAgentsListEl.innerHTML = '<div class="forward-agents-empty">暂无可用 Agent</div>';
    return;
  }
  host.forwardAgentsListEl.innerHTML = '';
  const seenAgentIds = new Set();
  for (const agent of agents) {
    if (!agent?.id || seenAgentIds.has(agent.id)) continue;
    seenAgentIds.add(agent.id);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'forward-agent-item' + (host.forwardSelectedAgentIds.has(agent.id) ? ' selected' : '');
    btn.dataset.agentId = agent.id;

    const check = document.createElement('span');
    check.className = 'forward-agent-check';
    check.textContent = '✓';
    check.setAttribute('aria-hidden', 'true');

    const avatarWrap = document.createElement('span');
    avatarWrap.innerHTML = host.buildAgentAvatarInner(agent, 'menu');

    const body = document.createElement('span');
    body.className = 'forward-agent-body';

    const nameRow = document.createElement('span');
    nameRow.className = 'forward-agent-name';
    nameRow.textContent = host.formatAgentLabel(agent);

    const meta = document.createElement('span');
    meta.className = 'forward-agent-meta';
    meta.textContent = host.formatAgentCurrentModel(agent);

    body.appendChild(nameRow);
    body.appendChild(meta);
    btn.appendChild(check);
    btn.appendChild(avatarWrap.firstElementChild || avatarWrap);
    btn.appendChild(body);
    btn.addEventListener('click', () => {
      if (host.forwardSelectedAgentIds.has(agent.id)) {
        host.forwardSelectedAgentIds.delete(agent.id);
      } else {
        host.forwardSelectedAgentIds.add(agent.id);
      }
      btn.classList.toggle('selected', host.forwardSelectedAgentIds.has(agent.id));
      updateForwardSendButton();
    });
    host.forwardAgentsListEl.appendChild(btn);
  }
}

function closeForwardModal() {
  if (!host.forwardModal) return;
  host.forwardModal.hidden = true;
  host.forwardTargetMessage = null;
  host.forwardBatchMode = false;
  host.forwardSelectedAgentIds = new Set();
  if (host.forwardInputEl) host.forwardInputEl.value = '';
  if (host.forwardPreviewTextEl) host.forwardPreviewTextEl.textContent = '';
  if (host.forwardPreviewMetaEl) host.forwardPreviewMetaEl.textContent = '';
  if (host.forwardPreviewEllipsisEl) host.forwardPreviewEllipsisEl.hidden = true;
  updateForwardSendButton();
}

async function openForwardModalWithSnapshot(snapshot, previewLabel, options = {}) {
  if (!host.forwardModal) return;
  const text = String(snapshot?.text || '').trim();
  if (!text) {
    host.setStatus('没有可转发的文字', 'error');
    return;
  }

  const bytes = utf8ByteLength(text);
  if (bytes > host.BATCH_FORWARD_HARD_MAX_BYTES) {
    host.setStatus(`合并内容约 ${Math.round(bytes / 1024)}KB，超过 2MB 上限`, 'error');
    return;
  }
  if (bytes > host.BATCH_FORWARD_SOFT_WARN_BYTES) {
    host.setStatus(`合并内容约 ${Math.round(bytes / 1024)}KB，可能接近 Gateway 上下文上限`, 'pending');
  }

  host.hideAgentPopup();
  host.hideModelPopup();
  hideMessageContextMenu();

  host.forwardTargetMessage = snapshot;
  host.forwardBatchMode = options.isBatch === true;
  host.forwardSelectedAgentIds = new Set();
  if (host.forwardInputEl) host.forwardInputEl.value = '';
  if (host.forwardPreviewMetaEl) {
    host.forwardPreviewMetaEl.textContent = previewLabel || `${snapshot.authorLabel || '未知'} · 转发内容`;
  }
  if (host.forwardPreviewTextEl) host.forwardPreviewTextEl.textContent = text;
  updateForwardSendButton();
  host.forwardModal.hidden = false;
  scheduleForwardPreviewEllipsisCheck();

  if (host.forwardAgentsListEl) {
    const cachedAgents = host.getAgentCatalogList();
    if (cachedAgents.length) {
      renderForwardAgentList(cachedAgents);
    } else {
      host.forwardAgentsListEl.innerHTML = '<div class="forward-agents-loading">加载 Agent…</div>';
    }
  }

  if (!host.connected) {
    await host.checkConnection();
  }

  try {
    const result = await window.qizi.listAgents();
    if (!result?.ok) {
      if (host.forwardAgentsListEl && !host.getAgentCatalogList().length) {
        host.forwardAgentsListEl.innerHTML = `<div class="forward-agents-error">${host.escapeHtml(result?.error || '加载失败')}</div>`;
      }
      return;
    }
    const agents = Array.isArray(result.agents) ? result.agents : [];
    host.rememberShellMainKey(result);
    host.applyAgentCatalog(agents);
    renderForwardAgentList(agents);
    scheduleForwardPreviewEllipsisCheck();
    host.forwardInputEl?.focus();
  } catch (err) {
    if (host.forwardAgentsListEl) {
      host.forwardAgentsListEl.innerHTML = `<div class="forward-agents-error">${host.escapeHtml(err.message || '加载失败')}</div>`;
    }
  }
}

async function openForwardModal(msg) {
  const snapshot = buildForwardSnapshot(msg);
  if (!snapshot.text) {
    host.setStatus('该消息没有可转发的文字', 'error');
    return;
  }
  await openForwardModalWithSnapshot(
    snapshot,
    `${host.getMessageAuthorLabel(msg)} · 转发内容`,
    { isBatch: false },
  );
}

async function openForwardModalForSelection() {
  if (!hasMultiSelectSelection()) {
    host.setStatus('请先选择消息', 'error');
    return;
  }
  const snapshot = buildMergedForwardSnapshot(host.multiSelectedIndices);
  if (!snapshot.text?.trim()) {
    host.setStatus('所选消息没有可转发的文字', 'error');
    return;
  }
  await openForwardModalWithSnapshot(
    snapshot,
    `已选 ${host.multiSelectedIndices.size} 条消息 · 转发预览`,
    { isBatch: true },
  );
}

async function exportSelectedMessages() {
  if (!hasMultiSelectSelection()) {
    host.setStatus('请先选择消息', 'error');
    return;
  }
  const entries = buildExportEntries(host.multiSelectedIndices);
  if (entries.length === 0) {
    host.setStatus('没有可保存的文字', 'error');
    return;
  }
  await exportMessagesToWord(entries, { exitMultiSelectOnSuccess: true });
}

async function submitForward() {
  if (host.forwardSubmitInFlight) return;
  if (!host.forwardTargetMessage || host.forwardSelectedAgentIds.size === 0) return;
  const comment = host.forwardInputEl?.value || '';
  const outbound = formatForwardForAgent(buildForwardSnapshot(host.forwardTargetMessage), comment);
  if (!outbound.trim()) {
    host.setStatus('转发内容为空', 'error');
    return;
  }

  host.forwardSubmitInFlight = true;
  if (host.forwardSendBtn) host.forwardSendBtn.disabled = true;
  host.setStatus('正在转发…', 'pending');
  try {
    const result = await window.qizi.forwardMessage({
      agentIds: [...host.forwardSelectedAgentIds],
      message: outbound,
    });
    if (!result?.ok) {
      host.setStatus(result?.error || '转发失败', 'error');
      updateForwardSendButton();
      return;
    }
    const failed = Array.isArray(result.results)
      ? result.results.filter((entry) => !entry.ok)
      : [];
    const sent = Array.isArray(result.results)
      ? result.results.filter((entry) => entry.ok && !entry.deduped)
      : [];
    const deduped = Array.isArray(result.results)
      ? result.results.filter((entry) => entry.deduped)
      : [];
    if (failed.length > 0) {
      host.setStatus(`部分转发失败（${failed.length}）`, 'error');
    } else if (sent.length === 0 && deduped.length > 0) {
      host.setStatus('已转发（重复请求已忽略）', 'ok');
    } else if (deduped.length > 0) {
      host.setStatus(`已转发 ${sent.length} 个，${deduped.length} 个重复已跳过`, 'ok');
    } else {
      host.setStatus('已转发', 'ok');
    }
    const wasBatchForward = host.forwardBatchMode;
    closeForwardModal();
    if (wasBatchForward) exitMultiSelectMode();
  } catch (err) {
    host.setStatus(err.message || '转发失败', 'error');
    updateForwardSendButton();
  } finally {
    host.forwardSubmitInFlight = false;
  }
}

function messageContextMenuJitterWindow() {
  return Boolean(host.msgContextMenuEl && !host.msgContextMenuEl.hidden)
    && performance.now() - host.messageContextMenuOpenedAt < 420;
}

function noteMessageContextMenuOpened() {
  host.messageContextMenuOpenedAt = performance.now();
  const list = host.activeMessageList();
  host.messageContextMenuScrollAnchor = list ? list.scrollTop : null;
}

function hideMessageContextMenuOnScroll(scrollEl) {
  if (!host.msgContextMenuEl || host.msgContextMenuEl.hidden) return;
  const anchor = host.messageContextMenuScrollAnchor;
  const delta = scrollEl && anchor != null ? Math.abs(scrollEl.scrollTop - anchor) : 0;
  if (messageContextMenuJitterWindow() && delta < 32) {
    if (scrollEl && delta > 0.5) {
      host.suppressScrollPinUpdate += 1;
      scrollEl.scrollTop = anchor;
      scrollEl.dataset.pinScrollTop = String(anchor);
      host.suppressScrollPinUpdate -= 1;
    }
    return;
  }
  hideMessageContextMenu();
}

function hideMessageContextMenu() {
  if (!host.msgContextMenuEl) return;
  host.msgContextMenuEl.hidden = true;
  host.contextMenuTargetIndex = -1;
  host.messageContextMenuScrollAnchor = null;
}

function hideComposerContextMenu() {
  if (!host.composerContextMenuEl) return;
  host.composerContextMenuEl.hidden = true;
  host.composerContextMenuTarget = null;
}

function showComposerContextMenu(x, y, target) {
  if (!host.composerContextMenuEl || !target) return;
  hideMessageContextMenu();
  host.composerContextMenuTarget = target;
  const value = target.value || '';
  const start = target.selectionStart ?? value.length;
  const end = target.selectionEnd ?? start;
  const hasSelection = start !== end;
  const disabled = Boolean(target.disabled);
  const cutBtn = host.composerContextMenuEl.querySelector('[data-action="cut"]');
  const copyBtn = host.composerContextMenuEl.querySelector('[data-action="copy"]');
  const pasteBtn = host.composerContextMenuEl.querySelector('[data-action="paste"]');
  const selectAllBtn = host.composerContextMenuEl.querySelector('[data-action="select-all"]');
  if (cutBtn) cutBtn.disabled = disabled || !hasSelection;
  if (copyBtn) copyBtn.disabled = disabled || !hasSelection;
  if (pasteBtn) pasteBtn.disabled = disabled;
  if (selectAllBtn) selectAllBtn.disabled = disabled || !value.length;
  host.composerContextMenuEl.hidden = false;
  const menuRect = host.composerContextMenuEl.getBoundingClientRect();
  const view = host.viewFor(host.composerContextMenuEl);
  const maxX = view.innerWidth - menuRect.width - 8;
  const maxY = view.innerHeight - menuRect.height - 8;
  host.composerContextMenuEl.style.left = `${Math.max(8, Math.min(x, maxX))}px`;
  host.composerContextMenuEl.style.top = `${Math.max(8, Math.min(y, maxY))}px`;
}

async function pasteIntoTextarea(target) {
  if (!target || target.disabled) return;
  target.focus();
  let text = '';
  try {
    text = await navigator.clipboard.readText();
  } catch {
    target.ownerDocument.execCommand('paste');
    target.dispatchEvent(new Event('input', { bubbles: true }));
    return;
  }
  if (!text) return;
  const value = target.value || '';
  const start = target.selectionStart ?? value.length;
  const end = target.selectionEnd ?? start;
  const before = value.slice(0, start);
  const after = value.slice(end);
  target.value = before + text + after;
  const pos = start + text.length;
  target.setSelectionRange(pos, pos);
  target.dispatchEvent(new Event('input', { bubbles: true }));
}

function handleComposerContextAction(action) {
  const target = host.composerContextMenuTarget;
  hideComposerContextMenu();
  if (!target || target.disabled) return;
  target.focus();
  if (action === 'select-all') {
    target.select();
    return;
  }
  if (action === 'cut') {
    if (target.ownerDocument.execCommand('cut')) {
      target.dispatchEvent(new Event('input', { bubbles: true }));
    }
    return;
  }
  if (action === 'copy') {
    target.ownerDocument.execCommand('copy');
    return;
  }
  if (action === 'paste') {
    void pasteIntoTextarea(target);
  }
}

function bindComposerInputContextMenu(textarea) {
  if (!textarea) return;
  textarea.addEventListener('contextmenu', (e) => {
    e.preventDefault();
    showComposerContextMenu(e.clientX, e.clientY, textarea);
  });
}

function showMessageContextMenu(x, y, msgIndex, source = 'chat') {
  if (!host.msgContextMenuEl) return;
  hideComposerContextMenu();
  host.contextMenuSource = source;
  host.contextMenuTargetIndex = msgIndex;
  host.msgContextMenuEl.querySelectorAll('[data-chat-only="1"]').forEach((el) => {
    el.hidden = source !== 'chat';
  });
  const editBtn = host.msgContextMenuEl.querySelector('[data-action="copy-edit"]');
  if (editBtn) editBtn.disabled = !getMessageSelectableText(host.getActiveMessages()[msgIndex]);
  host.msgContextMenuEl.hidden = false;
  noteMessageContextMenuOpened();
  const menuRect = host.msgContextMenuEl.getBoundingClientRect();
  const maxX = window.innerWidth - menuRect.width - 8;
  const maxY = window.innerHeight - menuRect.height - 8;
  host.msgContextMenuEl.style.left = `${Math.max(8, Math.min(x, maxX))}px`;
  host.msgContextMenuEl.style.top = `${Math.max(8, Math.min(y, maxY))}px`;
}

function onContextMenuSurfaceClick(e) {
  if (host.msgContextMenuEl && !host.msgContextMenuEl.hidden) {
    if (messageContextMenuJitterWindow()) return;
    if (!e.target.closest('#msg-context-menu')) hideMessageContextMenu();
  }
  if (host.composerContextMenuEl && !host.composerContextMenuEl.hidden) {
    if (!e.target.closest('#composer-context-menu')) hideComposerContextMenu();
  }
}

document.addEventListener('click', onContextMenuSurfaceClick);

if (host.composerContextMenuEl) {
  host.composerContextMenuEl.addEventListener('click', (e) => {
    const item = e.target.closest('[data-action]');
    if (!item || item.disabled) return;
    handleComposerContextAction(item.dataset.action);
  });
}

bindComposerInputContextMenu(host.inputEl);
bindComposerInputContextMenu(document.getElementById('meeting-owner-input'));

if (host.multiselectCancelBtn) {
  host.multiselectCancelBtn.addEventListener('click', exitMultiSelectMode);
}
if (host.meetingMultiselectCancelBtn) {
  host.meetingMultiselectCancelBtn.addEventListener('click', exitMultiSelectMode);
}
if (host.multiselectExportBtn) {
  host.multiselectExportBtn.addEventListener('click', (e) => {
    if (!hasMultiSelectSelection() || host.multiselectExportBtn.disabled) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    void exportSelectedMessages();
  });
}
if (host.meetingMultiselectExportBtn) {
  host.meetingMultiselectExportBtn.addEventListener('click', (e) => {
    if (!hasMultiSelectSelection() || host.meetingMultiselectExportBtn.disabled) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    void exportSelectedMessages();
  });
}
if (host.multiselectSendBtn) {
  host.multiselectSendBtn.addEventListener('click', (e) => {
    if (!hasMultiSelectSelection() || host.multiselectSendBtn.disabled) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    void openForwardModalForSelection();
  });
}
if (host.meetingMultiselectSendBtn) {
  host.meetingMultiselectSendBtn.addEventListener('click', (e) => {
    if (!hasMultiSelectSelection() || host.meetingMultiselectSendBtn.disabled) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    void openForwardModalForSelection();
  });
}

if (host.forwardCancelBtn) {
  host.forwardCancelBtn.addEventListener('click', closeForwardModal);
}
if (host.forwardSendBtn) {
  host.forwardSendBtn.addEventListener('click', submitForward);
}
if (host.forwardModal) {
  host.forwardModal.addEventListener('click', (e) => {
    if (e.target === host.forwardModal) closeForwardModal();
  });
}
    return {
      getForwardSourceText,
      buildForwardSnapshot,
      utf8ByteLength,
      getMessageSelectableText,
      buildMessageCopyText,
      copyTextToClipboard,
      copyMessageAtIndex,
      isMessageSelectable,
      buildMergedForwardSnapshot,
      buildExportEntryForMessage,
      buildExportEntries,
      countMultiSelectSelection,
      hasMultiSelectSelection,
      shouldUseMeetingMultiSelectBar,
      setMultiSelectActionEnabled,
      exportMessagesToWord,
      exportMessageAtIndex,
      updateMultiSelectBar,
      setMultiSelectMode,
      messageIndexFromRow,
      updateMultiSelectRowUI,
      toggleMultiSelectIndex,
      enterMultiSelectMode,
      exitMultiSelectMode,
      renderMessageSelectCheckHtml,
      formatForwardForAgent,
      updateForwardPreviewEllipsis,
      scheduleForwardPreviewEllipsisCheck,
      updateForwardSendButton,
      renderForwardAgentList,
      closeForwardModal,
      openForwardModalWithSnapshot,
      openForwardModal,
      openForwardModalForSelection,
      exportSelectedMessages,
      submitForward,
      messageContextMenuJitterWindow,
      noteMessageContextMenuOpened,
      hideMessageContextMenuOnScroll,
      hideMessageContextMenu,
      hideComposerContextMenu,
      showComposerContextMenu,
      pasteIntoTextarea,
      handleComposerContextAction,
      bindComposerInputContextMenu,
      showMessageContextMenu,
      onContextMenuSurfaceClick,
    };
  }
  global.ForwardUi = { create: createForwardUi };
}(window));
