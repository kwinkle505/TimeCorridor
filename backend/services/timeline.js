const { all } = require('../db')
const { journalMoods } = require('./journal')
const { searchMemories } = require('./memories')
const { readableLetterSQL } = require('./letterDelivery')

// 未拆封的定时信只展示信封，胶囊始终不预览正文。
async function timeline(userId, today, { size, offset, mode, keyword = '' }) {
  if (mode === 'memory') return searchMemories(userId, today, { size, offset, keyword })
  const rows = await all(`
    WITH events AS (
      SELECT 'letter' AS kind, id, date(created_at, 'localtime') AS day,
        recipient AS label, deliver_on AS due,
        CASE WHEN ${readableLetterSQL('$today')} THEN content END AS body
        FROM letters WHERE user_id = $userId
      UNION ALL
      SELECT 'journal', id, entry_date, mood, NULL, content
        FROM journal_entries WHERE user_id = $userId
      UNION ALL
      SELECT 'capsule', id, date(created_at, 'localtime'), name, substr(open_date, 1, 10), NULL
        FROM capsules WHERE user_id = $userId
    )
    SELECT kind, id, day, label, due,
      substr(body, 1, 160) AS excerpt
    FROM events WHERE day <= $today
      AND ($mode <> 'anniversary' OR (day < $today AND substr(day, 6) = substr($today, 6)))
    ORDER BY day DESC, kind, id DESC LIMIT $limit OFFSET $offset
  `, { $userId: userId, $today: today, $mode: mode, $limit: size + 1, $offset: offset })
  const list = rows.slice(0, size).map(row => ({
    ...row,
    label: row.kind === 'journal' ? journalMoods.find(m => m.value === row.label)?.label || '日记' : row.label,
    locked: Boolean(row.due && row.due > today),
    unread: Boolean(row.kind === 'letter' && row.due && row.due <= today && row.excerpt == null)
  }))
  return { list, hasMore: rows.length > size, today }
}

module.exports = { timeline }
