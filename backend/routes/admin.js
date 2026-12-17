const { replySourceSQL, readableLetterSQL, publicLetters } = require('../services/letterDelivery')
const Router = require('koa-router')
const { run, get, all, transaction } = require('../db')
const { admin } = require('../middleware/auth')
const { clearUserContent } = require('../services/userData')
const { validateId, validatePagination, getLocalDateString } = require('../utils/validate')

const router = new Router({ prefix: '/api/admin' })

router.use(async (ctx, next) => {
  ctx.set('Cache-Control', 'private, no-store')
  await next()
})

// 获取所有用户（管理员）
router.get('/users', admin, async (ctx) => {
  const { page, size, offset } = validatePagination(ctx, { page: 1, size: 20, maxSize: 100 })
  const keyword = String(ctx.query.keyword || '').trim().slice(0, 50)

  let sql = 'SELECT id, username, nickname, role, avatar, created_at FROM users WHERE 1=1'
  let countSql = 'SELECT COUNT(*) as total FROM users WHERE 1=1'
  const params = []

  if (keyword) {
    sql += ' AND (username LIKE ? OR nickname LIKE ?)'
    countSql += ' AND (username LIKE ? OR nickname LIKE ?)'
    params.push(`%${keyword}%`, `%${keyword}%`)
  }

  sql += ' ORDER BY created_at DESC LIMIT ? OFFSET ?'

  const users = await all(sql, [...params, size, offset])
  const { total } = await get(countSql, params)

  ctx.body = {
    code: 200,
    data: { list: users, total, page, size }
  }
})

// 修改用户角色（管理员）
router.put('/users/:id/role', admin, async (ctx) => {
  const id = validateId(ctx)
  if (!id) return
  const { role } = ctx.request.body

  if (!['user', 'admin'].includes(role)) {
    ctx.status = 400
    ctx.body = { code: 400, message: '角色类型无效' }
    return
  }

  if (id === ctx.state.user.id) ctx.throw(400, '不能修改自己的管理员身份')
  const { changes } = await run('UPDATE users SET role = ? WHERE id = ?', [role, id])
  if (!changes) ctx.throw(404, '用户不存在')
  ctx.body = { code: 200, message: '修改成功' }
})

// 删除用户（管理员）
// 使用事务级联删除所有关联数据，确保数据完整性
router.delete('/users/:id', admin, async (ctx) => {
  const userId = validateId(ctx)
  if (!userId) return
  if (userId === ctx.state.user.id) {
    ctx.status = 400
    ctx.body = { code: 400, message: '不能删除自己' }
    return
  }

  const deleted = await transaction(async ({ get, run }) => {
    if (!await get('SELECT id FROM users WHERE id = ?', [userId])) return false
    await clearUserContent(run, userId)
    await run('DELETE FROM users WHERE id = ?', [userId])
    return true
  })
  if (!deleted) ctx.throw(404, '用户不存在')
  ctx.body = { code: 200, message: '删除成功' }
})

// 获取统计数据（管理员）
router.get('/stats', admin, async (ctx) => {
  const { count: userCount } = await get('SELECT COUNT(*) as count FROM users')
  const { count: letterCount } = await get('SELECT COUNT(*) as count FROM letters')
  const { count: publicLetterCount } = await get('SELECT COUNT(*) as count FROM letters WHERE is_public = 1')
  const { count: treeholeCount } = await get('SELECT COUNT(*) as count FROM treehole_messages')
  const { count: capsuleCount } = await get('SELECT COUNT(*) as count FROM capsules')
  const { count: wallCount } = await get('SELECT COUNT(*) as count FROM wall_messages WHERE is_public=1')
  const { count: challengeCount } = await get('SELECT COUNT(*) as count FROM challenge_records')

  // 最近7天注册趋势
  const trend = await all(`
    SELECT DATE(created_at) as date, COUNT(*) as count
    FROM users
    WHERE created_at >= DATE('now', '-7 days')
    GROUP BY DATE(created_at)
    ORDER BY date
  `)

  ctx.body = {
    code: 200,
    data: {
      userCount,
      letterCount,
      publicLetterCount,
      treeholeCount,
      capsuleCount,
      wallCount,
      challengeCount,
      trend
    }
  }
})

// 获取可审核的公开信件（管理员）
router.get('/letters', admin, async (ctx) => {
  const { page, size, offset } = validatePagination(ctx, { page: 1, size: 20, maxSize: 100 })

  const letters = await all(`
    SELECT l.*, ${replySourceSQL('l')}, u.username, u.nickname
    FROM ${publicLetters} l
    JOIN users u ON l.user_id = u.id
    WHERE l.is_public = 1 AND ${readableLetterSQL(undefined, 'l.')}
    ORDER BY l.created_at DESC
    LIMIT ? OFFSET ?
  `, [size, offset])

  const { total } = await get('SELECT COUNT(*) as total FROM letters WHERE is_public = 1 AND ' + readableLetterSQL())

  ctx.body = {
    code: 200,
    data: { list: letters, total, page, size }
  }
})

// 仅下架公开展示，保留作者的原件和回信。
router.put('/letters/:id/takedown', admin, async ctx => {
  const id = validateId(ctx)
  if (!id) return
  const reason = ctx.request.body?.reason
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 200) ctx.throw(400, '请填写 1 至 200 字的下架原因')
  await transaction(({ run }) => {
    const { changes } = run('UPDATE letters SET is_public = 0 WHERE id = ? AND is_public = 1 AND ' + readableLetterSQL(), [id])
    if (!changes) ctx.throw(404, '该信件已不在故事墙')
    run('INSERT INTO story_moderation(letter_id, admin_id, reason) VALUES (?, ?, ?)', [id, ctx.state.user.id, reason.trim()])
  })
  ctx.body = { code: 200, message: '已下架，原信与回信仍在作者信箱' }
})

// 匿名留言不返回作者身份。下架记录只显示处理信息，不保留正文副本。
const reviewTables = new Map([['wall', 'wall_messages'], ['capsule', 'capsules']])
const decisions = `(
  SELECT 'story' kind, letter_id target_id, admin_id, reason, created_at FROM story_moderation
  UNION ALL SELECT kind, target_id, admin_id, reason, created_at FROM community_moderation
)`

router.get('/community/:kind', admin, async ctx => {
  const { kind } = ctx.params
  const { size, page, offset } = validatePagination(ctx, { size: 12, maxSize: 50 })
  const history = kind === 'history'
  const table = reviewTables.get(kind)
  if (!history && !table) ctx.throw(404, '无此审核类别')
  const from = history ? decisions : table + ' WHERE is_public=1'
  const fields = history ? '*' : kind === 'wall' ? 'id, content, type, created_at' : 'id, name, open_date, created_at'
  const order = history ? 'created_at DESC, kind, target_id DESC' : 'id DESC'
  const list = await all(`SELECT ${fields} FROM ${from} ORDER BY ${order} LIMIT ? OFFSET ?`, [size, offset])
  const { total } = await get('SELECT count(*) total FROM ' + from)
  ctx.body = { code: 200, data: { list, total, size, page } }
})

// 图片按需加载，审核者只能看到陈列馆已经开放的内容。
router.get('/community/capsule/:id', admin, async ctx => {
  const id = validateId(ctx)
  if (!id) return
  const item = await get(`SELECT id, name, open_date, CASE WHEN substr(open_date,1,10)<=? THEN items END AS items
    FROM capsules WHERE id=? AND is_public=1`, [getLocalDateString(), id])
  if (!item) ctx.throw(404, '胶囊已不在陈列馆')
  ctx.body = { code: 200, data: item }
})

router.put('/community/:kind/:id/takedown', admin, async ctx => {
  const id = validateId(ctx)
  if (!id) return
  const { kind } = ctx.params
  const table = reviewTables.get(kind)
  if (!table) ctx.throw(404, '无此审核类别')
  const reason = ctx.request.body?.reason
  if (typeof reason !== 'string' || !reason.trim() || reason.length > 200) ctx.throw(400, '请填写 1 至 200 字的下架原因')
  await transaction(({ run }) => {
    const { changes } = run(`UPDATE ${table} SET is_public=0 WHERE id=? AND is_public=1`, [id])
    if (!changes) ctx.throw(404, '内容已不再公开')
    run('INSERT INTO community_moderation(kind,target_id,admin_id,reason) VALUES(?,?,?,?)',
      [kind, id, ctx.state.user.id, reason.trim()])
  })
  ctx.body = { code: 200, message: '已下架，原件仍为作者保留' }
})

module.exports = router
