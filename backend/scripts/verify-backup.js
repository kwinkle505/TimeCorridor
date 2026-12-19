const fs = require('node:fs')
const path = require('node:path')
const { createHash } = require('node:crypto')
const { DatabaseSync } = require('node:sqlite')

const quote = name => '"' + name.replaceAll('"', '""') + '"'
const suffixes = ['-wal', '-shm', '-journal']

async function checksum(file) {
  const hash = createHash('sha256')
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk)
  return hash.digest('hex')
}

function checkSnapshot(file) {
  if (!fs.statSync(file).isFile() || suffixes.some(ext => fs.existsSync(file + ext))) {
    throw new Error('请输入 backup 命令生成的独立快照，不要使用运行中的数据库')
  }
  const db = new DatabaseSync(file, { readOnly: true })
  try {
    for (const [table, names] of [['users', ['id', 'username', 'password_hash']], ['letters', ['id', 'user_id', 'content', 'recipient']]]) {
      const columns = db.prepare('PRAGMA table_info(' + table + ')').all().map(row => row.name)
      if (!names.every(name => columns.includes(name))) throw new Error('缺少时空回廊的账号或信件结构')
    }
    if (db.prepare('PRAGMA integrity_check').get().integrity_check !== 'ok') throw new Error('快照完整性检查未通过')
  } finally { db.close() }
}

function checkUpgrade(db) {
  // 只检查本次新增列的历史默认值，已存在的字段可能已合法修改。
  for (const [table, name, value] of [
    ['users', 'auth_version', 0], ['users', 'treehole_version', 0],
    ['letters', 'reply_shareable', 0], ['wall_messages', 'is_public', 1]
  ]) {
    const columns = schema => db.prepare('PRAGMA ' + schema + '.table_info(' + table + ')').all()
    const col = columns('main').find(c => c.name === name)
    if (!col?.notnull || col.dflt_value !== String(value)) throw new Error('迁移字段检查未通过')
    if (!columns('baseline').some(c => c.name === name) &&
        db.prepare('SELECT 1 FROM main.' + table + ' WHERE ' + name + ' IS NOT ? LIMIT 1').get(value)) {
      throw new Error('历史记录的新增字段默认值与预期不符')
    }
  }
  const has = db.prepare('SELECT 1 FROM main.sqlite_schema WHERE type=? AND name=?')
  if (!has.get('table', 'community_moderation') || !has.get('trigger', 'forget_hidden_wall')) {
    throw new Error('缺少审核结构或收藏清理规则')
  }
  for (const index of ['idx_inbox_order', 'idx_story_recent', 'idx_story_popular', 'idx_wall_recent',
    'idx_wall_popular', 'idx_letters_replied', 'idx_letters_shared_by_owner', 'idx_capsules_timeline']) {
    if (!has.get('index', index)) throw new Error('缺少升级后的索引')
  }
}

// 对旧表的原列做双向差集，并计入重复次数，日志中不输出任何记录值。
function compareDatabases(before, after, { upgraded = true } = {}) {
  const db = new DatabaseSync(after, { readOnly: true })
  try {
    db.prepare('ATTACH DATABASE ? AS baseline').run(fs.realpathSync(before))
    db.exec('PRAGMA query_only=ON; PRAGMA temp_store=MEMORY; BEGIN')
    for (const schema of ['main', 'baseline']) {
      const result = db.prepare('PRAGMA ' + schema + '.integrity_check').get()
      if (result.integrity_check !== 'ok') throw new Error('数据库完整性检查未通过')
    }
    const tables = db.prepare("SELECT name FROM baseline.sqlite_schema WHERE type='table' AND name NOT LIKE 'sqlite_%'").all()
    if (!tables.some(row => row.name === 'letters')) throw new Error('缺失信件表')
    for (const { name } of tables) {
      const table = quote(name)
      const columns = schema => db.prepare('PRAGMA ' + schema + '.table_info(' + table + ')').all().map(c => c.name)
      const current = new Set(columns('main'))
      const previous = columns('baseline')
      if (!previous.every(col => current.has(col))) throw new Error('升级后的数据库缺少原表或原始字段')
      const fields = previous.map(quote).join(', ')
      const rows = schema => 'SELECT ' + fields + ', count(*) FROM ' + schema + '.' + table + ' GROUP BY ' + fields
      const different = db.prepare('SELECT EXISTS (' + rows('main') + ' EXCEPT ' + rows('baseline') +
        ') OR EXISTS (' + rows('baseline') + ' EXCEPT ' + rows('main') + ') AS changed').get().changed
      if (different) throw new Error('检测到原有记录差异，请先核对快照与当前库')
    }
    if (upgraded) checkUpgrade(db)
    db.exec('COMMIT')
    return tables.length
  } finally { db.close() }
}

async function rehearse(input) {
  if (!input) throw new Error('用法：npm run verify:backup -- <快照路径>')
  const source = fs.realpathSync(input)
  if (suffixes.some(ext => fs.existsSync(source + ext))) throw new Error('仅支持独立快照，请先运行 backup')
  const original = await checksum(source)
  const folder = fs.mkdtempSync(path.join(path.dirname(source), 'rehearsal-'))
  const baseline = path.join(folder, 'baseline.sqlite')
  const copy = path.join(folder, 'upgrade.sqlite')
  try {
    fs.copyFileSync(source, baseline, fs.constants.COPYFILE_EXCL)
    if (await checksum(baseline) !== original) throw new Error('快照复制检查失败')
    checkSnapshot(baseline)
    fs.copyFileSync(baseline, copy, fs.constants.COPYFILE_EXCL)
    // db.js 在首次加载时确定文件路径。只在独立命令中加载它，不启动 HTTP 或读取 .env。
    process.env.DB_PATH = copy
    const db = require('../db')
    try { await db.ready } finally { await db.close() }
    const count = compareDatabases(baseline, copy)
    if (await checksum(source) !== original) throw new Error('检查期间快照发生了变化')
    return count
  } finally {
    for (const file of [copy, baseline]) {
      for (const ext of [...suffixes, '']) fs.rmSync(file + ext, { force: true })
    }
    fs.rmdirSync(folder)
  }
}

if (require.main === module) {
  rehearse(process.argv[2]).then(count => {
    console.log('升级演练通过，' + count + ' 张旧表的全部原字段和重复次数一致。源快照未改变，临时副本已清理。')
  }).catch(error => {
    console.error('升级演练失败。' + error.message)
    process.exitCode = 1
  })
}

module.exports = { compareDatabases }
