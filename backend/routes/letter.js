const Router = require('koa-router')
const { run, get, all, transaction } = require('../db')
const { auth, getRequestUser } = require('../middleware/auth')
const { validateId, validatePagination, validateString, validateArray, validateDate, getLocalDateString, toBoolean, handleValidationError } = require('../utils/validate')
const { describeLetter, countUnreadDeliveries, replySourceSQL, readableLetterSQL, publicLetters } = require('../services/letterDelivery')

const { bookmark, listPosts } = require('../services/community')
const router = new Router({ prefix: '/api/letters' })

const { rateLimit } = require('../middleware/rateLimit')
const { currentSupport } = require('../services/replySafety')
const { sendLetter, readReceipt } = require('../services/sendLetter')

const replySource = replySourceSQL('letters')
const ownerFields = `*, ${replySource}, (SELECT reason FROM story_moderation WHERE letter_id = letters.id) AS moderation_reason`
const ownerDetail = `SELECT ${ownerFields} FROM letters WHERE id = ? AND user_id = ?`

const sendLimit = rateLimit({ max: 60, keyFn: ctx => ctx.state.user.id })
const receiptLimit = rateLimit({ max: 120, keyFn: ctx => ctx.state.user.id })

router.get('/receipts/:requestId', auth, receiptLimit, async ctx => {
  ctx.set('Cache-Control', 'no-store')
  const data = await readReceipt(ctx.state.user.id, ctx.params.requestId)
  ctx.body = { code: 200, data }
})

router.post('/send', auth, sendLimit, async ctx => {
  try {
    const data = await sendLetter(ctx.state.user.id, ctx.request.body)
    ctx.set('Cache-Control', 'no-store')
    if (data.source === 'support') return pauseDelivery(ctx, data)
    ctx.body = { code: 200, data }
  } catch (err) {
    if (!handleValidationError(ctx, err)) throw err
  }
})

function pauseDelivery(ctx, support) {
  ctx.set('Cache-Control', 'no-store')
  ctx.status = 422
  ctx.body = { code: 422, message: '信件尚未寄出，原文已保留在编辑器中。', data: support }
}

// 创建信件
router.post('/', auth, async (ctx) => {
  const { recipient, salutation, content, moods, types, reply, isPublic, writeDate, deliverOn } = ctx.request.body
  const userId = ctx.state.user.id

  try {
    const validContent = validateString(content, { required: true, min: 1, max: 10000, field: '信件内容' })
    const support = currentSupport({ content: validContent, recipient, salutation })
    if (support) return pauseDelivery(ctx, support)
    const validRecipient = validateString(recipient, { required: false, max: 100, field: '收件人' })
    const validSalutation = validateString(salutation, { required: false, max: 50, field: '称呼' })
    const validReply = validateString(reply, { required: false, max: 5000, field: 'AI回信' })
    const deliveryDate = validateDate(deliverOn)
    if (deliveryDate && deliveryDate <= getLocalDateString()) ctx.throw(400, '投递日期必须在今天之后')
    if (deliveryDate && toBoolean(isPublic)) ctx.throw(400, '定时信须先设为私密')

    const result = await run(`
      INSERT INTO letters (user_id, recipient, salutation, content, moods, types, reply, is_public, write_date, deliver_on)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [userId, validRecipient || '', validSalutation || '', validContent, JSON.stringify(validateArray(moods)), JSON.stringify(validateArray(types)), deliveryDate ? '' : (validReply || ''), toBoolean(isPublic) ? 1 : 0, writeDate || '', deliveryDate])

    ctx.body = { code: 200, message: '保存成功', data: { id: result.lastID, deliverOn: deliveryDate } }
  } catch (err) {
    if (!handleValidationError(ctx, err)) throw err
  }
})

// 获取我的信件
router.get('/my', auth, async (ctx) => {
  const { page, size, offset } = validatePagination(ctx, { page: 1, size: 100, maxSize: 200 })
  const keyword = String(ctx.query.q || '').trim().slice(0, 100)
  const visibility = ctx.query.visibility
  const today = getLocalDateString()
  const where = ['user_id = ?']
  const params = [ctx.state.user.id]

  if (visibility === 'public' || visibility === 'private') {
    where.push('is_public = ?')
    params.push(visibility === 'public' ? 1 : 0)
  }
  if (visibility === 'scheduled') {
    where.push('deliver_on > ?')
    params.push(today)
  } else if (visibility === 'unread') {
    where.push('deliver_on <= ? AND read_at IS NULL')
    params.push(today)
  }
  if (keyword) {
    where.push(`instr(lower(COALESCE(recipient, '') ||
      CASE WHEN ${readableLetterSQL('?')} THEN ' ' || COALESCE(salutation, '') || ' ' ||
      content || ' ' || COALESCE(reply, '') ELSE '' END), lower(?)) > 0`)
    params.push(today, keyword)
  }
  const filter = where.join(' AND ')
  const letters = await all(`
    SELECT ${ownerFields} FROM letters WHERE ${filter} ORDER BY julianday(created_at) DESC, id DESC LIMIT ? OFFSET ?
  `, [...params, size, offset])
  const { total } = await get(`SELECT COUNT(*) as total FROM letters WHERE ${filter}`, params)
  ctx.set('Cache-Control', 'no-store')
  ctx.body = { code: 200, data: { list: letters.map(letter => describeLetter(letter, today)), total, page, size } }
})

router.get('/my/:id', auth, async (ctx) => {
  const id = validateId(ctx)
  if (!id) return
  const letter = await get(ownerDetail, [id, ctx.state.user.id])
  if (!letter) ctx.throw(404, '信件不存在')
  ctx.set('Cache-Control', 'no-store')
  ctx.body = { code: 200, data: describeLetter(letter) }
})

router.get('/deliveries', auth, async (ctx) => {
  const unread = await countUnreadDeliveries(get, ctx.state.user.id, getLocalDateString())
  ctx.set('Cache-Control', 'no-store')
  ctx.body = { code: 200, data: { unread } }
})

router.post('/:id/read', auth, async (ctx) => {
  const id = validateId(ctx)
  if (!id) return
  const userId = ctx.state.user.id
  const today = getLocalDateString()
  // 拆封、首次阅读时间和未读数一起提交。响应丢失后可安全重试。
  const data = await transaction(async ({ get, run }) => {
    const letter = await get('SELECT deliver_on FROM letters WHERE id = ? AND user_id = ?', [id, userId])
    if (!letter) ctx.throw(404, '信件不存在')
    if (letter.deliver_on && letter.deliver_on > today) ctx.throw(409, '信件尚未送达')
    if (letter.deliver_on) {
      await run('UPDATE letters SET read_at = CURRENT_TIMESTAMP WHERE id = ? AND user_id = ? AND read_at IS NULL', [id, userId])
    }
    return {
      letter: describeLetter(await get(ownerDetail, [id, userId]), today),
      unread: await countUnreadDeliveries(get, userId, today)
    }
  })
  ctx.set('Cache-Control', 'no-store')
  ctx.body = { code: 200, data }
})

// 获取公开信件
router.get('/public', async ctx => {
  const user = await getRequestUser(ctx)
  if (ctx.query.saved === '1' && !user) ctx.throw(401, '请先登录')
  const pagination = validatePagination(ctx, { size: 12, maxSize: 50 })
  if (!Number.isSafeInteger(pagination.offset)) ctx.throw(400, '页码无效')
  ctx.set('Cache-Control', 'private, no-store')
  ctx.body = { code: 200, data: await listPosts('story', user?.id ?? null, ctx.query, pagination) }
})

router.put('/:id/bookmark', auth, async ctx => {
  const id = validateId(ctx)
  if (!id) return
  const saved = ctx.request.body?.saved
  if (typeof saved !== 'boolean') ctx.throw(400, '收藏状态无效')
  if (!await bookmark('story', ctx.state.user.id, id, saved)) ctx.throw(404, '内容已不可见')
  ctx.body = { code: 200, data: { saved } }
})

// 获取单封信件详情
// 公开信所有人可见，私密信仅作者本人可见
router.get('/:id', async (ctx) => {
  const id = validateId(ctx)
  if (!id) return

  const reader = await getRequestUser(ctx)
  const publicCopy = await get(`
    SELECT letters.*, ${replySource}, u.nickname as author_name,
      EXISTS (SELECT 1 FROM bookmarks WHERE user_id = ? AND kind = 'story' AND target_id = letters.id) AS saved,
      EXISTS (SELECT 1 FROM letter_likes WHERE user_id = ? AND letter_id = letters.id) AS liked
    FROM ${publicLetters} letters
    JOIN users u ON letters.user_id = u.id
    WHERE letters.id = ?
  `, [reader?.id ?? null, reader?.id ?? null, id])
  const letter = publicCopy || (reader && await get(ownerDetail, [id, reader.id]))

  if (!letter) {
    ctx.status = 404
    ctx.body = { code: 404, message: '信件不存在' }
    return
  }

  ctx.set('Cache-Control', 'private, no-store')

  ctx.body = { code: 200, data: describeLetter(letter) }
})

// 更新信件公开状态
router.put('/:id/public', auth, async (ctx) => {
  const id = validateId(ctx)
  if (!id) return
  // 旧版写信页未传参数时仍执行公开。
  const { isPublic = true } = ctx.request.body || {}
  if (typeof isPublic !== 'boolean') ctx.throw(400, '公开状态无效')
  await transaction(async ({ get, run }) => {
    const letter = await get('SELECT deliver_on, read_at FROM letters WHERE id = ? AND user_id = ?', [id, ctx.state.user.id])
    if (!letter) ctx.throw(403, '无权操作')
    if (isPublic && await get('SELECT 1 FROM story_moderation WHERE letter_id = ?', [id])) ctx.throw(409, '该信件已被管理员下架，不能重新公开')
    if (isPublic && letter.deliver_on > getLocalDateString()) ctx.throw(409, '信件送达后才能公开')
    if (isPublic && letter.deliver_on && letter.read_at == null) ctx.throw(409, '请先拆开这封信，再决定是否公开')
    await run('UPDATE letters SET is_public = ? WHERE id = ?', [Number(isPublic), id])
  })
  ctx.body = { code: 200, message: isPublic ? '已公开' : '已设为私密', data: { isPublic } }
})

// 删除信件
router.delete('/:id', auth, async (ctx) => {
  const id = validateId(ctx)
  if (!id) return

  const letter = await get('SELECT * FROM letters WHERE id = ?', [id])
  if (!letter) {
    ctx.status = 404
    ctx.body = { code: 404, message: '信件不存在' }
    return
  }
  if (letter.user_id !== ctx.state.user.id) {
    ctx.status = 403
    ctx.body = { code: 403, message: '无权删除' }
    return
  }
  await transaction(async ({ run }) => {
    await run('DELETE FROM letter_likes WHERE letter_id = ?', [id])
    await run('DELETE FROM letters WHERE id = ?', [id])
  })
  ctx.body = { code: 200, message: '删除成功' }
})

// 共鸣 / 取消共鸣
router.post('/:id/like', auth, async (ctx) => {
  const letterId = validateId(ctx)
  if (!letterId) return
  const userId = ctx.state.user.id

  const letter = await get('SELECT id, is_public FROM letters WHERE id = ?', [letterId])
  if (!letter) {
    ctx.status = 404
    ctx.body = { code: 404, message: '信件不存在' }
    return
  }

  // 只能对公开信共鸣
  if (!letter.is_public) {
    ctx.status = 403
    ctx.body = { code: 403, message: '只能对公开信件共鸣' }
    return
  }

  try {
    const result = await transaction(async ({ get, run }) => {
      const current = await get('SELECT id FROM letters WHERE id = ? AND is_public = 1', [letterId])
      if (!current) ctx.throw(404, '公开信件不存在')
      const existing = await get(
        'SELECT id FROM letter_likes WHERE user_id = ? AND letter_id = ?',
        [userId, letterId]
      )

      if (existing) {
        await run('DELETE FROM letter_likes WHERE user_id = ? AND letter_id = ?', [userId, letterId])
        await run('UPDATE letters SET likes = MAX(0, likes - 1) WHERE id = ?', [letterId])
        return { liked: false, ...(await get('SELECT likes FROM letters WHERE id = ?', [letterId])) }
      } else {
        await run(
          'INSERT INTO letter_likes (user_id, letter_id) VALUES (?, ?)',
          [userId, letterId]
        )
        await run('UPDATE letters SET likes = likes + 1 WHERE id = ?', [letterId])
        return { liked: true, ...(await get('SELECT likes FROM letters WHERE id = ?', [letterId])) }
      }
    })
    ctx.body = { code: 200, message: result.liked ? '共鸣成功' : '已取消共鸣', data: result }
  } catch (e) {
    if (e.status) throw e
    ctx.status = 400
    ctx.body = { code: 400, message: '操作失败，请稍后重试' }
  }
})

// 批量获取当前用户对指定信件的共鸣状态
router.get('/likes/batch', auth, async (ctx) => {
  const { ids } = ctx.query
  if (!ids) {
    ctx.body = { code: 200, data: [] }
    return
  }
  const letterIds = ids.split(',').map(Number).filter(n => !isNaN(n))
  if (letterIds.length === 0) {
    ctx.body = { code: 200, data: [] }
    return
  }
  const placeholders = letterIds.map(() => '?').join(',')
  const rows = await all(
    `SELECT letter_id FROM letter_likes WHERE user_id = ? AND letter_id IN (${placeholders})`,
    [ctx.state.user.id, ...letterIds]
  )
  ctx.body = { code: 200, data: rows.map(r => r.letter_id) }
})

module.exports = router
