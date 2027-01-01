const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

test('application scripts parse and dependencies match the lockfile', () => {
  const pkg = require('../package.json');
  const lock = require('../package-lock.json').packages[''];
  assert.deepEqual(lock.dependencies, pkg.dependencies);
  assert.deepEqual(lock.devDependencies, pkg.devDependencies);
  for (const root of [path.resolve(__dirname,'..'), path.resolve(__dirname,'../../frontend')]) {
    for (const file of fs.readdirSync(root, { recursive: true })) {
      if (file.startsWith('node_modules') || !/\.(html|js)$/.test(file)) continue;
      const source = fs.readFileSync(path.join(root, file), 'utf8');
      const scripts = file.endsWith('.js') ? [source] :
        Array.from(source.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/gi), m => m[1]);
      for (const script of scripts) new vm.Script(script, { filename: file });
    }
  }
});

const { request } = require('./support');
test('HTTP health check with an isolated schema', async () => {
  assert.equal((await request('/health')).status, 200);
});
