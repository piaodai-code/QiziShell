const crypto = require('crypto');
const { normalizeRoundCount } = require('./meeting-common');

const MEETING_RULES_VERSION = 1;

const PRESET_ID_RE = /^[a-z0-9][a-z0-9-]{0,80}$/;

function meetingPresetId(topic) {
  const key = String(topic || '').trim();
  const hex = crypto.createHash('sha256').update(key, 'utf8').digest('hex').slice(0, 32);
  return `m${hex}`;
}

function yamlScalar(value) {
  return JSON.stringify(String(value ?? ''));
}

function parseYamlScalar(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (text === 'null') return '';
  if (text.startsWith('"') && text.endsWith('"')) {
    try {
      return JSON.parse(text);
    } catch {
      return text.slice(1, -1);
    }
  }
  if (text.startsWith("'") && text.endsWith("'")) return text.slice(1, -1);
  if (/^-?\d+$/.test(text)) return Number(text);
  return text;
}

function yamlList(items) {
  const list = Array.isArray(items) ? items : [];
  if (!list.length) return '  []';
  return list.map((item) => `  - ${yamlScalar(item)}`).join('\n');
}

function shownOrNone(value) {
  const text = String(value || '').trim();
  return text || '无';
}

function buildMeetingPresetMarkdown(preset) {
  const topic = String(preset.topic || '').trim();
  const participants = Array.isArray(preset.participantAgentIds) ? preset.participantAgentIds : [];
  const participantLabels = participants.map((id, index) => {
    const label = Array.isArray(preset.participantLabels) ? preset.participantLabels[index] : '';
    return String(label || '').trim() || id;
  });
  const savedAt = new Date(preset.savedAtMs || Date.now()).toISOString();
  const goal = String(preset.goal || '').trim();
  const draft = String(preset.draft || '').trim();
  const readingReport = String(preset.readingReport || '').trim();
  const moderatorLabel = String(preset.moderatorLabel || '').trim();
  const moderatorAgentId = String(preset.moderatorAgentId || '').trim();
  const execId = String(preset.postMeetingExecAgentId || '').trim();
  const execLabel = String(preset.postMeetingExecLabel || '').trim();
  const roundCount = normalizeRoundCount(preset.roundCount);
  const customRequirements = String(preset.customRequirements || '').trim();
  const roster = participants.length
    ? participants.map((id, index) => {
      const label = participantLabels[index] || id;
      const avoid = label === id ? '' : `，不要写 @${label}`;
      return `  - ${label}（${id}），派发时写 @${id}${avoid}`;
    })
    : ['  - 无'];
  return [
    '---',
    `topic: ${yamlScalar(topic)}`,
    `goal: ${yamlScalar(goal)}`,
    `draft: ${yamlScalar(draft)}`,
    `readingReport: ${yamlScalar(readingReport)}`,
    `moderatorAgentId: ${yamlScalar(moderatorAgentId)}`,
    `moderatorLabel: ${yamlScalar(moderatorLabel)}`,
    'participantAgentIds:',
    yamlList(participants),
    'participantLabels:',
    yamlList(participantLabels),
    `postMeetingExecAgentId: ${yamlScalar(execId)}`,
    `postMeetingExecLabel: ${yamlScalar(execLabel)}`,
    `roundCount: ${roundCount}`,
    `noRepeatPastTopics: ${preset.noRepeatPastTopics ? 'true' : 'false'}`,
    `rulesVersion: ${MEETING_RULES_VERSION}`,
    `savedAt: ${yamlScalar(savedAt)}`,
    '---',
    '',
    `# ${topic}`,
    '',
    '## 会议参数',
    '',
    `- 议题：${topic}`,
    `- 期望结论方向：${shownOrNone(goal)}`,
    `- 阅读报告：${shownOrNone(readingReport)}`,
    `- 讨论底稿：${draft ? '见下一节「讨论底稿」全文' : '无'}`,
    `- 主持：${shownOrNone(moderatorLabel)}（${moderatorAgentId}）`,
    '- 议事：',
    ...roster,
    `- 会后接收：${execId ? `${execLabel || execId}（${execId}）` : '无'}`,
    `- 讨论轮次：${roundCount}`,
    `- 不可与近 7 天旧题重复：${preset.noRepeatPastTopics ? '是' : '否'}`,
    '',
    '## 讨论底稿',
    '',
    draft || '无',
    ...(customRequirements ? ['', '## 自定义要求', '', customRequirements] : []),
    '',
  ].join('\n');
}

function parseFrontMatter(markdown) {
  const match = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/.exec(String(markdown || ''));
  if (!match) return null;
  const data = {};
  const lines = match[1].split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    const found = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
    if (!found) {
      i += 1;
      continue;
    }
    const key = found[1];
    const rest = found[2];
    if (!rest && (key === 'participantAgentIds' || key === 'participantLabels')) {
      const items = [];
      i += 1;
      while (i < lines.length && /^\s+-\s+/.test(lines[i])) {
        const item = parseYamlScalar(lines[i].replace(/^\s+-\s+/, ''));
        if (item && item !== '[]') items.push(String(item));
        i += 1;
      }
      data[key] = items;
      continue;
    }
    data[key] = parseYamlScalar(rest);
    i += 1;
  }
  return data;
}

function presetFromMarkdown(markdown, id) {
  const data = parseFrontMatter(markdown);
  if (!data) return null;
  const topic = String(data.topic || '').trim();
  if (!topic) return null;
  const roundCount = Number(data.roundCount);
  const savedAt = String(data.savedAt || '').trim();
  const savedAtMs = Date.parse(savedAt);
  return {
    id: PRESET_ID_RE.test(String(id || '')) ? String(id) : meetingPresetId(topic),
    topic,
    goal: String(data.goal || '').trim(),
    readingReport: String(data.readingReport || '').trim(),
    draft: Object.prototype.hasOwnProperty.call(data, 'draft') ? String(data.draft ?? '') : null,
    moderatorAgentId: String(data.moderatorAgentId || '').trim(),
    moderatorLabel: String(data.moderatorLabel || '').trim(),
    participantAgentIds: Array.isArray(data.participantAgentIds)
      ? data.participantAgentIds.map((item) => String(item || '').trim()).filter(Boolean)
      : [],
    participantLabels: Array.isArray(data.participantLabels)
      ? data.participantLabels.map((item) => String(item || '').trim())
      : [],
    postMeetingExecAgentId: String(data.postMeetingExecAgentId || '').trim(),
    postMeetingExecLabel: String(data.postMeetingExecLabel || '').trim(),
    roundCount: normalizeRoundCount(roundCount),
    noRepeatPastTopics: data.noRepeatPastTopics === true,
    rulesVersion: Number(data.rulesVersion) || 0,
    customRequirements: extractCustomRequirements(markdown),
    savedAtMs: Number.isFinite(savedAtMs) ? savedAtMs : Date.now(),
  };
}

function customRequirementsForSave(raw, existingPreset) {
  if (raw && Object.prototype.hasOwnProperty.call(raw, 'customRequirements')) {
    return String(raw.customRequirements ?? '').trim();
  }
  return String(existingPreset?.customRequirements || '').trim();
}

function extractCustomRequirements(markdown) {
  const body = String(markdown || '').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, '');
  const marker = '\n## 自定义要求';
  const at = body.lastIndexOf(marker);
  if (at < 0) return '';
  const rest = body.slice(at + marker.length).replace(/^\r?\n/, '');
  return rest.trim();
}

function parseMeetingRequirementSections(markdown) {
  const source = String(markdown || '');
  if (!source.trim()) {
    return { ok: false, error: '未找到已保存的会议，请先保存再开始' };
  }
  return {
    ok: true,
    sections: {},
    customRequirements: extractCustomRequirements(source),
  };
}

function unsavedMeetingParameters(config, preset) {
  const drifted = [];
  const same = (label, left, right) => {
    if (String(left || '').trim() !== String(right || '').trim()) drifted.push(label);
  };
  same('期望结论方向', config?.goal, preset?.goal);
  same('阅读报告', config?.readingReport, preset?.readingReport);
  same('主持', config?.moderatorAgentId, preset?.moderatorAgentId);
  same('会后接收', config?.postMeetingExecAgentId, preset?.postMeetingExecAgentId);
  if (normalizeRoundCount(config?.roundCount) !== normalizeRoundCount(preset?.roundCount)) {
    drifted.push('讨论轮次');
  }
  if (Boolean(config?.noRepeatPastTopics) !== Boolean(preset?.noRepeatPastTopics)) {
    drifted.push('不可与往日主题重复');
  }
  const formIds = Array.isArray(config?.participantAgentIds)
    ? config.participantAgentIds.map((id) => String(id || '').trim()).filter(Boolean)
    : [];
  if (formIds.join('\n') !== (preset?.participantAgentIds || []).join('\n')) drifted.push('议事 Agent');
  return drifted;
}

module.exports = {
  PRESET_ID_RE,
  MEETING_RULES_VERSION,
  meetingPresetId,
  buildMeetingPresetMarkdown,
  customRequirementsForSave,
  presetFromMarkdown,
  parseMeetingRequirementSections,
  unsavedMeetingParameters,
};
