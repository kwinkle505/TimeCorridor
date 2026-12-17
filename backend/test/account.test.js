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
