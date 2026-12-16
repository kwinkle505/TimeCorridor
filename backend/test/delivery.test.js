const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, rmSync, rmdirSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { once } = require('node:events')
const { randomBytes } = require('node:crypto')
const dir = mkdtempSync(join(tmpdir(), 'tc-delivery-'))
const file = join(dir, 'test.sqlite')
Object.assign(process.env, {
  NODE_ENV: 'test', DB_PATH: file, JWT_SECRET: randomBytes(32).toString('hex'),
  DEEPSEEK_API_KEY: 'test-only', SILICONFLOW_API_KEY: '', TRUST_PROXY: '0'
})
const app = require('../server')
const db = require('../db')
const { generateToken } = require('../middleware/auth')
const { sendLetter } = require('../services/sendLetter')
const { letterIdentity, formatReply } = require('../services/letterIdentity')
const http = global.fetch
let server, user, admin

async function account(role) {
  const { lastID: id } = await db.run("INSERT INTO users(username, password_hash, role) VALUES (?, 'test', ?)", [role, role])
  return { id, token: generateToken({ id, role, username: role }) }
}

before(async () => {
  await db.ready
  user = await account('user')
  admin = await account('admin')
  server = app.listen(0, '127.0.0.1')
  await once(server, 'listening')
})
after(async () => {
  if (server) await new Promise(resolve => server.close(resolve))
  await db.close()
  for (const suffix of ['', '-shm', '-wal']) rmSync(file + suffix, { force: true })
  rmdirSync(dir)
})

async function request(owner, route, body, method = body ? 'POST' : 'GET', status = 200) {
  const res = await http('http://127.0.0.1:' + server.address().port + '/api/' + route, {
    method, headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + owner.token },
    body: body ? JSON.stringify(body) : undefined
  })
  const result = await res.json()
  assert.equal(res.status, status, JSON.stringify(result))
  return result.data
}
function letter(overrides = {}) {
  return { content: '我学会包饺子了。', recipient: '十年后的父母', salutation: '妈妈', requestId: randomBytes(16).toString('hex'), ...overrides }
}
function provider(t) {
  return t.mock.method(global, 'fetch', async () => Response.json({
    choices: [{ message: { content: '给我留两个。我想尝尝你包的。\n\n—— 爱你的爸妈' } }]
  }))
}

test('identity and signature reflect the actual recipient and leap years', () => {
  for (const [recipient, address, expected] of [
    ['父母', '亲爱的妈妈：', '妈妈'], ['父母', '爸爸', '爸爸'], ['父母', '爸爸妈妈', '爸妈'],
    ['自己', '亲爱的我', '十年后的你'], ['外婆', '姥姥', '外婆'], ['哥哥', '', '哥哥'],
    ['朋友', '小满', '你的朋友'], ['爱人', '亲爱的', '你的爱人'], ['林老师', '', '林老师']
  ]) assert.equal(letterIdentity('十年后的' + recipient, address).signer, expected)
  assert.equal(formatReply('好。', '妈妈', new Date(2024, 1, 29)), '好。\n\n—— 妈妈，于2034年2月28日')
})

test('concurrent sends and lost responses replay once per account with consistent role', async t => {
  const ai = provider(t)
  const body = letter({ note: '仅本次', memory: '旧日记' })
  const send = () => request(user, 'letters/send', body)
  const [a, b] = await Promise.all([send(), send()])
  assert.deepEqual(a, b)
  assert.deepEqual(await send(), a)
  assert.equal(ai.mock.callCount(), 1)
  assert.match(a.reply, /—— 妈妈，于/)
  assert.doesNotMatch(a.reply, /爸妈/)
  const prompt = JSON.parse(ai.mock.calls[0].arguments[1].body).messages
  assert.match(prompt[0].content, /母亲/)
  assert.match(prompt[1].content, /收信人：妈妈/)
  await request(user, 'letters/send', { ...body, content: '变了' }, 'POST', 409)
  await request(user, 'letters/send', { ...body, isPublic: true }, 'POST', 400)
  assert.notEqual((await request(admin, 'letters/send', body)).id, a.id)
  assert.equal(ai.mock.callCount(), 2)
  const saved = await request(user, 'letters/my/' + a.id)
  assert.equal(a.recipient, '十年后的妈妈')
  assert.equal(saved.recipient, a.recipient)
  assert.equal(saved.salutation, '妈妈')
  assert.equal(saved.reply_source, 'ai')
  assert.equal((await request(user, 'letters/' + a.id)).reply_source, 'ai')
  assert.doesNotMatch(JSON.stringify(saved), /仅本次|旧日记|fingerprint/)
})

test('database failure after generation reuses the response and commits only once', async t => {
  const ai = provider(t)
  const body = letter({ content: '临时写入失败' })
  await db.run("CREATE TEMP TRIGGER fail_save BEFORE INSERT ON letters BEGIN SELECT RAISE(ABORT, 'fixture'); END")
  try { await assert.rejects(sendLetter(user.id, body), /fixture/) }
  finally { await db.run('DROP TRIGGER fail_save') }
  const data = await sendLetter(user.id, body)
  assert.equal(ai.mock.callCount(), 1)
  assert.equal((await db.get('SELECT COUNT(*) n FROM letters WHERE content=?', [body.content])).n, 1)
  assert.equal((await sendLetter(user.id, body)).id, data.id)
})

test('a story can publish the original without making the private reply readable or searchable', async t => {
  const privateText = '那只蓝布风筝，替我再放高些。'
  t.mock.method(globalThis, 'fetch', async () => Response.json({ choices: [{ message: { content: privateText } }] }))
  const input = letter({ note: '蓝布风筝', reply_shareable: 1 })
  const sent = await request(user, 'letters/send', input)
  assert.equal(sent.reply_shareable, 0)
  assert.equal((await request(user, 'letters/send', input)).reply_shareable, 0)
  const route = 'letters/' + sent.id
  await request(user, route + '/public', { isPublic: true, reply_shareable: 1 }, 'PUT')
  try {
    const own = await request(user, 'letters/my/' + sent.id)
    assert.equal(own.reply, sent.reply)
    assert.equal(own.reply_source, 'ai')
    assert.equal(own.reply_shareable, 0)
    assert.equal((await request(admin, 'letters/public?q=' + encodeURIComponent('蓝布风筝'))).total, 0)
    const story = await request(admin, route)
    const find = async path => (await request(admin, path)).list.find(row => row.id === sent.id)
    for (const row of [story, await find('letters/public'), await find('admin/letters')]) {
      assert.equal(row.content, input.content)
      assert.equal(row.reply, '')
      assert.equal(row.reply_source, null)
      assert.doesNotMatch(JSON.stringify(row), /蓝布风筝|reply_shareable/)
    }
  } finally {
    await request(user, route, null, 'DELETE')
  }
})

test('sending without a recipient cannot silently select future self', async t => {
  const ai = provider(t)
  await request(user, 'letters/send', letter({ recipient: '' }), 'POST', 400)
  await request(user, 'ai/reply', letter({ recipient: undefined }), 'POST', 400)
  assert.equal(ai.mock.callCount(), 0)
})

test('a rejected public reply is not saved and the same request can be retried', async t => {
  const ai = provider(t)
  const invalid = async () => Response.json({ choices: [{ message: { content: '你外婆去世了。' } }] })
  ai.mock.mockImplementationOnce(invalid)
  ai.mock.mockImplementationOnce(invalid, 1)
  const body = letter({ content: '能留一碗给你吗', isPublic: true })
  await request(admin, 'letters/send', body, 'POST', 503)
  const count = () => db.get('SELECT count(*) AS n FROM letters WHERE content=?', [body.content])
  assert.equal((await count()).n, 0)
  assert.equal(ai.mock.callCount(), 2)
  const retried = await request(admin, 'letters/send', body)
  assert.match(retried.reply, /给我留两个/)
  assert.equal((await count()).n, 1)
  await request(admin, 'letters/' + retried.id, null, 'DELETE')
})

test('scheduled requests do not call AI or disclose the sealed text', async t => {
  const ai = provider(t)
  const body = letter({ deliverOn: '2099-01-01' })
  const a = await request(user, 'letters/send', body)
  assert.deepEqual(await request(user, 'letters/send', body), a)
  assert.equal(ai.mock.callCount(), 0)
  const locked = await request(user, 'letters/my/' + a.id)
  assert.equal(locked.content, undefined)
  assert.equal(locked.reply_source, undefined)
  assert.equal(locked.locked, true)
  assert.equal(locked.unread, false)
  await request(user, 'letters/' + a.id + '/read', {}, 'POST', 409)
})

test('arrival shows only an envelope until the owner explicitly opens it', async t => {
  const ai = provider(t)
  const { lastID: id } = await db.run("INSERT INTO users(username,password_hash) VALUES ('postbox','test')")
  const owner = { id, token: generateToken({ id, username: 'postbox', role: 'user' }) }
  const today = require('../utils/validate').getLocalDateString()
  const { id: target } = await sendLetter(id, letter({
    recipient: '十年后的朋友', salutation: '阿禾', content: '小巷里的钢琴', deliverOn: '2099-01-01'
  }))
  await db.run('UPDATE letters SET deliver_on=? WHERE id=?', [today, target])
  const route = 'letters/' + target
  const detail = 'letters/my/' + target
  const search = word => request(owner, 'letters/my?q=' + encodeURIComponent(word))
  const memories = () => request(owner, 'user/memories/search', { keyword: '钢琴' })
  const report = () => request(owner, 'user/annual-review?year=' + today.slice(0, 4))
  const snapshot = () => request(owner, 'user/data')
  for (const envelope of [
    await request(owner, detail), await request(owner, route),
    (await request(owner, 'letters/my?visibility=unread')).list[0],
    (await search('朋友')).list[0], (await snapshot()).letters[0]
  ]) {
    assert.equal(envelope.id, target)
    assert.equal(envelope.locked, false)
    assert.equal(envelope.unread, true)
    assert.doesNotMatch(JSON.stringify(envelope), /钢琴|阿禾|salutation|content|reply|moods/)
  }
  assert.equal((await search('阿禾')).total, 0)
  assert.equal((await search('钢琴')).total, 0)
  assert.equal((await memories()).list.length, 0)
  assert.deepEqual((await report()).themes, [])
  await request(owner, route + '/public', { isPublic: true }, 'PUT', 409)
  await request(admin, route + '/read', {}, 'POST', 404)
  assert.equal((await request(owner, 'letters/deliveries')).unread, 1)
  const open = () => request(owner, route + '/read', {})
  const [first, second] = await Promise.all([open(), open()])
  assert.deepEqual(first, second)
  assert.equal(first.unread, 0)
  assert.equal(first.letter.unread, false)
  assert.equal(first.letter.content, '小巷里的钢琴')
  assert.ok(first.letter.read_at)
  assert.deepEqual(await request(owner, detail), first.letter)
  assert.equal((await request(owner, 'letters/my?visibility=unread')).total, 0)
  assert.equal((await search('阿禾')).total, 1)
  assert.equal((await memories()).list[0].id, target)
  assert.equal((await snapshot()).letters[0].content, first.letter.content)
  assert.deepEqual((await report()).themes, [{ label: '音乐', count: 1 }])
  await request(owner, route + '/public', { isPublic: true }, 'PUT')
  assert.equal((await request(admin, route)).content, first.letter.content)
  await request(owner, route, null, 'DELETE')
  assert.equal(ai.mock.callCount(), 0)
})

test('moderation removes the listing, keeps the owner copy and records a reason', async t => {
  provider(t)
  const { id } = await request(user, 'letters/send', letter({ isPublic: true }))
  await request(admin, 'letters/' + id + '/bookmark', { saved: true }, 'PUT')
  const action = 'admin/letters/' + id + '/takedown'
  await request(user, action, { reason: '示例' }, 'PUT', 403)
  await request(admin, action, { reason: '  ' }, 'PUT', 400)
  await request(admin, action, { reason: '误含联系方式' }, 'PUT')
  const mine = await request(user, 'letters/my/' + id)
  assert.equal(mine.moderation_reason, '误含联系方式')
  assert.ok(mine.content && mine.reply && !mine.is_public)
  assert.equal((await request(admin, 'letters/public')).total, 0)
  assert.equal((await request(admin, 'user/favorites')).total, 0)
  await request(user, 'letters/' + id + '/public', { isPublic: true }, 'PUT', 409)
  assert.equal((await db.get('SELECT admin_id FROM story_moderation WHERE letter_id=?', [id])).admin_id, admin.id)
  await request(user, 'letters/' + id, null, 'DELETE')
  assert.equal(await db.get('SELECT 1 FROM story_moderation WHERE letter_id=?', [id]), undefined)
})

test('migration covers all batches, counts invalid rows and skips prior imports without republishing', async () => {
  const records = Array.from({ length: 201 }, (_, n) => ({ content: '旧信' + n, isPublic: 'false' }))
  const body = {
    letters: [...records, { content: '' }], wall: [{ content: '留言' }],
    treehole: [{ content: '你好' }, { type: 'ai', content: '收到' }],
    capsules: [{ name: '胶囊', openDate: '2099-05-05', items: [] }]
  }
  const first = await request(user, 'migrate/import', body)
  assert.equal(first.letters, 201)
  const oldId = (await db.get("SELECT id FROM letters WHERE content='旧信0'")).id
  assert.equal((await request(user, 'letters/my/' + oldId)).reply_source, null)
  assert.equal((await db.get("SELECT recipient FROM letters WHERE content='旧信0'")).recipient, '')
  assert.equal(first.issues[0].index, 202)
  assert.equal(first.ignoredReplies, 1)
  await db.run("UPDATE letters SET recipient='自己' WHERE content='旧信1'")
  records[0].isPublic = true
  const replay = await request(user, 'migrate/import', body)
  assert.equal(replay.skipped, 204)
  assert.equal(replay.failed, 1)
  assert.equal((await db.get("SELECT is_public FROM letters WHERE content='旧信0'")).is_public, 0)
  assert.equal((await request(admin, 'migrate/import', { letters: records.slice(0, 1) })).letters, 1)
})

test('body limits differ by delivery mode, with no AI requests for invalid or scheduled text', async t => {
  const ai = provider(t)
  const immediate = letter({ content: '信'.repeat(5000) })
  const scheduled = letter({ deliverOn: '2099-01-01', content: '信'.repeat(10000) })
  for (const draft of [immediate, scheduled]) {
    await assert.rejects(sendLetter(user.id, { ...draft, content: draft.content + '信' }), /长度/)
    const saved = await sendLetter(user.id, draft)
    const row = await db.get('SELECT content FROM letters WHERE id=?', [saved.id])
    assert.equal(row.content, draft.content)
  }
  assert.equal(ai.mock.callCount(), 1)
})

test('only replies with server receipts get an AI label on the story wall and in the inbox', async t => {
  provider(t)
  const sent = await sendLetter(user.id, letter({ isPublic: true }))
  const older = await request(user, 'letters', letter({ reply: '一封旧回信。', isPublic: true }))
  for (const endpoint of ['letters/public', 'letters/my?visibility=public']) {
    const { list } = await request(user, endpoint)
    assert.equal(list.find(row => row.id === sent.id).reply_source, 'ai')
    assert.equal(list.find(row => row.id === older.id).reply_source, null)
  }
  const legacy = await request(admin, 'letters/' + older.id)
  assert.equal(legacy.reply_source, null)
  assert.equal(legacy.reply, '')
  assert.equal((await request(user, 'letters/my/' + older.id)).reply, '一封旧回信。')
  for (const row of [sent, older]) await request(user, 'letters/' + row.id, null, 'DELETE')
})
