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

test('treehole context excludes foreign, deleted, oversized and template turns', async () => {
  const { readTurns } = require('../services/treeholeContext')
  const { lastID: owner } = await run("INSERT INTO users (username, password_hash) VALUES ('talker', 'fixture')")
  const { lastID: other } = await run("INSERT INTO users (username, password_hash) VALUES ('outsider', 'fixture')")
  const ids = []
  for (const [id, source] of [[owner, 'ai'], [owner, 'template'], [other, 'ai']]) {
    const row = await run('INSERT INTO treehole_messages (user_id, content, reply, reply_source) VALUES (?, ?, ?, ?)',
      [id, 'record-' + source, 'response-' + source, source])
    ids.push(row.lastID)
  }
  assert.deepEqual(await readTurns(owner, [ids[1], ids[0]]), [
    { role: 'user', content: 'record-ai' },
    { role: 'assistant', content: 'response-ai' },
    { role: 'user', content: 'record-template' }
  ])
  for (const input of [undefined, ids, [ids[2]], [ids[0], ids[0]], [1, 2, 3, 4, 5], ['1']]) {
    assert.deepEqual(await readTurns(owner, input), [])
  }
  await run('DELETE FROM treehole_messages WHERE user_id = ?', [owner])
  assert.deepEqual(await readTurns(owner, ids.slice(0, 2)), [])
})

test('community sorts globally and keeps bookmarks private through visibility and account changes', async () => {
  const { listPosts, bookmark } = require('../services/community')
  const { exportUserData, clearUserContent } = require('../services/userData')
  const { transaction } = require('../db')
  const { lastID: author } = await run("INSERT INTO users (username, password_hash) VALUES ('writer', 'fixture')")
  const { lastID: reader } = await run("INSERT INTO users (username, password_hash) VALUES ('collector', 'fixture')")
  const { lastID: story } = await run(`INSERT INTO letters
    (user_id, recipient, content, reply, moods, is_public, likes, created_at)
    VALUES (?, 'self', 'test', 'needle', '["思念"]', 1, 12, '2024-01-01')`, [author])
  await run("INSERT INTO letters (user_id, recipient, content, is_public) VALUES (?, 'self', 'new', 1)", [author])
  const { lastID: wall } = await run("INSERT INTO wall_messages (user_id, content, type) VALUES (?, 'hello', 'thanks')", [author])
  const list = (kind, user, query) => listPosts(kind, user, query, { page: 1, size: 1, offset: 0 })
  assert.equal((await list('story', null, { sort: 'hot' })).list[0].id, story)
  assert.equal((await list('story', null, { mood: '思念', q: 'NEEDLE' })).total, 1)
  assert.equal((await list('story', null, { mood: '思' })).total, 0)
  for (const [kind, id] of [['story', story], ['wall', wall]]) {
    assert.ok(await bookmark(kind, reader, id, true))
    assert.ok(await bookmark(kind, reader, id, true))
    assert.equal((await list(kind, reader, { saved: '1' })).total, 1)
    assert.equal((await list(kind, author, { saved: '1' })).total, 0)
  }
  assert.equal((await exportUserData(reader)).bookmarks.length, 2)
  await run('UPDATE letters SET is_public=0 WHERE id=?', [story])
  assert.equal(await bookmark('story', reader, story, true), false)
  assert.equal((await exportUserData(reader)).bookmarks.length, 1)
  await run('DELETE FROM wall_messages WHERE id=?', [wall])
  assert.equal((await exportUserData(reader)).bookmarks.length, 0)
  await run('UPDATE letters SET is_public=1 WHERE id=?', [story])
  assert.ok(await bookmark('story', reader, story, true))
  await transaction(({ run }) => clearUserContent(run, reader))
  assert.equal((await exportUserData(reader)).bookmarks.length, 0)
  assert.equal((await get('SELECT likes FROM letters WHERE id=?', [story])).likes, 12)
})

test('year recap counts distinct days, includes leap day, and excludes sealed text and other users', async () => {
  const { lastID: id } = await run("INSERT INTO users (username, password_hash) VALUES ('recap', 'fixture')")
  const { lastID: stranger } = await run("INSERT INTO users (username, password_hash) VALUES ('stranger', 'fixture')")
  for (const [who, text, due] of [[id, '薄荷发芽了', null], [id, '旅行', '2027-01-01'], [stranger, '工作', null]]) {
    await run("INSERT INTO letters (user_id, recipient, content, reply, deliver_on, created_at) VALUES (?, 'self', ?, '音乐', ?, '2024-02-29 10:00:00')", [who, text, due])
  }
  await run("INSERT INTO journal_entries (user_id, entry_date, mood, content) VALUES (?, '2024-02-29', 'happy', '薄荷薄荷')", [id])
  await run("INSERT INTO journal_entries (user_id, entry_date, mood, content) VALUES (?, '2024-03-01', 'calm', '今天')", [id])
  const review = await getAnnualReview(id, '2024', '2026-01-01')
  assert.equal(review.activeDays, 2)
  assert.equal(review.writingDays['2024-02-29'], 2)
  assert.equal(review.milestones.length, 2)
  assert.deepEqual(review.themes, [{ label: '植物', count: 2 }])
  assert.doesNotMatch(JSON.stringify(review), /薄荷|旅行|音乐|工作/)
  assert.equal((await getAnnualReview(id, '2023', '2026-01-01')).activeDays, 0)
})

test('favorites merge only accessible records, support filtering, pagination and withdrawal', async () => {
  const { favorites, bookmark } = require('../services/community')
  const { lastID: owner } = await run("INSERT INTO users (username,password_hash) VALUES ('shelf', 'fixture')")
  const { lastID: author } = await run("INSERT INTO users (username,password_hash) VALUES ('poet', 'fixture')")
  const { lastID: story } = await run("INSERT INTO letters (user_id,recipient,content,is_public) VALUES (?, 'self', 'note', 1)", [author])
  const { lastID: wall } = await run("INSERT INTO wall_messages (user_id, content) VALUES (?, 'public')", [author])
  await bookmark('story', owner, story, true)
  await bookmark('wall', owner, wall, true)
  await run("INSERT INTO quote_favorites (user_id,quote_text) VALUES (?, 'private')", [owner])
  const read = (user, kind = 'all', offset = 0) => favorites(user, kind, { size: 2, offset })
  assert.equal((await read(owner)).total, 3)
  assert.equal((await read(owner, 'all', 2)).list.length, 1)
  assert.equal((await read(author)).total, 0)
  assert.equal((await read(owner, 'quote')).list[0].content, 'private')
  await run('UPDATE letters SET is_public=0 WHERE id=?', [story])
  assert.equal((await read(owner, 'story')).total, 0)
})

test('reply notes are exported and cleared only for the owner', async () => {
  await ready
  const { transaction } = require('../db')
  const { exportUserData, clearUserContent } = require('../services/userData')
  const ids = []
  for (const name of ['note-a', 'note-b']) {
    const { lastID } = await run("INSERT INTO users (username, password_hash) VALUES (?, 'fixture')", [name])
    ids.push(lastID)
    await run('INSERT INTO reply_notes (user_id, content) VALUES (?, ?)', [lastID, name])
  }
  assert.deepEqual((await exportUserData(ids[0])).reply_notes.map(row => row.content), ['note-a'])
  await transaction(({ run }) => clearUserContent(run, ids[0]))
  assert.equal((await exportUserData(ids[0])).reply_notes.length, 0)
  assert.equal((await exportUserData(ids[1])).reply_notes[0].content, 'note-b')
})

test('style preview counts only own immediate self letters and never returns excerpts', async () => {
  await ready
  const { all } = require('../db')
  const { writingStyle } = require('../services/writingStyle')
  const { lastID: owner } = await run("INSERT INTO users (username, password_hash) VALUES ('voice', 'test')")
  const { lastID: other } = await run("INSERT INTO users (username, password_hash) VALUES ('voice2', 'test')")
  assert.equal((await writingStyle(all, owner)).estimated, false)
  for (const [id, recipient, due] of [[owner,'朋友',null], [other,'自己',null], [owner,'自己','2099-01-01']]) {
    await run("INSERT INTO letters (user_id, recipient, deliver_on, content) VALUES (?, ?, ?, '说实话…')", [id, recipient, due])
  }
  for (let n = 0; n < 2; n++) {
    await run("INSERT INTO letters (user_id, recipient, content, reply) VALUES (?, '十年后的自己', '秘密。哈哈！', '说实话…')", [owner])
  }
  const report = await writingStyle(all, owner)
  assert.equal(report.count, 2)
  assert.deepEqual(report.options.map(item => item.key), ['short', 'laugh', 'lively'])
  assert.doesNotMatch(JSON.stringify(report), /秘密|说实话/)
  for (let n = 0; n < 20; n++) {
    await run("INSERT INTO letters (user_id, recipient, content) VALUES (?, '自己', '换一种写法。')", [owner])
  }
  const recent = await writingStyle(all, owner)
  assert.equal(recent.count, 20)
  assert.deepEqual(recent.options.map(item => item.key), ['short'])
})
