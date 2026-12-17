const Router = require('koa-router')
const { run, get, all, transaction } = require('../db')
const { auth } = require('../middleware/auth')
const { validateId, validatePagination, validateString, validateEnum, getLocalDateString, handleValidationError } = require('../utils/validate')

const { bookmark, listPosts } = require('../services/community')
const router = new Router({ prefix: '/api/wall' })

const DAILY_LIMIT = 3

async function countToday(get, userId, today) {
  const { count } = await get(
    "SELECT COUNT(*) AS count FROM wall_messages WHERE user_id = ? AND DATE(created_at, 'localtime') = ? AND (is_public=1 OR EXISTS (SELECT 1 FROM community_moderation m WHERE m.kind='wall' AND m.target_id=wall_messages.id))",
    [userId, today]
  )
  return count
}

router.get('/my/quota', auth, async (ctx) => {
  const count = await countToday(get, ctx.state.user.id, getLocalDateString())
  ctx.body = { code: 200, data: { remaining: Math.max(0, DAILY_LIMIT - count) } }
})

// 发布留言
router.post('/', auth, async (ctx) => {
  const { content, type } = ctx.request.body

  try {
    const validContent = validateString(content, { required: true, min: 1, max: 500, field: '留言内容' })
    const allowedTypes = ['encourage', 'remind', 'share', 'question', 'reflect', 'thanks', 'memory']
    const validType = validateEnum(type, allowedTypes, '留言类型') || 'encourage'
    const userId = ctx.state.user.id
    const today = getLocalDateString()
    const data = await transaction(async ({ get, run }) => {
      const count = await countToday(get, userId, today)
      if (count >= DAILY_LIMIT) ctx.throw(400, '今日留言已达上限')
      const result = await run(
        'INSERT INTO wall_messages (user_id, content, type) VALUES (?, ?, ?)',
        [userId, validContent, validType]
      )
      return { id: result.lastID, remaining: DAILY_LIMIT - count - 1 }
    })
    ctx.body = { code: 200, message: '发布成功', data }
  } catch (err) {
    if (!handleValidationError(ctx, err)) throw err
  }
})

// 恢复的旧留言和下架说明只对作者可见。
router.get('/my/archive', auth, async ctx => {
  const { size, offset, page } = validatePagination(ctx, { size: 12, maxSize: 50 })
  const uid = ctx.state.user.id
  const list = await all(`SELECT w.id,w.content,w.created_at,w.type,m.reason FROM wall_messages w
    LEFT JOIN community_moderation m ON m.kind='wall' AND m.target_id=w.id
    WHERE w.user_id=? AND w.is_public=0 ORDER BY w.id DESC LIMIT ? OFFSET ?`, [uid, size, offset])
  const { total } = await get('SELECT count(*) total FROM wall_messages WHERE user_id=? AND is_public=0', [uid])
  ctx.set('Cache-Control', 'private, no-store')
  ctx.body = { code: 200, data: { list, total, size, page } }
})

router.get('/', auth, async ctx => {
  const user = ctx.state.user
  const pagination = validatePagination(ctx, { size: 20, maxSize: 100 })
  if (!Number.isSafeInteger(pagination.offset)) ctx.throw(400, '页码无效')
  ctx.set('Cache-Control', 'private, no-store')
  ctx.body = { code: 200, data: await listPosts('wall', user?.id ?? null, ctx.query, pagination) }
})

router.put('/:id/bookmark', auth, async ctx => {
  const id = validateId(ctx)
  if (!id) return
  const saved = ctx.request.body?.saved
  if (typeof saved !== 'boolean') ctx.throw(400, '收藏状态无效')
  if (!await bookmark('wall', ctx.state.user.id, id, saved)) ctx.throw(404, '内容已不可见')
  ctx.body = { code: 200, data: { saved } }
})

// 点赞留言 / 取消点赞
router.post('/:id/like', auth, async (ctx) => {
  const messageId = validateId(ctx)
  if (!messageId) return
  const userId = ctx.state.user.id

  const message = await get('SELECT id FROM wall_messages WHERE id = ? AND is_public=1', [messageId])
  if (!message) {
    ctx.status = 404
    ctx.body = { code: 404, message: '留言不存在' }
    return
  }

  try {
    const result = await transaction(async ({ get, run }) => {
      if (!await get('SELECT id FROM wall_messages WHERE id = ? AND is_public=1', [messageId])) ctx.throw(404, '留言不存在')
      const existing = await get(
        'SELECT id FROM wall_likes WHERE user_id = ? AND message_id = ?',
        [userId, messageId]
      )

      if (existing) {
        await run('DELETE FROM wall_likes WHERE user_id = ? AND message_id = ?', [userId, messageId])
        await run('UPDATE wall_messages SET likes = MAX(0, likes - 1) WHERE id = ?', [messageId])
        return { liked: false, ...(await get('SELECT likes FROM wall_messages WHERE id = ?', [messageId])) }
      } else {
        await run(
          'INSERT INTO wall_likes (user_id, message_id) VALUES (?, ?)',
          [userId, messageId]
        )
        await run('UPDATE wall_messages SET likes = likes + 1 WHERE id = ?', [messageId])
        return { liked: true, ...(await get('SELECT likes FROM wall_messages WHERE id = ?', [messageId])) }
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
