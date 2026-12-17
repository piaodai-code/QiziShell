const { spawnSync } = require('node:child_process');
const path = require('node:path');

const root = path.join(__dirname, '..');

const fast = process.argv.includes('--fast');
const steps = [
  ['lint', 'npm', ['run', 'lint']],
  ['test:meeting-relay', 'npm', ['run', 'test:meeting-relay']],
  ['test:private-channel', 'npm', ['run', 'test:private-channel']],
  ['test:phone-server', 'npm', ['run', 'test:phone-server']],
  ['test:ops-route', 'npm', ['run', 'test:ops-route']],
  ['test:hermes-client', 'npm', ['run', 'test:hermes-client']],
  ['test:gateway-disconnect', 'npm', ['run', 'test:gateway-disconnect']],
  ['test:markdown-live', 'npm', ['run', 'test:markdown-live']],
  ['test:keepalive-client', 'npm', ['run', 'test:keepalive-client']],
  ['test:keepalive-server', 'npm', ['run', 'test:keepalive-server']],
  ['history-order-smoke', 'node', ['scripts/history-order-smoke.js']],
  ['history-overlay-smoke', 'node', ['scripts/history-overlay-smoke.js']],
  ['automation-schedule-smoke', 'node', ['scripts/automation-schedule-smoke.js']],
  ['token-main-smoke', 'node', ['scripts/token-main-smoke.js']],
  ['copy-edit-model-smoke', 'node', ['scripts/copy-edit-model-smoke.js']],
  ['history-archive-reset-smoke', 'node', ['scripts/history-archive-reset-smoke.js']],
  ['stage2-shell-smoke', 'node', ['scripts/stage2-shell-smoke.js']],
  ['stt-cloud-smoke', 'node', ['scripts/stt-cloud-smoke.js']],
].filter((step) => !(fast && step[0] === 'test:keepalive-server'));

function formatMs(ms) {
  return `${(ms / 1000).toFixed(2)}s`;
}

let failed = 0;
const started = Date.now();
console.log(`${fast ? 'npm run test:fast' : 'npm test'}: ${steps.length} steps`);

for (const [name, command, args] of steps) {
  const stepStarted = Date.now();
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    env: process.env,
  });
  const elapsed = Date.now() - stepStarted;
  const code = result.status == null ? 1 : result.status;
  if (code === 0) {
    console.log(`PASS  ${name}  ${formatMs(elapsed)}`);
  } else {
    failed += 1;
    console.log(`FAIL  ${name}  ${formatMs(elapsed)}  exit ${code}`);
  }
}

const total = Date.now() - started;
if (failed) {
  console.log(`npm test failed: ${failed}/${steps.length}  ${formatMs(total)}`);
  process.exit(1);
}
console.log(`npm test passed: ${steps.length}/${steps.length}  ${formatMs(total)}`);
