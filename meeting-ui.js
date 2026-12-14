(function initMeetingUI() {
  const modal = document.getElementById('meeting-modal');
  const topicInput = document.getElementById('meeting-topic');
  const draftInput = document.getElementById('meeting-draft');
  const goalInput = document.getElementById('meeting-goal');
  const readingReportInput = document.getElementById('meeting-reading-report');
  const execAgentSelect = document.getElementById('meeting-exec-agent');
  const moderatorSelect = document.getElementById('meeting-moderator');
  const participantsEl = document.getElementById('meeting-participants');
  const startBtn = document.getElementById('meeting-start-btn');
  const cancelBtn = document.getElementById('meeting-cancel-btn');
  const closeBtn = document.getElementById('meeting-close-btn');
  const savePresetBtn = document.getElementById('meeting-save-preset-btn');
  const deletePresetBtn = document.getElementById('meeting-delete-preset-btn');
  const presetPickerBtn = document.getElementById('meeting-preset-picker-btn');
  const presetMenu = document.getElementById('meeting-preset-menu');
  const noRepeatInput = document.getElementById('meeting-no-repeat');
  const noRepeatStatusEl = document.getElementById('meeting-norepeat-status');
  const toastEl = document.getElementById('meeting-toast');

  if (!modal) return;

  const presetStore = window.MeetingPresetStore;
  let catalogAgents = [];
  let starting = false;
  let toastTimer = null;
  let priorTimer = null;

  let savedCustomRequirements = '';

  function agentLabel(agent) {
    if (!agent) return 'Agent';
    return window.MeetingCommon.resolveAgentLabel([agent], agent.id) || 'Agent';
  }

  function fillExecAgentOptions(agents) {
    if (!execAgentSelect) return;
    const previous = execAgentSelect.value;
    execAgentSelect.innerHTML = '';
    const noneOpt = document.createElement('option');
    noneOpt.value = '';
    noneOpt.textContent = '无';
    execAgentSelect.appendChild(noneOpt);
    for (const agent of agents) {
      const opt = document.createElement('option');
      opt.value = agent.id;
      opt.textContent = agentLabel(agent);
      execAgentSelect.appendChild(opt);
    }
    if (previous && [...execAgentSelect.options].some((opt) => opt.value === previous)) {
      execAgentSelect.value = previous;
    }
  }

  function fillModeratorOptions(agents) {
    if (!moderatorSelect) return;
    moderatorSelect.innerHTML = '';
    for (const agent of agents) {
      const opt = document.createElement('option');
      opt.value = agent.id;
      opt.textContent = agentLabel(agent);
      moderatorSelect.appendChild(opt);
    }
  }

  function renderParticipantCheckboxes(agents, selectedIds) {
    if (!participantsEl) return;
    participantsEl.innerHTML = '';
    const moderatorId = moderatorSelect?.value;
    const selected = selectedIds ? new Set(selectedIds) : null;
    for (const agent of agents) {
      if (agent.id === moderatorId) continue;
      const label = document.createElement('label');
      label.className = 'meeting-participant-item';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.className = 'meeting-participant-check';
      cb.value = agent.id;
      cb.checked = selected ? selected.has(agent.id) : true;
      cb.dataset.agentId = agent.id;
      const body = document.createElement('span');
      body.className = 'meeting-participant-body';
      const name = document.createElement('span');
      name.className = 'meeting-participant-name';
      name.textContent = agentLabel(agent);
      const meta = document.createElement('span');
      meta.className = 'meeting-participant-meta';
      meta.textContent = agent.id;
      body.appendChild(name);
      body.appendChild(meta);
      label.appendChild(cb);
      label.appendChild(body);
      participantsEl.appendChild(label);
    }
  }

  function syncParticipantsWithModerator() {
    const selected = collectParticipants();
    renderParticipantCheckboxes(catalogAgents, selected);
  }

  function applyRoundCount(roundCount) {
    const target = window.MeetingCommon.normalizeRoundCount(roundCount);
    const input = modal.querySelector(`input[name="meeting-rounds"][value="${target}"]`);
    if (input) input.checked = true;
  }

  function collectRoundCount() {
    const checked = modal?.querySelector('input[name="meeting-rounds"]:checked');
    return window.MeetingCommon.normalizeRoundCount(checked?.value);
  }

  function collectParticipants() {
    const checks = participantsEl?.querySelectorAll('.meeting-participant-check:checked') || [];
    return [...checks].map((cb) => cb.value).filter(Boolean);
  }

  function collectPresetPayload() {
    const topic = topicInput?.value?.trim() || '';
    const goal = goalInput?.value?.trim() || '';
    const readingReport = readingReportInput?.value?.trim() || '';
    const postMeetingExecAgentId = execAgentSelect?.value?.trim() || '';
    const moderatorAgentId = moderatorSelect?.value?.trim() || '';
    const participantAgentIds = collectParticipants();
    const roundCount = collectRoundCount();
    const moderator = catalogAgents.find((a) => a.id === moderatorAgentId);
    const execAgent = catalogAgents.find((a) => a.id === postMeetingExecAgentId);
    return {
      topic,
      goal,
      draft: draftInput?.value?.trim() || '',
      readingReport,
      postMeetingExecAgentId,
      postMeetingExecLabel: postMeetingExecAgentId ? agentLabel(execAgent) : '',
      moderatorAgentId,
      moderatorLabel: agentLabel(moderator),
      participantAgentIds,
      participantLabels: participantAgentIds.map((id) => {
        const agent = catalogAgents.find((item) => item.id === id);
        return agentLabel(agent);
      }),
      roundCount,
      noRepeatPastTopics: Boolean(noRepeatInput?.checked),
      customRequirements: savedCustomRequirements,
    };
  }

  function formatPriorDate(iso) {
    return window.MeetingCommon.formatDateYmd(iso);
  }

  function schedulePriorStatus() {
    if (!noRepeatStatusEl) return;
    if (!noRepeatInput?.checked) {
      noRepeatStatusEl.hidden = true;
      noRepeatStatusEl.textContent = '';
      return;
    }
    noRepeatStatusEl.hidden = false;
    noRepeatStatusEl.textContent = '正在读取近 7 日账本…';
    if (priorTimer) clearTimeout(priorTimer);
    priorTimer = setTimeout(() => { void refreshPriorStatus(); }, 600);
  }

  async function refreshPriorStatus() {
    if (!noRepeatStatusEl || !noRepeatInput?.checked) return;
    const topic = topicInput?.value?.trim() || '';
    if (!topic) {
      noRepeatStatusEl.textContent = '填写议题后显示近 7 日账本';
      return;
    }
    if (!window.qizi?.listPriorTopics) {
      noRepeatStatusEl.textContent = '近 7 日账本暂不可用';
      return;
    }
    const result = await window.qizi.listPriorTopics(topic);
    if (!noRepeatInput.checked) return;
    if (!result?.ok) {
      noRepeatStatusEl.textContent = '近 7 日账本读取失败';
      return;
    }
    const count = Number(result.count) || 0;
    if (!count) {
      noRepeatStatusEl.textContent = '近 7 日 0 条';
      return;
    }
    const lines = (result.entries || []).map((entry) => {
      const date = formatPriorDate(entry.finishedAt);
      const excerpt = entry.excerpt || '';
      return date ? `${date} ${excerpt}` : excerpt;
    }).filter(Boolean);
    noRepeatStatusEl.textContent = [`近 7 日 ${count} 条`, ...lines].join('\n');
  }

  function applyPreset(preset) {
    if (!preset) return;
    if (topicInput) topicInput.value = preset.topic || '';
    if (draftInput && preset.draft != null) draftInput.value = preset.draft;
    if (goalInput) goalInput.value = preset.goal || '';
    if (readingReportInput) readingReportInput.value = preset.readingReport || '';
    if (execAgentSelect) {
      const execId = preset.postMeetingExecAgentId || '';
      if ([...execAgentSelect.options].some((opt) => opt.value === execId)) {
        execAgentSelect.value = execId;
      } else {
        execAgentSelect.value = '';
      }
    }
    if (moderatorSelect) {
      const modId = preset.moderatorAgentId || '';
      if ([...moderatorSelect.options].some((opt) => opt.value === modId)) {
        moderatorSelect.value = modId;
      }
    }
    renderParticipantCheckboxes(catalogAgents, preset.participantAgentIds || []);
    applyRoundCount(preset.roundCount);
    if (noRepeatInput) noRepeatInput.checked = Boolean(preset.noRepeatPastTopics);
    savedCustomRequirements = String(preset.customRequirements || '').trim();
    schedulePriorStatus();
  }

  function clearForm() {
    if (topicInput) topicInput.value = '';
    if (draftInput) draftInput.value = '';
    if (goalInput) goalInput.value = '';
    if (readingReportInput) readingReportInput.value = '';
    if (execAgentSelect) execAgentSelect.value = '';
    if (moderatorSelect && moderatorSelect.options.length) {
      moderatorSelect.selectedIndex = 0;
    }
    applyRoundCount(2);
    if (noRepeatInput) noRepeatInput.checked = false;
    savedCustomRequirements = '';
    schedulePriorStatus();
    syncParticipantsWithModerator();
  }

  function hideToast() {
    if (!toastEl) return;
    toastEl.hidden = true;
    toastEl.textContent = '';
    toastEl.classList.remove('is-ok', 'is-error');
  }

  function showToast(message, kind = 'ok') {
    if (!toastEl) return;
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
    toastEl.textContent = message;
    toastEl.classList.remove('is-ok', 'is-error');
    toastEl.classList.add(kind === 'error' ? 'is-error' : 'is-ok');
    toastEl.hidden = false;
    toastTimer = setTimeout(() => {
      hideToast();
      toastTimer = null;
    }, 2400);
  }

  function closePresetMenu() {
    if (!presetMenu || !presetPickerBtn) return;
    presetMenu.hidden = true;
    presetPickerBtn.setAttribute('aria-expanded', 'false');
  }

  function openPresetMenu() {
    if (!presetMenu || !presetPickerBtn) return;
    presetMenu.hidden = false;
    presetPickerBtn.setAttribute('aria-expanded', 'true');
    void renderPresetMenu();
  }

  function togglePresetMenu() {
    if (!presetMenu) return;
    if (presetMenu.hidden) openPresetMenu();
    else closePresetMenu();
  }

  function renderPresetOptions(presets, emptyText) {
    if (!presetMenu) return;
    presetMenu.innerHTML = '';
    if (!presets.length) {
      const empty = document.createElement('div');
      empty.className = 'meeting-preset-menu-empty';
      empty.textContent = emptyText || '暂无已保存的会议';
      presetMenu.appendChild(empty);
      return;
    }
    for (const preset of presets) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'meeting-preset-option';
      btn.setAttribute('role', 'option');
      const title = document.createElement('span');
      title.className = 'meeting-preset-option-title';
      title.textContent = preset.topic;
      const meta = document.createElement('span');
      meta.className = 'meeting-preset-option-meta';
      if (preset.moderatorAgentId) {
        const roundLabel = presetStore.roundCountLabel(preset.roundCount);
        const modLabel = preset.moderatorLabel || preset.moderatorAgentId;
        meta.textContent = `${roundLabel} · ${modLabel}`;
      } else if (preset.savedAt) {
        meta.textContent = String(preset.savedAt).slice(0, 16).replace('T', ' ');
      }
      btn.appendChild(title);
      btn.appendChild(meta);
      btn.addEventListener('click', () => {
        void (async () => {
          let chosen = preset;
          if (!preset.moderatorAgentId && preset.id && window.qizi?.getMeetingPreset) {
            const loaded = await window.qizi.getMeetingPreset(preset.id);
            if (!loaded?.ok || !loaded.preset) {
              showToast(loaded?.error || '读取会议失败', 'error');
              return;
            }
            chosen = loaded.preset;
          }
          applyPreset(chosen);
          closePresetMenu();
        })();
      });
      presetMenu.appendChild(btn);
    }
  }

  async function renderPresetMenu() {
    if (!presetMenu || !presetStore) return;
    renderPresetOptions([], '正在读取已保存的会议…');
    const result = await presetStore.refresh();
    if (presetMenu.hidden) return;
    if (!result?.ok) {
      renderPresetOptions([], result?.error || '读取失败');
      return;
    }
    renderPresetOptions(result.presets || presetStore.listPresets());
  }

  async function ensureReadingReport(readingReport) {
    const raw = String(readingReport || '').trim();
    if (!raw) return { ok: true, path: '' };
    if (!window.qizi?.checkReadingReport) {
      return { ok: false, error: '暂时无法检查阅读报告是否存在' };
    }
    const result = await window.qizi.checkReadingReport(raw);
    if (!result?.ok) {
      return { ok: false, error: result?.error || '阅读报告不存在' };
    }
    const resolved = String(result.path || raw).trim();
    if (readingReportInput && resolved) readingReportInput.value = resolved;
    return { ok: true, path: resolved };
  }

  async function savePreset() {
    if (!presetStore) return;
    const payload = collectPresetPayload();
    if (!payload.topic) {
      alert('请填写议题');
      return;
    }
    const report = await ensureReadingReport(payload.readingReport);
    if (!report.ok) {
      alert(report.error);
      return;
    }
    payload.readingReport = report.path;
    if (!payload.moderatorAgentId) {
      alert('请选择主持 Agent');
      return;
    }
    if (!payload.participantAgentIds.length) {
      alert('请至少选择一名议事 Agent');
      return;
    }
    const loaded = await presetStore.refresh();
    if (!loaded?.ok) {
      alert(loaded?.error || '未连接 Gateway，无法保存');
      return;
    }
    if (presetStore.hasPreset(payload.topic)) {
      const ok = confirm(`已存在议题「${payload.topic}」，是否覆盖保存？`);
      if (!ok) return;
      const existing = presetStore.getPreset(payload.topic);
      if (!existing?.id || !window.qizi?.getMeetingPreset) {
        alert('读取已保存的会议失败，没有覆盖');
        return;
      }
      const loaded = await window.qizi.getMeetingPreset(existing.id);
      if (!loaded?.ok || !loaded.preset) {
        alert(loaded?.error || '读取已保存的会议失败，没有覆盖');
        return;
      }
      payload.customRequirements = String(loaded.preset.customRequirements || '').trim();
      savedCustomRequirements = payload.customRequirements;
    } else {
      payload.customRequirements = '';
      savedCustomRequirements = '';
    }
    const result = await presetStore.savePreset(payload);
    if (!result.ok) {
      alert(result.error || '保存失败');
      return;
    }
    if (!presetMenu.hidden) renderPresetOptions(presetStore.listPresets());
    showToast('会议已保存');
  }

  async function deletePreset() {
    if (!presetStore) return;
    const topic = topicInput?.value?.trim() || '';
    if (!topic) {
      alert('请填写议题');
      return;
    }
    const loaded = await presetStore.refresh();
    if (!loaded?.ok) {
      alert(loaded?.error || '未连接 Gateway，无法删除');
      return;
    }
    const result = await presetStore.removePreset(topic);
    if (!result.ok) {
      alert(result.error || '未找到已保存的会议');
      return;
    }
    if (!presetMenu.hidden) renderPresetOptions(presetStore.listPresets());
    clearForm();
    showToast('已删除');
  }

  function openSetup(agents, options = {}) {
    catalogAgents = Array.isArray(agents) ? agents : [];
    fillModeratorOptions(catalogAgents);
    fillExecAgentOptions(catalogAgents);
    if (moderatorSelect && !moderatorSelect.dataset.bound) {
      moderatorSelect.addEventListener('change', syncParticipantsWithModerator);
      moderatorSelect.dataset.bound = '1';
    }
    syncParticipantsWithModerator();
    if (options?.draft != null && draftInput) {
      draftInput.value = String(options.draft);
    }
    closePresetMenu();
    hideToast();
    schedulePriorStatus();
    modal.hidden = false;
    topicInput?.focus();
  }

  function closeModal() {
    modal.hidden = true;
    starting = false;
    closePresetMenu();
    hideToast();
    if (startBtn) startBtn.disabled = false;
  }

  async function startMeeting() {
    if (!window.qizi?.startMeeting || starting) return;
    const topic = topicInput?.value?.trim();
    const draft = draftInput?.value?.trim();
    const goal = goalInput?.value?.trim() || '';
    const readingReport = readingReportInput?.value?.trim() || '';
    const postMeetingExecAgentId = execAgentSelect?.value?.trim() || '';
    const moderatorAgentId = moderatorSelect?.value;
    const participantAgentIds = collectParticipants();
    const roundCount = collectRoundCount();
    if (!topic) {
      alert('请填写议题');
      return;
    }
    if (!draft) {
      alert('请填写讨论底稿');
      return;
    }
    if (!moderatorAgentId) {
      alert('请选择主持 Agent');
      return;
    }
    if (participantAgentIds.length === 0) {
      alert('请至少选择一名议事 Agent');
      return;
    }
    const moderator = catalogAgents.find((a) => a.id === moderatorAgentId);
    const agentCatalog = catalogAgents.map((a) => ({
      id: a.id,
      label: agentLabel(a),
      name: a.label,
      emoji: a.emoji,
      avatarDataUrl: a.avatarDataUrl,
    }));

    starting = true;
    if (startBtn) startBtn.disabled = true;

    const meetingConfig = {
      topic,
      draft,
      goal,
      readingReport,
      postMeetingExecAgentId,
      moderatorAgentId,
      moderatorLabel: agentLabel(moderator),
      participantAgentIds,
      roundCount,
      noRepeatPastTopics: Boolean(noRepeatInput?.checked),
      customRequirements: savedCustomRequirements,
      agentCatalog,
    };

    closeModal();
    if (window.MeetingView?.enter) {
      window.MeetingView.enter(meetingConfig);
    }

    const result = await window.qizi.startMeeting(meetingConfig);
    if (!result?.ok) {
      starting = false;
      if (startBtn) startBtn.disabled = false;
      if (window.MeetingView?.abortLiveStart) await window.MeetingView.abortLiveStart();
      openSetup(catalogAgents);
      alert(result?.error || '无法启动会议');
    } else {
      starting = false;
      if (startBtn) startBtn.disabled = false;
    }
  }

  async function cancelSetup() {
    closeModal();
  }

  if (noRepeatInput) noRepeatInput.addEventListener('change', schedulePriorStatus);
  if (topicInput) topicInput.addEventListener('input', () => {
    if (noRepeatInput?.checked) schedulePriorStatus();
  });
  if (startBtn) startBtn.addEventListener('click', () => { void startMeeting(); });
  if (cancelBtn) cancelBtn.addEventListener('click', () => { void cancelSetup(); });
  if (closeBtn) closeBtn.addEventListener('click', () => { void cancelSetup(); });
  if (savePresetBtn) savePresetBtn.addEventListener('click', () => { void savePreset(); });
  if (deletePresetBtn) deletePresetBtn.addEventListener('click', () => { void deletePreset(); });
  if (presetPickerBtn) presetPickerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePresetMenu();
  });
  if (presetMenu) {
    presetMenu.addEventListener('click', (e) => e.stopPropagation());
  }
  document.addEventListener('click', () => {
    closePresetMenu();
  });

  window.MeetingUI = { openSetup };
})();
