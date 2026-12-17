const MessageTimeApi = window.MessageTime || {};
function resolveMessageOriginalSentTime(msg) {
  if (typeof MessageTimeApi.resolveMessageOriginalSentTime === 'function') {
    return MessageTimeApi.resolveMessageOriginalSentTime(msg);
  }
  return String(msg?.sentTime || msg?.time || '').trim();
}
function formatGatewayEnvelopeTime(input) {
  if (typeof MessageTimeApi.formatGatewayEnvelopeTime === 'function') {
    return MessageTimeApi.formatGatewayEnvelopeTime(input);
  }
  return '';
}

const messagesEl = document.getElementById('messages');
const inputEl = document.getElementById('input');
const statusEl = document.getElementById('status');
const debugPillEl = document.getElementById('debug-pill');
const cmdPopup = document.getElementById('cmd-popup');
const composerPendingEl = document.getElementById('composer-pending');
const composerQuoteEl = document.getElementById('composer-quote');
const composerQuoteTextEl = document.getElementById('composer-quote-text');
const composerQuoteRemoveEl = document.getElementById('composer-quote-remove');
const meetingComposerQuoteEl = document.getElementById('meeting-composer-quote');
const meetingComposerQuoteTextEl = document.getElementById('meeting-composer-quote-text');
const meetingComposerQuoteRemoveEl = document.getElementById('meeting-composer-quote-remove');
const meetingQuoteSavedModal = document.getElementById('meeting-quote-saved-modal');
const meetingQuoteSavedOkBtn = document.getElementById('meeting-quote-saved-ok');
const msgContextMenuEl = document.getElementById('msg-context-menu');
const composerContextMenuEl = document.getElementById('composer-context-menu');
const draftCapsuleEl = document.getElementById('draft-capsule');
const draftCapsuleBtn = document.getElementById('draft-capsule-btn');
const draftCapsuleMenu = document.getElementById('draft-capsule-menu');
const DRAFT_CAPSULE_POS_KEY = 'qizi-shell-draft-capsule-pos';
const DRAFT_PREVIEW_WIDTH = 30;
let copyEditDrafts = [];
let draftCapsuleSignature = '';
const modelBadge = document.getElementById('model-badge');
const modelPickerBtn = document.getElementById('model-picker-btn');
const modelPopup = document.getElementById('model-popup');
const sessionControlsBtn = document.getElementById('session-controls-btn');
const sessionControlsPopup = document.getElementById('session-controls-popup');
const sessionControlsBadge = document.getElementById('session-controls-badge');
const channelPickerBtn = document.getElementById('channel-picker-btn');
const channelPopup = document.getElementById('channel-popup');
const permPickerBtn = document.getElementById('perm-picker-btn');
const permPickerGlyph = document.getElementById('perm-picker-glyph');
const permPopup = document.getElementById('perm-popup');
const attachPickerBtn = document.getElementById('attach-picker-btn');
const attachPopup = document.getElementById('attach-popup');
const titlebarAgentBtn = document.getElementById('titlebar-agent-btn');
const titlebarAgentAvatar = document.getElementById('titlebar-agent-avatar');
const unreadAgentStackEl = document.getElementById('unread-agent-stack');
const composerHistoryBtn = document.getElementById('composer-history-btn');
const agentPopup = document.getElementById('agent-popup');
const contextMeter = document.getElementById('context-meter');
const contextRingBtn = document.getElementById('context-ring-btn');
const contextRingFill = document.getElementById('context-ring-fill');
const contextUsagePopover = document.getElementById('context-usage-popover');
const settingsBtn = document.getElementById('settings-btn');
const appMenuPopup = document.getElementById('app-menu-popup');
const settingsModal = document.getElementById('settings-modal');
const settingsCloseBtn = document.getElementById('settings-close-btn');
const settingsCancelBtn = document.getElementById('settings-cancel-btn');
const settingsSaveBtn = document.getElementById('settings-save-btn');
const settingsWsUrlInput = document.getElementById('settings-ws-url');
const settingsTokenInput = document.getElementById('settings-token');
const settingsTokenToggle = document.getElementById('settings-token-toggle');
const settingsTokenNote = document.getElementById('settings-token-note');
const settingsTokenField = settingsTokenInput?.closest('.settings-field');
const settingsTokenlessInput = document.getElementById('settings-tokenless');
let settingsFormSnapshot = null;
const settingsSourceHint = document.getElementById('settings-source-hint');
const settingsStatusEl = document.getElementById('settings-status');
const settingsTestBtn = document.getElementById('settings-test-btn');
const settingsLaunchAtLogin = document.getElementById('settings-launch-at-login');
const settingsShowMainOnLaunch = document.getElementById('settings-show-main-on-launch');
const settingsConciseMessages = document.getElementById('settings-concise-messages');
const settingsAutoHandoff = document.getElementById('settings-auto-handoff');
const composerHandoffBarEl = document.getElementById('composer-handoff-bar');
const composerHandoffTextEl = document.getElementById('composer-handoff-text');
const handoffNowBtn = document.getElementById('handoff-now-btn');
const handoffCancelBtn = document.getElementById('handoff-cancel-btn');
const settingsMessageSound = document.getElementById('settings-message-sound');
const settingsMessageSoundSelect = document.getElementById('settings-message-sound-id');
const settingsSoundPreviewBtn = document.getElementById('settings-sound-preview');
const settingsSendShortcutBtn = document.getElementById('settings-send-shortcut');
const settingsSendShortcutResetBtn = document.getElementById('settings-send-shortcut-reset');
const settingsSendShortcutNote = document.getElementById('settings-send-shortcut-note');
const MESSAGE_SOUNDS = [
  { id: '日历铃声.mp3', file: 'assets/sounds/日历铃声.mp3' },
  { id: '明亮音调.mp3', file: 'assets/sounds/明亮音调.mp3' },
  { id: '水滴音.mp3', file: 'assets/sounds/水滴音.mp3' },
];
let messageSoundEnabled = false;
let messageSoundId = MESSAGE_SOUNDS[0].id;
let conciseMessages = true;
let autoHandoffEnabled = true;
let autoHandoffThreshold = 85;
let sendShortcut = 'Enter';
let draftSendShortcut = 'Enter';
let sendShortcutCapturing = false;
const SEND_SHORTCUT_NOTE = '默认：回车=发送；改变后，回车=换行';
const soundedRunIds = new Map();
const soundedTextKeys = new Map();
const forwardModal = document.getElementById('forward-modal');
const forwardAgentsListEl = document.getElementById('forward-agents-list');
const forwardPreviewMetaEl = document.getElementById('forward-preview-meta');
const forwardPreviewScrollEl = document.getElementById('forward-preview-scroll');
const forwardPreviewTextEl = document.getElementById('forward-preview-text');
const forwardPreviewEllipsisEl = document.getElementById('forward-preview-ellipsis');
const forwardInputEl = document.getElementById('forward-input');
const forwardCancelBtn = document.getElementById('forward-cancel-btn');
const forwardSendBtn = document.getElementById('forward-send-btn');
const composerSendBtn = document.getElementById('composer-send-btn');
const composerBodyEl = document.getElementById('composer-body');
const composerMultiselectEl = document.getElementById('composer-multiselect');
const multiselectHintEl = document.getElementById('multiselect-hint');
const multiselectCancelBtn = document.getElementById('multiselect-cancel-btn');
const multiselectExportBtn = document.getElementById('multiselect-export-btn');
const multiselectSendBtn = document.getElementById('multiselect-send-btn');
const meetingToolbarActionsEl = document.getElementById('meeting-toolbar-actions');
const meetingToolbarMultiselectEl = document.getElementById('meeting-toolbar-multiselect');
const meetingMultiselectHintEl = document.getElementById('meeting-multiselect-hint');
const meetingMultiselectCancelBtn = document.getElementById('meeting-multiselect-cancel-btn');
const meetingMultiselectExportBtn = document.getElementById('meeting-multiselect-export-btn');
const meetingMultiselectSendBtn = document.getElementById('meeting-multiselect-send-btn');
const micBtn = document.getElementById('mic-btn');
const settingsSttHintEl = document.getElementById('settings-stt-hint');
const settingsSttUnsupportedEl = document.getElementById('settings-stt-unsupported');
const settingsSttInstallPanelEl = document.getElementById('settings-stt-install-panel');
const settingsSttReadyPanelEl = document.getElementById('settings-stt-ready-panel');
const settingsSttComponentsEl = document.getElementById('settings-stt-components');
const settingsSttTotalEl = document.getElementById('settings-stt-total');
const settingsSttInstallBtn = document.getElementById('settings-stt-install-btn');
const settingsSttProgressEl = document.getElementById('settings-stt-progress');
const settingsSttProgressFillEl = document.getElementById('settings-stt-progress-fill');
const settingsSttProgressTextEl = document.getElementById('settings-stt-progress-text');
const settingsSttStatusEl = document.getElementById('settings-stt-status');
const settingsSttRecordBtn = document.getElementById('settings-stt-record-btn');
const settingsSttRecordResultEl = document.getElementById('settings-stt-record-result');
const settingsSttTimerEl = document.getElementById('settings-stt-timer');
const settingsSttResultEl = document.getElementById('settings-stt-result');
const settingsSttUninstallBtn = document.getElementById('settings-stt-uninstall-btn');
const settingsSttUninstallBarEl = document.getElementById('settings-stt-uninstall-bar');
const settingsSttProviderLocal = document.getElementById('settings-stt-provider-local');
const settingsSttProviderCloud = document.getElementById('settings-stt-provider-cloud');
const settingsSttCloudEl = document.getElementById('settings-stt-cloud');
const settingsSttCloudUrl = document.getElementById('settings-stt-cloud-url');
const settingsSttCloudModel = document.getElementById('settings-stt-cloud-model');
const settingsSttCloudKey = document.getElementById('settings-stt-cloud-key');
const settingsSttCloudKeyToggle = document.getElementById('settings-stt-cloud-key-toggle');
const settingsSttCloudKeyNote = document.getElementById('settings-stt-cloud-key-note');
const settingsSttReadyMsgEl = document.getElementById('settings-stt-ready-msg');
const settingsTabGatewayBtn = document.getElementById('settings-tab-gateway');
const settingsTabAppBtn = document.getElementById('settings-tab-app');
const settingsTabSttBtn = document.getElementById('settings-tab-stt');
const settingsTabOpsBtn = document.getElementById('settings-tab-ops');
const settingsPanelGatewayEl = document.getElementById('settings-panel-gateway');
const settingsPanelAppEl = document.getElementById('settings-panel-app');
const settingsPanelSttEl = document.getElementById('settings-panel-stt');
const settingsPanelOpsEl = document.getElementById('settings-panel-ops');
const settingsOpsAgentsEl = document.getElementById('settings-ops-agents');
const settingsOpsChannelsEl = document.getElementById('settings-ops-channels');
const settingsOpsStatusEl = document.getElementById('settings-ops-status');
const sttRecordingOverlay = document.getElementById('stt-recording-overlay');
const sttRecordingWaveCanvas = document.getElementById('stt-recording-wave');
const sttRecordingWaveWrap = sttRecordingWaveCanvas?.closest('.stt-recording-wave-wrap');
const sttRecordingStopBtn = document.getElementById('stt-recording-stop-btn');
const sttRecordingCancelBtn = document.getElementById('stt-recording-cancel-btn');
const composerSttBarEl = document.getElementById('composer-stt-bar');
const composerSttWaveCanvas = document.getElementById('composer-stt-wave');
const composerSttTimerEl = document.getElementById('composer-stt-timer');
const composerSttCancelBtn = document.getElementById('composer-stt-cancel');
const composerSttStopBtn = document.getElementById('composer-stt-stop');
const composerInputWrapEl = document.getElementById('composer-input-wrap');
const auxModalDimEl = document.getElementById('aux-modal-dim');
const btwSideDockEl = document.getElementById('btw-side-dock');
const btwSideQuestionEl = document.getElementById('btw-side-question');
const btwSideAnswerEl = document.getElementById('btw-side-answer');
const btwSideCloseBtn = document.getElementById('btw-side-close');
const queueSideDockEl = document.getElementById('queue-side-dock');
const queueSideMessageEl = document.getElementById('queue-side-message');
const queueSideCloseBtn = document.getElementById('queue-side-close');

let activeSettingsTab = 'gateway';

let sttReady = false;
let sttProvider = 'local';
let sttCloudReady = false;
let sttRecording = false;
let sttRecordingMode = null;
let sttMediaRecorder = null;
let sttMediaStream = null;
let sttAudioChunks = [];
let sttRecordTimer = null;
let sttRecordStartedAt = 0;
let sttRecordMaxSec = 30;
let sttRecordingDiscard = false;
let sttAudioContext = null;
let sttAnalyser = null;
let sttWaveformRaf = null;
const STT_WAVEFORM_POINTS = 80;
const STT_WAVEFORM_DRAW_MS = 55;
const STT_WAVEFORM_AMP = 0.76;
const STT_WAVEFORM_PEAK_FLOOR = 0.05;
const STT_WAVEFORM_PEAK_DECAY = 0.9;
const STT_WAVEFORM_SILENCE_RMS = 0.028;
const COMPOSER_INPUT_PLACEHOLDER = '输入消息，输入 / 看可用命令…';
const STT_RECOGNIZING_HINT = '正在识别，请稍候……';
const SETTINGS_STT_RESULT_PLACEHOLDER = '识别结果将显示在这里…';
let sttComposerPendingActive = false;

let btwPendingRunId = null;
let btwDismissKeyHandler = null;
let btwAuxDimActive = false;
let btwUserDismissed = false;

const INPUT_HISTORY_MAX = 100;
const inputHistory = [];
let inputHistoryIndex = -1;
let inputHistoryDraft = '';
let inputHistorySuppressInput = false;

let cmdPopupActiveIndex = -1;

let pendingModelUpdate = false;
let currentModelQualified = null;
let modelCatalogCache = null;
let modelCatalogAgentId = null;
let modelCatalogExpiresAt = 0;
const MODEL_CATALOG_TTL_MS = 60_000;

const SLASH_COMMANDS = [
  { cmd: '/stop', desc: '停止当前回复' },
  { cmd: '/new', desc: '开始新会话' },
  { cmd: '/reset', desc: '重置当前会话' },
  { cmd: '/status', desc: '查看会话状态' },
  { cmd: '/btw', desc: '追问当前会话' },
  { cmd: '/model', desc: '切换模型' },
  { cmd: '/sessions', desc: '查看会话列表' },
  { cmd: '/steer', desc: '转向指定会话' },
  { cmd: '/redirect', desc: '重定向到指定会话' },
  { cmd: '/debug', desc: '设置调试日志档位' },
  { cmd: '/help', desc: '查看帮助' },
];

function getDebugMode() {
  const mode = String(localStorage.getItem('qizi:debug') || '').trim().toLowerCase();
  if (mode === 'stream' || mode === 'session' || mode === 'all') return mode;
  if (localStorage.getItem('qizi:debug-stream') === '1') return 'stream';
  return '';
}

function normalizeDebugMode(input) {
  const mode = String(input || '').trim().toLowerCase();
  if (mode === 'stream' || mode === 'session' || mode === 'all') return mode;
  return '';
}

let debugMode = normalizeDebugMode(getDebugMode());
function applyLocalDebugMode(mode) {
  debugMode = normalizeDebugMode(mode);
  if (debugMode) {
    localStorage.setItem('qizi:debug', debugMode);
    if (debugMode === 'stream') localStorage.setItem('qizi:debug-stream', '1');
    else localStorage.removeItem('qizi:debug-stream');
  } else {
    localStorage.removeItem('qizi:debug');
    localStorage.removeItem('qizi:debug-stream');
  }
  if (debugPillEl) {
    if (debugMode) {
      debugPillEl.hidden = false;
      debugPillEl.textContent = `debug: ${debugMode}`;
    } else {
      debugPillEl.hidden = true;
      debugPillEl.textContent = 'debug: off';
    }
  }
}

function debugEvent(channel, event, payload) {
  const enabled = debugMode === 'all' || debugMode === channel;
  if (!enabled) return;
  try {
    console.debug(`[qizi:${channel}] ${event}`, payload || {});
  } catch {
    // ignore debug log failures
  }
}

let messages = [];
let nextMessageId = 1;

function allocMessageId() {
  nextMessageId += 1;
  return `m-${nextMessageId}`;
}

function isToolTimelineMessage(msg) {
  return window.ChatTimeline?.isToolMsg?.(msg) || msg?.kind === 'tool';
}

function resetChatTimeline() {
  chatTimeline?.reset?.();
  stopRunActivity();
}

/** @type {ReturnType<typeof window.ChatTimeline.create> | null} */
let chatTimeline = null;

function purgeStreamingAssistantForRun(runId) {
  if (runId == null) return;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.who !== 'them' || isToolTimelineMessage(m) || !m.streaming) continue;
    if (!runIdsMatch(m.runId, runId)) continue;
    messages.splice(i, 1);
  }
}

function ensureChatTimeline() {
  if (chatTimeline) return chatTimeline;
  chatTimeline = window.ChatTimeline.create({
    getMessages: () => messages,
    getScope: () => ({ sessionKey: currentSessionKey, chatEpoch: chatScopeEpoch }),
    allocId: allocMessageId,
    now,
    formatEnvelopeTime: formatGatewayEnvelopeTime,
    isPlaceholderText: isStreamingPlaceholderText,
    onArchive: (msg) => appendCompletedMessageToArchive(currentSessionKey, msg),
    onRender: () => render(),
    onRenderStream: (runId) => scheduleStreamingUpdate(runId),
    getActiveRunId: () => activeRunId,
    onTools: (entries) => noteRunActivityTools(entries),
    onRunDone: ({ runId, error, aborted }) => {
      if (streamRenderTimer) {
        clearTimeout(streamRenderTimer);
        streamRenderTimer = null;
      }
      if (streamPaintRaf != null) {
        cancelAnimationFrame(streamPaintRaf);
        streamPaintRaf = null;
      }
      if (streamPaintTimer) {
        clearTimeout(streamPaintTimer);
        streamPaintTimer = null;
      }
      if (userAborted && !error && !aborted) return;
      purgeStreamingAssistantForRun(runId);
      syncMemoryToArchive();
      lastOwnedRunFinishedAt = Date.now();
      if (pendingModelUpdate && !error) {
        pendingModelUpdate = false;
        const lastThem = [...messages].reverse().find((m) => m.who === 'them' && !isToolTimelineMessage(m));
        if (lastThem?.text) updateModelBadge(lastThem.text);
      }
      // 正文回合结束了，命令还在跑。这时收掉的话发送键会亮，Working 条也没了。
      if (toolsRunning()) {
        activeRunId = null;
        stopStreamHistoryPoll();
        externalSessionRunId = null;
        setStatus('工具运行中…', 'pending');
        updateComposerSendBtn();
        return;
      }
      setBusy(false);
      activeRunId = null;
      stopStreamHistoryPoll();
      externalSessionRunId = null;
      refreshSessionInfo();
      setStatus('已连接', 'ok');
      if (!userAborted && pendingOutbound) {
        setTimeout(processQueue, QUEUE_INTER_MS);
      }
      debugEvent('stream', 'timeline_run_done', { runId, error: error || null });
      setTimeout(() => {
        if (!busy && !isLocalOwnedActiveRun()) {
          void syncHistoryFromGateway();
        }
      }, 400);
    },
    onToolRunning: () => setStatus('工具运行中…', 'pending'),
    shouldDropAbortedText: (runId, text) => abortedAssistantShouldDrop(runId, text),
  });
  return chatTimeline;
}

function applyGatewayToolEvent(payload) {
  if (!payload || payload.stream !== 'tool') return;
  const sessionKey = typeof payload.sessionKey === 'string' ? payload.sessionKey.trim() : '';
  if (sessionKey && sessionKey !== currentSessionKey) return;
  if (window.MeetingView?.isVisible?.()) return;
  if (!busy && !toolHold && !toolsRunning()) {
    ensureChatTimeline().clearTools?.();
  }
  ensureChatTimeline().enqueueTool({ payload, runId: activeRunId });
}

let busy = false;
let connected = false;
// 待发送的图片（dataUrl 列表）
let pendingImages = [];
// 待发送的通用文件 { dataUrl, name, mimeType, size }
let pendingFiles = [];
// 当前正在跑的那条 assistant 消息的 runId（用来在并发流式时精确锁定）
let currentRunId = 0;
// 主进程推过来的 runId（用于校验事件归属，避免旧 stream 的 delta 污染新 stream）
let activeRunId = null;
/** Agent 忙时待发送的一条消息（不进主列表，避免 Gateway sync 抹掉） */
let pendingOutbound = null;
// 队列里两条 stream 之间的间隔（避免把后端冲垮）
const QUEUE_INTER_MS = 100;
// 支持的图片 mime 类型（HEIC 会在发送时自动转为 JPEG）
const ALLOWED_IMAGE_MIMES = [
  'image/png', 'image/jpeg', 'image/jpg', 'image/gif', 'image/webp',
  'image/heic', 'image/heif',
];
const IMAGE_FILE_EXTENSIONS = /\.(png|jpe?g|gif|webp|heic|heif)$/i;
// 单次最多接收图片/文件数量
const MAX_PENDING_IMAGES = 10;
const MAX_PENDING_FILES = 10;
const MAX_PENDING_ATTACHMENTS = 10;
// 用户主动 abort 标志：true 时 processQueue 不启动（清队列后重置）
let userAborted = false;
/** @type {{ who: 'me'|'them', authorLabel: string, text: string, time?: string } | null} */
let pendingQuote = null;
/** @type {{ who: 'me'|'them', authorLabel: string, text: string, time?: string, sentAtMs?: number, sentTime?: string } | null} */
let meetingOwnerQuote = null;
let contextMenuTargetIndex = -1;
let composerContextMenuTarget = null;
let contextMenuSource = 'chat';
let forwardTargetMessage = null;
let forwardSelectedAgentIds = new Set();
let forwardBatchMode = false;
let forwardSubmitInFlight = false;
let multiSelectMode = false;
let multiSelectedIndices = new Set();
const LOCAL_USER_LABEL = '用户';
const BATCH_FORWARD_SOFT_WARN_BYTES = 256 * 1024;
const BATCH_FORWARD_HARD_MAX_BYTES = 2 * 1024 * 1024;

const STORAGE_PREFIX = 'qizi-shell-messages:';
const LEGACY_STORAGE_KEY = 'qizi-shell-messages';
const DEFAULT_SESSION_KEY = 'agent:main:main';
/** 打开某个 Agent 时实际进入的会话后缀。cron / telegram / a2a 不在这个对话里。 */
let shellMainKey = 'main';
/** @type {Map<string, string>} */
const shellSessionKeyByAgent = new Map();
const STREAM_RENDER_MIN_MS = 48;
const ENABLE_LOCAL_MESSAGE_SAVE = true;
const historyArchiveClient = window.HistoryArchive.create({
  enabled: () => ENABLE_LOCAL_MESSAGE_SAVE,
  mergeArchiveRecords: (...args) => mergeArchiveRecords(...args),
  finalizeHistoryMessages: (...args) => finalizeHistoryMessages(...args),
  isKnownInHistory: (...args) => isKnownInHistory(...args),
  messagesStorageKey: (...args) => messagesStorageKey(...args),
  defaultSessionKey: () => DEFAULT_SESSION_KEY,
  legacyStorageKey: () => LEGACY_STORAGE_KEY,
  storagePrefix: () => STORAGE_PREFIX,
  normalizeUserMessageRecord: (...args) => normalizeUserMessageRecord(...args),
  backfillMessageSentAtMs: (...args) => backfillMessageSentAtMs(...args),
  isStreamingPlaceholderText: (...args) => isStreamingPlaceholderText(...args),
  getSessionKey: () => currentSessionKey,
  getMessages: () => messages,
});
const {
  ensureMessageArchiveLoaded,
  readRawStoredMessagesForSession,
  writeMessageArchive,
  appendCompletedMessagesToArchive,
  appendCompletedMessageToArchive,
  flushMessageArchive,
  exportHistoryArchiveForSession,
  hydrateMessageArchives,
  rememberReconciledHistory,
} = historyArchiveClient;
const LIVE_SESSION_SNAPSHOT_MAX = 8;
/** 与 webchat 一致：主界面以 Gateway chat.history 为准 */
const ENABLE_GATEWAY_HISTORY_SYNC = true;
const PASSIVE_SESSION_REFRESH_MS = 350;
const FORWARD_HISTORY_RETRY_MS = 400;
const FORWARD_HISTORY_MAX_RETRIES = 5;

let currentSessionKey = DEFAULT_SESSION_KEY;

let settingsUi = null;
let forwardUi = null;
let attachmentsUi = null;
const stage25 = new Proxy({}, {
  get(_target, prop) {
    if (settingsUi && typeof settingsUi[prop] === 'function') return settingsUi[prop];
    if (forwardUi && typeof forwardUi[prop] === 'function') return forwardUi[prop];
    if (attachmentsUi && typeof attachmentsUi[prop] === 'function') return attachmentsUi[prop];
    return undefined;
  },
});
function normalizeMessageSoundId(...args) { return stage25.normalizeMessageSoundId(...args); }
function applyMessageSoundSettings(...args) { return stage25.applyMessageSoundSettings(...args); }
function syncMessageSoundSelectEnabled(...args) { return stage25.syncMessageSoundSelectEnabled(...args); }
function stopMessageSoundPreview(...args) { return stage25.stopMessageSoundPreview(...args); }
function playMessageSoundPreview(...args) { return stage25.playMessageSoundPreview(...args); }
function maybePlayNewMessageSound(...args) { return stage25.maybePlayNewMessageSound(...args); }
function formatConnectionStatusMessage(...args) { return stage25.formatConnectionStatusMessage(...args); }
function syncSettingsTestStatusLayout(...args) { return stage25.syncSettingsTestStatusLayout(...args); }
function applyTokenlessSettingsUi(...args) { return stage25.applyTokenlessSettingsUi(...args); }
function setSettingsStatus(...args) { return stage25.setSettingsStatus(...args); }
function setSttSettingsStatus(...args) { return stage25.setSttSettingsStatus(...args); }
function setSttRecordTestResult(...args) { return stage25.setSttRecordTestResult(...args); }
function updateSttUninstallFooterVisibility(...args) { return stage25.updateSttUninstallFooterVisibility(...args); }
function selectedSttProvider(...args) { return stage25.selectedSttProvider(...args); }
function refreshSttUi(...args) { return stage25.refreshSttUi(...args); }
function renderSttSettingsPanel(...args) { return stage25.renderSttSettingsPanel(...args); }
function installSttFromSettings(...args) { return stage25.installSttFromSettings(...args); }
function uninstallSttFromSettings(...args) { return stage25.uninstallSttFromSettings(...args); }
function parseSendShortcut(...args) { return stage25.parseSendShortcut(...args); }
function formatSendShortcut(...args) { return stage25.formatSendShortcut(...args); }
function applySendShortcut(...args) { return stage25.applySendShortcut(...args); }
function sendShortcutFromEvent(...args) { return stage25.sendShortcutFromEvent(...args); }
function isComposerSendShortcut(...args) { return stage25.isComposerSendShortcut(...args); }
function paintSendShortcutButton(...args) { return stage25.paintSendShortcutButton(...args); }
function stopSendShortcutCapture(...args) { return stage25.stopSendShortcutCapture(...args); }
function onSendShortcutCaptureKey(...args) { return stage25.onSendShortcutCaptureKey(...args); }
function switchSettingsTab(...args) { return stage25.switchSettingsTab(...args); }
function populateSettingsForm(...args) { return stage25.populateSettingsForm(...args); }
function openSettingsModal(...args) { return stage25.openSettingsModal(...args); }
function clearSttSettingsSession(...args) { return stage25.clearSttSettingsSession(...args); }
function closeSettingsModal(...args) { return stage25.closeSettingsModal(...args); }
function saveSettingsFromForm(...args) { return stage25.saveSettingsFromForm(...args); }
function testSettingsConnection(...args) { return stage25.testSettingsConnection(...args); }
function getForwardSourceText(...args) { return stage25.getForwardSourceText(...args); }
function buildForwardSnapshot(...args) { return stage25.buildForwardSnapshot(...args); }
function utf8ByteLength(...args) { return stage25.utf8ByteLength(...args); }
function getMessageSelectableText(...args) { return stage25.getMessageSelectableText(...args); }
function buildMessageCopyText(...args) { return stage25.buildMessageCopyText(...args); }
function copyTextToClipboard(...args) { return stage25.copyTextToClipboard(...args); }
function copyMessageAtIndex(...args) { return stage25.copyMessageAtIndex(...args); }
function isMessageSelectable(...args) { return stage25.isMessageSelectable(...args); }
function buildMergedForwardSnapshot(...args) { return stage25.buildMergedForwardSnapshot(...args); }
function buildExportEntryForMessage(...args) { return stage25.buildExportEntryForMessage(...args); }
function buildExportEntries(...args) { return stage25.buildExportEntries(...args); }
function countMultiSelectSelection(...args) { return stage25.countMultiSelectSelection(...args); }
function hasMultiSelectSelection(...args) { return stage25.hasMultiSelectSelection(...args); }
function shouldUseMeetingMultiSelectBar(...args) { return stage25.shouldUseMeetingMultiSelectBar(...args); }
function setMultiSelectActionEnabled(...args) { return stage25.setMultiSelectActionEnabled(...args); }
function exportMessagesToWord(...args) { return stage25.exportMessagesToWord(...args); }
function exportMessageAtIndex(...args) { return stage25.exportMessageAtIndex(...args); }
function updateMultiSelectBar(...args) { return stage25.updateMultiSelectBar(...args); }
function setMultiSelectMode(...args) { return stage25.setMultiSelectMode(...args); }
function messageIndexFromRow(...args) { return stage25.messageIndexFromRow(...args); }
function updateMultiSelectRowUI(...args) { return stage25.updateMultiSelectRowUI(...args); }
function toggleMultiSelectIndex(...args) { return stage25.toggleMultiSelectIndex(...args); }
function enterMultiSelectMode(...args) { return stage25.enterMultiSelectMode(...args); }
function exitMultiSelectMode(...args) { return stage25.exitMultiSelectMode(...args); }
function renderMessageSelectCheckHtml(...args) { return stage25.renderMessageSelectCheckHtml(...args); }
function formatForwardForAgent(...args) { return stage25.formatForwardForAgent(...args); }
function updateForwardPreviewEllipsis(...args) { return stage25.updateForwardPreviewEllipsis(...args); }
function scheduleForwardPreviewEllipsisCheck(...args) { return stage25.scheduleForwardPreviewEllipsisCheck(...args); }
function updateForwardSendButton(...args) { return stage25.updateForwardSendButton(...args); }
function renderForwardAgentList(...args) { return stage25.renderForwardAgentList(...args); }
function closeForwardModal(...args) { return stage25.closeForwardModal(...args); }
function openForwardModalWithSnapshot(...args) { return stage25.openForwardModalWithSnapshot(...args); }
function openForwardModal(...args) { return stage25.openForwardModal(...args); }
function openForwardModalForSelection(...args) { return stage25.openForwardModalForSelection(...args); }
function exportSelectedMessages(...args) { return stage25.exportSelectedMessages(...args); }
function submitForward(...args) { return stage25.submitForward(...args); }
function messageContextMenuJitterWindow(...args) { return stage25.messageContextMenuJitterWindow(...args); }
function noteMessageContextMenuOpened(...args) { return stage25.noteMessageContextMenuOpened(...args); }
function hideMessageContextMenuOnScroll(...args) { return stage25.hideMessageContextMenuOnScroll(...args); }
function hideMessageContextMenu(...args) { return stage25.hideMessageContextMenu(...args); }
function hideComposerContextMenu(...args) { return stage25.hideComposerContextMenu(...args); }
function showComposerContextMenu(...args) { return stage25.showComposerContextMenu(...args); }
function pasteIntoTextarea(...args) { return stage25.pasteIntoTextarea(...args); }
function handleComposerContextAction(...args) { return stage25.handleComposerContextAction(...args); }
function bindComposerInputContextMenu(...args) { return stage25.bindComposerInputContextMenu(...args); }
function showMessageContextMenu(...args) { return stage25.showMessageContextMenu(...args); }
function onContextMenuSurfaceClick(...args) { return stage25.onContextMenuSurfaceClick(...args); }
function readFileAsDataUrl(...args) { return stage25.readFileAsDataUrl(...args); }
function pendingAttachmentCount(...args) { return stage25.pendingAttachmentCount(...args); }
function formatFileSize(...args) { return stage25.formatFileSize(...args); }
function addPendingImageDataUrl(...args) { return stage25.addPendingImageDataUrl(...args); }
function addPendingFileEntry(...args) { return stage25.addPendingFileEntry(...args); }
function isImageDropFile(...args) { return stage25.isImageDropFile(...args); }
function filesFromDataTransfer(...args) { return stage25.filesFromDataTransfer(...args); }
function addDroppedFile(...args) { return stage25.addDroppedFile(...args); }
function addPendingImage(...args) { return stage25.addPendingImage(...args); }
function renderPendingAttachments(...args) { return stage25.renderPendingAttachments(...args); }
function normalizeImageForUi(...args) { return stage25.normalizeImageForUi(...args); }
function normalizeImageListForUi(...args) { return stage25.normalizeImageListForUi(...args); }
function isFileDrag(...args) { return stage25.isFileDrag(...args); }
function ingestDroppedFiles(...args) { return stage25.ingestDroppedFiles(...args); }
function bindFileDrop(...args) { return stage25.bindFileDrop(...args); }
function sttInputReady(...args) { return stage25.sttInputReady(...args); }
function updateMicButtonState(...args) { return stage25.updateMicButtonState(...args); }
function blobToBase64(...args) { return stage25.blobToBase64(...args); }
function pickAudioMimeType(...args) { return stage25.pickAudioMimeType(...args); }
function formatRecordTimer(...args) { return stage25.formatRecordTimer(...args); }
function formatComposerRecordTimer(...args) { return stage25.formatComposerRecordTimer(...args); }
function clearSttRecordTimer(...args) { return stage25.clearSttRecordTimer(...args); }
function stopSttWaveform(...args) { return stage25.stopSttWaveform(...args); }
function getSttWaveformSize(...args) { return stage25.getSttWaveformSize(...args); }
function startSttWaveform(...args) { return stage25.startSttWaveform(...args); }
function showSttRecordingOverlay(...args) { return stage25.showSttRecordingOverlay(...args); }
function hideSttRecordingOverlay(...args) { return stage25.hideSttRecordingOverlay(...args); }
function updateSttRecordTimerDisplay(...args) { return stage25.updateSttRecordTimerDisplay(...args); }
function stopSttMedia(...args) { return stage25.stopSttMedia(...args); }
function captureComposerSttInsertRange(...args) { return stage25.captureComposerSttInsertRange(...args); }
function startSttRecording(...args) { return stage25.startSttRecording(...args); }
function stopSttRecording(...args) { return stage25.stopSttRecording(...args); }
function cancelSttRecording(...args) { return stage25.cancelSttRecording(...args); }
function showComposerSttPending(...args) { return stage25.showComposerSttPending(...args); }
function showSettingsSttTestPending(...args) { return stage25.showSettingsSttTestPending(...args); }
function finalizeSttRecording(...args) { return stage25.finalizeSttRecording(...args); }
function insertTextAtInputCursor(...args) { return stage25.insertTextAtInputCursor(...args); }
function claimAttachItemActivate(...args) { return stage25.claimAttachItemActivate(...args); }

const stage25Host = {
  get MessageTimeApi() { return MessageTimeApi; },
  resolveMessageOriginalSentTime,
  formatGatewayEnvelopeTime,
  get messagesEl() { return messagesEl; },
  get inputEl() { return inputEl; },
  get statusEl() { return statusEl; },
  get debugPillEl() { return debugPillEl; },
  get cmdPopup() { return cmdPopup; },
  get composerPendingEl() { return composerPendingEl; },
  get composerQuoteEl() { return composerQuoteEl; },
  get composerQuoteTextEl() { return composerQuoteTextEl; },
  get composerQuoteRemoveEl() { return composerQuoteRemoveEl; },
  get meetingComposerQuoteEl() { return meetingComposerQuoteEl; },
  get meetingComposerQuoteTextEl() { return meetingComposerQuoteTextEl; },
  get meetingComposerQuoteRemoveEl() { return meetingComposerQuoteRemoveEl; },
  get meetingQuoteSavedModal() { return meetingQuoteSavedModal; },
  get meetingQuoteSavedOkBtn() { return meetingQuoteSavedOkBtn; },
  get msgContextMenuEl() { return msgContextMenuEl; },
  get composerContextMenuEl() { return composerContextMenuEl; },
  get draftCapsuleEl() { return draftCapsuleEl; },
  get draftCapsuleBtn() { return draftCapsuleBtn; },
  get draftCapsuleMenu() { return draftCapsuleMenu; },
  get DRAFT_CAPSULE_POS_KEY() { return DRAFT_CAPSULE_POS_KEY; },
  get DRAFT_PREVIEW_WIDTH() { return DRAFT_PREVIEW_WIDTH; },
  get copyEditDrafts() { return copyEditDrafts; },
  set copyEditDrafts(value) { copyEditDrafts = value; },
  get draftCapsuleSignature() { return draftCapsuleSignature; },
  set draftCapsuleSignature(value) { draftCapsuleSignature = value; },
  get modelBadge() { return modelBadge; },
  get modelPickerBtn() { return modelPickerBtn; },
  get modelPopup() { return modelPopup; },
  get sessionControlsBtn() { return sessionControlsBtn; },
  get sessionControlsPopup() { return sessionControlsPopup; },
  get sessionControlsBadge() { return sessionControlsBadge; },
  get channelPickerBtn() { return channelPickerBtn; },
  get channelPopup() { return channelPopup; },
  get permPickerBtn() { return permPickerBtn; },
  get permPickerGlyph() { return permPickerGlyph; },
  get permPopup() { return permPopup; },
  get attachPickerBtn() { return attachPickerBtn; },
  get attachPopup() { return attachPopup; },
  get titlebarAgentBtn() { return titlebarAgentBtn; },
  get titlebarAgentAvatar() { return titlebarAgentAvatar; },
  get unreadAgentStackEl() { return unreadAgentStackEl; },
  get composerHistoryBtn() { return composerHistoryBtn; },
  get agentPopup() { return agentPopup; },
  get contextMeter() { return contextMeter; },
  get contextRingBtn() { return contextRingBtn; },
  get contextRingFill() { return contextRingFill; },
  get contextUsagePopover() { return contextUsagePopover; },
  get settingsBtn() { return settingsBtn; },
  get appMenuPopup() { return appMenuPopup; },
  get settingsModal() { return settingsModal; },
  get settingsCloseBtn() { return settingsCloseBtn; },
  get settingsCancelBtn() { return settingsCancelBtn; },
  get settingsSaveBtn() { return settingsSaveBtn; },
  get settingsWsUrlInput() { return settingsWsUrlInput; },
  get settingsTokenInput() { return settingsTokenInput; },
  get settingsTokenToggle() { return settingsTokenToggle; },
  get settingsTokenNote() { return settingsTokenNote; },
  get settingsTokenField() { return settingsTokenField; },
  get settingsTokenlessInput() { return settingsTokenlessInput; },
  get settingsFormSnapshot() { return settingsFormSnapshot; },
  set settingsFormSnapshot(value) { settingsFormSnapshot = value; },
  get settingsSourceHint() { return settingsSourceHint; },
  get settingsStatusEl() { return settingsStatusEl; },
  get settingsTestBtn() { return settingsTestBtn; },
  get settingsLaunchAtLogin() { return settingsLaunchAtLogin; },
  get settingsShowMainOnLaunch() { return settingsShowMainOnLaunch; },
  get settingsConciseMessages() { return settingsConciseMessages; },
  get settingsAutoHandoff() { return settingsAutoHandoff; },
  get composerHandoffBarEl() { return composerHandoffBarEl; },
  get composerHandoffTextEl() { return composerHandoffTextEl; },
  get handoffNowBtn() { return handoffNowBtn; },
  get handoffCancelBtn() { return handoffCancelBtn; },
  get settingsMessageSound() { return settingsMessageSound; },
  get settingsMessageSoundSelect() { return settingsMessageSoundSelect; },
  get settingsSoundPreviewBtn() { return settingsSoundPreviewBtn; },
  get settingsSendShortcutBtn() { return settingsSendShortcutBtn; },
  get settingsSendShortcutResetBtn() { return settingsSendShortcutResetBtn; },
  get settingsSendShortcutNote() { return settingsSendShortcutNote; },
  get MESSAGE_SOUNDS() { return MESSAGE_SOUNDS; },
  get messageSoundEnabled() { return messageSoundEnabled; },
  set messageSoundEnabled(value) { messageSoundEnabled = value; },
  get messageSoundId() { return messageSoundId; },
  set messageSoundId(value) { messageSoundId = value; },
  get conciseMessages() { return conciseMessages; },
  set conciseMessages(value) { conciseMessages = value; },
  get autoHandoffEnabled() { return autoHandoffEnabled; },
  set autoHandoffEnabled(value) { autoHandoffEnabled = value; },
  get autoHandoffThreshold() { return autoHandoffThreshold; },
  set autoHandoffThreshold(value) { autoHandoffThreshold = value; },
  get sendShortcut() { return sendShortcut; },
  set sendShortcut(value) { sendShortcut = value; },
  get draftSendShortcut() { return draftSendShortcut; },
  set draftSendShortcut(value) { draftSendShortcut = value; },
  get sendShortcutCapturing() { return sendShortcutCapturing; },
  set sendShortcutCapturing(value) { sendShortcutCapturing = value; },
  get SEND_SHORTCUT_NOTE() { return SEND_SHORTCUT_NOTE; },
  get soundedRunIds() { return soundedRunIds; },
  get soundedTextKeys() { return soundedTextKeys; },
  get forwardModal() { return forwardModal; },
  get forwardAgentsListEl() { return forwardAgentsListEl; },
  get forwardPreviewMetaEl() { return forwardPreviewMetaEl; },
  get forwardPreviewScrollEl() { return forwardPreviewScrollEl; },
  get forwardPreviewTextEl() { return forwardPreviewTextEl; },
  get forwardPreviewEllipsisEl() { return forwardPreviewEllipsisEl; },
  get forwardInputEl() { return forwardInputEl; },
  get forwardCancelBtn() { return forwardCancelBtn; },
  get forwardSendBtn() { return forwardSendBtn; },
  get composerSendBtn() { return composerSendBtn; },
  get composerBodyEl() { return composerBodyEl; },
  get composerMultiselectEl() { return composerMultiselectEl; },
  get multiselectHintEl() { return multiselectHintEl; },
  get multiselectCancelBtn() { return multiselectCancelBtn; },
  get multiselectExportBtn() { return multiselectExportBtn; },
  get multiselectSendBtn() { return multiselectSendBtn; },
  get meetingToolbarActionsEl() { return meetingToolbarActionsEl; },
  get meetingToolbarMultiselectEl() { return meetingToolbarMultiselectEl; },
  get meetingMultiselectHintEl() { return meetingMultiselectHintEl; },
  get meetingMultiselectCancelBtn() { return meetingMultiselectCancelBtn; },
  get meetingMultiselectExportBtn() { return meetingMultiselectExportBtn; },
  get meetingMultiselectSendBtn() { return meetingMultiselectSendBtn; },
  get micBtn() { return micBtn; },
  get settingsSttHintEl() { return settingsSttHintEl; },
  get settingsSttUnsupportedEl() { return settingsSttUnsupportedEl; },
  get settingsSttInstallPanelEl() { return settingsSttInstallPanelEl; },
  get settingsSttReadyPanelEl() { return settingsSttReadyPanelEl; },
  get settingsSttComponentsEl() { return settingsSttComponentsEl; },
  get settingsSttTotalEl() { return settingsSttTotalEl; },
  get settingsSttInstallBtn() { return settingsSttInstallBtn; },
  get settingsSttProgressEl() { return settingsSttProgressEl; },
  get settingsSttProgressFillEl() { return settingsSttProgressFillEl; },
  get settingsSttProgressTextEl() { return settingsSttProgressTextEl; },
  get settingsSttStatusEl() { return settingsSttStatusEl; },
  get settingsSttRecordBtn() { return settingsSttRecordBtn; },
  get settingsSttRecordResultEl() { return settingsSttRecordResultEl; },
  get settingsSttTimerEl() { return settingsSttTimerEl; },
  get settingsSttResultEl() { return settingsSttResultEl; },
  get settingsSttUninstallBtn() { return settingsSttUninstallBtn; },
  get settingsSttUninstallBarEl() { return settingsSttUninstallBarEl; },
  get settingsSttProviderLocal() { return settingsSttProviderLocal; },
  get settingsSttProviderCloud() { return settingsSttProviderCloud; },
  get settingsSttCloudEl() { return settingsSttCloudEl; },
  get settingsSttCloudUrl() { return settingsSttCloudUrl; },
  get settingsSttCloudModel() { return settingsSttCloudModel; },
  get settingsSttCloudKey() { return settingsSttCloudKey; },
  get settingsSttCloudKeyToggle() { return settingsSttCloudKeyToggle; },
  get settingsSttCloudKeyNote() { return settingsSttCloudKeyNote; },
  get settingsSttReadyMsgEl() { return settingsSttReadyMsgEl; },
  get settingsTabGatewayBtn() { return settingsTabGatewayBtn; },
  get settingsTabAppBtn() { return settingsTabAppBtn; },
  get settingsTabSttBtn() { return settingsTabSttBtn; },
  get settingsTabOpsBtn() { return settingsTabOpsBtn; },
  get settingsPanelGatewayEl() { return settingsPanelGatewayEl; },
  get settingsPanelAppEl() { return settingsPanelAppEl; },
  get settingsPanelSttEl() { return settingsPanelSttEl; },
  get settingsPanelOpsEl() { return settingsPanelOpsEl; },
  get settingsOpsAgentsEl() { return settingsOpsAgentsEl; },
  get settingsOpsChannelsEl() { return settingsOpsChannelsEl; },
  get settingsOpsStatusEl() { return settingsOpsStatusEl; },
  get sttRecordingOverlay() { return sttRecordingOverlay; },
  get sttRecordingWaveCanvas() { return sttRecordingWaveCanvas; },
  get sttRecordingWaveWrap() { return sttRecordingWaveWrap; },
  get sttRecordingStopBtn() { return sttRecordingStopBtn; },
  get sttRecordingCancelBtn() { return sttRecordingCancelBtn; },
  get composerSttBarEl() { return composerSttBarEl; },
  get composerSttWaveCanvas() { return composerSttWaveCanvas; },
  get composerSttTimerEl() { return composerSttTimerEl; },
  get composerSttCancelBtn() { return composerSttCancelBtn; },
  get composerSttStopBtn() { return composerSttStopBtn; },
  get composerInputWrapEl() { return composerInputWrapEl; },
  get auxModalDimEl() { return auxModalDimEl; },
  get btwSideDockEl() { return btwSideDockEl; },
  get btwSideQuestionEl() { return btwSideQuestionEl; },
  get btwSideAnswerEl() { return btwSideAnswerEl; },
  get btwSideCloseBtn() { return btwSideCloseBtn; },
  get queueSideDockEl() { return queueSideDockEl; },
  get queueSideMessageEl() { return queueSideMessageEl; },
  get queueSideCloseBtn() { return queueSideCloseBtn; },
  get activeSettingsTab() { return activeSettingsTab; },
  set activeSettingsTab(value) { activeSettingsTab = value; },
  get sttReady() { return sttReady; },
  set sttReady(value) { sttReady = value; },
  get sttProvider() { return sttProvider; },
  set sttProvider(value) { sttProvider = value; },
  get sttCloudReady() { return sttCloudReady; },
  set sttCloudReady(value) { sttCloudReady = value; },
  get sttRecording() { return sttRecording; },
  set sttRecording(value) { sttRecording = value; },
  get sttRecordingMode() { return sttRecordingMode; },
  set sttRecordingMode(value) { sttRecordingMode = value; },
  get sttMediaRecorder() { return sttMediaRecorder; },
  set sttMediaRecorder(value) { sttMediaRecorder = value; },
  get sttMediaStream() { return sttMediaStream; },
  set sttMediaStream(value) { sttMediaStream = value; },
  get sttAudioChunks() { return sttAudioChunks; },
  set sttAudioChunks(value) { sttAudioChunks = value; },
  get sttRecordTimer() { return sttRecordTimer; },
  set sttRecordTimer(value) { sttRecordTimer = value; },
  get sttRecordStartedAt() { return sttRecordStartedAt; },
  set sttRecordStartedAt(value) { sttRecordStartedAt = value; },
  get sttRecordMaxSec() { return sttRecordMaxSec; },
  set sttRecordMaxSec(value) { sttRecordMaxSec = value; },
  get sttRecordingDiscard() { return sttRecordingDiscard; },
  set sttRecordingDiscard(value) { sttRecordingDiscard = value; },
  get sttAudioContext() { return sttAudioContext; },
  set sttAudioContext(value) { sttAudioContext = value; },
  get sttAnalyser() { return sttAnalyser; },
  set sttAnalyser(value) { sttAnalyser = value; },
  get sttWaveformRaf() { return sttWaveformRaf; },
  set sttWaveformRaf(value) { sttWaveformRaf = value; },
  get STT_WAVEFORM_POINTS() { return STT_WAVEFORM_POINTS; },
  get STT_WAVEFORM_DRAW_MS() { return STT_WAVEFORM_DRAW_MS; },
  get STT_WAVEFORM_AMP() { return STT_WAVEFORM_AMP; },
  get STT_WAVEFORM_PEAK_FLOOR() { return STT_WAVEFORM_PEAK_FLOOR; },
  get STT_WAVEFORM_PEAK_DECAY() { return STT_WAVEFORM_PEAK_DECAY; },
  get STT_WAVEFORM_SILENCE_RMS() { return STT_WAVEFORM_SILENCE_RMS; },
  get COMPOSER_INPUT_PLACEHOLDER() { return COMPOSER_INPUT_PLACEHOLDER; },
  get STT_RECOGNIZING_HINT() { return STT_RECOGNIZING_HINT; },
  get SETTINGS_STT_RESULT_PLACEHOLDER() { return SETTINGS_STT_RESULT_PLACEHOLDER; },
  get sttComposerPendingActive() { return sttComposerPendingActive; },
  set sttComposerPendingActive(value) { sttComposerPendingActive = value; },
  get btwPendingRunId() { return btwPendingRunId; },
  set btwPendingRunId(value) { btwPendingRunId = value; },
  get btwDismissKeyHandler() { return btwDismissKeyHandler; },
  set btwDismissKeyHandler(value) { btwDismissKeyHandler = value; },
  get btwAuxDimActive() { return btwAuxDimActive; },
  set btwAuxDimActive(value) { btwAuxDimActive = value; },
  get btwUserDismissed() { return btwUserDismissed; },
  set btwUserDismissed(value) { btwUserDismissed = value; },
  get INPUT_HISTORY_MAX() { return INPUT_HISTORY_MAX; },
  get inputHistory() { return inputHistory; },
  get inputHistoryIndex() { return inputHistoryIndex; },
  set inputHistoryIndex(value) { inputHistoryIndex = value; },
  get inputHistoryDraft() { return inputHistoryDraft; },
  set inputHistoryDraft(value) { inputHistoryDraft = value; },
  get inputHistorySuppressInput() { return inputHistorySuppressInput; },
  set inputHistorySuppressInput(value) { inputHistorySuppressInput = value; },
  get cmdPopupActiveIndex() { return cmdPopupActiveIndex; },
  set cmdPopupActiveIndex(value) { cmdPopupActiveIndex = value; },
  get pendingModelUpdate() { return pendingModelUpdate; },
  set pendingModelUpdate(value) { pendingModelUpdate = value; },
  get currentModelQualified() { return currentModelQualified; },
  set currentModelQualified(value) { currentModelQualified = value; },
  get modelCatalogCache() { return modelCatalogCache; },
  set modelCatalogCache(value) { modelCatalogCache = value; },
  get modelCatalogAgentId() { return modelCatalogAgentId; },
  set modelCatalogAgentId(value) { modelCatalogAgentId = value; },
  get modelCatalogExpiresAt() { return modelCatalogExpiresAt; },
  set modelCatalogExpiresAt(value) { modelCatalogExpiresAt = value; },
  get MODEL_CATALOG_TTL_MS() { return MODEL_CATALOG_TTL_MS; },
  get SLASH_COMMANDS() { return SLASH_COMMANDS; },
  getDebugMode,
  normalizeDebugMode,
  get debugMode() { return debugMode; },
  set debugMode(value) { debugMode = value; },
  applyLocalDebugMode,
  debugEvent,
  get messages() { return messages; },
  set messages(value) { messages = value; },
  get nextMessageId() { return nextMessageId; },
  set nextMessageId(value) { nextMessageId = value; },
  allocMessageId,
  isToolTimelineMessage,
  resetChatTimeline,
  get chatTimeline() { return chatTimeline; },
  set chatTimeline(value) { chatTimeline = value; },
  purgeStreamingAssistantForRun,
  ensureChatTimeline,
  applyGatewayToolEvent,
  get busy() { return busy; },
  set busy(value) { busy = value; },
  get connected() { return connected; },
  set connected(value) { connected = value; },
  get pendingImages() { return pendingImages; },
  set pendingImages(value) { pendingImages = value; },
  get pendingFiles() { return pendingFiles; },
  set pendingFiles(value) { pendingFiles = value; },
  get currentRunId() { return currentRunId; },
  set currentRunId(value) { currentRunId = value; },
  get activeRunId() { return activeRunId; },
  set activeRunId(value) { activeRunId = value; },
  get pendingOutbound() { return pendingOutbound; },
  set pendingOutbound(value) { pendingOutbound = value; },
  get QUEUE_INTER_MS() { return QUEUE_INTER_MS; },
  get ALLOWED_IMAGE_MIMES() { return ALLOWED_IMAGE_MIMES; },
  get IMAGE_FILE_EXTENSIONS() { return IMAGE_FILE_EXTENSIONS; },
  get MAX_PENDING_IMAGES() { return MAX_PENDING_IMAGES; },
  get MAX_PENDING_FILES() { return MAX_PENDING_FILES; },
  get MAX_PENDING_ATTACHMENTS() { return MAX_PENDING_ATTACHMENTS; },
  get userAborted() { return userAborted; },
  set userAborted(value) { userAborted = value; },
  get pendingQuote() { return pendingQuote; },
  set pendingQuote(value) { pendingQuote = value; },
  get meetingOwnerQuote() { return meetingOwnerQuote; },
  set meetingOwnerQuote(value) { meetingOwnerQuote = value; },
  get contextMenuTargetIndex() { return contextMenuTargetIndex; },
  set contextMenuTargetIndex(value) { contextMenuTargetIndex = value; },
  get composerContextMenuTarget() { return composerContextMenuTarget; },
  set composerContextMenuTarget(value) { composerContextMenuTarget = value; },
  get contextMenuSource() { return contextMenuSource; },
  set contextMenuSource(value) { contextMenuSource = value; },
  get forwardTargetMessage() { return forwardTargetMessage; },
  set forwardTargetMessage(value) { forwardTargetMessage = value; },
  get forwardSelectedAgentIds() { return forwardSelectedAgentIds; },
  set forwardSelectedAgentIds(value) { forwardSelectedAgentIds = value; },
  get forwardBatchMode() { return forwardBatchMode; },
  set forwardBatchMode(value) { forwardBatchMode = value; },
  get forwardSubmitInFlight() { return forwardSubmitInFlight; },
  set forwardSubmitInFlight(value) { forwardSubmitInFlight = value; },
  get multiSelectMode() { return multiSelectMode; },
  set multiSelectMode(value) { multiSelectMode = value; },
  get multiSelectedIndices() { return multiSelectedIndices; },
  set multiSelectedIndices(value) { multiSelectedIndices = value; },
  get LOCAL_USER_LABEL() { return LOCAL_USER_LABEL; },
  get BATCH_FORWARD_SOFT_WARN_BYTES() { return BATCH_FORWARD_SOFT_WARN_BYTES; },
  get BATCH_FORWARD_HARD_MAX_BYTES() { return BATCH_FORWARD_HARD_MAX_BYTES; },
  get STORAGE_PREFIX() { return STORAGE_PREFIX; },
  get LEGACY_STORAGE_KEY() { return LEGACY_STORAGE_KEY; },
  get DEFAULT_SESSION_KEY() { return DEFAULT_SESSION_KEY; },
  get shellMainKey() { return shellMainKey; },
  set shellMainKey(value) { shellMainKey = value; },
  get shellSessionKeyByAgent() { return shellSessionKeyByAgent; },
  get STREAM_RENDER_MIN_MS() { return STREAM_RENDER_MIN_MS; },
  get ENABLE_LOCAL_MESSAGE_SAVE() { return ENABLE_LOCAL_MESSAGE_SAVE; },
  get historyArchiveClient() { return historyArchiveClient; },
  get ensureMessageArchiveLoaded() { return ensureMessageArchiveLoaded; },
  get readRawStoredMessagesForSession() { return readRawStoredMessagesForSession; },
  get writeMessageArchive() { return writeMessageArchive; },
  get appendCompletedMessagesToArchive() { return appendCompletedMessagesToArchive; },
  get appendCompletedMessageToArchive() { return appendCompletedMessageToArchive; },
  get flushMessageArchive() { return flushMessageArchive; },
  get exportHistoryArchiveForSession() { return exportHistoryArchiveForSession; },
  get hydrateMessageArchives() { return hydrateMessageArchives; },
  get rememberReconciledHistory() { return rememberReconciledHistory; },
  get LIVE_SESSION_SNAPSHOT_MAX() { return LIVE_SESSION_SNAPSHOT_MAX; },
  get ENABLE_GATEWAY_HISTORY_SYNC() { return ENABLE_GATEWAY_HISTORY_SYNC; },
  get PASSIVE_SESSION_REFRESH_MS() { return PASSIVE_SESSION_REFRESH_MS; },
  get FORWARD_HISTORY_RETRY_MS() { return FORWARD_HISTORY_RETRY_MS; },
  get FORWARD_HISTORY_MAX_RETRIES() { return FORWARD_HISTORY_MAX_RETRIES; },
  get currentSessionKey() { return currentSessionKey; },
  set currentSessionKey(value) { currentSessionKey = value; },
  get currentAgentId() { return currentAgentId; },
  set currentAgentId(value) { currentAgentId = value; },
  get chatScopeEpoch() { return chatScopeEpoch; },
  set chatScopeEpoch(value) { chatScopeEpoch = value; },
  get sessionSwitchSettling() { return sessionSwitchSettling; },
  set sessionSwitchSettling(value) { sessionSwitchSettling = value; },
  get agentSwitchToken() { return agentSwitchToken; },
  set agentSwitchToken(value) { agentSwitchToken = value; },
  get channelSwitchToken() { return channelSwitchToken; },
  set channelSwitchToken(value) { channelSwitchToken = value; },
  get channelLabelHold() { return channelLabelHold; },
  set channelLabelHold(value) { channelLabelHold = value; },
  get liveSessionSnapshots() { return liveSessionSnapshots; },
  get agentCatalog() { return agentCatalog; },
  set agentCatalog(value) { agentCatalog = value; },
  get passiveSessionRefreshTimers() { return passiveSessionRefreshTimers; },
  get streamRenderTimer() { return streamRenderTimer; },
  set streamRenderTimer(value) { streamRenderTimer = value; },
  get streamRenderRunId() { return streamRenderRunId; },
  set streamRenderRunId(value) { streamRenderRunId = value; },
  get streamPaintRaf() { return streamPaintRaf; },
  set streamPaintRaf(value) { streamPaintRaf = value; },
  get streamPaintTimer() { return streamPaintTimer; },
  set streamPaintTimer(value) { streamPaintTimer = value; },
  get lastStreamRenderAt() { return lastStreamRenderAt; },
  set lastStreamRenderAt(value) { lastStreamRenderAt = value; },
  get STREAM_PAINT_MIN_MS() { return STREAM_PAINT_MIN_MS; },
  get MAX_DROPPED_FILE_BYTES() { return MAX_DROPPED_FILE_BYTES; },
  escapeHtml,
  get INLINE_EMOJI_SEGMENT_RE() { return INLINE_EMOJI_SEGMENT_RE; },
  get INLINE_EMOJI_SPLIT_RE() { return INLINE_EMOJI_SPLIT_RE; },
  wrapInlineEmojisForHtml,
  getMarkedParser,
  wrapMarkdownTables,
  get RICH_HTML_PURIFY_CONFIG() { return RICH_HTML_PURIFY_CONFIG; },
  sanitizeRichHtml,
  get EMOJI_SPAN_SPLIT_RE() { return EMOJI_SPAN_SPLIT_RE; },
  escapeMarkupOutsideEmojiSpans,
  parseMarkdown,
  shouldUseStreamingPlainText,
  runIdsMatch,
  findStreamingMessageByRunId,
  normalizeStreamingFlags,
  get MARKDOWN_SYNC_CHARS() { return MARKDOWN_SYNC_CHARS; },
  get renderEpoch() { return renderEpoch; },
  set renderEpoch(value) { renderEpoch = value; },
  get historyPaint() { return historyPaint; },
  set historyPaint(value) { historyPaint = value; },
  renderMessageContent,
  get IMAGE_ONLY_CAPTIONS() { return IMAGE_ONLY_CAPTIONS; },
  get ATTACHMENT_ONLY_CAPTIONS() { return ATTACHMENT_ONLY_CAPTIONS; },
  isAttachmentPlaceholder,
  isStreamingPlaceholderText,
  streamingTextForMerge,
  get DEFAULT_INPUT_HEIGHT() { return DEFAULT_INPUT_HEIGHT; },
  get composerEl() { return composerEl; },
  get emojiBtn() { return emojiBtn; },
  get emojiPickerEl() { return emojiPickerEl; },
  get composerResized() { return composerResized; },
  set composerResized(value) { composerResized = value; },
  composerIsDetached,
  viewFor,
  resetInputHeight,
  get streamPollTimer() { return streamPollTimer; },
  set streamPollTimer(value) { streamPollTimer = value; },
  get streamPollStableCount() { return streamPollStableCount; },
  set streamPollStableCount(value) { streamPollStableCount = value; },
  get sessionWatchTimer() { return sessionWatchTimer; },
  set sessionWatchTimer(value) { sessionWatchTimer = value; },
  get lastSyncedHistorySignature() { return lastSyncedHistorySignature; },
  set lastSyncedHistorySignature(value) { lastSyncedHistorySignature = value; },
  get externalSessionRunId() { return externalSessionRunId; },
  set externalSessionRunId(value) { externalSessionRunId = value; },
  get lastSessionSyncAt() { return lastSessionSyncAt; },
  set lastSessionSyncAt(value) { lastSessionSyncAt = value; },
  get syncHistoryChain() { return syncHistoryChain; },
  set syncHistoryChain(value) { syncHistoryChain = value; },
  get SESSION_WATCH_MS() { return SESSION_WATCH_MS; },
  get SESSION_SYNC_MIN_MS() { return SESSION_SYNC_MIN_MS; },
  renderMessageFilesHtml,
  getQuotePreviewLine,
  getActiveMessages,
  getMeetingMessagesEl,
  get SCROLL_BOTTOM_SLOP() { return SCROLL_BOTTOM_SLOP; },
  get scrollBottomBtn() { return scrollBottomBtn; },
  get scrollPinned() { return scrollPinned; },
  get suppressScrollPinUpdate() { return suppressScrollPinUpdate; },
  set suppressScrollPinUpdate(value) { suppressScrollPinUpdate = value; },
  activeMessageList,
  isMessageListPinned,
  isMessageListNearBottom,
  positionScrollBottomButton,
  syncScrollBottomButton,
  pinMessageList,
  markMessageListPinned,
  settleMessageListScroll,
  onMessageListScroll,
  bindMessageListScrollPin,
  renderActiveMessageView,
  buildMessageRow,
  splitMarkdownPieces,
  get deferredMarkdownHtml() { return deferredMarkdownHtml; },
  upgradeDeferredMarkdown,
  get abortEchoRunId() { return abortEchoRunId; },
  set abortEchoRunId(value) { abortEchoRunId = value; },
  plainBubbleText,
  isUnconfirmedUserSend,
  removeStopTimeDuplicate,
  messageRowPlanEntry,
  planMessageRender,
  get renderedMessagePlan() { return renderedMessagePlan; },
  set renderedMessagePlan(value) { renderedMessagePlan = value; },
  render,
  paintOlderHistoryIfNeeded,
  getMessageAuthorLabel,
  extractQuoteTextFromMessage,
  buildClientReplyToMeta,
  formatQuoteForAgent,
  formatOutboundUserText,
  parseSenderMetadataFromOutbound,
  get QUOTE_START_MARKER() { return QUOTE_START_MARKER; },
  get QUOTE_END_MARKER() { return QUOTE_END_MARKER; },
  get FORWARD_START_MARKER() { return FORWARD_START_MARKER; },
  get FORWARD_END_MARKER() { return FORWARD_END_MARKER; },
  extractMarkedBlock,
  parseStoredQuoteMessage,
  parseStoredForwardMessage,
  extractReplyTextFromOutbound,
  extractCommentTextFromForwardOutbound,
  resolveMessageForwardRef,
  getUserMessageDisplayText,
  normalizeUserMessageRecord,
  normalizeUserMessagePlainText,
  userMessageTextsMatch,
  messageIsForward,
  userMessagesSameEvent,
  userMessagesEquivalent,
  findLocalUserMessageForServer,
  quoteNeedsExpandToggle,
  renderQuoteRefHtml,
  toggleQuoteCard,
  renderMeetingComposerQuote,
  clearMeetingOwnerQuote,
  showMeetingQuoteSavedModal,
  hideMeetingQuoteSavedModal,
  renderComposerQuote,
  clearPendingQuote,
  setPendingQuoteFromMessage,
  openMeetingSetupForDraft,
  openMeetingSetupForMessage,
  openMeetingFromMessage,
  openCopyEditFromMessage,
  visibleCopyEditDrafts,
  clipDraftPreview,
  formatDraftTime,
  hideDraftCapsuleMenu,
  clampDraftCapsule,
  restoreDraftCapsulePosition,
  renderDraftCapsule,
  refreshCopyEditDrafts,
  setCopyEditDrafts,
  openCopyEditDraft,
  toggleDraftCapsuleMenu,
  bindDraftCapsule,
  deliverCopyEditPrompt,
  applyHistoryQuote,
  applyHistoryMessageAction,
  get messageContextMenuOpenedAt() { return messageContextMenuOpenedAt; },
  set messageContextMenuOpenedAt(value) { messageContextMenuOpenedAt = value; },
  get messageContextMenuScrollAnchor() { return messageContextMenuScrollAnchor; },
  set messageContextMenuScrollAnchor(value) { messageContextMenuScrollAnchor = value; },
  renderMessageBubbleContent,
  assistantTextsMatch,
  getAssistantMessageBeforeTarget,
  getLastFinalizedAssistantText,
  shouldApplyHistoryStreamText,
  findUserMessageBeforeTarget,
  findRelevantAssistantFromHistory,
  adoptConciseLivePreview,
  dedupeAssistantMessages,
  collapseAssistantPrefixes,
  isAssistantReplyComplete,
  findPassiveStreamingTarget,
  findExternalStreamingTarget,
  stripForwardMetadataEnvelope,
  isForwardLikeUserText,
  extractForwardScopeContentFromText,
  forwardUserMessageFingerprint,
  historyForwardFingerprintsMatch,
  dedupeForwardUserMessages,
  dedupeAdjacentUserMessages,
  get EXEC_COMPLETION_NOTICE_RE() { return EXEC_COMPLETION_NOTICE_RE; },
  isExecCompletionNoticeText,
  isProcessAssistantMessage,
  orderHistoryByTime,
  dropSettledPendingUserEchoes,
  finalizeHistoryMessages,
  backfillMessageSentAtMs,
  rememberLiveSessionSnapshot,
  mergeArchiveRecords,
  syncCurrentRunIdFromMessages,
  historyMessagesMatch,
  isKnownInHistory,
  reattachInFlightStreaming,
  pendingUserMatchesIncoming,
  claimPendingUserForServerMessage,
  absorbServerMessages,
  syncedArchiveList,
  buildDisplayHistoryFromGateway,
  clearStaleStreamingState,
  resetOutboundChatState,
  isStopCommand,
  isBtwSlashCommand,
  parseDebugCommand,
  handleDebugCommand,
  parseBtwQuestion,
  setBtwAuxDim,
  positionBtwSideDock,
  formatQueueSidePreview,
  dismissQueueSideCard,
  showQueueSideCard,
  clearPendingOutbound,
  cancelPendingOutbound,
  unbindBtwDismissKeys,
  dismissBtwSideCard,
  bindBtwDismissKeys,
  showBtwSideCard,
  handleBtwSideResult,
  sendBtw,
  handleStopCommand,
  applyLoadedSessionKey,
  splitMessageForSend,
  messageClockLabel,
  now,
  messagesStorageKey,
  parseAgentIdFromSessionKey,
  get UNREAD_AGENTS_STORAGE_KEY() { return UNREAD_AGENTS_STORAGE_KEY; },
  readStoredUnreadAgentIds,
  get unreadAgentIds() { return unreadAgentIds; },
  set unreadAgentIds(value) { unreadAgentIds = value; },
  saveUnreadAgentIds,
  sessionChatHasVisibleText,
  rememberShellMainKey,
  shellSessionKeyForAgent,
  visibleUnreadAgentId,
  noteUnreadAgentFromSessionChat,
  isTrackableUnreadAgent,
  pruneUnreadAgentsToCatalog,
  get messageSoundPreviewToken() { return messageSoundPreviewToken; },
  set messageSoundPreviewToken(value) { messageSoundPreviewToken = value; },
  get messageSoundPreviewAudio() { return messageSoundPreviewAudio; },
  set messageSoundPreviewAudio(value) { messageSoundPreviewAudio = value; },
  markAgentUnread,
  clearAgentUnread,
  refreshOpenAgentPopup,
  renderUnreadAgentStack,
  formatAgentLabel,
  updateAgentTitleLabel,
  openMessageHistoryWindow,
  applyAgentCatalog,
  getAgentCatalogList,
  handleAgentsCatalogUpdated,
  getCurrentAgentInfo,
  agentAvatarFallbackText,
  isEmojiLike,
  buildAgentAvatarInner,
  renderMessageAvatarHtml,
  loadAgentCatalog,
  setStatus,
  syncMemoryToArchive,
  loadMessages,
  readStoredMessagesForSession,
  stripInboundExternalMessages,
  mergePassiveSessionFromGateway,
  schedulePassiveSessionRefresh,
  refreshSessionFromGateway,
  commitSessionMessages,
  refreshForwardTargetSessions,
  openExecAgentAfterMeetingForward,
  updateStreamingBubble,
  isLocalOwnedActiveRun,
  stopSessionWatch,
  composerHasFocus,
  get lastComposerEditAt() { return lastComposerEditAt; },
  set lastComposerEditAt(value) { lastComposerEditAt = value; },
  get COMPOSER_EDIT_QUIET_MS() { return COMPOSER_EDIT_QUIET_MS; },
  noteComposerEdit,
  composerIsBeingEdited,
  tickSessionWatch,
  startSessionWatch,
  get lastOwnedRunFinishedAt() { return lastOwnedRunFinishedAt; },
  set lastOwnedRunFinishedAt(value) { lastOwnedRunFinishedAt = value; },
  continuationExtendsShown,
  applyCurrentSessionContinuation,
  applyGatewaySessionChat,
  findAssistantStreamTarget,
  paintStreamingBubble,
  scheduleStreamingUpdate,
  applyStreamingDelta,
  userMessageHasPayload,
  toChatPayload,
  historySignature,
  syncHistoryFromGateway,
  historyViewMovedOn,
  reconcileOpenSessionTail,
  gatewayTailWouldInterruptLiveRun,
  syncHistoryFromGatewayOnce,
  stopStreamHistoryPoll,
  pollExternalStreamHistoryOnce,
  startExternalStreamHistoryPoll,
  resumeInterruptedSession,
  finishAssistant,
  formatAgentCurrentModel,
  formatModelShortName,
  formatCatalogEntryLabel,
  formatCatalogEntryQualified,
  setModelBadgeText,
  get handoffUi() { return handoffUi; },
  get refreshHandoffBarForAgent() { return refreshHandoffBarForAgent; },
  get cancelHandoffCountdown() { return cancelHandoffCountdown; },
  get applyAutoHandoffSettings() { return applyAutoHandoffSettings; },
  get executeSessionHandoff() { return executeSessionHandoff; },
  get maybeScheduleAutoHandoff() { return maybeScheduleAutoHandoff; },
  get updateContextMeter() { return updateContextMeter; },
  get hideContextUsagePopup() { return hideContextUsagePopup; },
  get showContextUsagePopup() { return showContextUsagePopup; },
  refreshSessionInfo,
  refreshCurrentModelBadge,
  loadModelCatalog,
  handleModelsCatalogUpdated,
  hideAgentPopup,
  buildAgentPopupItem,
  buildMeetingPopupItem,
  renderAgentPopup,
  showAgentPopup,
  stampMessagesToCurrentScope,
  applyCachedAgentChrome,
  showSessionMessages,
  assistantTextCovers,
  lastAssistantMessage,
  adoptBackgroundRun,
  switchToAgent,
  refreshAgentTitleFromGateway,
  setSessionControlsBadgeText,
  formatSessionControlsBadge,
  refreshSessionControlsBadge,
  hideSessionControlsPopup,
  get PERMISSION_DOCS_URL() { return PERMISSION_DOCS_URL; },
  get PERMISSION_MODE_LABEL() { return PERMISSION_MODE_LABEL; },
  get PERMISSION_CHOICES() { return PERMISSION_CHOICES; },
  get sessionPermissionState() { return sessionPermissionState; },
  set sessionPermissionState(value) { sessionPermissionState = value; },
  get permissionBusy() { return permissionBusy; },
  set permissionBusy(value) { permissionBusy = value; },
  get permissionPopupError() { return permissionPopupError; },
  set permissionPopupError(value) { permissionPopupError = value; },
  get permissionRefreshTimer() { return permissionRefreshTimer; },
  set permissionRefreshTimer(value) { permissionRefreshTimer = value; },
  get PERMISSION_ICON_SRC() { return PERMISSION_ICON_SRC; },
  permissionIconSrc,
  permissionCheckSvg,
  formatDefaultPermissionTitle,
  permissionChoiceTitle,
  permissionSelectionGlyph,
  applyPermissionButton,
  renderPermissionPopup,
  get attachFitting() { return attachFitting; },
  set attachFitting(value) { attachFitting = value; },
  hideAttachPopup,
  placeAttachPopup,
  get composerPopupFitting() { return composerPopupFitting; },
  set composerPopupFitting(value) { composerPopupFitting = value; },
  get composerPopupFitAgain() { return composerPopupFitAgain; },
  set composerPopupFitAgain(value) { composerPopupFitAgain = value; },
  releaseComposerPopupFit,
  fitComposerPopup,
  showAttachPopup,
  hidePermissionPopup,
  refreshSessionPermission,
  scheduleSessionPermissionRefresh,
  showPermissionPopup,
  selectSessionPermission,
  resolveThinkingSliderIndex,
  updateThinkingSliderUi,
  renderThinkingSliderSection,
  renderSpeedSegmentSection,
  renderSessionControlsPopup,
  showSessionControlsPopup,
  selectSessionControl,
  hideModelPopup,
  catalogEntryGroup,
  appendModelPopupItem,
  renderModelPopup,
  showModelPopup,
  selectModel,
  updateModelBadge,
  get currentHistoryReady() { return currentHistoryReady; },
  set currentHistoryReady(value) { currentHistoryReady = value; },
  get HISTORY_WARM_FRESH_MS() { return HISTORY_WARM_FRESH_MS; },
  get historyWarmedAt() { return historyWarmedAt; },
  get historyWarmCursor() { return historyWarmCursor; },
  set historyWarmCursor(value) { historyWarmCursor = value; },
  get historyWarmTimer() { return historyWarmTimer; },
  set historyWarmTimer(value) { historyWarmTimer = value; },
  get historyWarmPassRunning() { return historyWarmPassRunning; },
  set historyWarmPassRunning(value) { historyWarmPassRunning = value; },
  startIdleWarmup,
  warmOtherAgentHistories,
  tickIdleWarmup,
  checkConnection,
  composerHasSendableContent,
  updateComposerSendBtn,
  get runActivityEl() { return runActivityEl; },
  get runActivityToggle() { return runActivityToggle; },
  get runActivityTimeEl() { return runActivityTimeEl; },
  get runActivityLineEl() { return runActivityLineEl; },
  get runActivityPanel() { return runActivityPanel; },
  get runActivityLogEl() { return runActivityLogEl; },
  get runActivityTimer() { return runActivityTimer; },
  set runActivityTimer(value) { runActivityTimer = value; },
  get runActivityStarted() { return runActivityStarted; },
  set runActivityStarted(value) { runActivityStarted = value; },
  get runActivityEntries() { return runActivityEntries; },
  set runActivityEntries(value) { runActivityEntries = value; },
  get runActivityExpanded() { return runActivityExpanded; },
  set runActivityExpanded(value) { runActivityExpanded = value; },
  get toolHold() { return toolHold; },
  set toolHold(value) { toolHold = value; },
  get toolHoldRunId() { return toolHoldRunId; },
  set toolHoldRunId(value) { toolHoldRunId = value; },
  get toolHoldTouchedAt() { return toolHoldTouchedAt; },
  set toolHoldTouchedAt(value) { toolHoldTouchedAt = value; },
  toolsRunning,
  toolHoldFresh,
  rememberToolHold,
  formatRunActivityElapsed,
  syncRunActivityPanelHeight,
  paintRunActivityLog,
  paintRunActivity,
  expandRunActivity,
  collapseRunActivity,
  startRunActivity,
  stopRunActivity,
  noteRunActivityTools,
  applyAgentLifecycle,
  setBusy,
  abortedAssistantShouldDrop,
  abortRun,
  isCommandPopupVisible,
  getSlashCommandToken,
  getSlashCommandArgs,
  isExactSlashCommandToken,
  shouldApplyCommandPopupSelection,
  syncCommandPopupForInput,
  getCommandPopupItems,
  setCommandPopupActiveIndex,
  applyCommandSelection,
  navigateCommandPopup,
  selectActiveCommandPopupItem,
  showCommandPopup,
  hideCommandPopup,
  get CARET_MIRROR_STYLE_PROPS() { return CARET_MIRROR_STYLE_PROPS; },
  measureCaretLineTops,
  caretLineThreshold,
  isCaretOnFirstLine,
  isCaretOnLastLine,
  rememberSentInput,
  applyInputHistoryValue,
  navigateInputHistory,
  send,
  runStream,
  processQueue,
  ensureBackgroundSnapshot,
  applyBackgroundOwnedText,
  applyBackgroundOwnedTerminal,
  ownedEventSessionKey,
  get composerHeightFrame() { return composerHeightFrame; },
  set composerHeightFrame(value) { composerHeightFrame = value; },
  scheduleComposerInputHeight,
  get EMOJI_CATEGORIES() { return EMOJI_CATEGORIES; },
  buildEmojiPicker,
  normalizeUtf16CaretIndex,
  insertEmojiAtCursor,
  positionEmojiPicker,
  showEmojiPicker,
  hideEmojiPicker,
  toggleEmojiPicker,
  get agentFilesBtn() { return agentFilesBtn; },
  get attachItemActivatedAt() { return attachItemActivatedAt; },
  set attachItemActivatedAt(value) { attachItemActivatedAt = value; },
  onShellSurfaceClick,
  onShellSurfaceKeydown,
  get sttInsertRange() { return sttInsertRange; },
  set sttInsertRange(value) { sttInsertRange = value; },
  get channelPopupCatalog() { return channelPopupCatalog; },
  set channelPopupCatalog(value) { channelPopupCatalog = value; },
  get channelPickerLabelEpoch() { return channelPickerLabelEpoch; },
  set channelPickerLabelEpoch(value) { channelPickerLabelEpoch = value; },
  get channelCatalogByAgent() { return channelCatalogByAgent; },
  rememberChannelCatalog,
  setChannelPickerLabel,
  pinChannelPickerLabel,
  clearChannelPickerLabelHold,
  applyPrivateChannelCatalog,
  refreshChannelPickerLabel,
  hideChannelPopup,
  renderChannelPopup,
  showChannelPopup,
  beginShellSessionView,
  settleShellSessionView,
  restoreShellSessionKey,
  selectPrivateChannel,
  hideAppMenu,
  toggleAppMenu,
  handleAppMenuAction,
  get imgModal() { return imgModal; },
  get imgModalImg() { return imgModalImg; },
  get imgModalCloseBtn() { return imgModalCloseBtn; },
  openImgModal,
  closeImgModal,
  buildMeetingTitlebarAvatarHtml,
  applyMeetingTitlebar,
  restoreMeetingTitlebar,
  syncDetachedComposerSuppressed,
  bindComposerHostDocument,
  get COMPOSER_DETACH_KEY() { return COMPOSER_DETACH_KEY; },
  get composerPopupWindow() { return composerPopupWindow; },
  set composerPopupWindow(value) { composerPopupWindow = value; },
  get composerAnchor() { return composerAnchor; },
  set composerAnchor(value) { composerAnchor = value; },
  get composerDetachBusy() { return composerDetachBusy; },
  set composerDetachBusy(value) { composerDetachBusy = value; },
  composerDetachPreferred,
  setComposerDetachPreferred,
  rememberComposerAnchor,
  syncComposerDetachButton,
  closeComposerMenus,
  remountComposerMarkdown,
  placeComposerBackHome,
  dockComposer,
  detachComposer,
  mountDetachedComposer,
  composerWindowAvatarHtml,
  bindComposerTopResize,
  syncComposerWindowAvatar,
  toggleComposerWindow,
  get composerDetachBtn() { return composerDetachBtn; },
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
  readFileAsDataUrl,
  pendingAttachmentCount,
  formatFileSize,
  addPendingImageDataUrl,
  addPendingFileEntry,
  isImageDropFile,
  filesFromDataTransfer,
  addDroppedFile,
  addPendingImage,
  renderPendingAttachments,
  normalizeImageForUi,
  normalizeImageListForUi,
  isFileDrag,
  ingestDroppedFiles,
  bindFileDrop,
  sttInputReady,
  updateMicButtonState,
  blobToBase64,
  pickAudioMimeType,
  formatRecordTimer,
  formatComposerRecordTimer,
  clearSttRecordTimer,
  stopSttWaveform,
  getSttWaveformSize,
  startSttWaveform,
  showSttRecordingOverlay,
  hideSttRecordingOverlay,
  updateSttRecordTimerDisplay,
  stopSttMedia,
  captureComposerSttInsertRange,
  startSttRecording,
  stopSttRecording,
  cancelSttRecording,
  showComposerSttPending,
  showSettingsSttTestPending,
  finalizeSttRecording,
  insertTextAtInputCursor,
  claimAttachItemActivate,
};
attachmentsUi = window.ComposerAttachments.create(stage25Host);
forwardUi = window.ForwardUi.create(stage25Host);
settingsUi = window.SettingsUi.create(stage25Host);
let currentAgentId = 'main';
/** 切换 Agent 时递增，配合 sessionKey 标记避免旧 stream IPC 写入新 Agent */
let chatScopeEpoch = 0;
let sessionSwitchSettling = false;
let agentSwitchToken = 0;
let channelSwitchToken = 0;
/** 通道按钮先显示用户刚选的项，避免慢一拍的目录刷新把旧名字盖回来 */
let channelLabelHold = null;
/** 切走后仍在更新的会话视图。键是 sessionKey，值是当时的消息数组。 */
const liveSessionSnapshots = new Map();
/** @type {Map<string, object>} */
let agentCatalog = new Map();

/** @type {Map<string, ReturnType<typeof setTimeout>>} */
const passiveSessionRefreshTimers = new Map();

let streamRenderTimer = null;
let streamRenderRunId = null;
let streamPaintRaf = null;
let streamPaintTimer = null;
let lastStreamRenderAt = 0;
const STREAM_PAINT_MIN_MS = 80;

// 把 File 转成 dataUrl（base64）



// 加一张待发图片 dataUrl（选图 / 截屏 / 黏贴 / 拖拽的统一入口）


const MAX_DROPPED_FILE_BYTES = 20 * 1024 * 1024;




// 加一张待发图片 File


function escapeHtml(text) {
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

const INLINE_EMOJI_SEGMENT_RE = /^(?:\p{Extended_Pictographic}(?:\uFE0F)?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F)?)*|[\u{1F1E6}-\u{1F1FF}]{2})$/u;
const INLINE_EMOJI_SPLIT_RE = /(\p{Extended_Pictographic}(?:\uFE0F)?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F)?)*|[\u{1F1E6}-\u{1F1FF}]{2})/gu;

function wrapInlineEmojisForHtml(text, { escape = false } = {}) {
  return String(text || '').split(INLINE_EMOJI_SPLIT_RE).map((part) => {
    if (!part) return '';
    if (INLINE_EMOJI_SEGMENT_RE.test(part)) {
      return `<span class="msg-inline-emoji">${part}</span>`;
    }
    return escape ? escapeHtml(part) : part;
  }).join('');
}

function getMarkedParser() {
  const root = window.marked;
  if (!root) return null;
  if (typeof root.parse === 'function') return root.parse.bind(root);
  if (typeof root.marked === 'function') return root.marked.bind(root);
  return null;
}

function wrapMarkdownTables(html) {
  return String(html || '').replace(/<table\b[\s\S]*?<\/table>/gi, (tableHtml) => (
    `<div class="msg-table-wrap">${tableHtml}</div>`
  ));
}

const RICH_HTML_PURIFY_CONFIG = {
  ALLOWED_TAGS: [
    'a', 'b', 'blockquote', 'br', 'code', 'div', 'em', 'h1', 'h2', 'h3', 'h4',
    'hr', 'i', 'img', 'li', 'ol', 'p', 'pre', 'span', 'strong', 'table', 'tbody',
    'td', 'th', 'thead', 'tr', 'ul',
  ],
  ALLOWED_ATTR: ['href', 'title', 'alt', 'src', 'class', 'colspan', 'rowspan'],
  ALLOW_DATA_ATTR: false,
};

function sanitizeRichHtml(html) {
  if (typeof DOMPurify !== 'undefined' && typeof DOMPurify.sanitize === 'function') {
    return DOMPurify.sanitize(String(html || ''), RICH_HTML_PURIFY_CONFIG);
  }
  return escapeHtml(String(html || ''));
}

const EMOJI_SPAN_SPLIT_RE = /(<span class="msg-inline-emoji">[\s\S]*?<\/span>)/g;

function escapeMarkupOutsideEmojiSpans(text) {
  return String(text || '').split(EMOJI_SPAN_SPLIT_RE).map((part) => {
    if (part.startsWith('<span class="msg-inline-emoji">')) return part;
    return part
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }).join('');
}

function parseMarkdown(text, options = {}) {
  const parse = getMarkedParser();
  if (parse) {
    try {
      const result = parse(escapeMarkupOutsideEmojiSpans(text), {
        async: false,
        gfm: true,
        breaks: options.breaks === true,
        ...options.markedOptions,
      });
      if (typeof result === 'string' && result.trim()) {
        return sanitizeRichHtml(wrapMarkdownTables(result));
      }
    } catch (e) {
      console.warn('[qizi] markdown parse failed:', e);
    }
  }
  return sanitizeRichHtml(wrapMarkdownTables(String(text || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/g, '<em>$1</em>')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\n/g, '<br>')));
}

function shouldUseStreamingPlainText(message) {
  return Boolean(message && message.who === 'them' && message.streaming === true);
}

function runIdsMatch(a, b) {
  if (a == null || b == null) return false;
  return a === b || Number(a) === Number(b);
}

function findStreamingMessageByRunId(runId) {
  if (runId == null) return null;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.who !== 'them' || !m.streaming || isToolTimelineMessage(m)) continue;
    if (runIdsMatch(m.runId, runId)) return m;
  }
  return null;
}

function normalizeStreamingFlags() {
  if (busy) return;
  const nowMs = Date.now();
  for (const message of messages) {
    if (!message.streaming) continue;
    if (activeRunId != null && runIdsMatch(message.runId, activeRunId)) continue;
    const touched = message.lastDeltaAt || message.streamingStartedAt || 0;
    if (touched && nowMs - touched < 15000) continue;
    message.streaming = false;
  }
}

// streaming=true 时只做 HTML 转义（流式快）；结束后才走 Markdown
const MARKDOWN_SYNC_CHARS = 12000;
let renderEpoch = 0;
let historyPaint = null;

function renderMessageContent(text, { streaming = false, extraImages = [], fullMarkdown = false } = {}) {
  const imageRegex = /\[image:(data:image\/[a-zA-Z0-9+.-]+;base64,[A-Za-z0-9+/=]+)\]/g;
  const images = [...extraImages];
  let   plainText = String(text || '').replace(imageRegex, (_m, dataUrl) => {
    images.push(dataUrl);
    return '';
  });
  // 流式阶段每收到一段都扫整篇，回复一长主线程就被占住。裸 base64 只在定稿时清。
  if (!streaming) {
    plainText = plainText.replace(/\n?[A-Za-z0-9+/=\s]{800,}\n?/g, '\n');
  }
  plainText = plainText.replace(/\n{3,}/g, '\n\n');
  if (!streaming) {
    plainText = plainText.trim();
  }
  let html = '';
  if (images.length > 0) {
    html += '<div class="msg-images">' + images.map((url) => `<img class="msg-image" src="${url}" />`).join('') + '</div>';
  }
  if (plainText) {
    const textWithEmojis = wrapInlineEmojisForHtml(plainText);
    if (streaming && isStreamingPlaceholderText(plainText)) {
      html += '<span class="msg-typing-indicator" aria-hidden="true">…</span>';
    } else if (streaming) {
      html += `<pre class="msg-stream-plain">${wrapInlineEmojisForHtml(plainText, { escape: true })}</pre>`;
    } else if (!fullMarkdown && plainText.length > MARKDOWN_SYNC_CHARS) {
      html += `<div class="msg-large-text">${escapeHtml(plainText)}</div>`;
    } else {
      html += parseMarkdown(textWithEmojis, { breaks: true });
    }
  }
  return {
    html,
    plainText,
    images,
    deferMarkdown: !streaming && !fullMarkdown && plainText.length > MARKDOWN_SYNC_CHARS,
  };
}

const IMAGE_ONLY_CAPTIONS = new Set([
  '（图片）', '[图片]', '[User sent media without caption]',
]);
const ATTACHMENT_ONLY_CAPTIONS = new Set([
  '（附件）', '（图片）', '[图片]', '[附件]', '[User sent media without caption]',
]);

function isAttachmentPlaceholder(text) {
  const trimmed = (text || '').trim();
  if (!trimmed) return true;
  return ATTACHMENT_ONLY_CAPTIONS.has(trimmed);
}

function isStreamingPlaceholderText(text) {
  const trimmed = String(text || '').trim();
  return !trimmed || trimmed === '…';
}

function streamingTextForMerge(text) {
  return isStreamingPlaceholderText(text) ? '' : String(text || '');
}

const DEFAULT_INPUT_HEIGHT = 'calc(90px + 6mm)';
const composerEl = document.getElementById('composer');
const emojiBtn = document.getElementById('emoji-btn');
const emojiPickerEl = document.getElementById('emoji-picker');
let composerResized = false;

function composerIsDetached() {
  return Boolean(composerEl && composerEl.ownerDocument && composerEl.ownerDocument !== document);
}

function viewFor(el) {
  return el?.ownerDocument?.defaultView || window;
}

function resetInputHeight() {
  if (!inputEl) return;
  if (composerIsDetached() || composerResized) {
    inputEl.style.height = '';
    inputEl.style.maxHeight = '';
    return;
  }
  inputEl.style.height = DEFAULT_INPUT_HEIGHT;
}
let streamPollTimer = null;
let streamPollStableCount = 0;
let sessionWatchTimer = null;
let lastSyncedHistorySignature = '';
let externalSessionRunId = null;
let lastSessionSyncAt = 0;
let syncHistoryChain = Promise.resolve();
const SESSION_WATCH_MS = 800;
const SESSION_SYNC_MIN_MS = 3000;



function renderMessageFilesHtml(files) {
  if (!Array.isArray(files) || files.length === 0) return '';
  const items = files.map((file) => {
    const name = escapeHtml(file.name || '未命名文件');
    const size = file.size ? `<span class="msg-file-size">${escapeHtml(formatFileSize(file.size))}</span>` : '';
    return `<div class="msg-file"><span class="msg-file-name">📄 ${name}</span>${size}</div>`;
  }).join('');
  return `<div class="msg-files">${items}</div>`;
}

function getQuotePreviewLine(text) {
  const line = String(text || '').split(/\r?\n/).find((entry) => entry.trim()) || '';
  const trimmed = line.trim();
  if (!trimmed) return '';
  if (trimmed.length <= 96) return trimmed;
  return `${trimmed.slice(0, 96)}…`;
}

function getActiveMessages() {
  if (contextMenuSource === 'meeting' && window.MeetingView?.getMessages) {
    return window.MeetingView.getMessages();
  }
  return messages;
}

function getMeetingMessagesEl() {
  return document.getElementById('meeting-messages');
}

// 离开底部后停住；滚回底部或点「回到最新」才继续跟随输出。
const SCROLL_BOTTOM_SLOP = 2;
const scrollBottomBtn = document.getElementById('scroll-bottom-btn');
const scrollPinned = new WeakMap();
let suppressScrollPinUpdate = 0;

function activeMessageList() {
  if (window.MeetingView?.isVisible?.()) return getMeetingMessagesEl();
  return messagesEl;
}

function isMessageListPinned(el) {
  if (!el) return true;
  return scrollPinned.get(el) !== false;
}

function isMessageListNearBottom(el) {
  if (!el) return true;
  return el.scrollHeight - el.clientHeight - el.scrollTop <= SCROLL_BOTTOM_SLOP;
}

function positionScrollBottomButton() {
  if (!scrollBottomBtn) return;
  const meeting = window.MeetingView?.isVisible?.() === true;
  const footer = meeting
    ? document.getElementById('meeting-toolbar')
    : (composerIsDetached() ? null : composerEl);
  let height = footer && !footer.hidden ? footer.offsetHeight : 0;
  const activity = document.getElementById('run-activity');
  if (!meeting && activity && !activity.hidden) height += activity.offsetHeight;
  scrollBottomBtn.style.bottom = `${height + 12}px`;
}

function syncScrollBottomButton() {
  positionScrollBottomButton();
  if (!scrollBottomBtn) return;
  const el = activeMessageList();
  const show = Boolean(el) && !isMessageListPinned(el);
  scrollBottomBtn.hidden = !show;
}

function pinMessageList(el) {
  if (!el) return;
  scrollPinned.set(el, true);
  const apply = () => {
    if (!el.isConnected || scrollPinned.get(el) === false) return;
    suppressScrollPinUpdate += 1;
    el.scrollTop = el.scrollHeight;
    el.dataset.pinScrollTop = String(el.scrollTop);
    suppressScrollPinUpdate -= 1;
  };
  apply();
  requestAnimationFrame(() => {
    apply();
    syncScrollBottomButton();
  });
  syncScrollBottomButton();
}

function markMessageListPinned(el) {
  if (!el) return;
  scrollPinned.set(el, true);
}

function settleMessageListScroll(el, { prevScrollTop = 0, preserveScroll = false, scrollToBottom = false } = {}) {
  if (!el) return;
  if (scrollToBottom) {
    pinMessageList(el);
    return;
  }
  if (preserveScroll || !isMessageListPinned(el)) {
    suppressScrollPinUpdate += 1;
    el.scrollTop = prevScrollTop;
    el.dataset.pinScrollTop = String(el.scrollTop);
    suppressScrollPinUpdate -= 1;
    syncScrollBottomButton();
    return;
  }
  pinMessageList(el);
}

function onMessageListScroll(el) {
  if (!el || suppressScrollPinUpdate > 0) return;
  const previous = Number(el.dataset.pinScrollTop);
  const next = el.scrollTop;
  const movedDown = Number.isFinite(previous) && next > previous + 0.5;
  if (!isMessageListNearBottom(el)) {
    scrollPinned.set(el, false);
  } else if (isMessageListPinned(el) || movedDown) {
    scrollPinned.set(el, true);
  }
  el.dataset.pinScrollTop = String(next);
  syncScrollBottomButton();
  paintOlderHistoryIfNeeded(el);
}

function bindMessageListScrollPin(el) {
  if (!el || el.dataset.scrollPinBound === '1') return;
  el.dataset.scrollPinBound = '1';
  el.addEventListener('wheel', (event) => {
    if (messageContextMenuJitterWindow()) return;
    if (event.deltaY >= -1) return;
    if (Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    if (el.scrollHeight <= el.clientHeight + 1) return;
    const before = el.scrollTop;
    scrollPinned.set(el, false);
    syncScrollBottomButton();
    requestAnimationFrame(() => {
      if (scrollPinned.get(el) !== false) return;
      if (el.scrollTop >= before - 0.5 && isMessageListNearBottom(el)) {
        scrollPinned.set(el, true);
        syncScrollBottomButton();
      }
    });
  }, { passive: true });
  el.addEventListener('scroll', () => onMessageListScroll(el), { passive: true });
  el.addEventListener('wheel', (event) => {
    if (!messageContextMenuJitterWindow()) return;
    if (Math.abs(event.deltaY) >= 48 || Math.abs(event.deltaX) >= 48) return;
    event.preventDefault();
  }, { passive: false });
  el.addEventListener('load', (event) => {
    if (event.target?.tagName !== 'IMG') return;
    if (isMessageListPinned(el)) pinMessageList(el);
  }, true);
}

bindMessageListScrollPin(messagesEl);
bindMessageListScrollPin(getMeetingMessagesEl());

if (scrollBottomBtn) {
  scrollBottomBtn.addEventListener('mousedown', (event) => {
    event.preventDefault();
  });
  scrollBottomBtn.addEventListener('click', () => {
    pinMessageList(activeMessageList());
  });
}

window.addEventListener('resize', () => {
  const el = activeMessageList();
  if (el && isMessageListPinned(el) && !isMessageListNearBottom(el)) pinMessageList(el);
  else syncScrollBottomButton();
});

if (typeof ResizeObserver !== 'undefined') {
  const footerResizeObserver = new ResizeObserver(() => {
    const el = activeMessageList();
    if (el && isMessageListPinned(el) && !isMessageListNearBottom(el)) pinMessageList(el);
    else syncScrollBottomButton();
  });
  if (composerEl) footerResizeObserver.observe(composerEl);
  const runActivityForScroll = document.getElementById('run-activity');
  if (runActivityForScroll) footerResizeObserver.observe(runActivityForScroll);
  const meetingToolbarForScroll = document.getElementById('meeting-toolbar');
  if (meetingToolbarForScroll) footerResizeObserver.observe(meetingToolbarForScroll);
}

window.QiziShellScroll = {
  settle: settleMessageListScroll,
  pin: pinMessageList,
  syncButton: syncScrollBottomButton,
};

function renderActiveMessageView(options = {}) {
  if (contextMenuSource === 'meeting' || (multiSelectMode && window.MeetingView?.isVisible?.())) {
    window.MeetingView?.render?.(options);
    return;
  }
  if (!window.MeetingView?.isVisible?.()) render(options);
}

function buildMessageRow(index, options = {}) {
  const m = messages[index];
  const row = document.createElement('div');
  row.className = 'msg ' + m.who;
  row.dataset.msgIndex = String(index);
  if (m.id) row.dataset.msgId = String(m.id);
  if (m.runId != null) row.dataset.runId = String(m.runId);
  row.innerHTML = `
    ${renderMessageAvatarHtml(m.who)}
    <div class="msg-content">
      <div class="msg-bubble"></div>
      <div class="msg-meta">${messageClockLabel(m)}${m.queued ? ' · 排队中' : (m.streaming ? ' · 输入中…' : '')}</div>
    </div>
    ${renderMessageSelectCheckHtml(index)}
  `;
  const content = renderMessageBubbleContent(m, index, options);
  const bubble = row.querySelector('.msg-bubble');
  bubble.innerHTML = content.html;
  if (content.deferMarkdown) row.dataset.mdDeferred = '1';
  else window.QiziCodeBlocks?.decorate(bubble);
  return row;
}

function splitMarkdownPieces(text) {
  const parts = [];
  let rest = String(text || '');
  const limit = 6000;
  while (rest.length > limit) {
    let cut = rest.lastIndexOf('\n\n', limit);
    if (cut < limit * 0.4) cut = rest.lastIndexOf('\n', limit);
    if (cut < limit * 0.4) cut = limit;
    parts.push(rest.slice(0, cut));
    rest = rest.slice(cut).replace(/^\n+/, '');
  }
  if (rest) parts.push(rest);
  return parts;
}

const deferredMarkdownHtml = new WeakMap();

function upgradeDeferredMarkdown(epoch) {
  if (epoch !== renderEpoch || !messagesEl) return;
  const row = messagesEl.querySelector('[data-md-deferred="1"]');
  if (!row) return;
  const index = Number(row.dataset.msgIndex);
  const message = messages[index];
  const holder = row.querySelector('.msg-large-text');
  if (!message || !holder) {
    delete row.dataset.mdDeferred;
    deferredMarkdownHtml.delete(row);
    return;
  }
  const text = message.who === 'me' ? getUserMessageDisplayText(message) : String(message.text || '');
  const pieces = splitMarkdownPieces(text);
  const piece = Number(row.dataset.mdPiece || '0');
  if (piece >= pieces.length) {
    delete row.dataset.mdDeferred;
    deferredMarkdownHtml.delete(row);
    return;
  }
  const html = `${deferredMarkdownHtml.get(row) || ''}${parseMarkdown(wrapInlineEmojisForHtml(pieces[piece]), { breaks: true })}`;
  deferredMarkdownHtml.set(row, html);
  const next = piece + 1;
  row.dataset.mdPiece = String(next);
  if (next >= pieces.length) {
    holder.outerHTML = html;
    const bubble = row.querySelector('.msg-bubble');
    if (bubble) window.QiziCodeBlocks?.decorate(bubble);
    delete row.dataset.mdDeferred;
    delete row.dataset.mdPiece;
    deferredMarkdownHtml.delete(row);
  }
  requestAnimationFrame(() => upgradeDeferredMarkdown(epoch));
}

let abortEchoRunId = null;

function plainBubbleText(msg) {
  if (!msg) return '';
  const raw = msg.who === 'me' ? (getUserMessageDisplayText(msg) || msg.text) : msg.text;
  return normalizeUserMessagePlainText(raw);
}

function isUnconfirmedUserSend(msg) {
  return msg?.who === 'me' && msg.pendingSend === true && !msg.serverId;
}

// 停止时本地刚发出的气泡和网关补上的同一条会叠在一起。这里只拿掉这一次多出来的，已落库的两条相同消息不动。
function removeStopTimeDuplicate(runId) {
  let latestUserIndex = -1;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    if (messages[i]?.who === 'me') {
      latestUserIndex = i;
      break;
    }
  }
  if (latestUserIndex < 0) return;
  const latest = messages[latestUserIndex];
  const latestText = plainBubbleText(latest);
  const drop = new Set();

  const assistantEcho = (msg) => {
    if (!msg || msg.who !== 'them' || isToolTimelineMessage(msg)) return false;
    if (runId != null && msg.runId != null && !runIdsMatch(msg.runId, runId)) return false;
    const text = plainBubbleText(msg);
    return !text || (Boolean(latestText) && text === latestText);
  };

  for (let i = messages.length - 1; i > latestUserIndex; i -= 1) {
    const msg = messages[i];
    if (msg?.who === 'me' && latestText && plainBubbleText(msg) === latestText) {
      if (isUnconfirmedUserSend(msg) || isUnconfirmedUserSend(latest)) {
        drop.add(isUnconfirmedUserSend(latest) && !isUnconfirmedUserSend(msg) ? latestUserIndex : i);
      }
      continue;
    }
    if (runId != null && assistantEcho(msg)) drop.add(i);
  }

  if (latestText) {
    for (let i = latestUserIndex - 1; i >= 0; i -= 1) {
      const msg = messages[i];
      if (!msg || isToolTimelineMessage(msg)) continue;
      if (msg.who === 'them') {
        if (runId != null && assistantEcho(msg)) {
          drop.add(i);
          continue;
        }
        if (plainBubbleText(msg) && plainBubbleText(msg) !== latestText) break;
        continue;
      }
      if (msg.who !== 'me') continue;
      if (plainBubbleText(msg) !== latestText) break;
      if (isUnconfirmedUserSend(msg) || isUnconfirmedUserSend(latest)) {
        drop.add(isUnconfirmedUserSend(latest) && !isUnconfirmedUserSend(msg) ? latestUserIndex : i);
      }
      break;
    }
  }

  if (!drop.size) return;
  const indexes = [...drop].sort((a, b) => b - a);
  for (const index of indexes) messages.splice(index, 1);
}

function messageRowPlanEntry(msg, index) {
  const stable = msg?.id
    ? `id:${msg.id}`
    : (msg?.serverId
      ? `sid:${msg.serverId}`
      : `i:${index}:${msg?.who || ''}:${msg?.sentAtMs || ''}:${msg?.runId || ''}`);
  const content = [
    msg?.who || '',
    msg?.streaming ? 1 : 0,
    msg?.queued ? 1 : 0,
    msg?.selected ? 1 : 0,
    String(msg?.text || '').length,
    String(msg?.text || '').slice(-24),
    msg?.stopReason || '',
  ].join('|');
  return { stable, content };
}

function planMessageRender(prev, next) {
  if (!prev || prev.sessionKey !== next.sessionKey || prev.multi !== next.multi) return 'rebuild';
  const a = prev.rows || [];
  const b = next.rows || [];
  if (!a.length || !b.length) return 'rebuild';
  const same = (left, right) => left.stable === right.stable && left.content === right.content;
  if (b.length === a.length && prev.rangeStart === next.rangeStart) {
    for (let i = 0; i < a.length - 1; i += 1) {
      if (!same(a[i], b[i])) return 'rebuild';
    }
    if (a[a.length - 1].stable !== b[b.length - 1].stable) return 'rebuild';
    return a[a.length - 1].content === b[b.length - 1].content ? 'unchanged' : 'tail';
  }
  if (b.length === a.length + 1 && prev.rangeStart === next.rangeStart) {
    for (let i = 0; i < a.length; i += 1) {
      if (!same(a[i], b[i])) return 'rebuild';
    }
    return 'append';
  }
  if (b.length === a.length && next.rangeStart === prev.rangeStart + 1 && a.length > 1) {
    for (let i = 1; i < a.length; i += 1) {
      if (!same(a[i], b[i - 1])) return 'rebuild';
    }
    return 'slide';
  }
  return 'rebuild';
}

let renderedMessagePlan = null;

function render(options = {}) {
  renderDraftCapsule();
  if (window.MeetingView?.isVisible?.()) return;
  if (!messagesEl) return;
  if (!busy || abortEchoRunId != null) removeStopTimeDuplicate(abortEchoRunId);
  const prevScrollTop = messagesEl.scrollTop;
  const wasPinned = isMessageListPinned(messagesEl);
  const wasNearBottom = isMessageListNearBottom(messagesEl);
  const anchorIndex = Number(messagesEl.querySelector('.msg[data-msg-index]')?.dataset?.msgIndex);
  normalizeStreamingFlags();
  if (messages.length === 0) {
    renderEpoch += 1;
    renderedMessagePlan = null;
    historyPaint = null;
    messagesEl.innerHTML = '<div class="msg-hint">还没有消息，发个试试 👋</div>';
    settleMessageListScroll(messagesEl, {
      prevScrollTop,
      preserveScroll: options.preserveScroll === true,
      scrollToBottom: options.scrollToBottom === true || options.preserveScroll !== true,
    });
    return;
  }
  const visible = [];
  for (let i = 0; i < messages.length; i += 1) {
    if (!isToolTimelineMessage(messages[i])) visible.push(i);
  }
  if (visible.length === 0) {
    renderEpoch += 1;
    renderedMessagePlan = null;
    historyPaint = null;
    messagesEl.innerHTML = '<div class="msg-hint">还没有消息，发个试试 👋</div>';
    return;
  }
  const tailCount = 48;
  const followTail = options.scrollToBottom === true
    || (options.preserveScroll !== true && wasPinned);
  let rangeStart = 0;
  if (followTail) {
    rangeStart = Math.max(0, visible.length - tailCount);
  } else if (Number.isInteger(anchorIndex) && anchorIndex >= 0) {
    const at = visible.indexOf(anchorIndex);
    rangeStart = at >= 0 ? at : Math.max(0, visible.length - tailCount);
  }
  const stayAtBottom = followTail || (options.preserveScroll === true && wasPinned && wasNearBottom);
  const rows = visible.slice(rangeStart).map((index) => messageRowPlanEntry(messages[index], index));
  const nextPlan = {
    sessionKey: currentSessionKey,
    multi: multiSelectMode === true,
    rangeStart,
    rows,
  };
  const reuseMode = planMessageRender(renderedMessagePlan, nextPlan);
  const domRows = messagesEl.querySelectorAll(':scope > .msg').length;
  const canReuse = reuseMode !== 'rebuild'
    && renderedMessagePlan
    && domRows === renderedMessagePlan.rows.length;
  if (canReuse) {
    if (reuseMode === 'slide') {
      const first = messagesEl.querySelector(':scope > .msg');
      if (first) first.remove();
    }
    if (reuseMode === 'tail' || reuseMode === 'slide') {
      const last = messagesEl.querySelector(':scope > .msg:last-child');
      if (reuseMode === 'tail' && last) last.remove();
    }
    if (reuseMode === 'append' || reuseMode === 'tail' || reuseMode === 'slide') {
      const index = visible[visible.length - 1];
      try {
        messagesEl.appendChild(buildMessageRow(index));
      } catch (e) {
        console.error('render error:', e);
      }
    }
    renderedMessagePlan = nextPlan;
    if (historyPaint && reuseMode === 'slide' && historyPaint.cursor === rangeStart - 1) {
      historyPaint.cursor = rangeStart;
    }
    settleMessageListScroll(messagesEl, {
      prevScrollTop,
      preserveScroll: !stayAtBottom,
      scrollToBottom: stayAtBottom,
    });
    if (reuseMode !== 'unchanged') requestAnimationFrame(() => upgradeDeferredMarkdown(renderEpoch));
    return;
  }
  renderEpoch += 1;
  const epoch = renderEpoch;
  const paintIndexes = (indexes) => {
    const frag = document.createDocumentFragment();
    for (const index of indexes) {
      try {
        frag.appendChild(buildMessageRow(index));
      } catch (e) {
        console.error('render error:', e);
      }
    }
    return frag;
  };
  suppressScrollPinUpdate += 1;
  messagesEl.innerHTML = '';
  suppressScrollPinUpdate -= 1;
  renderedMessagePlan = nextPlan;
  messagesEl.appendChild(paintIndexes(visible.slice(rangeStart)));
  settleMessageListScroll(messagesEl, {
    prevScrollTop,
    preserveScroll: !stayAtBottom,
    scrollToBottom: stayAtBottom,
  });
  requestAnimationFrame(() => upgradeDeferredMarkdown(epoch));
  historyPaint = rangeStart === 0 ? null : {
    epoch,
    cursor: rangeStart,
    paint(count) {
      if (this.epoch !== renderEpoch || this.cursor <= 0 || !messagesEl) return;
      const from = Math.max(0, this.cursor - count);
      const pinned = isMessageListPinned(messagesEl);
      const prevHeight = messagesEl.scrollHeight;
      const top = messagesEl.scrollTop;
      messagesEl.insertBefore(paintIndexes(visible.slice(from, this.cursor)), messagesEl.firstChild);
      if (pinned) pinMessageList(messagesEl);
      else messagesEl.scrollTop = top + (messagesEl.scrollHeight - prevHeight);
      this.cursor = from;
    },
  };
}

function paintOlderHistoryIfNeeded(el) {
  if (el !== messagesEl || !historyPaint || historyPaint.cursor <= 0) return;
  if (isMessageListPinned(el)) return;
  if (el.scrollHeight <= el.clientHeight + 40) return;
  if (el.scrollTop > 80) return;
  historyPaint.paint(24);
}

function getMessageAuthorLabel(msg) {
  if (!msg) return '未知';
  if (contextMenuSource === 'meeting') {
    if (msg.speakerLabel === '任务书') return '任务书';
    if (msg.speakerLabel) return msg.speakerLabel;
    if (msg.who === 'me') return '主持';
    if (msg.speakerAgentId) return msg.speakerAgentId;
    return 'Agent';
  }
  if (msg.who === 'me') return LOCAL_USER_LABEL;
  return formatAgentLabel(getCurrentAgentInfo());
}

function extractQuoteTextFromMessage(msg) {
  if (!msg) return '';
  if (contextMenuSource === 'meeting') {
    return String(msg.text || '').trim();
  }
  const forwardRef = resolveMessageForwardRef(msg);
  if (forwardRef?.text) {
    const body = String(forwardRef.text).trim();
    const comment = String(getUserMessageDisplayText(msg) || '').trim();
    if (comment && comment !== body) return `${body}\n\n${comment}`;
    return body;
  }
  const { plainText } = renderMessageContent(msg.text || '');
  let body = plainText.trim();
  if (!body && Array.isArray(msg.images) && msg.images.length > 0) {
    body = '（图片）';
  }
  if (!body && Array.isArray(msg.files) && msg.files.length > 0) {
    body = msg.files.map((file) => file.name).filter(Boolean).join('、') || '（附件）';
  }
  return body;
}

function buildClientReplyToMeta(ref) {
  const author = ref?.authorLabel || '未知';
  const role = ref?.who === 'me' ? 'user' : 'assistant';
  const time = resolveMessageOriginalSentTime(ref)
    || (typeof ref?.time === 'string' && ref.time.trim() ? formatGatewayEnvelopeTime(ref.time) : '');
  return {
    label: author,
    role,
    time,
  };
}

function formatQuoteForAgent(quote, userText) {
  const quotedBody = String(quote?.text || '').trim();
  const replyTo = buildClientReplyToMeta(quote);
  const meta = {
    label: replyTo.label,
    role: replyTo.role,
    kind: 'quoted-message',
    replyTo,
  };
  const parts = [
    'Sender (untrusted metadata):',
    '```json',
    JSON.stringify(meta),
    '```',
    '',
    '【引用开始】',
    quotedBody,
    '【引用结束】',
  ];
  const tail = String(userText || '').trim();
  if (tail) {
    parts.push('', '【回复】', tail);
  }
  return parts.join('\n');
}

function formatOutboundUserText(userMsg) {
  const typed = String(userMsg?.text || '').trim();
  if (userMsg?.quote) {
    return formatQuoteForAgent(userMsg.quote, typed);
  }
  return typed;
}

function parseSenderMetadataFromOutbound(body) {
  let authorLabel = '未知';
  let who = 'them';
  let time = '';
  const metaMatch = String(body || '').match(/Sender \(untrusted metadata\):\s*```json\s*([\s\S]*?)\s*```/);
  if (metaMatch) {
    try {
      const meta = JSON.parse(metaMatch[1]);
      const replyTo = meta.replyTo && typeof meta.replyTo === 'object' ? meta.replyTo : null;
      if (typeof replyTo?.label === 'string' && replyTo.label.trim()) {
        authorLabel = replyTo.label.trim();
      } else if (typeof meta.label === 'string' && meta.label.trim()) {
        authorLabel = meta.label.trim();
      }
      if (replyTo?.role === 'user' || meta.role === 'user') who = 'me';
      else if (replyTo?.role === 'assistant' || meta.role === 'assistant') who = 'them';
      if (typeof replyTo?.time === 'string' && replyTo.time.trim()) {
        time = replyTo.time.trim();
      } else if (typeof meta.time === 'string' && meta.time.trim()) {
        time = meta.time.trim();
      }
    } catch {
      // ignore malformed metadata
    }
  }
  return { authorLabel, who, time };
}

const QUOTE_START_MARKER = '【引用开始】';
const QUOTE_END_MARKER = '【引用结束】';
const FORWARD_START_MARKER = '【转发开始】';
const FORWARD_END_MARKER = '【转发结束】';

function extractMarkedBlock(body, startMarker, endMarker) {
  const text = String(body || '');
  const startIdx = text.indexOf(startMarker);
  if (startIdx < 0) return null;
  const contentStart = startIdx + startMarker.length;
  const endIdx = text.lastIndexOf(endMarker);
  if (endIdx < contentStart) return null;
  return {
    content: text.slice(contentStart, endIdx).trim(),
    endIdx,
    endMarkerLength: endMarker.length,
  };
}

function parseStoredQuoteMessage(text) {
  const body = String(text || '');
  const block = extractMarkedBlock(body, QUOTE_START_MARKER, QUOTE_END_MARKER);
  if (!block) return null;

  const { authorLabel, who, time } = parseSenderMetadataFromOutbound(body);

  let reply = '';
  const afterBlock = block.endIdx + block.endMarkerLength;
  const replyMarker = body.indexOf('【回复】', afterBlock);
  if (replyMarker >= 0) {
    reply = body.slice(replyMarker + '【回复】'.length).trim();
  }

  return {
    reply,
    quote: {
      who,
      authorLabel,
      text: block.content,
      time,
    },
  };
}

function parseStoredForwardMessage(text) {
  const body = String(text || '');
  const block = extractMarkedBlock(body, FORWARD_START_MARKER, FORWARD_END_MARKER);
  if (!block) return null;

  const { authorLabel, who, time } = parseSenderMetadataFromOutbound(body);

  let comment = '';
  const afterBlock = block.endIdx + block.endMarkerLength;
  const commentMarker = body.indexOf('【留言】', afterBlock);
  if (commentMarker >= 0) {
    comment = body.slice(commentMarker + '【留言】'.length).trim();
  }

  return {
    comment,
    forward: {
      who,
      authorLabel,
      text: block.content,
      time,
    },
  };
}

function extractReplyTextFromOutbound(text) {
  const parsed = parseStoredQuoteMessage(text);
  if (parsed) return parsed.reply;
  return String(text || '');
}

function extractCommentTextFromForwardOutbound(text) {
  const parsed = parseStoredForwardMessage(text);
  if (parsed) return parsed.comment;
  return String(text || '');
}

function resolveMessageForwardRef(m) {
  if (!m || m.who !== 'me') return null;
  if (m.forward?.text) return m.forward;
  return parseStoredForwardMessage(m.text)?.forward || null;
}

function getUserMessageDisplayText(m) {
  if (!m || m.who !== 'me') return m?.text || '';
  if (m.forward) {
    const raw = String(m.text || '').trim();
    if (raw.includes('【转发开始】')) return extractCommentTextFromForwardOutbound(raw);
    return m.text || '';
  }
  if (m.quote) {
    const raw = String(m.text || '').trim();
    if (raw.includes('【引用开始】')) return extractReplyTextFromOutbound(raw);
    return m.text || '';
  }
  const forwardParsed = parseStoredForwardMessage(m.text);
  if (forwardParsed?.forward) return forwardParsed.comment;
  const parsed = parseStoredQuoteMessage(m.text);
  if (parsed?.quote) return parsed.reply;
  return m.text || '';
}

function normalizeUserMessageRecord(msg, localFallback = null) {
  const base = { ...msg, streaming: false };
  if (base.who !== 'me') return base;

  if (localFallback?.forward) {
    const serverBody = String(
      base.forward?.text
      || parseStoredForwardMessage(base.text)?.forward?.text
      || '',
    ).trim();
    const localBody = String(localFallback.forward.text || '').trim();
    // 同一套会议预设的留言每天相同，不能用旧本地转发盖住今天的结论
    if (!serverBody || serverBody === localBody) {
      return {
        ...base,
        forward: localFallback.forward,
        text: localFallback.text ?? extractCommentTextFromForwardOutbound(base.text),
        images: localFallback.images ?? base.images,
        files: localFallback.files ?? base.files,
        time: localFallback.time || base.time,
        runId: localFallback.runId ?? base.runId,
      };
    }
  }

  if (localFallback?.quote) {
    return {
      ...base,
      quote: localFallback.quote,
      text: localFallback.text ?? extractReplyTextFromOutbound(base.text),
      images: localFallback.images ?? base.images,
      files: localFallback.files ?? base.files,
      time: localFallback.time || base.time,
      runId: localFallback.runId ?? base.runId,
    };
  }

  const forwardParsed = parseStoredForwardMessage(base.text);
  if (forwardParsed?.forward) {
    return {
      ...base,
      forward: forwardParsed.forward,
      text: forwardParsed.comment,
    };
  }

  const parsed = parseStoredQuoteMessage(base.text);
  if (parsed?.quote) {
    return {
      ...base,
      quote: parsed.quote,
      text: parsed.reply,
    };
  }

  if (String(base.text || '').includes('【转发开始】')) {
    return { ...base, text: extractCommentTextFromForwardOutbound(base.text) };
  }

  if (String(base.text || '').includes('【引用开始】')) {
    return { ...base, text: extractReplyTextFromOutbound(base.text) };
  }

  const plain = normalizeUserMessagePlainText(base.text);
  if (plain && plain !== String(base.text || '').trim()) {
    return { ...base, text: plain };
  }

  return base;
}

function normalizeUserMessagePlainText(text) {
  let body = String(text || '');
  if (typeof MessageTimeApi.stripSenderUntrustedMetadata === 'function') {
    body = MessageTimeApi.stripSenderUntrustedMetadata(body);
  } else {
    body = body.replace(/^Sender \(untrusted metadata\):\s*```json[\s\S]*?```\s*/m, '').trim();
  }
  if (typeof MessageTimeApi.stripLeadingEnvelopeTimestamp === 'function') {
    body = MessageTimeApi.stripLeadingEnvelopeTimestamp(body);
  }

  const forwardParsed = parseStoredForwardMessage(body);
  if (forwardParsed?.forward) return String(forwardParsed.comment || '').trim();

  const quoteParsed = parseStoredQuoteMessage(body);
  if (quoteParsed?.quote) return String(quoteParsed.reply || '').trim();

  if (body.includes('【转发开始】')) return extractCommentTextFromForwardOutbound(body);
  if (body.includes('【引用开始】')) return extractReplyTextFromOutbound(body);

  return body.trim();
}

function userMessageTextsMatch(aText, bText) {
  const at = normalizeUserMessagePlainText(aText);
  const bt = normalizeUserMessagePlainText(bText);
  return Boolean(at && bt && at === bt);
}

/** 同一条 user 消息（双写/归档重复），不是「用户又发了一次相同内容」 */
function messageIsForward(msg) {
  if (!msg || msg.who !== 'me') return false;
  if (msg.forward?.text) return true;
  return isForwardLikeUserText(msg.text);
}

function userMessagesSameEvent(a, b) {
  if (!a || !b || a.who !== 'me' || b.who !== 'me') return false;
  if (a.serverId && b.serverId) return a.serverId === b.serverId;
  if (messageIsForward(a) || messageIsForward(b)) {
    return historyForwardFingerprintsMatch(a, b);
  }
  const aMs = a.sentAtMs;
  const bMs = b.sentAtMs;
  if (userMessageTextsMatch(a.text, b.text)) {
    if (aMs != null && bMs != null) {
      if (aMs === bMs) return true;
      return Math.abs(aMs - bMs) < 2000;
    }
    return false;
  }
  // 纯图片消息正文是空的。空正文配不上 userMessageTextsMatch，
  // 同步就会把同一条（连同图片）再追加一遍。时间戳相同才算同一条。
  const aText = normalizeUserMessagePlainText(a.text);
  const bText = normalizeUserMessagePlainText(b.text);
  return !aText && !bText && aMs != null && bMs != null && aMs === bMs;
}

function userMessagesEquivalent(a, b) {
  return userMessagesSameEvent(a, b);
}

function findLocalUserMessageForServer(server, localList) {
  const serverText = String(server?.text || '').trim();
  const serverIsForward = messageIsForward(server);
  if (!serverText && !serverIsForward) return null;
  const serverParsed = parseStoredQuoteMessage(serverText);
  const serverReply = serverParsed?.reply ?? serverText;

  for (const candidate of localList) {
    if (candidate.who !== 'me') continue;
    if (serverIsForward || messageIsForward(candidate)) {
      if (historyForwardFingerprintsMatch(candidate, server)) return candidate;
      continue;
    }
    if (candidate.quote) {
      const outbound = formatQuoteForAgent(candidate.quote, candidate.text || '').trim();
      if (serverText === outbound || serverReply === String(candidate.text || '').trim()) {
        return candidate;
      }
      continue;
    }
    const localText = String(candidate.text || '').trim();
    const serverPlain = normalizeUserMessagePlainText(serverText);
    const localPlain = normalizeUserMessagePlainText(localText);
    if (localPlain && serverPlain && localPlain === serverPlain) {
      return candidate;
    }
    if (localText && (localText === serverText || localText === serverReply)) {
      return candidate;
    }
  }
  return null;
}

function quoteNeedsExpandToggle(text) {
  const body = String(text || '');
  const lines = body.split(/\r?\n/);
  if (lines.length > 3) return true;
  return body.length > 120 || lines.some((line) => line.length > 42);
}

function renderQuoteRefHtml(quote, msgIndex) {
  if (!quote?.text) return '';
  const author = escapeHtml(quote.authorLabel || '未知');
  const fullText = escapeHtml(quote.text);
  const quoteKey = String(msgIndex);
  const needsToggle = quoteNeedsExpandToggle(quote.text);
  const toggleBtn = needsToggle
    ? `<button type="button" class="msg-quote-toggle" data-quote-key="${quoteKey}" aria-expanded="false" aria-label="展开引用">▼</button>`
    : '';
  const collapsedClass = needsToggle ? ' is-collapsed' : '';
  return `<div class="msg-quote-card${collapsedClass}" data-quote-key="${quoteKey}"><div class="msg-quote-author">${author}</div><div class="msg-quote-body"><div class="msg-quote-text">${fullText}</div>${toggleBtn}</div></div>`;
}

function toggleQuoteCard(card, btn) {
  if (!card || !btn) return;
  const expanding = card.classList.contains('is-collapsed');
  if (expanding) {
    card.classList.remove('is-collapsed');
    btn.textContent = '▲';
    btn.setAttribute('aria-expanded', 'true');
    btn.setAttribute('aria-label', '收起引用');
  } else {
    card.classList.add('is-collapsed');
    btn.textContent = '▼';
    btn.setAttribute('aria-expanded', 'false');
    btn.setAttribute('aria-label', '展开引用');
  }
}

function renderMeetingComposerQuote() {
  if (!meetingComposerQuoteEl || !meetingComposerQuoteTextEl) return;
  if (!meetingOwnerQuote?.text) {
    meetingComposerQuoteEl.hidden = true;
    meetingComposerQuoteTextEl.textContent = '';
    window.MeetingView?.syncOwnerSendBtn?.();
    return;
  }
  const preview = getQuotePreviewLine(meetingOwnerQuote.text);
  meetingComposerQuoteTextEl.textContent = `${meetingOwnerQuote.authorLabel}：${preview}`;
  meetingComposerQuoteEl.hidden = false;
  window.MeetingView?.syncOwnerSendBtn?.();
}

function clearMeetingOwnerQuote() {
  meetingOwnerQuote = null;
  renderMeetingComposerQuote();
}

function showMeetingQuoteSavedModal() {
  if (meetingQuoteSavedModal) meetingQuoteSavedModal.hidden = false;
}

function hideMeetingQuoteSavedModal() {
  if (meetingQuoteSavedModal) meetingQuoteSavedModal.hidden = true;
}

function renderComposerQuote() {
  if (!composerQuoteEl || !composerQuoteTextEl) return;
  if (!pendingQuote?.text) {
    composerQuoteEl.hidden = true;
    composerQuoteTextEl.textContent = '';
    updateComposerSendBtn();
    return;
  }
  const preview = getQuotePreviewLine(pendingQuote.text);
  composerQuoteTextEl.textContent = `${pendingQuote.authorLabel}：${preview}`;
  composerQuoteEl.hidden = false;
  updateComposerSendBtn();
}

function clearPendingQuote() {
  pendingQuote = null;
  renderComposerQuote();
  updateComposerSendBtn();
}

function setPendingQuoteFromMessage(msg) {
  const text = extractQuoteTextFromMessage(msg);
  if (!text) {
    setStatus('该消息没有可引用的文字', 'error');
    return false;
  }
  const quote = {
    who: msg.who,
    authorLabel: getMessageAuthorLabel(msg),
    text,
    time: resolveMessageOriginalSentTime(msg),
    sentAtMs: msg.sentAtMs,
    sentTime: msg.sentTime,
  };
  const inMeeting = window.MeetingView?.isVisible?.();
  const liveMeeting = inMeeting && window.MeetingView?.isLiveViewing?.();
  if (liveMeeting) {
    meetingOwnerQuote = quote;
    renderMeetingComposerQuote();
    window.MeetingView?.prepareComposerForQuote?.();
    return true;
  }
  pendingQuote = quote;
  renderComposerQuote();
  if (inMeeting) {
    showMeetingQuoteSavedModal();
    return true;
  }
  inputEl?.focus();
  return true;
}





































async function openMeetingSetupForDraft(draft) {
  const text = String(draft || '').trim();
  if (!text) {
    setStatus('该消息没有可用内容', 'error');
    return;
  }
  hideMessageContextMenu();
  let agents = [...agentCatalog.values()];
  if (agents.length === 0) {
    try {
      const result = await window.qizi.listAgents();
      if (result?.ok) {
        rememberShellMainKey(result);
        applyAgentCatalog(result.agents);
        agents = result.agents || [];
      }
    } catch {
      // ignore
    }
  }
  if (window.MeetingUI?.openSetup) {
    window.MeetingUI.openSetup(agents, { draft: text });
  }
}

async function openMeetingSetupForMessage(msg) {
  if (!msg) return;
  await openMeetingSetupForDraft(getMessageSelectableText(msg));
}

async function openMeetingFromMessage(index) {
  await openMeetingSetupForMessage(getActiveMessages()[index]);
}

async function openCopyEditFromMessage(index) {
  const msg = getActiveMessages()[index];
  const text = getMessageSelectableText(msg);
  hideMessageContextMenu();
  if (!text) {
    setStatus('该消息没有可编辑的文字', 'error');
    return;
  }
  const result = await window.qizi.openCopyEdit({
    text,
    sessionKey: currentSessionKey,
    agentLabel: formatAgentLabel(getCurrentAgentInfo()),
  });
  if (result?.ok === false) setStatus(result.error || '打不开文案修订', 'error');
}

function visibleCopyEditDrafts() {
  return copyEditDrafts
    .filter((draft) => draft.sessionKey === currentSessionKey)
    .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
}

// 中文按 2 个字符宽度算，15 个汉字约等于 30 个英文字符。
function clipDraftPreview(text) {
  const source = String(text || '').replace(/\s+/g, ' ').trim();
  let width = 0;
  let out = '';
  for (const ch of source) {
    const w = /[\u2e80-\u9fff\uac00-\ud7af\uf900-\ufaff\uff00-\uffef]/.test(ch) ? 2 : 1;
    if (width + w > DRAFT_PREVIEW_WIDTH) return `${out}...`;
    width += w;
    out += ch;
  }
  return out || '（空）';
}

function formatDraftTime(ms) {
  const parts = typeof MessageTimeApi.localParts === 'function' ? MessageTimeApi.localParts(ms || 0) : null;
  const todayParts = typeof MessageTimeApi.localParts === 'function' ? MessageTimeApi.localParts(Date.now()) : null;
  if (!parts || !todayParts) return '';
  const hm = `${String(parts.hour).padStart(2, '0')}:${String(parts.minute).padStart(2, '0')}`;
  const todayKey = Date.UTC(todayParts.year, todayParts.month - 1, todayParts.day);
  const dayKey = Date.UTC(parts.year, parts.month - 1, parts.day);
  const days = Math.round((todayKey - dayKey) / 86400000);
  if (days === 0) return hm;
  if (days === 1) return `昨天 ${hm}`;
  return `${parts.month}月${parts.day}日 ${hm}`;
}

function hideDraftCapsuleMenu() {
  if (!draftCapsuleMenu) return;
  draftCapsuleMenu.hidden = true;
  draftCapsuleBtn?.setAttribute('aria-expanded', 'false');
}

function clampDraftCapsule() {
  if (!draftCapsuleEl || draftCapsuleEl.hidden || !draftCapsuleEl.style.left) return;
  const rect = draftCapsuleEl.getBoundingClientRect();
  const left = Math.max(4, Math.min(rect.left, window.innerWidth - rect.width - 4));
  const top = Math.max(4, Math.min(rect.top, window.innerHeight - rect.height - 4));
  draftCapsuleEl.style.left = `${left}px`;
  draftCapsuleEl.style.top = `${top}px`;
}

function restoreDraftCapsulePosition() {
  if (!draftCapsuleEl) return;
  try {
    const saved = JSON.parse(localStorage.getItem(DRAFT_CAPSULE_POS_KEY) || 'null');
    if (Number.isFinite(saved?.left) && Number.isFinite(saved?.top)) {
      draftCapsuleEl.style.left = `${saved.left}px`;
      draftCapsuleEl.style.top = `${saved.top}px`;
      draftCapsuleEl.style.right = 'auto';
    }
  } catch {
    // 位置读不到就用默认右上角
  }
}

function renderDraftCapsule() {
  if (!draftCapsuleEl || !draftCapsuleBtn) return;
  const drafts = visibleCopyEditDrafts();
  const hidden = drafts.length === 0 || Boolean(window.MeetingView?.isVisible?.());
  const signature = hidden ? 'hidden' : drafts.map((draft) => `${draft.id}:${draft.savedAt}`).join('|');
  if (signature === draftCapsuleSignature) return;
  draftCapsuleSignature = signature;
  draftCapsuleEl.hidden = hidden;
  if (hidden) {
    hideDraftCapsuleMenu();
    return;
  }
  draftCapsuleBtn.textContent = drafts.length > 1
    ? `📝 暂存修改 (${drafts.length}) ▾`
    : '📝 暂存修改 (1)';
  draftCapsuleBtn.title = drafts.length > 1 ? '选择要继续编辑的暂存' : '继续编辑暂存的修改';
  if (drafts.length < 2) {
    hideDraftCapsuleMenu();
    draftCapsuleMenu.innerHTML = '';
  } else {
    draftCapsuleMenu.innerHTML = drafts.map((draft) => `
      <div class="draft-capsule-item" role="none">
        <button type="button" class="draft-capsule-open" role="menuitem" data-draft-open="${escapeHtml(draft.id)}">
          <span class="draft-capsule-time">${escapeHtml(formatDraftTime(draft.savedAt))} · </span>${escapeHtml(clipDraftPreview(draft.preview))}
        </button>
        <button type="button" class="draft-capsule-del" title="删除这份暂存" aria-label="删除这份暂存" data-draft-del="${escapeHtml(draft.id)}">✕</button>
      </div>`).join('');
  }
  requestAnimationFrame(clampDraftCapsule);
}

async function refreshCopyEditDrafts() {
  if (!window.qizi.listCopyEditDrafts) return;
  try {
    const result = await window.qizi.listCopyEditDrafts();
    if (result?.ok && Array.isArray(result.drafts)) setCopyEditDrafts(result.drafts);
  } catch {
    // 草稿列表读不到时不显示胶囊
  }
}

function setCopyEditDrafts(list) {
  copyEditDrafts = Array.isArray(list) ? list : [];
  draftCapsuleSignature = '';
  renderDraftCapsule();
}

async function openCopyEditDraft(id) {
  hideDraftCapsuleMenu();
  const result = await window.qizi.openCopyEditDraft(id);
  if (result?.ok === false) {
    setStatus(result.error || '打不开这份暂存', 'error');
    void refreshCopyEditDrafts();
  }
}

function toggleDraftCapsuleMenu() {
  if (!draftCapsuleMenu || !draftCapsuleEl) return;
  if (!draftCapsuleMenu.hidden) {
    hideDraftCapsuleMenu();
    return;
  }
  const rect = draftCapsuleEl.getBoundingClientRect();
  draftCapsuleEl.classList.toggle('is-flip-up', rect.top > window.innerHeight * 0.55);
  draftCapsuleEl.classList.toggle('is-align-left', rect.left + rect.width < 340);
  draftCapsuleMenu.hidden = false;
  draftCapsuleBtn.setAttribute('aria-expanded', 'true');
}

function bindDraftCapsule() {
  if (!draftCapsuleEl || !draftCapsuleBtn || !draftCapsuleMenu) return;
  restoreDraftCapsulePosition();
  let drag = null;
  draftCapsuleBtn.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    const rect = draftCapsuleEl.getBoundingClientRect();
    drag = { x: e.clientX, y: e.clientY, left: rect.left, top: rect.top, moved: false };
    draftCapsuleBtn.setPointerCapture(e.pointerId);
  });
  draftCapsuleBtn.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 4) return;
    if (!drag.moved) {
      drag.moved = true;
      hideDraftCapsuleMenu();
      draftCapsuleEl.classList.add('is-dragging');
    }
    const rect = draftCapsuleEl.getBoundingClientRect();
    const left = Math.max(4, Math.min(drag.left + dx, window.innerWidth - rect.width - 4));
    const top = Math.max(4, Math.min(drag.top + dy, window.innerHeight - rect.height - 4));
    draftCapsuleEl.style.left = `${left}px`;
    draftCapsuleEl.style.top = `${top}px`;
    draftCapsuleEl.style.right = 'auto';
  });
  const endDrag = () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    draftCapsuleEl.classList.remove('is-dragging');
    if (!moved) {
      const drafts = visibleCopyEditDrafts();
      if (drafts.length === 1) void openCopyEditDraft(drafts[0].id);
      else if (drafts.length > 1) toggleDraftCapsuleMenu();
      return;
    }
    const rect = draftCapsuleEl.getBoundingClientRect();
    try {
      localStorage.setItem(DRAFT_CAPSULE_POS_KEY, JSON.stringify({ left: rect.left, top: rect.top }));
    } catch {
      // 位置存不下就算了
    }
  };
  draftCapsuleBtn.addEventListener('pointerup', endDrag);
  draftCapsuleBtn.addEventListener('pointercancel', () => {
    drag = null;
    draftCapsuleEl.classList.remove('is-dragging');
  });
  draftCapsuleMenu.addEventListener('click', (e) => {
    const del = e.target.closest('[data-draft-del]');
    if (del) {
      e.stopPropagation();
      void window.qizi.deleteCopyEditDraft(del.dataset.draftDel);
      return;
    }
    const open = e.target.closest('[data-draft-open]');
    if (open) void openCopyEditDraft(open.dataset.draftOpen);
  });
  document.addEventListener('pointerdown', (e) => {
    if (!draftCapsuleMenu.hidden && !e.target.closest('#draft-capsule')) hideDraftCapsuleMenu();
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') hideDraftCapsuleMenu();
  });
  window.addEventListener('resize', clampDraftCapsule);
  for (const name of ['qizi-meeting-view-shown', 'qizi-meeting-view-hidden', 'qizi-meeting-hub-opened', 'qizi-meeting-exited']) {
    window.addEventListener(name, renderDraftCapsule);
  }
  window.qizi.onCopyEditDraftsChanged?.(setCopyEditDrafts);
  void refreshCopyEditDrafts();
}

async function deliverCopyEditPrompt(text, sessionKey) {
  const prompt = String(text || '').trim();
  if (!prompt) return { ok: false, error: '没有可发送的内容' };
  if (sessionKey && currentSessionKey && sessionKey !== currentSessionKey) {
    return { ok: false, error: '当前已经不在原来的对话，请先切回那个 Agent 再发送' };
  }
  if (window.MeetingView?.isLiveViewing?.()) {
    return { ok: false, error: '会议进行中，先回到对话再把修订发给 Agent' };
  }
  if (window.MeetingView?.isVisible?.()) window.MeetingView.leaveView?.();
  if (!inputEl) return { ok: false, error: '输入框不可用' };
  const savedInput = inputEl.value;
  const savedQuote = pendingQuote;
  pendingQuote = null;
  renderComposerQuote();
  inputEl.value = prompt;
  try {
    await send();
  } catch (err) {
    inputEl.value = savedInput;
    pendingQuote = savedQuote;
    renderComposerQuote();
    resetInputHeight();
    return { ok: false, error: err?.message || '发送失败' };
  }
  if (inputEl.value === prompt) {
    inputEl.value = savedInput;
    pendingQuote = savedQuote;
    renderComposerQuote();
    resetInputHeight();
    updateComposerSendBtn();
    return { ok: false, error: '没能发出去。请确认已连上 Gateway，并且没有别的消息在排队' };
  }
  setStatus('已发送文案修订', 'ok');
  return { ok: true };
}

function applyHistoryQuote(raw) {
  const text = String(raw?.text || '').trim();
  if (!text) {
    setStatus('该消息没有可引用的文字', 'error');
    return;
  }
  const quote = {
    who: raw.who === 'me' ? 'me' : 'them',
    authorLabel: String(raw.authorLabel || '未知'),
    text,
    time: typeof raw.time === 'string' ? raw.time : '',
    sentAtMs: Number.isFinite(raw.sentAtMs) ? raw.sentAtMs : undefined,
    sentTime: typeof raw.sentTime === 'string' ? raw.sentTime : undefined,
  };
  if (multiSelectMode && !shouldUseMeetingMultiSelectBar()) exitMultiSelectMode();
  const inMeeting = window.MeetingView?.isVisible?.();
  const liveMeeting = inMeeting && window.MeetingView?.isLiveViewing?.();
  if (liveMeeting) {
    meetingOwnerQuote = quote;
    renderMeetingComposerQuote();
    window.MeetingView?.prepareComposerForQuote?.();
    return;
  }
  pendingQuote = quote;
  renderComposerQuote();
  if (inMeeting) {
    showMeetingQuoteSavedModal();
    return;
  }
  inputEl?.focus();
}

async function applyHistoryMessageAction(payload) {
  const action = payload?.action;
  if (action === 'quote') {
    applyHistoryQuote(payload.quote);
    return;
  }
  if (action === 'forward') {
    const snapshot = payload?.forward;
    const text = String(snapshot?.text || '').trim();
    if (!snapshot || snapshot.preparedForward !== true || !text) {
      setStatus('该消息没有可转发的文字', 'error');
      return;
    }
    await openForwardModalWithSnapshot(
      snapshot,
      payload.previewLabel || `${snapshot.authorLabel || '未知'} · 转发内容`,
    );
    return;
  }
  if (action === 'start-meeting') {
    await openMeetingSetupForDraft(payload.draft);
  }
}

let messageContextMenuOpenedAt = 0;
let messageContextMenuScrollAnchor = null;











function renderMessageBubbleContent(m, msgIndex = -1, options = {}) {
  const extraImages = Array.isArray(m.images) ? m.images : [];
  const files = Array.isArray(m.files) ? m.files : [];
  let text = m.who === 'me' ? getUserMessageDisplayText(m) : (m.text || '');
  const trimmed = text.trim();
  if ((extraImages.length > 0 || files.length > 0) && isAttachmentPlaceholder(trimmed)) {
    text = '';
  }
  const renderOptions = {
    streaming: shouldUseStreamingPlainText(m),
    fullMarkdown: options.fullMarkdown === true,
  };
  if (extraImages.length === 0 && text.includes('[image:')) {
    return renderMessageContent(text, renderOptions);
  }
  const content = renderMessageContent(text, {
    ...renderOptions,
    extraImages,
  });
  if (files.length > 0) {
    content.html = renderMessageFilesHtml(files) + content.html;
  }
  const forwardRef = resolveMessageForwardRef(m);
  if (forwardRef) {
    content.html = renderQuoteRefHtml(forwardRef, msgIndex) + content.html;
  } else if (m.quote) {
    content.html = renderQuoteRefHtml(m.quote, msgIndex) + content.html;
  }
  return content;
}

function assistantTextsMatch(a, b) {
  return String(a?.text || '').trim() === String(b?.text || '').trim();
}

/*
 * 消息同步架构
 * ─────────────────────────────────────────────────────────────
 * 1. Shell 发送（owned run）
 *    chat.send 前 registerActiveRun；流式只走 IPC delta；busy 仅在此路径置位
 *    Agent 忙时新消息进排队卡片（不进主列表），当前 run 结束后才 chat.send
 *
 * 2. Gateway 被动活动（转发 / Webchat / 其他端）
 *    统一走 openclaw:session-chat；passive 不占 busy
 *    refreshSessionFromGateway：以 Gateway chat.history 为准（同 webchat）
 *
 * 3. 切换 Agent / 重连 / session.changed
 *    用带服务器编号的整本历史替换当前列表。
 *    最新一页只补上没见过的编号，不把更早的消息抽掉。
 *
 * 4. 本地归档
 *    打开时先画出上次见过的服务器副本。
 *    图片、文件、引用按服务器编号贴回，不再靠正文去对。
 *    还没进历史的发送，和正在生成的回复，先留在列表末尾。
 *
 * 转发 = 对目标 session 的 chat.send，成功后 refreshSessionFromGateway；
 * agent 回复由 session-chat 流式写入，结束后 sync 落盘。
 */

function getAssistantMessageBeforeTarget(target) {
  const idx = messages.indexOf(target);
  if (idx <= 0) return null;
  for (let i = idx - 1; i >= 0; i -= 1) {
    if (messages[i].who === 'them') return messages[i];
  }
  return null;
}

function getLastFinalizedAssistantText() {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.who === 'them' && !m.streaming && !isStreamingPlaceholderText(m.text)) {
      return String(m.text || '');
    }
  }
  return '';
}

/** 是否用 Gateway 历史刷新当前流式气泡（排除上一轮已完成回复） */
function shouldApplyHistoryStreamText(target, serverText) {
  const local = streamingTextForMerge(target?.text);
  const server = String(serverText || '');
  if (!server || !local) return false;
  if (server.length <= local.length) return false;

  const prevText = String(getAssistantMessageBeforeTarget(target)?.text || '').trim();
  const serverTrim = server.trim();
  if (prevText && serverTrim === prevText) return false;

  return server.startsWith(local);
}

function findUserMessageBeforeTarget(target) {
  const idx = messages.indexOf(target);
  if (idx <= 0) return null;
  for (let i = idx - 1; i >= 0; i -= 1) {
    if (userMessageHasPayload(messages[i])) return messages[i];
  }
  return null;
}

function findRelevantAssistantFromHistory(historyMessages, streamingTarget) {
  if (!Array.isArray(historyMessages) || !streamingTarget) return null;
  const userMsg = findUserMessageBeforeTarget(streamingTarget);
  if (!userMsg) {
    return [...historyMessages].reverse().find((m) => m.who === 'them') || null;
  }
  for (let i = 0; i < historyMessages.length; i += 1) {
    const entry = historyMessages[i];
    if (entry.who !== 'me' || !userMessagesEquivalent(entry, userMsg)) continue;
    for (let j = i + 1; j < historyMessages.length; j += 1) {
      if (historyMessages[j].who === 'them') return historyMessages[j];
    }
    return null;
  }
  return null;
}

function adoptConciseLivePreview(historyMessages) {
  if (!conciseMessages || isLocalOwnedActiveRun()) return;
  const list = Array.isArray(historyMessages) ? historyMessages : [];
  const live = [...list].reverse().find((m) => m?.conciseLive && m.who === 'them');
  let local = [...messages].reverse().find((m) => m?.conciseLive && m.who === 'them' && m.streaming);
  if (live && String(live.text || '').trim()) {
    if (!local) {
      currentRunId += 1;
      local = {
        who: 'them',
        text: live.text,
        time: now(),
        streaming: true,
        external: true,
        conciseLive: true,
        runId: currentRunId,
        streamingStartedAt: Date.now(),
        lastDeltaAt: Date.now(),
      };
      messages.push(local);
      setBusy(true);
      activeRunId = currentRunId;
      return;
    }
    const next = String(live.text || '');
    const shown = String(local.text || '');
    const nextC = next.replace(/\s+/g, '');
    const shownC = shown.replace(/\s+/g, '');
    if (next !== shown && (!shownC || nextC.startsWith(shownC) || nextC.length >= shownC.length)) {
      local.text = next;
      local.streaming = true;
      local.lastDeltaAt = Date.now();
      scheduleStreamingUpdate(local.runId);
    }
    return;
  }
  if (!local) return;
  const stop = [...list].reverse().find((m) => (
    m?.who === 'them'
    && !m.conciseLive
    && m.stopReason === 'stop'
    && String(m.text || '').trim()
  ));
  if (!stop) return;
  local.text = stop.text;
  local.streaming = false;
  local.conciseLive = false;
  local.external = false;
  local.stopReason = 'stop';
  scheduleStreamingUpdate(local.runId);
  if (!messages.some((m) => m.streaming)) setBusy(false);
}

function dedupeAssistantMessages(list) {
  if (!Array.isArray(list) || list.length === 0) return list;
  const out = [];
  for (const msg of list) {
    if (msg?.who !== 'them') {
      out.push(msg);
      continue;
    }
    const prev = out.length > 0 ? out[out.length - 1] : null;
    if (prev?.who === 'them' && assistantTextsMatch(prev, msg) && !prev.streaming && !msg.streaming) {
      if (prev.serverId && msg.serverId && prev.serverId !== msg.serverId) {
        out.push(msg);
        continue;
      }
      if (!prev.runId && msg.runId) {
        out[out.length - 1] = { ...msg, streaming: false };
      }
      continue;
    }
    out.push(msg);
  }
  return out;
}

// 流式中途落盘的半截气泡：正文是相邻助手消息的前缀。只留更长的那条。
function collapseAssistantPrefixes(list) {
  if (!Array.isArray(list) || list.length === 0) return list;
  const out = [];
  for (const msg of list) {
    if (msg?.who !== 'them' || msg.streaming) {
      out.push(msg);
      continue;
    }
    const text = String(msg.text || '').trim();
    const prev = out.length > 0 ? out[out.length - 1] : null;
    const prevText = prev?.who === 'them' && !prev.streaming ? String(prev.text || '').trim() : '';
    if (prev?.serverId && msg.serverId && prev.serverId !== msg.serverId) {
      out.push(msg);
      continue;
    }
    if (prevText && text && prevText !== text && (prevText.startsWith(text) || text.startsWith(prevText))) {
      if (text.length > prevText.length) out[out.length - 1] = msg;
      continue;
    }
    out.push(msg);
  }
  return out;
}

function isAssistantReplyComplete(msg) {
  return msg?.who === 'them' && Boolean(String(msg.text || '').trim()) && !msg.streaming;
}

function findPassiveStreamingTarget(list, gatewayRunId) {
  const items = Array.isArray(list) ? list : messages;
  if (gatewayRunId) {
    const byGateway = items.find(
      (m) => m.who === 'them' && m.external && m.streaming && m.gatewayRunId === gatewayRunId,
    );
    if (byGateway) return byGateway;
  }
  for (let i = items.length - 1; i >= 0; i -= 1) {
    const msg = items[i];
    if (msg.who === 'them' && msg.external && msg.streaming) return msg;
  }
  return null;
}

function findExternalStreamingTarget(gatewayRunId) {
  return findPassiveStreamingTarget(messages, gatewayRunId);
}

function stripForwardMetadataEnvelope(text) {
  return String(text || '')
    .replace(/^Sender \(untrusted metadata\):\s*```json[\s\S]*?```\s*/m, '')
    .trim();
}

function isForwardLikeUserText(text) {
  const raw = String(text || '');
  if (raw.includes(FORWARD_START_MARKER)) return true;
  return /"kind"\s*:\s*"forwarded-message"/.test(raw);
}

function extractForwardScopeContentFromText(text) {
  const trimmed = stripForwardMetadataEnvelope(text);
  const start = trimmed.indexOf(FORWARD_START_MARKER);
  const end = trimmed.indexOf(FORWARD_END_MARKER);
  if (start >= 0 && end > start) {
    const body = trimmed.slice(start + FORWARD_START_MARKER.length, end).trim();
    const commentIdx = trimmed.indexOf('【留言】', end);
    const comment = commentIdx >= 0 ? trimmed.slice(commentIdx + '【留言】'.length).trim() : '';
    return comment ? `${body}\0${comment}` : body;
  }
  return trimmed;
}

function forwardUserMessageFingerprint(input, { bodyOnly = false } = {}) {
  const msg = input && typeof input === 'object' ? input : null;
  const text = msg ? String(msg.text || '') : String(input || '');
  let body = '';
  let comment = '';

  if (msg?.forward?.text) {
    body = String(msg.forward.text).trim();
    comment = String(msg.text || '').trim();
  } else {
    const parsedText = stripForwardMetadataEnvelope(text);
    const parsed = parseStoredForwardMessage(parsedText);
    if (parsed?.forward?.text) {
      body = String(parsed.forward.text).trim();
      comment = String(parsed.comment || '').trim();
    } else if (isForwardLikeUserText(text)) {
      const scope = extractForwardScopeContentFromText(text);
      const sep = scope.indexOf('\0');
      if (sep >= 0) {
        body = scope.slice(0, sep);
        comment = scope.slice(sep + 1);
      } else {
        body = scope;
      }
    }
  }

  if (!body) return null;
  if (bodyOnly) return body;
  return comment ? `${body}\0${comment}` : body;
}

function historyForwardFingerprintsMatch(a, b) {
  if (!a || !b || a.who !== 'me' || b.who !== 'me') return false;
  const af = forwardUserMessageFingerprint(a);
  const bf = forwardUserMessageFingerprint(b);
  return Boolean(af && bf && af === bf);
}

function dedupeForwardUserMessages(list) {
  if (!Array.isArray(list) || list.length === 0) return list;
  const out = [];
  for (const msg of list) {
    if (msg?.who !== 'me') {
      out.push(msg);
      continue;
    }
    const fullFp = forwardUserMessageFingerprint(msg);
    if (fullFp) {
      const prev = out.length > 0 ? out[out.length - 1] : null;
      // 仅去掉相邻重复（merge 双写）；隔了 assistant 的相同内容转发应保留
      if (prev?.who === 'me' && forwardUserMessageFingerprint(prev) === fullFp) {
        continue;
      }
      out.push(msg);
      continue;
    }
    out.push(msg);
  }
  return out;
}

function dedupeAdjacentUserMessages(list) {
  if (!Array.isArray(list) || list.length === 0) return list;
  const out = [];
  for (const msg of list) {
    if (msg?.who !== 'me') {
      out.push(msg);
      continue;
    }
    const prev = out.length > 0 ? out[out.length - 1] : null;
    if (prev?.who === 'me' && userMessagesEquivalent(prev, msg)) continue;
    out.push(msg);
  }
  return out;
}

const EXEC_COMPLETION_NOTICE_RE = /^exec (completed|failed) \([a-z0-9_-]{1,64},\s*(?:code -?\d+|signal [^)]+)\)/i;

function isExecCompletionNoticeText(text) {
  return EXEC_COMPLETION_NOTICE_RE.test(String(text || '').trim());
}

function isProcessAssistantMessage(msg) {
  if (!conciseMessages || !msg || msg.who === 'me') return false;
  const reason = typeof msg.stopReason === 'string' ? msg.stopReason : '';
  if (!reason) return false;
  if (reason !== 'stop') return true;
  return !String(msg.text || '').trim();
}

// 归档按到达顺序追加。显示时按发送时间排，后补进来的旧回复不再压住最新一轮。
function orderHistoryByTime(list) {
  if (!Array.isArray(list) || list.length < 2) return list;
  let carry = null;
  const pending = [];
  const timed = [];
  const streaming = [];
  for (let index = 0; index < list.length; index += 1) {
    const msg = list[index];
    if (msg?.streaming) {
      streaming.push(msg);
      continue;
    }
    const raw = msg?.sentAtMs;
    const known = typeof raw === 'number' && Number.isFinite(raw);
    if (known) {
      carry = raw;
      timed.push({ msg, index, ms: raw });
      continue;
    }
    if (carry == null) pending.push(msg);
    else timed.push({ msg, index, ms: carry });
  }
  timed.sort((a, b) => a.ms - b.ms || a.index - b.index);
  return pending.concat(timed.map((item) => item.msg), streaming);
}

function dropSettledPendingUserEchoes(list) {
  if (!Array.isArray(list) || list.length < 2) return list;
  return list.filter((msg, index) => {
    if (msg?.who !== 'me' || msg.pendingSend !== true || msg.serverId) return true;
    return !list.some((other, otherIndex) => (
      otherIndex !== index
      && other?.who === 'me'
      && other.serverId
      && pendingUserMatchesIncoming(msg, other)
      && (
        msg.sentAtMs == null
        || other.sentAtMs == null
        || Math.abs(Number(msg.sentAtMs) - Number(other.sentAtMs)) < 120000
      )
    ));
  });
}

function finalizeHistoryMessages(list) {
  const cleaned = dropSettledPendingUserEchoes(
    (Array.isArray(list) ? list : []).filter((msg) => !isExecCompletionNoticeText(msg?.text)),
  );
  // 一次送达一个气泡。相邻的助手消息各自保留，不把多次 cron / 多次回复合成一条。
  const deduped = collapseAssistantPrefixes(dedupeAssistantMessages(
    dedupeAdjacentUserMessages(dedupeForwardUserMessages(cleaned)),
  ));
  const visible = conciseMessages
    ? deduped.filter((msg) => (
      !isProcessAssistantMessage(msg)
    ))
    : deduped;
  return orderHistoryByTime(visible);
}

function backfillMessageSentAtMs(msg) {
  if (!msg) return msg;
  if (typeof msg.sentAtMs === 'number' && Number.isFinite(msg.sentAtMs)) return msg;
  if (typeof MessageTimeApi.extractMessageSentTimeFromRaw === 'function') {
    const displayTime = String(msg.time || '').trim();
    const sent = MessageTimeApi.extractMessageSentTimeFromRaw({
      sentTime: msg.sentTime,
      sentAtMs: msg.sentAtMs,
      time: /^\d{1,2}:\d{2}$/.test(displayTime) ? undefined : displayTime,
      text: msg.text,
    });
    if (sent.sentAtMs != null) {
      return {
        ...msg,
        sentAtMs: sent.sentAtMs,
        sentTime: msg.sentTime || sent.time || msg.sentTime,
      };
    }
  }
  return msg;
}

function rememberLiveSessionSnapshot(sessionKey, list) {
  const key = String(sessionKey || '').trim();
  if (!key) return;
  if (liveSessionSnapshots.has(key)) liveSessionSnapshots.delete(key);
  liveSessionSnapshots.set(key, list);
  while (liveSessionSnapshots.size > LIVE_SESSION_SNAPSHOT_MAX) {
    const oldest = liveSessionSnapshots.keys().next().value;
    if (!oldest || oldest === key) break;
    liveSessionSnapshots.delete(oldest);
  }
}

function mergeArchiveRecords(baseMessages, extraMessages) {
  const base = Array.isArray(baseMessages) ? baseMessages.map((item) => (item ? { ...item } : item)) : [];
  for (const msg of Array.isArray(extraMessages) ? extraMessages : []) {
    if (!msg) continue;
    let matchedIndex = -1;
    for (let i = 0; i < base.length; i += 1) {
      if (historyMessagesMatch(base[i], msg)) {
        matchedIndex = i;
        break;
      }
    }
    if (matchedIndex < 0) {
      base.push(msg);
      continue;
    }
    const existing = base[matchedIndex];
    if ((!Array.isArray(existing.images) || existing.images.length === 0)
      && Array.isArray(msg.images) && msg.images.length > 0) {
      existing.images = msg.images;
    }
    if ((!Array.isArray(existing.files) || existing.files.length === 0)
      && Array.isArray(msg.files) && msg.files.length > 0) {
      existing.files = msg.files;
    }
    if (!existing.serverId && msg.serverId) existing.serverId = msg.serverId;
    if (existing.sentAtMs == null && msg.sentAtMs != null) existing.sentAtMs = msg.sentAtMs;
    if (!existing.sentTime && msg.sentTime) existing.sentTime = msg.sentTime;
    if (!existing.time && msg.time) existing.time = msg.time;
  }
  return finalizeHistoryMessages(base);
}

function syncCurrentRunIdFromMessages() {
  let max = currentRunId;
  for (const msg of messages) {
    if (msg?.runId == null) continue;
    const n = Number(msg.runId);
    if (Number.isFinite(n) && n > max) max = n;
  }
  currentRunId = max;
}

function historyMessagesMatch(a, b) {
  if (!a || !b || a.who !== b.who) return false;
  if (a.serverId && b.serverId) return a.serverId === b.serverId;
  if (historyForwardFingerprintsMatch(a, b)) return true;
  if (a.who === 'me' && b.who === 'me') return userMessagesSameEvent(a, b);
  const at = String(a.text || '').trim();
  const bt = String(b.text || '').trim();
  if (at && bt && at === bt) return true;
  if (a.sentAtMs != null && b.sentAtMs != null && a.sentAtMs === b.sentAtMs) {
    return userMessageTextsMatch(a.text, b.text) || at === bt || (!at && !bt);
  }
  return false;
}

function isKnownInHistory(msg, list) {
  if (!msg || !Array.isArray(list)) return false;
  for (const item of list) {
    if (historyMessagesMatch(item, msg)) return true;
  }
  return false;
}

/** Gateway 历史可能比本地短（如隔日 session 被截断）；合并时以本地为归档，只追加/刷新服务端新内容 */
function reattachInFlightStreaming(merged, inflightPrior) {
  if (!Array.isArray(merged) || !inflightPrior?.length) return merged;
  const out = merged.map((m) => ({ ...m }));
  for (const live of inflightPrior) {
    if (!live?.streaming) continue;
    let idx = -1;
    if (live.gatewayRunId) {
      idx = out.findIndex((m) => m.gatewayRunId === live.gatewayRunId);
    }
    if (idx < 0 && live.who === 'them') {
      const liveText = streamingTextForMerge(live.text);
      if (liveText) {
        for (let i = out.length - 1; i >= 0; i -= 1) {
          if (out[i].who !== 'them') continue;
          const serverText = String(out[i].text || '');
          if (serverText.startsWith(liveText) || liveText.startsWith(serverText)) {
            idx = i;
          }
          break;
        }
      }
    }
    if (idx >= 0) {
      const server = out[idx];
      const liveText = String(live.text || '');
      const serverText = String(server.text || '');
      out[idx] = {
        ...server,
        text: liveText.length >= serverText.length ? liveText : serverText,
        streaming: true,
        external: live.external ?? server.external,
        gatewayRunId: live.gatewayRunId || server.gatewayRunId,
        runId: live.runId ?? server.runId,
        time: live.time || server.time,
      };
    } else {
      out.push({ ...live });
    }
  }
  return out;
}

/** 最新一页里编号没见过的行补上。不拿这一页替换整本。 */
function pendingUserMatchesIncoming(local, incoming) {
  if (!local || !incoming || local.who !== 'me' || incoming.who !== 'me') return false;
  if (local.serverId || local.pendingSend !== true) return false;
  if (historyForwardFingerprintsMatch(local, incoming)) return true;
  if (userMessageTextsMatch(local.text, incoming.text)) return true;
  const localPlain = normalizeUserMessagePlainText(local.text);
  const serverPlain = normalizeUserMessagePlainText(incoming.text);
  if (!localPlain && isAttachmentPlaceholder(serverPlain) && (
    (Array.isArray(local.images) && local.images.length > 0)
    || (Array.isArray(local.files) && local.files.length > 0)
  )) return true;
  return false;
}

function claimPendingUserForServerMessage(base, incoming) {
  let best = -1;
  let bestScore = Infinity;
  for (let index = 0; index < base.length; index += 1) {
    const local = base[index];
    if (!pendingUserMatchesIncoming(local, incoming)) continue;
    const score = local.sentAtMs != null && incoming.sentAtMs != null
      ? Math.abs(Number(local.sentAtMs) - Number(incoming.sentAtMs))
      : 0;
    if (score < bestScore || (score === bestScore && index > best)) {
      bestScore = score;
      best = index;
    }
  }
  return best;
}

/** 刚发出的气泡还没有编号。停止后历史补页会按编号再追加一条，时间戳又经常对不上。 */
function absorbServerMessages(localMessages, serverMessages) {
  const base = Array.isArray(localMessages) ? localMessages.map((message) => ({ ...message })) : [];
  const have = new Map();
  base.forEach((message, index) => {
    if (message?.serverId && !have.has(message.serverId)) have.set(message.serverId, index);
  });
  const added = [];
  for (const incoming of Array.isArray(serverMessages) ? serverMessages : []) {
    if (!incoming?.serverId) continue;
    if (have.has(incoming.serverId)) {
      const existing = base[have.get(incoming.serverId)];
      if (existing) {
        if ((!Array.isArray(existing.images) || existing.images.length === 0)
          && Array.isArray(incoming.images) && incoming.images.length > 0) {
          existing.images = incoming.images;
        }
        if ((!Array.isArray(existing.files) || existing.files.length === 0)
          && Array.isArray(incoming.files) && incoming.files.length > 0) {
          existing.files = incoming.files;
        }
      }
      continue;
    }
    added.push(incoming);
  }
  if (!added.length) return finalizeHistoryMessages(base);
  const extra = [];
  for (const incoming of added) {
    const claim = incoming?.who === 'me' ? claimPendingUserForServerMessage(base, incoming) : -1;
    if (claim >= 0) {
      const local = base[claim];
      local.serverId = incoming.serverId;
      local.pendingSend = false;
      if ((!Array.isArray(local.images) || local.images.length === 0)
        && Array.isArray(incoming.images) && incoming.images.length > 0) {
        local.images = incoming.images;
      }
      if ((!Array.isArray(local.files) || local.files.length === 0)
        && Array.isArray(incoming.files) && incoming.files.length > 0) {
        local.files = incoming.files;
      }
      if (incoming.sentAtMs != null) local.sentAtMs = incoming.sentAtMs;
      if (incoming.sentTime) local.sentTime = incoming.sentTime;
      if (incoming.time) local.time = incoming.time;
      have.set(incoming.serverId, claim);
      continue;
    }
    extra.push(incoming);
  }
  if (!extra.length) return finalizeHistoryMessages(base);
  return finalizeHistoryMessages(base.concat(extra));
}

function syncedArchiveList(sessionKey, serverMessages, localMessages) {
  return buildDisplayHistoryFromGateway(serverMessages, localMessages || readRawStoredMessagesForSession(sessionKey));
}

/** 以带编号的服务器历史为底，只把本地附件贴回去。 */
function buildDisplayHistoryFromGateway(serverMessages, localMessages) {
  const composed = window.MessageCompose
    ? window.MessageCompose.composeServerTranscript(serverMessages, localMessages)
    : (Array.isArray(serverMessages) ? serverMessages : []);
  return finalizeHistoryMessages(composed);
}

function clearStaleStreamingState(options = {}) {
  const force = options.force === true;
  if (toolsRunning() || toolHoldFresh()) return false;
  let cleared = false;
  for (const message of messages) {
    if (message.streaming) {
      message.streaming = false;
      cleared = true;
    }
  }
  if (force || (cleared && !isLocalOwnedActiveRun())) {
    stopStreamHistoryPoll();
    setBusy(false);
    activeRunId = null;
    externalSessionRunId = null;
  }
  return cleared;
}

/** 清掉未真正发出的排队占位，恢复可正常 chat.send */
function resetOutboundChatState({ clearQueue = true } = {}) {
  stopStreamHistoryPoll();
  externalSessionRunId = null;
  if (clearQueue) {
    clearPendingOutbound();
  }
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const m = messages[i];
    if (m.who === 'them' && m.queued && !String(m.text || '').trim()) {
      messages.splice(i, 1);
      continue;
    }
    if (m.queued) {
      m.queued = false;
      m.streaming = false;
    }
    if (m.external && m.streaming) {
      m.streaming = false;
    }
  }
  setBusy(false);
  activeRunId = null;
}

function isStopCommand(text) {
  const normalized = String(text || '').trim().toLowerCase();
  return normalized === '/stop' || normalized === '/abort';
}

function isBtwSlashCommand(text) {
  const trimmed = String(text || '').trim();
  return /^\/(?:btw|side)(?:\s|$)/i.test(trimmed);
}

function parseDebugCommand(text) {
  const trimmed = String(text || '').trim();
  const match = trimmed.match(/^\/debug(?:\s+(\S+))?\s*$/i);
  if (!match) return null;
  const arg = String(match[1] || '').trim().toLowerCase();
  if (!arg) return { action: 'show' };
  if (arg === 'off' || arg === '0') return { action: 'set', mode: '' };
  if (arg === 'stream' || arg === 'session' || arg === 'all') return { action: 'set', mode: arg };
  return { action: 'invalid', arg };
}

async function handleDebugCommand(text) {
  const parsed = parseDebugCommand(text);
  if (!parsed) return false;

  inputEl.value = '';
  resetInputHeight();
  hideCommandPopup();
  updateComposerSendBtn();

  if (!window.qizi.getDebugMode || !window.qizi.setDebugMode) {
    setStatus('当前版本不支持 debug 命令', 'error');
    return true;
  }

  if (parsed.action === 'show') {
    const current = await window.qizi.getDebugMode();
    const mode = current?.mode || '';
    applyLocalDebugMode(mode);
    setStatus('', '');
    return true;
  }

  if (parsed.action === 'invalid') {
    setStatus('用法：/debug [off|stream|session|all]', 'error');
    return true;
  }

  const result = await window.qizi.setDebugMode({ mode: parsed.mode });
  if (!result?.ok) {
    setStatus(result?.error || '设置 Debug 模式失败', 'error');
    return true;
  }
  applyLocalDebugMode(result.mode);
  setStatus('', '');
  return true;
}

function parseBtwQuestion(text) {
  const match = String(text || '').trim().match(/^\/(?:btw|side)\s+([\s\S]+)$/i);
  return match ? match[1].trim() : '';
}

function setBtwAuxDim(active) {
  if (!auxModalDimEl) return;
  btwAuxDimActive = Boolean(active);
  auxModalDimEl.hidden = !btwAuxDimActive;
  auxModalDimEl.setAttribute('aria-hidden', btwAuxDimActive ? 'false' : 'true');
}

function positionBtwSideDock() {
  const bottom = composerIsDetached()
    ? '12px'
    : `${Math.ceil((composerEl && composerEl.getBoundingClientRect().height) || 120) + 8}px`;
  if (btwSideDockEl) btwSideDockEl.style.setProperty('--btw-dock-bottom', bottom);
  if (queueSideDockEl) queueSideDockEl.style.setProperty('--btw-dock-bottom', bottom);
}

function formatQueueSidePreview(userMsg) {
  if (!userMsg) return '';
  const parts = [];
  const text = String(userMsg.text || '').trim();
  if (text) parts.push(text);
  const imageCount = Array.isArray(userMsg.images) ? userMsg.images.length : 0;
  const fileCount = Array.isArray(userMsg.files) ? userMsg.files.length : 0;
  if (imageCount > 0) parts.push(imageCount === 1 ? '（图片）' : `（${imageCount} 张图片）`);
  if (fileCount > 0) parts.push(fileCount === 1 ? '（附件）' : `（${fileCount} 个附件）`);
  if (userMsg.quote?.text) parts.unshift(`引用：${String(userMsg.quote.text).trim()}`);
  return parts.join('\n') || '（空消息）';
}

function dismissQueueSideCard() {
  if (!queueSideDockEl || queueSideDockEl.hidden) return;
  queueSideDockEl.hidden = true;
  if (queueSideMessageEl) queueSideMessageEl.textContent = '';
}

function showQueueSideCard(userMsg) {
  if (!queueSideDockEl || !queueSideMessageEl) return;
  queueSideMessageEl.textContent = formatQueueSidePreview(userMsg);
  positionBtwSideDock();
  queueSideDockEl.hidden = false;
}

function clearPendingOutbound() {
  pendingOutbound = null;
  dismissQueueSideCard();
}

function cancelPendingOutbound() {
  if (!pendingOutbound) return;
  clearPendingOutbound();
  setStatus('已撤回排队消息', 'ok');
}

function unbindBtwDismissKeys() {
  if (!btwDismissKeyHandler) return;
  document.removeEventListener('keydown', btwDismissKeyHandler, true);
  btwDismissKeyHandler = null;
}

function dismissBtwSideCard() {
  if (!btwSideDockEl || btwSideDockEl.hidden) return;
  btwUserDismissed = true;
  btwSideDockEl.hidden = true;
  btwPendingRunId = null;
  if (btwSideQuestionEl) btwSideQuestionEl.textContent = '';
  if (btwSideAnswerEl) {
    btwSideAnswerEl.textContent = '';
    btwSideAnswerEl.className = 'btw-side-answer';
  }
  setBtwAuxDim(false);
  unbindBtwDismissKeys();
}

function bindBtwDismissKeys() {
  unbindBtwDismissKeys();
  btwDismissKeyHandler = (e) => {
    if (btwSideDockEl?.hidden) return;
    if (e.key === 'Escape' || e.key === 'Enter') {
      e.preventDefault();
      dismissBtwSideCard();
    }
  };
  document.addEventListener('keydown', btwDismissKeyHandler, true);
}

function showBtwSideCard({ question = '', text = '', loading = false, isError = false } = {}) {
  if (!btwSideDockEl || !btwSideAnswerEl) return;
  if (btwSideQuestionEl) {
    btwSideQuestionEl.textContent = question ? `问：${question}` : '';
  }
  btwSideAnswerEl.className = 'btw-side-answer';
  if (loading) {
    btwSideAnswerEl.classList.add('is-loading');
    btwSideAnswerEl.textContent = '正在侧问…';
  } else if (isError) {
    btwSideAnswerEl.classList.add('is-error');
    btwSideAnswerEl.textContent = text || '侧问失败';
  } else {
    btwSideAnswerEl.innerHTML = parseMarkdown(text || '');
  }
  btwSideDockEl.hidden = false;
  positionBtwSideDock();
  setBtwAuxDim(true);
  bindBtwDismissKeys();
}

function handleBtwSideResult(payload) {
  if (!payload || payload.kind !== 'btw') return;
  if (payload.sessionKey && payload.sessionKey !== currentSessionKey) return;
  if (btwUserDismissed) return;
  if (btwPendingRunId && payload.runId && payload.runId !== btwPendingRunId) return;
  btwPendingRunId = null;
  showBtwSideCard({
    question: payload.question || parseBtwQuestion(''),
    text: payload.text || '',
    isError: payload.isError === true,
    loading: false,
  });
}

async function sendBtw(text) {
  const trimmed = String(text || '').trim();
  const question = parseBtwQuestion(trimmed);

  inputEl.value = '';
  resetInputHeight();
  clearPendingQuote();
  hideCommandPopup();
  updateComposerSendBtn();

  if (!question) {
    showBtwSideCard({
      text: '请在 /btw 或 /side 后输入问题，例如：/btw 当前在做什么？',
      isError: true,
    });
    return;
  }

  rememberSentInput(trimmed);

  if (!connected) {
    await checkConnection();
    if (!connected) return;
  }

  btwUserDismissed = false;
  btwPendingRunId = null;
  showBtwSideCard({ question, loading: true });

  try {
    const result = await window.qizi.sendBtw({ message: trimmed });
    if (!result?.ok) {
      btwPendingRunId = null;
      showBtwSideCard({
        question,
        text: result?.error || '发送失败',
        isError: true,
      });
      return;
    }
    btwPendingRunId = result.gatewayRunId || null;
  } catch (err) {
    btwPendingRunId = null;
    showBtwSideCard({
      question,
      text: err.message || '发送失败',
      isError: true,
    });
  }
}

async function handleStopCommand() {
  if (busy) {
    await abortRun();
    return;
  }
  try {
    await window.qizi.abortChat();
  } catch {
    // ignore
  }
  clearStaleStreamingState({ force: true });
  userAborted = false;
  render();
}

function applyLoadedSessionKey(result) {
  if (!result?.sessionKey || result.sessionKey === currentSessionKey) return false;
  if (multiSelectMode) exitMultiSelectMode();
  const prevSessionKey = currentSessionKey;
  debugEvent('session', 'apply_loaded_session_key', { from: prevSessionKey, to: result.sessionKey });
  chatScopeEpoch += 1;
  resetChatTimeline();
  messages = [];
  currentSessionKey = result.sessionKey;
  currentAgentId = parseAgentIdFromSessionKey(currentSessionKey);
  clearAgentUnread(currentAgentId);
  loadMessages();
  markMessageListPinned(messagesEl);
  return true;
}

function splitMessageForSend(userMsg) {
  if (!userMsg) return { message: '', images: [], files: [] };
  const inlineImages = Array.isArray(userMsg.images) ? userMsg.images : [];
  const inlineFiles = Array.isArray(userMsg.files) ? userMsg.files : [];
  if (inlineImages.length > 0 || inlineFiles.length > 0) {
    return {
      message: formatOutboundUserText(userMsg) || (userMsg.text || '').trim(),
      images: inlineImages,
      files: inlineFiles,
    };
  }
  const { plainText, images } = renderMessageContent(userMsg.text || '');
  return {
    message: formatOutboundUserText(userMsg) || plainText,
    images,
    files: [],
  };
}

function messageClockLabel(msg) {
  if (typeof MessageTimeApi.messageClockLabel === 'function') {
    return MessageTimeApi.messageClockLabel(msg);
  }
  return msg?.time || '';
}

function now() {
  if (typeof MessageTimeApi.formatClock === 'function') return MessageTimeApi.formatClock(Date.now());
  return '';
}

function messagesStorageKey(sessionKey = currentSessionKey) {
  return `${STORAGE_PREFIX}${sessionKey || DEFAULT_SESSION_KEY}`;
}

function parseAgentIdFromSessionKey(sessionKey) {
  const match = /^agent:([^:]+):/.exec(sessionKey || '');
  return match ? match[1] : 'main';
}

const UNREAD_AGENTS_STORAGE_KEY = 'qizi-shell-unread-agents';

function readStoredUnreadAgentIds() {
  try {
    const raw = localStorage.getItem(UNREAD_AGENTS_STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    if (!Array.isArray(parsed)) return [];
    const seen = new Set();
    const ids = [];
    for (const entry of parsed) {
      const agentId = String(entry || '').trim();
      if (!agentId || seen.has(agentId)) continue;
      seen.add(agentId);
      ids.push(agentId);
    }
    return ids;
  } catch {
    return [];
  }
}

/** 有未读回复的其他 Agent，从左到右；后到的在右边并压住左边 */
let unreadAgentIds = readStoredUnreadAgentIds();

function saveUnreadAgentIds() {
  try {
    localStorage.setItem(UNREAD_AGENTS_STORAGE_KEY, JSON.stringify(unreadAgentIds));
  } catch {
    // ignore quota / private mode
  }
}

function sessionChatHasVisibleText(payload) {
  return Boolean(String(payload?.text || payload?.delta || '').trim());
}

function rememberShellMainKey(result) {
  const key = String(result?.mainKey || '').trim();
  if (key && !key.includes(':')) shellMainKey = key;
  const keys = result?.shellSessionKeys;
  if (!keys || typeof keys !== 'object') return;
  for (const [agentId, sessionKey] of Object.entries(keys)) {
    const id = String(agentId || '').trim();
    const stored = String(sessionKey || '').trim();
    if (id && stored) shellSessionKeyByAgent.set(id, stored);
  }
}

function shellSessionKeyForAgent(agentId) {
  const id = String(agentId || '').trim();
  if (id && shellSessionKeyByAgent.has(id)) return shellSessionKeyByAgent.get(id);
  return `agent:${id || 'main'}:${shellMainKey}`;
}

/** 只有这个 Agent 当前打开的那一本私聊才算未读。会议、定时任务和别的通道不算。 */
function visibleUnreadAgentId(sessionKey) {
  const key = String(sessionKey || '').trim();
  const agentId = parseAgentIdFromSessionKey(key);
  if (!agentId || key !== shellSessionKeyForAgent(agentId)) return '';
  return agentId;
}

function noteUnreadAgentFromSessionChat(payload) {
  if (!payload || !sessionChatHasVisibleText(payload)) return;
  const state = payload.state;
  if (state !== 'delta' && state !== 'final' && state !== 'aborted' && state !== 'error') return;
  const agentId = visibleUnreadAgentId(payload.sessionKey);
  if (!isTrackableUnreadAgent(agentId)) return;
  maybePlayNewMessageSound(payload);
  markAgentUnread(agentId);
}

/** 未读只认对话列表里的 Agent。目录未到之前先记下，目录到达后再丢掉列表外的 id。 */
function isTrackableUnreadAgent(agentId) {
  const id = String(agentId || '').trim();
  if (!id || id === currentAgentId) return false;
  if (agentCatalog.size === 0) return true;
  return agentCatalog.has(id);
}

function pruneUnreadAgentsToCatalog() {
  if (agentCatalog.size === 0) return;
  const next = unreadAgentIds.filter((id) => agentCatalog.has(id));
  if (next.length === unreadAgentIds.length) return;
  unreadAgentIds = next;
  saveUnreadAgentIds();
}




let messageSoundPreviewToken = 0;
let messageSoundPreviewAudio = null;




function markAgentUnread(agentId) {
  const id = String(agentId || '').trim();
  if (!isTrackableUnreadAgent(id) || unreadAgentIds.includes(id)) return;
  unreadAgentIds.push(id);
  saveUnreadAgentIds();
  renderUnreadAgentStack();
  refreshOpenAgentPopup();
}

function clearAgentUnread(agentId) {
  const id = String(agentId || '').trim();
  if (!id) return;
  const next = unreadAgentIds.filter((entry) => entry !== id);
  if (next.length === unreadAgentIds.length) return;
  unreadAgentIds = next;
  saveUnreadAgentIds();
  renderUnreadAgentStack();
  refreshOpenAgentPopup();
}

function refreshOpenAgentPopup() {
  if (!agentPopup || agentPopup.hidden) return;
  const agents = getAgentCatalogList();
  if (!agents.length) return;
  renderAgentPopup(agents);
}

function renderUnreadAgentStack() {
  if (!unreadAgentStackEl) return;
  pruneUnreadAgentsToCatalog();
  const ids = unreadAgentIds.filter((id) => id && id !== currentAgentId && agentCatalog.has(id));
  unreadAgentStackEl.innerHTML = '';
  if (!ids.length) {
    unreadAgentStackEl.hidden = true;
    return;
  }
  unreadAgentStackEl.hidden = false;
  ids.forEach((agentId, index) => {
    const agent = agentCatalog.get(agentId);
    if (!agent) return;
    const label = formatAgentLabel(agent);
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'unread-agent-chip';
    btn.style.zIndex = String(index + 1);
    btn.title = `未读 · ${label}`;
    btn.setAttribute('aria-label', `未读消息 · ${label}，切换 Agent`);
    btn.innerHTML = buildAgentAvatarInner(agent, 'unread');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      showAgentPopup();
    });
    unreadAgentStackEl.appendChild(btn);
  });
}

function formatAgentLabel(agent) {
  if (!agent) return '启孜';
  if (agent.label) return agent.label;
  if (agent.id === 'main') return '启孜';
  return agent.name || agent.id || '启孜';
}

function updateAgentTitleLabel(agent) {
  syncComposerWindowAvatar();
  if (!titlebarAgentAvatar) return;
  if (titlebarAgentBtn?.classList.contains('titlebar-agent-btn--meeting-view')) return;
  const info = agent || getCurrentAgentInfo();
  titlebarAgentAvatar.innerHTML = buildAgentAvatarInner(info, 'titlebar');
  if (titlebarAgentBtn) {
    titlebarAgentBtn.title = `切换 Agent · ${formatAgentLabel(info)}`;
    titlebarAgentBtn.setAttribute('aria-label', `切换 Agent · ${formatAgentLabel(info)}`);
  }
}

function openMessageHistoryWindow() {
  if (window.MeetingView?.isVisible?.()) return;
  const agent = getCurrentAgentInfo();
  void window.qizi.openHistory({
    sessionKey: currentSessionKey,
    agentId: currentAgentId,
    agentLabel: formatAgentLabel(agent),
    agent: {
      id: agent.id,
      label: formatAgentLabel(agent),
      emoji: agent.emoji || null,
      avatarDataUrl: agent.avatarDataUrl || null,
    },
  });
}

window.qizi.onArchiveFlush?.(async (payload) => {
  const requestId = payload?.requestId;
  try {
    const sessionKey = String(payload?.sessionKey || '').trim();
    if (sessionKey) {
      await ensureMessageArchiveLoaded(sessionKey);
      const exported = exportHistoryArchiveForSession(sessionKey);
      if (exported.length) writeMessageArchive(sessionKey, exported);
      await flushMessageArchive(sessionKey);
    }
    window.qizi.finishArchiveFlush?.({ requestId, ok: true });
  } catch (err) {
    window.qizi.finishArchiveFlush?.({ requestId, ok: false, error: err?.message || 'flush failed' });
  }
});
window.qizi.onCopyEditDeliver?.(async (payload) => {
  const result = await deliverCopyEditPrompt(payload?.text, payload?.sessionKey);
  window.qizi.finishCopyEditDeliver?.({ requestId: payload?.requestId, result });
});

function applyAgentCatalog(agents) {
  agentCatalog = new Map();
  if (Array.isArray(agents)) {
    for (const agent of agents) {
      if (agent?.id) agentCatalog.set(agent.id, agent);
    }
  }
  renderUnreadAgentStack();
}

function getAgentCatalogList() {
  return [...agentCatalog.values()];
}

function handleAgentsCatalogUpdated(result) {
  if (!result?.ok || !Array.isArray(result.agents)) return;
  rememberShellMainKey(result);
  applyAgentCatalog(result.agents);
  const activeAgent = result.agents.find((entry) => entry.id === currentAgentId);
  if (activeAgent) updateAgentTitleLabel(activeAgent);
  if (agentPopup && !agentPopup.hidden) {
    renderAgentPopup(result.agents);
  }
  void warmOtherAgentHistories();
  if (forwardModal && !forwardModal.hidden && forwardAgentsListEl) {
    renderForwardAgentList(result.agents);
  }
}

function getCurrentAgentInfo() {
  return agentCatalog.get(currentAgentId) || { id: currentAgentId, label: formatAgentLabel({ id: currentAgentId }) };
}

function agentAvatarFallbackText(agent) {
  const emoji = agent?.emoji;
  if (emoji && emoji.trim()) return emoji.trim();
  const label = formatAgentLabel(agent);
  return label.slice(0, 1) || '启';
}

function isEmojiLike(text) {
  return /\p{Extended_Pictographic}/u.test(text);
}

function buildAgentAvatarInner(agent, variant) {
  const label = formatAgentLabel(agent);
  const safeLabel = escapeHtml(label);
  if (agent?.avatarDataUrl) {
    return `<span class="agent-avatar agent-avatar-${variant}" role="img" aria-label="${safeLabel}"><img src="${agent.avatarDataUrl}" alt="${safeLabel}"></span>`;
  }
  const fallback = agentAvatarFallbackText(agent);
  const safeFallback = escapeHtml(fallback);
  const kind = isEmojiLike(fallback) ? 'emoji' : 'letter';
  return `<span class="agent-avatar agent-avatar-${variant} agent-avatar-${kind}" role="img" aria-label="${safeLabel}">${safeFallback}</span>`;
}

function renderMessageAvatarHtml(who) {
  if (who === 'me') {
    return '<div class="msg-avatar msg-avatar-me">我</div>';
  }
  const agent = getCurrentAgentInfo();
  const label = escapeHtml(formatAgentLabel(agent));
  if (agent?.avatarDataUrl) {
    return `<div class="msg-avatar msg-avatar-them" role="img" aria-label="${label}"><img src="${agent.avatarDataUrl}" alt="${label}"></div>`;
  }
  const fallback = agentAvatarFallbackText(agent);
  const emojiClass = isEmojiLike(fallback) ? ' msg-avatar-emoji' : '';
  return `<div class="msg-avatar msg-avatar-them${emojiClass}" role="img" aria-label="${label}">${escapeHtml(fallback)}</div>`;
}

async function loadAgentCatalog() {
  try {
    const result = await window.qizi.listAgents();
    if (!result?.ok) return result;
    rememberShellMainKey(result);
    applyAgentCatalog(result.agents);
    const agent = result.agents.find((entry) => entry.id === currentAgentId);
    if (agent) updateAgentTitleLabel(agent);
    render();
    return result;
  } catch (err) {
    return { ok: false, error: err.message || String(err), agents: [] };
  }
}

function setStatus(text, kind) {
  if (!statusEl) return;
  statusEl.textContent = text;
  statusEl.dataset.kind = kind || '';
}

function syncMemoryToArchive(sessionKey = currentSessionKey) {
  if (!ENABLE_LOCAL_MESSAGE_SAVE) return;
  const completed = messages.filter((m) => !m.streaming && !m.queued && m.kind !== 'tool');
  appendCompletedMessagesToArchive(sessionKey, completed);
}

function loadMessages() {
  // 主窗口只显示当前网关会话。本地归档留给历史窗口，上下文为 0 的空会话不能先被旧气泡填满。
  messages = [];
}

function readStoredMessagesForSession(sessionKey) {
  if (!ENABLE_LOCAL_MESSAGE_SAVE) return [];
  return exportHistoryArchiveForSession(sessionKey);
}

function stripInboundExternalMessages(list) {
  if (!Array.isArray(list)) return [];
  return list.filter((m) => !m?.external);
}

/** 被动同步（转发/Webchat）：与 webchat 一致，以 Gateway 历史为准 */
function mergePassiveSessionFromGateway(localMessages, serverMessages) {
  const local = stripInboundExternalMessages(localMessages);
  return buildDisplayHistoryFromGateway(serverMessages, local);
}

function schedulePassiveSessionRefresh(sessionKey, { immediate = false } = {}) {
  const key = String(sessionKey || '').trim();
  if (!key) return;
  const prev = passiveSessionRefreshTimers.get(key);
  if (prev) clearTimeout(prev);
  if (immediate) {
    passiveSessionRefreshTimers.delete(key);
    void refreshSessionFromGateway(key);
    return;
  }
  passiveSessionRefreshTimers.set(key, setTimeout(() => {
    passiveSessionRefreshTimers.delete(key);
    void refreshSessionFromGateway(key);
  }, PASSIVE_SESSION_REFRESH_MS));
}

async function refreshSessionFromGateway(sessionKey, options = {}) {
  if (!sessionKey || !window.qizi?.loadHistoryForSession) return false;
  const waitForChange = options.waitForChange === true;
  const maxRetries = Number.isFinite(options.retries) ? options.retries : 0;
  let baselineSig = null;
  await ensureMessageArchiveLoaded(sessionKey);
  if (waitForChange) {
    baselineSig = historySignature(readStoredMessagesForSession(sessionKey));
  }
  try {
    let result = null;
    for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
      result = await window.qizi.loadHistoryForSession({ sessionKey });
      if (!result?.ok || !Array.isArray(result.messages)) {
        return false;
      }
      const sig = historySignature(result.messages);
      const changed = baselineSig == null || sig !== baselineSig;
      if (!waitForChange) {
        if (result.messages.length > 0 || attempt >= maxRetries) break;
      } else if (changed || attempt >= maxRetries) {
        break;
      }
      await new Promise((resolve) => {
        setTimeout(resolve, FORWARD_HISTORY_RETRY_MS);
      });
    }
    const local = readRawStoredMessagesForSession(sessionKey);
    const merged = mergePassiveSessionFromGateway(local, result.messages);
    const replaceLive = options.replaceLiveView === true;
    if (sessionKey === currentSessionKey && !replaceLive) {
      appendCompletedMessagesToArchive(
        sessionKey,
        merged.filter((m) => !m.streaming && !m.queued),
      );
      return true;
    }
    commitSessionMessages(sessionKey, merged);
    return true;
  } catch (err) {
    console.warn('[qizi] 同步 session 历史失败', sessionKey, err);
    return false;
  }
}

function commitSessionMessages(sessionKey, nextMessages) {
  const finalized = finalizeHistoryMessages(nextMessages);
  const completed = finalized.filter((m) => !m.streaming && !m.queued);
  appendCompletedMessagesToArchive(sessionKey, completed);
  if (sessionKey === currentSessionKey) {
    messages = finalized;
    syncCurrentRunIdFromMessages();
    render();
  }
}

async function refreshForwardTargetSessions(result) {
  const sessionKeys = [...new Set(
    (Array.isArray(result?.results) ? result.results : [])
      .filter((entry) => entry?.ok && entry.sessionKey && !entry.deduped)
      .map((entry) => entry.sessionKey),
  )];
  for (const sessionKey of sessionKeys) {
    await refreshSessionFromGateway(sessionKey, {
      retries: FORWARD_HISTORY_MAX_RETRIES,
      waitForChange: true,
      replaceLiveView: sessionKey === currentSessionKey,
    });
  }
}

async function openExecAgentAfterMeetingForward(detail) {
  const agentId = String(detail?.agentId || '').trim();
  const sessionKey = String(detail?.sessionKey || '').trim();
  const label = detail?.label || agentId || '执行 Agent';
  if (!agentId) return;

  if (window.MeetingView?.isVisible?.()) {
    window.MeetingView.leaveView();
  }

  if (agentId !== currentAgentId) {
    await switchToAgent(agentId);
  }

  const targetKey = sessionKey || currentSessionKey;
  await refreshSessionFromGateway(targetKey, {
    retries: FORWARD_HISTORY_MAX_RETRIES,
    waitForChange: true,
    replaceLiveView: true,
  });
  resetOutboundChatState({ clearQueue: true });
  render();
  setStatus(`会议结论已转发至 ${label}`, 'ok');
}

function updateStreamingBubble(runId) {
  if (!messagesEl || runId == null) return;
  const m = findAssistantStreamTarget(runId)
    || findStreamingMessageByRunId(runId);
  if (!m) {
    render();
    return;
  }
  const msgIndex = messages.indexOf(m);
  if (msgIndex < 0) {
    render();
    return;
  }
  const msgId = m.id != null ? String(m.id) : '';
  let row = msgId
    ? messagesEl.querySelector(`[data-msg-id="${CSS.escape(msgId)}"]`)
    : null;
  // 同一 runId 在本轮会有多条助手消息（过程段 + 最终段），绝不能用 data-run-id（会命中发送时的占位行）
  if (!row) {
    render();
    row = msgId
      ? messagesEl.querySelector(`[data-msg-id="${CSS.escape(msgId)}"]`)
      : null;
    if (!row) return;
  }
  const bubble = row.querySelector('.msg-bubble');
  if (bubble) {
    const plain = bubble.querySelector(':scope > pre.msg-stream-plain');
    const onlyPlain = plain && bubble.childElementCount === 1;
    if (onlyPlain && m.streaming) {
      const next = renderMessageContent(m.text || '', { streaming: true }).plainText;
      if (plain.textContent !== next) plain.textContent = next;
    } else {
      bubble.innerHTML = renderMessageBubbleContent(m, msgIndex).html;
      if (!m.streaming) window.QiziCodeBlocks?.decorate(bubble);
    }
  }
  const meta = row.querySelector('.msg-meta');
  if (meta) {
    const suffix = m.queued ? ' · 排队中' : (m.streaming ? ' · 输入中…' : '');
    const nextMeta = `${messageClockLabel(m)}${suffix}`;
    if (meta.textContent !== nextMeta) meta.textContent = nextMeta;
  }
  if (isMessageListPinned(messagesEl)) {
    const top = messagesEl.scrollHeight;
    if (messagesEl.scrollTop !== top) {
      suppressScrollPinUpdate += 1;
      messagesEl.scrollTop = top;
      suppressScrollPinUpdate -= 1;
    }
  } else {
    syncScrollBottomButton();
  }
}

function isLocalOwnedActiveRun() {
  if (!busy || activeRunId == null) return false;
  const target = messages.find((m) => runIdsMatch(m.runId, activeRunId));
  return Boolean(target && !target.external);
}

function stopSessionWatch() {
  if (sessionWatchTimer) {
    clearInterval(sessionWatchTimer);
    sessionWatchTimer = null;
  }
}

function composerHasFocus() {
  const active = document.activeElement;
  if (active && composerEl && composerEl.contains(active)) return true;
  // 输入框被挪进独立窗口后，焦点在那个窗口里，主窗口的 activeElement 看不出来。
  const popup = composerPopupWindow;
  if (!popup || popup.closed) return false;
  try {
    return Boolean(popup.document && popup.document.hasFocus());
  } catch {
    return false;
  }
}

let lastComposerEditAt = 0;
const COMPOSER_EDIT_QUIET_MS = 1500;

function noteComposerEdit() {
  lastComposerEditAt = Date.now();
}

// 只有正在打字时才停整页重拉。输入窗一直挂着焦点、人已经离开时仍要收新消息。
function composerIsBeingEdited() {
  if (!composerHasFocus()) return false;
  return Date.now() - lastComposerEditAt < COMPOSER_EDIT_QUIET_MS;
}

async function tickSessionWatch() {
  if (!ENABLE_GATEWAY_HISTORY_SYNC) return;
  if (sessionSwitchSettling) return;
  if (window.MeetingView?.isVisible?.()) return;
  if (!connected) return;
  // 本机流式走 IPC。这时再拉 chat.history 会整表重绘，输入跟着卡，
  // 网关空闲标志一闪还会把还在跑的回合收掉。
  if (isLocalOwnedActiveRun()) return;
  // 正在打字时不要整页重拉。整表重绘会把正在打的字卡住。
  if (composerIsBeingEdited()) return;

  const nowMs = Date.now();
  if (nowMs - lastSessionSyncAt < SESSION_SYNC_MIN_MS) return;

  try {
    const sessionInfo = await window.qizi.getSessionInfo();
    if (!sessionInfo?.ok) return;

    lastSessionSyncAt = nowMs;

    if (!sessionInfo.hasActiveRun) {
      // 本机这一轮还在，网关的 hasActiveRun 却会在工具之间闪成 false。
      // 这时收掉气泡并放开发送，前台就像已经结束，后台其实还在跑。
      if (isLocalOwnedActiveRun() || toolsRunning() || toolHoldFresh()) return;
      const waiting = busy || messages.some((m) => m.streaming);
      const liveRecently = messages.some((m) => {
        if (m.who !== 'them' || !m.streaming || isToolTimelineMessage(m)) return false;
        const started = m.lastDeltaAt || m.streamingStartedAt || 0;
        return started > 0 && Date.now() - started < 15000;
      });
      if (waiting && !liveRecently) {
        await syncHistoryFromGateway({ force: true });
        clearStaleStreamingState({ force: true });
        render();
      } else {
        const history = await window.qizi.loadHistory();
        if (!history?.ok) return;
        const signature = historySignature(history.messages);
        if (signature !== lastSyncedHistorySignature) {
          await syncHistoryFromGateway();
        }
      }
      return;
    }

    if (isLocalOwnedActiveRun()) return;

    await syncHistoryFromGateway({ preserveExternalStream: true });
  } catch {
    // ignore background sync errors
  }
}

function startSessionWatch() {
  if (!ENABLE_GATEWAY_HISTORY_SYNC) {
    stopSessionWatch();
    return;
  }
  stopSessionWatch();
  sessionWatchTimer = setInterval(() => {
    tickSessionWatch();
  }, SESSION_WATCH_MS);
}

let lastOwnedRunFinishedAt = 0;

function continuationExtendsShown(payload) {
  const shown = getLastFinalizedAssistantText().trim();
  const incoming = String(payload?.text || payload?.delta || '').trim();
  if (!shown || !incoming || incoming.length <= shown.length) return false;
  return incoming.startsWith(shown);
}

function applyCurrentSessionContinuation(payload) {
  if (payload.state === 'delta') {
    // 刚结束的回声丢掉。真的还在往下写（全文比已显示的更长）要接回同一个气泡。
    if (!busy && Date.now() - lastOwnedRunFinishedAt < 15000 && !continuationExtendsShown(payload)) return;
    if (!busy) {
      setBusy(true);
      if (payload.runId != null) activeRunId = payload.runId;
      else if (activeRunId == null) {
        currentRunId += 1;
        activeRunId = currentRunId;
      }
    }
    ensureChatTimeline().enqueueDelta({
      runId: activeRunId,
      delta: payload.delta,
      replace: payload.replace === true,
      fullText: payload.text,
      external: true,
      gatewayRunId: payload.gatewayRunId || null,
    });
    setStatus('回复中…', 'pending');
    return;
  }

  if (payload.state === 'final' || payload.state === 'aborted' || payload.state === 'error') {
    const runId = activeRunId;
    if (payload.state === 'final' && (runId == null || !findAssistantStreamTarget(runId))) {
      void reconcileOpenSessionTail();
    } else {
      ensureChatTimeline().enqueueDone({
        runId,
        text: payload.text,
        error: payload.state === 'error' ? (payload.error || 'chat error') : null,
        aborted: payload.state === 'aborted',
        replace: payload.replace === true,
      });
    }
    if (!busy) setStatus('已连接', 'ok');
  }
}

async function applyGatewaySessionChat(payload) {
  noteUnreadAgentFromSessionChat(payload);
  if (!payload || isLocalOwnedActiveRun()) return;
  if (window.MeetingView?.isVisible?.()) return;

  const sessionKey = String(payload.sessionKey || currentSessionKey).trim() || currentSessionKey;
  const isViewing = sessionKey === currentSessionKey;

  if (payload.passive) {
    const terminal = payload.state === 'final' || payload.state === 'aborted' || payload.state === 'error';
    if (isViewing) {
      if (terminal) void reconcileOpenSessionTail();
    } else {
      schedulePassiveSessionRefresh(sessionKey, { immediate: terminal });
    }
    if (isViewing && terminal && !busy) setStatus('已连接', 'ok');
    return;
  }

  if (isViewing) {
    applyCurrentSessionContinuation(payload);
    return;
  }

  const gatewayRunId = payload.gatewayRunId || null;
  let list = isViewing ? messages : [...readStoredMessagesForSession(sessionKey)];

  if (payload.state === 'delta') {
    let target = findPassiveStreamingTarget(list, gatewayRunId);
    if (!target) {
      const runId = isViewing ? (++currentRunId) : `gw-${String(gatewayRunId || Date.now())}`;
      target = {
        who: 'them',
        text: payload.text || payload.delta || '',
        time: now(),
        streaming: true,
        runId,
        external: true,
        gatewayRunId,
      };
      list = [...list, target];
    } else {
      const updated = { ...target };
      if (payload.text && payload.text.length >= (updated.text || '').length) {
        updated.text = payload.text;
      } else if (payload.delta) {
        const incoming = String(payload.delta || '');
        if (incoming) {
          updated.text = payload.replace === true
            ? incoming
            : `${updated.text || ''}${incoming}`;
        }
      }
      updated.streaming = true;
      updated.external = true;
      if (gatewayRunId) updated.gatewayRunId = gatewayRunId;
      list = list.map((m) => (m === target ? updated : m));
      target = updated;
    }
    commitSessionMessages(sessionKey, list);
    if (isViewing) {
      scheduleStreamingUpdate(target.runId);
      setStatus('Webchat 回复中…', 'pending');
    }
    return;
  }

  if (payload.state === 'final' || payload.state === 'aborted' || payload.state === 'error') {
    schedulePassiveSessionRefresh(sessionKey, { immediate: true });
    setStatus('已连接', 'ok');
  }
}

function findAssistantStreamTarget(runId) {
  return ensureChatTimeline().findStreaming(runId ?? activeRunId);
}

function paintStreamingBubble(runId) {
  streamRenderRunId = runId;
  if (streamPaintRaf != null || streamPaintTimer) return;
  const wait = STREAM_PAINT_MIN_MS - (Date.now() - lastStreamRenderAt);
  const paint = () => {
    streamPaintRaf = null;
    streamPaintTimer = null;
    lastStreamRenderAt = Date.now();
    updateStreamingBubble(streamRenderRunId);
  };
  if (wait > 0) {
    streamPaintTimer = setTimeout(paint, wait);
    return;
  }
  streamPaintRaf = requestAnimationFrame(paint);
}

function scheduleStreamingUpdate(runId) {
  paintStreamingBubble(runId);
}

function applyStreamingDelta(delta, runId, replace) {
  if (userAborted) return;
  ensureChatTimeline().enqueueDelta({
    runId: runId ?? activeRunId,
    delta,
    replace: replace === true,
  });
}

function userMessageHasPayload(m) {
  return m?.who === 'me' && (
    Boolean(m.text)
    || Boolean(m.quote?.text)
    || (Array.isArray(m.images) && m.images.length > 0)
    || (Array.isArray(m.files) && m.files.length > 0)
  );
}

function toChatPayload(assistantMsg) {
  let userMsg = null;
  if (assistantMsg) {
    const idx = messages.indexOf(assistantMsg);
    if (idx > 0) {
      for (let i = idx - 1; i >= 0; i -= 1) {
        if (userMessageHasPayload(messages[i])) {
          userMsg = messages[i];
          break;
        }
      }
    }
  }
  if (!userMsg) {
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      if (userMessageHasPayload(messages[i]) && !messages[i].streaming) {
        userMsg = messages[i];
        break;
      }
    }
  }
  if (!userMsg) {
    return { message: '', images: [], files: [] };
  }
  return splitMessageForSend(userMsg);
}

function historySignature(historyMessages) {
  if (!Array.isArray(historyMessages) || historyMessages.length === 0) return '0';
  const finalized = finalizeHistoryMessages(historyMessages);
  if (!finalized.length) return '0';
  const tail = finalized.slice(-3);
  const tailSig = tail.map((m) => {
    const textLen = (m.text || '').length;
    const stream = m.streaming ? 's' : 'd';
    return `${m.who}:${stream}:${textLen}:${m.sentAtMs ?? ''}`;
  }).join('|');
  return `${finalized.length}|${tailSig}`;
}

async function syncHistoryFromGateway(options = {}) {
  if (!ENABLE_GATEWAY_HISTORY_SYNC) return;
  const task = () => syncHistoryFromGatewayOnce(options);
  const run = syncHistoryChain.then(task, task);
  syncHistoryChain = run.catch(() => {});
  return run;
}

function historyViewMovedOn(epoch, sessionKey) {
  return epoch !== chatScopeEpoch || sessionKey !== currentSessionKey;
}

/** 一轮结束时对最新一页，把本地还没有的消息补上并保存。 */
async function reconcileOpenSessionTail() {
  if (handoffUi.isRunning()) return false;
  if (!ENABLE_GATEWAY_HISTORY_SYNC || !window.qizi?.loadHistory) return false;
  if (gatewayTailWouldInterruptLiveRun()) return false;
  const epochAtStart = chatScopeEpoch;
  const sessionAtStart = currentSessionKey;
  await ensureMessageArchiveLoaded(sessionAtStart);
  let tail = null;
  try {
    tail = await window.qizi.loadHistory({ scope: 'tail' });
  } catch (err) {
    console.warn('[qizi] 拉取最新一页失败', err);
    return false;
  }
  if (handoffUi.isRunning()) return false;
  if (!tail?.ok || !Array.isArray(tail.messages)) return false;
  const tailKey = String(tail.sessionKey || sessionAtStart).trim();
  if (historyViewMovedOn(epochAtStart, sessionAtStart) || (tailKey && tailKey !== currentSessionKey)) {
    if (tailKey) await ensureMessageArchiveLoaded(tailKey);
    rememberReconciledHistory(
      tailKey,
      absorbServerMessages(readRawStoredMessagesForSession(tailKey), tail.messages),
    );
    return false;
  }
  if (gatewayTailWouldInterruptLiveRun()) return false;
  const priorInflight = messages.filter((message) => message.streaming);
  let nextMessages = absorbServerMessages(messages, tail.messages);
  if (priorInflight.length > 0) {
    nextMessages = reattachInFlightStreaming(nextMessages, priorInflight);
  }
  const changed = historySignature(nextMessages) !== historySignature(messages);
  if (changed) {
    messages = nextMessages;
    render({ scrollToBottom: isMessageListPinned(messagesEl) });
  }
  rememberReconciledHistory(sessionAtStart, messages);
  return changed;
}

function gatewayTailWouldInterruptLiveRun() {
  if (isLocalOwnedActiveRun()) return true;
  return messages.some((message) => message.who === 'them' && message.streaming && !message.external);
}

async function syncHistoryFromGatewayOnce(options = {}) {
  if (!ENABLE_GATEWAY_HISTORY_SYNC) return;
  // 交接摘要还在同一条旧会话里生成。这期间去同步，会把摘要提示、压缩提示和旧聊天一起画出来。
  if (handoffUi.isRunning() && options.freshSession !== true) return;
  if (sessionSwitchSettling && options.duringSwitch !== true) return;
  if (!window.qizi.loadHistory) return;
  const epochAtStart = chatScopeEpoch;
  const sessionAtStart = currentSessionKey;
  await ensureMessageArchiveLoaded(sessionAtStart);
  const fullPromise = window.qizi.loadHistory().catch((err) => {
    console.warn('[qizi] 拉取服务端历史失败', err);
    return null;
  });
  try {
    const externalStreamOpen = messages.some((message) => message.external && message.streaming);
    // 交接后的新会话不能先拿旧气泡去吸收网关尾页，否则整段旧聊天会先画回来。
    if (!options.freshSession && !externalStreamOpen) {
      await reconcileOpenSessionTail();
      if (historyViewMovedOn(epochAtStart, sessionAtStart)) return;
    }

    const result = await fullPromise;
    if (result?.ok && Array.isArray(result.messages) && result.messages.length > 0) {
      const savedKey = String(result.sessionKey || sessionAtStart).trim();
      if (historyViewMovedOn(epochAtStart, sessionAtStart)) {
        rememberReconciledHistory(
          savedKey,
          syncedArchiveList(savedKey, result.messages),
        );
        return;
      }
    }
    if (!result || historyViewMovedOn(epochAtStart, sessionAtStart)) return;
    if (!result?.ok || !Array.isArray(result.messages)) return;

    if (applyLoadedSessionKey(result)) {
      lastSyncedHistorySignature = '';
    }

    if (isLocalOwnedActiveRun() && options.force !== true) {
      rememberReconciledHistory(
        currentSessionKey,
        syncedArchiveList(currentSessionKey, result.messages),
      );
      return;
    }

    if (!options.force && messages.some((m) => m.who === 'them' && m.streaming && !m.external)) {
      rememberReconciledHistory(
        currentSessionKey,
        syncedArchiveList(currentSessionKey, result.messages),
      );
      return;
    }

    const preserveExternal = options.preserveExternalStream === true
      || messages.some((m) => m.external && m.streaming);
    if (!preserveExternal) {
      clearStaleStreamingState();
    } else {
      const streamingThem = messages.filter((m) => m.who === 'them' && m.streaming);
      for (const sm of streamingThem) {
        if (sm.conciseLive) continue;
        const relevantThem = findRelevantAssistantFromHistory(result.messages, sm);
        if (relevantThem && shouldApplyHistoryStreamText(sm, relevantThem.text)) {
          sm.text = relevantThem.text;
          scheduleStreamingUpdate(sm.runId);
        }
      }
      const countBefore = messages.length;
      adoptConciseLivePreview(result.messages);
      rememberReconciledHistory(
        currentSessionKey,
        syncedArchiveList(currentSessionKey, result.messages),
      );
      if (messages.length !== countBefore) render();
      return;
    }

    if (result.messages.length === 0 && messages.length > 0 && options.allowEmptyServer !== true) return;

    if (handoffUi.isRunning() && options.freshSession !== true) return;
    const priorInflight = options.freshSession ? [] : messages.filter((m) => m.streaming);
    // 新会话只显示网关重置后的记录。旧会话里没对上编号、还标着待确认的用户气泡
    // 不能再贴到新会话末尾，那些话已经留在历史归档里。
    const localOverlay = options.freshSession ? [] : messages;
    let nextMessages = buildDisplayHistoryFromGateway(result.messages, localOverlay);
    if (priorInflight.length > 0) {
      nextMessages = reattachInFlightStreaming(nextMessages, priorInflight);
    }

    const nextSignature = historySignature(nextMessages);
    rememberReconciledHistory(currentSessionKey, nextMessages);
    if (nextSignature === lastSyncedHistorySignature) return;
    lastSyncedHistorySignature = nextSignature;
    messages = nextMessages;

    render();
    refreshSessionInfo();
  } catch (err) {
    console.warn('[qizi] 拉取服务端历史失败', err);
  }
}

function stopStreamHistoryPoll() {
  if (streamPollTimer) {
    clearInterval(streamPollTimer);
    streamPollTimer = null;
  }
  streamPollStableCount = 0;
}

async function pollExternalStreamHistoryOnce(runId) {
  const target = findAssistantStreamTarget(runId);
  if (!target || !target.streaming || !target.external) {
    stopStreamHistoryPoll();
    return;
  }

  try {
    const [historyResult, sessionInfo] = await Promise.all([
      window.qizi.loadHistory(),
      window.qizi.getSessionInfo(),
    ]);

    if (historyResult?.ok) {
      const relevantThem = findRelevantAssistantFromHistory(historyResult.messages, target);
      if (relevantThem && shouldApplyHistoryStreamText(target, relevantThem.text)) {
        target.text = relevantThem.text;
        streamPollStableCount = 0;
        scheduleStreamingUpdate(runId);
      } else {
        streamPollStableCount += 1;
      }
    }

    if (sessionInfo?.ok && !sessionInfo.hasActiveRun && streamPollStableCount >= 2) {
      finishAssistant({ runId });
      stopStreamHistoryPoll();
    }
  } catch {
    // ignore transient poll errors
  }
}

function startExternalStreamHistoryPoll(runId) {
  stopStreamHistoryPoll();
  streamPollTimer = setInterval(() => {
    pollExternalStreamHistoryOnce(runId);
  }, 2000);
}

async function resumeInterruptedSession(options = {}) {
  if (isLocalOwnedActiveRun()) return;

  const sessionInfo = await window.qizi.getSessionInfo();
  if (!sessionInfo?.ok || !sessionInfo.hasActiveRun) {
    clearStaleStreamingState({ force: true });
    return;
  }

  await syncHistoryFromGateway({ preserveExternalStream: true });

  const existing = findExternalStreamingTarget(externalSessionRunId);
  if (existing) {
    setBusy(true);
    activeRunId = existing.runId;
    startExternalStreamHistoryPoll(existing.runId);
    return;
  }

  const history = await window.qizi.loadHistory();
  const serverText = history?.ok
    ? String([...history.messages].reverse().find((message) => message.who === 'them')?.text || '')
    : '';

  const localStreaming = [...messages].reverse().find((m) => m.who === 'them' && m.streaming);
  if (localStreaming) {
    if (serverText && assistantTextCovers(localStreaming.text, serverText)) {
      localStreaming.streaming = false;
      if (!messages.some((message) => message.streaming)) setBusy(false);
      render();
      return;
    }
    if (
      serverText.trim().startsWith(String(localStreaming.text || '').trim())
      && serverText.trim().length > String(localStreaming.text || '').trim().length
    ) {
      localStreaming.text = serverText;
      localStreaming.lastDeltaAt = Date.now();
    }
    setBusy(true);
    activeRunId = localStreaming.runId;
    startExternalStreamHistoryPoll(localStreaming.runId);
    render();
    return;
  }

  const shown = lastAssistantMessage();
  if (shown && serverText && assistantTextCovers(shown.text, serverText)) {
    return;
  }
  if (
    shown
    && !shown.streaming
    && serverText.trim().startsWith(String(shown.text || '').trim())
    && serverText.trim().length > String(shown.text || '').trim().length
  ) {
    shown.text = serverText;
    shown.streaming = true;
    shown.external = Boolean(options.external);
    shown.lastDeltaAt = Date.now();
    if (shown.runId == null) {
      currentRunId += 1;
      shown.runId = currentRunId;
    }
    setBusy(true);
    activeRunId = shown.runId;
    render();
    setStatus(options.external ? 'Webchat 回复中，同步…' : '检测到进行中的回复，正在续传…', 'pending');
    await pollExternalStreamHistoryOnce(shown.runId);
    if (shown.external) startExternalStreamHistoryPoll(shown.runId);
    return;
  }

  currentRunId += 1;
  const target = {
    who: 'them',
    text: '…',
    time: now(),
    streaming: true,
    runId: currentRunId,
    streamingStartedAt: Date.now(),
    lastDeltaAt: Date.now(),
    external: Boolean(options.external),
  };
  messages.push(target);

  if (history?.ok) {
    const relevantThem = findRelevantAssistantFromHistory(history.messages, target);
    if (relevantThem && shouldApplyHistoryStreamText(target, relevantThem.text)) {
      target.text = relevantThem.text;
    }
  }

  setBusy(true);
  activeRunId = target.runId;
  render();
  setStatus(options.external ? 'Webchat 回复中，同步…' : '检测到进行中的回复，正在续传…', 'pending');

  await pollExternalStreamHistoryOnce(target.runId);
  if (target.external) {
    startExternalStreamHistoryPoll(target.runId);
  }
}

function finishAssistant({ error, runId, text, aborted, replace } = {}) {
  ensureChatTimeline().enqueueDone({
    runId: runId ?? activeRunId,
    text,
    error,
    aborted,
    replace: replace === true,
  });
}

function formatAgentCurrentModel(agent) {
  if (!agent) return '—';
  const qualified = agent.currentModelQualified
    || (agent.currentModelProvider && agent.currentModel
      ? `${agent.currentModelProvider}/${agent.currentModel}`
      : null);
  if (qualified) return formatModelShortName(qualified);
  if (agent.currentModel) return formatModelShortName(agent.currentModel);
  if (agent.defaultModel) return formatModelShortName(agent.defaultModel);
  return '—';
}

function formatModelShortName(name) {
  if (!name) return '—';
  const parts = String(name).split('/');
  if (parts.length >= 3 && parts[1].startsWith('@')) {
    return parts.slice(1).join('/');
  }
  if (parts.length >= 2) {
    return parts[parts.length - 1];
  }
  return name;
}

function formatCatalogEntryLabel(entry) {
  return entry?.name || entry?.id || '未知模型';
}

function formatCatalogEntryQualified(entry) {
  if (typeof entry?.qualified === 'string' && entry.qualified.trim()) {
    return entry.qualified.trim();
  }
  if (entry?.provider && entry?.id) {
    return `${entry.provider}/${entry.id}`;
  }
  const alias = String(entry?.alias || '').trim();
  if (alias) return alias;
  return null;
}

function setModelBadgeText(text) {
  if (modelBadge) modelBadge.textContent = text || '—';
}

const handoffUi = window.HandoffUi.create({
  getMessages: () => messages,
  setMessages: (next) => { messages = next; },
  sessionKey: () => currentSessionKey,
  autoHandoffEnabled: () => autoHandoffEnabled,
  setAutoHandoffEnabled: (value) => { autoHandoffEnabled = value; },
  autoHandoffThreshold: () => autoHandoffThreshold,
  setAutoHandoffThreshold: (value) => { autoHandoffThreshold = value; },
  isBusy: () => busy,
  isConnected: () => connected,
  hasPendingOutbound: () => pendingOutbound,
  isLocalOwnedActiveRun,
  setStatus,
  bumpChatEpoch: () => { chatScopeEpoch += 1; },
  deleteLiveSnapshot: (key) => { liveSessionSnapshots.delete(key); },
  rememberLiveSnapshot: rememberLiveSessionSnapshot,
  setLastSyncedSignature: (value) => { lastSyncedHistorySignature = value; },
  maybePlayNewMessageSound,
  rememberReconciledHistory,
  syncedArchiveList,
  appendCompletedMessagesToArchive,
  flushMessageArchive,
  syncHistoryFromGateway,
  refreshSessionInfo: (...args) => refreshSessionInfo(...args),
  parseAgentId: parseAgentIdFromSessionKey,
  formatAgentLabel,
  agentCatalogGet: (id) => agentCatalog.get(id),
  inputEl: () => inputEl,
  hideAgentPopup,
  hideCommandPopup,
  hideModelPopup,
  hideSessionControlsPopup,
  hidePermissionPopup,
  hideChannelPopup,
  hideAttachPopup,
  hideEmojiPicker,
  hideAppMenu,
});
const {
  refreshHandoffBarForAgent,
  cancelHandoffCountdown,
  applyAutoHandoffSettings,
  executeSessionHandoff,
  maybeScheduleAutoHandoff,
  updateContextMeter,
  hideContextUsagePopup,
  showContextUsagePopup,
} = handoffUi;
async function refreshSessionInfo() {
  if (!window.qizi.getSessionInfo) return;
  try {
    const result = await window.qizi.getSessionInfo();
    if (!result?.ok) return;
    currentModelQualified = result.qualified || null;
    const label = result.model || result.provider || '—';
    setModelBadgeText(formatModelShortName(label));
    updateContextMeter(result.context);
    refreshSessionControlsBadge();
    void refreshSessionPermission();
  } catch {
    // ignore
  }
}

async function refreshCurrentModelBadge() {
  return refreshSessionInfo();
}

async function loadModelCatalog(force) {
  const now = Date.now();
  if (!force && modelCatalogCache && modelCatalogExpiresAt > now) {
    return modelCatalogCache;
  }
  const result = await window.qizi.listModels();
  if (!result?.ok) {
    throw new Error(result?.error || '无法加载模型列表');
  }
  modelCatalogCache = Array.isArray(result.models) ? result.models : [];
  modelCatalogAgentId = result.agentId || currentAgentId;
  modelCatalogExpiresAt = now + MODEL_CATALOG_TTL_MS;
  return modelCatalogCache;
}

function handleModelsCatalogUpdated(result) {
  if (!result?.ok || !Array.isArray(result.models)) return;
  if (result.agentId && result.agentId !== currentAgentId) return;
  modelCatalogCache = result.models;
  modelCatalogAgentId = result.agentId || currentAgentId;
  modelCatalogExpiresAt = Date.now() + MODEL_CATALOG_TTL_MS;
  if (modelPopup && !modelPopup.hidden) {
    void refreshCurrentModelBadge();
    renderModelPopup(result.models);
  }
}

function hideAgentPopup() {
  if (!agentPopup) return;
  agentPopup.hidden = true;
  agentPopup.innerHTML = '';
  if (titlebarAgentBtn) {
    titlebarAgentBtn.classList.remove('open');
    titlebarAgentBtn.setAttribute('aria-expanded', 'false');
  }
}

function buildAgentPopupItem(agent, { active = false, onClick } = {}) {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'agent-item' + (active ? ' active' : '');

  const avatarWrap = document.createElement('span');
  avatarWrap.className = 'agent-item-avatar-wrap';
  avatarWrap.innerHTML = buildAgentAvatarInner(agent, 'menu');
  if (agent?.id && agent.id !== currentAgentId && unreadAgentIds.includes(agent.id)) {
    const dot = document.createElement('span');
    dot.className = 'agent-unread-dot';
    dot.setAttribute('aria-hidden', 'true');
    avatarWrap.appendChild(dot);
  }

  const body = document.createElement('span');
  body.className = 'agent-item-body';

  const nameRow = document.createElement('span');
  nameRow.className = 'agent-item-name';
  nameRow.textContent = formatAgentLabel(agent);

  const meta = document.createElement('span');
  meta.className = 'agent-item-meta';
  meta.textContent = formatAgentCurrentModel(agent);

  const check = document.createElement('span');
  check.className = 'agent-item-check';
  check.textContent = '✓';
  check.setAttribute('aria-hidden', 'true');

  body.appendChild(nameRow);
  body.appendChild(meta);
  btn.appendChild(avatarWrap);
  btn.appendChild(body);
  btn.appendChild(check);
  btn.addEventListener('click', onClick);
  return btn;
}

function buildMeetingPopupItem(agents) {
  const meetingBtn = document.createElement('button');
  meetingBtn.type = 'button';
  meetingBtn.className = 'agent-item agent-item-meeting';
  const meetingRunning = window.MeetingView?.isRunning?.();
  const meetingVisible = window.MeetingView?.isVisible?.();
  if (meetingRunning) {
    meetingBtn.classList.add('agent-item-meeting-running');
  }
  if (meetingVisible) {
    meetingBtn.classList.add('active');
  }

  const meetingAvatarWrap = document.createElement('span');
  meetingAvatarWrap.className = 'agent-item-avatar agent-item-avatar-meeting';
  const meetingAvatarSrc = window.MeetingView?.getAvatarSrc?.() || 'assets/icons/meeting-team.png';
  meetingAvatarWrap.innerHTML = `<img src="${meetingAvatarSrc}" alt="" aria-hidden="true">`;

  const meetingBody = document.createElement('span');
  meetingBody.className = 'agent-item-body';

  const meetingName = document.createElement('span');
  meetingName.className = 'agent-item-name';
  meetingName.textContent = '会议';

  const meetingMeta = document.createElement('span');
  meetingMeta.className = 'agent-item-meta';
  const topic = window.MeetingView?.getConfig?.()?.topic?.trim();
  if (meetingRunning) {
    meetingMeta.textContent = topic || '群聊进行中';
    if (!meetingVisible) {
      meetingName.title = topic ? `${topic} · 点击返回会议` : '点击返回会议';
    }
  } else if (meetingVisible) {
    meetingMeta.textContent = '浏览历史记录';
  } else {
    meetingMeta.textContent = '多 Agent 结构化会议';
  }

  const check = document.createElement('span');
  check.className = 'agent-item-check';
  check.textContent = '✓';
  check.setAttribute('aria-hidden', 'true');

  meetingBody.appendChild(meetingName);
  meetingBody.appendChild(meetingMeta);
  meetingBtn.appendChild(meetingAvatarWrap);
  meetingBtn.appendChild(meetingBody);
  meetingBtn.appendChild(check);
  meetingBtn.addEventListener('click', () => {
    hideAgentPopup();
    if (window.MeetingView?.openHub) {
      void window.MeetingView.openHub();
      return;
    }
    if (window.MeetingUI?.openSetup) window.MeetingUI.openSetup(agents);
  });
  return meetingBtn;
}

function renderAgentPopup(agents) {
  if (!agentPopup) return;
  if (!agents.length) {
    agentPopup.innerHTML = '<div class="agent-popup-empty">暂无可用 Agent</div>';
    return;
  }

  agentPopup.innerHTML = '';
  const shell = document.createElement('div');
  shell.className = 'agent-popup-shell';

  const meetingSection = document.createElement('div');
  meetingSection.className = 'agent-popup-section agent-popup-section-meeting'
    + (window.MeetingView?.isRunning?.() ? ' is-live' : '');
  const meetingLabel = document.createElement('div');
  meetingLabel.className = 'agent-popup-section-label';
  meetingLabel.textContent = '会议';
  meetingSection.appendChild(meetingLabel);
  meetingSection.appendChild(buildMeetingPopupItem(agents));

  const agentSection = document.createElement('div');
  agentSection.className = 'agent-popup-section agent-popup-section-agents';
  const agentLabel = document.createElement('div');
  agentLabel.className = 'agent-popup-section-label';
  agentLabel.textContent = '对话';
  const agentList = document.createElement('div');
  agentList.className = 'agent-popup-list';

  for (const agent of agents) {
    agentList.appendChild(buildAgentPopupItem(agent, {
      active: agent.id === currentAgentId && !window.MeetingView?.isVisible?.(),
      onClick: () => {
        if (agent.id !== currentAgentId) {
          switchToAgent(agent.id);
        } else {
          if (window.MeetingView?.isVisible?.()) {
            window.MeetingView.leaveView();
          }
          hideAgentPopup();
        }
      },
    }));
  }

  agentSection.appendChild(agentLabel);
  agentSection.appendChild(agentList);
  shell.appendChild(agentSection);
  shell.appendChild(meetingSection);
  agentPopup.appendChild(shell);
}

async function showAgentPopup() {
  if (!agentPopup || !titlebarAgentBtn) return;
  if (!agentPopup.hidden) {
    hideAgentPopup();
    return;
  }
  hideModelPopup();
  hideCommandPopup();
  hidePermissionPopup();
  hideChannelPopup();
  hideContextUsagePopup();
  hideAttachPopup();
  agentPopup.hidden = false;
  titlebarAgentBtn.classList.add('open');
  titlebarAgentBtn.setAttribute('aria-expanded', 'true');
  const cachedAgents = getAgentCatalogList();
  if (cachedAgents.length) {
    renderAgentPopup(cachedAgents);
  } else {
    agentPopup.innerHTML = '<div class="agent-popup-loading">加载 Agent…</div>';
  }

  if (!connected) {
    await checkConnection();
    if (!connected) {
      agentPopup.innerHTML = '<div class="agent-popup-error">未连接 Gateway</div>';
      return;
    }
  }

  try {
    const result = await window.qizi.listAgents();
    if (!result?.ok) {
      if (!cachedAgents.length) {
        agentPopup.innerHTML = `<div class="agent-popup-error">${escapeHtml(result?.error || '加载失败')}</div>`;
      }
      return;
    }
    const agents = Array.isArray(result.agents) ? result.agents : [];
    rememberShellMainKey(result);
    applyAgentCatalog(agents);
    renderAgentPopup(agents);
  } catch (err) {
    agentPopup.innerHTML = `<div class="agent-popup-error">${escapeHtml(err.message || '加载失败')}</div>`;
  }
}

function stampMessagesToCurrentScope(list) {
  for (const message of list || []) {
    if (!message) continue;
    message.sessionKey = currentSessionKey;
    if (message.chatEpoch != null) message.chatEpoch = chatScopeEpoch;
  }
}

function applyCachedAgentChrome(agentId) {
  const agent = agentCatalog.get(agentId) || { id: agentId };
  updateAgentTitleLabel(agent);
  const modelLabel = formatAgentCurrentModel(agent);
  if (modelLabel && modelLabel !== '—') setModelBadgeText(modelLabel);
  if (channelLabelHold?.agentId === agentId) {
    setChannelPickerLabel(channelLabelHold.label);
    return;
  }
  const cachedChannel = channelCatalogByAgent.get(agentId);
  if (!cachedChannel) return;
  const selected = (cachedChannel.options || []).find((option) => option.id === cachedChannel.selectedId);
  setChannelPickerLabel(selected?.shortLabel || selected?.label);
}

function showSessionMessages(sessionKey) {
  const parked = liveSessionSnapshots.get(sessionKey);
  liveSessionSnapshots.delete(sessionKey);
  if (Array.isArray(parked)) {
    messages = parked.slice();
    return;
  }
  // 此时 currentSessionKey 已经是下一本。等网关历史回来再画，不用这一本的归档先占满窗口。
  messages = [];
}

function assistantTextCovers(shown, incoming) {
  const have = String(shown || '').trim();
  const next = String(incoming || '').trim();
  if (!next) return false;
  if (!have) return false;
  return have === next || have.startsWith(next);
}

function lastAssistantMessage() {
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message.who === 'them' && !isToolTimelineMessage(message)) return message;
  }
  return null;
}

function adoptBackgroundRun(summary) {
  if (!summary?.clientRunId) return;
  if (ensureChatTimeline().isRunFinished(summary.clientRunId)) return;
  let target = [...messages].reverse().find((message) => (
    message.who === 'them' && message.streaming && runIdsMatch(message.runId, summary.clientRunId)
  ));
  const incoming = String(summary.text || '');
  if (!target) {
    const last = lastAssistantMessage();
    if (last && assistantTextCovers(last.text, incoming)) {
      // 切回来时正文已经是目前的全文。保持白气泡，只把停止按钮留着。
      last.runId = summary.clientRunId;
      last.sessionKey = currentSessionKey;
      last.chatEpoch = chatScopeEpoch;
      userAborted = false;
      setBusy(true);
      activeRunId = summary.clientRunId;
      return;
    }
    if (
      last
      && !last.streaming
      && incoming.trim().startsWith(String(last.text || '').trim())
      && incoming.trim().length > String(last.text || '').trim().length
    ) {
      last.text = incoming;
      last.streaming = true;
      last.runId = summary.clientRunId;
      last.sessionKey = currentSessionKey;
      last.chatEpoch = chatScopeEpoch;
      last.lastDeltaAt = Date.now();
      userAborted = false;
      setBusy(true);
      activeRunId = summary.clientRunId;
      return;
    }
    target = {
      id: allocMessageId(),
      who: 'them',
      text: incoming.trim() ? incoming : '…',
      time: now(),
      streaming: true,
      runId: summary.clientRunId,
      sessionKey: currentSessionKey,
      chatEpoch: chatScopeEpoch,
      streamingStartedAt: Date.now(),
      lastDeltaAt: Date.now(),
    };
    messages.push(target);
  } else if (incoming && incoming.length > String(target.text || '').length) {
    target.text = incoming;
  }
  target.sessionKey = currentSessionKey;
  target.chatEpoch = chatScopeEpoch;
  target.streaming = true;
  userAborted = false;
  setBusy(true);
  activeRunId = summary.clientRunId;
}

async function switchToAgent(agentId) {
  if (window.MeetingView?.isVisible?.()) {
    window.MeetingView.leaveView();
  }
  if (!agentId || agentId === currentAgentId) {
    hideAgentPopup();
    return;
  }

  if (multiSelectMode) exitMultiSelectMode();

  const token = ++agentSwitchToken;
  channelSwitchToken += 1;
  if (channelLabelHold) clearChannelPickerLabelHold();
  sessionSwitchSettling = true;
  hideAgentPopup();
  dismissBtwSideCard();
  clearPendingOutbound();
  stopStreamHistoryPoll();

  const prevSessionKey = currentSessionKey;
  const prevAgentId = currentAgentId;
  debugEvent('session', 'switch_agent_start', {
    fromAgent: prevAgentId,
    toAgent: agentId,
    fromSessionKey: prevSessionKey,
  });
  if (prevSessionKey) {
    syncMemoryToArchive(prevSessionKey);
    rememberLiveSessionSnapshot(prevSessionKey, messages);
  }

  const nextSessionKey = shellSessionKeyForAgent(agentId);
  void ensureMessageArchiveLoaded(nextSessionKey);
  chatScopeEpoch += 1;
  resetChatTimeline();
  currentSessionKey = nextSessionKey;
  currentAgentId = agentId;
  refreshHandoffBarForAgent();
  clearAgentUnread(agentId);
  userAborted = false;
  pendingImages = [];
  pendingFiles = [];
  activeRunId = null;
  setBusy(false);
  showSessionMessages(nextSessionKey);
  stampMessagesToCurrentScope(messages);
  syncCurrentRunIdFromMessages();
  if (modelCatalogAgentId !== agentId) {
    modelCatalogCache = null;
    modelCatalogAgentId = null;
    modelCatalogExpiresAt = 0;
  }
  applyCachedAgentChrome(agentId);
  render({ scrollToBottom: true });
  setStatus('已连接', 'ok');

  try {
    const result = await window.qizi.switchAgent(agentId);
    if (token !== agentSwitchToken) return;
    if (!result?.ok) {
      currentSessionKey = prevSessionKey;
      currentAgentId = prevAgentId;
      refreshHandoffBarForAgent();
      chatScopeEpoch += 1;
      resetChatTimeline();
      showSessionMessages(prevSessionKey);
      stampMessagesToCurrentScope(messages);
      render({ scrollToBottom: true });
      applyCachedAgentChrome(prevAgentId);
      setStatus(result?.error || '切换失败', 'error');
      return;
    }

    if (result.mainKey) rememberShellMainKey({ mainKey: result.mainKey });
    if (result.sessionKey && result.sessionKey !== currentSessionKey) {
      currentSessionKey = result.sessionKey;
      refreshHandoffBarForAgent();
      if (!messages.some((message) => message.streaming)) {
        messages = [];
        loadMessages();
        messages = finalizeHistoryMessages(messages);
      }
      stampMessagesToCurrentScope(messages);
    }
    if (result.agent) {
      agentCatalog.set(agentId, { ...(agentCatalog.get(agentId) || {}), ...result.agent });
      applyCachedAgentChrome(agentId);
    }
    if (result.activeRun) adoptBackgroundRun(result.activeRun);
    render({ scrollToBottom: true });
    debugEvent('session', 'switch_agent_success', {
      agentId,
      sessionKey: currentSessionKey,
    });

    if (ENABLE_GATEWAY_HISTORY_SYNC && !isLocalOwnedActiveRun()) {
      lastSyncedHistorySignature = '';
      lastSessionSyncAt = 0;
      await syncHistoryFromGateway({ duringSwitch: true });
      if (token !== agentSwitchToken) return;
      const sessionInfo = await window.qizi.getSessionInfo();
      if (token !== agentSwitchToken) return;
      if (sessionInfo?.ok && sessionInfo.hasActiveRun && !isLocalOwnedActiveRun()) {
        await resumeInterruptedSession();
      } else if (!isLocalOwnedActiveRun()) {
        clearStaleStreamingState({ force: true });
      }
    } else if (!isLocalOwnedActiveRun()) {
      clearStaleStreamingState({ force: true });
    }
    void refreshCurrentModelBadge();
    void refreshSessionInfo();
    void refreshChannelPickerLabel();
    if (token === agentSwitchToken) setStatus('已连接', 'ok');
  } catch (err) {
    if (token !== agentSwitchToken) return;
    currentSessionKey = prevSessionKey;
    currentAgentId = prevAgentId;
    refreshHandoffBarForAgent();
    debugEvent('session', 'switch_agent_failed', {
      agentId,
      fallbackSessionKey: prevSessionKey,
      error: err.message || '切换失败',
    });
    chatScopeEpoch += 1;
    resetChatTimeline();
    showSessionMessages(prevSessionKey);
    stampMessagesToCurrentScope(messages);
    render({ scrollToBottom: true });
    applyCachedAgentChrome(prevAgentId);
    setStatus(err.message || '切换失败', 'error');
  } finally {
    if (token === agentSwitchToken) sessionSwitchSettling = false;
  }
}

async function refreshAgentTitleFromGateway() {
  try {
    currentSessionKey = await window.qizi.getSessionKey();
    currentAgentId = parseAgentIdFromSessionKey(currentSessionKey);
    await loadAgentCatalog();
  } catch {
    updateAgentTitleLabel({ id: currentAgentId });
  }
}

function setSessionControlsBadgeText(text) {
  if (!sessionControlsBadge) return;
  sessionControlsBadge.textContent = text || '—';
}

function formatSessionControlsBadge(data) {
  if (!data?.ok) return '—';
  const think = data.thinking?.display || '—';
  return think.length > 12 ? `${think.slice(0, 12)}…` : think;
}

async function refreshSessionControlsBadge() {
  if (!window.qizi.getSessionControls || !sessionControlsBadge) return;
  try {
    const result = await window.qizi.getSessionControls();
    if (result?.ok) setSessionControlsBadgeText(formatSessionControlsBadge(result));
  } catch {
    // ignore
  }
}

function hideSessionControlsPopup() {
  if (!sessionControlsPopup) return;
  const wasOpen = !sessionControlsPopup.hidden;
  sessionControlsPopup.hidden = true;
  sessionControlsPopup.innerHTML = '';
  sessionControlsPopup.style.maxHeight = '';
  sessionControlsPopup.style.overflowY = '';
  if (sessionControlsBtn) sessionControlsBtn.classList.remove('open');
  if (wasOpen) releaseComposerPopupFit();
}

const PERMISSION_DOCS_URL = 'https://docs.openclaw.ai/gateway/permission-modes';
const PERMISSION_MODE_LABEL = {
  'read-only': '只读',
  guarded: '受保护',
  workspace: '工作区',
  full: '完全访问',
};
const PERMISSION_CHOICES = [
  {
    mode: null,
    glyph: 'default',
    description: '遵循智能体已配置的执行权限。',
  },
  {
    mode: 'read-only',
    glyph: 'read-only',
    title: '只读',
    description: '读取会话根目录中的内容，但无法写入或运行命令。',
  },
  {
    mode: 'guarded',
    glyph: 'guarded',
    title: '受保护',
    description: '超出会话根目录范围的请求由人工审核。',
  },
  {
    mode: 'workspace',
    glyph: 'workspace',
    title: '工作区',
    description: '超出会话根目录范围的请求由 AI 审核。',
  },
  {
    mode: 'full',
    glyph: 'full',
    title: '完全访问',
    description: '无需审核；文件操作和命令不受限制。',
  },
];

let sessionPermissionState = { mode: null, defaultMode: null, pending: false };
let permissionBusy = false;
let permissionPopupError = '';
let permissionRefreshTimer = null;

const PERMISSION_ICON_SRC = {
  default: 'assets/icons/perm-default.png',
  'read-only': 'assets/icons/perm-read-only.png',
  guarded: 'assets/icons/perm-guarded.png',
  workspace: 'assets/icons/perm-workspace.png',
  full: 'assets/icons/perm-full.png',
};

function permissionIconSrc(glyph) {
  return PERMISSION_ICON_SRC[glyph] || PERMISSION_ICON_SRC.default;
}

function permissionCheckSvg() {
  return '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" d="M3.2 8.3 6.3 11.4 12.8 4.8"/></svg>';
}

function formatDefaultPermissionTitle(defaultMode) {
  const label = PERMISSION_MODE_LABEL[defaultMode];
  return label ? `默认（${label}）` : '默认';
}

function permissionChoiceTitle(choice, state = sessionPermissionState) {
  if (choice.mode == null) return formatDefaultPermissionTitle(state.defaultMode);
  return choice.title;
}

function permissionSelectionGlyph(state = sessionPermissionState) {
  if (state?.mode == null) return 'default';
  return state.mode;
}

function applyPermissionButton(state = sessionPermissionState) {
  if (!permPickerBtn) return;
  const glyph = permissionSelectionGlyph(state);
  const choice = PERMISSION_CHOICES.find((item) => item.glyph === glyph) || PERMISSION_CHOICES[0];
  const title = permissionChoiceTitle(choice, state);
  if (permPickerGlyph) permPickerGlyph.src = permissionIconSrc(glyph);
  permPickerBtn.title = `执行权限：${title}`;
  permPickerBtn.setAttribute('aria-label', `执行权限：${title}`);
  permPickerBtn.classList.toggle('is-pending', state?.pending === true || permissionBusy);
}

function renderPermissionPopup(state = sessionPermissionState, errorText = permissionPopupError) {
  if (!permPopup) return;
  permPopup.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'perm-popup-head';
  const title = document.createElement('div');
  title.className = 'perm-popup-title';
  title.textContent = '执行权限';
  const more = document.createElement('a');
  more.className = 'perm-popup-more';
  more.href = PERMISSION_DOCS_URL;
  more.target = '_blank';
  more.rel = 'noopener noreferrer';
  more.textContent = '了解更多';
  head.appendChild(title);
  head.appendChild(more);
  permPopup.appendChild(head);

  const locked = permissionBusy || state?.pending === true;
  PERMISSION_CHOICES.forEach((choice, index) => {
    const selected = (state?.mode ?? null) === choice.mode;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'perm-item' + (selected ? ' active' : '');
    btn.setAttribute('role', 'menuitemradio');
    btn.setAttribute('aria-checked', selected ? 'true' : 'false');
    btn.disabled = locked;
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      void selectSessionPermission(choice.mode);
    });

    const icon = document.createElement('span');
    icon.className = 'perm-item-icon';
    const iconImg = document.createElement('img');
    iconImg.src = permissionIconSrc(choice.glyph);
    iconImg.alt = '';
    icon.appendChild(iconImg);

    const copy = document.createElement('span');
    copy.className = 'perm-item-copy';
    const name = document.createElement('span');
    name.className = 'perm-item-name';
    name.textContent = permissionChoiceTitle(choice, state);
    const desc = document.createElement('span');
    desc.className = 'perm-item-desc';
    desc.textContent = choice.description;
    copy.appendChild(name);
    copy.appendChild(desc);

    const mark = document.createElement('span');
    mark.className = 'perm-item-mark';
    if (selected) {
      mark.innerHTML = permissionCheckSvg();
    } else {
      mark.textContent = String(index + 1);
    }

    btn.appendChild(icon);
    btn.appendChild(copy);
    btn.appendChild(mark);
    permPopup.appendChild(btn);
  });

  if (errorText) {
    const err = document.createElement('div');
    err.className = 'perm-popup-error';
    err.textContent = errorText;
    permPopup.appendChild(err);
  }
  fitComposerPopup(permPopup);
}

let attachFitting = false;

function hideAttachPopup() {
  if (!attachPopup) return;
  const wasOpen = !attachPopup.hidden;
  attachPopup.hidden = true;
  attachPopup.style.maxHeight = '';
  attachPopup.style.overflowY = '';
  if (attachPickerBtn) {
    attachPickerBtn.classList.remove('open');
    attachPickerBtn.setAttribute('aria-expanded', 'false');
  }
  if (wasOpen) releaseComposerPopupFit();
}

function placeAttachPopup() {
  if (!attachPopup || !attachPickerBtn || attachFitting) return;
  const rect = attachPickerBtn.getBoundingClientRect();
  const view = viewFor(attachPickerBtn);
  const margin = 8;
  attachPopup.style.position = 'fixed';
  attachPopup.style.zIndex = '10005';
  attachPopup.style.right = 'auto';
  attachPopup.style.maxHeight = 'none';
  attachPopup.style.overflowY = 'visible';
  const width = Math.max(attachPopup.offsetWidth || 148, 148);
  const left = Math.max(margin, Math.min(rect.left, view.innerWidth - width - margin));
  attachPopup.style.left = `${Math.round(left)}px`;
  const spaceAbove = rect.top;
  const spaceBelow = view.innerHeight - rect.bottom;
  const openDown = spaceBelow >= spaceAbove;
  if (openDown) {
    attachPopup.style.bottom = 'auto';
    attachPopup.style.top = `${Math.round(rect.bottom + margin)}px`;
  } else {
    attachPopup.style.top = 'auto';
    attachPopup.style.bottom = `${Math.round(Math.max(margin, view.innerHeight - rect.top + margin))}px`;
  }
  if (!composerIsDetached()) return;
  const popupHeight = attachPopup.offsetHeight;
  const anchorTop = openDown ? rect.bottom + margin : margin;
  const overflow = openDown
    ? Math.ceil(anchorTop + popupHeight + margin - view.innerHeight)
    : 0;
  const clampToWindow = () => {
    const available = Math.max(80, view.innerHeight - anchorTop - margin);
    if (popupHeight > available + 1) {
      attachPopup.style.maxHeight = `${Math.floor(available)}px`;
      attachPopup.style.overflowY = 'auto';
    }
  };
  if (overflow > 2 && window.qizi?.growComposer) {
    attachFitting = true;
    void window.qizi.growComposer(overflow).then((result) => {
      attachFitting = false;
      if (!attachPopup || attachPopup.hidden) return;
      if (result?.changed) placeAttachPopup();
      else clampToWindow();
    }).catch(() => {
      attachFitting = false;
      clampToWindow();
    });
    return;
  }
  clampToWindow();
}

let composerPopupFitting = false;
let composerPopupFitAgain = null;

function releaseComposerPopupFit() {
  composerPopupFitAgain = null;
  if (!composerIsDetached()) return;
  void window.qizi?.restoreComposerSize?.();
}

function fitComposerPopup(popup) {
  if (!composerIsDetached() || !popup || popup.hidden) return;
  if (composerPopupFitting) {
    composerPopupFitAgain = popup;
    return;
  }
  const view = viewFor(popup);
  const margin = 8;
  popup.style.maxHeight = 'none';
  popup.style.overflowY = 'visible';
  const rect = popup.getBoundingClientRect();
  const needed = Math.max(popup.scrollHeight, popup.offsetHeight);
  const overflow = Math.ceil(rect.top + needed + margin - view.innerHeight);
  const clampToWindow = () => {
    const top = popup.getBoundingClientRect().top;
    const available = Math.max(80, view.innerHeight - top - margin);
    if (needed > available + 1) {
      popup.style.maxHeight = `${Math.floor(available)}px`;
      popup.style.overflowY = 'auto';
    }
  };
  const finish = () => {
    composerPopupFitting = false;
    const again = composerPopupFitAgain;
    composerPopupFitAgain = null;
    if (again && !again.hidden) fitComposerPopup(again);
  };
  if (overflow > 2 && window.qizi?.growComposer) {
    composerPopupFitting = true;
    void window.qizi.growComposer(overflow).then((result) => {
      if (!popup.hidden && result?.changed) composerPopupFitAgain = popup;
      else if (!popup.hidden) clampToWindow();
      finish();
    }).catch(() => {
      if (!popup.hidden) clampToWindow();
      finish();
    });
    return;
  }
  clampToWindow();
}

function showAttachPopup() {
  if (!attachPopup || !attachPickerBtn) return;
  if (!attachPopup.hidden) {
    hideAttachPopup();
    return;
  }
  hideAgentPopup();
  hideCommandPopup();
  hideModelPopup();
  hideSessionControlsPopup();
  hidePermissionPopup();
  hideChannelPopup();
  hideContextUsagePopup();
  hideEmojiPicker();
  attachPopup.hidden = false;
  placeAttachPopup();
  attachPickerBtn.classList.add('open');
  attachPickerBtn.setAttribute('aria-expanded', 'true');
}

function hidePermissionPopup() {
  if (!permPopup) return;
  const wasOpen = !permPopup.hidden;
  permPopup.hidden = true;
  permPopup.innerHTML = '';
  permPopup.style.maxHeight = '';
  permPopup.style.overflowY = '';
  permissionPopupError = '';
  if (permPickerBtn) {
    permPickerBtn.classList.remove('open');
    permPickerBtn.setAttribute('aria-expanded', 'false');
  }
  if (wasOpen) releaseComposerPopupFit();
}

async function refreshSessionPermission() {
  if (!window.qizi?.getSessionPermission || permissionBusy) return;
  try {
    const result = await window.qizi.getSessionPermission();
    if (!result?.ok) return;
    sessionPermissionState = {
      mode: result.mode ?? null,
      defaultMode: result.defaultMode ?? null,
      pending: result.pending === true,
    };
    applyPermissionButton(sessionPermissionState);
    if (permPopup && !permPopup.hidden) renderPermissionPopup(sessionPermissionState);
  } catch {
    // ignore
  }
}

function scheduleSessionPermissionRefresh() {
  clearTimeout(permissionRefreshTimer);
  permissionRefreshTimer = setTimeout(() => {
    void refreshSessionPermission();
  }, 600);
}

async function showPermissionPopup() {
  if (!permPopup || !permPickerBtn) return;
  if (!permPopup.hidden) {
    hidePermissionPopup();
    return;
  }
  hideAgentPopup();
  hideCommandPopup();
  hideModelPopup();
  hideSessionControlsPopup();
  hideAttachPopup();
  hideChannelPopup();
  hideContextUsagePopup();
  permissionPopupError = '';
  permPopup.hidden = false;
  permPickerBtn.classList.add('open');
  permPickerBtn.setAttribute('aria-expanded', 'true');
  renderPermissionPopup(sessionPermissionState);

  if (!connected) {
    await checkConnection();
    if (!connected) {
      permissionPopupError = '未连接 Gateway';
      renderPermissionPopup(sessionPermissionState, permissionPopupError);
      return;
    }
  }
  await refreshSessionPermission();
}

async function selectSessionPermission(mode) {
  if (!window.qizi?.setSessionPermission || permissionBusy || sessionPermissionState.pending) return;
  if ((sessionPermissionState.mode ?? null) === (mode ?? null) && !sessionPermissionState.pending) {
    return;
  }
  const previous = { ...sessionPermissionState };
  permissionBusy = true;
  permissionPopupError = '';
  sessionPermissionState = { ...sessionPermissionState, mode: mode ?? null, pending: true };
  applyPermissionButton(sessionPermissionState);
  if (permPopup && !permPopup.hidden) renderPermissionPopup(sessionPermissionState);
  try {
    const result = await window.qizi.setSessionPermission(mode);
    if (!result?.ok) throw new Error(result?.error || '更新失败');
    sessionPermissionState = {
      mode: result.mode ?? null,
      defaultMode: result.defaultMode ?? previous.defaultMode ?? null,
      pending: result.pending === true,
    };
    applyPermissionButton(sessionPermissionState);
    if (permPopup && !permPopup.hidden) renderPermissionPopup(sessionPermissionState);
  } catch (err) {
    sessionPermissionState = previous;
    applyPermissionButton(sessionPermissionState);
    permissionPopupError = err.message || '更新失败';
    if (permPopup && !permPopup.hidden) renderPermissionPopup(sessionPermissionState, permissionPopupError);
    try {
      permissionBusy = false;
      await refreshSessionPermission();
    } catch {
      // ignore
    }
    setStatus(err.message || '更新失败', 'error');
  } finally {
    permissionBusy = false;
    applyPermissionButton(sessionPermissionState);
    if (permPopup && !permPopup.hidden) renderPermissionPopup(sessionPermissionState, permissionPopupError);
  }
}

function resolveThinkingSliderIndex(thinking) {
  const levels = thinking?.levels || [];
  if (!levels.length) return 0;
  const targetId = thinking.effectiveId || thinking.defaultLevel || levels[0].id;
  let index = levels.findIndex((entry) => entry.id === targetId);
  if (index < 0) index = 0;
  return index;
}

function updateThinkingSliderUi(panel, thinking, activeIndex) {
  const levels = thinking.levels || [];
  const maxIndex = Math.max(1, levels.length - 1);
  const ratio = activeIndex / maxIndex;
  const valueEl = panel.querySelector('.sc-section-value');
  if (valueEl) {
    valueEl.textContent = levels[activeIndex]?.label || thinking.display || '—';
  }
  const track = panel.querySelector('.sc-slider-track');
  if (track) {
    track.style.setProperty('--sc-ratio', String(ratio));
    track.classList.toggle('sc-at-min', activeIndex <= 0);
    track.classList.toggle('sc-at-max', activeIndex >= maxIndex);
    if (activeIndex <= 0) {
      track.style.setProperty('--sc-fill-width', '0');
    } else if (activeIndex >= maxIndex) {
      track.style.setProperty('--sc-fill-width', '100%');
    } else {
      track.style.setProperty(
        '--sc-fill-width',
        'calc((var(--sc-thumb-w) / 2) + var(--sc-ratio) * (100% - var(--sc-thumb-w)))',
      );
    }
  }
  panel.querySelectorAll('.sc-slider-dot').forEach((dot, i) => {
    dot.classList.toggle('active', i === activeIndex);
    dot.setAttribute('aria-selected', i === activeIndex ? 'true' : 'false');
  });
}

function renderThinkingSliderSection(thinking) {
  const levels = thinking.levels || [];
  if (!levels.length) return null;

  const section = document.createElement('section');
  section.className = 'sc-section sc-section--thinking';

  const head = document.createElement('div');
  head.className = 'sc-section-head';
  const label = document.createElement('span');
  label.className = 'sc-section-label';
  label.textContent = 'Reasoning';
  const value = document.createElement('span');
  value.className = 'sc-section-value';
  value.textContent = thinking.display || '—';
  head.appendChild(label);
  head.appendChild(value);

  const slider = document.createElement('div');
  slider.className = 'sc-slider';
  slider.setAttribute('role', 'group');
  slider.setAttribute('aria-label', 'Reasoning level');

  const track = document.createElement('div');
  track.className = 'sc-slider-track';

  const fill = document.createElement('div');
  fill.className = 'sc-slider-fill';

  const dots = document.createElement('div');
  dots.className = 'sc-slider-dots';

  const thumb = document.createElement('div');
  thumb.className = 'sc-slider-thumb';
  thumb.setAttribute('aria-hidden', 'true');

  const defaultLevel = thinking.defaultLevel || levels[0]?.id || '';
  const activeIndex = resolveThinkingSliderIndex(thinking);

  levels.forEach((level, index) => {
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'sc-slider-dot';
    dot.title = level.label;
    dot.setAttribute('aria-label', level.label);
    dot.addEventListener('click', async () => {
      updateThinkingSliderUi(section, thinking, index);
      const patchValue = level.id === defaultLevel ? '' : level.id;
      await selectSessionControl('thinking', patchValue, { optimisticThinking: { ...thinking, effectiveId: level.id, display: level.label, current: patchValue } });
    });
    dots.appendChild(dot);
  });

  track.appendChild(fill);
  track.appendChild(dots);
  track.appendChild(thumb);
  slider.appendChild(track);
  section.appendChild(head);
  section.appendChild(slider);
  updateThinkingSliderUi(section, thinking, activeIndex);
  return section;
}

function renderSpeedSegmentSection(speed) {
  if (!speed?.supported) return null;

  const section = document.createElement('section');
  section.className = 'sc-section sc-section--speed';

  const head = document.createElement('div');
  head.className = 'sc-section-head sc-section-head--speed';
  const label = document.createElement('span');
  label.className = 'sc-section-label';
  label.textContent = 'Speed';
  head.appendChild(label);
  if (speed.current === 'auto') {
    const value = document.createElement('span');
    value.className = 'sc-section-value';
    value.textContent = 'Auto';
    head.appendChild(value);
  }

  const segment = document.createElement('div');
  segment.className = 'sc-segment';
  segment.setAttribute('role', 'radiogroup');
  segment.setAttribute('aria-label', 'Speed');

  let segmentCurrent = 'off';
  if (speed.current === 'on') segmentCurrent = 'on';
  else if (speed.current === 'auto') segmentCurrent = '';
  for (const opt of speed.segments || []) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'sc-segment-btn' + (segmentCurrent && opt.id === segmentCurrent ? ' active' : '');
    btn.textContent = opt.label;
    btn.setAttribute('role', 'radio');
    btn.setAttribute('aria-checked', segmentCurrent && opt.id === segmentCurrent ? 'true' : 'false');
    btn.addEventListener('click', () => selectSessionControl('speed', opt.id));
    segment.appendChild(btn);
  }

  section.appendChild(head);
  section.appendChild(segment);

  const defaultOpt = (speed.options || []).find((entry) => entry.id === '');
  const autoOpt = (speed.options || []).find((entry) => entry.id === 'auto');
  if (defaultOpt || autoOpt) {
    const extras = document.createElement('div');
    extras.className = 'sc-speed-extras';
    if (defaultOpt) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sc-speed-extra' + (speed.current === '' ? ' active' : '');
      btn.textContent = defaultOpt.label;
      btn.addEventListener('click', () => selectSessionControl('speed', ''));
      extras.appendChild(btn);
    }
    if (autoOpt) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'sc-speed-extra' + (speed.current === 'auto' ? ' active' : '');
      btn.textContent = autoOpt.label;
      btn.addEventListener('click', () => selectSessionControl('speed', 'auto'));
      extras.appendChild(btn);
    }
    section.appendChild(extras);
  }
  return section;
}

function renderSessionControlsPopup(data) {
  if (!sessionControlsPopup) return;
  if (!data?.ok) {
    sessionControlsPopup.innerHTML = `<div class="sc-popup-message sc-popup-message--error">${escapeHtml(data?.error || 'Failed to load')}</div>`;
    fitComposerPopup(sessionControlsPopup);
    return;
  }
  sessionControlsPopup.innerHTML = '';
  const panel = document.createElement('div');
  panel.className = 'sc-panel';

  const thinkingSection = data.thinking?.supported ? renderThinkingSliderSection(data.thinking) : null;
  const speedSection = renderSpeedSegmentSection(data.speed);

  if (!thinkingSection && !speedSection) {
    sessionControlsPopup.innerHTML = '<div class="sc-popup-message">No session controls for this model.</div>';
    fitComposerPopup(sessionControlsPopup);
    return;
  }
  if (thinkingSection) panel.appendChild(thinkingSection);
  if (thinkingSection && speedSection) {
    const divider = document.createElement('hr');
    divider.className = 'sc-divider';
    panel.appendChild(divider);
  }
  if (speedSection) panel.appendChild(speedSection);
  sessionControlsPopup.appendChild(panel);
  fitComposerPopup(sessionControlsPopup);
}

async function showSessionControlsPopup() {
  if (!sessionControlsPopup || !sessionControlsBtn) return;
  if (!sessionControlsPopup.hidden) {
    hideSessionControlsPopup();
    return;
  }
  hideAgentPopup();
  hideCommandPopup();
  hideModelPopup();
  hidePermissionPopup();
  hideChannelPopup();
  hideContextUsagePopup();
  hideAttachPopup();
  sessionControlsPopup.hidden = false;
  sessionControlsBtn.classList.add('open');
  sessionControlsPopup.innerHTML = '<div class="sc-popup-message">Loading…</div>';

  if (!connected) {
    await checkConnection();
    if (!connected) {
      sessionControlsPopup.innerHTML = '<div class="sc-popup-message sc-popup-message--error">Gateway not connected</div>';
      fitComposerPopup(sessionControlsPopup);
      return;
    }
  }

  try {
    const result = await window.qizi.getSessionControls();
    renderSessionControlsPopup(result);
    if (result?.ok) setSessionControlsBadgeText(formatSessionControlsBadge(result));
  } catch (err) {
    sessionControlsPopup.innerHTML = `<div class="sc-popup-message sc-popup-message--error">${escapeHtml(err.message || 'Failed to load')}</div>`;
    fitComposerPopup(sessionControlsPopup);
  }
}

async function selectSessionControl(kind, value, options = {}) {
  if (!window.qizi.patchSessionControls) return;
  const patch = kind === 'thinking' ? { thinkingLevel: value } : { fastMode: value };
  if (sessionControlsBtn) sessionControlsBtn.disabled = true;
  try {
    const result = await window.qizi.patchSessionControls(patch);
    if (!result?.ok) throw new Error(result?.error || 'Update failed');
    renderSessionControlsPopup(result);
    setSessionControlsBadgeText(formatSessionControlsBadge(result));
    setStatus(kind === 'thinking' ? 'Reasoning updated' : 'Speed updated', 'ok');
  } catch (err) {
    if (sessionControlsPopup && !sessionControlsPopup.hidden && window.qizi.getSessionControls) {
      try {
        const fresh = await window.qizi.getSessionControls();
        if (fresh?.ok) renderSessionControlsPopup(fresh);
      } catch {
        // ignore refresh failure
      }
    }
    setStatus(err.message || 'Update failed', 'error');
  } finally {
    if (sessionControlsBtn) sessionControlsBtn.disabled = false;
  }
}

function hideModelPopup() {
  if (!modelPopup) return;
  const wasOpen = !modelPopup.hidden;
  modelPopup.hidden = true;
  modelPopup.innerHTML = '';
  modelPopup.style.maxHeight = '';
  modelPopup.style.overflowY = '';
  if (modelPickerBtn) modelPickerBtn.classList.remove('open');
  if (wasOpen) releaseComposerPopupFit();
}

function catalogEntryGroup(entry) {
  const tags = Array.isArray(entry?.tags) ? entry.tags.map((tag) => String(tag)) : [];
  if (tags.includes('default')) return { group: 'primary', order: 0 };
  const fallbackTag = tags.find((tag) => /^fallback(?:#(\d+))?$/.test(tag));
  if (fallbackTag) {
    const match = /^fallback(?:#(\d+))?$/.exec(fallbackTag);
    const order = match?.[1] ? Number(match[1]) : 999;
    return { group: 'fallback', order };
  }
  return { group: 'manual', order: 0 };
}

function appendModelPopupItem(entry) {
  const qualified = formatCatalogEntryQualified(entry);
  if (!qualified || !modelPopup) return;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'model-item' + (qualified === currentModelQualified ? ' active' : '');
  const unavailable = entry.available === false;
  if (unavailable) btn.disabled = true;

  const nameRow = document.createElement('span');
  nameRow.className = 'model-item-name';
  nameRow.textContent = formatCatalogEntryLabel(entry);
  if (unavailable) {
    const tag = document.createElement('span');
    tag.className = 'model-item-badge';
    tag.textContent = '未配置';
    nameRow.appendChild(tag);
  }

  const meta = document.createElement('span');
  meta.className = 'model-item-meta';
  meta.textContent = qualified;

  const body = document.createElement('span');
  body.className = 'model-item-body';
  body.appendChild(nameRow);
  body.appendChild(meta);
  const mark = document.createElement('span');
  mark.className = 'model-item-mark';
  if (qualified === currentModelQualified) mark.innerHTML = permissionCheckSvg();
  btn.appendChild(body);
  btn.appendChild(mark);
  btn.addEventListener('click', () => selectModel(qualified, formatCatalogEntryLabel(entry)));
  modelPopup.appendChild(btn);
}

function renderModelPopup(models) {
  if (!modelPopup) return;
  if (!models.length) {
    modelPopup.innerHTML = '<div class="model-popup-empty">暂无可用模型</div>';
    fitComposerPopup(modelPopup);
    return;
  }
  modelPopup.innerHTML = '';
  const primary = [];
  const fallbacks = [];
  const manual = [];
  for (const entry of models) {
    if (!formatCatalogEntryQualified(entry)) continue;
    const { group, order } = catalogEntryGroup(entry);
    const bucket = group === 'primary' ? primary : group === 'fallback' ? fallbacks : manual;
    bucket.push({ entry, order, index: bucket.length });
  }
  fallbacks.sort((a, b) => a.order - b.order || a.index - b.index);
  for (const item of primary) appendModelPopupItem(item.entry);
  for (const item of fallbacks) appendModelPopupItem(item.entry);
  if ((primary.length || fallbacks.length) && manual.length) {
    const rule = document.createElement('div');
    rule.className = 'model-popup-rule';
    rule.setAttribute('role', 'separator');
    modelPopup.appendChild(rule);
  }
  for (const item of manual) appendModelPopupItem(item.entry);
  fitComposerPopup(modelPopup);
}

async function showModelPopup() {
  if (!modelPopup || !modelPickerBtn) return;
  if (!modelPopup.hidden) {
    hideModelPopup();
    return;
  }
  hideAgentPopup();
  hideCommandPopup();
  hideSessionControlsPopup();
  hidePermissionPopup();
  hideChannelPopup();
  hideContextUsagePopup();
  hideAttachPopup();
  modelPopup.hidden = false;
  modelPickerBtn.classList.add('open');
  const cachedModels = modelCatalogAgentId === currentAgentId && modelCatalogCache?.length
    ? modelCatalogCache
    : null;
  if (cachedModels) {
    renderModelPopup(cachedModels);
  } else {
    modelPopup.innerHTML = '<div class="model-popup-loading">加载模型…</div>';
  }

  if (!connected) {
    await checkConnection();
    if (!modelPopup || modelPopup.hidden) return;
    if (!connected) {
      modelPopup.innerHTML = '<div class="model-popup-error">未连接 Gateway</div>';
      fitComposerPopup(modelPopup);
      return;
    }
  }

  try {
    const models = await loadModelCatalog(false);
    if (!modelPopup || modelPopup.hidden) return;
    renderModelPopup(models);
    void refreshCurrentModelBadge();
  } catch (err) {
    if (!modelPopup || modelPopup.hidden || cachedModels?.length) return;
    modelPopup.innerHTML = `<div class="model-popup-error">${escapeHtml(err.message || '加载失败')}</div>`;
    fitComposerPopup(modelPopup);
  }
}

async function selectModel(qualified, label) {
  if (!qualified || qualified === currentModelQualified) {
    hideModelPopup();
    return;
  }
  if (modelPickerBtn) modelPickerBtn.disabled = true;
  setModelBadgeText('切换中…');
  hideModelPopup();
  try {
    const result = await window.qizi.setModel(qualified);
    if (!result?.ok) {
      throw new Error(result?.error || '切换失败');
    }
    currentModelQualified = result.qualified || qualified;
    setModelBadgeText(formatModelShortName(result.model || label || qualified));
    setStatus(`已切换至 ${formatModelShortName(result.model || label)}`, 'ok');
    const activeAgent = agentCatalog.get(currentAgentId);
    if (activeAgent) {
      activeAgent.currentModel = result.model ?? null;
      activeAgent.currentModelProvider = result.provider ?? null;
      activeAgent.currentModelQualified = result.qualified || qualified;
      agentCatalog.set(currentAgentId, activeAgent);
    }
    await refreshSessionInfo();
  } catch (err) {
    setModelBadgeText(formatModelShortName(currentModelQualified || '—'));
    setStatus(err.message || '切换模型失败', 'error');
  } finally {
    if (modelPickerBtn) modelPickerBtn.disabled = false;
  }
}

// 从 /model 命令回复解析模型名（聊天切换时的兜底）
function updateModelBadge(text) {
  if (!text || !modelBadge) return;
  const patterns = [
    /(?:🧠\s*)?Model[:：]\s*([\w@\/-]+)/i,
    /📌\s*Session selected[:：]\s*([\w@\/-]+)/i,
  ];
  for (const p of patterns) {
    const m = text.match(p);
    if (m && m[1]) {
      const fullName = m[1];
      currentModelQualified = fullName.includes('/') ? fullName : currentModelQualified;
      setModelBadgeText(formatModelShortName(fullName));
      return;
    }
  }
}

let currentHistoryReady = false;
const HISTORY_WARM_FRESH_MS = 45 * 1000;
const historyWarmedAt = new Map();
let historyWarmCursor = 0;
let historyWarmTimer = null;
let historyWarmPassRunning = false;

function startIdleWarmup() {
  if (historyWarmTimer) return;
  historyWarmTimer = setInterval(() => {
    void tickIdleWarmup();
  }, 12000);
  setTimeout(() => {
    void warmOtherAgentHistories();
  }, 800);
}

async function warmOtherAgentHistories() {
  if (!currentHistoryReady || historyWarmPassRunning) return;
  historyWarmPassRunning = true;
  try {
    const agents = getAgentCatalogList().filter((agent) => agent?.id && agent.id !== currentAgentId);
    for (const agent of agents) {
      if (!connected || sessionSwitchSettling || isLocalOwnedActiveRun()) return;
      if (window.MeetingView?.isVisible?.()) return;
      const key = shellSessionKeyForAgent(agent.id);
      if (liveSessionSnapshots.has(key)) continue;
      if (Date.now() - (historyWarmedAt.get(key) || 0) < HISTORY_WARM_FRESH_MS) continue;
      historyWarmedAt.set(key, Date.now());
      await refreshSessionFromGateway(key);
      await new Promise((resolve) => setTimeout(resolve, 600));
    }
  } finally {
    historyWarmPassRunning = false;
  }
}

async function tickIdleWarmup() {
  if (!currentHistoryReady || !connected || sessionSwitchSettling || isLocalOwnedActiveRun()) return;
  if (window.MeetingView?.isVisible?.()) return;
  const agents = getAgentCatalogList().filter((agent) => agent?.id && agent.id !== currentAgentId);
  if (!agents.length) return;
  const agent = agents[historyWarmCursor % agents.length];
  historyWarmCursor += 1;
  const key = shellSessionKeyForAgent(agent.id);
  if (!key || liveSessionSnapshots.has(key)) return;
  if (Date.now() - (historyWarmedAt.get(key) || 0) < HISTORY_WARM_FRESH_MS) return;
  historyWarmedAt.set(key, Date.now());
  await refreshSessionFromGateway(key);
}

async function checkConnection() {
  setStatus('连接中…', 'pending');
  try {
    const result = await window.qizi.checkConnection();
    if (result.ok) {
      connected = true;
      debugEvent('session', 'connection_ok', {
        sessionKey: result.sessionKey || currentSessionKey,
      });
      setStatus('已连接', 'ok');
      syncMemoryToArchive();
      lastSyncedHistorySignature = '';
      lastSessionSyncAt = 0;
      await refreshCurrentModelBadge();
      void refreshChannelPickerLabel();
      if (ENABLE_GATEWAY_HISTORY_SYNC) {
        await syncHistoryFromGateway();
        const sessionInfo = await window.qizi.getSessionInfo();
        if (sessionInfo?.ok && sessionInfo.hasActiveRun) {
          await resumeInterruptedSession();
        } else if (!isLocalOwnedActiveRun()) {
          clearStaleStreamingState({ force: true });
        }
      } else if (!isLocalOwnedActiveRun()) {
        clearStaleStreamingState({ force: true });
      }
      currentHistoryReady = true;
      startSessionWatch();
      startIdleWarmup();
      void warmOtherAgentHistories();
    } else {
      connected = false;
      debugEvent('session', 'connection_error_result', { error: result.error || '连接失败' });
      setStatus(result.error || '连接失败', 'error');
    }
  } catch (err) {
    connected = false;
    debugEvent('session', 'connection_error_throw', { error: err.message || '连接失败' });
    setStatus(err.message || '连接失败', 'error');
  }
}

function composerHasSendableContent() {
  const text = inputEl?.value?.trim() || '';
  return Boolean(
    text || pendingQuote || pendingImages.length > 0 || pendingFiles.length > 0,
  );
}

function updateComposerSendBtn() {
  if (!composerSendBtn) return;
  const canSend = composerHasSendableContent();
  const showStop = busy && !canSend;
  composerSendBtn.classList.toggle('is-stop', showStop);
  composerSendBtn.disabled = !showStop && !canSend;
  const label = showStop ? '停止' : '发送';
  composerSendBtn.title = label;
  composerSendBtn.setAttribute('aria-label', label);
}

const runActivityEl = document.getElementById('run-activity');
const runActivityToggle = document.getElementById('run-activity-toggle');
const runActivityTimeEl = document.getElementById('run-activity-time');
const runActivityLineEl = document.getElementById('run-activity-line');
const runActivityPanel = document.getElementById('run-activity-panel');
const runActivityLogEl = document.getElementById('run-activity-log');
let runActivityTimer = null;
let runActivityStarted = 0;
let runActivityEntries = [];
let runActivityExpanded = false;
let toolHold = false;
let toolHoldRunId = '';
let toolHoldTouchedAt = 0;

function toolsRunning(entries = runActivityEntries) {
  return (Array.isArray(entries) ? entries : []).some((entry) => entry && entry.phase !== 'result');
}

function toolHoldFresh() {
  return toolHold && Date.now() - toolHoldTouchedAt < 8000;
}

function rememberToolHold(entries) {
  const running = (Array.isArray(entries) ? entries : []).filter((entry) => entry && entry.phase !== 'result');
  if (!running.length) return;
  toolHold = true;
  toolHoldTouchedAt = Date.now();
  const latest = running[running.length - 1];
  if (latest.runId != null && String(latest.runId)) toolHoldRunId = String(latest.runId);
}

function formatRunActivityElapsed(ms) {
  const total = Math.max(0, Math.floor(ms / 1000));
  const minutes = Math.floor(total / 60);
  const seconds = total % 60;
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

function syncRunActivityPanelHeight() {
  if (!runActivityPanel) return;
  const area = document.getElementById('chat-screen') || messagesEl;
  const max = Math.max(120, Math.floor((area?.clientHeight || 0) * 2 / 3));
  runActivityPanel.style.maxHeight = `${max}px`;
}

function paintRunActivityLog() {
  if (!runActivityLogEl || !runActivityPanel) return;
  const nearBottom = runActivityPanel.hidden
    || runActivityPanel.scrollHeight - runActivityPanel.clientHeight - runActivityPanel.scrollTop < 48;
  runActivityLogEl.innerHTML = window.ToolStream?.renderActivityLogHtml?.(runActivityEntries)
    || '<div class="run-activity-empty">这一轮还没有命令</div>';
  if (nearBottom) runActivityPanel.scrollTop = runActivityPanel.scrollHeight;
}

function paintRunActivity() {
  if (!runActivityEl || window.MeetingView?.isVisible?.()) return;
  runActivityEl.hidden = false;
  if (runActivityTimeEl) {
    runActivityTimeEl.textContent = formatRunActivityElapsed(Date.now() - runActivityStarted);
  }
  if (runActivityLineEl) {
    const line = window.ToolStream?.latestActivityLine?.(runActivityEntries) || '';
    runActivityLineEl.textContent = line;
    runActivityLineEl.title = line;
  }
}

function expandRunActivity() {
  if (!runActivityPanel || !runActivityToggle) return;
  runActivityExpanded = true;
  syncRunActivityPanelHeight();
  runActivityPanel.hidden = false;
  runActivityToggle.setAttribute('aria-expanded', 'true');
  paintRunActivityLog();
}

function collapseRunActivity() {
  runActivityExpanded = false;
  if (runActivityPanel) runActivityPanel.hidden = true;
  if (runActivityToggle) runActivityToggle.setAttribute('aria-expanded', 'false');
}

function startRunActivity({ reset = false } = {}) {
  if (window.MeetingView?.isVisible?.()) return;
  if (reset || !runActivityTimer) {
    if (reset) {
      runActivityEntries = [];
      collapseRunActivity();
      chatTimeline?.clearTools?.();
    }
    runActivityStarted = Date.now();
  }
  if (runActivityTimer) clearInterval(runActivityTimer);
  paintRunActivity();
  if (runActivityExpanded) paintRunActivityLog();
  syncScrollBottomButton();
  runActivityTimer = setInterval(paintRunActivity, 1000);
}

function stopRunActivity() {
  if (runActivityTimer) clearInterval(runActivityTimer);
  runActivityTimer = null;
  runActivityEntries = [];
  runActivityStarted = 0;
  collapseRunActivity();
  if (runActivityEl) runActivityEl.hidden = true;
  if (runActivityLineEl) {
    runActivityLineEl.textContent = '';
    runActivityLineEl.title = '';
  }
  syncScrollBottomButton();
}

function noteRunActivityTools(entries) {
  if (window.MeetingView?.isVisible?.()) return;
  const list = Array.isArray(entries) ? entries : [];
  const running = toolsRunning(list);
  if (!running && !busy && !runActivityTimer && !toolHold) return;
  runActivityEntries = list;
  if (running) {
    rememberToolHold(list);
    if (!busy) {
      busy = true;
      updateComposerSendBtn();
      setStatus('工具运行中…', 'pending');
    }
  }
  if (!runActivityTimer) startRunActivity({ reset: false });
  else {
    paintRunActivity();
    if (runActivityExpanded) paintRunActivityLog();
  }
}

function applyAgentLifecycle(payload) {
  if (!payload || window.MeetingView?.isVisible?.()) return;
  const sessionKey = typeof payload.sessionKey === 'string' ? payload.sessionKey.trim() : '';
  if (sessionKey && sessionKey !== currentSessionKey) return;
  if (payload.phase !== 'end' && payload.phase !== 'error') return;
  const runId = payload.runId == null ? '' : String(payload.runId);
  if (runId && toolHoldRunId && runId !== toolHoldRunId && toolsRunning()) return;
  runActivityEntries = runActivityEntries.map((entry) => {
    if (!runId || entry.runId == null || String(entry.runId) === runId) {
      return { ...entry, phase: 'result' };
    }
    return entry;
  });
  toolHold = false;
  toolHoldRunId = '';
  toolHoldTouchedAt = 0;
  if (toolsRunning()) return;
  if (!isLocalOwnedActiveRun()) setBusy(false);
  else if (runActivityExpanded) paintRunActivityLog();
}

function setBusy(value) {
  const wasBusy = busy;
  busy = value;
  if (value && handoffUi.isPromptFor(currentSessionKey)) cancelHandoffCountdown();
  updateComposerSendBtn();
  if (value) startRunActivity({ reset: !wasBusy && !runActivityTimer });
  else {
    toolHold = false;
    toolHoldRunId = '';
    toolHoldTouchedAt = 0;
    stopRunActivity();
  }
}

if (runActivityToggle) {
  runActivityToggle.addEventListener('click', () => {
    if (runActivityExpanded) collapseRunActivity();
    else expandRunActivity();
  });
}

document.addEventListener('pointerdown', (event) => {
  if (!runActivityExpanded || !runActivityEl) return;
  if (runActivityEl.contains(event.target)) return;
  collapseRunActivity();
});

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && runActivityExpanded) collapseRunActivity();
});

window.addEventListener('resize', () => {
  if (runActivityExpanded) syncRunActivityPanelHeight();
});

function abortedAssistantShouldDrop(runId, text) {
  if (isStreamingPlaceholderText(text)) return true;
  const assistantText = normalizeUserMessagePlainText(text);
  if (!assistantText) return true;
  let user = null;
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const message = messages[i];
    if (message.who === 'them' && runId != null && runIdsMatch(message.runId, runId)) continue;
    if (message.who === 'me') {
      user = message;
      break;
    }
  }
  if (!user) return false;
  const userText = normalizeUserMessagePlainText(getUserMessageDisplayText(user) || user.text);
  return Boolean(userText && userText === assistantText);
}

async function abortRun() {
  if (!busy) return;
  userAborted = true;
  stopStreamHistoryPoll();
  const staleRunId = activeRunId;
  abortEchoRunId = staleRunId;
  clearPendingOutbound();
  const target = staleRunId != null
    ? messages.find((m) => m.who === 'them' && Number(m.runId) === Number(staleRunId))
    : null;
  if (target) {
    if (abortedAssistantShouldDrop(staleRunId, target.text)) {
      const idx = messages.indexOf(target);
      if (idx >= 0) messages.splice(idx, 1);
    } else {
      target.streaming = false;
    }
  }
  setBusy(false);
  activeRunId = null;
  try {
    render();
    try {
      await window.qizi.abortChat();
    } catch (e) { /* ignore */ }
    try {
      await syncHistoryFromGateway();
    } catch (e) { /* ignore */ }
    render();
  } finally {
    abortEchoRunId = null;
    userAborted = false;
  }
}


function isCommandPopupVisible() {
  return !!(cmdPopup && !cmdPopup.hidden);
}

function getSlashCommandToken(value) {
  const trimmed = String(value || '').trimStart();
  if (!trimmed.startsWith('/')) return '';
  const match = trimmed.match(/^(\S+)/);
  return match ? match[1] : '';
}

function getSlashCommandArgs(value) {
  const trimmed = String(value || '').trimStart();
  const token = getSlashCommandToken(trimmed);
  if (!token) return '';
  return trimmed.slice(token.length).trim();
}

function isExactSlashCommandToken(token) {
  const normalized = String(token || '').toLowerCase();
  return SLASH_COMMANDS.some((c) => c.cmd.toLowerCase() === normalized);
}

function shouldApplyCommandPopupSelection() {
  if (!isCommandPopupVisible()) return false;
  const token = getSlashCommandToken(inputEl?.value || '');
  if (!token) return false;
  if (getSlashCommandArgs(inputEl?.value || '')) return false;
  return !isExactSlashCommandToken(token);
}

function syncCommandPopupForInput(value) {
  const v = String(value || '');
  if (!v.startsWith('/')) {
    hideCommandPopup();
    return;
  }
  const filter = v.split(/\s/, 1)[0];
  if (getSlashCommandArgs(v) || isExactSlashCommandToken(filter)) {
    hideCommandPopup();
    return;
  }
  showCommandPopup(filter);
}

function getCommandPopupItems() {
  if (!cmdPopup) return [];
  return [...cmdPopup.querySelectorAll('.cmd-item')];
}

function setCommandPopupActiveIndex(index) {
  const items = getCommandPopupItems();
  if (items.length === 0) {
    cmdPopupActiveIndex = -1;
    return;
  }
  const next = Math.max(0, Math.min(index, items.length - 1));
  cmdPopupActiveIndex = next;
  items.forEach((el, i) => {
    el.classList.toggle('is-active', i === next);
    if (i === next) el.scrollIntoView({ block: 'nearest' });
  });
}

function applyCommandSelection(cmd) {
  if (!inputEl || !cmd) return;
  inputEl.value = `${cmd} `;
  inputEl.focus();
  hideCommandPopup();
  resetInputHeight();
  updateComposerSendBtn();
}

function navigateCommandPopup(direction) {
  const items = getCommandPopupItems();
  if (items.length === 0) return false;
  if (cmdPopupActiveIndex < 0) {
    setCommandPopupActiveIndex(direction === 'up' ? items.length - 1 : 0);
    return true;
  }
  const delta = direction === 'up' ? -1 : 1;
  setCommandPopupActiveIndex(cmdPopupActiveIndex + delta);
  return true;
}

function selectActiveCommandPopupItem() {
  const items = getCommandPopupItems();
  if (items.length === 0) return false;
  const idx = cmdPopupActiveIndex >= 0 ? cmdPopupActiveIndex : 0;
  const cmd = items[idx]?.dataset.cmd;
  if (!cmd) return false;
  applyCommandSelection(cmd);
  return true;
}

function showCommandPopup(filter) {
  hidePermissionPopup();
  hideChannelPopup();
  hideContextUsagePopup();
  hideAttachPopup();
  if (!cmdPopup) return;
  const q = (filter || '').toLowerCase();
  const items = SLASH_COMMANDS.filter((c) => !q || c.cmd.toLowerCase().includes(q));
  if (items.length === 0) {
    hideCommandPopup();
    return;
  }
  cmdPopup.innerHTML = items
    .map(
      (c) =>
        `<div class="cmd-item" data-cmd="${c.cmd}"><span class="cmd-name">${c.cmd}</span><span class="cmd-desc">${c.desc}</span></div>`,
    )
    .join('');
  cmdPopup.hidden = false;
  cmdPopup.querySelectorAll('.cmd-item').forEach((el) => {
    el.addEventListener('mousedown', (e) => {
      e.preventDefault();
      applyCommandSelection(el.dataset.cmd);
    });
    el.addEventListener('mouseenter', () => {
      const list = getCommandPopupItems();
      const idx = list.indexOf(el);
      if (idx >= 0) setCommandPopupActiveIndex(idx);
    });
  });
  setCommandPopupActiveIndex(0);
}

function hideCommandPopup() {
  cmdPopupActiveIndex = -1;
  if (cmdPopup) cmdPopup.hidden = true;
}

const CARET_MIRROR_STYLE_PROPS = [
  'boxSizing',
  'borderTopWidth', 'borderRightWidth', 'borderBottomWidth', 'borderLeftWidth',
  'borderTopStyle', 'borderRightStyle', 'borderBottomStyle', 'borderLeftStyle',
  'paddingTop', 'paddingRight', 'paddingBottom', 'paddingLeft',
  'fontStyle', 'fontVariant', 'fontWeight', 'fontStretch', 'fontSize', 'fontFamily', 'lineHeight',
  'letterSpacing', 'wordSpacing', 'textIndent', 'textAlign', 'textTransform', 'tabSize',
];

// 与 textarea 同一套折行宽度，量出光标所在视觉行的 offsetTop。
function measureCaretLineTops(el, positions) {
  const cs = getComputedStyle(el);
  const mirror = document.createElement('div');
  const style = mirror.style;
  style.position = 'fixed';
  style.visibility = 'hidden';
  style.pointerEvents = 'none';
  style.left = '0';
  style.top = '0';
  style.height = 'auto';
  style.minHeight = '0';
  style.maxHeight = 'none';
  style.overflow = 'hidden';
  style.whiteSpace = cs.whiteSpace || 'pre-wrap';
  style.overflowWrap = cs.overflowWrap;
  style.wordWrap = cs.wordWrap || 'break-word';
  style.wordBreak = cs.wordBreak;
  style.lineBreak = cs.lineBreak;
  for (const prop of CARET_MIRROR_STYLE_PROPS) style[prop] = cs[prop];

  const borderLeft = parseFloat(cs.borderLeftWidth) || 0;
  const borderRight = parseFloat(cs.borderRightWidth) || 0;
  // clientWidth 不含滚动条，和输入框里真正用来折行的宽度一致。
  style.width = `${Math.max(0, el.clientWidth + borderLeft + borderRight)}px`;

  document.body.appendChild(mirror);
  try {
    const value = String(el.value || '');
    return positions.map((position) => {
      const pos = Math.max(0, Math.min(position, value.length));
      const marker = document.createElement('span');
      marker.textContent = value.slice(pos, pos + 1) || '\u200b';
      mirror.replaceChildren(document.createTextNode(value.slice(0, pos)), marker);
      return marker.offsetTop;
    });
  } finally {
    mirror.remove();
  }
}

function caretLineThreshold(el) {
  const lineHeight = parseFloat(getComputedStyle(el).lineHeight);
  return (Number.isFinite(lineHeight) && lineHeight > 0 ? lineHeight : 20) * 0.6;
}

function isCaretOnFirstLine(el) {
  if (el?.qiziMarkdown?.isCaretOnFirstLine) return el.qiziMarkdown.isCaretOnFirstLine();
  if (!el) return true;
  const pos = el.selectionStart ?? 0;
  if (pos <= 0) return true;
  const value = String(el.value || '');
  if (/[\r\n]/.test(value.slice(0, pos))) return false;
  if (el.clientWidth <= 0) return true;
  const [topAtCaret, topAtStart] = measureCaretLineTops(el, [pos, 0]);
  return Math.abs(topAtCaret - topAtStart) < caretLineThreshold(el);
}

function isCaretOnLastLine(el) {
  if (el?.qiziMarkdown?.isCaretOnLastLine) return el.qiziMarkdown.isCaretOnLastLine();
  if (!el) return true;
  const value = String(el.value || '');
  const pos = el.selectionStart ?? 0;
  if (pos >= value.length) return true;
  if (/[\r\n]/.test(value.slice(pos))) return false;
  if (el.clientWidth <= 0) return true;
  const [topAtCaret, topAtEnd] = measureCaretLineTops(el, [pos, value.length]);
  return Math.abs(topAtCaret - topAtEnd) < caretLineThreshold(el);
}

function rememberSentInput(text) {
  const trimmed = String(text || '').trim();
  if (!trimmed) return;
  const last = inputHistory[inputHistory.length - 1];
  if (last === trimmed) return;
  inputHistory.push(trimmed);
  if (inputHistory.length > INPUT_HISTORY_MAX) inputHistory.shift();
  inputHistoryIndex = -1;
  inputHistoryDraft = '';
}

function applyInputHistoryValue(value) {
  if (!inputEl) return;
  inputHistorySuppressInput = true;
  inputEl.value = value;
  resetInputHeight();
  updateComposerSendBtn();
  const end = value.length;
  inputEl.setSelectionRange(end, end);
  if (value.startsWith('/')) {
    syncCommandPopupForInput(value);
  } else {
    hideCommandPopup();
  }
  queueMicrotask(() => {
    inputHistorySuppressInput = false;
  });
}

function navigateInputHistory(direction) {
  if (!inputEl || inputHistory.length === 0) return false;

  if (direction === 'up') {
    if (inputHistoryIndex === -1) {
      inputHistoryDraft = inputEl.value;
      inputHistoryIndex = inputHistory.length - 1;
    } else if (inputHistoryIndex > 0) {
      inputHistoryIndex -= 1;
    }
    applyInputHistoryValue(inputHistory[inputHistoryIndex]);
    return true;
  }

  if (direction === 'down') {
    if (inputHistoryIndex === -1) return false;
    if (inputHistoryIndex < inputHistory.length - 1) {
      inputHistoryIndex += 1;
      applyInputHistoryValue(inputHistory[inputHistoryIndex]);
    } else {
      inputHistoryIndex = -1;
      applyInputHistoryValue(inputHistoryDraft);
    }
    return true;
  }

  return false;
}

async function send() {
  const text = inputEl.value.trim();
  if (!text && !pendingQuote && pendingImages.length === 0 && pendingFiles.length === 0) return;
  if (text && isStopCommand(text)) {
    inputEl.value = '';
    resetInputHeight();
    hideCommandPopup();
    await handleStopCommand();
    return;
  }
  if (text && isBtwSlashCommand(text)) {
    await sendBtw(text);
    return;
  }
  if (busy && pendingOutbound) {
    const queued = pendingOutbound.user;
    const nextText = [queued.text, text].map((part) => String(part || '').trim()).filter(Boolean).join('\n');
    const nextImages = [...(queued.images || []), ...pendingImages];
    const nextFiles = [...(queued.files || []), ...pendingFiles];
    queued.text = nextText;
    if (nextImages.length > 0) queued.images = nextImages;
    if (nextFiles.length > 0) queued.files = nextFiles;
    if (pendingQuote && !queued.quote) queued.quote = { ...pendingQuote };
    pendingImages = [];
    pendingFiles = [];
    renderPendingAttachments();
    inputEl.value = '';
    resetInputHeight();
    clearPendingQuote();
    hideCommandPopup();
    updateComposerSendBtn();
    showQueueSideCard(queued);
    render({ scrollToBottom: true });
    setStatus('已加入排队的消息', 'ok');
    return;
  }
  if (text && text.trimStart().toLowerCase().startsWith('/debug')) {
    await handleDebugCommand(text);
    return;
  }
  if (!connected) {
    await checkConnection();
    if (!connected) return;
  }

  // 待发图片单独存 images[]；先转成浏览器可显示的 JPEG/PNG
  let outgoingImages = pendingImages.length > 0 ? [...pendingImages] : [];
  const outgoingFiles = pendingFiles.length > 0
    ? pendingFiles.map(({ dataUrl, name, mimeType, size }) => ({ dataUrl, name, mimeType, size }))
    : [];
  if (outgoingImages.length > 0 || outgoingFiles.length > 0) {
    pendingImages = [];
    pendingFiles = [];
    renderPendingAttachments();
  }
  if (outgoingImages.length > 0) {
    try {
      outgoingImages = await normalizeImageListForUi(outgoingImages);
    } catch (err) {
      setStatus(err.message || '图片处理失败', 'error');
      return;
    }
  }

  // 标记 /model 命令
  if (text.trimStart().startsWith('/model')) {
    pendingModelUpdate = true;
  }

  // 分配新 runId
  currentRunId += 1;
  const myRunId = currentRunId;

  const quoteSnapshot = pendingQuote ? { ...pendingQuote } : undefined;
  const sentAtMs = Date.now();

  rememberSentInput(text);

  const userMsg = {
    id: allocMessageId(),
    who: 'me',
    text,
    quote: quoteSnapshot,
    images: outgoingImages.length > 0 ? outgoingImages : undefined,
    files: outgoingFiles.length > 0 ? outgoingFiles : undefined,
    time: now(),
    sentTime: formatGatewayEnvelopeTime(sentAtMs),
    sentAtMs,
    serverId: undefined,
    pendingSend: true,
    sessionKey: currentSessionKey,
    chatEpoch: chatScopeEpoch,
  };

  const assistantMsg = {
    id: allocMessageId(),
    who: 'them',
    text: '…',
    time: now(),
    streaming: true,
    queued: false,
    queuedAt: null,
    runId: myRunId,
    streamingStartedAt: Date.now(),
    lastDeltaAt: Date.now(),
    sessionKey: currentSessionKey,
    chatEpoch: chatScopeEpoch,
  };

  inputEl.value = '';
  resetInputHeight();
  clearPendingQuote();
  hideCommandPopup();
  updateComposerSendBtn();
  setStatus('', '');

  if (busy) {
    pendingOutbound = { user: userMsg, assistant: assistantMsg, runId: myRunId };
    showQueueSideCard(userMsg);
    render({ scrollToBottom: true });
    return;
  }

  messages.push(userMsg);
  appendCompletedMessageToArchive(currentSessionKey, userMsg);
  messages.push(assistantMsg);
  setBusy(true);
  activeRunId = myRunId;
  render({ scrollToBottom: true });
  runStream(assistantMsg);
}

// 跑一条 assistant 消息的 stream，跑完自动处理队列下一条
// 注：之前有 60s 排队超时兜底，但实测发现启孜流式输出不会真的卡 60s，
//     反倒是这个超时把正常流式给掐断了。先撤掉，改成后续加连接探活。
async function runStream(assistantMsg) {
  const myRunId = assistantMsg.runId;
  activeRunId = myRunId;
  debugEvent('stream', 'run_start', { runId: myRunId, sessionKey: currentSessionKey });

  try {
    const payload = toChatPayload(assistantMsg);
    const homeSessionKey = assistantMsg.sessionKey || currentSessionKey;
    const result = await window.qizi.chatStream({
      ...payload,
      priorAssistantText: '',
      sessionKey: homeSessionKey,
    }, myRunId);
    if (homeSessionKey !== currentSessionKey) return;
    if (result?.ok === true) {
      if (!ensureChatTimeline().isRunFinished(myRunId)) {
        finishAssistant({ runId: myRunId, text: result.text || '' });
      }
    } else if (result?.ok === false && result?.error && !result?.aborted) {
      finishAssistant({ error: result.error, runId: myRunId });
    }
  } catch (err) {
    finishAssistant({ error: err.message || '发送失败', runId: myRunId });
  } finally {
    if (userAborted) {
      setBusy(false);
      activeRunId = null;
    }
    // busy / activeRunId 由 timeline.onRunDone 或 abort 收尾；避免工具段之间误清 busy
  }
}

// 当前 run 结束后，把排队消息放进主列表并 chat.send
function processQueue() {
  if (userAborted) {
    setBusy(false);
    activeRunId = null;
    return;
  }
  if (!pendingOutbound) {
    setBusy(false);
    activeRunId = null;
    return;
  }
  const { user, assistant, runId } = pendingOutbound;
  pendingOutbound = null;
  dismissQueueSideCard();
  messages.push(user);
  appendCompletedMessageToArchive(currentSessionKey, user);
  messages.push(assistant);
  assistant.streaming = true;
  assistant.queued = false;
  assistant.queuedAt = null;
  assistant.text = '…';
  setBusy(true);
  activeRunId = runId;
  render({ scrollToBottom: true });
  runStream(assistant);
}

function ensureBackgroundSnapshot(sessionKey) {
  let list = liveSessionSnapshots.get(sessionKey);
  if (!list) {
    list = exportHistoryArchiveForSession(sessionKey).map((message) => ({ ...message }));
    rememberLiveSessionSnapshot(sessionKey, list);
  }
  return list;
}

function applyBackgroundOwnedText(sessionKey, runId, text, replace) {
  const incoming = String(text || '');
  if (!incoming.trim()) return;
  const list = ensureBackgroundSnapshot(sessionKey);
  let target = [...list].reverse().find((message) => (
    message.who === 'them' && message.streaming && (runId == null || runIdsMatch(message.runId, runId))
  ));
  if (!target) {
    target = {
      id: allocMessageId(),
      who: 'them',
      text: '',
      time: now(),
      streaming: true,
      runId,
      sessionKey,
    };
    list.push(target);
  }
  target.text = replace
    ? incoming
    : (window.ChatTimeline?.absorbAssistantText
      ? window.ChatTimeline.absorbAssistantText(target.text, incoming)
      : incoming);
  target.streaming = true;
  const agentId = visibleUnreadAgentId(sessionKey);
  if (agentId) markAgentUnread(agentId);
}

function applyBackgroundOwnedTerminal(payload) {
  const sessionKey = String(payload?.sessionKey || '').trim();
  if (!sessionKey || sessionKey === currentSessionKey) return;
  const list = ensureBackgroundSnapshot(sessionKey);
  const runId = payload.runId;
  const target = [...list].reverse().find((message) => (
    message.who === 'them' && (runId == null || runIdsMatch(message.runId, runId))
  ));
  if (target) {
    const incoming = String(payload.text || '');
    if (incoming && (payload.replace === true || incoming.length >= String(target.text || '').length)) {
      target.text = incoming;
    }
    target.streaming = false;
    if (payload.error) {
      target.text = target.text ? `${target.text}\n\n[错误] ${payload.error}` : `[错误] ${payload.error}`;
    }
    appendCompletedMessageToArchive(sessionKey, target);
  }
  liveSessionSnapshots.delete(sessionKey);
  const agentId = visibleUnreadAgentId(sessionKey);
  if (agentId) {
    maybePlayNewMessageSound(payload);
    markAgentUnread(agentId);
  }
}

function ownedEventSessionKey(payload) {
  return String(payload?.sessionKey || '').trim();
}

window.qizi.onChatDelta((delta, runId, replace, payload) => {
  const sessionKey = ownedEventSessionKey(payload);
  if (sessionKey && sessionKey !== currentSessionKey) {
    applyBackgroundOwnedText(sessionKey, runId, delta, replace === true);
    return;
  }
  applyStreamingDelta(delta, runId, replace);
});

window.qizi.onChatDone((runId, payload) => {
  const sessionKey = ownedEventSessionKey(payload);
  if (sessionKey && sessionKey !== currentSessionKey) {
    applyBackgroundOwnedTerminal({ ...payload, runId, sessionKey });
    return;
  }
  debugEvent('stream', 'run_done_event', {
    runId,
    textLength: String(payload?.text || '').length,
    activeRunId,
  });
  finishAssistant({
    runId,
    text: payload?.text,
    aborted: payload?.aborted === true,
    replace: payload?.replace === true,
  });
  setTimeout(() => {
    if (!busy) {
      void syncHistoryFromGateway();
      void refreshSessionInfo();
    }
  }, 0);
});

if (window.qizi.onAgentsUpdated) {
  window.qizi.onAgentsUpdated((payload) => {
    handleAgentsCatalogUpdated(payload);
  });
}

if (window.qizi.onModelsUpdated) {
  window.qizi.onModelsUpdated((payload) => {
    handleModelsCatalogUpdated(payload);
  });
}

if (window.qizi.onGatewayStatus) {
  window.qizi.onGatewayStatus((payload) => {
    if (payload?.connected === false) {
      connected = false;
      stopSessionWatch();
      if (payload.reconnecting !== false) {
        setStatus(payload.error || (busy ? '网络抖动，重连中…' : '重连中…'), 'pending');
      } else {
        setStatus(payload.error || '连接断开', 'error');
      }
    } else if (payload?.connected === true) {
      connected = true;
      if (payload.reconnected && busy) {
        setStatus('已重连，继续接收…', 'ok');
        if (!isLocalOwnedActiveRun()) {
          syncHistoryFromGateway();
        }
      } else {
        setStatus('已连接', 'ok');
        refreshCurrentModelBadge();
        void refreshChannelPickerLabel();
        if (!busy) {
          lastSyncedHistorySignature = '';
          syncHistoryFromGateway();
        }
      }
      startSessionWatch();
      startIdleWarmup();
    }
  });
}

if (window.qizi.onPrivateChannelUpdated) {
  window.qizi.onPrivateChannelUpdated(() => {
    void refreshChannelPickerLabel();
    if (!channelPopup || channelPopup.hidden) return;
    const agentId = currentAgentId;
    void window.qizi.getPrivateChannel(agentId).then((result) => {
      if (!result?.ok || channelPopup.hidden || agentId !== currentAgentId) return;
      const display = applyPrivateChannelCatalog(agentId, result);
      if (!display) return;
      channelPopupCatalog = display;
      renderChannelPopup(display);
    }).catch(() => {});
  });
}

if (window.qizi.onSessionChat) {
  window.qizi.onSessionChat((payload) => {
    void applyGatewaySessionChat(payload);
  });
}

if (window.qizi.onToolEvent) {
  window.qizi.onToolEvent((payload) => {
    applyGatewayToolEvent(payload);
  });
}

if (window.qizi.onAgentLifecycle) {
  window.qizi.onAgentLifecycle((payload) => {
    applyAgentLifecycle(payload);
  });
}

if (window.qizi.onHistoryMessageAction) {
  window.qizi.onHistoryMessageAction((payload) => {
    void applyHistoryMessageAction(payload);
  });
}

if (window.qizi.onSessionChanged) {
  window.qizi.onSessionChanged(() => {
    debugEvent('session', 'session_changed_event', { sessionKey: currentSessionKey });
    scheduleSessionPermissionRefresh();
    dismissBtwSideCard();
    if (!isLocalOwnedActiveRun() && !composerIsBeingEdited()) {
      syncHistoryFromGateway({ preserveExternalStream: true });
    }
  });
}

if (window.qizi.onSideResult) {
  window.qizi.onSideResult((payload) => {
    handleBtwSideResult(payload);
  });
}

if (window.qizi.onForwardSent) {
  window.qizi.onForwardSent((payload) => {
    void refreshForwardTargetSessions({
      results: (payload?.targets || []).map((target) => ({
        ok: true,
        sessionKey: target.sessionKey,
        deduped: false,
      })),
    });
  });
}

// Gateway 被动活动统一走 onSessionChat → applyGatewaySessionChat

// 探活 + 事件监听：主进程会推 done/error, 正常走那两个路径收尾
// 不再加 30s 兜底——LLM thinking 长时会被误判"已发完的消息末尾追加 [错误]"
// 真死了 (像 /stop 那次) 也不卡, 新 stream 走 runId 锁 + 入队, 不依赖旧 stream 收尾
// 用户主动 abort 时，立即保存已输出内容，不等待 500ms

window.qizi.onChatError((message, runId, payload) => {
  const sessionKey = ownedEventSessionKey(payload);
  if (sessionKey && sessionKey !== currentSessionKey) {
    applyBackgroundOwnedTerminal({ sessionKey, runId, text: '', error: message, gatewayRunId: payload?.gatewayRunId });
    return;
  }
  debugEvent('stream', 'run_error_event', { runId, message: String(message || '') });
  finishAssistant({ error: message, runId });
});

if (messagesEl) {
  messagesEl.addEventListener('click', (e) => {
    const selectBtn = e.target.closest('.msg-select-check');
    if (selectBtn && multiSelectMode) {
      e.preventDefault();
      e.stopPropagation();
      const idx = Number(selectBtn.dataset.msgIndex);
      if (Number.isFinite(idx)) toggleMultiSelectIndex(idx);
      return;
    }
    if (multiSelectMode) {
      const row = e.target.closest('.msg');
      if (row && !e.target.closest('.msg-quote-toggle, a, .msg-code-btn, .msg-bubble img')) {
        const idx = messageIndexFromRow(row);
        if (idx >= 0 && idx < messages.length) {
          e.preventDefault();
          toggleMultiSelectIndex(idx);
          return;
        }
      }
    }
    const toggleBtn = e.target.closest('.msg-quote-toggle');
    if (!toggleBtn) return;
    e.preventDefault();
    e.stopPropagation();
    const card = toggleBtn.closest('.msg-quote-card');
    toggleQuoteCard(card, toggleBtn);
  });
  messagesEl.addEventListener('contextmenu', (e) => {
    const row = e.target.closest('.msg');
    if (!row || !messagesEl.contains(row)) return;
    e.preventDefault();
    const msgIndex = messageIndexFromRow(row);
    if (msgIndex < 0 || msgIndex >= messages.length) return;
    const msg = messages[msgIndex];
    if (isToolTimelineMessage(msg)) return;
    if (msg.streaming) {
      setStatus('生成中的消息暂不可操作', 'error');
      return;
    }
    showMessageContextMenu(e.clientX, e.clientY, msgIndex);
  });
  messagesEl.addEventListener('scroll', () => hideMessageContextMenuOnScroll(messagesEl));
}

if (msgContextMenuEl) {
  msgContextMenuEl.addEventListener('click', (e) => {
    const item = e.target.closest('[data-action]');
    if (!item || item.disabled) return;
    const action = item.dataset.action;
    if (action === 'copy') {
      void copyMessageAtIndex(contextMenuTargetIndex);
      return;
    }
    if (action === 'quote') {
      const msg = getActiveMessages()[contextMenuTargetIndex];
      if (msg) setPendingQuoteFromMessage(msg);
      hideMessageContextMenu();
      return;
    }
    if (action === 'forward') {
      const msg = getActiveMessages()[contextMenuTargetIndex];
      if (msg) openForwardModal(msg);
      else hideMessageContextMenu();
      return;
    }
    if (action === 'copy-edit') {
      void openCopyEditFromMessage(contextMenuTargetIndex);
      return;
    }
    if (action === 'start-meeting') {
      void openMeetingFromMessage(contextMenuTargetIndex);
      return;
    }
    if (action === 'multiselect') {
      enterMultiSelectMode(contextMenuTargetIndex);
      return;
    }
    if (action === 'export') {
      exportMessageAtIndex(contextMenuTargetIndex);
      return;
    }
    hideMessageContextMenu();
  });
}


window.bindComposerMarkdownInput?.(inputEl);

if (composerQuoteRemoveEl) {
  composerQuoteRemoveEl.addEventListener('click', () => {
    clearPendingQuote();
    inputEl?.focus();
  });
}

if (meetingComposerQuoteRemoveEl) {
  meetingComposerQuoteRemoveEl.addEventListener('click', () => {
    clearMeetingOwnerQuote();
    document.getElementById('meeting-owner-input')?.focus();
  });
}

if (meetingQuoteSavedOkBtn) {
  meetingQuoteSavedOkBtn.addEventListener('click', () => { hideMeetingQuoteSavedModal(); });
}

if (meetingQuoteSavedModal) {
  meetingQuoteSavedModal.addEventListener('click', (e) => {
    if (e.target === meetingQuoteSavedModal) hideMeetingQuoteSavedModal();
  });
}

document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && meetingQuoteSavedModal && !meetingQuoteSavedModal.hidden) {
    hideMeetingQuoteSavedModal();
  }
});

window.QiziShellComposer = {
  hasMeetingOwnerQuote: () => Boolean(meetingOwnerQuote?.text),
  clearMeetingOwnerQuote,
  buildMeetingOwnerOutbound: (userText) => {
    if (!meetingOwnerQuote?.text) return String(userText || '').trim();
    return formatQuoteForAgent(meetingOwnerQuote, userText).trim();
  },
};

if (btwSideCloseBtn) {
  btwSideCloseBtn.addEventListener('click', () => {
    dismissBtwSideCard();
    inputEl?.focus();
  });
}

if (queueSideCloseBtn) {
  queueSideCloseBtn.addEventListener('click', () => {
    cancelPendingOutbound();
    inputEl?.focus();
  });
}

if (auxModalDimEl) {
  auxModalDimEl.addEventListener('click', () => {
    if (btwAuxDimActive && !btwSideDockEl?.hidden) {
      dismissBtwSideCard();
      inputEl?.focus();
    }
  });
}

inputEl.addEventListener('keydown', (e) => {
  if (isCommandPopupVisible()) {
    if (e.key === 'ArrowUp' && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
      if (e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      navigateCommandPopup('up');
      return;
    }
    if (e.key === 'ArrowDown' && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
      if (e.isComposing || e.keyCode === 229) return;
      e.preventDefault();
      navigateCommandPopup('down');
      return;
    }
    if (e.key === 'Tab' && !e.shiftKey) {
      if (shouldApplyCommandPopupSelection()) {
        e.preventDefault();
        selectActiveCommandPopupItem();
      }
      return;
    }
  }
  if (e.key === 'ArrowUp' && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
    if (e.isComposing || e.keyCode === 229) return;
    if (inputEl.selectionStart !== inputEl.selectionEnd) return;
    if (!isCaretOnFirstLine(inputEl)) return;
    if (navigateInputHistory('up')) {
      e.preventDefault();
      hideCommandPopup();
    }
    return;
  }
  if (e.key === 'ArrowDown' && !e.shiftKey && !e.altKey && !e.metaKey && !e.ctrlKey) {
    if (e.isComposing || e.keyCode === 229) return;
    if (inputEl.selectionStart !== inputEl.selectionEnd) return;
    if (!isCaretOnLastLine(inputEl)) return;
    if (navigateInputHistory('down')) {
      e.preventDefault();
      hideCommandPopup();
    }
    return;
  }
  if (isComposerSendShortcut(e)) {
    e.preventDefault();
    if (multiSelectMode) return;
    if (shouldApplyCommandPopupSelection() && selectActiveCommandPopupItem()) return;
    hideCommandPopup();
    send();
    return;
  }
  if (e.key === 'Escape') {
    if (multiSelectMode) {
      e.preventDefault();
      exitMultiSelectMode();
      return;
    }
    if (composerContextMenuEl && !composerContextMenuEl.hidden) {
      e.preventDefault();
      hideComposerContextMenu();
      return;
    }
    if (msgContextMenuEl && !msgContextMenuEl.hidden) {
      e.preventDefault();
      hideMessageContextMenu();
      return;
    }
    if (pendingQuote) {
      e.preventDefault();
      clearPendingQuote();
      return;
    }
    if (busy) {
      e.preventDefault();
      abortRun();
      return;
    }
    hideCommandPopup();
  }
});

let composerHeightFrame = 0;

function scheduleComposerInputHeight() {
  if (!inputEl || composerResized || composerIsDetached()) return;
  if (composerHeightFrame) return;
  composerHeightFrame = viewFor(inputEl).requestAnimationFrame(() => {
    composerHeightFrame = 0;
    if (!inputEl || composerResized || composerIsDetached()) return;
    const contentHeight = inputEl.qiziMarkdown?.contentHeight?.() ?? inputEl.scrollHeight;
    const minHeight = inputEl.qiziMarkdown ? 113 : 90;
    const next = `${Math.min(Math.max(contentHeight, minHeight), 200)}px`;
    if (inputEl.style.height !== next) inputEl.style.height = next;
  });
}

inputEl.addEventListener('input', () => {
  noteComposerEdit();
  if (!inputHistorySuppressInput && inputHistoryIndex !== -1) {
    inputHistoryIndex = -1;
    inputHistoryDraft = '';
  }
  const v = inputEl.value;
  if (v.startsWith('/')) {
    syncCommandPopupForInput(v);
  } else if (isCommandPopupVisible()) {
    hideCommandPopup();
  }
  scheduleComposerInputHeight();
  updateComposerSendBtn();
});

inputEl.addEventListener('blur', () => {
  setTimeout(hideCommandPopup, 120);
  setTimeout(() => {
    if (!composerHasFocus()) void tickSessionWatch();
  }, 180);
});

if (composerSendBtn) {
  composerSendBtn.addEventListener('click', () => {
    if (busy && !composerHasSendableContent()) {
      abortRun();
      return;
    }
    send();
  });
}

inputEl.addEventListener('qizi-composer-files', (event) => {
  const files = event.detail?.files;
  if (!files?.length) return;
  void ingestDroppedFiles({ files, items: [] });
});


document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && busy && document.activeElement !== inputEl) {
    abortRun();
  }
});

const EMOJI_CATEGORIES = [
  { label: '笑脸', emojis: ['😀', '😃', '😄', '😁', '😆', '😅', '🤣', '😂', '🙂', '🙃', '😉'] },
  { label: '大笑', emojis: ['😊', '😇', '🥰', '😍', '🤩', '😘', '😗', '☺️', '😚', '😙', '🥲'] },
  { label: '爱心', emojis: ['❤️', '🧡', '💛', '💚', '💙', '💜', '🖤', '🤍', '🤎', '💔', '❣️', '💕', '💞', '💓', '💗', '💖', '💘', '💝'] },
  { label: '亲亲', emojis: ['😋', '😛', '😜', '🤪', '😝', '🤑', '🤗', '🤭', '🤫', '🤔', '🤐', '🤨', '😐', '😑', '😶'] },
  { label: '眼镜', emojis: ['😏', '😒', '🙄', '😬', '🤥', '😌', '😔', '😪', '🤤', '😴', '😷', '🤒', '🤕', '🤢', '🤮', '🤧', '🥵', '🥶'] },
  { label: '调皮', emojis: ['🥴', '😵', '🤯', '🤠', '🥳', '🥸', '😎', '🤓', '🧐', '😕', '😟', '🙁', '☹️', '😮', '😯', '😲', '😳', '🥺'] },
  { label: '惊讶', emojis: ['😦', '😧', '😨', '😰', '😥', '😢', '😭', '😱', '😖', '😣', '😞', '😓', '😩', '😫', '🥱', '😤', '😡', '😠'] },
  { label: '难过', emojis: ['🤬', '😈', '👿', '💀', '☠️', '💩', '🤡', '👹', '👺', '👻', '👽', '👾', '🤖', '😺', '😸', '😹', '😻', '😼'] },
  { label: '生气', emojis: ['😽', '🙀', '😿', '😾', '🙈', '🙉', '🙊', '💋', '💯', '💢', '💥', '💫', '💦', '💨', '🕳️', '💣', '💬', '👁️‍🗨️'] },
  { label: '生病', emojis: ['🗨️', '🗯️', '💭', '💤', '👋', '🤚', '🖐️', '✋', '🖖', '👌', '🤌', '🤏', '✌️', '🤞', '🤟', '🤘', '🤙', '👈'] },
  { label: '恶魔', emojis: ['👉', '👆', '🖕', '👇', '☝️', '👍', '👎', '✊', '👊', '🤛', '🤜', '👏', '🙌', '👐', '🤲', '🤝', '🙏', '✍️'] },
  { label: '手势', emojis: ['💅', '🤳', '💪', '🦾', '🦿', '🦵', '🦶', '👂', '🦻', '👃', '🧠', '🫀', '🫁', '🦷', '🦴', '👀', '👁️', '👅'] },
  { label: 'OK', emojis: ['👄', '👶', '🧒', '👦', '👧', '🧑', '👱', '👨', '🧔', '👩', '🧓', '👴', '👵', '🙍', '🙎', '🙅', '🙆', '💁'] },
  { label: '挥手', emojis: ['🙋', '🧏', '🙇', '🤦', '🤷', '👮', '🕵️', '💂', '🥷', '👷', '🤴', '👸', '👳', '👲', '🧕', '🤵', '👰', '🤰'] },
  { label: '身体', emojis: ['🤱', '👼', '🎅', '🤶', '🦸', '🦹', '🧙', '🧚', '🧛', '🧜', '🧝', '🧞', '🧟', '💆', '💇', '🚶', '🧍', '🧎'] },
  { label: '人物', emojis: ['🏃', '💃', '🕺', '🕴️', '👯', '🧖', '🧗', '🤸', '🏌️', '🏇', '⛷️', '🏂', '🏋️', '🤼', '🤽', '🤾', '🤺', '⛹️'] },
  { label: '家庭', emojis: ['🏊', '🚣', '🧘', '🛀', '🛌', '👭', '👫', '👬', '💏', '💑', '👪', '👨‍👩‍👧', '👨‍👩‍👧‍👦', '👨‍👩‍👦‍👦', '👨‍👩‍👧‍👧', '👩‍👩‍👧', '👨‍👨‍👦', '👩‍👩‍👦'] },
  { label: '职业', emojis: ['🧑‍💻', '👨‍💻', '👩‍💻', '🧑‍🎓', '👨‍🎓', '👩‍🎓', '🧑‍🏫', '👨‍🏫', '👩‍🏫', '🧑‍⚕️', '👨‍⚕️', '👩‍⚕️', '🧑‍🔬', '👨‍🔬', '👩‍🔬', '🧑‍🎨', '👨‍🎨', '👩‍🎨'] },
  { label: '动物', emojis: ['🐶', '🐱', '🐭', '🐹', '🐰', '🦊', '🐻', '🐼', '🐻‍❄️', '🐨', '🐯', '🦁', '🐮', '🐷', '🐽', '🐸', '🐵', '🙈'] },
  { label: '哺乳', emojis: ['🙉', '🙊', '🐒', '🐔', '🐧', '🐦', '🐤', '🐣', '🐥', '🦆', '🦅', '🦉', '🦇', '🐺', '🐗', '🐴', '🦄', '🐝'] },
  { label: '鸟类', emojis: ['🪱', '🐛', '🦋', '🐌', '🐞', '🐜', '🪰', '🪲', '🪳', '🦟', '🦗', '🕷️', '🕸️', '🦂', '🐢', '🐍', '🦎', '🦖'] },
  { label: '海洋', emojis: ['🦕', '🐙', '🦑', '🦐', '🦞', '🦀', '🐡', '🐠', '🐟', '🐬', '🐳', '🐋', '🦈', '🐊', '🐅', '🐆', '🦓', '🦍'] },
  { label: '昆虫', emojis: ['🦧', '🦣', '🐘', '🦛', '🦏', '🐪', '🐫', '🦒', '🦘', '🦬', '🐃', '🐂', '🐄', '🐎', '🐖', '🐏', '🐑', '🦙'] },
  { label: '植物', emojis: ['🐐', '🦌', '🐕', '🐩', '🦮', '🐕‍🦺', '🐈', '🐈‍⬛', '🪶', '🐓', '🦃', '🦤', '🦚', '🦜', '🦢', '🦩', '🕊️', '🐇'] },
  { label: '花卉', emojis: ['🦝', '🦨', '🦡', '🦫', '🦦', '🦥', '🐁', '🐀', '🐿️', '🦔', '🐾', '🐉', '🐲', '🌵', '🎄', '🌲', '🌳', '🌴'] },
  { label: '水果', emojis: ['🌱', '🌿', '☘️', '🍀', '🎍', '🎋', '🍃', '🍂', '🍁', '🍄', '🌾', '💐', '🌷', '🌹', '🥀', '🌺', '🌸', '🌼'] },
  { label: '蔬菜', emojis: ['🌻', '🌞', '🌝', '🌛', '🌜', '🌚', '🌕', '🌖', '🌗', '🌘', '🌑', '🌒', '🌓', '🌔', '🍎', '🍏', '🍐', '🍊'] },
  { label: '主食', emojis: ['🍋', '🍌', '🍉', '🍇', '🍓', '🫐', '🍈', '🍒', '🍑', '🥭', '🍍', '🥥', '🥝', '🍅', '🍆', '🥑', '🥦', '🥬'] },
  { label: '甜点', emojis: ['🥒', '🌶️', '🫑', '🌽', '🥕', '🫒', '🧄', '🧅', '🥔', '🍠', '🥐', '🥯', '🍞', '🥖', '🥨', '🧀', '🥚', '🍳'] },
  { label: '饮料', emojis: ['🧈', '🥞', '🧇', '🥓', '🥩', '🍗', '🍖', '🦴', '🌭', '🍔', '🍟', '🍕', '🫓', '🥪', '🥙', '🧆', '🌮', '🌯'] },
  { label: '运动', emojis: ['🫔', '🥗', '🥘', '🫕', '🍝', '🍜', '🍲', '🍛', '🍣', '🍱', '🥟', '🦪', '🍤', '🍙', '🍚', '🍘', '🍥', '🥠'] },
  { label: '交通', emojis: ['🥮', '🍢', '🍡', '🍧', '🍨', '🍦', '🥧', '🧁', '🍰', '🎂', '🍮', '🍭', '🍬', '🍫', '🍿', '🍩', '🍪', '🌰'] },
  { label: '物品', emojis: ['🥜', '🍯', '🥛', '🍼', '☕', '🫖', '🍵', '🧃', '🥤', '🧋', '🍶', '🍺', '🍻', '🥂', '🍷', '🥃', '🍸', '🍹'] },
  { label: '符号', emojis: ['🧉', '🍾', '🧊', '⚽', '🏀', '🏈', '⚾', '🥎', '🎾', '🏐', '🏉', '🥏', '🎱', '🪀', '🏓', '🏸', '🏒', '🏑', '✨', '⭐', '🌟', '💫', '🔥', '💧', '🌈', '☀️', '⛅', '☁️', '❄️', '⚡', '☔', '⛈️', '✅', '❌', '❓', '❗', '💯', '🔔', '🎵', '🎶', '♻️', '⚠️', '🚫', '🔴', '🟠', '🟡', '🟢', '🔵', '🟣', '⚫', '⚪'] },
];

function buildEmojiPicker() {
  if (!emojiPickerEl) return;
  const frag = document.createDocumentFragment();
  EMOJI_CATEGORIES.forEach((cat) => {
    const section = document.createElement('section');
    section.className = 'emoji-category';
    const title = document.createElement('h4');
    title.className = 'emoji-category-title';
    title.textContent = cat.label;
    const grid = document.createElement('div');
    grid.className = 'emoji-grid';
    cat.emojis.forEach((emoji) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'emoji-item';
      btn.textContent = emoji;
      btn.title = emoji;
      btn.addEventListener('click', () => {
        insertEmojiAtCursor(emoji);
        hideEmojiPicker();
      });
      grid.appendChild(btn);
    });
    section.appendChild(title);
    section.appendChild(grid);
    frag.appendChild(section);
  });
  emojiPickerEl.appendChild(frag);
}

function normalizeUtf16CaretIndex(value, index) {
  let i = Math.max(0, Math.min(index ?? 0, value.length));
  if (i > 0 && i < value.length) {
    const prev = value.charCodeAt(i - 1);
    const curr = value.charCodeAt(i);
    if (prev >= 0xD800 && prev <= 0xDBFF && curr >= 0xDC00 && curr <= 0xDFFF) {
      i += 1;
    }
  }
  return i;
}

function insertEmojiAtCursor(emoji) {
  const value = inputEl.value;
  const start = normalizeUtf16CaretIndex(value, inputEl.selectionStart ?? value.length);
  const end = normalizeUtf16CaretIndex(value, inputEl.selectionEnd ?? start);
  const safeStart = start <= end ? start : end;
  const safeEnd = start <= end ? end : start;
  const before = value.slice(0, safeStart);
  const after = value.slice(safeEnd);
  inputEl.value = before + emoji + after;
  const pos = safeStart + emoji.length;
  inputEl.setSelectionRange(pos, pos);
  inputEl.focus();
  inputEl.dispatchEvent(new Event('input', { bubbles: true }));
}

function positionEmojiPicker() {
  const anchor = (emojiBtn && !emojiBtn.closest('[hidden]')) ? emojiBtn : attachPickerBtn;
  if (!anchor || !emojiPickerEl || emojiPickerEl.hidden) return;
  const view = viewFor(anchor);
  const rect = anchor.getBoundingClientRect();
  const panelW = emojiPickerEl.offsetWidth;
  const panelH = emojiPickerEl.offsetHeight;
  const gap = 6;
  let top = rect.top - panelH - gap;
  if (top < 8) top = rect.bottom + gap;
  if (top + panelH > view.innerHeight - 8) top = Math.max(8, view.innerHeight - panelH - 8);
  const maxLeft = view.innerWidth - panelW - 8;
  const left = Math.max(8, Math.min(rect.left, maxLeft));
  emojiPickerEl.style.left = `${left}px`;
  emojiPickerEl.style.top = `${top}px`;
}

function showEmojiPicker() {
  if (!emojiPickerEl) return;
  hideModelPopup();
  hidePermissionPopup();
  hideChannelPopup();
  hideContextUsagePopup();
  hideAttachPopup();
  emojiPickerEl.hidden = false;
  positionEmojiPicker();
  requestAnimationFrame(positionEmojiPicker);
  if (emojiBtn) {
    emojiBtn.classList.add('open');
    emojiBtn.setAttribute('aria-expanded', 'true');
  }
}

function hideEmojiPicker() {
  if (!emojiPickerEl || emojiPickerEl.hidden) return;
  emojiPickerEl.hidden = true;
  if (emojiBtn) {
    emojiBtn.classList.remove('open');
    emojiBtn.setAttribute('aria-expanded', 'false');
  }
}

function toggleEmojiPicker() {
  if (!emojiPickerEl) return;
  if (emojiPickerEl.hidden) showEmojiPicker();
  else hideEmojiPicker();
}

buildEmojiPicker();

if (emojiBtn) {
  emojiBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    hideAttachPopup();
    toggleEmojiPicker();
  });
}

const agentFilesBtn = document.getElementById('agent-files-btn');
if (agentFilesBtn) {
  agentFilesBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    const agent = getCurrentAgentInfo();
    void window.qizi.openAgentFiles({
      agentId: agent.id || currentAgentId,
      agentLabel: agent.label || '',
    });
  });
}

(function () {
  const handle = document.getElementById('composer-resize');
  if (!handle || !composerEl) return;
  let startY;
  let startH;
  handle.addEventListener('mousedown', (e) => {
    e.preventDefault();
    startY = e.clientY;
    startH = composerEl.offsetHeight;
    document.addEventListener('mousemove', onDrag);
    document.addEventListener('mouseup', onUp);
  });
  function onDrag(e) {
    const delta = startY - e.clientY;
    const newH = Math.max(120, Math.min(startH + delta, window.innerHeight * 0.6));
    composerResized = true;
    composerEl.classList.add('composer--resized');
    composerEl.style.height = `${newH}px`;
    inputEl.style.height = '';
    inputEl.style.maxHeight = '';
    positionEmojiPicker();
    if (btwSideDockEl && !btwSideDockEl.hidden) positionBtwSideDock();
    if (queueSideDockEl && !queueSideDockEl.hidden) positionBtwSideDock();
  }
  function onUp() {
    document.removeEventListener('mousemove', onDrag);
    document.removeEventListener('mouseup', onUp);
    if (btwSideDockEl && !btwSideDockEl.hidden) positionBtwSideDock();
    if (queueSideDockEl && !queueSideDockEl.hidden) positionBtwSideDock();
  }
})();

resetInputHeight();
updateComposerSendBtn();

// ===== 拖拽图片或文件到窗口 =====





if (window.qizi?.onAppSettings) {
  window.qizi.onAppSettings((snapshot) => {
    applyMessageSoundSettings(snapshot);
    applyAutoHandoffSettings(snapshot);
  });
}

(async function bootstrap() {
  applyLocalDebugMode(debugMode);
  try {
    if (window.qizi?.getSettings) {
      const snapshot = await window.qizi.getSettings();
      applyMessageSoundSettings(snapshot);
      conciseMessages = snapshot?.conciseMessages !== false;
      applyAutoHandoffSettings(snapshot);
      applySendShortcut(snapshot?.sendShortcut);
    }
    if (window.qizi.getDebugMode) {
      const debugInfo = await window.qizi.getDebugMode();
      applyLocalDebugMode(debugInfo?.mode || '');
    }
    await hydrateMessageArchives();
    chatScopeEpoch += 1;
    currentSessionKey = await window.qizi.getSessionKey();
    currentAgentId = parseAgentIdFromSessionKey(currentSessionKey);
    clearAgentUnread(currentAgentId);
    renderUnreadAgentStack();
    loadMessages();
    messages = finalizeHistoryMessages(messages);
    stampMessagesToCurrentScope(messages);
    syncCurrentRunIdFromMessages();
    render();
    await refreshAgentTitleFromGateway();
  } catch {
    clearAgentUnread(currentAgentId);
    renderUnreadAgentStack();
    updateAgentTitleLabel({ id: currentAgentId });
  }
  checkConnection();
  refreshSttUi();
  if (window.qizi?.getSettings) {
    try {
      applyMessageSoundSettings(await window.qizi.getSettings());
    } catch {
      // 读不到设置时保持关闭
    }
  }
})();

window.addEventListener('beforeunload', () => {
  appendCompletedMessagesToArchive(
    currentSessionKey,
    messages.filter((m) => !m.streaming && !m.queued),
  );
});

window.addEventListener('focus', () => {
  if (!ENABLE_GATEWAY_HISTORY_SYNC) return;
  if (!connected || isLocalOwnedActiveRun()) return;
  const now = Date.now();
  if (now - lastSessionSyncAt < SESSION_SYNC_MIN_MS) return;
  lastSessionSyncAt = now;
  syncHistoryFromGateway();
});

if (titlebarAgentBtn) {
  titlebarAgentBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    showAgentPopup();
  });
}

if (composerHistoryBtn) {
  composerHistoryBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    openMessageHistoryWindow();
  });
}

if (modelPickerBtn) {
  modelPickerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    showModelPopup();
  });
}

if (sessionControlsBtn) {
  sessionControlsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    showSessionControlsPopup();
  });
}

if (channelPickerBtn) {
  channelPickerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    void showChannelPopup();
  });
}

if (contextRingBtn) {
  contextRingBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    showContextUsagePopup();
  });
}

if (permPickerBtn) {
  permPickerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    void showPermissionPopup();
  });
}

if (attachPickerBtn) {
  attachPickerBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    showAttachPopup();
  });
}

let attachItemActivatedAt = 0;

if (attachPopup) {
  attachPopup.addEventListener('mousedown', (e) => {
    const item = e.target.closest('button.attach-item');
    if (!item) return;
    e.preventDefault();
    e.stopPropagation();
    hideAttachPopup();
    item.click();
    // 菜单在 mousedown 时收起后，这次点击的 mouseup 会落在菜单下面的元素上。
    // 表情窗刚打开就会被这次 click 当成“点到外面”而关掉。
    const swallowClick = (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
    };
    const hostDoc = attachPopup.ownerDocument || document;
    hostDoc.addEventListener('click', swallowClick, true);
    hostDoc.addEventListener('mouseup', () => {
      setTimeout(() => hostDoc.removeEventListener('click', swallowClick, true), 0);
    }, { capture: true, once: true });
  });
  attachPopup.addEventListener('click', (e) => {
    e.stopPropagation();
  });
}

function onShellSurfaceClick(e) {
  if (modelPopup && !modelPopup.hidden) {
    if (!e.target.closest('.model-picker-wrap')) hideModelPopup();
  }
  if (sessionControlsPopup && !sessionControlsPopup.hidden) {
    if (!e.target.closest('.session-controls-wrap')) hideSessionControlsPopup();
  }
  if (permPopup && !permPopup.hidden) {
    if (!e.target.closest('.perm-picker-wrap')) hidePermissionPopup();
  }
  if (channelPopup && !channelPopup.hidden) {
    if (!e.target.closest('.channel-picker-wrap')) hideChannelPopup();
  }
  if (contextUsagePopover && !contextUsagePopover.hidden) {
    if (!e.target.closest('.context-usage')) hideContextUsagePopup();
  }
  if (attachPopup && !attachPopup.hidden) {
    if (!e.target.closest('.attach-picker-wrap')) hideAttachPopup();
  }
  if (emojiPickerEl && !emojiPickerEl.hidden) {
    if (!e.target.closest('#emoji-btn') && !e.target.closest('.emoji-picker')) {
      hideEmojiPicker();
    }
  }
  if (agentPopup && !agentPopup.hidden) {
    if (!e.target.closest('.titlebar-center')) hideAgentPopup();
  }
  if (appMenuPopup && !appMenuPopup.hidden) {
    if (!e.target.closest('.titlebar-menu-wrap')) hideAppMenu();
  }
}
document.addEventListener('click', onShellSurfaceClick);

function onShellSurfaceKeydown(e) {
  if (permPopup && !permPopup.hidden && /^[1-5]$/.test(e.key) && !e.metaKey && !e.ctrlKey && !e.altKey) {
    const typing = e.target === inputEl || e.target?.closest?.('textarea, input, [contenteditable="true"]');
    if (!typing) {
      e.preventDefault();
      const choice = PERMISSION_CHOICES[Number(e.key) - 1];
      if (choice) void selectSessionPermission(choice.mode);
      return;
    }
  }
  if (e.key === 'Escape') {
    if (multiSelectMode) {
      exitMultiSelectMode();
      return;
    }
    if (forwardModal && !forwardModal.hidden) {
      closeForwardModal();
      return;
    }
    if (channelPopup && !channelPopup.hidden) {
      hideChannelPopup();
      return;
    }
    if (contextUsagePopover && !contextUsagePopover.hidden) {
      hideContextUsagePopup();
      return;
    }
    if (settingsModal && !settingsModal.hidden) {
      closeSettingsModal();
      return;
    }
    if (modelPopup && !modelPopup.hidden) hideModelPopup();
    if (sessionControlsPopup && !sessionControlsPopup.hidden) hideSessionControlsPopup();
    if (permPopup && !permPopup.hidden) hidePermissionPopup();
    if (attachPopup && !attachPopup.hidden) hideAttachPopup();
    if (emojiPickerEl && !emojiPickerEl.hidden) hideEmojiPicker();
    if (agentPopup && !agentPopup.hidden) hideAgentPopup();
    if (appMenuPopup && !appMenuPopup.hidden) hideAppMenu();
  }
}
document.addEventListener('keydown', onShellSurfaceKeydown);

window.addEventListener('resize', () => {
  if (forwardModal && !forwardModal.hidden) updateForwardPreviewEllipsis();
  positionEmojiPicker();
  if (btwSideDockEl && !btwSideDockEl.hidden) positionBtwSideDock();
  if (queueSideDockEl && !queueSideDockEl.hidden) positionBtwSideDock();
});

/* ---------------- 设置 ---------------- */

























let sttInsertRange = null;


























let channelPopupCatalog = null;
let channelPickerLabelEpoch = 0;
/** @type {Map<string, object>} */
const channelCatalogByAgent = new Map();

function rememberChannelCatalog(agentId, catalog) {
  const id = String(agentId || '').trim();
  if (!id || !catalog?.ok) return;
  channelCatalogByAgent.set(id, catalog);
}

function setChannelPickerLabel(text) {
  const name = String(text || '').trim() || 'Webchat';
  if (!channelPickerBtn) return;
  channelPickerBtn.textContent = name;
  channelPickerBtn.setAttribute('aria-label', `哪一通道，当前 ${name}`);
}

function pinChannelPickerLabel(agentId, option) {
  const label = option?.shortLabel || option?.label || 'Webchat';
  channelPickerLabelEpoch += 1;
  channelLabelHold = {
    agentId: String(agentId || '').trim(),
    choiceId: option?.id || 'mac',
    label,
  };
  setChannelPickerLabel(label);
}

function clearChannelPickerLabelHold() {
  channelLabelHold = null;
  channelPickerLabelEpoch += 1;
}

function applyPrivateChannelCatalog(agentId, catalog, { updateLabel = false } = {}) {
  if (!catalog?.ok) return null;
  const id = String(agentId || '').trim();
  const hold = channelLabelHold;
  const holdHere = Boolean(hold && hold.agentId === id);
  const serverAgrees = holdHere && catalog.selectedId === hold.choiceId;
  if (serverAgrees) channelLabelHold = null;
  const display = holdHere && !serverAgrees
    ? { ...catalog, selectedId: hold.choiceId }
    : catalog;
  rememberChannelCatalog(id, display);
  if (updateLabel) {
    if (holdHere && !serverAgrees) setChannelPickerLabel(hold.label);
    else {
      const selected = (display.options || []).find((option) => option.id === display.selectedId);
      setChannelPickerLabel(selected?.shortLabel || selected?.label);
    }
  }
  return display;
}

async function refreshChannelPickerLabel() {
  if (!channelPickerBtn || !window.qizi?.getPrivateChannel) return;
  const epoch = ++channelPickerLabelEpoch;
  const agentId = currentAgentId;
  try {
    const result = await window.qizi.getPrivateChannel(agentId);
    if (epoch !== channelPickerLabelEpoch || agentId !== currentAgentId) return;
    if (!result?.ok) return;
    applyPrivateChannelCatalog(agentId, result, { updateLabel: true });
  } catch {
    if (epoch !== channelPickerLabelEpoch) return;
  }
}

function hideChannelPopup() {
  if (!channelPopup) return;
  const wasOpen = !channelPopup.hidden;
  channelPopup.hidden = true;
  channelPopup.innerHTML = '';
  channelPopup.style.maxHeight = '';
  channelPopup.style.overflowY = '';
  channelPopupCatalog = null;
  if (channelPickerBtn) {
    channelPickerBtn.classList.remove('open');
    channelPickerBtn.setAttribute('aria-expanded', 'false');
  }
  if (wasOpen) releaseComposerPopupFit();
}

function renderChannelPopup(catalog, errorText) {
  if (!channelPopup) return;
  channelPopup.innerHTML = '';
  const head = document.createElement('div');
  head.className = 'perm-popup-head';
  const title = document.createElement('div');
  title.className = 'perm-popup-title';
  title.textContent = '哪一通道';
  head.appendChild(title);
  channelPopup.appendChild(head);

  const options = Array.isArray(catalog?.options) ? catalog.options : [];
  if (!options.length && !errorText) {
    const empty = document.createElement('div');
    empty.className = 'channel-popup-note';
    empty.textContent = '还没有可选的通道。';
    channelPopup.appendChild(empty);
  }
  for (const option of options) {
    const selected = option.selectable === true && option.id === catalog?.selectedId;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `perm-item${selected ? ' active' : ''}${option.selectable ? '' : ' is-disabled'}`;
    btn.setAttribute('role', 'menuitemradio');
    btn.setAttribute('aria-checked', selected ? 'true' : 'false');
    if (option.selectable !== true) btn.setAttribute('aria-disabled', 'true');
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (option.selectable !== true) return;
      void selectPrivateChannel(option);
    });

    const copy = document.createElement('span');
    copy.className = 'perm-item-copy';
    const name = document.createElement('span');
    name.className = 'perm-item-name';
    name.textContent = option.label || '';
    copy.appendChild(name);
    if (option.detail) {
      const desc = document.createElement('span');
      desc.className = 'perm-item-desc';
      desc.textContent = option.detail;
      copy.appendChild(desc);
    }

    const mark = document.createElement('span');
    mark.className = 'perm-item-mark';
    if (selected) mark.innerHTML = permissionCheckSvg();
    btn.appendChild(copy);
    btn.appendChild(mark);
    channelPopup.appendChild(btn);
  }

  const note = document.createElement('div');
  note.className = 'channel-popup-note';
  note.textContent = '以前混在一起的旧消息仍留在「Webchat」。';
  channelPopup.appendChild(note);

  if (errorText) {
    const err = document.createElement('div');
    err.className = 'perm-popup-error';
    err.textContent = errorText;
    channelPopup.appendChild(err);
  }
  fitComposerPopup(channelPopup);
}

async function showChannelPopup() {
  if (!channelPopup || !channelPickerBtn) return;
  if (!channelPopup.hidden) {
    hideChannelPopup();
    return;
  }
  hideAgentPopup();
  hideCommandPopup();
  hideModelPopup();
  hideSessionControlsPopup();
  hidePermissionPopup();
  hideAttachPopup();
  hideContextUsagePopup();
  hideEmojiPicker();
  hideAppMenu();
  const agentId = currentAgentId;
  const cached = channelCatalogByAgent.get(agentId) || null;
  channelPopupCatalog = cached;
  channelPopup.hidden = false;
  channelPickerBtn.classList.add('open');
  channelPickerBtn.setAttribute('aria-expanded', 'true');
  if (cached) {
    renderChannelPopup(cached);
  } else {
    renderChannelPopup({ options: [] });
    const loading = channelPopup.querySelector('.channel-popup-note');
    if (loading) loading.textContent = '正在读取已接上的聊天软件…';
  }
  if (!window.qizi?.getPrivateChannel) {
    renderChannelPopup(null, '当前版本还不能读取私聊通道');
    return;
  }
  try {
    const result = await window.qizi.getPrivateChannel(agentId);
    if (channelPopup.hidden || agentId !== currentAgentId) return;
    if (!result?.ok) {
      if (!cached) renderChannelPopup(null, result?.error || '读取失败');
      return;
    }
    const display = applyPrivateChannelCatalog(agentId, result, { updateLabel: true });
    channelPopupCatalog = display;
    renderChannelPopup(display);
  } catch (err) {
    if (channelPopup.hidden || cached) return;
    renderChannelPopup(null, err.message || '读取失败');
  }
}

function beginShellSessionView(nextSessionKey) {
  if (!nextSessionKey || nextSessionKey === currentSessionKey) return false;
  if (multiSelectMode) exitMultiSelectMode();
  dismissBtwSideCard();
  clearPendingOutbound();
  if (currentSessionKey) {
    syncMemoryToArchive(currentSessionKey);
    rememberLiveSessionSnapshot(currentSessionKey, messages);
  }
  void ensureMessageArchiveLoaded(nextSessionKey);
  chatScopeEpoch += 1;
  resetChatTimeline();
  pendingImages = [];
  pendingFiles = [];
  renderPendingAttachments();
  activeRunId = null;
  userAborted = false;
  currentSessionKey = nextSessionKey;
  currentAgentId = parseAgentIdFromSessionKey(nextSessionKey);
  showSessionMessages(nextSessionKey);
  stampMessagesToCurrentScope(messages);
  syncCurrentRunIdFromMessages();
  render({ scrollToBottom: true });
  return true;
}

async function settleShellSessionView(nextSessionKey, token) {
  try {
    if (ENABLE_GATEWAY_HISTORY_SYNC) {
      lastSyncedHistorySignature = '';
      lastSessionSyncAt = 0;
      await syncHistoryFromGateway({ duringSwitch: true });
      if (token !== channelSwitchToken || currentSessionKey !== nextSessionKey) return;
      if (isLocalOwnedActiveRun()) return;
      const sessionInfo = await window.qizi.getSessionInfo();
      if (token !== channelSwitchToken || currentSessionKey !== nextSessionKey) return;
      if (isLocalOwnedActiveRun()) return;
      if (sessionInfo?.ok && sessionInfo.hasActiveRun && !window.MeetingView?.isVisible?.()) {
        await resumeInterruptedSession();
      } else {
        clearStaleStreamingState({ force: true });
      }
    } else {
      clearStaleStreamingState({ force: true });
    }
    if (token !== channelSwitchToken || currentSessionKey !== nextSessionKey) return;
    if (!isLocalOwnedActiveRun()) resetOutboundChatState({ clearQueue: true });
    void refreshCurrentModelBadge();
    void refreshSessionInfo();
  } finally {
    if (token === channelSwitchToken) sessionSwitchSettling = false;
  }
}

function restoreShellSessionKey(agentId, sessionKey) {
  const id = String(agentId || '').trim();
  if (!id) return;
  const stored = String(sessionKey || '').trim();
  if (stored) shellSessionKeyByAgent.set(id, stored);
  else shellSessionKeyByAgent.delete(id);
}

async function selectPrivateChannel(option) {
  if (!option || option.selectable !== true) return;
  const selectedId = channelPopupCatalog?.selectedId
    || channelCatalogByAgent.get(currentAgentId)?.selectedId
    || 'mac';
  if (option.id === selectedId) {
    hideChannelPopup();
    return;
  }
  if (!window.qizi?.setPrivateChannel) return;

  const token = ++channelSwitchToken;
  const agentId = currentAgentId;
  const prevLabel = channelPickerBtn?.textContent || 'Webchat';
  const prevSessionKey = currentSessionKey;
  const prevShellKey = shellSessionKeyByAgent.get(agentId) || '';
  const cached = channelCatalogByAgent.get(agentId) || null;

  pinChannelPickerLabel(agentId, option);
  if (cached) rememberChannelCatalog(agentId, { ...cached, selectedId: option.id });
  hideChannelPopup();
  setStatus('正在切换通道…', 'pending');

  const meetingOpen = Boolean(window.MeetingView?.isVisible?.());
  const shouldAbort = !meetingOpen && busy;
  if (shouldAbort) {
    userAborted = true;
    stopStreamHistoryPoll();
    setBusy(false);
    activeRunId = null;
  }
  sessionSwitchSettling = true;
  const targetKey = String(option.sessionKey || '').trim();
  if (targetKey) beginShellSessionView(targetKey);
  const abortPromise = shouldAbort
    ? window.qizi.abortChat({ sessionKey: prevSessionKey }).catch(() => {})
    : null;

  const revert = () => {
    clearChannelPickerLabelHold();
    setChannelPickerLabel(prevLabel);
    if (cached) rememberChannelCatalog(agentId, cached);
    restoreShellSessionKey(agentId, prevShellKey);
    if (currentSessionKey !== prevSessionKey) beginShellSessionView(prevSessionKey);
    if (token === channelSwitchToken) sessionSwitchSettling = false;
  };

  try {
    if (abortPromise) await abortPromise;
    if (token !== channelSwitchToken) return;
    if (!busy) userAborted = false;
    const result = await window.qizi.setPrivateChannel({
      agentId,
      choiceId: option.id,
    });
    if (token !== channelSwitchToken) return;
    if (!result?.ok) {
      revert();
      setStatus(result?.error || '切换失败', 'error');
      return;
    }
    if (result.shellSessionKeys) rememberShellMainKey({ shellSessionKeys: result.shellSessionKeys });
    clearChannelPickerLabelHold();
    setChannelPickerLabel(option.shortLabel || result.label);
    const phrase = result.label === 'Webchat'
      ? '已改成 Webchat'
      : `已改成${result.label || '这条通道'}`;
    const extra = result.scopeChanged ? '之后各聊天软件的新私聊会分开。' : '';
    setStatus(`${phrase}。${extra}`, 'ok');
    if (!result.appliedToOpenChat) {
      if (currentSessionKey !== prevSessionKey) beginShellSessionView(prevSessionKey);
      if (token === channelSwitchToken) sessionSwitchSettling = false;
      return;
    }
    const sessionKey = String(result.sessionKey || targetKey || '').trim();
    if (sessionKey && sessionKey !== currentSessionKey) {
      restoreShellSessionKey(agentId, sessionKey);
      beginShellSessionView(sessionKey);
    }
    void settleShellSessionView(currentSessionKey, token);
  } catch (err) {
    if (token !== channelSwitchToken) return;
    revert();
    setStatus(err.message || '切换失败', 'error');
  }
}

function hideAppMenu() {
  if (!appMenuPopup) return;
  appMenuPopup.hidden = true;
  if (settingsBtn) {
    settingsBtn.classList.remove('open');
    settingsBtn.setAttribute('aria-expanded', 'false');
  }
}

function toggleAppMenu() {
  if (!appMenuPopup || !settingsBtn) return;
  if (!appMenuPopup.hidden) {
    hideAppMenu();
    return;
  }
  hideAgentPopup();
  hideModelPopup();
  hideCommandPopup();
  hideChannelPopup();
  appMenuPopup.hidden = false;
  settingsBtn.classList.add('open');
  settingsBtn.setAttribute('aria-expanded', 'true');
}

async function handleAppMenuAction(action) {
  hideAppMenu();
  if (action === 'maintaining') {
    if (window.qizi?.openMaintaining) await window.qizi.openMaintaining();
    return;
  }
  if (action === 'settings') {
    openSettingsModal();
    return;
  }
  if (action === 'control') {
    if (window.qizi?.openControl) {
      const result = await window.qizi.openControl();
      if (!result?.ok) {
        setStatus(result?.error || '无法打开 OpenClaw Control', 'error');
      }
    }
    return;
  }
  if (action === 'update') {
    if (window.qizi?.openUpdate) await window.qizi.openUpdate();
    return;
  }
  if (action === 'about') {
    if (window.qizi?.openAbout) await window.qizi.openAbout();
    return;
  }
  if (action === 'quit') {
    if (window.qizi?.quitApp) await window.qizi.quitApp();
  }
}

if (settingsBtn) {
  settingsBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleAppMenu();
  });
}

if (appMenuPopup) {
  appMenuPopup.addEventListener('click', (e) => {
    e.stopPropagation();
    const item = e.target.closest('.app-menu-item[data-action]');
    if (!item) return;
    void handleAppMenuAction(item.dataset.action);
  });
}

/* ---------------- 图片点图放大（事件委托：你不发的图和我将来发的图都支持） ---------------- */
const imgModal = document.getElementById('img-modal');
const imgModalImg = document.getElementById('img-modal-img');
const imgModalCloseBtn = imgModal ? imgModal.querySelector('.img-modal-close') : null;

function openImgModal(src) {
  if (!imgModal) return;
  imgModalImg.src = src;
  imgModal.hidden = false;
}

function closeImgModal() {
  if (!imgModal) return;
  imgModal.hidden = true;
  imgModalImg.src = ''; // 释放大图内存
}

if (imgModal && imgModalCloseBtn) {
  // 点关闭按钮 / 点背景 关闭
  imgModalCloseBtn.addEventListener('click', closeImgModal);
  imgModal.addEventListener('click', (e) => {
    if (e.target === imgModal) closeImgModal();
  });
  // Esc 关闭
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !imgModal.hidden) {
      e.stopPropagation();
      closeImgModal();
    }
  });
}

// 事件委托：点消息气泡里的任何 .msg-image 就打开 modal
if (messagesEl) {
  messagesEl.addEventListener('click', (e) => {
    const img = e.target.closest('img.msg-image');
    if (img && img.src) {
      e.preventDefault();
      openImgModal(img.src);
    }
  });
}

function buildMeetingTitlebarAvatarHtml() {
  const src = window.MeetingView?.getAvatarSrc?.() || 'assets/icons/meeting-team.png';
  return `<span class="agent-avatar agent-avatar-titlebar agent-avatar-meeting" role="img" aria-label="会议"><img src="${src}" alt="会议"></span>`;
}

function applyMeetingTitlebar() {
  if (!titlebarAgentAvatar || !titlebarAgentBtn) return;
  titlebarAgentAvatar.innerHTML = buildMeetingTitlebarAvatarHtml();
  titlebarAgentBtn.title = '会议 · 切换 Agent';
  titlebarAgentBtn.setAttribute('aria-label', '会议 · 切换 Agent');
  titlebarAgentBtn.classList.add('titlebar-agent-btn--meeting-view');
  syncComposerWindowAvatar();
}

function restoreMeetingTitlebar() {
  if (!titlebarAgentAvatar || !titlebarAgentBtn) return;
  titlebarAgentBtn.classList.remove('titlebar-agent-btn--meeting-view');
  updateAgentTitleLabel(getCurrentAgentInfo());
}

window.addEventListener('qizi-meeting-exec-forward', (event) => {
  const detail = event?.detail || {};
  if (!detail.ok || !detail.agentId) return;
  void openExecAgentAfterMeetingForward(detail);
});

function syncDetachedComposerSuppressed() {
  const suppressed = document.body.classList.contains('meeting-mode');
  void window.qizi?.setComposerSuppressed?.(suppressed);
}

window.addEventListener('qizi-meeting-entered', (event) => {
  applyMeetingTitlebar(event.detail || {});
  syncDetachedComposerSuppressed();
});

window.addEventListener('qizi-meeting-hub-opened', (event) => {
  applyMeetingTitlebar(event.detail || {});
  syncDetachedComposerSuppressed();
});

window.addEventListener('qizi-meeting-view-shown', (event) => {
  applyMeetingTitlebar(event.detail || window.MeetingView?.getConfig?.() || {});
  syncDetachedComposerSuppressed();
});

window.addEventListener('qizi-meeting-view-hidden', () => {
  restoreMeetingTitlebar();
  render();
  syncDetachedComposerSuppressed();
});

window.addEventListener('qizi-meeting-exited', () => {
  if (multiSelectMode) exitMultiSelectMode();
  contextMenuSource = 'chat';
  restoreMeetingTitlebar();
  render();
  syncDetachedComposerSuppressed();
});

bindDraftCapsule();

window.QiziShellText = {
  wrapInlineEmojisForHtml,
};

window.QiziShellMsgOps = {
  showContextMenu: (x, y, index, source = 'meeting') => showMessageContextMenu(x, y, index, source),
  hideContextMenu: hideMessageContextMenu,
  hideContextMenuOnScroll: hideMessageContextMenuOnScroll,
  isMultiSelectMode: () => multiSelectMode,
  exitMultiSelectMode,
  toggleMultiSelectIndex,
  renderMessageSelectCheckHtml,
};

function bindComposerHostDocument(doc) {
  doc.addEventListener('click', onContextMenuSurfaceClick);
  doc.addEventListener('click', onShellSurfaceClick);
  doc.addEventListener('keydown', onShellSurfaceKeydown);
  bindFileDrop(doc);
  doc.defaultView.addEventListener('resize', () => {
    positionEmojiPicker();
    if (attachPopup && !attachPopup.hidden) placeAttachPopup();
    if (modelPopup && !modelPopup.hidden) fitComposerPopup(modelPopup);
    if (channelPopup && !channelPopup.hidden) fitComposerPopup(channelPopup);
    if (permPopup && !permPopup.hidden) fitComposerPopup(permPopup);
    if (sessionControlsPopup && !sessionControlsPopup.hidden) fitComposerPopup(sessionControlsPopup);
  });
}

const COMPOSER_DETACH_KEY = 'qizi-composer-detached';
let composerPopupWindow = null;
let composerAnchor = null;
let composerDetachBusy = false;

function composerDetachPreferred() {
  try {
    return localStorage.getItem(COMPOSER_DETACH_KEY) !== '0';
  } catch {
    return true;
  }
}

function setComposerDetachPreferred(detached) {
  try {
    localStorage.setItem(COMPOSER_DETACH_KEY, detached ? '1' : '0');
  } catch {
    // ignore
  }
}

function rememberComposerAnchor() {
  if (composerAnchor || !composerEl) return;
  composerAnchor = {
    parent: composerEl.parentNode,
    next: composerEl.nextSibling,
    menuParent: composerContextMenuEl ? composerContextMenuEl.parentNode : null,
    menuNext: composerContextMenuEl ? composerContextMenuEl.nextSibling : null,
  };
}

function syncComposerDetachButton() {
  const button = composerEl?.querySelector('.composer-detach-btn');
  if (!button) return;
  const detached = composerIsDetached();
  const img = button.querySelector('img');
  if (img) {
    const file = detached ? 'assets/icons/composer-window-type.png' : 'assets/icons/composer-window-expand.png';
    const url = new URL(file, document.baseURI).href;
    if (img.src !== url) img.src = url;
  }
  const label = detached ? '使窗口合并' : '使窗口分开';
  button.title = label;
  button.setAttribute('aria-label', label);
  button.setAttribute('aria-pressed', detached ? 'true' : 'false');
}

function closeComposerMenus() {
  hideAttachPopup();
  hideModelPopup();
  hideChannelPopup();
  hidePermissionPopup();
  hideSessionControlsPopup();
  hideEmojiPicker();
  hideContextUsagePopup();
  hideCommandPopup();
  hideAgentPopup();
}

function remountComposerMarkdown() {
  inputEl?.qiziMarkdown?.remount?.();
  inputEl?.qiziMarkdown?.focus?.();
}

function placeComposerBackHome() {
  if (!composerAnchor?.parent || !composerEl) return;
  composerAnchor.parent.insertBefore(composerEl, composerAnchor.next);
  remountComposerMarkdown();
  if (composerContextMenuEl && composerAnchor.menuParent) {
    composerAnchor.menuParent.insertBefore(composerContextMenuEl, composerAnchor.menuNext);
  }
  delete composerEl.dataset.detached;
  resetInputHeight();
  positionBtwSideDock();
  syncScrollBottomButton();
}

async function dockComposer() {
  if (!composerIsDetached()) return false;
  closeComposerMenus();
  placeComposerBackHome();
  await window.qizi?.setComposerDocked?.(true);
  return !composerIsDetached();
}

async function detachComposer() {
  rememberComposerAnchor();
  if (composerPopupWindow && !composerPopupWindow.closed) {
    const doc = composerPopupWindow.document;
    const shell = doc?.querySelector('.composer-window-shell');
    const frame = shell?.querySelector('.composer-window-frame') || shell;
    if (frame && composerEl) {
      frame.appendChild(composerEl);
      if (composerContextMenuEl) doc.body.appendChild(composerContextMenuEl);
      composerEl.dataset.detached = '1';
      remountComposerMarkdown();
      resetInputHeight();
      positionBtwSideDock();
      syncScrollBottomButton();
      await window.qizi?.setComposerDocked?.(false);
      return true;
    }
    composerPopupWindow = null;
  }
  await mountDetachedComposer();
  return composerIsDetached();
}

async function mountDetachedComposer() {
  if (!composerEl || composerEl.dataset.detached === '1') return;
  if (!window.qizi?.composerDidMount) return;
  rememberComposerAnchor();
  let popup = null;
  try {
    popup = window.open('about:blank', 'qizi-composer', 'width=480,height=280');
  } catch (err) {
    console.warn('[qizi] composer window open failed', err);
    return;
  }
  if (!popup || popup === window || !popup.document || popup.document === document) return;
  composerPopupWindow = popup;
  const doc = popup.document;
  doc.title = '输入';
  const head = doc.head || doc.createElement('head');
  if (!doc.head) doc.documentElement.insertBefore(head, doc.body);
  const base = doc.createElement('base');
  base.href = document.baseURI;
  head.appendChild(base);
  doc.documentElement.classList.add('composer-host');
  doc.body.classList.add('composer-host');
  const shell = doc.createElement('div');
  shell.className = 'composer-window-shell';
  const avatarSlot = doc.createElement('div');
  avatarSlot.className = 'composer-window-avatar';
  shell.appendChild(avatarSlot);
  const frame = doc.createElement('div');
  frame.className = 'composer-window-frame';
  const topResize = doc.createElement('div');
  topResize.className = 'composer-top-resize';
  topResize.title = '调整高度';
  topResize.style.cssText = 'flex-shrink:0;height:8px;cursor:ns-resize;-webkit-app-region:no-drag;';
  topResize.style.setProperty('-webkit-app-region', 'no-drag');
  frame.appendChild(topResize);
  bindComposerTopResize(topResize);
  const drag = doc.createElement('div');
  drag.className = 'composer-dragbar';
  drag.title = '拖动输入窗';
  frame.appendChild(drag);
  shell.appendChild(frame);
  doc.body.appendChild(shell);
  frame.appendChild(composerEl);
  if (composerContextMenuEl) doc.body.appendChild(composerContextMenuEl);
  composerEl.dataset.detached = '1';
  remountComposerMarkdown();
  bindComposerHostDocument(doc);
  resetInputHeight();
  positionBtwSideDock();
  syncScrollBottomButton();
  try {
    const cssUrl = new URL('style.css', document.baseURI);
    const css = await fetch(cssUrl, { cache: 'no-store' }).then((response) => {
      if (!response.ok) throw new Error('style.css');
      return response.text();
    });
    const style = doc.createElement('style');
    style.textContent = css;
    head.appendChild(style);
  } catch (err) {
    console.warn('[qizi] composer styles failed', err);
  }
  try {
    await window.qizi.composerDidMount();
    await window.qizi.setComposerDocked?.(false);
  } catch (err) {
    console.warn('[qizi] composer show failed', err);
  }
  syncDetachedComposerSuppressed();
  syncComposerDetachButton();
  syncComposerWindowAvatar();
}

function composerWindowAvatarHtml() {
  if (titlebarAgentBtn?.classList.contains('titlebar-agent-btn--meeting-view')) {
    const src = window.MeetingView?.getAvatarSrc?.() || 'assets/icons/meeting-team.png';
    return `<span class="agent-avatar agent-avatar-composer agent-avatar-meeting" role="img" aria-label="会议"><img src="${src}" alt="会议"></span>`;
  }
  return buildAgentAvatarInner(getCurrentAgentInfo(), 'composer');
}

function bindComposerTopResize(handle) {
  if (!handle || handle.dataset.bound) return;
  handle.dataset.bound = '1';
  let dragging = false;
  const end = () => {
    if (!dragging) return;
    dragging = false;
    window.qizi?.resizeComposerTop?.('end');
  };
  handle.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    dragging = true;
    handle.setPointerCapture?.(event.pointerId);
    event.preventDefault();
    event.stopPropagation();
    window.qizi?.resizeComposerTop?.('start', event.screenY);
  });
  handle.addEventListener('pointermove', (event) => {
    if (!dragging) return;
    window.qizi?.resizeComposerTop?.('move', event.screenY);
  });
  handle.addEventListener('pointerup', end);
  handle.addEventListener('pointercancel', end);
}

function syncComposerWindowAvatar() {
  const doc = composerPopupWindow?.document;
  if (!doc || composerPopupWindow.closed) return;
  const slot = doc.querySelector('.composer-window-avatar');
  if (!slot) return;
  const html = composerWindowAvatarHtml();
  if (slot.dataset.html === html) return;
  slot.dataset.html = html;
  slot.innerHTML = html;
  const meeting = titlebarAgentBtn?.classList.contains('titlebar-agent-btn--meeting-view');
  const label = meeting ? '会议' : formatAgentLabel(getCurrentAgentInfo());
  slot.title = label;
  slot.setAttribute('aria-label', label);
}

async function toggleComposerWindow() {
  if (composerDetachBusy) return;
  composerDetachBusy = true;
  try {
    if (composerIsDetached()) {
      const docked = await dockComposer();
      if (docked) setComposerDetachPreferred(false);
    } else {
      const detached = await detachComposer();
      if (detached) setComposerDetachPreferred(true);
    }
  } finally {
    composerDetachBusy = false;
    syncComposerDetachButton();
  }
}

const composerDetachBtn = document.getElementById('composer-detach-btn');
if (composerDetachBtn) {
  composerDetachBtn.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    void toggleComposerWindow();
  });
}

window.addEventListener('mousedown', () => {
  window.qizi?.raiseComposer?.();
}, true);
window.addEventListener('focus', () => {
  window.qizi?.raiseComposer?.();
});

void (async () => {
  syncComposerDetachButton();
  if (composerDetachPreferred()) await mountDetachedComposer();
})();
