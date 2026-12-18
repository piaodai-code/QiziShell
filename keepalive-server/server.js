#!/usr/bin/env node
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawn } = require('child_process');
const { Store } = require('./lib/store');
const { Notifier } = require('./lib/notifier');
const { Hub } = require('./lib/hub');
const { createApi } = require('./lib/api');
const { installLauncher } = require('./lib/launcher');

// Node's own timezone database can disagree with `date` on this computer.
// Follow the system zone file unless the caller already set TZ.
if (!String(process.env.TZ || '').trim() && fs.existsSync('/etc/localtime')) {
  process.env.TZ = ':/etc/localtime';
}

const USAGE = `Usage: node server.js [--port 18990] [--host 0.0.0.0] [--data-dir ~/.qizi-keepalive] [--foreground]

Keeps sandboxed Chrome sessions alive and serves their state to QiziShell.
A normal start leaves the caller's process group, so closing that terminal
or restarting Hermes does not stop it. --foreground stays in this terminal.
Chrome keeps running when this process stops; the next start picks it up again.`;

function parseArgs(argv) {
  const options = {};
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') {
      console.log(USAGE);
      process.exit(0);
    }
    if (arg === '--no-launcher') {
      options.noLauncher = true;
      continue;
    }
    if (arg === '--foreground') {
      options.foreground = true;
      continue;
    }
    const name = { '--port': 'port', '--host': 'host', '--data-dir': 'dataDir' }[arg];
    if (!name || argv[i + 1] === undefined) {
      console.error(`Unknown or incomplete option: ${arg}\n\n${USAGE}`);
      process.exit(2);
    }
    options[name] = argv[i + 1];
    i += 1;
  }
  return options;
}

const options = parseArgs(process.argv.slice(2));
const dataDir = options.dataDir || process.env.QIZI_KEEPALIVE_DIR || path.join(os.homedir(), '.qizi-keepalive');

function staysInThisProcess() {
  return options.foreground
    || options.noLauncher
    || process.env.QIZI_KEEPALIVE_NO_LAUNCHER === '1'
    || process.env.QIZI_KEEPALIVE_DETACHED === '1';
}

// Hermes starts commands inside its own process group and signals that group
// on gateway restart. Leave the group before listening, so that restart does
// not stop the keep-alive server. The short-lived parent exits immediately.
if (!staysInThisProcess()) {
  fs.mkdirSync(dataDir, { recursive: true });
  const logPath = path.join(dataDir, 'keepalive.log');
  const logFd = fs.openSync(logPath, 'a');
  const child = spawn(process.execPath, process.argv.slice(1), {
    cwd: process.cwd(),
    detached: true,
    stdio: ['ignore', logFd, logFd],
    env: { ...process.env, QIZI_KEEPALIVE_DETACHED: '1' },
  });
  child.unref();
  fs.closeSync(logFd);
  process.exit(0);
}

const store = new Store(dataDir, { host: options.host, port: options.port });

function log(text) {
  // stdout is already appended to keepalive.log by the launcher. Writing the
  // file here as well put every line in the log twice.
  console.log(`${new Date().toISOString()} ${text}`);
}

for (const note of store.configNotes) log(note);
const notifier = new Notifier(() => store.notify, log);
const hub = new Hub({ store, notifier, log });
const api = createApi({ hub, store, notifier, log });

api.server.on('error', (err) => {
  const reason = err.code === 'EADDRINUSE'
    ? `port ${store.listen.port} is already in use; another keep-alive server may be running`
    : err.message;
  console.error(`Cannot listen on ${store.listen.host}:${store.listen.port}: ${reason}`);
  process.exit(1);
});

api.server.listen(store.listen.port, store.listen.host, () => {
  log(`keep-alive server listening on ${store.listen.host}:${store.listen.port}, data in ${store.dataDir}`);
  if (options.noLauncher || process.env.QIZI_KEEPALIVE_NO_LAUNCHER === '1') {
    log('跳过保活图标（测试模式）');
  } else {
    try {
      const appPath = installLauncher({
        programDir: __dirname,
        port: store.listen.port,
        dataDir: store.dataDir,
      });
      log(`保活图标：${appPath}`);
    } catch (err) {
      log(`保活图标没生成：${err.message}`);
    }
  }
  hub.start();
});

function shutdown() {
  log('stopping; sandbox Chrome is left running');
  hub.stop();
  api.close();
  process.exit(0);
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
