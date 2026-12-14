// 关系决定叙述视角，手写称呼可把“父母”细化到一位家长。
function letterIdentity(recipient, salutation = '') {
  const relation = (recipient || '').replace(/^十年后的/, '').trim() || '收信人'
  const address = (salutation || '').trim().replace(/^(?:亲爱的|亲爱|敬爱的|最爱的|我亲爱的)/, '')
    .replace(/[：:，,！!。～~\s]+$/, '').trim()
  const mother = /^(?:妈妈|母亲|妈咪|妈|娘|老妈|阿妈|麻麻)$/
  const father = /^(?:爸爸|父亲|爸比|爹爹|爸|爹|老爸|阿爸)$/
  const single = mother.test(address) || father.test(address)
  const name = relation === '父母' && single ? address : relation
  let signer = name
  if (name === '自己') signer = '十年后的你'
  if (name === '父母') signer = '爸妈'
  if (name === '朋友') signer = '你的朋友'
  if (name === '爱人') signer = '你的爱人'
  const label = name === relation ? recipient : recipient.replace(/父母$/, name)
  return { name, label, signer, address, parent: mother.test(name) ? '母亲' : father.test(name) ? '父亲' : '' }
}

function replyBody(reply, signer) {
  const lines = reply.trim().split(/\r?\n/)
  while (lines.length) {
    const last = lines.at(-1).trim()
    const signature = last.replace(/^[—–-]+\s*/, '')
    const instruction = /^[（(]?(?:落款(?:和|与)日期|日期和落款|署名和日期|信纸自带落款).{0,28}(?:信纸|自带|另写|省略|印好).{0,14}$/.test(last)
    if (!last || instruction || signature === signer || signature.startsWith(signer + '，于') ||
        /^[—–-]{2,}\s*(?:爱你的爸妈|十年后的你|你最好的朋友|永远爱你的我|爸妈|妈妈|爸爸)(?:，于.*)?$/.test(last)) {
      lines.pop()
    } else break
  }
  const body = lines.join('\n').trim()
  if (!body || /^(?:嘿，十年前的我|亲爱的孩子|老朋友|亲爱的你)[：:]$/.test(body)) return ''
  return body
}

// 一次投递共用同一对日期。跨午夜完成的生成、重写和落款也保持一致。
function letterDates(now = new Date()) {
  const year = now.getFullYear() + 10
  const month = now.getMonth()
  const day = Math.min(now.getDate(), new Date(year, month + 1, 0).getDate())
  const date = (y, d) => y + '年' + (month + 1) + '月' + d + '日'
  return { sent: date(now.getFullYear(), now.getDate()), replied: date(year, day) }
}

function formatReply(reply, signer, now = new Date()) {
  const body = replyBody(reply, signer)
  if (!body) return ''
  return body + '\n\n—— ' + signer + '，于' + letterDates(now).replied
}

module.exports = { letterIdentity, replyBody, formatReply, letterDates }
