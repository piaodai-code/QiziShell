const assert = require('node:assert');
const { normalizeOpsChannel, opsDelivery } = require('../ops-route');

const channel = normalizeOpsChannel({
  mode: 'channel',
  id: 'channel:telegram:main:704',
  channel: 'telegram',
  accountId: 'main',
  peerId: '704',
  originatingTo: 'telegram:704',
  sessionKey: 'agent:main:telegram:main:direct:704',
  dmScope: 'per-account-channel-peer',
});

assert.deepEqual(opsDelivery({ agentId: '', channel: null }), {
  agentId: 'main',
  mode: 'webchat',
  sessionKey: 'agent:main:main',
  deliver: false,
});

assert.deepEqual(opsDelivery({ agentId: 'mo_bao', channel }), {
  agentId: 'mo_bao',
  mode: 'webchat',
  sessionKey: 'agent:mo_bao:main',
  deliver: false,
});

const delivered = opsDelivery({ agentId: 'main', channel });
assert.equal(delivered.deliver, true);
assert.equal(delivered.sessionKey, 'agent:main:telegram:main:direct:704');
assert.equal(delivered.originatingChannel, 'telegram');
assert.equal(delivered.originatingTo, 'telegram:704');
assert.equal(delivered.originatingAccountId, 'main');

assert.equal(normalizeOpsChannel({ mode: 'mac' }), null);
assert.equal(normalizeOpsChannel({ mode: 'channel', channel: 'telegram' }), null);

console.log('ops route smoke ok');
