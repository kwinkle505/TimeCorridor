const jwt = require('jsonwebtoken')
const { get } = require('../db')

if (!process.env.JWT_SECRET) {
  console.error('FATAL: JWT_SECRET 未配置，请在 .env 文件中设置')
  process.exit(1)
}

const JWT_SECRET = process.env.JWT_SECRET

function verifyToken(token) {
  return jwt.verify(token, JWT_SECRET)
}

async function getRequestUser(ctx) {
  const token = /^Bearer (\S+)$/i.exec(ctx.headers.authorization || '')?.[1]
  if (!token) return null

  let claims
  try {
    claims = verifyToken(token)
  } catch {
    return null
  }
  if (!Number.isSafeInteger(claims?.id)) return null
  const row = await get('SELECT id, username, role, gender, auth_version FROM users WHERE id = ?', [claims.id])
  // 旧令牌兼容版本 0。一次改密使同账号此前签发的所有令牌失效。
  if (!row || (claims.v ?? 0) !== row.auth_version) return null
  return { id: row.id, username: row.username, role: row.role, gender: row.gender }
}

// 验证用户登录
async function auth(ctx, next) {
  const user = await getRequestUser(ctx)
  if (!user) {
    ctx.status = 401
    ctx.body = { code: 401, message: '请重新登录' }
    return
  }
  ctx.state.user = user
  await next()
}

// 验证管理员权限
async function admin(ctx, next) {
  await auth(ctx, async () => {
    if (ctx.state.user.role !== 'admin') {
      ctx.status = 403
      ctx.body = { code: 403, message: '无权访问' }
      return
    }
    await next()
  })
}

function generateToken(user) {
  return jwt.sign(
    { id: user.id, username: user.username, role: user.role, v: user.auth_version ?? 0 },
    JWT_SECRET,
    { expiresIn: '7d' }
  )
}

module.exports = { auth, admin, generateToken, getRequestUser }
