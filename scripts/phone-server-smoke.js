#!/usr/bin/env node
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { createChannelSync } = require('../phone/lib/channel-sync');
const { createArchiveStore, normalizeGatewayMessages } = require('../phone/lib/archive-store');
const {
  MAX_MEDIA_BYTES,
  createMediaHandler,
  sniffImageMime,
} = require('../phone/lib/media-handler');
const { buildPushPayload } = require('../phone/lib/push-service');
const { isArchiveHistoryPage, resolvePhoneStatic } = require('../phone/lib/static-files');

const root = path.join(__dirname, '..');
const checked = spawnSync(process.execPath, ['--check', path.join(root, 'phone', 'server.js')], { encoding: 'utf8' });
assert.equal(checked.status, 0, checked.stderr || 'phone/server.js 语法检查失败');

const staticRoot = path.join(os.tmpdir(), 'qizi-phone-static-root');
const vendor = {
  'marked.min.js': path.join(os.tmpdir(), 'qizi-marked.min.js'),
  'dompurify.min.js': path.join(os.tmpdir(), 'qizi-dompurify.min.js'),
};
for (const name of ['index.html', 'phone.css', 'sw.js', 'manifest.webmanifest', 'apple-touch-icon.png', 'chime.mp3']) {
  assert.equal(path.basename(resolvePhoneStatic(staticRoot, vendor, `/${name}`)), name);
}
assert.equal(path.basename(resolvePhoneStatic(staticRoot, vendor, '/')), 'index.html');
assert.equal(resolvePhoneStatic(staticRoot, vendor, '/marked.min.js'), vendor['marked.min.js']);
assert.equal(resolvePhoneStatic(staticRoot, vendor, '/dompurify.min.js'), vendor['dompurify.min.js']);
assert.equal(
  resolvePhoneStatic(staticRoot, vendor, '/ui/app.js'),
  path.join(staticRoot, 'ui', 'app.js'),
);
assert.equal(resolvePhoneStatic(staticRoot, vendor, '/server.js'), null);
assert.equal(resolvePhoneStatic(staticRoot, vendor, '/phone.js'), null);
assert.equal(resolvePhoneStatic(staticRoot, vendor, '/lib/archive-store.js'), null);
assert.equal(resolvePhoneStatic(staticRoot, vendor, '/ui/../server.js'), null);
assert.equal(resolvePhoneStatic(staticRoot, vendor, '/ui/%2e%2e%2fserver.js'), null);
assert.equal(isArchiveHistoryPage(new URLSearchParams('agent=main&before=1700000000000')), true);
assert.equal(isArchiveHistoryPage(new URLSearchParams('agent=main')), false);
assert.equal(isArchiveHistoryPage(new URLSearchParams('before=')), false);

function choice(peerId) {
  return {
    mode: 'channel',
    channel: 'telegram',
    accountId: 'main',
    peerId,
    originatingTo: `telegram:${peerId}`,
    sessionKey: `agent:main:telegram:main:direct:${peerId}`,
    dmScope: 'per-account-channel-peer',
  };
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'qizi-phone-phase1-'));
const seedPath = path.join(dir, 'private-channel.json');
const syncPath = path.join(dir, 'channel-sync.json');
fs.writeFileSync(seedPath, JSON.stringify({ byAgent: { main: choice('8') } }));
const channels = createChannelSync({ syncPath, seedPath });

assert.equal(
  channels.resolveForAgent('main', { mainKey: 'main' }),
  'agent:main:telegram:main:direct:8',
);
channels.updateFromMac({ main: choice('9') });
assert.equal(
  channels.resolveForAgent('main', { mainKey: 'main' }),
  'agent:main:telegram:main:direct:9',
);
assert.equal(JSON.parse(fs.readFileSync(seedPath, 'utf8')).byAgent.main.peerId, '8');
assert.deepEqual(channels.sendFieldsForSession('agent:main:telegram:main:direct:9'), {
  deliver: true,
  originatingChannel: 'telegram',
  originatingTo: 'telegram:9',
  originatingAccountId: 'main',
});
assert.deepEqual(channels.sendFieldsForSession('agent:main:telegram:main:direct:8'), { deliver: false });

const gatewayCatalog = {
  defaultAgentId: 'main',
  mainKey: 'main',
  dmScope: 'per-account-channel-peer',
  bindings: [
    { agentId: 'hu_niu', match: { channel: 'telegram', accountId: 'hu' } },
  ],
  channelStatus: {
    channelOrder: ['telegram'],
    channelLabels: { telegram: 'Telegram' },
    channelDefaultAccountId: { telegram: 'hu' },
    channelAccounts: {
      telegram: [{ accountId: 'hu', configured: true, enabled: true }],
    },
  },
  sessions: [
    {
      key: 'agent:hu_niu:telegram:hu:direct:1',
      updatedAt: 1_000,
      deliveryContext: { channel: 'telegram', to: 'telegram:1', accountId: 'hu' },
    },
    {
      key: 'agent:hu_niu:telegram:hu:direct:2',
      updatedAt: 5_000,
      deliveryContext: { channel: 'telegram', to: 'telegram:2', accountId: 'hu' },
    },
  ],
};
const derivedKey = channels.resolveForAgent('hu_niu', { mainKey: 'main', gatewayCatalog });
assert.equal(derivedKey, 'agent:hu_niu:telegram:hu:direct:2');
assert.deepEqual(channels.sendFieldsForSession(derivedKey), {
  deliver: true,
  originatingChannel: 'telegram',
  originatingTo: 'telegram:2',
  originatingAccountId: 'hu',
});
assert.equal(
  channels.resolveForAgent('nai_pang', {
    mainKey: 'work',
    gatewayCatalog: { sessions: [], channelStatus: {}, bindings: [] },
  }),
  'agent:nai_pang:work',
);
assert.deepEqual(channels.sendFieldsForSession('agent:nai_pang:work'), { deliver: false });

const macHuNiu = {
  mode: 'channel',
  channel: 'telegram',
  accountId: 'hu',
  peerId: '1',
  originatingTo: 'telegram:1',
  sessionKey: 'agent:hu_niu:telegram:hu:direct:1',
  dmScope: 'per-account-channel-peer',
};
channels.updateFromMac({ main: choice('9'), hu_niu: macHuNiu });
assert.equal(
  channels.resolveForAgent('hu_niu', { mainKey: 'main', gatewayCatalog }),
  macHuNiu.sessionKey,
);
assert.throws(() => channels.updateFromMac({ main: { mode: 'mac' } }), /通道无效/);
assert.equal(
  channels.resolveForAgent('main', { mainKey: 'main' }),
  'agent:main:telegram:main:direct:9',
);

const archive = createArchiveStore({ dbPath: path.join(dir, 'archive.sqlite') });
const sessionKey = 'agent:main:telegram:main:direct:9';
const toolDump = JSON.stringify({
  query: 'iran fighter losses',
  provider: 'duckduckgo',
  results: [{ title: 'example' }],
  externalContent: { source: 'web_search', untrusted: true },
});
const t0 = 1_700_000_000_000;
const normalized = normalizeGatewayMessages([
  { role: 'user', id: 'u1', content: 'hello', timestamp: t0 },
  { role: 'tool', tool_call_id: 't1', content: 'secret tool output that is quite long' },
  { role: 'assistant', content: toolDump, timestamp: t0 + 60_000 },
  {
    role: 'assistant',
    id: 'a1',
    model: 'automation-result',
    content: [{ type: 'text', text: 'task done' }],
    timestamp: t0 + 120_000,
  },
  {
    role: 'assistant',
    content: [
      { type: 'text', text: 'see', textSignature: { phase: 'commentary' } },
      { type: 'text', text: 'photo' },
      { type: 'image', source: { media_type: 'image/png', data: 'aGVsbG8=' } },
    ],
    timestamp: t0 + 180_000,
  },
]);
assert.deepEqual(normalized.map((row) => [row.who, row.text, row.source]), [
  ['me', 'hello', 'gateway'],
  ['them', 'task done', 'automation'],
  ['them', 'photo', 'gateway'],
]);
assert.equal(normalized[2].media[0].dataBase64, 'aGVsbG8=');
archive.upsertMessages(sessionKey, 'main', normalized.map((row) => ({
  ...row,
  media: row.media.map((item) => (item.dataBase64 ? { kind: 'image', name: '图片', url: '/api/media/hash' } : item)),
})));
assert.equal(archive.countMessages(sessionKey), 3);
archive.upsertMessages(sessionKey, 'main', [{
  serverId: 'a1',
  who: 'them',
  role: 'assistant',
  text: 'task done, with the longer report',
  media: [],
  ts: t0 + 120_000,
  source: 'automation',
}]);
assert.equal(archive.countMessages(sessionKey), 3);
const richer = archive.listPage(sessionKey, { limit: 10 }).messages.find((row) => row.id === 'srv:a1');
assert.equal(richer.text, 'task done, with the longer report');
archive.upsertMessages(sessionKey, 'main', [
  { who: 'me', text: 'same line', ts: t0 + 240_000, source: 'live' },
  { who: 'me', text: 'same line', ts: t0 + 240_000, source: 'live' },
]);
assert.equal(archive.countMessages(sessionKey), 4);

const older = [];
for (let i = 1; i <= 5; i += 1) {
  older.push({
    serverId: `p${i}`,
    who: 'them',
    role: 'assistant',
    text: `page ${i}`,
    ts: t0 + i * 1000,
    media: [],
    source: 'gateway',
  });
}
const pageSession = 'agent:qi_hui_hui:main';
archive.upsertMessages(pageSession, 'qi_hui_hui', older);
const first = archive.listPage(pageSession, { limit: 2 });
assert.deepEqual(first.messages.map((row) => row.text), ['page 4', 'page 5']);
assert.equal(first.hasMore, true);
assert.equal(first.nextBeforeTs, t0 + 4000);
const second = archive.listPage(pageSession, { beforeTs: first.nextBeforeTs, limit: 2 });
assert.deepEqual(second.messages.map((row) => row.text), ['page 2', 'page 3']);
assert.equal(second.hasMore, true);
const third = archive.listPage(pageSession, { beforeTs: second.nextBeforeTs, limit: 2 });
assert.deepEqual(third.messages.map((row) => row.text), ['page 1']);
assert.equal(third.hasMore, false);

archive.upsertMessages(pageSession, 'qi_hui_hui', []);
assert.equal(archive.countMessages(pageSession), 5);
assert.equal(archive.listPage(pageSession, { limit: 10 }).messages.length, 5);
const latest = archive.getLatestBySession([pageSession, sessionKey, 'agent:missing:main']);
assert.equal(latest[pageSession].text, 'page 5');
assert.equal(latest[pageSession].ts, t0 + 5000);
assert.equal(latest[sessionKey].text, 'same line');
assert.equal(latest['agent:missing:main'], null);
const imageOnly = archive.getLatestBySession([sessionKey]);
archive.upsertMessages('agent:xiao_dudu:main', 'xiao_dudu', [{
  serverId: 'img',
  who: 'them',
  role: 'assistant',
  text: '',
  ts: t0 + 8_000,
  media: [{ kind: 'image', url: '/api/media/abc' }],
  source: 'gateway',
}]);
assert.equal(archive.getLatestBySession(['agent:xiao_dudu:main'])['agent:xiao_dudu:main'].text, '[图片]');
const tieSession = 'agent:mo_bao:main';
archive.upsertMessages(tieSession, 'mo_bao', [1, 2, 3].map((i) => ({
  serverId: `tie-${i}`,
  who: 'them',
  role: 'assistant',
  text: `tie ${i}`,
  ts: t0 + 50_000,
  media: [],
  source: 'gateway',
})));
const tiedPage = archive.listPage(tieSession, { limit: 2 });
assert.equal(tiedPage.hasMore, false);
assert.deepEqual(tiedPage.messages.map((row) => row.text), ['tie 1', 'tie 2', 'tie 3']);
assert.equal(imageOnly[sessionKey].text, 'same line');

const ocMessages = normalizeGatewayMessages([
  {
    role: 'user',
    content: '测试不用回我',
    timestamp: t0 + 60_000,
    __openclaw: {
      id: 'oc-img-text',
      media: [{ url: 'media://inbound/shot.jpg', contentType: 'image/jpeg', kind: 'image', fileName: 'shot.jpg', sizeBytes: 1234 }],
      mediaImageLayout: { slots: [{ kind: 'offloaded', factIndex: 0 }] },
    },
  },
  {
    role: 'user',
    content: '',
    timestamp: t0 + 70_000,
    __openclaw: {
      id: 'oc-img-only',
      media: [{ url: 'media://inbound/only.jpg', contentType: 'image/jpeg', kind: 'image', fileName: 'only.jpg', sizeBytes: 2345 }],
      mediaImageLayout: { slots: [{ kind: 'offloaded', factIndex: 0 }] },
    },
  },
  {
    role: 'user',
    content: '',
    timestamp: t0 + 80_000,
    __openclaw: {
      id: 'oc-doc-only',
      media: [{ url: 'media://inbound/sheet.numbers', contentType: 'application/vnd.apple.pages', kind: 'document', fileName: 'sheet.numbers', sizeBytes: 3456 }],
    },
  },
]);
assert.equal(ocMessages.length, 3);
assert.equal(ocMessages[0].media[0].kind, 'image');
assert.match(ocMessages[0].media[0].url, /^\/api\/media\/gateway\?source=/);
assert.equal(ocMessages[1].text, '');
assert.equal(ocMessages[1].media[0].kind, 'image');
assert.equal(ocMessages[2].media[0].kind, 'file');
assert.equal(ocMessages[2].media[0].name, 'sheet.numbers');

const mergeSession = 'agent:merge:main';
archive.upsertMessages(mergeSession, 'merge', [{
  who: 'me',
  role: 'user',
  text: '测试不用回我',
  media: [{ id: 'localhash', kind: 'image', name: 'shot.jpg', mimeType: 'image/jpeg', size: 1234, url: '/api/media/localhash' }],
  ts: t0 + 60_000,
  source: 'live',
}]);
archive.upsertMessages(mergeSession, 'merge', [
  {
    serverId: 'oc-img-text',
    who: 'me',
    role: 'user',
    text: '测试不用回我',
    media: ocMessages[0].media,
    ts: t0 + 60_037,
    source: 'gateway',
  },
]);
assert.equal(archive.countMessages(mergeSession), 1);
const mergedRow = archive.listPage(mergeSession, { limit: 10 }).messages[0];
assert.equal(mergedRow.id, 'srv:oc-img-text');
assert.equal(mergedRow.media[0].url, '/api/media/localhash');

archive.upsertMessages(mergeSession, 'merge', [{
  who: 'me',
  role: 'user',
  text: '孤立本地',
  media: [{ id: 'orphan1', kind: 'image', name: 'a.jpg', url: '/api/media/orphan1' }],
  ts: t0 + 90_000,
  source: 'live',
}]);
archive.upsertMessages(mergeSession, 'merge', [{
  serverId: 'orphan-srv',
  who: 'me',
  role: 'user',
  text: '孤立本地',
  media: [],
  ts: t0 + 90_040,
  source: 'gateway',
}]);
assert.equal(archive.countMessages(mergeSession), 2);
const healedRow = archive.listPage(mergeSession, { limit: 10 }).messages.find((r) => r.id === 'srv:orphan-srv');
assert.equal(healedRow.media[0].url, '/api/media/orphan1');

archive.close();

const png = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c489', 'hex');
const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(8)]);
const gif = Buffer.concat([Buffer.from('GIF89a'), Buffer.alloc(6)]);
const webp = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WEBP')]);
const heic = Buffer.alloc(20);
heic.write('ftyp', 4, 'ascii');
heic.write('heic', 8, 'ascii');
assert.equal(sniffImageMime(png), 'image/png');
assert.equal(sniffImageMime(jpeg), 'image/jpeg');
assert.equal(sniffImageMime(gif), 'image/gif');
assert.equal(sniffImageMime(webp), 'image/webp');
assert.equal(sniffImageMime(heic), 'image/heic');

async function checkMedia() {
  const handler = createMediaHandler({ dir: path.join(dir, 'media') });
  const saved = await handler.saveMedia({
    buffer: png,
    mimeType: 'image/png',
    fileName: 'shot.png',
    kind: 'image',
  });
  const again = await handler.saveMedia({
    buffer: png,
    mimeType: 'image/png',
    fileName: 'shot.png',
    kind: 'image',
  });
  assert.equal(saved.id, again.id);
  assert.equal(saved.url, `/api/media/${saved.id}`);
  assert.equal(saved.mimeType, 'image/png');
  const opened = handler.getMedia(saved.id);
  assert.equal(opened.cacheControl, 'private, max-age=86400');
  assert.match(opened.contentDisposition, /inline;/);
  assert.equal(fs.readFileSync(opened.filePath).compare(png), 0);
  const streamed = await new Promise((resolve, reject) => {
    const chunks = [];
    const stream = opened.stream();
    stream.on('data', (chunk) => chunks.push(chunk));
    stream.on('end', () => resolve(Buffer.concat(chunks)));
    stream.on('error', reject);
  });
  assert.equal(streamed.compare(png), 0);
  await assert.rejects(
    handler.saveMedia({ buffer: Buffer.alloc(MAX_MEDIA_BYTES + 1), mimeType: 'image/png', fileName: 'big.png', kind: 'image' }),
    (err) => err.code === 'TOO_LARGE',
  );
  assert.throws(() => handler.getMedia('../etc/passwd'), (err) => err.code === 'BAD_ID');
  assert.throws(() => handler.getMedia(`${saved.id}/../../secret`), (err) => err.code === 'BAD_ID');
  assert.throws(() => handler.getMedia('not-a-hash'), (err) => err.code === 'BAD_ID');
}

async function checkUiState() {
  const prevStorage = globalThis.localStorage;
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => (store.has(key) ? store.get(key) : null),
    setItem: (key, value) => { store.set(String(key), String(value)); },
    removeItem: (key) => { store.delete(String(key)); },
  };
  try {
    const { createChatState } = await import(pathToFileURL(path.join(root, 'phone', 'ui', 'state.js')).href);
    const chatState = createChatState();
    const huKey = 'agent:hu_niu:telegram:hu_niu:direct:1';
    const naiKey = 'agent:nai_pang:telegram:nai_pang:direct:1';

    chatState.setAgents([
      { id: 'hu_niu', sessionKey: huKey, running: true },
      { id: 'nai_pang', sessionKey: naiKey, running: true },
    ]);
    assert.equal(chatState.isRunning('hu_niu'), true);
    assert.equal(chatState.isRunning('nai_pang'), true);

    chatState.setAgents([
      { id: 'hu_niu', sessionKey: huKey, running: false },
      { id: 'nai_pang', sessionKey: naiKey, running: true },
    ]);
    assert.equal(chatState.isRunning('hu_niu'), false);
    assert.equal(chatState.isRunning('nai_pang'), true);

    chatState.syncRunningSessions([huKey]);
    assert.equal(chatState.isRunning('hu_niu'), true);
    assert.equal(chatState.isRunning('nai_pang'), false);

    chatState.syncRunningSessions([]);
    assert.equal(chatState.isRunning('hu_niu'), false);
    assert.equal(chatState.isRunning('nai_pang'), false);
    assert.equal(chatState.agentBySessionKey(naiKey)?.id, 'nai_pang');

    chatState.setAgentId('hu_niu');
    chatState.appendMessage('hu_niu', {
      id: 'live:run-1',
      who: 'them',
      text: 'partial',
      ts: t0 + 10_000,
      streaming: true,
    });
    assert.equal(chatState.clearStreaming('hu_niu'), true);
    assert.equal(chatState.clearStreaming('hu_niu'), false);
    assert.equal(chatState.messages('hu_niu')[0].streaming, false);

    const updated = chatState.applyLatest('hu_niu', [
      { id: 'srv:done', who: 'them', text: 'final reply', ts: t0 + 20_000, streaming: false },
    ], { hasMore: false, nextBeforeTs: null });
    assert.deepEqual(updated.map((row) => row.id), ['srv:done']);
  } finally {
    if (prevStorage === undefined) delete globalThis.localStorage;
    else globalThis.localStorage = prevStorage;
  }
}

checkMedia().then(checkUiState).then(() => {
  const note = buildPushPayload({
    title: '虎妞',
    body: '新回复',
    sessionKey: 'agent:hu_niu:telegram:hu:direct:2',
  });
  assert.equal(note.agentId, 'hu_niu');
  assert.equal(note.tag, 'agent:hu_niu:telegram:hu:direct:2');
  assert.equal(buildPushPayload({ title: 'QiziShell', body: 'hi', agentId: 'mo_bao', tag: 'custom' }).agentId, 'mo_bao');
  console.log('phone server smoke ok');
}).catch((err) => {
  console.error(err);
  process.exit(1);
});
