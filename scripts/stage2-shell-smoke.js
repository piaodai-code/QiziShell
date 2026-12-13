#!/usr/bin/env node
/* 第二批：增量渲染计划，以及主进程不再用 executeJavaScript。 */
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const root = path.join(__dirname, '..');

function extractFunction(source, name) {
  const start = source.indexOf(`function ${name}(`);
  assert.notStrictEqual(start, -1, name);
  let i = source.indexOf('{', start);
  let depth = 0;
  for (; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') {
      depth -= 1;
      if (depth === 0) return source.slice(start, i + 1);
    }
  }
  throw new Error(`unclosed ${name}`);
}

const app = fs.readFileSync(path.join(root, 'app.js'), 'utf8');
const planMessageRender = new Function(`return (${extractFunction(app, 'planMessageRender')})`)();

function row(stable, content = 'a') {
  return { stable, content };
}

const base = {
  sessionKey: 'agent:main',
  multi: false,
  rangeStart: 0,
  rows: [row('id:1'), row('id:2')],
};

assert.strictEqual(planMessageRender(null, base), 'rebuild');
assert.strictEqual(planMessageRender(base, { ...base, sessionKey: 'agent:other' }), 'rebuild');
assert.strictEqual(planMessageRender(base, { ...base, multi: true }), 'rebuild');
assert.strictEqual(planMessageRender(base, base), 'unchanged');
assert.strictEqual(planMessageRender(base, {
  ...base,
  rows: [row('id:1'), row('id:2', 'done')],
}), 'tail');
assert.strictEqual(planMessageRender(base, {
  ...base,
  rows: [row('id:1'), row('id:2'), row('id:3')],
}), 'append');
assert.strictEqual(planMessageRender({
  ...base,
  rangeStart: 4,
  rows: [row('id:1'), row('id:2'), row('id:3')],
}, {
  ...base,
  rangeStart: 5,
  rows: [row('id:2'), row('id:3'), row('id:4')],
}), 'slide');
assert.strictEqual(planMessageRender(base, {
  ...base,
  rows: [row('id:9'), row('id:2')],
}), 'rebuild');

const mainFiles = ['main.js', ...fs.readdirSync(root).filter((name) => name.endsWith('-main.js'))];
for (const name of mainFiles) {
  const text = fs.readFileSync(path.join(root, name), 'utf8');
  assert.strictEqual(text.includes('executeJavaScript'), false, name);
}
const main = fs.readFileSync(path.join(root, 'main.js'), 'utf8');
assert.strictEqual(main.includes("webContents.send('openclaw:archive:flush'"), true);
assert.strictEqual(main.includes("webContents.send('copy-edit:deliver'"), true);
assert.strictEqual(fs.existsSync(path.join(root, 'history-archive-client.js')), true);
assert.strictEqual(fs.existsSync(path.join(root, 'handoff-ui.js')), true);
assert.strictEqual(fs.existsSync(path.join(root, 'export-and-forward-main.js')), true);
assert.strictEqual(fs.existsSync(path.join(root, 'aux-windows-main.js')), true);

console.log('stage2 shell smoke: ok');
