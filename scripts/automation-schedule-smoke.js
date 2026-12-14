const { formatSchedule, presentJobs, jobFailure, callGatewayWithRetry } = require('../automation-main');
const {
  platformKeepaliveLost,
  keepaliveLinkDown,
  serviceOutageAction,
  logoutReminderAction,
  SERVICE_DOWN_GRACE_MS,
  SERVICE_DOWN_REPEAT_MS,
  SERVICE_DOWN_RETRY_MS,
} = require('../keepalive-main');

let passed = 0;
function check(condition, label) {
  if (!condition) throw new Error(label);
  passed += 1;
  console.log('  ok ', label);
}

check(formatSchedule({ kind: 'cron', expr: '45 14 * * *' }) === '每天 14:45', 'a daily cron reads as a clock time');
check(formatSchedule({ kind: 'cron', expr: '0 2,6,10,14,18,22 * * *' }) === '每天 02:00、06:00、10:00、14:00、18:00、22:00', 'a comma list of hours stays in order');
check(formatSchedule({ kind: 'cron', expr: '30 19 * * 5' }) === '每周五 19:30', 'a weekday cron names the day');
check(formatSchedule({ kind: 'cron', expr: '0 20 28-31 * *' }) === '每月 28-31 日 20:00', 'a day-of-month range stays visible');
check(formatSchedule({ kind: 'every', everyMs: 21600000 }) === '每 6 小时', 'an interval becomes hours');
check(formatSchedule({ kind: 'at', at: '2026-11-23T03:00:00.000Z' }, () => '11-22 20:00') === '11-22 20:00', 'a one-shot uses the formatted instant');

const rows = presentJobs([
  { id: 'b', agentId: 'nai_pang', name: '乙', schedule: { kind: 'cron', expr: '0 15 * * *' }, state: { lastRunAtMs: 10, lastRunStatus: 'error', lastError: 'boom' } },
  { id: 'a', agentId: 'main', name: '甲', schedule: { kind: 'every', everyMs: 3600000 }, state: { lastRunAtMs: 10, lastRunStatus: 'ok' } },
  { id: 'c', name: '丙', schedule: { kind: 'cron', expr: '0 3 * * *' }, state: {} },
], [{ id: 'main', name: '启孜' }, { id: 'nai_pang', name: '奶胖' }]);
check(rows.map((row) => row.agentName).join(',') === '奶胖,启孜,未指定', 'rows are ordered by agent name');
check(rows[0].lastOk === false && rows[0].lastError === 'boom', 'a failed run is marked for the red dot');
check(rows[1].lastOk === true && rows[1].scheduleLabel === '每小时', 'a successful run keeps its time');
check(rows[2].lastOk === null, 'a job that has never run is neither success nor failure');
check(jobFailure({ state: { lastRunAtMs: 1, lastRunStatus: 'skipped' } }) === false, 'a skip is not a failure');

const lost = { status: { chrome_on: true, paused: false, browser_alive: true, script: { state: 'ok' }, awaiting_login: true, session: { status: 'logged_out' } } };
const missing = { status: { chrome_on: true, paused: false, browser_alive: true, script: { state: 'missing' } } };
const paused = { status: { ...lost.status, paused: true } };
check(platformKeepaliveLost(lost) === true, 'a logged-out platform lights the Keep-alive button');
check(platformKeepaliveLost(missing) === false, 'a missing script does not light the Keep-alive button');
check(platformKeepaliveLost(paused) === false, 'a paused platform does not light the Keep-alive button');
const fresh = { platforms: [{ status: { last_heartbeat_at: 10_000 } }] };
check(keepaliveLinkDown({ state: 'connected' }, fresh, 20_000) === false, 'a fresh heartbeat keeps the Keep-alive button quiet');
check(keepaliveLinkDown({ state: 'connected' }, fresh, 40_000) === true, 'a stale heartbeat lights the Keep-alive button');
check(keepaliveLinkDown({ state: 'offline' }, fresh, 11_000) === true, 'an offline keep-alive service lights the Keep-alive button');

const downFor = (ms, extra = {}) => serviceOutageAction({
  linkState: 'offline',
  hasUrl: true,
  downSince: 0,
  now: ms,
  lastSentAt: null,
  announced: false,
  lastOk: true,
  ...extra,
});
check(downFor(SERVICE_DOWN_GRACE_MS - 1).type === 'wait', 'a keep-alive outage waits out the first minute');
check(downFor(SERVICE_DOWN_GRACE_MS).type === 'alert', 'a keep-alive outage is reported once the minute is up');
check(downFor(SERVICE_DOWN_GRACE_MS + SERVICE_DOWN_REPEAT_MS - 1, { lastSentAt: SERVICE_DOWN_GRACE_MS, announced: true }).type === 'wait', 'a delivered outage is not repeated before five minutes');
check(downFor(SERVICE_DOWN_GRACE_MS + SERVICE_DOWN_REPEAT_MS, { lastSentAt: SERVICE_DOWN_GRACE_MS, announced: true }).type === 'alert', 'a delivered outage is repeated after five minutes');
check(downFor(SERVICE_DOWN_GRACE_MS + SERVICE_DOWN_RETRY_MS, { lastSentAt: SERVICE_DOWN_GRACE_MS, announced: false, lastOk: false }).type === 'alert', 'a failed outage delivery is tried again after a minute');
check(serviceOutageAction({ linkState: 'connecting', hasUrl: true, downSince: 0, now: SERVICE_DOWN_GRACE_MS, lastSentAt: null, announced: false, lastOk: true }).type === 'alert', 'reconnecting during an outage still counts as down');
check(serviceOutageAction({ linkState: 'connected', hasUrl: true, downSince: 0, now: 1, lastSentAt: 0, announced: true, lastOk: true }).type === 'recovered', 'a returning keep-alive service is reported once');
check(serviceOutageAction({ linkState: 'connected', hasUrl: true, downSince: null, now: 1, lastSentAt: null, announced: false, lastOk: true }).type === 'idle', 'a healthy keep-alive service stays quiet');
check(serviceOutageAction({ linkState: 'offline', hasUrl: false, downSince: 0, now: SERVICE_DOWN_GRACE_MS, lastSentAt: null, announced: false, lastOk: true }).type === 'clear', 'an unset keep-alive address is not an outage');
check(logoutReminderAction({ loggedOut: true, downSince: 0, now: SERVICE_DOWN_GRACE_MS, lastSentAt: null, announced: false, lastOk: true }).type === 'alert', 'a logged-out platform is reported once the minute is up');
check(logoutReminderAction({ loggedOut: true, downSince: 0, now: SERVICE_DOWN_GRACE_MS + SERVICE_DOWN_REPEAT_MS, lastSentAt: SERVICE_DOWN_GRACE_MS, announced: true, lastOk: true }).type === 'alert', 'a logged-out platform is reported again after five minutes');
check(logoutReminderAction({ loggedOut: false, downSince: 0, now: 1, lastSentAt: 0, announced: true, lastOk: true }).type === 'recovered', 'a platform that logged back in is reported once');
check(logoutReminderAction({ loggedOut: false, downSince: null, now: 1, lastSentAt: null, announced: false, lastOk: true }).type === 'idle', 'a logged-in platform stays quiet');

(async () => {
  let calls = 0;
  const listed = await callGatewayWithRetry(async () => {
    calls += 1;
    if (calls === 1) throw new Error('gateway closed (1006): ');
    return { jobs: [{ id: 'a' }] };
  }, 'cron.list', {});
  check(calls === 2 && listed.jobs.length === 1, 'a closed gateway is read once more');

  let once = 0;
  let rejected = false;
  try {
    await callGatewayWithRetry(async () => {
      once += 1;
      throw new Error('任务无效');
    }, 'cron.list', {});
  } catch (err) {
    rejected = err.message === '任务无效';
  }
  check(once === 1 && rejected, 'a normal failure is not retried');
  console.log(`automation schedule smoke ok (${passed})`);
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
