const { replySourceSQL } = require('../services/letterDelivery')
const Router = require('koa-router')
const { run, get, all, transaction } = require('../db')
const { admin } = require('../middleware/auth')
const { clearUserContent } = require('../services/userData')
const { validateId, validatePagination } = require('../utils/validate')

const router = new Router({ prefix: '/api/admin' })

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

  await run('UPDATE users SET role = ? WHERE id = ?', [role, id])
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
  const { count: wallCount } = await get('SELECT COUNT(*) as count FROM wall_messages')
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
    FROM letters l
    JOIN users u ON l.user_id = u.id
    WHERE l.is_public = 1 AND (l.deliver_on IS NULL OR l.deliver_on <= date('now','localtime'))
    ORDER BY l.created_at DESC
    LIMIT ? OFFSET ?
  `, [size, offset])

  const { total } = await get("SELECT COUNT(*) as total FROM letters WHERE is_public = 1 AND (deliver_on IS NULL OR deliver_on <= date('now','localtime'))")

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
    const { changes } = run("UPDATE letters SET is_public = 0 WHERE id = ? AND is_public = 1 AND (deliver_on IS NULL OR deliver_on <= date('now','localtime'))", [id])
    if (!changes) ctx.throw(404, '该信件已不在故事墙')
    run('INSERT INTO story_moderation(letter_id, admin_id, reason) VALUES (?, ?, ?)', [id, ctx.state.user.id, reason.trim()])
  })
  ctx.body = { code: 200, message: '已下架，原信与回信仍在作者信箱' }
})

module.exports = router
