const { mkdtempSync, rmSync, rmdirSync } = require('node:fs')
const { join, resolve } = require('node:path')
const { tmpdir } = require('node:os')
const { once } = require('node:events')
const { randomBytes } = require('node:crypto')

// Only for the standalone smoke and performance commands. They have no target URL option.
async function isolatedApp({ frontend = false, model } = {}, exercise) {
  if (require.cache[require.resolve('../db')]) throw new Error('请在独立进程运行测试')
  const directory = mkdtempSync(join(tmpdir(), 'time-corridor-test-'))
  const file = join(directory, 'isolated.sqlite')
  const host = '127.0.0.1'
  Object.assign(process.env, {
    DB_PATH: file, NODE_ENV: 'production', TRUST_PROXY: '0', HOST: host, PORT: '3001', CORS_ORIGIN: '',
    FRONTEND_DIST: resolve(process.env.SMOKE_DIST || join(__dirname, '../../frontend/dist')),
    SERVE_FRONTEND: String(frontend), JWT_SECRET: randomBytes(32).toString('hex'),
    DEEPSEEK_API_KEY: model ? 'local-fixture' : '', SILICONFLOW_API_KEY: ''
  })
  const localFetch = global.fetch
  global.fetch = async (_url, options) => {
    if (!model) throw new Error('测试禁止外部访问')
    return Response.json({ choices: [{ finish_reason: 'stop', message: { content: model(JSON.parse(options.body)) } }] })
  }
  let db
  let server
  try {
    db = require('../db')
    const app = require('../server')
    await db.ready
    server = app.listen(0, host)
    await once(server, 'listening')
    const base = 'http://' + host + ':' + server.address().port
    const request = (path, opts = {}) => {
      if (!path.startsWith('/api/')) throw new Error('仅允许本机测试 API')
      return localFetch(base + path, { ...opts, redirect: 'error' })
    }
    await exercise({ db, base, request })
  } finally {
    if (server) await new Promise(resolve => {
      server.close(resolve)
      server.closeAllConnections()
    })
    if (db) await db.close()
    global.fetch = localFetch
    for (const ext of ['', '-wal', '-shm', '-journal']) rmSync(file + ext, { force: true })
    rmdirSync(directory)
  }
}

module.exports = { isolatedApp }
