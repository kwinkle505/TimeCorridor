const { test } = require('node:test')
const assert = require('node:assert/strict')
const { spawnSync } = require('node:child_process')
const fs = require('node:fs')
const { join, resolve } = require('node:path')
const { tmpdir } = require('node:os')
const { DatabaseSync } = require('node:sqlite')
const { compareDatabases } = require('../scripts/verify-backup')

function sample(t) {
  const dir = fs.mkdtempSync(join(tmpdir(), 'tc-snapshot-'))
  const file = join(dir, '原始快照.sqlite')
  const copy = join(dir, 'copy.sqlite')
  t.after(() => {
    for (const name of [file, copy]) {
      for (const ext of ['-shm', '-wal', '-journal', '']) fs.rmSync(name + ext, { force: true })
    }
    fs.rmdirSync(dir)
  })
  const db = new DatabaseSync(file)
  try {
    db.exec(`
      CREATE TABLE users(id INTEGER PRIMARY KEY, username TEXT UNIQUE, password_hash TEXT);
      CREATE TABLE letters(id INTEGER PRIMARY KEY, user_id INTEGER, content TEXT, recipient TEXT,
        reply TEXT, is_public INTEGER, created_at TEXT);
      CREATE TABLE wall_messages(id INTEGER PRIMARY KEY, user_id INTEGER, content TEXT, likes INTEGER, created_at TEXT);
      CREATE TABLE legacy_notes(content TEXT);
      INSERT INTO users VALUES(1, 'reader', 'unused');
      INSERT INTO letters VALUES(7,1,'private-fixture','friend','private-response',1,'2024-01-01 00:00:00');
      INSERT INTO wall_messages VALUES(3,1,'test',2,'2024-01-02 00:00:00');
      INSERT INTO legacy_notes VALUES(NULL),('same'),('same');
    `)
  } finally { db.close() }
  return { dir, file, copy }
}

const check = (file, dbPath) => spawnSync(process.execPath, [resolve(__dirname, '../scripts/verify-backup.js'), file], {
  windowsHide: true, encoding: 'utf8', env: { ...process.env, DB_PATH: dbPath }
})

test('backup rehearsal migrates a private copy, preserves original bytes and ignores the configured DB_PATH', t => {
  const { dir, file, copy } = sample(t)
  const original = fs.readFileSync(file)
  const result = check(file, copy)
  assert.equal(result.status, 0, result.stderr)
  assert.match(result.stdout, /4 张旧表/)
  assert.doesNotMatch(result.stdout + result.stderr, /private-fixture|private-response/)
  assert.deepEqual(fs.readFileSync(file), original)
  assert.deepEqual(fs.readdirSync(dir), ['原始快照.sqlite'])
})

test('a snapshot from a newer account preserves revoked sessions, private messages and allowed public replies', t => {
  const { file, copy } = sample(t)
  const db = new DatabaseSync(file)
  try {
    db.exec(`ALTER TABLE users ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE users ADD COLUMN treehole_version INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE letters ADD COLUMN reply_shareable INTEGER NOT NULL DEFAULT 0;
      ALTER TABLE wall_messages ADD COLUMN is_public INTEGER NOT NULL DEFAULT 1;
      UPDATE users SET auth_version=3, treehole_version=8;
      UPDATE letters SET reply_shareable=1;
      UPDATE wall_messages SET is_public=0;`)
  } finally { db.close() }
  const result = check(file, copy)
  assert.equal(result.status, 0, result.stderr)
})

test('comparison rejects changed contents, missing duplicates, extra rows and removed fields', t => {
  const { file, copy } = sample(t)
  const compare = () => compareDatabases(file, copy, { upgraded: false })
  for (const sql of [
    "UPDATE letters SET content='changed'",
    "DELETE FROM legacy_notes WHERE rowid=2",
    "INSERT INTO legacy_notes VALUES('extra')",
    'ALTER TABLE letters DROP COLUMN reply'
  ]) {
    fs.copyFileSync(file, copy)
    assert.equal(compare(), 4)
    const db = new DatabaseSync(copy)
    try { db.exec(sql) } finally { db.close() }
    assert.throws(compare, /差异|缺少/)
  }
})

test('non-databases and databases with a WAL file are rejected without creating any replacement', t => {
  const { dir, file, copy } = sample(t)
  fs.writeFileSync(file + '-wal', 'fixture')
  assert.notEqual(check(file, copy).status, 0)
  assert.equal(fs.existsSync(copy), false)
  fs.writeFileSync(copy, 'invalid')
  assert.notEqual(check(copy, file).status, 0)
  assert.deepEqual(fs.readdirSync(dir).sort(), ['copy.sqlite', '原始快照.sqlite', '原始快照.sqlite-wal'].sort())
})
