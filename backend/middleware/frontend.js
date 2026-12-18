const fs = require('node:fs')
const path = require('node:path')
const serve = require('koa-static')

// Browsers use a single byte range to seek in a track, including on resume.
// Only the public soundtrack files bypass koa-static's whole-file response.
async function serveMusic(ctx, file) {
  let stat
  try {
    stat = await fs.promises.stat(file)
  } catch (error) {
    if (error.code === 'ENOENT') return false
    throw error
  }
  if (!stat.isFile()) return false
  const { size, mtime } = stat
  ctx.type = 'audio/mpeg'
  ctx.lastModified = mtime
  ctx.set('Accept-Ranges', 'bytes')
  ctx.set('Cache-Control', 'no-cache')
  const validator = ctx.get('If-Range')
  const range = ctx.method === 'GET' && (!validator || validator === mtime.toUTCString())
    && /^bytes=(\d*)-(\d*)$/i.exec(ctx.get('Range'))
  if (range && (range[1] || range[2])) {
    const start = range[1] ? Number(range[1]) : Math.max(0, size - Number(range[2]))
    const end = range[1] && range[2] ? Math.min(Number(range[2]), size - 1) : size - 1
    if (start > end) {
      ctx.status = 416
      ctx.set('Content-Range', 'bytes */' + size)
      ctx.body = Buffer.alloc(0)
      return true
    }
    ctx.status = 206
    ctx.set('Content-Range', 'bytes ' + start + '-' + end + '/' + size)
    ctx.length = end - start + 1
    ctx.body = fs.createReadStream(file, { start, end })
  } else {
    ctx.status = 200
    ctx.length = size
    if (ctx.method === 'GET') ctx.body = fs.createReadStream(file)
  }
  return true
}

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

    if (/^\/bgm(?:-\d+)?\.mp3$/.test(ctx.path) && await serveMusic(ctx, path.join(root, ctx.path.slice(1)))) return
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
