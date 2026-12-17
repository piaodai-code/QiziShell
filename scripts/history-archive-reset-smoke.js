const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createMessageArchiveStore } = require('../message-archive');

function extractFunction(source, name) {
  const marker = `function ${name}(`;
  const start = source.indexOf(marker);
  if (start < 0) throw new Error(`missing function ${name}`);
  const brace = source.indexOf('{', start);
  let depth = 0;
  for (let i = brace; i < source.length; i += 1) {
    const ch = source[i];
    if (ch === '{') depth += 1;
    else if (ch === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`unclosed function ${name}`);
}

function loadFunctions(filePath, names, preamble, exported) {
  const source = fs.readFileSync(filePath, 'utf8');
  const body = names.map((name) => extractFunction(source, name)).join('\n\n');
  const factory = new Function(`${preamble}\n${body}\nreturn { ${exported.join(', ')} };`);
  return factory();
}

const appPath = path.join(__dirname, '../app.js');
const historyMainPath = path.join(__dirname, '../history-main.js');

const archiveFns = loadFunctions(
  appPath,
  [
    'userMessageTextsMatch',
    'messageIsForward',
    'userMessagesSameEvent',
    'userMessagesEquivalent',
    'historyForwardFingerprintsMatch',
    'dedupeForwardUserMessages',
    'dedupeAdjacentUserMessages',
    'isExecCompletionNoticeText',
    'isProcessAssistantMessage',
    'orderHistoryByTime',
    'assistantTextsMatch',
    'dedupeAssistantMessages',
    'collapseAssistantPrefixes',
    'pendingUserMatchesIncoming',
    'dropSettledPendingUserEchoes',
    'finalizeHistoryMessages',
    'historyMessagesMatch',
    'isKnownInHistory',
    'mergeArchiveRecords',
  ],
  `
    const conciseMessages = false;
    const MessageTimeApi = {};
    const FORWARD_START_MARKER = '【转发开始】';
    const EXEC_COMPLETION_NOTICE_RE = /^exec (completed|failed) \\([a-z0-9_-]{1,64},\\s*(?:code -?\\d+|signal [^)]+)\\)/i;
    function normalizeUserMessagePlainText(text) { return String(text || '').trim(); }
    function isForwardLikeUserText() { return false; }
    function forwardUserMessageFingerprint() { return null; }
    function isAttachmentPlaceholder(text) { return !String(text || '').trim(); }
  `,
  ['mergeArchiveRecords'],
);

const historyFns = loadFunctions(
  historyMainPath,
  [
    'normalizeHistoryRole',
    'isToolHistoryRole',
    'isToolHistoryMessage',
    'shouldHideHistoryMessage',
  ],
  `
    function extractMessageText(message) {
      if (!message) return '';
      if (typeof message.text === 'string') return message.text;
      if (typeof message.content === 'string') return message.content;
      return '';
    }
    function isExecCompletionNoticeText() { return false; }
    function looksLikeLeakedToolPayloadText() { return false; }
    function isConciseMessagesEnabled() { return false; }
    function isDeliveryMirrorNotice() { return false; }
    function shouldHideConciseAssistant() { return false; }
  `,
  ['shouldHideHistoryMessage'],
);

const { mergeArchiveRecords } = archiveFns;
const { shouldHideHistoryMessage } = historyFns;

const resetPlaceholder = {
  role: 'system',
  text: 'session reset',
  __openclaw: { kind: 'reset' },
};
const ordinarySystem = { role: 'system', text: '普通系统说明' };
const userRow = { role: 'user', text: '请继续' };
if (!shouldHideHistoryMessage(resetPlaceholder)) {
  throw new Error('OpenClaw reset placeholder was not filtered');
}
if (shouldHideHistoryMessage(ordinarySystem)) {
  throw new Error('ordinary system message was treated as a reset placeholder');
}
if (shouldHideHistoryMessage(userRow)) {
  throw new Error('user message was filtered out');
}

const sessionKey = 'agent:demo:main';
const history = [];
for (let i = 0; i < 50; i += 1) {
  history.push({
    who: i % 2 === 0 ? 'me' : 'them',
    text: `历史 ${i}`,
    serverId: `hist-${i}`,
    sentAtMs: 1_000_000 + i,
  });
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qizi-archive-reset-'));
try {
  const store = createMessageArchiveStore(dir);
  store.write(sessionKey, history);
  const stored = store.read(sessionKey);
  if (stored.length !== 50) throw new Error(`archive did not keep 50 messages: ${stored.length}`);

  const serverAfterReset = [
    resetPlaceholder,
    {
      role: 'assistant',
      text: '交接摘要',
      serverId: 'handoff-1',
      __openclaw: { kind: 'summary' },
    },
  ];
  const visible = serverAfterReset
    .filter((message) => !shouldHideHistoryMessage(message))
    .map((message) => ({
      who: message.role === 'assistant' ? 'them' : 'me',
      text: message.text,
      serverId: message.serverId,
      sentAtMs: 2_000_000,
    }));
  if (visible.length !== 1 || visible[0].text !== '交接摘要') {
    throw new Error(`reset window was not reduced to the summary: ${JSON.stringify(visible)}`);
  }

  const merged = mergeArchiveRecords(stored, visible);
  if (merged.length !== 51) {
    throw new Error(`reset merge changed the archive length to ${merged.length}`);
  }
  for (let i = 0; i < 50; i += 1) {
    if (!merged.some((message) => message.serverId === `hist-${i}` && message.text === `历史 ${i}`)) {
      throw new Error(`history ${i} was dropped after reset`);
    }
  }
  if (!merged.some((message) => message.serverId === 'handoff-1' && message.text === '交接摘要')) {
    throw new Error('handoff summary was not appended');
  }
  if (merged.some((message) => message.__openclaw?.kind === 'reset' || message.text === 'session reset')) {
    throw new Error('reset placeholder leaked into the archive');
  }

  store.write(sessionKey, merged);
  const reread = store.read(sessionKey);
  if (reread.length !== 51) throw new Error(`persisted archive shrank to ${reread.length}`);
  if (reread[0].text !== '历史 0' || !reread.some((message) => message.text === '交接摘要')) {
    throw new Error('persisted archive lost the old thread or the summary');
  }
} finally {
  fs.rmSync(dir, { recursive: true, force: true });
}

const coldDir = fs.mkdtempSync(path.join(os.tmpdir(), 'qizi-archive-lazy-'));
try {
  const coldStore = createMessageArchiveStore(coldDir);
  coldStore.write(sessionKey, history);
  const coldCache = new Map();
  const summary = [{
    who: 'them',
    text: '交接摘要',
    serverId: 'handoff-1',
    sentAtMs: 2_000_000,
  }];
  const disk = coldCache.has(sessionKey) ? coldCache.get(sessionKey) : coldStore.read(sessionKey);
  if (disk.length !== 50) throw new Error(`cold session did not read the disk archive: ${disk.length}`);
  const lazyMerged = mergeArchiveRecords(disk, summary);
  coldCache.set(sessionKey, lazyMerged);
  coldStore.write(sessionKey, lazyMerged);
  const lazyReread = coldStore.read(sessionKey);
  if (lazyReread.length !== 51) {
    throw new Error(`lazy reset sync dropped history: ${lazyReread.length}`);
  }
  if (!lazyReread.some((message) => message.serverId === 'hist-0' && message.text === '历史 0')) {
    throw new Error('lazy reset sync lost the oldest disk message');
  }
  if (!lazyReread.some((message) => message.text === '交接摘要')) {
    throw new Error('lazy reset sync did not keep the summary');
  }
} finally {
  fs.rmSync(coldDir, { recursive: true, force: true });
}

const { createHandoffFeature } = require('../handoff-main');
const handoffFeatureProbe = createHandoffFeature({
  extractMessageText: () => '',
  getSessionKey: () => '',
  ensureGateway: () => { throw new Error('unused'); },
  invalidateDisplayChatHistory: () => {},
  debugEvent: () => {},
  formatGatewayError: (err) => err?.message || '',
  isMeetingA2ASessionKey: () => false,
  parseAgentIdFromSessionKey: () => '',
  shellSessionKeyForAgent: () => '',
  getGateway: () => null,
  convertHistoryMessages: () => [],
  broadcastToRenderers: () => {},
});
const staleChild = { parentSessionKey: sessionKey };
if (handoffFeatureProbe.childSessionStillOpen(staleChild)) {
  throw new Error('a status-less stale child session was treated as running');
}
const expiredChild = { updatedAt: Date.now() - 16 * 60 * 1000 };
if (handoffFeatureProbe.childSessionStillOpen(expiredChild)) {
  throw new Error('an incomplete child older than 15 minutes was treated as running');
}
const recentChild = { updatedAt: Date.now() - 60 * 1000 };
if (!handoffFeatureProbe.childSessionStillOpen(recentChild)) {
  throw new Error('a recently active incomplete child was ignored');
}
if (!handoffFeatureProbe.childSessionStillOpen({ status: 'running', updatedAt: 1 })) {
  throw new Error('a running child was ignored');
}
if (handoffFeatureProbe.childSessionStillOpen({ status: 'done' })) {
  throw new Error('a finished child was treated as running');
}

console.log('history-archive reset smoke ok');

const { createHistoryFeature } = require('../history-main');
let conciseMessages = true;
const historyFeature = createHistoryFeature({
  loadShellSettings: () => ({ conciseMessages }),
  dedupeForwardHistoryMessages: (messages) => messages,
  chatHistoryTextMaxChars: 100000,
});

function injected(text) {
  return {
    role: 'assistant',
    provider: 'openclaw',
    model: 'gateway-injected',
    content: text,
  };
}

const progress = injected('[5/10] ✅ 剪辑完成');
const plain = injected('内部流水账，不该出现在精简窗口');
const handoff = injected('【新会话交接摘要】\n上一轮做完了');
const midStep = injected('内部记录提到 [1/3] 但不是进度条');

if (historyFeature.shouldOmitConciseClientMessage(progress)) {
  throw new Error('concise mode dropped a [N/M] progress inject');
}
if (historyFeature.shouldOmitConciseClientMessage(handoff)) {
  throw new Error('concise mode dropped the handoff card');
}
if (!historyFeature.shouldOmitConciseClientMessage(plain)) {
  throw new Error('concise mode kept an unmarked gateway inject');
}
if (!historyFeature.shouldOmitConciseClientMessage(midStep)) {
  throw new Error('a gateway inject that does not start with [N/M] was kept');
}
if (historyFeature.shouldHideHistoryMessage(progress) || historyFeature.shouldHideHistoryMessage(handoff)) {
  throw new Error('concise history hid a progress line or the handoff card');
}
if (!historyFeature.shouldHideHistoryMessage(plain)) {
  throw new Error('concise history showed an unmarked gateway inject');
}
if (historyFeature.isDeliveryMirrorEvent({ message: progress })) {
  throw new Error('a live [N/M] inject was still treated as a delivery mirror');
}
if (!historyFeature.isDeliveryMirrorEvent({ message: plain })) {
  throw new Error('a live unmarked inject was not filtered');
}

conciseMessages = false;
if (historyFeature.shouldHideHistoryMessage(progress) || historyFeature.shouldHideHistoryMessage(plain)) {
  throw new Error('turning concise mode off still hid a gateway inject');
}
const shown = historyFeature.convertHistoryMessages([progress, plain, handoff]);
if (shown.length !== 3) {
  throw new Error(`concise off should show every gateway inject, got ${shown.length}`);
}

const continuationSource = extractFunction(
  fs.readFileSync(appPath, 'utf8'),
  'applyCurrentSessionContinuation',
);
const continuationFactory = new Function(`
  const harness = {
    activeRunId: null,
    busy: false,
    currentRunId: 0,
    lastOwnedRunFinishedAt: 0,
    bubble: null,
    tailCalls: 0,
    doneCalls: [],
  };
  function continuationExtendsShown() { return false; }
  function setBusy(value) { harness.busy = value; }
  function setStatus() {}
  function reconcileOpenSessionTail() { harness.tailCalls += 1; }
  function findAssistantStreamTarget(runId) {
    return harness.bubble && harness.bubble.runId === runId ? harness.bubble : null;
  }
  function ensureChatTimeline() {
    return {
      enqueueDelta() {},
      enqueueDone(payload) { harness.doneCalls.push(payload); },
    };
  }
  ${continuationSource
    .replace(/\bactiveRunId\b/g, 'harness.activeRunId')
    .replace(/\blastOwnedRunFinishedAt\b/g, 'harness.lastOwnedRunFinishedAt')
    .replace(/\bcurrentRunId\b/g, 'harness.currentRunId')
    .replace(/\bbusy\b/g, 'harness.busy')}
  return { applyCurrentSessionContinuation, harness };
`);
const { applyCurrentSessionContinuation, harness } = continuationFactory();

applyCurrentSessionContinuation({ state: 'final', text: '[5/10] ✅ 剪辑完成' });
if (harness.tailCalls !== 1 || harness.doneCalls.length !== 0) {
  throw new Error(`external final with no run should refresh the tail, got tail=${harness.tailCalls} done=${harness.doneCalls.length}`);
}

harness.activeRunId = 7;
applyCurrentSessionContinuation({ state: 'final', text: '[6/10] ✅ 下一步' });
if (harness.tailCalls !== 2 || harness.doneCalls.length !== 0) {
  throw new Error('external final with no streaming bubble should refresh the tail');
}

harness.bubble = { runId: 7, streaming: true, text: '正在写' };
applyCurrentSessionContinuation({ state: 'final', text: '写完了', replace: true });
if (harness.tailCalls !== 2 || harness.doneCalls.length !== 1 || harness.doneCalls[0].runId !== 7) {
  throw new Error(`a live streaming bubble should still finish in place, got ${JSON.stringify(harness.doneCalls)}`);
}

const upgradedArchive = mergeArchiveRecords(
  [{ who: 'me', serverId: 'id:oc-1', text: '测试', sentAtMs: 1000 }],
  [{ who: 'me', serverId: 'id:oc-1', text: '测试', images: ['qizi-media://openclaw/?source=media%3A%2F%2Finbound%2Fa.jpg'], sentAtMs: 1000 }],
);
if (upgradedArchive.length !== 1 || upgradedArchive[0].images?.[0] !== 'qizi-media://openclaw/?source=media%3A%2F%2Finbound%2Fa.jpg') {
  throw new Error(`mergeArchiveRecords should upgrade missing images: ${JSON.stringify(upgradedArchive)}`);
}

const ocHistory = historyFeature.convertHistoryMessages([
  {
    role: 'user',
    content: '带图消息',
    timestamp: 1000,
    __openclaw: {
      id: 'oc-msg-1',
      media: [{ url: 'media://inbound/shot.jpg', contentType: 'image/jpeg', kind: 'image', fileName: 'shot.jpg', sizeBytes: 1200 }],
      mediaImageLayout: { slots: [{ kind: 'offloaded', factIndex: 0 }] },
    },
  },
  {
    role: 'user',
    content: '',
    timestamp: 2000,
    __openclaw: {
      id: 'oc-msg-2',
      media: [{ url: 'media://inbound/only.jpg', contentType: 'image/jpeg', kind: 'image', fileName: 'only.jpg', sizeBytes: 2200 }],
      mediaImageLayout: { slots: [{ kind: 'offloaded', factIndex: 0 }] },
    },
  },
  {
    role: 'user',
    content: '',
    timestamp: 3000,
    __openclaw: {
      id: 'oc-msg-3',
      media: [{ url: 'media://inbound/sheet.numbers', contentType: 'application/vnd.apple.pages', kind: 'document', fileName: 'sheet.numbers', sizeBytes: 3300 }],
    },
  },
  {
    role: 'user',
    content: [
      { type: 'text', text: '内联图' },
      { type: 'image', source: { media_type: 'image/png', data: 'aGVsbG8=' } },
    ],
    timestamp: 4000,
    __openclaw: {
      id: 'oc-msg-4',
      media: [{ url: 'media://inbound/dup.png', contentType: 'image/png', kind: 'image', fileName: 'dup.png', sizeBytes: 5 }],
      mediaImageLayout: { slots: [{ kind: 'inline', factIndex: 0 }] },
    },
  },
]);
if (ocHistory.length !== 4) {
  throw new Error(`expected 4 converted __openclaw.media rows, got ${ocHistory.length}`);
}
if (!String(ocHistory[0].images?.[0] || '').startsWith('qizi-media://openclaw/?')) {
  throw new Error(`expected qizi-media URL on row 0, got ${JSON.stringify(ocHistory[0])}`);
}
if (!String(ocHistory[1].images?.[0] || '').startsWith('qizi-media://openclaw/?')) {
  throw new Error(`expected image-only __openclaw.media row to survive, got ${JSON.stringify(ocHistory[1])}`);
}
if (ocHistory[2].files?.[0]?.name !== 'sheet.numbers' || ocHistory[2].files?.[0]?.size !== 3300) {
  throw new Error(`expected document __openclaw.media row, got ${JSON.stringify(ocHistory[2])}`);
}
if (ocHistory[3].images?.length !== 1 || !String(ocHistory[3].images[0]).startsWith('data:image/png;base64,')) {
  throw new Error(`inline image should not be duplicated by __openclaw.media, got ${JSON.stringify(ocHistory[3])}`);
}

console.log('inject progress smoke ok');
