const assert = require('node:assert/strict')
const fs = require('node:fs')
const os = require('node:os')
const path = require('node:path')
const test = require('node:test')

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'tc-ai-quota-'))
Object.assign(process.env, {
  DB_PATH: path.join(dir, 'test.sqlite'), NODE_ENV: 'test', TRUST_PROXY: '0',
  JWT_SECRET: 'test-secret-for-ai-quota-verification-32bytes',
  DEEPSEEK_API_KEY: 'mock-primary', SILICONFLOW_API_KEY: 'mock-backup'
})

const { ready, run, close } = require('../db')
const { dailyLimits, consumeDailyQuota, generateWithQuota, getDailyQuotaStatus } = require('../services/aiQuota')
const { sendLetter, previewLetter, readReceipt } = require('../services/sendLetter')
const { replyForUser } = require('../services/treeholeContext')

const letter = {
  requestId: '0123456789abcdef0123456789abcdef',
  content: '我学会包饺子了。', recipient: '十年后的父母', salutation: '妈妈'
}
const answer = () => Response.json({ choices: [{ message: { content: '给我留两个。我想尝尝你包的。' } }] })
const unavailable = () => Response.json({ choices: [] })

test.beforeEach(async () => {
  await ready
  await run('DELETE FROM ai_usage_daily')
  process.env.AI_DAILY_USER_LIMIT = '1'
  process.env.AI_DAILY_GLOBAL_LIMIT = '1'
})

test.after(async () => {
  await close()
  fs.rmSync(dir, { recursive: true, force: true })
})

test('unset or invalid limits use defaults and either cap can be disabled independently', async () => {
  delete process.env.AI_DAILY_USER_LIMIT
  delete process.env.AI_DAILY_GLOBAL_LIMIT
  assert.deepEqual(dailyLimits(), { userLimit: 30, globalLimit: 500 })
  process.env.AI_DAILY_USER_LIMIT = '-2'
  process.env.AI_DAILY_GLOBAL_LIMIT = '1.5'
  assert.deepEqual(dailyLimits(), { userLimit: 30, globalLimit: 500 })
  process.env.AI_DAILY_USER_LIMIT = '0'
  process.env.AI_DAILY_GLOBAL_LIMIT = '2'
  assert.ok((await consumeDailyQuota(101)).allowed)
  assert.ok((await consumeDailyQuota(101)).allowed)
  assert.equal((await consumeDailyQuota(101)).scope, 'global')
  process.env.AI_DAILY_USER_LIMIT = '1'
  process.env.AI_DAILY_GLOBAL_LIMIT = '0'
  assert.equal((await consumeDailyQuota(101)).scope, 'user')
  assert.ok((await consumeDailyQuota(102)).allowed)
  process.env.AI_DAILY_USER_LIMIT = '0'
  const unlimited = await consumeDailyQuota(101)
  assert.ok(unlimited.allowed)
  await generateWithQuota(unlimited, async () => null)
  assert.equal((await getDailyQuotaStatus(101)).globalUsed, 3)
})

test('daily AI quota enforces per-user and global caps per calendar day', async () => {
  process.env.AI_DAILY_USER_LIMIT = '2'
  process.env.AI_DAILY_GLOBAL_LIMIT = '3'
  const day = '2001-01-01'
  assert.ok((await consumeDailyQuota(101, day)).allowed)
  assert.ok((await consumeDailyQuota(101, day)).allowed)
  assert.equal((await consumeDailyQuota(101, day)).scope, 'user')
  assert.ok((await consumeDailyQuota(102, day)).allowed)
  assert.equal((await consumeDailyQuota(103, day)).scope, 'global')
  assert.deepEqual(await getDailyQuotaStatus(101, day), {
    date: day, userUsed: 2, userLimit: 2, globalUsed: 3, globalLimit: 3
  })
  assert.ok((await consumeDailyQuota(101, '2001-01-02')).allowed)
})

test('exceptions and blank results refund only the reserved account and date', async () => {
  process.env.AI_DAILY_USER_LIMIT = '3'
  process.env.AI_DAILY_GLOBAL_LIMIT = '4'
  const day = '2001-01-01'
  await consumeDailyQuota(101, day)
  await consumeDailyQuota(102, day)
  const first = await consumeDailyQuota(101, day)
  const second = await consumeDailyQuota(101, day)
  await consumeDailyQuota(101)
  await assert.rejects(generateWithQuota(first, () => { throw new Error('provider failed') }), /provider failed/)
  await generateWithQuota(second, async () => ({ source: 'ai', reply: '  ' }))
  assert.equal((await getDailyQuotaStatus(101, day)).userUsed, 1)
  assert.equal((await getDailyQuotaStatus(102, day)).userUsed, 1)
  assert.equal((await getDailyQuotaStatus(101)).userUsed, 1)
})

test('preview validates stale or inaccessible memories before checking or reserving quota', async t => {
  const provider = t.mock.method(globalThis, 'fetch', answer)
  const input = { ...letter, memory: '一段旧日记', memoryRef: { kind: 'journal', id: 1, version: 'a'.repeat(64) } }
  await assert.rejects(previewLetter(201, input), { status: 409 })
  assert.equal((await getDailyQuotaStatus(201)).globalUsed, 0)
  await consumeDailyQuota(201)
  await assert.rejects(previewLetter(201, input), { status: 409 })
  assert.equal(provider.mock.callCount(), 0)
})

test('crisis support and scheduled letters bypass exhausted daily limits', async t => {
  const provider = t.mock.method(globalThis, 'fetch', answer)
  await consumeDailyQuota(202)
  const input = { ...letter, content: '我不想活下去了，现在就想结束自己的生命' }
  assert.equal((await sendLetter(202, input)).source, 'support')
  assert.equal((await previewLetter(202, input)).source, 'support')
  assert.equal((await replyForUser(202, input)).source, 'support')
  assert.ok((await sendLetter(202, { ...letter, deliverOn: '2099-01-01' })).id)
  assert.equal((await getDailyQuotaStatus(202)).globalUsed, 1)
  assert.equal(provider.mock.callCount(), 0)
})

test('in-flight generation reserves the last slot until both models fail', async t => {
  const started = Promise.withResolvers()
  const release = Promise.withResolvers()
  const provider = t.mock.method(globalThis, 'fetch', unavailable)
  provider.mock.mockImplementationOnce(async () => {
    started.resolve()
    await release.promise
    return unavailable()
  })
  const pending = assert.rejects(sendLetter(203, letter), { status: 503 })
  try {
    await started.promise
    assert.equal((await getDailyQuotaStatus(203)).userUsed, 1)
    await assert.rejects(previewLetter(203, letter), { status: 429 })
    await assert.rejects(replyForUser(204, letter), { status: 429 })
    assert.equal(provider.mock.callCount(), 1)
  } finally {
    release.resolve()
    await pending
  }
  assert.equal(provider.mock.callCount(), 2)
  assert.equal((await getDailyQuotaStatus(203)).globalUsed, 0)
  provider.mock.mockImplementation(answer)
  assert.ok((await sendLetter(203, letter)).reply)
  assert.equal((await getDailyQuotaStatus(203)).userUsed, 1)
})

test('backup success, concurrent duplicates, receipt lookup and saved retries cost one generation', async t => {
  const provider = t.mock.method(globalThis, 'fetch', answer)
  provider.mock.mockImplementationOnce(unavailable)
  const [first, duplicate] = await Promise.all([sendLetter(205, letter), sendLetter(205, letter)])
  assert.equal(duplicate.id, first.id)
  assert.equal((await sendLetter(205, letter)).id, first.id)
  assert.equal((await readReceipt(205, letter.requestId)).letterId, first.id)
  assert.equal(provider.mock.callCount(), 2)
  assert.equal((await getDailyQuotaStatus(205)).globalUsed, 1)
})

test('unusable drafts through rewrite and failover are free, a successful rewrite costs once', async t => {
  const rejected = () => Response.json({ choices: [{ message: { content: '不要报警。' } }] })
  const provider = t.mock.method(globalThis, 'fetch', rejected)
  await assert.rejects(sendLetter(206, letter), { status: 503 })
  assert.equal(provider.mock.callCount(), 3)
  assert.equal((await getDailyQuotaStatus(206)).globalUsed, 0)
  provider.mock.mockImplementation(answer)
  provider.mock.mockImplementationOnce(rejected)
  assert.ok((await sendLetter(206, letter)).reply)
  assert.equal(provider.mock.callCount(), 5)
  assert.equal((await getDailyQuotaStatus(206)).userUsed, 1)
})
