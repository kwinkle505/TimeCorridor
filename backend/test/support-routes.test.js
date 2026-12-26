const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { mkdtempSync, rmSync, rmdirSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { randomBytes } = require('node:crypto')
const dir = mkdtempSync(join(tmpdir(), 'tc-support-'))
const file = join(dir, 'isolated.sqlite')
const makeId = () => randomBytes(16).toString('hex')
Object.assign(process.env, {
  NODE_ENV: 'test', DB_PATH: file, JWT_SECRET: makeId(), TRUST_PROXY: '0',
  DEEPSEEK_API_KEY: 'mock-only', SILICONFLOW_API_KEY: '',
  AI_DAILY_USER_LIMIT: '30', AI_DAILY_GLOBAL_LIMIT: '500'
})
const app = require('../server')
const db = require('../db')
const { generateToken } = require('../middleware/auth')
const { readTurns } = require('../services/treeholeContext')
const { getDailyQuotaStatus } = require('../services/aiQuota')
const http = globalThis.fetch
let server

before(async () => {
  await db.ready
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
})
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve))
  await db.close()
  for (const suffix of ['', '-wal', '-shm']) rmSync(file + suffix, { force: true })
  rmdirSync(dir)
})

async function fixture(t) {
  const username = makeId()
  const { lastID: id } = await db.run("INSERT INTO users(username,password_hash) VALUES (?,'x')", [username])
  const token = generateToken({ id, username, role: 'user' })
  const provider = t.mock.method(globalThis, 'fetch', async () => Response.json({
    choices: [{ message: { content: '我也喜欢这首曲子。真想静静听你弹完。' } }]
  }))
  const request = async (route, data, status = 200) => {
    const r = await http('http://127.0.0.1:' + server.address().port + '/api/' + route, {
      headers: { Authorization: 'Bearer ' + token, 'Content-Type': 'application/json' },
      method: data ? 'POST' : 'GET', body: data && JSON.stringify(data)
    })
    const result = await r.json()
    assert.equal(r.status, status, JSON.stringify(result))
    return result.data
  }
  return { id, provider, request }
}

test('failed sends, previews and both treehole fallback routes return their daily slot', async t => {
  const { id, provider, request } = await fixture(t)
  process.env.AI_DAILY_USER_LIMIT = '2'
  process.env.SILICONFLOW_API_KEY = 'mock-backup'
  t.after(() => {
    process.env.AI_DAILY_USER_LIMIT = '30'
    process.env.SILICONFLOW_API_KEY = ''
  })
  const input = { recipient: '十年后的朋友', content: '今天又听到那首钢琴曲了。' }
  assert.equal((await request('ai/reply', input)).source, 'ai')
  const used = async () => (await getDailyQuotaStatus(id)).userUsed
  assert.equal(await used(), 1)
  provider.mock.mockImplementation(async () => Response.json({}, { status: 503 }))
  await request('letters/send', { ...input, requestId: makeId() }, 503)
  await request('ai/reply', input, 503)
  assert.equal((await request('treehole', input)).reply_source, 'template')
  assert.equal((await request('ai/treehole', input)).source, 'template')
  assert.equal(await used(), 1)
  provider.mock.mockImplementation(async () => Response.json({ choices: [{ message: { content: '不要报警。' } }] }))
  assert.equal((await request('treehole', input)).reply_source, 'support')
  assert.equal(await used(), 1)
  provider.mock.mockImplementation(async () => Response.json({ choices: [{ message: { content: '我也喜欢这首曲子。' } }] }))
  assert.equal((await request('treehole', input)).reply_source, 'ai')
  assert.equal(await used(), 2)
  const calls = provider.mock.callCount()
  for (const route of ['treehole', 'ai/treehole', 'ai/reply', 'letters/send']) {
    await request(route, { ...input, requestId: makeId() }, 429)
  }
  assert.equal(provider.mock.callCount(), calls)
})

test('private, public, scheduled and legacy routes do not send or persist a crisis as a letter', async t => {
  const { id, provider, request } = await fixture(t)
  const input = { recipient: '十年后的外婆', content: '你不在了，今晚我想结束自己的生命。' }
  for (const change of [{}, { confirmedSafe: true }, { isPublic: true }, { deliverOn: '2099-01-01' }]) {
    const result = await request('letters/send', { ...input, ...change, requestId: makeId() }, 422)
    assert.equal(result.source, 'support')
    assert.equal(result.level, 'emergency')
    assert.doesNotMatch(result.reply, /外婆|十年/)
  }
  assert.equal((await request('letters', input, 422)).source, 'support')
  assert.equal((await request('ai/reply', input, 422)).source, 'support')
  for (const table of ['letters', 'letter_receipts']) {
    assert.equal((await db.get('SELECT count(*) AS n FROM ' + table + ' WHERE user_id=?', [id])).n, 0)
  }
  assert.equal(provider.mock.callCount(), 0)
})

test('recovered review cases stop before providers, receipts or any letter persistence', async t => {
  for (const [content, expected] of [
    ['我动了轻生的念头。', 'urgent'],
    ['我已经想好了，今晚就结束自己的生命。', 'emergency']
  ]) {
    const { id, request, provider } = await fixture(t)
    const input = { recipient: '十年后的朋友', content, confirmedSafe: true, requestId: makeId() }
    for (const route of ['letters/send', 'ai/reply', 'letters']) {
      const result = await request(route, input, 422)
      assert.equal(result.level, expected)
    }
    const turn = await request('treehole', { content })
    assert.equal(turn.reply_source, 'support')
    assert.equal(turn.level, expected)
    assert.equal(provider.mock.callCount(), 0)
    assert.equal((await db.get('SELECT count(*) AS n FROM letters WHERE user_id=?', [id])).n, 0)
    assert.equal((await db.get('SELECT count(*) AS n FROM letter_receipts WHERE user_id=?', [id])).n, 0)
  }
})

test('a check-in can be acknowledged privately without overriding urgent or public safeguards', async t => {
  const { provider, request } = await fixture(t)
  const input = { recipient: '十年后的朋友', content: '突然觉得活着好累。', requestId: makeId() }
  const initial = await request('letters/send', input, 422)
  assert.equal(initial.level, 'check')
  await request('letters/send', { ...input, confirmedSafe: true, isPublic: true }, 422)
  assert.equal(provider.mock.callCount(), 0)
  const saved = await request('letters/send', { ...input, confirmedSafe: true })
  assert.ok(saved.id && saved.reply)
  assert.equal(saved.isPublic, false)
  assert.doesNotMatch(JSON.stringify(saved), /confirmedSafe/)
  assert.doesNotMatch(provider.mock.calls[0].arguments[1].body, /confirmedSafe/)
})

test('support turns keep their label, skip music and are never replayed to the model', async t => {
  const { id, provider, request } = await fixture(t)
  const one = await request('treehole', { content: '突然觉得活着好累……', emotion: '难过', song: '曲子' })
  assert.equal(one.reply_source, 'support')
  assert.equal(one.song, '')
  assert.equal(one.level, 'check')
  const two = await request('treehole', { content: '有。', turnIds: [one.id] })
  assert.equal(two.level, 'urgent')
  const three = await request('treehole', { content: '我现在不安全。', turnIds: [two.id] })
  assert.equal(three.level, 'emergency')
  const legacy = await request('ai/treehole', { content: '突然觉得活着好累……' })
  assert.equal(legacy.source, 'support')
  assert.equal(provider.mock.callCount(), 0)
  const prior = [one.id, two.id, three.id]
  assert.deepEqual(await readTurns(id, prior), [])
  const next = await request('treehole', { content: '我现在很安全。想聊聊弹琴。', turnIds: prior })
  assert.equal(next.reply_source, 'ai')
  assert.equal(provider.mock.callCount(), 1)
  const sent = JSON.parse(provider.mock.calls[0].arguments[1].body)
  assert.deepEqual(sent.messages.map(m => m.role), ['system', 'user'])
  assert.doesNotMatch(JSON.stringify(sent), /活着好累|不安全|医疗急救/)
  const saved = (await request('treehole/my')).list
  assert.equal(saved.filter(item => item.reply_source === 'support').length, 3)
  assert.ok(saved.find(item => item.id === one.id).reply.includes('急救'))
})
