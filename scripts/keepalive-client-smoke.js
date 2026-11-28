const http = require('http');
const { WebSocketServer } = require('ws');
const { KeepaliveClient } = require('../keepalive-client');

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function listen(onSocket) {
  const server = http.createServer();
  const sockets = new WebSocketServer({ noServer: true });
  server.on('upgrade', (req, socket, head) => {
    const { pathname } = new URL(req.url, 'http://127.0.0.1');
    if (pathname !== '/ws') {
      socket.destroy();
      return;
    }
    sockets.handleUpgrade(req, socket, head, onSocket);
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, url: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

function waitFor(predicate, timeoutMs, label) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      if (predicate()) {
        resolve();
        return;
      }
      if (Date.now() - start > timeoutMs) {
        reject(new Error(label));
        return;
      }
      setTimeout(tick, 15);
    };
    tick();
  });
}

async function main() {
  let silentOpens = 0;
  const silent = await listen((ws) => {
    silentOpens += 1;
    if (silentOpens === 1) ws._autoPong = false;
  });
  const dead = new KeepaliveClient({ pingMs: 30, staleMs: 90, retryMs: 40 });
  dead.setBaseUrl(silent.url);
  dead.watch();
  await waitFor(() => silentOpens >= 2 && dead.link.state === 'connected', 1500, 'a silent socket should be replaced');
  assert(silentOpens >= 2, 'the dead socket reconnected');
  dead.unwatch();
  silent.server.close();

  let liveOpens = 0;
  const live = await listen((ws) => {
    liveOpens += 1;
    ws.send(JSON.stringify({ type: 'state', state: { platforms: [] } }));
  });
  const healthy = new KeepaliveClient({ pingMs: 30, staleMs: 90, retryMs: 40 });
  let states = 0;
  healthy.on('state', () => { states += 1; });
  healthy.setBaseUrl(live.url);
  healthy.watch();
  await waitFor(() => healthy.link.state === 'connected' && states >= 1, 500, 'a live socket should connect');
  await new Promise((resolve) => setTimeout(resolve, 250));
  assert(liveOpens === 1, 'a socket that answers pings stays up');
  assert(healthy.link.state === 'connected', 'the live link stays connected');
  healthy.unwatch();
  live.server.close();
  console.log('keepalive client reconnects a silent socket');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
