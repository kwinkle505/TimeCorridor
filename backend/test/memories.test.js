const { before, after, test } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync, rmSync, rmdirSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const { once } = require('node:events')
const { randomBytes } = require('node:crypto')
const dir = mkdtempSync(join(tmpdir(), 'tc-memories-'))
const file = join(dir, 'test.sqlite')
Object.assign(process.env, {
  NODE_ENV: 'test', DB_PATH: file, JWT_SECRET: randomBytes(32).toString('hex'),
  DEEPSEEK_API_KEY: 'test-only', SILICONFLOW_API_KEY: '', TRUST_PROXY: '0'
})
const app = require('../server')
const db = require('../db')
const { generateToken } = require('../middleware/auth')
const { sendLetter } = require('../services/sendLetter')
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
  if (status === 200) assert.match(res.headers.get('cache-control'), /no-store/)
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

async function oldLetter(salutation, content, { owner = user, recipient = '十年后的朋友', due = null } = {}) {
  return (await db.run(
    "INSERT INTO letters (user_id, recipient, salutation, content, deliver_on, reply) VALUES (?,?,?,?,?,'只有回信有橘子汽水')",
    [owner.id, recipient, salutation, content, due])).lastID
}
async function journal(day, content) {
  return (await db.run("INSERT INTO journal_entries(user_id,entry_date,mood,content) VALUES (?,?,'calm',?)",
    [user.id, day, content])).lastID
}
function ref({ kind, id, version }) { return { kind, id, version } }
const friend = { recipient: '十年后的朋友', salutation: '阿禾', content: '我又喝到橘子汽水了。' }
const suggest = async input => (await request(user, 'user/memories/suggest', input)).list
const search = async keyword => (await request(user, 'user/memories/search', { keyword })).list

test('on-demand suggestions stay within the account and addressee, isolating locked records and unrelated paragraphs', async t => {
  const ai = provider(t)
  const old = await oldLetter('亲爱的阿禾：', '我们把橘子汽水分成了两杯。\n只属于第二段。')
  await oldLetter('阿满', '另一位朋友的橘子汽水')
  await oldLetter('阿禾', '另一个账号的橘子汽水', { owner: admin })
  await oldLetter('阿禾', '尚未投递的橘子汽水', { due: '2099-11-11' })
  await oldLetter('阿禾', '只写过雪糕。')
  await journal('2099-11-11', '未来日记里的橘子汽水')
  const diary = await journal('2024-04-01', '🥤'.repeat(180) + '橘子汽水的味道变了。\n只属于第二段。')
  await db.run("INSERT INTO capsules(user_id,name,items,open_date) VALUES (?,'胶囊','胶囊里的橘子汽水','2023-01-01')", [user.id])
  const entries = await suggest(friend)
  assert.deepEqual(entries.map(row => [row.kind, row.id]), [['letter', old], ['journal', diary]])
  assert.equal(entries[0].label, '写给阿禾')
  assert.deepEqual(entries.map(row => row.canAttach), [true, false])
  const manual = async target => (await request(user, 'user/memories/search', { ...target, keyword: '橘子汽水' })).list
  const forFriend = await manual(friend)
  assert.deepEqual(forFriend.filter(item => item.canAttach).map(item => item.id), [old])
  const forSelf = await manual({ recipient: '十年后的自己' })
  assert.deepEqual(forSelf.filter(item => item.canAttach).map(item => item.kind), ['journal'])
  for (const entry of entries) {
    assert.match(entry.version, /^[a-f0-9]{64}$/)
    assert.ok(entry.term && entry.excerpt.includes(entry.term))
    assert.ok(Array.from(entry.excerpt).length <= 160 && entry.excerpt.isWellFormed())
    assert.equal(entry.body, undefined)
  }
  assert.doesNotMatch(JSON.stringify(entries), /第二段|另一位|另一个|未来日记|尚未投递|只有回信|胶囊/)
  const all = await search('橘子汽水')
  assert.equal(all.length, 3)
  assert.match(JSON.stringify(all), /另一位朋友/)
  assert.doesNotMatch(JSON.stringify(all), /另一个|未来日记|尚未投递|只有回信|胶囊/)
  assert.equal(all.find(entry => entry.kind === 'letter' && entry.id === old).version, entries[0].version)
  assert.equal(ai.mock.callCount(), 0)
})

test('generic friend and lover labels do not link identities, but specific parent aliases and names work', async () => {
  await oldLetter('老朋友', '一封泛称的信')
  await oldLetter('亲爱的', '另外一封泛称的信', { recipient: '十年后的爱人' })
  const mom = await oldLetter('妈', '小巷的风铃还响着。', { recipient: '十年后的父母' })
  await oldLetter('爸爸', '另一只风铃', { recipient: '十年后的爸爸' })
  for (const [recipient, salutation] of [['朋友', '老朋友'], ['爱人', '亲爱的'], ['朋友', ''], ['自己', '亲爱的我']]) {
    assert.deepEqual(await suggest({ recipient: '十年后的' + recipient, salutation, content: '我想你了。' }), [])
  }
  const entries = await suggest({ recipient: '十年后的妈妈', salutation: '亲爱的妈妈', content: '我想你了。' })
  assert.deepEqual(entries.map(item => [item.id, item.term]), [[mom, '']])
  const matching = await suggest({ recipient: '十年后的父母', salutation: '妈妈', content: '听见风铃了。' })
  assert.deepEqual(matching.map(item => item.id), [mom])
  for (const invalid of [{}, { ...friend, salutation: ['昵称'] }, { ...friend, content: 'a'.repeat(5001) }]) {
    await request(user, 'user/memories/suggest', invalid, 'POST', 400)
  }
})

test('suggestions search across batches, cap and deduplicate results without resorting to unrelated diary entries', async () => {
  await db.transaction(({ run }) => {
    for (let i = 0; i < 205; i++) {
      run("INSERT INTO letters(user_id,recipient,salutation,content) VALUES (?,'十年后的朋友','小满',?)",
        [user.id, i < 200 ? '这里无关' : '梧桐树下等你' + (i % 4)])
    }
  })
  const matches = await suggest({ ...friend, salutation: '小满', content: '那棵梧桐树还在吗？' })
  assert.equal(matches.length, 3)
  assert.equal(new Set(matches.map(row => row.excerpt)).size, 3)
  assert.ok(matches.every(row => row.term && row.excerpt.includes('梧桐树')))
})

test('send verifies the record and uses only the approved edit, with no source ID in AI messages or letter', async t => {
  const ai = provider(t)
  const original = '独处时记下的秘密，旧相机里只剩两张底片。'
  await journal('2024-05-01', original)
  const [entry] = await search('旧相机')
  const body = letter({ recipient: '十年后的自己', salutation: '我', memoryRef: ref(entry), memory: '旧相机里还剩底片。', memoryOrigin: 'same' })
  const result = await request(user, 'letters/send', body)
  const messages = JSON.parse(ai.mock.calls[0].arguments[1].body).messages
  assert.match(messages[0].content, /当年你写的日记/)
  assert.ok(messages[1].content.includes(body.memory))
  assert.ok(!JSON.stringify(messages).includes(entry.version))
  assert.doesNotMatch(JSON.stringify(messages), /独处时|两张底片|2024-05-01|memoryRef/)
  const saved = await db.get('SELECT * FROM letters WHERE id=?', [result.id])
  assert.doesNotMatch(JSON.stringify(saved), /旧相机|底片|memoryRef/)
  await db.run('DELETE FROM journal_entries WHERE id=?', [entry.id])
  assert.deepEqual(await request(user, 'letters/send', body), result)
  await request(user, 'letters/send', { ...body, requestId: randomBytes(16).toString('hex') }, 'POST', 409)
  assert.equal(ai.mock.callCount(), 1)
})

test('stale, foreign and malformed references are rejected before calling AI, including previously valid dates', async t => {
  const ai = provider(t)
  const id = await journal('2024-05-02', '本来写在玻璃窗上。')
  const [item] = await search('玻璃窗')
  const body = letter({ memoryRef: ref(item), memory: item.excerpt })
  await request(admin, 'letters/send', body, 'POST', 409)
  for (const invalid of [{ note: false }, { memory: 0, memoryRef: null, isPublic: true }, { memoryRef: { ...ref(item), kind: 'capsule' } }, { memoryRef: { ...ref(item), version: 'x' } },
    { memory: '' }, { isPublic: true }, { deliverOn: '2099-01-01' }]) {
    await assert.rejects(sendLetter(user.id, { ...body, ...invalid }), err => (err.status || err.statusCode) === 400)
  }
  await db.run("UPDATE journal_entries SET content='已经重写' WHERE id=?", [id])
  await request(user, 'letters/send', body, 'POST', 409)
  const old = await oldLetter('阿禾', '短暂出现的月亮')
  const [entry] = await search('短暂出现')
  await db.run("UPDATE letters SET deliver_on='2099-01-01' WHERE id=?", [old])
  await assert.rejects(sendLetter(user.id, letter({ memoryRef: ref(entry), memory: entry.excerpt })), /无法阅读/)
  assert.equal(ai.mock.callCount(), 0)
})

test('manual cross-addressee selection does not assign the old relationship to the current recipient', async t => {
  const ai = provider(t)
  await oldLetter('阿满', '分给阿满的汽水')
  const [item] = await search('分给阿满')
  for (const salutation of ['阿禾', '阿满']) {
    await sendLetter(user.id, letter({ ...friend, salutation, memoryRef: ref(item), memory: '那瓶汽水。' }))
    const messages = JSON.parse(ai.mock.calls.at(-1).arguments[1].body).messages
    if (salutation === '阿禾') assert.doesNotMatch(JSON.stringify(messages), /阿满|那瓶汽水|同一称呼的旧信/)
    else {
      assert.match(messages[0].content, /同一称呼的旧信/)
      assert.match(messages[1].content, /那瓶汽水/)
    }
  }
})

test('legacy preview rechecks the stored addressee and ignores forged origins and sent dates', async t => {
  const ai = provider(t)
  await oldLetter('阿春', '春游带上黄铜口琴。')
  const [item] = await search('黄铜口琴')
  const input = { ...friend, memory: item.excerpt, memoryRef: ref(item), memoryOrigin: 'same', sentAt: '2101-01-01' }
  await request(user, 'ai/reply', input)
  assert.doesNotMatch(ai.mock.calls[0].arguments[1].body, /黄铜口琴|2101|2111/)
  await request(user, 'ai/reply', { ...input, salutation: '阿春' })
  assert.match(ai.mock.calls[1].arguments[1].body, /黄铜口琴/)
  await request(admin, 'ai/reply', input, 'POST', 409)
  assert.equal(ai.mock.callCount(), 2)
})

test('a due scheduled letter stays out of suggestions until the writer opens it', async () => {
  const id = await oldLetter('小川', '想去看萤火虫。', { due: '2024-01-08' })
  const query = { ...friend, salutation: '小川', content: '又到萤火虫出来的季节。' }
  assert.deepEqual(await suggest(query), [])
  await db.run('UPDATE letters SET read_at=CURRENT_TIMESTAMP WHERE id=?', [id])
  const [opened] = await suggest(query)
  assert.equal(opened.id, id)
  assert.equal(opened.label, '写给小川')
})

test('an unsuccessful send rechecks the source on retry before it can call the provider again', async t => {
  const id = await journal('2024-08-12', '旧照片背面写着我们的名字。')
  const [item] = await search('旧照片背面')
  const input = letter({ memoryRef: ref(item), memory: item.excerpt })
  const ai = t.mock.method(global, 'fetch', async () => Response.json({ choices: [] }))
  await assert.rejects(sendLetter(user.id, input), err => err.status === 503)
  await db.run("UPDATE journal_entries SET content = '新内容' WHERE id = ?", [id])
  await assert.rejects(sendLetter(user.id, input), err => err.status === 409)
  assert.equal(ai.mock.callCount(), 1)
  const row = await db.get('SELECT * FROM letter_receipts WHERE user_id=? AND request_id=?', [user.id, input.requestId])
  assert.equal(row.letter_id, null)
  assert.doesNotMatch(JSON.stringify(row), /旧照片|新内容|memoryRef/)
})

test('duplicate matches retain the newest source and ambiguous family greetings do not merge', async () => {
  const input = { recipient: '十年后的妈妈', salutation: '妈妈', content: '我们再去逛花市吧。' }
  const recipient = input.recipient
  await oldLetter('妈妈', '花市的茉莉又开了。', { recipient })
  const newest = await oldLetter('妈', '花市的茉莉又开了。', { recipient })
  await oldLetter('王阿姨', '另一位家人给我买的花市门票。', { recipient })
  const matches = await suggest(input)
  assert.deepEqual(matches.map(entry => entry.id), [newest])
})

test('higher scoring read-only journals never displace a matching attachable letter', async () => {
  const target = { ...friend, salutation: '小禾', content: '还记得橘子汽水和梧桐树吗？' }
  const id = await oldLetter(target.salutation, '那一年去买橘子汽水，回来下起了雨。')
  for (let day = 1; day <= 3; day++) {
    await journal('2025-03-0' + day, '橘子汽水和梧桐树，散步第' + day + '天。')
  }
  const entries = await suggest(target)
  assert.equal(entries[0].id, id)
  assert.deepEqual(entries.map(item => [item.kind, item.canAttach]),
    [['letter', true], ['journal', false], ['journal', false]])
  const recent = await oldLetter('小夏', '上个月一起去看了场电影。')
  const [fallback] = await suggest({ ...target, salutation: '小夏' })
  assert.deepEqual([fallback.kind, fallback.id, fallback.term, fallback.canAttach], ['letter', recent, '', true])
  const self = await suggest({ recipient: '十年后的自己', content: target.content })
  assert.ok(self.length === 3 && self.every(item => item.kind === 'journal' && item.canAttach))
})

test('replaying a failed diary draft through delivery persists only the checked reply, once', async t => {
  await journal('2024-11-02', '曲子才练到第八小节。我给自己留了个念想，哪天能弹完，第一排的位子一定给阿禾。')
  const [item] = await search('第八小节')
  const input = letter({ ...friend, content: '阿禾，那首曲子我今天终于从头弹到尾了。中间有个地方弹错了，我居然没停。',
    memory: item.excerpt, memoryRef: ref(item) })
  const drafts = [
    '第八小节那句我还记得，你说过老卡在那儿。现在能一口气到尾，错一个音也不停，这比弹得干净更让我高兴。第一排的位子我收下了，哪天你弹给我听，我就坐那儿，听你错过去也不出声。',
    '听到你说没停，我心里一下子松了。以前你总是一错就从头再来，这次能接着往下走，比弹对整首还让我高兴。哪天弹给我听听吧，错的那个地方我也想听。'
  ]
  const ai = t.mock.method(global, 'fetch', async () => Response.json({ choices: [{ message: { content: drafts.shift() } }] }))
  const saved = await request(user, 'letters/send', input)
  assert.deepEqual(await request(user, 'letters/send', input), saved)
  assert.equal(ai.mock.callCount(), 2)
  assert.doesNotMatch(ai.mock.calls[0].arguments[1].body, /第八小节|第一排/)
  assert.doesNotMatch(ai.mock.calls[1].arguments[1].body, /第八小节|第一排/)
  const rows = await db.all('SELECT reply FROM letters WHERE user_id=? AND content=?', [user.id, input.content])
  assert.equal(rows.length, 1)
  assert.equal(rows[0].reply, saved.reply)
  assert.match(saved.reply, /^听到你说没停，我心里一下子松了。哪天弹给我听听吧，错的那个地方我也想听。\n\n—— 你的朋友，于/)
})
