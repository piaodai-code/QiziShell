const crypto = require('crypto');
const { createMeetingTranscript } = require('./meeting-transcript');
const {
  buildMeetingSessionKey,
  buildModeratorBriefingMessage,
  buildModeratorSpeakNowMessage,
  parseMeetingMentions,
  pickRelayMention,
  isRepickMention,
  hasCountableParticipantSpeech,
  hasUsedRepick,
  excludeLatestParticipantSpeech,
  markModeratorMessageMentionsProcessed,
  buildParticipantGroupPrompt,
  buildModeratorContinuePrompt,
  buildModeratorIdlePrompt,
  buildModeratorIdleWatchdogPrompt,
  buildModeratorForceFinalSummaryPrompt,
  hasMeetingAdjournedMarker,
  isMeetingCompleteText,
  isMeetingClosingMessage,
  isModeratorClosingMessage,
  isModeratorPostCloseStub,
  hasClosingModeratorMessage,
  findFirstClosingModeratorIndex,
  capMeetingSpeech,
  capModeratorSpeech,
  resolveModeratorSpeechMode,
  resolveRoundDispatchState,
  computeMaxRelayTurns,
  normalizeRoundCount,
  resolveRosterLabel,
  MEETING_MODERATOR_HARD_CHARS,
  MEETING_PARTICIPANT_HARD_CHARS,
  MEETING_MODERATOR_FINAL_SOFT_CHARS,
  MEETING_TRANSCRIPT_MSG_CHARS,
  MEETING_TRANSCRIPT_TOTAL_CHARS,
} = require('./meeting-protocol');

const RELAY_POLL_MS = 1500;
const TRANSCRIPT_EMIT_MS = 120;
const NUDGE_BACKOFF_MS = [5000, 15000];
const PARTICIPANT_TURN_TIMEOUT_MS = 180_000;
const MODERATOR_NUDGE_TIMEOUT_MS = 180_000;
const STALE_PARTICIPANT_LOOPS_MAX = 4;
const MEETING_IDLE_WATCHDOG_MS = 120_000;
const MEETING_IDLE_WATCHDOG_SUMMARY_MS = 180_000;
const MEETING_IDLE_MAX_STRIKES = 3;
const MEETING_IDLE_END_REASON = '长时间无议事 Agent 反馈，已强制提前总结并结束会议';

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

function meetingNudgeStageKey(messages, roster, moderatorAgentId, roundCount) {
  const speechMode = resolveModeratorSpeechMode(messages, roster, moderatorAgentId, roundCount);
  const state = resolveRoundDispatchState(messages, roster, roundCount);
  const target = state.remaining?.[0]?.agentId || speechMode.kind;
  return `${speechMode.kind}:${target}`;
}

function decideModeratorNudge(state, stageKey, now) {
  const current = state || { stageKey: '', count: 0, failCount: 0, retryAt: 0 };
  let count = current.count || 0;
  let failCount = current.failCount || 0;
  let retryAt = current.retryAt || 0;
  if (stageKey !== current.stageKey) {
    count = 0;
    failCount = 0;
    retryAt = 0;
  }
  if (retryAt && now < retryAt) {
    return { action: 'wait', count, failCount, retryAt, stageKey };
  }
  if (count >= 2) {
    return { action: 'force_final', count, failCount, retryAt: 0, stageKey };
  }
  return { action: 'nudge', count: count + 1, failCount, retryAt: 0, stageKey };
}

function noteNudgeFailure(state, now) {
  const failCount = (state?.failCount || 0) + 1;
  const delay = NUDGE_BACKOFF_MS[Math.min(failCount, NUDGE_BACKOFF_MS.length) - 1];
  return {
    stageKey: state?.stageKey || '',
    count: state?.count || 0,
    failCount,
    retryAt: now + delay,
  };
}

function meetingHasAdjournedSummary(messages, moderatorAgentId) {
  return (messages || []).some((msg) => (
    msg
    && msg.speakerLabel !== '任务书'
    && msg.speakerAgentId === moderatorAgentId
    && hasMeetingAdjournedMarker(msg.text)
  ));
}

function chatTurnText(result) {
  if (typeof result === 'string') return result.trim();
  if (result && typeof result.text === 'string') return result.text.trim();
  return String(result?.text ?? '').trim();
}

/**
 * A2A 会议 relay + Shell transcript
 * - 后台：agent:{id}:a2a:qizi-{meetingId}（绝不写 main）
 * - 前台：transcript 事件驱动群聊气泡
 */
async function startMeetingGroupRelay(config, deps) {
  const {
    chatTurn,
    chatTurnStream,
    onEvent,
    saveRecord,
    isCancelled,
    sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
    now = Date.now,
  } = deps;

  validateRelayConfig(config);
  if (!config.meetingRequirements) {
    throw new Error('未读取到会议要求，请先保存会议');
  }
  onEvent?.({ type: 'preparing', payload: {} });

  const roundCount = normalizeRoundCount(config.roundCount);
  const priorTopicSummaries = (Array.isArray(config.priorTopicSummaries) ? config.priorTopicSummaries : [])
    .filter((entry) => entry && String(entry.finalSummary || '').trim());
  const noRepeatActive = Boolean(config.noRepeatPastTopics) && priorTopicSummaries.length > 0;
  const relayOptions = { noRepeatPastTopics: noRepeatActive };
  const maxRelayTurns = computeMaxRelayTurns(config);
  const promptTranscriptOpts = {
    maxMessageChars: MEETING_TRANSCRIPT_MSG_CHARS,
    maxTotalChars: MEETING_TRANSCRIPT_TOTAL_CHARS,
  };
  const participantPromptOpts = {
    ...promptTranscriptOpts,
    audience: 'participant',
  };

  const meetingId = crypto.randomUUID();
  const startedAt = new Date().toISOString();
  const moderatorSessionKey = buildMeetingSessionKey(config.moderatorAgentId, meetingId);
  const roster = buildRoster(config);
  const transcript = createMeetingTranscript(config);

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

  const briefingMessage = buildModeratorBriefingMessage({
    topic: config.topic,
    draft: config.draft,
    savedDraft: config.savedDraft,
    goal: config.goal,
    readingReport: config.readingReport,
    roundCount,
    moderator: {
      agentId: config.moderatorAgentId,
      label: config.moderatorLabel || config.moderatorAgentId,
    },
    participants: roster,
    noRepeatPastTopics: Boolean(config.noRepeatPastTopics),
    priorTopicSummaries,
    requirements: config.meetingRequirements,
  });

  onEvent?.({
    type: 'briefing_ready',
    payload: { meetingId, sessionKey: moderatorSessionKey, briefingMessage },
  });

  if (isCancelled?.()) throw new Error('会议已取消');

  transcript.appendBriefing(briefingMessage);
  emitTranscript();

  if (typeof deps.onRelayReady === 'function') {
    deps.onRelayReady({
      appendOwnerNote(text) {
        transcript.appendOwnerNote(text);
        emitTranscript();
      },
    });
  }

  onEvent?.({ type: 'briefing_sending', payload: { sessionKey: moderatorSessionKey } });

  const mustReadReport = Boolean(String(config.meetingRequirements?.['阅读报告'] || '').trim());

  let relayTurns = 0;
  function consumeRelayTurn() {
    relayTurns += 1;
    if (relayTurns > maxRelayTurns) {
      throw new Error(`会议 relay 超过安全上限（${maxRelayTurns}），已停止`);
    }
  }

  async function streamModerator(message, turnOpts = {}) {
    consumeRelayTurn();
    if (typeof chatTurnStream === 'function') {
      return chatTurnStream(moderatorSessionKey, message, {
        ...turnOpts,
        onDelta: (text) => {
          transcript.upsertModeratorStream(text, { streaming: true });
          emitTranscript();
        },
      });
    }
    const result = await chatTurn(moderatorSessionKey, message, turnOpts);
    const text = result?.text || '';
    if (text) {
      transcript.appendModerator(text);
      emitTranscript({ force: true });
    }
    return result;
  }

  async function streamModeratorOrEmpty(message, turnOpts) {
    try {
      return await streamModerator(message, turnOpts);
    } catch (err) {
      if (isCancelled?.()) throw err;
      const messageText = err?.message || String(err);
      if (/超时|中止|aborted/i.test(messageText)) return { text: '', timedOut: true };
      throw err;
    }
  }

  let cancelExit = false;
  let moderatorReply = '';
  let endedEarly = false;
  let endReason = '';
  try {
  let streamResult = await streamModeratorOrEmpty(briefingMessage, {
    timeoutMs: 180_000,
    absoluteTimeoutMs: mustReadReport ? 8 * 60 * 1000 : 180_000,
    stopOnTools: !mustReadReport,
  });
  moderatorReply = chatTurnText(streamResult);
  if (!moderatorReply) {
    onEvent?.({ type: 'briefing_redirect', payload: {} });
    transcript.finalizeStreaming();
    streamResult = await streamModeratorOrEmpty(buildModeratorSpeakNowMessage(roster), {
      timeoutMs: 180_000,
      absoluteTimeoutMs: 180_000,
      stopOnTools: true,
    });
    moderatorReply = chatTurnText(streamResult);
  }
  if (!moderatorReply) {
    throw new Error(streamResult?.stoppedForTools
      ? '主持没有开口，仍在调用工具。请换一个只负责主持、不跑命令的 Agent。'
      : '主持没有在时限内开口');
  }

  transcript.finalizeStreaming();
  if (moderatorReply) {
    moderatorReply = capMeetingSpeech(moderatorReply, MEETING_MODERATOR_HARD_CHARS);
    const last = transcript.getMessagesMutable().slice(-1)[0];
    if (last && last.speakerLabel !== '任务书' && (last.streaming || last.speakerAgentId === config.moderatorAgentId)) {
      last.text = moderatorReply;
      last.streaming = false;
    } else {
      transcript.appendModerator(moderatorReply);
    }
  }
  emitTranscript();

  if (isCancelled?.()) throw new Error('会议已取消');

  onEvent?.({ type: 'relay_started', payload: { sessionKey: moderatorSessionKey } });

  const processedMentionKeys = new Set();
  let nudgedAfterParticipant = false;
  let nudgeState = { stageKey: '', count: 0, failCount: 0, retryAt: 0 };
  let staleParticipantLoops = 0;
  let lastParticipantActivityAt = Date.now();
  let idleWatchdogStrikes = 0;
  let lastWatchdogAt = 0;
  let inFlightTurn = false;

  function touchParticipantActivity() {
    lastParticipantActivityAt = Date.now();
    idleWatchdogStrikes = 0;
    lastWatchdogAt = 0;
  }

  function getIdleWatchdogThresholdMs(visible) {
    const speechMode = resolveModeratorSpeechMode(
      visible,
      roster,
      config.moderatorAgentId,
      roundCount,
    );
    if (speechMode.kind === 'round_summary' || speechMode.kind === 'final_summary') {
      return MEETING_IDLE_WATCHDOG_SUMMARY_MS;
    }
    return MEETING_IDLE_WATCHDOG_MS;
  }

  function isIdleWatchdogPaused() {
    if (inFlightTurn) return true;
    return transcript.getMessages().some((m) => m.streaming);
  }

  async function maybeHandleIdleWatchdog(visible) {
    if (isIdleWatchdogPaused()) return 'continue';

    const messages = visible || transcript.getMessages();
    if (hasClosingModeratorMessage(
      messages,
      config.moderatorAgentId,
      roster,
      processedMentionKeys,
      roundCount,
    )) {
      return 'break';
    }

    if (findNextMention(
      messages,
      roster,
      processedMentionKeys,
      config.moderatorAgentId,
      roundCount,
      relayOptions,
    )) {
      return 'continue';
    }

    const threshold = getIdleWatchdogThresholdMs(messages);
    const now = Date.now();
    const sinceParticipant = now - lastParticipantActivityAt;
    if (sinceParticipant < threshold) return 'continue';
    if (lastWatchdogAt && (now - lastWatchdogAt) < threshold) return 'continue';

    idleWatchdogStrikes += 1;
    const strike = idleWatchdogStrikes;
    lastWatchdogAt = now;

    if (strike > MEETING_IDLE_MAX_STRIKES) {
      onEvent?.({
        type: 'idle_watchdog_force_end',
        payload: {
          strike,
          maxStrikes: MEETING_IDLE_MAX_STRIKES,
          idleMs: sinceParticipant,
          endReason: MEETING_IDLE_END_REASON,
        },
      });
      await runModeratorNudge({
        reason: 'idle_force_final',
        buildPrompt: buildModeratorForceFinalSummaryPrompt,
        visible: messages,
        speechMode: {
          kind: 'final_summary',
          softChars: MEETING_MODERATOR_FINAL_SOFT_CHARS,
          hardChars: 0,
        },
        lastSpeakerLabel: '',
        extraPromptArgs: {
          idleMs: sinceParticipant,
          endReason: MEETING_IDLE_END_REASON,
        },
      });
      endedEarly = true;
      endReason = MEETING_IDLE_END_REASON;
      return 'break';
    }

    onEvent?.({
      type: 'idle_watchdog',
      payload: {
        strike,
        maxStrikes: MEETING_IDLE_MAX_STRIKES,
        idleMs: sinceParticipant,
      },
    });

    const speechMode = resolveModeratorSpeechMode(
      messages,
      roster,
      config.moderatorAgentId,
      roundCount,
    );
    await runModeratorNudge({
      reason: 'idle_watchdog',
      buildPrompt: buildModeratorIdleWatchdogPrompt,
      visible: messages,
      speechMode,
      lastSpeakerLabel: '',
      extraPromptArgs: {
        strike,
        maxStrikes: MEETING_IDLE_MAX_STRIKES,
        idleMs: sinceParticipant,
      },
    });
    return 'continue';
  }

  async function endLoopIteration({ skipWatchdog = false } = {}) {
    if (!skipWatchdog) {
      const wd = await maybeHandleIdleWatchdog(transcript.getMessages());
      if (wd === 'break') return 'break';
    }
    await sleep(RELAY_POLL_MS);
    return 'continue';
  }

  async function runModeratorNudge({
    reason,
    buildPrompt,
    visible,
    speechMode,
    lastSpeakerLabel,
    extraPromptArgs = {},
  }) {
    const lastModMsg = [...(visible || [])].reverse().find(
      (m) => m.who === 'me' && m.speakerAgentId === config.moderatorAgentId && m.speakerLabel !== '任务书' && !m.streaming,
    );
    if (lastModMsg?.text && hasMeetingAdjournedMarker(lastModMsg.text)) {
      return false;
    }
    onEvent?.({ type: 'moderator_nudge', payload: { reason } });
    inFlightTurn = true;
    consumeRelayTurn();
    try {
      const nudgeReply = chatTurnText(await chatTurnStream(
        moderatorSessionKey,
        buildPrompt({
          transcript: transcript.formatForPrompt(promptTranscriptOpts),
          lastSpeakerLabel,
          roster,
          spokenAgentIds: collectSpokenAgentIds(visible),
          messages: visible,
          roundCount,
          moderatorAgentId: config.moderatorAgentId,
          speechKind: speechMode.kind,
          softChars: speechMode.softChars,
          hardChars: speechMode.hardChars,
          noRepeatPastTopics: noRepeatActive,
          requirements: config.meetingRequirements,
          ...extraPromptArgs,
        }),
        {
          timeoutMs: MODERATOR_NUDGE_TIMEOUT_MS,
          onDelta: (text) => {
            transcript.upsertModeratorStream(text, { streaming: true });
            emitTranscript();
          },
        },
      ));
      transcript.finalizeStreaming();
      if (!nudgeReply) {
        onEvent?.({
          type: 'moderator_nudge_empty',
          payload: { reason },
        });
        return false;
      }
      const trimmedNudge = capModeratorSpeech(
        nudgeReply,
        visible,
        roster,
        config.moderatorAgentId,
        roundCount,
        speechMode?.kind,
      );
      if (!trimmedNudge) {
        onEvent?.({
          type: 'moderator_nudge_empty',
          payload: { reason },
        });
        return false;
      }
      const mutable = transcript.getMessagesMutable();
      const tail = mutable[mutable.length - 1];
      if (tail?.speakerAgentId === config.moderatorAgentId) {
        if (hasMeetingAdjournedMarker(tail.text)) {
          return true;
        }
        tail.text = trimmedNudge;
        tail.streaming = false;
      } else {
        transcript.appendModerator(trimmedNudge);
      }
      emitTranscript();
      return true;
    } catch (err) {
      transcript.finalizeStreaming();
      emitTranscript({ force: true });
      if (isCancelled?.() || /会议已取消/.test(err?.message || '')) throw err;
      onEvent?.({
        type: 'moderator_nudge_error',
        payload: { reason, error: err?.message || String(err) },
      });
      return false;
    } finally {
      inFlightTurn = false;
    }
  }

  while (!isCancelled?.()) {
    const messages = transcript.getMessagesMutable();

    if (hasClosingModeratorMessage(
      messages,
      config.moderatorAgentId,
      roster,
      processedMentionKeys,
      roundCount,
    )) {
      break;
    }

    const pending = findNextMention(
      messages,
      roster,
      processedMentionKeys,
      config.moderatorAgentId,
      roundCount,
      relayOptions,
    );

    if (pending) {
      nudgedAfterParticipant = false;
      const msgText = messages[pending.messageIndex]?.text || '';
      if (pending.repick) {
        excludeLatestParticipantSpeech(messages, pending.agentId);
      }

      onEvent?.({
        type: 'participant_turn_start',
        payload: {
          agentId: pending.agentId,
          label: resolveRosterLabel(roster, pending.agentId),
        },
      });

      const participantSessionKey = buildMeetingSessionKey(pending.agentId, meetingId);
      const prompt = buildParticipantGroupPrompt({
        topic: config.topic,
        draft: config.draft,
        savedDraft: config.savedDraft,
        agentId: pending.agentId,
        agentLabel: pending.label,
        instruction: pending.instruction,
        transcript: transcript.formatForPrompt(participantPromptOpts),
        groupSessionKey: participantSessionKey,
        noRepeatPastTopics: Boolean(config.noRepeatPastTopics),
        priorTopicSummaries: noRepeatActive ? priorTopicSummaries : [],
        requirements: config.meetingRequirements,
        readingReport: config.readingReport,
      });

      let replyText = '';
      inFlightTurn = true;
      try {
        consumeRelayTurn();
        const result = await chatTurn(participantSessionKey, prompt, {
          timeoutMs: PARTICIPANT_TURN_TIMEOUT_MS,
          absoluteTimeoutMs: mustReadReport ? 8 * 60 * 1000 : PARTICIPANT_TURN_TIMEOUT_MS,
        });
        replyText = String(result?.text || '').trim();
        replyText = capMeetingSpeech(replyText, MEETING_PARTICIPANT_HARD_CHARS);
      } catch (err) {
        if (isCancelled?.() || /会议已取消/.test(err?.message || '')) throw err;
        onEvent?.({
          type: 'participant_turn_error',
          payload: {
            agentId: pending.agentId,
            label: pending.label,
            error: err?.message || String(err),
          },
        });
      } finally {
        inFlightTurn = false;
      }

      markModeratorMessageMentionsProcessed(
        pending.messageIndex,
        msgText,
        roster,
        config.moderatorAgentId,
        processedMentionKeys,
      );

      if (!replyText) {
        onEvent?.({
          type: 'participant_turn_empty',
          payload: { agentId: pending.agentId, label: pending.label },
        });
        if (await endLoopIteration() === 'break') break;
        continue;
      }

      transcript.appendParticipant({
        agentId: pending.agentId,
        label: resolveRosterLabel(roster, pending.agentId),
        text: replyText,
      });
      emitTranscript();
      touchParticipantActivity();

      onEvent?.({
        type: 'participant_turn_end',
        payload: { agentId: pending.agentId, label: pending.label, text: replyText },
      });

      if (await endLoopIteration({ skipWatchdog: true }) === 'break') break;
      continue;
    }

    if (messages.some((m) => m.streaming)) {
      if (await endLoopIteration({ skipWatchdog: true }) === 'break') break;
      continue;
    }

    const visible = transcript.getMessages();
    const last = visible[visible.length - 1];

    const lastIsParticipant = last
      && last.who === 'them'
      && last.speakerAgentId
      && last.speakerAgentId !== config.moderatorAgentId;

    const lastIsModerator = last
      && last.who === 'me'
      && last.speakerAgentId === config.moderatorAgentId
      && last.speakerLabel !== '任务书';

    if (lastIsParticipant) {
      const closingIdx = findFirstClosingModeratorIndex(
        visible,
        config.moderatorAgentId,
        roster,
        roundCount,
      );
      if (closingIdx >= 0 && visible.length - 1 > closingIdx) {
        break;
      }
      const speechMode = resolveModeratorSpeechMode(
        visible,
        roster,
        config.moderatorAgentId,
        roundCount,
      );
      if (speechMode.kind === 'final_summary') {
        if (nudgedAfterParticipant) {
          break;
        }
        const ok = await runModeratorNudge({
          reason: 'final_phase_after_participant',
          buildPrompt: buildModeratorIdlePrompt,
          visible,
          speechMode,
          lastSpeakerLabel: resolveRosterLabel(roster, last.speakerAgentId),
        });
        nudgedAfterParticipant = ok;
        if (await endLoopIteration({ skipWatchdog: true }) === 'break') break;
        continue;
      }
      if (!nudgedAfterParticipant) {
        const ok = await runModeratorNudge({
          reason: 'after_participant',
          buildPrompt: buildModeratorContinuePrompt,
          visible,
          speechMode,
          lastSpeakerLabel: resolveRosterLabel(roster, last.speakerAgentId),
        });
        nudgedAfterParticipant = ok;
        if (!ok) nudgeState = noteNudgeFailure(nudgeState, now());
        staleParticipantLoops = ok ? 0 : staleParticipantLoops + 1;
        if (!ok && staleParticipantLoops >= STALE_PARTICIPANT_LOOPS_MAX) {
          nudgedAfterParticipant = false;
          staleParticipantLoops = 0;
        }
        if (await endLoopIteration({ skipWatchdog: true }) === 'break') break;
        continue;
      }
      staleParticipantLoops += 1;
      if (staleParticipantLoops >= STALE_PARTICIPANT_LOOPS_MAX) {
        nudgedAfterParticipant = false;
        staleParticipantLoops = 0;
      }
      if (await endLoopIteration() === 'break') break;
      continue;
    }

    staleParticipantLoops = 0;

    if (lastIsModerator) {
      if (hasClosingModeratorMessage(
        visible,
        config.moderatorAgentId,
        roster,
        processedMentionKeys,
        roundCount,
      )) {
        break;
      }
      if (isModeratorPostCloseStub(last.text)) {
        break;
      }
      const stageKey = meetingNudgeStageKey(
        visible,
        roster,
        config.moderatorAgentId,
        roundCount,
      );
      const decision = decideModeratorNudge(nudgeState, stageKey, now());
      nudgeState = {
        stageKey: decision.stageKey,
        count: decision.count,
        failCount: decision.failCount,
        retryAt: decision.retryAt,
      };
      if (decision.action === 'wait') {
        if (await endLoopIteration() === 'break') break;
        continue;
      }
      nudgedAfterParticipant = false;
      if (decision.action === 'force_final') {
        await runModeratorNudge({
          reason: 'nudge_cap',
          buildPrompt: buildModeratorForceFinalSummaryPrompt,
          visible,
          speechMode: {
            kind: 'final_summary',
            softChars: MEETING_MODERATOR_FINAL_SOFT_CHARS,
            hardChars: 0,
          },
          lastSpeakerLabel: '',
        });
        endedEarly = true;
        endReason = '主持连续未派发，已强制总结并结束';
        break;
      }
      const speechMode = resolveModeratorSpeechMode(
        visible,
        roster,
        config.moderatorAgentId,
        roundCount,
      );
      const ok = await runModeratorNudge({
        reason: 'idle',
        buildPrompt: buildModeratorIdlePrompt,
        visible,
        speechMode,
        lastSpeakerLabel: '',
      });
      if (!ok) nudgeState = noteNudgeFailure(nudgeState, now());
      if (await endLoopIteration({ skipWatchdog: true }) === 'break') break;
      continue;
    }

    if (await endLoopIteration() === 'break') break;
  }
  } catch (err) {
    if (isCancelled?.() || /会议已取消/.test(err?.message || '')) {
      cancelExit = true;
    } else {
      emitTranscript({ force: true });
      throw err;
    }
  }
  if (isCancelled?.()) cancelExit = true;

  transcript.finalizeStreaming();
  emitTranscript({ force: true });

  const finalMessages = transcript.getMessages();
  const hasFinalSummary = meetingHasAdjournedSummary(finalMessages, config.moderatorAgentId);
  const recordState = cancelExit ? 'CANCELLED' : (endedEarly ? 'DONE_EARLY_IDLE' : 'DONE');
  const record = {
    id: meetingId,
    mode: 'a2a_transcript_v1',
    state: recordState,
    endReason: cancelExit ? '会议已取消' : (endedEarly ? endReason : ''),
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

  if (cancelExit) {
    onEvent?.({
      type: 'cancelled',
      payload: {
        meetingId,
        recordPath,
        recordError,
        sessionKey: moderatorSessionKey,
        messages: finalMessages,
        state: 'CANCELLED',
        hasFinalSummary,
      },
    });
    return { ok: false, cancelled: true, relayTurns, record, recordPath };
  }

  onEvent?.({
    type: 'done',
    payload: {
      meetingId,
      recordPath,
      recordError,
      sessionKey: moderatorSessionKey,
      messages: finalMessages,
      state: endedEarly ? 'DONE_EARLY_IDLE' : 'DONE',
      endReason: endedEarly ? endReason : '',
      endedEarly,
    },
  });

  return { ok: true, relayTurns, record, recordPath };
}

function buildRoster(config) {
  const savedLabels = Array.isArray(config.participantLabels) ? config.participantLabels : [];
  return config.participantAgentIds.map((agentId, index) => {
    const saved = String(savedLabels[index] || '').trim();
    const entry = (config.agentCatalog || []).find((a) => a.id === agentId);
    return {
      agentId,
      label: saved || entry?.label || entry?.name || agentId,
    };
  });
}

function collectSpokenAgentIds(messages) {
  return (messages || [])
    .filter((m) => m.who === 'them' && m.speakerAgentId)
    .map((m) => m.speakerAgentId);
}

function findNextMention(messages, roster, processed, moderatorAgentId, roundCount = 2, options = {}) {
  if (!Array.isArray(messages)) return null;

  const speechMode = resolveModeratorSpeechMode(messages, roster, moderatorAgentId, roundCount);
  if (speechMode.kind === 'final_summary') {
    // 最终总结/派活阶段：@ 仅作指派说明，绝不再 relay 议事 Agent
    for (let i = 0; i < messages.length; i += 1) {
      const msg = messages[i];
      if (msg.streaming) continue;
      if (msg.speakerLabel === '任务书') continue;
      if (msg.speakerAgentId !== moderatorAgentId) continue;
      const text = msg?.text || '';
      if (!text.trim()) continue;
      markModeratorMessageMentionsProcessed(i, text, roster, moderatorAgentId, processed);
    }
    return null;
  }

  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg.streaming) continue;
    if (msg.speakerLabel === '任务书') continue;
    if (msg.speakerAgentId !== moderatorAgentId) continue;
    const text = msg?.text || '';
    if (!text.trim()) continue;

    if (isModeratorClosingMessage(text, roster, moderatorAgentId, roundCount, messages)) {
      for (const skipped of parseMeetingMentions(text, roster, moderatorAgentId)) {
        processed.add(`${i}:${skipped.agentId}`);
      }
      return null;
    }

    const mentions = parseMeetingMentions(text, roster, moderatorAgentId);
    const mention = pickRelayMention(
      text,
      mentions,
      messages,
      roster,
      moderatorAgentId,
      i,
      roundCount,
      options,
    );
    if (!mention) {
      for (const skipped of mentions) {
        processed.add(`${i}:${skipped.agentId}`);
      }
      continue;
    }

    const key = `${i}:${mention.agentId}`;
    if (processed.has(key)) continue;

    const repick = Boolean(options.noRepeatPastTopics)
      && isRepickMention(text, mention.agentId)
      && hasCountableParticipantSpeech(messages, mention.agentId)
      && !hasUsedRepick(messages, mention.agentId);

    return {
      messageIndex: i,
      agentId: mention.agentId,
      label: resolveRosterLabel(roster, mention.agentId),
      instruction: mention.instruction || text,
      repick,
    };
  }
  return null;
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
  findNextMention,
  decideModeratorNudge,
  noteNudgeFailure,
  meetingNudgeStageKey,
  meetingHasAdjournedSummary,
  slimAgentCatalog,
};
