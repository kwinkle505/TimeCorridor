const { transaction } = require('../db')

const { replySourceSQL, readableLetterSQL, publicLetters } = require('./letterDelivery')

const sources = {
  story: { table: publicLetters, likes: 'letter_likes', key: 'letter_id' },
  wall: { table: 'wall_messages', likes: 'wall_likes', key: 'message_id' }
}

function visible(kind) {
  return kind === 'story' ? 'p.is_public = 1 AND ' + readableLetterSQL(undefined, 'p.') : 'p.is_public = 1'
}

async function bookmark(kind, userId, id, saved) {
  const { table } = sources[kind]
  return transaction(async ({ get, run }) => {
    if (saved) {
      if (!await get(`SELECT id FROM ${table} p WHERE p.id = ? AND ${visible(kind)}`, [id])) return false
      await run('INSERT OR IGNORE INTO bookmarks (user_id, kind, target_id) VALUES (?, ?, ?)', [userId, kind, id])
    } else {
      await run('DELETE FROM bookmarks WHERE user_id = ? AND kind = ? AND target_id = ?', [userId, kind, id])
    }
    return true
  })
}

async function listPosts(kind, userId, query, { page, size, offset }) {
  const { table, likes, key } = sources[kind]
  const conditions = [visible(kind)]
  const args = []
  if (query.saved === '1') {
    conditions.push('b.user_id IS NOT NULL')
  }
  if (kind === 'story') {
    const mood = String(query.mood || '').trim().slice(0, 50)
    const term = String(query.q || '').trim().slice(0, 100)
    if (mood) {
      conditions.push("EXISTS (SELECT 1 FROM json_each(CASE WHEN json_valid(p.moods) THEN p.moods ELSE '[]' END) WHERE value = ?)")
      args.push(mood)
    }
    if (term) {
      conditions.push("instr(lower(p.content || ' ' || coalesce(p.reply, '')), lower(?)) > 0")
      args.push(term)
    }
  } else if (query.type) {
    conditions.push('p.type = ?')
    args.push(String(query.type))
  }
  if (kind === 'wall' && query.sort === 'random' && Number.isSafeInteger(Number(query.skip))) {
    conditions.push('p.id <> ?')
    args.push(Number(query.skip))
  }
  const source = `FROM ${table} p`
  const filter = ' WHERE ' + conditions.join(' AND ')
  const from = source + ' LEFT JOIN bookmarks b ON b.user_id = ? AND b.kind = ? AND b.target_id = p.id' + filter
  const params = [userId, kind, ...args]
  const fields = kind === 'story'
    ? `p.*, ${replySourceSQL('p')}, (SELECT nickname FROM users WHERE id = p.user_id) AS author_name`
    : 'p.id, p.content, p.type, p.likes, p.created_at'
  const order = query.sort === 'hot' ? 'p.likes DESC, ' : kind === 'wall' && query.sort === 'random' ? 'random(), ' : ''
  return transaction(async ({ get, all }) => {
    // 仅“我的收藏”需要为统计匹配收藏表，普通列表只在取当前页时标记收藏状态。
    const savedOnly = query.saved === '1'
    const stats = await get('SELECT COUNT(*) AS total, coalesce(sum(p.likes),0) AS totalLikes ' +
      (savedOnly ? from : source + filter), savedOnly ? params : args)
    const list = await all(`SELECT ${fields}, b.user_id IS NOT NULL AS saved,
      EXISTS (SELECT 1 FROM ${likes} WHERE user_id = ? AND ${key} = p.id) AS liked
      ${from} ORDER BY ${order}julianday(p.created_at) DESC, p.id DESC LIMIT ? OFFSET ?`,
    [userId, ...params, size, offset])
    return { list, ...stats, page, size }
  })
}

async function favorites(userId, kind, { size, offset }) {
  const sql = `
    WITH items AS (
      SELECT 'quote' AS kind, id, quote_text AS content, quote_source AS label, created_at AS savedAt
        FROM quote_favorites WHERE user_id = $id
      UNION ALL
      SELECT 'story', p.id, substr(p.content, 1, 160), p.recipient, b.created_at
        FROM bookmarks b JOIN letters p ON p.id = b.target_id
        WHERE b.kind = 'story' AND b.user_id = $id AND ${visible('story')}
      UNION ALL
      SELECT 'wall', p.id, p.content, '', b.created_at
        FROM bookmarks b JOIN wall_messages p ON p.id = b.target_id
        WHERE b.kind = 'wall' AND b.user_id = $id AND p.is_public = 1
    )`
  const params = { $id: userId, $kind: kind }
  return transaction(async ({ all, get }) => {
    const where = " FROM items WHERE ($kind = 'all' OR kind = $kind)"
    const { total } = await get(sql + ' SELECT count(*) AS total' + where, params)
    const list = await all(sql + ' SELECT *' + where + ' ORDER BY julianday(savedAt) DESC, kind, id DESC LIMIT $limit OFFSET $offset',
      { ...params, $limit: size, $offset: offset })
    return { list, total }
  })
}

module.exports = { bookmark, listPosts, favorites }
