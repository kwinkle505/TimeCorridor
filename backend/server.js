const Koa = require('koa')
const Router = require('koa-router')
const bodyParser = require('koa-bodyparser')
const cors = require('@koa/cors')
const { loadEnv, runtimeConfig } = require('./config')
const { serveFrontend } = require('./middleware/frontend')

loadEnv()
const config = runtimeConfig()
const frontend = config.frontendDist ? serveFrontend(config.frontendDist) : null
const { ready, get, close } = require('./db')
const app = new Koa({ proxy: config.trustProxy, maxIpsCount: 1 })
const router = new Router()

// 全局错误处理
app.use(async (ctx, next) => {
  try {
    await next()
  } catch (err) {
    ctx.status = err.status || 500
    ctx.body = {
      code: err.status || 500,
      message: err.expose ? err.message : '服务器内部错误'
    }
    if (ctx.status >= 500) console.error('[Error]', err.message)
  }
})

// 错误和成功响应使用同一组响应头。
app.use(async (ctx, next) => {
  ctx.set('X-Content-Type-Options', 'nosniff')
  ctx.set('X-Frame-Options', 'DENY')
  ctx.set('Referrer-Policy', 'no-referrer')
  if (ctx.secure) ctx.set('Strict-Transport-Security', 'max-age=31536000')
  await next()
})

app.use(cors({
  origin: (ctx) => {
    const origin = ctx.get('Origin')
    if (!origin || config.allowedOrigins.includes(origin)) return origin
    return null
  },
  exposeHeaders: ['Content-Length'],
  allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowHeaders: ['Content-Type', 'Authorization'],
  credentials: true
}))
const parseBody = bodyParser({
  jsonLimit: '3mb',
  formLimit: '56kb',
  textLimit: '2mb'
})
// 大文件只在恢复接口验证登录和频率之后读取。
app.use((ctx, next) => ctx.path === '/api/user/data/restore' && ctx.method === 'POST'
  ? next() : parseBody(ctx, next))

// 健康检查
router.get('/api/health', async (ctx) => {
  ctx.set('Cache-Control', 'no-store')
  try {
    const users = await get('SELECT name FROM sqlite_master WHERE name = ?', ['users'])
    if (!users) throw new Error('数据库尚未初始化')
    ctx.body = { code: 200, message: '服务正常运行', time: new Date().toISOString() }
  } catch {
    ctx.status = 503
    ctx.body = { code: 503, message: '数据库暂时不可用' }
  }
})

// 路由
const authRoutes = require('./routes/auth')
const userRoutes = require('./routes/user')
const letterRoutes = require('./routes/letter')
const treeholeRoutes = require('./routes/treehole')
const capsuleRoutes = require('./routes/capsule')
const wallRoutes = require('./routes/wall')
const quoteRoutes = require('./routes/quote')
const challengeRoutes = require('./routes/challenge')
const journalRoutes = require('./routes/journal')
const adminRoutes = require('./routes/admin')
const migrateRoutes = require('./routes/migrate')
const aiRoutes = require('./routes/ai')
const statsRoutes = require('./routes/stats')

app.use(authRoutes.routes()).use(authRoutes.allowedMethods())
app.use(userRoutes.routes()).use(userRoutes.allowedMethods())
app.use(letterRoutes.routes()).use(letterRoutes.allowedMethods())
app.use(treeholeRoutes.routes()).use(treeholeRoutes.allowedMethods())
app.use(capsuleRoutes.routes()).use(capsuleRoutes.allowedMethods())
app.use(wallRoutes.routes()).use(wallRoutes.allowedMethods())
app.use(quoteRoutes.routes()).use(quoteRoutes.allowedMethods())
app.use(challengeRoutes.routes()).use(challengeRoutes.allowedMethods())
app.use(journalRoutes.routes()).use(journalRoutes.allowedMethods())
app.use(adminRoutes.routes()).use(adminRoutes.allowedMethods())
app.use(migrateRoutes.routes()).use(migrateRoutes.allowedMethods())
app.use(aiRoutes.routes()).use(aiRoutes.allowedMethods())
app.use(statsRoutes.routes()).use(statsRoutes.allowedMethods())
app.use(router.routes()).use(router.allowedMethods())

if (frontend) {
  app.use(frontend)
  app.on('error', (err, ctx) => {
    // Seeking or switching songs cancels an in-flight media response.
    if (ctx?.headerSent && ctx.type === 'audio/mpeg' && ['ECONNRESET', 'EPIPE'].includes(err.code)) return
    app.onerror(err)
  })
}
app.use(ctx => {
  if (ctx.path === '/api' || ctx.path.startsWith('/api/')) ctx.throw(404, '接口不存在')
})

async function start() {
  await ready
  const server = app.listen(config.port, config.host)
  await new Promise((resolve, reject) => {
    server.once('listening', resolve)
    server.once('error', reject)
  })
  console.log(`时空回廊已启动，端口 ${config.port}`)

  let stopping = false
  function stop() {
    if (stopping) return
    stopping = true
    server.close(() => {
      close().catch(err => {
        console.error('关闭数据库失败:', err.message)
        process.exitCode = 1
      })
    })
    setTimeout(() => server.closeAllConnections(), 20000).unref()
  }
  process.on('SIGINT', stop)
  process.on('SIGTERM', stop)
}

if (require.main === module) {
  start().catch(err => {
    console.error('启动失败:', err.message)
    process.exit(1)
  })
}

module.exports = app
