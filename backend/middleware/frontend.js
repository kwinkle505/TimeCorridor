const fs = require('node:fs')
const path = require('node:path')
const serve = require('koa-static')

function serveFrontend(root) {
  const indexPath = path.join(root, 'index.html')
  if (!fs.existsSync(indexPath)) throw new Error('找不到前端构建产物，请先运行前端构建')

  const staticFiles = serve(root, {
    index: false,
    setHeaders(res, filePath) {
      const name = path.basename(filePath)
      const hashed = /\.[0-9a-f]{8,}\.[a-z0-9]+(?:\.(?:br|gz))?$/i.test(name)
      res.setHeader('Cache-Control', hashed ? 'public, max-age=31536000, immutable' : 'no-cache')
    }
  })

  return async (ctx, next) => {
    if (!['GET', 'HEAD'].includes(ctx.method)) return next()
    if (ctx.path === '/api' || ctx.path.startsWith('/api/')) return next()

    ctx.vary('Accept-Encoding')
    await staticFiles(ctx, async () => {
      if (path.extname(ctx.path) || !ctx.accepts('html')) return next()
      ctx.vary('Accept')
      ctx.set('Cache-Control', 'no-cache')
      ctx.type = 'html'
      ctx.body = fs.createReadStream(indexPath)
    })
  }
}

module.exports = { serveFrontend }
