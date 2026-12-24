const assert = require('node:assert/strict');
const { createTokenFeature, rangeEndingToday, systemTimeZone } = require('../token-main');
const { localParts } = require('../system-local-time');

const timeZone = systemTimeZone();

function shiftDay(ymd, delta) {
  const [year, month, day] = String(ymd).split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() + delta);
  return utc.toISOString().slice(0, 10);
}

function boot(gatewayRequest) {
  const handlers = new Map();
  const sent = [];
  const contents = {
    once() {},
    isDestroyed: () => false,
    send(channel, payload) { sent.push({ channel, payload }); },
  };
  createTokenFeature({
    ipcMain: { handle(name, fn) { handlers.set(name, fn); } },
    gatewayRequest,
    gatewayRetryable: () => false,
    isMaintainingWindowSender: () => false,
    openBesideMaintainer: () => ({ ok: false }),
  }).attach(contents);
  return {
    handlers,
    sent,
    event: { sender: contents },
    query(payload) { return handlers.get('token:query')(this.event, payload); },
    heatmap(payload) { return handlers.get('token:heatmap')(this.event, payload); },
  };
}

function overviewFrom(rows, modelRows, cacheStatus) {
  return {
    cacheStatus: cacheStatus || { status: 'fresh' },
    aggregates: {
      costDaily: rows,
      modelDaily: modelRows,
    },
  };
}

const today = rangeEndingToday(1, timeZone).end;
const series = [];
for (let i = 0; i < 10; i += 1) {
  const date = shiftDay(today, -(9 - i));
  series.push({
    date,
    input: (i + 1) * 100,
    output: (i + 1) * 10,
    cacheRead: 0,
    cacheWrite: 0,
    gpt: (i + 1) * 50,
    claude: (i + 1) * 20,
    count: i + 1,
  });
}

function sum(rows, key) {
  return rows.reduce((total, row) => total + row[key], 0);
}

function between(start, end) {
  return series.filter((row) => row.date >= start && row.date <= end);
}

function modelRows(rows, agentScale = 1) {
  return rows.flatMap((row) => ([
    { date: row.date, provider: 'openai', model: 'gpt', tokens: row.gpt * agentScale, count: row.count },
    { date: row.date, provider: 'anthropic', model: 'claude', tokens: row.claude * agentScale, count: 1 },
  ]));
}

function costRows(rows, agentScale = 1) {
  return rows.map((row) => ({
    date: row.date,
    input: row.input * agentScale,
    output: row.output * agentScale,
    cacheRead: 0,
    cacheWrite: 0,
  }));
}

(async () => {
  const calls = [];
  const api = boot(async (method, params) => {
    calls.push({ method, params: { ...params } });
    assert.equal(method, 'sessions.usage');
    assert.equal(params.projection, 'overview');
    assert.equal(params.limit, 1);
    assert.equal(params.mode, 'specific');
    const windowRows = between(params.startDate, params.endDate);
    return overviewFrom(costRows(windowRows), modelRows(windowRows));
  });

  const first = await api.query({ daily: { days: 7 }, model: { days: 1 }, agentIds: [] });
  assert.equal(first.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls.some((call) => call.method === 'usage.cost'), false);
  const week = rangeEndingToday(7, timeZone);
  const day = rangeEndingToday(1, timeZone);
  const weekRows = between(week.start, week.end);
  const dayRows = between(day.start, day.end);
  assert.equal(first.daily.input, sum(weekRows, 'input'));
  assert.equal(first.daily.output, sum(weekRows, 'output'));
  assert.equal(first.daily.requests, sum(weekRows, 'count') + weekRows.length);
  assert.deepEqual(first.models.models, [
    { name: 'gpt', total: sum(dayRows, 'gpt') },
    { name: 'claude', total: sum(dayRows, 'claude') },
  ]);

  const beforeSwitch = calls.length;
  const month = rangeEndingToday(30, timeZone);
  const second = await api.query({ daily: { days: 30 }, model: { days: 7 }, agentIds: [] });
  assert.equal(calls.length, beforeSwitch);
  const monthRows = between(month.start, month.end);
  assert.equal(second.daily.input, sum(monthRows, 'input'));
  assert.equal(second.daily.output, sum(monthRows, 'output'));
  assert.equal(second.daily.requests, sum(monthRows, 'count') + monthRows.length);
  assert.deepEqual(second.models.models, [
    { name: 'gpt', total: sum(weekRows, 'gpt') },
    { name: 'claude', total: sum(weekRows, 'claude') },
  ]);

  const flightCalls = [];
  let release;
  const gate = new Promise((resolve) => { release = resolve; });
  const flight = boot(async (method, params) => {
    flightCalls.push({ method, params });
    await gate;
    return overviewFrom(costRows(between(params.startDate, params.endDate)), modelRows(between(params.startDate, params.endDate)));
  });
  const both = Promise.all([
    flight.query({ daily: { days: 7 }, model: { days: 1 }, agentIds: [] }),
    flight.heatmap({ agentIds: [] }),
  ]);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(flightCalls.length, 1);
  release();
  const [queried, heated] = await both;
  assert.equal(queried.ok, true);
  assert.equal(heated.ok, true);
  assert.equal(flightCalls.length, 1);
  assert.equal(flightCalls[0].method, 'sessions.usage');

  const names = [];
  const named = boot(async (method, params) => {
    names.push(method);
    return overviewFrom([], [
      { date: today, provider: 'google', model: 'gemini-x', tokens: 30, count: 2 },
      { date: today, provider: 'vertex', model: 'gemini-x', tokens: 10, count: 1 },
      { date: today, provider: 'openai', model: 'gpt', tokens: 5, count: 1 },
    ]);
  });
  const mixed = await named.query({ daily: { days: 1 }, model: { days: 1 }, agentIds: [] });
  assert.deepEqual(mixed.models.models.map((row) => row.name), ['google/gemini-x', 'vertex/gemini-x', 'gpt']);
  const soloCalls = [];
  const solo = boot(async () => {
    soloCalls.push(1);
    return overviewFrom([], [
      { date: today, provider: 'google', model: 'gemini-x', tokens: 30, count: 2 },
    ]);
  });
  const oneProvider = await solo.query({ daily: { days: 1 }, model: { days: 1 }, agentIds: [] });
  assert.deepEqual(oneProvider.models.models, [{ name: 'gemini-x', total: 30 }]);

  const agentCalls = [];
  const agents = boot(async (method, params) => {
    agentCalls.push(params.agentId || 'all');
    const scale = params.agentId === 'mo_bao' ? 4 : 10;
    const row = {
      date: today,
      input: scale,
      output: 1,
      cacheRead: 0,
      cacheWrite: 0,
    };
    return overviewFrom([row], [
      { date: today, provider: 'openai', model: 'gpt', tokens: scale, count: 1 },
    ]);
  });
  const mainOnly = await agents.query({ daily: { days: 7 }, model: { days: 1 }, agentIds: ['main'] });
  assert.deepEqual(agentCalls, ['main']);
  assert.equal(mainOnly.daily.input, 10);
  const bothAgents = await agents.query({ daily: { days: 7 }, model: { days: 1 }, agentIds: ['main', 'mo_bao'] });
  assert.deepEqual(agentCalls, ['main', 'mo_bao']);
  assert.equal(bothAgents.daily.input, 14);
  assert.equal(bothAgents.models.models[0].total, 14);
  const back = await agents.query({ daily: { days: 7 }, model: { days: 1 }, agentIds: ['main'] });
  assert.deepEqual(agentCalls, ['main', 'mo_bao']);
  assert.equal(back.daily.input, 10);

  const oldEnd = shiftDay(today, -300);
  const oldStart = shiftDay(oldEnd, -6);
  const halfStart = calls[0].params.startDate;
  assert.ok(oldEnd < halfStart, 'the old week sits outside the half-year snapshot');
  const oldCalls = [];
  const oldApi = boot(async (method, params) => {
    oldCalls.push({ ...params });
    if (params.startDate === oldStart) {
      return overviewFrom([
        { date: oldStart, input: 8, output: 2, cacheRead: 0, cacheWrite: 0 },
      ], [
        { date: oldStart, provider: 'openai', model: 'gpt', tokens: 8, count: 3 },
      ]);
    }
    return overviewFrom(costRows(between(params.startDate, params.endDate)), modelRows(between(params.startDate, params.endDate)));
  });
  const primed = await oldApi.query({ daily: { days: 7 }, model: { days: 1 }, agentIds: [] });
  assert.equal(oldCalls.length, 1);
  assert.ok(oldCalls[0].startDate <= week.start);
  const ancient = await oldApi.query({
    daily: { start: oldStart, end: oldEnd },
    model: { start: oldStart, end: oldEnd },
    agentIds: [],
  });
  assert.equal(oldCalls.length, 2);
  assert.equal(oldCalls[1].startDate, oldStart);
  assert.equal(oldCalls[1].endDate, oldEnd);
  assert.equal(oldCalls[1].projection, 'overview');
  assert.equal(ancient.daily.input, 8);
  assert.equal(ancient.daily.requests, 3);
  const again = await oldApi.query({ daily: { days: 7 }, model: { days: 1 }, agentIds: [] });
  assert.equal(oldCalls.length, 2);
  assert.equal(again.daily.input, primed.daily.input);

  let refreshes = 0;
  const refreshCalls = [];
  const refresh = boot(async (method, params) => {
    refreshCalls.push(params.projection);
    refreshes += 1;
    const fresh = refreshes > 1;
    return overviewFrom(
      [{ date: today, input: fresh ? 90 : 15, output: 1, cacheRead: 0, cacheWrite: 0 }],
      [{ date: today, provider: 'openai', model: 'gpt', tokens: fresh ? 90 : 15, count: 1 }],
      fresh ? { status: 'fresh' } : { status: 'refreshing', staleFiles: 2 },
    );
  });
  const stale = await refresh.query({ daily: { days: 1 }, model: { days: 1 }, agentIds: [] });
  assert.equal(stale.daily.partial, true);
  assert.equal(stale.daily.input, 15);
  assert.equal(refreshCalls.length, 1);
  const forced = await refresh.query({
    daily: { days: 1 },
    model: { days: 1 },
    agentIds: [],
    forceRefresh: true,
  });
  assert.equal(refreshCalls.length, 2);
  assert.equal(forced.daily.partial, false);
  assert.equal(forced.daily.input, 90);

  const fallbackCalls = [];
  const fallback = boot(async (method, params) => {
    fallbackCalls.push(params.projection);
    if (params.projection) throw new Error('INVALID_REQUEST: unexpected property projection');
    return overviewFrom(
      [{ date: today, input: 4, output: 1, cacheRead: 0, cacheWrite: 0 }],
      [{ date: today, provider: 'openai', model: 'gpt', tokens: 4, count: 1 }],
    );
  });
  const recovered = await fallback.query({ daily: { days: 1 }, model: { days: 1 }, agentIds: [] });
  assert.deepEqual(fallbackCalls, ['overview', undefined]);
  assert.equal(recovered.ok, true);
  assert.equal(recovered.daily.input, 4);

  // Timezone returned by systemTimeZone() must be valid IANA and agree with macOS localParts().
  const now = Date.now();
  const mac = localParts(now);
  if (mac) {
    const tzFmt = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(now);
    const pick = (type) => Number(tzFmt.find((part) => part.type === type)?.value);
    assert.equal(pick('year'), mac.year);
    assert.equal(pick('month'), mac.month);
    assert.equal(pick('day'), mac.day);
    assert.equal(pick('hour') % 24, mac.hour);
  }

  // If a cached query runs while a forceRefresh flight is in progress, notify token:updated once the flight lands.
  let raceRelease;
  const raceGate = new Promise((resolve) => { raceRelease = resolve; });
  let raceStep = 0;
  const race = boot(async () => {
    raceStep += 1;
    if (raceStep === 2) await raceGate;
    const val = raceStep === 1 ? 10 : 99;
    return overviewFrom(
      [{ date: today, input: val, output: 1, cacheRead: 0, cacheWrite: 0 }],
      [{ date: today, provider: 'openai', model: 'gpt', tokens: val, count: 1 }],
    );
  });
  const initialRace = await race.query({ daily: { days: 1 }, model: { days: 1 }, agentIds: [] });
  assert.equal(initialRace.daily.input, 10);
  assert.equal(race.sent.filter((item) => item.channel === 'token:updated').length, 0);

  const inflightForce = race.query({ daily: { days: 1 }, model: { days: 1 }, agentIds: [], forceRefresh: true });
  await new Promise((resolve) => setImmediate(resolve));
  const cachedMidFlight = await race.query({ daily: { days: 7 }, model: { days: 1 }, agentIds: [] });
  assert.equal(cachedMidFlight.daily.input, 10);
  raceRelease();
  await inflightForce;
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(race.sent.filter((item) => item.channel === 'token:updated').length, 1);
  const afterUpdated = await race.query({ daily: { days: 7 }, model: { days: 1 }, agentIds: [] });
  assert.equal(afterUpdated.daily.input, 99);

  console.log('token main smoke ok');
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
