const { getLocalDateString } = require('../utils/validate')

// 在搜索、计数和判断 AI 来源之前剔除私密回信。作者的 /my 查询读取原件。
const publicLetters = `(
  SELECT id, user_id, recipient, salutation, content, moods, types, is_public, write_date,
    created_at, deliver_on, read_at, likes, CASE WHEN reply_shareable = 1 THEN reply ELSE '' END AS reply
  FROM letters WHERE is_public = 1 AND ${readableLetterSQL()}
)`

// 仅带寄信回执的非空回信可追溯到 AI。表别名由查询代码指定。
function replySourceSQL(alias) {
  return `CASE WHEN ${alias}.reply <> '' AND EXISTS (
    SELECT 1 FROM letter_receipts r WHERE r.letter_id = ${alias}.id AND r.user_id = ${alias}.user_id
  ) THEN 'ai' END AS reply_source`
}

// 与 describeLetter 保持一致。仅接受查询内部的列前缀与日期占位符。
function readableLetterSQL(today = "date('now','localtime')", prefix = '') {
  return `(${prefix}deliver_on IS NULL OR (${prefix}deliver_on <= ${today} AND ${prefix}read_at IS NOT NULL))`
}

function describeLetter(letter, today = getLocalDateString()) {
  const locked = Boolean(letter.deliver_on && letter.deliver_on > today)
  if (locked || (letter.deliver_on && letter.read_at == null)) {
    const { id, user_id, recipient, write_date, created_at, deliver_on } = letter
    return { id, user_id, recipient, write_date, created_at, deliver_on, is_public: 0, locked, unread: !locked }
  }
  return { ...letter, locked: false, unread: false }
}

async function countUnreadDeliveries(get, userId, today) {
  const { count } = await get(`
    SELECT COUNT(*) AS count FROM letters
    WHERE user_id = ? AND deliver_on <= ? AND read_at IS NULL
  `, [userId, today])
  return count
}

module.exports = { publicLetters, replySourceSQL, readableLetterSQL, describeLetter, countUnreadDeliveries }
