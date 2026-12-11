const { getLocalDateString } = require('../utils/validate')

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

module.exports = { describeLetter, countUnreadDeliveries }
