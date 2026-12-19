const Router = require('koa-router')
const { run, all, get, transaction } = require('../db')
const { auth } = require('../middleware/auth')
const { aiLimit } = require('../middleware/rateLimit')
const { readConversation, clearTreehole } = require('../services/treeholeContext')
const { generateTreeholeReply } = require('../services/ai')
const { validateString, validatePagination, handleValidationError } = require('../utils/validate')

const router = new Router({ prefix: '/api/treehole' })

// 发送树洞消息
router.post('/', auth, aiLimit, async (ctx) => {
  const { content, emotion, song } = ctx.request.body

  try {
    const validContent = validateString(content, { required: true, min: 1, max: 2000, field: '树洞内容' })
    const validEmotion = validateString(emotion, { required: false, max: 50, field: '情绪标签' })
    const validSong = validateString(song, { required: false, max: 200, field: '歌曲名' })

    const userId = ctx.state.user.id
    const owner = await get('SELECT treehole_version FROM users WHERE id = ?', [userId])
    if (!owner) ctx.throw(401, '请重新登录')
    const { history, followingSupport } = await readConversation(userId, ctx.request.body.turnIds)
    const { reply, source, level } = await generateTreeholeReply({
      content: validContent, emotion: validEmotion, history,
      followingSupport: followingSupport || ctx.request.body.followingSupport === true
    })
    const savedSong = source === 'support' ? '' : validSong || ''

    const createdAt = new Date().toISOString()
    const result = await run(`
      INSERT INTO treehole_messages (user_id, content, emotion, reply, song, created_at, reply_source)
      SELECT id, ?, ?, ?, ?, ?, ? FROM users WHERE id = ? AND treehole_version = ?
    `, [validContent, validEmotion || '', reply, savedSong, createdAt, source, userId, owner.treehole_version])
    if (!result.changes) ctx.throw(409, '树洞已在别处清空，这条消息没有保存')

    ctx.set('Cache-Control', 'no-store')
    ctx.body = { code: 200, message: '发送成功', data: {
      id: result.lastID, content: validContent, emotion: validEmotion, reply, reply_source: source, level, song: savedSong, created_at: createdAt
    } }
  } catch (err) {
    if (!handleValidationError(ctx, err)) throw err
  }
})

// 获取我的树洞消息
router.get('/my', auth, async (ctx) => {
  ctx.set('Cache-Control', 'no-store')
  const { page, size, offset } = validatePagination(ctx, { page: 1, size: 100, maxSize: 200 })
  const messages = await all(`
    SELECT * FROM treehole_messages WHERE user_id = ? ORDER BY julianday(created_at) DESC, id DESC LIMIT ? OFFSET ?
  `, [ctx.state.user.id, size, offset])
  const { total } = await get('SELECT COUNT(*) as total FROM treehole_messages WHERE user_id = ?', [ctx.state.user.id])
  ctx.body = { code: 200, data: { list: messages, total, page, size } }
})

// 清空我的树洞
router.delete('/my', auth, async (ctx) => {
  await transaction(({ run }) => clearTreehole(run, ctx.state.user.id))
  ctx.body = { code: 200, message: '清空成功' }
})

module.exports = router
