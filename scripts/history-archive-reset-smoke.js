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
const mainPath = path.join(__dirname, '../main.js');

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
  mainPath,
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

console.log('history-archive reset smoke ok');
