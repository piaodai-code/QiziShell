/** 会议隔离 session：agent:<agentId>:a2a:qizi-<meetingId>（不进 main 私聊） */
const MEETING_A2A_NAMESPACE = 'a2a';
const MEETING_ID_PREFIX = 'qizi-';
const MAX_DELIBERANT_CONTENT_CHARS = 500;
const MAX_JSON_RETRIES = 2;
const MEETING_PARTICIPANT_SOFT_CHARS = 450;
const MEETING_PARTICIPANT_HARD_CHARS = 2400;
const MEETING_MODERATOR_SOFT_CHARS = 550;
const MEETING_MODERATOR_HARD_CHARS = 3000;
const MEETING_MODERATOR_SUMMARY_SOFT_CHARS = 500;
const MEETING_MODERATOR_SUMMARY_HARD_CHARS = 3000;
const MEETING_MODERATOR_FINAL_SOFT_CHARS = 700;
const MEETING_MODERATOR_FINAL_HARD_CHARS = 3000;
/** @deprecated 硬上限别名，供旧引用 */
const MEETING_MODERATOR_MAX_CHARS = MEETING_MODERATOR_HARD_CHARS;
const MEETING_PARTICIPANT_MAX_CHARS = MEETING_PARTICIPANT_HARD_CHARS;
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

function normalizeRoundCount(value) {
  const n = Number(value);
  if (n === 1 || n === 2 || n === 3) return n;
  return 2;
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

/** @deprecated 使用 capMeetingSpeech */
function truncateMeetingSpeech(text, maxChars) {
  return capMeetingSpeech(text, maxChars);
}

function computeMaxRelayTurns(config) {
  const rounds = normalizeRoundCount(config?.roundCount);
  const participants = Array.isArray(config?.participantAgentIds)
    ? config.participantAgentIds.length
    : 1;
  return rounds * Math.max(participants, 1) * 3 + 10;
}

function resolveRosterLabel(roster, agentId) {
  if (!agentId) return 'Agent';
  const entry = (roster || []).find((r) => r.agentId === agentId);
  return entry?.label || agentId;
}

const MEETING_STATES = {
  IDLE: 'IDLE',
  INIT: 'INIT',
  ROUND_1_DISPATCH: 'ROUND_1_DISPATCH',
  ROUND_1_SUMMARY: 'ROUND_1_SUMMARY',
  ROUND_1_FEEDBACK: 'ROUND_1_FEEDBACK',
  ROUND_2_DISPATCH: 'ROUND_2_DISPATCH',
  ROUND_2_SUMMARY: 'ROUND_2_SUMMARY',
  ROUND_2_FEEDBACK: 'ROUND_2_FEEDBACK',
  ROUND_3_DISPATCH: 'ROUND_3_DISPATCH',
  ROUND_3_SUMMARY: 'ROUND_3_SUMMARY',
  DISPATCH_EXEC: 'DISPATCH_EXEC',
  DONE: 'DONE',
  TIMEOUT: 'TIMEOUT',
  ERROR: 'ERROR',
};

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

/** @deprecated use isMeetingA2ASessionKey */
function isMeetingGroupSessionKey(sessionKey) {
  return isMeetingA2ASessionKey(sessionKey);
}

function meetingRequirementText(requirements, title) {
  if (!requirements) return '';
  const text = String(requirements[title] || '').trim();
  if (!text) throw new Error(`会议要求缺少：${title}`);
  return text;
}

function draftAttachmentBlocks(draft, savedDraft) {
  const current = String(draft || '').trim();
  const saved = String(savedDraft || '').trim();
  const blocks = ['## 本次讨论底稿', current || '无'];
  if (saved && saved !== current) {
    blocks.push('', '## 已保存的讨论底稿', saved);
  }
  return blocks.join('\n');
}

function buildParticipantGroupPrompt({
  topic,
  draft,
  savedDraft = '',
  agentId,
  agentLabel,
  instruction,
  transcript,
  groupSessionKey,
  noRepeatPastTopics = false,
  priorTopicSummaries = [],
  softChars = MEETING_PARTICIPANT_SOFT_CHARS,
  hardChars = MEETING_PARTICIPANT_HARD_CHARS,
  requirements = null,
  readingReport = '',
}) {
  const priorBlock = buildPriorTopicsSection(priorTopicSummaries, { emptyNote: false });
  const fileRules = requirements
    ? [
      meetingRequirementText(requirements, '议事发言要求'),
      noRepeatPastTopics ? meetingRequirementText(requirements, '往期主题') : '',
    ].filter(Boolean).join('\n\n')
    : '';
  return [
    '【QiziShell 会议 · 你的发言轮次】',
    '',
    fileRules || [
      '你正在一场 **会议群聊** 中发言（由 QiziShell 展示给老大）。硬约束：',
      '- 只回答本次议题要决定的那一件事。判断理由可以带上，但不要展开议题没要求的工序（写稿、剪辑、配音、发布、排期）；',
      meetingSpeechGuidance(softChars, hardChars),
      '- 你的回复会出现在 **会议群聊界面**，不要尝试 sessions_send 或私聊其他 Agent；',
      '- **不要**在发言末尾 @ 下一位 Agent——由主持 Agent 统一派发，你只需完成自己的论述；',
      '- 只发表一次性完整意见，不要代笔其他 Agent；',
      '- 不要输出 JSON，用自然语言直接发言。',
      `- 会议参数 · 不可与往日主题重复：${noRepeatPastTopics ? 'true' : 'false'}`,
      priorBlock ? '- 不得再选下方「往期主题」里已经定过的主题；换标题、换角度、换说法仍算同一主题。拿不准时当成不重复，照常说出你的选择。' : '',
    ].filter(Boolean).join('\n'),
    '',
    `本次会议隔离 session：\`${groupSessionKey}\`（不是你的 main 私聊）`,
    `你的 agentId：\`${agentId}\`（${agentLabel}）`,
    '',
    savedReadingReportSection(requirements),
    `## 议题\n${topic.trim()}`,
    '',
    draftAttachmentBlocks(draft, savedDraft),
    priorBlock ? `\n${priorBlock}` : '',
    '',
    '## 当前群聊记录',
    transcript || '（暂无）',
    '',
    '## 本轮对你的要求',
    instruction.trim(),
    '',
    '请直接输出你在群里的发言正文：',
  ].filter(Boolean).join('\n');
}

function readingReportRuleLines(readingReport) {
  const path = String(readingReport || '').trim();
  if (!path) return [];
  return [
    `- 阅读报告：\`${path}\`。该路径在 OpenClaw 网关所在机器上，不是开会的人自己电脑上的路径。`,
    '- 首次发言前读一次全文。之后不要重复读取，除非上下文里已经找不到报告内容。',
  ];
}

function savedReadingReportSection(requirements) {
  const text = String(requirements?.['阅读报告'] || '').trim();
  if (!text) return '';
  return `## 阅读报告\n${text}`;
}

function buildMeetingRequirementSections(readingReport = '') {
  const ruleBlock = readingReportRuleLines(readingReport);
  const readingRules = ruleBlock.length ? [...ruleBlock, ''] : [];
  return [
    '## 篇幅与收尾',
    `- 议事建议 ${MEETING_PARTICIPANT_SOFT_CHARS} 字，硬上限 ${MEETING_PARTICIPANT_HARD_CHARS}`,
    `- 主持派发建议 ${MEETING_MODERATOR_SOFT_CHARS} 字，硬上限 ${MEETING_MODERATOR_HARD_CHARS}`,
    `- 当轮总结建议 ${MEETING_MODERATOR_SUMMARY_SOFT_CHARS} 字，硬上限 ${MEETING_MODERATOR_SUMMARY_HARD_CHARS}`,
    `- 最终总结建议 ${MEETING_MODERATOR_FINAL_SOFT_CHARS} 字，不截断`,
    `- 散会：${meetingAdjournInstruction()}`,
    '- 轮次以本文开头的 roundCount 为准（1、2 或 3）。',
    '',
    '## 主持启动任务书',
    ...readingRules,
    '硬约束（先看这里）：',
    '- 立刻用文字回复。不要调用 exec、read、sessions_list、sessions_history，也不要排查会议程序、插件或数据库。',
    '- 议题、底稿、名单和规则都已经写在这条消息里。不要再去打开别的文件。',
    '- 只有这条消息写明了必须阅读的文件路径时，才可以读取那一个文件，读完马上开场。没写路径时，一个工具都不要用。',
    '你现在是本次会议 **主持 Agent**。硬约束：',
    '- 你只负责主持：派发（@ 指定议事 Agent 发言）、轮次总结、最终收尾。不要派活；若会前选了接收人，只转给这个系统指定的 agent 去执行；',
    '- **不要**发表你自己的议事观点，也不要替其他 Agent 代笔；',
    `- **篇幅**：派发/开场建议 ${MEETING_MODERATOR_SOFT_CHARS} 字内；**当轮总结**（仅结论）建议 ${MEETING_MODERATOR_SUMMARY_SOFT_CHARS} 字内；**最终总结**建议 ${MEETING_MODERATOR_FINAL_SOFT_CHARS} 字内；议事建议 ${MEETING_PARTICIPANT_SOFT_CHARS} 字内；`,
    '- **总结铁律**：当轮/最终总结**只写结论**（共识、分歧），**禁止**派活、复述研讨过程、逐人回顾、发散新问题；',
    '- 议事 Agent 之间 **互不可见** 彼此原文，只能看到你整理后的**结论型**轮次总结；',
    '- **N 轮制**：每轮 @ 各议事 Agent 各发言一次 → 当轮总结；全部轮次结束后作最终总结，收尾 **勿 @ 任何人**。',
    '- **派发语法（硬约束）**：只认 @agentId，例如 @mo_bao；**@墨宝 等中文名不会被 relay**；一次只 @ 一人；',
    '- **纠正派发错误时**：正文里**不要**写 @agentId（用纯文字 agentId 即可），否则仍会 relay；',
    '- **禁止**调用 sessions_send / sessions_spawn，**禁止**向任何 Agent 的 main 私聊发消息；只需在发言里 @；',
    '- **派发范围（硬约束）**：每次 @ 只问本次议题要拍板的那一件事。不要按 IDENTITY.md 的岗位出题，不要问写稿、剪辑、配音、收料时长、出片时间、发布验收。',
    '- **禁止派活**：最终总结只写决定了什么。不要安排写稿、剪辑、配音、发布、排期。若会前选了接收人，只转给这个系统指定的 agent 去执行。',
    '',
    '## 主持过程中的要求',
    ...readingRules,
    '继续主持、空闲提醒、没有识别到 @、强制收尾时都遵守：',
    '- **每条发言只 @ 一位** agentId；纠正派发时**不要**写 @（写纯文字 agentId 即可）；',
    '- 驳回往期主题时，`@agentId` 和「往期主题重复」必须在同一行，才会转发重选；',
    '- **派发范围**：只问本次议题要拍板的那一件事，不要按岗位追问写稿、剪辑、配音、收料时长或出片时间；',
    '- 本轮所有人已发言：按 **当轮总结格式（仅结论）** 收束，**然后** @ 名单第一位开始下一轮；总结正文里不要 @；',
    '- 全部轮次结束后作 **最终总结**（只写结论和分歧，不要派活），然后写散会口令；**勿 @ 任何人**；',
    '- 空闲时必须在正文里写 @agentId（如 @mo_bao）才会触发 relay；',
    '- 连续空闲仍无新发言则强制最终总结，正文写明提前结束原因，**不要 @ 任何人**；',
    '- 上一条没有可识别的 @ 时，按建议补上 @agentId，不要就此结束。',
    '',
    '## 当轮总结',
    meetingSummaryGuidance(
      MEETING_MODERATOR_SUMMARY_SOFT_CHARS,
      MEETING_MODERATOR_SUMMARY_HARD_CHARS,
      { final: false },
    ),
    '',
    '## 最终总结',
    meetingSummaryGuidance(
      MEETING_MODERATOR_FINAL_SOFT_CHARS,
      MEETING_MODERATOR_FINAL_HARD_CHARS,
      { final: true },
    ),
    '',
    '## 议事发言要求',
    ...readingRules,
    '你正在一场 **会议群聊** 中发言。硬约束：',
    '- 只回答本次议题要决定的那一件事。判断理由可以带上，但不要展开议题没要求的工序（写稿、剪辑、配音、发布、排期）；',
    meetingSpeechGuidance(MEETING_PARTICIPANT_SOFT_CHARS, MEETING_PARTICIPANT_HARD_CHARS),
    '- 回复出现在 **会议群聊界面**，不要尝试 sessions_send 或私聊其他 Agent；',
    '- **不要**在发言末尾 @ 下一位 Agent——由主持 Agent 统一派发；',
    '- 只发表一次性完整意见，不要代笔其他 Agent；',
    '- 不要输出 JSON，用自然语言直接发言。',
    '- 若开头「不可与往日主题重复」为 true：不得再选往期主题里已经定过的主题；换标题、换角度、换说法仍算同一主题。拿不准时当成不重复。',
    '',
    '## 往期主题',
    moderatorNoRepeatRules(),
    ...(ruleBlock.length ? ['', buildReadingReportBlock(readingReport)] : []),
  ].join('\n');
}

function moderatorNoRepeatRules() {
  return [
    '- **往期主题**：议事 Agent 的选择若与「往期主题」原文是同一件事（换标题、换角度、换说法仍算），当场驳回，不要写入共识、下轮焦点或最终结论；',
    '- 驳回必须单独成行，同一行里写 `@agentId` 和「往期主题重复」，要求该 agent 重选；同一人同一轮只驳回一次；',
    '- 重选后仍是往期主题：该提议作废，不写入共识，改 @ 下一位；',
    '- 拿不准是否同一主题时，当成不重复，会议继续。',
  ].join('\n');
}

function isMeetingCompleteText(text) {
  return isMeetingClosingMessage(text);
}

/** 任务书/开场里复述的「写会议结束」等说明，不是实际收尾 */
function stripMeetingEndInstructions(text) {
  return String(text || '')
    .replace(/写[「『"'""]?会议结束[」』"'""]?/gi, '')
    .replace(/作最终总结并写[「『"'""]?会议结束[」』"'""]?/gi, '')
    .replace(/全部结束后[^。\n]{0,48}会议结束/gi, '')
    .replace(/结束后写[「『"'""]?会议结束[」』"'""]?/gi, '')
    .replace(/届时[^。\n]{0,24}会议结束/gi, '');
}

/** 明确的收尾标记（非规则复述） */
function hasExplicitMeetingEndMarker(text) {
  const t = String(text || '').trim();
  if (!t) return false;
  if (/\*\*会议结束\*\*\s*$/.test(t)) return true;
  if (/^\s*\*\*会议结束\*\*\s*$/m.test(t)) return true;
  if (/^会议结束[。.!！…]*\s*$/m.test(t)) return true;
  if (/会议已(正式)?结束[。.!！…\s]*$/i.test(t)) return true;
  const stripped = stripMeetingEndInstructions(t).trim();
  if (stripped && /会议结束[。.!！…]*\s*$/.test(stripped)) return true;
  if (stripped && /会议已(正式)?结束[。.!！…\s]*$/i.test(stripped)) return true;
  return false;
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

/** 系统只认 MEETING_ADJOURN_KEYWORD 停止 relay */
function isMeetingClosingMessage(text) {
  return hasMeetingAdjournedMarker(text);
}

function isStrongMeetingClosingMessage(text) {
  return hasMeetingAdjournedMarker(text);
}

/** 主持收尾：派活/总结里的 @ 仅是指派说明，不触发议事 relay */

function extractJsonFromText(raw) {
  const text = String(raw || '').trim();
  if (!text) return null;
  const direct = tryParseJson(text);
  if (direct) return direct;
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i);
  if (fenced) {
    const parsed = tryParseJson(fenced[1].trim());
    if (parsed) return parsed;
  }
  const brace = text.match(/\{[\s\S]*\}/);
  if (brace) {
    return tryParseJson(brace[0]);
  }
  return null;
}

function tryParseJson(text) {
  try {
    const parsed = JSON.parse(text);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) return parsed;
  } catch {
    // ignore
  }
  return null;
}

function validateDeliberantOutput(parsed, expectedRole) {
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: '回复必须是 JSON 对象' };
  }
  if (typeof parsed.role !== 'string' || !parsed.role.trim()) {
    return { ok: false, error: '缺少 role 字段' };
  }
  if (expectedRole && parsed.role.trim() !== expectedRole) {
    return { ok: false, error: `role 必须为 ${expectedRole}` };
  }
  if (typeof parsed.perspective_check !== 'string' || !parsed.perspective_check.trim()) {
    return { ok: false, error: 'perspective_check 不能为空' };
  }
  if (typeof parsed.content !== 'string' || !parsed.content.trim()) {
    return { ok: false, error: 'content 不能为空' };
  }
  if (parsed.content.trim().length > MAX_DELIBERANT_CONTENT_CHARS) {
    return { ok: false, error: `content 超过 ${MAX_DELIBERANT_CONTENT_CHARS} 字` };
  }
  if (!Array.isArray(parsed.out_of_scope_intent) || parsed.out_of_scope_intent.length === 0) {
    return { ok: false, error: 'out_of_scope_intent 必须为非空数组' };
  }
  return { ok: true, data: parsed };
}

function validateModeratorSummary(parsed, { round, finalRound = false } = {}) {
  if (!parsed || typeof parsed !== 'object') {
    return { ok: false, error: '主持总结必须是 JSON 对象' };
  }
  if (parsed.type !== 'round_summary') {
    return { ok: false, error: 'type 必须为 round_summary' };
  }
  if (Number(parsed.round) !== Number(round)) {
    return { ok: false, error: `round 必须为 ${round}` };
  }
  if (typeof parsed.summary !== 'string' || !parsed.summary.trim()) {
    return { ok: false, error: 'summary 不能为空' };
  }
  if (finalRound && (!parsed.assignee || typeof parsed.assignee !== 'string' || !parsed.assignee.trim())) {
    return { ok: false, error: '最终总结必须包含 assignee' };
  }
  return { ok: true, data: parsed };
}

const PRIOR_TOPIC_SUMMARY_CHARS = 800;
const PRIOR_TOPIC_PARTICIPANT_LINE_CHARS = 120;
const PRIOR_TOPIC_MAX_ENTRIES = 8;

function formatPriorTopicDate(iso) {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return String(iso || '').slice(0, 10);
  const parts = require('./message-time').localParts(date.getTime());
  if (!parts) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${parts.year}-${pad(parts.month)}-${pad(parts.day)}`;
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

function buildReadingReportBlock(readingReport) {
  const path = String(readingReport || '').trim();
  if (!path) return '';
  return [
    '## 阅读报告',
    path,
    '该路径在 OpenClaw 网关所在机器上，不是开会的人自己电脑上的路径。',
    '首次发言前读一次全文。之后不要重复读取，除非上下文里已经找不到报告内容。',
  ].join('\n');
}

function buildModeratorBriefingMessage({
  topic,
  draft,
  savedDraft = '',
  goal,
  readingReport = '',
  moderator,
  participants,
  roundCount = 2,
  noRepeatPastTopics = false,
  priorTopicSummaries = [],
  requirements = null,
}) {
  const rounds = normalizeRoundCount(roundCount);
  const roundWord = roundCountLabel(rounds);
  const roster = participants.map((p) => {
    const id = p.agentId;
    const label = p.label || id;
    return `- ${label} → 派发时写 **@${id}**（不要写 @${label}）`;
  }).join('\n');
  const fileRules = requirements
    ? [
      meetingRequirementText(requirements, '主持启动任务书'),
      '',
      meetingRequirementText(requirements, '篇幅与收尾'),
      noRepeatPastTopics ? meetingRequirementText(requirements, '往期主题') : '',
    ].filter(Boolean).join('\n\n')
    : '';

  return [
    '【QiziShell 会议模式 · 启动任务书】',
    '',
    '硬约束（先看这里）：',
    '- 立刻用文字回复。不要调用 exec、read、sessions_list、sessions_history，也不要排查会议程序、插件或数据库。',
    '- 议题、底稿、名单和规则都已经写在这条消息里。不要再去打开别的文件。',
    '- 只有这条消息写明了必须阅读的文件路径时，才可以读取那一个文件，读完马上开场。没写路径时，一个工具都不要用。',
    '',
    fileRules || [
      '你现在是本次会议 **主持 Agent**。硬约束：',
      '- 你只负责主持：派发（@ 指定议事 Agent 发言）、轮次总结、最终收尾。不要派活；若会前选了接收人，只转给这个系统指定的 agent 去执行；',
      '- **不要**发表你自己的议事观点，也不要替其他 Agent 代笔；',
      `- **篇幅**：派发/开场建议 ${MEETING_MODERATOR_SOFT_CHARS} 字内；**当轮总结**（仅结论）建议 ${MEETING_MODERATOR_SUMMARY_SOFT_CHARS} 字内；**最终总结**建议 ${MEETING_MODERATOR_FINAL_SOFT_CHARS} 字内；议事建议 ${MEETING_PARTICIPANT_SOFT_CHARS} 字内；`,
      '- **总结铁律**：当轮/最终总结**只写结论**（共识、分歧），**禁止**派活、复述研讨过程、逐人回顾、发散新问题；格式见系统后续提示中的 **共识/分歧/下轮焦点** 或 **结论/分歧** 块；',
      '- 议事 Agent 之间 **互不可见** 彼此原文，只能看到你整理后的**结论型**轮次总结；',
      `- **${rounds} 轮制**：每轮 @ 各议事 Agent 各发言一次 → 当轮总结；${rounds} 轮结束后作最终总结，${meetingAdjournInstruction()}；收尾 **勿 @ 任何人**。`,
      '- **派发语法（硬约束）**：只认 @agentId，例如 @mo_bao；**@墨宝 等中文名不会被 relay**；一次只 @ 一人；',
      '- **纠正派发错误时**：正文里**不要**写 @agentId（用纯文字 nai_pang 即可），否则 QiziShell 仍会 relay；',
      '- **禁止**调用 sessions_send / sessions_spawn，**禁止**向任何 Agent 的 main 私聊发消息；只需在发言里 @，QiziShell 会 relay；',
      '- **派发范围（硬约束）**：每次 @ 只问本次议题要拍板的那一件事（例如选题会只问选哪一条、为什么、备选是什么）。不要按 IDENTITY.md 的岗位出题，不要问写稿、剪辑、配音、收料时长、出片时间、发布验收。',
      '- **禁止派活**：最终总结只写决定了什么。不要安排写稿、剪辑、配音、发布、排期。若会前选了接收人，只转给这个系统指定的 agent 去执行。',
    ].join('\n'),
    '',
    '---',
    '## 会议参数',
    `- 不可与往日主题重复：${noRepeatPastTopics ? 'true' : 'false'}`,
    '',
    `## 议题\n${topic.trim()}`,
    '',
    draftAttachmentBlocks(draft, savedDraft),
    goal ? `\n## 期望结论方向\n${goal.trim()}\n（这是结论要落到的方向，写进「结论」即可。不要据此给任何人派活。）` : '',
    savedReadingReportSection(requirements),
    noRepeatPastTopics ? `\n${buildPriorTopicsSection(priorTopicSummaries)}` : '',
    !fileRules && noRepeatPastTopics && listPriorTopicEntries(priorTopicSummaries).length
      ? `\n${moderatorNoRepeatRules()}`
      : '',
    '',
    '## 议事 Agent 名单（已确认参与）',
    roster,
    '',
    `## 你的身份`,
    `主持：${moderator.label || moderator.agentId} (\`${moderator.agentId}\`) — 仅主持，不参与议事。`,
    '',
    '---',
    '现在就用文字回复，不要先调用工具。',
    '请阅读以上任务书后：',
    '1. 用简短开场向「老大」宣布议题与参与名单；',
    '2. 立即开始 **第 1 轮**：按名单顺序 @ 第一位议事 Agent 的 agentId（如 @mo_bao），要求其只基于底稿回答本次议题要决定的那一件事，一次说完；',
    `3. 按议程推进，直到 ${rounds} 轮结束或达成结论。`,
    '',
    '（本消息由 QiziShell 代老大发送；老大当前仅观察，不插话。）',
  ].filter(Boolean).join('\n');
}

function buildModeratorSpeakNowMessage(participants) {
  const first = Array.isArray(participants) ? participants[0] : null;
  const mention = first?.agentId ? `@${first.agentId}` : '第一位议事 Agent 的 agentId';
  return [
    '停。不要再调用任何工具，不要 exec，不要读文件，不要排查系统。',
    '上一条任务书里的议题、底稿、名单和规则已经足够。',
    '现在只用一段文字回复：',
    '1. 向老大简短宣布议题和参与名单；',
    `2. 立刻 ${mention}，请对方只回答本次议题要决定的那一件事。`,
    '不要输出工具调用。',
  ].join('\n');
}

function buildModeratorInitPrompt({ topic, goal, deliberants, moderatorLabel }) {
  const roster = deliberants.map((d) => `- ${d.agentLabel || d.agentId}（身份: ${d.roleLabel || d.role}）`).join('\n');
  return [
    '【QiziShell 会议模式 · 主持任务】',
    '你是本次会议主持。硬约束：不发表个人意见；只做派发、总结、收尾。',
    '',
    `议题：${topic}`,
    goal ? `期望结论方向：${goal}` : '',
    '',
    '参与议事 Agent：',
    roster,
    '',
    '请用 JSON 回复（不要 markdown 包裹以外的多余文字）：',
    '{',
    '  "type": "meeting_open",',
    '  "topic": "...重复议题...",',
    '  "roster": ["agentId:roleLabel", ...],',
    '  "opening": "向老大宣布议题与身份分配（简短）"',
    '}',
  ].filter(Boolean).join('\n');
}

function buildModeratorDispatchPrompt({
  round,
  phase,
  topic,
  target,
  deliberants,
  summaries = {},
}) {
  const roster = deliberants.map((d) => `${d.agentLabel || d.agentId}(${d.roleLabel || d.role})`).join('、');
  return [
    '【QiziShell 会议模式 · 主持派发】',
    `第 ${round} 轮 · ${phase === 'feedback' ? '反馈再论' : '首轮论述'}阶段`,
    `议题：${topic}`,
    `议事成员：${roster}`,
    '',
    `请指定 ${target.agentLabel || target.agentId}（身份: ${target.roleLabel || target.role}）发言。`,
    '输出 JSON：',
    '{',
    '  "type": "dispatch",',
    `  "round": ${round},`,
    `  "phase": "${phase}",`,
    `  "target_agent_id": "${target.agentId}",`,
    `  "target_role": "${target.role}",`,
    '  "instruction": "给该 agent 的派发说明（强调其身份，禁止越界）"',
    summaries.round_1_summary ? `\n已有第1轮总结（仅供你参考，勿全文转发给议事者原文）：\n${summaries.round_1_summary}` : '',
    summaries.round_2_summary ? `\n已有第2轮总结：\n${summaries.round_2_summary}` : '',
  ].filter(Boolean).join('\n');
}

function buildDeliberantPrompt({
  round,
  phase,
  topic,
  role,
  roleLabel,
  instruction,
  context = {},
}) {
  const ctxLines = [];
  if (context.round_1_summary) ctxLines.push(`第1轮主持总结：\n${context.round_1_summary}`);
  if (context.round_2_summary) ctxLines.push(`第2轮主持总结：\n${context.round_2_summary}`);
  return [
    '【QiziShell 会议模式 · 议事发言】',
    '硬约束：只从自身身份视角发言一次；不得评论其他 agent；不得看到其他 agent 原文。',
    '',
    `议题：${topic}`,
    `你的身份(role)：${role}`,
    `身份说明：${roleLabel || role}`,
    `轮次：第 ${round} 轮 · ${phase === 'feedback' ? '反馈再论' : '论述'}`,
    '',
    instruction ? `主持指令：${instruction}` : '',
    ctxLines.length ? `\n【你可见的上下文（仅主持总结）】\n${ctxLines.join('\n\n')}` : '',
    '',
    '请严格输出 JSON（不要其他文字）：',
    '{',
    `  "role": "${role}",`,
    '  "perspective_check": "本次发言我严格在以下范围内:...",',
    '  "content": "完整论述（500字内）",',
    '  "out_of_scope_intent": ["我注意到X,但故意不展开,因为不在我身份内"]',
    '}',
  ].filter(Boolean).join('\n');
}

function buildModeratorRoundSummaryPrompt({
  round,
  topic,
  speeches,
  finalRound = false,
}) {
  const body = speeches.map((s) => (
    `[${s.agentLabel || s.agentId} / ${s.role}]\n${s.content}`
  )).join('\n\n');
  return [
    '【QiziShell 会议模式 · 主持总结】',
    `请整合第 ${round} 轮发言，提取共识与分歧。${finalRound ? '这是最终总结，必须指定 assignee（agentId）。' : ''}`,
    `议题：${topic}`,
    '',
    '本轮发言（仅主持可见原文）：',
    body,
    '',
    '输出 JSON：',
    '{',
    '  "type": "round_summary",',
    `  "round": ${round},`,
    '  "summary": "完整总结",',
    '  "consensus": "共识点",',
    '  "disagreements": "分歧点",',
    finalRound ? '  "assignee": "agentId",' : '',
    finalRound ? '  "conclusion": "最终结论",' : '',
    '}',
  ].filter(Boolean).join('\n');
}

function buildExecDispatchPrompt({ topic, summary, assigneeLabel, assigneeId }) {
  return [
    '【QiziShell 会议模式 · 执行派活】',
    `议题：${topic}`,
    `你被指定为执行人（${assigneeLabel || assigneeId}）。`,
    '',
    '会议最终总结：',
    summary,
    '',
    '请确认接收并开始执行。输出 JSON：',
    '{',
    '  "type": "exec_ack",',
    `  "assignee": "${assigneeId}",`,
    '  "ack": "确认接收",',
    '  "plan": "执行计划（简短）"',
    '}',
  ].join('\n');
}

function buildDeliberantRetryPrompt(reason) {
  return `上次回复不符合会议协议：${reason}。请仅输出符合规范的 JSON，不要其他文字。`;
}

module.exports = {
  MEETING_A2A_NAMESPACE,
  MEETING_ID_PREFIX,
  MEETING_STATES,
  MAX_JSON_RETRIES,
  MEETING_PARTICIPANT_SOFT_CHARS,
  MEETING_PARTICIPANT_HARD_CHARS,
  MEETING_MODERATOR_SOFT_CHARS,
  MEETING_MODERATOR_HARD_CHARS,
  MEETING_MODERATOR_SUMMARY_SOFT_CHARS,
  MEETING_MODERATOR_SUMMARY_HARD_CHARS,
  MEETING_MODERATOR_FINAL_SOFT_CHARS,
  MEETING_MODERATOR_FINAL_HARD_CHARS,
  MEETING_MODERATOR_MAX_CHARS,
  MEETING_PARTICIPANT_MAX_CHARS,
  MEETING_TRANSCRIPT_MSG_CHARS,
  MEETING_TRANSCRIPT_TOTAL_CHARS,
  normalizeRoundCount,
  roundCountLabel,
  meetingSpeechGuidance,
  meetingSummaryGuidance,
  capMeetingSpeech,
  truncateMeetingSpeech,
  computeMaxRelayTurns,
  resolveRosterLabel,
  buildMeetingSessionKey,
  isMeetingA2ASessionKey,
  isMeetingGroupSessionKey,
  buildParticipantGroupPrompt,
  MEETING_ADJOURN_KEYWORD,
  hasMeetingAdjournedMarker,
  meetingAdjournInstruction,
  isMeetingCompleteText,
  isMeetingClosingMessage,
  isModeratorPostCloseStub,
  buildModeratorBriefingMessage,
  buildModeratorSpeakNowMessage,
  buildModeratorOpeningPrompt,
  buildModeratorSummaryPrompt,
  buildParticipantFirstPrompt,
  buildParticipantFollowPrompt,
  buildParticipantRepickPrompt,
  buildPriorTopicLinesForParticipant,
  parseRepeatAgentIds,
  stripMeetingAdjournedLine,
  buildMeetingRequirementSections,
  buildPriorTopicsSection,
  extractMeetingFinalSummaryText,
  extractJsonFromText,
  validateDeliberantOutput,
  validateModeratorSummary,
  buildModeratorInitPrompt,
  buildModeratorDispatchPrompt,
  buildDeliberantPrompt,
  buildModeratorRoundSummaryPrompt,
  buildExecDispatchPrompt,
  buildDeliberantRetryPrompt,
};
