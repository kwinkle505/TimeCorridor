const { createHash } = require('node:crypto')
const { get, transaction } = require('../db')
const { takeAiQuota } = require('../middleware/rateLimit')
const { reserveDailyQuota, generateWithQuota } = require('./aiQuota')
const { validateString, validateDate, validateArray, toBoolean, getLocalDateString } = require('../utils/validate')
const { parseReference, memoryOrigin } = require('./memories')
const { letterSupport } = require('./replySafety')
const { generateLetterReply } = require('./ai')
const { letterIdentity, formatReply } = require('./letterIdentity')

const inFlight = new Map()
const pending = new Map()
const ttl = 15 * 60 * 1000

function forget(key) {
  clearTimeout(pending.get(key)?.timer)
  pending.delete(key)
}

function forgetReplies(uid) {
  for (const key of pending.keys()) if (key.startsWith(uid + ':')) forget(key)
  for (const key of inFlight.keys()) if (key.startsWith(uid + ':')) inFlight.delete(key)
}

function fail(status, message) {
  throw Object.assign(new Error(message), { status, expose: true })
}

function receiptKey(uid, requestId) {
  if (typeof requestId !== 'string' || !/^[a-f0-9]{32}$/.test(requestId)) fail(400, '寄信编号无效')
  return uid + ':' + requestId
}

// 单实例下，未写入信件的回执也可能来自已失败或重启前中断的任务。
// 只返回状态和本人信件编号，正文仍由信箱接口按拆封状态读取。
async function readReceipt(uid, requestId) {
  const key = receiptKey(uid, requestId)
  const row = await get(`
    SELECT l.id AS letter_id FROM letter_receipts r
    LEFT JOIN letters l ON l.id = r.letter_id AND l.user_id = r.user_id
    WHERE r.user_id = ? AND r.request_id = ?
  `, [uid, requestId])
  if (row?.letter_id) return { status: 'delivered', letterId: row.letter_id }
  if (inFlight.has(key)) return { status: 'processing' }
  return { status: row ? 'failed' : 'missing' }
}

function normalize(body) {
  const deliverOn = validateDate(body.deliverOn)
  const isPublic = toBoolean(body.isPublic)
  const str = (value, field, max, required = false) => validateString(value, { field, max, required }) || ''
  if (deliverOn && isPublic) fail(400, '定时信须先设为私密')
  if ([body.note, body.memory].some(value => value != null && typeof value !== 'string')) {
    fail(400, '便笺和回忆摘录必须是文字')
  }
  if (body.memoryRef != null && !body.memory?.trim()) fail(400, '回忆摘录不能为空')
  if ((deliverOn || isPublic) && (body.memory || body.note)) fail(400, '只有私密即时信可以附加回忆或便笺')
  return {
    content: str(body.content, '正文', deliverOn ? 10000 : 5000, true),
    recipient: str(body.recipient, '收信人', 100, true),
    salutation: str(body.salutation, '称呼', 50),
    writeDate: str(body.writeDate, '写信日期', 50),
    moods: validateArray(body.moods).filter(m => typeof m === 'string' && m.length <= 50).slice(0, 8),
    memoryRef: parseReference(body.memoryRef),
    note: str(body.note, '便笺', 300), memory: str(body.memory, '回忆', 400), isPublic, deliverOn
  }
}

function completed(db, row, uid) {
  const letter = db.get('SELECT id, recipient, reply, reply_shareable, is_public, deliver_on FROM letters WHERE user_id=? AND id=?', [uid, row.letter_id])
  if (!letter) fail(409, '信件状态已变化，请查看信箱')
  return { id: letter.id, recipient: letter.recipient, reply: letter.reply, reply_shareable: letter.reply_shareable, isPublic: !!letter.is_public, deliverOn: letter.deliver_on }
}

async function dispatch(uid, requestId, letter, job, confirmedSafe) {
  const { fingerprint, key } = job
  const args = [uid, requestId]
  const lookup = db => db.get('SELECT rowid AS ticket, fingerprint, letter_id FROM letter_receipts WHERE user_id=? AND request_id=?', args)
  const reservation = await transaction(db => {
    const row = lookup(db)
    if (row && row.fingerprint !== fingerprint) fail(409, '寄信内容已变化，请检查草稿')
    if (row?.letter_id) return { saved: completed(db, row, uid) }
    if (letter.deliverOn && letter.deliverOn <= getLocalDateString()) fail(400, '请选择未来的投递日期')
    const origin = memoryOrigin(db.get, uid, getLocalDateString(), letter)
    const cached = pending.get(key)
    if (row && cached?.ticket === row.ticket && cached.fingerprint === fingerprint) {
      return { ...row, reply: cached.reply }
    }
    if (!letter.deliverOn && !takeAiQuota(uid)) fail(429, '回信请求过于频繁，请稍后再试')
    const quota = letter.deliverOn ? null : reserveDailyQuota(db, uid)
    if (row) return { ...row, origin, quota }
    db.run("DELETE FROM letter_receipts WHERE user_id=? AND letter_id IS NULL AND created_at < datetime('now','-1 day')", [uid])
    db.run('INSERT INTO letter_receipts(user_id, request_id, fingerprint) VALUES(?,?,?)', [...args, fingerprint])
    return { ...lookup(db), origin, quota }
  })
  if (reservation.saved) return reservation.saved

  // 网络请求不占用 SQLite 写事务。保存失败的回信仅在此进程短暂保留。
  const { label, signer } = letterIdentity(letter.recipient, letter.salutation)
  let reply = reservation.reply || ''
  if (!letter.deliverOn && !reply) {
    const sentAt = new Date()
    const result = await generateWithQuota(reservation.quota, async () => {
      const draft = await generateLetterReply({ ...letter, memoryOrigin: reservation.origin, sentAt, confirmedSafe })
      if (draft?.source !== 'ai') return null
      return { source: 'ai', reply: formatReply(draft.reply, signer, sentAt) }
    })
    // 清空后即使重新使用了同一编号，旧任务也不能写入新任务的缓存。
    if (inFlight.get(key) !== job) fail(409, '寄信已取消')
    reply = result?.reply || ''
    if (!reply) fail(503, '暂时没能收到完整的回信，请稍后再试')
    if (pending.size >= 500) forget(pending.keys().next().value)
    forget(key)
    const entry = { fingerprint, ticket: reservation.ticket, reply }
    pending.set(key, entry)
    entry.timer = setTimeout(() => pending.delete(key), ttl).unref()
  }

  const saved = await transaction(db => {
    const row = lookup(db)
    if (!row || row.ticket !== reservation.ticket || row.fingerprint !== fingerprint) fail(409, '寄信已取消')
    if (row.letter_id) return completed(db, row, uid)
    const shareable = Number(!!reply && !letter.note && !letter.memory)
    const { lastID } = db.run(
      "INSERT INTO letters(user_id,recipient,salutation,content,moods,types,reply,is_public,write_date,deliver_on,reply_shareable) VALUES(?,?,?,?,?,'[]',?,?,?,?,?)",
      [uid, label, letter.salutation, letter.content, JSON.stringify(letter.moods), reply, letter.isPublic, letter.writeDate, letter.deliverOn, shareable]
    )
    db.run('UPDATE letter_receipts SET letter_id=? WHERE user_id=? AND request_id=?', [lastID, ...args])
    return { id: lastID, recipient: label, reply, reply_shareable: shareable, isPublic: letter.isPublic, deliverOn: letter.deliverOn }
  })
  if (pending.get(key)?.ticket === reservation.ticket) forget(key)
  return saved
}

// 旧版预览与寄信共用身份、附件权限和审稿逻辑。预览没有回执，不写入信箱。
async function previewLetter(uid, body) {
  const letter = normalize(body)
  if (letter.deliverOn) fail(400, '定时信不生成回信')
  const support = letterSupport(letter, body.confirmedSafe)
  if (support) return support
  const { origin, quota } = await transaction(db => {
    const origin = memoryOrigin(db.get, uid, getLocalDateString(), letter)
    return { origin, quota: reserveDailyQuota(db, uid) }
  })
  return generateWithQuota(quota, () =>
    generateLetterReply({ ...letter, memoryOrigin: origin, sentAt: new Date(), confirmedSafe: body.confirmedSafe }))
}

async function sendLetter(uid, body) {
  const { requestId } = body
  const key = receiptKey(uid, requestId)
  const letter = normalize(body)
  const support = letterSupport(letter, body.confirmedSafe)
  if (support) return support
  const fingerprint = createHash('sha256').update(JSON.stringify(letter)).digest('hex')
  const running = inFlight.get(key)
  if (running) {
    if (running.fingerprint !== fingerprint) fail(409, '本次寄信内容不一致')
    return running.task
  }
  const job = { key, fingerprint }
  job.task = dispatch(uid, requestId, letter, job, body.confirmedSafe)
  inFlight.set(key, job)
  try { return await job.task } finally {
    if (inFlight.get(key) === job) inFlight.delete(key)
  }
}

module.exports = { sendLetter, readReceipt, previewLetter, forgetReplies }
