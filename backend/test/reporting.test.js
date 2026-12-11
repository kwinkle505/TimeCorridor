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
