const fs = require('node:fs')
const path = require('node:path')

function loadEnv() {
  const envPath = path.join(__dirname, '.env')
  if (!fs.existsSync(envPath)) return

  for (const line of fs.readFileSync(envPath, 'utf8').split('\n')) {
    const trimmed = line.trim()
    if (!trimmed || trimmed.startsWith('#')) continue
    const separator = trimmed.indexOf('=')
    if (separator < 1) continue
    const key = trimmed.slice(0, separator).trim()
    if (!(key in process.env)) process.env[key] = trimmed.slice(separator + 1).trim()
  }
}

function databasePath() {
  return path.resolve(__dirname, process.env.DB_PATH || 'data.sqlite')
}

function runtimeConfig() {
  const production = process.env.NODE_ENV === 'production'
  const port = Number(process.env.PORT || 3001)
  const host = process.env.HOST || (production ? '127.0.0.1' : '0.0.0.0')
  const trustProxy = process.env.TRUST_PROXY === '1'
  const jwtSecret = process.env.JWT_SECRET || ''
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT 必须介于 1 和 65535')
  if (trustProxy && !['127.0.0.1', '::1'].includes(host)) {
    throw new Error('TRUST_PROXY=1 需要用本机回环地址监听服务')
  }
  if (production && (Buffer.byteLength(jwtSecret) < 32 || jwtSecret === 'please-change-this-to-a-long-random-string')) {
    throw new Error('生产模式需要至少 32 字节的随机 JWT_SECRET')
  }
  const serveFrontend = production && process.env.SERVE_FRONTEND !== 'false'
  const frontendDist = serveFrontend ? path.resolve(__dirname, process.env.FRONTEND_DIST || '../frontend/dist') : null
  const origins = process.env.CORS_ORIGIN ?? (production ? '' : 'http://localhost:8080,http://localhost:5173')
  return { port, host, trustProxy, frontendDist, allowedOrigins: origins.split(',').map(origin => origin.trim()).filter(Boolean) }
}

module.exports = { loadEnv, databasePath, runtimeConfig }
