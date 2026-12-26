const { DatabaseSync } = require('node:sqlite')
const path = require('path')
const fs = require('node:fs')
const { databasePath } = require('./config')

const dbPath = databasePath()
fs.mkdirSync(path.dirname(dbPath), { recursive: true })
// 保留原驱动的外键行为，既有数据库可能包含历史关联记录。
const db = new DatabaseSync(dbPath, { enableForeignKeyConstraints: false })
db.exec('PRAGMA busy_timeout = 5000')

function bindingValue(value) {
  return typeof value === 'boolean' ? Number(value) : value ?? null
}

function bindings(params) {
  if (Array.isArray(params)) return params.map(bindingValue)
  return [Object.fromEntries(Object.entries(params).map(([name, value]) => [name, bindingValue(value)]))]
}

function runStatement(sql, params = []) {
  const { lastInsertRowid, changes } = db.prepare(sql).run(...bindings(params))
  return { lastID: lastInsertRowid, changes }
}

function getRow(sql, params = []) {
  return db.prepare(sql).get(...bindings(params))
}

function getRows(sql, params = []) {
  return db.prepare(sql).all(...bindings(params))
}

// 整个事务独占连接，避免并发请求把语句插入别人的事务。
let pending = Promise.resolve()
function enqueue(operation) {
  const result = pending.then(operation)
  pending = result.catch(() => {})
  return result
}

const run = (sql, params) => enqueue(() => runStatement(sql, params))
const get = (sql, params) => enqueue(() => getRow(sql, params))
const all = (sql, params) => enqueue(() => getRows(sql, params))
const close = () => enqueue(() => db.close())

function transaction(callback) {
  return enqueue(async () => {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = await callback({ run: runStatement, get: getRow, all: getRows })
      db.exec('COMMIT')
      return result
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  })
}

// 初始化表
async function initTables() {
  await get('PRAGMA journal_mode = WAL')
  // 用户表
  await run(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      username TEXT UNIQUE NOT NULL,
      password_hash TEXT NOT NULL,
      nickname TEXT,
      avatar TEXT,
      role TEXT DEFAULT 'user' CHECK(role IN ('user', 'admin')),
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `)

  await run(`
    CREATE TABLE IF NOT EXISTS reply_notes (
      user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      content TEXT NOT NULL
    )
  `)

  // 信件表
  await run(`
    CREATE TABLE IF NOT EXISTS letters (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      recipient TEXT NOT NULL,
      salutation TEXT,
      content TEXT NOT NULL,
      moods TEXT,
      types TEXT,
      reply TEXT,
      is_public INTEGER DEFAULT 0,
      write_date TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `)

  // 仅保存请求指纹和结果引用，私密附件不写入回执。
  await run(`CREATE TABLE IF NOT EXISTS letter_receipts (
    id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL, request_id TEXT NOT NULL, fingerprint TEXT NOT NULL,
    letter_id INTEGER UNIQUE, created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(user_id, request_id)
  )`)
  await run(`CREATE TABLE IF NOT EXISTS story_moderation (
    letter_id INTEGER PRIMARY KEY, admin_id INTEGER NOT NULL, reason TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`)
  await run(`CREATE TRIGGER IF NOT EXISTS forget_letter_metadata AFTER DELETE ON letters
    BEGIN
      DELETE FROM letter_receipts WHERE letter_id=OLD.id;
      DELETE FROM story_moderation WHERE letter_id=OLD.id;
    END`)

  // 树洞消息表
  await run(`
    CREATE TABLE IF NOT EXISTS treehole_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      emotion TEXT,
      reply TEXT,
      song TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `)

  // 时光胶囊表
  await run(`
    CREATE TABLE IF NOT EXISTS capsules (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      name TEXT NOT NULL,
      items TEXT NOT NULL,
      open_date TEXT NOT NULL,
      is_public INTEGER DEFAULT 0,
      opened INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `)

  // 留言墙表
  await run(`
    CREATE TABLE IF NOT EXISTS wall_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      content TEXT NOT NULL,
      type TEXT DEFAULT 'encourage',
      likes INTEGER DEFAULT 0,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `)

  // 历史留言保持原展示范围，账号恢复和下架的记录只留给作者。
  const wallColumns = await all('PRAGMA table_info(wall_messages)')
  if (!wallColumns.some(column => column.name === 'is_public')) {
    await run('ALTER TABLE wall_messages ADD COLUMN is_public INTEGER NOT NULL DEFAULT 1')
  }
  await run(`CREATE TABLE IF NOT EXISTS community_moderation (
    kind TEXT NOT NULL CHECK(kind IN ('wall','capsule')), target_id INTEGER NOT NULL, admin_id INTEGER NOT NULL,
    reason TEXT NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP, PRIMARY KEY(kind, target_id)
  )`)
  await run(`CREATE TRIGGER IF NOT EXISTS forget_wall_moderation AFTER DELETE ON wall_messages
    BEGIN DELETE FROM community_moderation WHERE kind='wall' AND target_id=OLD.id; END`)
  await run(`CREATE TRIGGER IF NOT EXISTS forget_capsule_moderation AFTER DELETE ON capsules
    BEGIN DELETE FROM community_moderation WHERE kind='capsule' AND target_id=OLD.id; END`)

  // 句签收藏表
  await run(`
    CREATE TABLE IF NOT EXISTS quote_favorites (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      quote_text TEXT NOT NULL,
      quote_source TEXT,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `)

  // 每日挑战打卡表
  await run(`
    CREATE TABLE IF NOT EXISTS challenge_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      date TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (user_id) REFERENCES users(id)
    )
  `)

  await run(`
    CREATE TABLE IF NOT EXISTS user_visit_days (
      user_id INTEGER NOT NULL REFERENCES users(id),
      date TEXT NOT NULL,
      PRIMARY KEY (user_id, date)
    )
  `)

  await run(`
    CREATE TABLE IF NOT EXISTS journal_entries (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id),
      entry_date TEXT NOT NULL,
      mood TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      UNIQUE (user_id, entry_date)
    )
  `)

  await run(`
    CREATE TABLE IF NOT EXISTS bookmarks (
      user_id INTEGER NOT NULL,
      kind TEXT NOT NULL CHECK(kind IN ('story','wall')),
      target_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY(user_id, kind, target_id)
    )
  `)
  // 历史数据库未启用外键，清理规则覆盖作者、管理员及账号清空操作。
  await run(`CREATE TRIGGER IF NOT EXISTS forget_private_story AFTER UPDATE OF is_public ON letters
    WHEN NEW.is_public = 0 BEGIN DELETE FROM bookmarks WHERE kind='story' AND target_id=OLD.id; END`)
  await run(`CREATE TRIGGER IF NOT EXISTS forget_deleted_story AFTER DELETE ON letters
    BEGIN DELETE FROM bookmarks WHERE kind='story' AND target_id=OLD.id; END`)
  await run(`CREATE TRIGGER IF NOT EXISTS forget_deleted_wall AFTER DELETE ON wall_messages
    BEGIN DELETE FROM bookmarks WHERE kind='wall' AND target_id=OLD.id; END`)
  await run(`CREATE TRIGGER IF NOT EXISTS forget_hidden_wall AFTER UPDATE OF is_public ON wall_messages
    WHEN NEW.is_public = 0 BEGIN DELETE FROM bookmarks WHERE kind='wall' AND target_id=OLD.id; END`)

  const treeholeColumns = await all('PRAGMA table_info(treehole_messages)')
  if (!treeholeColumns.some(column => column.name === 'reply_source')) {
    await run('ALTER TABLE treehole_messages ADD COLUMN reply_source TEXT')
  }

  const letterColumns = new Set((await all('PRAGMA table_info(letters)')).map(column => column.name))
  if (!letterColumns.has('deliver_on')) await run('ALTER TABLE letters ADD COLUMN deliver_on TEXT')
  if (!letterColumns.has('read_at')) await run('ALTER TABLE letters ADD COLUMN read_at DATETIME')
  if (!letterColumns.has('likes')) await run('ALTER TABLE letters ADD COLUMN likes INTEGER DEFAULT 0')

  await run(`
    CREATE TABLE IF NOT EXISTS user_badges (
      user_id INTEGER NOT NULL REFERENCES users(id),
      badge_id TEXT NOT NULL,
      earned_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (user_id, badge_id)
    )
  `)

  // 按账号和服务端自然日统计有效 AI 回复及尚在生成的预占次数。
  await run(`
    CREATE TABLE IF NOT EXISTS ai_usage_daily (
      date TEXT NOT NULL,
      user_id INTEGER NOT NULL,
      count INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY (date, user_id)
    )
  `)

  // 历史记录无法追溯附件，回信只留给作者，原信的公开状态保持不变。
  if (!letterColumns.has('reply_shareable')) await run('ALTER TABLE letters ADD COLUMN reply_shareable INTEGER NOT NULL DEFAULT 0')

  const userColumns = (await all('PRAGMA table_info(users)')).map(column => column.name)
  if (!userColumns.includes('auth_version')) {
    await run('ALTER TABLE users ADD COLUMN auth_version INTEGER NOT NULL DEFAULT 0')
  }
  if (!userColumns.includes('treehole_version')) {
    await run('ALTER TABLE users ADD COLUMN treehole_version INTEGER NOT NULL DEFAULT 0')
  }
  if (!userColumns.includes('gender')) {
    await run("ALTER TABLE users ADD COLUMN gender TEXT DEFAULT 'secret'")
  }

  // 信件共鸣表（记录用户对哪些信件点过共鸣）
  await run(`
    CREATE TABLE IF NOT EXISTS letter_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      letter_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, letter_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (letter_id) REFERENCES letters(id)
    )
  `)

  const capsuleColumns = (await all('PRAGMA table_info(capsules)')).map(column => column.name)
  if (!capsuleColumns.includes('likes')) {
    await run('ALTER TABLE capsules ADD COLUMN likes INTEGER DEFAULT 0')
  }

  // 胶囊点赞表（记录用户对哪些胶囊点过赞）
  await run(`
    CREATE TABLE IF NOT EXISTS capsule_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      capsule_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, capsule_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (capsule_id) REFERENCES capsules(id)
    )
  `)

  // 留言墙点赞表
  await run(`
    CREATE TABLE IF NOT EXISTS wall_likes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL,
      message_id INTEGER NOT NULL,
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(user_id, message_id),
      FOREIGN KEY (user_id) REFERENCES users(id),
      FOREIGN KEY (message_id) REFERENCES wall_messages(id)
    )
  `)

  // ========== 索引 ==========
  const indexes = [
    'CREATE INDEX IF NOT EXISTS idx_letters_user_id ON letters(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_letters_delivery ON letters(user_id, deliver_on, read_at) WHERE deliver_on IS NOT NULL',
    'CREATE INDEX IF NOT EXISTS idx_letters_public ON letters(is_public)',
    // 保留原先的混合时间格式与同一秒内的 ID 顺序。公开索引不存储正文。
    'CREATE INDEX IF NOT EXISTS idx_inbox_order ON letters(user_id, julianday(created_at) DESC, id DESC, created_at)',
    "CREATE INDEX IF NOT EXISTS idx_letters_replied ON letters(user_id) WHERE reply <> ''",
    'CREATE INDEX IF NOT EXISTS idx_letters_shared_by_owner ON letters(user_id) WHERE is_public=1',
    'CREATE INDEX IF NOT EXISTS idx_story_recent ON letters(is_public, julianday(created_at) DESC, id DESC) WHERE is_public=1',
    'CREATE INDEX IF NOT EXISTS idx_story_popular ON letters(is_public, likes DESC, julianday(created_at) DESC, id DESC, deliver_on, read_at) WHERE is_public=1',
    'CREATE INDEX IF NOT EXISTS idx_capsules_user_id ON capsules(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_capsules_timeline ON capsules(user_id, created_at)',
    'CREATE INDEX IF NOT EXISTS idx_capsules_public ON capsules(is_public)',
    'CREATE INDEX IF NOT EXISTS idx_wall_user_id ON wall_messages(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_wall_recent ON wall_messages(is_public, julianday(created_at) DESC, id DESC) WHERE is_public=1',
    'CREATE INDEX IF NOT EXISTS idx_wall_popular ON wall_messages(is_public, likes DESC, julianday(created_at) DESC, id DESC) WHERE is_public=1',
    'CREATE INDEX IF NOT EXISTS idx_treehole_user_id ON treehole_messages(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_quotes_user_id ON quote_favorites(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_challenge_user_id ON challenge_records(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_challenge_date ON challenge_records(date)',
    'CREATE INDEX IF NOT EXISTS idx_letter_likes_user ON letter_likes(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_letter_likes_letter ON letter_likes(letter_id)',
    'CREATE INDEX IF NOT EXISTS idx_capsule_likes_user ON capsule_likes(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_capsule_likes_capsule ON capsule_likes(capsule_id)',
    'CREATE INDEX IF NOT EXISTS idx_wall_likes_user ON wall_likes(user_id)',
    'CREATE INDEX IF NOT EXISTS idx_wall_likes_message ON wall_likes(message_id)'
  ]
  for (const sql of indexes) {
    await run(sql)
  }

  console.log('数据库表初始化完成')
}

const ready = initTables()

module.exports = { run, get, all, transaction, ready, close }
