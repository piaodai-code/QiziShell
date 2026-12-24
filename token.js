const STACK = [
  { key: 'input', label: '输入', color: '#285d36' },
  { key: 'output', label: '输出', color: '#438c54' },
  { key: 'cacheRead', label: '缓存读取', color: '#8ecba0' },
  { key: 'cacheWrite', label: '缓存写入', color: '#c7e5ce' },
];
const MODEL_COLORS = ['#60bb78', '#61b957', '#489b59', '#3d8f52', '#7dcea0', '#2f7a45', '#4c9b62', '#285d36'];

const dailyChart = document.getElementById('daily-chart');
const modelList = document.getElementById('model-list');
const tip = document.getElementById('tip');
const statusEl = document.getElementById('status');

let dailyDays = 7;
let modelDays = 1;
let dailyRange = null;
let modelRange = null;
let agents = [];
let selectedAgents = new Set();
let agentTimer = 0;
let report = null;
let calTarget = '';
let calYear = 0;
let calMonth = 0;
let calStart = '';
let calEnd = '';
let queryGen = 0;
let partialTries = 0;
let dailyHits = [];
let modelHits = [];
const countdownState = { daily: null, model: null };

function exact(value) {
  return Math.round(Number(value) || 0).toLocaleString('zh-CN');
}

function compact(value) {
  const n = Number(value) || 0;
  const trim = (text) => text.replace(/\.0$/, '');
  if (n >= 1e8) return `${trim((n / 1e8).toFixed(2))}亿`;
  if (n >= 1e4) return `${trim((n / 1e4).toFixed(1))}万`;
  return exact(n);
}

function dayTotal(day) {
  return STACK.reduce((sum, part) => sum + (Number(day[part.key]) || 0), 0);
}

function shortDate(ymd) {
  const [, month, day] = String(ymd).split('-');
  return `${Number(month)}/${Number(day)}`;
}

function rangeText(start, end) {
  if (!start) return '';
  if (start === end) return shortDate(start);
  return `${shortDate(start)} – ${shortDate(end)}`;
}

function niceMax(value) {
  if (value <= 0) return 1;
  const exp = 10 ** Math.floor(Math.log10(value));
  const fraction = value / exp;
  const nice = fraction <= 1 ? 1 : fraction <= 2 ? 2 : fraction <= 5 ? 5 : 10;
  return nice * exp;
}

function modelColor(index) {
  return MODEL_COLORS[index % MODEL_COLORS.length];
}

function showStatus(text) {
  statusEl.hidden = !text;
  statusEl.textContent = text || '';
}

function showCountdown(which) {
  const el = document.getElementById(`${which}-countdown`);
  el.hidden = false;
  if (countdownState[which]) return;
  let left = 12;
  const tick = () => {
    el.textContent = left <= 1 ? '正在计算 · 快好了' : `正在计算 · 约 ${Math.ceil(left)} 秒`;
    left = left > 4 ? left - 1 : Math.max(1, left - 0.35);
  };
  tick();
  countdownState[which] = setInterval(tick, 800);
}

function hideCountdown(which) {
  clearInterval(countdownState[which]);
  countdownState[which] = null;
  document.getElementById(`${which}-countdown`).hidden = true;
}

let activeTipKey = '';
let tipWidth = 0;
let tipHeight = 0;

function hideTip() {
  tip.hidden = true;
  activeTipKey = '';
}

function placeTip(event, key, title, lines) {
  if (key !== activeTipKey || tip.hidden) {
    tip.replaceChildren();
    const heading = document.createElement('b');
    heading.textContent = title;
    tip.append(heading);
    for (const line of lines) {
      const row = document.createElement('div');
      row.textContent = line;
      tip.append(row);
    }
    tip.hidden = false;
    activeTipKey = key;
    tipWidth = tip.offsetWidth;
    tipHeight = tip.offsetHeight;
  }
  const pad = 12;
  let x = event.clientX + 14;
  let y = event.clientY + 16;
  if (x + tipWidth > window.innerWidth - pad) x = event.clientX - tipWidth - 10;
  if (y + tipHeight > window.innerHeight - pad) y = event.clientY - tipHeight - 10;
  tip.style.left = `${Math.max(pad, x)}px`;
  tip.style.top = `${Math.max(pad, y)}px`;
}

function labeledIndexes(count) {
  const labels = Math.min(count <= 12 ? count : 6, count);
  const indexes = new Set();
  for (let i = 0; i < labels; i += 1) {
    indexes.add(labels === 1 ? 0 : Math.round((i * (count - 1)) / (labels - 1)));
  }
  return indexes;
}

function renderDailyLegend() {
  const root = document.getElementById('daily-legend');
  root.replaceChildren();
  for (const part of STACK) {
    const row = document.createElement('span');
    row.className = 'swatch';
    const swatch = document.createElement('i');
    swatch.style.background = part.color;
    const label = document.createElement('span');
    label.textContent = part.label;
    row.append(swatch, label);
    root.append(row);
  }
}

function drawDaily() {
  const days = report?.daily?.days || [];
  dailyChart.replaceChildren();
  dailyHits = [];
  if (!days.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = '这段时间没有用量';
    dailyChart.append(empty);
    return;
  }
  const max = niceMax(Math.max(...days.map(dayTotal), 0));
  const labels = labeledIndexes(days.length);
  for (const step of [1, 0.5, 0]) {
    const label = document.createElement('div');
    label.className = 'y-label';
    label.style.top = `${22 + 208 * (1 - step)}px`;
    label.textContent = compact(max * step);
    dailyChart.append(label);
  }
  const plot = document.createElement('div');
  plot.className = 'plot';
  for (let i = 0; i < 4; i += 1) {
    const line = document.createElement('i');
    line.className = 'gridline';
    plot.append(line);
  }
  const bars = document.createElement('div');
  bars.className = 'bars';
  bars.style.gridTemplateColumns = `repeat(${days.length}, minmax(0, 1fr))`;
  bars.style.gap = days.length > 40 ? '1px' : '4px';
  days.forEach((day, index) => {
    const total = dayTotal(day);
    const col = document.createElement('div');
    col.className = 'bar-col';
    col.dataset.index = String(index);
    const bar = document.createElement('div');
    bar.className = 'bar';
    bar.style.height = `${total ? Math.max(2, (total / max) * 100) : 0}%`;
    for (const part of STACK) {
      const seg = document.createElement('i');
      seg.className = `bar-seg ${part.key}`;
      seg.style.height = `${total ? ((Number(day[part.key]) || 0) / total) * 100 : 0}%`;
      bar.append(seg);
    }
    const date = document.createElement('span');
    date.className = 'bar-date';
    if (labels.has(index)) date.textContent = shortDate(day.date);
    col.append(bar, date);
    bars.append(col);
    dailyHits.push({ day });
  });
  dailyChart.append(plot, bars);
  updateDailyBarMaxWidth();
}

function updateDailyBarMaxWidth() {
  const bars = dailyChart.querySelector('.bars');
  if (!bars) return;
  const rowWidth = bars.clientWidth;
  if (!rowWidth) return;
  const sevenColumn = (rowWidth - 4 * 6) / 7;
  const maxBar = Math.max(1, sevenColumn / 2);
  bars.style.setProperty('--bar-max-width', `${maxBar}px`);
}

function drawModels() {
  const models = report?.models?.models || [];
  modelList.replaceChildren();
  modelHits = [];
  if (!models.length) {
    const empty = document.createElement('p');
    empty.className = 'empty';
    empty.textContent = '这段时间没有用量';
    modelList.append(empty);
    return;
  }
  const max = Math.max(...models.map((row) => row.total), 1);
  models.forEach((row, index) => {
    const color = modelColor(index);
    const line = document.createElement('div');
    line.className = 'model-row';
    line.dataset.index = String(index);
    const name = document.createElement('span');
    name.className = 'model-name';
    name.textContent = row.name;
    name.title = row.name;
    const track = document.createElement('div');
    track.className = 'model-track';
    const bar = document.createElement('div');
    bar.className = 'model-bar';
    bar.style.width = `${Math.max(2, (row.total / max) * 100)}%`;
    bar.style.background = color;
    track.append(bar);
    line.append(name, track);
    modelList.append(line);
    modelHits.push({ row, color });
  });
}

function providerTraffic(days) {
  let input = 0;
  let output = 0;
  for (const day of days || []) {
    input += (Number(day.input) || 0) + (Number(day.cacheRead) || 0) + (Number(day.cacheWrite) || 0);
    output += Number(day.output) || 0;
  }
  return { input, output };
}

function render() {
  if (!report) return;
  hideTip();
  const traffic = providerTraffic(report.daily.days);
  document.getElementById('stat-input').textContent = compact(traffic.input);
  document.getElementById('stat-output').textContent = compact(traffic.output);
  document.getElementById('stat-requests').textContent = exact(report.daily.requests);
  document.getElementById('stat-input').title = exact(traffic.input);
  document.getElementById('stat-output').title = exact(traffic.output);
  document.getElementById('daily-range').textContent = rangeText(report.daily.start, report.daily.end);
  document.getElementById('model-range').textContent = rangeText(report.models.start, report.models.end);
  drawDaily();
  drawModels();
}

let heat = null;
let heatGen = 0;
let heatTries = 0;
const heatCells = new Map();

function padDate(ymd) {
  const [, month, day] = String(ymd).split('-');
  return `${month}/${day}`;
}

function utcDay(ymd) {
  const [year, month, day] = String(ymd).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function addUtcDays(ymd, delta) {
  const date = utcDay(ymd);
  date.setUTCDate(date.getUTCDate() + delta);
  return date.toISOString().slice(0, 10);
}

function mondayOnOrBefore(ymd) {
  const dow = utcDay(ymd).getUTCDay();
  return addUtcDays(ymd, dow === 0 ? -6 : 1 - dow);
}

function heatCuts(values) {
  const positive = values.filter((value) => value > 0).sort((a, b) => a - b);
  if (!positive.length) return null;
  const pick = (portion) => {
    const index = (positive.length - 1) * portion;
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    return positive[lower] + (positive[upper] - positive[lower]) * (index - lower);
  };
  return [pick(0.25), pick(0.5), pick(0.75)];
}

function heatLevel(value, cuts) {
  if (!(value > 0) || !cuts) return 0;
  if (value <= cuts[0]) return 1;
  if (value <= cuts[1]) return 2;
  if (value <= cuts[2]) return 3;
  return 4;
}

function renderHeat() {
  hideTip();
  const root = document.getElementById('heat-cal');
  root.replaceChildren();
  heatCells.clear();
  if (!heat?.days?.length) {
    document.getElementById('heat-span').textContent = '';
    return;
  }
  document.getElementById('heat-span').textContent = `${padDate(heat.start)}–${padDate(heat.end)}`;
  document.getElementById('heat-total').textContent = compact(heat.total);
  document.getElementById('heat-peak').textContent = compact(heat.peak);
  document.getElementById('heat-active').textContent = exact(heat.active);
  document.getElementById('heat-total').title = exact(heat.total);
  document.getElementById('heat-peak').title = exact(heat.peak);

  const byDate = new Map(heat.days.map((day) => [day.date, Number(day.total) || 0]));
  const cuts = heatCuts([...byDate.values()]);
  const weeks = [];
  for (let cursor = mondayOnOrBefore(heat.start); cursor <= heat.end && weeks.length < 40; cursor = addUtcDays(cursor, 7)) {
    const days = [];
    for (let i = 0; i < 7; i += 1) days.push(addUtcDays(cursor, i));
    weeks.push(days);
  }

  const columns = `repeat(${weeks.length}, minmax(0, 1fr))`;
  const months = document.createElement('div');
  months.className = 'heat-months';
  months.style.gridTemplateColumns = columns;
  let labeled = '';
  weeks.forEach((days, index) => {
    const mark = document.createElement('span');
    const inRange = days.filter((date) => date >= heat.start && date <= heat.end);
    const firstOfMonth = inRange.find((date) => date.slice(8) === '01');
    const source = firstOfMonth || (index === 0 ? inRange[0] : '');
    if (source) {
      const label = `${Number(source.slice(5, 7))}月`;
      if (label !== labeled) {
        mark.textContent = label;
        labeled = label;
      }
    }
    months.append(mark);
  });

  const dows = document.createElement('div');
  dows.className = 'heat-dows';
  for (const name of ['一', '二', '三', '四', '五', '六', '日']) {
    const row = document.createElement('span');
    row.textContent = name;
    dows.append(row);
  }

  const weekGrid = document.createElement('div');
  weekGrid.className = 'heat-weeks';
  weekGrid.style.gridTemplateColumns = columns;
  for (const days of weeks) {
    const col = document.createElement('div');
    col.className = 'heat-week';
    for (const date of days) {
      const cell = document.createElement('i');
      cell.className = 'heat-cell';
      if (date < heat.start || date > heat.end) {
        cell.classList.add('is-out');
      } else {
        const total = byDate.get(date) || 0;
        const level = heatLevel(total, cuts);
        if (level) cell.classList.add(`lv${level}`);
        cell.dataset.date = date;
        heatCells.set(date, total);
      }
      col.append(cell);
    }
    weekGrid.append(col);
  }

  const monthRow = document.createElement('div');
  monthRow.className = 'heat-months-row';
  const gutter = document.createElement('div');
  gutter.className = 'heat-gutter';
  monthRow.append(gutter, months);
  const rows = document.createElement('div');
  rows.className = 'heat-rows';
  rows.append(dows, weekGrid);
  root.append(monthRow, rows);
}

async function loadHeatmap(refresh, retry = false) {
  const gen = ++heatGen;
  if (!retry) heatTries = 0;
  const slow = window.setTimeout(() => {
    if (gen !== heatGen || heat) return;
    showCountdown('heat');
  }, 800);
  let result;
  try {
    result = await window.tokenUsage.heatmap({ agentIds: [], forceRefresh: refresh === true });
  } catch (err) {
    result = { ok: false, error: err?.message || '没有取到用量' };
  }
  window.clearTimeout(slow);
  if (gen !== heatGen) return;
  if (!result?.ok) {
    hideCountdown('heat');
    if (!heat) showStatus(result?.error || '没有取到用量');
    return;
  }
  heat = result.heat;
  renderHeat();
  hideCountdown('heat');
  if (heat?.partial && heatTries < 2) {
    heatTries += 1;
    window.setTimeout(() => {
      if (gen === heatGen) loadHeatmap(true, true);
    }, 4000);
  }
}

function markRanges() {
  for (const button of document.querySelectorAll('#daily-ranges button')) {
    const custom = button.dataset.custom === 'daily';
    const on = custom ? Boolean(dailyRange) : !dailyRange && Number(button.dataset.days) === dailyDays;
    button.classList.toggle('is-on', on);
  }
  for (const button of document.querySelectorAll('#model-ranges button')) {
    const custom = button.dataset.custom === 'model';
    const on = custom ? Boolean(modelRange) : !modelRange && Number(button.dataset.days) === modelDays;
    button.classList.toggle('is-on', on);
  }
}

function querySpec(days, range) {
  return range ? { start: range.start, end: range.end } : { days };
}

async function load(refresh, retry = false) {
  const gen = ++queryGen;
  if (!retry) partialTries = 0;
  const slow = window.setTimeout(() => {
    if (gen !== queryGen || report) return;
    showCountdown('daily');
    showCountdown('model');
  }, 800);
  let result;
  try {
    result = await window.tokenUsage.query({
      daily: querySpec(dailyDays, dailyRange),
      model: querySpec(modelDays, modelRange),
      agentIds: [...selectedAgents],
      forceRefresh: refresh === true,
    });
  } catch (err) {
    result = { ok: false, error: err?.message || '没有取到用量' };
  }
  window.clearTimeout(slow);
  if (gen !== queryGen) return;
  if (!result?.ok) {
    if (!report) showStatus(result?.error || '没有取到用量');
    hideCountdown('daily');
    hideCountdown('model');
    return;
  }
  showStatus('');
  report = result;
  if (refresh === true || !lastFreshAt) lastFreshAt = Date.now();
  render();
  hideCountdown('daily');
  hideCountdown('model');
  const partial = Boolean(result.daily?.partial || result.models?.partial);
  if (partial && partialTries < 2) {
    partialTries += 1;
    window.setTimeout(() => {
      if (gen === queryGen) load(true, true);
    }, 4000);
  }
}

function systemParts(ms) {
  return window.qiziLocalTime?.parts?.(ms) || null;
}

function todayYmd() {
  const parts = systemParts(Date.now());
  if (!parts) {
    const fallback = new Date();
    const month = String(fallback.getMonth() + 1).padStart(2, '0');
    const day = String(fallback.getDate()).padStart(2, '0');
    return `${fallback.getFullYear()}-${month}-${day}`;
  }
  const month = String(parts.month).padStart(2, '0');
  const day = String(parts.day).padStart(2, '0');
  return `${parts.year}-${month}-${day}`;
}

function presetRange(days) {
  const end = todayYmd();
  const [year, month, day] = end.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() - (days - 1));
  const start = utc.toISOString().slice(0, 10);
  return { start, end };
}

function spanDays(start, end) {
  const [ys, ms, ds] = start.split('-').map(Number);
  const [ye, me, de] = end.split('-').map(Number);
  return Math.round((Date.UTC(ye, me - 1, de) - Date.UTC(ys, ms - 1, ds)) / 86400000) + 1;
}

function shiftMonth(year, month, delta) {
  const date = new Date(Date.UTC(year, month + delta, 1));
  return { year: date.getUTCFullYear(), month: date.getUTCMonth() };
}

function monthCells(year, month) {
  const first = new Date(Date.UTC(year, month, 1));
  const lead = (first.getUTCDay() + 6) % 7;
  const start = Date.UTC(year, month, 1 - lead);
  const cells = [];
  for (let index = 0; index < 42; index += 1) {
    const date = new Date(start + index * 86400000);
    const ymd = date.toISOString().slice(0, 10);
    cells.push({
      ymd,
      day: date.getUTCDate(),
      month: date.getUTCMonth(),
    });
  }
  return cells;
}

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日'];
const calPop = document.getElementById('cal-pop');

function renderMonth(root, year, month) {
  root.replaceChildren();
  const week = document.createElement('div');
  week.className = 'cal-week';
  for (const name of WEEKDAYS) {
    const cell = document.createElement('div');
    cell.textContent = name;
    week.append(cell);
  }
  const grid = document.createElement('div');
  grid.className = 'cal-grid';
  const today = todayYmd();
  for (const date of monthCells(year, month)) {
    const ymd = date.ymd;
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'day';
    button.dataset.date = ymd;
    const inMonth = date.month === month;
    if (!inMonth) button.classList.add('is-out');
    if (ymd > today) button.classList.add('is-future');
    if (inMonth && calStart && calEnd && ymd >= calStart && ymd <= calEnd) {
      const band = document.createElement('span');
      band.className = 'band';
      button.append(band);
    }
    if (inMonth && ymd === calStart) button.classList.add('is-start');
    if (inMonth && ymd === calEnd) button.classList.add('is-end');
    const num = document.createElement('span');
    num.className = 'num';
    num.textContent = String(date.day);
    button.append(num);
    if (ymd <= today) {
      button.addEventListener('click', (event) => {
        event.stopPropagation();
        pickCalDay(ymd);
      });
    }
    grid.append(button);
  }
  root.append(week, grid);
}

function renderCal() {
  const right = shiftMonth(calYear, calMonth, 1);
  document.getElementById('cal-title-left').textContent = `${calYear}年 ${calMonth + 1}月`;
  document.getElementById('cal-title-right').textContent = `${right.year}年 ${right.month + 1}月`;
  renderMonth(document.getElementById('cal-left'), calYear, calMonth);
  renderMonth(document.getElementById('cal-right'), right.year, right.month);
}

function openCal(which, anchor) {
  calTarget = which;
  calStart = '';
  calEnd = '';
  const [year, month] = todayYmd().split('-').map(Number);
  const left = shiftMonth(year, month - 1, -1);
  calYear = left.year;
  calMonth = left.month;
  renderCal();
  calPop.hidden = false;
  const rect = anchor.getBoundingClientRect();
  const width = calPop.offsetWidth;
  const height = calPop.offsetHeight;
  let top = rect.bottom + 6;
  if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
  calPop.style.top = `${top}px`;
  calPop.style.left = `${Math.max(8, Math.min(rect.right - width, window.innerWidth - width - 8))}px`;
}

function closeCal() {
  calPop.hidden = true;
  calTarget = '';
}

function pickCalDay(ymd) {
  if (!calStart || calEnd) {
    calStart = ymd;
    calEnd = '';
    renderCal();
    return;
  }
  calEnd = ymd;
  if (calEnd < calStart) {
    const swap = calStart;
    calStart = calEnd;
    calEnd = swap;
  }
  if (spanDays(calStart, calEnd) > 366) {
    showStatus('日期范围要在 366 天以内');
    calEnd = '';
    renderCal();
    return;
  }
  showStatus('');
  const range = { start: calStart, end: calEnd };
  if (calTarget === 'daily') dailyRange = range;
  else modelRange = range;
  closeCal();
  markRanges();
  load(false);
}

document.getElementById('daily-ranges').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.custom) {
    if (calTarget === 'daily') closeCal();
    else openCal('daily', button);
    return;
  }
  closeCal();
  dailyRange = null;
  dailyDays = Number(button.dataset.days);
  markRanges();
  load(false);
});

document.getElementById('model-ranges').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  if (button.dataset.custom) {
    if (calTarget === 'model') closeCal();
    else openCal('model', button);
    return;
  }
  closeCal();
  modelRange = null;
  modelDays = Number(button.dataset.days);
  markRanges();
  load(false);
});

calPop.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-nav]');
  if (!button) return;
  const next = shiftMonth(calYear, calMonth, Number(button.dataset.nav));
  calYear = next.year;
  calMonth = next.month;
  renderCal();
});

function agentLabel() {
  if (!selectedAgents.size) return '全部';
  const names = agents.filter((agent) => selectedAgents.has(agent.id)).map((agent) => agent.name);
  if (!names.length) return '全部';
  return names.join('、');
}

function renderAgents() {
  const pop = document.getElementById('agent-pop');
  pop.replaceChildren();
  const all = document.createElement('label');
  const allBox = document.createElement('input');
  allBox.type = 'checkbox';
  allBox.checked = selectedAgents.size === 0;
  allBox.addEventListener('change', () => {
    selectedAgents = new Set();
    renderAgents();
    scheduleAgentLoad();
  });
  all.append(allBox, document.createTextNode('全部'));
  pop.append(all);
  for (const agent of agents) {
    const row = document.createElement('label');
    const box = document.createElement('input');
    box.type = 'checkbox';
    box.checked = selectedAgents.has(agent.id);
    box.addEventListener('change', () => {
      if (box.checked) selectedAgents.add(agent.id);
      else selectedAgents.delete(agent.id);
      if (selectedAgents.size === agents.length) selectedAgents = new Set();
      renderAgents();
      scheduleAgentLoad();
    });
    row.append(box, document.createTextNode(agent.name));
    pop.append(row);
  }
  const foot = document.createElement('div');
  foot.className = 'agent-foot';
  foot.textContent = '可同时选择多个 Agent';
  pop.append(foot);
  document.getElementById('agent-summary').textContent = agentLabel();
}

function scheduleAgentLoad() {
  window.clearTimeout(agentTimer);
  agentTimer = window.setTimeout(() => load(false), 200);
}

const agentPop = document.getElementById('agent-pop');
document.getElementById('agent-button').addEventListener('click', (event) => {
  event.stopPropagation();
  const open = agentPop.hidden;
  agentPop.hidden = !open;
  document.getElementById('agent-button').setAttribute('aria-expanded', open ? 'true' : 'false');
});

document.addEventListener('click', (event) => {
  if (!agentPop.hidden && !event.target.closest('#agent-menu')) {
    agentPop.hidden = true;
    document.getElementById('agent-button').setAttribute('aria-expanded', 'false');
  }
  if (!calPop.hidden && !event.target.closest('#cal-pop') && !event.target.closest('[data-custom]')) {
    closeCal();
  }
});

async function loadAgents() {
  try {
    const result = await window.tokenUsage.agents();
    if (!result?.ok) return;
    agents = result.agents || [];
    renderAgents();
  } catch {
    // 名单没取到时仍按全部用量显示。
  }
}

dailyChart.addEventListener('mousemove', (event) => {
  const col = event.target.closest('.bar-col');
  if (!col || !dailyChart.contains(col)) { hideTip(); return; }
  const day = dailyHits[Number(col.dataset.index)]?.day;
  if (!day) { hideTip(); return; }
  const lines = [`合计 ${exact(dayTotal(day))}`].concat(
    STACK.map((part) => `${part.label} ${exact(day[part.key])}`),
  );
  placeTip(event, `daily:${day.date}`, shortDate(day.date), lines);
});
dailyChart.addEventListener('mouseleave', hideTip);

modelList.addEventListener('mousemove', (event) => {
  const row = event.target.closest('.model-row');
  if (!row || !modelList.contains(row)) { hideTip(); return; }
  const hit = modelHits[Number(row.dataset.index)];
  if (!hit) { hideTip(); return; }
  placeTip(event, `model:${row.dataset.index}`, hit.row.name, [exact(hit.row.total)]);
});
modelList.addEventListener('mouseleave', hideTip);

document.getElementById('heat-cal').addEventListener('mousemove', (event) => {
  const cell = event.target.closest('.heat-cell');
  if (!cell || !cell.dataset.date) { hideTip(); return; }
  placeTip(event, `heat:${cell.dataset.date}`, shortDate(cell.dataset.date), [`合计 ${exact(heatCells.get(cell.dataset.date) || 0)}`]);
});
document.getElementById('heat-cal').addEventListener('mouseleave', hideTip);

let resizeRaf = 0;
window.addEventListener('resize', () => {
  if (resizeRaf) return;
  resizeRaf = window.requestAnimationFrame(() => {
    resizeRaf = 0;
    updateDailyBarMaxWidth();
  });
});

const SHOWN_COOLDOWN_MS = 15_000;
let lastFreshAt = 0;
let shownInFlight = true;

markRanges();
renderDailyLegend();
renderAgents();
window.tokenUsage.onShown(() => {
  if (!calPop.hidden) renderCal();
  if (shownInFlight) return;
  if (Date.now() - lastFreshAt < SHOWN_COOLDOWN_MS) return;
  shownInFlight = true;
  Promise.allSettled([loadAgents(), load(true), loadHeatmap(true)]).finally(() => {
    shownInFlight = false;
  });
});
window.tokenUsage.onUpdated?.(() => {
  lastFreshAt = Date.now();
  load(false);
  loadHeatmap(false);
});
Promise.allSettled([loadAgents(), load(false), loadHeatmap(false)]).finally(() => {
  shownInFlight = false;
});
