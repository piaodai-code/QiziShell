const crypto = require('crypto');
const { createMeetingTranscript } = require('./meeting-transcript');
const { normalizeRoundCount } = require('./meeting-common');
const {
  buildMeetingSessionKey,
  buildModeratorOpeningPrompt,
  buildModeratorSummaryPrompt,
  buildParticipantFirstPrompt,
  buildParticipantFollowPrompt,
  buildParticipantRepickPrompt,
  parseRepeatAgentIds,
  stripMeetingAdjournedLine,
  hasMeetingAdjournedMarker,
  capMeetingSpeech,
  MEETING_MODERATOR_HARD_CHARS,
  MEETING_PARTICIPANT_HARD_CHARS,
} = require('./meeting-protocol');

const TRANSCRIPT_EMIT_MS = 120;
const TURN_TIMEOUT_MS = 180_000;
const READ_REPORT_TIMEOUT_MS = 8 * 60 * 1000;

function chatTurnText(result) {
  if (typeof result === 'string') return result.trim();
  if (result && typeof result.text === 'string') return result.text.trim();
  return String(result?.text ?? '').trim();
}

function slimAgentCatalog(catalog) {
  if (!Array.isArray(catalog)) return [];
  return catalog.map((agent) => {
    if (!agent?.id) return null;
    return {
      id: agent.id,
      label: agent.label || agent.name || agent.id,
      emoji: agent.emoji || agent.avatarEmoji || '',
    };
  }).filter(Boolean);
}

function planMeeting(config) {
  const rounds = normalizeRoundCount(config?.roundCount);
  const participants = buildRoster(config || {});
  const steps = [{ type: 'opening' }];
  for (let round = 1; round <= rounds; round += 1) {
    for (const participant of participants) {
      steps.push({
        type: 'participant',
        round,
        agentId: participant.agentId,
        label: participant.label,
      });
    }
    steps.push({
      type: round < rounds ? 'round_summary' : 'final_summary',
      round,
    });
  }
  return steps;
}

function messageVisibleTo(message, audience) {
  if (!message?.text?.trim() || message.streaming) return false;
  if (message.kind === 'briefing' || message.speakerLabel === '任务书') return false;
  if (audience === 'moderator') {
    return message.kind === 'participant'
      || message.kind === 'repick'
      || message.kind === 'owner'
      || message.kind === 'system'
      || message.moderatorOnly === true;
  }
  if (audience && audience.agentId) {
    if (message.moderatorOnly || message.kind === 'owner') return false;
    return message.kind === 'round_summary' || message.kind === 'final_summary';
  }
  return false;
}

function buildDelta(transcript, sessionKey, audience, lastSentIndexBySession) {
  const messages = typeof transcript.getMessages === 'function'
    ? transcript.getMessages()
    : transcript;
  const sent = lastSentIndexBySession.get(sessionKey);
  const from = (typeof sent === 'number' ? sent : -1) + 1;
  const blocks = [];
  for (let index = from; index < messages.length; index += 1) {
    const message = messages[index];
    if (!messageVisibleTo(message, audience)) continue;
    const label = message.speakerLabel || '发言';
    blocks.push(`【${label}】\n${message.text.trim()}`);
  }
  return {
    text: blocks.join('\n\n'),
    nextIndex: messages.length - 1,
  };
}

function meetingHasAdjournedSummary(messages, moderatorAgentId) {
  return (messages || []).some((msg) => {
    if (!msg || msg.speakerLabel === '任务书') return false;
    if (msg.kind === 'final_summary' && String(msg.text || '').trim()) return true;
    return msg.speakerAgentId === moderatorAgentId && hasMeetingAdjournedMarker(msg.text);
  });
}

/**
 * 顺序会议：系统按名单派发，主持只做开场和总结。每个 session 只收到增量。
 */
async function startMeetingGroupRelay(config, deps) {
  const {
    chatTurn,
    chatTurnStream,
    onEvent,
    saveRecord,
    isCancelled,
  } = deps;
  const streamTurn = chatTurnStream || chatTurn;
  const plainTurn = chatTurn || chatTurnStream;

  validateRelayConfig(config);
  if (!config.meetingRequirements) {
    throw new Error('未读取到会议要求，请先保存会议');
  }
  onEvent?.({ type: 'preparing', payload: {} });

  const roundCount = normalizeRoundCount(config.roundCount);
  const priorTopicSummaries = (Array.isArray(config.priorTopicSummaries) ? config.priorTopicSummaries : [])
    .filter((entry) => entry && String(entry.finalSummary || '').trim());
  const noRepeatActive = Boolean(config.noRepeatPastTopics) && priorTopicSummaries.length > 0;
  const readingReport = String(config.readingReport || '').trim();
  const mustReadReport = Boolean(readingReport);

  const meetingId = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  const moderatorSessionKey = buildMeetingSessionKey(config.moderatorAgentId, meetingId);
  const roster = buildRoster(config);
  const transcript = createMeetingTranscript(config);
  const lastSentIndexBySession = new Map();
  const prompts = [];
  let moderatorCalls = 0;
  let participantCalls = 0;
  let cancelExit = false;
  let moderatorReply = '';

  let emitTimer = null;
  let emitPending = false;
  const emitTranscript = ({ force = false } = {}) => {
    const send = () => {
      if (emitTimer) {
        clearTimeout(emitTimer);
        emitTimer = null;
      }
      emitPending = false;
      onEvent?.({ type: 'transcript', payload: { messages: transcript.getMessages() } });
    };
    if (force) {
      send();
      return;
    }
    if (emitTimer) {
      emitPending = true;
      return;
    }
    send();
    emitTimer = setTimeout(() => {
      emitTimer = null;
      if (emitPending) send();
    }, TRANSCRIPT_EMIT_MS);
    emitTimer.unref?.();
  };

  function markSent(sessionKey) {
    lastSentIndexBySession.set(sessionKey, transcript.getMessages().length - 1);
  }

  function notePrompt(sessionKey, role, message, round) {
    prompts.push({
      sessionKey,
      role,
      round: round || 0,
      chars: String(message || '').length,
      text: String(message || ''),
    });
  }

  function isCancelError(err) {
    return Boolean(isCancelled?.()) || /会议已取消/.test(err?.message || '');
  }

  async function speakModerator(message, kind) {
    moderatorCalls += 1;
    notePrompt(moderatorSessionKey, kind, message, 0);
    const allowRead = kind === 'opening' && mustReadReport;
    const result = await streamTurn(moderatorSessionKey, message, {
      timeoutMs: TURN_TIMEOUT_MS,
      absoluteTimeoutMs: allowRead ? READ_REPORT_TIMEOUT_MS : TURN_TIMEOUT_MS,
      stopOnTools: !allowRead,
        onDelta: (text) => {
          const before = transcript.getMessagesMutable().length;
          const target = transcript.upsertModeratorStream(text, { streaming: true, kind });
          const index = transcript.getMessagesMutable().indexOf(target);
          if (transcript.getMessagesMutable().length !== before) emitTranscript({ force: true });
          onEvent?.({
            type: 'transcript_patch',
            payload: { index, text, streaming: true },
          });
        },
    });
    let text = chatTurnText(result);
    if (kind === 'final_summary') text = stripMeetingAdjournedLine(text);
    if (kind !== 'final_summary') text = capMeetingSpeech(text, MEETING_MODERATOR_HARD_CHARS);
    transcript.finalizeStreaming();
    if (!text) return '';
    const last = transcript.getMessagesMutable().slice(-1)[0];
    if (last && last.speakerLabel !== '任务书' && (last.streaming || last.speakerAgentId === config.moderatorAgentId) && last.kind === kind) {
      last.text = text;
      last.streaming = false;
      last.kind = kind;
    } else if (last?.streaming && last.speakerAgentId === config.moderatorAgentId) {
      last.text = text;
      last.streaming = false;
      last.kind = kind;
    } else {
      transcript.appendModerator(text, { kind });
    }
    emitTranscript({ force: true });
    if (kind === 'opening') {
      const messages = transcript.getMessages();
      const briefingIndex = messages.findIndex((item) => item.kind === 'briefing');
      lastSentIndexBySession.set(moderatorSessionKey, briefingIndex < 0 ? -1 : briefingIndex);
    } else {
      markSent(moderatorSessionKey);
    }
    return text;
  }

  async function speakParticipant(agentId, label, prompt, { round, first, kind }) {
    const sessionKey = buildMeetingSessionKey(agentId, meetingId);
    participantCalls += 1;
    notePrompt(sessionKey, kind, prompt, round);
    onEvent?.({ type: 'participant_turn_start', payload: { agentId, label, round, kind } });
    let reply = '';
    try {
      const result = await plainTurn(sessionKey, prompt, {
        timeoutMs: TURN_TIMEOUT_MS,
        absoluteTimeoutMs: first && mustReadReport ? READ_REPORT_TIMEOUT_MS : TURN_TIMEOUT_MS,
        stopOnTools: !(first && mustReadReport),
        onDelta: (text) => {
          const before = transcript.getMessagesMutable().length;
          const target = transcript.upsertParticipantStream(agentId, label, text, { streaming: true, kind });
          const index = transcript.getMessagesMutable().indexOf(target);
          if (transcript.getMessagesMutable().length !== before) emitTranscript({ force: true });
          onEvent?.({
            type: 'transcript_patch',
            payload: { index, text, streaming: true },
          });
        },
      });
      reply = capMeetingSpeech(chatTurnText(result), MEETING_PARTICIPANT_HARD_CHARS);
    } catch (err) {
      if (isCancelError(err)) throw err;
      onEvent?.({
        type: 'participant_turn_error',
        payload: { agentId, label, error: err?.message || String(err) },
      });
      reply = '';
    }
    const mutable = transcript.getMessagesMutable();
    const last = mutable[mutable.length - 1];
    const streamed = last?.who === 'them' && last.speakerAgentId === agentId && last.kind === kind;
    if (!reply) {
      if (streamed) mutable.pop();
      emitTranscript({ force: true });
      return '';
    }
    if (streamed) {
      last.text = reply;
      last.streaming = false;
    } else {
      transcript.appendParticipant({ agentId, label, text: reply, kind });
    }
    emitTranscript({ force: true });
    markSent(sessionKey);
    onEvent?.({ type: 'participant_turn_end', payload: { agentId, label, text: reply, round, kind } });
    return reply;
  }

  async function participantTurn(entry, round, { repick = false, summaryText = '' } = {}) {
    const sessionKey = buildMeetingSessionKey(entry.agentId, meetingId);
    const seenBefore = lastSentIndexBySession.has(sessionKey);
    let prompt;
    let kind = 'participant';
    if (repick) {
      kind = 'repick';
      const delta = buildDelta(transcript, sessionKey, { agentId: entry.agentId }, lastSentIndexBySession);
      prompt = buildParticipantRepickPrompt({ summaryText: summaryText || delta.text });
    } else if (!seenBefore) {
      prompt = buildParticipantFirstPrompt({
        topic: config.topic,
        draft: config.draft,
        agentId: entry.agentId,
        agentLabel: entry.label,
        roundCount,
        noRepeatPastTopics: noRepeatActive,
        priorTopicSummaries: noRepeatActive ? priorTopicSummaries : [],
        readingReport: mustReadReport ? readingReport : '',
      });
    } else {
      const delta = buildDelta(transcript, sessionKey, { agentId: entry.agentId }, lastSentIndexBySession);
      prompt = buildParticipantFollowPrompt({ round, summaryText: delta.text });
    }
    let reply = await speakParticipant(entry.agentId, entry.label, prompt, {
      round,
      first: !seenBefore && !repick,
      kind,
    });
    if (!reply && !isCancelled?.()) {
      reply = await speakParticipant(entry.agentId, entry.label, prompt, {
        round,
        first: !seenBefore && !repick,
        kind,
      });
    }
    if (!reply) {
      transcript.appendSystem(`${entry.label} 本轮未发言`);
      emitTranscript({ force: true });
      markSent(sessionKey);
      onEvent?.({ type: 'participant_turn_empty', payload: { agentId: entry.agentId, label: entry.label, round } });
    }
    return reply;
  }

  function markRepeatedSpeeches(agentIds) {
    const messages = transcript.getMessagesMutable();
    for (const agentId of agentIds) {
      for (let index = messages.length - 1; index >= 0; index -= 1) {
        const message = messages[index];
        if (message.speakerAgentId === agentId && (message.kind === 'participant' || message.kind === 'repick')) {
          message.excludeFromRound = true;
          break;
        }
      }
    }
  }

  const openingPrompt = buildModeratorOpeningPrompt({
    topic: config.topic,
    draft: config.draft,
    goal: config.goal,
    readingReport: mustReadReport ? readingReport : '',
    roundCount,
    moderator: {
      agentId: config.moderatorAgentId,
      label: config.moderatorLabel || config.moderatorAgentId,
    },
    participants: roster,
    noRepeatPastTopics: noRepeatActive,
    priorTopicSummaries,
    customRequirements: config.customRequirements || config.meetingRequirements?.customRequirements || '',
  });

  onEvent?.({
    type: 'briefing_ready',
    payload: { meetingId, sessionKey: moderatorSessionKey, briefingMessage: openingPrompt },
  });
  transcript.appendBriefing(openingPrompt);
  emitTranscript({ force: true });
  if (typeof deps.onRelayReady === 'function') {
    deps.onRelayReady({
      appendOwnerNote(text) {
        transcript.appendOwnerNote(text);
        emitTranscript({ force: true });
      },
    });
  }

  try {
    if (isCancelled?.()) throw new Error('会议已取消');
    onEvent?.({ type: 'briefing_sending', payload: { sessionKey: moderatorSessionKey } });
    moderatorReply = await speakModerator(openingPrompt, 'opening');
    if (!moderatorReply) throw new Error('主持没有在时限内开口');
    onEvent?.({ type: 'relay_started', payload: { sessionKey: moderatorSessionKey } });

    const steps = planMeeting(config);
    for (const step of steps) {
      if (isCancelled?.()) throw new Error('会议已取消');
      if (step.type === 'opening') continue;
      if (step.type === 'participant') {
        const entry = roster.find((item) => item.agentId === step.agentId);
        await participantTurn(entry, step.round);
        continue;
      }
      const delta = buildDelta(transcript, moderatorSessionKey, 'moderator', lastSentIndexBySession);
      const summaryPrompt = buildModeratorSummaryPrompt({
        final: step.type === 'final_summary',
        round: step.round,
        deltaText: delta.text,
        noRepeatPastTopics: noRepeatActive,
      });
      const summaryText = await speakModerator(summaryPrompt, step.type);
      if (step.type !== 'final_summary' || !noRepeatActive) {
        if (step.type === 'final_summary') break;
      }
      if (!noRepeatActive) continue;
      const repeated = parseRepeatAgentIds(summaryText, roster);
      if (!repeated.length) {
        if (step.type === 'final_summary') break;
        continue;
      }
      markRepeatedSpeeches(repeated);
      for (const agentId of repeated) {
        if (isCancelled?.()) throw new Error('会议已取消');
        const entry = roster.find((item) => item.agentId === agentId);
        await participantTurn(entry, step.round, { repick: true, summaryText });
      }
      if (step.type === 'final_summary') {
        const again = buildDelta(transcript, moderatorSessionKey, 'moderator', lastSentIndexBySession);
        const rewritten = buildModeratorSummaryPrompt({
          final: true,
          round: step.round,
          deltaText: again.text,
          noRepeatPastTopics: false,
        });
        await speakModerator(rewritten, 'final_summary');
        break;
      }
    }
    transcript.appendSystem('会议结束');
    emitTranscript({ force: true });
  } catch (err) {
    if (isCancelError(err)) cancelExit = true;
    else {
      emitTranscript({ force: true });
      throw err;
    }
  }
  if (isCancelled?.()) cancelExit = true;

  transcript.finalizeStreaming();
  emitTranscript({ force: true });
  const finalMessages = transcript.getMessages();
  const hasFinalSummary = meetingHasAdjournedSummary(finalMessages, config.moderatorAgentId);
  const recordState = cancelExit ? 'CANCELLED' : 'DONE';
  const record = {
    id: meetingId,
    mode: 'a2a_transcript_v1',
    state: recordState,
    endReason: cancelExit ? '会议已取消' : '',
    topic: config.topic,
    draft: config.draft,
    goal: config.goal || '',
    readingReport: config.readingReport || '',
    postMeetingExecAgentId: config.postMeetingExecAgentId || '',
    noRepeatPastTopics: Boolean(config.noRepeatPastTopics),
    roundCount,
    moderatorAgentId: config.moderatorAgentId,
    moderatorLabel: config.moderatorLabel || config.moderatorAgentId,
    participantAgentIds: [...config.participantAgentIds],
    agentCatalog: slimAgentCatalog(config.agentCatalog),
    sessionKey: moderatorSessionKey,
    moderatorReply,
    transcript: finalMessages,
    startedAt,
    finishedAt: new Date().toISOString(),
  };

  let recordPath = null;
  let recordError = '';
  try {
    recordPath = await Promise.resolve(saveRecord(record));
  } catch (err) {
    recordError = err.message || String(err);
    onEvent?.({ type: 'record_error', payload: { error: recordError } });
  }

  const payload = {
    meetingId,
    recordPath,
    recordError,
    sessionKey: moderatorSessionKey,
    messages: finalMessages,
    state: recordState,
    hasFinalSummary,
  };
  if (cancelExit) {
    onEvent?.({ type: 'cancelled', payload });
    return {
      ok: false,
      cancelled: true,
      record,
      recordPath,
      prompts,
      moderatorCalls,
      participantCalls,
      plan: planMeeting(config),
    };
  }
  onEvent?.({ type: 'done', payload });
  return {
    ok: true,
    record,
    recordPath,
    prompts,
    moderatorCalls,
    participantCalls,
    plan: planMeeting(config),
  };
}

function buildRoster(config) {
  const savedLabels = Array.isArray(config.participantLabels) ? config.participantLabels : [];
  return (config.participantAgentIds || []).map((agentId, index) => {
    const saved = String(savedLabels[index] || '').trim();
    const entry = (config.agentCatalog || []).find((agent) => agent.id === agentId);
    return {
      agentId,
      label: saved || entry?.label || entry?.name || agentId,
    };
  });
}

function validateRelayConfig(config) {
  if (!config?.topic?.trim()) throw new Error('请填写议题');
  if (!config?.draft?.trim()) throw new Error('请填写讨论底稿');
  if (!config?.moderatorAgentId) throw new Error('请选择主持 Agent');
  if (!Array.isArray(config.participantAgentIds) || config.participantAgentIds.length === 0) {
    throw new Error('请至少选择一名议事 Agent');
  }
  if (config.participantAgentIds.includes(config.moderatorAgentId)) {
    throw new Error('主持 Agent 不应出现在议事列表中');
  }
}

module.exports = {
  startMeetingGroupRelay,
  planMeeting,
  buildDelta,
  messageVisibleTo,
  meetingHasAdjournedSummary,
  slimAgentCatalog,
};
