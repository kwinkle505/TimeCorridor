const { forgetReplies } = require('./sendLetter')
const { clearTreehole } = require('./treeholeContext')
const { transaction } = require('../db')
const { getLocalDateString } = require('../utils/validate')
const { describeLetter } = require('./letterDelivery')

const contentTables = [
  'reply_notes', 'letters', 'capsules', 'wall_messages',
  'bookmarks', 'challenge_records', 'quote_favorites', 'user_visit_days', 'user_badges', 'journal_entries'
]
const likeTables = [
  ['letters', 'letter_likes', 'letter_id'],
  ['capsules', 'capsule_likes', 'capsule_id'],
  ['wall_messages', 'wall_likes', 'message_id']
]

function visibleOwnerCapsule(capsule, today = getLocalDateString()) {
  const opened = Number(Boolean(capsule.opened) && capsule.open_date.slice(0, 10) <= today)
  return { ...capsule, opened, items: opened ? capsule.items : null }
}

function exportUserData(userId) {
  return transaction(async ({ get, all }) => {
    const profile = await get(
      'SELECT id, username, nickname, avatar, gender, created_at FROM users WHERE id = ?',
      [userId]
    )
    if (!profile) return null

    const data = { version: 1, profile }
    for (const table of [...contentTables, 'treehole_messages']) {
      data[table] = await all(`SELECT * FROM ${table} WHERE user_id = ? ORDER BY rowid`, [userId])
    }
    const today = getLocalDateString()
    data.letters = data.letters.map(letter => describeLetter(letter, today))
    data.capsules = data.capsules.map(capsule => visibleOwnerCapsule(capsule, today))
    for (const [, table] of likeTables) {
      data[table] = await all(`SELECT * FROM ${table} WHERE user_id = ? ORDER BY id`, [userId])
    }
    return data
  })
}

async function clearUserContent(run, userId) {
  forgetReplies(userId)
  clearTreehole(run, userId)
  await run('DELETE FROM letter_receipts WHERE user_id = ?', [userId])
  for (const [content, likes, foreignKey] of likeTables) {
    await run(`
      UPDATE ${content} SET likes = MAX(0, COALESCE(likes, 0) - 1)
      WHERE id IN (SELECT ${foreignKey} FROM ${likes} WHERE user_id = ?)
    `, [userId])
    await run(`
      DELETE FROM ${likes} WHERE user_id = ?
        OR ${foreignKey} IN (SELECT id FROM ${content} WHERE user_id = ?)
    `, [userId, userId])
  }
  for (const table of contentTables) {
    await run(`DELETE FROM ${table} WHERE user_id = ?`, [userId])
  }
}

function readUserStats(get, userId, today) {
  return get(`
    SELECT
      (SELECT COUNT(*) FROM letters WHERE user_id = $userId) AS letterCount,
      (SELECT COUNT(*) FROM letters WHERE user_id = $userId AND is_public = 1) AS publicLetterCount,
      (SELECT COUNT(*) FROM letters WHERE user_id = $userId AND reply <> '') AS replyCount,
      (SELECT COUNT(*) FROM capsules WHERE user_id = $userId) AS capsuleCount,
      (SELECT COUNT(*) FROM capsules WHERE user_id = $userId AND opened = 1 AND substr(open_date, 1, 10) <= $today) AS openedCapsuleCount,
      (SELECT COUNT(*) FROM wall_messages WHERE user_id = $userId) AS wallCount,
      (SELECT COUNT(*) FROM wall_likes WHERE user_id = $userId) AS wallLikeCount,
      (SELECT COUNT(*) FROM treehole_messages WHERE user_id = $userId) AS treeholeCount,
      (SELECT COUNT(DISTINCT date) FROM challenge_records WHERE user_id = $userId AND date <= $today) AS challengeCount,
      (SELECT COUNT(*) FROM (SELECT DISTINCT quote_text, COALESCE(quote_source, '') FROM quote_favorites WHERE user_id = $userId)) AS quoteCount,
      (SELECT COUNT(*) FROM user_visit_days WHERE user_id = $userId) AS visitDays
  `, { $userId: userId, $today: today })
}

module.exports = { visibleOwnerCapsule, exportUserData, clearUserContent, readUserStats }
