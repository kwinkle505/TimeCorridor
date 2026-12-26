/**
 * AI 回复路由
 * 前端 → /api/ai/... → services/ai.js → DeepSeek / SiliconFlow
 */

const Router = require('koa-router')
const { auth } = require('../middleware/auth')
const { aiLimit } = require('../middleware/rateLimit')
const { replyForUser } = require('../services/treeholeContext')
const { previewLetter } = require('../services/sendLetter')
const { validateString, handleValidationError } = require('../utils/validate')

const router = new Router({ prefix: '/api/ai' })

// 兼容只预览而不投递的旧客户端。拒绝由客户端指定回忆来源、角色和日期。
router.post('/reply', auth, aiLimit, async ctx => {
  ctx.set('Cache-Control', 'no-store')
  try {
    const result = await previewLetter(ctx.state.user.id, ctx.request.body)
    if (!result) ctx.throw(503, '暂时没能收到完整的回信，请稍后再试')
    if (result.source === 'support') {
      ctx.status = 422
      ctx.body = { code: 422, message: '已暂停自动回信', data: result }
      return
    }
    ctx.body = { code: 200, message: '生成成功', data: result }
  } catch (err) {
    if (!handleValidationError(ctx, err)) throw err
  }
})

/**
 * 生成树洞 AI 回复
 * POST /api/ai/treehole
 * Body: { content, emotion }
 */
router.post('/treehole', auth, aiLimit, async (ctx) => {
  try {
    const { content, emotion } = ctx.request.body

    const validContent = validateString(content, {
      required: true,
      min: 1,
      max: 2000,
      field: '内容'
    })
    const validEmotion = validateString(emotion, {
      required: false,
      max: 50,
      field: '情绪'
    })

    ctx.set('Cache-Control', 'no-store')
    const result = await replyForUser(ctx.state.user.id, {
      content: validContent, emotion: validEmotion, followingSupport: ctx.request.body.followingSupport === true
    })

    ctx.body = {
      code: 200,
      message: '生成成功',
      data: result
    }
  } catch (err) {
    if (handleValidationError(ctx, err)) return
    if (err.expose && err.status) throw err
    console.error('[AI] 生成树洞回复失败:', err)
    ctx.status = 500
    ctx.body = { code: 500, message: '生成失败，请稍后重试' }
  }
})

module.exports = router
