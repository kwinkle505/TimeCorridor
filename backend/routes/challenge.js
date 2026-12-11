const Router = require('koa-router')
const { all, transaction } = require('../db')
const { auth } = require('../middleware/auth')
const { getLocalDateString } = require('../utils/validate')
const { getChallengeProgress } = require('../services/challengeProgress')

const router = new Router({ prefix: '/api/challenges' })

// 打卡
// 日期由服务器决定，防止客户端伪造日期
router.post('/', auth, async (ctx) => {
  const { note, content } = ctx.request.body
  const today = getLocalDateString()
  const recordContent = note || content || ''

  if (typeof recordContent !== 'string' || !recordContent.trim()) {
    ctx.status = 400
    ctx.body = { code: 400, message: '打卡内容不能为空' }
    return
  }

  if (recordContent.length > 500) {
    ctx.status = 400
    ctx.body = { code: 400, message: '打卡内容最多500字' }
    return
  }

  const userId = ctx.state.user.id
  const result = await transaction(async ({ get, run, all }) => {
    const existing = await get('SELECT id FROM challenge_records WHERE user_id = ? AND date = ?', [userId, today])
    if (existing) ctx.throw(400, '今日已打卡')
    const { lastID } = await run('INSERT INTO challenge_records (user_id, date, content) VALUES (?, ?, ?)', [userId, today, recordContent.trim()])
    const rows = await all('SELECT date FROM challenge_records WHERE user_id = ?', [userId])
    return { id: lastID, date: today, content: recordContent.trim(), progress: getChallengeProgress(rows, today) }
  })

  ctx.body = { code: 200, message: '打卡成功', data: result }
})

router.get('/overview', auth, async (ctx) => {
  const records = await all(
    'SELECT id, date, content FROM challenge_records WHERE user_id = ? ORDER BY date DESC, id DESC',
    [ctx.state.user.id]
  )
  ctx.set('Cache-Control', 'no-store')
  ctx.body = { code: 200, data: { records, progress: getChallengeProgress(records) } }
})

// 获取我的打卡记录
router.get('/my', auth, async (ctx) => {
  const { month } = ctx.query
  let sql = 'SELECT * FROM challenge_records WHERE user_id = ?'
  const params = [ctx.state.user.id]

  if (month) {
    sql += ' AND date LIKE ?'
    params.push(`${month}%`)
  }
  sql += ' ORDER BY date DESC'

  const records = await all(sql, params)
  ctx.body = { code: 200, data: records }
})

module.exports = router
