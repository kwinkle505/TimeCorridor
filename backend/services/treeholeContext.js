const { all, transaction } = require('../db')
const { reserveDailyQuota, generateWithQuota } = require('./aiQuota')
const { generateTreeholeReply } = require('./ai')
const { currentSupport, unsafeResponse } = require('./replySafety')

async function replyForUser(userId, input) {
  const support = currentSupport(input, input.followingSupport)
  if (support) return support
  const quota = await transaction(db => reserveDailyQuota(db, userId))
  return generateWithQuota(quota, () => generateTreeholeReply(input))
}

// Only fetch this account's requested turns. Never trust client-provided assistant text.
async function readConversation(userId, ids) {
  const empty = { history: [], followingSupport: false }
  if (!Array.isArray(ids) || !ids.length || ids.length > 4 ||
      !ids.every(id => Number.isSafeInteger(id) && id > 0)) return empty
  const rows = await all(`
    SELECT id, content, reply, reply_source FROM treehole_messages
    WHERE user_id = ? AND id IN (${ids.map(() => '?').join(',')})
    ORDER BY id
  `, [userId, ...ids])
  if (rows.length !== ids.length) return empty
  // 不把求助原话、固定提示或旧版不安全回答重新送到模型。
  const history = rows.flatMap(row => {
    if (row.reply_source === 'restored' || row.reply_source === 'support' || currentSupport(row)) return []
    const messages = [{ role: 'user', content: row.content.slice(0, 2000) }]
    if (row.reply_source === 'ai' && row.reply && !unsafeResponse(row.reply)) {
      messages.push({ role: 'assistant', content: row.reply.slice(0, 1200) })
    }
    return messages
  })
  return { history, followingSupport: rows.at(-1).reply_source === 'support' }
}

async function readTurns(userId, ids) {
  return (await readConversation(userId, ids)).history
}

// 两个清空入口都在自己的事务中调用。即使树洞为空，也可能有尚未返回的回复。
function clearTreehole(run, userId) {
  run('UPDATE users SET treehole_version = treehole_version + 1 WHERE id = ?', [userId])
  run('DELETE FROM treehole_messages WHERE user_id = ?', [userId])
}

module.exports = { readConversation, readTurns, clearTreehole, replyForUser }
