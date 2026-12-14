#!/usr/bin/env node
/**
 * 会议 relay 决策 smoke test（不连 Gateway、不跑 Agent）
 *
 *   npm run test:meeting-relay
 *
 * 验证系统按名单派发，第二轮 prompt 只带增量。
 */
const { createMeetingTranscript } = require('../meeting-transcript');
const {
  startMeetingGroupRelay,
  planMeeting,
  buildDelta,
} = require('../meeting-group');
const {
  hasMeetingAdjournedMarker,
  extractMeetingFinalSummaryText,
  computeMaxRelayTurns,
  buildMeetingRequirementSections,
  buildModeratorBriefingMessage,
  buildModeratorSpeakNowMessage,
  buildParticipantGroupPrompt,
  parseRepeatAgentIds,
} = require('../meeting-protocol');
const {
  parseMeetingRequirementSections,
  buildMeetingPresetMarkdown,
  presetFromMarkdown,
  unsavedMeetingParameters,
} = require('../meeting-preset-doc');

const MOD = 'qi_zi';
const roster = [
  { agentId: 'nai_pang', label: '奈胖' },
  { agentId: 'mo_bao', label: '墨宝' },
];

function mod(text) {
  return { who: 'me', speakerAgentId: MOD, text, speakerLabel: '启孜' };
}

function participant(agentId, text) {
  return { who: 'them', speakerAgentId: agentId, text };
}

function sectionsFromGenerated(body) {
  const sections = {};
  for (const chunk of String(body || '').split(/\n(?=## )/)) {
    const match = /^## ([^\n]+)\n?([\s\S]*)$/.exec(chunk.trim());
    if (!match) continue;
    sections[match[1].trim()] = match[2].trim();
  }
  return sections;
}

function runCase(name, fn) {
  try {
    fn();
    console.log(`✓ ${name}`);
  } catch (err) {
    console.error(`✗ ${name}`);
    console.error(`  ${err.message}`);
    process.exitCode = 1;
  }
}

runCase('最终总结原文取收尾，不取第一轮共识', () => {
  const text = extractMeetingFinalSummaryText({
    moderatorAgentId: MOD,
    transcript: [
      mod('**共识**\n首选银轨小学'),
      mod('**最终总结**\n定为莱文\nmeeting adjourned'),
    ],
  });
  if (!text.includes('莱文')) throw new Error(`missing final pick: ${text}`);
  if (text.includes('银轨')) throw new Error(`picked round summary: ${text}`);
});

runCase('会议要求：当轮总结与最终总结各写一遍', () => {
  const body = buildMeetingRequirementSections();
  const ban = (body.match(/逐人复述谁说了什么/g) || []).length;
  if (ban !== 2) throw new Error(`禁止行出现 ${ban} 次，应为 2`);
  const roundHeading = (body.match(/\*\*当轮总结 = 只写结论/g) || []).length;
  const finalHeading = (body.match(/\*\*最终总结 = 只写结论/g) || []).length;
  if (roundHeading !== 1 || finalHeading !== 1) {
    throw new Error(`总结块重复：当轮 ${roundHeading}，最终 ${finalHeading}`);
  }
  if (body.includes('先读报告')) throw new Error('未填阅读报告时不应要求先读');
});

runCase('阅读报告写进主持与议事要求', () => {
  const path = '/srv/reports/weekly.md';
  const body = buildMeetingRequirementSections(path);
  for (const title of ['主持启动任务书', '主持过程中的要求', '议事发言要求']) {
    const chunk = (body.split(`## ${title}\n`)[1] || '').split('\n## ')[0];
    if (!chunk.includes('首次发言前读一次全文')) throw new Error(`${title} 缺少强制阅读`);
    if (!chunk.includes(path)) throw new Error(`${title} 缺少路径`);
    if (!chunk.includes('不要重复读取')) throw new Error(`${title} 缺少不要重复读取`);
  }
  if (!body.includes('## 阅读报告')) throw new Error('缺少阅读报告章节');
  const count = (sectionsFromGenerated(body)['主持启动任务书'].match(/首次发言前读一次全文/g) || []).length;
  if (count !== 1) throw new Error(`强制阅读被写了 ${count} 次`);
});

runCase('开会时不把文件里没有的阅读报告临时补上', () => {
  const sections = sectionsFromGenerated(buildMeetingRequirementSections());
  const path = '/srv/reports/old.md';
  const message = buildModeratorBriefingMessage({
    topic: 't',
    draft: '底稿',
    goal: '',
    readingReport: path,
    moderator: { agentId: 'qi_zi', label: '启孜' },
    participants: [{ agentId: 'mo_bao', label: '墨宝' }],
    requirements: sections,
  });
  if (message.includes('先读报告') || message.includes(path)) {
    throw new Error('未写入文件的阅读报告被临时拼进了任务书');
  }
  const saved = sectionsFromGenerated(buildMeetingRequirementSections(path));
  const fromFile = buildModeratorBriefingMessage({
    topic: 't',
    draft: '底稿',
    readingReport: '',
    moderator: { agentId: 'qi_zi', label: '启孜' },
    participants: [{ agentId: 'mo_bao', label: '墨宝' }],
    requirements: saved,
  });
  if (!fromFile.includes('首次发言前读一次全文') || !fromFile.includes(path)) {
    throw new Error('已保存的强制阅读没有随任务书原文发出');
  }
  const participant = buildParticipantGroupPrompt({
    topic: 't',
    draft: '底稿',
    agentId: 'mo_bao',
    agentLabel: '墨宝',
    instruction: '请发言',
    transcript: '',
    groupSessionKey: 'agent:mo_bao:a2a:qizi-x',
    readingReport: '',
    requirements: saved,
  });
  if (!participant.includes('首次发言前读一次全文') || !participant.includes(path)) {
    throw new Error('已保存的强制阅读没有随议事要求原文发出');
  }
});

runCase('会议参数完整写入 OpenClaw 文件并可读回', () => {
  const draft = '## 素材标题\n## 篇幅与收尾\n这是底稿里的标题，不是会议要求';
  const markdown = buildMeetingPresetMarkdown({
    topic: '口播',
    goal: '改口径',
    draft,
    readingReport: '/srv/reports/weekly.md',
    moderatorAgentId: 'qi_zi',
    moderatorLabel: '启孜',
    participantAgentIds: ['mo_bao'],
    participantLabels: ['墨宝'],
    postMeetingExecAgentId: 'nai_pang',
    postMeetingExecLabel: '奶胖',
    roundCount: 2,
    noRepeatPastTopics: true,
    savedAtMs: Date.parse('2026-10-27T00:00:00.000Z'),
  });
  for (const line of [
    '议题：口播',
    '期望结论方向：改口径',
    '阅读报告：/srv/reports/weekly.md',
    '主持：启孜（qi_zi）',
    '墨宝（mo_bao），派发时写 @mo_bao，不要写 @墨宝',
    '会后接收：奶胖（nai_pang）',
    '讨论轮次：2',
    '不可与近 7 天旧题重复：是',
    'rulesVersion: 1',
    draft,
  ]) {
    if (!markdown.includes(line)) throw new Error(`文件缺少：${line}`);
  }
  const preset = presetFromMarkdown(markdown, 'mtest');
  if (!preset) throw new Error('文件无法读回');
  if (preset.draft !== draft) throw new Error('讨论底稿没有原样读回');
  if (preset.participantLabels[0] !== '墨宝') throw new Error('议事名字没有读回');
  if (preset.postMeetingExecLabel !== '奶胖') throw new Error('会后接收人名字没有读回');
  if (preset.readingReport !== '/srv/reports/weekly.md') throw new Error('阅读报告没有读回');
  if (markdown.includes('## 主持启动任务书') || markdown.includes('## 篇幅与收尾\n- 议事建议')) {
    throw new Error('生成的规则被写进了预设文件');
  }
  const parsed = parseMeetingRequirementSections(markdown);
  if (!parsed.ok) throw new Error(parsed.error || '预设无法解析');
  if (parsed.customRequirements) throw new Error('底稿标题被当成了自定义要求');
  const withCustom = buildMeetingPresetMarkdown({
    topic: '口播',
    moderatorAgentId: 'qi_zi',
    participantAgentIds: ['mo_bao'],
    customRequirements: '收尾时先写结论',
    roundCount: 2,
  });
  const customPreset = presetFromMarkdown(withCustom, 'mcustom');
  if (customPreset.customRequirements !== '收尾时先写结论') throw new Error('自定义要求没有读回');
  const oldFile = '---\ntopic: "旧会"\nmoderatorAgentId: "qi_zi"\nroundCount: 2\n---\n# 旧会\n## 讨论底稿\n底稿\n';
  const oldParsed = parseMeetingRequirementSections(oldFile);
  if (!oldParsed.ok) throw new Error(oldParsed.error || '旧预设缺少规则段时报错了');
  const empty = buildMeetingPresetMarkdown({
    topic: '空参数',
    moderatorAgentId: 'qi_zi',
    participantAgentIds: ['mo_bao'],
    roundCount: 2,
  });
  if (!empty.includes('阅读报告：无') || !empty.includes('期望结论方向：无') || !empty.includes('会后接收：无')) {
    throw new Error('空参数被省略了');
  }
});

runCase('开始会议临时附上本次底稿和已保存底稿', () => {
  const message = buildModeratorBriefingMessage({
    topic: 't',
    draft: '今天的新素材',
    savedDraft: '上次保存的底稿',
    moderator: { agentId: 'qi_zi', label: '启孜' },
    participants: [{ agentId: 'mo_bao', label: '墨宝' }],
    requirements: sectionsFromGenerated(buildMeetingRequirementSections()),
  });
  if (!message.includes('## 本次讨论底稿') || !message.includes('今天的新素材')) {
    throw new Error('本次底稿没有附上');
  }
  if (!message.includes('## 已保存的讨论底稿') || !message.includes('上次保存的底稿')) {
    throw new Error('已保存的底稿没有附上');
  }
  const same = buildModeratorBriefingMessage({
    topic: 't',
    draft: '同一份',
    savedDraft: '同一份',
    moderator: { agentId: 'qi_zi', label: '启孜' },
    participants: [{ agentId: 'mo_bao', label: '墨宝' }],
    requirements: sectionsFromGenerated(buildMeetingRequirementSections()),
  });
  if (same.includes('## 已保存的讨论底稿')) throw new Error('相同底稿被附了两遍');
});

runCase('任务书要求主持立刻开口，不要先查系统', () => {
  const message = buildModeratorBriefingMessage({
    topic: 't',
    draft: '底稿',
    moderator: { agentId: 'qi_zi', label: '启孜' },
    participants: [{ agentId: 'mo_bao', label: '墨宝' }],
    requirements: sectionsFromGenerated(buildMeetingRequirementSections()),
  });
  if (!message.includes('不要调用 exec')) throw new Error('任务书没有禁止工具');
  if (!message.includes('不要先调用工具')) throw new Error('任务书结尾没有要求立刻开口');
  if (message.includes('先读报告')) throw new Error('没填阅读报告时不应出现先读报告');
  const nudge = buildModeratorSpeakNowMessage([{ agentId: 'mo_bao', label: '墨宝' }]);
  if (!nudge.includes('@mo_bao') || !nudge.includes('不要再调用任何工具')) {
    throw new Error('口头提醒没有指向第一位议事');
  }
});

runCase('只有和已保存文件不一致时才算临时会议', () => {
  const preset = {
    goal: '改口径',
    readingReport: '',
    moderatorAgentId: 'qi_zi',
    postMeetingExecAgentId: '',
    roundCount: 2,
    noRepeatPastTopics: false,
    participantAgentIds: ['mo_bao'],
  };
  const form = {
    goal: '改口径',
    readingReport: '',
    moderatorAgentId: 'qi_zi',
    postMeetingExecAgentId: '',
    roundCount: 2,
    noRepeatPastTopics: false,
    participantAgentIds: ['mo_bao'],
    draft: '这次的新底稿',
  };
  if (unsavedMeetingParameters(form, preset).length !== 0) {
    throw new Error('底稿不同不应要求重存');
  }
  const drifted = unsavedMeetingParameters({ ...form, goal: '另一方向' }, preset);
  if (!drifted.includes('期望结论方向')) throw new Error(`未发现改过的参数：${drifted.join(',')}`);
});

function relayConfig(extra = {}) {
  return {
    topic: '选题',
    draft: '底稿正文',
    moderatorAgentId: MOD,
    moderatorLabel: '启孜',
    participantAgentIds: ['nai_pang', 'mo_bao'],
    participantLabels: ['奈胖', '墨宝'],
    roundCount: 2,
    meetingRequirements: { rulesVersion: 1 },
    agentCatalog: [
      { id: MOD, label: '启孜', emoji: '🦞', avatarDataUrl: 'data:image/png;base64,aaaa' },
      { id: 'nai_pang', label: '奈胖', emoji: '🐼', avatarDataUrl: 'data:image/png;base64,bbbb' },
    ],
    ...extra,
  };
}

runCase('散会口令：反引号、加粗、句号、前文解释都能识别', () => {
  const samples = [
    '说明\n`meeting adjourned`',
    '**meeting adjourned**',
    'meeting adjourned。',
    '按规则末行写 meeting adjourned\nmeeting adjourned',
  ];
  for (const sample of samples) {
    if (!hasMeetingAdjournedMarker(sample)) throw new Error(`未识别：${sample}`);
  }
  if (hasMeetingAdjournedMarker('meeting adjourned\n后面还有一句')) {
    throw new Error('口令不在末行时不应识别');
  }
});

runCase('relay 上限按轮次和人数，不再保底 120', () => {
  const max = computeMaxRelayTurns({
    roundCount: 2,
    participantAgentIds: ['a', 'b', 'c', 'd'],
  });
  if (max !== 34) throw new Error(`期望 34，实际 ${max}`);
});

runCase('prompt 不重复任务书', () => {
  const transcript = createMeetingTranscript({
    moderatorAgentId: MOD,
    moderatorLabel: '启孜',
  });
  transcript.appendBriefing('任务书很长，不要重复塞进 prompt');
  transcript.appendModerator('开场白');
  const prompt = transcript.formatForPrompt();
  if (prompt.includes('任务书很长')) throw new Error('任务书进了 prompt');
  if (!prompt.includes('开场白')) throw new Error('开场白丢失');
});

runCase('取消的会议不提取最终总结', () => {
  const text = extractMeetingFinalSummaryText({
    state: 'CANCELLED',
    moderatorAgentId: MOD,
    transcript: [mod('**结论** 采用方案 A\nmeeting adjourned')],
  });
  if (text) throw new Error('取消记录仍抽出了总结');
});

async function runRelayFlowCases() {
  function fakeMeeting(handlers = {}) {
    const prompts = [];
    return {
      prompts,
      deps: {
        isCancelled: handlers.isCancelled || (() => false),
        onEvent: handlers.onEvent || (() => {}),
        saveRecord: async (record) => record.id,
        onRelayReady: handlers.onRelayReady,
        chatTurn: async (sessionKey, message) => {
          prompts.push({ sessionKey, message, stream: false });
          if (handlers.participant) return handlers.participant(sessionKey, message, prompts);
          const id = sessionKey.split(':')[1];
          return { text: id + ' 的发言' };
        },
        chatTurnStream: async (sessionKey, message) => {
          prompts.push({ sessionKey, message, stream: true });
          if (handlers.moderator) return handlers.moderator(sessionKey, message, prompts);
          if (message.includes('最终总结')) {
            return { text: '最终总结\n**结论** 采用方案 A\n**分歧/风险** 无\n重复：无\nmeeting adjourned' };
          }
          if (message.includes('轮总结')) {
            return { text: '**共识** 继续\n**分歧** 无\n**下轮焦点** 收束\n重复：无' };
          }
          return { text: '大家好，议题和名单已经宣布。' };
        },
      },
    };
  }

  await runCaseAsync('4 人 2 轮：主持 3 次，议事 8 次，没有 nudge', async () => {
    const ids = ['a', 'b', 'c', 'd'];
    const fake = fakeMeeting();
    const result = await startMeetingGroupRelay(relayConfig({
      participantAgentIds: ids,
      participantLabels: ids,
      draft: '底稿独有句子XYZ',
    }), fake.deps);
    if (result.moderatorCalls !== 3) throw new Error('主持 ' + result.moderatorCalls);
    if (result.participantCalls !== 8) throw new Error('议事 ' + result.participantCalls);
    const modPrompts = result.prompts.filter((item) => item.role !== 'participant' && item.role !== 'repick');
    const partPrompts = result.prompts.filter((item) => item.role === 'participant' || item.role === 'repick');
    if (modPrompts.length !== 3 || partPrompts.length !== 8) {
      throw new Error('prompt 条数 ' + modPrompts.length + '/' + partPrompts.length);
    }
    const opening = modPrompts[0].text;
    if (!opening.includes('底稿独有句子XYZ') || !opening.includes('启动任务书')) {
      throw new Error('开场没有任务书');
    }
    for (const prompt of modPrompts.slice(1)) {
      if (prompt.text.includes('启动任务书') || prompt.text.includes('底稿独有句子XYZ')) {
        throw new Error('主持总结又带了任务书或底稿');
      }
    }
    const round2 = partPrompts.filter((item) => item.round === 2);
    if (round2.length !== 4) throw new Error('第 2 轮议事 ' + round2.length);
    for (const prompt of round2) {
      if (/讨论底稿|启动任务书|往期主题|## 议题/.test(prompt.text)) {
        throw new Error('第 2 轮议事 prompt 含有不该重复的内容');
      }
      const speech = prompt.text.split('【').slice(1).join('【');
      const overhead = prompt.chars - speech.length;
      if (overhead > 4000) throw new Error('第 2 轮 prompt 过长 ' + overhead);
      console.log('  第2轮议事 prompt', prompt.chars, '字');
    }
    for (const prompt of modPrompts) console.log('  主持 prompt', prompt.role, prompt.chars, '字');
    if (!result.record.transcript.some((item) => item.kind === 'final_summary')) {
      throw new Error('没有 final_summary');
    }
    if (result.record.transcript.some((item) => String(item.text || '').includes('avatarDataUrl'))) {
      throw new Error('记录里出现头像');
    }
  });

  await runCaseAsync('不重复：点名后每人只重选一次', async () => {
    let roundSummaries = 0;
    const fake = fakeMeeting({
      moderator: (_key, message) => {
        if (message.includes('最终总结')) {
          return { text: '最终总结\n**结论** 采用新题\n**分歧/风险** 无\n重复：无' };
        }
        if (message.includes('轮总结')) {
          roundSummaries += 1;
          if (roundSummaries === 1) {
            return { text: '**共识** 先记下\n**分歧** 无\n**下轮焦点** 换题\n重复：nai_pang' };
          }
          return { text: '**共识** 已换\n**分歧** 无\n**下轮焦点** 收束\n重复：无' };
        }
        return { text: '开场。' };
      },
    });
    const result = await startMeetingGroupRelay(relayConfig({
      noRepeatPastTopics: true,
      priorTopicSummaries: [{ finishedAt: '2026-12-01T00:00:00.000Z', finalSummary: '旧题：银轨小学' }],
    }), fake.deps);
    const repicks = result.prompts.filter((item) => item.role === 'repick');
    if (repicks.length !== 1 || !repicks[0].sessionKey.includes('nai_pang')) {
      throw new Error('重选次数 ' + repicks.length);
    }
    if (result.participantCalls !== 5) throw new Error('议事调用 ' + result.participantCalls);
  });

  await runCaseAsync('议事失败会用同一段 prompt 再试一次', async () => {
    const seen = new Map();
    const fake = fakeMeeting({
      participant: (sessionKey, message) => {
        const count = (seen.get(sessionKey) || 0) + 1;
        seen.set(sessionKey, count);
        if (sessionKey.includes('nai_pang') && count === 1) return { text: '' };
        return { text: '补上的发言' };
      },
    });
    const result = await startMeetingGroupRelay(relayConfig(), fake.deps);
    const nai = result.prompts.filter((item) => item.sessionKey.includes('nai_pang') && item.role === 'participant');
    if (nai.length !== 3) throw new Error('奈胖调用 ' + nai.length + '，第 1 轮应含 1 次重试');
    if (nai[0].text !== nai[1].text) throw new Error('重试用了不同 prompt');
    if (result.record.transcript.some((item) => item.kind === 'system' && item.text.includes('奈胖'))) {
      throw new Error('重试成功后不应再记未发言');
    }
  });

  await runCaseAsync('取消会议不转发、不发 done', async () => {
    let cancel = false;
    const events = [];
    const result = await startMeetingGroupRelay(relayConfig(), {
      isCancelled: () => cancel,
      onEvent: (event) => events.push(event),
      saveRecord: async (record) => record.id,
      chatTurn: async () => ({ text: '不应执行' }),
      chatTurnStream: async () => {
        cancel = true;
        throw new Error('会议已取消');
      },
    });
    if (result.record.state !== 'CANCELLED') throw new Error(result.record.state);
    if (!events.some((event) => event.type === 'cancelled')) throw new Error('没有 cancelled');
    if (events.some((event) => event.type === 'done')) throw new Error('取消后仍 done');
    if (events.find((event) => event.type === 'cancelled')?.payload?.hasFinalSummary) {
      throw new Error('没有最终总结却允许转发');
    }
  });

  await runCaseAsync('老大插话只出现在下一次主持增量里', async () => {
    const fake = fakeMeeting({
      onRelayReady: (api) => api.appendOwnerNote('老大插话独有句子'),
    });
    const result = await startMeetingGroupRelay(relayConfig({ draft: '底稿独有句子XYZ' }), fake.deps);
    const summaries = result.prompts.filter((item) => item.role === 'round_summary' || item.role === 'final_summary');
    if (!summaries[0].text.includes('老大插话独有句子')) throw new Error('总结没有带上插话');
    if (summaries[0].text.includes('底稿独有句子XYZ')) throw new Error('总结又带了底稿');
    const participants = result.prompts.filter((item) => item.role === 'participant');
    if (participants.some((item) => item.text.includes('老大插话独有句子'))) {
      throw new Error('议事看到了老大插话');
    }
  });

  runCase('计划是开场、按名单发言、再总结', () => {
    const steps = planMeeting({
      roundCount: 2,
      participantAgentIds: ['nai_pang', 'mo_bao'],
      participantLabels: ['奈胖', '墨宝'],
    });
    const types = steps.map((step) => step.type).join(',');
    if (types !== 'opening,participant,participant,round_summary,participant,participant,final_summary') {
      throw new Error(types);
    }
  });

  runCase('重复行只认名单里的 agentId', () => {
    const ids = parseRepeatAgentIds('**共识** 无\n重复：nai_pang, 不存在, mo_bao', roster);
    if (ids.join(',') !== 'nai_pang,mo_bao') throw new Error(ids.join(','));
    if (parseRepeatAgentIds('重复：无', roster).length !== 0) throw new Error('无 应为空');
  });

  runCase('增量切片跳过任务书和其他议事原文', () => {
    const transcript = createMeetingTranscript({ moderatorAgentId: MOD, moderatorLabel: '启孜' });
    transcript.appendBriefing('任务书');
    transcript.appendModerator('开场', { kind: 'opening' });
    transcript.appendParticipant({ agentId: 'nai_pang', label: '奈胖', text: '奈胖原文' });
    transcript.appendModerator('总结', { kind: 'round_summary' });
    const sent = new Map([['agent:mo_bao:a2a:qizi-1', 2]]);
    const delta = buildDelta(transcript, 'agent:mo_bao:a2a:qizi-1', { agentId: 'mo_bao' }, sent);
    if (delta.text.includes('任务书') || delta.text.includes('奈胖原文') || delta.text.includes('开场')) {
      throw new Error(delta.text);
    }
    if (!delta.text.includes('总结')) throw new Error('没有总结');
  });
}

function runCaseAsync(name, fn) {
  return fn().then(() => {
    console.log(`✓ ${name}`);
  }).catch((err) => {
    console.error(`✗ ${name}`);
    console.error(`  ${err.message}`);
    process.exitCode = 1;
  });
}

runRelayFlowCases().then(() => {
  if (process.exitCode) {
    console.error('\nmeeting-relay-smoke FAILED');
    process.exit(1);
  }
  console.log('\nmeeting-relay-smoke OK');
});
