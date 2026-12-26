const { get, run, transaction } = require('../db')
const { getLocalDateString } = require('../utils/validate')

const DEFAULT_USER_DAILY_LIMIT = 30
const DEFAULT_GLOBAL_DAILY_LIMIT = 500

function parseLimit(raw, fallback) {
  if (raw === undefined || raw === null || String(raw).trim() === '') return fallback
  const value = Number(raw)
  if (!Number.isSafeInteger(value) || value < 0) return fallback
  return value
}

function dailyLimits() {
  return {
    userLimit: parseLimit(process.env.AI_DAILY_USER_LIMIT, DEFAULT_USER_DAILY_LIMIT),
    globalLimit: parseLimit(process.env.AI_DAILY_GLOBAL_LIMIT, DEFAULT_GLOBAL_DAILY_LIMIT)
  }
}

function consumeDailyQuotaInTx(db, userId, date = getLocalDateString()) {
  const { userLimit, globalLimit } = dailyLimits()
  if (userLimit === 0 && globalLimit === 0) return { allowed: true }

  if (userLimit > 0) {
    const row = db.get('SELECT count FROM ai_usage_daily WHERE date = ? AND user_id = ?', [date, userId])
    if ((row?.count || 0) >= userLimit) {
      return { allowed: false, scope: 'user', message: '今日 AI 额度已用完，请明天再来' }
    }
  }

  if (globalLimit > 0) {
    const row = db.get('SELECT COALESCE(SUM(count), 0) AS total FROM ai_usage_daily WHERE date = ?', [date])
    if ((row?.total || 0) >= globalLimit) {
      return { allowed: false, scope: 'global', message: '今日全站 AI 额度已达上限，请明天再来' }
    }
  }

  db.run(`
    INSERT INTO ai_usage_daily (date, user_id, count)
    VALUES (?, ?, 1)
    ON CONFLICT(date, user_id) DO UPDATE SET count = count + 1
  `, [date, userId])

  return { allowed: true, userId, date }
}

function consumeDailyQuota(userId, date = getLocalDateString()) {
  return transaction(db => consumeDailyQuotaInTx(db, userId, date))
}

// 和回执、回忆校验共用短事务。只有实际预占时才有可退还的日期。
function reserveDailyQuota(db, userId) {
  const quota = consumeDailyQuotaInTx(db, userId)
  if (!quota.allowed) throw Object.assign(new Error(quota.message), { status: 429, expose: true })
  return quota
}

// 一次生成包括主备切换及审稿。只在整个流程结束后结算，不跨网络请求持有写锁。
async function generateWithQuota(quota, generate) {
  let valid = false
  try {
    const result = await generate()
    valid = result?.source === 'ai' && typeof result.reply === 'string' && !!result.reply.trim()
    return result
  } finally {
    if (quota.date && !valid) {
      await run('UPDATE ai_usage_daily SET count = count - 1 WHERE date = ? AND user_id = ? AND count > 0',
        [quota.date, quota.userId])
    }
  }
}

async function getDailyQuotaStatus(userId, date = getLocalDateString()) {
  const { userLimit, globalLimit } = dailyLimits()
  const { userUsed, globalUsed } = await get(`
    SELECT COALESCE(SUM(count) FILTER (WHERE user_id = ?), 0) AS userUsed,
           COALESCE(SUM(count), 0) AS globalUsed
    FROM ai_usage_daily WHERE date = ?
  `, [userId, date])
  return { date, userUsed, userLimit, globalUsed, globalLimit }
}

module.exports = {
  dailyLimits,
  consumeDailyQuotaInTx,
  consumeDailyQuota,
  reserveDailyQuota,
  generateWithQuota,
  getDailyQuotaStatus
}
