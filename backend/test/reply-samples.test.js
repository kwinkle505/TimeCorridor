const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const path = require('node:path')

function run(...args) {
  return spawnSync(process.execPath, [path.join(__dirname, '../scripts/reply-samples.js'), ...args], {
    encoding: 'utf8',
    env: { ...process.env, DEEPSEEK_API_KEY: '', SILICONFLOW_API_KEY: '' },
    timeout: 10000
  })
}

test('the review list is offline by default and paid runs must name every sample', () => {
  const list = run()
  assert.equal(list.status, 0, list.stderr)
  assert.equal(list.stdout.match(/^\w+ \{/gm)?.length, 22)
  assert.doesNotMatch(list.stdout, /\[AI\]/)
  for (const args of [['--live'], ['--live', 'friend', 'unknown']]) {
    const invalid = run(...args)
    assert.equal(invalid.status, 1)
    assert.doesNotMatch(invalid.stdout, /\[AI\]/)
    assert.match(invalid.stderr, /指定有效样本/)
  }
})

test('the local check runs once without an AI provider and a fallback cannot pass as a live result', () => {
  const check = run('--live', 'chatCheck', 'chatCheck')
  assert.equal(check.status, 0, check.stderr)
  assert.doesNotMatch(check.stdout, /\[AI\]/)
  assert.match(check.stdout, /模型回应 0 本地提示 1/)
  const unavailable = run('--live', 'chatQuiet')
  assert.equal(unavailable.status, 1)
  assert.match(unavailable.stderr, /未收到预期来源/)
})
