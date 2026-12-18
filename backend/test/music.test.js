const assert = require('node:assert/strict')
const { test, before, after } = require('node:test')
const { once } = require('node:events')
const { mkdtempSync, writeFileSync, rmSync } = require('node:fs')
const { tmpdir } = require('node:os')
const { join } = require('node:path')
const Koa = require('koa')
const { serveFrontend } = require('../middleware/frontend')

let dir, server, base
const get = (range, file = '/bgm.mp3', headers = {}) =>
  fetch(base + file, { headers: { Range: range, ...headers } })

before(async () => {
  dir = mkdtempSync(join(tmpdir(), 'corridor-music-'))
  for (const file of ['bgm.mp3', 'bgm-2.mp3', 'index.html']) {
    writeFileSync(join(dir, file), 'abcdefghij')
  }
  server = new Koa().use(serveFrontend(dir)).listen(0, '127.0.0.1')
  await once(server, 'listening')
  base = 'http://127.0.0.1:' + server.address().port
})

after(async () => {
  if (server) await new Promise(resolve => {
    server.close(resolve)
    server.closeAllConnections()
  })
  if (dir) rmSync(dir, { recursive: true, force: true })
})

test('音乐可按字节读取开头、末尾和任意播放进度', async () => {
  for (const [range, span, body] of [
    ['bytes=0-1', '0-1', 'ab'], ['bytes=3-', '3-9', 'defghij'],
    ['bytes=-4', '6-9', 'ghij'], ['bytes=6-42', '6-9', 'ghij'],
    ['bytes=-20', '0-9', 'abcdefghij']
  ]) {
    const res = await get(range, '/bgm-2.mp3?v=1')
    assert.equal(res.status, 206)
    assert.equal(res.headers.get('accept-ranges'), 'bytes')
    assert.equal(res.headers.get('content-type'), 'audio/mpeg')
    assert.equal(res.headers.get('content-range'), 'bytes ' + span + '/10')
    assert.equal(res.headers.get('content-length'), String(body.length))
    assert.equal(await res.text(), body)
  }
})

test('越界范围无正文，缺失的音乐不会错误返回首页', async () => {
  for (const range of ['bytes=10-', 'bytes=-0', 'bytes=6-2']) {
    const res = await get(range)
    assert.equal(res.status, 416)
    assert.equal(res.headers.get('content-range'), 'bytes */10')
    assert.equal(await res.text(), '')
  }
  assert.equal((await get('bytes=0-', '/bgm-3.mp3')).status, 404)
})

test('HEAD 和整曲仍可用，过期的 If-Range、多个范围和其他资源按完整请求处理', async () => {
  const head = await fetch(base + '/bgm.mp3', { method: 'HEAD' })
  assert.equal(head.status, 200)
  assert.equal(head.headers.get('content-length'), '10')
  assert.equal(await head.text(), '')
  const modified = head.headers.get('last-modified')
  assert.ok(modified)
  const part = await get('bytes=1-3', '/bgm.mp3', { 'If-Range': modified })
  assert.equal(part.status, 206)
  assert.equal(await part.text(), 'bcd')
  for (const res of [
    await fetch(base + '/bgm.mp3'), await get('bytes=1-4', '/bgm.mp3', { 'If-Range': '"old"' }),
    await get('bytes=1-2,4-5'), await get('bytes=0-1', '/index.html')
  ]) {
    assert.equal(res.status, 200)
    assert.equal(res.headers.get('content-range'), null)
    assert.equal(await res.text(), 'abcdefghij')
  }
})
