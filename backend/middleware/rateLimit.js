/**
 * 简易内存限流中间件
 * 适用于单实例部署，生产环境大规模应换 Redis
 */

function createQuota({ windowMs = 60000, max = 10 } = {}) {
  const requests = new Map()

  setInterval(() => {
    const now = Date.now()
    for (const [key, timestamps] of requests.entries()) {
      const valid = timestamps.filter(t => t > now - windowMs)
      if (valid.length === 0) {
        requests.delete(key)
      } else {
        requests.set(key, valid)
      }
    }
  }, windowMs).unref()

  return key => {
    const now = Date.now()
    const existing = requests.get(key) || []
    const valid = existing.filter(t => t > now - windowMs)
    if (valid.length >= max) return false
    valid.push(now)
    requests.set(key, valid)
    return true
  }
}

function rateLimit({ keyFn, ...options }, consume = createQuota(options)) {
  return async (ctx, next) => {
    if (!consume(keyFn ? keyFn(ctx) : (ctx.ip || 'unknown'))) {
      ctx.status = 429
      ctx.body = { code: 429, message: '请求过于频繁，请稍后再试' }
      return
    }
    await next()
  }
}

// 寄信命中回执、合并并发请求或复用已生成的回信时不占用生成额度。
const takeAiQuota = createQuota({ max: 10 })
const aiLimit = rateLimit({ keyFn: ctx => ctx.state.user.id }, takeAiQuota)

module.exports = { rateLimit, aiLimit, takeAiQuota }
