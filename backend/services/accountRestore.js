const { createHmac, randomBytes, createHash } = require('node:crypto')
const { transaction } = require('../db')
const { ValidationError, validateDate, getLocalDateString } = require('../utils/validate')
const { journalMoods } = require('./journal')
const { unsafeResponse } = require('./replySafety')
const { readableLetterSQL } = require('./letterDelivery')

// 预览凭据仅在当前进程有效，不在服务器暂存上传的文件。
const previewKey = randomBytes(32)
const skipped = ['user_badges', 'user_visit_days', 'letter_likes', 'capsule_likes', 'wall_likes']
const locked = Symbol('sealed')
const unavailable = Symbol('unavailable')
const emptyCounts = () => ({ added: 0, duplicate: 0, conflict: 0, locked: 0, invalid: 0, ignored: 0, omittedReplies: 0 })
const object = row => row && typeof row === 'object' && !Array.isArray(row)

function check(condition) {
  if (!condition) throw new ValidationError('记录格式不符合要求')
}
function text(value, max, required = false) {
  if (value == null && !required) return ''
  check(typeof value === 'string' && value.length <= max && !value.includes('\0') && (!required || value.trim()))
  return value
}
function stamp(value) {
  check(typeof value === 'string' && /^\d{4}-\d\d-\d\d[ T]\d\d:\d\d:\d\d(?:\.\d{1,6})?(?:Z|[+-]\d\d:\d\d)?$/.test(value))
  validateDate(value.slice(0, 10), true)
  check(Number.isFinite(Date.parse(value)))
  return value
}
function day(value, today) {
  check(typeof value === 'string' && validateDate(value, true) === value && value <= today)
  return value
}
function list(raw, limit) {
  const items = JSON.parse(text(raw ?? '[]', 3 * 1024 * 1024))
  check(Array.isArray(items) && items.length <= limit)
  return items
}
function tags(raw) {
  return JSON.stringify(list(raw, 20).map(tag => text(tag, 80, true)))
}
function capsuleItems(raw) {
  const items = list(raw, 50).map(item => {
    if (typeof item === 'string') return text(item, 100, true)
    check(object(item) && ['photo', 'word', 'sentence', 'song', 'secret', 'wish'].includes(item.type))
    const clean = { type: item.type, content: text(item.content, 10000) }
    if (item.image) {
      check(item.type === 'photo' && typeof item.image === 'string' &&
        /^data:image\/(?:png|jpeg|gif|webp|avif|bmp);base64,[A-Za-z0-9+/]+={0,2}$/.test(item.image))
      clean.image = item.image
    }
    return clean
  })
  return JSON.stringify(items)
}
function safeReply(row, counts) {
  const reply = text(row.reply, 12000)
  if (reply && unsafeResponse(reply)) {
    counts.omittedReplies++
    return ''
  }
  return reply
}

// 白名单以外的字段（包括公开标记、AI 来源、账号权限和互动计数）一律不写入。
const readers = {
  reply_notes: r => ({ content: text(r.content, 300, true) }),
  letters(r, { today, counts }) {
    if (r.locked || r.unread || !r.content || (r.deliver_on && (!r.read_at || r.deliver_on > today))) return locked
    return {
      recipient: text(r.recipient, 100, true), salutation: text(r.salutation, 80),
      content: text(r.content, 10000, true), moods: tags(r.moods), types: tags(r.types),
      write_date: text(r.write_date, 50), created_at: stamp(r.created_at),
      deliver_on: r.deliver_on ? day(r.deliver_on, today) : null,
      read_at: r.deliver_on ? stamp(r.read_at) : null, reply: safeReply(r, counts),
      is_public: 0, reply_shareable: 0
    }
  },
  capsules(r, { today }) {
    if (r.opened !== 1 || r.items == null || (typeof r.open_date === 'string' && r.open_date.slice(0, 10) > today)) return locked
    const date = text(r.open_date, 50, true)
    day(date.slice(0, 10), today)
    return { name: text(r.name, 100, true), items: capsuleItems(r.items), created_at: stamp(r.created_at),
      open_date: date, opened: 1, is_public: 0 }
  },
  wall_messages: r => ({
    content: text(r.content, 500, true), type: text(r.type, 30) || 'encourage',
    is_public: 0, created_at: stamp(r.created_at)
  }),
  treehole_messages: (r, { counts }) => ({
    content: text(r.content, 2000, true), emotion: text(r.emotion, 50), song: text(r.song, 200),
    created_at: stamp(r.created_at), reply: safeReply(r, counts), reply_source: 'restored'
  }),
  journal_entries(r, { today }) {
    check(journalMoods.some(item => item.value === r.mood))
    return { entry_date: day(r.entry_date, today), mood: r.mood, content: text(r.content, 5000, true),
      created_at: stamp(r.created_at), updated_at: stamp(r.updated_at) }
  },
  challenge_records: (r, { today }) => ({
    date: day(r.date, today), content: text(r.content, 5000, true), created_at: stamp(r.created_at)
  }),
  quote_favorites: r => ({
    quote_text: text(r.quote_text, 5000, true), quote_source: text(r.quote_source, 500), created_at: stamp(r.created_at)
  }),
  bookmarks(r, { get }) {
    check(['wall', 'story'].includes(r.kind) && Number.isSafeInteger(r.target_id) && r.target_id > 0)
    const source = r.kind === 'wall' ? 'wall_messages WHERE is_public=1' : 'letters WHERE is_public=1 AND ' + readableLetterSQL()
    if (!get('SELECT 1 FROM ' + source + ' AND id=?', [r.target_id])) return unavailable
    return { kind: r.kind, target_id: r.target_id, created_at: stamp(r.created_at) }
  }
}

// 按业务内容与原时间匹配，避免用备份中的自增 ID 覆盖现在的记录。
const identity = {
  reply_notes: [], letters: ['created_at','recipient','content'], capsules: ['created_at','name','open_date'],
  wall_messages: ['created_at','type','content'], treehole_messages: ['created_at','content'],
  journal_entries: ['entry_date'], challenge_records: ['date'], quote_favorites: ['quote_text','quote_source'],
  bookmarks: ['kind','target_id']
}
const compare = {
  reply_notes: ['content'], journal_entries: ['content','mood'], challenge_records: ['content'],
  letters: ['reply','salutation','deliver_on'], treehole_messages: ['reply'], capsules: ['items']
}
function fingerprint(row, columns) {
  return createHash('sha256').update(JSON.stringify(columns.map(name => row[name] ?? ''))).digest('hex')
}

function validateBackup(user, backup) {
  if (!object(backup) || backup.version !== 1 || !object(backup.profile) || !Array.isArray(backup.letters)) {
    throw new ValidationError('请选择从个人中心导出的账号 JSON 文件')
  }
  if (backup.profile.id !== user.id || backup.profile.username !== user.username) {
    throw new ValidationError('仅能恢复当前账号导出的文件')
  }
  let total = 0
  for (const name of [...Object.keys(readers), ...skipped]) {
    if (backup[name] === undefined) continue
    if (!Array.isArray(backup[name])) throw new ValidationError('备份中的记录列表格式错误')
    total += backup[name].length
    if (total > 20000) throw new ValidationError('每次最多核对 20000 条记录')
    if (backup[name].some(row => !object(row) || row.user_id !== user.id)) {
      throw new ValidationError('文件中有记录不属于当前账号，未执行恢复')
    }
  }
}

function insert(run, table, uid, fields) {
  const names = Object.keys(fields)
  run('INSERT INTO ' + table + '(user_id,' + names.join(',') + ') VALUES (?,' + names.map(() => '?').join(',') + ')',
    [uid, ...Object.values(fields)])
}

function restoreUserData(user, input) {
  const { backup, confirmation } = input || {}
  validateBackup(user, backup)
  const apply = confirmation !== undefined
  if (apply && (typeof confirmation !== 'string' || !/^[0-9a-f]{64}$/.test(confirmation))) {
    throw new ValidationError('请先预览恢复内容')
  }
  const digest = createHmac('sha256', previewKey).update(String(user.id))
  return transaction(({ get, all, run }) => {
    const summary = emptyCounts()
    const details = {}
    const today = getLocalDateString()
    const pending = []
    for (const [table, read] of Object.entries(readers)) {
      if (!backup[table]?.length) continue
      const counts = details[table] = emptyCounts()
      const keys = identity[table]
      const values = compare[table] || []
      const fields = keys.concat(values).join(',')
      const existing = new Map()
      for (const row of all('SELECT ' + fields + ' FROM ' + table + ' WHERE user_id=?', [user.id])) {
        existing.set(fingerprint(row, keys), fingerprint(row, values))
      }
      for (const row of backup[table]) {
        let record
        try {
          record = read(row, { today, counts, get })
        } catch (err) {
          if (!(err instanceof ValidationError || err instanceof SyntaxError)) throw err
          counts.invalid++
          continue
        }
        if (record === locked) { counts.locked++; continue }
        if (record === unavailable) { counts.ignored++; continue }
        const key = fingerprint(record, keys)
        const value = fingerprint(record, values)
        if (existing.has(key)) {
          if (existing.get(key) === value) counts.duplicate++
          else counts.conflict++
          continue
        }
        existing.set(key, value)
        counts.added++
        digest.update(table).update(JSON.stringify(record))
        if (apply) pending.push([table, record])
      }
      for (const name of Object.keys(summary)) summary[name] += counts[name]
    }
    for (const name of skipped) summary.ignored += backup[name]?.length || 0
    const token = digest.update(JSON.stringify({ summary, details })).digest('hex')
    if (!apply) return { summary, details, confirmation: token, applied: false }
    if (confirmation !== token) {
      const error = new Error('备份内容或账号记录已变化，请重新预览后再确认')
      error.status = 409
      error.expose = true
      throw error
    }
    for (const [table, record] of pending) insert(run, table, user.id, record)
    return { summary, details, applied: true }
  })
}

module.exports = { restoreUserData }
