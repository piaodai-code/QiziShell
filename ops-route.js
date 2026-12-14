/** Where Keep-alive and Automation alerts are delivered. */

function normalizeOpsAgentId(value) {
  const id = String(value || '').trim();
  return id || 'main';
}

function normalizeOpsChannel(value) {
  if (!value || value.mode !== 'channel') return null;
  const channel = String(value.channel || '').trim().toLowerCase();
  const accountId = String(value.accountId || '').trim();
  const peerId = String(value.peerId || '').trim().toLowerCase();
  const originatingTo = String(value.originatingTo || '').trim();
  const sessionKey = String(value.sessionKey || '').trim();
  const id = String(value.id || '').trim();
  if (!channel || !accountId || !peerId || !originatingTo || !sessionKey) return null;
  return {
    mode: 'channel',
    id: id || `channel:${channel}:${accountId}:${peerId}`,
    channel,
    accountId,
    peerId,
    originatingTo,
    sessionKey,
    dmScope: String(value.dmScope || '').trim() || 'per-channel-peer',
  };
}

function opsDelivery({ agentId, channel, mainKey = 'main' } = {}) {
  const id = normalizeOpsAgentId(agentId);
  const key = String(mainKey || '').trim() || 'main';
  const saved = normalizeOpsChannel(channel);
  const webchat = {
    agentId: id,
    mode: 'webchat',
    sessionKey: `agent:${id}:${key}`,
    deliver: false,
  };
  if (!saved || !saved.sessionKey.startsWith(`agent:${id}:`)) return webchat;
  return {
    agentId: id,
    mode: 'channel',
    channelId: saved.id,
    sessionKey: saved.sessionKey,
    deliver: true,
    originatingChannel: saved.channel,
    originatingTo: saved.originatingTo,
    originatingAccountId: saved.accountId,
  };
}

module.exports = {
  normalizeOpsAgentId,
  normalizeOpsChannel,
  opsDelivery,
};
