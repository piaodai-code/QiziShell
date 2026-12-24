const { callGatewayWithRetry } = require('./automation-main');
const { localParts } = require('./system-local-time');

const DAY_LIMIT = 366;

function intlOffsetSeconds(timeZone, ms) {
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(ms);
    const pick = (type) => Number(parts.find((part) => part.type === type)?.value);
    const year = pick('year');
    const month = pick('month');
    const day = pick('day');
    const hour = pick('hour') % 24;
    const minute = pick('minute');
    const second = pick('second');
    if (![year, month, day, hour, minute, second].every(Number.isFinite)) return null;
    const asUtc = Date.UTC(year, month - 1, day, hour, minute, second);
    return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 1000);
  } catch {
    return null;
  }
}

function fixedOffsetZone(offsetSeconds) {
  if (!Number.isFinite(offsetSeconds) || offsetSeconds % 3600 !== 0) return null;
  const hours = offsetSeconds / 3600;
  if (hours === 0) return 'UTC';
  if (hours < -12 || hours > 14) return null;
  return `Etc/GMT${hours < 0 ? '+' : '-'}${Math.abs(hours)}`;
}

function systemTimeZone() {
  let intlZone = 'UTC';
  try {
    intlZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    intlZone = 'UTC';
  }
  const now = Date.now();
  const parts = localParts(now);
  if (parts && Number.isFinite(parts.offsetSeconds)) {
    const icuOffset = intlOffsetSeconds(intlZone, now);
    if (icuOffset !== parts.offsetSeconds) {
      const fixed = fixedOffsetZone(parts.offsetSeconds);
      if (fixed) return fixed;
    }
  }
  return intlZone;
}

function formatDay(time) {
  const parts = localParts(time instanceof Date ? time.getTime() : Date.now());
  if (!parts) {
    const fallback = time instanceof Date ? time : new Date();
    const month = String(fallback.getMonth() + 1).padStart(2, '0');
    const day = String(fallback.getDate()).padStart(2, '0');
    return `${fallback.getFullYear()}-${month}-${day}`;
  }
  const month = String(parts.month).padStart(2, '0');
  const day = String(parts.day).padStart(2, '0');
  return `${parts.year}-${month}-${day}`;
}

function shiftDay(ymd, delta) {
  const [year, month, day] = String(ymd).split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  utc.setUTCDate(utc.getUTCDate() + delta);
  return utc.toISOString().slice(0, 10);
}

function shiftMonths(ymd, delta) {
  const [year, month, day] = String(ymd).split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1 + delta, 1));
  const last = new Date(Date.UTC(utc.getUTCFullYear(), utc.getUTCMonth() + 1, 0)).getUTCDate();
  utc.setUTCDate(Math.min(day, last));
  return utc.toISOString().slice(0, 10);
}

function rangeEndingToday(days, timeZone) {
  const count = Math.max(1, Math.min(DAY_LIMIT, Math.floor(Number(days) || 1)));
  const end = formatDay(new Date());
  return { start: shiftDay(end, -(count - 1)), end, days: count };
}

function eachDay(start, end) {
  const days = [];
  let cursor = start;
  for (let guard = 0; guard < DAY_LIMIT + 2 && cursor <= end; guard += 1) {
    days.push(cursor);
    cursor = shiftDay(cursor, 1);
  }
  return days;
}

function amount(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : 0;
}

function isPartial(cacheStatus) {
  if (!cacheStatus || typeof cacheStatus !== 'object') return false;
  if (amount(cacheStatus.pendingFiles) > 0 || amount(cacheStatus.staleFiles) > 0) return true;
  const status = String(cacheStatus.status || '');
  return status !== '' && status !== 'fresh' && status !== 'complete';
}

function presentDaily(summary, start, end) {
  const byDate = new Map();
  for (const row of summary?.daily || []) {
    if (!row?.date) continue;
    byDate.set(String(row.date), {
      date: String(row.date),
      input: amount(row.input),
      output: amount(row.output),
      cacheRead: amount(row.cacheRead),
      cacheWrite: amount(row.cacheWrite),
    });
  }
  return {
    start,
    end,
    input: amount(summary?.totals?.input),
    output: amount(summary?.totals?.output),
    partial: isPartial(summary?.cacheStatus),
    days: eachDay(start, end).map((date) => byDate.get(date) || {
      date,
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    }),
  };
}

function presentAgents(result) {
  const defaultId = typeof result?.defaultId === 'string' && result.defaultId.trim()
    ? result.defaultId.trim()
    : 'main';
  const raw = Array.isArray(result?.agents) ? result.agents : [];
  const seen = new Set();
  const agents = [];
  for (const agent of raw) {
    const id = typeof agent?.id === 'string' ? agent.id.trim() : '';
    if (!id || seen.has(id)) continue;
    seen.add(id);
    const configured = typeof agent?.name === 'string' ? agent.name.trim() : '';
    let name = configured || id;
    if (id === defaultId && !configured) name = '启孜';
    agents.push({ id, name });
  }
  return agents;
}

function parseDay(value) {
  const text = String(value || '');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const [year, month, day] = text.split('-').map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  if (utc.getUTCFullYear() !== year || utc.getUTCMonth() !== month - 1 || utc.getUTCDate() !== day) {
    return null;
  }
  return text;
}

function resolveRange(spec, timeZone) {
  const start = parseDay(spec?.start);
  const end = parseDay(spec?.end);
  if (start || end) {
    if (!start || !end || start > end) {
      const error = new Error('日期范围无效');
      error.client = true;
      throw error;
    }
    const days = eachDay(start, end);
    if (days.length > DAY_LIMIT) {
      const error = new Error('日期范围要在 366 天以内');
      error.client = true;
      throw error;
    }
    return { start, end, days: days.length };
  }
  const count = Math.floor(Number(spec?.days));
  if (!Number.isFinite(count) || count < 1 || count > DAY_LIMIT) {
    const error = new Error('天数要在 1 到 366 之间');
    error.client = true;
    throw error;
  }
  return rangeEndingToday(count, timeZone);
}

function scopeList(agentIds) {
  const ids = [];
  const seen = new Set();
  for (const raw of Array.isArray(agentIds) ? agentIds : []) {
    const id = String(raw || '').trim();
    if (!/^[A-Za-z0-9_.:-]{1,80}$/.test(id) || seen.has(id)) continue;
    seen.add(id);
    ids.push(id);
  }
  if (!ids.length) return [{ agentScope: 'all' }];
  return ids.map((agentId) => ({ agentId }));
}

function mergeDaily(parts, start, end) {
  const days = eachDay(start, end).map((date) => ({
    date,
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
  }));
  const byDate = new Map(days.map((day) => [day.date, day]));
  let input = 0;
  let output = 0;
  let requests = 0;
  let partial = false;
  for (const part of parts) {
    input += amount(part?.input);
    output += amount(part?.output);
    requests += amount(part?.requests);
    partial = partial || part?.partial === true;
    for (const day of part?.days || []) {
      const bucket = byDate.get(day.date);
      if (!bucket) continue;
      bucket.input += amount(day.input);
      bucket.output += amount(day.output);
      bucket.cacheRead += amount(day.cacheRead);
      bucket.cacheWrite += amount(day.cacheWrite);
    }
  }
  return { start, end, input, output, requests, partial, days };
}

function dayTokens(day) {
  return amount(day?.input) + amount(day?.output) + amount(day?.cacheRead) + amount(day?.cacheWrite);
}

function summarizeHeat(days, start, end, partial) {
  let total = 0;
  let peak = 0;
  let active = 0;
  for (const day of days) {
    total += amount(day.total);
    if (day.total > peak) peak = day.total;
    if (day.total > 0) active += 1;
  }
  return { start, end, total, peak, active, partial: partial === true, days };
}

function presentHeat(summary, start, end) {
  const daily = presentDaily(summary, start, end);
  return summarizeHeat(
    daily.days.map((day) => ({ date: day.date, total: dayTokens(day) })),
    start,
    end,
    daily.partial,
  );
}

function mergeHeat(parts, start, end) {
  const days = eachDay(start, end).map((date) => ({ date, total: 0 }));
  const byDate = new Map(days.map((day) => [day.date, day]));
  let partial = false;
  for (const part of parts) {
    partial = partial || part?.partial === true;
    for (const day of part?.days || []) {
      const bucket = byDate.get(day.date);
      if (bucket) bucket.total += amount(day.total);
    }
  }
  return summarizeHeat(days, start, end, partial);
}

function halfYearRange(timeZone) {
  const end = formatDay(new Date());
  return { start: shiftMonths(end, -6), end };
}

function mergeModels(parts, start, end) {
  const map = new Map();
  let partial = false;
  for (const part of parts) {
    partial = partial || part?.partial === true;
    for (const row of part?.models || []) {
      const name = String(row?.name || '').trim();
      if (!name) continue;
      const current = map.get(name) || { name, total: 0 };
      current.total += amount(row.total);
      map.set(name, current);
    }
  }
  return {
    start,
    end,
    partial,
    models: [...map.values()]
      .filter((row) => row.total > 0)
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
  };
}

async function mapLimit(items, limit, fn) {
  const out = new Array(items.length);
  let next = 0;
  async function worker() {
    while (next < items.length) {
      const index = next;
      next += 1;
      out[index] = await fn(items[index], index);
    }
  }
  const workers = Math.min(Math.max(1, limit), items.length || 1);
  await Promise.all(Array.from({ length: items.length ? workers : 0 }, () => worker()));
  return out;
}

function normalizeOverviewSnapshot(report, start, end) {
  const agg = report?.aggregates || {};
  const costByDate = new Map();
  const rawCostDaily = Array.isArray(agg.costDaily) ? agg.costDaily : [];
  for (const row of rawCostDaily) {
    const date = parseDay(row?.date);
    if (!date) continue;
    const bucket = costByDate.get(date) || {
      date,
      input: 0,
      output: 0,
      cacheRead: 0,
      cacheWrite: 0,
    };
    bucket.input += amount(row.input);
    bucket.output += amount(row.output);
    bucket.cacheRead += amount(row.cacheRead);
    bucket.cacheWrite += amount(row.cacheWrite);
    costByDate.set(date, bucket);
  }

  const modelDaily = [];
  const rawModelDaily = Array.isArray(agg.modelDaily) ? agg.modelDaily : [];
  for (const row of rawModelDaily) {
    const date = parseDay(row?.date);
    if (!date) continue;
    const tokens = amount(row.tokens ?? row.totalTokens);
    const count = amount(row.count);
    if (tokens <= 0 && count <= 0) continue;
    modelDaily.push({
      date,
      provider: String(row.provider || '').trim(),
      model: String(row.model || '').trim() || '未知模型',
      tokens,
      count,
    });
  }

  const fallbackByModel = !rawModelDaily.length && Array.isArray(agg.byModel)
    ? agg.byModel.map((row) => ({
      provider: String(row?.provider || '').trim(),
      model: String(row?.model || '').trim() || '未知模型',
      tokens: amount(row?.totals?.totalTokens ?? row?.totalTokens),
      count: amount(row?.count),
    }))
    : null;

  return {
    start,
    end,
    fetchedAt: Date.now(),
    partial: isPartial(report?.cacheStatus),
    costByDate,
    modelDaily,
    fallbackByModel,
    fallbackAssistantMessages: amount(agg?.messages?.assistant),
  };
}

function sliceDailyFromSnapshots(snapshots, start, end) {
  const days = eachDay(start, end).map((date) => ({
    date,
    input: 0,
    output: 0,
    cacheRead: 0,
    cacheWrite: 0,
  }));
  let requests = 0;
  let partial = false;
  for (const snapshot of snapshots || []) {
    partial = partial || snapshot?.partial === true;
    for (const day of days) {
      const bucket = snapshot?.costByDate?.get(day.date);
      if (!bucket) continue;
      day.input += amount(bucket.input);
      day.output += amount(bucket.output);
      day.cacheRead += amount(bucket.cacheRead);
      day.cacheWrite += amount(bucket.cacheWrite);
    }
    const rows = snapshot?.modelDaily || [];
    if (!rows.length && amount(snapshot?.fallbackAssistantMessages) > 0) {
      requests += amount(snapshot.fallbackAssistantMessages);
    }
    for (const row of rows) {
      if (row.date >= start && row.date <= end) requests += amount(row.count);
    }
  }
  let input = 0;
  let output = 0;
  for (const day of days) {
    input += day.input;
    output += day.output;
  }
  return { start, end, input, output, requests, partial, days };
}

function sliceModelsFromSnapshots(snapshots, start, end) {
  const buckets = new Map();
  let partial = false;
  function add(provider, model, tokens) {
    if (tokens <= 0) return;
    const key = `${provider}\0${model}`;
    const current = buckets.get(key) || { provider, model, total: 0 };
    current.total += tokens;
    buckets.set(key, current);
  }
  for (const snapshot of snapshots || []) {
    partial = partial || snapshot?.partial === true;
    const rows = snapshot?.modelDaily || [];
    if (!rows.length && Array.isArray(snapshot?.fallbackByModel)) {
      for (const row of snapshot.fallbackByModel) add(row.provider, row.model, amount(row.tokens));
      continue;
    }
    for (const row of rows) {
      if (row.date < start || row.date > end) continue;
      add(row.provider, row.model, amount(row.tokens));
    }
  }
  const modelCount = new Map();
  for (const row of buckets.values()) modelCount.set(row.model, (modelCount.get(row.model) || 0) + 1);
  const named = new Map();
  for (const row of buckets.values()) {
    const name = modelCount.get(row.model) > 1 && row.provider ? `${row.provider}/${row.model}` : row.model;
    const current = named.get(name) || { name, total: 0 };
    current.total += row.total;
    named.set(name, current);
  }
  return {
    start,
    end,
    partial,
    models: [...named.values()]
      .filter((row) => row.total > 0)
      .sort((a, b) => b.total - a.total || a.name.localeCompare(b.name)),
  };
}

function sliceHeatFromSnapshots(snapshots, start, end) {
  const days = eachDay(start, end).map((date) => ({ date, total: 0 }));
  let partial = false;
  for (const snapshot of snapshots || []) {
    partial = partial || snapshot?.partial === true;
    for (const day of days) {
      const bucket = snapshot?.costByDate?.get(day.date);
      if (bucket) day.total += dayTokens(bucket);
    }
  }
  return summarizeHeat(days, start, end, partial);
}

function presentModels(report) {
  const rows = Array.isArray(report?.aggregates?.byModel) ? report.aggregates.byModel : [];
  let requests = 0;
  const models = [];
  for (const row of rows) {
    requests += amount(row?.count);
    const total = amount(row?.totals?.totalTokens ?? row?.totalTokens);
    if (total <= 0) continue;
    models.push({
      model: String(row?.model || '').trim() || '未知模型',
      provider: String(row?.provider || '').trim(),
      total,
    });
  }
  if (!rows.length) requests = amount(report?.aggregates?.messages?.assistant);
  models.sort((a, b) => b.total - a.total || a.model.localeCompare(b.model));
  const seen = new Map();
  for (const row of models) seen.set(row.model, (seen.get(row.model) || 0) + 1);
  return {
    requests,
    partial: isPartial(report?.cacheStatus),
    models: models.map((row) => ({
      name: seen.get(row.model) > 1 && row.provider ? `${row.provider}/${row.model}` : row.model,
      total: row.total,
    })),
  };
}

function createTokenFeature({
  ipcMain,
  gatewayRequest,
  gatewayRetryable,
  isMaintainingWindowSender,
  openBesideMaintainer,
}) {
  const SNAPSHOT_SOFT_TTL_MS = 60_000;
  const SNAPSHOT_HARD_TTL_MS = 300_000;
  const SNAPSHOT_MAX_ENTRIES = 24;
  const snapshotCache = new Map();
  const inflightRequests = new Map();
  let sideContents = null;

  function clearCache() {
    snapshotCache.clear();
    inflightRequests.clear();
  }

  function rememberSnapshot(key, snapshot) {
    snapshotCache.delete(key);
    snapshotCache.set(key, snapshot);
    while (snapshotCache.size > SNAPSHOT_MAX_ENTRIES) {
      const oldest = snapshotCache.keys().next().value;
      snapshotCache.delete(oldest);
    }
  }

  function attach(contents) {
    sideContents = contents;
    contents.once('destroyed', () => {
      if (sideContents === contents) sideContents = null;
    });
  }

  function fromSide(event) {
    return Boolean(sideContents && event.sender === sideContents);
  }

  function shown() {
    if (!sideContents || sideContents.isDestroyed()) return;
    sideContents.send('token:shown');
  }

  function notifyUpdated() {
    if (!sideContents || sideContents.isDestroyed()) return;
    sideContents.send('token:updated');
  }

  const notifyAttached = new WeakSet();
  function notifyWhenFlightLands(promise) {
    if (!promise || notifyAttached.has(promise)) return;
    notifyAttached.add(promise);
    promise.then(() => notifyUpdated()).catch(() => {});
  }

  function usageRefreshRace(err) {
    return String(err?.message || '').includes('Usage refresh ended before the requested session was refreshed');
  }

  async function ask(method, params) {
    let last;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        return await callGatewayWithRetry(gatewayRequest, method, params, gatewayRetryable);
      } catch (err) {
        last = err;
        if (!usageRefreshRace(err) || attempt === 3) throw err;
        await new Promise((resolve) => setTimeout(resolve, 500 * (attempt + 1)));
      }
    }
    throw last;
  }

  ipcMain.handle('token:open', (event) => {
    if (!isMaintainingWindowSender(event)) return { ok: false, error: 'Forbidden' };
    if (typeof openBesideMaintainer !== 'function') return { ok: false, error: 'Monitoring 没开' };
    const state = openBesideMaintainer('token');
    if (state?.ok && state.kind === 'token') shown();
    return state;
  });

  ipcMain.handle('token:agents', async (event) => {
    if (!fromSide(event)) return { ok: false, error: 'Forbidden' };
    try {
      const listed = await ask('agents.list', {});
      return { ok: true, agents: presentAgents(listed) };
    } catch (err) {
      clearCache();
      return { ok: false, error: err?.message || '没有取到 agent' };
    }
  });

  function scopeCacheKey(scope, timeZone) {
    const id = scope.agentScope === 'all' ? 'all' : `agent:${scope.agentId}`;
    return `${id}|${timeZone}`;
  }

  async function fetchOverview(scope, start, end, timeZone) {
    const params = {
      ...scope,
      startDate: start,
      endDate: end,
      mode: 'specific',
      timeZone,
      projection: 'overview',
      limit: 1,
    };
    try {
      return normalizeOverviewSnapshot(await ask('sessions.usage', params), start, end);
    } catch (err) {
      const message = String(err?.message || '');
      if (!message.includes('INVALID_REQUEST') || !message.includes('projection')) throw err;
      const retry = { ...params };
      delete retry.projection;
      return normalizeOverviewSnapshot(await ask('sessions.usage', retry), start, end);
    }
  }

  function refreshInBackground(scope, fetchStart, fetchEnd, timeZone, storeKey) {
    const flightKey = `${storeKey}|${fetchStart}|${fetchEnd}`;
    const existing = inflightRequests.get(flightKey);
    if (existing) {
      notifyWhenFlightLands(existing);
      return;
    }
    const promise = fetchOverview(scope, fetchStart, fetchEnd, timeZone).then((snapshot) => {
      rememberSnapshot(storeKey, snapshot);
      return snapshot;
    });
    inflightRequests.set(flightKey, promise);
    notifyWhenFlightLands(promise);
    promise.finally(() => {
      if (inflightRequests.get(flightKey) === promise) inflightRequests.delete(flightKey);
    }).catch(() => {});
  }

  function getScopeSnapshot(scope, needStart, needEnd, timeZone, options) {
    const cacheKey = scopeCacheKey(scope, timeZone);
    const hy = halfYearRange(timeZone);
    let fetchStart = needStart < hy.start ? needStart : hy.start;
    let fetchEnd = needEnd > hy.end ? needEnd : hy.end;
    let storeKey = cacheKey;
    const whollyBefore = needEnd < hy.start;
    if (whollyBefore || eachDay(fetchStart, fetchEnd).length > DAY_LIMIT) {
      fetchStart = needStart;
      fetchEnd = needEnd;
      storeKey = `${cacheKey}|${needStart}:${needEnd}`;
    }
    const cached = snapshotCache.get(storeKey);
    const covers = Boolean(cached && cached.start <= needStart && cached.end >= needEnd);
    const age = cached ? Date.now() - cached.fetchedAt : Infinity;
    const forceRefresh = options?.forceRefresh === true;
    const flightKey = `${storeKey}|${fetchStart}|${fetchEnd}`;
    if (!forceRefresh && covers && age < SNAPSHOT_SOFT_TTL_MS) {
      const existing = inflightRequests.get(flightKey);
      if (existing) notifyWhenFlightLands(existing);
      rememberSnapshot(storeKey, cached);
      return Promise.resolve(cached);
    }
    if (!forceRefresh && covers && age < SNAPSHOT_HARD_TTL_MS) {
      refreshInBackground(scope, fetchStart, fetchEnd, timeZone, storeKey);
      rememberSnapshot(storeKey, cached);
      return Promise.resolve(cached);
    }
    const existing = inflightRequests.get(flightKey);
    if (existing) return existing;
    const promise = fetchOverview(scope, fetchStart, fetchEnd, timeZone).then((snapshot) => {
      rememberSnapshot(storeKey, snapshot);
      return snapshot;
    });
    inflightRequests.set(flightKey, promise);
    promise.finally(() => {
      if (inflightRequests.get(flightKey) === promise) inflightRequests.delete(flightKey);
    }).catch(() => {});
    return promise;
  }

  async function snapshotsFor(scopes, start, end, timeZone, forceRefresh) {
    return mapLimit(scopes, 2, (scope) => getScopeSnapshot(scope, start, end, timeZone, { forceRefresh }));
  }

  ipcMain.handle('token:heatmap', async (event, payload) => {
    if (!fromSide(event)) return { ok: false, error: 'Forbidden' };
    const timeZone = systemTimeZone();
    const range = halfYearRange(timeZone);
    try {
      const scopes = scopeList(payload?.agentIds);
      const snapshots = await snapshotsFor(scopes, range.start, range.end, timeZone, payload?.forceRefresh === true);
      return { ok: true, heat: sliceHeatFromSnapshots(snapshots, range.start, range.end) };
    } catch (err) {
      return { ok: false, error: err?.message || '没有取到用量' };
    }
  });

  ipcMain.handle('token:query', async (event, payload) => {
    if (!fromSide(event)) return { ok: false, error: 'Forbidden' };
    const timeZone = systemTimeZone();
    let dailyRange;
    let modelRange;
    try {
      dailyRange = resolveRange(payload?.daily, timeZone);
      modelRange = resolveRange(payload?.model, timeZone);
    } catch (err) {
      return { ok: false, error: err?.client ? err.message : '日期范围无效' };
    }
    try {
      const scopes = scopeList(payload?.agentIds);
      const forceRefresh = payload?.forceRefresh === true;
      const hy = halfYearRange(timeZone);
      const inside = (range) => range.start >= hy.start && range.end <= hy.end;
      let dailySnaps;
      let modelSnaps;
      if (inside(dailyRange) && inside(modelRange)) {
        const needStart = dailyRange.start < modelRange.start ? dailyRange.start : modelRange.start;
        const needEnd = dailyRange.end > modelRange.end ? dailyRange.end : modelRange.end;
        dailySnaps = await snapshotsFor(scopes, needStart, needEnd, timeZone, forceRefresh);
        modelSnaps = dailySnaps;
      } else if (dailyRange.start === modelRange.start && dailyRange.end === modelRange.end) {
        dailySnaps = await snapshotsFor(scopes, dailyRange.start, dailyRange.end, timeZone, forceRefresh);
        modelSnaps = dailySnaps;
      } else {
        dailySnaps = await snapshotsFor(scopes, dailyRange.start, dailyRange.end, timeZone, forceRefresh);
        modelSnaps = await snapshotsFor(scopes, modelRange.start, modelRange.end, timeZone, forceRefresh);
      }
      return {
        ok: true,
        daily: sliceDailyFromSnapshots(dailySnaps, dailyRange.start, dailyRange.end),
        models: sliceModelsFromSnapshots(modelSnaps, modelRange.start, modelRange.end),
      };
    } catch (err) {
      return { ok: false, error: err?.message || '没有取到用量' };
    }
  });

  return { attach, shown, clearCache };
}

module.exports = {
  createTokenFeature,
  systemTimeZone,
  rangeEndingToday,
  presentDaily,
  presentHeat,
  mergeHeat,
  presentModels,
  presentAgents,
  mergeDaily,
  mergeModels,
  resolveRange,
  isPartial,
  normalizeOverviewSnapshot,
  sliceDailyFromSnapshots,
  sliceModelsFromSnapshots,
  sliceHeatFromSnapshots,
};
