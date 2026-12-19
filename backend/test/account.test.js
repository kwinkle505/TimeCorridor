const { test, before, after } = require('node:test')
const assert = require('node:assert/strict')
const { once } = require('node:events')
const { mkdtempSync, rmSync, rmdirSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const { randomBytes } = require('node:crypto')
const jwt = require('jsonwebtoken')
const directory = mkdtempSync(join(tmpdir(), 'tc-account-'))
const file = join(directory, 'isolated.sqlite')
const random = () => randomBytes(8).toString('hex')
Object.assign(process.env, {
  NODE_ENV: 'test', DB_PATH: file, JWT_SECRET: random() + random(), TRUST_PROXY: '0',
  DEEPSEEK_API_KEY: '', SILICONFLOW_API_KEY: ''
})
const app = require('../server')
const db = require('../db')
const { generateToken } = require('../middleware/auth')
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
  rmdirSync(directory)
})
async function request(route, token, method = 'GET', body, status = 200) {
  const r = await fetch('http://127.0.0.1:' + server.address().port + '/api/' + route, {
    method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: 'Bearer ' + token } : {}) },
    body: body && JSON.stringify(body)
  })
  const result = await r.json()
  assert.equal(r.status, status, route + ' ' + result.message)
  return result.data
}
async function account() {
  const username = random()
  const { lastID: id } = await db.run("INSERT INTO users(username,password_hash) VALUES (?,'unused')", [username])
  return { id, username, token: generateToken({ id, username, role: 'user' }) }
}

test('a nickname is persisted for the owner without changing login name, role or another account', async () => {
  const owner = await account()
  const other = await account()
  const result = await request('user/profile', owner.token, 'PUT', { nickname: '  海风  ', role: 'admin', username: 'someone' })
  assert.equal(result.nickname, '海风')
  assert.equal(result.username, owner.username)
  assert.equal(result.role, 'user')
  assert.equal(result.password_hash, undefined)
  assert.equal((await request('user/profile', other.token)).nickname, null)
  for (const nickname of ['', ' ', 'x'.repeat(31), [], 'a\nb']) {
    await request('user/profile', owner.token, 'PUT', { nickname }, 400)
  }
  assert.equal((await request('user/profile', owner.token)).nickname, '海风')
})

test('only a verified password change invalidates the previous and legacy sessions', async () => {
  const username = random()
  const password = random()
  const next = random()
  const created = await request('auth/register', null, 'POST', { username, password })
  const legacyToken = jwt.sign({ id: created.user.id }, process.env.JWT_SECRET, { expiresIn: '1h' })
  const other = await account()
  await request('user/profile', legacyToken)
  for (const [oldPassword, newPassword] of [['wrong', next], [password, password], [password, '字'.repeat(25)], [password, 'short']]) {
    await request('user/password', created.token, 'PUT', { oldPassword, newPassword }, 400)
  }
  await request('user/profile', created.token)
  await request('user/password', created.token, 'PUT', { oldPassword: password, newPassword: next })
  for (const token of [created.token, legacyToken]) await request('user/profile', token, 'GET', null, 401)
  await request('user/profile', other.token)
  await request('auth/login', null, 'POST', { username, password }, 400)
  const loggedIn = await request('auth/login', null, 'POST', { username, password: next })
  const profile = await request('user/profile', loggedIn.token)
  assert.equal(profile.id, created.user.id)
  assert.equal(profile.auth_version, undefined)
  const exported = await request('user/data', loggedIn.token)
  assert.equal(exported.profile.auth_version, undefined)
  assert.equal(exported.profile.password_hash, undefined)
})

const { clearUserContent } = require('../services/userData')
const { readTurns } = require('../services/treeholeContext')
const restore = (token, backup, confirmation, status) =>
  request('user/data/restore', token, 'POST', { backup, confirmation }, status)

test('a real export can be previewed and merged privately without restoring AI or social credentials', async () => {
  const { id, token } = await account()
  const other = await account()
  const foreign = await request('wall', other.token, 'POST', { content: '春日', type: 'thanks' })
  await request('wall/' + foreign.id + '/bookmark', token, 'PUT', { saved: true })
  await request('user/reply-note', token, 'PUT', { note: '记得海棠' })
  await db.run("INSERT INTO letters(user_id,recipient,content,reply,is_public,reply_shareable,likes) VALUES(?,'姐姐','早安','收到了',1,1,9)", [id])
  await db.run("INSERT INTO letters(user_id,recipient,content,deliver_on) VALUES(?,'弟弟','未到时间','2999-01-01')", [id])
  await db.run("INSERT INTO capsules(user_id,name,items,open_date,opened,is_public) VALUES(?,'春天',?,'2001-01-02',1,1)",
    [id, JSON.stringify([{ type: 'word', content: '四月' }])])
  await db.run("INSERT INTO capsules(user_id,name,items,open_date) VALUES(?,'未来','[]','2999-01-02')", [id])
  await db.run("INSERT INTO wall_messages(user_id,content,type) VALUES(?,'原来公开','share')", [id])
  await db.run("INSERT INTO treehole_messages(user_id,content,reply,reply_source) VALUES(?,'下雪了','暖和些','ai')", [id])
  await db.run("INSERT INTO challenge_records(user_id,date,content) VALUES(?,'2020-03-04','看河')", [id])
  await db.run("INSERT INTO quote_favorites(user_id,quote_text) VALUES(?,'人间四月天')", [id])
  await db.run("INSERT INTO journal_entries(user_id,entry_date,mood,content) VALUES(?,'2020-03-04','calm','心里很静')", [id])
  const backup = await request('user/data', token)
  assert.equal(backup.letters[1].content, undefined)
  assert.equal(backup.capsules[1].items, null)
  const original = await restore(token, backup)
  assert.equal(original.summary.duplicate, 9)
  assert.equal(original.summary.locked, 2)
  await db.transaction(({ run }) => clearUserContent(run, id))
  const plan = await restore(token, backup)
  assert.equal(plan.applied, false)
  assert.equal(plan.summary.added, 9)
  assert.equal(plan.summary.locked, 2)
  assert.equal((await request('user/data', token)).letters.length, 0)
  assert.ok(!JSON.stringify(plan).includes('记得海棠'))
  await restore(other.token, backup, plan.confirmation, 400)
  await restore(token, backup, 'a'.repeat(64), 409)
  const restored = await restore(token, backup, plan.confirmation)
  assert.equal(restored.applied, true)
  const result = await request('user/data', token)
  assert.equal(result.letters.length, 1)
  assert.equal(result.letters[0].content, '早安')
  assert.equal(result.letters[0].reply, '收到了')
  assert.equal(result.letters[0].likes + result.letters[0].is_public + result.letters[0].reply_shareable, 0)
  assert.equal(result.bookmarks[0].target_id, foreign.id)
  assert.equal(result.treehole_messages[0].reply_source, 'restored')
  assert.deepEqual(await readTurns(id, [result.treehole_messages[0].id]), [])
  assert.equal(result.capsules.length, 1)
  assert.equal(result.capsules[0].is_public, 0)
  assert.equal(result.wall_messages[0].is_public, 0)
  assert.equal((await request('wall/my/archive', token)).list[0].content, '原来公开')
  assert.equal((await request('wall/my/archive', other.token)).total, 0)
  assert.equal((await request('wall', other.token)).list.some(row => row.content === '原来公开'), false)
  await restore(token, backup, plan.confirmation, 409)
  assert.equal((await restore(token, backup)).summary.duplicate, 9)
})

test('capsule creation rejects data that cannot round-trip and restores older oversized originals intact', async () => {
  const { id, token } = await account()
  const create = (items, status = 200) => request('capsules', token, 'POST', {
    name: '旅行日记', items, openDate: '2025-03-01'
  }, status)
  const wish = length => ({ type: 'wish', content: '春'.repeat(length) })
  const valid = [wish(10000), { type: 'photo', image: 'data:image/png;base64,YWJj', content: '海' },
    ...Array(48).fill('旧物')]
  for (const bad of [
    null, {}, [], [null], [wish(10001)], Array(51).fill('旧物'), [{ type: 'other', content: '字' }],
    [{ type: 'word', content: '春\0天' }], [{ type: 'wish', content: 42 }],
    [{ type: 'photo', image: 'https://example.invalid/pic.png' }],
    [{ type: 'song', content: '海', image: 'data:image/png;base64,YWJj' }]
  ]) await create(bad, 400)
  const saved = await create(valid)
  await request('capsules/' + saved.id + '/open', token, 'POST', {})
  const legacy = [wish(10001), ...Array(50).fill('旧物')]
  await db.run("INSERT INTO capsules(user_id,name,items,open_date,opened) VALUES(?,?,?,'2025-03-01',1)",
    [id, '旧版旅行日记', JSON.stringify(legacy)])
  const backup = await request('user/data', token)
  assert.equal(backup.capsules.length, 2)
  await db.transaction(({ run }) => clearUserContent(run, id))
  const plan = await restore(token, backup)
  assert.equal(plan.details.capsules.invalid, 0)
  assert.equal(plan.details.capsules.added, 2)
  await restore(token, backup, plan.confirmation)
  const result = await request('user/data', token)
  assert.deepEqual(result.capsules.map(row => JSON.parse(row.items)), [valid, legacy])
  assert.equal((await restore(token, result)).summary.duplicate, 2)
})

test('restore rejects mixed owners, stale plans and unsafe media, and never overwrites a newer entry', async () => {
  const { id, token } = await account()
  const backup = await request('user/data', token)
  const created_at = '2024-01-05 09:00:00'
  const row = { user_id: id, entry_date: '2024-01-05', mood: 'calm', content: '旧日记', created_at, updated_at: created_at }
  backup.journal_entries.push(row)
  backup.capsules.push({ user_id: id, opened: 1, open_date: '2024-01-05', name: '外链', created_at,
    items: JSON.stringify([{ type: 'photo', image: 'https://example.invalid/photo.png' }]) })
  backup.reply_notes.push({ user_id: id, content: '备份中的便笺' })
  await restore(null, backup, undefined, 401)
  await restore(token, { ...backup, version: 0 }, undefined, 400)
  await restore(token, { ...backup, letters: [{ user_id: id + 1 }] }, undefined, 400)
  const plan = await restore(token, backup)
  assert.equal(plan.summary.invalid, 1)
  assert.equal(plan.summary.added, 2)
  await restore(token, { ...backup, reply_notes: [{ user_id: id, content: '改过' }] }, plan.confirmation, 409)
  await db.run("INSERT INTO journal_entries(user_id,entry_date,mood,content) VALUES(?,'2024-01-05','happy','新日记')", [id])
  await restore(token, backup, plan.confirmation, 409)
  assert.equal((await request('user/reply-note', token)).note, '')
  const fresh = await restore(token, backup)
  assert.equal(fresh.summary.conflict, 1)
  await restore(token, backup, fresh.confirmation)
  const data = await request('user/data', token)
  assert.equal(data.journal_entries[0].content, '新日记')
  assert.equal(data.reply_notes[0].content, '备份中的便笺')
  assert.equal(data.capsules.length, 0)
})

test('the wall requires sign-in and moderation removes all public paths while keeping originals and reasons', async () => {
  const moderator = await account()
  await db.run("UPDATE users SET role='admin' WHERE id=?", [moderator.id])
  const owner = await account()
  const reader = await account()
  const token = moderator.token
  await request('wall', null, 'GET', null, 401)
  await request('admin/community/wall', reader.token, 'GET', null, 403)
  await request('admin/community/unknown', token, 'GET', null, 404)
  await request('admin/users/' + moderator.id + '/role', token, 'PUT', { role: 'user' }, 400)
  const { id } = await request('wall', owner.token, 'POST', { type: 'thanks', content: '待处理留言' })
  const post = (await request('admin/community/wall', token)).list.find(row => row.id === id)
  assert.equal(post.content, '待处理留言')
  assert.equal(post.user_id, undefined)
  assert.equal(post.username, undefined)
  await request('wall/' + id + '/bookmark', reader.token, 'PUT', { saved: true })
  const remove = 'admin/community/wall/' + id + '/takedown'
  const reason = { reason: '含有个人信息' }
  await request(remove, reader.token, 'PUT', reason, 403)
  await request(remove, token, 'PUT', { reason: '  ' }, 400)
  await request(remove, token, 'PUT', reason)
  await request(remove, token, 'PUT', reason, 404)
  await request('wall/' + id + '/like', reader.token, 'POST', {}, 404)
  await request('wall/' + id + '/bookmark', reader.token, 'PUT', { saved: true }, 404)
  assert.equal((await request('wall?saved=1', reader.token)).total, 0)
  assert.equal((await request('user/data', reader.token)).bookmarks.length, 0)
  assert.equal((await request('wall/my/archive', owner.token)).list[0].reason, reason.reason)
  assert.equal((await request('wall/my/archive', reader.token)).total, 0)
  const insertCapsule = async (name, date, visible) => (await db.run(
    'INSERT INTO capsules(user_id,name,items,open_date,is_public) VALUES(?,?,?,?,?)',
    [owner.id, name, JSON.stringify(['胶囊内容']), date, visible])).lastID
  const sealed = await insertCapsule('公开未到期', '2999-01-01', 1)
  const privateId = await insertCapsule('不公开', '2001-01-01', 0)
  const due = await insertCapsule('公开已到期', '2001-01-01', 1)
  const route = 'admin/community/capsule/'
  assert.equal((await request(route + sealed, token)).items, null)
  await request(route + privateId, token, 'GET', null, 404)
  assert.equal(JSON.parse((await request(route + due, token)).items)[0], '胶囊内容')
  assert.ok(!(await request('admin/community/capsule', token)).list.some(c => c.id === privateId))
  await request(route + sealed + '/takedown', token, 'PUT', reason)
  await request(route + sealed, token, 'GET', null, 404)
  const mine = (await request('capsules/my', owner.token)).find(c => c.id === sealed)
  assert.equal(mine.moderation_reason, reason.reason)
  assert.equal(mine.items, null)
  assert.equal(mine.is_public, 0)
  const history = await request('admin/community/history', token)
  assert.equal(history.total, 2)
  assert.ok(history.list.every(row => row.reason === reason.reason && !row.content && !row.name))
  await db.transaction(({ run }) => clearUserContent(run, owner.id))
  assert.equal((await request('admin/community/history', token)).total, 0)
})

test('parallel registration of the same username returns one account and one validation error', async () => {
  const username = random()
  const payload = JSON.stringify({ username, password: random() })
  const submit = () => fetch('http://127.0.0.1:' + server.address().port + '/api/auth/register', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: payload
  }).then(r => r.json())
  const results = await Promise.all([submit(), submit()])
  assert.deepEqual(results.map(r => r.code).sort(), [200, 400])
  assert.equal(results.find(r => r.code === 400).message, '用户名已被注册')
  assert.equal((await db.get('SELECT count(*) n FROM users WHERE username=?', [username])).n, 1)
})

test('indexed feeds preserve time zones, ties, filters, totals and saved-only pagination', async () => {
  const owner = await account()
  const viewer = await account()
  const stamp = '2022-06-20 08:30:00'
  const create = async (value, time, likes, visible = 1) => (await db.run(
    'INSERT INTO wall_messages(user_id,type,content,created_at,likes,is_public) VALUES(?,?,?,?,?,?)',
    [owner.id, 'reflect', value, time, likes, visible])).lastID
  const first = await create('第一条', stamp, 8)
  const second = await create('同一时刻', '2022-06-20T16:30:00+08:00', 8)
  const latest = await create('最新', '2022-06-20 08:31:00', 1)
  await create('仅作者', '2022-06-20 08:32:00', 99, 0)
  await request('wall/' + first + '/bookmark', viewer.token, 'PUT', { saved: true })
  const url = 'wall?type=reflect'
  const all = await request(url, viewer.token)
  assert.equal(all.total, 3)
  assert.equal(all.totalLikes, 17)
  assert.deepEqual(all.list.map(r => r.id), [latest, second, first])
  assert.equal((await request(url + '&sort=hot&page=2&size=1', viewer.token)).list[0].id, first)
  const saved = await request(url + '&saved=1', viewer.token)
  assert.equal(saved.total, 1)
  assert.equal(saved.totalLikes, 8)
  assert.equal(saved.list[0].id, first)
  assert.equal((await request(url + '&saved=1', owner.token)).total, 0)
  const addStory = (date, likes, shared, due) => db.run(
    "INSERT INTO letters(user_id,recipient,content,reply,is_public,created_at,likes,reply_shareable,deliver_on) VALUES(?,'朋友','河岸','帆船',1,?,?,?,?)",
    [owner.id, date, likes, shared, due])
  await addStory(stamp, 10, 0, null)
  await addStory('2022-06-20 08:32:00', 7, 1, null)
  await addStory('2022-06-20 08:33:00', 80, 1, '2999-01-01')
  const feed = await request('letters/public?q=河岸&sort=hot', viewer.token)
  assert.equal(feed.total, 2)
  assert.equal(feed.totalLikes, 17)
  assert.deepEqual(feed.list.map(row => row.reply), ['', '帆船'])
  assert.equal((await request('letters/public?q=帆船', viewer.token)).total, 1)
})
