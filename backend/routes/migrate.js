const Router = require('koa-router')
const { auth } = require('../middleware/auth')
const { handleValidationError } = require('../utils/validate')
const { importLegacy } = require('../services/legacyImport')

const router = new Router({ prefix: '/api/migrate' })

router.post('/import', auth, async ctx => {
  try {
    const data = await importLegacy(ctx.state.user.id, ctx.request.body)
    ctx.body = { code: 200, message: '数据导入完成', data }
  } catch (err) {
    if (!handleValidationError(ctx, err)) throw err
  }
})

module.exports = router
