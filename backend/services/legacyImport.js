const { transaction } = require('../db')
const { encodeCapsuleItems } = require('./capsuleItems')
const { validateString, validateDate, validateArray, ValidationError, toBoolean } = require('../utils/validate')

// 唯一性按账号、记录原文及原时间判断。之后改变的公开状态、点赞和开启状态不参与匹配。
const tables = { letters: 'letters', treehole: 'treehole_messages', capsules: 'capsules', wall: 'wall_messages' }

function normalize(kind, row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) throw new ValidationError('记录格式错误')
  const text = (value, field, max, required = false) => {
    if (value != null && typeof value !== 'string') throw new ValidationError(field + '必须是文本')
    return validateString(value, { field, max, required }) || ''
  }
  const list = (value, max) => {
    if (value != null && !Array.isArray(value)) throw new ValidationError('列表格式错误')
    if (value?.length > max) throw new ValidationError('列表超过 ' + max + ' 项')
    return JSON.stringify(validateArray(value))
  }
  const rawDate = (kind === 'capsules' && row.sealDate) || row.createTime || row.created_at
  const created = rawDate ? text(rawDate, '记录日期', 50) : ''
  if (created && !Number.isFinite(Date.parse(created))) throw new ValidationError('记录日期无效')
  const fields = created ? { created_at: created } : {}
  const extra = created ? {} : { created_at: new Date().toISOString() }
  const visibility = toBoolean(row.isPublic ?? row.is_public)
  if (kind === 'letters') {
    const due = validateDate(row.deliverOn || row.deliver_on)
    Object.assign(fields, {
      recipient: text(row.recipient, '收信人', 100),
      salutation: text(row.salutation, '称呼', 50),
      content: text(row.content, '正文', 10000, true),
      moods: list(row.moods, 10), types: list(row.types, 10),
      reply: text(row.reply, '回信', 5000),
      write_date: text(row.writeDate || row.write_date, '写信日期', 50),
      deliver_on: due
    })
    extra.is_public = !due && visibility
  } else if (kind === 'treehole') {
    Object.assign(fields, {
      content: text(row.content, '树洞内容', 2000, true),
      emotion: text(row.emotion, '情绪', 50) || '😌平静',
      reply: text(row.reply, '回复', 5000),
      song: text(row.song, '歌曲', 200)
    })
  } else if (kind === 'capsules') {
    if (typeof row.name === 'string' && row.name.includes('\0')) throw new ValidationError('胶囊名称格式有误')
    const date = text(row.openDate || row.open_date, '开启日期', 50, true)
    validateDate(date.slice(0, 10), true)
    Object.assign(fields, {
      name: text(row.name, '胶囊名称', 100) || '时光胶囊',
      items: encodeCapsuleItems(row.items ?? [], { legacy: true }), open_date: date
    })
    extra.is_public = visibility
    extra.opened = toBoolean(row.isOpened ?? row.opened)
  } else {
    fields.content = text(row.content, '留言', 500, true)
    fields.type = text(row.type, '类型', 20) || 'encourage'
    extra.likes = Math.min(9999, Math.max(0, parseInt(row.likes, 10) || 0))
  }
  return { fields, extra }
}

async function importLegacy(uid, body) {
  const result = { letters: 0, treehole: 0, capsules: 0, wall: 0, skipped: 0, failed: 0, issues: [], ignoredReplies: 0 }
  for (const kind of Object.keys(tables)) {
    if (body[kind] != null && !Array.isArray(body[kind])) throw new ValidationError('导入数据必须是列表')
  }
  for (const [kind, table] of Object.entries(tables)) {
    const records = body[kind] || []
    for (let start = 0; start < records.length; start += 200) {
      await transaction(({ get, run }) => {
        records.slice(start, start + 200).forEach((row, i) => {
          if (kind === 'treehole' && row?.type === 'ai') {
            result.ignoredReplies++
            return
          }
          try {
            const { fields, extra } = normalize(kind, row)
            // 旧导入器曾把缺失的收信人补成“自己”，仍须匹配那批记录。
            const match = Object.keys(fields).map(k => k === 'recipient' && !fields.recipient
              ? "(recipient IS ? OR recipient IS NULL OR recipient = '自己')"
              : k + ' IS ?').join(' AND ')
            if (get('SELECT 1 FROM ' + table + ' WHERE user_id=? AND ' + match + ' LIMIT 1', [uid, ...Object.values(fields)])) {
              result.skipped++
              return
            }
            const values = { user_id: uid, ...fields, ...extra }
            const keys = Object.keys(values)
            run('INSERT INTO ' + table + '(' + keys.join(',') + ') VALUES (' + keys.map(() => '?').join(',') + ')', Object.values(values))
            result[kind]++
          } catch (error) {
            if (!(error instanceof ValidationError)) throw error
            result.failed++
            result.issues.push({ kind, index: start + i + 1, reason: error.message })
          }
        })
      })
    }
  }
  return result
}

module.exports = { importLegacy }
