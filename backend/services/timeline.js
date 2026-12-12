const { all } = require('../db')
const { journalMoods } = require('./journal')

// 只取原文片段。未送达信件与胶囊内容不进入预览或 AI 选择列表。
async function timeline(userId, today, { size, offset, mode, keyword = '' }) {
  const rows = await all(`
    WITH events AS (
      SELECT 'letter' AS kind, id, date(created_at, 'localtime') AS day,
        recipient AS label, deliver_on AS due,
        CASE WHEN deliver_on IS NULL OR deliver_on <= $today THEN content END AS body
        FROM letters WHERE user_id = $userId
      UNION ALL
      SELECT 'journal', id, entry_date, mood, NULL, content
        FROM journal_entries WHERE user_id = $userId
      UNION ALL
      SELECT 'capsule', id, date(created_at, 'localtime'), name, substr(open_date, 1, 10), NULL
        FROM capsules WHERE user_id = $userId
    )
    SELECT kind, id, day, label, due,
      substr(body, max(1, instr(lower(body), lower($keyword)) - 40), 160) AS excerpt
    FROM events WHERE day <= $today
      AND ($mode <> 'memory' OR (length(trim(body)) > 0 AND instr(lower(body), lower($keyword)) > 0))
      AND ($mode <> 'anniversary' OR (day < $today AND substr(day, 6) = substr($today, 6)))
    ORDER BY day DESC, kind, id DESC LIMIT $limit OFFSET $offset
  `, { $userId: userId, $today: today, $mode: mode, $keyword: keyword, $limit: size + 1, $offset: offset })
  const list = rows.slice(0, size).map(row => ({
    ...row,
    label: row.kind === 'journal' ? journalMoods.find(m => m.value === row.label)?.label || '日记' : row.label,
    locked: Boolean(row.due && row.due > today)
  }))
  return { list, hasMore: rows.length > size, today }
}

module.exports = { timeline }
