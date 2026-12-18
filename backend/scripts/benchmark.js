const assert = require('node:assert/strict')
const { performance } = require('node:perf_hooks')
const { isolatedApp } = require('./isolated-app')

const users = 64
const count = 240
const levels = [1, 8, 16, 32]
const repeats = process.argv.includes('--single') ? 1 : 3

async function seed(db) {
  // All dates and data are synthetic. Distribute interleaved writes across the accounts.
  const series = n => 'WITH RECURSIVE seq(i) AS (VALUES(0) UNION ALL SELECT i+1 FROM seq WHERE i+1<' + n + ') '
  await db.transaction(({ run }) => {
    run(series(users) + "INSERT INTO users(username,nickname,password_hash) SELECT 'bench'||i,'读者'||i,'unused' FROM seq")
    run(series(users * 200) + `INSERT INTO letters(user_id,recipient,content,moods,reply,reply_shareable,is_public,likes,created_at)
      SELECT 1+i%64,'十年后的朋友','第'||i||'封，'||?, '["calm"]', ?,0, (i/64)%4=0, i%41, datetime('2023-01-01','+'||i||' minutes') FROM seq`,
      ['上星期五，我又经过了那座桥。'.repeat(12), '保留在信箱里的回信。'.repeat(8)])
    run(series(users * 100) + `INSERT INTO wall_messages(user_id,content,type,likes,created_at)
      SELECT 1+i%64,'天光正好 '||i,'share',i%23,datetime('2023-02-01','+'||i||' minutes') FROM seq`)
    run(series(users * 90) + `INSERT INTO journal_entries(user_id,entry_date,mood,content)
      SELECT 1+i%64,date('2023-01-01','+'||(i/64)||' days'),'calm','今天的日记 '||i FROM seq`)
  })
  const { generateToken } = require('../middleware/auth')
  return (await db.all('SELECT id,username,role FROM users ORDER BY id')).map(user => ({
    id: user.id, authorization: 'Bearer ' + generateToken(user)
  }))
}

const routes = [
  ['inbox', '/api/letters/my?size=12', (v, id) => v.total === 200 && v.list.length === 12 && v.list.every(row => row.user_id === id)],
  ['stories', '/api/letters/public?size=12', v => v.total === 3200 && v.list.length === 12 && v.list.every(row => row.reply === '')],
  ['wall', '/api/wall?size=12', v => v.total === 6400 && v.list.length === 12 && v.list.every(row => row.user_id === undefined)],
  ['timeline', '/api/user/timeline?size=12', v => v.hasMore && v.list.length === 12],
  ['profile', '/api/user/profile', (v, id) => v.id === id && v.stats.letterCount === 200],
  ['popular', '/api/wall?sort=hot&size=12', v => v.total === 6400 && v.list.length === 12 && v.list.every(r => r.likes === 22)],
  ['journal', '/api/journal?month=2023-01', v => v.entries.length === 31],
  ['write', '/api/journal', (v, uid, serial) => v.id > 0 && v.content === '基准日记 ' + serial]
]
const percentile = (values, percent) => [...values].sort((a, b) => a - b)[Math.ceil(values.length * percent / 100) - 1]
const round = value => Math.round(value * 10) / 10

async function measure({ request, db }) {
  const accounts = await seed(db)
  const timings = new Map(routes.map(([name]) => [name, []]))
  const errors = []
  let written = 0
  let checks = 0
  async function run(concurrency, n, warmup = false) {
    const samples = []
    let issued = 0
    async function worker() {
      while (issued < n) {
        const i = issued++
        const [name, path, valid] = routes[i % routes.length]
        const { id, authorization } = accounts[(i + Math.floor(i / 8)) % users]
        const options = { headers: { authorization }, signal: AbortSignal.timeout(15000) }
        const serial = written
        if (name === 'write') {
          const date = new Date(Date.UTC(2020, 0, 1 + written++)).toISOString().slice(0, 10)
          options.method = 'POST'
          options.headers['Content-Type'] = 'application/json'
          options.body = JSON.stringify({ date, mood: 'happy', content: '基准日记 ' + serial })
        }
        const t = performance.now()
        try {
          const result = await request(path, options)
          const json = await result.json()
          assert.ok(result.ok && json.code === 200 && valid(json.data, id, serial), name + ' HTTP ' + result.status)
          checks++
        } catch (err) { errors.push(name + ' ' + err.message) }
        const elapsed = performance.now() - t
        samples.push(elapsed)
        if (concurrency === 1 && !warmup) timings.get(name).push(elapsed)
      }
    }
    const start = performance.now()
    const startCpu = process.cpuUsage()
    await Promise.all(Array.from({ length: concurrency }, worker))
    const cpu = process.cpuUsage(startCpu)
    return {
      rps: round(n * 1000 / (performance.now() - start)),
      cpuMs: round((cpu.user + cpu.system) / 1000 / n),
      p50: round(percentile(samples, 50)), p95: round(percentile(samples, 95)), p99: round(percentile(samples, 99))
    }
  }
  await run(8, 80, true)
  if (errors.length) throw new Error('预热检查失败 ' + errors.slice(0, 3).join(', '))
  const rounds = new Map(levels.map(level => [level, []]))
  for (let repeat = 0; repeat < repeats; repeat++) {
    const order = (repeat + Number(process.argv.includes('--reverse'))) % 2 ? [...levels].reverse() : levels
    for (const level of order) rounds.get(level).push(await run(level, count))
  }
  const medians = Object.fromEntries([...rounds].map(([level, entries]) => [
    level, Object.fromEntries(['rps', 'p50', 'p95', 'p99', 'cpuMs'].map(key => [key, percentile(entries.map(r => r[key]), 50)]))
  ]))
  const serialMs = Object.fromEntries([...timings].map(([name, values]) => [name, round(percentile(values, 50))]))
  const saved = (await db.get("SELECT COUNT(*) n FROM journal_entries WHERE content LIKE '基准日记 %'")).n
  console.log(JSON.stringify({ node: process.version, count, repeats, medians, serialMs, checks, saved, errors: errors.length }))
  assert.equal(errors.length, 0, errors.slice(0, 3).join(', '))
  assert.equal(saved, written)
  assert.equal(checks, 80 + count * levels.length * repeats)
}

isolatedApp({}, measure).catch(err => {
  console.error(err)
  process.exitCode = 1
})
