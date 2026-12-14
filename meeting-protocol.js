const { normalizeRoundCount, formatDateYmd } = require('./meeting-common');
/** 会议隔离 session：agent:<agentId>:a2a:qizi-<meetingId>（不进 main 私聊） */
const MEETING_A2A_NAMESPACE = 'a2a';
const MEETING_ID_PREFIX = 'qizi-';
const MEETING_PARTICIPANT_SOFT_CHARS = 450;
const MEETING_PARTICIPANT_HARD_CHARS = 2400;
const MEETING_MODERATOR_SOFT_CHARS = 550;
const MEETING_MODERATOR_HARD_CHARS = 3000;
const MEETING_MODERATOR_SUMMARY_SOFT_CHARS = 500;
const MEETING_MODERATOR_SUMMARY_HARD_CHARS = 3000;
const MEETING_MODERATOR_FINAL_SOFT_CHARS = 700;
const MEETING_MODERATOR_FINAL_HARD_CHARS = 3000;
/** 0 = 拼进 prompt 时不截断单条/总量，也不限条数 */
const MEETING_TRANSCRIPT_MSG_CHARS = 0;
const MEETING_TRANSCRIPT_TOTAL_CHARS = 0;
/** 主持在真正结束会议时写入；系统只认此口令停止 relay（勿在任务书/讨论正文中使用） */
const MEETING_ADJOURN_KEYWORD = 'meeting adjourned';

function normalizeAdjournLine(line) {
  let text = String(line || '').trim();
  let previous = '';
  while (text && text !== previous) {
    previous = text;
    text = text.replace(/[.!！?？…。]+$/g, '').trim();
    text = text.replace(/^[*_`~"'“”‘’「」『』]+|[*_`~"'“”‘’「」『』]+$/g, '').trim();
  }
  return text;
}

function hasMeetingAdjournedMarker(text) {
  const t = String(text || '').trim();
  if (!t) return false;
  const lines = t.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  if (!lines.length) return false;
  const lastLine = normalizeAdjournLine(lines[lines.length - 1]);
  if (!/^meeting\s+adjourned$/i.test(lastLine)) return false;
  // 仅末行单独一行算收尾；正文里解释/引用口令（如「末行写 meeting adjourned」）允许
  for (let i = 0; i < lines.length - 1; i += 1) {
    if (/^meeting\s+adjourned$/i.test(normalizeAdjournLine(lines[i]))) return false;
  }
  return true;
}

function meetingAdjournInstruction() {
  return `末行单独写：${MEETING_ADJOURN_KEYWORD}`;
}

function roundCountLabel(roundCount) {
  return ({ 1: '一', 2: '二', 3: '三' })[roundCount] || String(roundCount);
}

function moderatorSummaryRules({ final = false } = {}) {
  const label = final ? '最终总结' : '当轮总结';
  const allowed = final
    ? '  - **只允许**：已经决定的结论、仍未定的分歧（各一句）。**禁止派活**：不要安排写稿、剪辑、配音、发布、排期。若会前选了接收人，只转给这个系统指定的 agent 去执行；'
    : '  - **只允许**：已形成的共识、仍未定的分歧（各一句立场）、下轮要验证的一点；';
  const formatBlock = final
    ? [
      '  - **输出格式**（按顺序，每项一行；不要散文、不要铺垫）：',
      '    **结论** …（1–3 条编号，写「决定了什么」）',
      '    **分歧/风险** …（无则写「无」；各一句）',
      `    ${MEETING_ADJOURN_KEYWORD}（必须为本条发言最后一行，单独一行，不要加反引号、加粗或句号）`,
      '  - 不要输出「派活」这一项。',
    ]
    : [
      '  - **输出格式**（按顺序，不要散文、不要铺垫）：',
      '    **共识** …（≤2 条编号）',
      '    **分歧** …（各立场一句，≤3 条；无则写「无」）',
      '    **下轮焦点** …（≤1 条：下轮要验证/收敛什么；**禁止**抛出新开放议题）',
    ];
  return [
    `- **${label} = 只写结论，不写过程**（硬约束）：`,
    '  - **禁止**：逐人复述谁说了什么、引用原话、描述讨论先后、铺垫背景、补充新议题、发散性提问或「还可以考虑…」类探索；',
    allowed,
    ...formatBlock,
  ].join('\n');
}

function meetingSummaryGuidance(softMax, hardMax, { final = false } = {}) {
  const label = final ? '最终总结' : '当轮总结';
  if (final) {
    return [
      moderatorSummaryRules({ final }),
      `- **${label}篇幅**：会议即将结束，**不设字数上限**；请把结论、分歧写完整，系统不会截断；`,
      '- 下方群聊记录仅供**提炼结论**；总结中**不得**复述或改写各位的发言过程。',
    ].join('\n');
  }
  return [
    moderatorSummaryRules({ final }),
    `- **${label}篇幅**：建议 ${softMax} 字以内；只写上述格式块；**必须在本条内收束完整**；`,
    `- 系统硬上限约 ${hardMax} 字（仅超出时在完整句处截断）。`,
    '- 下方群聊记录仅供**提炼结论**；总结中**不得**复述或改写各位的发言过程。',
  ].join('\n');
}

/** 按每人发言次数推断当前轮次派发状态（不受「主持接话」消息重置影响） */

function meetingSpeechGuidance(softMax, hardMax) {
  return [
    `- **篇幅**：建议 ${softMax} 字以内；用 **编号要点**（最多 5 条，每条 1–2 句）表述；**必须在本条发言内说完整**，禁止写到一半戛然而止；`,
    `- 系统硬上限约 ${hardMax} 字（仅超出时在完整句处截断，请尽量控制在建议篇幅内）。`,
  ].join('\n');
}

function capMeetingSpeech(text, hardMax) {
  const t = String(text || '').trim();
  const limit = Number(hardMax);
  if (!limit || t.length <= limit) return t;

  const minCut = Math.floor(limit * 0.65);
  const boundaryChars = new Set(['。', '！', '？', '!', '?', '…', '\n', '；']);

  for (let i = Math.min(limit, t.length) - 1; i >= minCut; i -= 1) {
    if (boundaryChars.has(t[i])) {
      const trimmed = t.slice(0, i + 1).trim();
      if (trimmed.length >= minCut) {
        return `${trimmed}\n\n（篇幅超限，已在完整句处截断）`;
      }
    }
  }

  for (let i = Math.min(limit, t.length) - 1; i >= minCut; i -= 1) {
    if (/\s/.test(t[i])) {
      const trimmed = t.slice(0, i).trim();
      if (trimmed.length >= minCut) {
        return `${trimmed}\n\n（篇幅超限，已在完整句处截断）`;
      }
    }
  }

  return `${t.slice(0, limit).trim()}\n\n（篇幅超限，已截断）`;
}

function buildMeetingSessionKey(agentId, meetingId) {
  const id = String(meetingId || '').trim();
  if (!id) throw new Error('缺少 meetingId');
  if (!agentId) throw new Error('缺少 agentId');
  return `agent:${agentId}:${MEETING_A2A_NAMESPACE}:${MEETING_ID_PREFIX}${id}`;
}

function isMeetingA2ASessionKey(sessionKey) {
  return typeof sessionKey === 'string'
    && sessionKey.includes(`:${MEETING_A2A_NAMESPACE}:${MEETING_ID_PREFIX}`);
}

function readingReportRuleLines(readingReport) {
  const path = String(readingReport || '').trim();
  if (!path) return [];
  return [
    `- 阅读报告：\`${path}\`。该路径在 OpenClaw 网关所在机器上，不是开会的人自己电脑上的路径。`,
    '- 首次发言前读一次全文。之后不要重复读取，除非上下文里已经找不到报告内容。',
  ];
}

/** 主持已宣布收尾、不再派发的短回复（idle nudge 后常见） */
function isModeratorPostCloseStub(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 500) return false;
  if (/会议已(正式)?结束/i.test(t) && /不再动作|不再派发|不再发言|等待老大|本主持.*不再/i.test(t)) {
    return true;
  }
  if (t.length <= 80 && /会议已(正式)?结束|会议结束/i.test(t) && !/写[「『]会议结束/.test(t)) {
    return true;
  }
  return false;
}

const PRIOR_TOPIC_SUMMARY_CHARS = 800;
const PRIOR_TOPIC_PARTICIPANT_LINE_CHARS = 120;
const PRIOR_TOPIC_MAX_ENTRIES = 8;

function formatPriorTopicDate(iso) {
  return formatDateYmd(iso);
}

function clipPriorSummary(text) {
  const t = String(text || '').trim();
  if (t.length <= PRIOR_TOPIC_SUMMARY_CHARS) return t;
  return `${t.slice(0, PRIOR_TOPIC_SUMMARY_CHARS).trim()}\n\n（下文已截断）`;
}

function listPriorTopicEntries(entries) {
  return (Array.isArray(entries) ? entries : [])
    .filter((entry) => entry && String(entry.finalSummary || '').trim());
}

function buildPriorTopicsSection(entries, { emptyNote = true } = {}) {
  const list = listPriorTopicEntries(entries);
  if (!list.length) {
    if (!emptyNote) return '';
    return [
      '## 往期主题',
      '近 7 日没有本议题已结束会议的最终总结，本场不设排除。',
    ].join('\n');
  }
  const shown = list.slice(0, PRIOR_TOPIC_MAX_ENTRIES);
  const blocks = shown.map((entry) => (
    `### ${formatPriorTopicDate(entry.finishedAt)}\n${clipPriorSummary(entry.finalSummary)}`
  ));
  const extra = list.length - shown.length;
  return [
    '## 往期主题（原文，不得再定）',
    '以下是本议题近 7 日已结束会议的最终总结原文。',
    '这些主题不得再定。换标题、换角度、换说法，仍算同一主题。',
    '拿不准是否同一主题时，当成不重复。',
    '',
    ...blocks,
    extra > 0 ? `（另有 ${extra} 条未附上，以已附原文为准。）` : '',
  ].filter(Boolean).join('\n');
}

function clipPriorTopicLine(text) {
  const line = String(text || '').split(/\r?\n/).map((item) => item.trim()).find(Boolean) || '';
  if (line.length <= PRIOR_TOPIC_PARTICIPANT_LINE_CHARS) return line;
  return `${line.slice(0, PRIOR_TOPIC_PARTICIPANT_LINE_CHARS)}…`;
}

function buildPriorTopicLinesForParticipant(entries) {
  return listPriorTopicEntries(entries).slice(0, PRIOR_TOPIC_MAX_ENTRIES).map((entry) => {
    const date = formatPriorTopicDate(entry.finishedAt);
    return `- ${date} ${clipPriorTopicLine(entry.finalSummary)}`.trim();
  }).join('\n');
}

function parseRepeatAgentIds(text, roster) {
  const lines = String(text || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const last = lines[lines.length - 1] || '';
  const match = last.match(/^重复[:：]\s*(.+)$/);
  if (!match) return [];
  const body = match[1].trim();
  if (!body || body === '无' || /^none$/i.test(body)) return [];
  const allowed = new Set((roster || []).map((entry) => entry.agentId));
  const ids = [];
  const seen = new Set();
  for (const token of body.split(/[,，、\s]+/)) {
    const id = token.trim();
    if (!id || !allowed.has(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  return ids;
}

function stripMeetingAdjournedLine(text) {
  const lines = String(text || '').split(/\r?\n/);
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  if (lines.length && hasMeetingAdjournedMarker(lines.join('\n'))) lines.pop();
  return lines.join('\n').trim();
}

function buildModeratorOpeningPrompt({
  topic,
  draft,
  goal = '',
  readingReport = '',
  roundCount = 2,
  moderator,
  participants,
  noRepeatPastTopics = false,
  priorTopicSummaries = [],
  customRequirements = '',
}) {
  const rounds = normalizeRoundCount(roundCount);
  const roster = (participants || []).map((entry) => (
    `- ${entry.label || entry.agentId}（${entry.agentId}）`
  )).join('\n');
  const lines = [
    '【QiziShell 会议模式 · 启动任务书】',
    '你是主持。只负责开场和总结，不发表议事观点，不派活。',
    '发言顺序由系统安排。不要 @ 任何人，不要调用 sessions_send。',
    `开场建议 ${MEETING_MODERATOR_SOFT_CHARS} 字以内，硬上限 ${MEETING_MODERATOR_HARD_CHARS} 字。`,
    '立刻用文字回复。没有写明阅读报告时，不要调用任何工具。',
    '',
    `## 议题\n${String(topic || '').trim()}`,
    '',
    `## 讨论底稿\n${String(draft || '').trim() || '无'}`,
  ];
  if (String(goal || '').trim()) {
    lines.push('', `## 期望结论方向\n${String(goal).trim()}`);
  }
  lines.push('', `共 ${rounds} 轮。每轮全体议事发言后你写当轮总结，最后一轮改为最终总结。`);
  lines.push('', '## 议事名单', roster || '（无）');
  lines.push('', `主持：${moderator?.label || moderator?.agentId}（${moderator?.agentId}）`);
  if (String(readingReport || '').trim()) {
    lines.push('', ...readingReportRuleLines(readingReport), '开场前可以读这一次，读完马上开场。');
  }
  if (noRepeatPastTopics) {
    lines.push('', buildPriorTopicsSection(priorTopicSummaries));
    lines.push('与往期主题相同的选择不要写进总结。');
  }
  if (String(customRequirements || '').trim()) {
    lines.push('', '## 自定义要求', String(customRequirements).trim());
  }
  lines.push('', '现在用一段开场宣布议题和名单。不要派发，不要 @。');
  return lines.join('\n');
}

function buildModeratorSummaryPrompt({
  final = false,
  round = 1,
  deltaText = '',
  noRepeatPastTopics = false,
} = {}) {
  const lines = final
    ? [
      '请写最终总结。只写已经决定的结论和仍未定的分歧，不要派活，不要复述谁说了什么。',
      '按这个顺序，每项一行：',
      '最终总结',
      '**结论** …',
      '**分歧/风险** …（无则写无）',
    ]
    : [
      `请写第 ${round} 轮总结。只写共识、分歧和下轮要验证的一点。`,
      '不要派活，不要复述谁说了什么。',
      '**共识** …',
      '**分歧** …（无则写无）',
      '**下轮焦点** …',
    ];
  if (noRepeatPastTopics) {
    lines.push('若有人的选择与往期主题是同一件事，不要写进结论。');
    lines.push('最后一行单独写：重复：agentId,agentId');
    lines.push('没有重复就写：重复：无');
  }
  lines.push('下面是本轮新增发言。');
  return [...lines, '', deltaText || '（本轮没有新的发言）'].join('\n');
}

function buildParticipantFirstPrompt({
  topic,
  draft,
  agentId,
  agentLabel,
  roundCount = 2,
  noRepeatPastTopics = false,
  priorTopicSummaries = [],
  readingReport = '',
  softChars = MEETING_PARTICIPANT_SOFT_CHARS,
  hardChars = MEETING_PARTICIPANT_HARD_CHARS,
}) {
  const lines = [
    '【QiziShell 会议 · 你的发言】',
    '你是议事 Agent，只回答这次议题要决定的那一件事。',
    meetingSpeechGuidance(softChars, hardChars),
    '直接用文字发言。除了下面要求的阅读报告，不要调用任何工具，不要写 memory，不要 @ 其他人。',
    `你的 agentId：${agentId}（${agentLabel}）`,
    `共 ${normalizeRoundCount(roundCount)} 轮。这是第 1 轮。`,
    '',
    `## 议题\n${String(topic || '').trim()}`,
    '',
    `## 讨论底稿\n${String(draft || '').trim() || '无'}`,
  ];
  if (String(readingReport || '').trim()) {
    lines.push('', ...readingReportRuleLines(readingReport));
  }
  if (noRepeatPastTopics) {
    const list = buildPriorTopicLinesForParticipant(priorTopicSummaries);
    lines.push('', '已定主题（不要再选这些，换个说法也算重复）：', list || '（近 7 日没有已定主题）');
  }
  lines.push('', '请直接写出你的发言。');
  return lines.join('\n');
}

function buildParticipantFollowPrompt({ round, summaryText }) {
  return [
    `第 ${round} 轮请针对下面这份主持总结反馈。`,
    '只写你的判断，不要重复上一轮的原话，不要调用工具，不要写 memory。',
    '',
    summaryText || '（没有看到上一轮总结）',
  ].join('\n');
}

function buildParticipantRepickPrompt({ summaryText }) {
  return [
    '你刚才的选择与往期主题重复。请另选一个，不要再选已定主题。',
    '直接用文字发言，不要调用工具。',
    '',
    summaryText || '',
  ].join('\n');
}

function extractMeetingFinalSummaryText(record) {
  if (String(record?.state || '').trim() === 'CANCELLED') return '';
  const messages = record?.transcript;
  const moderatorAgentId = record?.moderatorAgentId;
  if (!Array.isArray(messages) || !moderatorAgentId) return '';
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (msg?.kind === 'final_summary' && String(msg.text || '').trim()) {
      return String(msg.text).trim();
    }
  }
  for (let i = messages.length - 1; i >= 0; i -= 1) {
    const msg = messages[i];
    if (!msg || msg.streaming) continue;
    if (msg.speakerLabel === '任务书') continue;
    if (msg.who !== 'me' || msg.speakerAgentId !== moderatorAgentId) continue;
    const text = String(msg.text || '').trim();
    if (!text) continue;
    if (hasMeetingAdjournedMarker(text) || /最终总结/.test(text)) return text;
  }
  return '';
}

module.exports = {
  MEETING_A2A_NAMESPACE,
  MEETING_ID_PREFIX,
  MEETING_PARTICIPANT_SOFT_CHARS,
  MEETING_PARTICIPANT_HARD_CHARS,
  MEETING_MODERATOR_SOFT_CHARS,
  MEETING_MODERATOR_HARD_CHARS,
  MEETING_MODERATOR_SUMMARY_SOFT_CHARS,
  MEETING_MODERATOR_SUMMARY_HARD_CHARS,
  MEETING_MODERATOR_FINAL_SOFT_CHARS,
  MEETING_MODERATOR_FINAL_HARD_CHARS,
  MEETING_TRANSCRIPT_MSG_CHARS,
  MEETING_TRANSCRIPT_TOTAL_CHARS,
  normalizeRoundCount,
  roundCountLabel,
  meetingSpeechGuidance,
  meetingSummaryGuidance,
  capMeetingSpeech,
  buildMeetingSessionKey,
  isMeetingA2ASessionKey,
  MEETING_ADJOURN_KEYWORD,
  hasMeetingAdjournedMarker,
  meetingAdjournInstruction,
  isModeratorPostCloseStub,
  buildModeratorOpeningPrompt,
  buildModeratorSummaryPrompt,
  buildParticipantFirstPrompt,
  buildParticipantFollowPrompt,
  buildParticipantRepickPrompt,
  buildPriorTopicLinesForParticipant,
  parseRepeatAgentIds,
  stripMeetingAdjournedLine,
  buildPriorTopicsSection,
  extractMeetingFinalSummaryText,
};
