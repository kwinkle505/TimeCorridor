const { getLocalDateString } = require('../utils/validate')

// 仅带寄信回执的非空回信可追溯到 AI。表别名由查询代码指定。
function replySourceSQL(alias) {
  return `CASE WHEN ${alias}.reply <> '' AND EXISTS (
    SELECT 1 FROM letter_receipts r WHERE r.letter_id = ${alias}.id AND r.user_id = ${alias}.user_id
  ) THEN 'ai' END AS reply_source`
}

function describeLetter(letter, today = getLocalDateString()) {
  if (letter.deliver_on && letter.deliver_on > today) {
    const { id, user_id, recipient, write_date, created_at, deliver_on } = letter
    return { id, user_id, recipient, write_date, created_at, deliver_on, is_public: 0, locked: true }
  }
  return { ...letter, locked: false, unread: Boolean(letter.deliver_on && !letter.read_at) }
}

async function countUnreadDeliveries(get, userId, today) {
  const { count } = await get(`
    SELECT COUNT(*) AS count FROM letters
    WHERE user_id = ? AND deliver_on <= ? AND read_at IS NULL
  `, [userId, today])
  return count
}

module.exports = { replySourceSQL, describeLetter, countUnreadDeliveries }
