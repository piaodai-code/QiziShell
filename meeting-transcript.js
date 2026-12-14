const { formatClock } = require('./message-time');

/**
 * Shell 侧会议 transcript（UI 唯一数据源，与 Gateway main 私聊无关）
 */
function nowTimeLabel() {
  return formatClock(Date.now());
}

function createMeetingTranscript(config) {
  const moderatorId = config.moderatorAgentId;
  const moderatorLabel = config.moderatorLabel || moderatorId;
  /** @type {Array<object>} */
  const messages = [];
  let streamRunId = 0;

  function getMessages() {
    return messages.map((m) => ({ ...m, streaming: false }));
  }

  function getMessagesMutable() {
    return messages;
  }

  function finalizeStreaming() {
    for (const m of messages) {
      if (m.streaming) m.streaming = false;
    }
  }

  function appendBriefing(text) {
    if (!String(text || '').trim()) return;
    messages.push({
      who: 'me',
      text: String(text).trim(),
      time: nowTimeLabel(),
      streaming: false,
      speakerLabel: '任务书',
      meeting: true,
      kind: 'briefing',
    });
  }

  function upsertModeratorStream(text, { streaming = true, kind = 'opening' } = {}) {
    const trimmed = String(text || '');
    let target = [...messages].reverse().find(
      (m) => m.streaming && m.who === 'me' && m.speakerAgentId === moderatorId,
    );
    if (!target) {
      streamRunId += 1;
      target = {
        who: 'me',
        text: trimmed,
        time: nowTimeLabel(),
        streaming,
        runId: streamRunId,
        speakerAgentId: moderatorId,
        speakerLabel: moderatorLabel,
        meeting: true,
        kind,
      };
      messages.push(target);
    } else {
      target.text = trimmed;
      target.streaming = streaming;
      if (kind) target.kind = kind;
    }
    return target;
  }

  function appendModerator(text, { kind = 'opening' } = {}) {
    finalizeStreaming();
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    messages.push({
      who: 'me',
      text: trimmed,
      time: nowTimeLabel(),
      streaming: false,
      speakerAgentId: moderatorId,
      speakerLabel: moderatorLabel,
      meeting: true,
      kind,
    });
  }

  function upsertParticipantStream(agentId, label, text, { streaming = true, kind = 'participant' } = {}) {
    const trimmed = String(text || '');
    let target = [...messages].reverse().find(
      (message) => message.streaming && message.who === 'them' && message.speakerAgentId === agentId,
    );
    if (!target) {
      const catalogEntry = (config.agentCatalog || []).find((agent) => agent.id === agentId);
      target = {
        who: 'them',
        text: trimmed,
        time: nowTimeLabel(),
        streaming,
        speakerAgentId: agentId,
        speakerLabel: catalogEntry?.label || catalogEntry?.name || label || agentId,
        meeting: true,
        kind,
      };
      messages.push(target);
    } else {
      target.text = trimmed;
      target.streaming = streaming;
      if (kind) target.kind = kind;
    }
    return target;
  }

  function appendParticipant({ agentId, label, text, kind = 'participant', excludeFromRound = false }) {
    finalizeStreaming();
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    const catalogEntry = (config.agentCatalog || []).find((a) => a.id === agentId);
    const resolvedLabel = catalogEntry?.label || catalogEntry?.name || label || agentId;
    messages.push({
      who: 'them',
      text: trimmed,
      time: nowTimeLabel(),
      streaming: false,
      speakerAgentId: agentId,
      speakerLabel: resolvedLabel,
      meeting: true,
      kind,
      excludeFromRound: Boolean(excludeFromRound),
    });
  }

  function appendSystem(text) {
    finalizeStreaming();
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    messages.push({
      who: 'me',
      text: trimmed,
      time: nowTimeLabel(),
      streaming: false,
      speakerLabel: '系统',
      meeting: true,
      kind: 'system',
    });
  }

  function appendOwnerNote(text) {
    finalizeStreaming();
    const trimmed = String(text || '').trim();
    if (!trimmed) return;
    messages.push({
      who: 'me',
      text: trimmed,
      time: nowTimeLabel(),
      streaming: false,
      speakerLabel: '老大',
      meeting: true,
      moderatorOnly: true,
      kind: 'owner',
    });
  }

  function formatForPrompt(options = {}) {
    const maxMessageChars = Number(options.maxMessageChars) || 0;
    const maxTotalChars = Number(options.maxTotalChars) || 0;
    const audience = options.audience || 'moderator';
    const source = messages.filter((m) => {
      if (!m.text?.trim() || m.streaming) return false;
      if (m.speakerLabel === '任务书' && options.includeBriefing !== true) return false;
      if (audience === 'participant' && m.moderatorOnly) return false;
      return true;
    });
    const list = maxTotalChars > 0 && source.length > 48 ? source.slice(-48) : source;
    const blocks = [];
    let total = 0;
    for (const m of list) {
      let body = m.text.trim();
      if (maxMessageChars > 0 && body.length > maxMessageChars) {
        body = `${body.slice(0, maxMessageChars)}…（已截断）`;
      }
      const label = m.speakerLabel || (m.who === 'me' ? '主持' : 'Agent');
      const block = `【${label}】\n${body}`;
      if (maxTotalChars > 0 && total + block.length > maxTotalChars) break;
      blocks.push(block);
      total += block.length;
    }
    return blocks.join('\n\n');
  }

  return {
    getMessages,
    getMessagesMutable,
    finalizeStreaming,
    appendBriefing,
    upsertModeratorStream,
    appendModerator,
    appendParticipant,
    upsertParticipantStream,
    appendOwnerNote,
    appendSystem,
    formatForPrompt,
  };
}

module.exports = {
  createMeetingTranscript,
};
