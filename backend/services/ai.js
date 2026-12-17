/**
 * AI 回复服务
 * 负责 Prompt 构造 + DeepSeek/SiliconFlow 调用 + 主备切换 + 降级
 * 
 * 架构：前端 → routes/ai.js → services/ai.js → DeepSeek / SiliconFlow
 * API Key 仅存在于 .env 中
 */

const { prepareLetter, inspectReply, freshReplyMessages } = require('./letterReply')

const { currentSupport, letterSupport, unsafeResponse } = require('./replySafety')
const { supportResponse } = require('../../shared/support.mjs')

// ==================== 配置 ====================
const PRIMARY_API_URL = 'https://api.deepseek.com/chat/completions'
const PRIMARY_MODEL = 'deepseek-chat'
const BACKUP_API_URL = 'https://api.siliconflow.cn/v1/chat/completions'
const BACKUP_MODEL = 'deepseek-ai/DeepSeek-V3'

// ==================== 树洞 Prompt 构造 ====================
function buildTreeholeMessages(content, emotion, history) {
  const system = [
    '你在时空回廊的私人树洞里陪人聊天。用自然的中文，像在给熟悉的人回消息。只写你要说的话。',
    '先听清对方最后一句。短短几个字也可以只回一句。留意之前聊到的人或事，顺着话接下去，不重复上一轮的安慰，不把猜测当成事实。',
    '分享开心时一起开心，难受时先陪一会儿。别急着给感受下定义，别说教或保证结果。只有对方需要办法时再给具体建议。',
    '可以理解气愤，不附和伤人或摔东西。对方明说不想听建议时，连休息之类的叮嘱也收住，不复述这条要求。',
    '不必每次都问问题。确实需要弄清时，只问一个对方容易回答的问题。对方想安静时就停下来。',
    '不要作诊断、代为报警或虚构求助号码。如有现实危险，请鼓励及时联系身边的人与当地紧急服务。',
    '不要假装记得对话之外的事。心情标签只是参考，以实际说的话为准。'
  ].join('\n')
  return [
    { role: 'system', content: system },
    ...history,
    { role: 'user', content: emotion ? '心情：' + emotion + '\n' + content : content }
  ]
}

function treeholeFallback() {
  const lines = [
    '这句话先放在这里吧。等你想接着说了，随时可以回来。',
    '不用一次就说清楚。哪怕只写几个字，也可以先留在这儿。'
  ]
  return lines[Math.floor(Math.random() * lines.length)]
}

// ==================== 单 API 调用 ====================
async function callSingleAPI(messages, url, key, model, name, { temperature, maxTokens, timeout = 20000 }) {
  const response = await fetch(url, {
    method: 'POST',
    signal: AbortSignal.timeout(timeout),
    headers: {
      'Content-Type': 'application/json',
      'Authorization': 'Bearer ' + key
    },
    body: JSON.stringify({
      model: model,
      messages,
      temperature,
      max_tokens: maxTokens
    })
  })

  console.log('[AI] ' + name + ' 响应状态:', response.status)
  if (!response.ok) {
    throw new Error(name + ' 请求失败，HTTP ' + response.status)
  }

  const data = await response.json()
  const choice = data.choices?.[0]
  if (choice?.finish_reason && choice.finish_reason !== 'stop') return null
  const text = choice?.message?.content
  return typeof text === 'string' ? text.trim() || null : null
}

// ==================== 主备自动切换 ====================
async function callAI(messages, letter) {
  const started = Date.now()
  let edited = false
  const original = letter
  // 扩大的是明确要求长信时的输出上限。初稿、重写和备用模型使用同一上限。
  const maxTokens = letter?.cues.wantsDetail ? 2000 : 1000
  function review(text, allowOmission = false) {
    const result = inspectReply(text, letter, original, allowOmission)
    if (result.omitAttachments && letter.attached) {
      letter = letter.withoutAttachments()
      messages = letter.messages
    }
    return result
  }
  async function request(url, key, model, name) {
    const draft = await callSingleAPI(messages, url, key, model, name, { temperature: letter ? 0.68 : 0.55, maxTokens })
    if (!draft || !letter) return draft
    const first = review(draft)
    const fallback = first.usable ? first.text : null
    if (!first.issues.length || edited || Date.now() - started > 30000) return fallback
    edited = true
    try {
      // 失实稿与需要换时间视角的长稿都从原信重写，只有通过事实复核的初稿可以保留。
      const edit = first.usable && !first.redraft ? [
        ...messages,
        { role: 'assistant', content: draft },
        { role: 'user', content: '再写一遍，只交回信正文。保留说得真切的地方，别增加新事实，也别在末尾追加解释。\n' + first.issues.join('\n') }
      ] : freshReplyMessages(letter, first.issues)
      const revised = await callSingleAPI(edit, url, key, model, name, { temperature: 0.48, maxTokens, timeout: 8000 })
      if (revised) {
        const next = review(revised, !first.usable)
        // 不以减少问题总数为由接受新增的错误或串错身份的改稿。
        const improved = next.issues.length < first.issues.length &&
          next.issues.every(issue => first.issues.includes(issue))
        if (next.usable && (!first.usable || improved)) return next.text
      }
    } catch {
      console.warn('[AI] 未能完成润色')
    }
    return fallback
  }
  const deepseekKey = process.env.DEEPSEEK_API_KEY
  const siliconflowKey = process.env.SILICONFLOW_API_KEY

  // 如果没有配置任何 API Key，直接降级
  if (!deepseekKey && !siliconflowKey) {
    console.warn('[AI] 未配置任何 API Key')
    return null
  }

  // 先用 DeepSeek（主）
  if (deepseekKey) {
    console.log('[AI] 调用主 API（DeepSeek）...')
    try {
      const reply = await request(PRIMARY_API_URL, deepseekKey, PRIMARY_MODEL, 'DeepSeek')
      if (reply) return reply
    } catch (err) {
      console.warn('[AI] 主 API 失败，尝试备用 API:', err.message)
    }
  }

  // 再用 SiliconFlow（备）
  if (siliconflowKey) {
    console.log('[AI] 调用备用 API（SiliconFlow）...')
    try {
      const reply = await request(BACKUP_API_URL, siliconflowKey, BACKUP_MODEL, 'SiliconFlow')
      if (reply) return reply
    } catch (err) {
      console.error('[AI] 备用 API 也失败了:', err.message)
    }
  }

  return null
}

// ==================== 对外接口 ====================

/**
 * 生成信件 AI 回复
 * @param {Object} params
 * @param {string} params.content - 来信内容
 * @param {string} params.recipient - 收信人
 * @returns {Promise<{reply: string, source: string}|null>} 回信内容与来源，未生成时返回 null
 */
async function generateLetterReply(input) {
  const { content, recipient, note, memory, salutation, memoryOrigin, sentAt } = input
  const support = letterSupport(input, input.confirmedSafe)
  if (support) return support
  const letter = prepareLetter({ content, recipient, note, memory, salutation, memoryOrigin, sentAt })
  const reply = await callAI(letter.messages, letter)
  return reply ? { reply, source: 'ai' } : null
}

/**
 * 生成树洞 AI 回复
 * @param {Object} params
 * @param {string} params.content - 用户倾诉内容
 * @param {string} params.emotion - 可选心情
 * @param {Array} params.history - 服务端读取的对话
 */
async function generateTreeholeReply({ content, emotion, history = [], followingSupport = false }) {
  const support = currentSupport({ content }, followingSupport)
  if (support) return support
  const reply = await callAI(buildTreeholeMessages(content, emotion, history))
  if (reply && unsafeResponse(reply)) return supportResponse('fallback')
  return reply ? { reply, source: 'ai' } : { reply: treeholeFallback(), source: 'template' }
}

module.exports = {
  generateLetterReply,
  generateTreeholeReply
}
