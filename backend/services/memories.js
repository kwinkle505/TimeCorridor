const { createHash } = require('node:crypto')
const { all } = require('../db')
const { ValidationError } = require('../utils/validate')
const { journalMoods } = require('./journal')
const { letterIdentity } = require('./letterIdentity')
const { readableLetterSQL } = require('./letterDelivery')
const { keyPhrases, bestMatch, allowsMemory } = require('./memoryText')

// 只读本账号已可阅读的原文。查找、手动挑选和寄信前复核共用同一条边界。
const sources = {
  letter: `SELECT 'letter' AS kind, id, recipient, salutation, deliver_on AS due,
      date(created_at, 'localtime') AS day, content AS body, NULL AS mood
    FROM letters WHERE user_id = $uid AND ${readableLetterSQL('$today')}
      AND date(created_at, 'localtime') <= $today AND length(trim(content)) > 0`,
  journal: `SELECT 'journal' AS kind, id, NULL AS recipient, NULL AS salutation, NULL AS due,
      entry_date AS day, content AS body, mood
    FROM journal_entries WHERE user_id = $uid AND entry_date <= $today AND length(trim(content)) > 0`
}

// 昵称有歧义时宁可少推荐。仅用同一类收信人和同一称呼匹配，不推断两个人是同一个人。
function recipientKey({ recipient, salutation }) {
  if (!recipient?.trim()) return null
  const { name, parent, address } = letterIdentity(recipient, salutation)
  if (name === '自己') return 'self'
  if (parent && (!address || letterIdentity(address).parent === parent)) return 'parent:' + parent
  if (name === '朋友' && (!address || /^(老朋友|朋友|你|好朋友|亲爱的朋友|老友)$/.test(address))) return null
  if (name === '爱人' && (!address || /^(爱人|你|宝贝)$/.test(address))) return null
  return JSON.stringify([name, address || name])
}

function version(row) {
  return createHash('sha256').update(JSON.stringify([
    row.kind, row.id, row.day, row.due, row.recipient, row.salutation, row.mood, row.body
  ])).digest('hex')
}

function excerptOf(text, index, focus) {
  // 按 Unicode 字符截取，手动搜索保留上下文，推荐尽量不带入相邻段落。
  const start = focus ? text.lastIndexOf('\n', index) + 1 : 0
  const end = focus ? text.indexOf('\n', index) : -1
  const prefix = Array.from(text.slice(start, index)).slice(-40).join('')
  const part = text.slice(index - prefix.length, end < 0 ? undefined : end)
  return Array.from(part).slice(0, 160).join('').trim()
}

function letterLabel(row) {
  const { address, name } = letterIdentity(row.recipient, row.salutation)
  if (name === '自己') return '写给自己'
  if (address) return '写给' + address
  return row.recipient ? '写给' + name : '旧信'
}

function originFor(row, target) {
  if (row.kind === 'journal') return 'journal'
  const key = recipientKey(target)
  return key && key === recipientKey(row) ? 'same' : 'other'
}

function preview(row, index, target, focus = false) {
  const { kind, id, day, due, mood, body } = row
  const label = kind === 'journal'
    ? journalMoods.find(item => item.value === mood)?.label || '日记'
    : letterLabel(row)
  return {
    kind, id, day, due, label, locked: false,
    canAttach: allowsMemory(originFor(row, target), letterIdentity(target.recipient, target.salutation).name),
    excerpt: excerptOf(body, index, focus), version: version(row)
  }
}

async function searchMemories(userId, today, { keyword = '', size, offset, target = {} }) {
  const rows = await all(`
    SELECT * FROM (${sources.letter} UNION ALL ${sources.journal})
    WHERE instr(lower(body),lower($term)) > 0
    ORDER BY day DESC, kind, id DESC LIMIT $limit OFFSET $offset`, {
    $uid: userId, $today: today, $term: keyword, $limit: size + 1, $offset: offset
  })
  const list = rows.slice(0, size).map(row => preview(row, Math.max(0, row.body.toLowerCase().indexOf(keyword.toLowerCase())), target))
  return { list, hasMore: rows.length > size, today }
}

function rank(a, b) {
  return Number(b.canAttach) - Number(a.canAttach) || b.score - a.score || b.day.localeCompare(a.day) || b.id - a.id
}

async function suggestMemories(uid, today, input) {
  const terms = keyPhrases(input.content)
  const partner = recipientKey(input)
  const name = letterIdentity(input.recipient, input.salutation).name
  const body = input.content.trim()
  const choices = []
  let recent
  for (const [kind, sql] of Object.entries(sources)) {
    if (kind === 'letter' ? !partner : !terms.length) continue
    // 下方只接纳同一称呼的旧信。提前筛选也要和最终排序使用相同的附加权限。
    const canAttach = allowsMemory(kind === 'letter' ? 'same' : 'journal', name)
    // 按主键翻页，让长信和大信箱的内存用量有上限，不为推荐复制或建立另一份私人档案。
    let after = 0
    const batch = 100
    while (true) {
      const rows = await all(sql + ' AND id > $after ORDER BY id LIMIT $batch', {
        $uid: uid, $today: today, $after: after, $batch: batch
      })
      for (const row of rows) {
        if (kind === 'letter' && recipientKey(row) !== partner) continue
        const trimmed = row.body.trim()
        if (!trimmed || trimmed === body) continue
        if (kind === 'letter' && (!recent || row.day >= recent.day)) recent = row
        const match = bestMatch(row.body, terms)
        if (!match) continue
        const score = match.score + (kind === 'letter' ? 1 : 0)
        if (choices.length === 3 && rank({ canAttach, score, day: row.day, id: row.id }, choices[2]) >= 0) continue
        const item = preview(row, match.index, input, true)
        if (!item.excerpt) continue
        const candidate = { ...item, score, term: row.body.slice(match.index, match.index + match.term.length) }
        const duplicate = choices.findIndex(current => current.excerpt === item.excerpt)
        if (duplicate >= 0) {
          if (rank(candidate, choices[duplicate]) >= 0) continue
          choices.splice(duplicate, 1)
        }
        choices.push(candidate)
        choices.sort(rank)
        choices.length = Math.min(choices.length, 3)
      }
      if (rows.length < batch) break
      after = rows.at(-1).id
      await new Promise(resolve => setImmediate(resolve))
    }
  }
  const list = choices.map(({ score, ...entry }) => entry)
  if (!list.some(item => item.canAttach) && recent) {
    const item = preview(recent, recent.body.search(/\S/), input, true)
    if (item.excerpt) {
      const duplicate = list.findIndex(entry => entry.excerpt === item.excerpt)
      if (duplicate >= 0) list.splice(duplicate, 1)
      list.unshift({ ...item, term: '' })
      if (list.length > 3) list.pop()
    }
  }
  return { list, today }
}

function parseReference(input) {
  if (input == null) return undefined
  const { kind, id, version: digest } = input
  if (!['letter', 'journal'].includes(kind) || !Number.isSafeInteger(id) || id <= 0 ||
      typeof digest !== 'string' || !/^[0-9a-f]{64}$/.test(digest)) {
    throw new ValidationError('回忆信息不完整，请重新选择')
  }
  return { kind, id, version: digest }
}

function memoryOrigin(get, uid, today, letter) {
  const ref = letter.memoryRef
  if (!ref) return undefined
  const row = get(sources[ref.kind] + ' AND id = $id', { $uid: uid, $today: today, $id: ref.id })
  if (!row || version(row) !== ref.version) {
    throw Object.assign(new Error('这段回忆已更改或无法阅读，请返回修改后移除或重新选择。'), { status: 409, expose: true })
  }
  return originFor(row, letter)
}

module.exports = { suggestMemories, searchMemories, parseReference, memoryOrigin }
