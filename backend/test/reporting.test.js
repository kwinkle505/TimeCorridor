const { test, after } = require('node:test')
const assert = require('node:assert/strict')
const { mkdtempSync } = require('node:fs')
const { rm, rmdir } = require('node:fs/promises')
const { tmpdir } = require('node:os')
const { join } = require('node:path')

const testDir = mkdtempSync(join(tmpdir(), 'timecorridor-reporting-'))
const databasePath = join(testDir, 'reporting.sqlite')
process.env.DB_PATH = databasePath

const { close, get, ready, run } = require('../db')
const { getAnnualReview } = require('../services/annualReview')
const { readUserStats } = require('../services/userData')

after(async () => {
  await close()
  for (const suffix of ['', '-shm', '-wal']) {
    await rm(databasePath + suffix, { force: true })
  }
  await rmdir(testDir)
})

test('personal reports bind named parameters and return only the current account records', async () => {
  await ready
  const { lastID: ownerId } = await run("INSERT INTO users (username, password_hash) VALUES ('owner', 'fixture')")
  const { lastID: otherId } = await run("INSERT INTO users (username, password_hash) VALUES ('other', 'fixture')")
  for (const id of [ownerId, otherId]) {
    await run(
      "INSERT INTO letters (user_id, recipient, content, created_at) VALUES (?, 'self', 'fixture', '2025-06-01 12:00:00')",
      [id]
    )
  }
  await run(
    "INSERT INTO journal_entries (user_id, entry_date, mood, content) VALUES (?, '2025-06-01', 'calm', 'fixture')",
    [ownerId]
  )

  const ownerStats = await readUserStats(get, ownerId, '2025-12-31')
  const ownerReview = await getAnnualReview(ownerId, '2025', '2025-12-31')
  const otherReview = await getAnnualReview(otherId, '2025', '2025-12-31')

  assert.equal(ownerStats.letterCount, 1)
  assert.equal(ownerReview.totals.letters, 1)
  assert.equal(ownerReview.totals.journal, 1)
  assert.equal(ownerReview.months[5].journal, 1)
  assert.equal(otherReview.totals.journal, 0)
})

test('timeline isolates accounts, anniversaries, sealed records and AI excerpts', async () => {
  const { timeline } = require('../services/timeline')
  const { lastID: id } = await run("INSERT INTO users (username, password_hash) VALUES ('reader', 'fixture')")
  const { lastID: other } = await run("INSERT INTO users (username, password_hash) VALUES ('neighbor', 'fixture')")
  for (const user of [id, other]) {
    await run("INSERT INTO letters (user_id, recipient, content, created_at, deliver_on) VALUES (?, 'self', 'sealed', '2025-06-01 10:00:00', '2027-01-01')", [user])
    await run("INSERT INTO journal_entries (user_id, entry_date, mood, content) VALUES (?, '2025-06-01', 'calm', ?)", [user, 'a'.repeat(190)])
    await run("INSERT INTO capsules (user_id, name, items, open_date, created_at) VALUES (?, 'capsule', 'secret', '2028-06-01', '2026-06-01 10:00:00')", [user])
  }
  const search = keyword => timeline(id, '2026-06-01', { mode: 'memory', keyword, size: 10, offset: 0 })
  assert.equal((await search('sealed')).list.length, 0)
  assert.equal((await search('secret')).list.length, 0)
  assert.equal((await search('a')).list.length, 1)
  await run("UPDATE journal_entries SET content = content || '薄荷' WHERE user_id = ?", [id])
  assert.match((await search('薄荷')).list[0].excerpt, /薄荷/)
  const read = (mode, today = '2026-06-01', size = 12, offset = 0) => timeline(id, today, { mode, size, offset })
  const result = await read('all')
  assert.equal(result.list.length, 3)
  assert.equal(result.list[0].kind, 'capsule')
  assert.doesNotMatch(JSON.stringify(result), /secret|sealed/)
  assert.equal((await read('anniversary')).list.length, 2)
  const memory = await read('memory')
  assert.equal(memory.list.length, 1)
  assert.equal(memory.list[0].excerpt.length, 160)
  assert.equal((await read('memory', '2027-01-01')).list.length, 2)
  assert.equal((await read('all', undefined, 2)).hasMore, true)
  assert.equal((await read('all', undefined, 2, 2)).list.length, 1)
})
