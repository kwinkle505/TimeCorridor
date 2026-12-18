const Router = require('koa-router')
const { all, transaction, run } = require('../db')
const { auth } = require('../middleware/auth')
const { journalMoods } = require('../services/journal')
const { validateId, validateDate, validateEnum, validateString, getLocalDateString, handleValidationError } = require('../utils/validate')

const router = new Router({ prefix: '/api/journal' })
const moodValues = journalMoods.map(mood => mood.value)

router.get('/', auth, async (ctx) => {
  const today = getLocalDateString()
  const month = ctx.query.month || today.slice(0, 7)
  try {
    validateDate(month + '-01', true)
  } catch (err) {
    if (!handleValidationError(ctx, err)) throw err
    return
  }
  const entries = await all(`
    SELECT id, entry_date, mood, content FROM journal_entries
    WHERE user_id = ? AND entry_date BETWEEN ? AND ? ORDER BY entry_date DESC
  `, [ctx.state.user.id, month + '-01', month + '-31'])
  ctx.set('Cache-Control', 'no-store')
  ctx.body = { code: 200, data: { entries, month, today, moods: journalMoods } }
})

async function saveEntry(ctx, id) {
  const { date, mood, content } = ctx.request.body || {}
  const userId = ctx.state.user.id
  try {
    const day = validateDate(date, true)
    if (day > getLocalDateString()) ctx.throw(400, '请选择今天或过去的日期')
    const validMood = validateEnum(mood, moodValues, '心情')
    if (!validMood) ctx.throw(400, '请选择一种心情')
    if (typeof content !== 'string') ctx.throw(400, '请填写日记正文')
    const text = validateString(content, { required: true, min: 1, max: 5000, field: '日记正文' })
    const entry = await transaction(async ({ get, run }) => {
      if (id && !await get('SELECT id FROM journal_entries WHERE id = ? AND user_id = ?', [id, userId])) {
        ctx.throw(404, '日记不存在')
      }
      const existing = await get('SELECT id FROM journal_entries WHERE user_id = ? AND entry_date = ?', [userId, day])
      if (existing && existing.id !== id) ctx.throw(409, '这天已有日记，请打开已有记录编辑')
      let entryId = id
      if (id) {
        await run(`
          UPDATE journal_entries SET entry_date = ?, mood = ?, content = ?, updated_at = CURRENT_TIMESTAMP
          WHERE id = ? AND user_id = ?
        `, [day, validMood, text, id, userId])
      } else {
        const result = await run(
          'INSERT INTO journal_entries (user_id, entry_date, mood, content) VALUES (?, ?, ?, ?)',
          [userId, day, validMood, text]
        )
        entryId = result.lastID
      }
      return { id: entryId, entry_date: day, mood: validMood, content: text }
    })
    ctx.set('Cache-Control', 'no-store')
    ctx.body = { code: 200, message: '日记已保存', data: entry }
  } catch (err) {
    if (!handleValidationError(ctx, err)) throw err
  }
}

router.post('/', auth, ctx => saveEntry(ctx, null))

router.put('/:id', auth, async (ctx) => {
  const id = validateId(ctx)
  if (id) await saveEntry(ctx, id)
})

router.delete('/:id', auth, async (ctx) => {
  const id = validateId(ctx)
  if (!id) return
  const { changes } = await run('DELETE FROM journal_entries WHERE id = ? AND user_id = ?', [id, ctx.state.user.id])
  if (!changes) ctx.throw(404, '日记不存在')
  ctx.body = { code: 200, message: '日记已删除' }
})

module.exports = router
