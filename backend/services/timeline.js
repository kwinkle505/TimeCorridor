const { all } = require('../db')
const { journalMoods } = require('./journal')
const { searchMemories } = require('./memories')
const { readableLetterSQL } = require('./letterDelivery')

// 未拆封的定时信只展示信封，胶囊始终不预览正文。
async function timeline(userId, today, { size, offset, mode, keyword = '' }) {
  if (mode === 'memory') return searchMemories(userId, today, { size, offset, keyword })
  // 先按日期、类型和编号分页，只取这一页的信封、日记和胶囊名称。
  const rows = await all(`
    WITH events AS (
      SELECT 'letter' AS kind, id, date(created_at, 'localtime') AS day
        FROM letters WHERE user_id = $userId
      UNION ALL
      SELECT 'journal', id, entry_date
        FROM journal_entries WHERE user_id = $userId
      UNION ALL
      SELECT 'capsule', id, date(created_at, 'localtime')
        FROM capsules WHERE user_id = $userId
    ), page AS MATERIALIZED (
      SELECT kind, id, day FROM events WHERE day <= $today
        AND ($mode <> 'anniversary' OR (day < $today AND substr(day, 6) = substr($today, 6)))
      ORDER BY day DESC, kind, id DESC LIMIT $limit OFFSET $offset
    )
    SELECT p.kind, p.id, p.day, coalesce(l.recipient, j.mood, c.name) AS label,
      coalesce(l.deliver_on, substr(c.open_date, 1, 10)) AS due,
      CASE WHEN p.kind='journal' THEN substr(j.content, 1, 160)
           WHEN p.kind='letter' AND ${readableLetterSQL('$today', 'l.')} THEN substr(l.content, 1, 160) END AS excerpt
    FROM page p
    LEFT JOIN letters l ON p.kind='letter' AND l.id=p.id AND l.user_id=$userId
    LEFT JOIN journal_entries j ON p.kind='journal' AND j.id=p.id AND j.user_id=$userId
    LEFT JOIN capsules c ON p.kind='capsule' AND c.id=p.id AND c.user_id=$userId
    ORDER BY p.day DESC, p.kind, p.id DESC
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
