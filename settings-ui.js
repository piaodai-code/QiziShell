/* 设置弹窗、快捷键录制、提示音和语音识别设置。 */
(function initSettingsUi(global) {
  function createSettingsUi(host) {
function normalizeMessageSoundId(value) {
  const id = String(value || '').trim();
  return host.MESSAGE_SOUNDS.some((sound) => sound.id === id) ? id : host.MESSAGE_SOUNDS[0].id;
}

function applyMessageSoundSettings(snapshot) {
  host.messageSoundEnabled = snapshot?.messageSoundEnabled === true;
  host.messageSoundId = normalizeMessageSoundId(snapshot?.messageSoundId);
}

function syncMessageSoundSelectEnabled() {
  if (!host.settingsMessageSoundSelect) return;
  host.settingsMessageSoundSelect.disabled = host.settingsMessageSound?.checked !== true;
}

function stopMessageSoundPreview() {
  host.messageSoundPreviewToken += 1;
  if (host.messageSoundPreviewAudio) {
    host.messageSoundPreviewAudio.pause();
    host.messageSoundPreviewAudio.src = '';
    host.messageSoundPreviewAudio = null;
  }
  host.settingsSoundPreviewBtn?.classList.remove('is-playing');
}

function playMessageSoundPreview() {
  host.messageSoundPreviewToken += 1;
  const token = host.messageSoundPreviewToken;
  if (host.messageSoundPreviewAudio) {
    host.messageSoundPreviewAudio.pause();
    host.messageSoundPreviewAudio.src = '';
    host.messageSoundPreviewAudio = null;
  }
  const id = host.settingsMessageSoundSelect?.value || host.messageSoundId;
  const sound = host.MESSAGE_SOUNDS.find((entry) => entry.id === id) || host.MESSAGE_SOUNDS[0];
  let played = 0;
  host.settingsSoundPreviewBtn?.classList.add('is-playing');
  const playOnce = () => {
    if (token !== host.messageSoundPreviewToken) return;
    if (played >= 3) {
      host.settingsSoundPreviewBtn?.classList.remove('is-playing');
      return;
    }
    played += 1;
    const audio = new Audio(sound.file);
    host.messageSoundPreviewAudio = audio;
    audio.loop = false;
    audio.addEventListener('ended', () => {
      if (token !== host.messageSoundPreviewToken) return;
      window.setTimeout(playOnce, 500);
    });
    audio.play().catch(() => {
      if (token !== host.messageSoundPreviewToken) return;
      host.settingsSoundPreviewBtn?.classList.remove('is-playing');
    });
  };
  playOnce();
}

function maybePlayNewMessageSound(payload) {
  if (!host.messageSoundEnabled) return;
  const runId = String(payload?.gatewayRunId || '').trim();
  if (!runId || host.soundedRunIds.has(runId)) return;
  const now = Date.now();
  const textKey = `${String(payload?.sessionKey || '').trim()}|${String(payload?.text || payload?.delta || '').trim().slice(0, 80)}`;
  const heardAt = textKey.length > 1 ? host.soundedTextKeys.get(textKey) : 0;
  if (heardAt && now - heardAt < 20_000) {
    host.soundedRunIds.set(runId, now);
    return;
  }
  host.soundedRunIds.set(runId, now);
  if (textKey.length > 1) host.soundedTextKeys.set(textKey, now);
  if (host.soundedRunIds.size > 80) {
    for (const [id, at] of host.soundedRunIds) {
      if (now - at > 10 * 60 * 1000) host.soundedRunIds.delete(id);
    }
  }
  const sound = host.MESSAGE_SOUNDS.find((entry) => entry.id === host.messageSoundId) || host.MESSAGE_SOUNDS[0];
  try {
    const audio = new Audio(sound.file);
    audio.loop = false;
    void audio.play();
  } catch {
    // 浏览器或系统拒绝播放时保持静默
  }
}

function formatConnectionStatusMessage(kind, detail) {
  if (kind === 'ok') {
    return detail ? `连接成功：${detail}` : '连接成功';
  }
  if (kind === 'error') {
    return detail || 'Gateway地址错误';
  }
  return '测试中…';
}

function syncSettingsTestStatusLayout() {
  const cluster = host.settingsTestBtn?.closest('.settings-test-cluster');
  const row = cluster?.parentElement;
  if (!row || !cluster) return;
  const gap = 10;
  row.style.setProperty('--settings-test-btn-offset', `${cluster.offsetWidth + gap}px`);
}

function applyTokenlessSettingsUi(tokenless, snapshot) {
  const on = tokenless === true;
  if (host.settingsTokenlessInput) host.settingsTokenlessInput.checked = on;
  if (host.settingsTokenField) host.settingsTokenField.classList.toggle('is-tokenless', on);
  if (host.settingsTokenInput) host.settingsTokenInput.disabled = on;
  if (host.settingsTokenToggle) host.settingsTokenToggle.disabled = on;
  if (!host.settingsTokenNote) return;
  if (on) {
    host.settingsTokenNote.textContent = snapshot?.tokenSet
      ? '已勾选无需 Token，连接时不会发送。已保存的 Token 仍保留，取消勾选后恢复使用。'
      : '已勾选无需 Token，连接时不会发送 Token。';
    return;
  }
  host.settingsTokenNote.textContent = snapshot?.tokenSet
    ? 'Token 已保存。若要更换请输入新值；测试连接时留空则用已保存值。'
    : '请向管理员索取 Gateway Token 后手动填写。';
}

function setSettingsStatus(text, kind, fullText) {
  if (!host.settingsStatusEl) return;
  if (!text) {
    host.settingsStatusEl.hidden = true;
    host.settingsStatusEl.textContent = '';
    host.settingsStatusEl.title = '';
    host.settingsStatusEl.className = 'settings-status';
    return;
  }
  host.settingsStatusEl.hidden = false;
  host.settingsStatusEl.textContent = text;
  host.settingsStatusEl.title = fullText || text;
  host.settingsStatusEl.className = `settings-status ${kind || ''}`.trim();
}

function setSttSettingsStatus(text, kind) {
  if (!host.settingsSttStatusEl) return;
  if (!text) {
    host.settingsSttStatusEl.hidden = true;
    host.settingsSttStatusEl.textContent = '';
    host.settingsSttStatusEl.className = 'settings-status';
    return;
  }
  host.settingsSttStatusEl.hidden = false;
  host.settingsSttStatusEl.textContent = text;
  host.settingsSttStatusEl.className = `settings-status ${kind || ''}`.trim();
}

function setSttRecordTestResult(outcome, detail) {
  if (!host.settingsSttRecordResultEl) return;
  if (outcome === 'success') {
    host.settingsSttRecordResultEl.hidden = false;
    host.settingsSttRecordResultEl.textContent = '语音识别成功';
    host.settingsSttRecordResultEl.className = 'settings-stt-record-result ok';
    return;
  }
  if (outcome === 'failure') {
    host.settingsSttRecordResultEl.hidden = false;
    const reason = String(detail || '').trim();
    host.settingsSttRecordResultEl.textContent = reason ? `语音识别失败：${reason}` : '语音识别失败';
    host.settingsSttRecordResultEl.className = 'settings-stt-record-result error';
    return;
  }
  host.settingsSttRecordResultEl.hidden = true;
  host.settingsSttRecordResultEl.textContent = '';
  host.settingsSttRecordResultEl.className = 'settings-stt-record-result';
}

function updateSttUninstallFooterVisibility(ready) {
  const show = ready === true && host.activeSettingsTab === 'stt';
  if (host.settingsSttUninstallBarEl) host.settingsSttUninstallBarEl.hidden = !show;
}

function selectedSttProvider() {
  return host.settingsSttProviderCloud?.checked ? 'cloud' : 'local';
}

async function refreshSttUi() {
  if (!window.qizi?.getSttStatus) return;
  try {
    const status = await window.qizi.getSttStatus();
    host.sttReady = status?.ready === true;
    host.sttProvider = status?.provider === 'cloud' ? 'cloud' : 'local';
    host.sttCloudReady = status?.cloudReady === true;
  } catch {
    host.sttReady = false;
    host.sttCloudReady = false;
  }
  host.updateMicButtonState();
  if (host.settingsModal && !host.settingsModal.hidden) {
    await renderSttSettingsPanel();
  }
}

async function renderSttSettingsPanel() {
  if (!window.qizi?.getSttStatus) return;
  const status = await window.qizi.getSttStatus();
  host.sttReady = status?.ready === true;
  host.sttProvider = status?.provider === 'cloud' ? 'cloud' : 'local';
  host.sttCloudReady = status?.cloudReady === true;
  host.updateMicButtonState();
  const provider = selectedSttProvider();

  if (host.settingsSttCloudEl) host.settingsSttCloudEl.hidden = provider !== 'cloud';
  if (host.settingsSttHintEl) {
    host.settingsSttHintEl.textContent = provider === 'cloud'
      ? '以 /v1 结尾时，按 OpenAI 的 /audio/transcriptions 发送。填了完整的千问 generation 地址时，按该地址原样发送。保存后主界面麦克风按这里的选择识别。'
      : (status.supported ? '本地用 Qwen3-ASR 1.7B，在这台 Mac 上识别。录音不上传。' : '');
  }

  if (host.settingsSttUnsupportedEl) {
    if (provider === 'local' && !status.supported) {
      host.settingsSttUnsupportedEl.hidden = false;
      host.settingsSttUnsupportedEl.textContent = status.message || '当前设备不支持语音识别。';
    } else {
      host.settingsSttUnsupportedEl.hidden = true;
      host.settingsSttUnsupportedEl.textContent = '';
    }
  }

  if (host.settingsSttInstallPanelEl) {
    host.settingsSttInstallPanelEl.hidden = provider !== 'local' || !status.supported || status.ready;
  }
  if (host.settingsSttReadyPanelEl) {
    host.settingsSttReadyPanelEl.hidden = provider === 'cloud' ? false : !status.ready;
  }
  if (host.settingsSttReadyMsgEl) {
    host.settingsSttReadyMsgEl.hidden = provider === 'cloud' || !status.ready;
  }

  if (host.settingsSttComponentsEl && Array.isArray(status.components)) {
    host.settingsSttComponentsEl.innerHTML = status.components
      .map((c) => `<li><strong>${host.escapeHtml(c.label)}</strong> — ${host.escapeHtml(c.sizeLabel)}</li>`)
      .join('');
  }
  if (host.settingsSttTotalEl) {
    host.settingsSttTotalEl.textContent = status.totalSizeLabel || '';
  }
  if (host.settingsSttInstallBtn) {
    host.settingsSttInstallBtn.disabled = status.installing === true;
  }
  updateSttUninstallFooterVisibility(status.ready === true);
}

async function installSttFromSettings() {
  if (!window.qizi?.installStt) return;
  if (host.settingsSttInstallBtn) host.settingsSttInstallBtn.disabled = true;
  if (host.settingsSttProgressEl) host.settingsSttProgressEl.hidden = false;
  if (host.settingsSttProgressFillEl) host.settingsSttProgressFillEl.style.width = '0%';
  setSttSettingsStatus('准备安装…', 'pending');

  const result = await window.qizi.installStt();
  if (result?.ok) {
    setSttSettingsStatus('安装完成', 'ok');
    if (host.settingsSttProgressFillEl) host.settingsSttProgressFillEl.style.width = '100%';
    await refreshSttUi();
  } else {
    if (result?.needsPython) {
      setSttSettingsStatus(
        `${result.error || '未检测到 Python 3'} 安装完成后点击「安装语音识别」重试。`,
        'error',
      );
    } else {
      setSttSettingsStatus(result?.error || '安装失败', 'error');
    }
    if (host.settingsSttInstallBtn) host.settingsSttInstallBtn.disabled = false;
  }
}

async function uninstallSttFromSettings() {
  if (!window.qizi?.uninstallStt) return;
  if (!window.confirm('确定卸载本地语音识别？将删除已下载的模型与依赖。云端接口和 Key 会保留。')) return;
  if (host.sttRecording) host.stopSttRecording();
  setSttSettingsStatus('正在卸载…', 'pending');
  if (host.settingsSttUninstallBtn) host.settingsSttUninstallBtn.disabled = true;
  const result = await window.qizi.uninstallStt();
  if (result?.ok) {
    host.sttReady = false;
    setSttSettingsStatus('已卸载', 'ok');
    if (host.settingsSttProgressEl) host.settingsSttProgressEl.hidden = true;
    await refreshSttUi();
  } else {
    setSttSettingsStatus(result?.error || '卸载失败', 'error');
  }
  if (host.settingsSttUninstallBtn) host.settingsSttUninstallBtn.disabled = false;
}

function parseSendShortcut(value) {
  const parts = String(value || 'Enter').split('+').map((part) => part.trim()).filter(Boolean);
  const key = parts[parts.length - 1] || 'Enter';
  const mods = new Set(parts.slice(0, -1));
  return {
    key: key.toLowerCase() === 'enter' ? 'Enter' : key,
    meta: mods.has('Meta'),
    ctrl: mods.has('Ctrl'),
    alt: mods.has('Alt'),
    shift: mods.has('Shift'),
  };
}

function formatSendShortcut(value) {
  const spec = parseSendShortcut(value);
  const mods = [];
  if (spec.meta) mods.push('⌘');
  if (spec.ctrl) mods.push('Ctrl');
  if (spec.alt) mods.push('⌥');
  if (spec.shift) mods.push('Shift');
  const key = spec.key === 'Enter' ? '回车' : spec.key;
  return [...mods, key].join(' + ');
}

function applySendShortcut(value) {
  const spec = parseSendShortcut(value);
  const mods = [];
  if (spec.meta) mods.push('Meta');
  if (spec.ctrl) mods.push('Ctrl');
  if (spec.alt) mods.push('Alt');
  if (spec.shift) mods.push('Shift');
  host.sendShortcut = [...mods, spec.key].join('+');
}

function sendShortcutFromEvent(event) {
  let key = '';
  if (event.key === 'Enter' || event.code === 'Enter' || event.code === 'NumpadEnter') key = 'Enter';
  else if (/^Key[A-Z]$/.test(event.code)) key = event.code.slice(3);
  else if (/^Digit[0-9]$/.test(event.code)) key = event.code.slice(5);
  else if (/^F([1-9]|1[0-2])$/.test(event.key)) key = event.key;
  else return null;
  if (key !== 'Enter' && !event.metaKey && !event.ctrlKey && !event.altKey) return null;
  const mods = [];
  if (event.metaKey) mods.push('Meta');
  if (event.ctrlKey) mods.push('Ctrl');
  if (event.altKey) mods.push('Alt');
  if (event.shiftKey) mods.push('Shift');
  return [...mods, key].join('+');
}

function isComposerSendShortcut(event) {
  if (!event || event.isComposing || event.keyCode === 229 || event.repeat) return false;
  const spec = parseSendShortcut(host.sendShortcut);
  if (Boolean(event.metaKey) !== spec.meta) return false;
  if (Boolean(event.ctrlKey) !== spec.ctrl) return false;
  if (Boolean(event.altKey) !== spec.alt) return false;
  if (Boolean(event.shiftKey) !== spec.shift) return false;
  if (spec.key === 'Enter') {
    return event.key === 'Enter' || event.code === 'Enter' || event.code === 'NumpadEnter';
  }
  if (/^[A-Z]$/.test(spec.key)) return event.code === `Key${spec.key}`;
  if (/^[0-9]$/.test(spec.key)) return event.code === `Digit${spec.key}` || event.code === `Numpad${spec.key}`;
  return event.key === spec.key;
}

function paintSendShortcutButton() {
  if (!host.settingsSendShortcutBtn) return;
  host.settingsSendShortcutBtn.textContent = host.sendShortcutCapturing ? '请按下快捷键' : formatSendShortcut(host.draftSendShortcut);
  host.settingsSendShortcutBtn.classList.toggle('is-capturing', host.sendShortcutCapturing);
}

function sendShortcutNoteText(value) {
  const spec = parseSendShortcut(value);
  const isDefaultEnter = !spec.meta && !spec.ctrl && !spec.alt && !spec.shift && spec.key === 'Enter';
  return isDefaultEnter ? 'Shift+回车换行' : '回车换行';
}

function stopSendShortcutCapture() {
  host.sendShortcutCapturing = false;
  paintSendShortcutButton();
  if (host.settingsSendShortcutNote) {
    host.settingsSendShortcutNote.textContent = sendShortcutNoteText(host.draftSendShortcut);
  }
}

function onSendShortcutCaptureKey(event) {
  if (!host.sendShortcutCapturing) return;
  if (!host.settingsModal || host.settingsModal.hidden) {
    stopSendShortcutCapture();
    return;
  }
  event.preventDefault();
  event.stopPropagation();
  if (event.key === 'Escape') {
    stopSendShortcutCapture();
    return;
  }
  if (event.key === 'Shift' || event.key === 'Control' || event.key === 'Alt' || event.key === 'Meta') return;
  const next = sendShortcutFromEvent(event);
  if (!next) {
    if (host.settingsSendShortcutNote) {
      host.settingsSendShortcutNote.textContent = '请带上 Ctrl、⌘ 或 ⌥';
    }
    return;
  }
  host.draftSendShortcut = next;
  stopSendShortcutCapture();
}

function switchSettingsTab(tabId) {
  const next = tabId === 'stt' || tabId === 'app' || tabId === 'ops' ? tabId : 'gateway';
  if (next !== 'stt' && host.sttRecording && host.sttRecordingMode === 'test') {
    host.stopSttRecording();
  }
  if (next !== 'app') stopSendShortcutCapture();
  host.activeSettingsTab = next;

  const tabs = [
    { id: 'gateway', btn: host.settingsTabGatewayBtn, panel: host.settingsPanelGatewayEl },
    { id: 'app', btn: host.settingsTabAppBtn, panel: host.settingsPanelAppEl },
    { id: 'stt', btn: host.settingsTabSttBtn, panel: host.settingsPanelSttEl },
    { id: 'ops', btn: host.settingsTabOpsBtn, panel: host.settingsPanelOpsEl },
  ];
  tabs.forEach(({ id, btn, panel }) => {
    const active = id === next;
    if (btn) {
      btn.classList.toggle('is-active', active);
      btn.setAttribute('aria-selected', active ? 'true' : 'false');
    }
    if (panel) {
      panel.classList.toggle('is-active', active);
      panel.hidden = !active;
    }
  });

  if (next === 'gateway') {
    requestAnimationFrame(syncSettingsTestStatusLayout);
  }
  if (next === 'ops') void loadOpsAgentSettings();
  updateSttUninstallFooterVisibility(host.sttReady);
}

async function populateSettingsForm() {
  if (!window.qizi?.getSettings) return;
  const snapshot = await window.qizi.getSettings();
  host.settingsFormSnapshot = snapshot;
  if (host.settingsWsUrlInput) host.settingsWsUrlInput.value = snapshot.wsUrl || '';
  if (host.settingsTokenInput) {
    host.settingsTokenInput.value = '';
    host.settingsTokenInput.placeholder = snapshot.tokenSet ? '已保存，留空表示不修改' : 'Gateway 认证 Token';
  }
  applyTokenlessSettingsUi(snapshot.tokenless === true, snapshot);
  if (host.settingsWsUrlInput && !host.settingsWsUrlInput.value) {
    host.settingsWsUrlInput.placeholder = '向管理员索取，如 wss://host:18789 或 ws://host:18789';
  }
  if (host.settingsSourceHint) {
    const sourceLabel = SETTINGS_SOURCE_LABELS[snapshot.source] || SETTINGS_SOURCE_LABELS.unset;
    host.settingsSourceHint.textContent = snapshot.envOverrides
      ? `${sourceLabel}（检测到环境变量覆盖）`
      : sourceLabel;
  }
  if (host.settingsLaunchAtLogin) host.settingsLaunchAtLogin.checked = snapshot.launchAtLogin === true;
  if (host.settingsShowMainOnLaunch) host.settingsShowMainOnLaunch.checked = snapshot.showMainOnLaunch !== false;
  if (host.settingsConciseMessages) host.settingsConciseMessages.checked = snapshot.conciseMessages !== false;
  host.conciseMessages = snapshot.conciseMessages !== false;
  host.applyAutoHandoffSettings(snapshot);
  applyMessageSoundSettings(snapshot);
  applySendShortcut(snapshot?.sendShortcut);
  host.draftSendShortcut = host.sendShortcut;
  stopSendShortcutCapture();
  if (host.settingsSttProviderCloud) host.settingsSttProviderCloud.checked = snapshot.sttProvider === 'cloud';
  if (host.settingsSttProviderLocal) host.settingsSttProviderLocal.checked = snapshot.sttProvider !== 'cloud';
  if (host.settingsSttCloudUrl) host.settingsSttCloudUrl.value = snapshot.sttCloudUrl || 'https://api.openai.com/v1';
  if (host.settingsSttCloudModel) host.settingsSttCloudModel.value = snapshot.sttCloudModel || 'gpt-4o-mini-transcribe';
  if (host.settingsSttCloudKey) {
    host.settingsSttCloudKey.value = '';
    host.settingsSttCloudKey.type = 'password';
    host.settingsSttCloudKey.placeholder = snapshot.sttCloudKeySet ? '已保存，留空表示不修改' : '云端 API Key';
  }
  if (host.settingsSttCloudKeyToggle) host.settingsSttCloudKeyToggle.textContent = '显示';
  if (host.settingsSttCloudKeyNote) {
    host.settingsSttCloudKeyNote.textContent = snapshot.sttCloudKeySet
      ? 'Key 已保存。留空表示不修改。'
      : 'Key 只保存在这台电脑。';
  }
  if (host.settingsMessageSound) host.settingsMessageSound.checked = host.messageSoundEnabled;
  if (host.settingsMessageSoundSelect) host.settingsMessageSoundSelect.value = host.messageSoundId;
  syncMessageSoundSelectEnabled();
  setSettingsStatus('', '');
  await renderSttSettingsPanel();
}

async function openSettingsModal() {
  if (!host.settingsModal) return;
  host.hideAgentPopup();
  host.hideModelPopup();
  switchSettingsTab('gateway');
  await populateSettingsForm();
  host.settingsModal.hidden = false;
  requestAnimationFrame(syncSettingsTestStatusLayout);
}

function clearSttSettingsSession() {
  host.showSettingsSttTestPending(false);
  setSttRecordTestResult('');
  if (host.settingsSttResultEl) host.settingsSttResultEl.value = '';
  if (host.settingsSttTimerEl) host.settingsSttTimerEl.textContent = '00:00';
  setSttSettingsStatus('', '');
}

function closeSettingsModal() {
  if (!host.settingsModal) return;
  stopSendShortcutCapture();
  stopMessageSoundPreview();
  if (host.sttRecording && host.sttRecordingMode === 'test') host.stopSttRecording();
  clearSttSettingsSession();
  host.settingsModal.hidden = true;
  setSettingsStatus('', '');
  if (host.settingsTokenInput) {
    host.settingsTokenInput.type = 'password';
    if (host.settingsTokenToggle) host.settingsTokenToggle.textContent = '显示';
  }
}

async function saveSettingsFromForm() {
  if (!window.qizi?.saveSettings) return;
  setSettingsStatus('正在保存…', 'pending');
  if (host.settingsSaveBtn) host.settingsSaveBtn.disabled = true;
  try {
    const result = await window.qizi.saveSettings({
      wsUrl: host.settingsWsUrlInput?.value || '',
      token: host.settingsTokenInput?.value || '',
      tokenless: host.settingsTokenlessInput?.checked === true,
      launchAtLogin: host.settingsLaunchAtLogin?.checked === true,
      showMainOnLaunch: host.settingsShowMainOnLaunch?.checked !== false,
      conciseMessages: host.settingsConciseMessages?.checked !== false,
      autoHandoffEnabled: host.settingsAutoHandoff?.checked !== false,
      messageSoundEnabled: host.settingsMessageSound?.checked === true,
      messageSoundId: host.settingsMessageSoundSelect?.value || host.MESSAGE_SOUNDS[0].id,
      sendShortcut: host.draftSendShortcut,
      sttProvider: selectedSttProvider(),
      sttCloudUrl: host.settingsSttCloudUrl?.value || '',
      sttCloudModel: host.settingsSttCloudModel?.value || '',
      sttCloudKey: host.settingsSttCloudKey?.value || '',
    });
    if (!result?.ok) {
      const errText = result?.error || '保存失败';
      setSettingsStatus(errText, 'error');
      if (errText.includes('云端识别')) {
        switchSettingsTab('stt');
        setSttSettingsStatus(errText, 'error');
      }
      return;
    }
    applyMessageSoundSettings(result.snapshot);
    applySendShortcut(result.snapshot?.sendShortcut);
    host.conciseMessages = result.snapshot?.conciseMessages !== false;
    host.applyAutoHandoffSettings(result.snapshot);
    host.sttProvider = result.snapshot?.sttProvider === 'cloud' ? 'cloud' : 'local';
    host.sttCloudReady = result.snapshot?.sttCloudKeySet === true
      && Boolean(result.snapshot?.sttCloudUrl)
      && Boolean(result.snapshot?.sttCloudModel);
    host.updateMicButtonState();
    closeSettingsModal();
    host.lastSyncedHistorySignature = '';
    await host.checkConnection();
    if (window.qizi.pokeHistoryWindow) {
      try { await window.qizi.pokeHistoryWindow(); } catch { /* history window may be closed */ }
    }
  } catch (err) {
    setSettingsStatus(err?.message || '保存失败', 'error');
  } finally {
    if (host.settingsSaveBtn) host.settingsSaveBtn.disabled = false;
  }
}

async function testSettingsConnection() {
  if (!window.qizi?.testGatewaySettings) return;
  setSettingsStatus('测试中…', 'pending');
  if (host.settingsTestBtn) host.settingsTestBtn.disabled = true;
  try {
    const tokenless = host.settingsTokenlessInput?.checked === true;
    const result = await window.qizi.testGatewaySettings({
      wsUrl: host.settingsWsUrlInput?.value || '',
      token: tokenless ? '' : (host.settingsTokenInput?.value || ''),
      tokenless,
    });
    if (result?.ok) {
      const full = `连接成功：${result.wsUrl || host.settingsWsUrlInput?.value || ''}`;
      setSettingsStatus(
        formatConnectionStatusMessage('ok', result.wsUrl || host.settingsWsUrlInput?.value || ''),
        'ok',
        full,
      );
    } else {
      const errText = result?.error || 'Gateway地址错误';
      setSettingsStatus(errText, 'error', errText);
    }
  } catch (err) {
    const errText = 'Gateway地址错误';
    setSettingsStatus(errText, 'error', errText);
  } finally {
    if (host.settingsTestBtn) host.settingsTestBtn.disabled = false;
  }
}

if (host.settingsMessageSound) {
  host.settingsMessageSound.addEventListener('change', syncMessageSoundSelectEnabled);
}
if (host.settingsSoundPreviewBtn) {
  host.settingsSoundPreviewBtn.addEventListener('click', () => {
    playMessageSoundPreview();
  });
}

const SETTINGS_SOURCE_LABELS = {
  shell: '当前使用本应用内保存的配置',
  environment: '当前使用环境变量（优先级最高）',
  unset: '尚未配置，请填写管理员提供的 WSS 地址与 Token',
};

if (host.settingsCloseBtn) host.settingsCloseBtn.addEventListener('click', closeSettingsModal);
if (host.settingsCancelBtn) host.settingsCancelBtn.addEventListener('click', closeSettingsModal);
if (host.settingsSaveBtn) host.settingsSaveBtn.addEventListener('click', saveSettingsFromForm);
if (host.settingsTestBtn) host.settingsTestBtn.addEventListener('click', testSettingsConnection);
if (host.settingsTabGatewayBtn) {
  host.settingsTabGatewayBtn.addEventListener('click', () => switchSettingsTab('gateway'));
}
if (host.settingsTabAppBtn) {
  host.settingsTabAppBtn.addEventListener('click', () => switchSettingsTab('app'));
}
if (host.settingsTabSttBtn) {
  host.settingsTabSttBtn.addEventListener('click', () => switchSettingsTab('stt'));
}
if (host.settingsTabOpsBtn) {
  host.settingsTabOpsBtn.addEventListener('click', () => switchSettingsTab('ops'));
}

let opsSelection = { agentId: 'main', channelId: 'mac' };
let opsAgentLabels = new Map();

function opsAgentLabel(agent) {
  if (!agent) return '';
  const label = typeof agent.label === 'string' ? agent.label.trim() : '';
  if (label) return label;
  if (agent.id === 'main') return '启孜';
  return agent.name || agent.id || '';
}

function opsEscape(value) {
  return String(value || '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[ch]));
}

function paintOpsRadios(container, name, options, selected) {
  if (!container) return;
  container.innerHTML = options.map((option) => {
    const disabled = option.selectable === false ? ' disabled' : '';
    const checked = option.id === selected ? ' checked' : '';
    const detail = option.detail ? `<small>${opsEscape(option.detail)}</small>` : '';
    const aside = option.aside ? `<span class="settings-ops-id">${opsEscape(option.aside)}</span>` : '';
    return `<label class="settings-ops-option"><input type="radio" name="${name}" value="${opsEscape(option.id)}"${checked}${disabled}><span><span>${opsEscape(option.label)}</span>${aside}${detail}</span></label>`;
  }).join('');
}

async function loadOpsAgentSettings({ quiet = false } = {}) {
  const status = host.settingsOpsStatusEl;
  if (status && !quiet) status.textContent = '正在读取…';
  try {
    const snapshot = window.qizi?.getSettings ? await window.qizi.getSettings() : {};
    opsSelection = {
      agentId: snapshot?.opsAgentId || 'main',
      channelId: snapshot?.opsChannelId || 'mac',
    };
    const listed = window.qizi?.listAgents ? await window.qizi.listAgents() : { agents: [] };
    const agents = Array.isArray(listed?.agents) ? listed.agents : [];
    if (!agents.some((agent) => agent.id === opsSelection.agentId)) {
      opsSelection.agentId = agents[0]?.id || 'main';
    }
    opsAgentLabels = new Map(agents.map((agent) => [agent.id, opsAgentLabel(agent)]));
    paintOpsRadios(host.settingsOpsAgentsEl, 'settings-ops-agent', agents.map((agent) => ({
      id: agent.id,
      label: opsAgentLabels.get(agent.id) || agent.id,
      aside: agent.id,
      selectable: true,
    })), opsSelection.agentId);
    await paintOpsChannels();
  } catch (err) {
    if (status) status.textContent = err?.message || '没有读到 agent';
  }
}

async function paintOpsChannels() {
  const status = host.settingsOpsStatusEl;
  const catalog = window.qizi?.getPrivateChannel
    ? await window.qizi.getPrivateChannel(opsSelection.agentId)
    : { options: [] };
  if (!catalog?.ok && catalog?.error) {
    if (status) status.textContent = catalog.error;
  }
  const options = Array.isArray(catalog?.options) && catalog.options.length
    ? catalog.options
    : [{ id: 'mac', label: 'Webchat', detail: '只在 QiziShell 里，不发到 App', selectable: true }];
  if (!options.some((option) => option.id === opsSelection.channelId && option.selectable !== false)) {
    opsSelection.channelId = 'mac';
  }
  paintOpsRadios(host.settingsOpsChannelsEl, 'settings-ops-channel', options, opsSelection.channelId);
  const current = options.find((option) => option.id === opsSelection.channelId);
  if (status && catalog?.ok !== false) {
    status.textContent = current
      ? `告警发给 ${opsAgentLabels.get(opsSelection.agentId) || opsSelection.agentId} 的${current.shortLabel || current.label}`
      : '';
  }
}

async function saveOpsSelection() {
  if (!window.qizi?.setOpsRoute) return;
  const status = host.settingsOpsStatusEl;
  if (status) status.textContent = '正在保存…';
  const result = await window.qizi.setOpsRoute({
    agentId: opsSelection.agentId,
    channelId: opsSelection.channelId,
  });
  if (!result?.ok) {
    if (status) status.textContent = result?.error || '没有保存';
    return;
  }
  opsSelection.channelId = result.channelId || opsSelection.channelId;
  if (status) {
    status.textContent = result.mode === 'webchat'
      ? '已保存。告警只出现在 QiziShell 的 Webchat。'
      : `已保存。告警走「${result.label || '所选通道'}」。`;
  }
}

if (window.qizi?.onAgentsUpdated) {
  window.qizi.onAgentsUpdated(() => {
    const panel = document.getElementById('settings-panel-ops');
    if (panel && !panel.hidden) void loadOpsAgentSettings({ quiet: true });
  });
}
if (host.settingsOpsAgentsEl) {
  host.settingsOpsAgentsEl.addEventListener('change', (event) => {
    const id = event.target?.value;
    if (!id) return;
    opsSelection.agentId = id;
    opsSelection.channelId = 'mac';
    void paintOpsChannels().then(() => saveOpsSelection());
  });
}
if (host.settingsOpsChannelsEl) {
  host.settingsOpsChannelsEl.addEventListener('change', (event) => {
    const id = event.target?.value;
    if (!id) return;
    opsSelection.channelId = id;
    void saveOpsSelection();
  });
}
if (host.settingsSendShortcutBtn) {
  host.settingsSendShortcutBtn.addEventListener('click', () => {
    host.sendShortcutCapturing = true;
    paintSendShortcutButton();
  });
}
if (host.settingsSendShortcutResetBtn) {
  host.settingsSendShortcutResetBtn.addEventListener('click', () => {
    host.draftSendShortcut = 'Enter';
    stopSendShortcutCapture();
  });
}
document.addEventListener('keydown', onSendShortcutCaptureKey, true);
window.addEventListener('resize', syncSettingsTestStatusLayout);
if (host.settingsTokenlessInput) {
  host.settingsTokenlessInput.addEventListener('change', () => {
    applyTokenlessSettingsUi(host.settingsTokenlessInput.checked, host.settingsFormSnapshot);
  });
}
if (host.settingsTokenToggle && host.settingsTokenInput) {
  host.settingsTokenToggle.addEventListener('click', () => {
    const show = host.settingsTokenInput.type === 'password';
    host.settingsTokenInput.type = show ? 'text' : 'password';
    host.settingsTokenToggle.textContent = show ? '隐藏' : '显示';
  });
}
if (host.settingsModal) {
  host.settingsModal.addEventListener('click', (e) => {
    e.stopPropagation();
  });
  const settingsPanel = host.settingsModal.querySelector('.settings-panel');
  if (settingsPanel) {
    settingsPanel.addEventListener('click', (e) => {
      e.stopPropagation();
    });
  }
}
if (window.qizi?.onOpenSettings) {
  window.qizi.onOpenSettings(() => {
    openSettingsModal();
  });
}

if (window.qizi?.onAuxModalDim) {
  window.qizi.onAuxModalDim(({ active } = {}) => {
    if (!host.auxModalDimEl) return;
    const on = Boolean(active);
    host.auxModalDimEl.hidden = !on;
    host.auxModalDimEl.setAttribute('aria-hidden', on ? 'false' : 'true');
  });
}

if (window.qizi?.onSttProgress) {
  window.qizi.onSttProgress((payload) => {
    if (host.settingsSttProgressTextEl) {
      host.settingsSttProgressTextEl.textContent = payload?.message || '';
    }
    if (host.settingsSttProgressFillEl && typeof payload?.percent === 'number') {
      host.settingsSttProgressFillEl.style.width = `${Math.max(0, Math.min(100, payload.percent))}%`;
    }
    if (payload?.message) {
      setSttSettingsStatus(payload.message, 'pending');
    }
  });
}

if (host.settingsSttProviderLocal) {
  host.settingsSttProviderLocal.addEventListener('change', () => { void renderSttSettingsPanel(); });
}
if (host.settingsSttProviderCloud) {
  host.settingsSttProviderCloud.addEventListener('change', () => { void renderSttSettingsPanel(); });
}
if (host.settingsSttCloudKeyToggle && host.settingsSttCloudKey) {
  host.settingsSttCloudKeyToggle.addEventListener('click', () => {
    const show = host.settingsSttCloudKey.type === 'password';
    host.settingsSttCloudKey.type = show ? 'text' : 'password';
    host.settingsSttCloudKeyToggle.textContent = show ? '隐藏' : '显示';
  });
}
if (host.settingsSttInstallBtn) {
  host.settingsSttInstallBtn.addEventListener('click', installSttFromSettings);
}
if (host.settingsSttUninstallBtn) {
  host.settingsSttUninstallBtn.addEventListener('click', uninstallSttFromSettings);
}
if (host.settingsSttRecordBtn) {
  host.settingsSttRecordBtn.addEventListener('click', () => {
    if (!host.sttRecording) host.startSttRecording('test');
  });
}
    return {
      normalizeMessageSoundId,
      applyMessageSoundSettings,
      syncMessageSoundSelectEnabled,
      stopMessageSoundPreview,
      playMessageSoundPreview,
      maybePlayNewMessageSound,
      formatConnectionStatusMessage,
      syncSettingsTestStatusLayout,
      applyTokenlessSettingsUi,
      setSettingsStatus,
      setSttSettingsStatus,
      setSttRecordTestResult,
      updateSttUninstallFooterVisibility,
      selectedSttProvider,
      refreshSttUi,
      renderSttSettingsPanel,
      installSttFromSettings,
      uninstallSttFromSettings,
      parseSendShortcut,
      formatSendShortcut,
      applySendShortcut,
      sendShortcutFromEvent,
      isComposerSendShortcut,
      paintSendShortcutButton,
      stopSendShortcutCapture,
      onSendShortcutCaptureKey,
      switchSettingsTab,
      populateSettingsForm,
      openSettingsModal,
      clearSttSettingsSession,
      closeSettingsModal,
      saveSettingsFromForm,
      testSettingsConnection,
    };
  }
  global.SettingsUi = { create: createSettingsUi };
}(window));
