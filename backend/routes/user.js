const Router = require('koa-router')
const bcrypt = require('bcryptjs')
const { run, get, transaction } = require('../db')
const { auth } = require('../middleware/auth')
const { rateLimit } = require('../middleware/rateLimit')
const { clearUserContent, exportUserData, readUserStats } = require('../services/userData')
const { restoreUserData } = require('../services/accountRestore')
const parseBackup = require('koa-bodyparser')({ enableTypes: ['json'], jsonLimit: '32mb' })
const { recordVisit, syncBadges } = require('../services/badges')
const { favorites } = require('../services/community')
const { timeline } = require('../services/timeline')
const { suggestMemories, searchMemories } = require('../services/memories')
const { getAnnualReview } = require('../services/annualReview')
const { validatePagination, getLocalDateString, validateEnum, validateString, validateNewPassword, handleValidationError } = require('../utils/validate')

const router = new Router({ prefix: '/api/user' })
const passwordLimit = rateLimit({ max: 5, keyFn: ctx => ctx.state.user.id })
const clearLimit = rateLimit({ max: 5, keyFn: ctx => ctx.state.user.id })
const restoreLimit = rateLimit({ max: 12, keyFn: ctx => ctx.state.user.id })

router.get('/reply-note', auth, async ctx => {
  const row = await get('SELECT content FROM reply_notes WHERE user_id = ?', [ctx.state.user.id])
  ctx.set('Cache-Control', 'no-store')
  ctx.body = { code: 200, data: { note: row?.content || '' } }
})

router.put('/reply-note', auth, async ctx => {
  const note = ctx.request.body?.note
  if (typeof note !== 'string' || note.length > 300) ctx.throw(400, '私人便笺最多 300 字')
  const id = ctx.state.user.id
  if (note.trim()) {
    await run('INSERT INTO reply_notes (user_id, content) VALUES (?, ?) ON CONFLICT(user_id) DO UPDATE SET content = excluded.content', [id, note.trim()])
  } else {
    await run('DELETE FROM reply_notes WHERE user_id = ?', [id])
  }
  ctx.body = { code: 200, data: { note: note.trim() } }
})

// 获取当前用户信息
router.get('/profile', auth, async (ctx) => {
  const user = await get(`
    SELECT id, username, nickname, role, avatar, gender, created_at
    FROM users WHERE id = ?
  `, [ctx.state.user.id])

  if (!user) ctx.throw(404, '用户不存在')
  const stats = await readUserStats(get, user.id, getLocalDateString())
  ctx.set('Cache-Control', 'no-store')
  ctx.body = {
    code: 200,
    data: { ...user, stats }
  }
})

router.post('/visit', auth, async (ctx) => {
  await recordVisit(ctx.state.user.id)
  ctx.body = { code: 200 }
})

router.post('/badges/sync', auth, async (ctx) => {
  const progress = await syncBadges(ctx.state.user.id)
  if (!progress) ctx.throw(404, '用户不存在')
  ctx.set('Cache-Control', 'no-store')
  ctx.body = { code: 200, data: progress }
})

router.get('/favorites', auth, async ctx => {
  const kind = ctx.query.kind || 'all'
  const pagination = validatePagination(ctx, { size: 6, maxSize: 30 })
  if (!['all', 'quote', 'wall', 'story'].includes(kind) || !Number.isSafeInteger(pagination.offset)) {
    ctx.throw(400, '收藏筛选无效')
  }
  ctx.set('Cache-Control', 'private, no-store')
  ctx.body = { code: 200, data: await favorites(ctx.state.user.id, kind, pagination) }
})

router.get('/timeline', auth, async ctx => {
  const mode = ctx.query.mode || 'all'
  if (!['all', 'memory', 'anniversary'].includes(mode)) ctx.throw(400, '时间轴筛选无效')
  const { offset, size } = validatePagination(ctx, { maxSize: 30 })
  if (!Number.isSafeInteger(offset)) ctx.throw(400, '页码无效')
  ctx.set('Cache-Control', 'no-store')
  ctx.body = { code: 200, data: await timeline(ctx.state.user.id, getLocalDateString(), { mode, offset, size }) }
})

// 用请求体传递查找内容，避免将私人关键词放在 URL 中。
router.post('/memories/search', auth, async ctx => {
  const { offset, size } = validatePagination(ctx, { maxSize: 30 })
  const keyword = ctx.request.body?.keyword
  if (typeof keyword !== 'string' || keyword.length > 60 || !Number.isSafeInteger(offset)) {
    ctx.throw(400, '请输入 60 字以内的关键词和有效页码')
  }
  ctx.set('Cache-Control', 'no-store')
  const { recipient = '', salutation = '' } = ctx.request.body
  if (typeof recipient !== 'string' || recipient.length > 100 ||
      typeof salutation !== 'string' || salutation.length > 50) ctx.throw(400, '请检查收信人和称呼')
  ctx.body = { code: 200, data: await searchMemories(ctx.state.user.id, getLocalDateString(), {
    target: { recipient, salutation }, keyword: keyword.trim(), offset, size
  }) }
})

// 用户点选查找后才在本站匹配，不调用模型，不记录来信或候选内容。
const suggestionLimit = rateLimit({ max: 20, keyFn: ctx => ctx.state.user.id })
router.post('/memories/suggest', auth, suggestionLimit, async ctx => {
  ctx.set('Cache-Control', 'private, no-store')
  const { recipient, salutation = '', content = '' } = ctx.request.body || {}
  if (typeof recipient !== 'string' || !recipient.trim() || recipient.length > 100 ||
      typeof salutation !== 'string' || salutation.length > 50 ||
      typeof content !== 'string' || content.length > 5000) ctx.throw(400, '请检查收信人、称呼和正文')
  const data = await suggestMemories(ctx.state.user.id, getLocalDateString(), { recipient, salutation, content })
  ctx.body = { code: 200, data }
})

router.get('/annual-review', auth, async (ctx) => {
  const today = getLocalDateString()
  const currentYear = today.slice(0, 4)
  const year = ctx.query.year || currentYear
  if (typeof year !== 'string' || !/^[1-9]\d{3}$/.test(year) || year > currentYear) {
    ctx.throw(400, '请选择今年或更早的年份')
  }
  ctx.set('Cache-Control', 'no-store')
  ctx.body = { code: 200, data: await getAnnualReview(ctx.state.user.id, year, today) }
})

// 更新用户信息
router.put('/profile', auth, async (ctx) => {
  const fields = ctx.request.body || {}
  if (typeof fields !== 'object' || Array.isArray(fields)) ctx.throw(400, '资料格式有误')

  try {
    const updates = []
    const values = []
    if ('nickname' in fields) {
      if (typeof fields.nickname !== 'string' || /[\r\n]/.test(fields.nickname)) ctx.throw(400, '昵称须为单行文字')
      updates.push('nickname = ?')
      values.push(validateString(fields.nickname, { required: true, max: 30, field: '昵称' }))
    }
    if ('avatar' in fields) {
      updates.push('avatar = ?')
      values.push(validateString(fields.avatar, { max: 500, field: '头像' }) || null)
    }
    if ('gender' in fields) {
      updates.push('gender = ?')
      values.push(validateEnum(fields.gender, ['male', 'female', 'secret'], '性别') || 'secret')
    }
    if (updates.length) {
      await run(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, [...values, ctx.state.user.id])
    }
    const data = await get('SELECT id, username, nickname, role, avatar, gender FROM users WHERE id = ?', [ctx.state.user.id])
    ctx.set('Cache-Control', 'no-store')
    ctx.body = { code: 200, message: '更新成功', data }
  } catch (err) {
    if (!handleValidationError(ctx, err)) throw err
  }
})

// 修改密码
router.put('/password', auth, passwordLimit, async (ctx) => {
  const { oldPassword, newPassword } = ctx.request.body || {}
  ctx.set('Cache-Control', 'no-store')
  if (typeof oldPassword !== 'string' || oldPassword.length > 128) ctx.throw(400, '请输入当前密码')

  try {
    validateString(oldPassword, { required: true, field: '原密码' })
    validateNewPassword(newPassword, '新密码')
  } catch (err) {
    if (!handleValidationError(ctx, err)) throw err
    return
  }

  const user = await get('SELECT id, password_hash FROM users WHERE id = ?', [ctx.state.user.id])
  const valid = user && await bcrypt.compare(oldPassword, user.password_hash)
  if (!valid) {
    ctx.status = 400
    ctx.body = { code: 400, message: '原密码错误' }
    return
  }

  if (oldPassword === newPassword) ctx.throw(400, '新密码不能与当前密码相同')
  const hash = await bcrypt.hash(newPassword, 10)
  const result = await run('UPDATE users SET password_hash = ?, auth_version = auth_version + 1 WHERE id = ? AND password_hash = ?',
    [hash, user.id, user.password_hash])
  if (!result.changes) ctx.throw(409, '密码已变更，请重新登录')
  ctx.body = { code: 200, message: '密码修改成功' }
})

router.get('/data', auth, async (ctx) => {
  const data = await exportUserData(ctx.state.user.id)
  if (!data) ctx.throw(404, '用户不存在')
  ctx.set('Cache-Control', 'no-store')
  ctx.body = { code: 200, data }
})

router.post('/data/restore', auth, restoreLimit, parseBackup, async ctx => {
  ctx.set('Cache-Control', 'no-store')
  try {
    const data = await restoreUserData(ctx.state.user, ctx.request.body)
    ctx.body = { code: 200, data }
  } catch (error) {
    if (!handleValidationError(ctx, error)) throw error
  }
})

router.delete('/data', auth, clearLimit, async (ctx) => {
  const { password } = ctx.request.body || {}
  const userId = ctx.state.user.id
  if (typeof password !== 'string' || !password || password.length > 128) {
    ctx.throw(400, '请输入当前账号密码')
  }

  await transaction(async ({ get, run }) => {
    const user = await get('SELECT password_hash FROM users WHERE id = ?', [userId])
    if (!user || !(await bcrypt.compare(password, user.password_hash))) {
      ctx.throw(400, '账号密码错误')
    }
    await clearUserContent(run, userId)
  })
  ctx.body = { code: 200, message: '账号内容已清空' }
})

module.exports = router
