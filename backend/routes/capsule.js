const Router = require('koa-router')
const { run, get, all, transaction } = require('../db')
const { auth } = require('../middleware/auth')
const { visibleOwnerCapsule } = require('../services/userData')
const { encodeCapsuleItems } = require('../services/capsuleItems')
const { validateId, validatePagination, validateString, validateDate, toBoolean, getLocalDateString, handleValidationError } = require('../utils/validate')

const router = new Router({ prefix: '/api/capsules' })

// 创建胶囊
router.post('/', auth, async (ctx) => {
  const { name, items, openDate, isPublic } = ctx.request.body

  try {
    if (typeof name !== 'string' || name.includes('\0')) ctx.throw(400, '胶囊名称格式有误')
    const validName = validateString(name, { required: true, min: 1, max: 100, field: '胶囊名称' })
    const validOpenDate = validateDate(openDate, true)

    const result = await run(`
      INSERT INTO capsules (user_id, name, items, open_date, is_public)
      VALUES (?, ?, ?, ?, ?)
    `, [ctx.state.user.id, validName, encodeCapsuleItems(items), validOpenDate, toBoolean(isPublic) ? 1 : 0])

    ctx.body = { code: 200, message: '封存成功', data: { id: result.lastID } }
  } catch (err) {
    if (!handleValidationError(ctx, err)) throw err
  }
})

// 获取我的胶囊
router.get('/my', auth, async (ctx) => {
  const capsules = await all(`
    SELECT c.*, (SELECT reason FROM community_moderation m WHERE m.kind='capsule' AND m.target_id=c.id) AS moderation_reason
    FROM capsules c WHERE user_id = ? ORDER BY created_at DESC
  `, [ctx.state.user.id])
  const today = getLocalDateString()
  ctx.set('Cache-Control', 'private, no-store')
  ctx.body = { code: 200, data: capsules.map(capsule => visibleOwnerCapsule(capsule, today)) }
})

// 获取公开胶囊（陈列馆）
// 规则：未开启的胶囊只显示基本信息（名称/作者/开启日期），不显示内容
router.get('/public', async (ctx) => {
  const { page, size, offset } = validatePagination(ctx, { page: 1, size: 12, maxSize: 50 })

  const year = String(ctx.query.year || '')
  const byYear = /^\d{4}$/.test(year)
  const conditions = 'is_public = 1' + (byYear ? " AND strftime('%Y', created_at, 'localtime') = ?" : '')
  const params = byYear ? [year] : []
  const today = getLocalDateString()
  const capsules = await all(`
    SELECT id, name, CASE WHEN substr(open_date, 1, 10) <= ? THEN items ELSE NULL END AS items,
           open_date, is_public, (substr(open_date, 1, 10) <= ?) AS opened, created_at, likes,
           (SELECT nickname FROM users WHERE id = capsules.user_id) AS author_name
    FROM capsules
    WHERE ${conditions}
    ORDER BY julianday(created_at) DESC, id DESC
    LIMIT ? OFFSET ?
  `, [today, today, ...params, size, offset])
  const { total } = await get(`SELECT COUNT(*) AS total FROM capsules WHERE ${conditions}`, params)
  const years = await all(`
    SELECT DISTINCT strftime('%Y', created_at, 'localtime') AS year FROM capsules
    WHERE is_public = 1 AND year IS NOT NULL ORDER BY year DESC
  `)
  const list = capsules.map(capsule => ({ ...capsule, locked: !capsule.opened }))
  ctx.body = { code: 200, data: { list, total, page, size, years: years.map(row => row.year) } }
})

// 开启胶囊
router.post('/:id/open', auth, async (ctx) => {
  const id = validateId(ctx)
  if (!id) return

  const capsule = await transaction(async ({ get, run }) => {
    const current = await get('SELECT * FROM capsules WHERE id = ? AND user_id = ?', [id, ctx.state.user.id])
    if (!current) ctx.throw(404, '胶囊不存在')
    if (current.open_date.slice(0, 10) > getLocalDateString()) {
      ctx.throw(400, `胶囊还未到开启日期（${current.open_date}）`)
    }
    if (!current.opened) await run('UPDATE capsules SET opened = 1 WHERE id = ?', [id])
    return { ...current, opened: 1 }
  })
  ctx.body = { code: 200, message: '开启成功', data: capsule }
})

// 删除胶囊
router.delete('/:id', auth, async (ctx) => {
  const id = validateId(ctx)
  if (!id) return

  const capsule = await get('SELECT * FROM capsules WHERE id = ?', [id])
  if (!capsule || capsule.user_id !== ctx.state.user.id) {
    ctx.status = 403
    ctx.body = { code: 403, message: '无权删除' }
    return
  }
  await transaction(async ({ run }) => {
    await run('DELETE FROM capsule_likes WHERE capsule_id = ?', [id])
    await run('DELETE FROM capsules WHERE id = ?', [id])
  })
  ctx.body = { code: 200, message: '删除成功' }
})

// 点赞 / 取消点赞
router.post('/:id/like', auth, async (ctx) => {
  const capsuleId = validateId(ctx)
  if (!capsuleId) return
  const userId = ctx.state.user.id

  try {
    const result = await transaction(async ({ get, run }) => {
      const capsule = await get('SELECT is_public FROM capsules WHERE id = ?', [capsuleId])
      if (!capsule) ctx.throw(404, '胶囊不存在')
      if (!capsule.is_public) ctx.throw(403, '只能对公开胶囊点赞')
      const existing = await get(
        'SELECT id FROM capsule_likes WHERE user_id = ? AND capsule_id = ?',
        [userId, capsuleId]
      )

      if (existing) {
        await run('DELETE FROM capsule_likes WHERE user_id = ? AND capsule_id = ?', [userId, capsuleId])
        await run('UPDATE capsules SET likes = MAX(0, COALESCE(likes, 0) - 1) WHERE id = ?', [capsuleId])
        const { likes } = await get('SELECT likes FROM capsules WHERE id = ?', [capsuleId])
        return { liked: false, likes }
      } else {
        await run(
          'INSERT INTO capsule_likes (user_id, capsule_id) VALUES (?, ?)',
          [userId, capsuleId]
        )
        await run('UPDATE capsules SET likes = COALESCE(likes, 0) + 1 WHERE id = ?', [capsuleId])
        const { likes } = await get('SELECT likes FROM capsules WHERE id = ?', [capsuleId])
        return { liked: true, likes }
      }
    })
    ctx.body = { code: 200, message: result.liked ? '点赞成功' : '已取消点赞', data: result }
  } catch (e) {
    if (e.status) throw e
    ctx.status = 400
    ctx.body = { code: 400, message: '操作失败，请稍后重试' }
  }
})

module.exports = router
