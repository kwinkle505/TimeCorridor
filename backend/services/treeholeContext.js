const { all } = require('../db')

// Only fetch this account's requested turns. Never trust client-provided assistant text.
async function readTurns(userId, ids) {
  if (!Array.isArray(ids) || !ids.length || ids.length > 4 ||
      !ids.every(id => Number.isSafeInteger(id) && id > 0)) return []
  const rows = await all(`
    SELECT id, content, reply, reply_source FROM treehole_messages
    WHERE user_id = ? AND id IN (${ids.map(() => '?').join(',')})
    ORDER BY id
  `, [userId, ...ids])
  if (rows.length !== ids.length) return []
  return rows.flatMap(row => {
    const messages = [{ role: 'user', content: row.content.slice(0, 2000) }]
    if (row.reply_source === 'ai' && row.reply) {
      messages.push({ role: 'assistant', content: row.reply.slice(0, 1200) })
    }
    return messages
  })
}

module.exports = { readTurns }
