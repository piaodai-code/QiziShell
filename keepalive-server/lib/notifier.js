'use strict';

const fs = require('fs');
const path = require('path');

// A re-login can take the Maintainer a while. The socket stays open until the
// turn ends so the turn is not cut short by our disconnect.
const HOLD_SOCKET_MS = 30 * 60 * 1000;

/** The packed server carries its own copy in vendor/; a repo checkout uses the shell's file. */
function loadHermesClient() {
  const candidates = [
    path.join(__dirname, '..', 'vendor', 'hermes-client.js'),
    path.join(__dirname, '..', '..', 'hermes-client.js'),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return require(candidate).HermesClient;
  }
  throw new Error('缺少 hermes-client.js，无法给 Maintainer 发消息');
}

class NotConfiguredError extends Error {
  constructor() {
    super('还没填 Hermes 地址，掉线通知发不出去');
    this.code = 'not_configured';
  }
}

const ALERT_ATTEMPTS = 3;

function delay(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** An interrupted or empty turn did not start the agent. */
function turnDidNothing(payload) {
  const status = String(payload?.status || 'complete');
  const text = String(payload?.text || '').trim();
  if (status === 'error' || status === 'interrupted') return !text;
  return !text;
}

function retryableAlertError(err) {
  const message = String(err?.message || err || '');
  return /软中断|没有输出|没有开始处理|等待超过|连接在 agent 开始前断开/.test(message);
}

/** Posts messages into the Maintainer's main Hermes session, one at a time. */
class Notifier {
  constructor(getConfig, log) {
    this.getConfig = getConfig;
    this.log = log;
    this.chain = Promise.resolve();
    this.reachable = null;
    this.lastError = '';
    this.lastTriedAt = 0;
  }

  status() {
    return {
      reachable: this.reachable,
      last_error: this.lastError,
      last_tried_at: this.lastTriedAt,
    };
  }

  configured() {
    return Boolean(this.getConfig().hermes_url);
  }

  send(text) {
    if (!this.configured()) return Promise.reject(new NotConfiguredError());
    const task = this.chain.then(() => this.deliver(text));
    this.chain = task.catch(() => {});
    return task;
  }

  async deliver(text) {
    const config = this.getConfig();
    this.lastTriedAt = Date.now();
    let lastError = '告警没有送到主会话';
    for (let attempt = 1; attempt <= ALERT_ATTEMPTS; attempt += 1) {
      try {
        await this.deliverOnce(config, text);
        this.reachable = true;
        this.lastError = '';
        return;
      } catch (err) {
        lastError = String(err.message || err).split('\n')[0];
        this.log(`notify attempt ${attempt} failed url=${config.hermes_url} error=${lastError}`);
        if (!retryableAlertError(err) || attempt === ALERT_ATTEMPTS) break;
        await delay(800 * attempt);
      }
    }
    this.reachable = false;
    this.lastError = lastError;
    this.log(`notify failed url=${config.hermes_url} error=${lastError}`);
    throw new Error(lastError);
  }

  deliverOnce(config, text) {
    const HermesClient = loadHermesClient();
    const client = new HermesClient();
    return new Promise((resolve, reject) => {
      let settled = false;
      let skipInFlight = false;
      const buffered = [];
      const done = (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        client.close();
        if (err) reject(err);
        else resolve();
      };
      const accept = (payload) => {
        if (turnDidNothing(payload)) {
          const status = String(payload?.status || 'complete');
          done(new Error(status === 'interrupted'
            ? '告警被软中断打断，agent 没有开始处理'
            : '告警这一轮没有输出，agent 没有开始处理'));
          return;
        }
        this.log('maintainer turn finished');
        done();
      };
      const onComplete = (payload) => {
        if (settled) return;
        if (skipInFlight) {
          skipInFlight = false;
          return;
        }
        accept(payload);
      };
      client.on('complete', (payload) => {
        if (!watching) buffered.push(payload);
        else onComplete(payload);
      });
      client.on('turn-error', (payload) => {
        done(new Error(payload?.message || '告警这一轮失败'));
      });
      client.on('close', () => {
        done(new Error('告警连接在 agent 开始前断开'));
      });
      client.on('request', (payload) => {
        this.log(`maintainer turn is waiting on an approval (${payload?.method || 'request'}) that this server cannot answer`);
      });
      const timer = setTimeout(() => done(new Error('告警等待超过 30 分钟')), HOLD_SOCKET_MS);
      if (typeof timer.unref === 'function') timer.unref();
      let watching = false;
      client.connect({ url: config.hermes_url, username: config.username, password: config.password })
        .then(() => client.submit({ text, queued: true }))
        .then((ack) => {
          if (settled) return;
          skipInFlight = ack?.status === 'queued';
          watching = true;
          while (buffered.length) onComplete(buffered.shift());
        })
        .catch((err) => done(err));
    });
  }
}

module.exports = { Notifier, NotConfiguredError };
